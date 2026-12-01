// AgentViews.swift – Agent-Modus: Liste der Agenten, Projektseite mit Live-Runde, Plan, Arbeitsordner,
// Rückfragen, Freigaben, Hinweisen und Checkpoints sowie das Blatt für einen neuen Agenten.

import SwiftUI
import UIKit
import UniformTypeIdentifiers

// MARK: - Bildschirm

struct AgentScreen: View {
    var showsSidebarButton: Bool
    @Environment(AppStore.self) private var store
    @Environment(AgentCenter.self) private var agents
    @Environment(AppRouter.self) private var router
    @State private var creating = false
    @State private var newTemplate = "code"

    var body: some View {
        Group {
            if let id = agents.selectedID, agents.project(id) != nil {
                AgentChatView(projectID: id)
                    .id(id)
            } else {
                AgentHomeView(onNew: { newTemplate = "code"; creating = true },
                              onTemplate: { newTemplate = $0; creating = true })
            }
        }
        .background(AppBackground())
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.canvas, for: .navigationBar)
        .toolbarBackgroundVisibility(showsSidebarButton ? .automatic : .visible, for: .navigationBar)
        .toolbar {
            if showsSidebarButton {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        withAnimation(Theme.spring) { router.showSidebar.toggle() }
                        Haptics.select(store)
                    } label: { Image(systemName: "line.3.horizontal") }
                    .accessibilityLabel("Seitenleiste")
                }
            }
            // zurück zur Übersicht aller Agenten (vorher gab es keinen Weg zurück)
            if agents.selectedID != nil, agents.project(agents.selectedID) != nil {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        withAnimation(Theme.spring) { agents.selectedID = nil }
                        Haptics.select(store)
                    } label: { Label("Übersicht", systemImage: "square.grid.2x2") }
                    .accessibilityLabel("Alle Agenten")
                }
            }
            ToolbarItem(placement: .principal) {
                Text(agents.project(agents.selectedID)?.title ?? "Agenten")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                    .frame(maxWidth: 240)
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button { newTemplate = "code"; creating = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Neuer Agent")
            }
        }
        .sheet(isPresented: $creating) {
            NewAgentSheet(initialTemplate: newTemplate)
                .presentationSizing(.page)
        }
    }
}

// MARK: - Start

struct AgentHomeView: View {
    var onNew: () -> Void
    var onTemplate: (String) -> Void = { _ in }
    @Environment(AgentCenter.self) private var agents

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 10) {
                    Jelly(size: 54, mood: .idle)
                    Text("Agenten")
                        .font(Typo.greeting)
                        .foregroundStyle(Theme.ink)
                    Text("Ein Agent arbeitet selbstständig über viele Runden an einem größeren Ziel: Er plant, schreibt Dateien, führt Python und JavaScript aus, prüft seine Ergebnisse und schreibt sich nach jeder Runde selbst den nächsten Auftrag. Mit Modellen auf dem Gerät läuft er automatisch weiter, Cloud-Modelle fragen nach einer Anzahl Runden nach.")
                        .font(Typo.body)
                        .foregroundStyle(Theme.inkSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Button(action: onNew) {
                    Label("Neuen Agenten starten", systemImage: "plus")
                        .font(Typo.bodyMedium)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                }
                .buttonStyle(.glassProminent)
                .tint(Theme.accent)

                if !agents.projects.isEmpty {
                    SectionLabel(text: "Deine Agenten")
                    VStack(spacing: 10) {
                        ForEach(agents.projects) { p in
                            Button { agents.selectedID = p.id } label: { AgentCard(project: p) }
                                .buttonStyle(.plain)
                        }
                    }
                }
                SectionLabel(text: "Vorlagen")
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 220), spacing: 12)], spacing: 12) {
                    ForEach(AgentTemplate.all) { t in
                        // Vorlagen sind antippbar und öffnen „Neuer Agent“ mit dieser Vorlage
                        Button { onTemplate(t.id) } label: {
                            VStack(alignment: .leading, spacing: 8) {
                                IconTile(symbol: t.symbol, size: 32)
                                Text(t.title).font(Typo.bodyMedium).foregroundStyle(Theme.ink)
                                Text(t.summary).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                                    .fixedSize(horizontal: false, vertical: true)
                                    .multilineTextAlignment(.leading)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .card(padding: 14)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityHint("Startet einen neuen Agenten mit dieser Vorlage")
                    }
                }
            }
            .padding(20)
            .readableWidth()
        }
    }
}

struct AgentCard: View {
    var project: AgentProject
    @Environment(AppStore.self) private var store

    var body: some View {
        HStack(spacing: 12) {
            IconTile(symbol: project.status.symbol, tint: AgentStyle.tint(project.status), size: 34)
            VStack(alignment: .leading, spacing: 3) {
                Text(project.title).font(Typo.bodyMedium).foregroundStyle(Theme.ink).lineLimit(1)
                Text("\(project.status.label) · Runde \(project.roundCount) · \(store.displayName(project.model))")
                    .font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(1)
            }
            Spacer(minLength: 6)
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Theme.inkQuaternary)
        }
        .card(padding: 12)
    }
}

enum AgentStyle {
    static func tint(_ s: AgentStatus) -> Color {
        switch s {
        case .running: return Theme.accent
        case .done: return Theme.success
        case .waitingUser, .waitingApproval: return Theme.warning
        case .failed: return Theme.danger
        default: return Theme.inkSecondary
        }
    }
}

// MARK: - Seitenleiste

struct AgentSidebarList: View {
    var query: String
    var onPick: () -> Void
    @Environment(AppStore.self) private var store
    @Environment(AgentCenter.self) private var agents
    @Environment(AppRouter.self) private var router
    @State private var renaming: AgentProject?
    @State private var renameText = ""
    @State private var confirmDelete: AgentProject?

    private var filtered: [AgentProject] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        guard !q.isEmpty else { return agents.projects }
        return agents.projects.filter { $0.title.lowercased().contains(q) || $0.goal.lowercased().contains(q) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            SectionLabel(text: "Agenten-Chats")
                .padding(.horizontal, 20)
                .padding(.top, 16)
                .padding(.bottom, 4)
            if filtered.isEmpty {
                Text(query.isEmpty ? "Noch keine Agenten" : "Keine Treffer")
                    .font(Typo.callout)
                    .foregroundStyle(Theme.inkTertiary)
                    .padding(.horizontal, 20)
                    .padding(.top, 8)
            }
            ForEach(filtered) { p in
                row(p)
            }
        }
        .alert("Agent umbenennen", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField("Titel", text: $renameText)
            Button("Abbrechen", role: .cancel) { renaming = nil }
            Button("Sichern") {
                if let r = renaming { agents.rename(r.id, to: renameText) }
                renaming = nil
            }
        }
        .confirmationDialog("Agent löschen?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Löschen", role: .destructive) {
                if let p = confirmDelete { agents.delete(p.id) }
                confirmDelete = nil
            }
        } message: {
            Text("Protokoll, Arbeitsordner und Checkpoints werden entfernt.")
        }
    }

    private func row(_ p: AgentProject) -> some View {
        let selected = router.mode == .agent && agents.selectedID == p.id
        return Button {
            agents.selectedID = p.id
            router.mode = .agent
            Haptics.select(store)
            onPick()
        } label: {
            HStack(spacing: 10) {
                Image(systemName: p.status.symbol)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(AgentStyle.tint(p.status))
                    .frame(width: 18)
                Text(p.title)
                    .font(Typo.body.weight(selected ? .medium : .regular))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                Spacer(minLength: 4)
                if p.status == .running {
                    ProgressView().controlSize(.mini)
                } else if p.pinned {
                    Image(systemName: "pin.fill").font(.caption2).foregroundStyle(Theme.inkTertiary)
                }
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 42)
            .contentShape(Rectangle())
        }
        .buttonStyle(SidebarRowStyle(selected: selected))
        .padding(.horizontal, 8)
        .contextMenu {
            Button { renameText = p.title; renaming = p } label: { Label("Umbenennen", systemImage: "pencil") }
            Button { agents.togglePin(p.id) } label: { Label(p.pinned ? "Lösen" : "Anheften", systemImage: p.pinned ? "pin.slash" : "pin") }
            Divider()
            Button(role: .destructive) { confirmDelete = p } label: { Label("Löschen", systemImage: "trash") }
        }
    }
}

// MARK: - Neuer Agent

struct NewAgentSheet: View {
    /// Vorlage, mit der das Blatt startet (aus den Vorlagen-Karten)
    var initialTemplate: String = "code"
    @Environment(AppStore.self) private var store
    @Environment(AgentCenter.self) private var agents
    @Environment(\.dismiss) private var dismiss
    @State private var templateID = "code"
    @State private var goal = ""
    @State private var title = ""
    @State private var model: ModelRef?
    @State private var thinking = false
    @State private var maxRounds = 300
    @State private var approvalEvery = 10
    @State private var pickingModel = false
    @State private var startNow = true

    private var template: AgentTemplate? { AgentTemplate.find(templateID) }
    private var effectiveModel: ModelRef? { model ?? agents.defaultAgentModel }
    private var isAutomatic: Bool { effectiveModel.map { agents.isAutomatic($0) } ?? true }

    var body: some View {
        NavigationStack {
            Form {
                Section("Vorlage") {
                    Picker("Vorlage", selection: $templateID) {
                        ForEach(AgentTemplate.all) { t in
                            Label(t.title, systemImage: t.symbol).tag(t.id)
                        }
                    }
                    .pickerStyle(.navigationLink)
                    if let t = template {
                        Text(t.summary).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                    }
                }
                Section {
                    TextEditor(text: $goal)
                        .frame(minHeight: 140)
                    TextField("Titel (optional)", text: $title)
                } header: {
                    Text("Ziel")
                } footer: {
                    Text(template?.goalHint ?? "Beschreibe das Ziel so genau wie möglich: Ergebnis, Umfang, Stil, Grenzen.")
                }
                Section {
                    Button { pickingModel = true } label: {
                        HStack {
                            Label("Modell", systemImage: store.symbol(for: effectiveModel))
                            Spacer()
                            Text(effectiveModel == nil ? "Keins" : store.displayName(effectiveModel))
                                .foregroundStyle(Theme.inkTertiary)
                                .lineLimit(1)
                        }
                    }
                    .foregroundStyle(Theme.ink)
                    Toggle("Nachdenken (Denkmodus)", isOn: $thinking)
                        .disabled(!ThinkingSupport.status(effectiveModel, store: store).available)
                } header: {
                    Text("Modell")
                } footer: {
                    Text(modelFooter)
                }
                Section {
                    Stepper("Höchstens \(maxRounds) Runden", value: $maxRounds, in: 10...2000, step: 10)
                    if !isAutomatic {
                        Stepper("Nachfragen alle \(approvalEvery) Runden", value: $approvalEvery, in: 1...200)
                    }
                    Toggle("Sofort starten", isOn: $startNow)
                } header: {
                    Text("Ablauf")
                } footer: {
                    Text(isAutomatic
                         ? "Modelle auf dem Gerät arbeiten automatisch weiter, solange Lotse geöffnet ist. Der Bildschirm bleibt dabei an (einstellbar)."
                         : "Cloud-Modelle kosten pro Runde Guthaben bei deinem Anbieter. Der Agent fragt deshalb nach dieser Anzahl Runden, ob er weitermachen darf.")
                }
            }
            .paperList()
            .navigationTitle("Neuer Agent")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(startNow ? "Starten" : "Anlegen") { create() }
                        .disabled(goal.trimmingCharacters(in: .whitespacesAndNewlines).count < 5 || effectiveModel == nil)
                }
            }
            .sheet(isPresented: $pickingModel) {
                ModelPickerSheet(selected: effectiveModel) { ref in
                    model = ref
                    if !ThinkingSupport.status(ref, store: store).available { thinking = false }
                }
                .presentationDetents([.medium, .large])
            }
            .onAppear {
                maxRounds = store.settings.agent.maxRounds
                approvalEvery = store.settings.agent.approvalEvery
                templateID = initialTemplate
            }
        }
    }

    private var modelFooter: String {
        guard let m = effectiveModel else { return "Lade ein lokales Modell oder verbinde einen Anbieter." }
        if m.isApple { return "Apple Intelligence ist für lange Agent-Läufe zu klein (4 096 Token). Wähle ein lokales oder Cloud-Modell." }
        if m.isLocal { return "Läuft offline auf dem Gerät. Für Code eignen sich Qwen2.5 Coder oder Qwen3 (4B, 8B). Größere Modelle sind klüger, aber langsamer." }
        return "Cloud-Modell mit deinem eigenen Schlüssel – stark bei langen Aufgaben."
    }

    private func create() {
        let m = effectiveModel
        if let m, m.isApple {
            store.show("Apple Intelligence ist für den Agent-Modus zu klein.", symbol: "exclamationmark.triangle.fill", error: true)
            return
        }
        let p = agents.create(goal: goal, title: title, model: m, templateID: templateID == "free" ? nil : templateID,
                              thinking: thinking, maxRounds: maxRounds, approvalEvery: approvalEvery)
        if startNow { agents.start(p.id) }
        Haptics.success(store)
        dismiss()
    }
}

// MARK: - Projektseite

struct AgentProjectView: View {
    var projectID: String
    @Environment(AppStore.self) private var store
    @Environment(AgentCenter.self) private var agents
    @State private var note = ""
    @State private var answerText = ""
    @State private var followUp = ""
    @State private var editingPrompt = false
    @State private var promptDraft = ""
    @State private var showGoal = false
    @State private var importing = false
    @State private var pickingModel = false
    @State private var confirmDelete = false
    @State private var restoreTarget: AgentCheckpoint?
    @State private var showSettings = false

    var body: some View {
        if let p = agents.project(projectID) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    header(p)
                    controls(p)
                    if let lv = agents.live[projectID], p.status == .running {
                        AgentLiveCard(live: lv)
                    }
                    noteField(p)
                    planCard(p)
                    nextPromptCard(p)
                    filesCard(p)
                    if !p.rounds.isEmpty {
                        SectionLabel(text: "Runden (\(p.roundCount))")
                        LazyVStack(spacing: 8) {
                            ForEach(p.rounds.reversed()) { r in
                                AgentRoundRow(round: r)
                            }
                        }
                    }
                    if !p.checkpoints.isEmpty { checkpointsCard(p) }
                }
                .padding(16)
                .readableWidth()
            }
            .scrollDismissesKeyboard(.interactively)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { menu(p) }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in
                importFiles(result)
            }
            .sheet(isPresented: $editingPrompt) { promptEditor }
            .sheet(isPresented: $pickingModel) {
                ModelPickerSheet(selected: p.model) { ref in agents.setModel(projectID, ref) }
                    .presentationDetents([.medium, .large])
            }
            .sheet(isPresented: $showSettings) {
                AgentProjectSettings(projectID: projectID)
                    .presentationDetents([.medium, .large])
            }
            .confirmationDialog("Agent löschen?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Löschen", role: .destructive) { agents.delete(projectID) }
            } message: {
                Text("Protokoll, Arbeitsordner und Checkpoints werden entfernt.")
            }
            .confirmationDialog("Arbeitsordner zurücksetzen?", isPresented: Binding(get: { restoreTarget != nil }, set: { if !$0 { restoreTarget = nil } }), titleVisibility: .visible) {
                Button("Auf Stand nach Runde \(restoreTarget?.round ?? 0) zurücksetzen", role: .destructive) {
                    if let c = restoreTarget { agents.restore(projectID, checkpoint: c) }
                    restoreTarget = nil
                }
            } message: {
                Text("Spätere Änderungen an den Dateien gehen verloren. Das Protokoll bleibt erhalten.")
            }
        } else {
            EmptyStateView(symbol: "bolt.horizontal.circle", title: "Agent nicht gefunden", message: "Wähle links einen Agenten oder lege einen neuen an.")
        }
    }

    // MARK: Teile

    private func header(_ p: AgentProject) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Pill(text: p.status.label, symbol: p.status.symbol, tint: AgentStyle.tint(p.status), filled: p.status == .running)
                Pill(text: store.displayName(p.model), symbol: store.symbol(for: p.model), tint: Theme.inkSecondary)
                Spacer(minLength: 0)
            }
            Text(p.title)
                .font(Typo.display)
                .foregroundStyle(Theme.ink)
            HStack(spacing: 14) {
                Label("Runde \(p.roundCount) von \(p.maxRounds)", systemImage: "arrow.triangle.2.circlepath")
                if p.totalInputTokens + p.totalOutputTokens > 0 {
                    Label("\(AgentProjectView.tokens(p.totalInputTokens + p.totalOutputTokens)) Token", systemImage: "number")
                }
            }
            .font(Typo.caption)
            .foregroundStyle(Theme.inkTertiary)
            if let n = p.statusNote, !n.isEmpty {
                Text(n).font(Typo.callout).foregroundStyle(Theme.inkSecondary)
            }
            Button {
                withAnimation(Theme.spring) { showGoal.toggle() }
            } label: {
                HStack(spacing: 6) {
                    Text("Ziel").font(Typo.captionStrong)
                    Image(systemName: "chevron.right").font(.caption2.weight(.bold)).rotationEffect(.degrees(showGoal ? 90 : 0))
                }
                .foregroundStyle(Theme.accent)
            }
            .buttonStyle(.plain)
            if showGoal {
                Text(p.goal).font(Typo.callout).foregroundStyle(Theme.ink).textSelection(.enabled)
            } else {
                Text(p.goal).font(Typo.callout).foregroundStyle(Theme.inkSecondary).lineLimit(2)
            }
        }
    }

    static func tokens(_ n: Int) -> String {
        if n >= 1_000_000 { return String(format: "%.1f Mio.", Double(n) / 1_000_000).replacingOccurrences(of: ".", with: ",") }
        if n >= 1_000 { return "\(n / 1_000) Tsd." }
        return "\(n)"
    }

    @ViewBuilder
    private func controls(_ p: AgentProject) -> some View {
        switch p.status {
        case .running:
            Button { agents.pause(projectID) } label: {
                Label("Pausieren", systemImage: "pause.fill").frame(maxWidth: .infinity)
            }
            .buttonStyle(.glass)
        case .waitingApproval:
            VStack(alignment: .leading, spacing: 10) {
                Text("Darf der Agent weitermachen? Jede Runde kostet Guthaben bei deinem Anbieter.")
                    .font(Typo.callout).foregroundStyle(Theme.ink)
                HStack(spacing: 8) {
                    ForEach([10, 25, 50], id: \.self) { n in
                        Button("\(n) Runden") { agents.approve(projectID, rounds: n) }
                            .buttonStyle(.glassProminent)
                            .tint(Theme.accent)
                    }
                }
                Button("Pausieren") { agents.pause(projectID, note: "Von dir angehalten.") }
                    .font(Typo.callout)
            }
            .card()
        case .waitingUser:
            VStack(alignment: .leading, spacing: 10) {
                Label("Frage des Agenten", systemImage: "questionmark.bubble").font(Typo.captionStrong).foregroundStyle(Theme.warning)
                Text(p.question ?? "").font(Typo.body).foregroundStyle(Theme.ink).textSelection(.enabled)
                TextField("Deine Antwort", text: $answerText, axis: .vertical)
                    .lineLimit(1...6)
                    .textFieldStyle(.roundedBorder)
                Button {
                    agents.answer(projectID, answerText)
                    answerText = ""
                } label: {
                    Label("Antworten und weiter", systemImage: "arrow.up.circle.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .tint(Theme.accent)
                .disabled(answerText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .card()
        case .done:
            VStack(alignment: .leading, spacing: 10) {
                Label("Abschlussbericht", systemImage: "checkmark.seal.fill").font(Typo.captionStrong).foregroundStyle(Theme.success)
                MarkdownView(text: p.finalReport ?? "Fertig.", streaming: false)
                TextField("Neuer Auftrag an diesen Agenten", text: $followUp, axis: .vertical)
                    .lineLimit(1...5)
                    .textFieldStyle(.roundedBorder)
                Button {
                    agents.continueWith(projectID, instruction: followUp)
                    followUp = ""
                } label: {
                    Label("Weiterarbeiten", systemImage: "play.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .tint(Theme.accent)
                .disabled(followUp.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .card()
        default:
            Button { agents.start(projectID) } label: {
                Label(p.roundCount == 0 ? "Starten" : "Weiter", systemImage: "play.fill").frame(maxWidth: .infinity)
            }
            .buttonStyle(.glassProminent)
            .tint(Theme.accent)
        }
    }

    private func noteField(_ p: AgentProject) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                TextField("Hinweis an den Agenten …", text: $note, axis: .vertical)
                    .lineLimit(1...4)
                    .textFieldStyle(.roundedBorder)
                Button {
                    agents.addNote(projectID, note)
                    note = ""
                } label: {
                    Image(systemName: "arrow.up.circle.fill").font(.system(size: 28))
                }
                .buttonStyle(.plain)
                .foregroundStyle(Theme.accent)
                .disabled(note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .accessibilityLabel("Hinweis senden")
            }
            if !p.notes.isEmpty {
                Text(p.notes.count == 1 ? "1 Hinweis wartet auf die nächste Runde" : "\(p.notes.count) Hinweise warten auf die nächste Runde")
                    .font(Typo.caption).foregroundStyle(Theme.inkTertiary)
            }
        }
    }

    @ViewBuilder
    private func planCard(_ p: AgentProject) -> some View {
        if !p.plan.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    SectionLabel(text: "Plan")
                    Spacer()
                    Text("\(p.plan.filter(\.done).count)/\(p.plan.count)").font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                }
                ProgressView(value: Double(p.plan.filter(\.done).count), total: Double(max(1, p.plan.count)))
                    .tint(Theme.accent)
                ForEach(p.plan) { t in
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Image(systemName: t.done ? "checkmark.circle.fill" : "circle")
                            .foregroundStyle(t.done ? Theme.success : Theme.inkQuaternary)
                        Text(t.title)
                            .font(Typo.callout)
                            .foregroundStyle(t.done ? Theme.inkTertiary : Theme.ink)
                            .strikethrough(t.done, color: Theme.inkQuaternary)
                    }
                }
            }
            .card()
        }
    }

    private func nextPromptCard(_ p: AgentProject) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                SectionLabel(text: p.status == .running ? "Auftrag dieser Runde" : "Auftrag für die nächste Runde")
                Spacer()
                if p.status != .running {
                    Button("Bearbeiten") {
                        promptDraft = p.nextPrompt
                        editingPrompt = true
                    }
                    .font(Typo.caption)
                }
            }
            Text(p.nextPrompt.isEmpty ? "(Der Agent wählt den nächsten offenen Punkt des Plans.)" : p.nextPrompt)
                .font(Typo.callout)
                .foregroundStyle(Theme.ink)
                .textSelection(.enabled)
                .lineLimit(12)
        }
        .card()
    }

    private func filesCard(_ p: AgentProject) -> some View {
        let entries = AgentWorkspace.list(projectID)
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                SectionLabel(text: "Arbeitsordner")
                Spacer()
                Button { importing = true } label: { Label("Hinzufügen", systemImage: "plus") }
                    .font(Typo.caption)
            }
            if entries.isEmpty {
                Text("Noch keine Dateien. Du kannst Dateien hinzufügen, mit denen der Agent arbeiten soll.")
                    .font(Typo.caption).foregroundStyle(Theme.inkTertiary)
            } else {
                ForEach(entries.prefix(8)) { e in
                    NavigationLink {
                        WorkspaceFileView(projectID: projectID, path: e.path)
                    } label: {
                        HStack(spacing: 10) {
                            IconTile(symbol: FileFormat.symbol((e.path as NSString).pathExtension.lowercased()), size: 28)
                            Text(e.path).font(Typo.callout).foregroundStyle(Theme.ink).lineLimit(1)
                            Spacer()
                            Text(Fmt.bytes(e.size)).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                        }
                    }
                    .buttonStyle(.plain)
                }
                NavigationLink {
                    AgentFilesView(projectID: projectID)
                } label: {
                    Text(entries.count > 8 ? "Alle \(entries.count) Dateien" : "Dateien verwalten")
                        .font(Typo.callout.weight(.medium))
                        .foregroundStyle(Theme.accent)
                }
                .buttonStyle(.plain)
            }
        }
        .card()
    }

    private func checkpointsCard(_ p: AgentProject) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(text: "Checkpoints")
            Text("Schnappschüsse des Arbeitsordners. Ein Tipp setzt die Dateien auf diesen Stand zurück.")
                .font(Typo.caption).foregroundStyle(Theme.inkTertiary)
            ForEach(p.checkpoints.reversed()) { c in
                Button { restoreTarget = c } label: {
                    HStack {
                        Image(systemName: "clock.arrow.circlepath")
                        Text(c.label)
                        Spacer()
                        Text(Fmt.relativeDay(c.createdAt)).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                    }
                    .font(Typo.callout)
                }
                .buttonStyle(.plain)
                .foregroundStyle(Theme.ink)
            }
        }
        .card()
    }

    private func menu(_ p: AgentProject) -> some View {
        Menu {
            if p.status == .running {
                Button { agents.pause(projectID) } label: { Label("Pausieren", systemImage: "pause") }
            } else {
                Button { agents.start(projectID) } label: { Label("Starten / Weiter", systemImage: "play") }
                Button { pickingModel = true } label: { Label("Modell wechseln", systemImage: "cpu") }
            }
            Button { showSettings = true } label: { Label("Einstellungen des Agenten", systemImage: "slider.horizontal.3") }
            Button { importing = true } label: { Label("Dateien hinzufügen", systemImage: "doc.badge.plus") }
            Button { agents.togglePin(projectID) } label: { Label(p.pinned ? "Lösen" : "Anheften", systemImage: p.pinned ? "pin.slash" : "pin") }
            Divider()
            Button(role: .destructive) { confirmDelete = true } label: { Label("Agent löschen", systemImage: "trash") }
        } label: {
            Image(systemName: "ellipsis")
        }
        .accessibilityLabel("Weitere Optionen")
    }

    private var promptEditor: some View {
        NavigationStack {
            TextEditor(text: $promptDraft)
                .padding()
                .navigationTitle("Nächster Auftrag")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { editingPrompt = false } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Sichern") {
                            let t = promptDraft
                            agents.update(projectID) { $0.nextPrompt = t }
                            editingPrompt = false
                        }
                    }
                }
        }
        .presentationDetents([.medium, .large])
    }

    private func importFiles(_ result: Result<[URL], Error>) {
        guard case .success(let urls) = result else { return }
        var names: [String] = []
        for u in urls {
            let ok = u.startAccessingSecurityScopedResource()
            defer { if ok { u.stopAccessingSecurityScopedResource() } }
            if let n = AgentWorkspace.importFile(projectID, from: u) { names.append(n) }
        }
        guard !names.isEmpty else { return }
        agents.update(projectID) { $0.notes.append("Der Nutzer hat Dateien in den Arbeitsordner gelegt: \(names.joined(separator: ", ")).") }
        store.show(names.count == 1 ? "Datei hinzugefügt" : "\(names.count) Dateien hinzugefügt", symbol: "doc.badge.plus")
    }
}

// MARK: - Live-Runde

struct AgentLiveCard: View {
    var live: AgentLive
    @State private var showReasoning = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                SectionLabel(text: "Runde \(live.round) läuft")
                Spacer()
                TimelineView(.periodic(from: .now, by: 1)) { ctx in
                    Text(AgentRoundRow.duration(ctx.date.timeIntervalSince(live.startedAt)))
                        .font(Typo.caption.monospacedDigit())
                        .foregroundStyle(Theme.inkTertiary)
                }
            }
            if !live.reasoning.isEmpty {
                ReasoningDisclosure(text: live.reasoning, live: live.text.isEmpty, startedAt: live.startedAt, seconds: nil, expanded: $showReasoning)
            }
            if !live.toolCalls.isEmpty {
                ToolActivityList(calls: Array(live.toolCalls.suffix(12)))
            }
            if !live.text.isEmpty {
                MarkdownView(text: live.text.count > 4_000 ? "…" + String(live.text.suffix(4_000)) : live.text, streaming: true)
            }
            if let s = live.status {
                JellyStatus(text: s + " …", mood: .thinking)
            } else if live.text.isEmpty && live.toolCalls.isEmpty {
                JellyStatus(text: "Denkt nach …", mood: .thinking)
            }
        }
        .card()
    }
}

// MARK: - Runde im Verlauf

struct AgentRoundRow: View {
    var round: AgentRound
    @State private var expanded = false
    @Environment(AppStore.self) private var store

    static func duration(_ s: TimeInterval) -> String {
        let t = Int(max(0, s))
        if t >= 3600 { return String(format: "%d:%02d:%02d", t / 3600, (t % 3600) / 60, t % 60) }
        return String(format: "%d:%02d", t / 60, t % 60)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button {
                withAnimation(Theme.spring) { expanded.toggle() }
            } label: {
                HStack(alignment: .top, spacing: 10) {
                    Text("\(round.index)")
                        .font(Typo.captionStrong.monospacedDigit())
                        .foregroundStyle(round.error == nil ? Theme.accent : Theme.warning)
                        .frame(minWidth: 26, alignment: .leading)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(round.summary.isEmpty ? "Runde \(round.index)" : round.summary)
                            .font(Typo.callout)
                            .foregroundStyle(Theme.ink)
                            .lineLimit(expanded ? nil : 2)
                            .multilineTextAlignment(.leading)
                        HStack(spacing: 10) {
                            if !round.toolCalls.isEmpty { Label("\(round.toolCalls.count)", systemImage: "wrench.adjustable") }
                            if !round.changes.isEmpty { Label("\(round.changes.count)", systemImage: "doc") }
                            if let f = round.finishedAt { Text(AgentRoundRow.duration(f.timeIntervalSince(round.startedAt))) }
                        }
                        .font(Typo.caption)
                        .foregroundStyle(Theme.inkTertiary)
                    }
                    Spacer(minLength: 4)
                    Image(systemName: "chevron.right")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(Theme.inkTertiary)
                        .rotationEffect(.degrees(expanded ? 90 : 0))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if expanded { details }
        }
        .card(padding: 12)
    }

    @ViewBuilder private var details: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Auftrag").font(Typo.captionStrong).foregroundStyle(Theme.inkTertiary)
            Text(round.prompt).font(Typo.footnote).foregroundStyle(Theme.inkSecondary).textSelection(.enabled)
            if !round.text.isEmpty {
                Text("Notizen des Agenten").font(Typo.captionStrong).foregroundStyle(Theme.inkTertiary)
                MarkdownView(text: String(round.text.prefix(6_000)), streaming: false)
            }
            if !round.toolCalls.isEmpty {
                ToolActivityList(calls: round.toolCalls)
            }
            ForEach(Array(round.changes.enumerated()), id: \.offset) { _, c in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Image(systemName: "doc.text")
                        Text(c.path).font(Typo.footnoteMedium)
                        Spacer()
                        Text("+\(c.added)").foregroundStyle(Theme.success)
                        Text("−\(c.removed)").foregroundStyle(Theme.danger)
                    }
                    .font(Typo.caption)
                    if !c.preview.isEmpty {
                        DiffText(text: c.preview)
                    }
                }
            }
            if !round.imageIDs.isEmpty { GeneratedImagesGrid(ids: round.imageIDs) }
            if !round.fileIDs.isEmpty { GeneratedFilesList(ids: round.fileIDs) }
            if let e = round.error {
                Text(e).font(Typo.caption).foregroundStyle(Theme.warning)
            }
        }
        .transition(.opacity)
    }
}

/// Farbige Diff-Vorschau (+ grün, − rot).
struct DiffText: View {
    var text: String
    var body: some View {
        let lines = Array(text.components(separatedBy: "\n").prefix(80))
        ScrollView(.horizontal, showsIndicators: false) {
            VStack(alignment: .leading, spacing: 1) {
                ForEach(Array(lines.enumerated()), id: \.offset) { _, l in
                    Text(l.isEmpty ? " " : l)
                        .font(Typo.monoSmall)
                        .foregroundStyle(l.hasPrefix("+ ") ? Theme.success : (l.hasPrefix("- ") ? Theme.danger : Theme.inkTertiary))
                        .fixedSize()
                }
            }
            .padding(8)
        }
        .background(Theme.sunken, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
    }
}

// MARK: - Dateien des Arbeitsordners

struct AgentFilesView: View {
    var projectID: String
    @State private var entries: [AgentWorkspace.Entry] = []
    @State private var confirmDelete: AgentWorkspace.Entry?

    var body: some View {
        List {
            if entries.isEmpty {
                Text("Der Arbeitsordner ist leer.").foregroundStyle(Theme.inkTertiary)
            }
            ForEach(entries) { e in
                NavigationLink {
                    WorkspaceFileView(projectID: projectID, path: e.path)
                } label: {
                    HStack(spacing: 10) {
                        IconTile(symbol: FileFormat.symbol((e.path as NSString).pathExtension.lowercased()), size: 28)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(e.path).font(Typo.callout).lineLimit(2)
                            Text(Fmt.bytes(e.size)).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                        }
                    }
                }
                .swipeActions {
                    Button(role: .destructive) { confirmDelete = e } label: { Label("Löschen", systemImage: "trash") }
                }
            }
        }
        .paperList()
        .navigationTitle("Arbeitsordner")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                ShareLink(items: entries.compactMap { AgentWorkspace.url(projectID, $0.path) }) {
                    Image(systemName: "square.and.arrow.up")
                }
                .disabled(entries.isEmpty)
                .accessibilityLabel("Alle Dateien teilen")
            }
        }
        .onAppear { entries = AgentWorkspace.list(projectID) }
        .confirmationDialog("Datei löschen?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Löschen", role: .destructive) {
                if let e = confirmDelete { _ = AgentWorkspace.delete(projectID, e.path) }
                confirmDelete = nil
                entries = AgentWorkspace.list(projectID)
            }
        }
    }
}

struct WorkspaceFileView: View {
    var projectID: String
    var path: String
    @State private var text = ""
    @State private var showCode = false

    private var url: URL? { AgentWorkspace.url(projectID, path) }
    private var ext: String { (path as NSString).pathExtension.lowercased() }

    var body: some View {
        Group {
            if let url {
                if (ext == "html" || ext == "htm") && !showCode {
                    HTMLPreview(fileURL: url, readAccess: AgentWorkspace.dir(projectID))
                } else if ext == "svg" && !showCode {
                    SVGWebView(svg: text).id(text)
                } else if ["png", "jpg", "jpeg", "gif", "webp", "heic"].contains(ext), let img = UIImage(contentsOfFile: url.path) {
                    ScrollView { Image(uiImage: img).resizable().scaledToFit().padding() }
                } else if ext == "pdf" {
                    PDFFileView(url: url)
                } else {
                    ScrollView([.vertical, .horizontal]) {
                        Text(text)
                            .font(Typo.monoSmall)
                            .textSelection(.enabled)
                            .fixedSize(horizontal: ["md", "txt"].contains(ext) ? false : true, vertical: false)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(16)
                    }
                }
            } else {
                Text("Datei nicht gefunden.").foregroundStyle(Theme.inkTertiary)
            }
        }
        .background(Theme.canvas)
        .navigationTitle((path as NSString).lastPathComponent)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if ["html", "htm", "svg"].contains(ext) {
                ToolbarItem(placement: .primaryAction) {
                    Button { showCode.toggle() } label: {
                        Image(systemName: showCode ? "play.rectangle" : "chevron.left.forwardslash.chevron.right")
                    }
                    .accessibilityLabel(showCode ? "Vorschau" : "Code zeigen")
                }
            }
            if let url {
                ToolbarItem(placement: .primaryAction) { ShareLink(item: url) }
            }
        }
        .onAppear {
            if let t = AgentWorkspace.read(projectID, path) {
                text = t.count > 200_000 ? String(t.prefix(200_000)) + "\n… (Anzeige gekürzt)" : t
            }
        }
    }
}

// MARK: - Einstellungen eines Agenten

struct AgentProjectSettings: View {
    var projectID: String
    @Environment(AgentCenter.self) private var agents
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            if let p = agents.project(projectID) {
                Form {
                    Section {
                        Stepper("Höchstens \(p.maxRounds) Runden", value: Binding(get: { p.maxRounds }, set: { v in agents.update(projectID) { $0.maxRounds = v } }), in: 10...2000, step: 10)
                        if let m = p.model, !agents.isAutomatic(m) {
                            Stepper("Nachfragen alle \(p.approvalEvery) Runden", value: Binding(get: { p.approvalEvery }, set: { v in agents.update(projectID) { $0.approvalEvery = v } }), in: 1...200)
                        }
                        Toggle("Nachdenken (Denkmodus)", isOn: Binding(get: { p.thinking }, set: { v in agents.update(projectID) { $0.thinking = v } }))
                            .disabled(!ThinkingSupport.status(p.model, store: store).available)
                    } footer: {
                        Text("Änderungen gelten ab der nächsten Runde.")
                    }
                    Section("Ziel") {
                        TextEditor(text: Binding(get: { p.goal }, set: { v in agents.update(projectID) { $0.goal = v } }))
                            .frame(minHeight: 120)
                    }
                }
                .paperList()
                .navigationTitle("Agent")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
            }
        }
    }
}

// MARK: - Allgemeine Einstellungen

struct AgentSettingsView: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        @Bindable var store = store
        Form {
            Section {
                Stepper("Standard: höchstens \(store.settings.agent.maxRounds) Runden", value: $store.settings.agent.maxRounds, in: 10...2000, step: 10)
                Stepper("Cloud: nachfragen alle \(store.settings.agent.approvalEvery) Runden", value: $store.settings.agent.approvalEvery, in: 1...200)
                Stepper("Werkzeuge je Runde: \(store.settings.agent.toolCallsPerRound)", value: $store.settings.agent.toolCallsPerRound, in: 4...40)
            } footer: {
                Text("Modelle auf dem Gerät (und eigene Server im WLAN) arbeiten ohne Nachfrage weiter. Cloud-Modelle fragen nach der eingestellten Rundenzahl, weil jede Runde Guthaben kostet.")
            }
            Section {
                Toggle("Im Hintergrund weiterarbeiten", isOn: $store.settings.agent.backgroundWork)
                Toggle("Bildschirm anlassen, solange ein Agent arbeitet", isOn: $store.settings.agent.keepAwake)
                Toggle("Offline-Agenten nach Neustart fortsetzen", isOn: $store.settings.agent.autoResumeOffline)
                Toggle("Mitteilung bei Fertig, Frage oder Freigabe", isOn: $store.settings.agent.notify)
            } footer: {
                Text("Mit „Im Hintergrund weiterarbeiten“ arbeiten Agenten mit Cloud-Modellen weiter, wenn du Lotse verlässt – iOS zeigt den Fortschritt an und du kannst dort abbrechen. Modelle auf dem Gerät brauchen die Grafikeinheit, die iOS im Hintergrund nicht freigibt: Sie pausieren und machen beim Öffnen automatisch weiter. Wird Lotse im App-Umschalter beendet, stoppt iOS jeden Agenten.")
            }
            Section {
                Stepper("Kontext lokaler Modelle: \(store.settings.agent.localContext) Token", value: $store.settings.agent.localContext, in: 4096...32768, step: 2048)
                Stepper("Checkpoint alle \(store.settings.agent.checkpointEvery) Runden", value: $store.settings.agent.checkpointEvery, in: 0...100, step: 5)
            } footer: {
                Text("Mehr Kontext lässt lokale Agenten mehr Dateien und Verlauf sehen, braucht aber mehr Speicher. Checkpoints sichern den Arbeitsordner (0 = aus).")
            }
        }
        .paperList()
        .navigationTitle("Agent-Modus")
    }
}
