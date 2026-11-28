import Foundation

// ============================================================================
// Truhen: Seltenheit je Pfad-Knoten (learn.js PATH_CH), je Aufgaben-Zeitraum (reward.js SCOPE_CH)
// und je Serien-Meilenstein (reward.js MILE). XP je Seltenheit steckt in `ChestRarity.xp` (5/10/20/40).
// ============================================================================

/// Zusätzliche Belohnungen einer Truhe (neben den XP): Pilze und Lichtstrahl-Minuten (×1,5 XP).
struct ChestExtras: Equatable {
    var pilze = 0
    var boostMinutes = 0
    static let none = ChestExtras()
}

enum Chests {
    /// Waldtruhe: 2 Pilze. Selten: 5 Pilze, 10 Min. Lichtstrahl. Episch: 10 Pilze, 15 Min. Mega: 20 Pilze, 20 Min.
    static func extras(_ r: ChestRarity) -> ChestExtras {
        switch r {
        case .wald: return ChestExtras(pilze: 2, boostMinutes: 0)
        case .selten: return ChestExtras(pilze: 5, boostMinutes: 10)
        case .episch: return ChestExtras(pilze: 10, boostMinutes: 15)
        case .mega: return ChestExtras(pilze: 20, boostMinutes: 20)
        }
    }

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
