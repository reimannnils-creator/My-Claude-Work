import SwiftUI
import UIKit
import CoreText

// ============================================================================
// Theme „Waldlicht“: Farben, Schriften, Radien und Schatten, gemessen aus app.css / glanz.css des HTML-Prototyps.
// Schriften: Fredoka und Nunito sind NICHT eingebettet (Lizenz erlaubt es, die Dateien liegen aber nicht im Bundle).
// Stattdessen: .system(design: .rounded) mit den gleichen Gewichten (Nunito 700/800 → .bold/.heavy, Fredoka 700 → .bold).
// Kein Schwarz als Umriss; Texte sind „eel/ink“ (warmes Dunkelbraun).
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
    // Neutrale Töne
    // Hell: warmes Papier. Dunkel: Wald bei Nacht (grünlich-braun, nie reines Schwarz). Höhere Fläche = heller.
    static let snow = Color(light: 0xFFFFFF, dark: 0x262C26)       // Karten, Sheets
    static let paper = Color(light: 0xF8F5EC, dark: 0x171B16)      // Seitengrund
    static let polar = Color(light: 0xF2EEE1, dark: 0x1F241E)      // zweiter Grund, Eingabefelder
    static let swan = Color(light: 0xE6E0CF, dark: 0x364036)       // Linien, Spuren
    static let hare = Color(light: 0xA59E88, dark: 0x8C9585)       // gedämpft, deaktiviert
    static let wolf = Color(light: 0x686350, dark: 0xB4BAA9)       // Nebentext
    static let eel = Color(light: 0x3A3728, dark: 0xE8E6DA)
    static let ink = Color(light: 0x2E2A1C, dark: 0xF1EFE4)        // Haupttext
    static let barTrack = Color(light: 0xE9E3D1, dark: 0x2F372E)
    /// Glanz oben auf weißen Knöpfen: hell im Hellmodus, ein Hauch heller als die Karte im Dunkelmodus.
    static let glossTop = Color(light: 0xFFFFFF, dark: 0x303830)
    /// Kante unter weißen Knöpfen und gesperrten Elementen.
    static let lipNeutral = Color(light: 0xD9D1BD, dark: 0x10130E)

    // Grün
    static let green = Color(hex: 0x23795F)
    static let greenD = Color(hex: 0x185A47)
    static let greenB = Color(hex: 0x3FA583)
    static let greenH = Color(hex: 0x79D1AE)
    static let greenL = Color(light: 0xDCF1E6, dark: 0x1F3A2E)
    static let greenInk = Color(light: 0x185A47, dark: 0x8FDDBD)

    // Blau
    static let blue = Color(hex: 0x2C7B99)
    static let blueD = Color(hex: 0x1F5F78)
    static let blueB = Color(hex: 0x7FC4DA)
    static let blueL = Color(light: 0xDCEDF3, dark: 0x1E3641)
    static let blueT = Color(hex: 0x3A9BBD)
    static let blueInk = Color(light: 0x1F5F78, dark: 0x9CD6EA)

    // Rot
    static let red = Color(hex: 0xC1403A)
    static let redD = Color(hex: 0x962F2A)
    static let redL = Color(light: 0xFBE4E0, dark: 0x40231F)
    static let redInk = Color(light: 0xA2322D, dark: 0xF2958E)
    static let heart = Color(hex: 0xE0534B)

    // Orange
    static let orange = Color(hex: 0xB9541A)
    static let orangeD = Color(hex: 0x8F3F12)
    static let flame = Color(hex: 0xF0842B)
    static let orangeInk = Color(light: 0x984515, dark: 0xF5B07A)
    static let orangeL = Color(light: 0xFDEBD8, dark: 0x43301D)

    // Gold
    static let gold = Color(hex: 0xEFAE22)
    static let goldD = Color(hex: 0xC78A0C)
    static let goldInk = Color(light: 0x76510A, dark: 0xF0CB6A)
    static let goldL = Color(light: 0xFDF1CD, dark: 0x40361A)
    static let honeyL = Color(light: 0xFFF1C9, dark: 0x43391C)

    // Lila
    static let purple = Color(hex: 0x7A5CAB)
    static let purpleD = Color(hex: 0x5F478C)
    static let purpleB = Color(hex: 0xB49BD8)
    static let purpleL = Color(light: 0xECE6F7, dark: 0x2E2640)
    static let purpleInk = Color(light: 0x5F478C, dark: 0xC9B6EE)

    // Holz (Memory-Karten)
    static let wood = Color(light: 0xF4D9A0, dark: 0x4A3A22)
    static let woodD = Color(hex: 0xC28A4F)
    static let woodInk = Color(light: 0x6B4A1C, dark: 0xF0D9A8)

    // Schatten-Grundfarbe (warmes Braun statt Schwarz)
    static let shadowBase = Color(light: 0x463714, dark: 0x000000)

    // Radien: ein System, immer .continuous (weiche Ecken wie bei Apple). XS Chips und Etiketten, S Felder, M Karten, L große Flächen.
    static let rXS: CGFloat = 10
    static let rS: CGFloat = 14
    static let rM: CGFloat = 20
    static let rL: CGFloat = 28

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
    /// --lift-s: kleine Karte
    func liftSmall() -> some View {
        self
            .shadow(color: Theme.shadowBase.opacity(0.06), radius: 1, x: 0, y: 1)
            .shadow(color: Theme.shadowBase.opacity(0.20), radius: 5, x: 0, y: 4)
    }

    /// --lift: große Karte
    func lift() -> some View {
        self
            .shadow(color: Theme.shadowBase.opacity(0.07), radius: 1, x: 0, y: 1)
            .shadow(color: Theme.shadowBase.opacity(0.24), radius: 10, x: 0, y: 8)
    }

    /// Karte wie .card im Prototyp: weiß, Radius 20, kleiner Schatten.
    func bvCard(padding: CGFloat = 0) -> some View {
        self
            .padding(padding)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
            .liftSmall()
    }

    /// Seitenspalte: Inhalt auf iPad zentrieren.
    func bvColumn(_ width: CGFloat = Theme.columnWide) -> some View {
        self
            .frame(maxWidth: width)
            .frame(maxWidth: .infinity)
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
        case "teal": return CourseTint(c: Color(hex: 0x1F8A8A), cd: Color(hex: 0x146363), cl: Color(hex: 0xD8F0EE))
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
        WorldTheme(sc: Color(hex: 0x2F8A62), scD: Color(hex: 0x1D5C42), ink: Color(light: 0x1D5C42, dark: 0x8FD9B5),
                   bg: Color(light: 0xE4F1DA, dark: 0x1B2A21), path: Color(light: 0xFAF5E4, dark: 0x384538), sun: Color(light: 0xFFF1BF, dark: 0xD9C98A)),
        WorldTheme(sc: Color(hex: 0xD4672B), scD: Color(hex: 0xA14A2A), ink: Color(light: 0xA14A2A, dark: 0xF0A878),
                   bg: Color(light: 0xFBE7D9, dark: 0x2E2218), path: Color(light: 0xFFF8EF, dark: 0x45372B), sun: Color(light: 0xFFECCB, dark: 0xDCC08F)),
        WorldTheme(sc: Color(hex: 0x2C7B99), scD: Color(hex: 0x1C5A72), ink: Color(light: 0x1C5A72, dark: 0x8CCBE3),
                   bg: Color(light: 0xDBECF2, dark: 0x182830), path: Color(light: 0xF9F6EA, dark: 0x2F4048), sun: Color(light: 0xFFF6D0, dark: 0xE2D8A8)),
        WorldTheme(sc: Color(hex: 0xA5476F), scD: Color(hex: 0x78304F), ink: Color(light: 0x78304F, dark: 0xE2A2C0),
                   bg: Color(light: 0xF4E1E9, dark: 0x2D1D25), path: Color(light: 0xFDF6EE, dark: 0x44303A), sun: Color(light: 0xFFECCC, dark: 0xDCC4A8))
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
