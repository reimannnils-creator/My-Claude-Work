import SwiftUI

// ============================================================================
// Knöpfe und Auswahl-Bausteine im Prototyp-Stil (glanz.css .btn: Verlauf, 4 pt Kante, Glanz, beim Drücken 3 pt runter).
// ============================================================================

enum ChunkyTone {
    case green, blue, red, purple, orange, gold, white

    var base: Color {
        switch self {
        case .green: return Theme.green
        case .blue: return Theme.blue
        case .red: return Theme.red
        case .purple: return Theme.purple
        case .orange: return Theme.orange
        case .gold: return Theme.gold
        case .white: return Theme.snow
        }
    }
    /// Kante unten (Prototyp: color-mix 64 % + dunkel). Ein warmes Dunkelbraun statt reinem Schwarz.
    var lip: Color {
        switch self {
        case .white: return Theme.lipNeutral
        default: return base.mixed(with: Color(hex: 0x1E1A0E), by: 0.36)
        }
    }
    var shadow: Color {
        switch self {
        case .green: return Color(red: 24 / 255, green: 90 / 255, blue: 71 / 255).opacity(0.55)
        case .blue: return Color(red: 31 / 255, green: 95 / 255, blue: 120 / 255).opacity(0.5)
        case .red: return Color(red: 150 / 255, green: 47 / 255, blue: 42 / 255).opacity(0.5)
        case .purple: return Color(red: 95 / 255, green: 71 / 255, blue: 140 / 255).opacity(0.5)
        case .orange: return Color(red: 143 / 255, green: 63 / 255, blue: 18 / 255).opacity(0.5)
        case .gold: return Color(red: 160 / 255, green: 110 / 255, blue: 12 / 255).opacity(0.5)
        case .white: return Color(red: 70 / 255, green: 55 / 255, blue: 20 / 255).opacity(0.35)
        }
    }
    var text: Color {
        switch self {
        case .white: return Theme.greenInk
        case .gold: return Theme.goldInk
        default: return Color.white
        }
    }
}

struct ChunkyButtonStyle: ButtonStyle {
    var tone: ChunkyTone = .green
    var small = false
    var wide = false

    func makeBody(configuration: Configuration) -> some View {
        ChunkyBody(configuration: configuration, tone: tone, small: small, wide: wide)
    }
}

@MainActor private struct ChunkyBody: View {
    let configuration: ButtonStyleConfiguration
    let tone: ChunkyTone
    let small: Bool
    let wide: Bool
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        let pressed = configuration.isPressed && isEnabled
        let bg: Color = isEnabled ? tone.base : Color(light: 0xEBE6D8, dark: 0x2A312A)
        let lip: Color = isEnabled ? tone.lip : Color(light: 0xD8D1BF, dark: 0x1B201A)
        let fg: Color = isEnabled ? tone.text : Color(light: 0x756F5C, dark: 0x7B8476)

        return configuration.label
            .bvFont(small ? 17 : 19, .heavy)
            .multilineTextAlignment(.center)
            .foregroundStyle(fg)
            .padding(.horizontal, small ? 20 : 28)
            .padding(.vertical, 6)
            .frame(minHeight: small ? 46 : 54)
            .frame(maxWidth: wide ? CGFloat.infinity : nil)
            .background(
                ZStack {
                    Capsule().fill(lip).offset(y: pressed ? 1 : 4)
                    Capsule().fill(face(bg))
                    if isEnabled {
                        // Glanz oben
                        GeometryReader { geo in
                            Capsule()
                                .fill(LinearGradient(colors: [(tone == .white ? Theme.glossTop : Color.white).opacity(tone == .white ? 0.95 : 0.46), (tone == .white ? Theme.glossTop : Color.white).opacity(tone == .white ? 0 : 0.05)],
                                                     startPoint: .top, endPoint: .bottom))
                                .frame(width: geo.size.width * 0.88, height: geo.size.height * 0.44)
                                .offset(x: geo.size.width * 0.06, y: 3)
                        }
                        .allowsHitTesting(false)
                        Capsule().strokeBorder(tone == .white ? Theme.swan : Color.white.opacity(0.0), lineWidth: 2)
                    }
                }
            )
            .compositingGroup()
            .shadow(color: isEnabled && !pressed ? tone.shadow : Color.clear, radius: 9, x: 0, y: 9)
            .offset(y: pressed ? 3 : 0)
            .padding(.bottom, 4)
            .animation(.easeOut(duration: 0.12), value: pressed)
            .contentShape(Rectangle())
    }

    private func face(_ bg: Color) -> LinearGradient {
        if tone == .white && isEnabled {
            return LinearGradient(colors: [Theme.glossTop, Theme.snow], startPoint: .top, endPoint: .bottom)
        }
        return LinearGradient(colors: [bg.mixed(with: .white, by: 0.16), bg, bg.mixed(with: Color(hex: 0x1E1A0E), by: 0.10)],
                              startPoint: .top, endPoint: .bottom)
    }
}

/// Knopf mit Haptik/Ton (services.feedback.play(.tap)) und dem Chunky-Stil.
@MainActor struct ChunkyButton<Label: View>: View {
    @EnvironmentObject private var services: AppServices
    var tone: ChunkyTone = .green
    var small = false
    var wide = false
    var sound = true
    let action: () -> Void
    let label: () -> Label

    init(tone: ChunkyTone = .green, small: Bool = false, wide: Bool = false, sound: Bool = true,
         action: @escaping () -> Void, @ViewBuilder label: @escaping () -> Label) {
        self.tone = tone
        self.small = small
        self.wide = wide
        self.sound = sound
        self.action = action
        self.label = label
    }

    var body: some View {
        Button {
            if sound { services.feedback.play(.tap) }
            action()
        } label: {
            label()
        }
        .buttonStyle(ChunkyButtonStyle(tone: tone, small: small, wide: wide))
    }
}

extension ChunkyButton where Label == Text {
    init(_ title: String, tone: ChunkyTone = .green, small: Bool = false, wide: Bool = false, sound: Bool = true, action: @escaping () -> Void) {
        self.tone = tone
        self.small = small
        self.wide = wide
        self.sound = sound
        self.action = action
        self.label = { Text(title) }
    }
}

/// Leichtes Eindrücken für Karten und Kacheln.
struct PressableStyle: ButtonStyle {
    var scale: CGFloat = 0.97
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? scale : 1)
            .animation(.easeOut(duration: 0.1), value: configuration.isPressed)
    }
}

/// Runder Symbolknopf (44 pt Trefferfläche).
@MainActor struct IconButton: View {
    var icon: String                 // Name ohne "ic-"
    var label: String
    var tint: Color = Theme.wolf
    var size: CGFloat = 22
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ArtIcon.ic(icon, size, tint: tint)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.9))
        .accessibilityLabel(label)
    }
}

// MARK: - Auswahl

@MainActor struct BVChip: View {
    let title: String
    var selected = false
    var icon: String? = nil           // il-Name
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if let i = icon { ArtIcon.il(i, 22) }
                Text(title).bvFont(16, .heavy).foregroundStyle(Theme.ink)
            }
            .padding(.horizontal, 18)
            .frame(minHeight: 46)
            .background(Capsule().fill(selected ? Theme.goldL : Theme.snow))
            .overlay(Capsule().strokeBorder(selected ? Theme.gold : Color.clear, lineWidth: 2.5))
            .liftSmall()
            .contentShape(Capsule())
        }
        .buttonStyle(PressableStyle(scale: 0.96))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Umschalter wie .seg (Tag/Woche/Monat).
@MainActor struct BVSegmented<T: Hashable>: View {
    let options: [(value: T, title: String)]
    @Binding var selection: T

    var body: some View {
        HStack(spacing: 4) {
            ForEach(options.indices, id: \.self) { i in
                let o = options[i]
                Button {
                    withAnimation(.easeOut(duration: 0.15)) { selection = o.value }
                } label: {
                    Text(o.title)
                        .bvFont(16, .heavy)
                        .foregroundStyle(selection == o.value ? Theme.ink : Theme.wolf)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(Capsule().fill(selection == o.value ? Theme.snow : Color.clear))
                        .shadow(color: selection == o.value ? Theme.shadowBase.opacity(0.2) : Color.clear, radius: 4, x: 0, y: 3)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selection == o.value ? .isSelected : [])
            }
        }
        .padding(4)
        .background(Capsule().fill(Theme.polar))
        .overlay(Capsule().strokeBorder(Theme.shadowBase.opacity(0.06), lineWidth: 1))
    }
}

/// Schalter wie .sw-btn (64 × 44 pt, grün wenn an).
@MainActor struct BVSwitch: View {
    @Binding var isOn: Bool
    var label: String

    var body: some View {
        Button {
            withAnimation(.settleQuick) { isOn.toggle() }
        } label: {
            ZStack(alignment: .leading) {
                Capsule().fill(isOn ? Theme.green : Theme.swan).frame(width: 58, height: 34)
                Circle().fill(Color.white).frame(width: 26, height: 26)
                    .shadow(color: Theme.shadowBase.opacity(0.25), radius: 2, x: 0, y: 1)
                    .offset(x: isOn ? 28 : 4)
            }
            .frame(width: 64, height: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityValue(isOn ? "an" : "aus")
        .accessibilityAddTraits(.isButton)
    }
}

/// Zeile mit Titel, Beschreibung und Schalter.
@MainActor struct BVToggleRow: View {
    let title: String
    var detail: String? = nil
    @Binding var isOn: Bool

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                if let d = detail { Text(d).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf) }
            }
            Spacer(minLength: 8)
            BVSwitch(isOn: $isOn, label: title)
        }
        .frame(minHeight: 52)
    }
}
