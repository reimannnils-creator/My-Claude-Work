import Foundation

// ============================================================================
// Aufgaben (Quests) aus der Tagesstatistik abgeleitet. Port von QUESTS/questList/claimQuest in core.js,
// Texte, Ziele und Belohnungen 1:1.
// ============================================================================

/// Fortschritts-Änderung einer Aufgabe während einer Lektion (Prototyp: questDelta).
struct QuestProgressDelta: Identifiable, Equatable {
    var scope: QuestScope
    var questID: String
    var title: String
    var goal: Int
    var valBefore: Int
    var val: Int
    var wasDone: Bool
    var done: Bool
    var claimed: Bool
    var reward: Int
    var id: String { return scope.rawValue + ":" + questID }
    /// Gerade in dieser Lektion geschafft (Truhe kann geöffnet werden).
    var fresh: Bool { return done && !wasDone && !claimed }
}

enum Quests {

    struct Def {
        var id: String
        var icon: String
        var reward: Int
        var title: (AppState) -> String
        var goal: (AppState) -> Int
        var val: (AppState, Date) -> Int
    }

    private static func sum(_ keys: [String], _ state: AppState, _ f: (DayStats) -> Int) -> Int {
        var n = 0
        for k in keys { if let d = state.ds[k] { n += f(d) } }
        return n
    }

    private static func today(_ state: AppState, _ now: Date) -> DayStats {
        return state.ds[CalendarKeys.dayKey(0, now: now)] ?? DayStats()
    }

    static func defs(_ scope: QuestScope) -> [Def] {
        switch scope {
        case .day:
            return [
                Def(id: "xp", icon: "acorn", reward: 10,
                    title: { "Sammle \($0.profile.goal ?? 20) XP" }, goal: { $0.profile.goal ?? 20 },
                    val: { s, now in today(s, now).xp }),
                Def(id: "les", icon: "book", reward: 10,
                    title: { _ in "Schaffe 2 Lektionen" }, goal: { _ in 2 },
                    val: { s, now in today(s, now).lessons }),
                Def(id: "game", icon: "dice", reward: 5,
                    title: { _ in "Spiele 1 Spiel" }, goal: { _ in 1 },
                    val: { s, now in today(s, now).games }),
                Def(id: "talk", icon: "talk", reward: 5,
                    title: { _ in "Schreibe 3 Nachrichten an Piks" }, goal: { _ in 3 },
                    val: { s, now in today(s, now).msgs })
            ]
        case .week:
            return [
                Def(id: "days", icon: "calendar", reward: 30,
                    title: { _ in "Lerne an 5 Tagen" }, goal: { _ in 5 },
                    val: { s, now in sum(CalendarKeys.weekKeys(now: now), s) { $0.xp > 0 ? 1 : 0 } }),
                Def(id: "xp", icon: "acorn", reward: 30,
                    title: { _ in "Sammle 150 XP" }, goal: { _ in 150 },
                    val: { s, now in sum(CalendarKeys.weekKeys(now: now), s) { $0.xp } }),
                Def(id: "games", icon: "dice", reward: 20,
                    title: { _ in "Spiele 5 Spiele" }, goal: { _ in 5 },
                    val: { s, now in sum(CalendarKeys.weekKeys(now: now), s) { $0.games } })
            ]
        case .month:
            return [
                Def(id: "days", icon: "calendar", reward: 100,
                    title: { _ in "Lerne an 15 Tagen" }, goal: { _ in 15 },
                    val: { s, now in sum(CalendarKeys.monthKeys(now: now), s) { $0.xp > 0 ? 1 : 0 } }),
                Def(id: "xp", icon: "acorn", reward: 50,
                    title: { _ in "Sammle 500 XP" }, goal: { _ in 500 },
                    val: { s, now in sum(CalendarKeys.monthKeys(now: now), s) { $0.xp } })
            ]
        }
    }

    /// Periode der Aufgabe: Tag, Montag der Woche oder Monat.
    static func period(_ scope: QuestScope, now: Date) -> String {
        switch scope {
        case .day: return CalendarKeys.dayKey(0, now: now)
        case .week: return CalendarKeys.mondayKey(now: now)
        case .month: return CalendarKeys.monthKey(now: now)
        }
    }

    /// Schlüssel für „abgeholt“: "scope:id:periode" (Prototyp: qKey).
    static func key(_ scope: QuestScope, _ id: String, now: Date) -> String {
        return scope.rawValue + ":" + id + ":" + period(scope, now: now)
    }

    static func list(_ scope: QuestScope, state: AppState, now: Date) -> [QuestItem] {
        return defs(scope).map { q in
            let goal = q.goal(state)
            let val = min(goal, q.val(state, now))
            return QuestItem(id: q.id, scope: scope, icon: q.icon, title: q.title(state), goal: goal, val: val,
                             reward: q.reward, done: val >= goal, claimed: state.claimed[key(scope, q.id, now: now)] == true)
        }
    }

    static func all(state: AppState, now: Date) -> [QuestItem] {
        return QuestScope.allCases.flatMap { list($0, state: state, now: now) }
    }

    static func claimable(state: AppState, now: Date) -> Int {
        return all(state: state, now: now).filter { $0.done && !$0.claimed }.count
    }

    /// Entfernt alte „abgeholt“-Markierungen anderer Perioden (Prototyp: Aufräumen in claimQuest).
    static func pruneClaimed(_ claimed: inout [String: Bool], now: Date) {
        for k in Array(claimed.keys) {
            let p = k.split(separator: ":", omittingEmptySubsequences: false).map(String.init)
            guard p.count >= 3, let scope = QuestScope(rawValue: p[0]) else { claimed[k] = nil; continue }
            if period(scope, now: now) != p[2] { claimed[k] = nil }
        }
    }

    /// Welche Aufgaben sind seit `before` vorangekommen (Prototyp: questDelta).
    static func delta(before: [QuestItem], after: [QuestItem]) -> [QuestProgressDelta] {
        var old: [String: QuestItem] = [:]
        for q in before { old[q.scope.rawValue + ":" + q.id] = q }
        var out: [QuestProgressDelta] = []
        for q in after {
            guard let o = old[q.scope.rawValue + ":" + q.id], q.val > o.val else { continue }
            out.append(QuestProgressDelta(scope: q.scope, questID: q.id, title: q.title, goal: q.goal, valBefore: o.val, val: q.val,
                                          wasDone: o.done, done: q.done, claimed: q.claimed, reward: q.reward))
        }
        return out
    }
}
