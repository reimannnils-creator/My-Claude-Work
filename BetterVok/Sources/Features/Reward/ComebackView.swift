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
                MascotView(kind: .piks, mood: .sad, width: 190)
                    .scaleEffect(shown || reduceMotion ? 1 : 0.85)
                    .opacity(shown || reduceMotion ? 1 : 0)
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
