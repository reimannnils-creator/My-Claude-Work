import SwiftUI
import UIKit

// ============================================================================
// Theme „Waldlicht“: Farben, Schriften, Radien und Schatten, gemessen aus app.css / glanz.css des HTML-Prototyps.
// Schriften: Fredoka und Nunito sind NICHT eingebettet (Lizenz erlaubt es, die Dateien liegen aber nicht im Bundle).
// Stattdessen: .system(design: .rounded) mit den gleichen Gewichten (Nunito 700/800 → .bold/.heavy, Fredoka 700 → .bold).
// Kein Schwarz als Umriss; Texte sind „eel/ink“ (warmes Dunkelbraun).
// ============================================================================

extension Color {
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

enum Theme {
    // Neutrale Töne
    static let snow = Color(hex: 0xFFFFFF)
    static let paper = Color(hex: 0xF8F5EC)
    static let polar = Color(hex: 0xF2EEE1)
    static let swan = Color(hex: 0xE6E0CF)
    static let hare = Color(hex: 0xA59E88)
    static let wolf = Color(hex: 0x686350)
    static let eel = Color(hex: 0x3A3728)
    static let ink = Color(hex: 0x2E2A1C)
    static let barTrack = Color(hex: 0xE9E3D1)

    // Grün
    static let green = Color(hex: 0x23795F)
    static let greenD = Color(hex: 0x185A47)
    static let greenB = Color(hex: 0x3FA583)
    static let greenH = Color(hex: 0x79D1AE)
    static let greenL = Color(hex: 0xDCF1E6)
    static let greenInk = Color(hex: 0x185A47)

    // Blau
    static let blue = Color(hex: 0x2C7B99)
    static let blueD = Color(hex: 0x1F5F78)
    static let blueB = Color(hex: 0x7FC4DA)
    static let blueL = Color(hex: 0xDCEDF3)
    static let blueT = Color(hex: 0x3A9BBD)
    static let blueInk = Color(hex: 0x1F5F78)

    // Rot
    static let red = Color(hex: 0xC1403A)
    static let redD = Color(hex: 0x962F2A)
    static let redL = Color(hex: 0xFBE4E0)
    static let redInk = Color(hex: 0xA2322D)
    static let heart = Color(hex: 0xE0534B)

    // Orange
    static let orange = Color(hex: 0xB9541A)
    static let orangeD = Color(hex: 0x8F3F12)
    static let flame = Color(hex: 0xF0842B)
    static let orangeInk = Color(hex: 0x984515)
    static let orangeL = Color(hex: 0xFDEBD8)

    // Gold
    static let gold = Color(hex: 0xEFAE22)
    static let goldD = Color(hex: 0xC78A0C)
    static let goldInk = Color(hex: 0x76510A)
    static let goldL = Color(hex: 0xFDF1CD)
    static let honeyL = Color(hex: 0xFFF1C9)

    // Lila
    static let purple = Color(hex: 0x7A5CAB)
    static let purpleD = Color(hex: 0x5F478C)
    static let purpleB = Color(hex: 0xB49BD8)
    static let purpleL = Color(hex: 0xECE6F7)
    static let purpleInk = Color(hex: 0x5F478C)

    // Holz (Memory-Karten)
    static let wood = Color(hex: 0xF4D9A0)
    static let woodD = Color(hex: 0xC28A4F)
    static let woodInk = Color(hex: 0x6B4A1C)

    // Schatten-Grundfarbe (warmes Braun statt Schwarz)
    static let shadowBase = Color(red: 70.0 / 255, green: 55.0 / 255, blue: 20.0 / 255)

    // Radien
    static let rS: CGFloat = 14
    static let rM: CGFloat = 20
    static let rL: CGFloat = 28

    // Spaltenbreite (iPhone voll, iPad zentriert)
    static let column: CGFloat = 640
    static let columnWide: CGFloat = 680
    static let tabHeight: CGFloat = 72
}

// MARK: - Schrift

struct BVFontModifier: ViewModifier {
    @ScaledMetric private var scaled: CGFloat
    private let weight: Font.Weight

    init(size: CGFloat, weight: Font.Weight, relativeTo: Font.TextStyle) {
        _scaled = ScaledMetric(wrappedValue: size, relativeTo: relativeTo)
        self.weight = weight
    }

    func body(content: Content) -> some View {
        content.font(.system(size: scaled, weight: weight, design: .rounded))
    }
}

extension View {
    /// Schrift im Prototyp-Stil (Nunito → SF Rounded), skaliert mit Dynamic Type.
    /// Gewichte: .bold = 700 (Fließtext), .heavy = 800 (Knöpfe, Titel).
    func bvFont(_ size: CGFloat, _ weight: Font.Weight = .heavy, relativeTo: Font.TextStyle = .body) -> some View {
        modifier(BVFontModifier(size: size, weight: weight, relativeTo: relativeTo))
    }

    /// Fredoka-Ersatz für Überschriften und große Zahlen (700).
    func bvDisplay(_ size: CGFloat, relativeTo: Font.TextStyle = .title) -> some View {
        modifier(BVFontModifier(size: size, weight: .bold, relativeTo: relativeTo))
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

/// Farbwelt einer Lernpfad-Landschaft (.th-0 … .th-3).
struct WorldTheme {
    let sc: Color
    let scD: Color
    let bg: Color
    let path: Color
    let sun: Color

    static let all: [WorldTheme] = [
        WorldTheme(sc: Color(hex: 0x2F8A62), scD: Color(hex: 0x1D5C42), bg: Color(hex: 0xE4F1DA), path: Color(hex: 0xFAF5E4), sun: Color(hex: 0xFFF1BF)),
        WorldTheme(sc: Color(hex: 0xD4672B), scD: Color(hex: 0xA14A2A), bg: Color(hex: 0xFBE7D9), path: Color(hex: 0xFFF8EF), sun: Color(hex: 0xFFECCB)),
        WorldTheme(sc: Color(hex: 0x2C7B99), scD: Color(hex: 0x1C5A72), bg: Color(hex: 0xDBECF2), path: Color(hex: 0xF9F6EA), sun: Color(hex: 0xFFF6D0)),
        WorldTheme(sc: Color(hex: 0xA5476F), scD: Color(hex: 0x78304F), bg: Color(hex: 0xF4E1E9), path: Color(hex: 0xFDF6EE), sun: Color(hex: 0xFFECCC))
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
