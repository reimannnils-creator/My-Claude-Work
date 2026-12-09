import SwiftUI

// ============================================================================
// Lichtstrahl-Feier (v6, Aufbau wie Referenz 7481, eigenes Symbol „Lichtglas“):
// Lila-Verlauf #8554C7 → #7648BC → #5B33A7, aufsteigende Blasen (hellere Lila-Kreise mit Ring-Band und Glanzpunkt,
// manche mit Blitz), mittig das Röhrchen (kein Ring mehr, Referenz 7691), „x 1,5“ schlicht in Weiß, Satz mit Minutenzahl in Gold,
// weißer Knopf mit lila Lippe und lila Schrift unten rechts. Variante „Komm morgen wieder“ (Referenz 7706): rundes Glas + Schloss-Pille.
// Ablauf (docs/ANIMATIONEN.md): 0,10 s das Gefäß wird hochgeworfen, überschlägt sich einmal, wird bei 0,62 s gefangen (Stauchen),
// die Flüssigkeit schwappt nach (gedämpftes Pendeln) · 0,9 s „x 1,5“ stempelt · 1,2 s Satz gleitet hoch.
// ============================================================================

@MainActor struct BoostCelebrationView: View {
    let minutes: Int
    /// nil = Lichtstrahl läuft sofort (Referenz 7691). Zahl = „Komm morgen wieder“ (Referenz 7706): rundes Glas, Schloss mit Wartezeit.
    var lockedHours: Int? = nil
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
                // Glas: wird hochgeworfen, überschlägt sich, wird gefangen (Stauchen), die Flüssigkeit schwappt nach
                TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                    let t = reduceMotion ? 9 : tl.date.timeIntervalSince(born)
                    let fly = Motion.window(t, 0.1, 0.62)
                    let land = t >= 0.62 ? -0.18 * (1 - Motion.spring(t - 0.62, response: 0.3, damping: 0.4)) : (t > 0.1 ? 0.1 * (1 - fly) : 0)
                    let sq = Motion.squash(land)
                    let tl2 = max(0, t - 0.62)
                    let slosh = t < 0.62 ? 360 * Motion.easeInOutCubic(fly) : 9 * exp(-3 * tl2) * sin(2 * Double.pi * 1.6 * tl2) + 3 * Motion.noise(t * 0.6, 2)
                    let text = Motion.spring(t - 1.2, response: 0.5, damping: 0.78)
                    let pill = Motion.spring(t - 0.95, response: 0.4, damping: 0.7)
                    VStack(spacing: 14) {
                        ZStack(alignment: .bottom) {
                            ArtIcon.il(lockedHours == nil ? BoostArt.name(minutes: minutes) : "flask-15", lockedHours == nil ? 150 : 170)
                                .scaleEffect(x: CGFloat(sq.x), y: CGFloat(sq.y), anchor: .bottom)
                                .rotationEffect(.degrees(slosh), anchor: t < 0.62 ? .center : .bottom)
                                .offset(y: -CGFloat(Motion.arc(fly, 90)))
                                .opacity(t < 0.1 ? 0 : 1)
                                .frame(maxWidth: .infinity)
                            if let h = lockedHours {
                                lockPill(hours: h)
                                    .scaleEffect(CGFloat(max(0.01, pill)))
                                    .opacity(Motion.clamp01(pill * 1.5))
                                    .offset(y: 8)
                            }
                        }
                        .frame(height: lockedHours == nil ? 160 : 180)
                        if lockedHours == nil {
                            // „x 1,5“: schlichte weiße Zahl, ohne Aufkleber-Umriss (Referenz 7691)
                            StampIn(delay: 0.9) {
                                Text("x 1,5").bvFont(46, .black).foregroundStyle(.white)
                            }
                        }
                        Group {
                            if lockedHours == nil {
                                Text("Gut gemacht! Verdiene in den nächsten ") + Text("\(minutes) Minuten").foregroundColor(Theme.gold) + Text(" zusätzliche XP.")
                            } else {
                                Text("Komm ") + Text("morgen").foregroundColor(Theme.gold) + Text(" wieder und nutze diesen Lichtstrahl!")
                            }
                        }
                        .bvFont(19, .heavy).foregroundStyle(.white).multilineTextAlignment(.center)
                        .frame(maxWidth: 680)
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

    /// Graue Schloss-Pille mit weißem Rand (Referenz 7706): „4 Std.“
    private func lockPill(hours: Int) -> some View {
        HStack(spacing: 5) {
            Image(systemName: "lock.fill").font(.system(size: 12, weight: .black))
            Text("\(hours) Std.").bvFont(14, .black, relativeTo: .footnote)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 11).padding(.vertical, 4)
        .background(Capsule(style: .continuous).fill(Color(hex: 0x777777)))
        .overlay(Capsule(style: .continuous).strokeBorder(Color.white.opacity(0.85), lineWidth: 2))
        .accessibilityLabel("Gesperrt, noch \(hours) Stunden")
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
                    let alpha = rng.range(0.2, 0.36)
                    // Scheibe, hellerer Randring, großer Glanzfleck oben rechts (Referenz 7691/7706)
                    ctx.fill(Path(ellipseIn: rect), with: .color(fillC.opacity(alpha)))
                    ctx.stroke(Path(ellipseIn: rect.insetBy(dx: r * 0.05, dy: r * 0.05)), with: .color(ringC.opacity(alpha + 0.1)), lineWidth: r * 0.1)
                    ctx.fill(Path(ellipseIn: CGRect(x: rect.midX + r * 0.18, y: rect.minY + r * 0.2, width: r * 0.36, height: r * 0.36)),
                             with: .color(Color.white.opacity(alpha * 0.8)))
                    if i % 3 == 0 {
                        // Blitz: groß und gefüllt, leicht nach links gekippt
                        let s = r * 0.95
                        var b = Path()
                        b.move(to: CGPoint(x: rect.midX + s * 0.14, y: rect.midY - s * 0.5))
                        b.addLine(to: CGPoint(x: rect.midX - s * 0.34, y: rect.midY + s * 0.1))
                        b.addLine(to: CGPoint(x: rect.midX - s * 0.04, y: rect.midY + s * 0.1))
                        b.addLine(to: CGPoint(x: rect.midX - s * 0.14, y: rect.midY + s * 0.5))
                        b.addLine(to: CGPoint(x: rect.midX + s * 0.34, y: rect.midY - s * 0.1))
                        b.addLine(to: CGPoint(x: rect.midX + s * 0.04, y: rect.midY - s * 0.1))
                        b.closeSubpath()
                        ctx.fill(b, with: .color(boltC.opacity(min(1, alpha + 0.45))))
                    }
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}
