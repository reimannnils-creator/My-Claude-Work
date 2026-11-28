import SwiftUI
import UIKit
import CoreText

// ============================================================================
// Theme v4 „Frisch“: helle, satte Farben auf Weiß, flache Karten mit Rand und Kante, Knöpfe als runde Rechtecke mit Kante.
// Schriften: Nunito (Text) und Fredoka (Überschriften), eingebettet (SIL OFL), Rückfall SF Rounded.
// Kein Schwarz als Umriss; Texte sind „ink/eel“ (dunkles Grüngrau).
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
    // v4 „Frisch“: helle, satte Farben auf Weiß, flache Flächen mit 2 pt Rand und 4 pt Kante (statt weicher Schatten).
    // Knopf-Farben tragen weiße, fette Schrift (Kontrast ≥ 3:1 für große, fette Schrift); Text auf Weiß nutzt die *Ink-Töne (≥ 4,5:1).
    // Neutrale Töne. Dunkel: Wald bei Nacht (grünlich, nie reines Schwarz), höhere Fläche = heller.
    static let snow = Color(light: 0xFFFFFF, dark: 0x232A24)       // Karten, Sheets
    static let paper = Color(light: 0xFFFFFF, dark: 0x161B17)      // Seitengrund
    static let polar = Color(light: 0xF5F7F3, dark: 0x1D231E)      // zweiter Grund, Eingabefelder
    static let swan = Color(light: 0xE3E6DF, dark: 0x343D35)       // Ränder, Linien, Spuren
    static let hare = Color(light: 0xA7ACA3, dark: 0x7F897C)       // gedämpft, deaktiviert
    static let wolf = Color(light: 0x6C7168, dark: 0xB2B9AE)       // Nebentext
    static let eel = Color(light: 0x454A43, dark: 0xE6E8E1)
    static let ink = Color(light: 0x33382F, dark: 0xF2F3EE)        // Haupttext
    static let barTrack = Color(light: 0xE3E6DF, dark: 0x303A31)
    /// Glanz oben auf weißen Knöpfen.
    static let glossTop = Color(light: 0xFFFFFF, dark: 0x2C342D)
    /// Kante unter weißen Knöpfen, Karten und gesperrten Elementen.
    static let lipNeutral = Color(light: 0xD3D7CE, dark: 0x0F130F)

    // Grün (Hauptfarbe: Weiter, Prüfen, richtig)
    static let green = Color(hex: 0x3FA70E)
    static let greenD = Color(hex: 0x2E8205)
    static let greenB = Color(hex: 0x58C52A)
    static let greenH = Color(hex: 0x9BE46E)
    static let greenL = Color(light: 0xE4F8D5, dark: 0x1D3A14)
    static let greenInk = Color(light: 0x2F7D0E, dark: 0x93E36D)

    // Blau (Auswahl, Hören, Info)
    static let blue = Color(hex: 0x1A9CE6)
    static let blueD = Color(hex: 0x0E78B6)
    static let blueB = Color(hex: 0x7ECDF7)
    static let blueL = Color(light: 0xDDF2FE, dark: 0x102E40)
    static let blueT = Color(hex: 0x35AEEE)
    static let blueInk = Color(light: 0x0C6FAE, dark: 0x92D5FB)

    // Rot (falsch, Herzen)
    static let red = Color(hex: 0xF0404A)
    static let redD = Color(hex: 0xC4262F)
    static let redL = Color(light: 0xFFE3E3, dark: 0x45201F)
    static let redInk = Color(light: 0xC42730, dark: 0xFF9E9E)
    static let heart = Color(hex: 0xFF4B57)

    // Orange (Serie, Flamme)
    static let orange = Color(hex: 0xE5730C)
    static let orangeD = Color(hex: 0xB85805)
    static let flame = Color(hex: 0xFF9A1F)
    static let orangeInk = Color(light: 0xB35206, dark: 0xFFBA7A)
    static let orangeL = Color(light: 0xFFEBD4, dark: 0x45301A)

    // Gold (XP, Truhen, Kronen)
    static let gold = Color(hex: 0xFFC21A)
    static let goldD = Color(hex: 0xE09A00)
    static let goldInk = Color(light: 0x8A5D00, dark: 0xFFD666)
    static let goldL = Color(light: 0xFFF5CC, dark: 0x42371A)
    static let honeyL = Color(light: 0xFFF3C4, dark: 0x43391C)

    // Lila (Lichtstrahl, Boosts, KI)
    static let purple = Color(hex: 0x9A5BE6)
    static let purpleD = Color(hex: 0x7440C2)
    static let purpleB = Color(hex: 0xCBA6F7)
    static let purpleL = Color(light: 0xF2E8FF, dark: 0x2F2245)
    static let purpleInk = Color(light: 0x7440C2, dark: 0xD4B4FF)

    // Holz (Memory-Karten)
    static let wood = Color(light: 0xF4D9A0, dark: 0x4A3A22)
    static let woodD = Color(hex: 0xC28A4F)
    static let woodInk = Color(light: 0x6B4A1C, dark: 0xF0D9A8)

    // Schatten-Grundfarbe (nur noch für schwebende Dinge wie Blasen und Sheets)
    static let shadowBase = Color(light: 0x2A3324, dark: 0x000000)

    // Radien: ein System, immer .continuous. XS Chips, S Felder und Kacheln, M Karten und Knöpfe, L große Flächen.
    static let rXS: CGFloat = 10
    static let rS: CGFloat = 12
    static let rM: CGFloat = 16
    static let rL: CGFloat = 24
    /// Randstärke flacher Karten und Kacheln, Höhe der Kante darunter.
    static let border: CGFloat = 2
    static let lipH: CGFloat = 4

    // Spaltenbreite (iPhone voll, iPad zentriert)
    static let column: CGFloat = 640
    static let columnWide: CGFloat = 680
    static let tabHeight: CGFloat = 72
}

// MARK: - Schrift

/// Eigene Schriften (SIL Open Font License, Dateien in Resources/Fonts):
///  - Nunito (600, 700, 800, 900): Text, Knöpfe, Vokabeln. Deckt Latein mit Längenzeichen (ā ē ī ō ū) ab.
///  - Fredoka (500, 600, 700): Überschriften und große Zahlen. Fehlende Zeichen ergänzt iOS automatisch aus der Systemschrift.
/// Fehlt eine Datei, fällt alles auf SF Rounded zurück.
enum BVFonts {
    static let files = ["Nunito-SemiBold", "Nunito-Bold", "Nunito-ExtraBold", "Nunito-Black", "Fredoka-Medium", "Fredoka-SemiBold", "Fredoka-Bold"]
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

    static func text(_ weight: Font.Weight) -> String {
        switch weight {
        case .black: return "Nunito-Black"
        case .heavy: return "Nunito-ExtraBold"
        case .bold: return "Nunito-Bold"
        default: return "Nunito-SemiBold"
        }
    }

    static func display(_ weight: Font.Weight) -> String {
        switch weight {
        case .medium, .regular, .light, .thin, .ultraLight: return "Fredoka-Medium"
        case .semibold: return "Fredoka-SemiBold"
        default: return "Fredoka-Bold"
        }
    }

    /// Schrift in fester Größe (Größe ist schon skaliert).
    static func font(_ name: String, size: CGFloat, fallback weight: Font.Weight) -> Font {
        if available(name) { return Font.custom(name, fixedSize: size) }
        return .system(size: size, weight: weight, design: .rounded)
    }
}

struct BVFontModifier: ViewModifier {
    @ScaledMetric private var scaled: CGFloat
    private let weight: Font.Weight
    private let display: Bool

    init(size: CGFloat, weight: Font.Weight, relativeTo: Font.TextStyle, display: Bool = false) {
        _scaled = ScaledMetric(wrappedValue: size, relativeTo: relativeTo)
        self.weight = weight
        self.display = display
    }

    func body(content: Content) -> some View {
        let name = display ? BVFonts.display(weight) : BVFonts.text(weight)
        return content.font(BVFonts.font(name, size: scaled, fallback: weight))
    }
}

extension View {
    /// Textschrift (Nunito), skaliert mit Dynamic Type.
    /// Gewichte: .semibold = 600 (Nebentext), .bold = 700 (Fließtext), .heavy = 800 (Knöpfe, Titel), .black = 900 (große Vokabeln).
    func bvFont(_ size: CGFloat, _ weight: Font.Weight = .heavy, relativeTo: Font.TextStyle = .body) -> some View {
        modifier(BVFontModifier(size: size, weight: weight, relativeTo: relativeTo))
    }

    /// Überschriften und große Zahlen (Fredoka 700).
    func bvDisplay(_ size: CGFloat, relativeTo: Font.TextStyle = .title, weight: Font.Weight = .bold) -> some View {
        modifier(BVFontModifier(size: size, weight: weight, relativeTo: relativeTo, display: true))
    }
}

// MARK: - Schatten

extension View {
    /// Kleiner, flacher Schatten für schwebende Dinge (Blasen, Hinweise). Karten nutzen stattdessen Rand + Kante (bvCard).
    func liftSmall() -> some View {
        self
            .shadow(color: Theme.shadowBase.opacity(0.10), radius: 0, x: 0, y: 3)
            .shadow(color: Theme.shadowBase.opacity(0.08), radius: 6, x: 0, y: 4)
    }

    /// Schatten für große schwebende Flächen (Popover, Sheets).
    func lift() -> some View {
        self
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

/// Kursfarbe (--c, --cd, --cl) aus Course.color.
struct CourseTint {
    let c: Color
    let cd: Color
    let cl: Color

    static func of(_ id: String) -> CourseTint {
        switch id {
        case "blue": return CourseTint(c: Theme.blue, cd: Theme.blueD, cl: Theme.blueL)
        case "purple": return CourseTint(c: Theme.purple, cd: Theme.purpleD, cl: Theme.purpleL)
        case "orange": return CourseTint(c: Theme.orange, cd: Theme.orangeD, cl: Theme.orangeL)
        case "red": return CourseTint(c: Theme.red, cd: Theme.redD, cl: Theme.redL)
        case "teal": return CourseTint(c: Color(hex: 0x14A098), cd: Color(hex: 0x0C7A74), cl: Color(light: 0xD9F6F3, dark: 0x123331))
        default: return CourseTint(c: Theme.green, cd: Theme.greenD, cl: Theme.greenL)
        }
    }

    static let all: [(id: String, name: String)] = [("green", "Grün"), ("blue", "Blau"), ("purple", "Lila"), ("orange", "Orange"), ("red", "Rot")]
}

/// Farbwelt einer Lernpfad-Landschaft (.th-0 … .th-3). Hell: Tag im Wald. Dunkel: dieselbe Landschaft bei Nacht, der Mond ersetzt die Sonne.
struct WorldTheme {
    let sc: Color      // Weg-Farbe, fest
    let scD: Color     // dunkle Farbe für Flächen (Sprechblase), fest
    let ink: Color     // Schrift auf dem Grund: dunkel im Hellmodus, hell im Dunkelmodus
    let bg: Color
    let path: Color
    let sun: Color

    static let all: [WorldTheme] = [
        WorldTheme(sc: Color(hex: 0x3FA70E), scD: Color(hex: 0x2E8205), ink: Color(light: 0x2C6E0C, dark: 0x93E36D),
                   bg: Color(light: 0xEEF9E4, dark: 0x16241A), path: Color(light: 0xFFFFFF, dark: 0x2E3B30), sun: Color(light: 0xFFF1BF, dark: 0xD9C98A)),
        WorldTheme(sc: Color(hex: 0xE5730C), scD: Color(hex: 0xB85805), ink: Color(light: 0x9E4A06, dark: 0xFFBA7A),
                   bg: Color(light: 0xFFF2E2, dark: 0x2A1F15), path: Color(light: 0xFFFFFF, dark: 0x41352A), sun: Color(light: 0xFFECCB, dark: 0xDCC08F)),
        WorldTheme(sc: Color(hex: 0x1A9CE6), scD: Color(hex: 0x0E78B6), ink: Color(light: 0x0B5F95, dark: 0x92D5FB),
                   bg: Color(light: 0xE6F5FE, dark: 0x13232E), path: Color(light: 0xFFFFFF, dark: 0x2B3C47), sun: Color(light: 0xFFF6D0, dark: 0xE2D8A8)),
        WorldTheme(sc: Color(hex: 0x9A5BE6), scD: Color(hex: 0x7440C2), ink: Color(light: 0x6436AD, dark: 0xD4B4FF),
                   bg: Color(light: 0xF5EEFF, dark: 0x221A30), path: Color(light: 0xFFFFFF, dark: 0x3B3149), sun: Color(light: 0xFFECCC, dark: 0xDCC4A8))
    ]

    static func forCourseColor(_ id: String) -> Int {
        switch id {
        case "green": return 0
        case "orange": return 1
        case "blue": return 2
        case "purple", "red": return 3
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
        switch r {
        case .wald:
            return ChestPalette(body1: Color(hex: 0xC4844A), body2: Color(hex: 0x8D5425), ink: Color(hex: 0x5C3414), inside: Color(hex: 0x3D230E), glow: Color(hex: 0xFFE3A1), bg1: Color(hex: 0xF6E3BF), bg2: Color(hex: 0xE2B77A))
        case .selten:
            return ChestPalette(body1: Color(hex: 0x4AA8F5), body2: Color(hex: 0x1F6CCF), ink: Color(hex: 0x164A92), inside: Color(hex: 0x0F2F62), glow: Color(hex: 0xD9F1FF), bg1: Color(hex: 0xBFE6FF), bg2: Color(hex: 0x5FB4F5))
        case .episch:
            return ChestPalette(body1: Color(hex: 0xA874F2), body2: Color(hex: 0x6A3BCC), ink: Color(hex: 0x43208F), inside: Color(hex: 0x2A145E), glow: Color(hex: 0xF1E2FF), bg1: Color(hex: 0xE4D3FF), bg2: Color(hex: 0x9D70F0))
        case .mega:
            return ChestPalette(body1: Color(hex: 0xFF6150), body2: Color(hex: 0xCF2430), ink: Color(hex: 0x86131F), inside: Color(hex: 0x4D0A12), glow: Color(hex: 0xFFF0C2), bg1: Color(hex: 0xFFD9C2), bg2: Color(hex: 0xFF7A55))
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
        case "la": return Array("āēīōūăĕĭŏŭ").map { String($0) }
        default: return []
        }
    }
}

extension Notification.Name {
    static let bvDismissAllCovers = Notification.Name("bvDismissAllCovers")
}
