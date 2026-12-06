import Foundation
import WidgetKit

// ============================================================================
// App-Seite der Widgets: schreibt Serie, Tages-XP, Tagesziel und fällige Wörter in den gemeinsamen
// Schlüsselbund-Bereich (Shared/WidgetSnapshot.swift) und lädt die Widget-Zeitleisten neu.
// Wird von AppStore.flush() aufgerufen (kurz nach jeder Änderung und beim Verlassen der App).
// ============================================================================

@MainActor enum WidgetBridge {
    private static var lastWritten = BVWidgetSnapshot()

    static func publish(_ store: AppStore) {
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
        // nur schreiben und neu laden, wenn sich etwas Sichtbares geändert hat
        var cmp = s; cmp.written = lastWritten.written
        guard cmp != lastWritten else { return }
        lastWritten = s
        BVWidgetStore.write(s)
        WidgetCenter.shared.reloadAllTimelines()
    }
}
