import Foundation

// ============================================================================
// XP-Münzen: sammelbar (aus Truhen), vor einer Lektion einsetzbar, gelten für genau eine Lektion.
// Werte und Häufigkeit: ×1,5 oft, ×2 normal, ×3 selten, ×5 legendär. Läuft zugleich ein Lichtstrahl, multiplizieren sich beide.
// ============================================================================

enum XPCoin: String, Codable, CaseIterable, Identifiable {
    case x15, x2, x3, x5
    var id: String { rawValue }

    var factor: Double {
        switch self {
        case .x15: return 1.5
        case .x2: return 2
        case .x3: return 3
        case .x5: return 5
        }
    }
    /// Beschriftung auf der Münze.
    var label: String {
        switch self {
        case .x15: return "×1,5"
        case .x2: return "×2"
        case .x3: return "×3"
        case .x5: return "×5"
        }
    }
    var rarityName: String {
        switch self {
        case .x15: return "Oft"
        case .x2: return "Normal"
        case .x3: return "Selten"
        case .x5: return "Legendär"
        }
    }
    /// Gewicht beim Ziehen (Summe 100).
    var weight: Int {
        switch self {
        case .x15: return 60
        case .x2: return 28
        case .x3: return 10
        case .x5: return 2
        }
    }

    /// Zieht eine Münze nach Gewicht; `roll` in 0 ..< 100.
    static func pick(roll: Int) -> XPCoin {
        var acc = 0
        for c in allCases {
            acc += c.weight
            if roll < acc { return c }
        }
        return .x15
    }
}

extension ChestRarity {
    /// Chance (in Prozent), dass diese Truhe eine XP-Münze enthält.
    var coinChance: Int {
        switch self {
        case .wald: return 25
        case .selten: return 50
        case .episch: return 80
        case .mega: return 100
        }
    }
}
