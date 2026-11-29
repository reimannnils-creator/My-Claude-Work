import Foundation

// ============================================================================
// v6: kleine Hilfen für die Oberfläche im Original-Aufbau (Kopfleiste, Lernweg).
// ============================================================================

extension AppStore {
    /// Fach-Stand wie der Kurs-Wert im Original: Zahl der geschafften Einheiten des Kurses.
    func courseLevel(_ c: Course) -> Int {
        return c.units.filter { unitDone($0) }.count
    }
}
