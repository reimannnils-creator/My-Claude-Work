import Foundation

// ============================================================================
// „Nächster Schritt“ für den Home-Bildschirm (Verbesserung 10).
// Reihenfolge: Kurs fehlt → viele fällige Wörter → Fehler üben → offene Einheit → restliche Fällige →
// Tagesziel → Waldpost (Bär). Reine Logik ohne Zustand, die der AppStore mit seinen Zahlen füttert.
// ============================================================================

enum NextStepLogic {

    struct OpenUnit {
        var unitID: String
        var title: String
        var lessonNumber: Int       // 1-basiert
        var lessonTotal: Int
        var isTest: Bool
    }

    static func make(hasCourse: Bool, dueCount: Int, weakCount: Int, openUnit: OpenUnit?, xpToday: Int, goal: Int) -> NextStep {
        let left = max(0, goal - xpToday)
        if !hasCourse {
            return NextStep(kind: .newCourse, title: "Kurs erstellen",
                            detail: "Lade Fotos oder Text hoch. Piks baut daraus deine Lektionen.", unitID: nil, minutes: 3)
        }
        if dueCount >= 3 {
            return NextStep(kind: .dueReview, title: "Heute fällig",
                            detail: "\(dueCount) Wörter wiederholen, bevor sie verblassen.", unitID: nil, minutes: dueMinutes(dueCount))
        }
        if weakCount >= 3 {
            return NextStep(kind: .weakTraining, title: "Fehler üben",
                            detail: "\(weakCount) Wörter haken noch.", unitID: nil, minutes: 3)
        }
        if let u = openUnit {
            var detail = u.isTest ? "\(u.title) · Test" : "\(u.title) · Lektion \(u.lessonNumber) von \(u.lessonTotal)"
            if left > 0 { detail += ". Noch \(left) XP bis zum Tagesziel." }
            return NextStep(kind: .continueUnit, title: "Weiter lernen", detail: detail, unitID: u.unitID, minutes: 3)
        }
        if dueCount >= 1 {
            return NextStep(kind: .dueReview, title: "Heute fällig",
                            detail: dueCount == 1 ? "1 Wort wiederholen." : "\(dueCount) Wörter wiederholen.", unitID: nil, minutes: dueMinutes(dueCount))
        }
        if left > 0 {
            if weakCount >= 1 {
                return NextStep(kind: .weakTraining, title: "Fehler üben",
                                detail: weakCount == 1 ? "1 Wort hakt noch." : "\(weakCount) Wörter haken noch.", unitID: nil, minutes: 3)
            }
            return NextStep(kind: .dailyGoal, title: "Tagesziel schaffen",
                            detail: "Noch \(left) XP bis zum Ziel. Wiederhole eine Einheit oder spiele ein Spiel.", unitID: nil, minutes: max(2, Int((Double(left) / 10.0).rounded(.up)) * 3))
        }
        return NextStep(kind: .readNews, title: "Die Waldpost lesen",
                        detail: "Der Bär hat einen kurzen Lesetext für dich.", unitID: nil, minutes: 2)
    }

    private static func dueMinutes(_ n: Int) -> Int {
        return max(2, min(10, (n + 2) / 3))
    }
}
