import SwiftUI
import UIKit

// MARK: - Markenfarben
//
// Die App nutzt ausschließlich diese Farben plus Weiß und Schwarz
// (Grautöne entstehen nur als Schwarz mit Deckkraft auf Weiß).
// Kein Orange: Gelb nur als helles Gelb, und Gelb geht nie direkt in Pink über
// (dazwischen liegt immer Elfenbein oder Hellrosa, sonst entsteht beim Mischen Orange).

enum Brand {
    // Gelb (linke Seite des Logos) – nur helle, reine Gelbtöne
    static let yellow = Color(hex: 0xFFEB00)
    static let yellowLight = Color(hex: 0xFFED17)
    static let lemon = Color(hex: 0xFFF54A)
    // Pink (Mitte und rechte Seite des Logos)
    static let rose = Color(hex: 0xFF69C5)
    static let candy = Color(hex: 0xFF7DCE)
    static let pink = Color(hex: 0xFF54BF)
    static let magenta = Color(hex: 0xFF009E)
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
    static let ink2 = Color.black.opacity(0.62)
    static let ink3 = Color.black.opacity(0.40)
    static let line = Color.black.opacity(0.08)
    static let fill = Color.black.opacity(0.045)

    // Warme Töne aus dem Original-Logo. Nur für Grafiken: Logo, Diagramme, Kacheln, Musik-Wellen –
    // nie als Textfarbe und nie im Schein (Glow).
    static let gold = Color(hex: 0xFFDA40)
    static let orange = Color(hex: 0xFF9B31)
    static let apricot = Color(hex: 0xFFE486)
    static let peach = Color(hex: 0xFFB5A4)

    /// Logo-Verlauf wie im Original: Gelb über Gold, Pfirsich und Rosa nach Pink.
    static let logoColors: [Color] = [yellow, gold, peach, rose, magenta]
    /// Diagrammfarben (Orange erlaubt).
    static let chartColors: [Color] = [magenta, orange, gold, rose, berry, peach]
    /// Pinker Verlauf für Abzeichen (weiße Schrift gut lesbar).
    static let pinkColors: [Color] = [hotPink, magenta]
    /// Gelber Verlauf (nur Hellgelb).
    static let warmColors: [Color] = [lemon, lightYellow]

    /// Kachel-Stile der Apps: Hellgelb, Rosa, Pink und – wie im Logo – auch Gold und Orange.
    static let tiles: [TileStyle] = [
        TileStyle(colors: [lemon, lightYellow], symbol: ink),
        TileStyle(colors: [ivory, blush], symbol: berry),
        TileStyle(colors: [rose, magenta], symbol: .white),
        TileStyle(colors: [gold, orange], symbol: .white),
        TileStyle(colors: [blush, lilac], symbol: berry),
        TileStyle(colors: [yellowLight, lemon], symbol: ink),
        TileStyle(colors: [candy, fuchsia], symbol: .white),
        TileStyle(colors: [apricot, peach], symbol: berry),
    ]
}

/// Farben einer App-Kachel: Verlauf und Symbolfarbe.
struct TileStyle: Hashable {
    var colors: [Color]
    var symbol: Color
}

/// Das eine StrawMind-Design. Wird über die Umgebung an alle Ansichten gegeben,
/// damit Ansichten Farben nicht selbst festlegen müssen.
struct StyleKit: Sendable {
    var gradientColors: [Color] { Brand.pinkColors }
    var gradient: LinearGradient { LinearGradient(colors: gradientColors, startPoint: .topLeading, endPoint: .bottomTrailing) }
    var logoGradient: LinearGradient { LinearGradient(colors: Brand.logoColors, startPoint: .leading, endPoint: .trailing) }

    /// Hauptfarbe für Tint und Auswahl.
    var accent: Color { Brand.magenta }
    /// Füllung der Senden-Knöpfe: Schwarz statt Pink (weniger Pink in der Oberfläche).
    var action: Color { Brand.ink }
    /// Text auf der Hauptfarbe.
    var onAccent: Color { .white }

    var titleDesign: Font.Design { .default }
    var bodyDesign: Font.Design { .default }

    /// Glasart für schwebende Elemente.
    var glass: Glass { .regular }

    /// Karten und Listenzeilen: zartes Grau aus Schwarz auf Weiß.
    var cardFill: Color { Brand.fill }
    var cardStroke: Color { Color.clear }
    var cardRadius: CGFloat { 18 }

    /// Hintergrund der eigenen Nachrichten: zartes Grau statt Rosa.
    var userBubble: Color { Color.black.opacity(0.055) }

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

// MARK: - iPad

/// Auf dem iPad sind Knöpfe, Logo und feste Schriftgrößen etwas größer (Faktor 1,2).
@MainActor
enum Pad {
    static let isPad = UIDevice.current.userInterfaceIdiom == .pad
    /// Wert fürs iPad vergrößern (auf dem iPhone unverändert).
    static func s(_ v: CGFloat) -> CGFloat { isPad ? (v * 1.2).rounded() : v }
    /// Breite der festen Seitenleiste.
    static let sidebarWidth: CGFloat = 340
}

// MARK: - Abstände

enum Space {
    static let xs: CGFloat = 4
    static let s: CGFloat = 7
    static let m: CGFloat = 10
    static let l: CGFloat = 14
    static let xl: CGFloat = 20
    static let xxl: CGFloat = 28
    static let readable: CGFloat = 720
    /// Seitenabstand von Eingabeleiste und Tab-Leiste (beide gleich breit).
    static let bar: CGFloat = 14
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
    func strawTitle(_ style: Font = .title) -> some View {
        font(style.weight(.thin))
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

/// Farbe je Chat-Modus (Pinktöne, damit Symbole auf Weiß lesbar bleiben).
enum ModeColor {
    static func color(_ mode: String) -> Color {
        switch mode {
        case "image": return Brand.hotPink
        case "video": return Brand.berry
        case "plant": return Brand.rose
        case "math": return Brand.fuchsia
        case "code": return Brand.deepPink
        case "speech": return Brand.pink
        case "music": return Brand.fuchsia
        case "podcast": return Brand.candy
        case "app": return Brand.rose
        case "agent": return Brand.magenta
        case "research": return Brand.hotPink
        case "stl": return Brand.pink
        case "pro": return Brand.deepPink
        default: return Brand.magenta
        }
    }
}
