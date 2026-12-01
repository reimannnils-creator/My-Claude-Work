import SwiftUI

// ============================================================================
// Startbild (v6, Aufbau wie Referenz 7474, Grund auf Wunsch weiß statt grün): mittig Piks' Gesicht von vorn (piks-face, ≈ 300 pt),
// unten die Wortmarke „better/vok“ in Grün. Ablauf (docs/ANIMATIONEN.md): das Gesicht kommt gestreckt von unten (0–0,32 s),
// hüpft einmal hoch und landet bei 0,6 s mit Stauchen; ab 0,55 s wächst die Wortmarke Buchstabe für Buchstabe aus der Grundlinie.
// Mit „Bewegung reduzieren“ ohne Ploppen.
// ============================================================================

@MainActor struct SplashView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var start = Date()

    var body: some View {
        ZStack {
            Theme.paper.ignoresSafeArea()
            GeometryReader { geo in
                let face = min(300, geo.size.width * 0.7)
                TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                    let t = reduceMotion ? 9 : tl.date.timeIntervalSince(start)
                    let rise = Motion.window(t, 0, 0.32)
                    let k = t < 0.32 ? 0.12 * (1 - rise) : (t < 0.6 ? 0.04 : -0.15 * (1 - Motion.spring(t - 0.6, response: 0.32, damping: 0.4)))
                    let sq = Motion.squash(k)
                    let y = (1 - Motion.easeOutCubic(rise)) * Double(geo.size.height) * 0.35 - Motion.arc(Motion.window(t, 0.32, 0.6), 22)
                    VStack(spacing: 0) {
                        Spacer()
                        SVGView(name: "piks-face", bleed: 0.04)
                            .frame(width: face, height: face)
                            .scaleEffect(x: CGFloat(sq.x), y: CGFloat(sq.y), anchor: .bottom)
                            .offset(y: CGFloat(y))
                            .opacity(t < 0 ? 0 : 1)
                        Spacer()
                        HStack(spacing: 0) {
                            ForEach(Array("better/vok".enumerated()), id: \.offset) { i, ch in
                                let e = Motion.spring(t - 0.55 - Double(i) * 0.045, response: 0.34, damping: 0.5)
                                Text(String(ch))
                                    .foregroundStyle(ch == "/" ? Theme.greenD : Theme.green)
                                    .scaleEffect(max(0.001, e), anchor: .bottom)
                                    .rotationEffect(.degrees(-12 * (1 - e)), anchor: .bottom)
                            }
                        }
                        .bvFont(52, .black, relativeTo: .largeTitle)
                        .padding(.bottom, max(40, geo.size.height * 0.08))
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("better vok")
        .onAppear { start = Date() }
    }
}
