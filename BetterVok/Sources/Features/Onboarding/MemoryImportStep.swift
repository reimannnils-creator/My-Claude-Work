import SwiftUI

// ============================================================================
// „Besseres Gedächtnis importieren?“: Engine wählen und bei Bedarf gleich laden.
// Ehrlich: kein Modell außer einem Cloud-Modell mit Bild-Eingabe versteht Fotos; die anderen bekommen Text aus der Texterkennung.
// ============================================================================

@MainActor struct MemoryImportStep: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engines: EngineStore
    @State private var noAI = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center, spacing: 10) {
                MascotView(kind: .piks, mood: .think, width: 110)
                SpeechBubble(tail: .left) {
                    Text("Besseres Gedächtnis importieren?").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Text("Mit einem KI-Modell erklärt Piks besser, gibt Hinweise und baut Kurse aus Fotos. Du kannst das jetzt wählen oder später in den Einstellungen ändern.")
                .bvFont(16, .bold).foregroundStyle(Theme.wolf)

            engineCard(.apple, available: engines.appleIntelligenceAvailable, unavailableNote: "Auf diesem Gerät nicht verfügbar.") { EmptyView() }
            engineCard(.gemma3_1b, available: true, unavailableNote: "") { EngineDownloadControls(kind: .gemma3_1b) }
            engineCard(.qwen3_0_6b, available: true, unavailableNote: "") { EngineDownloadControls(kind: .qwen3_0_6b) }
            engineCard(.byok, available: true, unavailableNote: "") { ByokEditor(compact: true) }

            Button {
                noAI = true
                store.profile.chosenMemory = nil
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Ohne KI starten").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                        Text("Piks nutzt einfache Regeln. Fotos liest die Texterkennung des Geräts.")
                            .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                    }
                    Spacer()
                    if noAI && store.profile.chosenMemory == nil { ArtIcon.ic("check", 22, tint: Theme.green) }
                }
                .padding(14)
                .frame(minHeight: 64)
                .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(noAI && store.profile.chosenMemory == nil ? Theme.goldL : Theme.snow))
                .liftSmall()
                .contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle())
        }
    }

    @ViewBuilder
    private func engineCard<C: View>(_ kind: EngineKind, available: Bool, unavailableNote: String, @ViewBuilder extra: () -> C) -> some View {
        let chosen = store.profile.chosenMemory == kind
        VStack(alignment: .leading, spacing: 10) {
            Button {
                guard available else { return }
                noAI = false
                store.profile.chosenMemory = kind
                engines.selected = kind
                if kind == .byok { engines.selected = .byok }
            } label: {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(kind.title).bvFont(18, .heavy).foregroundStyle(available ? Theme.ink : Theme.hare)
                        Text(available ? EngineInfo.detail(kind) : unavailableNote)
                            .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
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
            if chosen && available {
                extra()
            }
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(chosen ? Theme.goldL : Theme.snow))
        .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(chosen ? Theme.gold : Color.clear, lineWidth: 2.5))
        .liftSmall()
        .opacity(available ? 1 : 0.6)
        .accessibilityElement(children: .contain)
    }
}
