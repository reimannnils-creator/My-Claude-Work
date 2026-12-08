import SwiftUI
import UIKit
import CoreText

// ============================================================================
// Theme v6 „Duolingo-genau, Wald“: Werte aus 54 Screenshots gemessen (Display P3 → sRGB umgerechnet), siehe docs/DESIGN_V6.md.
// Weiß, Text #4B4B4B, Linien/Ränder/Spuren 2 pt #E5E5E5, Knöpfe mit Lippe, Großbuchstaben-Knöpfe.
// Schriften: M PLUS Rounded 1c (Text, Titel, Knöpfe; misst sich wie DIN Rounded) und Fredoka (nur Sticker-Schrift), beide SIL OFL.
// Dunkel: #131F24 / #202F36 / #37464F, Text #F1F7FB, Akzent #49C0F8.
// ============================================================================

extension UIColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255,
                  green: CGFloat((hex >> 8) & 0xFF) / 255,
                  blue: CGFloat(hex & 0xFF) / 255,
                  alpha: alpha)
    }
}

extension Color {
    /// Eine Farbe, die sich mit Hell/Dunkel mitändert (UIColor mit dynamicProvider).
    /// Achtung: mixed(with:) rechnet die Farbe einmal aus und folgt dem Modus danach nicht mehr. Dafür nur feste Farben nehmen.
    init(light: UInt32, dark: UInt32) {
        self.init(UIColor(dynamicProvider: { traits in
            traits.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light)
        }))
    }

    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: opacity)
    }

    /// Mischt zwei Farben (t = Anteil der anderen Farbe), wie color-mix im Prototyp.
    func mixed(with other: Color, by t: Double) -> Color {
        let a = UIColor(self)
        let b = UIColor(other)
        var ar: CGFloat = 0, ag: CGFloat = 0, ab: CGFloat = 0, aa: CGFloat = 0
        var br: CGFloat = 0, bg: CGFloat = 0, bb: CGFloat = 0, ba: CGFloat = 0
        a.getRed(&ar, green: &ag, blue: &ab, alpha: &aa)
        b.getRed(&br, green: &bg, blue: &bb, alpha: &ba)
        let k = CGFloat(max(0, min(1, t)))
        return Color(.sRGB,
                     red: Double(ar + (br - ar) * k),
                     green: Double(ag + (bg - ag) * k),
                     blue: Double(ab + (bb - ab) * k),
                     opacity: Double(aa + (ba - aa) * k))
    }
}

/// Abstandsleiter. Alle Abstände der App kommen von hier (4er-Raster).
enum Space {
    static let xxs: CGFloat = 4
    static let xs: CGFloat = 8
    static let s: CGFloat = 12
    static let m: CGFloat = 16
    static let l: CGFloat = 24
    static let xl: CGFloat = 32
}

/// Darstellung: folgt dem System oder ist fest hell/dunkel. Liegt in UserDefaults, nicht im Spielstand.
enum Appearance: Int, CaseIterable {
    case system = 0, light = 1, dark = 2
    static let storageKey = "bv.appearance"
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

enum Theme {
    // Neutrale Töne (offizielle Palette: Snow, Polar, Swan, Hare, Wolf, Eel)
    static let snow = Color(light: 0xFFFFFF, dark: 0x131F24)       // Karten, Sheets (dunkel: Fläche = Grund, nur Rand)
    static let paper = Color(light: 0xFFFFFF, dark: 0x131F24)      // Seitengrund
    static let polar = Color(light: 0xF7F7F7, dark: 0x202F36)      // zweite Fläche, Szenen-Karten, Eingabefelder
    static let swan = Color(light: 0xE5E5E5, dark: 0x37464F)       // Ränder, Linien, Spuren, Lippe weißer Knöpfe, gesperrt
    static let hare = Color(light: 0xAFAFAF, dark: 0x52656D)       // inaktiv, Schloss, sekundärer Knopftext
    static let label = Color(light: 0x9D9D9D, dark: 0x52656D)      // Abschnitts-Etiketten, Zähler, XP in Listen
    static let wolf = Color(light: 0x777777, dark: 0xDCE6EC)       // Unterzeilen, Nebentext
    static let eel = Color(light: 0x4B4B4B, dark: 0xF1F7FB)        // Haupttext
    static let ink = Color(light: 0x4B4B4B, dark: 0xF1F7FB)        // Haupttext (gleich eel)
    static let barTrack = Color(light: 0xE5E5E5, dark: 0x37464F)
    /// Obere Fläche weißer Knöpfe (bleibt weiß bzw. Grund).
    static let glossTop = Color(light: 0xFFFFFF, dark: 0x131F24)
    /// Lippe unter weißen Knöpfen, Kacheln und Karten (= Randfarbe).
    static let lipNeutral = Color(light: 0xE5E5E5, dark: 0x37464F)
    /// Dunkle Schrift auf hellen Akzentknöpfen im Dunkelmodus (z. B. „WEITER“ auf #49C0F8).
    static let onAccentDark = Color(hex: 0x131F24)

    // Grün (Feather Green, Mask Green, Tree Frog, Sea Sponge, Turtle)
    static let green = Color(hex: 0x58CC02)
    static let greenD = Color(hex: 0x58A700)       // Lippe von Knöpfen
    static let greenNodeLip = Color(hex: 0x46A302) // Lippe von Lernweg-Knoten
    static let greenB = Color(hex: 0x89E219)       // Licht-Grün (Figuren, Glanz)
    static let greenH = Color(hex: 0xA5ED6E)       // Rand/Lippe in der grünen Rückmeldung
    static let greenL = Color(light: 0xD7FFB8, dark: 0x202F36)
    static let greenInk = Color(light: 0x58A700, dark: 0x93D333)

    // Blau (Macaw, Whale, Iguana, Blue Jay)
    static let blue = Color(light: 0x1CB0F6, dark: 0x49C0F8)
    static let blueD = Color(hex: 0x1899D6)
    static let blueB = Color(light: 0x84D8FF, dark: 0x3F85A7)      // Rand der Auswahl (Tab, Kurs)
    static let blueL = Color(light: 0xDDF4FF, dark: 0x202F36)      // Fläche der Auswahl
    static let blueT = Color(hex: 0x49C0F8)
    static let blueInk = Color(light: 0x1899D6, dark: 0x49C0F8)

    // Rot (Cardinal, Fire Ant, Walking Fish)
    static let red = Color(hex: 0xFF4B4B)
    static let redD = Color(hex: 0xEA2B2B)
    static let redL = Color(light: 0xFFDFE0, dark: 0x202F36)
    static let redInk = Color(light: 0xEA2B2B, dark: 0xFF4B4B)
    static let heart = Color(hex: 0xFF4B4B)

    // Orange (Fox) – Freunde, Serie bis 99 Tage
    static let orange = Color(hex: 0xFF9600)
    static let orangeD = Color(hex: 0xE08300)
    static let flame = Color(hex: 0xFF9600)
    static let orangeInk = Color(light: 0xE08300, dark: 0xFFB100)
    static let orangeL = Color(light: 0xFFF2DD, dark: 0x202F36)

    // Gold (Bee, Duck, Camel, Guinea Pig) – Legendär, XP-Karten, Truhen-Beschläge
    static let gold = Color(hex: 0xFFC800)
    static let goldD = Color(hex: 0xE7A601)
    static let goldStar = Color(hex: 0xCD7900)
    static let goldInk = Color(light: 0xCD7900, dark: 0xFFC800)
    static let goldL = Color(light: 0xFFF0BE, dark: 0x223036)
    static let honeyL = Color(light: 0xFFF6D2, dark: 0x2E3D44)
    static let duck = Color(hex: 0xFBE56D)

    // Lila (Betta, Butterfly, Beetle) – Boost, „Neues Konzept“, KI
    static let purple = Color(hex: 0x9069CD)
    static let purpleD = Color(hex: 0x6F4EA1)
    static let purpleB = Color(hex: 0xCE82FF)
    static let purpleL = Color(light: 0xF5E4FF, dark: 0x2A2340)
    static let purpleInk = Color(light: 0x9069CD, dark: 0xCE82FF)
    static let boostTop = Color(hex: 0x8554C7)
    static let boostMid = Color(hex: 0x7648BC)
    static let boostBottom = Color(hex: 0x5B33A7)

    // Pink (Missionen)
    static let pink = Color(hex: 0xD84F9E)
    static let pinkH = Color(hex: 0xDF72B2)
    static let pinkD = Color(hex: 0x980E5E)
    static let pinkCard = Color(light: 0xF6D3E6, dark: 0x3A2233)

    // Mint (Einheitsfarbe)
    static let mint = Color(hex: 0x00CD9C)
    static let mintD = Color(hex: 0x00A37D)

    // Combo (Cyan) und Blitz
    static let comboBg = Color(light: 0xA7FFFE, dark: 0x153B44)
    static let comboBorder = Color(hex: 0x00E7FF)
    static let comboBtn = Color(hex: 0x02B3FC)
    static let comboLip = Color(hex: 0x009BDC)
    static let comboInk = Color(light: 0x1899D6, dark: 0x7AF0F2)
    static let bolt = Color(hex: 0xA2FFFE)
    static let boltEdge = Color(hex: 0xFCE56D)
    static let comboA = Color(hex: 0x0FFFD7)
    static let comboB = Color(hex: 0x1ABAED)

    // Serie: rote Flamme (ab 100 Tagen), orange Flamme (1–99), Eis (geschützt)
    static let streakShell = Color(hex: 0xF21A30)
    static let streakCore = Color(hex: 0xFF8D3C)
    static let streakTop = Color(hex: 0xFF3A4F)
    static let streakBottom = Color(hex: 0xFF0A10)
    static let streakShadow = Color(light: 0xFFC7CF, dark: 0x60313C)
    static let frost = Color(hex: 0x1CAEF4)
    static let frostL = Color(hex: 0x70D0FD)

    // Holz (Truhen, Memory-Karten)
    static let wood = Color(light: 0xF4D9A0, dark: 0x4A3A22)
    static let woodD = Color(hex: 0xCE7C04)
    static let woodInk = Color(light: 0xCD7900, dark: 0xFFC800)

    // Schatten-Grundfarbe (nur noch für schwebende Dinge wie Blasen und Sheets)
    static let shadowBase = Color(light: 0x2A3324, dark: 0x000000)

    // Radien (gemessen): Kachel 12, Knopf/Banner 14, Karte/Popover 16, Sheet 20.
    static let rXS: CGFloat = 8
    static let rS: CGFloat = 12
    static let rM: CGFloat = 14
    static let rL: CGFloat = 16
    static let rSheet: CGFloat = 20
    /// Randstärke flacher Karten und Kacheln, Höhe der Lippe darunter.
    static let border: CGFloat = 2
    static let lipH: CGFloat = 4
    static let lipTile: CGFloat = 5
    static let lipBig: CGFloat = 7

    // Spaltenbreite (iPhone voll, iPad zentriert, gemessen 824 pt)
    static let column: CGFloat = 640
    static let columnWide: CGFloat = 824
    static let tabHeight: CGFloat = 72
}

// MARK: - Schrift

/// Eigene Schriften (SIL Open Font License, Dateien in Resources/Fonts):
///  - M PLUS Rounded 1c (400, 500, 700, 800, 900): alle Texte, Titel, Knöpfe. Gemessen gegen die Screenshots: gleiche Breiten
///    bei gleicher Höhe wie die Originalschrift. Deckt Latein mit Längenzeichen (ā ē ī ō ū) ab.
///  - Fredoka (700): nur die Sticker-Schrift (COMBO x25, +4 PILZE, Banner).
/// Fehlt eine Datei, fällt alles auf SF Rounded zurück.
enum BVFonts {
    static let files = ["MPLUSRounded1c-Regular", "MPLUSRounded1c-Medium", "MPLUSRounded1c-Bold", "MPLUSRounded1c-ExtraBold",
                        "MPLUSRounded1c-Black", "Fredoka-Bold"]
    private static var registered = false

    /// Registriert die Schriften zur Laufzeit (zusätzlich zu UIAppFonts in der Info.plist, falls die Dateien in einem Unterordner landen).
    static func registerAll() {
        guard !registered else { return }
        registered = true
        for name in files where UIFont(name: name, size: 12) == nil {
            let url = Bundle.main.url(forResource: name, withExtension: "ttf")
                ?? Bundle.main.url(forResource: name, withExtension: "ttf", subdirectory: "Fonts")
                ?? Bundle.main.url(forResource: name, withExtension: "ttf", subdirectory: "Resources/Fonts")
            if let url = url { CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil) }
        }
    }

    private static var cache: [String: Bool] = [:]
    static func available(_ name: String) -> Bool {
        if let v = cache[name] { return v }
        registerAll()
        let ok = UIFont(name: name, size: 12) != nil
        cache[name] = ok
        return ok
    }

    /// Semantische Stufen von bvFont: .bold = Fließtext (Medium 500), .heavy = Titel/Namen (Bold 700),
    /// .black = Knöpfe, Etiketten, große Wörter (ExtraBold 800). .regular/.medium für leichten Text.
    static func text(_ weight: Font.Weight) -> String {
        switch weight {
        case .black: return "MPLUSRounded1c-ExtraBold"
        case .heavy: return "MPLUSRounded1c-Bold"
        case .bold, .semibold, .medium: return "MPLUSRounded1c-Medium"
        default: return "MPLUSRounded1c-Regular"
        }
    }

    /// Überschriften und große Zahlen: .bold/.heavy = ExtraBold 800, .black = Black 900, darunter Bold 700.
    static func display(_ weight: Font.Weight) -> String {
        switch weight {
        case .black: return "MPLUSRounded1c-Black"
        case .bold, .heavy: return "MPLUSRounded1c-ExtraBold"
        default: return "MPLUSRounded1c-Bold"
        }
    }

    static let sticker = "Fredoka-Bold"

    /// Schrift in fester Größe (Größe ist schon skaliert).
    static func font(_ name: String, size: CGFloat, fallback weight: Font.Weight) -> Font {
        if available(name) { return Font.custom(name, fixedSize: size) }
        return .system(size: size, weight: weight, design: .rounded)
    }
}

struct BVFontModifier: ViewModifier {
    @ScaledMetric private var scaled: CGFloat
    private let weight: Font.Weight
    private let kind: Int   // 0 Text, 1 Überschrift, 2 Sticker

    init(size: CGFloat, weight: Font.Weight, relativeTo: Font.TextStyle, kind: Int = 0) {
        _scaled = ScaledMetric(wrappedValue: size, relativeTo: relativeTo)
        self.weight = weight
        self.kind = kind
    }

    func body(content: Content) -> some View {
        let name: String
        switch kind {
        case 1: name = BVFonts.display(weight)
        case 2: name = BVFonts.sticker
        default: name = BVFonts.text(weight)
        }
        return content.font(BVFonts.font(name, size: scaled, fallback: weight))
    }
}

extension View {
    /// Textschrift (M PLUS Rounded 1c), skaliert mit Dynamic Type.
    /// Stufen: .bold = Fließtext (500), .heavy = Titel/Namen (700), .black = Knöpfe/Etiketten/große Wörter (800).
    func bvFont(_ size: CGFloat, _ weight: Font.Weight = .heavy, relativeTo: Font.TextStyle = .body) -> some View {
        modifier(BVFontModifier(size: size, weight: weight, relativeTo: relativeTo))
    }

    /// Überschriften und große Zahlen (M PLUS Rounded 1c ExtraBold, .black = Black).
    func bvDisplay(_ size: CGFloat, relativeTo: Font.TextStyle = .title, weight: Font.Weight = .bold) -> some View {
        modifier(BVFontModifier(size: size, weight: weight, relativeTo: relativeTo, kind: 1))
    }

    /// Sticker-Schrift (Fredoka Bold) für COMBO, Belohnungen und Banner.
    func bvSticker(_ size: CGFloat) -> some View {
        modifier(BVFontModifier(size: size, weight: .bold, relativeTo: .largeTitle, kind: 2))
    }
}

// MARK: - Schatten

extension View {
    /// Kleiner, flacher Schatten für schwebende Dinge (Blasen, Hinweise). Karten nutzen stattdessen Rand + Kante (bvCard).
    func liftSmall() -> some View {
        self
            .compositingGroup()   // sonst bekommt jeder Text/jedes Symbol in der Karte einen eigenen Geister-Schatten
            .shadow(color: Theme.shadowBase.opacity(0.10), radius: 0, x: 0, y: 3)
            .shadow(color: Theme.shadowBase.opacity(0.08), radius: 6, x: 0, y: 4)
    }

    /// Schatten für große schwebende Flächen (Popover, Sheets).
    func lift() -> some View {
        self
            .compositingGroup()
            .shadow(color: Theme.shadowBase.opacity(0.10), radius: 0, x: 0, y: 4)
            .shadow(color: Theme.shadowBase.opacity(0.14), radius: 14, x: 0, y: 8)
    }

    /// Flache Karte: weiß, Radius 16, 2 pt Rand und 4 pt Kante unten (wie ein Spielstein).
    func bvCard(padding: CGFloat = 0, lip: Bool = true) -> some View {
        self
            .padding(padding)
            .background(BVCardShape(fill: Theme.snow, border: Theme.swan, lip: lip ? Theme.swan : .clear))
    }

    /// Flache Kachel mit Zustandsfarben (Auswahl, richtig, falsch), für eigene Antwort- und Listenkacheln.
    func bvTile(fill: Color = Theme.snow, border: Color = Theme.swan, lip: Color? = nil, radius: CGFloat = Theme.rM) -> some View {
        self.background(BVCardShape(fill: fill, border: border, lip: lip ?? border, radius: radius))
    }

    /// Seitenspalte: Inhalt auf iPad zentrieren.
    func bvColumn(_ width: CGFloat = Theme.columnWide) -> some View {
        self
            .frame(maxWidth: width)
            .frame(maxWidth: .infinity)
    }
}

/// Fläche einer flachen Karte/Kachel: Kante unten (4 pt), Füllung, Rand.
struct BVCardShape: View {
    var fill: Color
    var border: Color
    var lip: Color
    var radius: CGFloat = Theme.rM

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        ZStack {
            shape.fill(lip).offset(y: Theme.lipH)
            shape.fill(fill)
            shape.strokeBorder(border, lineWidth: Theme.border)
        }
        .padding(.bottom, 0)
    }
}

// MARK: - Kursfarben und Farbwelten

/// Kursfarbe aus Course.color: Fläche c, Lippe cd, helle Fläche cl (offizielle Palette, gemessen an Bannern und Knoten).
struct CourseTint {
    let c: Color
    let cd: Color
    let cl: Color

    static func of(_ id: String) -> CourseTint {
        switch id {
        case "blue": return CourseTint(c: Color(hex: 0x1CB0F6), cd: Color(hex: 0x1899D6), cl: Color(light: 0xDDF4FF, dark: 0x202F36))
        case "purple": return CourseTint(c: Color(hex: 0xCE82FF), cd: Color(hex: 0xA568CC), cl: Color(light: 0xF5E4FF, dark: 0x202F36))
        case "orange": return CourseTint(c: Color(hex: 0xFF9600), cd: Color(hex: 0xE08300), cl: Color(light: 0xFFF2DD, dark: 0x202F36))
        case "red": return CourseTint(c: Color(hex: 0xFF4B4B), cd: Color(hex: 0xEA2B2B), cl: Color(light: 0xFFDFE0, dark: 0x202F36))
        case "teal": return CourseTint(c: Color(hex: 0x00CD9C), cd: Color(hex: 0x00A37D), cl: Color(light: 0xD3F9EE, dark: 0x202F36))
        default: return CourseTint(c: Color(hex: 0x58CC02), cd: Color(hex: 0x58A700), cl: Color(light: 0xD7FFB8, dark: 0x202F36))
        }
    }

    static let all: [(id: String, name: String)] = [("green", "Moos"), ("teal", "Farn"), ("blue", "See"), ("purple", "Flieder"), ("orange", "Herbst"), ("red", "Beere")]
}

/// Farbwelt einer Lernpfad-Einheit. Grund ist wie im Original weiß (dunkel #131F24); die Einheitsfarbe färbt Banner und Knoten.
struct WorldTheme {
    let sc: Color      // Einheitsfarbe
    let scD: Color     // Lippe
    let ink: Color     // Schrift in Einheitsfarbe auf dem Grund
    let bg: Color
    let path: Color
    let sun: Color

    static let all: [WorldTheme] = [
        WorldTheme(sc: Color(hex: 0x58CC02), scD: Color(hex: 0x58A700), ink: Color(light: 0x58A700, dark: 0x93D333),
                   bg: Theme.paper, path: Theme.swan, sun: Color(hex: 0xFFC800)),
        WorldTheme(sc: Color(hex: 0xFF9600), scD: Color(hex: 0xE08300), ink: Color(light: 0xE08300, dark: 0xFFB100),
                   bg: Theme.paper, path: Theme.swan, sun: Color(hex: 0xFFC800)),
        WorldTheme(sc: Color(hex: 0x1CB0F6), scD: Color(hex: 0x1899D6), ink: Color(light: 0x1899D6, dark: 0x49C0F8),
                   bg: Theme.paper, path: Theme.swan, sun: Color(hex: 0xFFC800)),
        WorldTheme(sc: Color(hex: 0xCE82FF), scD: Color(hex: 0xA568CC), ink: Color(light: 0xA568CC, dark: 0xCE82FF),
                   bg: Theme.paper, path: Theme.swan, sun: Color(hex: 0xFFC800)),
        WorldTheme(sc: Color(hex: 0x00A07C), scD: Color(hex: 0x007F62), ink: Color(light: 0x00805F, dark: 0x00CD9C),   // dunkler als im Original: weiße Schrift auf dem Banner ≥ 3:1
                   bg: Theme.paper, path: Theme.swan, sun: Color(hex: 0xFFC800))
    ]

    static func forCourseColor(_ id: String) -> Int {
        switch id {
        case "green": return 0
        case "orange": return 1
        case "blue": return 2
        case "purple", "red": return 3
        case "teal": return 4
        default: return 0
        }
    }
}

/// Truhen-Farben (CHEST in art.js).
struct ChestPalette {
    let body1: Color
    let body2: Color
    let ink: Color
    let inside: Color
    let glow: Color
    let bg1: Color
    let bg2: Color

    static func of(_ r: ChestRarity) -> ChestPalette {
        // v6: Farben der Truhen aus tools/art/chest_v6.py; bg1/bg2 = Grund des Truhen-Bildschirms (oben hell, unten satt).
        switch r {
        case .wald:
            return ChestPalette(body1: Color(hex: 0xCE7C04), body2: Color(hex: 0xB66D00), ink: Color(hex: 0xCD7900), inside: Color(hex: 0x5C3000), glow: Color(hex: 0xFFE3A1), bg1: Color(hex: 0xFFF0D6), bg2: Color(hex: 0xF7C77E))
        case .selten:
            return ChestPalette(body1: Color(hex: 0x1CB0F6), body2: Color(hex: 0x1899D6), ink: Color(hex: 0x1899D6), inside: Color(hex: 0x0B4A78), glow: Color(hex: 0xDDF4FF), bg1: Color(hex: 0xDDF4FF), bg2: Color(hex: 0x56C7FF))
        case .episch:
            return ChestPalette(body1: Color(hex: 0x9069CD), body2: Color(hex: 0x6F4EA1), ink: Color(hex: 0x6F4EA1), inside: Color(hex: 0x2E1C52), glow: Color(hex: 0xF5E4FF), bg1: Color(hex: 0xF0E3FF), bg2: Color(hex: 0xB593EE))
        case .mega:
            return ChestPalette(body1: Color(hex: 0xFF4B4B), body2: Color(hex: 0xEA2B2B), ink: Color(hex: 0xEA2B2B), inside: Color(hex: 0x5E0B12), glow: Color(hex: 0xFFF0C2), bg1: Color(hex: 0xFFE3E3), bg2: Color(hex: 0xFF7878))
        }
    }
}

extension ChestRarity {
    var label: String {
        switch self {
        case .wald: return "Gewöhnlich"
        case .selten: return "Selten"
        case .episch: return "Episch"
        case .mega: return "Mega"
        }
    }
}

/// Fach-Kürzel in der Kopfzeile (FLAGS in data.js).
enum SubjectFlag {
    static func text(_ subj: String) -> String {
        switch subj {
        case "en": return "EN"
        case "la": return "LA"
        case "fr": return "FR"
        case "es": return "ES"
        case "it": return "IT"
        case "bio": return "BIO"
        case "ma": return "MA"
        case "ge": return "GE"
        case "ch": return "CH"
        default: return "ABC"
        }
    }
}

// MARK: - Texte und Hilfen

enum Fmt {
    static func plural(_ n: Int, _ one: String, _ many: String) -> String { return "\(n) \(n == 1 ? one : many)" }

    private static let de: NumberFormatter = {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.numberStyle = .decimal
        return f
    }()

    static func n(_ v: Int) -> String { return de.string(from: NSNumber(value: v)) ?? String(v) }

    static func time(seconds: Int) -> String {
        if seconds >= 60 { return String(format: "%d:%02d", seconds / 60, seconds % 60) }
        return "\(seconds) s"
    }

    static let months = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]

    static func monthName(_ date: Date = Date()) -> String {
        let m = Calendar.current.component(.month, from: date)
        return months[max(0, min(11, m - 1))]
    }
}

/// Konstanten aus data.js (Stufen, Ziele, Töne).
enum Options {
    static let levels = ["5.–6. Klasse", "7.–8. Klasse", "9.–10. Klasse", "Oberstufe", "Ausbildung / Studium"]
    static let goals: [(xp: Int, name: String, desc: String)] = [
        (10, "Locker", "≈ 1 Lektion"), (20, "Normal", "≈ 2 Lektionen"), (30, "Ernst", "≈ 3 Lektionen"), (50, "Profi", "≈ 4 Lektionen")
    ]
    static let tones: [(id: String, name: String, desc: String, example: String)] = [
        ("locker", "Locker", "Wie ein Kumpel", "Läuft bei dir. Nächste Runde?"),
        ("ermutigend", "Ermutigend", "Viel Lob", "Das war richtig stark. Du wirst jeden Tag besser!"),
        ("sachlich", "Sachlich", "Kurz und klar", "Korrekt. Weiter mit der nächsten Aufgabe."),
        ("witzig", "Witzig", "Mit Igel-Witzen", "Stachelig gut. Ich bin kurz stolz.")
    ]
    /// Sonderzeichen je Fach (KEYS in lesson.js), erweitert um Latein-Längenzeichen.
    static func specialKeys(subject: String) -> [String] {
        switch subject {
        case "fr": return Array("éèêàçùôîâë").map { String($0) }
        case "es": return Array("áéíóúñü¿¡").map { String($0) }
        case "it": return Array("àèéìòù").map { String($0) }
        case "la": return []   // Latein wird ohne Längenstriche und ohne ä/ö/ü geschrieben
        default: return []
        }
    }
}

extension Notification.Name {
    static let bvDismissAllCovers = Notification.Name("bvDismissAllCovers")
}
