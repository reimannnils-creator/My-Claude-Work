import Foundation

/// Magie-Serie: An besonderen Serienzahlen brennt die Flamme in Magie-Farben (flame-magic, Nils' Vorlage „magie-nacht“).
/// Besondere Zahlen: 5, 10, 25, 40, 50, 75, danach jede volle 50 (100, 150, 200, 250, 300, 350 …).
enum StreakMagic {
    static let early: [Int] = [5, 10, 25, 40, 50, 75]

    static func isMagic(_ days: Int) -> Bool {
        if early.contains(days) { return true }
        return days >= 100 && days % 50 == 0
    }

    /// Nächste Magie-Zahl nach `days` (für „Noch N Tage bis zur Magie-Flamme“).
    static func next(after days: Int) -> Int {
        if let e = early.first(where: { $0 > days }) { return e }
        return max(100, (days / 50 + 1) * 50)
    }
}

/// Flammenfarbe der Serie. Reihenfolge: Magie (besondere Zahl) vor Rot (5+ Tage am Stück ohne Eis-Tag) vor Orange.
enum StreakFlame: Equatable {
    case orange, red, magic
    static let redRun = 5

    static func of(streak: Int, run: Int) -> StreakFlame {
        if StreakMagic.isMagic(streak) { return .magic }
        return run >= redRun ? .red : .orange
    }
}
