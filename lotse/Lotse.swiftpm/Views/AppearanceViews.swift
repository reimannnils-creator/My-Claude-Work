// AppearanceViews.swift – Einstellungen → Farbschema (neu in 1.4): fertige Schemata, eigene Farbe, Vorschau.

import SwiftUI

struct AppearanceSettingsView: View {
    @Environment(AppStore.self) private var store
    @State private var customColor: Color = Color(hex: 0x1F3A6B)
    /// Entwurf: wird erst mit „Übernehmen“ gespeichert (das Übernehmen baut die Oberfläche neu auf)
    @State private var draft = AppearanceSettings()
    @State private var loaded = false

    static func label(_ s: AppearanceSettings) -> String {
        if s.scheme == "custom" { return "Eigenes" }
        return PalettePreset.all.first { $0.id == s.scheme }?.name ?? "Lotse"
    }

    private var current: AppearanceSettings { draft }
    private var p: ResolvedPalette { ResolvedPalette.resolve(draft) }
    private var changed: Bool { draft != store.settings.appearance }

    var body: some View {
        List {
            Section {
                preview
                    .listRowInsets(EdgeInsets(top: 12, leading: 16, bottom: 12, trailing: 16))
            }
            Section {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 96), spacing: 12)], spacing: 12) {
                    ForEach(PalettePreset.all) { p in
                        swatch(name: p.name, accent: p.accent, base: p.base, selected: current.scheme == p.id) {
                            var a = current
                            a.scheme = p.id
                            draft = a
                        }
                    }
                    swatch(name: "Eigenes", accent: current.customAccent, base: PaletteBase.find(current.background),
                           selected: current.scheme == "custom") {
                        var a = current
                        a.scheme = "custom"
                        draft = a
                    }
                }
                .padding(.vertical, 6)
            } header: {
                Text("Schemata")
            } footer: {
                Text("„Lotse (klassisch)“ ist das bisherige Schema und bleibt Standard: Navy auf Papierweiß. „Nacht“ ist dunkel und schont abends die Augen.")
            }

            if current.scheme == "custom" {
                Section {
                    ColorPicker("Akzentfarbe", selection: $customColor, supportsOpacity: false)
                        .onChange(of: customColor) { _, c in
                            var a = current
                            a.customAccent = c.hexValue
                            draft = a
                        }
                    Picker("Hintergrund", selection: Binding(get: { current.background }, set: { v in
                        var a = current
                        a.background = v
                        draft = a
                    })) {
                        ForEach(PaletteBase.all, id: \.id) { b in Text(b.name).tag(b.id) }
                    }
                    if !PaletteBase.find(current.background).isDark && Theme.contrastOnWhite(current.customAccent) < 4.5 {
                        Label("Diese Farbe ist sehr hell – weiße Schrift auf Knöpfen ist schwer lesbar. Eine dunklere Farbe passt besser.",
                              systemImage: "exclamationmark.triangle")
                            .font(Typo.footnote)
                            .foregroundStyle(Theme.warning)
                    }
                    Button("Auf Lotse-Navy zurücksetzen") {
                        var a = current
                        a.customAccent = 0x1F3A6B
                        a.background = "paper"
                        draft = a
                        customColor = Color(hex: 0x1F3A6B)
                    }
                } header: {
                    Text("Eigenes Schema")
                } footer: {
                    Text("Wähle eine Akzentfarbe für Knöpfe, Auswahl und Links. Ruhige, dunkle Töne wirken am besten.")
                }
            }
        }
        .paperList()
        .navigationTitle("Farbschema")
        .safeAreaInset(edge: .bottom) {
            if changed {
                Button {
                    store.settings.appearance = draft
                    store.show("Farbschema übernommen", symbol: "paintpalette")
                } label: {
                    Text("Übernehmen").fontWeight(.semibold).frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .tint(p.accent)
                .controlSize(.large)
                .padding(.horizontal, 20)
                .padding(.bottom, 8)
            }
        }
        .onAppear {
            if !loaded { draft = store.settings.appearance; loaded = true }
            customColor = Color(hex: draft.customAccent)
        }
    }

    /// Kleine Vorschau mit Chatblasen und Hauptknopf im aktiven Schema.
    private var preview: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Jelly(size: 26, mood: .happy)
                Text("Vorschau").font(Typo.subhead.weight(.semibold)).foregroundStyle(p.ink)
                Spacer()
            }
            HStack {
                Spacer(minLength: 40)
                Text("Plane mir einen Ausflug an die Küste.")
                    .font(Typo.callout)
                    .foregroundStyle(p.ink)
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(p.accentSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            Text("Gern! Hier ist ein Vorschlag für einen ruhigen Tag am Meer …")
                .font(Typo.callout)
                .foregroundStyle(p.ink)
            HStack(spacing: 10) {
                Text("Hauptaktion")
                    .font(Typo.footnoteMedium.weight(.semibold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 14).frame(height: 32)
                    .background(p.accent, in: Capsule())
                Text("Auswahl")
                    .font(Typo.footnoteMedium)
                    .foregroundStyle(p.accent)
                    .padding(.horizontal, 14).frame(height: 32)
                    .background(p.accentSoft, in: Capsule())
                Text("Link").font(Typo.footnoteMedium).foregroundStyle(p.accent)
            }
        }
        .padding(14)
        .background(p.canvas, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(p.hairline))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Vorschau des Farbschemas")
    }

    private func swatch(name: String, accent: UInt32, base: PaletteBase, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 8) {
                ZStack {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(Color(hex: base.canvas))
                        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Color(hex: base.hairline)))
                    VStack(alignment: .leading, spacing: 5) {
                        Capsule().fill(Color(hex: base.inkTertiary)).frame(width: 34, height: 5)
                        Capsule().fill(Color(hex: base.inkQuaternary)).frame(width: 24, height: 5)
                        Capsule().fill(Color(hex: accent)).frame(width: 40, height: 12)
                    }
                }
                .frame(height: 64)
                .overlay(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(selected ? Theme.accent : Color.clear, lineWidth: 2.5)
                )
                Text(name)
                    .font(Typo.caption.weight(selected ? .semibold : .regular))
                    .foregroundStyle(Theme.ink)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Farbschema \(name)")
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}
