import Foundation

// ============================================================================
// Monatsmedaillen (Referenz 7351): je Monat eine Medaille, erreicht ab 15 Lerntagen (Tage mit XP).
// Reine Logik aus den Tageswerten; die letzten Monate werden zurückgerechnet.
// ============================================================================

struct MonthMedal: Identifiable, Equatable {
    var id: String          // "2026-12"
    var title: String       // "Dezember"
    var days: Int           // Lerntage in diesem Monat (bis heute)
    var need: Int           // Ziel für die Medaille
    var current: Bool       // der laufende Monat
    var earned: Bool { return days >= need }
}

extension AppStore {
    /// Die letzten `count` Monate, der laufende zuerst.
    func monthMedals(count: Int = 4, need: Int = 15) -> [MonthMedal] {
        let cal = CalendarKeys.cal
        let t = now()
        let today = cal.startOfDay(for: t)
        let f = DateFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.calendar = cal
        f.timeZone = cal.timeZone
        f.dateFormat = "LLLL"
        var out: [MonthMedal] = []
        for m in 0..<max(1, count) {
            guard let ref = cal.date(byAdding: .month, value: -m, to: today),
                  let first = cal.date(from: cal.dateComponents([.year, .month], from: ref)),
                  let range = cal.range(of: .day, in: .month, for: first) else { continue }
            var days = 0
            for d in range {
                guard let date = cal.date(byAdding: .day, value: d - 1, to: first), date <= today else { continue }
                if (state.ds[CalendarKeys.keyOf(date)]?.xp ?? 0) > 0 { days += 1 }
            }
            let c = cal.dateComponents([.year, .month], from: first)
            out.append(MonthMedal(id: String(format: "%04d-%02d", c.year ?? 1970, c.month ?? 1), title: f.string(from: first), days: days, need: need, current: m == 0))
        }
        return out
    }
}
