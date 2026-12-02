import SwiftUI

/// Agent-Tab: gleicher Aufbau wie der Chat – Logo mit „Agent“-Schriftzug, Eingabe unten.
/// Alle Aufgaben liegen hinter dem Knopf oben links.
struct AgentHomeView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var model = AgentListModel()
    @State private var path: [String] = []
    @State private var showTasks = false

    var body: some View {
        NavigationStack(path: $path) {
            ZStack {
                StyleBackground(glow: true)
                WelcomeBlock(
                    title: "Was soll ich für dich erledigen?",
                    subtitle: "Beschreib die Aufgabe. Ich plane, recherchiere, schreibe und melde mich, wenn alles fertig ist – auch nach Stunden.",
                    badge: "Agent"
                )
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: Space.s) {
                    if app.kidsMode {
                        Banner(kind: .info, text: "Der Agent ist im Kindermodus ausgeschaltet.").padding(.horizontal, Space.l)
                    }
                    if let running = model.active.first {
                        RunningAgentAccessory(task: running).padding(.horizontal, Space.l)
                    }
                    AgentComposer(model: model) { task in path.append(task.id) }
                }
                .readableWidth()
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { showTasks = true } label: { Image(systemName: "list.bullet") }
                        .badge(model.active.count)
                        .accessibilityLabel("Alle Aufgaben")
                }
            }
            .navigationDestination(for: String.self) { id in
                AgentDetailView(taskId: id)
            }
            .sheet(isPresented: $showTasks) {
                AgentTasksSheet(model: model) { id in
                    showTasks = false
                    path = [id]
                }
                .environment(\.kit, kit)
            }
        }
        .task { await model.load(demo: app.isDemo) }
        .onChange(of: app.openAgentId) { _, id in
            if let id { path = [id]; app.openAgentId = nil }
        }
        .onAppear {
            if let id = app.openAgentId { path = [id]; app.openAgentId = nil }
        }
    }
}

/// Alle Aufgaben: laufende oben, fertige darunter.
struct AgentTasksSheet: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    var model: AgentListModel
    var onOpen: (String) -> Void

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    if let error = model.error { Banner(kind: .error, text: error) }
                    if !model.active.isEmpty {
                        SectionLabel(text: "Läuft gerade")
                        ForEach(model.active) { t in
                            Button { onOpen(t.id) } label: { AgentRow(task: t) }.buttonStyle(.plain)
                        }
                    }
                    if !model.finished.isEmpty {
                        SectionLabel(text: "Abgeschlossen")
                        ForEach(model.finished) { t in
                            Button { onOpen(t.id) } label: { AgentRow(task: t) }.buttonStyle(.plain)
                        }
                    }
                    if model.tasks.isEmpty && !model.loading {
                        AgentExplainer()
                    }
                }
                .padding(Space.l)
                .readableWidth()
            }
            .background(Color.white)
            .refreshable { await model.load(demo: app.isDemo) }
            .navigationTitle("Aufgaben")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .presentationDetents([.large])
    }
}

/// Eingabe für neue Aufgaben – wie die Chat-Leiste, aber mit Aufgabenart, Beispielen und „Starten“.
struct AgentComposer: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    var model: AgentListModel
    var onCreated: (AgentTask) -> Void
    @State private var goal = ""
    @State private var kind = "general"
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focused: Bool

    private let kinds: [(String, String, String)] = [
        ("general", "Automatisch", "sparkles"),
        ("research", "Recherche", "globe.europe.africa"),
        ("document", "Dokument", "doc.richtext"),
        ("presentation", "Präsentation", "rectangle.on.rectangle"),
        ("app", "App", "app.badge"),
    ]

    private let examples: [(String, String)] = [
        ("Recherchiere die 10 besten Förderprogramme für junge Gründer in Deutschland und schreibe einen Bericht mit Fristen und Links.", "research"),
        ("Erstelle eine Präsentation über den Wasserkreislauf für die 6. Klasse, 8 Folien mit Diagrammen.", "presentation"),
        ("Baue eine Web-App, mit der ich meine Ausgaben pro Monat erfasse und als Diagramm sehe.", "app"),
        ("Schreibe einen ausführlichen Lernzettel zur Französischen Revolution als Word-Dokument.", "document"),
    ]

    var body: some View {
        VStack(spacing: 8) {
            if let error {
                Banner(kind: .error, text: error, action: error.contains("Plan") || error.contains("Limit") ? (title: "Pläne", run: { app.showPaywall = true }) : nil)
            }
            InputCapsule(minHeight: 56) {
                Menu {
                    Section("Art der Aufgabe") {
                        ForEach(kinds, id: \.0) { k in
                            Button { kind = k.0; focused = true } label: {
                                Label(k.1, systemImage: kind == k.0 ? "checkmark" : k.2)
                            }
                        }
                    }
                    Section {
                        Menu {
                            ForEach(examples, id: \.0) { e in
                                Button(e.0) { goal = e.0; kind = e.1 }
                            }
                        } label: { Label("Beispiele", systemImage: "lightbulb") }
                    }
                } label: {
                    CapsuleIcon(symbol: "plus")
                }
                .accessibilityLabel("Art der Aufgabe und Beispiele")
            } field: {
                HStack(alignment: .bottom, spacing: 6) {
                    if kind != "general", let k = kinds.first(where: { $0.0 == kind }) {
                        Button { kind = "general" } label: {
                            HStack(spacing: 4) {
                                Image(systemName: k.2)
                                Text(k.1)
                                Image(systemName: "xmark").font(.caption2.weight(.light))
                            }
                            .font(.caption.weight(.ultraLight))
                            .padding(.horizontal, 9).padding(.vertical, 6)
                            .foregroundStyle(kit.accent)
                            .background(kit.accent.opacity(0.10), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .padding(.bottom, 7)
                    }
                    TextField("Beschreibe eine Aufgabe", text: $goal, axis: .vertical)
                        .lineLimit(1...8)
                        .focused($focused)
                        .padding(.vertical, 9)
                }
            } trailing: {
                Button(action: start) {
                    HStack(spacing: 6) {
                        if busy { ProgressView().tint(.white).controlSize(.small) }
                        Text("Starten").font(.subheadline.weight(.ultraLight))
                    }
                    .foregroundStyle(canStart ? Color.white : Brand.ink3)
                    .padding(.horizontal, 16)
                    .frame(height: 44)
                    .background(canStart ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Brand.fill), in: Capsule())
                }
                .buttonStyle(.plain)
                .disabled(!canStart)
            }
        }
        .padding(.horizontal, Space.l)
        .padding(.bottom, Space.s)
        .animation(.smooth, value: kind)
    }

    private var canStart: Bool { goal.trimmed.count >= 5 && !busy && !app.kidsMode }

    private func start() {
        Task {
            busy = true; error = nil
            do {
                let t = try await model.create(goal: goal.trimmed, kind: kind, demo: app.isDemo)
                goal = ""
                focused = false
                onCreated(t)
                await app.refreshActiveAgents()
            } catch {
                self.error = error.localizedDescription
            }
            busy = false
        }
    }
}

/// Zeile einer Aufgabe mit Fortschritt und aktuellem Schritt.
struct AgentRow: View {
    @Environment(\.kit) private var kit
    var task: AgentTask

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            HStack(alignment: .top) {
                Image(systemName: kindSymbol).foregroundStyle(kit.accent).frame(width: 22)
                VStack(alignment: .leading, spacing: 3) {
                    Text(task.displayTitle).font(.headline.weight(.ultraLight)).lineLimit(2)
                    Text(subtitle).font(.subheadline).foregroundStyle(kit.secondaryText).lineLimit(2)
                }
                Spacer(minLength: 8)
                StateBadge(state: task.state)
            }
            if (task.todos ?? []).count > 0 {
                ProgressView(value: task.progressFraction).tint(kit.accent)
                HStack {
                    Text("\(task.doneTodos) von \(task.todos?.count ?? 0) Schritten im Plan")
                    Spacer()
                    Text("\(task.step_count ?? 0) Arbeitsschritte")
                }
                .font(.caption).foregroundStyle(kit.secondaryText)
            }
        }
        .strawCard(padding: 14)
        .contentShape(Rectangle())
    }

    private var subtitle: String {
        if task.state == .waiting, let q = task.pending_question?.question { return "Frage: \(q)" }
        if task.state == .done, let r = task.result { return r }
        if let current = task.todos?.first(where: \.isActive) { return current.text }
        if let e = task.last_error, task.state == .paused || task.state == .failed { return e }
        return ISO.relative(task.updated_date)
    }

    private var kindSymbol: String {
        switch task.kind {
        case "research": return "globe.europe.africa"
        case "document": return "doc.richtext"
        case "presentation": return "rectangle.on.rectangle"
        case "app": return "app.badge"
        default: return "brain.head.profile"
        }
    }
}

/// Erklärt, was der Agent kann (wenn noch keine Aufgabe da ist).
struct AgentExplainer: View {
    @Environment(\.kit) private var kit
    var body: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            SectionLabel(text: "So arbeitet der Agent")
            ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                HStack(alignment: .top, spacing: Space.m) {
                    Text("\(i + 1)").font(.subheadline.weight(.ultraLight)).foregroundStyle(kit.onAccent)
                        .frame(width: 28, height: 28).background(kit.gradient, in: Circle())
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.0).font(.headline.weight(.ultraLight))
                        Text(s.1).font(.subheadline).foregroundStyle(kit.secondaryText)
                    }
                }
            }
        }
        .strawCard()
    }

    private let steps: [(String, String)] = [
        ("Plant", "Zerlegt die Aufgabe in Schritte und hält den Plan aktuell."),
        ("Arbeitet", "Sucht im Web, liest Seiten, rechnet, schreibt Dateien, erstellt Bilder, Folien und Apps."),
        ("Fragt nach", "Nur wenn eine Entscheidung wirklich nötig ist – du bekommst eine Mitteilung."),
        ("Liefert", "Prüft alles, exportiert Dokumente und meldet sich. Auch nach Stunden oder Tagen."),
    ]
}
