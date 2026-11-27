import Foundation

// ============================================================================
// Simulierte Liga (Port von core.js: hash, rng, leagueBots, botXp, standings, boardRows, ensureLeague).
// Die Zahlen sind mit dem Prototyp identisch: FNV-1a (32 Bit) + mulberry32, gleiche Reihenfolge der Zufallsaufrufe.
// Alles hier ist SIMULIERT: 29 erfundene Spielfiguren je Woche, deterministisch aus Woche und Stufe.
// ============================================================================

struct LeagueBot: Equatable {
    var name: String
    var c: Int            // Farbindex (im Prototyp ungenutzt, bleibt für Gleichheit der Zufallsfolge)
    var av: Int           // Avatar 0...9
    var daily: [Int]      // XP je Wochentag (Mo ... So)
}

/// Gespeicherter Ligastand (Prototyp: S.lg).
struct LeagueState: Codable, Equatable {
    var tier: Int = 0
    var week: String = ""
    var xp: Int = 0
    var result: StoredLeagueResult? = nil

    init() {}
    init(tier: Int, week: String, xp: Int, result: StoredLeagueResult?) {
        self.tier = tier; self.week = week; self.xp = xp; self.result = result
    }
    enum CodingKeys: String, CodingKey { case tier, week, xp, result }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        tier = c.tol(.tier, 0)
        week = c.tol(.week, "")
        xp = c.tol(.xp, 0)
        result = (try? c.decodeIfPresent(StoredLeagueResult.self, forKey: .result)) ?? nil
    }
}

struct StoredLeagueResult: Codable, Equatable {
    var from: Int = 0
    var to: Int = 0
    var rank: Int = 0
    var xp: Int = 0
    init() {}
    init(from: Int, to: Int, rank: Int, xp: Int) { self.from = from; self.to = to; self.rank = rank; self.xp = xp }
    enum CodingKeys: String, CodingKey { case from, to, rank, xp }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        from = c.tol(.from, 0); to = c.tol(.to, 0); rank = c.tol(.rank, 0); xp = c.tol(.xp, 0)
    }
    var asResult: LeagueResult { return LeagueResult(from: from, to: to, rank: rank, xp: xp) }
}

enum LeagueEngine {

    // MARK: hash und rng (bitgenau wie core.js)

    /// FNV-1a über die UTF-16-Einheiten (wie charCodeAt), 32 Bit.
    static func hash(_ s: String) -> UInt32 {
        var h: UInt32 = 2166136261
        for u in s.utf16 {
            h ^= UInt32(u)
            h = h &* 16777619
        }
        return h
    }

    /// mulberry32.
    struct Rng {
        private var a: UInt32
        init(seed: UInt32) { a = seed }
        mutating func next() -> Double {
            a = a &+ 0x6D2B79F5
            var t: UInt32 = a
            t = (t ^ (t >> 15)) &* (t | 1)
            t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
            return Double(t ^ (t >> 14)) / 4294967296.0
        }
    }

    static func rng(_ seed: UInt32) -> Rng { return Rng(seed: seed) }

    /// Fisher-Yates wie im Prototyp (von hinten, j = floor(r() * (i + 1))).
    static func shuffled(_ names: [String], using r: inout Rng) -> [String] {
        var a = names
        var i = a.count - 1
        while i > 0 {
            let j = Int((r.next() * Double(i + 1)).rounded(.down))
            a.swapAt(i, j)
            i -= 1
        }
        return a
    }

    // MARK: Spielfiguren

    static func leagueBots(tier: Int, week: String, botNames: [String]) -> [LeagueBot] {
        var r = rng(hash("bv|\(week)|\(tier)"))
        let names = shuffled(botNames, using: &r)
        let base = Double(16 + tier * 8)
        var out: [LeagueBot] = []
        for name in names.prefix(29) {
            let pf = 0.3 + r.next() * 1.6
            let c = Int((r.next() * 5).rounded(.down))
            var daily: [Int] = []
            for _ in 0..<7 {
                if r.next() < 0.12 {
                    daily.append(0)
                } else {
                    let v = base * pf * (0.5 + r.next())
                    daily.append(Int(v.rounded()))
                }
            }
            out.append(LeagueBot(name: name, c: c, av: Int(hash(name) % 10), daily: daily))
        }
        return out
    }

    /// XP einer Spielfigur zum Wochenbruchteil `f` (0 ... 7).
    static func botXp(_ b: LeagueBot, _ f: Double) -> Int {
        var sum = 0.0
        for (i, d) in b.daily.enumerated() {
            sum += Double(d) * max(0.0, min(1.0, f - Double(i)))
        }
        return Int(sum.rounded())
    }

    // MARK: Ranglisten

    /// Sortierung wie im Prototyp: XP absteigend, bei Gleichstand zuerst "du", dann Name (de).
    private static func sortRows(_ rows: [LeagueRow]) -> [LeagueRow] {
        let de = Locale(identifier: "de")
        return rows.sorted { (a: LeagueRow, b: LeagueRow) -> Bool in
            if a.xp != b.xp { return a.xp > b.xp }
            if a.me != b.me { return a.me }
            return a.name.compare(b.name, options: [], range: nil, locale: de) == .orderedAscending
        }
    }

    static func standings(tier: Int, week: String, f: Double, myXp: Int, myName: String, botNames: [String]) -> [LeagueRow] {
        var rows: [LeagueRow] = leagueBots(tier: tier, week: week, botNames: botNames).map { b in
            LeagueRow(id: b.name, name: b.name, avatar: b.av, xp: botXp(b, f), me: false)
        }
        rows.append(LeagueRow(id: "me", name: myName.isEmpty ? "Du" : myName, avatar: 10, xp: myXp, me: true))
        return sortRows(rows)
    }

    /// Serie- und Gesamt-XP-Rangliste (simuliert, feste erfundene Werte je Name).
    /// Der Prototyp nennt die dritte Liste "gesamt"; der Startwert des Zufallsgenerators hängt daran.
    static func boardRows(kind: BoardKind, myStreak: Int, myXp: Int, myName: String, botNames: [String]) -> [LeagueRow] {
        let isSerie = (kind == .serie)
        let seedName = isSerie ? "serie" : "gesamt"
        var r = rng(hash("bv|board|" + seedName))
        let names = shuffled(botNames, using: &r)
        var rows: [LeagueRow] = []
        for name in names.prefix(29) {
            let v = r.next()
            let xp: Int
            if isSerie {
                xp = 2 + Int((pow(v, 1.8) * 118).rounded(.down))
            } else {
                xp = 150 + Int((pow(v, 1.6) * 6500).rounded(.down))
            }
            rows.append(LeagueRow(id: name, name: name, avatar: Int(hash(name) % 10), xp: xp, me: false))
        }
        rows.append(LeagueRow(id: "me", name: myName.isEmpty ? "Du" : myName, avatar: 10, xp: isSerie ? myStreak : myXp, me: true))
        return sortRows(rows)
    }

    // MARK: Wochenwechsel (Prototyp: ensureLeague)

    /// Berechnet den Ligastand nach einem möglichen Wochenwechsel, ohne etwas zu verändern.
    /// Liefert (neuer Stand, ob aufgestiegen wurde). Gleicher Stand, wenn die Woche noch läuft.
    static func rolled(_ lg: LeagueState, weekKey: String, tierCount: Int, myName: String, botNames: [String]) -> (state: LeagueState, promoted: Bool) {
        if lg.week == weekKey { return (lg, false) }
        if !lg.week.isEmpty {
            let rows = standings(tier: lg.tier, week: lg.week, f: 7, myXp: lg.xp, myName: myName, botNames: botNames)
            let rank = (rows.firstIndex(where: { $0.me }) ?? rows.count - 1) + 1
            var to = lg.tier
            if lg.xp > 0 && rank <= 10 && to < tierCount - 1 {
                to += 1
            } else if (lg.xp == 0 || rank >= 26) && to > 0 {
                to -= 1
            }
            let res = StoredLeagueResult(from: lg.tier, to: to, rank: rank, xp: lg.xp)
            return (LeagueState(tier: to, week: weekKey, xp: 0, result: res), to > lg.tier)
        }
        return (LeagueState(tier: 0, week: weekKey, xp: 0, result: nil), false)
    }
}
