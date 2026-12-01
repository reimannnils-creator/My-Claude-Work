import SwiftUI

/// Agent-Tab: oben die große Eingabe („Was soll ich für dich erledigen?“), darunter laufende und fertige Aufgaben.
struct AgentHomeView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var model = AgentListModel()
    @State private var path: [String] = []

    var body: some View {
        NavigationStack(path: $path) {
            ZStack {
                StyleBackground()
                ScrollView {
                    VStack(alignment: .leading, spacing: Space.xl) {
                        AgentComposer(model: model) { task in path.append(task.id) }
                        if app.kidsMode {
                            Banner(kind: .info, text: "Der Agent ist im Kindermodus ausgeschaltet.")
                        }
                        if let error = model.error { Banner(kind: .error, text: error) }
                        if !model.active.isEmpty {
                            SectionLabel(text: "Läuft gerade")
                            VStack(spacing: Space.m) {
                                ForEach(model.active) { t in
                                    NavigationLink(value: t.id) { AgentRow(task: t) }.buttonStyle(.plain)
                                }
                            }
                        }
                        if !model.finished.isEmpty {
                            SectionLabel(text: "Abgeschlossen")
                            VStack(spacing: Space.m) {
                                ForEach(model.finished) { t in
                                    NavigationLink(value: t.id) { AgentRow(task: t) }.buttonStyle(.plain)
                                }
                            }
                        }
                        if model.tasks.isEmpty && !model.loading {
                            AgentExplainer()
                        }
                    }
                    .padding(Space.l)
                    .padding(.bottom, Space.xxl)
                    .readableWidth()
                }
                .refreshable { await model.load(demo: app.isDemo) }
            }
            .navigationTitle("Agent")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AvatarButton() } }
            .navigationDestination(for: String.self) { id in
                AgentDetailView(taskId: id)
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

/// Große Eingabe für neue Aufgaben – wie bei Claude: einfach beschreiben, der Agent plant selbst.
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
        VStack(alignment: .leading, spacing: Space.l) {
            HStack(spacing: Space.m) {
                StrawLogo(size: 40)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Was soll ich für dich erledigen?").font(.title3.weight(.semibold)).fontDesign(kit.titleDesign)
                    Text("Beschreib die Aufgabe – ich plane, recherchiere, schreibe und melde mich, wenn es fertig ist.")
                        .font(.footnote).foregroundStyle(kit.secondaryText)
                }
            }
            TextField("Zum Beispiel: Vergleiche die drei besten E-Bikes unter 2.000 € und schreib mir eine Kaufempfehlung …", text: $goal, axis: .vertical)
                .lineLimit(4...10)
                .focused($focused)
                .padding(Space.l)
                .background(Color.primary.opacity(kit.design == .aurora ? 0.08 : 0.04), in: RoundedRectangle(cornerRadius: 18, style: .continuous))

            ScrollView(.horizontal, showsIndicators: false) {
                GlassEffectContainer(spacing: 8) {
                    HStack(spacing: 8) {
                        ForEach(kinds, id: \.0) { k in
                            Button { withAnimation(.snappy) { kind = k.0 } } label: {
                                Label(k.1, systemImage: k.2)
                                    .font(.subheadline.weight(.semibold))
                                    .padding(.horizontal, 12).frame(height: 34)
                                    .foregroundStyle(kind == k.0 ? kit.onAccent : .primary)
                            }
                            .buttonStyle(.plain)
                            .strawGlass(in: Capsule(), tint: kind == k.0 ? kit.accent : nil, interactive: true)
                        }
                    }
                }
            }
            .scrollClipDisabled()

            if let error { Banner(kind: .error, text: error, action: error.contains("Plan") || error.contains("Limit") ? (title: "Pläne", run: { app.showPaywall = true }) : nil) }

            HStack {
                Menu {
                    ForEach(examples, id: \.0) { e in
                        Button(e.0) { goal = e.0; kind = e.1 }
                    }
                } label: {
                    Label("Beispiele", systemImage: "lightbulb")
                }
                .buttonStyle(.glass)
                Spacer()
                Button(action: start) {
                    HStack(spacing: 8) {
                        if busy { ProgressView().tint(kit.onAccent) }
                        Text("Starten")
                        Image(systemName: "arrow.right")
                    }
                    .padding(.horizontal, 6)
                }
                .buttonStyle(.glassProminent)
                .tint(kit.accent)
                .controlSize(.large)
                .disabled(goal.trimmed.count < 5 || busy || app.kidsMode)
            }
        }
        .strawCard(padding: Space.l)
    }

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
                    Text(task.displayTitle).font(.headline).lineLimit(2)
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
                    Text("\(i + 1)").font(.subheadline.weight(.bold)).foregroundStyle(kit.onAccent)
                        .frame(width: 28, height: 28).background(kit.gradient, in: Circle())
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.0).font(.headline)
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
