import SwiftUI

// ============================================================================
// Lichtstrahl-Feier (v3): eigener Vollbild-Moment, wenn eine Truhe ×1,5 XP auf Zeit schenkt.
// v5 lila wie der Lichtstrahl im Laden und am Weg. Licht von oben, aufsteigende Lichtkugeln mit Blitzen, große Zahl „×1,5“, ein klarer Satz, ein Knopf.
// ============================================================================

@MainActor struct BoostCelebrationView: View {
    let minutes: Int
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var services: AppServices
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown = false
    @State private var born = Date()

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0xB07CF5), Color(hex: 0x8E52E6), Color(hex: 0x6A33C2)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            // Lichtkegel von oben
            RadialGradient(colors: [Color.white.opacity(0.55), Color.white.opacity(0)], center: UnitPoint(x: 0.5, y: 0), startRadius: 10, endRadius: 520)
                .ignoresSafeArea()
            orbs.ignoresSafeArea()
            VStack(spacing: Space.m) {
                Spacer()
                ZStack {
                    LightningBurst(bolts: 7, arcs: 2, inner: 0.24, outer: 0.7, gold: true)
                        .frame(width: 260, height: 260)
                    ArtIcon.il("bolt", 120)
                        .scaleEffect(shown || reduceMotion ? 1 : 0.4)
                        .rotationEffect(.degrees(shown ? 0 : -25))
                }
                BubbleText(text: "×1,5", size: 64, fill: .white, stroke: Color(hex: 0x8E52E6), deep: Color(hex: 0x4E2296))
                    .scaleEffect(shown || reduceMotion ? 1 : 1.8)
                    .opacity(shown ? 1 : 0)
                (Text("Lichtstrahl! In den nächsten ") + Text("\(minutes) Minuten").foregroundColor(Color(hex: 0xFFD84A)) + Text(" zählen deine XP anderthalbfach."))
                    .bvFont(20, .heavy).foregroundStyle(.white).multilineTextAlignment(.center)
                    .frame(maxWidth: 460)
                    .opacity(shown ? 1 : 0)
                Spacer()
                ChunkyButton(tone: .white, wide: true, action: {
                    services.feedback.play(.tap)
                    router.dismissCover()
                }, label: { Text("Weiter") })
                .frame(maxWidth: 440)
                .padding(.bottom, Space.m)
            }
            .padding(.horizontal, Space.l)
        }
        .environment(\.colorScheme, .light)
        .onAppear {
            born = Date()
            services.feedback.play(.boost)
            withAnimation(.spring(response: 0.55, dampingFraction: 0.6).delay(0.1)) { shown = true }
        }
        .accessibilityElement(children: .contain)
    }

    /// Aufsteigende Lichtkugeln, manche mit kleinem Blitz.
    private var orbs: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { tl in
            let t = tl.date.timeIntervalSince(born)
            Canvas { ctx, size in
                var rng = SeededRandom(seed: 99)
                for i in 0..<16 {
                    let speed = rng.range(18, 46)
                    let r = rng.range(14, 70)
                    let x = rng.range(0, 1) * Double(size.width)
                    let start = rng.range(0, 1) * Double(size.height + 200)
                    let y = (start - t * speed).truncatingRemainder(dividingBy: Double(size.height) + 200)
                    let yy = y < -100 ? y + Double(size.height) + 200 : y
                    let sway = 14 * sin(t * 0.6 + Double(i))
                    let rect = CGRect(x: x + sway - r, y: yy - r, width: 2 * r, height: 2 * r)
                    ctx.fill(Path(ellipseIn: rect), with: .color(.white.opacity(0.13)))
                    ctx.fill(Path(ellipseIn: rect.insetBy(dx: r * 0.18, dy: r * 0.18)), with: .color(.white.opacity(0.08)))
                    if i % 3 == 0 {
                        ctx.fill(Path(ellipseIn: CGRect(x: rect.midX - r * 0.42, y: rect.minY + r * 0.2, width: r * 0.34, height: r * 0.34)), with: .color(.white.opacity(0.22)))
                    }
                }
            }
        }
        .allowsHitTesting(false)
    }
}
