import SwiftUI

// MARK: - Markenfarben
//
// Die App nutzt ausschließlich diese 19 Farben plus Weiß und Schwarz
// (Grautöne entstehen nur als Schwarz mit Deckkraft auf Weiß).

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: opacity)
    }
}

enum Brand {
    // Gelb und Orange (linke Seite des Logos)
    static let yellow = Color(hex: 0xFFEB00)
    static let yellowLight = Color(hex: 0xFFED17)
    static let gold = Color(hex: 0xFFDA40)
    static let orange = Color(hex: 0xFF9B31)
    // Mitte des Logos (Gelb → Rosa)
    static let lemon = Color(hex: 0xFFF54A)
    static let cream = Color(hex: 0xFFE486)
    static let peach = Color(hex: 0xFFB5A4)
    static let rose = Color(hex: 0xFF69C5)
    static let candy = Color(hex: 0xFF7DCE)
    static let pink = Color(hex: 0xFF54BF)
    static let magenta = Color(hex: 0xFF009E)
    // Rechte Seite des Logos (Pink)
    static let berry = Color(hex: 0xE5007F)
    static let hotPink = Color(hex: 0xFF30B9)
    static let fuchsia = Color(hex: 0xFF16A6)
    static let deepPink = Color(hex: 0xFA0090)
    // Lichter
    static let lightYellow = Color(hex: 0xFFFFA2)
    static let ivory = Color(hex: 0xFFFDD5)
    static let blush = Color(hex: 0xFFC3E7)
    static let lilac = Color(hex: 0xFFB2EE)

    /// Text und Linien (nur Schwarz in Stufen).
    static let ink = Color.black
    static let ink2 = Color.black.opacity(0.56)
    static let ink3 = Color.black.opacity(0.34)
    static let line = Color.black.opacity(0.08)
    static let fill = Color.black.opacity(0.04)

    /// Logo-Verlauf von Gelb nach Pink.
    static let logoColors: [Color] = [yellow, gold, peach, rose, magenta]
    /// Pinker Verlauf für Knöpfe und Abzeichen (weiße Schrift gut lesbar).
    static let pinkColors: [Color] = [hotPink, magenta]
    /// Warmer Verlauf für gelbe Kacheln.
    static let warmColors: [Color] = [gold, orange]

    /// Kachel-Farben der Apps: abwechselnd warm und pink, alles aus der Palette.
    static let tileSets: [[Color]] = [
        [gold, orange], [rose, magenta], [hotPink, berry], [orange, deepPink],
        [candy, fuchsia], [peach, orange], [pink, deepPink], [yellow, orange],
    ]
}

/// Das eine StrawMind-Design. Wird über die Umgebung an alle Ansichten gegeben,
/// damit Ansichten Farben nicht selbst festlegen müssen.
struct StyleKit: Sendable {
    var gradientColors: [Color] { Brand.pinkColors }
    var gradient: LinearGradient { LinearGradient(colors: gradientColors, startPoint: .topLeading, endPoint: .bottomTrailing) }
    var logoGradient: LinearGradient { LinearGradient(colors: Brand.logoColors, startPoint: .leading, endPoint: .trailing) }

    /// Hauptfarbe für Tint und wichtige Knöpfe.
    var accent: Color { Brand.magenta }
    /// Text auf der Hauptfarbe.
    var onAccent: Color { .white }

    var titleDesign: Font.Design { .default }
    var bodyDesign: Font.Design { .default }

    /// Glasart für schwebende Elemente.
    var glass: Glass { .regular }

    /// Karten und Listenzeilen: zartes Grau aus Schwarz auf Weiß.
    var cardFill: Color { Brand.fill }
    var cardStroke: Color { Color.clear }
    var cardRadius: CGFloat { 22 }

    /// Hintergrund der eigenen Nachrichten.
    var userBubble: Color { Brand.blush.opacity(0.55) }

    var secondaryText: Color { Brand.ink2 }

    static let brand = StyleKit()
}

private struct StyleKitKey: EnvironmentKey {
    static let defaultValue = StyleKit.brand
}

extension EnvironmentValues {
    var kit: StyleKit {
        get { self[StyleKitKey.self] }
        set { self[StyleKitKey.self] = newValue }
    }
}

// MARK: - Abstände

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
            content.background(Color.white, in: shape)
                .overlay(shape.stroke(Brand.line, lineWidth: 1))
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
    /// Liquid Glass.
    func strawGlass<S: Shape>(in shape: S, tint: Color? = nil, interactive: Bool = false) -> some View {
        modifier(AdaptiveGlass(shape: shape, tint: tint, interactive: interactive))
    }

    func strawGlass(tint: Color? = nil, interactive: Bool = false) -> some View {
        modifier(AdaptiveGlass(shape: Capsule(), tint: tint, interactive: interactive))
    }

    /// Karte (kein Glas – Inhalte sind laut Apple-Richtlinie kein Glas).
    func strawCard(padding: CGFloat = Space.l) -> some View {
        modifier(CardModifier(padding: padding))
    }

    /// Listen und Formulare: helles Grau (Schwarz 4 % auf Weiß) als Grund, weiße Zeilen – wie iOS, aber nur aus Schwarz und Weiß.
    func brandListBackground() -> some View {
        scrollContentBackground(.hidden)
            .background { ZStack { Color.white; Brand.fill }.ignoresSafeArea() }
    }

    /// Titelschrift.
    func strawTitle(_ style: Font = .largeTitle) -> some View {
        font(style.weight(.bold))
    }
}

struct CardModifier: ViewModifier {
    @Environment(\.kit) private var kit
    var padding: CGFloat
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(kit.cardFill, in: RoundedRectangle(cornerRadius: kit.cardRadius, style: .continuous))
    }
}

/// Farbe je Chat-Modus (nur Palette; Gelbtöne als Orange, damit Symbole auf Weiß lesbar bleiben).
enum ModeColor {
    static func color(_ mode: String) -> Color {
        switch mode {
        case "image": return Brand.hotPink
        case "video": return Brand.berry
        case "plant": return Brand.orange
        case "math": return Brand.orange
        case "code": return Brand.deepPink
        case "speech": return Brand.pink
        case "music": return Brand.fuchsia
        case "podcast": return Brand.orange
        case "app": return Brand.rose
        case "agent": return Brand.magenta
        case "research": return Brand.orange
        case "stl": return Brand.peach
        case "pro": return Brand.orange
        default: return Brand.magenta
        }
    }
}
