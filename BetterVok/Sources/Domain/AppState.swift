import Foundation

// ============================================================================
// Gespeicherter Zustand (Prototyp: S, Schlüssel "bettervok.v2"). Wird als JSON in
// Application Support/BetterVok/state.json abgelegt. Jede Struktur liest tolerant:
// fehlende oder kaputte Felder bekommen ihren Standardwert, nie ein Absturz.
// ============================================================================

extension KeyedDecodingContainer {
    /// Liest einen Wert; fehlt er oder hat er einen falschen Typ, kommt `fallback`.
    func tol<T: Decodable>(_ key: Key, _ fallback: T) -> T {
        if let v = try? decodeIfPresent(T.self, forKey: key) { return v }
        return fallback
    }
}

/// Tagesstatistik (Prototyp: S.ds[tag]). `cxp` = Chat-XP des Tages (Obergrenze 20).
struct DayStats: Codable, Equatable {
    var xp = 0
    var lessons = 0
    var games = 0
    var msgs = 0
    var perfect = 0
    var words = 0
    var units = 0
    var cxp = 0
    init() {}
    enum CodingKeys: String, CodingKey { case xp, lessons, games, msgs, perfect, words, units, cxp }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        xp = c.tol(.xp, 0); lessons = c.tol(.lessons, 0); games = c.tol(.games, 0); msgs = c.tol(.msgs, 0)
        perfect = c.tol(.perfect, 0); words = c.tol(.words, 0); units = c.tol(.units, 0); cxp = c.tol(.cxp, 0)
    }
}

/// Zähler (Prototyp: S.st). `hAt` = Zeitpunkt (ms seit 1970), an dem das nächste Herz zu laden beginnt.
struct StatsState: Codable, Equatable {
    var xp = 0
    var streak = 0
    var maxStreak = 0
    var last = ""
    var hearts = 5
    var hAt: Double = 0
    var lessons = 0
    var perfect = 0
    var msgs = 0
    var photos = 0
    var games = 0
    var promos = 0
    var claims = 0
    init() {}
    enum CodingKeys: String, CodingKey { case xp, streak, maxStreak, last, hearts, hAt, lessons, perfect, msgs, photos, games, promos, claims }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        xp = c.tol(.xp, 0); streak = c.tol(.streak, 0); maxStreak = c.tol(.maxStreak, 0); last = c.tol(.last, "")
        hearts = max(0, min(5, c.tol(.hearts, 5))); hAt = c.tol(.hAt, 0)
        lessons = c.tol(.lessons, 0); perfect = c.tol(.perfect, 0); msgs = c.tol(.msgs, 0); photos = c.tol(.photos, 0)
        games = c.tol(.games, 0); promos = c.tol(.promos, 0); claims = c.tol(.claims, 0)
    }
}

/// Neu in v2.1: Winterschlaf (Serien-Schutz), Pilze (eigene Währung), Lichtstrahl-Bonus und „schon gezeigt“-Marken.
/// Jedes Feld hat einen Standardwert, damit ältere state.json-Dateien ohne diese Felder weiter laden.
struct ExtraState: Codable, Equatable {
    var pilze = 0
    var freezes = 0                  // Winterschlaf-Vorrat
    var frozenDays: [String] = []    // Tage, die der Winterschlaf gerettet hat ("2026-11-27")
    var boostUntil: Double = 0       // Lichtstrahl endet (ms seit 1970); 0 = aus
    var comebackDay = ""             // Tag, an dem „Willkommen zurück“ kam
    var rescueDay = ""               // Tag, an dem das Rettungsblatt von selbst kam
    var wishes: [String]? = nil      // v3: allgemeine Lernwünsche aus dem Sprachmodus
    var voiceMemory: [String]? = nil // v3: was die KI sich im Sprachmodus über das Lernen merkt (kurze Sätze)
    var coins: [String: Int] = [:]   // v6: XP-Münzen im Vorrat (Schlüssel = XPCoin.rawValue)
    var armedCoin: String? = nil     // v6: für die nächste Lektion eingesetzte Münze
    var plan: String? = nil          // v7: zuletzt bekannte gekaufte Stufe aus dem App Store ("super", "max"); nil = Gratis
    var trialPlan: String? = nil     // v7: Stufe des Testzugangs
    var trialUntil: Double = 0       // v7: Ende des Testzugangs (ms seit 1970); 0 = keiner
    var trialsUsed: [String] = []    // v7: Stufen, deren Testzugang schon benutzt wurde
    var iconSeen: Int = 0            // v7: höchste Serie, für die „Neues App-Symbol“ schon gezeigt wurde
    var deviceID: String? = nil      // v8: zufällige Kennung dieses Geräts (ein Gerät ist ein Konto)
    var grantPlans: [String: Double] = [:]   // v8: per Code freigeschaltete Stufen ("super"/"max" → Ende in ms seit 1970; sehr großer Wert = für immer)
    var grantedIcons: [String] = []  // v8: per Code freigeschaltete App-Symbole (AppIconChoice.rawValue)
    var frameScope: String? = nil    // v8: welcher Rahmen gezeigt wird ("all", "month", "week"); nil = keiner
    var frames: [String: String] = [:]  // v8: zuletzt bekannte Rahmen je Rangliste (Scope → RankFrame)
    var adminPlan: String? = nil     // v8: Admin: Stufe auf diesem Gerät erzwingen ("free", "super", "max"); nil = aus
    var adminAllIcons = false        // v8: Admin: alle App-Symbole frei
    init() {}
    enum CodingKeys: String, CodingKey { case pilze, freezes, frozenDays, boostUntil, comebackDay, rescueDay, wishes, voiceMemory, coins, armedCoin
        case plan, trialPlan, trialUntil, trialsUsed, iconSeen
        case deviceID, grantPlans, grantedIcons, frameScope, frames, adminPlan, adminAllIcons }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        pilze = max(0, c.tol(.pilze, 0)); freezes = max(0, min(9, c.tol(.freezes, 0)))
        frozenDays = c.tol(.frozenDays, [])
        boostUntil = c.tol(.boostUntil, 0)
        comebackDay = c.tol(.comebackDay, ""); rescueDay = c.tol(.rescueDay, "")
        wishes = try? c.decodeIfPresent([String].self, forKey: .wishes)
        voiceMemory = try? c.decodeIfPresent([String].self, forKey: .voiceMemory)
        coins = (try? c.decodeIfPresent([String: Int].self, forKey: .coins)) ?? [:]
        armedCoin = try? c.decodeIfPresent(String.self, forKey: .armedCoin)
        plan = try? c.decodeIfPresent(String.self, forKey: .plan)
        trialPlan = try? c.decodeIfPresent(String.self, forKey: .trialPlan)
        trialUntil = c.tol(.trialUntil, 0)
        trialsUsed = c.tol(.trialsUsed, [])
        iconSeen = max(0, c.tol(.iconSeen, 0))
        deviceID = try? c.decodeIfPresent(String.self, forKey: .deviceID)
        grantPlans = c.tol(.grantPlans, [:])
        grantedIcons = c.tol(.grantedIcons, [])
        frameScope = try? c.decodeIfPresent(String.self, forKey: .frameScope)
        frames = c.tol(.frames, [:])
        adminPlan = try? c.decodeIfPresent(String.self, forKey: .adminPlan)
        adminAllIcons = c.tol(.adminAllIcons, false)
    }
}

/// Profil mit lauter optionalen Feldern, damit ältere Dateien ohne neue Felder weiter laden.
struct StoredProfile: Codable, Equatable {
    var firstName: String?
    var lastName: String?
    var age: Int?
    var level: String?
    var subjects: [String]?
    var goal: Int?
    var tone: String?
    var sound: Bool?
    var speak: Bool?
    var reminderHour: Int?
    var chosenMemory: String?
    var companion: String?
    var speechRate: Double?
    var autoSpeakNewWords: Bool?
    var hapticsOn: Bool?
    var focusMinutes: Int?

    init() {}

    init(_ p: Profile) {
        firstName = p.firstName; lastName = p.lastName; age = p.age; level = p.level; subjects = p.subjects
        goal = p.goal; tone = p.tone; sound = p.sound; speak = p.speak; reminderHour = p.reminderHour
        chosenMemory = p.chosenMemory?.rawValue; companion = p.companion.rawValue; speechRate = p.speechRate
        autoSpeakNewWords = p.autoSpeakNewWords; hapticsOn = p.hapticsOn; focusMinutes = p.focusMinutes
    }

    var profile: Profile {
        var p = Profile()
        if let v = firstName { p.firstName = v }
        if let v = lastName { p.lastName = v }
        if let v = age { p.age = v }
        if let v = level { p.level = v }
        if let v = subjects { p.subjects = v }
        if let v = goal, v > 0 { p.goal = v }
        if let v = tone, !v.isEmpty { p.tone = v }
        if let v = sound { p.sound = v }
        if let v = speak { p.speak = v }
        p.reminderHour = reminderHour
        if let v = chosenMemory, let k = EngineKind(rawValue: v) { p.chosenMemory = k }
        if let v = companion, let k = CharacterKind(rawValue: v) { p.companion = k }
        if let v = speechRate { p.speechRate = max(0.5, min(1.2, v)) }
        if let v = autoSpeakNewWords { p.autoSpeakNewWords = v }
        if let v = hapticsOn { p.hapticsOn = v }
        if let v = focusMinutes, v > 0 { p.focusMinutes = v }
        return p
    }
}

private struct Lossy<T: Decodable>: Decodable {
    let value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}

/// Der ganze gespeicherte Zustand.
struct AppState: Codable {
    static let currentVersion = 2

    var v = AppState.currentVersion
    var ob = false
    var profile = StoredProfile(Profile())
    var st = StatsState()
    var courses: [Course] = []
    var cur = ""
    var prog: [String: Int] = [:]          // Einheit → erledigte Knoten
    var weakMap: [String: Int] = [:]       // Karte → Fehlerpunkte (JSON-Schlüssel "weak")
    var badges: [String] = []
    var ds: [String: DayStats] = [:]       // Tag → Statistik
    var claimed: [String: Bool] = [:]      // "scope:id:periode" → abgeholt
    var best: [String: Int] = [:]          // Spiel → Rekord
    var chests: [String: Bool] = [:]       // Einheit → Truhe geöffnet
    var lg = LeagueState()
    var srs: [String: SRSEntry] = [:]      // Karte → Spaced-Repetition-Eintrag
    var ex = ExtraState()                  // v2.1: Winterschlaf, Pilze, Lichtstrahl

    init() {}

    enum CodingKeys: String, CodingKey { case v, ob, profile, st, courses, cur, prog, badges, ds, claimed, best, chests, lg, srs, ex
        case weakMap = "weak" }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        v = AppState.currentVersion
        ob = c.tol(.ob, false)
        profile = c.tol(.profile, StoredProfile(Profile()))
        st = c.tol(.st, StatsState())
        let lossy: [Lossy<Course>] = c.tol(.courses, [])
        courses = lossy.compactMap { $0.value }
        cur = c.tol(.cur, "")
        prog = c.tol(.prog, [:])
        weakMap = c.tol(.weakMap, [:])
        badges = c.tol(.badges, [])
        ds = c.tol(.ds, [:])
        claimed = c.tol(.claimed, [:])
        best = c.tol(.best, [:])
        chests = c.tol(.chests, [:])
        lg = c.tol(.lg, LeagueState())
        ex = c.tol(.ex, ExtraState())
        let lossySRS: [String: Lossy<SRSEntry>] = c.tol(.srs, [:])
        var s: [String: SRSEntry] = [:]
        for (k, e) in lossySRS { if let x = e.value { s[k] = x } }
        srs = s
    }
}

// MARK: Datei

/// Lesen und Schreiben von state.json (Application Support/BetterVok).
enum StateFile {
    static var directory: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory())
        return base.appendingPathComponent("BetterVok", isDirectory: true)
    }
    static var url: URL { return directory.appendingPathComponent("state.json") }

    static func makeEncoder() -> JSONEncoder {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        return e
    }
    static func makeDecoder() -> JSONDecoder {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return d
    }

    /// Lädt den Zustand. Eine kaputte Datei wird zur Seite gelegt (state.kaputt-<zeit>.json) und es beginnt ein frischer Stand.
    static func load() -> AppState {
        let fm = FileManager.default
        guard fm.fileExists(atPath: url.path), let data = try? Data(contentsOf: url) else { return AppState() }
        if let s = try? makeDecoder().decode(AppState.self, from: data) { return s }
        let stamp = Int(Date().timeIntervalSince1970)
        let backup = directory.appendingPathComponent("state.kaputt-\(stamp).json")
        try? fm.moveItem(at: url, to: backup)
        return AppState()
    }

    static func write(_ data: Data) {
        let fm = FileManager.default
        try? fm.createDirectory(at: directory, withIntermediateDirectories: true)
        try? data.write(to: url, options: [.atomic])
    }

    static func encode(_ s: AppState) -> Data? {
        return try? makeEncoder().encode(s)
    }

    static func delete() {
        try? FileManager.default.removeItem(at: url)
    }
}
