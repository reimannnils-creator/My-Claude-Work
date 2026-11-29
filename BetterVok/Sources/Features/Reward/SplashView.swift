import SwiftUI

// ============================================================================
// Startbild (v6, Aufbau wie Referenz 7474): vollflächig Grün, mittig Piks' Gesicht von vorn (piks-face, ≈ 300 pt),
// unten die Wortmarke „better/vok“ in Weiß. Das Gesicht ploppt federnd auf, dann blendet alles weich aus.
// Mit „Bewegung reduzieren“ ohne Ploppen.
// ============================================================================

@MainActor struct SplashView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown = false

    var body: some View {
        ZStack {
            Color(hex: 0x58CC02).ignoresSafeArea()
            GeometryReader { geo in
                let face = min(300, geo.size.width * 0.7)
                VStack(spacing: 0) {
                    Spacer()
                    SVGView(name: "piks-face", bleed: 0.04)
                        .frame(width: face, height: face)
                        .scaleEffect(shown || reduceMotion ? 1 : 0.6)
                        .opacity(shown || reduceMotion ? 1 : 0)
                    Spacer()
                    HStack(spacing: 0) {
                        Text("better")
                        Text("/").foregroundStyle(Color(hex: 0xD7FFB8))
                        Text("vok")
                    }
                    .bvFont(52, .black, relativeTo: .largeTitle)
                    .foregroundStyle(.white)
                    .padding(.bottom, max(40, geo.size.height * 0.08))
                }
                .frame(maxWidth: .infinity)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("better vok")
        .onAppear {
            withAnimation(.spring(response: 0.5, dampingFraction: 0.6)) { shown = true }
        }
    }
}
