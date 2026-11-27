import SwiftUI

// ============================================================================
// Home: Nächster Schritt, Lernpfad-Seite (6 Plätze), Piks-Tipp, Waldpost, Heute fällig.
// ============================================================================

@MainActor struct HomeView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    @State private var page: Int? = nil
    @State private var popID: String? = nil
    @State private var tip = ""
    @State private var showSamples = false

    var body: some View {
        Group {
            if let c = store.currentCourse, !c.units.isEmpty {
                pathContent(c)
            } else {
                emptyContent(store.currentCourse)
            }
        }
        .sheet(isPresented: $showSamples) { SampleCoursesSheet() }
        .onAppear { if tip.isEmpty { tip = store.tip() } }
    }

    // MARK: Leer

    private func emptyContent(_ c: Course?) -> some View {
        ScrollView {
            VStack(spacing: 14) {
                EmptyStateView(kind: .piks, mood: .idle,
                               title: c == nil ? "Noch kein Kurs" : "Noch keine Einheit",
                               message: c == nil ? "Erstelle deinen Kurs aus Fotos deiner Vokabellisten und Merkzettel. Oder probiere erst einen Beispielkurs."
                                                 : "Füge eine Einheit aus Fotos oder Text hinzu.",
                               buttonTitle: c == nil ? "Kurs erstellen" : "Einheit hinzufügen",
                               action: { router.present(.upload(firstCourse: false)) })
                if c == nil {
                    ChunkyButton(tone: .white, action: { showSamples = true }, label: { Text("Beispielkurs ansehen") })
                }
            }
            .padding(.top, 20)
        }
    }

    // MARK: Pfad

    private func pathContent(_ co: Course) -> some View {
        let all = PathModel.steps(for: co, store: store)
        let cur = PathModel.currentIndex(all)
        let pages = max(1, Int((Double(all.count) / Double(PathModel.perPage)).rounded(.up)))
        let homeIdx = (cur < 0 ? max(0, all.count - 1) : cur) / PathModel.perPage
        let pageNow = page == nil ? homeIdx : max(0, min(pages - 1, page ?? 0))
        let lo = pageNow * PathModel.perPage
        let hi = min(all.count, lo + PathModel.perPage)
        let slice = lo < hi ? Array(all[lo..<hi]) : []
        let here = (cur >= 0 && cur / PathModel.perPage == pageNow) ? cur - lo : -1
        let showAdd = pageNow == pages - 1 && slice.count < PathModel.perPage
        let th = themeIndex(co, slice)

        return GeometryReader { geo in
            ScrollView {
                VStack(spacing: 18) {
                    NextStepCard(step: store.nextStep(), onGo: { runNextStep(store.nextStep(), co) })
                    PathScene(slice: slice, hereIndex: here, themeIndex: th, page: pageNow, pages: pages, homePage: homeIdx, showAdd: showAdd,
                              popStepID: $popID,
                              flitzTip: { flitzTipText(all) },
                              onStart: { startStep($0, co) },
                              onEdit: { s in popID = nil; router.push(.unitEditor(co.id, s.unit.id)) },
                              onChest: { openChest($0) },
                              onLocked: { locked($0) },
                              onAdd: { router.present(.upload(firstCourse: false)) },
                              onPage: { d in turnPage(d, pageNow: pageNow, pages: pages) })
                        .frame(height: min(580, max(450, geo.size.height * 0.72)))
                    if !tip.isEmpty { PiksTipCard(text: tip) }
                    if store.dueCount > 0 { dueCard }
                    WaldpostCard(onOpen: { router.present(.waldpost) })
                }
                .padding(.horizontal, 16)
                .padding(.top, 6)
                .padding(.bottom, 24)
                .frame(maxWidth: Theme.columnWide)
                .frame(maxWidth: .infinity)
            }
        }
    }

    private var dueCard: some View {
        Button {
            startDue()
        } label: {
            HStack(spacing: 12) {
                ArtIcon.il("calendar", 32)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Heute fällig").bvFont(18, .heavy).foregroundStyle(Theme.ink)
                    Text(store.dueCount == 1 ? "1 Wort wartet auf Wiederholung" : "\(store.dueCount) Wörter warten auf Wiederholung")
                        .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer()
                ArtIcon.ic("caret", 18, tint: Theme.wolf).rotationEffect(.degrees(-90))
            }
            .padding(14)
            .frame(minHeight: 64)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
            .liftSmall()
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
    }

    // MARK: Logik

    private func themeIndex(_ co: Course, _ slice: [PathStep]) -> Int {
        guard let first = slice.first else { return WorldTheme.forCourseColor(co.color) }
        let secs = store.sections(of: co)
        if let si = secs.firstIndex(where: { sec in sec.units.contains(where: { $0.index == first.unitIndex }) }), !secs[si].plain {
            return si % 4
        }
        return WorldTheme.forCourseColor(co.color)
    }

    private func turnPage(_ d: Int, pageNow: Int, pages: Int) {
        let np = pageNow + d
        if np < 0 || np >= pages { return }
        services.feedback.play(.tap)
        popID = nil
        withAnimation(.easeInOut(duration: 0.3)) { page = np }
    }

    private func locked(_ s: PathStep) {
        services.feedback.play(.wrong)
        router.toast(s.test ? "Erst alle Lektionen davor schaffen." : "Erst die Lektion davor schaffen.")
    }

    private func openChest(_ s: PathStep) {
        popID = nil
        if s.open { router.toast("Diese Truhe hast du schon geöffnet."); return }
        if !s.ready {
            services.feedback.play(.wrong)
            router.toast("Schaffe erst die Lektion davor, dann geht die Truhe auf.")
            return
        }
        if let r = store.openChest(unitID: s.unit.id, node: s.k) {
            router.present(.chest(ChestLaunch(rarity: r.rarity, title: s.unit.title, xp: r.xp)))
        }
    }

    private func startStep(_ s: PathStep, _ co: Course) {
        popID = nil
        if store.hearts == 0 {
            services.feedback.play(.wrong)
            router.toast("Keine Herzen mehr. Übe Fehler, um eins zurückzuholen.")
            router.sheet = .stat("heart")
            return
        }
        let session = store.lessonForNode(unit: s.unit, node: s.k)
        router.present(.lesson(LessonLaunch(session: session, title: s.unit.title, courseID: co.id, unitID: s.unit.id, node: s.k, mode: s.test ? .test : .lesson)))
    }

    private func startDue() {
        let cards = store.dueCards(limit: 12)
        if cards.isEmpty { router.toast("Heute ist nichts fällig."); return }
        let session = store.makeLesson(cards: cards, mode: .due)
        router.present(.lesson(LessonLaunch(session: session, title: "Heute fällig", mode: .due)))
    }

    private func runNextStep(_ n: NextStep, _ co: Course) {
        switch n.kind {
        case .continueUnit:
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

    private static let generalTips = [
        "Fünf richtige in Folge, dann blitzt es.",
        "Truhen auf dem Weg gehen nach der halben Einheit auf.",
        "Jeden Tag ein bisschen hält die Flamme am Leben.",
        "Im Tab Üben kannst du mit Piks sprechen."
    ]

    private func flitzTipText(_ all: [PathStep]) -> String {
        if all.contains(where: { $0.chest && $0.ready && !$0.open }) { return "Da wartet eine Truhe auf dich. Tipp sie an!" }
        let cur = PathModel.currentIndex(all)
        if cur >= 0, let nx = all.indices.first(where: { $0 > cur && all[$0].chest && !all[$0].open }) {
            let n = all[cur..<nx].filter { !$0.chest }.count
            if n > 0 { return n == 1 ? "Noch 1 Lektion bis zur nächsten Truhe!" : "Noch \(n) Lektionen bis zur nächsten Truhe!" }
        }
        return HomeView.generalTips.randomElement() ?? HomeView.generalTips[0]
    }
}
