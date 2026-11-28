import SwiftUI
import UIKit

// ============================================================================
// Sprachmodus: Mikro -> Spracherkennung -> KI -> Vorlesen. Aufgaben-Karten, Tastatur als Alternative.
// Die eigentliche Logik steckt im Sprachchat (services.voice); hier ist nur die Oberfläche.
// ============================================================================

@MainActor struct VoiceModeView: View {
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        if store.currentCourse == nil {
            VStack(spacing: 0) {
                HStack {
                    IconButton(icon: "x", label: "Schließen") { router.dismissCover() }
                    Spacer()
                }
                .padding(.horizontal, 8)
                EmptyStateView(kind: .piks, mood: .think, title: "Erst ein Kurs", message: "Für den Sprachmodus brauche ich Wörter. Erstelle zuerst einen Kurs.")
                Spacer()
            }
            .bvScreen()
        } else {
            VoiceInner(voice: services.voice)
        }
    }
}

@MainActor private struct VoiceInner: View {
    @ObservedObject var voice: VoiceChatService
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    @State private var typing = false
    @State private var typed = ""
    @State private var answered: Set<UUID> = []
    @State private var helpOpen = false
    @State private var ended = false

    var body: some View {
        VStack(spacing: 0) {
            header
            chat
            controls
        }
        .bvScreen()
        .onAppear {
            if services.dictation.isAvailable == false { typing = true }
            voice.start(course: store.currentCourse, character: .piks)
        }
        .onDisappear { endSession() }
        .onChange(of: voice.appAction) { _, a in
            guard let a = a else { return }
            voice.appAction = nil
            perform(a)
        }
    }

    /// Aktion aus dem Gespräch ausführen: Lektion, Spiel oder Rollenspiel starten.
    private func perform(_ a: VoiceAppAction) {
        let actions = LearnActions(store: store, services: services, router: router)
        endSession()
        router.dismissCover()
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 550_000_000)
            switch a {
            case .lesson: actions.startNextLesson()
            case .game(let g): router.tab = .practice; if let g = g { router.present(.game(g)) }
            case .roleplay(let topic): router.present(.roleplay(topic))
            }
        }
    }

    private func endSession() {
        if ended { return }
        ended = true
        voice.end()
    }

    // MARK: Kopf

    private var header: some View {
        HStack(spacing: 6) {
            IconButton(icon: "x", label: "Sprachmodus beenden") {
                endSession()
                router.dismissCover()
            }
            Spacer()
            VStack(spacing: 1) {
                Text("Sprachmodus").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                if let c = store.currentCourse {
                    Text(c.title).bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).lineLimit(1)
                }
            }
            Spacer()
            Color.clear.frame(width: 44, height: 44)
        }
        .padding(.horizontal, 8)
        .frame(height: 56)
    }

    // MARK: Verlauf

    private var latestTaskID: UUID? { return voice.turns.last(where: { $0.task != nil })?.id }

    private var chat: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 12) {
                    if voice.turns.isEmpty {
                        Text("Piks überlegt sich die erste Frage …").bvFont(16, .bold).foregroundStyle(Theme.wolf).padding(.top, 20)
                    }
                    ForEach(voice.turns) { turn in
                        row(turn).id(turn.id)
                    }
                    if voice.phase == .thinking {
                        HStack {
                            SpeechBubble("…", tail: .left)
                            Spacer(minLength: 40)
                        }
                        .id("thinking")
                    }
                    Color.clear.frame(height: 4).id("end")
                }
                .padding(.horizontal, 16).padding(.top, 6)
                .bvColumn(560)
            }
            .onChange(of: voice.turns.count) { _, _ in
                withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo("end", anchor: .bottom) }
            }
            .onChange(of: voice.phase) { _, _ in
                withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo("end", anchor: .bottom) }
            }
        }
    }

    private func row(_ turn: VoiceTurn) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if turn.fromUser {
                HStack {
                    Spacer(minLength: 50)
                    Text(turn.text).bvFont(17, .bold).foregroundStyle(Theme.greenInk)
                        .padding(.horizontal, 14).padding(.vertical, 10)
                        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.greenL))
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Du: \(turn.text)")
            } else {
                HStack {
                    SpeechBubble(turn.text, tail: .left)
                    Spacer(minLength: 30)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Piks: \(turn.text)")
                if let t = turn.task {
                    VoiceTaskCard(task: t, enabled: turn.id == latestTaskID && !answered.contains(turn.id) && voice.phase != .thinking,
                                  onAnswer: { choice, text, pairs in
                        answered.insert(turn.id)
                        services.feedback.play(.tap)
                        voice.answer(turnID: turn.id, choice: choice, text: text, pairs: pairs)
                    })
                }
            }
        }
    }

    // MARK: Steuerung

    private var statusText: String {
        switch voice.phase {
        case .idle:
            if voice.handsFree && voice.listeningPaused { return "Pause. Tippe aufs Mikrofon" }
            return typing ? "Schreibe deine Antwort" : (voice.handsFree ? "Gleich höre ich wieder zu" : "Tippe aufs Mikrofon und sprich")
        case .listening: return "Piks hört zu"
        case .thinking: return "Piks überlegt"
        case .speaking: return "Piks spricht"
        }
    }

    private var controls: some View {
        VStack(spacing: 10) {
            if services.dictation.isAvailable == false {
                NoticeCard(style: .info, text: "Spracherkennung ist gerade nicht verfügbar. Du kannst stattdessen tippen.")
            }
            HStack(spacing: 14) {
                MascotView(kind: .piks, mood: voice.phase == .speaking ? .happy : (voice.phase == .thinking ? .think : .idle), width: 84,
                           talking: voice.phase == .speaking, listening: voice.phase == .listening)
                    .frame(width: 84, height: 60)
                VStack(alignment: .leading, spacing: 4) {
                    Text(statusText).bvFont(16, .heavy).foregroundStyle(Theme.ink)
                    if voice.phase == .listening {
                        if voice.partialTranscript.isEmpty {
                            LevelWaveView(level: voice.level, active: true).frame(height: 28)
                        } else {
                            Text(voice.partialTranscript).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).lineLimit(2)
                        }
                    }
                }
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)

            if typing {
                HStack(spacing: 8) {
                    BVField(placeholder: "Antwort tippen", text: $typed, submit: { sendTyped() })
                    Button { sendTyped() } label: {
                        ArtIcon.ic("send", 22, tint: .white).frame(width: 52, height: 52)
                            .background(Circle().fill(typed.trimmingCharacters(in: .whitespaces).isEmpty ? Theme.hare : Theme.green))
                    }
                    .buttonStyle(PressableStyle(scale: 0.92))
                    .disabled(typed.trimmingCharacters(in: .whitespaces).isEmpty || voice.phase == .thinking)
                    .accessibilityLabel("Senden")
                }
            }

            optionsRow
            HStack(spacing: 12) {
                Button {
                    typing.toggle()
                } label: {
                    HStack(spacing: 6) {
                        ArtIcon.ic("pencil", 18, tint: Theme.blue)
                        Text(typing ? "Tastatur aus" : "Tippen").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.blueInk)
                    }
                    .frame(minHeight: 48).padding(.horizontal, 10)
                }
                .buttonStyle(PressableStyle(scale: 0.96))
                Spacer()
                micButton
                Spacer()
                if voice.phase == .speaking {
                    Button { voice.stopSpeaking() } label: {
                        Text("Stopp").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.redInk)
                            .frame(minWidth: 64, minHeight: 48)
                    }
                    .buttonStyle(PressableStyle(scale: 0.96))
                    .accessibilityLabel("Vorlesen stoppen")
                } else {
                    Button { helpOpen.toggle() } label: {
                        Text("Hilfe").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                            .frame(minWidth: 64, minHeight: 48)
                    }
                    .buttonStyle(PressableStyle(scale: 0.96))
                }
            }
            if helpOpen { helpCard }
        }
        .padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 10)
        .frame(maxWidth: 560).frame(maxWidth: .infinity)
        .background(Theme.paper.shadow(color: Theme.shadowBase.opacity(0.12), radius: 8, x: 0, y: -4).ignoresSafeArea(edges: .bottom))
    }

    /// Freihändig, Dazwischenreden und die aktuellen Lernwünsche (die KI kann sie im Gespräch ändern).
    private var optionsRow: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                toggleChip(title: "Freihändig", on: voice.handsFree, icon: "mic") { voice.handsFree.toggle() }
                if voice.handsFree {
                    toggleChip(title: "Dazwischenreden", on: voice.bargeIn, icon: "chat") { voice.bargeIn.toggle() }
                }
                Spacer(minLength: 0)
            }
            if let c = store.currentCourse {
                let wishes = store.learnerWishes(for: c)
                if !wishes.isEmpty {
                    HStack(spacing: 6) {
                        ArtIcon.il("sparkle", 20)
                        Text("Wünsche: " + wishes.prefix(3).joined(separator: " · "))
                            .bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.purpleInk).lineLimit(1)
                        Spacer(minLength: 4)
                        Button("Löschen") { store.clearWishes(); services.feedback.play(.tap) }
                            .bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    }
                    .padding(.horizontal, 10).frame(minHeight: 36)
                    .background(Capsule().fill(Theme.purpleL))
                }
            }
        }
    }

    private func toggleChip(title: String, on: Bool, icon: String, action: @escaping () -> Void) -> some View {
        Button {
            services.feedback.play(.select)
            action()
        } label: {
            HStack(spacing: 6) {
                ArtIcon.ic(icon, 16, tint: on ? .white : Theme.wolf)
                Text(title).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(on ? .white : Theme.wolf)
            }
            .padding(.horizontal, 12).frame(minHeight: 36)
            .background(Capsule().fill(on ? Theme.green : Theme.polar))
        }
        .buttonStyle(PressableStyle(scale: 0.95))
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private var micButton: some View {
        let listening = voice.phase == .listening
        return Button { voice.pressMic() } label: {
            ArtIcon.ic(listening ? "check" : "mic", 34, tint: .white)
                .frame(width: 84, height: 84)
                .background(Circle().fill(listening ? Theme.red : Theme.blue))
                .overlay(Circle().strokeBorder(Color.white.opacity(0.35), lineWidth: 2))
                .liftSmall()
        }
        .buttonStyle(PressableStyle(scale: 0.92))
        .disabled(voice.phase == .thinking)
        .opacity(voice.phase == .thinking ? 0.6 : 1)
        .accessibilityLabel(listening ? "Aufnahme beenden und senden" : "Aufnahme starten")
    }

    private func sendTyped() {
        let t = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.isEmpty || voice.phase == .thinking { return }
        typed = ""
        voice.send(text: t)
    }

    private var helpCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Klappt das Mikrofon nicht?").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink)
            Text("Erlaube Mikrofon und Spracherkennung in den iPhone-Einstellungen unter BetterVok. Tippen geht immer.")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
            Button("Einstellungen öffnen") {
                if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
            }
            .bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.blueInk).frame(minHeight: 44)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }
}
