import Foundation

// ============================================================================
// Stufen des Kontos: Gratis, Supervok, Maxvok (wie „Super“ und „Max“ bei Duolingo, aber eigene Vorteile).
// Reine Rechnung ohne Oberfläche und ohne StoreKit, damit sie sich unter Linux prüfen lässt.
//
// Vorteile (Spielwerte, frei gewählt; alle sind wirklich verdrahtet):
//   Herzen:          Gratis 5 mit Nachladen, Super und Max unbegrenzt
//   Winterschlaf:    Vorrat Gratis 2, Super 5, Max 9
//   Pilze je Lektion: Gratis ×1, Super ×2, Max ×3
//   Chat-XP am Tag:  Gratis 20, Super 40, Max 60
//   App-Symbole:     Super eins, Max eins (AppIconChoice)
//   Widgets:         Super und Max haben eine eigene Farbwelt und ein Abzeichen
//   Nur Max:         KI-Guthaben (Claude, ChatGPT, ElevenLabs über den Max-Server), Claude-Skill „Kursbauer“, Kurs-ZIP, Spracherkennung per Max
// ============================================================================

enum Plan: String, CaseIterable, Comparable, Identifiable {
    case free = "free"
    case superVok = "super"
    case maxVok = "max"

    var id: String { return rawValue }

    var rank: Int {
        switch self {
        case .free: return 0
        case .superVok: return 1
        case .maxVok: return 2
        }
    }

    static func < (a: Plan, b: Plan) -> Bool { return a.rank < b.rank }

    /// Name der Stufe, so wie er in der App steht.
    var title: String {
        switch self {
        case .free: return "Gratis"
        case .superVok: return "Supervok"
        case .maxVok: return "Maxvok"
        }
    }

    /// Kurzes Abzeichen (Großbuchstaben).
    var tag: String {
        switch self {
        case .free: return "GRATIS"
        case .superVok: return "SUPER"
        case .maxVok: return "MAX"
        }
    }

    // MARK: Vorteile

    var unlimitedHearts: Bool { return self != .free }

    var freezeCap: Int {
        switch self {
        case .free: return 2
        case .superVok: return 5
        case .maxVok: return 9
        }
    }

    var pilzFactor: Int {
        switch self {
        case .free: return 1
        case .superVok: return 2
        case .maxVok: return 3
        }
    }

    var chatXpCap: Int {
        switch self {
        case .free: return 20
        case .superVok: return 40
        case .maxVok: return 60
        }
    }

    /// Die Vorteile, die diese Stufe im Vergleich zur nächst niedrigeren **neu** bringt.
    var newBenefits: [PlanBenefit] {
        switch self {
        case .free: return []
        case .superVok:
            return [
                PlanBenefit(id: "hearts", icon: "heart", title: "Unbegrenzte Herzen", detail: "Fehler kosten nichts mehr. Lerne, bis du fertig bist."),
                PlanBenefit(id: "freeze", icon: "freeze", title: "Winterschlaf bis \(Plan.superVok.freezeCap)", detail: "Statt 2 darfst du 5 Schutztage für deine Serie sammeln."),
                PlanBenefit(id: "pilze", icon: "mushroom", title: "Doppelte Pilze", detail: "Jede Lektion bringt 2 Pilze, fehlerfrei 4."),
                PlanBenefit(id: "chat", icon: "talk", title: "Mehr Chat-XP", detail: "Bis zu \(Plan.superVok.chatXpCap) XP am Tag aus Gesprächen statt 20."),
                PlanBenefit(id: "icon", icon: "star", title: "Eigenes App-Symbol", detail: "Piks im Supervok-Licht auf deinem Home-Bildschirm."),
                PlanBenefit(id: "widget", icon: "sparkle", title: "Supervok-Widgets", detail: "Widgets in Super-Farben mit Abzeichen.")
            ]
        case .maxVok:
            return [
                PlanBenefit(id: "credit", icon: "boost", title: "KI-Guthaben inklusive", detail: "Claude, ChatGPT und ElevenLabs-Stimmen laufen über unser Guthaben. Kein eigener Schlüssel nötig."),
                PlanBenefit(id: "kursbauer", icon: "book", title: "Claude-Skill „Kursbauer“", detail: "Claude baut damit große Kurse mit Sprachdateien. Jede Aufgabe markiert ihre Wörter, damit deine Schwächen früher wiederkommen."),
                PlanBenefit(id: "zip", icon: "chest", title: "Ganze Kurse einlesen", detail: "Fertige Kurse mit Sprachdateien, Aufgaben und Figuren in einem Schritt einlesen und wieder ausgeben."),
                PlanBenefit(id: "speech", icon: "mic", title: "Sprechen mit besserer Erkennung", detail: "Sprech-Aufgaben prüft die Max-Spracherkennung, auch bei seltenen Sprachen."),
                PlanBenefit(id: "pilze", icon: "mushroom", title: "Dreifache Pilze", detail: "Jede Lektion bringt 3 Pilze, fehlerfrei 6."),
                PlanBenefit(id: "freeze", icon: "freeze", title: "Winterschlaf bis \(Plan.maxVok.freezeCap)", detail: "Neun Schutztage auf Vorrat, auch für lange Ferien."),
                PlanBenefit(id: "chat", icon: "talk", title: "Chat-XP bis \(Plan.maxVok.chatXpCap)", detail: "Reden, Rollenspiele und Fragen zählen am meisten."),
                PlanBenefit(id: "icon", icon: "crown", title: "Schwarzes Max-Symbol", detail: "Piks in 3D auf Schwarz als App-Symbol, nur für Maxvok."),
                PlanBenefit(id: "widget", icon: "sparkle", title: "Max-Widgets", detail: "Widgets mit Max-Rand und Abzeichen.")
            ]
        }
    }

    /// Alle Vorteile, die man mit dieser Stufe hat (für die Anzeige „Das hast du“).
    var allBenefits: [PlanBenefit] {
        switch self {
        case .free: return []
        case .superVok: return Plan.superVok.newBenefits
        case .maxVok: return Plan.superVok.newBenefits.filter { b in !Plan.maxVok.newBenefits.contains { $0.id == b.id } } + Plan.maxVok.newBenefits
        }
    }
}

struct PlanBenefit: Identifiable, Equatable {
    var id: String
    /// il-Symbol (ArtIcon.il)
    var icon: String
    var title: String
    var detail: String
}

/// Woher die aktuelle Stufe kommt.
enum PlanSource: Equatable {
    case none           // Gratis
    case trial(daysLeft: Int)
    case store          // gekauft (App Store)
    case gift(daysLeft: Int?)   // per Code freigeschaltet (nil = für immer)
}

// ============================================================================
// App-Symbole: Standard, Supervok, Maxvok und vier Flammen-Symbole, die man mit einer hohen Serie freischaltet.
// Der Name `assetName` ist der Name des Symbol-Satzes im Asset-Katalog (Build-Einstellung ALTERNATE_APPICON_NAMES).
// ============================================================================

enum AppIconChoice: String, CaseIterable, Identifiable {
    case standard, superVok, maxVok, glut, rotglut, magie, jahr

    var id: String { return rawValue }

    /// nil = das normale App-Symbol
    var assetName: String? {
        switch self {
        case .standard: return nil
        case .superVok: return "IconSuper"
        case .maxVok: return "IconMax"
        case .glut: return "IconStreak30"
        case .rotglut: return "IconStreak100"
        case .magie: return "IconStreak200"
        case .jahr: return "IconStreak365"
        }
    }

    /// Bild für die Vorschau in der App (Asset-Katalog, Ordner IconPreviews)
    var previewName: String {
        switch self {
        case .standard: return "prev-standard"
        case .superVok: return "prev-super"
        case .maxVok: return "prev-max"
        case .glut: return "prev-streak30"
        case .rotglut: return "prev-streak100"
        case .magie: return "prev-streak200"
        case .jahr: return "prev-streak365"
        }
    }

    var title: String {
        switch self {
        case .standard: return "Piks"
        case .superVok: return "Supervok"
        case .maxVok: return "Maxvok"
        case .glut: return "Glut"
        case .rotglut: return "Rotglut"
        case .magie: return "Zauberfeuer"
        case .jahr: return "Jahresfeuer"
        }
    }

    enum Unlock: Equatable {
        case always
        case plan(Plan)
        case streak(Int)
    }

    var unlock: Unlock {
        switch self {
        case .standard: return .always
        case .superVok: return .plan(.superVok)
        case .maxVok: return .plan(.maxVok)
        case .glut: return .streak(30)
        case .rotglut: return .streak(100)
        case .magie: return .streak(200)
        case .jahr: return .streak(365)
        }
    }

    /// Frei, wenn die Stufe reicht oder die beste Serie je so lang war.
    func isUnlocked(plan: Plan, bestStreak: Int, granted: Set<String> = [], all: Bool = false) -> Bool {
        if all || granted.contains(rawValue) { return true }
        switch unlock {
        case .always: return true
        case .plan(let p): return plan >= p
        case .streak(let n): return bestStreak >= n
        }
    }

    /// Warum es noch gesperrt ist (nil, wenn frei).
    func lockText(plan: Plan, bestStreak: Int, granted: Set<String> = [], all: Bool = false) -> String? {
        if isUnlocked(plan: plan, bestStreak: bestStreak, granted: granted, all: all) { return nil }
        switch unlock {
        case .always: return nil
        case .plan(let p): return "Mit \(p.title)"
        case .streak(let n):
            let left = max(1, n - bestStreak)
            return "\(n) Tage Serie · noch \(left)"
        }
    }

    /// Das Symbol, das gerade eingestellt ist (nil = Standard).
    static func from(assetName: String?) -> AppIconChoice {
        guard let n = assetName else { return .standard }
        return AppIconChoice.allCases.first { $0.assetName == n } ?? .standard
    }

    /// Das schönste freigeschaltete Flammen-Symbol (für den Hinweis „Neues Symbol!“).
    static func newestStreakUnlock(bestStreak: Int) -> AppIconChoice? {
        return [AppIconChoice.jahr, .magie, .rotglut, .glut].first { $0.isUnlocked(plan: .free, bestStreak: bestStreak) }
    }
}
