import SwiftUI
import QuickLook

/// Eine Aufgabe live: Verlauf jedes Schritts, Plan, Arbeitsordner, Ergebnis – und jederzeit Nachrichten an den Agenten.
struct AgentDetailView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var model: AgentDetailModel
    @State private var tab = Pane.timeline
    @State private var message = ""
    @State private var openFile: AgentFile?
    @State private var confirmStop = false
    @State private var confirmDelete = false
    @Environment(\.dismiss) private var dismiss

    enum Pane: String, CaseIterable, Identifiable {
        case timeline = "Verlauf", plan = "Plan", files = "Dateien", result = "Ergebnis"
        var id: String { rawValue }
    }

    init(taskId: String) {
        _model = State(initialValue: AgentDetailModel(taskId: taskId, demo: ProcessInfo.processInfo.arguments.contains("-SMDemo")))
    }

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: Space.l) {
                        if let task = model.task {
                            header(task)
                            if task.state == .waiting, let q = task.pending_question { QuestionCard(question: q) { answer in Task { await model.send(answer) } } }
                            if task.state == .paused, let err = task.last_error { pausedCard(err) }
                        } else {
                            ProgressView().frame(maxWidth: .infinity).padding(.top, 80)
                        }
                        Picker("Ansicht", selection: $tab) {
                            ForEach(Pane.allCases) { s in Text(s.rawValue).tag(s) }
                        }
                        .pickerStyle(.segmented)
                        switch tab {
                        case .timeline: timeline
                        case .plan: plan
                        case .files: filesList
                        case .result: result
                        }
                        Color.clear.frame(height: 1).id("end")
                    }
                    .padding(Space.l)
                    .readableWidth()
                }
                .onChange(of: model.events.count) { _, _ in
                    if tab == .timeline { withAnimation(.smooth) { proxy.scrollTo("end", anchor: .bottom) } }
                }
            }
        }
        .safeAreaInset(edge: .bottom) { messageBar }
        .navigationTitle(model.task?.displayTitle ?? "Aufgabe")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { toolbar }
        .task { await model.watch() }
        .sheet(item: $openFile) { f in AgentFileSheet(file: f, model: model).environment(\.kit, kit) }
        .confirmationDialog("Aufgabe beenden?", isPresented: $confirmStop, titleVisibility: .visible) {
            Button("Beenden", role: .destructive) { Task { await model.control("stop") } }
        } message: { Text("Der Agent hört auf. Dateien und Ergebnisse bleiben erhalten.") }
        .confirmationDialog("Aufgabe löschen?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Löschen", role: .destructive) { Task { await model.control("delete"); dismiss() } }
        } message: { Text("Verlauf und Arbeitsordner werden gelöscht. Exportierte Dateien in StrawCloud bleiben.") }
    }

    // MARK: Kopf

    private func header(_ task: AgentTask) -> some View {
        VStack(alignment: .leading, spacing: Space.m) {
            HStack {
                StateBadge(state: task.state)
                Spacer()
                Text("Schritt \(task.step_count ?? 0) von \(task.max_steps ?? 0)").font(.caption.monospacedDigit()).foregroundStyle(kit.secondaryText)
            }
            Text(task.goal ?? "").font(.callout).foregroundStyle(kit.secondaryText).lineLimit(4)
            if (task.todos ?? []).count > 0 {
                ProgressView(value: task.progressFraction).tint(kit.accent)
                if let current = task.todos?.first(where: \.isActive) {
                    Label(current.text, systemImage: "arrow.turn.down.right").font(.subheadline.weight(.medium))
                }
            }
            if task.state.isWorking {
                HStack(spacing: 8) {
                    ThinkingDots()
                    Text(model.liveRunning ? "Arbeitet live …" : "Arbeitet im Hintergrund – du kannst die App schließen.")
                        .font(.caption).foregroundStyle(kit.secondaryText)
                }
            }
        }
        .strawCard()
    }

    private func pausedCard(_ text: String) -> some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Label("Pausiert", systemImage: "pause.circle.fill").font(.headline)
            Text(text).font(.subheadline).foregroundStyle(kit.secondaryText)
            HStack {
                Button("Fortsetzen") { Task { await model.control("resume") } }.buttonStyle(.glassProminent).tint(kit.accent)
                Button("+100 Schritte") { Task { await model.control("resume", extraSteps: 100) } }.buttonStyle(.glass)
            }
        }
        .strawCard()
    }

    // MARK: Ansichten

    private var timeline: some View {
        VStack(alignment: .leading, spacing: 0) {
            if model.events.isEmpty {
                Text("Noch keine Schritte.").foregroundStyle(kit.secondaryText).padding(.vertical, Space.l)
            }
            ForEach(model.events) { e in
                EventRow(event: e, isLast: e.id == model.events.last?.id)
            }
        }
    }

    private var plan: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            let todos = model.task?.todos ?? []
            if todos.isEmpty {
                Text("Der Agent legt den Plan gleich zu Beginn an.").foregroundStyle(kit.secondaryText)
            }
            ForEach(todos) { t in
                HStack(alignment: .top, spacing: Space.m) {
                    Image(systemName: t.isDone ? "checkmark.circle.fill" : t.isActive ? "circle.dotted.circle" : "circle")
                        .foregroundStyle(t.isDone ? .green : t.isActive ? kit.accent : .secondary)
                        .symbolEffect(.rotate, isActive: t.isActive && (model.task?.state.isWorking ?? false))
                        .font(.title3)
                    Text(t.text).strikethrough(t.isDone, color: .secondary).foregroundStyle(t.isDone ? .secondary : .primary)
                }
                .padding(.vertical, 2)
            }
        }
        .strawCard()
    }

    private var filesList: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            if model.files.isEmpty { Text("Der Arbeitsordner ist noch leer.").foregroundStyle(kit.secondaryText) }
            ForEach(model.files) { f in
                Button { openFile = f } label: {
                    HStack(spacing: Space.m) {
                        Image(systemName: f.symbol).frame(width: 26).foregroundStyle(kit.accent)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(f.path).font(.body.weight(.medium)).lineLimit(1)
                            Text("\(FileKind.size(f.size)) · Version \(f.version ?? 1) · \(ISO.relative(f.updated_date))").font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").font(.caption).foregroundStyle(.tertiary)
                    }
                    .padding(.vertical, 8)
                }
                .buttonStyle(.plain)
                Divider()
            }
        }
        .strawCard()
    }

    @ViewBuilder
    private var result: some View {
        if let task = model.task, task.state == .done || !(task.deliverables ?? []).isEmpty {
            VStack(alignment: .leading, spacing: Space.l) {
                if let r = task.result, !r.isEmpty { MarkdownView(text: r).strawCard() }
                ForEach(task.deliverables ?? [], id: \.name) { d in DeliverableRow(item: d) }
                ForEach(task.result_paths ?? [], id: \.self) { p in
                    Button { Task { if let f = await model.loadFile(p) { openFile = f } } } label: {
                        Label(p, systemImage: FileKind.symbol(for: p))
                    }
                    .buttonStyle(.glass)
                }
            }
        } else {
            EmptyStateView(symbol: "hourglass", title: "Noch kein Ergebnis", text: "Sobald der Agent fertig ist, findest du hier die Zusammenfassung und alle Dateien.")
        }
    }

    // MARK: Leisten

    private var messageBar: some View {
        GlassEffectContainer(spacing: 10) {
            HStack(alignment: .bottom, spacing: 10) {
                TextField(model.task?.state == .waiting ? "Antwort an den Agenten …" : "Nachricht an den Agenten …", text: $message, axis: .vertical)
                    .lineLimit(1...4)
                    .padding(.horizontal, 14).padding(.vertical, 12)
                    .strawGlass(in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                Button {
                    let t = message
                    message = ""
                    Task { await model.send(t) }
                } label: {
                    Image(systemName: "arrow.up").font(.system(size: 18, weight: .bold)).frame(width: 44, height: 44)
                }
                .buttonStyle(.glassProminent)
                .buttonBorderShape(.circle)
                .tint(kit.accent)
                .disabled(message.trimmed.isEmpty || model.busy)
            }
        }
        .padding(.horizontal, Space.l)
        .padding(.bottom, Space.s)
        .readableWidth()
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                if let s = model.task?.state {
                    if s.isWorking || s == .sleeping || s == .waiting {
                        Button { Task { await model.control("pause") } } label: { Label("Pausieren", systemImage: "pause") }
                    }
                    if s == .paused || s == .stopped || s == .failed {
                        Button { Task { await model.control("resume") } } label: { Label("Fortsetzen", systemImage: "play") }
                        Button { Task { await model.control("resume", extraSteps: 200) } } label: { Label("Fortsetzen mit +200 Schritten", systemImage: "plus.circle") }
                    }
                    if s == .queued && !model.liveRunning {
                        Button { Task { await model.runLive() } } label: { Label("Jetzt live arbeiten lassen", systemImage: "bolt") }
                    }
                    if s.isActive {
                        Button(role: .destructive) { confirmStop = true } label: { Label("Beenden", systemImage: "stop") }
                    }
                }
                Button(role: .destructive) { confirmDelete = true } label: { Label("Löschen", systemImage: "trash") }
            } label: {
                Image(systemName: "ellipsis")
            }
        }
    }
}

/// Ein Schritt im Verlauf (Gedanke, Werkzeug, Ergebnis, Frage …).
struct EventRow: View {
    @Environment(\.kit) private var kit
    var event: AgentEvent
    var isLast: Bool
    @State private var expanded = false

    var body: some View {
        HStack(alignment: .top, spacing: Space.m) {
            VStack(spacing: 0) {
                Image(systemName: symbol)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(color == .primary ? kit.onAccent : .white)
                    .frame(width: 28, height: 28)
                    .background(color == .primary ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(color), in: Circle())
                if !isLast {
                    Rectangle().fill(Color.primary.opacity(0.12)).frame(width: 2).frame(maxHeight: .infinity)
                }
            }
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline) {
                    Text(event.title ?? "").font(event.kind == "thought" ? .body : .subheadline.weight(.semibold))
                        .lineLimit(expanded ? nil : 3)
                    Spacer(minLength: 6)
                    Text(time).font(.caption2).foregroundStyle(.tertiary)
                }
                if let d = event.detail, !d.isEmpty, d != event.title {
                    if expanded {
                        if event.kind == "tool" {
                            Text(d).font(.caption.monospaced()).foregroundStyle(kit.secondaryText).textSelection(.enabled)
                        } else {
                            MarkdownView(text: d, compact: true).font(.callout)
                        }
                    }
                    Button(expanded ? "Weniger" : "Details") { withAnimation(.snappy) { expanded.toggle() } }
                        .font(.caption.weight(.semibold))
                        .buttonStyle(.borderless)
                }
            }
            .padding(.bottom, Space.l)
        }
    }

    private var time: String {
        guard let d = ISO.date(event.created_date) else { return "" }
        return d.formatted(date: .omitted, time: .shortened)
    }

    private var symbol: String {
        switch event.kind {
        case "thought": return "text.bubble"
        case "tool": return toolSymbol
        case "result": return "checkmark"
        case "error": return "exclamationmark"
        case "plan": return "list.bullet"
        case "question": return "questionmark"
        case "user": return "person.fill"
        case "done": return "flag.checkered"
        default: return "info"
        }
    }

    private var toolSymbol: String {
        switch event.tool {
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
        case "wait": return "moon.zzz"
        default: return "wrench.and.screwdriver"
        }
    }

    private var color: Color {
        switch event.kind {
        case "result": return .green
        case "error": return .orange
        case "question": return Color(hex: 0xF59E0B)
        case "user": return .blue
        case "done": return .green
        case "status": return .gray
        case "tool": return Color(hex: 0x0EA5E9)
        default: return .primary
        }
    }
}

/// Frage des Agenten mit Antwort-Knöpfen.
struct QuestionCard: View {
    @Environment(\.kit) private var kit
    var question: AgentQuestion
    var onAnswer: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Label("Der Agent fragt", systemImage: "questionmark.bubble.fill").font(.headline).foregroundStyle(Color(hex: 0xF59E0B))
            Text(question.question ?? "").font(.body)
            if let options = question.options, !options.isEmpty {
                GlassEffectContainer(spacing: 8) {
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(options, id: \.self) { o in
                            Button { onAnswer(o) } label: { Text(o).frame(maxWidth: .infinity, alignment: .leading) }
                                .buttonStyle(.glass)
                        }
                    }
                }
            }
            Text("Oder schreib unten eine eigene Antwort.").font(.caption).foregroundStyle(kit.secondaryText)
        }
        .strawCard()
    }
}

/// Exportiertes Ergebnis (Datei in StrawCloud oder Präsentation).
struct DeliverableRow: View {
    @Environment(\.kit) private var kit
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
            HStack(spacing: Space.m) {
                Image(systemName: item.presentation_id != nil ? "rectangle.on.rectangle" : FileKind.symbol(for: item.name))
                    .font(.title2).foregroundStyle(kit.accent).frame(width: 34)
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.name).font(.headline).lineLimit(1)
                    Text(item.slides.map { "\($0) Folien" } ?? FileKind.size(item.size)).font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                if loading { ProgressView() } else { Image(systemName: "arrow.down.circle.fill").font(.title2).foregroundStyle(kit.accent) }
            }
            .strawCard(padding: 14)
        }
        .buttonStyle(.plain)
        .quickLookPreview($preview)
        .sheet(item: Binding(get: { presentation.map { IdentifiedString(id: $0) } }, set: { presentation = $0?.id })) { p in
            PresentationSheet(presentationId: p.id)
        }
    }
}

struct IdentifiedString: Identifiable { var id: String }

/// Datei aus dem Arbeitsordner ansehen.
struct AgentFileSheet: View {
    @Environment(\.dismiss) private var dismiss
    var file: AgentFile
    var model: AgentDetailModel
    @State private var full: AgentFile?

    var body: some View {
        NavigationStack {
            Group {
                if let f = full {
                    if f.path.hasSuffix(".html"), let html = f.content {
                        WebView(html: html)
                    } else if let url = f.url, f.content == nil || f.content?.isEmpty == true {
                        ScrollView { RemoteImage(url: url, contentMode: .fit).padding() }
                    } else if f.path.hasSuffix(".md") || f.path.hasSuffix(".txt") {
                        ScrollView { MarkdownView(text: f.content ?? "").padding() }
                    } else {
                        ScrollView([.vertical, .horizontal]) {
                            Text(f.content ?? "").font(.callout.monospaced()).textSelection(.enabled).padding()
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
        .task { full = await model.loadFile(file.path) }
    }
}
