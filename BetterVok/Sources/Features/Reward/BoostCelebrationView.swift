import SwiftUI

// ============================================================================
// Lichtstrahl-Feier (v6, Aufbau wie Referenz 7481, eigenes Symbol „Lichtglas“):
// Lila-Verlauf #8554C7 → #7648BC → #5B33A7, aufsteigende Blasen (hellere Lila-Kreise mit Ring-Band und Glanzpunkt,
// manche mit Blitz), mittig das Lichtglas, „× 1,5“ groß in Weiß, Satz mit hervorgehobener Minutenzahl in Gold,
// weißer Knopf mit lila Lippe und lila Schrift unten rechts.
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
            LinearGradient(colors: [Theme.boostTop, Theme.boostMid, Theme.boostBottom], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            bubbles.ignoresSafeArea()
            VStack(spacing: 18) {
                Spacer()
                ArtIcon.il("jar", 150)
                    .scaleEffect(shown || reduceMotion ? 1 : 0.4, anchor: .bottom)
                    .rotationEffect(.degrees(shown || reduceMotion ? 0 : -14))
                Text("× 1,5")
                    .bvFont(52, .black, relativeTo: .largeTitle)
                    .foregroundStyle(.white)
                    .scaleEffect(shown || reduceMotion ? 1 : 1.6)
                    .opacity(shown || reduceMotion ? 1 : 0)
                (Text("Gut gemacht! In den nächsten ") + Text("\(minutes) Minuten").foregroundColor(Theme.gold) + Text(" zählen deine XP anderthalbfach."))
                    .bvFont(22, .black).foregroundStyle(.white).multilineTextAlignment(.center)
                    .frame(maxWidth: 480)
                    .opacity(shown || reduceMotion ? 1 : 0)
                    .offset(y: shown || reduceMotion ? 0 : 12)
                Spacer()
            }
            .padding(.horizontal, 24)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            HStack {
                Spacer(minLength: 0)
                ChunkyButton(tone: .custom(base: .white, lip: Color(hex: 0xDFD6EE), text: Theme.purple), wide: true, action: {
                    services.feedback.play(.tap)
                    router.dismissCover()
                }, label: { Text("Weiter") })
                .frame(maxWidth: 343)
            }
            .padding(.horizontal, 24).padding(.bottom, 16)
            .frame(maxWidth: Theme.columnWide).frame(maxWidth: .infinity)
        }
        .environment(\.colorScheme, .light)
        .onAppear {
            born = Date()
            services.feedback.play(.boost)
            withAnimation(.spring(response: 0.55, dampingFraction: 0.6).delay(0.1)) { shown = true }
        }
        .accessibilityElement(children: .contain)
    }

    /// Aufsteigende Blasen: hellere Lila-Kreise (15–30 %), dickes helleres Ring-Band, Glanzpunkt oben rechts,
    /// jede dritte mit Blitz; 40–230 pt, an den Rändern angeschnitten.
    private var bubbles: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { tl in
            let t = reduceMotion ? 0 : tl.date.timeIntervalSince(born)
            Canvas { ctx, size in
                var rng = SeededRandom(seed: 1481)
                let fillC = Color(hex: 0xA070D7)
                let ringC = Color(hex: 0x9562D1)
                let boltC = Color(hex: 0xB58BE5)
                for i in 0..<14 {
                    let speed = rng.range(10, 26)
                    let r = rng.range(20, 115)
                    let x = rng.range(-0.05, 1.05) * Double(size.width)
                    let span = Double(size.height) + 2 * r
                    let start = rng.range(0, 1) * span
                    var y = (start - t * speed).truncatingRemainder(dividingBy: span)
                    if y < 0 { y += span }
                    let cy = y - r
                    let sway = 8 * sin(t * 0.5 + Double(i))
                    let rect = CGRect(x: x + sway - r, y: cy - r, width: 2 * r, height: 2 * r)
                    let alpha = rng.range(0.15, 0.3)
                    ctx.fill(Path(ellipseIn: rect), with: .color(fillC.opacity(alpha)))
                    ctx.stroke(Path(ellipseIn: rect.insetBy(dx: r * 0.07, dy: r * 0.07)), with: .color(ringC.opacity(alpha + 0.12)), lineWidth: r * 0.14)
                    ctx.fill(Path(ellipseIn: CGRect(x: rect.midX + r * 0.36, y: rect.minY + r * 0.3, width: r * 0.2, height: r * 0.2)),
                             with: .color(Color.white.opacity(alpha + 0.1)))
                    if i % 3 == 0 {
                        let s = r * 0.5
                        var b = Path()
                        b.move(to: CGPoint(x: rect.midX + s * 0.12, y: rect.midY - s * 0.5))
                        b.addLine(to: CGPoint(x: rect.midX - s * 0.32, y: rect.midY + s * 0.08))
                        b.addLine(to: CGPoint(x: rect.midX - s * 0.02, y: rect.midY + s * 0.08))
                        b.addLine(to: CGPoint(x: rect.midX - s * 0.12, y: rect.midY + s * 0.5))
                        b.addLine(to: CGPoint(x: rect.midX + s * 0.32, y: rect.midY - s * 0.08))
                        b.addLine(to: CGPoint(x: rect.midX + s * 0.02, y: rect.midY - s * 0.08))
                        b.closeSubpath()
                        ctx.fill(b, with: .color(boltC.opacity(min(1, alpha + 0.35))))
                    }
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}
