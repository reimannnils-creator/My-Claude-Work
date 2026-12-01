import SwiftUI

// ============================================================================
// Knöpfe v6 (gemessen): 48 pt hoch inkl. 4 pt Lippe in der dunkleren Farbe, Radius 14, flache Farbe OHNE Glanzstreifen,
// beim Drücken 4 pt nach unten (die Lippe verschwindet). Beschriftung 15 pt ExtraBold, Großbuchstaben, Sperrung 0,8.
// Weiße Knöpfe: Rand 2 pt + Lippe #E5E5E5, Text blau (oder grau bei .ghost).
// ============================================================================

enum ChunkyTone: Equatable {
    case green, blue, red, purple, orange, gold, white
    /// Weiß mit grauer Schrift („KANN GERADE NICHT SPRECHEN“).
    case ghost
    /// Combo-Hauptknopf (Cyan).
    case combo
    /// Umriss-Knopf in einer Rückmeldeleiste: Fläche = Leiste, Rand + Lippe in Randfarbe, Text in Schriftfarbe.
    case outline(fill: Color, border: Color, text: Color)
    /// Frei: Fläche, Lippe, Text (z. B. Popover-Knopf in Einheitsfarbe).
    case custom(base: Color, lip: Color, text: Color)

    var base: Color {
        switch self {
        case .green: return Theme.green
        case .blue: return Theme.blue
        case .red: return Theme.red
        case .purple: return Theme.purple
        case .orange: return Theme.orange
        case .gold: return Theme.gold
        case .white, .ghost: return Theme.snow
        case .combo: return Theme.comboBtn
        case .outline(let f, _, _): return f
        case .custom(let b, _, _): return b
        }
    }
    /// Lippe unten: die dunkle Stufe derselben Farbe.
    var lip: Color {
        switch self {
        case .green: return Theme.greenD
        case .blue: return Theme.blueD
        case .red: return Theme.redD
        case .purple: return Theme.purpleD
        case .orange: return Theme.orangeD
        case .gold: return Theme.goldD
        case .white, .ghost: return Theme.swan
        case .combo: return Theme.comboLip
        case .outline(_, let b, _): return b
        case .custom(_, let l, _): return l
        }
    }
    var text: Color {
        switch self {
        case .white: return Theme.blue
        case .ghost: return Theme.hare
        case .gold: return Color(hex: 0x7A4A00)
        case .outline(_, _, let t): return t
        case .custom(_, _, let t): return t
        default: return Color.white
        }
    }
    /// Rand (nur weiße und Umriss-Knöpfe).
    var border: Color? {
        switch self {
        case .white, .ghost: return Theme.swan
        case .outline(_, let b, _): return b
        default: return nil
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
        let bg: Color = isEnabled ? tone.base : Theme.swan
        let lip: Color = isEnabled ? tone.lip : Theme.swan
        let fg: Color = isEnabled ? tone.text : Theme.hare
        let shape = RoundedRectangle(cornerRadius: small ? 12 : Theme.rM, style: .continuous)

        return configuration.label
            .bvFont(small ? 14 : 15, .black)
            .textCase(.uppercase)
            .tracking(0.8)
            .multilineTextAlignment(.center)
            .foregroundStyle(fg)
            .padding(.horizontal, small ? 16 : 22)
            .padding(.vertical, 6)
            .frame(minHeight: small ? 40 : 44)
            .frame(maxWidth: wide ? CGFloat.infinity : nil)
            .background(
                ZStack(alignment: .top) {
                    shape.fill(lip).offset(y: pressed || !isEnabled ? 0 : Theme.lipH)
                    shape.fill(bg)
                    if let b = tone.border, isEnabled {
                        shape.strokeBorder(b, lineWidth: Theme.border)
                    }
                }
            )
            .offset(y: pressed ? Theme.lipH : 0)
            .padding(.bottom, Theme.lipH)
            // drückt sich schnell auf die Lippe (0,06 s), federt beim Loslassen hoch (docs/ANIMATIONEN.md)
            .animation(pressed ? .easeOut(duration: 0.06) : .spring(response: 0.26, dampingFraction: 0.5), value: pressed)
            .contentShape(Rectangle())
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

/// Antwort-/Listenkachel: flache Fläche mit Rand und Kante, sinkt beim Drücken um die Kante ein.
struct TileButtonStyle: ButtonStyle {
    var fill: Color = Theme.snow
    var border: Color = Theme.swan
    var lip: Color? = nil
    var radius: CGFloat = Theme.rM

    func makeBody(configuration: Configuration) -> some View {
        let p = configuration.isPressed
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return configuration.label
            .background(
                ZStack {
                    shape.fill(lip ?? border).offset(y: p ? 1 : Theme.lipH)
                    shape.fill(fill)
                    shape.strokeBorder(border, lineWidth: Theme.border)
                }
            )
            .offset(y: p ? Theme.lipH - 1 : 0)
            .padding(.bottom, Theme.lipH)
            .animation(.easeOut(duration: 0.08), value: p)
    }
}

/// Farben einer Antwortkachel je Zustand.
enum TileState {
    case normal, selected, correct, wrong, done, disabled
    var fill: Color {
        switch self {
        case .normal, .disabled: return Theme.snow
        case .selected: return Theme.blueL
        case .correct, .done: return Theme.greenL
        case .wrong: return Theme.redL
        }
    }
    var border: Color {
        switch self {
        case .normal, .disabled: return Theme.swan
        case .selected: return Theme.blueB
        case .correct, .done: return Theme.greenH
        case .wrong: return Color(hex: 0xFFB2B2)
        }
    }
    var text: Color {
        switch self {
        case .normal: return Theme.ink
        case .disabled: return Theme.hare
        case .selected: return Theme.blueInk
        case .correct, .done: return Theme.greenInk
        case .wrong: return Theme.redInk
        }
    }
    var style: TileButtonStyle { TileButtonStyle(fill: fill, border: border) }
}

/// Kleines Nummernfeld links in Antwortkacheln (1, 2, 3 …).
@MainActor struct TileNumber: View {
    let n: Int
    var state: TileState = .normal
    var body: some View {
        Text("\(n)")
            .bvFont(14, .heavy, relativeTo: .footnote)
            .foregroundStyle(state == .normal ? Theme.hare : state.text)
            .frame(width: 30, height: 30)
            .background(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(state == .normal ? Theme.swan : state.border, lineWidth: Theme.border))
            .accessibilityHidden(true)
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
                Text(title).bvFont(16, .heavy).foregroundStyle(selected ? Theme.blueInk : Theme.ink)
            }
            .padding(.horizontal, 18)
            .frame(minHeight: 46)
            .bvTile(fill: selected ? Theme.blueL : Theme.snow, border: selected ? Theme.blueB : Theme.swan, radius: Theme.rS)
            .padding(.bottom, Theme.lipH)
            .contentShape(Rectangle())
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
                        .background(
                            RoundedRectangle(cornerRadius: Theme.rS, style: .continuous)
                                .fill(selection == o.value ? Theme.snow : Color.clear)
                                .overlay(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous)
                                    .strokeBorder(selection == o.value ? Theme.swan : Color.clear, lineWidth: Theme.border))
                        )
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selection == o.value ? .isSelected : [])
            }
        }
        .padding(4)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
        .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(Theme.swan, lineWidth: Theme.border))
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
