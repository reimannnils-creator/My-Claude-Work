import Foundation

// ============================================================================
// Datums-Schlüssel wie in core.js (keyOf, dayKey, mondayKey, monthKey, weekKeys, monthKeys).
// Alles in der Ortszeit des Geräts, Wochen beginnen am Montag. Jede Funktion nimmt `now`,
// damit sich die Logik ohne Uhr testen lässt.
// ============================================================================

enum CalendarKeys {

    /// Gregorianischer Kalender, Woche ab Montag, Zeitzone des Geräts (jedes Mal frisch, damit Zeitzonenwechsel greifen).
    static var cal: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.firstWeekday = 2
        c.timeZone = TimeZone.current
        return c
    }

    /// "2026-11-27"
    static func keyOf(_ d: Date) -> String {
        let c = cal.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }

    /// Schlüssel für heute (+ `off` Kalendertage).
    static func dayKey(_ off: Int = 0, now: Date = Date()) -> String {
        if off == 0 { return keyOf(now) }
        let d = cal.date(byAdding: .day, value: off, to: now) ?? now
        return keyOf(d)
    }

    /// Anzahl Tage seit Montag (Mo = 0 ... So = 6).
    static func mondayIndex(_ d: Date = Date()) -> Int {
        let wd = cal.component(.weekday, from: d)       // So = 1 ... Sa = 7
        return (wd + 5) % 7
    }

    /// Montag 00:00 der Woche von `d`.
    static func mondayOf(_ d: Date = Date()) -> Date {
        let c = cal
        let start = c.startOfDay(for: d)
        return c.date(byAdding: .day, value: -mondayIndex(d), to: start) ?? start
    }

    static func mondayKey(now: Date = Date()) -> String { return keyOf(mondayOf(now)) }

    /// "2026-11"
    static func monthKey(now: Date = Date()) -> String { return String(dayKey(0, now: now).prefix(7)) }

    /// Die sieben Tage der Woche (Mo ... So) als Schlüssel.
    static func weekKeys(now: Date = Date()) -> [String] {
        let m = mondayOf(now)
        var out: [String] = []
        for i in 0..<7 {
            let x = cal.date(byAdding: .day, value: i, to: m) ?? m
            out.append(keyOf(x))
        }
        return out
    }

    /// Alle Tage des laufenden Monats als Schlüssel.
    static func monthKeys(now: Date = Date()) -> [String] {
        let c = cal
        let comps = c.dateComponents([.year, .month], from: now)
        guard let first = c.date(from: comps), let range = c.range(of: .day, in: .month, for: first) else { return [dayKey(0, now: now)] }
        var out: [String] = []
        for i in 0..<range.count {
            let x = c.date(byAdding: .day, value: i, to: first) ?? first
            out.append(keyOf(x))
        }
        return out
    }

    /// Wochenbruchteil für die simulierte Liga: Tage seit Montag + Tagesanteil (0 ... 7).
    static func weekFrac(now: Date = Date()) -> Double {
        let c = cal.dateComponents([.hour, .minute], from: now)
        let minutes = Double((c.hour ?? 0) * 60 + (c.minute ?? 0))
        return Double(mondayIndex(now)) + minutes / 1440.0
    }

    /// Stunden bis Mitternacht (mindestens 1).
    static func hoursLeftToday(now: Date = Date()) -> Int {
        let c = cal
        let tomorrow = c.date(byAdding: .day, value: 1, to: c.startOfDay(for: now)) ?? now.addingTimeInterval(86_400)
        let h = (tomorrow.timeIntervalSince(now) / 3600.0).rounded(.up)
        return max(1, Int(h))
    }

    /// Verbleibende Tage der Woche inklusive heute (Mo = 7 ... So = 1).
    static func daysLeftWeek(now: Date = Date()) -> Int { return 7 - mondayIndex(now) }

    /// Verbleibende Tage des Monats inklusive heute.
    static func daysLeftMonth(now: Date = Date()) -> Int {
        let c = cal
        let day = c.component(.day, from: now)
        let total = c.range(of: .day, in: .month, for: now)?.count ?? 30
        return max(1, total - day + 1)
    }

    /// Kürzel wie weekBars() im Prototyp: So, Mo, Di, Mi, Do, Fr, Sa (Index = Wochentag, Sonntag zuerst).
    static let shortDayNames = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"]

    static func shortDayName(_ d: Date) -> String {
        let wd = cal.component(.weekday, from: d)       // So = 1
        return shortDayNames[max(0, min(6, wd - 1))]
    }

    /// Tag des Monats (1...31), für die Tipp des Tages.
    static func dayOfMonth(now: Date = Date()) -> Int { return cal.component(.day, from: now) }
}

/// Eindeutige IDs wie newId() im Prototyp: "u" + Zeitstempel (Basis 36) + Zähler.
enum IDMaker {
    private static var counter = 0
    private static let lock = NSLock()
    static func next() -> String {
        lock.lock()
        counter += 1
        let n = counter
        lock.unlock()
        let ms = Int(Date().timeIntervalSince1970 * 1000)
        return "u" + String(ms, radix: 36) + String(n, radix: 36)
    }
}
