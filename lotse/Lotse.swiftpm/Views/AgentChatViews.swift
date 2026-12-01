// AgentChatViews.swift – Agenten als Chat (neu in 1.4): Der Agent arbeitet über viele Runden, sieht aber aus
// wie ein normaler, guter Chat – Auftrag oben, jede Runde als Antwort, Rückfragen, Hinweise und Freigaben
// direkt im Verlauf. Plan, Arbeitsordner und Checkpoints liegen unter „Details“.

import SwiftUI

struct AgentChatView: View {
    var projectID: String
    @Environment(AppStore.self) private var store
    @Environment(AgentCenter.self) private var agents
    @State private var draft = ""
    @State private var showDetails = false
    @FocusState private var focused: Bool

    /// Den mitgegebenen Chat-Auszug nicht in der Blase zeigen.
    static func visibleGoal(_ goal: String) -> String {
        if let r = goal.range(of: "\n\nBisheriger Chat (Auszug):") { return String(goal[..<r.lowerBound]) }
        return goal
    }

    var body: some View {
        Group {
            if let p = agents.project(projectID) {
                thread(p)
                    .safeAreaInset(edge: .bottom) { composer(p) }
            } else {
                ContentUnavailableView("Agent nicht gefunden", systemImage: "bolt.horizontal.circle",
                                       description: Text("Er wurde gelöscht. Starte im Chat einen neuen Agenten."))
            }
        }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showDetails = true } label: { Image(systemName: "list.bullet.rectangle") }
                    .accessibilityLabel("Plan, Dateien und Einstellungen")
            }
        }
        .sheet(isPresented: $showDetails) {
            NavigationStack {
                AgentProjectView(projectID: projectID)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { showDetails = false } } }
            }
            .presentationSizing(.page)
        }
    }

    // MARK: Verlauf

    private func thread(_ p: AgentProject) -> some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 18) {
                    AgentUserBubble(text: AgentChatView.visibleGoal(p.goal))
                    ForEach(p.userMessages.filter { $0.afterRound <= 0 }) { m in AgentUserBubble(text: m.text) }
                    ForEach(p.rounds) { r in
                        AgentChatRound(round: r)
                        ForEach(p.userMessages.filter { $0.afterRound == r.index }) { m in AgentUserBubble(text: m.text) }
                    }
                    if let lv = agents.live[p.id] {
                        AgentChatLive(live: lv)
                    }
                    status(p)
                    Color.clear.frame(height: 1).id("ende")
                }
                .padding(.horizontal, 20)
                .padding(.top, 16)
                .padding(.bottom, 24)
                .readableWidth()
            }
            .scrollDismissesKeyboard(.interactively)
            .onAppear { proxy.scrollTo("ende", anchor: .bottom) }
            .onChange(of: p.rounds.count) { _, _ in withAnimation(Theme.spring) { proxy.scrollTo("ende", anchor: .bottom) } }
            .onChange(of: p.status) { _, _ in withAnimation(Theme.spring) { proxy.scrollTo("ende", anchor: .bottom) } }
            .onChange(of: p.userMessages.count) { _, _ in withAnimation(Theme.spring) { proxy.scrollTo("ende", anchor: .bottom) } }
        }
        .background(AppBackground())
    }

    @ViewBuilder
    private func status(_ p: AgentProject) -> some View {
        switch p.status {
        case .running:
            if agents.live[p.id] == nil { JellyStatus(text: "Arbeitet …", mood: .thinking) }
        case .waitingUser:
            card(symbol: "questionmark.bubble", title: "Frage an dich") {
                MarkdownView(text: p.question ?? "Der Agent braucht eine Entscheidung von dir.")
                Text("Antworte unten – danach arbeitet er weiter.").font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
            }
        case .waitingApproval:
            card(symbol: "hand.raised", title: "Weitermachen?") {
                Text(p.statusNote ?? "Der Agent wartet auf deine Freigabe.").font(Typo.callout).foregroundStyle(Theme.ink)
                HStack(spacing: 10) {
                    Button("10 Runden") { agents.approve(p.id, rounds: 10) }.buttonStyle(.glassProminent).tint(Theme.accent)
                    Button("50 Runden") { agents.approve(p.id, rounds: 50) }.buttonStyle(.glass)
                    Button("Anhalten") { agents.pause(p.id) }.buttonStyle(.glass)
                }
            }
        case .done:
            if let r = p.finalReport, !r.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Label("Fertig", systemImage: "checkmark.seal").font(Typo.footnoteMedium).foregroundStyle(Theme.success)
                    MarkdownView(text: r)
                }
            } else {
                Label("Fertig", systemImage: "checkmark.seal").font(Typo.footnoteMedium).foregroundStyle(Theme.success)
            }
        case .paused, .failed, .idle:
            card(symbol: p.status == .failed ? "exclamationmark.triangle" : "pause.circle",
                 title: p.status == .failed ? "Angehalten wegen eines Fehlers" : (p.status == .idle ? "Bereit" : "Pausiert")) {
                if let n = p.statusNote { Text(n).font(Typo.callout).foregroundStyle(Theme.inkSecondary) }
                Button {
                    agents.start(p.id)
                } label: { Label("Weiterarbeiten", systemImage: "play.fill") }
                .buttonStyle(.glassProminent)
                .tint(Theme.accent)
            }
        }
    }

    private func card<C: View>(symbol: String, title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(title, systemImage: symbol).font(Typo.subhead.weight(.semibold)).foregroundStyle(Theme.ink)
            content()
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline))
    }

    // MARK: Eingabe

    private func placeholder(_ p: AgentProject) -> String {
        switch p.status {
        case .waitingUser: return "Antworte dem Agenten …"
        case .running, .waitingApproval: return "Hinweis für den Agenten …"
        default: return "Neuer Auftrag an den Agenten …"
        }
    }

    private func composer(_ p: AgentProject) -> some View {
        VStack(spacing: 6) {
            if p.status == .running {
                backgroundChip(p)
            }
            HStack(alignment: .bottom, spacing: 8) {
                TextField(placeholder(p), text: $draft, axis: .vertical)
                    .textFieldStyle(.plain)
                    .font(Typo.body)
                    .lineLimit(1...6)
                    .focused($focused)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                    .accessibilityLabel("Nachricht an den Agenten")
                if p.status == .running && draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    Button { agents.pause(p.id) } label: {
                        Image(systemName: "stop.fill")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .background(Theme.ink, in: Circle())
                    }
                    .padding(6)
                    .accessibilityLabel("Agent anhalten")
                } else {
                    Button { send(p) } label: {
                        Image(systemName: "arrow.up")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .background(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? Theme.inkQuaternary : Theme.accent, in: Circle())
                    }
                    .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .padding(6)
                    .accessibilityLabel("Senden")
                }
            }
            .glassEffect(.regular, in: .rect(cornerRadius: 26))
        }
        .padding(.horizontal, 12)
        .padding(.bottom, 8)
        .readableWidth()
    }

    /// Schalter „Im Hintergrund weiterarbeiten“ – nur für Cloud-Modelle möglich.
    @ViewBuilder
    private func backgroundChip(_ p: AgentProject) -> some View {
        let isLocal = (p.model ?? agents.defaultAgentModel)?.isLocal ?? true
        let on = store.settings.agent.backgroundWork
        Button {
            store.settings.agent.backgroundWork.toggle()
            store.show(on ? "Pausiert, wenn Lotse geschlossen wird" : "Arbeitet weiter, auch wenn Lotse geschlossen wird – gilt ab dem nächsten Start",
                       symbol: "moon.zzz")
        } label: {
            Label(isLocal ? "Lokales Modell: pausiert im Hintergrund" : (on ? "Arbeitet im Hintergrund weiter" : "Pausiert im Hintergrund"),
                  systemImage: on && !isLocal ? "moon.stars" : "pause.circle")
                .font(Typo.footnoteMedium)
                .foregroundStyle(on && !isLocal ? Theme.accent : Theme.inkSecondary)
                .padding(.horizontal, 12)
                .frame(height: 30)
                .background(on && !isLocal ? Theme.accentSoft : Theme.sunken, in: Capsule())
        }
        .buttonStyle(.plain)
        .disabled(isLocal)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 4)
        .accessibilityHint("Schaltet um, ob der Agent weiterarbeitet, wenn Lotse geschlossen ist.")
    }

    private func send(_ p: AgentProject) {
        let t = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        switch p.status {
        case .waitingUser: agents.answer(p.id, t)
        case .running, .waitingApproval: agents.addNote(p.id, t)
        default: agents.continueWith(p.id, instruction: t)
        }
        draft = ""
        Haptics.tap(store)
    }
}

/// Nachricht des Nutzers – gleiche Blase wie im Chat.
struct AgentUserBubble: View {
    var text: String
    var body: some View {
        HStack {
            Spacer(minLength: 48)
            Text(text)
                .font(Typo.body)
                .foregroundStyle(Theme.ink)
                .textSelection(.enabled)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(Theme.accentSoft, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
    }
}

/// Eine abgeschlossene Runde als Antwort im Verlauf, Details aufklappbar.
struct AgentChatRound: View {
    var round: AgentRound

    private var answer: String {
        let t = AgentCenter.stripThink(round.text)
        return t.isEmpty ? round.summary : t
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if !answer.isEmpty {
                MarkdownView(text: answer)
            }
            if !round.imageIDs.isEmpty { GeneratedImagesGrid(ids: round.imageIDs) }
            if !round.fileIDs.isEmpty { GeneratedFilesList(ids: round.fileIDs) }
            if let e = round.error {
                Label(e, systemImage: "exclamationmark.triangle").font(Typo.footnote).foregroundStyle(Theme.warning)
            }
            // Schritt, Werkzeuge, Dateiänderungen – aufklappbar
            AgentRoundRow(round: round)
                .padding(10)
                .background(Theme.sunken.opacity(0.6), in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
        }
    }
}

/// Die gerade laufende Runde, live mitgeschrieben.
struct AgentChatLive: View {
    var live: AgentLive

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            let text = AgentCenter.stripThink(live.text)
            if !text.isEmpty {
                MarkdownView(text: text.count > 4_000 ? "…" + String(text.suffix(4_000)) : text, streaming: true)
            }
            if let running = live.toolCalls.last(where: { $0.status == .running }) {
                JellyStatus(text: ToolLabels.running(running.name) + " …", mood: .writing)
            } else {
                JellyStatus(text: (live.status ?? "Runde \(live.round) läuft") + " …", mood: .thinking)
            }
        }
    }
}
