import SwiftUI

// ============================================================================
// Gemeinsame Start-Aktionen: Lektion am Knoten, fällige Wörter, „Nächster Schritt“.
// Vorher privat in HomeView; jetzt auch für das Heute-Blatt und das Rettungsblatt.
// ============================================================================

@MainActor struct LearnActions {
    let store: AppStore
    let services: AppServices
    let router: AppRouter

    func startStep(_ s: PathStep, _ co: Course) {
        if store.hearts == 0 {
            services.feedback.play(.wrong)
            router.toast("Keine Herzen mehr. Übe Fehler, um eins zurückzuholen.")
            router.sheet = .stat("heart")
            return
        }
        let session = store.lessonForNode(unit: s.unit, node: s.k)
        router.present(.lesson(LessonLaunch(session: session, title: UnitTitle.shown(s.unit.title, index: s.unitIndex, latin: co.subj == "la"), courseID: co.id, unitID: s.unit.id, node: s.k, mode: s.test ? .test : .lesson)))
    }

    func startDue() {
        let cards = store.dueCards(limit: 12)
        if cards.isEmpty { router.toast("Heute ist nichts fällig."); return }
        let session = store.makeLesson(cards: cards, mode: .due)
        router.present(.lesson(LessonLaunch(session: session, title: "Heute fällig", mode: .due)))
    }

    /// Die nächste Lektion im Pfad des aktuellen Kurses (für „Jetzt lernen“ ohne Umweg).
    func startNextLesson() {
        guard let co = store.currentCourse else { router.present(.upload(firstCourse: false)); return }
        let steps = PathModel.steps(for: co, store: store)
        if let s = steps.first(where: { !$0.chest && !$0.done }) { startStep(s, co) } else { router.tab = .learn }
    }

    func runNextStep(_ n: NextStep, _ co: Course?) {
        switch n.kind {
        case .continueUnit:
            guard let co = co else { router.present(.upload(firstCourse: false)); return }
            if let id = n.unitID, let f = store.findUnit(id) {
                let tot = store.nodeTotal(of: f.unit)
                let node = max(0, min(store.unitStat(f.unit).n, tot - 1))
                let steps = PathModel.steps(for: co, store: store)
                if let s = steps.first(where: { !$0.chest && $0.unit.id == f.unit.id && $0.k == node }) {
                    startStep(s, co)
                    return
                }
            }
            if let s = PathModel.steps(for: co, store: store).first(where: { !$0.chest && !$0.done }) { startStep(s, co) }
        case .dueReview: startDue()
        case .weakTraining:
            let cards = Array(store.weakCards().prefix(12))
            if cards.isEmpty { router.toast("Gerade gibt es keine schwachen Wörter."); return }
            router.present(.lesson(LessonLaunch(session: store.makeLesson(cards: cards, mode: .weak), title: "Fehler üben", mode: .weak)))
        case .newCourse: router.present(.upload(firstCourse: false))
        case .readNews: router.present(.waldpost)
        case .dailyGoal: router.present(.focus)
        }
    }
}
