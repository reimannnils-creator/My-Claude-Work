import Foundation

// Rangliste: Tages-XP für Monat und Woche, Rahmen und Anzeige-Wahl. Siehe Ranking.swift.
extension AppStore {
    /// Tag → XP (die letzten 70 Tage).
    var dayXP: [String: Int] { return state.ds.mapValues { $0.xp } }

    /// Rahmen, den die Rangliste dem Gerät zuletzt gegeben hat (je Liste).
    func frame(for scope: BoardScope) -> RankFrame? {
        return state.ex.frames[scope.rawValue].flatMap { RankFrame(rawValue: $0) }
    }

    func setFrame(_ f: RankFrame?, for scope: BoardScope) {
        let raw = f?.rawValue
        guard state.ex.frames[scope.rawValue] != raw else { return }
        mutate { s in
            if let r = raw { s.ex.frames[scope.rawValue] = r } else { s.ex.frames[scope.rawValue] = nil }
            // Verliert man den Rahmen der gewählten Liste, bleibt die Wahl, zeigt aber nichts, bis man wieder einen hat.
        }
    }

    /// Welche Liste den gezeigten Rahmen liefert (nil = keinen zeigen).
    var frameScope: BoardScope? {
        get { return state.ex.frameScope.flatMap { BoardScope(rawValue: $0) } }
        set { mutate { $0.ex.frameScope = newValue?.rawValue } }
    }

    /// Der Rahmen, der um Profilbild und App-Symbol in der App gezeigt wird.
    var shownFrame: RankFrame? {
        guard let s = frameScope else { return nil }
        return frame(for: s)
    }
}
