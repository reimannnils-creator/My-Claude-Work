import SwiftUI

// ============================================================================
// Gemeinsames für die vier Spiele: Wortvorrat, Ergebnisdaten, Zeitleiste, Kacheln.
// Die Spiellogik ist eigener SwiftUI-Code (Port von hub.js). Den Wortvorrat liefert store.gamePool(_:) (Domain/AppStore.swift, Typ GamePool).
// ============================================================================

struct GameStat: Identifiable {
    let id = UUID()
    var label: String
    var value: String
    var tint: Color
    var ink: Color
}

struct GameOutcome {
    var score: Int
    var xp: Int
    var stats: [GameStat]
    var mood: MascotMood = .cheer
    /// Titel und Text je nachdem, ob es ein neuer Rekord ist.
    var title: (Bool) -> String
    var text: (Bool) -> String
}

/// Zeitleiste (60 Sekunden), wird rot unter 10 Sekunden.
@MainActor struct GameTimerBar: View {
    let left: Double
    let total: Double

    var body: some View {
        VStack(spacing: 4) {
            BVProgressBar(value: left / total, tint: left < 10 ? Theme.red : Theme.blueT, height: 12)
            Text("\(Int(left.rounded(.up))) s").bvFont(14, .heavy, relativeTo: .footnote).monospacedDigit()
                .foregroundStyle(left < 10 ? Theme.redInk : Theme.wolf)
        }
        .accessibilityElement()
        .accessibilityLabel("Noch \(Int(left.rounded(.up))) Sekunden")
    }
}

/// Kachel für Wörter in den Spielen.
@MainActor struct GameTile: View {
    let text: String
    var state: Mode = .normal
    var minHeight: CGFloat = 64
    let action: () -> Void

    enum Mode { case normal, selected, ok, bad, done }

    var body: some View {
        let bg: Color
        let border: Color
        switch state {
        case .normal: bg = Theme.snow; border = Theme.swan
        case .selected: bg = Theme.blueL; border = Theme.blueB
        case .ok, .done: bg = Theme.greenL; border = Theme.green
        case .bad: bg = Theme.redL; border = Theme.red
        }
        return Button(action: action) {
            Text(text).bvFont(17, .heavy).foregroundStyle(state == .ok || state == .done ? Theme.greenInk : Theme.ink)
                .multilineTextAlignment(.center).minimumScaleFactor(0.7)
                .padding(8)
                .frame(maxWidth: .infinity, minHeight: minHeight)
                .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(bg))
                .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(border, lineWidth: 2.5))
                .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.97))
        .accessibilityLabel(text + (state == .selected ? ", ausgewählt" : (state == .done || state == .ok ? ", gefunden" : "")))
    }
}
