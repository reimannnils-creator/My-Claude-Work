import SwiftUI
import UIKit

// MARK: - Farben

extension Color {
    /// Farbe aus 0xRRGGBB. (Eigener Labelname, damit nichts mit anderen Erweiterungen kollidiert.)
    init(bvHex hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255.0,
                  green: Double((hex >> 8) & 0xFF) / 255.0,
                  blue: Double(hex & 0xFF) / 255.0,
                  opacity: opacity)
    }
}

/// Waldlicht-Palette von better/vok.
enum Theme {
    static let forest = Color(bvHex: 0x1F6B4A)       // tiefes Waldgrün
    static let forestDark = Color(bvHex: 0x154D35)
    static let leaf = Color(bvHex: 0x7BC243)         // helles Grün
    static let leafDark = Color(bvHex: 0x5B9B2B)
    static let leafTint = Color(bvHex: 0xE4F3D0)
    static let cream = Color(bvHex: 0xF6F1E3)        // Hintergrund
    static let creamDark = Color(bvHex: 0xE9E1CB)
    static let gold = Color(bvHex: 0xFFC83A)
    static let goldDark = Color(bvHex: 0xD9A010)
    static let goldTint = Color(bvHex: 0xFFF0C2)
    static let blue = Color(bvHex: 0x2F88E8)
    static let blueDark = Color(bvHex: 0x1F66B8)
    static let blueTint = Color(bvHex: 0xDCEBFC)
    static let red = Color(bvHex: 0xE5484D)
    static let redDark = Color(bvHex: 0xB5333A)
    static let redTint = Color(bvHex: 0xFFE0E0)
    static let ink = Color(bvHex: 0x1E3328)          // Text
    static let muted = Color(bvHex: 0x6B7A70)        // Nebentext
    static let line = Color(bvHex: 0xE2D9C2)         // Kanten von Karten
    static let card = Color.white

    /// Maximale Breite des Inhalts (iPad: zentriert).
    static let maxContentWidth: CGFloat = 560
}

// MARK: - Schrift

extension Font {
    /// Große, runde Schrift der App.
    static func bv(_ style: Font.TextStyle, _ weight: Font.Weight = .bold) -> Font {
        Font.system(style, design: .rounded).weight(weight)
    }
}

extension String {
    var bvTrimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}

// MARK: - Haptik

@MainActor
enum BVHaptics {
    static func tap() {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }
    static func medium() {
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    }
    static func success() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
    }
    static func error() {
        UINotificationFeedbackGenerator().notificationOccurred(.error)
    }
}

// MARK: - Knöpfe

enum ChunkyKind {
    case primary, secondary, gold, blue, danger
}

/// Dicker Knopf mit unterer Kante (kein schwarzer Rand).
struct ChunkyButtonStyle: ButtonStyle {
    var kind: ChunkyKind = .primary

    func makeBody(configuration: Configuration) -> some View {
        ChunkyButtonBody(configuration: configuration, kind: kind)
    }
}

private struct ChunkyButtonBody: View {
    let configuration: ButtonStyleConfiguration
    let kind: ChunkyKind
    @Environment(\.isEnabled) private var isEnabled

    private var face: Color {
        if !isEnabled { return Theme.creamDark }
        switch kind {
        case .primary: return Theme.leaf
        case .secondary: return Theme.card
        case .gold: return Theme.gold
        case .blue: return Theme.blue
        case .danger: return Theme.red
        }
    }

    private var edge: Color {
        if !isEnabled { return Color(bvHex: 0xCFC6AE) }
        switch kind {
        case .primary: return Theme.leafDark
        case .secondary: return Theme.line
        case .gold: return Theme.goldDark
        case .blue: return Theme.blueDark
        case .danger: return Theme.redDark
        }
    }

    private var textColor: Color {
        if !isEnabled { return Theme.muted }
        switch kind {
        case .primary: return Theme.forestDark
        case .secondary: return Theme.forest
        case .gold: return Theme.ink
        case .blue, .danger: return Color.white
        }
    }

    var body: some View {
        let pressed = configuration.isPressed
        configuration.label
            .font(Font.bv(.headline, .heavy))
            .foregroundStyle(textColor)
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity, minHeight: 52)
            .padding(.horizontal, 16)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(face))
            .offset(y: pressed ? 4 : 0)
            .background(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(edge)
                    .offset(y: 5)
            )
            .padding(.bottom, 5)
            .animation(.easeOut(duration: 0.08), value: pressed)
    }
}

// MARK: - Karten & Layout

private struct BVCardModifier: ViewModifier {
    var padding: CGFloat
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(
                ZStack {
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .fill(Theme.line)
                        .offset(y: 4)
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .fill(Theme.card)
                }
            )
            .padding(.bottom, 4)
    }
}

extension View {
    /// Weiße Karte mit unterer Kante.
    func bvCard(padding: CGFloat = 16) -> some View {
        modifier(BVCardModifier(padding: padding))
    }

    /// Inhalt auf 560 pt begrenzen und zentrieren (iPad).
    func bvReadable() -> some View {
        frame(maxWidth: Theme.maxContentWidth)
            .frame(maxWidth: .infinity)
    }

    /// Creme-Hintergrund über den ganzen Bildschirm.
    func bvScreenBackground() -> some View {
        background(Theme.cream.ignoresSafeArea())
    }
}

// MARK: - Fortschrittsbalken

struct BVProgressBar: View {
    var value: Double
    var tint: Color = Theme.leaf
    var height: CGFloat = 16

    var body: some View {
        let clamped = min(max(value, 0), 1)
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Theme.creamDark)
                Capsule()
                    .fill(tint)
                    .frame(width: max(height, geo.size.width * clamped))
                    .opacity(clamped > 0 ? 1 : 0)
                    .overlay(alignment: .top) {
                        Capsule()
                            .fill(Color.white.opacity(0.35))
                            .frame(height: height * 0.28)
                            .padding(.horizontal, height * 0.4)
                            .padding(.top, height * 0.18)
                            .opacity(clamped > 0 ? 1 : 0)
                    }
            }
        }
        .frame(height: height)
        .animation(.easeOut(duration: 0.3), value: clamped)
    }
}

// MARK: - Kleine Chips

struct StatChip: View {
    let systemImage: String
    let text: String
    let tint: Color
    let background: Color

    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: systemImage)
                .font(.system(size: 15, weight: .heavy))
                .foregroundStyle(tint)
            Text(text)
                .font(Font.bv(.subheadline, .heavy))
                .foregroundStyle(Theme.ink)
        }
        .padding(.horizontal, 12)
        .frame(minHeight: 36)
        .background(Capsule().fill(background))
    }
}
