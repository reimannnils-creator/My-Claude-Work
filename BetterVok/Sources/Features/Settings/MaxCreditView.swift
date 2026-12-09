import SwiftUI

// ============================================================================
// „Dein Max-Guthaben“: Claude, ChatGPT und die ElevenLabs-Stimme direkt in der App, ohne eigenen Schlüssel.
// Die Karte sagt ehrlich, was gerade fehlt: kein Max-Abo, Server nicht eingerichtet oder Abo noch nicht bestätigt.
// ============================================================================

@MainActor struct MaxCreditCard: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engines: EngineStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @ObservedObject private var cloud = MaxCloud.shared
    @State private var restoring = false
    @AppStorage(DictationService.maxSTTKey) private var sttOn = true

    var body: some View {
        let st = PlanStyle.of(.maxVok)
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                PlanBadge(plan: .maxVok, size: 13)
                Text("Dein Max-Guthaben").bvFont(18, .heavy).foregroundStyle(Theme.ink)
                Spacer(minLength: 0)
            }
            Text("Claude, ChatGPT und eine natürliche Stimme (ElevenLabs) laufen direkt über better/vok. Du brauchst keinen eigenen Schlüssel.")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                .fixedSize(horizontal: false, vertical: true)

            if store.plan != .maxVok {
                NoticeCard(style: .info, text: "Gehört zu Maxvok",
                           detail: "Mit Maxvok bekommst du jeden Monat Guthaben für Claude, ChatGPT, Stimme und Spracherkennung.")
                ChunkyButton(tone: .white, small: true, action: { router.present(.upgrade(.maxVok)) }, label: { Text("Maxvok ansehen") })
            } else if !cloud.isConfigured {
                NoticeCard(style: .warn, text: "Der Max-Server ist noch nicht eingerichtet",
                           detail: "Das Guthaben läuft über einen Server, den der Entwickler einrichtet (server/max-proxy). Bis dahin nutzt du deinen eigenen Schlüssel.")
            } else if cloud.token.isEmpty {
                NoticeCard(style: .warn, text: "Dein Max-Abo ist noch nicht bestätigt",
                           detail: "Das Guthaben braucht ein echtes Abo vom App Store. Ein reiner Testzugang reicht dafür nicht. Tippe auf „Käufe wiederherstellen“.")
                ChunkyButton(tone: .white, small: true, action: {
                    restoring = true
                    Task { await services.plans.restore(); restoring = false }
                }, label: { Text(restoring ? "Prüft …" : "Käufe wiederherstellen") }).disabled(restoring)
            } else {
                choice
                Toggle(isOn: $sttOn) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Genauere Spracherkennung").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink)
                        Text("Bei Sprech-Aufgaben prüft ElevenLabs deine Aufnahme zusätzlich. Braucht Internet; ohne Netz zählt die Erkennung des Geräts.")
                            .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    }
                }
                .tint(st.top)
                if let u = cloud.usage { usage(u, st) } else {
                    Text("Verbrauch wird geladen …").bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
                }
                if let e = cloud.lastError { NoticeCard(style: .error, text: "Max-Server", detail: e) }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .bvCard(padding: 16)
        .task { await cloud.refreshUsage() }
    }

    private var choice: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Was soll antworten?").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            HStack(spacing: 8) {
                option("Claude", on: engines.maxChoice == .claude && engines.selected == .byok) { engines.useMax(.claude) }
                option("ChatGPT", on: engines.maxChoice == .gpt && engines.selected == .byok) { engines.useMax(.gpt) }
                option("Eigener Schlüssel", on: engines.maxChoice == nil && engines.selected == .byok) { engines.useMax(nil) }
            }
            Text(engines.maxActive ? "Piks nutzt gerade: \(engines.activeEngineName)." : "Wähle Claude oder ChatGPT, dann antwortet Piks damit.")
                .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
        }
    }

    private func option(_ title: String, on: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .bvFont(14, .heavy, relativeTo: .footnote)
                .foregroundStyle(on ? Color.white : Theme.ink)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(on ? PlanStyle.of(.maxVok).top : Theme.polar))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func usage(_ u: MaxUsage, _ st: PlanStyle) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Verbrauch diesen Monat").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            bar("Chat", u.chatFraction, "\(compact(u.chatUsed)) von \(compact(u.chatLimit)) Token", st)
            bar("Stimme", u.ttsFraction, "\(compact(u.ttsUsed)) von \(compact(u.ttsLimit)) Zeichen", st)
            bar("Sprechen erkennen", u.sttFraction, "\(u.sttUsed / 60) von \(u.sttLimit / 60) Minuten", st)
        }
    }

    private func bar(_ title: String, _ value: Double, _ detail: String, _ st: PlanStyle) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(title).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.ink)
                Spacer()
                Text(detail).bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
            }
            BVProgressBar(value: value, tint: st.top, height: 10, tint2: st.bottom, sparkOnGrow: false)
        }
    }

    private func compact(_ n: Int) -> String {
        if n >= 1_000_000 { return String(format: "%.1f Mio.", Double(n) / 1_000_000).replacingOccurrences(of: ".", with: ",") }
        if n >= 10_000 { return "\(n / 1000) Tsd." }
        return "\(n)"
    }
}

/// Zusatz im Stimmen-Auswahlfeld, wenn „Max-Stimme“ gewählt ist: Zustand und Sprecher vom Server.
@MainActor struct MaxVoiceControls: View {
    @ObservedObject var speech: SpeechService
    @ObservedObject private var cloud = MaxCloud.shared
    @State private var voices: [(id: String, name: String)] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if !cloud.isConfigured {
                NoticeCard(style: .warn, text: "Der Max-Server ist noch nicht eingerichtet", detail: "Bis dahin spricht die Gerätestimme.")
            } else if cloud.token.isEmpty {
                NoticeCard(style: .warn, text: "Dafür braucht es ein Max-Abo", detail: "Unter KI-Zentrale → Dein Max-Guthaben siehst du, was fehlt. Bis dahin spricht die Gerätestimme.")
            } else if voices.count > 1 {
                LabeledField(title: "Sprecher") {
                    Menu {
                        Button("Automatisch") { speech.cloud.voice = "" }
                        ForEach(voices, id: \.id) { v in Button(v.name) { speech.cloud.voice = v.id } }
                    } label: {
                        HStack {
                            Text(voices.first(where: { $0.id == speech.cloud.voice })?.name ?? "Automatisch").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                            Spacer()
                            ArtIcon.ic("caret", 16, tint: Theme.wolf)
                        }
                        .padding(.horizontal, 14).frame(minHeight: 52)
                        .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
                    }
                }
            }
        }
        .task(id: cloud.token) {
            if cloud.isReady { voices = await cloud.voices() }
        }
    }
}
