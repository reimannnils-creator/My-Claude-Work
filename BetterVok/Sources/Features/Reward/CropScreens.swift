import SwiftUI

// ============================================================================
// Bildschirme nach den Ausschnitten (v10): gleiche Rundungen, Figuren, Grafik und Stimmung wie die Vorlagen, aber im Wald-Schema
// (eigene Tiere, Pilze als Währung, Lichtstrahl in Lila).
//   LessonDoneSplash    Lektion fertig (7688): schräge Grünbänder, Schaumfinger-Jubel, gelbe Schrift
//   AccuracyResultView  Erfolgsquote (7646): Gelb mit hellen Bändern, große weiße Prozentzahl, staunende Figur
//   DoubleXPOfferView   Gold-Angebot (7664): Schwarz, Goldfigur über Münze, goldener Knopf
//   CometProgressView   Komet-Balken (7699): dunkel, Kennzeichen + große Zahl, Balken mit Kometenspitze
//   MagicSpeechBubble   Dunkle Sprechblase mit Verlaufsfigur (7702), MagicTile (7673)
//   MagicGroupScene     Vier Tiere im Verlaufsanzug auf blauem Grund (7674)
//   GroupStreakView     Serie in der Gruppe (7620)
// Alle Bewegungen laufen über Motion-Federn (docs/ANIMATIONEN.md) und stehen bei „Bewegung reduzieren“ am Endpunkt.
// ============================================================================

// MARK: - Bausteine

/// Vierzackiges Funkeln, atmet leicht.
struct Twinkle: View {
    var size: CGFloat = 22
    var color: Color = .white
    var phase: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { tl in
            let t = reduceMotion ? 0 : tl.date.timeIntervalSinceReferenceDate
            let k = 0.82 + 0.18 * sin(t * 2.2 + phase)
            SparkShape().fill(color)
                .frame(width: size, height: size)
                .scaleEffect(CGFloat(k))
                .rotationEffect(.degrees(reduceMotion ? 0 : 6 * sin(t * 1.3 + phase)))
        }
        .accessibilityHidden(true)
    }
}

/// Figur mit weißem Aufkleberand (Referenz 7674, 7688): Silhouette aus sechzehn versetzten, weiß gefärbten Kopien.
@MainActor struct RimmedMascot: View {
    var kind: CharacterKind = .piks
    var mood: MascotMood = .idle
    var style: MascotStyle = .normal
    var width: CGFloat = 160
    var rim: CGFloat = 5
    var rimColor: Color = .white
    var animated = true

    var body: some View {
        ZStack {
            ForEach(0..<16, id: \.self) { i in
                let a = Double(i) / 16 * 2 * Double.pi
                MascotView(kind: kind, mood: mood, style: style, width: width, animated: false, autoBlink: false)
                    .brightness(1)
                    .colorMultiply(rimColor)
                    .offset(x: CGFloat(cos(a)) * rim, y: CGFloat(sin(a)) * rim)
            }
            MascotView(kind: kind, mood: mood, style: style, width: width, animated: animated)
        }
        .frame(width: width, height: width)
    }
}

/// Untere Leiste der Vollbild-Seiten (Referenzen 7646, 7664): feine Linie, links Textknopf, rechts der Hauptknopf (55–80 % der Breite).
@MainActor struct CropBottomBar<Right: View>: View {
    var leftTitle: String
    var leftColor: Color
    var line: Color
    var onLeft: () -> Void
    @ViewBuilder var right: () -> Right

    var body: some View {
        VStack(spacing: 0) {
            Rectangle().fill(line).frame(height: 2)
            HStack(spacing: 24) {
                Button(action: onLeft) {
                    Text(leftTitle).bvFont(15, .black).tracking(0.8).textCase(.uppercase)
                        .foregroundStyle(leftColor)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                right().frame(maxWidth: .infinity)
            }
            .padding(.horizontal, 24).padding(.top, 14).padding(.bottom, 12)
            .frame(maxWidth: Theme.columnWide).frame(maxWidth: .infinity)
        }
    }
}

// MARK: - Lektion fertig (7688)

/// Schräges Band über die ganze Breite (Steigung `rise` über die Breite), `dx` schiebt es seitlich ein.
private func cropBand(_ ctx: inout GraphicsContext, w: CGFloat, y0: CGFloat, y1: CGFloat, rise: CGFloat, dx: CGFloat, color: Color) {
    var p = Path()
    p.move(to: CGPoint(x: -40 + dx, y: y0 + rise * 0.03))
    p.addLine(to: CGPoint(x: w + 40 + dx, y: y0 - rise * 1.03))
    p.addLine(to: CGPoint(x: w + 40 + dx, y: y1 - rise * 1.03))
    p.addLine(to: CGPoint(x: -40 + dx, y: y1 + rise * 0.03))
    p.closeSubpath()
    ctx.fill(p, with: .color(color))
}

@MainActor struct LessonDoneSplash: View {
    var title: String = "Lektion fertig"
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()

    var body: some View {
        GeometryReader { g in
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = reduceMotion ? 9 : tl.date.timeIntervalSince(born)
                let slide = 1 - Motion.easeOutCubic(Motion.window(t, 0, 0.5))
                let pop = Motion.spring(t - 0.12, response: 0.5, damping: 0.52)
                let txt = Motion.spring(t - 0.6, response: 0.45, damping: 0.6)
                let wag = reduceMotion ? 0 : 2.5 * sin(t * 3.2)
                let w = g.size.width
                let h = g.size.height
                let figW = min(w * 0.5, 440)
                ZStack {
                    Color.white
                    Canvas { ctx, size in
                        let rise = size.width * 0.215
                        let dx = -size.width * 0.35 * slide
                        cropBand(&ctx, w: size.width, y0: size.height * 0.27, y1: size.height * 0.82, rise: rise, dx: dx, color: Color(hex: 0xD6FEB7))
                        cropBand(&ctx, w: size.width, y0: size.height * 0.37, y1: size.height * 0.74, rise: rise, dx: dx * 1.2, color: Color(hex: 0xA4EC6D))
                        // helle Fahrtstreifen
                        cropBand(&ctx, w: size.width, y0: size.height * 0.40, y1: size.height * 0.425, rise: rise, dx: dx * 1.5 + size.width * 0.06, color: Color.white.opacity(0.55))
                        cropBand(&ctx, w: size.width, y0: size.height * 0.56, y1: size.height * 0.575, rise: rise, dx: dx * 1.4 + size.width * 0.12, color: Color.white.opacity(0.45))
                    }
                    RimmedMascot(kind: .piks, mood: .foam, width: figW, rim: 6, rimColor: Color(hex: 0xD6FEB7), animated: false)
                        .scaleEffect(CGFloat(max(0.01, pop)))
                        .rotationEffect(.degrees(wag))
                        .position(x: w * 0.5, y: h * 0.36)
                    Text(title)
                        .bvFont(min(76, w * 0.085), .black).tracking(-0.8)
                        .foregroundStyle(Theme.gold)
                        .multilineTextAlignment(.center)
                        .frame(width: min(w * 0.5, 420))
                        .scaleEffect(CGFloat(0.8 + 0.2 * min(1.05, txt)))
                        .opacity(Motion.clamp01(txt * 1.5))
                        .position(x: w * 0.5, y: h * 0.82)
                    ForEach(0..<6, id: \.self) { i in
                        let xs: [CGFloat] = [0.33, 0.62, 0.33, 0.645, 0.2, 0.78]
                        let ys: [CGFloat] = [0.72, 0.70, 0.77, 0.76, 0.62, 0.66]
                        RoundedRectangle(cornerRadius: i % 2 == 0 ? 6 : 3, style: .continuous)
                            .fill(Color(hex: 0xFFE070))
                            .frame(width: i % 2 == 0 ? 36 : 18, height: i % 2 == 0 ? 36 : 18)
                            .rotationEffect(.degrees(i % 2 == 0 ? 10 : 45))
                            .scaleEffect(CGFloat(Motion.spring(t - 0.7 - Double(i) * 0.05, response: 0.4, damping: 0.5)))
                            .position(x: w * xs[i], y: h * ys[i])
                    }
                }
            }
        }
        .ignoresSafeArea()
        .onAppear { born = Date() }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
    }
}

// MARK: - Erfolgsquote (7646)

@MainActor struct AccuracyResultView: View {
    let percent: Int
    let words: Int
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()
    @State private var share: SharePayload? = nil

    private let ink = Color(hex: 0x894557)

    var body: some View {
        ZStack {
            Color(hex: 0xFFC800).ignoresSafeArea()
            Canvas { ctx, size in
                // 45°-Bänder, nach rechts heller (Referenz: #FFD649 → #FFE171)
                let h = size.height
                let bands: [(CGFloat, CGFloat, UInt32)] = [(0.30, 0.38, 0xFFD13A), (0.52, 0.68, 0xFFD649), (0.86, 1.18, 0xFFDE63)]
                for b in bands {
                    let k0 = size.width * b.0
                    let k1 = size.width * b.1
                    var p = Path()
                    p.move(to: CGPoint(x: k0, y: 0))
                    p.addLine(to: CGPoint(x: k1, y: 0))
                    p.addLine(to: CGPoint(x: k1 - h, y: h))
                    p.addLine(to: CGPoint(x: k0 - h, y: h))
                    p.closeSubpath()
                    ctx.fill(p, with: .color(Color(hex: b.2)))
                }
            }
            .ignoresSafeArea()
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = reduceMotion ? 9 : tl.date.timeIntervalSince(born)
                let count = Int((Double(percent) * Motion.easeOutCubic(Motion.window(t, 0.15, 1.1))).rounded())
                let pop = Motion.spring(t - 0.45, response: 0.5, damping: 0.55)
                let txt = Motion.spring(t - 0.9, response: 0.45, damping: 0.75)
                let bob = reduceMotion ? 0 : 6 * sin(t * 2.0)
                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    ZStack {
                        Twinkle(size: 26, color: Color(hex: 0xFFE9A0), phase: 0).offset(x: -60, y: -250)
                        Twinkle(size: 28, color: .white, phase: 1.5).offset(x: 230, y: -190)
                        Twinkle(size: 28, color: .white, phase: 3).offset(x: -190, y: -20)
                        VStack(spacing: -6) {
                            HStack(alignment: .firstTextBaseline, spacing: 2) {
                                Text("\(count)").bvDisplay(160, weight: .black).foregroundStyle(.white).monospacedDigit()
                                Text("%").bvDisplay(84, weight: .black).foregroundStyle(.white)
                            }
                            .scaleEffect(CGFloat(0.9 + 0.1 * min(1.1, Motion.spring(t - 0.1, response: 0.5, damping: 0.5))))
                            MascotView(kind: .piks, mood: .awe, width: 250)
                                .scaleEffect(CGFloat(max(0.01, pop)))
                                .offset(y: CGFloat(bob))
                        }
                    }
                    .frame(height: 470)
                    VStack(spacing: 10) {
                        Text("Du fegst heute ja nur so durch deine Lektionen!")
                            .bvFont(24, .black, relativeTo: .title2).foregroundStyle(ink)
                        (Text("Du hast ") + Text("\(words)").bold() + Text(" Wörter geübt mit einer Erfolgsquote von ") + Text("\(percent) %").bold() + Text("!"))
                            .bvFont(19, .medium, relativeTo: .body).foregroundStyle(ink)
                    }
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 24)
                    .opacity(Motion.clamp01(txt * 1.4))
                    .offset(y: 14 * CGFloat(1 - txt))
                    Spacer(minLength: 0)
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            CropBottomBar(leftTitle: "Weiter", leftColor: .white, line: Color(hex: 0xE5A800), onLeft: { router.dismissCover() }) {
                ChunkyButton(tone: .custom(base: .white, lip: Color(hex: 0xF0C94A), text: Color(hex: 0xE5A100)), wide: true, action: {
                    share = SharePayload(title: "\(percent) %", subtitle: "\(words) Wörter geübt",
                                         stats: [("Wörter", "\(words)"), ("Erfolgsquote", "\(percent) %")],
                                         streak: store.streak, name: store.profile.displayName)
                }, label: { Text("Weitererzählen") })
            }
        }
        .sheet(item: $share) { p in ShareCardSheet(payload: p) }
        .environment(\.colorScheme, .light)
        .onAppear {
            born = Date()
            services.feedback.play(.win)
        }
    }
}

// MARK: - Gold-Angebot (7664)

@MainActor struct DoubleXPOfferView: View {
    let xp: Int
    var onStart: () -> Void = {}
    var onLater: () -> Void = {}
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            RadialGradient(colors: [Color(hex: 0x6B4A00).opacity(0.75), Color(hex: 0x2B1D00).opacity(0.35), .clear],
                           center: .center, startRadius: 4, endRadius: 330)
                .frame(width: 700, height: 700).offset(y: -40)
                .allowsHitTesting(false)
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = reduceMotion ? 9 : tl.date.timeIntervalSince(born)
                let rise = Motion.spring(t - 0.1, response: 0.6, damping: 0.6)
                let bob = reduceMotion ? 0 : 7 * sin(t * 1.9)
                let txt = Motion.spring(t - 0.7, response: 0.45, damping: 0.75)
                VStack(spacing: 22) {
                    Spacer(minLength: 0)
                    ZStack {
                        goldCoin.offset(y: 118)
                        MascotView(kind: .piks, mood: .glow, style: .gold, width: 250)
                            .scaleEffect(CGFloat(max(0.01, rise)))
                            .offset(y: CGFloat(bob) - 22)
                        Twinkle(size: 22, color: .white, phase: 0).offset(x: 108, y: -110)
                        Twinkle(size: 28, color: .white, phase: 1.7).offset(x: -140, y: 70)
                        Twinkle(size: 26, color: .white, phase: 3.1).offset(x: 112, y: 62)
                    }
                    .frame(width: 360, height: 330)
                    (Text("Mach diese Lektion, um ") + Text("doppelte XP").foregroundColor(Theme.gold) + Text(" zu verdienen!"))
                        .bvFont(24, .heavy, relativeTo: .title2).foregroundStyle(.white).multilineTextAlignment(.center)
                        .padding(.horizontal, 24)
                        .opacity(Motion.clamp01(txt * 1.4))
                        .offset(y: 12 * CGFloat(1 - txt))
                    Spacer(minLength: 0)
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            CropBottomBar(leftTitle: "Vielleicht später", leftColor: .white, line: Color.white.opacity(0.22), onLeft: onLater) {
                ChunkyButton(tone: .custom(base: Color(hex: 0xFED600), lip: Color(hex: 0xFEC600), text: Color(hex: 0x7A4A00)), wide: true, action: onStart,
                             label: { Text("Anfangen +\(xp) XP") })
                    .shineSweep(true, period: 2.6, opacity: 0.5)
            }
        }
        .environment(\.colorScheme, .dark)
        .onAppear { born = Date() }
    }

    /// Goldmünze mit Haken (flach, eine Lichtstufe): Kantenscheibe unten, Fläche oben, heller Streifen, brauner Haken.
    private var goldCoin: some View {
        ZStack {
            Ellipse().fill(Color(hex: 0xE59A00)).frame(width: 232, height: 84).offset(y: 14)
            Ellipse().fill(Color(hex: 0xF2B600)).frame(width: 232, height: 84).offset(y: 7)
            Ellipse().fill(Color(hex: 0xFFD21A)).frame(width: 232, height: 84)
            Ellipse().fill(Color(hex: 0xFFE24A)).frame(width: 200, height: 66).offset(y: -1)
            Ellipse().fill(Color(hex: 0xFFD21A)).frame(width: 176, height: 56).offset(y: 1)
            CheckShape().stroke(Color(hex: 0xA86200), style: StrokeStyle(lineWidth: 11, lineCap: .round, lineJoin: .round))
                .frame(width: 66, height: 28).offset(y: 2)
        }
        .frame(width: 240, height: 110)
        .accessibilityHidden(true)
    }
}

/// Haken als flache Form (in die Münzfläche gelegt).
struct CheckShape: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.midY - r.height * 0.1))
        p.addLine(to: CGPoint(x: r.minX + r.width * 0.36, y: r.maxY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
        return p
    }
}

// MARK: - Komet-Balken (7699)

@MainActor struct CometProgressView: View {
    var emblem: String = "leaf"
    var title: String = "60,0"
    var low: String = "60,0"
    var high: String = "60,1"
    var from: Double = 0.02
    var to: Double = 0.36
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()

    var body: some View {
        ZStack {
            Color(hex: 0x131F24).ignoresSafeArea()
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = reduceMotion ? 9 : tl.date.timeIntervalSince(born)
                let fly = Motion.spring(t - 0.05, response: 0.7, damping: 0.65)
                let bob = reduceMotion ? 0 : 8 * sin(t * 1.7)
                let tilt = reduceMotion ? 0 : 2.5 * sin(t * 1.2)
                let fill = from + (to - from) * Motion.easeInOutCubic(Motion.window(t, 0.6, 2.2))
                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    MascotView(kind: .piks, mood: .smug, width: 260)
                        .scaleEffect(CGFloat(max(0.01, fly)))
                        .rotationEffect(.degrees(tilt))
                        .offset(y: CGFloat(bob))
                    Spacer().frame(height: 84)
                    HStack(spacing: 22) {
                        ZStack {
                            RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.white)
                            RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Color(hex: 0xD9E0E3), lineWidth: 3)
                            ArtIcon.il(emblem, 54)
                        }
                        .frame(width: 112, height: 88)
                        Text(title).bvDisplay(112, weight: .black).foregroundStyle(Color(hex: 0xF1F7FB)).monospacedDigit()
                    }
                    HStack(spacing: 14) {
                        Text(low).bvFont(15, .black).foregroundStyle(.white)
                        cometBar(fill: fill, time: t)
                            .frame(width: 590, height: 56)
                        Text(high).bvFont(15, .black).foregroundStyle(.white)
                    }
                    .padding(.top, 30)
                    Spacer(minLength: 0)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 20)
            }
        }
        .environment(\.colorScheme, .dark)
        .onAppear { born = Date() }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Fortschritt \(title)")
    }

    /// Grau-blaue Schiene, darauf der Balken: Grün → Gelb mit gelbem Rand, vorn eine Pfeilspitze und ein weißer Funke.
    private func cometBar(fill: Double, time: Double) -> some View {
        GeometryReader { g in
            let w = g.size.width
            let barH: CGFloat = 34
            let x = max(barH, w * CGFloat(fill))
            ZStack(alignment: .leading) {
                Capsule(style: .continuous).fill(Color(hex: 0x37454E)).frame(width: w, height: barH)
                Capsule(style: .continuous)
                    .fill(LinearGradient(colors: [Color(hex: 0x57CB02), Color(hex: 0xC6EE20), Color(hex: 0xFEE500)], startPoint: .leading, endPoint: .trailing))
                    .frame(width: x, height: barH)
                    .overlay(Capsule(style: .continuous).strokeBorder(Color(hex: 0xFEE500), lineWidth: 4))
                // heller Lichtschweif im Balken
                Capsule(style: .continuous)
                    .fill(LinearGradient(colors: [Color.white.opacity(0), Color.white.opacity(0.75)], startPoint: .leading, endPoint: .trailing))
                    .frame(width: max(0, x - 40), height: 6).offset(x: 14)
                // Pfeilspitze
                CometTip().fill(Color(hex: 0xFEE500)).frame(width: 52, height: 56).offset(x: x - 26)
                RadialGradient(colors: [Color(hex: 0xFFF7A0).opacity(0.9), .clear], center: .center, startRadius: 1, endRadius: 30)
                    .frame(width: 60, height: 60).offset(x: x - 30)
                SparkShape().fill(Color.white).frame(width: 22, height: 22).offset(x: x - 22)
                    .rotationEffect(.degrees(reduceMotion ? 0 : time * 40))
                ForEach(0..<5, id: \.self) { i in
                    let jx = CGFloat(10 + i * 9)
                    Circle().fill(Color(hex: 0x6B7A1C).opacity(0.8)).frame(width: 5, height: 5)
                        .offset(x: x + jx, y: CGFloat((i % 2 == 0) ? -20 : 18))
                }
            }
            .frame(width: w, height: g.size.height, alignment: .leading)
        }
    }
}

/// Pfeilspitze der Kometenleiste: Spitze rechts, hinten eingekerbt, alle Ecken gerundet.
struct CometTip: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let w = r.width
        let h = r.height
        p.move(to: CGPoint(x: r.minX + w * 0.05, y: r.minY + h * 0.08))
        p.addQuadCurve(to: CGPoint(x: r.minX + w * 0.58, y: r.minY + h * 0.2), control: CGPoint(x: r.minX + w * 0.3, y: r.minY + h * 0.06))
        p.addQuadCurve(to: CGPoint(x: r.maxX, y: r.midY), control: CGPoint(x: r.minX + w * 0.88, y: r.minY + h * 0.32))
        p.addQuadCurve(to: CGPoint(x: r.minX + w * 0.58, y: r.maxY - h * 0.2), control: CGPoint(x: r.minX + w * 0.88, y: r.maxY - h * 0.32))
        p.addQuadCurve(to: CGPoint(x: r.minX + w * 0.05, y: r.maxY - h * 0.08), control: CGPoint(x: r.minX + w * 0.3, y: r.maxY - h * 0.06))
        p.addQuadCurve(to: CGPoint(x: r.minX + w * 0.2, y: r.midY), control: CGPoint(x: r.minX + w * 0.2, y: r.midY + h * 0.2))
        p.addQuadCurve(to: CGPoint(x: r.minX + w * 0.05, y: r.minY + h * 0.08), control: CGPoint(x: r.minX + w * 0.2, y: r.midY - h * 0.2))
        p.closeSubpath()
        return p
    }
}

// MARK: - Verlaufsfigur: Sprechblase und Kachel (7702, 7673)

/// Dunkle Sprechblase (Referenz 7702): Fläche = Grund, Rand #39454C, Spitze zur Figur, Schlüsselwort in Hellgrün.
@MainActor struct MagicSpeechBubble: View {
    var lead: String = "Sprich laut und deutlich, damit wir deine "
    var accent: String = "Aussprache"
    var tail: String = " verbessern können."
    var mood: MascotMood = .smug

    var body: some View {
        HStack(alignment: .center, spacing: 0) {
            MascotView(kind: .piks, mood: mood, style: .magic, width: 190)
                .frame(width: 170, height: 190)
            HStack(spacing: 0) {
                BubbleTailShape().fill(Color(hex: 0x131F24))
                    .overlay(BubbleTailShape().stroke(Color(hex: 0x39454C), lineWidth: 2))
                    .frame(width: 16, height: 26).offset(x: 1)
                Group {
                    Text(lead) + Text(accent).bold().foregroundColor(Color(hex: 0x65DB7A)) + Text(tail)
                }
                .bvFont(21, .medium, relativeTo: .body).foregroundStyle(Color(hex: 0xF1F7FB))
                .padding(.horizontal, 20).padding(.vertical, 16)
                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color(hex: 0x131F24)))
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Color(hex: 0x39454C), lineWidth: 2))
            }
        }
    }
}

/// Spitze der Sprechblase (zeigt nach links).
struct BubbleTailShape: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.maxX, y: r.minY))
        p.addLine(to: CGPoint(x: r.minX + 2, y: r.midY - 2))
        p.addQuadCurve(to: CGPoint(x: r.minX + 2, y: r.midY + 2), control: CGPoint(x: r.minX - 1, y: r.midY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
        return p
    }
}

/// Kleine Kachel mit Verlaufsfigur (Referenz 7673): Fläche #E1F3FC, Rand #98D4F6, Radius ≈ 28 %.
@MainActor struct MagicTile: View {
    var size: CGFloat = 200
    var mood: MascotMood = .happy

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).fill(Color(hex: 0xE1F3FC))
            RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).strokeBorder(Color(hex: 0x98D4F6), lineWidth: size * 0.035)
            MascotView(kind: .piks, mood: mood, style: .magic, width: size * 0.78)
        }
        .frame(width: size, height: size)
    }
}

// MARK: - Gruppenbild (7674)

@MainActor struct MagicGroupScene: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()

    var body: some View {
        GeometryReader { g in
            // Bildkasten im Seitenverhältnis der Vorlage (620 × 440), mittig; der Grund füllt alles
            let bw = min(g.size.width, g.size.height * 620 / 440)
            let bh = bw * 440 / 620
            let s = bw / 620
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = reduceMotion ? 9 : tl.date.timeIntervalSince(born)
                ZStack {
                    LinearGradient(colors: [Color(hex: 0x273C84), Color(hex: 0x374497)], startPoint: .top, endPoint: .bottom)
                    ZStack {
                        // weiße Fläche rechts oben: Kante von (38 %, 0) nach (100 %, 56 %), über den Bildkasten hinaus verlängert
                        Path { p in
                            let a = CGPoint(x: bw * 0.38, y: 0)
                            let dx = bw * 0.62
                            let dy = bh * 0.56
                            let lo = CGPoint(x: a.x - dx * 4, y: a.y - dy * 4)
                            let hi = CGPoint(x: a.x + dx * 6, y: a.y + dy * 6)
                            p.move(to: lo)
                            p.addLine(to: hi)
                            p.addLine(to: CGPoint(x: hi.x, y: lo.y))
                            p.closeSubpath()
                        }
                        .fill(Color.white)
                        Twinkle(size: 22 * s, color: .white, phase: 0).position(x: bw * 0.06, y: bh * 0.40)
                        Twinkle(size: 22 * s, color: .white, phase: 1.3).position(x: bw * 0.69, y: bh * 0.17)
                        Twinkle(size: 26 * s, color: Color(hex: 0x8F9BD6), phase: 2.2).position(x: bw * 0.27, y: bh * 0.85)
                        figure(kind: .nuss, mood: .smug, width: 150 * s, x: 0.50, y: 0.27, t: t, delay: 0.25, tilt: -4, box: CGSize(width: bw, height: bh))
                        figure(kind: .fuchs, mood: .happy, width: 215 * s, x: 0.24, y: 0.44, t: t, delay: 0.05, tilt: -3, box: CGSize(width: bw, height: bh))
                        figure(kind: .flitz, mood: .wink, width: 175 * s, x: 0.42, y: 0.68, t: t, delay: 0.35, tilt: 5, box: CGSize(width: bw, height: bh))
                        figure(kind: .piks, mood: .happy, width: 235 * s, x: 0.78, y: 0.52, t: t, delay: 0.15, tilt: 3, box: CGSize(width: bw, height: bh))
                    }
                    .frame(width: bw, height: bh)
                }
            }
        }
        .onAppear { born = Date() }
        .accessibilityHidden(true)
    }

    private func figure(kind: CharacterKind, mood: MascotMood, width: CGFloat, x: CGFloat, y: CGFloat, t: Double, delay: Double, tilt: Double, box: CGSize) -> some View {
        let k = Motion.spring(t - delay, response: 0.55, damping: 0.6)
        let drift = reduceMotion ? 0 : 5 * sin(t * 1.4 + delay * 9)
        return RimmedMascot(kind: kind, mood: mood, style: .magic, width: width, rim: max(3, width * 0.03), animated: false)
            .scaleEffect(CGFloat(max(0.01, k)))
            .rotationEffect(.degrees(tilt))
            .offset(y: CGFloat(drift))
            .position(x: box.width * x, y: box.height * y)
    }
}

// MARK: - Serie in der Gruppe (7620)

@MainActor struct GroupStreakView: View {
    var days: Int = 4
    var reward: Int = 2000
    var friends: Int = 44
    var onGo: () -> Void = {}
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()

    var body: some View {
        ZStack {
            Color(hex: 0x131F24).ignoresSafeArea()
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = reduceMotion ? 9 : tl.date.timeIntervalSince(born)
                let heap = Motion.spring(t - 0.05, response: 0.6, damping: 0.62)
                let row = Motion.spring(t - 0.5, response: 0.45, damping: 0.7)
                let txt = Motion.spring(t - 0.75, response: 0.45, damping: 0.75)
                VStack(spacing: 22) {
                    Spacer(minLength: 0)
                    ArtIcon.il("pilzhaufen", 210)
                        .scaleEffect(CGFloat(max(0.01, heap)), anchor: .bottom)
                    HStack(spacing: -7) {
                        ForEach(0..<6, id: \.self) { i in
                            ArtIcon.avatar(i, 38)
                                .background(Circle().fill(Color(hex: 0x131F24)).frame(width: 44, height: 44))
                        }
                        ZStack {
                            Circle().fill(Color(hex: 0x37454E)).frame(width: 38, height: 38)
                            Text("+\(friends)").bvFont(12, .black).foregroundStyle(.white)
                        }
                        .padding(.leading, 4)
                    }
                    .scaleEffect(CGFloat(max(0.01, row)))
                    (Text("Übe noch \(days) Tage in Folge und teilt euch die Belohnung von ") + Text("\(reward) Pilzen").foregroundColor(Color(hex: 0xFF6B5E)) + Text("!"))
                        .bvFont(19, .heavy, relativeTo: .body).foregroundStyle(.white).multilineTextAlignment(.center)
                        .padding(.horizontal, 24).frame(maxWidth: 560)
                        .opacity(Motion.clamp01(txt * 1.4))
                        .offset(y: 12 * CGFloat(1 - txt))
                    Spacer(minLength: 0)
                    Spacer(minLength: 0)
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            ChunkyButton(tone: .custom(base: Color(hex: 0x49C0F8), lip: Color(hex: 0x1899D6), text: Color(hex: 0x131F24)), wide: true, action: onGo,
                         label: { Text("Ich kann das") })
                .frame(maxWidth: 500)
                .padding(.horizontal, 24).padding(.bottom, 16)
                .frame(maxWidth: .infinity)
        }
        .environment(\.colorScheme, .dark)
        .onAppear { born = Date() }
    }
}
