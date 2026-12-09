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
        return s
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
