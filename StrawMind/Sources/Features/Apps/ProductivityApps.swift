import SwiftUI
import QuickLook
import UniformTypeIdentifiers
import Charts

// MARK: - StrawNotes

struct NotesAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var notes: [Note] = []
    @State private var editing: Note?
    @State private var query = ""
    @State private var tag: String?

    private var allTags: [String] { Array(Set(notes.flatMap { $0.tags ?? [] })).sorted() }

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                if !allTags.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach([nil] + allTags.map { Optional($0) }, id: \.self) { t in
                                Button { withAnimation(.snappy) { tag = t } } label: {
                                    Text(t.map { "#\($0)" } ?? "Alle").font(.subheadline.weight(.thin))
                                        .padding(.horizontal, 12).padding(.vertical, 7)
                                        .foregroundStyle(tag == t ? kit.onAccent : Brand.ink)
                                        .background(tag == t ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Brand.fill), in: Capsule())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, Space.l)
                    }
                    .padding(.top, Space.s)
                }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 160), spacing: Space.m)], spacing: Space.m) {
                    ForEach(shown) { n in
                        Button { editing = n } label: {
                            VStack(alignment: .leading, spacing: 6) {
                                HStack {
                                    Text(n.title?.isEmpty == false ? n.title! : "Ohne Titel").font(.headline.weight(.thin)).lineLimit(2)
                                    Spacer(minLength: 0)
                                    if n.pinned == true { Image(systemName: "pin.fill").font(.caption).foregroundStyle(.secondary) }
                                }
                                Text(n.body ?? "").font(.subheadline).foregroundStyle(.secondary).lineLimit(6)
                                Spacer(minLength: 0)
                                if let tags = n.tags, !tags.isEmpty {
                                    Text(tags.map { "#\($0)" }.joined(separator: " ")).font(.caption2).foregroundStyle(kit.accent)
                                }
                            }
                            .frame(maxWidth: .infinity, minHeight: 140, alignment: .topLeading)
                            .padding(14)
                            .background(noteColor(n.color).opacity(0.35), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(Space.l)
            }
        }
        .searchable(text: $query, prompt: "Notizen durchsuchen")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { editing = Note(id: "", title: "", body: "", tags: [], pinned: false, color: "yellow", updated_date: nil) } label: { Image(systemName: "square.and.pencil") }
            }
        }
        .sheet(item: $editing) { n in NoteEditor(note: n) { await load() }.environment(\.kit, kit) }
        .task { await load() }
        .overlay { if notes.isEmpty { EmptyStateView(symbol: "note.text", title: "Keine Notizen", text: "Tippe oben rechts auf den Stift. Die KI kann auch Notizen für dich anlegen.") } }
    }

    private var shown: [Note] {
        notes.filter { (tag == nil || ($0.tags ?? []).contains(tag!)) && (query.isEmpty || ($0.title ?? "").localizedCaseInsensitiveContains(query) || ($0.body ?? "").localizedCaseInsensitiveContains(query) || ($0.tags ?? []).contains { $0.localizedCaseInsensitiveContains(query) }) }
            .sorted { ($0.pinned == true ? 1 : 0, $0.updated_date ?? "") > ($1.pinned == true ? 1 : 0, $1.updated_date ?? "") }
    }

    private func noteColor(_ c: String?) -> Color {
        switch c {
        case "pink": return Brand.blush
        case "blue": return Brand.lilac
        case "green": return Brand.lightYellow
        case "purple": return Brand.candy
        default: return Brand.ivory
        }
    }

    private func load() async {
        if app.isDemo { notes = DemoData.notes; return }
        notes = (try? await API.shared.get("notes/list", key: "items")) ?? notes
    }
}

struct NoteEditor: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(AppModel.self) private var app
    @State var note: Note
    var onSave: () async -> Void
    @State private var tagText = ""
    @State private var aiBusy = false
    @State private var undo: Note?
    @State private var aiError: String?

    var body: some View {
        NavigationStack {
            Form {
                TextField("Titel", text: Binding(get: { note.title ?? "" }, set: { note.title = $0 })).font(.headline.weight(.thin))
                TextField("Notiz", text: Binding(get: { note.body ?? "" }, set: { note.body = $0 }), axis: .vertical).lineLimit(8...40)
                TextField("Tags (mit Komma getrennt)", text: $tagText)
                if let aiError { Banner(kind: .error, text: aiError) }
                if let undo {
                    Button { note = undo; self.undo = nil } label: { Label("KI-Änderung rückgängig", systemImage: "arrow.uturn.backward") }
                }
                Toggle("Anheften", isOn: Binding(get: { note.pinned ?? false }, set: { note.pinned = $0 }))
                Picker("Farbe", selection: Binding(get: { note.color ?? "yellow" }, set: { note.color = $0 })) {
                    Text("Gelb").tag("yellow"); Text("Hellgelb").tag("green"); Text("Rosa").tag("pink"); Text("Flieder").tag("blue"); Text("Pink").tag("purple")
                }
                if !note.id.isEmpty {
                    Button("Notiz löschen", role: .destructive) {
                        Task { _ = try? await API.shared.call("notes/delete", ["id": note.id]); await onSave(); dismiss() }
                    }
                }
            }
            .navigationTitle(note.id.isEmpty ? "Neue Notiz" : "Notiz")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    AssistMenu(actions: Assist.notes, busy: aiBusy) { a in Task { await assist(a) } }
                        .disabled((note.body ?? "").trimmed.isEmpty)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Sichern") {
                        Task {
                            if !app.isDemo {
                                var body: [String: Any] = ["title": note.title ?? "", "body": note.body ?? "", "pinned": note.pinned ?? false, "color": note.color ?? "yellow",
                                                           "tags": tagText.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }]
                                if !note.id.isEmpty { body["id"] = note.id }
                                _ = try? await API.shared.call("notes/save", body)
                            }
                            await onSave()
                            dismiss()
                        }
                    }
                }
            }
        }
        .onAppear { tagText = (note.tags ?? []).joined(separator: ", ") }
    }

    private func assist(_ a: Assist.Action) async {
        aiBusy = true
        aiError = nil
        defer { aiBusy = false }
        let source = [note.title ?? "", note.body ?? ""].filter { !$0.isEmpty }.joined(separator: "\n\n")
        do {
            let r = try await Assist.run(app: "notes", task: a.task, text: source, demo: app.isDemo)
            guard let out = r["text"].string, !out.isEmpty else { return }
            undo = note
            let body = note.body ?? ""
            switch a.task {
            case "improve": note.body = out
            case "title": note.title = out.replacingOccurrences(of: "\"", with: "")
            case "continue": note.body = body + (body.hasSuffix("\n") ? "" : "\n") + out
            default: note.body = body + "\n\n" + out
            }
        } catch { aiError = error.localizedDescription }
    }
}

// MARK: - StrawDate

struct DateAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var day = Date()
    @State private var events: [CalEvent] = []
    @State private var adding = false
    @State private var title = ""
    @State private var time = Date()
    @State private var allDay = false
    @State private var remind = true
    @State private var note = ""
    @State private var aiText = ""
    @State private var aiBusy = false
    @State private var aiError: String?

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    AssistPromptBar(placeholder: "Termin in eigenen Worten, z. B. „Morgen 15 Uhr Zahnarzt“", text: $aiText, busy: aiBusy) { Task { await parse() } }
                    if let aiError { Banner(kind: .error, text: aiError) }
                    DatePicker("Tag", selection: $day, displayedComponents: .date)
                        .datePickerStyle(.graphical)
                        .tint(kit.accent)
                        .strawCard(padding: 8)
                    SectionLabel(text: day.formatted(date: .complete, time: .omitted))
                    let todays = events.filter { $0.date == key(day) }.sorted { ($0.time ?? "") < ($1.time ?? "") }
                    if todays.isEmpty { Text("Keine Termine an diesem Tag.").foregroundStyle(kit.secondaryText) }
                    ForEach(todays) { e in
                        HStack(spacing: Space.m) {
                            RoundedRectangle(cornerRadius: 2).fill(kit.gradient).frame(width: 4)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(e.title).font(.headline.weight(.thin))
                                Text(e.all_day == true || (e.time ?? "").isEmpty ? "Ganztägig" : (e.time ?? "")).font(.caption).foregroundStyle(.secondary)
                                if let n = e.note, !n.isEmpty { Text(n).font(.caption).foregroundStyle(.secondary) }
                            }
                            Spacer()
                        }
                        .strawCard(padding: 12)
                        .contextMenu {
                            Button(role: .destructive) { Task { _ = try? await API.shared.call("events/delete", ["id": e.id]); await load() } } label: { Label("Löschen", systemImage: "trash") }
                        }
                    }
                    let upcoming = events.filter { $0.date > key(day) }.sorted { ($0.date, $0.time ?? "") < ($1.date, $1.time ?? "") }.prefix(5)
                    if !upcoming.isEmpty {
                        SectionLabel(text: "Danach")
                        ForEach(Array(upcoming)) { e in
                            Button { day = parseDay(e.date) ?? day } label: {
                                HStack(spacing: Space.m) {
                                    VStack(spacing: 0) {
                                        Text(parseDay(e.date)?.formatted(.dateTime.day()) ?? "").font(.title3.weight(.thin))
                                        Text(parseDay(e.date)?.formatted(.dateTime.month(.abbreviated)) ?? "").font(.caption2).foregroundStyle(Brand.ink3)
                                    }
                                    .frame(width: 44)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(e.title).font(.subheadline)
                                        Text(e.all_day == true || (e.time ?? "").isEmpty ? "Ganztägig" : "\(e.time ?? "") Uhr").font(.caption).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                }
                            }
                            .buttonStyle(.plain)
                            .strawCard(padding: 10)
                        }
                    }
                }
                .padding(Space.l)
                .readableWidth(640)
            }
        }
        .toolbar { ToolbarItem(placement: .primaryAction) { Button { adding = true } label: { Image(systemName: "plus") } } }
        .sheet(isPresented: $adding) {
            NavigationStack {
                Form {
                    TextField("Titel", text: $title)
                    DatePicker("Tag", selection: $day, displayedComponents: .date)
                    Toggle("Ganztägig", isOn: $allDay)
                    if !allDay { DatePicker("Uhrzeit", selection: $time, displayedComponents: .hourAndMinute) }
                    TextField("Notiz (optional)", text: $note)
                    Toggle("Erinnern (Mitteilung)", isOn: $remind)
                }
                .navigationTitle("Neuer Termin")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { adding = false } }
                    ToolbarItem(placement: .confirmationAction) { Button("Sichern") { Task { await add() } }.disabled(title.trimmed.isEmpty) }
                }
            }
            .presentationDetents([.medium, .large])
        }
        .task { await load() }
    }

    private func key(_ d: Date) -> String {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f.string(from: d)
    }

    private func parseDay(_ s: String) -> Date? {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f.date(from: s)
    }

    /// KI-Helfer: Termin aus freiem Text lesen, dann zur Kontrolle im Formular öffnen.
    private func parse() async {
        let text = aiText.trimmed
        guard !text.isEmpty else { return }
        aiBusy = true
        aiError = nil
        defer { aiBusy = false }
        do {
            let d = try await Assist.run(app: "date", task: "parse", text: text, demo: app.isDemo)["data"]
            title = d["title"].string ?? text
            if let ds = d["date"].string, let date = parseDay(ds) { day = date }
            if let ts = d["time"].string, ts.count >= 4 {
                let parts = ts.split(separator: ":").compactMap { Int($0) }
                if parts.count == 2, let t = Calendar.current.date(bySettingHour: parts[0], minute: parts[1], second: 0, of: day) { time = t; allDay = false }
            } else {
                allDay = true
            }
            note = d["note"].string ?? ""
            aiText = ""
            adding = true
        } catch { aiError = error.localizedDescription }
    }

    private func load() async {
        if app.isDemo { events = [CalEvent(id: "e1", title: "Zahnarzt", date: key(Date()), time: "09:30", end_time: nil, note: nil, all_day: false), CalEvent(id: "e2", title: "Latein-Test", date: key(Date()), time: "11:45", end_time: nil, note: "Lektion 12", all_day: false)]; return }
        let from = Calendar.current.date(byAdding: .month, value: -1, to: day) ?? day
        let to = Calendar.current.date(byAdding: .month, value: 2, to: day) ?? day
        events = (try? await API.shared.get("events/list", ["from": key(from), "to": key(to)], key: "items")) ?? events
    }

    private func add() async {
        let tf = DateFormatter(); tf.dateFormat = "HH:mm"
        var body: [String: Any] = ["title": title.trimmed, "date": key(day)]
        if !allDay { body["time"] = tf.string(from: time) }
        if !note.trimmed.isEmpty { body["note"] = note.trimmed }
        if !app.isDemo { _ = try? await API.shared.call("events/save", body) }
        if remind {
            let cal = Calendar.current
            var comps = cal.dateComponents([.year, .month, .day], from: day)
            let t = cal.dateComponents([.hour, .minute], from: allDay ? cal.date(bySettingHour: 8, minute: 0, second: 0, of: day)! : time)
            comps.hour = t.hour; comps.minute = t.minute
            if let fire = cal.date(from: comps), fire > Date() {
                await Notifier.schedule(id: UUID().uuidString, title: title.trimmed, body: allDay ? "Heute" : "Um \(tf.string(from: time)) Uhr", after: fire.timeIntervalSinceNow - (allDay ? 0 : 600))
            }
        }
        title = ""
        note = ""
        adding = false
        await load()
    }
}

// MARK: - StrawCloud

struct CloudAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var files: [CloudFile] = []
    @State private var used = 0
    @State private var limitMB: Int?
    @State private var importing = false
    @State private var preview: URL?
    @State private var busy = false
    @State private var error: String?
    @State private var query = ""
    @State private var folder: String?
    @State private var sort = "neu"

    private var folders: [String] { Array(Set(files.compactMap { $0.folder }.filter { !$0.isEmpty })).sorted() }
    private var shown: [CloudFile] {
        let f = files.filter { (folder == nil || $0.folder == folder) && (query.isEmpty || $0.name.localizedCaseInsensitiveContains(query)) }
        switch sort {
        case "name": return f.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
        case "groesse": return f.sorted { ($0.size ?? 0) > ($1.size ?? 0) }
        default: return f.sorted { ($0.created_date ?? "") > ($1.created_date ?? "") }
        }
    }

    var body: some View {
        ZStack {
            StyleBackground()
            List {
                Section {
                    HStack(spacing: Space.l) {
                        RingView(fraction: limitMB.map { Double(used) / Double($0 * 1_048_576) } ?? 0).frame(width: 54, height: 54)
                        VStack(alignment: .leading) {
                            Text(FileKind.size(used)).font(.title3.weight(.thin))
                            Text(limitMB.map { "von \($0 >= 1024 ? "\($0 / 1024) GB" : "\($0) MB")" } ?? "unbegrenzt").font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if busy { ProgressView() }
                    }
                }
                if let error { Section { Banner(kind: .error, text: error) } }
                if !folders.isEmpty {
                    Section {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach([nil] + folders.map { Optional($0) }, id: \.self) { f in
                                    Button { withAnimation(.snappy) { folder = f } } label: {
                                        Label(f ?? "Alle", systemImage: f == nil ? "tray.full" : "folder")
                                            .font(.subheadline.weight(.thin))
                                            .padding(.horizontal, 12).padding(.vertical, 7)
                                            .foregroundStyle(folder == f ? kit.onAccent : Brand.ink)
                                            .background(folder == f ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Brand.fill), in: Capsule())
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                    }
                }
                Section("Dateien · \(shown.count)") {
                    if shown.isEmpty { Text(files.isEmpty ? "Noch keine Dateien." : "Keine Treffer.").foregroundStyle(.secondary) }
                    ForEach(shown) { f in
                        Button { Task { await open(f) } } label: {
                            HStack(spacing: Space.m) {
                                Image(systemName: FileKind.symbol(for: f.name)).foregroundStyle(kit.accent).frame(width: 26)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(f.name).lineLimit(1)
                                    Text("\(FileKind.size(f.size)) · \(f.folder?.isEmpty == false ? f.folder! : "Ohne Ordner") · \(ISO.relative(f.created_date))").font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                        .foregroundStyle(.primary)
                        .swipeActions {
                            Button(role: .destructive) { Task { _ = try? await API.shared.call("cloud/delete", ["id": f.id]); await load() } } label: { Label("Löschen", systemImage: "trash") }
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
        }
        .searchable(text: $query, prompt: "Dateien durchsuchen")
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                Menu {
                    Picker("Sortieren", selection: $sort) {
                        Label("Neueste zuerst", systemImage: "clock").tag("neu")
                        Label("Name", systemImage: "textformat").tag("name")
                        Label("Größe", systemImage: "arrow.up.arrow.down").tag("groesse")
                    }
                } label: { Image(systemName: "arrow.up.arrow.down") }
                Button { importing = true } label: { Image(systemName: "plus") }
            }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.item], allowsMultipleSelection: true) { r in
            guard case .success(let urls) = r else { return }
            Task { for u in urls { await upload(u) }; await load() }
        }
        .quickLookPreview($preview)
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        if app.isDemo {
            files = [CloudFile(id: "cf1", name: "Zinseszins-Übersicht.docx", mime: nil, size: 18432, file_uri: nil, folder: "Chat", source: "chat", created_date: DemoData.ago(minutes: 3)), CloudFile(id: "cf2", name: "Marktanalyse.docx", mime: nil, size: 64211, file_uri: nil, folder: "Agent", source: "agent", created_date: DemoData.ago(minutes: 600))]
            used = 82643; limitMB = 5120; return
        }
        if let r = try? await API.shared.call("cloud/list") {
            files = r["items"].array.compactMap { $0.decode(CloudFile.self) }
            used = r["used_bytes"].int ?? 0
            limitMB = r["limit_mb"].int
        }
    }

    private func open(_ f: CloudFile) async {
        busy = true
        do { preview = try await FileLoader.download(fileId: f.id, name: f.name) } catch { self.error = error.localizedDescription }
        busy = false
    }

    private func upload(_ url: URL) async {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url) else { return }
        busy = true
        do {
            _ = try await API.shared.upload(data, name: url.lastPathComponent, mime: UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream", save: true)
        } catch { self.error = error.localizedDescription }
        busy = false
    }
}

// MARK: - StrawDocs

struct DocsAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @AppStorage("docs.draft") private var text = "# Mein Dokument\n\nSchreibe hier …"
    @AppStorage("docs.name") private var name = "Dokument"
    @State private var preview = false
    @State private var saved: String?
    @State private var aiBusy = false
    @State private var undo: String?
    @State private var aiError: String?
    @State private var showWrite = false
    @State private var writePrompt = ""
    @State private var renaming = false

    private var words: Int { text.split { $0.isWhitespace || $0.isNewline }.count }

    var body: some View {
        VStack(spacing: 0) {
            if let aiError { Banner(kind: .error, text: aiError).padding(.horizontal, Space.l).onTapGesture { self.aiError = nil } }
            if preview {
                ScrollView { MarkdownView(text: text).padding(Space.l).readableWidth() }
            } else {
                TextEditor(text: $text)
                    .font(.body.monospaced())
                    .scrollContentBackground(.hidden)
                    .padding(Space.m)
            }
        }
        .background(StyleBackground())
        .safeAreaInset(edge: .bottom) {
            GlassEffectContainer(spacing: 8) {
                HStack(spacing: 8) {
                    ForEach(["**", "_", "# ", "- ", "> "], id: \.self) { m in
                        Button(m.trimmingCharacters(in: .whitespaces)) { text += m.hasSuffix(" ") ? "\n\(m)" : m }
                            .font(.body.monospaced().weight(.thin))
                            .buttonStyle(.glass)
                    }
                    Spacer()
                    if let undo {
                        Button { text = undo; self.undo = nil } label: { Image(systemName: "arrow.uturn.backward") }
                            .buttonStyle(.glass)
                            .accessibilityLabel("KI-Änderung rückgängig")
                    }
                    Text("\(words) Wörter").font(.caption.monospacedDigit()).foregroundStyle(Brand.ink3)
                    Toggle(isOn: $preview) { Image(systemName: "eye") }.toggleStyle(.button).buttonStyle(.glass)
                }
                .padding(.horizontal, Space.l)
                .padding(.bottom, Space.s)
            }
        }
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                if let file = FileLoader.writeTemp(text, name: "\(name).md") {
                    ShareLink(item: file) { Image(systemName: "square.and.arrow.up") }
                }
                Button {
                    Task {
                        if !app.isDemo { _ = try? await API.shared.call("cloud/save_text", ["name": "\(name).md", "content": text, "folder": "Docs", "source": "docs"]) }
                        saved = "In StrawCloud gesichert"
                    }
                } label: { Image(systemName: "icloud.and.arrow.up") }
                Menu {
                    Section("KI-Helfer · 2 Einheiten") {
                        ForEach(Assist.docs) { a in
                            Button { Task { await assist(a.task, text) } } label: { Label(a.title, systemImage: a.symbol) }
                        }
                        Button { showWrite = true } label: { Label("Neuen Text schreiben lassen …", systemImage: "square.and.pencil") }
                    }
                    Section {
                        Button { renaming = true } label: { Label("Umbenennen", systemImage: "pencil") }
                        Button {
                            app.pendingPrompt = "Überarbeite meinen Text sprachlich und gib ihn als Word-Datei zurück:\n\n\(text)"
                            app.tab = .chat
                        } label: { Label("Im Chat als Word-Datei", systemImage: "bubble.left.and.text.bubble.right") }
                    }
                } label: {
                    if aiBusy { ProgressView() } else { Image(systemName: "sparkles") }
                }
                .disabled(aiBusy)
                .accessibilityLabel("KI-Helfer")
            }
        }
        .overlay(alignment: .top) { if let saved { Banner(kind: .success, text: saved).padding().onTapGesture { self.saved = nil } } }
        .alert("Text schreiben lassen", isPresented: $showWrite) {
            TextField("Worüber? z. B. Einladung zum Sommerfest", text: $writePrompt)
            Button("Abbrechen", role: .cancel) {}
            Button("Schreiben") { Task { await assist("write", writePrompt); writePrompt = "" } }
        } message: { Text("Der Text ersetzt den aktuellen Inhalt (rückgängig möglich).") }
        .alert("Dokument umbenennen", isPresented: $renaming) {
            TextField("Name", text: $name)
            Button("OK") {}
        }
    }

    private func assist(_ task: String, _ input: String) async {
        guard !input.trimmed.isEmpty else { return }
        aiBusy = true
        aiError = nil
        defer { aiBusy = false }
        do {
            let r = try await Assist.run(app: "docs", task: task, text: input, demo: app.isDemo)
            if let out = r["text"].string, !out.isEmpty {
                undo = text
                text = out
                preview = false
            }
        } catch { aiError = error.localizedDescription }
    }
}

// MARK: - StrawSheets (Tabelle mit Formeln)

struct SheetsAppView: View {
    @Environment(\.kit) private var kit
    @Environment(AppModel.self) private var app
    @AppStorage("sheets.data") private var stored = ""
    @State private var cells: [String: String] = [:]
    @State private var selected: String?
    @State private var edit = ""
    @State private var aiBusy = false
    @State private var aiError: String?
    @State private var undo: [String: String]?
    @State private var askTable = false
    @State private var askFormula = false
    @State private var aiPrompt = ""
    @State private var showChart = false
    @State private var importing = false
    private let cols = (0..<10).map { String(UnicodeScalar(65 + $0)!) }
    private let rows = Array(1...30)

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Text(selected ?? "–").font(.subheadline.monospaced().weight(.thin)).frame(width: 44)
                TextField("Wert oder Formel, z. B. =SUMME(A1:A5)", text: $edit)
                    .textInputAutocapitalization(.never).autocorrectionDisabled()
                    .onSubmit(commit)
                    .padding(.horizontal, 12).frame(height: 40).strawGlass(in: Capsule())
                Button("OK", action: commit).buttonStyle(.glassProminent).tint(kit.accent)
            }
            .padding(Space.m)
            if let aiError { Banner(kind: .error, text: aiError).padding(.horizontal, Space.m).onTapGesture { self.aiError = nil } }
            if let undo {
                HStack {
                    Text("Tabelle von der KI eingefügt.").font(.caption).foregroundStyle(Brand.ink3)
                    Spacer()
                    Button("Rückgängig") { cells = undo; self.undo = nil; save() }.font(.caption)
                }
                .padding(.horizontal, Space.l)
            }
            ScrollView([.horizontal, .vertical]) {
                Grid(horizontalSpacing: 0, verticalSpacing: 0) {
                    GridRow {
                        Text("").frame(width: 40, height: 30)
                        ForEach(cols, id: \.self) { c in Text(c).font(.caption.weight(.thin)).frame(width: 96, height: 30).background(Brand.fill) }
                    }
                    ForEach(rows, id: \.self) { r in
                        GridRow {
                            Text("\(r)").font(.caption.weight(.thin)).frame(width: 40, height: 34).background(Brand.fill)
                            ForEach(cols, id: \.self) { c in
                                let id = "\(c)\(r)"
                                Text(display(id))
                                    .font(.callout.monospacedDigit())
                                    .lineLimit(1)
                                    .frame(width: 96, height: 34, alignment: isNumber(display(id)) ? .trailing : .leading)
                                    .padding(.horizontal, 4)
                                    .background(selected == id ? kit.accent.opacity(0.18) : Color.clear)
                                    .overlay(Rectangle().stroke(Brand.line, lineWidth: 0.5))
                                    .contentShape(Rectangle())
                                    .onTapGesture { selected = id; edit = cells[id] ?? "" }
                            }
                        }
                    }
                }
            }
        }
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                Menu {
                    Section("KI-Helfer · 2 Einheiten") {
                        Button { aiPrompt = ""; askTable = true } label: { Label("Tabelle aus Beschreibung …", systemImage: "tablecells.badge.ellipsis") }
                        Button { aiPrompt = ""; askFormula = true } label: { Label("Formel für \(selected ?? "Zelle") …", systemImage: "function") }
                            .disabled(selected == nil)
                    }
                } label: { if aiBusy { ProgressView() } else { Image(systemName: "sparkles") } }
                .disabled(aiBusy)
                Button { showChart = true } label: { Image(systemName: "chart.bar.xaxis") }
                    .accessibilityLabel("Diagramm")
                Menu {
                    if let file = FileLoader.writeTemp(csv(), name: "Tabelle.csv") {
                        ShareLink(item: file) { Label("Als CSV teilen", systemImage: "square.and.arrow.up") }
                    }
                    Button { importing = true } label: { Label("CSV importieren", systemImage: "square.and.arrow.down") }
                    Button(role: .destructive) { undo = cells; cells = [:]; save() } label: { Label("Alles leeren", systemImage: "trash") }
                } label: { Image(systemName: "ellipsis.circle") }
            }
        }
        .alert("Tabelle beschreiben", isPresented: $askTable) {
            TextField("z. B. Haushaltsbuch Jan–März mit Summe", text: $aiPrompt)
            Button("Abbrechen", role: .cancel) {}
            Button("Erstellen") { Task { await makeTable() } }
        } message: { Text("Die KI füllt die Tabelle neu (rückgängig möglich).") }
        .alert("Formel für \(selected ?? "")", isPresented: $askFormula) {
            TextField("z. B. Durchschnitt von Spalte B", text: $aiPrompt)
            Button("Abbrechen", role: .cancel) {}
            Button("Vorschlagen") { Task { await makeFormula() } }
        }
        .sheet(isPresented: $showChart) { SheetChartView(series: chartSeries()).environment(\.kit, kit) }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.commaSeparatedText, .plainText, .text]) { r in
            guard case .success(let url) = r else { return }
            importCSV(url)
        }
        .onAppear { cells = (try? JSONDecoder().decode([String: String].self, from: Data(stored.utf8))) ?? [:] }
    }

    private func tableText() -> String {
        rows.compactMap { r in
            let vals = cols.map { cells["\($0)\(r)"] ?? "" }
            return vals.allSatisfy(\.isEmpty) ? nil : "Zeile \(r): " + zip(cols, vals).filter { !$0.1.isEmpty }.map { "\($0.0)\(r)=\($0.1)" }.joined(separator: ", ")
        }.joined(separator: "\n")
    }

    private func makeTable() async {
        let prompt = aiPrompt.trimmed
        guard !prompt.isEmpty else { return }
        aiBusy = true; aiError = nil
        defer { aiBusy = false }
        do {
            let r = try await Assist.run(app: "sheets", task: "table", text: prompt, demo: app.isDemo)
            let grid = r["data"]["rows"].array
            guard !grid.isEmpty else { aiError = "Die KI hat keine Tabelle geliefert."; return }
            undo = cells
            var next: [String: String] = [:]
            for (ri, row) in grid.prefix(rows.count).enumerated() {
                for (ci, v) in row.array.prefix(cols.count).enumerated() {
                    let val = v.string ?? v.double.map { $0 == $0.rounded() ? String(Int($0)) : String($0) } ?? ""
                    if !val.isEmpty { next["\(cols[ci])\(ri + 1)"] = val }
                }
            }
            cells = next
            save()
        } catch { aiError = error.localizedDescription }
    }

    private func makeFormula() async {
        guard let target = selected, !aiPrompt.trimmed.isEmpty else { return }
        aiBusy = true; aiError = nil
        defer { aiBusy = false }
        do {
            let text = "Tabelle:\n\(tableText())\n\nZielzelle: \(target)\nAufgabe: \(aiPrompt.trimmed)\nTrenne mehrere Argumente mit Semikolon."
            let r = try await Assist.run(app: "sheets", task: "formula", text: text, demo: app.isDemo)
            if let f = r["data"]["formula"].string, f.hasPrefix("=") {
                edit = f
                cells[target] = f
                save()
            } else {
                aiError = "Keine Formel erhalten."
            }
        } catch { aiError = error.localizedDescription }
    }

    private func importCSV(_ url: URL) {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let raw = try? String(contentsOf: url, encoding: .utf8) else { aiError = "Datei konnte nicht gelesen werden."; return }
        let sep: Character = raw.contains(";") ? ";" : (raw.contains("\t") ? "\t" : ",")
        undo = cells
        var next: [String: String] = [:]
        for (ri, line) in raw.split(whereSeparator: \.isNewline).prefix(rows.count).enumerated() {
            for (ci, v) in line.split(separator: sep, omittingEmptySubsequences: false).prefix(cols.count).enumerated() {
                let val = v.trimmingCharacters(in: CharacterSet(charactersIn: "\" "))
                if !val.isEmpty { next["\(cols[ci])\(ri + 1)"] = val }
            }
        }
        cells = next
        save()
    }

    /// Zahlen-Spalten (Kopf in Zeile 1) gegen die Beschriftung in Spalte A.
    private func chartSeries() -> [SheetChartView.Point] {
        var out: [SheetChartView.Point] = []
        for c in cols.dropFirst() {
            let header = display("\(c)1")
            for r in rows.dropFirst() {
                let label = display("A\(r)")
                guard !label.isEmpty, let v = Double(display("\(c)\(r)").replacingOccurrences(of: ",", with: ".")) else { continue }
                if label.lowercased().hasPrefix("summe") || label.lowercased().hasPrefix("gesamt") { continue }
                out.append(.init(label: label, series: header.isEmpty ? c : header, value: v, order: r))
            }
        }
        return out
    }

    private func commit() {
        guard let selected else { return }
        cells[selected] = edit.isEmpty ? nil : edit
        save()
    }

    private func save() {
        if let d = try? JSONEncoder().encode(cells) { stored = String(decoding: d, as: UTF8.self) }
    }

    private func display(_ id: String) -> String {
        guard let raw = cells[id] else { return "" }
        guard raw.hasPrefix("=") else { return raw }
        var engine = FormulaEngine(cells: cells)
        return engine.evaluate(raw)
    }

    private func isNumber(_ s: String) -> Bool { Double(s.replacingOccurrences(of: ",", with: ".")) != nil }

    private func csv() -> String {
        rows.map { r in cols.map { c in display("\(c)\(r)").replacingOccurrences(of: ";", with: ",") }.joined(separator: ";") }
            .filter { !$0.replacingOccurrences(of: ";", with: "").isEmpty }
            .joined(separator: "\n")
    }
}

/// Diagramm aus der Tabelle (Balken oder Linie, Farben aus dem Logo).
struct SheetChartView: View {
    struct Point: Identifiable, Hashable {
        var label: String
        var series: String
        var value: Double
        var order: Int
        var id: String { "\(series)-\(order)" }
    }
    @Environment(\.dismiss) private var dismiss
    var series: [Point]
    @State private var line = false

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: Space.l) {
                if series.isEmpty {
                    EmptyStateView(symbol: "chart.bar", title: "Keine Zahlen", text: "Schreibe Beschriftungen in Spalte A und Zahlen in die Spalten daneben, Überschriften in Zeile 1.")
                } else {
                    Picker("Art", selection: $line) { Text("Balken").tag(false); Text("Linie").tag(true) }.pickerStyle(.segmented)
                    Chart(series) { p in
                        if line {
                            LineMark(x: .value("Zeile", p.label), y: .value("Wert", p.value))
                                .foregroundStyle(by: .value("Reihe", p.series))
                                .interpolationMethod(.catmullRom)
                            PointMark(x: .value("Zeile", p.label), y: .value("Wert", p.value))
                                .foregroundStyle(by: .value("Reihe", p.series))
                        } else {
                            BarMark(x: .value("Zeile", p.label), y: .value("Wert", p.value))
                                .foregroundStyle(by: .value("Reihe", p.series))
                                .position(by: .value("Reihe", p.series))
                                .cornerRadius(4)
                        }
                    }
                    .chartForegroundStyleScale(range: Brand.chartColors)
                    .frame(minHeight: 280)
                }
                Spacer(minLength: 0)
            }
            .padding(Space.l)
            .navigationTitle("Diagramm")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

/// Formeln: SUMME/SUM, MITTELWERT/AVG, MIN, MAX, ANZAHL/COUNT, RUNDEN/ROUND, WENN/IF, Zellbezüge und + − × ÷ ^.
struct FormulaEngine {
    var cells: [String: String]
    private var depth = 0

    init(cells: [String: String]) { self.cells = cells }

    mutating func evaluate(_ formula: String) -> String {
        let v = value(of: String(formula.dropFirst()))
        guard let v else { return "#FEHLER" }
        if v == v.rounded() && abs(v) < 1e15 { return String(Int(v)) }
        return String(format: "%.4g", v).replacingOccurrences(of: ".", with: ",")
    }

    private mutating func value(of expr: String) -> Double? {
        depth += 1
        defer { depth -= 1 }
        guard depth < 30 else { return nil }
        var s = expr.uppercased().replacingOccurrences(of: " ", with: "")
        // Funktionen von innen nach außen auflösen
        let fn = try! NSRegularExpression(pattern: #"(SUMME|SUM|MITTELWERT|AVG|AVERAGE|MIN|MAX|ANZAHL|COUNT|RUNDEN|ROUND|WENN|IF)\(([^()]*)\)"#)
        while let m = fn.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) {
            let name = String(s[Range(m.range(at: 1), in: s)!])
            let args = String(s[Range(m.range(at: 2), in: s)!])
            let r = call(name, args)
            guard let r else { return nil }
            s.replaceSubrange(Range(m.range, in: s)!, with: "(\(r))")
        }
        // Zellbezüge ersetzen
        let ref = try! NSRegularExpression(pattern: #"[A-J][0-9]{1,2}"#)
        while let m = ref.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) {
            let id = String(s[Range(m.range, in: s)!])
            let v = cellValue(id) ?? 0
            s.replaceSubrange(Range(m.range, in: s)!, with: "(\(v))")
        }
        var arith = Arith(s.replacingOccurrences(of: ",", with: "."))
        return arith.parse()
    }

    private mutating func call(_ name: String, _ args: String) -> Double? {
        let parts = args.split(separator: ";").map(String.init)
        var values: [Double] = []
        for p in parts {
            if p.contains(":") {
                values += range(p).compactMap { cellValue($0) }
            } else if let v = value(of: p) {
                values.append(v)
            }
        }
        switch name {
        case "SUMME", "SUM": return values.reduce(0, +)
        case "MITTELWERT", "AVG", "AVERAGE": return values.isEmpty ? 0 : values.reduce(0, +) / Double(values.count)
        case "MIN": return values.min() ?? 0
        case "MAX": return values.max() ?? 0
        case "ANZAHL", "COUNT": return Double(values.count)
        case "RUNDEN", "ROUND":
            let digits = values.count > 1 ? values[1] : 0
            let f = pow(10, digits)
            return ((values.first ?? 0) * f).rounded() / f
        case "WENN", "IF":
            guard parts.count == 3 else { return nil }
            let cond = parts[0]
            let ops = [">=", "<=", "<>", ">", "<", "="]
            for op in ops where cond.contains(op) {
                let lr = cond.components(separatedBy: op)
                guard lr.count == 2, let l = value(of: lr[0]), let r = value(of: lr[1]) else { return nil }
                let ok: Bool
                switch op {
                case ">=": ok = l >= r
                case "<=": ok = l <= r
                case "<>": ok = l != r
                case ">": ok = l > r
                case "<": ok = l < r
                default: ok = l == r
                }
                return value(of: ok ? parts[1] : parts[2])
            }
            return nil
        default: return nil
        }
    }

    private func range(_ r: String) -> [String] {
        let ends = r.split(separator: ":").map(String.init)
        guard ends.count == 2, let a = ends[0].unicodeScalars.first, let b = ends[1].unicodeScalars.first,
              let r1 = Int(ends[0].dropFirst()), let r2 = Int(ends[1].dropFirst()) else { return [] }
        var out: [String] = []
        for c in min(a.value, b.value)...max(a.value, b.value) {
            for row in min(r1, r2)...max(r1, r2) { out.append("\(Character(UnicodeScalar(c)!))\(row)") }
        }
        return out
    }

    private mutating func cellValue(_ id: String) -> Double? {
        guard let raw = cells[id] else { return nil }
        if raw.hasPrefix("=") { return value(of: String(raw.dropFirst())) }
        return Double(raw.replacingOccurrences(of: ",", with: "."))
    }
}

/// Rechner für + − * / ^ und Klammern (ohne eval).
struct Arith {
    private let chars: [Character]
    private var i = 0
    init(_ s: String) { chars = Array(s.replacingOccurrences(of: "×", with: "*").replacingOccurrences(of: "÷", with: "/")) }

    mutating func parse() -> Double? {
        let v = expr()
        return i == chars.count ? v : nil
    }
    private mutating func expr() -> Double? {
        guard var v = term() else { return nil }
        while i < chars.count, chars[i] == "+" || chars[i] == "-" {
            let op = chars[i]; i += 1
            guard let r = term() else { return nil }
            v = op == "+" ? v + r : v - r
        }
        return v
    }
    private mutating func term() -> Double? {
        guard var v = power() else { return nil }
        while i < chars.count, chars[i] == "*" || chars[i] == "/" {
            let op = chars[i]; i += 1
            guard let r = power() else { return nil }
            v = op == "*" ? v * r : v / r
        }
        return v
    }
    private mutating func power() -> Double? {
        guard let b = unary() else { return nil }
        if i < chars.count, chars[i] == "^" { i += 1; guard let e = power() else { return nil }; return pow(b, e) }
        return b
    }
    private mutating func unary() -> Double? {
        if i < chars.count, chars[i] == "-" { i += 1; return unary().map { -$0 } }
        if i < chars.count, chars[i] == "+" { i += 1; return unary() }
        return atom()
    }
    private mutating func atom() -> Double? {
        if i < chars.count, chars[i] == "(" {
            i += 1
            let v = expr()
            guard i < chars.count, chars[i] == ")" else { return nil }
            i += 1
            return v
        }
        let start = i
        while i < chars.count, chars[i].isNumber || chars[i] == "." || chars[i] == "e" { i += 1 }
        return start < i ? Double(String(chars[start..<i])) : nil
    }
}
