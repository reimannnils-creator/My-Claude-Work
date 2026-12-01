import SwiftUI

// MARK: - Die vier Designs

/// Vier Design-Vorschläge, in den Einstellungen umschaltbar.
enum DesignStyle: String, CaseIterable, Identifiable, Codable, Sendable {
    /// Wie die bisherige StrawMind-App (Verlauf orange → pink → lila, warme Flächen), jetzt mit Liquid Glass.
    case classic
    /// Pures Apple-Glas: Systemflächen, ruhiger Mesh-Hintergrund, Glas nur für Steuerelemente.
    case glass
    /// Dunkel und leuchtend: bewegtes Polarlicht, klares Glas, Neon-Akzente.
    case aurora
    /// Ruhig und redaktionell: Papierton, Serifen-Titel, kaum Farbe, viel Weißraum.
    case studio

    var id: String { rawValue }

    var title: String {
        switch self {
        case .classic: return "Klassisch"
        case .glass: return "Glas"
        case .aurora: return "Aurora"
        case .studio: return "Studio"
        }
    }

    var subtitle: String {
        switch self {
        case .classic: return "Das bekannte StrawMind mit Verlauf – jetzt mit Liquid Glass."
        case .glass: return "Klar wie iOS selbst: Systemfarben, schwebendes Glas."
        case .aurora: return "Dunkel, leuchtend, mit langsam ziehendem Polarlicht."
        case .studio: return "Ruhig und fokussiert: Papierton, Serifen, viel Platz."
        }
    }

    var symbol: String {
        switch self {
        case .classic: return "sparkles"
        case .glass: return "drop.halffull"
        case .aurora: return "moon.stars.fill"
        case .studio: return "book.closed.fill"
        }
    }
}

/// Farbthemen (wie in der bisherigen App).
enum ThemeKey: String, CaseIterable, Identifiable, Codable, Sendable {
    case strawmind, ocean, mono
    var id: String { rawValue }
    var title: String {
        switch self {
        case .strawmind: return "StrawMind"
        case .ocean: return "Ocean"
        case .mono: return "Mono"
        }
    }
}

enum Appearance: String, CaseIterable, Identifiable, Codable, Sendable {
    case system, light, dark
    var id: String { rawValue }
    var title: String {
        switch self {
        case .system: return "System"
        case .light: return "Hell"
        case .dark: return "Dunkel"
        }
    }
    var scheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }
}

// MARK: - Farben

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: opacity)
    }

    static let brandOrange = Color(hex: 0xF97316)
    static let brandPink = Color(hex: 0xEC4899)
    static let brandPurple = Color(hex: 0xA855F7)
}

/// Alles, was ein Design ausmacht. Wird über die Umgebung an alle Ansichten gegeben.
struct StyleKit: Sendable {
    var design: DesignStyle
    var theme: ThemeKey
    var scheme: ColorScheme

    var gradientColors: [Color] {
        switch theme {
        case .strawmind:
            return design == .aurora ? [Color(hex: 0xFF8A3D), Color(hex: 0xFF4FB2), Color(hex: 0xB26BFF)] : [.brandOrange, .brandPink, .brandPurple]
        case .ocean:
            return [Color(hex: 0x0D9488), Color(hex: 0x0891B2), Color(hex: 0x2563EB)]
        case .mono:
            return scheme == .dark ? [Color(hex: 0xF2F2F7), Color(hex: 0xAEAEB2)] : [Color(hex: 0x1C1C1E), Color(hex: 0x48484A)]
        }
    }

    var gradient: LinearGradient {
        LinearGradient(colors: gradientColors, startPoint: .topLeading, endPoint: .bottomTrailing)
    }

    /// Hauptfarbe für Tint und wichtige Knöpfe.
    var accent: Color {
        switch (design, theme) {
        case (.studio, .strawmind): return scheme == .dark ? Color(hex: 0xF5A3C7) : Color(hex: 0xC2185B)
        case (_, .strawmind): return .brandPink
        case (_, .ocean): return Color(hex: 0x0891B2)
        case (_, .mono): return scheme == .dark ? .white : .black
        }
    }

    /// Text auf der Hauptfarbe.
    var onAccent: Color { theme == .mono && scheme == .dark ? .black : .white }

    var titleDesign: Font.Design { design == .studio ? .serif : .rounded }
    var bodyDesign: Font.Design { design == .studio ? .default : .rounded }

    /// Glasart für schwebende Elemente.
    var glass: Glass { design == .aurora ? .clear : .regular }

    /// Hintergrund von Karten und Listenzeilen.
    var cardFill: Color {
        switch design {
        case .classic: return scheme == .dark ? Color.white.opacity(0.07) : Color.white.opacity(0.82)
        case .glass: return Color(uiColor: .secondarySystemBackground)
        case .aurora: return Color.white.opacity(0.08)
        case .studio: return scheme == .dark ? Color(hex: 0x1F1D1A) : Color(hex: 0xFFFDF8)
        }
    }

    var cardStroke: Color {
        switch design {
        case .classic: return scheme == .dark ? .white.opacity(0.08) : Color(hex: 0xFED7AA).opacity(0.55)
        case .glass: return .clear
        case .aurora: return .white.opacity(0.14)
        case .studio: return scheme == .dark ? .white.opacity(0.10) : .black.opacity(0.10)
        }
    }

    var cardRadius: CGFloat { design == .studio ? 14 : 22 }

    /// KI-Antworten: mit Fläche (Klassisch, Aurora) oder frei auf dem Grund (Glas, Studio).
    var aiBubble: Bool { design == .classic || design == .aurora }

    var secondaryText: Color { design == .aurora ? .white.opacity(0.66) : .secondary }

    static let preview = StyleKit(design: .classic, theme: .strawmind, scheme: .light)
}

private struct StyleKitKey: EnvironmentKey {
    static let defaultValue = StyleKit.preview
}

extension EnvironmentValues {
    var kit: StyleKit {
        get { self[StyleKitKey.self] }
        set { self[StyleKitKey.self] = newValue }
    }
}

// MARK: - Abstände und Bewegung

enum Space {
    static let xs: CGFloat = 4
    static let s: CGFloat = 8
    static let m: CGFloat = 12
    static let l: CGFloat = 16
    static let xl: CGFloat = 24
    static let xxl: CGFloat = 32
    static let readable: CGFloat = 760
}

// MARK: - Glas-Helfer (respektieren „Transparenz reduzieren“)

struct AdaptiveGlass<S: Shape>: ViewModifier {
    @Environment(\.kit) private var kit
    @Environment(\.accessibilityReduceTransparency) private var reduce
    var shape: S
    var tint: Color?
    var interactive: Bool

    @ViewBuilder
    func body(content: Content) -> some View {
        if reduce {
            content.background(kit.cardFill, in: shape)
                .overlay(shape.stroke(kit.cardStroke.opacity(0.8), lineWidth: 0.5))
        } else {
            content.glassEffect(glass, in: shape)
        }
    }

    private var glass: Glass {
        var g = kit.glass
        if let tint { g = g.tint(tint) }
        if interactive { g = g.interactive() }
        return g
    }
}

extension View {
    /// Liquid Glass passend zum Design.
    func strawGlass<S: Shape>(in shape: S, tint: Color? = nil, interactive: Bool = false) -> some View {
        modifier(AdaptiveGlass(shape: shape, tint: tint, interactive: interactive))
    }

    func strawGlass(tint: Color? = nil, interactive: Bool = false) -> some View {
        modifier(AdaptiveGlass(shape: Capsule(), tint: tint, interactive: interactive))
    }

    /// Karte im Stil des Designs (kein Glas – Inhalte sind laut Apple-Richtlinie kein Glas).
    func strawCard(padding: CGFloat = Space.l) -> some View {
        modifier(CardModifier(padding: padding))
    }

    /// Titelschrift des Designs.
    func strawTitle(_ style: Font = .largeTitle) -> some View {
        modifier(TitleFontModifier(font: style))
    }
}

struct CardModifier: ViewModifier {
    @Environment(\.kit) private var kit
    var padding: CGFloat
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(kit.cardFill, in: RoundedRectangle(cornerRadius: kit.cardRadius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: kit.cardRadius, style: .continuous).stroke(kit.cardStroke, lineWidth: 1))
    }
}

struct TitleFontModifier: ViewModifier {
    @Environment(\.kit) private var kit
    var font: Font
    func body(content: Content) -> some View {
        content.font(font.weight(kit.design == .studio ? .regular : .bold)).fontDesign(kit.titleDesign)
    }
}

/// Farbe je Chat-Modus.
enum ModeColor {
    static func color(_ mode: String) -> Color {
        switch mode {
        case "image": return Color(hex: 0xEC4899)
        case "video": return Color(hex: 0xA855F7)
        case "plant": return Color(hex: 0x16A34A)
        case "math": return Color(hex: 0xF97316)
        case "code": return Color(hex: 0x16A34A)
        case "speech": return Color(hex: 0x7C3AED)
        case "music": return Color(hex: 0xDB2777)
        case "podcast": return Color(hex: 0xF59E0B)
        case "app": return Color(hex: 0x2563EB)
        case "agent": return Color(hex: 0x0EA5E9)
        case "research": return Color(hex: 0x0891B2)
        case "stl": return Color(hex: 0x64748B)
        case "pro": return Color(hex: 0xEAB308)
        default: return .brandPink
        }
    }
}
