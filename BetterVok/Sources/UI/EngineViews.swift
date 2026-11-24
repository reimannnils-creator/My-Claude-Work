import SwiftUI

/// Beschreibung der Engines (gemeinsam für Onboarding und Einstellungen).
enum EngineInfo {
    static func icon(_ kind: EngineKind) -> String {
        switch kind {
        case .apple: return "apple.logo"
        case .gemma3_1b: return "cpu"
        case .qwen3_0_6b: return "bolt.horizontal.circle"
        case .byok: return "key.fill"
        }
    }

    static func subtitle(_ kind: EngineKind) -> String {
        switch kind {
        case .apple: return "Läuft direkt auf deinem Gerät. Kein Download nötig."
        case .gemma3_1b: return "≈ 0,7 GB · läuft lokal, auch ohne Internet."
        case .qwen3_0_6b: return "≈ 0,4 GB · kleiner und schneller, läuft lokal."
        case .byok: return "Dein eigener Schlüssel von Anthropic, OpenAI oder Google."
        }
    }
}

/// Zeigt Download-Zustand eines lokalen Modells (Fortschrittsbalken, bereit, Fehler).
struct ModelStateView: View {
    @EnvironmentObject private var engineStore: EngineStore
    let kind: EngineKind
    var showBackgroundNote: Bool

    init(kind: EngineKind, showBackgroundNote: Bool = false) {
        self.kind = kind
        self.showBackgroundNote = showBackgroundNote
    }

    var body: some View {
        let state = engineStore.modelStates[kind] ?? .notDownloaded
        switch state {
        case .notDownloaded:
            Text("Noch nicht geladen")
                .font(Font.bv(.footnote, .semibold))
                .foregroundStyle(Theme.muted)
        case .downloading(let progress):
            VStack(alignment: .leading, spacing: 6) {
                BVProgressBar(value: progress, tint: Theme.blue, height: 12)
                Text("Lädt … \(Int((progress * 100).rounded())) %")
                    .font(Font.bv(.footnote, .bold))
                    .foregroundStyle(Theme.blueDark)
                if showBackgroundNote {
                    Text("Du kannst schon weitermachen. Der Download läuft im Hintergrund weiter.")
                        .font(Font.bv(.footnote, .medium))
                        .foregroundStyle(Theme.muted)
                }
            }
        case .ready:
            Label("Bereit", systemImage: "checkmark.circle.fill")
                .font(Font.bv(.footnote, .bold))
                .foregroundStyle(Theme.leafDark)
        case .failed(let message):
            Label(message, systemImage: "exclamationmark.triangle.fill")
                .font(Font.bv(.footnote, .semibold))
                .foregroundStyle(Theme.redDark)
        }
    }
}

/// Anbieter wählen, Schlüssel einfügen und speichern (gespeichert nur über setByokKey).
struct ByokKeyForm: View {
    @EnvironmentObject private var engineStore: EngineStore
    @Binding var key: String
    var onSaved: () -> Void

    init(key: Binding<String>, onSaved: @escaping () -> Void = {}) {
        self._key = key
        self.onSaved = onSaved
    }

    private var providerBinding: Binding<BYOKProvider> {
        Binding(
            get: { engineStore.byokProvider },
            set: { engineStore.byokProvider = $0 }
        )
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Anbieter")
                    .font(Font.bv(.subheadline, .bold))
                    .foregroundStyle(Theme.ink)
                Spacer()
                Picker("Anbieter", selection: providerBinding) {
                    ForEach(BYOKProvider.allCases) { provider in
                        Text(provider.title).tag(provider)
                    }
                }
                .pickerStyle(.menu)
                .tint(Theme.forest)
            }

            SecureField("Schlüssel hier einfügen", text: $key)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .font(Font.bv(.body, .medium))
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(Theme.cream)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .stroke(Theme.line, lineWidth: 2)
                )

            Button {
                saveKey()
            } label: {
                Text("Schlüssel speichern")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .blue))
            .disabled(key.bvTrimmed.isEmpty)

            if engineStore.hasByokKey {
                HStack {
                    Label("Für diesen Anbieter ist ein Schlüssel gespeichert", systemImage: "checkmark.seal.fill")
                        .font(Font.bv(.footnote, .bold))
                        .foregroundStyle(Theme.leafDark)
                    Spacer()
                    Button("Löschen") {
                        engineStore.clearByokKey(for: engineStore.byokProvider)
                    }
                    .font(Font.bv(.footnote, .heavy))
                    .foregroundStyle(Theme.redDark)
                    .frame(minWidth: 44, minHeight: 44)
                }
            }

            Text("Der Schlüssel wird nur für Anfragen an den gewählten Anbieter benutzt.")
                .font(Font.bv(.caption, .medium))
                .foregroundStyle(Theme.muted)
        }
    }

    private func saveKey() {
        let trimmed = key.bvTrimmed
        guard !trimmed.isEmpty else { return }
        engineStore.setByokKey(trimmed, for: engineStore.byokProvider)
        engineStore.selected = .byok
        key = ""
        BVHaptics.success()
        onSaved()
    }
}
