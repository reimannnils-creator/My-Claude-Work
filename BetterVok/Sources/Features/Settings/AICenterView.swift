import SwiftUI

// ============================================================================
// KI-Zentrale: Apple Intelligence, Gemma 3, Qwen3, eigener Schlüssel (alle 14 Anbieter). Mit Verbindungstest und ehrlichen Hinweisen.
// ============================================================================

@MainActor struct AICenterView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engines: EngineStore
    @EnvironmentObject private var services: AppServices

    @State private var probing = false
    @State private var probeText: String? = nil
    @State private var probeError: String? = nil

    var body: some View {
        PageScaffold(title: "KI-Zentrale") {
            NoticeCard(style: .info, text: "Welche KI darf Piks nutzen?",
                       detail: "Apple Intelligence, Gemma und Qwen verstehen nur Text und laufen auf dem Gerät. Nur Cloud-Modelle mit Bild-Eingabe (über deinen Schlüssel) verstehen Fotos direkt. Ohne KI arbeitet Piks mit einfachen Regeln.")

            statusCard

            MaxCreditCard()

            engineCard(.apple, available: engines.appleIntelligenceAvailable, note: "Auf diesem Gerät nicht verfügbar.") { EmptyView() }
            ForEach(EngineKind.allCases.filter { $0.isLocalDownload }) { k in
                engineCard(k, available: k.fitsThisDevice, note: EngineInfo.tooBig(k)) { EngineDownloadControls(kind: k) }
            }
            engineCard(.byok, available: true, note: "") { ByokEditor() }

            SettingsGroup(title: "Test") {
                Text("Schickt eine kurze Frage an die aktive Engine, damit du siehst, ob sie antwortet.")
                    .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                ChunkyButton(tone: .green, small: true, action: { probe() }, label: { Text(probing ? "Wartet auf Antwort …" : "Aktive Engine testen") })
                    .disabled(probing)
                if let t = probeText { NoticeCard(style: .good, text: "Antwort", detail: t) }
                if let e = probeError { NoticeCard(style: .error, text: "Keine Antwort", detail: e) }
            }
        }
        .onAppear { engines.refreshAvailability() }
    }

    private var statusCard: some View {
        SettingsGroup(title: "Jetzt aktiv") {
            HStack(spacing: 10) {
                ArtIcon.il("talk", 30)
                VStack(alignment: .leading, spacing: 2) {
                    Text(engines.selected == .byok ? (engines.maxActive ? engines.activeEngineName : "Eigener Schlüssel · \(engines.byokProvider.title)") : engines.selected.title)
                        .bvFont(17, .heavy).foregroundStyle(Theme.ink)
                    Text(services.ai.isAIAvailable ? "Einsatzbereit" : "Nicht einsatzbereit: Piks nutzt einfache Regeln")
                        .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(services.ai.isAIAvailable ? Theme.greenInk : Theme.redInk)
                }
            }
            HStack(spacing: 8) {
                ArtIcon.ic(services.ai.visionAvailable ? "check" : "x", 18, tint: services.ai.visionAvailable ? Theme.green : Theme.hare)
                Text(services.ai.visionAvailable ? "Versteht Bilder direkt" : "Versteht keine Bilder (Texterkennung liest Fotos)")
                    .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
        }
    }

    @ViewBuilder
    private func engineCard<C: View>(_ kind: EngineKind, available: Bool, note: String, @ViewBuilder extra: () -> C) -> some View {
        let chosen = engines.selected == kind
        VStack(alignment: .leading, spacing: 12) {
            Button {
                guard available else { return }
                engines.selected = kind
                store.profile.chosenMemory = kind
            } label: {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(kind.title).bvFont(18, .heavy).foregroundStyle(available ? Theme.ink : Theme.hare)
                        Text(available ? EngineInfo.detail(kind) : note).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                            .multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 4)
                    if chosen { ArtIcon.ic("check", 22, tint: Theme.green) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!available)
            if available { extra() }
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(chosen ? Theme.goldL : Theme.snow))
        .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(chosen ? Theme.gold : Color.clear, lineWidth: 2.5))
        .liftSmall()
        .opacity(available ? 1 : 0.6)
    }

    private func probe() {
        probing = true
        probeText = nil
        probeError = nil
        Task {
            guard let engine = engines.currentEngine() else {
                probeError = "Es ist keine Engine einsatzbereit. Lade ein Modell oder trage einen Schlüssel ein."
                probing = false
                return
            }
            do {
                let text = try await engine.generate([ChatMessage(.user, "Sag in einem kurzen deutschen Satz Hallo.")], maxTokens: 60)
                probeText = text.bvTrimmed.isEmpty ? "(leere Antwort)" : text.bvTrimmed
            } catch {
                probeError = error.localizedDescription
            }
            probing = false
        }
    }
}
