import SwiftUI

// ============================================================================
// Lichtstrahl-Feier (v6, Aufbau wie Referenz 7481, eigenes Symbol „Lichtglas“):
// Lila-Verlauf #8554C7 → #7648BC → #5B33A7, aufsteigende Blasen (hellere Lila-Kreise mit Ring-Band und Glanzpunkt,
// manche mit Blitz), mittig das Lichtglas, „× 1,5“ groß in Weiß, Satz mit hervorgehobener Minutenzahl in Gold,
// weißer Knopf mit lila Lippe und lila Schrift unten rechts.
// Ablauf (docs/ANIMATIONEN.md): 0,10 s das Gefäß wird hochgeworfen, überschlägt sich einmal, wird bei 0,62 s gefangen (Stauchen),
// die Flüssigkeit schwappt nach (gedämpftes Pendeln) · 0,5 s goldener Zeitring zeichnet sich im Uhrzeigersinn · 0,9 s „× 1,5“ stempelt
// · 1,2 s Satz gleitet hoch.
// ============================================================================

@MainActor struct BoostCelebrationView: View {
    let minutes: Int
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var services: AppServices
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()

    var body: some View {
        ZStack {
            LinearGradient(colors: [Theme.boostTop, Theme.boostMid, Theme.boostBottom], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            bubbles.ignoresSafeArea()
            VStack(spacing: 18) {
                Spacer()
                // Lichtglas im Zeit-Ring: der goldene Ring füllt sich auf die geschenkten Minuten (Vollkreis = 30 Min.)
                TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                    let t = reduceMotion ? 9 : tl.date.timeIntervalSince(born)
                    let target = min(1, Double(minutes) / 30)
                    let fly = Motion.window(t, 0.1, 0.62)
                    let land = t >= 0.62 ? -0.18 * (1 - Motion.spring(t - 0.62, response: 0.3, damping: 0.4)) : (t > 0.1 ? 0.1 * (1 - fly) : 0)
                    let sq = Motion.squash(land)
                    let tl2 = max(0, t - 0.62)
                    let slosh = t < 0.62 ? 360 * Motion.easeInOutCubic(fly) : 9 * exp(-3 * tl2) * sin(2 * Double.pi * 1.6 * tl2) + 3 * Motion.noise(t * 0.6, 2)
                    let text = Motion.spring(t - 1.2, response: 0.5, damping: 0.78)
                    VStack(spacing: 18) {
                        ZStack {
                            Circle().stroke(Color.white.opacity(0.18), lineWidth: 12)
                            Circle().trim(from: 0, to: CGFloat(target * Motion.easeInOutCubic(Motion.window(t, 0.5, 1.6))))
                                .stroke(Theme.gold, style: StrokeStyle(lineWidth: 12, lineCap: .round))
                                .rotationEffect(.degrees(-90))
                            ArtIcon.il(BoostArt.name(minutes: minutes), 132)
                                .scaleEffect(x: CGFloat(sq.x), y: CGFloat(sq.y), anchor: .bottom)
                                .rotationEffect(.degrees(slosh), anchor: t < 0.62 ? .center : .bottom)
                                .offset(y: -CGFloat(Motion.arc(fly, 90)))
                                .opacity(t < 0.1 ? 0 : 1)
                        }
                        .frame(width: 210, height: 210)
                        StampIn(delay: 0.9) {
                            StickerText(text: "× 1,5", size: 56, outline: Theme.boostBottom)
                                .rotationEffect(.degrees(-4))
                        }
                        .padding(.top, -26)
                        (Text("Gut gemacht! In den nächsten ") + Text("\(minutes) Minuten").foregroundColor(Theme.gold) + Text(" zählen deine XP anderthalbfach."))
                            .bvFont(22, .black).foregroundStyle(.white).multilineTextAlignment(.center)
                            .frame(maxWidth: 480)
                            .opacity(Motion.clamp01(text * 1.4))
                            .offset(y: 16 * (1 - text))
                    }
                }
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
