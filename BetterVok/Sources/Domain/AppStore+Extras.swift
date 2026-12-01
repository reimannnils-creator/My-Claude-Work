import Foundation

// ============================================================================
// v2.1: Gefühle der Serie, Winterschlaf (Serien-Schutz), Pilze (eigene Währung), Lichtstrahl (×1,5 XP auf Zeit).
// Alles rein rechnerisch auf dem gespeicherten Zustand (state.ex), damit es sich ohne Oberfläche prüfen lässt.
//
// Zahlen (Spielwerte, frei gewählt): Winterschlaf kostet 30 Pilze, höchstens 2 im Vorrat. Pilze gibt es für
// Lektionen (1, fehlerfrei 2) und aus Truhen (Chests.extras). Lichtstrahl: ×1,5 XP, höchstens 30 Minuten am Stück gespeichert.
// ============================================================================

/// Wie es der Serie gerade geht. Die Oberfläche leitet daraus Piks' Gesicht und den Text ab.
enum StreakMood: Equatable {
    case none            // noch nie gelernt
    case safe            // heute schon gelernt
    case atRisk          // gestern gelernt, heute noch nicht
    case sleeping        // gestern verpasst, Winterschlaf fängt es auf, wenn heute gelernt wird
    case lost(Int)       // gerissen; Zahl = die Serie, die es war
}

/// Ein Punkt in der Wochenreihe (Mo bis So).
struct WeekDot: Identifiable, Equatable {
    var id: Int
    var label: String
    var learned: Bool
    var frozen: Bool
    var today: Bool
    var future: Bool
}

extension AppStore {
    static let freezeCost = 30
    static let maxFreezes = 2
    static let boostFactor = 1.5
    static let boostCapSeconds = 30 * 60
    /// Laden: Lichtstrahl (15 Minuten ×1,5 XP) für Pilze.
    static let boostCost = 20
    static let boostShopMinutes = 15

    // MARK: Zahlen

    var pilze: Int { return state.ex.pilze }
    var freezes: Int { return state.ex.freezes }

    // MARK: Serie

    var streakMood: StreakMood {
        let t = now()
        let s = state.st
        let today = CalendarKeys.dayKey(0, now: t)
        let yesterday = CalendarKeys.dayKey(-1, now: t)
        let twoDaysAgo = CalendarKeys.dayKey(-2, now: t)
        if s.last.isEmpty || s.streak <= 0 { return .none }
        if s.last == today { return .safe }
        if s.last == yesterday { return .atRisk }
        if s.last == twoDaysAgo && state.ex.freezes > 0 { return .sleeping }
        return .lost(s.streak)
    }

    /// Minuten bis Mitternacht (Ortszeit).
    var minutesLeftToday: Int {
        let t = now()
        let c = CalendarKeys.cal
        let start = c.startOfDay(for: t)
        let end = c.date(byAdding: .day, value: 1, to: start) ?? t.addingTimeInterval(86_400)
        return max(0, Int(end.timeIntervalSince(t) / 60))
    }

    /// Mo bis So der laufenden Woche: gelernt, vom Winterschlaf gerettet, heute, noch kommend.
    func weekRow() -> [WeekDot] {
        let t = now()
        let keys = CalendarKeys.weekKeys(now: t)
        let today = CalendarKeys.dayKey(0, now: t)
        let labels = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
        var out: [WeekDot] = []
        for (i, k) in keys.enumerated() {
            let xp = state.ds[k]?.xp ?? 0
            out.append(WeekDot(id: i, label: labels[i], learned: xp > 0, frozen: state.ex.frozenDays.contains(k) && xp == 0,
                               today: k == today, future: k > today))
        }
        return out
    }

    /// Tage am Stück, an denen wirklich gelernt wurde (ohne Eis-Tag dazwischen), gezählt bis heute bzw. gestern,
    /// falls heute noch nichts gelernt ist. Ein vom Winterschlaf geretteter Tag (0 XP) beendet die Zählung.
    var cleanRun: Int {
        let t = now()
        var off = (state.ds[CalendarKeys.dayKey(0, now: t)]?.xp ?? 0) > 0 ? 0 : -1
        var n = 0
        let cap = streak
        while n < cap, (state.ds[CalendarKeys.dayKey(off, now: t)]?.xp ?? 0) > 0 {
            n += 1
            off -= 1
        }
        return min(n, streak)
    }

    /// Flammenfarbe für die aktuelle Serie (StreakFlame).
    var streakFlame: StreakFlame { return StreakFlame.of(streak: streak, run: cleanRun) }

    /// Hat der Winterschlaf gestern die Serie gerettet?
    var freezeSavedYesterday: Bool {
        return state.ex.frozenDays.contains(CalendarKeys.dayKey(-1, now: now()))
    }

    /// „Willkommen zurück“ einmal pro Tag, wenn die Serie gerissen ist.
    var shouldShowComeback: Bool {
        if case .lost(let n) = streakMood, n >= 2 {
            return state.ex.comebackDay != CalendarKeys.dayKey(0, now: now())
        }
        return false
    }

    func markComebackShown() {
        let k = CalendarKeys.dayKey(0, now: now())
        mutate { $0.ex.comebackDay = k }
    }

    /// Rettungsblatt von selbst: abends (höchstens 5 Stunden bis Mitternacht), Serie in Gefahr, kein Winterschlaf im Vorrat, einmal pro Tag.
    var shouldShowRescue: Bool {
        guard streakMood == .atRisk, state.ex.freezes == 0, state.st.streak >= 2 else { return false }
        if minutesLeftToday > 5 * 60 { return false }
        return state.ex.rescueDay != CalendarKeys.dayKey(0, now: now())
    }

    func markRescueShown() {
        let k = CalendarKeys.dayKey(0, now: now())
        mutate { $0.ex.rescueDay = k }
    }

    // MARK: Pilze und Winterschlaf

    func addPilze(_ n: Int) {
        guard n > 0 else { return }
        mutate { $0.ex.pilze += n }
    }

    var canBuyFreeze: Bool { return state.ex.freezes < AppStore.maxFreezes && state.ex.pilze >= AppStore.freezeCost }

    @discardableResult
    func buyFreeze() -> Bool {
        guard canBuyFreeze else { return false }
        mutate { s in
            s.ex.pilze -= AppStore.freezeCost
            s.ex.freezes += 1
        }
        return true
    }

    // MARK: Laden

    /// Lichtstrahl kaufen geht, wenn genug Pilze da sind und noch Platz bis zur 30-Minuten-Grenze ist.
    var canBuyBoost: Bool {
        return state.ex.pilze >= AppStore.boostCost && boostSecondsLeft <= AppStore.boostCapSeconds - AppStore.boostShopMinutes * 60
    }

    @discardableResult
    func buyBoost() -> Bool {
        guard canBuyBoost else { return false }
        mutate { $0.ex.pilze -= AppStore.boostCost }
        startBoost(minutes: AppStore.boostShopMinutes)
        return true
    }

    // MARK: Lichtstrahl (×1,5 XP auf Zeit)

    private var exNowMs: Double { return now().timeIntervalSince1970 * 1000 }

    var boostSecondsLeft: Int {
        let left = (state.ex.boostUntil - exNowMs) / 1000
        return left > 0 ? Int(left.rounded(.up)) : 0
    }

    var boostActive: Bool { return boostSecondsLeft > 0 }

    /// Verlängert den Lichtstrahl um `minutes`; insgesamt höchstens `boostCapSeconds` im Voraus.
    func startBoost(minutes: Int) {
        guard minutes > 0 else { return }
        let nowMs = exNowMs
        let base = max(nowMs, state.ex.boostUntil)
        let end = min(base + Double(minutes) * 60_000, nowMs + Double(AppStore.boostCapSeconds) * 1000)
        mutate { $0.ex.boostUntil = end }
    }

    /// XP mit Lichtstrahl und eingesetzter XP-Münze (beide multiplizieren sich). Merkt sich, was gewirkt hat
    /// (für den Ergebnis-Bildschirm). Die Münze wird dabei verbraucht.
    func boostedXP(_ xp: Int) -> Int {
        lastLessonBoosted = false
        lastLessonCoin = nil
        guard xp > 0 else { return xp }
        var f = 1.0
        if boostActive { f *= AppStore.boostFactor; lastLessonBoosted = true }
        if let c = armedCoin {
            f *= c.factor
            lastLessonCoin = c
            mutate { $0.ex.armedCoin = nil }
        }
        return Int((Double(xp) * f).rounded())
    }

    // MARK: XP-Münzen

    func coinCount(_ c: XPCoin) -> Int { return max(0, state.ex.coins[c.rawValue] ?? 0) }
    var coinTotal: Int { return XPCoin.allCases.reduce(0) { $0 + coinCount($1) } }
    var armedCoin: XPCoin? { return state.ex.armedCoin.flatMap { XPCoin(rawValue: $0) } }

    func grantCoin(_ c: XPCoin, count: Int = 1) {
        guard count > 0 else { return }
        mutate { $0.ex.coins[c.rawValue] = ($0.ex.coins[c.rawValue] ?? 0) + count }
    }

    /// Münze für die nächste Lektion einsetzen; eine schon eingesetzte geht zurück in den Vorrat.
    /// Dieselbe Münze nochmal antippen = zurücknehmen.
    func toggleCoin(_ c: XPCoin) {
        if armedCoin == c { disarmCoin(); return }
        guard coinCount(c) > 0 else { return }
        disarmCoin()
        mutate {
            $0.ex.coins[c.rawValue] = max(0, ($0.ex.coins[c.rawValue] ?? 0) - 1)
            $0.ex.armedCoin = c.rawValue
        }
    }

    func disarmCoin() {
        guard let c = armedCoin else { return }
        mutate {
            $0.ex.coins[c.rawValue] = ($0.ex.coins[c.rawValue] ?? 0) + 1
            $0.ex.armedCoin = nil
        }
    }

    /// Pilze und Lichtstrahl einer Truhe gutschreiben (die XP vergibt der Aufrufer).
    @discardableResult
    func grantChestExtras(_ r: ChestRarity) -> ChestExtras {
        let e = Chests.extras(r)
        addPilze(e.pilze)
        startBoost(minutes: e.boostMinutes)
        // XP-Münze mit der Chance der Seltenheit, Wert nach Gewicht
        lastGrantedCoin = nil
        if Int.random(in: 0..<100) < r.coinChance {
            let c = XPCoin.pick(roll: Int.random(in: 0..<100))
            grantCoin(c)
            lastGrantedCoin = c
        }
        return e
    }
}
