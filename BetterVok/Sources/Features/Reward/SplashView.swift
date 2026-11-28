import SwiftUI

// ============================================================================
// Startbild: Piks, Wortmarke, der Satz. Kurz (1,5 s), blendet weich aus. Mit „Bewegung reduzieren“ nur 0,6 s und ohne Zoom.
// ============================================================================

@MainActor struct SplashView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown = false

    var body: some View {
        ZStack {
            Theme.paper.ignoresSafeArea()
            VStack(spacing: Space.m) {
                MascotView(kind: .piks, mood: .happy, width: 150)
                    .scaleEffect(shown || reduceMotion ? 1 : 0.8)
                HStack(spacing: 0) {
                    Text("better").foregroundStyle(Theme.ink)
                    Text("/").foregroundStyle(Theme.green)
                    Text("vok").foregroundStyle(Theme.ink)
                }
                .bvDisplay(46, relativeTo: .largeTitle)
                (Text("Lerne ") + Text("deinen").italic().fontWeight(.heavy) + Text(" Schulstoff."))
                    .bvFont(19, .bold).foregroundStyle(Theme.wolf)
            }
            .opacity(shown || reduceMotion ? 1 : 0)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("better vok. Lerne deinen Schulstoff.")
        .onAppear { withAnimation(.settle) { shown = true } }
    }
}
