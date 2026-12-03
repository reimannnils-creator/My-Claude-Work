import SwiftUI
import QuickLook

// Agent-Tab im Stil von Claude: ein einzelner Gesprächsverlauf pro Aufgabe.
// Der Agent arbeitet lange und mit vielen Werkzeugen; seine Schritte erscheinen als kompakte Zeilen,
// Dateien als Karten (HTML mit Vollbild-Vorschau). Keine Tabs, keine Extra-Menüs –
// nur der Verlauf oben links, die Modellauswahl oben in der Mitte und „Neu“ oben rechts.

struct AgentView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var list = AgentListModel()
    @State private var catalog = AgentModelCatalog()
    @State private var taskId: String?
    @State private var liveStart: String?
    @State private var startKey = UUID()
    @State private var showHistory = false

    var body: some View {
        NavigationStack {
            Group {
                if let taskId {
                    AgentChat(taskId: taskId, catalog: catalog, startLive: liveStart == taskId)
                        .id(taskId)
                } else {
                    AgentStart(list: list, catalog: catalog) { task in
                        liveStart = task.id
                        taskId = task.id
                    }
                    .id(startKey)
                }
            }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { showHistory = true } label: { Image(systemName: "line.3.horizontal") }
                        .badge(list.active.count)
                        .accessibilityLabel("Alle Aufgaben")
                }
                if taskId != nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { newTask() } label: { Image(systemName: "square.and.pencil") }
                            .accessibilityLabel("Neue Aufgabe")
                    }
                }
            }
        }
        .sheet(isPresented: $showHistory) {
            AgentHistorySheet(list: list) { id in
                showHistory = false
                if id == "new" { newTask() } else { taskId = id }
            }
            .environment(\.kit, kit)
        }
        .task {
            await catalog.load(demo: app.isDemo)
            await list.load(demo: app.isDemo)
        }
        .onChange(of: showHistory) { _, open in if open { Task { await list.load(demo: app.isDemo) } } }
        .onChange(of: app.openAgentId) { _, id in openFromLink(id) }
        .onAppear {
            openFromLink(app.openAgentId)
            if app.demo == "agentdetail" { taskId = DemoData.tasks.first?.id }
        }
    }

    private func openFromLink(_ id: String?) {
        guard let id else { return }
        app.openAgentId = nil
        if id == "new" { newTask() } else { taskId = id }
    }

    private func newTask() {
        taskId = nil
        startKey = UUID()
    }
}

// MARK: - Neue Aufgabe

/// Start: Logo mit „Agent“-Schriftzug, darunter nur die Eingabe.
struct AgentStart: View {
    @Environment(AppModel.self) private var app
    var list: AgentListModel
    var catalog: AgentModelCatalog
    var onCreated: (AgentTask) -> Void
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        ZStack {
            StyleBackground(glow: true)
            WelcomeBlock(
                title: "Was soll ich erledigen?",
                subtitle: "Ich plane, recherchiere, schreibe und baue – auch über Stunden. Wenn ich fertig bin, bekommst du eine Mitteilung.",
                badge: "Agent"
            )
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 7) {
                if app.kidsMode {
                    Banner(kind: .info, text: "Der Agent ist im Kindermodus ausgeschaltet.").padding(.horizontal, Space.bar)
                }
                if let error {
                    Banner(kind: .error, text: error).padding(.horizontal, Space.bar)
                }
                AgentInput(text: $text, placeholder: "Beschreibe die Aufgabe …", working: false, busy: busy, onSend: start, onStop: {})
            }
            .readableWidth()
        }
        .toolbar {
            ToolbarItem(placement: .principal) {
                AgentModelPicker(catalog: catalog, currentId: catalog.currentId) { m in
                    catalog.selected = m.id
                } onLocked: {
                    app.showPaywall = true
                }
            }
        }
        .disabled(app.kidsMode)
    }

    private func start() {
        let goal = text.trimmed
        guard !goal.isEmpty, !busy else { return }
        busy = true
        error = nil
        Task {
            defer { busy = false }
            do {
                let t = try await list.create(goal: goal, model: catalog.models.isEmpty ? nil : catalog.currentId, demo: app.isDemo)
                text = ""
                await AgentWatcher.requestIfNeeded()
                onCreated(t)
            } catch let e as APIError where e.isLimit {
                error = e.message
                app.showPaywall = e.code == "plan"
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

// MARK: - Eingabe

/// Eingabeleiste des Agenten: gleiche Kapsel wie im Chat. Während der Agent arbeitet,
/// wird der Knopf rechts zum Stopp – eine neue Nachricht setzt die Arbeit fort.
struct AgentInput: View {
    @Binding var text: String
    var placeholder: String
    var working: Bool
    var busy: Bool
    var onSend: () -> Void
    var onStop: () -> Void
    @FocusState private var focused: Bool

    var body: some View {
        InputCapsule {
            Color.clear.frame(width: 6, height: 1)
        } field: {
            TextField(placeholder, text: $text, axis: .vertical)
                .lineLimit(1...6)
                .focused($focused)
                .padding(.vertical, 6)
        } trailing: {
            if busy {
                ProgressView().frame(width: 36, height: 36)
            } else if working && text.trimmed.isEmpty {
                Button(action: onStop) { CapsuleIcon(symbol: "stop.fill", filled: true) }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Agent stoppen")
            } else {
                Button(action: onSend) {
                    CapsuleIcon(symbol: "arrow.up", filled: true).opacity(text.trimmed.isEmpty ? 0.3 : 1)
                }
                .buttonStyle(.plain)
                .disabled(text.trimmed.isEmpty)
                .accessibilityLabel("Senden")
            }
        }
        .padding(.horizontal, Space.bar)
        .padding(.bottom, Space.s)
    }
}

// MARK: - Modellauswahl

/// Modellauswahl oben in der Mitte (wie bei Claude). Pro-Modelle sind markiert und haben ein eigenes Tageslimit.
struct AgentModelPicker: View {
    var catalog: AgentModelCatalog
    var currentId: String
    var onPick: (AgentModelOption) -> Void
    var onLocked: () -> Void

    var body: some View {
        Menu {
            ForEach(catalog.groups, id: \.0) { group, items in
                Section(group) {
                    ForEach(items) { m in
                        Button {
                            if m.isAllowed { onPick(m) } else { onLocked() }
                        } label: {
                            if m.id == currentId {
                                Label(title(m), systemImage: "checkmark")
                            } else if !m.isAllowed {
                                Label(title(m), systemImage: "lock")
                            } else {
                                Text(title(m))
                            }
                        }
                    }
                }
            }
            Section {
                Text(catalog.proInfo)
            }
        } label: {
            HStack(spacing: 4) {
                Text(catalog.option(currentId)?.shortLabel ?? "Modell")
                    .font(.subheadline.weight(.light))
                if catalog.option(currentId)?.isPro == true {
                    Text("PRO")
                        .font(.system(size: 8, weight: .semibold))
                        .foregroundStyle(Brand.berry)
                        .padding(.horizontal, 4).padding(.vertical, 1)
                        .background(Brand.blush.opacity(0.6), in: Capsule())
                }
                Image(systemName: "chevron.down").font(.system(size: 9, weight: .semibold))
            }
            .foregroundStyle(Brand.ink)
            .padding(.horizontal, 12)
            .frame(height: 30)
            .contentShape(Capsule())
        }
        .accessibilityLabel("Modell: \(catalog.option(currentId)?.label ?? "Standard")")
    }

    private func title(_ m: AgentModelOption) -> String {
        let cost = m.units.map { " · \($0) E/Schritt" } ?? ""
        return m.label + cost + (m.isAllowed ? "" : " · ab Plus")
    }
}

// MARK: - Gespräch

/// Eine Aufgabe als Gespräch.
struct AgentChat: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var model: AgentDetailModel
    var catalog: AgentModelCatalog
    var startLive: Bool
    @State private var text = ""
    @State private var openFile: AgentFile?
    @State private var preview: HTMLDoc?
    @State private var confirmDelete = false

    init(taskId: String, catalog: AgentModelCatalog, startLive: Bool) {
        _model = State(initialValue: AgentDetailModel(taskId: taskId, demo: ProcessInfo.processInfo.arguments.contains("-SMDemo")))
        self.catalog = catalog
        self.startLive = startLive
    }

    var body: some View {
        let items = AgentTimeline.build(task: model.task, events: model.events)
        ZStack {
            StyleBackground(glow: true)
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: Space.l) {
                        ForEach(items) { item in
                            row(item)
                        }
                        if let task = model.task, task.state.isActive, task.state != .waiting {
                            WorkingRow(task: task, live: model.liveRunning)
                        }
                        Color.clear.frame(height: 4).id("bottom")
                    }
                    .padding(.horizontal, Space.l)
                    .padding(.top, Space.m)
                    .readableWidth()
                }
                .defaultScrollAnchor(.bottom)
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: model.events.count) { _, _ in withAnimation(.smooth) { proxy.scrollTo("bottom", anchor: .bottom) } }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 7) {
                if let task = model.task, task.state == .paused || task.state == .failed {
                    pausedBar(task)
                }
                if let error = model.error {
                    Banner(kind: .error, text: error).padding(.horizontal, Space.bar)
                }
                AgentInput(text: $text, placeholder: placeholder, working: model.task?.state.isWorking == true, busy: model.busy, onSend: send) {
                    Task { await model.control("stop") }
                }
            }
            .readableWidth()
        }
        .toolbar {
            ToolbarItem(placement: .principal) {
                AgentModelPicker(catalog: catalog, currentId: model.task?.model ?? catalog.defaultId) { m in
                    Task { await model.setModel(m.id) }
                } onLocked: {
                    app.showPaywall = true
                }
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    if let r = model.task?.result, !r.isEmpty {
                        ShareLink(item: r) { Label("Ergebnis teilen", systemImage: "square.and.arrow.up") }
                    }
                    if let s = model.task?.state, s == .paused || s == .stopped || s == .failed {
                        Button { Task { await model.control("resume", extraSteps: 200) } } label: { Label("Fortsetzen (+200 Schritte)", systemImage: "play") }
                    }
                    Button(role: .destructive) { confirmDelete = true } label: { Label("Löschen", systemImage: "trash") }
                } label: {
                    Image(systemName: "ellipsis")
                }
            }
        }
        .task {
            AgentWatcher.visibleTaskId = model.taskId
            if startLive && !model.demo { Task { await model.runLive() } }
            await model.watch()
        }
        .onDisappear { if AgentWatcher.visibleTaskId == model.taskId { AgentWatcher.visibleTaskId = nil } }
        .sheet(item: $openFile) { f in AgentFileSheet(file: f, model: model).environment(\.kit, kit) }
        .fullScreenCover(item: $preview) { doc in HTMLFullscreen(title: doc.title, html: doc.html) }
        .confirmationDialog("Aufgabe löschen?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Löschen", role: .destructive) { Task { await model.control("delete"); app.openAgentId = "new" } }
        } message: { Text("Verlauf und Arbeitsordner werden gelöscht. Exportierte Dateien in StrawCloud bleiben.") }
    }

    private var placeholder: String {
        switch model.task?.state {
        case .waiting: return "Antwort an den Agenten"
        case .done, .stopped: return "Weiter mit einer neuen Anweisung …"
        default: return "Nachricht an den Agenten"
        }
    }

    private func send() {
        let t = text.trimmed
        guard !t.isEmpty else { return }
        text = ""
        Task {
            await model.send(t)
            if !model.demo { await model.runLive() }
        }
    }

    private func open(path: String) {
        Task {
            guard let f = await model.loadFile(path) else { return }
            if FileKind.isHTML(path), let html = f.content {
                preview = HTMLDoc(title: (path as NSString).lastPathComponent, html: html)
            } else {
                openFile = f
            }
        }
    }

    // MARK: Zeilen

    @ViewBuilder
    private func row(_ item: AgentTimeline.Item) -> some View {
        switch item.kind {
        case .user(let text):
            HStack {
                Spacer(minLength: 48)
                Text(text)
                    .foregroundStyle(Brand.ink)
                    .padding(.horizontal, 13)
                    .padding(.vertical, 9)
                    .background(kit.userBubble, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .textSelection(.enabled)
            }
        case .text(let md):
            MarkdownView(text: md)
                .frame(maxWidth: .infinity, alignment: .leading)
        case .tools(let steps, let active):
            ToolGroup(steps: steps, active: active) { path in open(path: path) }
        case .plan(let todos):
            PlanCard(todos: todos, working: model.task?.state.isWorking == true)
        case .status(let text, let symbol):
            Label(text, systemImage: symbol)
                .font(.caption)
                .foregroundStyle(Brand.ink3)
                .frame(maxWidth: .infinity)
        case .error(let text):
            Label(text, systemImage: "exclamationmark.triangle")
                .font(.caption)
                .foregroundStyle(Brand.berry)
                .frame(maxWidth: .infinity, alignment: .leading)
        case .question(let q, let open):
            if open {
                QuestionCard(question: q) { answer in text = ""; Task { await model.send(answer); if !model.demo { await model.runLive() } } }
            } else {
                Label(q.question ?? "Frage", systemImage: "questionmark.bubble")
                    .font(.subheadline)
                    .foregroundStyle(kit.secondaryText)
            }
        case .answer(let md, let paths, let deliverables):
            VStack(alignment: .leading, spacing: Space.m) {
                if !md.isEmpty { MarkdownView(text: md) }
                ForEach(paths, id: \.self) { p in
                    AgentFileCard(path: p, size: model.files.first { $0.path == p }?.size) { open(path: p) }
                }
                ForEach(deliverables, id: \.name) { d in DeliverableRow(item: d) }
                HStack(spacing: Space.l) {
                    Button { UIPasteboard.general.string = md } label: { Image(systemName: "doc.on.doc") }
                        .accessibilityLabel("Kopieren")
                    ShareLink(item: md) { Image(systemName: "square.and.arrow.up") }
                }
                .font(.footnote)
                .foregroundStyle(Brand.ink3)
                .buttonStyle(.borderless)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func pausedBar(_ task: AgentTask) -> some View {
        HStack(spacing: Space.m) {
            Image(systemName: task.state.symbol).foregroundStyle(Brand.ink2)
            Text(task.last_error ?? task.state.label).font(.caption).foregroundStyle(Brand.ink2).lineLimit(2)
            Spacer(minLength: 4)
            Button("Fortsetzen") { Task { await model.control("resume", extraSteps: 200); if !model.demo { await model.runLive() } } }
                .font(.caption.weight(.light))
                .buttonStyle(.glass)
        }
        .padding(.horizontal, Space.m)
        .padding(.vertical, 8)
        .background(Brand.lightYellow.opacity(0.7), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .padding(.horizontal, Space.bar)
    }
}

/// HTML-Inhalt für die Vollbild-Vorschau.
struct HTMLDoc: Identifiable {
    var id = UUID()
    var title: String
    var html: String
}

extension FileKind {
    static func isHTML(_ path: String) -> Bool {
        let ext = (path as NSString).pathExtension.lowercased()
        return ext == "html" || ext == "htm"
    }
}

// MARK: - Verlauf aufbereiten

/// Macht aus den Ereignissen des Agenten einen Gesprächsverlauf.
enum AgentTimeline {
    struct Step: Identifiable, Hashable {
        var id: String
        var tool: String
        var label: String
        var args: String
        var result: String?
        var ok: Bool?
        var path: String?
    }

    enum Kind {
        case user(String)
        case text(String)
        case tools([Step], active: Bool)
        case plan([AgentTodo])
        case status(String, String)
        case error(String)
        case question(AgentQuestion, open: Bool)
        case answer(String, [String], [AgentDeliverable])
    }

    struct Item: Identifiable {
        var id: String
        var kind: Kind
    }

    static func build(task: AgentTask?, events: [AgentEvent]) -> [Item] {
        var items: [Item] = []
        if let goal = task?.goal, !goal.isEmpty { items.append(Item(id: "goal", kind: .user(goal))) }
        let sorted = events.sorted { ($0.seq ?? 0) < ($1.seq ?? 0) }
        let doneTexts = Set(sorted.filter { $0.kind == "done" }.compactMap { $0.detail?.trimmed }.filter { !$0.isEmpty })
        let lastPlan = sorted.last { $0.kind == "plan" }?.id
        let lastQuestion = sorted.last { $0.kind == "question" }?.id
        let lastDone = sorted.last { $0.kind == "done" }?.id

        for e in sorted {
            switch e.kind {
            case "user":
                items.append(Item(id: e.id, kind: .user(e.detail ?? e.title ?? "")))
            case "thought":
                let t = (e.detail ?? e.title ?? "").trimmed
                if t.isEmpty || doneTexts.contains(t) { continue }
                items.append(Item(id: e.id, kind: .text(t)))
            case "tool":
                let step = Step(id: e.id, tool: e.tool ?? "", label: label(for: e), args: e.detail ?? "", result: nil, ok: nil, path: path(in: e.detail))
                if case .tools(var steps, _)? = items.last?.kind {
                    steps.append(step)
                    items[items.count - 1].kind = .tools(steps, active: false)
                } else {
                    items.append(Item(id: "g-\(e.id)", kind: .tools([step], active: false)))
                }
            case "result", "error":
                if let tool = e.tool, case .tools(var steps, _)? = items.last?.kind,
                   let i = steps.lastIndex(where: { $0.tool == tool && $0.result == nil }) {
                    steps[i].result = e.detail
                    steps[i].ok = e.kind == "result"
                    items[items.count - 1].kind = .tools(steps, active: false)
                } else if e.kind == "error" {
                    items.append(Item(id: e.id, kind: .error(e.detail?.isEmpty == false ? "\(e.title ?? "Fehler"): \(e.detail!.prefix(200))" : (e.title ?? "Fehler"))))
                }
            case "plan":
                guard e.id == lastPlan else { continue }
                let todos = task?.todos ?? parseTodos(e.detail)
                if !todos.isEmpty { items.append(Item(id: e.id, kind: .plan(todos))) }
            case "question":
                let q = e.data?.decode(AgentQuestion.self) ?? AgentQuestion(question: e.detail, options: nil)
                let open = e.id == lastQuestion && task?.state == .waiting
                items.append(Item(id: e.id, kind: .question(open ? (task?.pending_question ?? q) : q, open: open)))
            case "done":
                let isLast = e.id == lastDone
                items.append(Item(id: e.id, kind: .answer(e.detail ?? "", isLast ? (task?.result_paths ?? []) : [], isLast ? (task?.deliverables ?? []) : [])))
            case "status":
                let title = e.title ?? ""
                if title == "Aufgabe angelegt" || title.isEmpty { continue }
                items.append(Item(id: e.id, kind: .status(title, statusSymbol(title))))
            default:
                continue
            }
        }
        // Die letzte Werkzeug-Gruppe ist „aktiv“, solange der Agent arbeitet.
        if task?.state.isWorking == true, let i = items.lastIndex(where: { if case .tools = $0.kind { return true }; return false }), i == items.count - 1,
           case .tools(let steps, _) = items[i].kind {
            items[i].kind = .tools(steps, active: true)
        }
        return items
    }

    private static func label(for e: AgentEvent) -> String {
        let base = e.title ?? e.tool ?? "Werkzeug"
        return base
    }

    /// Pfad aus den Argumenten (für Datei-Werkzeuge).
    static func path(in args: String?) -> String? {
        guard let args, let data = args.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return obj["path"] as? String
    }

    /// Kurze Zusammenfassung der Argumente („beliebteste KI Lern-Apps“, „vergleich.csv“ …).
    static func summary(of args: String) -> String {
        guard let data = args.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return String(args.prefix(80)) }
        for key in ["query", "url", "path", "task", "title", "name", "expression", "prompt", "to", "question", "text"] {
            if let v = obj[key] as? String, !v.isEmpty { return String(v.prefix(80)) }
        }
        if let v = obj.values.compactMap({ $0 as? String }).first { return String(v.prefix(80)) }
        return ""
    }

    private static func parseTodos(_ text: String?) -> [AgentTodo] {
        guard let text else { return [] }
        return text.split(separator: "\n").enumerated().map { i, line in
            let l = String(line)
            let status = l.hasPrefix("✓") ? "done" : l.hasPrefix("▸") ? "in_progress" : "pending"
            return AgentTodo(id: i, text: String(l.dropFirst(2)), status: status)
        }
    }

    private static func statusSymbol(_ title: String) -> String {
        if title.hasPrefix("Modell") { return "cpu" }
        if title.hasPrefix("Pausiert") || title.hasPrefix("Von dir pausiert") { return "pause.circle" }
        if title.hasPrefix("Wartet") || title.hasPrefix("Pause") { return "moon.zzz" }
        if title.hasPrefix("Von dir beendet") { return "stop.circle" }
        if title.hasPrefix("Fortgesetzt") || title.hasPrefix("Arbeit wird") { return "play.circle" }
        if title.hasPrefix("Verlauf") { return "text.badge.minus" }
        return "info.circle"
    }

    static func symbol(for tool: String) -> String {
        switch tool {
        case "web_search": return "magnifyingglass"
        case "fetch_url": return "safari"
        case "file_write", "file_edit": return "square.and.pencil"
        case "file_read", "file_list": return "doc.text.magnifyingglass"
        case "calculate": return "function"
        case "generate_image": return "photo"
        case "write_slides": return "rectangle.on.rectangle"
        case "export_file": return "square.and.arrow.up.on.square"
        case "delegate": return "person.2"
        case "send_email": return "envelope"
        case "create_app": return "app.badge"
        case "create_widget": return "square.grid.3x3.square"
        case "todo_write", "update_plan": return "checklist"
        case "ask_user": return "questionmark.bubble"
        case "wait": return "moon.zzz"
        case "finish": return "flag.checkered"
        default: return "wrench.and.screwdriver"
        }
    }
}

// MARK: - Bausteine

/// Werkzeug-Schritte als kompakte Zeilen in einem Kasten. Lange Gruppen zeigen nur die letzten Schritte.
struct ToolGroup: View {
    var steps: [AgentTimeline.Step]
    var active: Bool
    var onOpen: (String) -> Void
    @State private var showAll = false
    @State private var expanded: String?

    private let visible = 4

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if steps.count > visible && !showAll {
                Button { withAnimation(.snappy) { showAll = true } } label: {
                    Label("\(steps.count - visible) weitere Schritte", systemImage: "chevron.up")
                        .font(.caption)
                        .foregroundStyle(Brand.ink3)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.plain)
                Divider().opacity(0.5)
            }
            let shown = showAll ? steps : Array(steps.suffix(visible))
            ForEach(Array(shown.enumerated()), id: \.element.id) { i, s in
                stepRow(s, running: active && s.id == steps.last?.id && s.result == nil)
                if i < shown.count - 1 { Divider().opacity(0.5).padding(.leading, 38) }
            }
        }
        .background(Brand.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func stepRow(_ s: AgentTimeline.Step, running: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Button { withAnimation(.snappy) { expanded = expanded == s.id ? nil : s.id } } label: {
                HStack(spacing: 10) {
                    Group {
                        if running {
                            ProgressView().controlSize(.mini)
                        } else {
                            Image(systemName: s.ok == false ? "exclamationmark.triangle" : AgentTimeline.symbol(for: s.tool))
                                .font(.system(size: 12, weight: .regular))
                                .foregroundStyle(s.ok == false ? Brand.berry : Brand.ink2)
                        }
                    }
                    .frame(width: 18)
                    Text(s.label.replacingOccurrences(of: " – erledigt", with: ""))
                        .font(.footnote.weight(.light))
                        .foregroundStyle(Brand.ink)
                        .lineLimit(1)
                        .layoutPriority(1)
                    let sum = AgentTimeline.summary(of: s.args)
                    if !sum.isEmpty {
                        Text(sum).font(.footnote).foregroundStyle(Brand.ink3).lineLimit(1)
                    }
                    Spacer(minLength: 4)
                    if s.tool == "create_widget", s.ok != false {
                        Text("Ansehen")
                            .font(.caption2.weight(.light))
                            .padding(.horizontal, 8).padding(.vertical, 3)
                            .background(Brand.lightYellow, in: Capsule())
                            .onTapGesture { DeepLink.open(URL(string: "strawmind://apps/widgetgen")!) }
                    }
                    if let p = s.path, FileKind.isHTML(p), s.ok != false {
                        Text("Vorschau")
                            .font(.caption2.weight(.light))
                            .padding(.horizontal, 8).padding(.vertical, 3)
                            .background(Color.white, in: Capsule())
                            .onTapGesture { onOpen(p) }
                    }
                    Image(systemName: "chevron.right")
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(Brand.ink3)
                        .rotationEffect(.degrees(expanded == s.id ? 90 : 0))
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if expanded == s.id {
                VStack(alignment: .leading, spacing: 6) {
                    if !s.args.isEmpty {
                        Text(s.args.prefix(1200))
                            .font(.caption2.monospaced())
                            .foregroundStyle(Brand.ink2)
                            .textSelection(.enabled)
                    }
                    if let r = s.result, !r.isEmpty {
                        Divider().opacity(0.5)
                        Text(r.prefix(2000))
                            .font(.caption2)
                            .foregroundStyle(Brand.ink2)
                            .textSelection(.enabled)
                    }
                    if let p = s.path {
                        Button { onOpen(p) } label: { Label("Datei öffnen", systemImage: FileKind.symbol(for: p)) }
                            .font(.caption.weight(.light))
                            .buttonStyle(.glass)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.bottom, 10)
                .padding(.leading, 28)
            }
        }
    }
}

/// Plan des Agenten als kleine Checkliste.
struct PlanCard: View {
    var todos: [AgentTodo]
    var working: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Plan · \(todos.filter(\.isDone).count) von \(todos.count)")
                .font(.caption.weight(.light))
                .foregroundStyle(Brand.ink3)
            ForEach(todos) { t in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Image(systemName: t.isDone ? "checkmark.circle" : t.isActive ? "circle.dotted" : "circle")
                        .font(.system(size: 12, weight: .regular))
                        .foregroundStyle(t.isActive ? Brand.magenta : Brand.ink2)
                        .symbolEffect(.rotate, isActive: t.isActive && working)
                    Text(t.text)
                        .font(.footnote)
                        .strikethrough(t.isDone, color: Brand.ink3)
                        .foregroundStyle(t.isDone ? Brand.ink3 : Brand.ink)
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Brand.line, lineWidth: 1))
    }
}

/// „Arbeitet …“ am Ende des Verlaufs.
struct WorkingRow: View {
    var task: AgentTask
    var live: Bool

    var body: some View {
        HStack(spacing: 10) {
            if task.state.isWorking {
                ThinkingDots()
            } else {
                Image(systemName: task.state.symbol).font(.caption).foregroundStyle(Brand.ink3)
            }
            VStack(alignment: .leading, spacing: 1) {
                Text(headline).font(.footnote.weight(.light)).foregroundStyle(Brand.ink)
                Text(task.state.isWorking ? "Schritt \(task.step_count ?? 0) · du kannst die App schließen" : task.state.label)
                    .font(.caption2)
                    .foregroundStyle(Brand.ink3)
            }
        }
        .padding(.vertical, 4)
    }

    private var headline: String {
        if let t = task.todos?.first(where: \.isActive)?.text { return t }
        switch task.state {
        case .queued: return live ? "Startet …" : "In der Warteschlange"
        case .sleeping: return "Macht eine Pause und arbeitet später weiter"
        case .paused: return "Pausiert"
        default: return "Arbeitet …"
        }
    }
}

/// Datei-Karte (Ergebnis des Agenten). HTML öffnet als Vollbild-Vorschau.
struct AgentFileCard: View {
    var path: String
    var size: Int?
    var onOpen: () -> Void

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: 12) {
                Image(systemName: FileKind.symbol(for: path))
                    .font(.system(size: 16, weight: .light))
                    .foregroundStyle(Brand.ink)
                    .frame(width: 40, height: 40)
                    .background(Brand.lightYellow.opacity(0.8), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text((path as NSString).lastPathComponent).font(.subheadline.weight(.light)).foregroundStyle(Brand.ink).lineLimit(1)
                    Text(FileKind.isHTML(path) ? "Webseite · Vollbild-Vorschau" : FileKind.size(size))
                        .font(.caption2).foregroundStyle(Brand.ink3)
                }
                Spacer(minLength: 4)
                Image(systemName: FileKind.isHTML(path) ? "arrow.up.left.and.arrow.down.right" : "chevron.right")
                    .font(.caption).foregroundStyle(Brand.ink3)
            }
            .padding(10)
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Brand.line, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// Frage des Agenten mit Antwort-Knöpfen.
struct QuestionCard: View {
    @Environment(\.kit) private var kit
    var question: AgentQuestion
    var onAnswer: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Label("Der Agent fragt", systemImage: "questionmark.bubble").font(.footnote.weight(.light)).foregroundStyle(Brand.berry)
            Text(question.question ?? "").font(.subheadline)
            if let options = question.options, !options.isEmpty {
                GlassEffectContainer(spacing: 6) {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(options, id: \.self) { o in
                            Button { onAnswer(o) } label: { Text(o).font(.subheadline.weight(.light)).frame(maxWidth: .infinity, alignment: .leading) }
                                .buttonStyle(.glass)
                        }
                    }
                }
            }
            Text("Oder schreib unten eine eigene Antwort.").font(.caption2).foregroundStyle(kit.secondaryText)
        }
        .padding(12)
        .background(Brand.blush.opacity(0.28), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

/// Exportiertes Ergebnis (Datei in StrawCloud oder Präsentation).
struct DeliverableRow: View {
    var item: AgentDeliverable
    @State private var preview: URL?
    @State private var presentation: String?
    @State private var loading = false

    var body: some View {
        Button {
            if let p = item.presentation_id { presentation = p; return }
            Task {
                loading = true
                preview = try? await FileLoader.download(fileId: item.file_id, name: item.name)
                loading = false
            }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: item.presentation_id != nil ? "rectangle.on.rectangle" : FileKind.symbol(for: item.name))
                    .font(.system(size: 16, weight: .light))
                    .foregroundStyle(Brand.ink)
                    .frame(width: 40, height: 40)
                    .background(Brand.blush.opacity(0.5), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.name).font(.subheadline.weight(.light)).lineLimit(1)
                    Text(item.slides.map { "\($0) Folien" } ?? FileKind.size(item.size)).font(.caption2).foregroundStyle(Brand.ink3)
                }
                Spacer()
                if loading { ProgressView() } else { Image(systemName: "arrow.down.circle").foregroundStyle(Brand.ink2) }
            }
            .padding(10)
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Brand.line, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .quickLookPreview($preview)
        .sheet(item: Binding(get: { presentation.map { IdentifiedString(id: $0) } }, set: { presentation = $0?.id })) { p in
            PresentationSheet(presentationId: p.id)
        }
    }
}

struct IdentifiedString: Identifiable { var id: String }

/// Datei aus dem Arbeitsordner ansehen (HTML öffnet stattdessen im Vollbild).
struct AgentFileSheet: View {
    @Environment(\.dismiss) private var dismiss
    var file: AgentFile
    var model: AgentDetailModel
    @State private var full: AgentFile?

    var body: some View {
        NavigationStack {
            Group {
                if let f = full {
                    if let url = f.url, f.content == nil || f.content?.isEmpty == true {
                        ScrollView { RemoteImage(url: url, contentMode: .fit).padding() }
                    } else if f.path.hasSuffix(".md") || f.path.hasSuffix(".txt") {
                        ScrollView { MarkdownView(text: f.content ?? "").padding() }
                    } else {
                        ScrollView([.vertical, .horizontal]) {
                            Text(f.content ?? "").font(.caption.monospaced()).textSelection(.enabled).padding()
                        }
                    }
                } else {
                    ProgressView()
                }
            }
            .navigationTitle(file.path)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Fertig") { dismiss() } }
                if let c = full?.content {
                    ToolbarItem(placement: .primaryAction) { ShareLink(item: c) { Image(systemName: "square.and.arrow.up") } }
                }
            }
        }
        .task {
            if file.content != nil { full = file } else { full = await model.loadFile(file.path) }
        }
    }
}

// MARK: - Verlauf aller Aufgaben

struct AgentHistorySheet: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    var list: AgentListModel
    var onOpen: (String) -> Void

    var body: some View {
        NavigationStack {
            List {
                if let error = list.error { Banner(kind: .error, text: error).listRowBackground(Color.clear) }
                if !list.active.isEmpty {
                    Section("Läuft gerade") { ForEach(list.active) { t in row(t) } }
                }
                if !list.finished.isEmpty {
                    Section("Abgeschlossen") { ForEach(list.finished) { t in row(t) } }
                }
                if list.tasks.isEmpty && !list.loading {
                    Text("Noch keine Aufgaben.").foregroundStyle(Brand.ink3)
                }
            }
            .listStyle(.insetGrouped)
            .brandListBackground()
            .refreshable { await list.load(demo: app.isDemo) }
            .navigationTitle("Aufgaben")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
                ToolbarItem(placement: .topBarLeading) {
                    Button { onOpen("new") } label: { Image(systemName: "square.and.pencil") }.accessibilityLabel("Neue Aufgabe")
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func row(_ t: AgentTask) -> some View {
        Button { onOpen(t.id) } label: {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: t.state.symbol.replacingOccurrences(of: ".fill", with: ""))
                    .font(.footnote)
                    .foregroundStyle(t.state == .waiting ? Brand.berry : Brand.ink2)
                    .frame(width: 18)
                    .symbolEffect(.pulse, isActive: t.state == .running)
                VStack(alignment: .leading, spacing: 2) {
                    Text(t.displayTitle).font(.subheadline.weight(.light)).foregroundStyle(Brand.ink).lineLimit(1)
                    Text(subtitle(t)).font(.caption).foregroundStyle(Brand.ink3).lineLimit(1)
                }
                Spacer(minLength: 4)
                Text(ISO.relative(t.updated_date)).font(.caption2).foregroundStyle(Brand.ink3)
            }
        }
        .swipeActions(edge: .trailing) {
            Button(role: .destructive) {
                Task {
                    _ = try? await API.shared.call("agent/delete", ["id": t.id])
                    list.tasks.removeAll { $0.id == t.id }
                }
            } label: { Label("Löschen", systemImage: "trash") }
        }
    }

    private func subtitle(_ t: AgentTask) -> String {
        if t.state == .waiting, let q = t.pending_question?.question { return "Frage: \(q)" }
        if let current = t.todos?.first(where: \.isActive) { return current.text }
        return t.state.label
    }
}
