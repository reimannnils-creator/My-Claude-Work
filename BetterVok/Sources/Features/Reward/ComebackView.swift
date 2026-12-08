import SwiftUI

// ============================================================================
// „Willkommen zurück“: die Serie ist gerissen. Ehrlich, ohne Schuldgefühl, ein klarer nächster Schritt.
// Erscheint höchstens einmal am Tag (store.markComebackShown) und nur, wenn die Serie mindestens 2 Tage lang war.
// ============================================================================

@MainActor struct ComebackView: View {
    let lostStreak: Int
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var actions: LearnActions { return LearnActions(store: store, services: services, router: router) }

    private var message: String {
        var t = "Deine Serie von \(lostStreak) Tagen ist gerissen. Das passiert jedem, der mal ein paar Tage Pause braucht."
        if store.maxStreak > lostStreak { t += " Deine längste Serie war \(store.maxStreak) Tage, die bleibt dir." }
        else { t += " Dein Rekord von \(store.maxStreak) Tagen bleibt dir." }
        return t
    }

    var body: some View {
        ZStack {
            Theme.paper.ignoresSafeArea()
            VStack(spacing: Space.m) {
                Spacer()
                ComebackArrival(reduceMotion: reduceMotion)
                Text("Schön, dass du wieder da bist").bvDisplay(30, relativeTo: .largeTitle).foregroundStyle(Theme.ink)
                    .multilineTextAlignment(.center)
                Text(message).bvFont(17, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center).frame(maxWidth: 440)
                Text("Eine Lektion reicht, und die Flamme brennt wieder.").bvFont(17, .heavy).foregroundStyle(Theme.orangeInk)
                    .multilineTextAlignment(.center).frame(maxWidth: 440)
                Spacer()
                VStack(spacing: Space.xs) {
                    ChunkyButton(wide: true, action: {
                        router.dismissCover()
                        router.tab = .learn
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { actions.startNextLesson() }
                    }, label: { Text("Eine Lektion starten") })
                    ChunkyButton(tone: .white, wide: true, action: { router.dismissCover() }, label: { Text("Erst mal umschauen") })
                }
                .frame(maxWidth: 440)
                .padding(.bottom, Space.s)
            }
            .padding(.horizontal, Space.l)
        }
        .onAppear {
            store.markComebackShown()
            withAnimation(.settle) { shown = true }
        }
    }
}


/// Piks kommt von links ins Bild gelaufen (quer auf vier Füßen), bremst ab und winkt dann (MascotView, Stimmung „wave“).
@MainActor private struct ComebackArrival: View {
    let reduceMotion: Bool
    @State private var start = Date()
    @State private var arrived = false

    var body: some View {
        TimelineView(.animation(paused: reduceMotion || arrived)) { ctx in
            let t = reduceMotion ? 9 : ctx.date.timeIntervalSince(start)
            let walk = Motion.easeOutCubic(t / 1.6)
            let swap = Motion.window(t, 1.45, 1.75)
            ZStack(alignment: .bottom) {
                if swap < 1 {
                    PiksQuerView(walking: t < 1.5, width: 210)
                        .offset(x: CGFloat(-1 + walk) * 300)
                        .opacity(1 - swap)
                }
                if swap > 0 {
                    MascotView(kind: .piks, mood: .wave, width: 190)
                        .opacity(swap)
                }
            }
            .frame(height: 190)
        }
        .task {
            guard !reduceMotion else { arrived = true; return }
            try? await Task.sleep(nanoseconds: 1_900_000_000)
            arrived = true
        }
    }
}
