import SwiftUI

// ============================================================================
// Home v3: die Lernwelt im Vollbild (WorldPathView): ein durchgehender Weg, Banner je Einheit, Figuren am Weg.
// Tipp, Waldpost und fällige Wörter liegen weiter im Heute-Blatt.
// ============================================================================

@MainActor struct HomeView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    @State private var page: Int? = nil
    @State private var popID: String? = nil
    @State private var showSamples = false

    private var actions: LearnActions { return LearnActions(store: store, services: services, router: router) }

    var body: some View {
        Group {
            if let c = store.currentCourse, !c.units.isEmpty {
                pathContent(c)
            } else {
                emptyContent(store.currentCourse)
            }
        }
        .sheet(isPresented: $showSamples) { SampleCoursesSheet() }
    }

    // MARK: Leer

    private func emptyContent(_ c: Course?) -> some View {
        ScrollView {
            VStack(spacing: 14) {
                if c != nil { TopBar() }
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
        return WorldPathView(course: co, steps: all, current: cur,
                             onStart: { startStep($0, co) },
                             onEdit: { s in router.push(.unitEditor(co.id, s.unit.id)) },
                             onChest: { openChest($0) },
                             onLocked: { locked($0) },
                             onAdd: { router.present(.upload(firstCourse: false)) },
                             onToday: { openToday() },
                             tipText: { flitzTipText(all) })
            .id(co.id)
    }

    /// Serie in Gefahr ohne Winterschlaf: die Zeile führt direkt zum Rettungsblatt, sonst zu Heute.
    private func openToday() {
        services.feedback.play(.tap)
        if store.streakMood == .atRisk && store.freezes == 0 { router.sheet = .rescue } else { router.sheet = .today }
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
        withAnimation(.settle) { page = np }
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
            router.present(.chest(ChestLaunch(rarity: r.rarity, title: s.unit.title, xp: r.xp, extras: Chests.extras(r.rarity))))
        }
    }

    private func startStep(_ s: PathStep, _ co: Course) {
        popID = nil
        actions.startStep(s, co)
    }

    private static let generalTips = [
        "Fünf richtige in Folge, dann blitzt es.",
        "Truhen auf dem Weg gehen nach der halben Einheit auf.",
        "Jeden Tag ein bisschen hält die Flamme am Leben.",
        "Im Tab Üben kannst du mit Piks sprechen.",
        "Pilze gibt es für Lektionen und aus Truhen. Für \(AppStore.freezeCost) holt dir Piks einen Winterschlaf.",
        "Aus seltenen Truhen kommt ein Lichtstrahl: Deine XP zählen kurz ×1,5."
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
