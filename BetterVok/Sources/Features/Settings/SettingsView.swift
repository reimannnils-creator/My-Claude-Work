import SwiftUI

/// Einstellungen: KI-Engine, Modelle, eigener Schlüssel, Profil, Fortschritt zurücksetzen.
struct SettingsView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engineStore: EngineStore

    @State private var byokKey = ""
    @State private var deleteTarget: EngineKind? = nil
    @State private var showDeleteModel = false
    @State private var showReset = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    engineSection
                    byokSection
                    profileSection
                    resetSection
                    aboutSection
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 16)
                .bvReadable()
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .bvScreenBackground()
            .navigationTitle("Einstellungen")
            .navigationBarTitleDisplayMode(.large)
        }
        .confirmationDialog("Modell löschen?", isPresented: $showDeleteModel, titleVisibility: .visible) {
            Button("Modell löschen", role: .destructive) {
                if let kind = deleteTarget {
                    engineStore.deleteModel(kind)
                }
                deleteTarget = nil
            }
            Button("Abbrechen", role: .cancel) {
                deleteTarget = nil
            }
        } message: {
            Text("Das Modell wird vom Gerät entfernt. Du kannst es später wieder laden.")
        }
        .alert("Fortschritt zurücksetzen?", isPresented: $showReset) {
            Button("Abbrechen", role: .cancel) {}
            Button("Zurücksetzen", role: .destructive) {
                store.resetProgress()
                BVHaptics.medium()
            }
        } message: {
            Text("XP, Serie und abgeschlossene Lektionen werden auf null gesetzt. Deine Kurse bleiben erhalten.")
        }
    }

    // MARK: Abschnitt-Kopf

    private func sectionTitle(_ text: String, _ footer: String? = nil) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(text)
                .font(Font.bv(.title3, .heavy))
                .foregroundStyle(Theme.forest)
            if let footer {
                Text(footer)
                    .font(Font.bv(.footnote, .medium))
                    .foregroundStyle(Theme.muted)
            }
        }
    }

    // MARK: KI-Modell

    private var engineSection: some View {
        let ready = engineStore.currentEngine() != nil
        let statusText = ready ? "\(engineStore.selected.title) ist bereit." : "Gerade ist keine KI bereit."
        return VStack(alignment: .leading, spacing: 12) {
            sectionTitle("KI-Modell",
                         "Die KI hilft bei neuen Kursen, Fotos und im Tutor. Ohne KI funktioniert alles andere weiter.")

            HStack(spacing: 8) {
                Image(systemName: ready ? "checkmark.circle.fill" : "moon.zzz.fill")
                    .foregroundStyle(ready ? Theme.leafDark : Theme.muted)
                Text(statusText)
                    .font(Font.bv(.callout, .bold))
                    .foregroundStyle(Theme.ink)
            }

            ForEach(EngineKind.allCases) { kind in
                engineRow(kind)
            }
        }
    }

    private func isUsable(_ kind: EngineKind) -> Bool {
        switch kind {
        case .apple: return engineStore.appleIntelligenceAvailable
        case .byok: return true
        case .gemma3_1b, .qwen3_0_6b: return true
        }
    }

    private func engineRow(_ kind: EngineKind) -> some View {
        let state = engineStore.modelStates[kind] ?? .notDownloaded
        let isSelected = engineStore.selected == kind
        let available = isUsable(kind)

        return VStack(alignment: .leading, spacing: 10) {
            Button {
                guard available else { return }
                engineStore.selected = kind
                BVHaptics.tap()
            } label: {
                HStack(spacing: 14) {
                    Image(systemName: EngineInfo.icon(kind))
                        .font(.system(size: 20, weight: .bold))
                        .foregroundStyle(available ? Theme.forest : Theme.muted)
                        .frame(width: 44, height: 44)
                        .background(Circle().fill(available ? Theme.leafTint : Theme.creamDark))
                    VStack(alignment: .leading, spacing: 3) {
                        Text(kind.title)
                            .font(Font.bv(.headline, .heavy))
                            .foregroundStyle(available ? Theme.ink : Theme.muted)
                        Text(available ? EngineInfo.subtitle(kind) : "Auf diesem Gerät nicht verfügbar.")
                            .font(Font.bv(.footnote, .medium))
                            .foregroundStyle(Theme.muted)
                            .multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 4)
                    Image(systemName: isSelected ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(isSelected ? Theme.leaf : Theme.line)
                }
                .frame(minHeight: 56)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if kind.isLocalDownload {
                modelControls(kind, state: state)
            } else if kind == .byok {
                Text(engineStore.hasByokKey
                     ? "Schlüssel gespeichert (\(engineStore.byokProvider.title))."
                     : "Noch kein Schlüssel gespeichert. Trage ihn unten ein.")
                    .font(Font.bv(.footnote, .semibold))
                    .foregroundStyle(engineStore.hasByokKey ? Theme.leafDark : Theme.muted)
            }
        }
        .bvCard(padding: 14)
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .stroke(isSelected ? Theme.leaf : Color.clear, lineWidth: 3)
                .padding(.bottom, 4)
        )
        .opacity(available ? 1 : 0.7)
    }

    @ViewBuilder
    private func modelControls(_ kind: EngineKind, state: ModelState) -> some View {
        switch state {
        case .notDownloaded:
            Button {
                engineStore.download(kind)
                BVHaptics.tap()
            } label: {
                Label("Laden", systemImage: "arrow.down.circle.fill")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .blue))
        case .downloading:
            VStack(alignment: .leading, spacing: 8) {
                ModelStateView(kind: kind)
                Button {
                    engineStore.cancelDownload(kind)
                } label: {
                    Text("Abbrechen")
                }
                .buttonStyle(ChunkyButtonStyle(kind: .secondary))
            }
        case .ready:
            HStack {
                ModelStateView(kind: kind)
                Spacer()
                Button {
                    deleteTarget = kind
                    showDeleteModel = true
                } label: {
                    Label("Löschen", systemImage: "trash")
                        .font(Font.bv(.footnote, .heavy))
                        .foregroundStyle(Theme.redDark)
                        .frame(minHeight: 44)
                }
            }
        case .failed:
            VStack(alignment: .leading, spacing: 8) {
                ModelStateView(kind: kind)
                Button {
                    engineStore.download(kind)
                } label: {
                    Label("Nochmal laden", systemImage: "arrow.clockwise")
                }
                .buttonStyle(ChunkyButtonStyle(kind: .blue))
            }
        }
    }

    // MARK: Eigener Schlüssel

    private var byokSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Eigener Schlüssel", "Wähle einen Anbieter und füge deinen API-Schlüssel ein.")
            ByokKeyForm(key: $byokKey)
                .bvCard(padding: 14)
        }
    }

    // MARK: Profil

    private var profileSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Profil", "Piks nutzt das, um dich passend anzusprechen.")
            VStack(spacing: 10) {
                profileField("Vorname", text: $store.profile.firstName)
                profileField("Nachname", text: $store.profile.lastName)
                Stepper(value: $store.profile.age, in: 6...99) {
                    Text("Alter: \(store.profile.age)")
                        .font(Font.bv(.callout, .bold))
                        .foregroundStyle(Theme.ink)
                }
                .frame(minHeight: 44)
            }
            .bvCard(padding: 14)
        }
    }

    private func profileField(_ placeholder: String, text: Binding<String>) -> some View {
        TextField(placeholder, text: text)
            .textInputAutocapitalization(.words)
            .autocorrectionDisabled()
            .font(Font.bv(.body, .semibold))
            .padding(.horizontal, 14)
            .frame(minHeight: 48)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.cream))
    }

    // MARK: Zurücksetzen

    private var resetSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Fortschritt")
            Button {
                showReset = true
            } label: {
                Label("Fortschritt zurücksetzen", systemImage: "arrow.counterclockwise")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .danger))
        }
    }

    private var aboutSection: some View {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0"
        return HStack {
            Spacer()
            VStack(spacing: 8) {
                PiksView()
                    .frame(width: 90)
                Text("better/vok \(version)")
                    .font(Font.bv(.footnote, .bold))
                    .foregroundStyle(Theme.muted)
                Text("Lerne *deinen* Schulstoff.")
                    .font(Font.bv(.footnote, .medium))
                    .foregroundStyle(Theme.muted)
            }
            Spacer()
        }
        .padding(.top, 8)
    }
}
