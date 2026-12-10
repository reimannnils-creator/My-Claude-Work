import Foundation
import Combine
import UIKit

// ============================================================================
// AppIconService: wechselt das App-Symbol (UIApplication.setAlternateIconName).
// Die Symbole liegen als Symbol-Sätze im Asset-Katalog (IconSuper, IconMax, IconStreak30 ...) und sind in project.yml unter
// ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES eingetragen. iOS zeigt beim Wechsel selbst eine kurze Meldung.
// Welches Symbol man wählen darf, entscheidet AppIconChoice.isUnlocked (Stufe und beste Serie).
// ============================================================================

@MainActor
final class AppIconService: ObservableObject {
    @Published private(set) var current: AppIconChoice = .standard
    @Published var message: String? = nil

    init() { refresh() }

    var supported: Bool { return UIApplication.shared.supportsAlternateIcons }

    func refresh() {
        current = AppIconChoice.from(assetName: UIApplication.shared.alternateIconName)
    }

    /// Setzt das Symbol. Gesperrte Symbole werden nicht gesetzt (die Oberfläche zeigt dann den Sperr-Text).
    func set(_ choice: AppIconChoice, plan: Plan, bestStreak: Int, granted: Set<String> = [], all: Bool = false) async {
        guard choice != current else { return }
        guard choice.isUnlocked(plan: plan, bestStreak: bestStreak, granted: granted, all: all) else { return }
        guard supported else {
            message = "Dieses Gerät kann das Symbol nicht wechseln."
            return
        }
        do {
            try await UIApplication.shared.setAlternateIconName(choice.assetName)
            refresh()
        } catch {
            message = "Das Symbol konnte nicht gewechselt werden."
            refresh()
        }
    }

    /// Fällt die Stufe weg (Testzugang vorbei, Abo beendet), geht ein Supervok- oder Maxvok-Symbol zurück auf Piks.
    /// Flammen-Symbole bleiben, weil die beste Serie nie kleiner wird.
    func reconcile(plan: Plan, bestStreak: Int, granted: Set<String> = [], all: Bool = false) async {
        refresh()
        guard !current.isUnlocked(plan: plan, bestStreak: bestStreak, granted: granted, all: all) else { return }
        guard supported else { return }
        try? await UIApplication.shared.setAlternateIconName(nil)
        refresh()
    }
}
