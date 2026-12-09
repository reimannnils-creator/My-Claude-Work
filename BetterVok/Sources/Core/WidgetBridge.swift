import Foundation
import WidgetKit

// ============================================================================
// App-Seite der Widgets: schreibt Serie, Tages-XP, Tagesziel und fällige Wörter in den gemeinsamen
// Schlüsselbund-Bereich (Shared/WidgetSnapshot.swift) und lädt die Widget-Zeitleisten neu.
// Wird von AppStore.flush() aufgerufen (kurz nach jeder Änderung und beim Verlassen der App).
// ============================================================================

@MainActor enum WidgetBridge {
    private static var lastWritten = BVWidgetSnapshot()

    /// Baut den Snapshot aus dem Spielstand (ohne zu schreiben, damit sich das prüfen lässt).
    static func snapshot(_ store: AppStore) -> BVWidgetSnapshot {
        let now = store.now()
        var s = BVWidgetSnapshot()
        s.hasData = store.onboarded
        s.name = store.profile.firstName
        s.streak = store.streak
        s.xpToday = store.xpToday
        s.goal = store.profile.goal
        s.due = store.dueCount
        s.level = store.level.n
        s.hearts = store.hearts
        s.today = BVWidgetSnapshot.key(now)
        s.lastLearned = store.state.st.last
        s.written = now
        // v7: Stufe, Begleiter, Pilze, Flammenfarbe und die letzten zwei Wochen für die Wochenreihe
        s.plan = store.plan.rawValue
        s.companion = store.profile.companion.rawValue
        s.pilze = store.pilze
        s.freezes = store.freezes
        switch store.streakFlame {
        case .orange: s.flame = "orange"
        case .red: s.flame = "red"
        case .magic: s.flame = "magic"
        }
        let keys = (0..<14).map { CalendarKeys.dayKey(-$0, now: now) }
        s.learnedDays = keys.filter { (store.state.ds[$0]?.xp ?? 0) > 0 }
        s.frozenDays = keys.filter { store.state.ex.frozenDays.contains($0) }
        s.words = words(store)
        return s
    }

    /// Bis zu 8 Wörter für das Tabellen-Widget: erst die schwachen (Fehler), dann die fälligen. Stärke aus der Wiederholungsbox.
    private static func words(_ store: AppStore) -> [BVWidgetWord] {
        func short(_ t: String) -> String {
            let one = t.components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ")
            return one.count > 34 ? String(one.prefix(33)) + "…" : one
        }
        var out: [BVWidgetWord] = []
        var seen = Set<String>()
        func add(_ c: EnrichedCard, weak: Bool) {
            guard out.count < 8, !seen.contains(c.card.id) else { return }
            seen.insert(c.card.id)
            var strength = 0
            if !weak, let e = store.state.srs[c.card.id] {
                strength = e.box >= 4 ? 3 : (e.box >= 2 ? 2 : 1)
            }
            let a = short(c.card.a), b = short(c.card.b)
            if a.isEmpty || b.isEmpty { return }
            out.append(BVWidgetWord(a: a, b: b, s: strength))
        }
        for c in store.weakCards().prefix(8) { add(c, weak: true) }
        for c in store.dueCards(limit: 8) { add(c, weak: false) }
        return out
    }

    static func publish(_ store: AppStore) {
        let s = snapshot(store)
        // nur schreiben und neu laden, wenn sich etwas Sichtbares geändert hat
        var cmp = s; cmp.written = lastWritten.written
        guard cmp != lastWritten else { return }
        lastWritten = s
        BVWidgetStore.write(s)
        WidgetCenter.shared.reloadAllTimelines()
    }
}
