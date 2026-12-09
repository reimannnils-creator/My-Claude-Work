import Foundation
import Security

// ============================================================================
// Gemeinsame Daten zwischen App und Widgets (beide Ziele kompilieren diese Datei).
// Weitergabe über den gemeinsamen Schlüsselbund-Zugriffsbereich "<Team>.com.nilsreimann.bettervok.shared":
// dafür ist kein App-Group-Eintrag im Entwicklerportal nötig. Die App schreibt nach jedem Speichern, das Widget liest.
// ============================================================================

/// Ein Wort für das Tabellen-Widget: Wort, Bedeutung und wie sicher es sitzt (0 = schwach … 3 = sitzt).
struct BVWidgetWord: Codable, Equatable, Identifiable {
    var a: String
    var b: String
    var s: Int
    var id: String { return a + "|" + b }
}

struct BVWidgetSnapshot: Codable, Equatable {
    var hasData = false
    var name = ""
    var streak = 0
    var xpToday = 0
    var goal = 20
    var due = 0
    var level = 1
    var hearts = 5
    /// Ortszeit-Tage "yyyy-MM-dd": heute (beim Schreiben) und der letzte Lerntag
    var today = ""
    var lastLearned = ""
    var written = Date(timeIntervalSince1970: 0)
    // v7 (Supervok/Maxvok, schönere Widgets). Alte Spielstände ohne diese Felder bleiben lesbar (siehe init(from:)).
    /// "free", "super" oder "max"
    var plan = "free"
    /// Lernbegleiter (piks, flitz, baer, fuchs, nuss, bruno, otti, rocco, tilda, hoppel)
    var companion = "piks"
    var pilze = 0
    /// Flammenfarbe der Serie: orange, red, magic
    var flame = "orange"
    /// Tage ("yyyy-MM-dd") der letzten zwei Wochen, an denen gelernt wurde, und Tage, die der Winterschlaf gerettet hat
    var learnedDays: [String] = []
    var frozenDays: [String] = []
    var freezes = 0
    /// Bis zu 8 Wörter für das Tabellen-Widget: erst die schwachen, dann die fälligen
    var words: [BVWidgetWord] = []

    enum CodingKeys: String, CodingKey {
        case hasData, name, streak, xpToday, goal, due, level, hearts, today, lastLearned, written
        case plan, companion, pilze, flame, learnedDays, frozenDays, freezes, words
    }

    static let empty = BVWidgetSnapshot()
    static let sample: BVWidgetSnapshot = {
        var s = BVWidgetSnapshot(hasData: true, name: "Mia", streak: 12, xpToday: 14, goal: 20, due: 9, level: 4, hearts: 5,
                                 today: "", lastLearned: "", written: Date())
        // Vorschau: Wochenreihe mit den letzten Tagen gelernt
        let now = Date()
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone.current
        s.today = BVWidgetSnapshot.key(now)
        s.lastLearned = BVWidgetSnapshot.key(now)
        s.learnedDays = (0..<5).compactMap { c.date(byAdding: .day, value: -$0, to: now) }.map { BVWidgetSnapshot.key($0) }
        s.companion = "piks"
        s.pilze = 42
        s.words = [
            BVWidgetWord(a: "descendere", b: "hinabsteigen", s: 0), BVWidgetWord(a: "genus", b: "Art, Geschlecht", s: 1),
            BVWidgetWord(a: "bellum", b: "Krieg", s: 1), BVWidgetWord(a: "puella", b: "Mädchen", s: 2),
            BVWidgetWord(a: "via", b: "Weg, Straße", s: 2), BVWidgetWord(a: "rex", b: "König", s: 3)
        ]
        return s
    }()

    static func key(_ d: Date) -> String {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone.current
        let p = c.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", p.year ?? 1970, p.month ?? 1, p.day ?? 1)
    }

    private static func date(_ key: String) -> Date? {
        let p = key.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone.current
        return c.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }

    /// Tage zwischen dem letzten Lerntag und `d` (0 = heute gelernt, 1 = gestern, nil = nie)
    func daysSinceLearned(_ d: Date) -> Int? {
        guard let last = BVWidgetSnapshot.date(lastLearned) else { return nil }
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone.current
        return c.dateComponents([.day], from: last, to: c.startOfDay(for: d)).day
    }

    /// Serie zum Zeitpunkt `d`: reißt ab, wenn länger als gestern nichts gelernt wurde.
    func streak(on d: Date) -> Int {
        guard hasData, let n = daysSinceLearned(d) else { return hasData ? streak : 0 }
        return n <= 1 ? streak : 0
    }

    /// XP von heute zum Zeitpunkt `d` (nach Mitternacht wieder 0)
    func xp(on d: Date) -> Int {
        BVWidgetSnapshot.key(d) == today ? xpToday : 0
    }

    func learnedToday(_ d: Date) -> Bool { xp(on: d) > 0 }

    var goalClamped: Int { max(1, goal) }

    // MARK: Stufe, Flamme, Woche (v7)

    var isSuper: Bool { return plan == "super" }
    var isMax: Bool { return plan == "max" }
    var unlimitedHearts: Bool { return plan == "super" || plan == "max" }

    /// Bildname der Flamme (Widgets/Assets.xcassets): grau, solange heute noch nicht gelernt wurde; Eis nach einem Winterschlaf-Tag.
    func flameImage(on d: Date) -> String {
        let n = streak(on: d)
        if n <= 0 { return "w-flame-off" }
        if !learnedToday(d) {
            var c = Calendar(identifier: .gregorian)
            c.timeZone = TimeZone.current
            if let y = c.date(byAdding: .day, value: -1, to: d), frozenDays.contains(BVWidgetSnapshot.key(y)) { return "w-flame-frost" }
            return "w-flame-off"
        }
        switch flame {
        case "red": return "w-flame-red"
        case "magic": return "w-flame-magic"
        default: return "w-flame-orange"
        }
    }

    /// Stimmung des Begleiters: Ziel geschafft = jubelt, gelernt oder Serie läuft = froh, sonst traurig.
    func companionMood(on d: Date) -> String {
        if xp(on: d) >= goalClamped { return "cheer" }
        if learnedToday(d) || streak(on: d) > 0 { return "happy" }
        return "sad"
    }

    /// Bildname des Begleiters in einer Stimmung (happy, cheer, sad); unbekannte Begleiter fallen auf Piks zurück.
    func companionImage(mood: String) -> String {
        let known = ["piks", "flitz", "baer", "fuchs", "nuss", "bruno", "otti", "rocco", "tilda", "hoppel"]
        let kind = known.contains(companion) ? companion : "piks"
        return "w-\(kind)-\(mood)"
    }

    /// Bildname des Begleiters passend zum Tag (siehe companionMood).
    func companionImage(on d: Date) -> String {
        return companionImage(mood: companionMood(on: d))
    }

    enum DayState: Int { case missed, learned, frozen, open, future }

    struct Day: Identifiable, Equatable {
        var id: Int
        var label: String
        var state: DayState
        var isToday: Bool
    }

    /// Mo bis So der Woche von `d`: gelernt, vom Winterschlaf gerettet, heute noch offen, kommend, verpasst.
    func week(on d: Date) -> [Day] {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone.current
        c.firstWeekday = 2
        let start = c.startOfDay(for: d)
        let wd = c.component(.weekday, from: start)          // 1 = Sonntag ... 7 = Samstag
        let sinceMonday = (wd + 5) % 7                       // Mo = 0 ... So = 6
        let monday = c.date(byAdding: .day, value: -sinceMonday, to: start) ?? start
        let todayKey = BVWidgetSnapshot.key(d)
        let labels = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
        var out: [Day] = []
        for i in 0..<7 {
            let day = c.date(byAdding: .day, value: i, to: monday) ?? monday
            let k = BVWidgetSnapshot.key(day)
            var st: DayState
            if k == todayKey {
                st = learnedToday(d) || learnedDays.contains(k) ? .learned : .open
            } else if k > todayKey {
                st = .future
            } else if learnedDays.contains(k) {
                st = .learned
            } else if frozenDays.contains(k) {
                st = .frozen
            } else {
                st = .missed
            }
            out.append(Day(id: i, label: labels[i], state: st, isToday: k == todayKey))
        }
        return out
    }
}

extension BVWidgetSnapshot {
    /// Alte Snapshots (vor Version 2.2) kennen die neuen Felder nicht; sie sollen trotzdem lesbar bleiben.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.init()
        hasData = (try? c.decode(Bool.self, forKey: .hasData)) ?? false
        name = (try? c.decode(String.self, forKey: .name)) ?? ""
        streak = (try? c.decode(Int.self, forKey: .streak)) ?? 0
        xpToday = (try? c.decode(Int.self, forKey: .xpToday)) ?? 0
        goal = (try? c.decode(Int.self, forKey: .goal)) ?? 20
        due = (try? c.decode(Int.self, forKey: .due)) ?? 0
        level = (try? c.decode(Int.self, forKey: .level)) ?? 1
        hearts = (try? c.decode(Int.self, forKey: .hearts)) ?? 5
        today = (try? c.decode(String.self, forKey: .today)) ?? ""
        lastLearned = (try? c.decode(String.self, forKey: .lastLearned)) ?? ""
        written = (try? c.decode(Date.self, forKey: .written)) ?? Date(timeIntervalSince1970: 0)
        plan = (try? c.decode(String.self, forKey: .plan)) ?? "free"
        companion = (try? c.decode(String.self, forKey: .companion)) ?? "piks"
        pilze = (try? c.decode(Int.self, forKey: .pilze)) ?? 0
        flame = (try? c.decode(String.self, forKey: .flame)) ?? "orange"
        learnedDays = (try? c.decode([String].self, forKey: .learnedDays)) ?? []
        frozenDays = (try? c.decode([String].self, forKey: .frozenDays)) ?? []
        freezes = (try? c.decode(Int.self, forKey: .freezes)) ?? 0
        words = (try? c.decode([BVWidgetWord].self, forKey: .words)) ?? []
    }
}

enum BVWidgetStore {
    private static let service = "com.nilsreimann.bettervok.widget"
    private static let account = "snapshot"
    private static let sharedSuffix = "com.nilsreimann.bettervok.shared"

    /// Team-Kennung: aus der Standard-Zugriffsgruppe dieses Prozesses ("TEAM.com.…") gelesen.
    private static func teamPrefix() -> String? {
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.nilsreimann.bettervok.prefix",
            kSecAttrAccount as String: "prefix"
        ]
        var q = base
        q[kSecReturnAttributes as String] = true
        var result: CFTypeRef?
        var status = SecItemCopyMatching(q as CFDictionary, &result)
        if status == errSecItemNotFound {
            var add = base
            add[kSecValueData as String] = Data([0])
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            add[kSecReturnAttributes as String] = true
            status = SecItemAdd(add as CFDictionary, &result)
        }
        guard status == errSecSuccess, let dict = result as? [String: Any],
              let group = dict[kSecAttrAccessGroup as String] as? String,
              let team = group.split(separator: ".").first else { return nil }
        return String(team)
    }

    private static func accessGroup() -> String? {
        guard let t = teamPrefix() else { return nil }
        return t + "." + sharedSuffix
    }

    static func write(_ snap: BVWidgetSnapshot) {
        guard let group = accessGroup(), let data = try? JSONEncoder().encode(snap) else { return }
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrAccessGroup as String: group
        ]
        let status = SecItemUpdate(base as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecItemNotFound {
            var add = base
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            SecItemAdd(add as CFDictionary, nil)
        }
    }

    static func read() -> BVWidgetSnapshot? {
        guard let group = accessGroup() else { return nil }
        let q: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrAccessGroup as String: group,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(BVWidgetSnapshot.self, from: data)
    }
}
