import Foundation

// ============================================================================
// Abzeichen (Prototyp: BADGES). Bedingungen, Namen und Beschreibungen 1:1.
// ============================================================================

enum Badges {
    struct Def {
        var id: String
        var name: String
        var desc: String
        var icon: String
        var ok: (AppState) -> Bool
    }

    static let all: [Def] = [
        Def(id: "first", name: "Erster Schritt", desc: "Erste Lektion geschafft", icon: "book", ok: { $0.st.lessons >= 1 }),
        Def(id: "photo", name: "Fotograf", desc: "Kurs aus einem Foto angelegt", icon: "camera", ok: { $0.st.photos >= 1 }),
        Def(id: "fire", name: "Feuer", desc: "3 Tage Serie", icon: "flame", ok: { $0.st.maxStreak >= 3 }),
        Def(id: "perfect", name: "Makellos", desc: "Lektion ohne Fehler", icon: "star", ok: { $0.st.perfect >= 1 }),
        Def(id: "talk", name: "Plauderer", desc: "5 Nachrichten an Piks", icon: "talk", ok: { $0.st.msgs >= 5 }),
        Def(id: "xp100", name: "Hundert", desc: "100 XP gesammelt", icon: "acorn", ok: { $0.st.xp >= 100 }),
        Def(id: "game", name: "Spieler", desc: "Erstes Spiel gespielt", icon: "dice", ok: { $0.st.games >= 1 }),
        Def(id: "league", name: "Aufsteiger", desc: "In eine höhere Liga aufgestiegen", icon: "crown", ok: { $0.st.promos >= 1 }),
        Def(id: "quest", name: "Schatzsucher", desc: "Erste Belohnung abgeholt", icon: "chest", ok: { $0.st.claims >= 1 })
    ]

    static func badgeDef(_ d: Def, earned: Bool) -> BadgeDef {
        return BadgeDef(id: d.id, name: d.name, desc: d.desc, icon: d.icon, earned: earned)
    }
}
