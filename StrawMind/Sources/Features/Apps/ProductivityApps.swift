import SwiftUI
import QuickLook
import UniformTypeIdentifiers

// MARK: - StrawNotes

struct NotesAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var notes: [Note] = []
    @State private var editing: Note?
    @State private var query = ""

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 160), spacing: Space.m)], spacing: Space.m) {
                    ForEach(shown) { n in
                        Button { editing = n } label: {
                            VStack(alignment: .leading, spacing: 6) {
                                HStack {
                                    Text(n.title?.isEmpty == false ? n.title! : "Ohne Titel").font(.headline).lineLimit(2)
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
                            .background(noteColor(n.color).opacity(kit.scheme == .dark ? 0.22 : 0.35), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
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
        notes.filter { query.isEmpty || ($0.title ?? "").localizedCaseInsensitiveContains(query) || ($0.body ?? "").localizedCaseInsensitiveContains(query) }
            .sorted { ($0.pinned == true ? 1 : 0, $0.updated_date ?? "") > ($1.pinned == true ? 1 : 0, $1.updated_date ?? "") }
    }

    private func noteColor(_ c: String?) -> Color {
        switch c {
        case "pink": return Color(hex: 0xF9A8D4)
        case "blue": return Color(hex: 0x93C5FD)
        case "green": return Color(hex: 0x86EFAC)
        case "purple": return Color(hex: 0xC4B5FD)
        default: return Color(hex: 0xFDE68A)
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

    var body: some View {
        NavigationStack {
            Form {
                TextField("Titel", text: Binding(get: { note.title ?? "" }, set: { note.title = $0 })).font(.headline)
                TextField("Notiz", text: Binding(get: { note.body ?? "" }, set: { note.body = $0 }), axis: .vertical).lineLimit(8...40)
                TextField("Tags (mit Komma getrennt)", text: $tagText)
                Toggle("Anheften", isOn: Binding(get: { note.pinned ?? false }, set: { note.pinned = $0 }))
                Picker("Farbe", selection: Binding(get: { note.color ?? "yellow" }, set: { note.color = $0 })) {
                    Text("Gelb").tag("yellow"); Text("Rosa").tag("pink"); Text("Blau").tag("blue"); Text("Grün").tag("green"); Text("Lila").tag("purple")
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

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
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
                                Text(e.title).font(.headline)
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
                    Toggle("Ganztägig", isOn: $allDay)
                    if !allDay { DatePicker("Uhrzeit", selection: $time, displayedComponents: .hourAndMinute) }
                    Toggle("Erinnern (Mitteilung)", isOn: $remind)
                }
                .navigationTitle("Neuer Termin")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { adding = false } }
                    ToolbarItem(placement: .confirmationAction) { Button("Sichern") { Task { await add() } }.disabled(title.trimmed.isEmpty) }
                }
            }
            .presentationDetents([.medium])
        }
        .task { await load() }
    }

    private func key(_ d: Date) -> String {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f.string(from: d)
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

    var body: some View {
        ZStack {
            StyleBackground()
            List {
                Section {
                    HStack(spacing: Space.l) {
                        RingView(fraction: limitMB.map { Double(used) / Double($0 * 1_048_576) } ?? 0).frame(width: 54, height: 54)
                        VStack(alignment: .leading) {
                            Text(FileKind.size(used)).font(.title3.weight(.semibold))
                            Text(limitMB.map { "von \($0 >= 1024 ? "\($0 / 1024) GB" : "\($0) MB")" } ?? "unbegrenzt").font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if busy { ProgressView() }
                    }
                }
                if let error { Section { Banner(kind: .error, text: error) } }
                Section("Dateien") {
                    if files.isEmpty { Text("Noch keine Dateien.").foregroundStyle(.secondary) }
                    ForEach(files) { f in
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
        .toolbar { ToolbarItem(placement: .primaryAction) { Button { importing = true } label: { Image(systemName: "plus") } } }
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

    var body: some View {
        VStack(spacing: 0) {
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
                            .font(.body.monospaced().weight(.bold))
                            .buttonStyle(.glass)
                    }
                    Spacer()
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
                Button {
                    app.pendingPrompt = "Überarbeite meinen Text sprachlich und gib ihn als Word-Datei zurück:\n\n\(text)"
                    app.tab = .chat
                } label: { Image(systemName: "wand.and.stars") }
                .accessibilityLabel("Mit KI überarbeiten")
            }
        }
        .overlay(alignment: .top) { if let saved { Banner(kind: .success, text: saved).padding().onTapGesture { self.saved = nil } } }
    }
}

// MARK: - StrawSheets (Tabelle mit Formeln)

struct SheetsAppView: View {
    @Environment(\.kit) private var kit
    @AppStorage("sheets.data") private var stored = ""
    @State private var cells: [String: String] = [:]
    @State private var selected: String?
    @State private var edit = ""
    private let cols = (0..<10).map { String(UnicodeScalar(65 + $0)!) }
    private let rows = Array(1...30)

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Text(selected ?? "–").font(.subheadline.monospaced().weight(.bold)).frame(width: 44)
                TextField("Wert oder Formel, z. B. =SUMME(A1:A5)", text: $edit)
                    .textInputAutocapitalization(.never).autocorrectionDisabled()
                    .onSubmit(commit)
                    .padding(.horizontal, 12).frame(height: 40).strawGlass(in: Capsule())
                Button("OK", action: commit).buttonStyle(.glassProminent).tint(kit.accent)
            }
            .padding(Space.m)
            ScrollView([.horizontal, .vertical]) {
                Grid(horizontalSpacing: 0, verticalSpacing: 0) {
                    GridRow {
                        Text("").frame(width: 40, height: 30)
                        ForEach(cols, id: \.self) { c in Text(c).font(.caption.weight(.bold)).frame(width: 96, height: 30).background(Color.primary.opacity(0.06)) }
                    }
                    ForEach(rows, id: \.self) { r in
                        GridRow {
                            Text("\(r)").font(.caption.weight(.bold)).frame(width: 40, height: 34).background(Color.primary.opacity(0.06))
                            ForEach(cols, id: \.self) { c in
                                let id = "\(c)\(r)"
                                Text(display(id))
                                    .font(.callout.monospacedDigit())
                                    .lineLimit(1)
                                    .frame(width: 96, height: 34, alignment: isNumber(display(id)) ? .trailing : .leading)
                                    .padding(.horizontal, 4)
                                    .background(selected == id ? kit.accent.opacity(0.18) : Color.clear)
                                    .overlay(Rectangle().stroke(Color.primary.opacity(0.08), lineWidth: 0.5))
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
                if let file = FileLoader.writeTemp(csv(), name: "Tabelle.csv") {
                    ShareLink(item: file) { Image(systemName: "square.and.arrow.up") }
                }
                Button(role: .destructive) { cells = [:]; save() } label: { Image(systemName: "trash") }
            }
        }
        .onAppear { cells = (try? JSONDecoder().decode([String: String].self, from: Data(stored.utf8))) ?? [:] }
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
