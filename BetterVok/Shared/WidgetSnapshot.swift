import Foundation
import Security

// ============================================================================
// Gemeinsame Daten zwischen App und Widgets (beide Ziele kompilieren diese Datei).
// Weitergabe über den gemeinsamen Schlüsselbund-Zugriffsbereich "<Team>.com.nilsreimann.bettervok.shared":
// dafür ist kein App-Group-Eintrag im Entwicklerportal nötig. Die App schreibt nach jedem Speichern, das Widget liest.
// ============================================================================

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

    static let empty = BVWidgetSnapshot()
    static let sample = BVWidgetSnapshot(hasData: true, name: "Mia", streak: 12, xpToday: 14, goal: 20, due: 9, level: 4, hearts: 5,
                                         today: "", lastLearned: "", written: Date())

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
