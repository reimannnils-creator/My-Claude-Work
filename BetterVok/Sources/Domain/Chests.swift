import Foundation

// ============================================================================
// Truhen: Seltenheit je Pfad-Knoten (learn.js PATH_CH), je Aufgaben-Zeitraum (reward.js SCOPE_CH)
// und je Serien-Meilenstein (reward.js MILE). XP je Seltenheit steckt in `ChestRarity.xp` (5/10/20/40).
// ============================================================================

enum Chests {
    /// Reihenfolge im Pfad: nach Einheit-Index im Kurs (PATH_CH[i % 5]).
    static let pathRarities: [ChestRarity] = [.wald, .selten, .episch, .selten, .mega]

    static func pathRarity(unitIndex: Int) -> ChestRarity {
        let n = pathRarities.count
        let i = ((unitIndex % n) + n) % n
        return pathRarities[i]
    }

    /// Aufgaben-Truhen: Tag = selten, Woche = episch, Monat = mega.
    static func scopeRarity(_ scope: QuestScope) -> ChestRarity {
        switch scope {
        case .day: return .selten
        case .week: return .episch
        case .month: return .mega
        }
    }

    /// Serien-Meilensteine: 3 Tage selten, 7 episch, ab 14 mega (14, 30, 50, 100, 200, 365).
    static func milestone(streak: Int) -> ChestRarity? {
        switch streak {
        case 3: return .selten
        case 7: return .episch
        case 14, 30, 50, 100, 200, 365: return .mega
        default: return nil
        }
    }

    /// Knoten, hinter dem die Truhe der Einheit liegt: nach der halben Strecke, nur bei mindestens 2 Lektionen.
    /// (Prototyp: mid = tl >= 2 ? ceil(tl / 2) - 1 : -1; tl = Anzahl der Lektions-Gruppen.)
    static func midNode(chunkCount: Int) -> Int? {
        if chunkCount < 2 { return nil }
        return Int((Double(chunkCount) / 2.0).rounded(.up)) - 1
    }
}
