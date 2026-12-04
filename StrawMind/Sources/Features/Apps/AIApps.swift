import SwiftUI
import Charts

// MARK: - KI-Turniere

struct TournamentAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var models: [String] = []
    @State private var chosen: Set<String> = []
    @State private var prompt = ""
    @State private var current: Tournament?
    @State private var ratings: [ModelRating] = []
    @State private var busy = false
    @State private var error: String?
    @State private var revealed = false

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    VStack(alignment: .leading, spacing: Space.m) {
                        Text("Gleiche Aufgabe, mehrere KIs – du stimmst blind ab.").font(.subheadline).foregroundStyle(kit.secondaryText)
                        TextField("Aufgabe, z. B. „Erkläre Inflation in 3 Sätzen“", text: $prompt, axis: .vertical).lineLimit(2...5)
                            .padding(Space.m).background(Brand.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        FlowChips(items: models, selected: $chosen)
                        if let error { Banner(kind: .error, text: error) }
                        Button {
                            Task { await run() }
                        } label: { HStack { if busy { ProgressView() }; Text("Turnier starten") } }
                        .buttonStyle(.glassProminent).tint(kit.accent)
                        .disabled(prompt.trimmed.isEmpty || chosen.count < 2 || busy || app.isDemo)
                    }
                    .strawCard()

                    if let t = current {
                        SectionLabel(text: revealed ? "Ergebnis" : "Welche Antwort ist am besten?")
                        ForEach(Array((t.results ?? []).enumerated()), id: \.offset) { i, r in
                            VStack(alignment: .leading, spacing: Space.s) {
                                HStack {
                                    Text(revealed ? (r.model ?? "Modell") : "Antwort \(i + 1)").font(.headline.weight(.thin))
                                    Spacer()
                                    if let ms = r.ms { Text(String(format: "%.1f s", Double(ms) / 1000)).font(.caption).foregroundStyle(.secondary) }
                                }
                                MarkdownView(text: r.response ?? "", compact: true)
                                if !revealed {
                                    Button("Diese ist die beste") { Task { await vote(r.key ?? "") } }.buttonStyle(.glass)
                                } else if r.model == t.voted_model {
                                    Label("Deine Wahl", systemImage: "trophy.fill").foregroundStyle(Brand.magenta)
                                }
                            }
                            .strawCard()
                        }
                    }

                    if !ratings.isEmpty {
                        SectionLabel(text: "Rangliste (ELO)")
                        Chart(ratings) { r in
                            BarMark(x: .value("ELO", r.elo ?? 1000), y: .value("Modell", r.model))
                                .foregroundStyle(LinearGradient(colors: [Brand.gold, Brand.orange, Brand.magenta], startPoint: .leading, endPoint: .trailing))
                                .annotation(position: .trailing) { Text("\(Int(r.elo ?? 1000))").font(.caption2) }
                        }
                        .frame(height: CGFloat(ratings.count) * 36 + 20)
                        .strawCard()
                    }
                }
                .padding(Space.l)
                .readableWidth()
            }
        }
        .task { await load() }
    }

    private func load() async {
        if app.isDemo {
            models = ["automatic", "claude-sonnet-5", "gemini_3_8_flash", "gpt_6_luna"]; chosen = ["automatic", "claude-sonnet-5"]
            ratings = [ModelRating(id: "1", model: "claude-sonnet-5", elo: 1084, wins: 12, losses: 3), ModelRating(id: "2", model: "gpt_6_luna", elo: 1031, wins: 8, losses: 6), ModelRating(id: "3", model: "gemini_3_8_flash", elo: 987, wins: 5, losses: 9)]
            return
        }
        if let r = try? await API.shared.call("tournaments/models") { models = r["models"].array.compactMap(\.string); if chosen.isEmpty { chosen = Set(models.prefix(2)) } }
        ratings = (try? await API.shared.get("ratings", key: "items")) ?? []
    }

    private func run() async {
        busy = true; error = nil; revealed = false
        do { current = try await API.shared.get("tournaments/run", ["prompt": prompt, "models": Array(chosen)], key: "tournament") }
        catch { self.error = error.localizedDescription }
        busy = false
    }

    private func vote(_ key: String) async {
        guard let t = current else { return }
        if let v: Tournament = try? await API.shared.get("tournaments/vote", ["id": t.id, "key": key], key: "tournament") {
            current = v
            revealed = true
            ratings = (try? await API.shared.get("ratings", key: "items")) ?? ratings
        }
    }
}

/// Auswahl-Chips (umbrechend).
struct FlowChips: View {
    @Environment(\.kit) private var kit
    var items: [String]
    @Binding var selected: Set<String>

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(items, id: \.self) { m in
                    let on = selected.contains(m)
                    Button {
                        if on { selected.remove(m) } else if selected.count < 4 { selected.insert(m) }
                    } label: {
                        Label(m, systemImage: on ? "checkmark.circle.fill" : "circle")
                            .font(.subheadline.weight(.thin))
                            .padding(.horizontal, 12).padding(.vertical, 7)
                            .foregroundStyle(on ? kit.onAccent : .primary)
                            .background(on ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Brand.fill), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}

// MARK: - Lebende Dokumente

struct LivingDocsAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var docs: [LivingDoc] = []
    @State private var baseURL = ""
    @State private var editing: LivingDoc?

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.m) {
                    Text("Ein lebendes Dokument liest regelmäßig seine Quellen und aktualisiert sich selbst – mit Versionsverlauf.")
                        .font(.subheadline).foregroundStyle(kit.secondaryText)
                    ForEach(docs) { d in
                        NavigationLink { LivingDocDetail(doc: d, baseURL: baseURL) } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                HStack {
                                    Text(d.title).font(.headline.weight(.thin))
                                    Spacer()
                                    if d.is_public == true { Image(systemName: "globe").foregroundStyle(.secondary) }
                                }
                                Text("\(scheduleText(d.schedule)) · Version \(d.version ?? 0) · \(d.last_updated.map { "aktualisiert " + ISO.relative($0) } ?? "noch nie aktualisiert")")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                            .strawCard(padding: 14)
                        }
                        .buttonStyle(.plain)
                    }
                    if docs.isEmpty { EmptyStateView(symbol: "doc.text.magnifyingglass", title: "Noch keine Dokumente", text: "Lege eines an und gib bis zu fünf Quellen-Links an.") }
                }
                .padding(Space.l)
                .readableWidth()
            }
        }
        .toolbar { ToolbarItem(placement: .primaryAction) { Button { editing = LivingDoc(id: "", title: "", content: "", source_urls: [], schedule: "daily", last_updated: nil, is_public: false, version: 0) } label: { Image(systemName: "plus") } } }
        .sheet(item: $editing) { d in LivingDocEditor(doc: d) { await load() }.environment(\.kit, kit) }
        .task { await load() }
    }

    private func scheduleText(_ s: String?) -> String { s == "hourly" ? "Stündlich" : s == "weekly" ? "Wöchentlich" : "Täglich" }

    private func load() async {
        if app.isDemo { docs = [LivingDoc(id: "d1", title: "KI-News der Woche", content: "# KI-News\n\n- Neue Modelle …", source_urls: ["https://example.org"], schedule: "daily", last_updated: DemoData.ago(minutes: 120), is_public: true, version: 14)]; return }
        if let r = try? await API.shared.call("docs/list") {
            docs = r["items"].array.compactMap { $0.decode(LivingDoc.self) }
            baseURL = r["base_url"].string ?? ""
        }
    }
}

struct LivingDocDetail: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State var doc: LivingDoc
    var baseURL: String
    @State private var busy = false
    @State private var info: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                if let info { Banner(kind: .info, text: info) }
                MarkdownView(text: doc.content?.isEmpty == false ? doc.content! : "_Noch kein Inhalt – tippe auf „Jetzt aktualisieren“._")
            }
            .padding(Space.l)
            .readableWidth()
        }
        .background(StyleBackground())
        .navigationTitle(doc.title)
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                if doc.is_public == true, let u = URL(string: baseURL + doc.id) { ShareLink(item: u) { Image(systemName: "square.and.arrow.up") } }
                Button {
                    Task {
                        busy = true
                        if let r = try? await API.shared.call("docs/refresh", ["id": doc.id]) {
                            if let d = r["doc"].decode(LivingDoc.self) { doc = d }
                            info = r["changed"].bool == true ? "Neue Version erstellt." : "Keine Änderungen in den Quellen."
                        }
                        busy = false
                    }
                } label: { if busy { ProgressView() } else { Image(systemName: "arrow.clockwise") } }
                .disabled(busy || app.isDemo)
            }
        }
    }
}

struct LivingDocEditor: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(AppModel.self) private var app
    @State var doc: LivingDoc
    var onSave: () async -> Void
    @State private var urls = ""

    var body: some View {
        NavigationStack {
            Form {
                TextField("Titel", text: $doc.title)
                Section("Quellen (eine URL pro Zeile, höchstens 5)") {
                    TextField("https://…", text: $urls, axis: .vertical).lineLimit(3...6).textInputAutocapitalization(.never).autocorrectionDisabled()
                }
                Picker("Aktualisieren", selection: Binding(get: { doc.schedule ?? "daily" }, set: { doc.schedule = $0 })) {
                    Text("Stündlich").tag("hourly"); Text("Täglich").tag("daily"); Text("Wöchentlich").tag("weekly")
                }
                Toggle("Öffentlicher Link", isOn: Binding(get: { doc.is_public ?? false }, set: { doc.is_public = $0 }))
                if !doc.id.isEmpty {
                    Button("Dokument löschen", role: .destructive) { Task { _ = try? await API.shared.call("docs/delete", ["id": doc.id]); await onSave(); dismiss() } }
                }
            }
            .navigationTitle(doc.id.isEmpty ? "Neues Dokument" : "Bearbeiten")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Sichern") {
                        Task {
                            let sources: [String] = urls.split(whereSeparator: \.isNewline).map { String($0).trimmed }
                            var payload: [String: Any] = ["title": doc.title, "schedule": doc.schedule ?? "daily", "is_public": doc.is_public ?? false, "source_urls": sources]
                            if !doc.id.isEmpty { payload["id"] = doc.id }
                            if !app.isDemo { _ = try? await API.shared.call("docs/save", payload) }
                            await onSave()
                            dismiss()
                        }
                    }
                    .disabled(doc.title.trimmed.isEmpty)
                }
            }
        }
        .onAppear { urls = (doc.source_urls ?? []).joined(separator: "\n") }
    }
}

// MARK: - Umfragen

struct SurveysAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var surveys: [Survey] = []
    @State private var baseURL = ""
    @State private var creating = false
    @State private var error: String?

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.m) {
                    if let error { Banner(kind: .warning, text: error, action: (title: "Pläne", run: { app.showPaywall = true })) }
                    ForEach(surveys) { s in
                        NavigationLink { SurveyResultsView(survey: s, link: baseURL + (s.share_code ?? "")) } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(s.title).font(.headline.weight(.thin))
                                Text("\(s.questions?.count ?? 0) Fragen · Code \(s.share_code ?? "") · \(s.is_active == false ? "geschlossen" : "offen")").font(.caption).foregroundStyle(.secondary)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .strawCard(padding: 14)
                        }
                        .buttonStyle(.plain)
                    }
                    if surveys.isEmpty { EmptyStateView(symbol: "list.bullet.clipboard", title: "Noch keine Umfragen", text: "Erstelle eine Umfrage und teile den Link – Antworten kommen ohne Anmeldung.") }
                }
                .padding(Space.l)
                .readableWidth()
            }
        }
        .toolbar { ToolbarItem(placement: .primaryAction) { Button { creating = true } label: { Image(systemName: "plus") } } }
        .sheet(isPresented: $creating) { SurveyEditor { await load() }.environment(\.kit, kit) }
        .task { await load() }
    }

    private func load() async {
        if app.isDemo { surveys = [Survey(id: "s1", title: "Ausflugsziel Klasse 9b", description: nil, questions: [SurveyQuestion(id: "q1", text: "Wohin?", type: "single", options: ["Zoo", "Museum"])], share_code: "K9B2X7", is_active: true)]; return }
        if let r = try? await API.shared.call("surveys/list") {
            surveys = r["items"].array.compactMap { $0.decode(Survey.self) }
            baseURL = r["base_url"].string ?? ""
        }
    }
}

struct SurveyEditor: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(AppModel.self) private var app
    var onSave: () async -> Void
    @State private var title = ""
    @State private var questions: [SurveyQuestion] = [SurveyQuestion(id: "q1", text: "", type: "single", options: ["", ""])]
    @State private var error: String?
    @State private var topic = ""
    @State private var aiBusy = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    AssistPromptBar(placeholder: "Thema, z. B. „Klassenfahrt 2027“ – die KI schlägt Fragen vor", text: $topic, busy: aiBusy) { Task { await suggest() } }
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets())
                } footer: { Text("KI-Helfer · 2 Einheiten. Du kannst danach alles ändern.") }
                TextField("Titel der Umfrage", text: $title)
                ForEach($questions) { $q in
                    Section {
                        TextField("Frage", text: $q.text)
                        Picker("Typ", selection: $q.type) {
                            Text("Eine Antwort").tag("single"); Text("Mehrere").tag("multi"); Text("Freitext").tag("text")
                        }
                        if q.type != "text" {
                            ForEach(Array((q.options ?? []).indices), id: \.self) { i in
                                TextField("Antwort \(i + 1)", text: Binding(get: { q.options?[i] ?? "" }, set: { q.options?[i] = $0 }))
                            }
                            Button("Antwort hinzufügen") { q.options = (q.options ?? []) + [""] }
                        }
                    }
                }
                Button("Frage hinzufügen") { questions.append(SurveyQuestion(id: "q\(questions.count + 1)", text: "", type: "single", options: ["", ""])) }
                if let error { Banner(kind: .error, text: error) }
            }
            .navigationTitle("Neue Umfrage")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Erstellen") {
                        Task {
                            let qs: [[String: Any]] = questions.filter { !$0.text.trimmed.isEmpty }.map(Self.payload)
                            do {
                                if !app.isDemo { _ = try await API.shared.call("surveys/save", ["title": title, "questions": qs]) }
                                await onSave(); dismiss()
                            } catch { self.error = error.localizedDescription }
                        }
                    }
                    .disabled(title.trimmed.isEmpty)
                }
            }
        }
    }

    private func suggest() async {
        guard !topic.trimmed.isEmpty else { return }
        aiBusy = true
        error = nil
        defer { aiBusy = false }
        do {
            let d = try await Assist.run(app: "surveys", task: "questions", text: topic.trimmed, demo: app.isDemo)["data"]
            let qs = d["questions"].array.enumerated().compactMap { i, q -> SurveyQuestion? in
                guard let text = q["text"].string, !text.isEmpty else { return nil }
                let type = ["single", "multi", "text"].contains(q["type"].string ?? "") ? q["type"].string! : "single"
                return SurveyQuestion(id: "q\(i + 1)", text: text, type: type, options: type == "text" ? [] : q["options"].array.compactMap(\.string))
            }
            if !qs.isEmpty { questions = qs }
            if title.trimmed.isEmpty { title = d["title"].string ?? topic.trimmed }
            topic = ""
        } catch { self.error = error.localizedDescription }
    }
}

extension SurveyEditor {
    static func payload(_ q: SurveyQuestion) -> [String: Any] {
        let options: [String] = (q.options ?? []).filter { !$0.trimmed.isEmpty }
        return ["id": q.id, "text": q.text, "type": q.type, "options": options]
    }
}

struct SurveyResultsView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    var survey: Survey
    var link: String
    @State private var total = 0
    @State private var results: [JSONValue] = []

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                HStack {
                    Text("\(total) Antworten").font(.title2.weight(.thin)).fontDesign(kit.titleDesign)
                    Spacer()
                    if let u = URL(string: link) { ShareLink(item: u) { Label("Link teilen", systemImage: "square.and.arrow.up") }.buttonStyle(.glass) }
                }
                if let img = QRCode.image(for: link) {
                    Image(uiImage: img).interpolation(.none).resizable().scaledToFit().frame(width: 140).padding(8).background(.white, in: RoundedRectangle(cornerRadius: 12))
                }
                ForEach(Array(results.enumerated()), id: \.offset) { _, r in
                    VStack(alignment: .leading, spacing: Space.s) {
                        Text(r["text"].string ?? "").font(.headline.weight(.thin))
                        if r["type"].string == "text" {
                            ForEach(Array(r["answers"].array.prefix(20).enumerated()), id: \.offset) { _, a in Text("„\(a.string ?? "")“").font(.callout) }
                        } else {
                            let counts = r["counts"].object.map { VoteCount(id: $0.key, value: $0.value.double ?? 0) }.sorted { $0.value > $1.value }
                            Chart(counts) { c in
                                BarMark(x: .value("Stimmen", c.value), y: .value("Antwort", c.id)).foregroundStyle(kit.gradient)
                            }
                            .frame(height: CGFloat(max(1, counts.count)) * 34 + 10)
                        }
                    }
                    .strawCard()
                }
            }
            .padding(Space.l)
            .readableWidth()
        }
        .background(StyleBackground())
        .navigationTitle(survey.title)
        .task {
            if app.isDemo { total = 23; results = [.object(["text": .string("Wohin?"), "type": .string("single"), "counts": .object(["Zoo": .number(15), "Museum": .number(8)])])]; return }
            if let r = try? await API.shared.call("surveys/results", ["id": survey.id]) { total = r["total"].int ?? 0; results = r["results"].array }
        }
    }
}

struct VoteCount: Identifiable {
    var id: String
    var value: Double
}
