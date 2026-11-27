import Foundation

// ============================================================================
// Spaced Repetition (Leitner): Boxen 0...5, Abstände 0, 1, 2, 4, 8, 16 Tage.
// Richtig: eine Box höher. Falsch: zurück in Box 0 (heute wieder fällig).
// Fällig ist, was einen Eintrag hat und dessen Termin heute oder früher liegt.
// ============================================================================

enum SRS {
    static let intervals = [0, 1, 2, 4, 8, 16]
    static let maxBox = 5

    static func intervalDays(box: Int) -> Int {
        return intervals[max(0, min(maxBox, box))]
    }

    /// Neuer Eintrag nach einer Antwort. Der Termin ist 00:00 Uhr des Fälligkeitstages (Ortszeit).
    static func review(_ old: SRSEntry?, correct: Bool, now: Date = Date()) -> SRSEntry {
        var e = old ?? SRSEntry(box: 0, nextDue: now, lapses: 0, seen: 0)
        e.seen += 1
        if correct {
            e.box = min(maxBox, e.box + 1)
        } else {
            e.box = 0
            e.lapses += 1
        }
        let cal = CalendarKeys.cal
        let start = cal.startOfDay(for: now)
        e.nextDue = cal.date(byAdding: .day, value: intervalDays(box: e.box), to: start) ?? start
        return e
    }

    static func isDue(_ e: SRSEntry, now: Date = Date()) -> Bool {
        return e.nextDue <= now
    }
}
