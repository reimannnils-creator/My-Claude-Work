import SwiftUI

// ============================================================================
// Kleine Momente in der Lektion (v5):
//  - PeekInView: Piks schaut schräg vom linken Rand herein und sagt etwas (vor der Fehler-Wiederholung).
//  - CheerWordOverlay: großes Lobwort mit zuckenden Blitzen und hüpfender Fach-Figur (nach 3 richtigen in Folge).
// Alles mit Feder-Bewegung, Überschwingen und Nachwippen statt bloßem Einblenden.
// ============================================================================

@MainActor struct PeekInView: View {
    let text: String
    @State private var tilt: Double = -40
    @State private var bubble = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            HStack(alignment: .center, spacing: 0) {
                MascotView(kind: .piks, mood: .think, width: 150, talking: bubble)
                    .rotationEffect(.degrees(tilt), anchor: .bottomLeading)
                    .offset(x: -42)
                // Referenz 7369: Blase Rand 2 pt, Spitze links, Text 19 pt normal
                SpeechBubble(tail: .left) {
                    Text(text).bvFont(19, .regular).foregroundStyle(Theme.eel)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: 340, alignment: .leading)
                .scaleEffect(bubble ? 1 : 0.4, anchor: .leading)
                .opacity(bubble ? 1 : 0)
                Spacer(minLength: 0)
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .leading)
            .offset(y: -geo.size.height * 0.12)
        }
        .onAppear {
            if reduceMotion { tilt = 25; bubble = true; return }
            withAnimation(.spring(response: 0.55, dampingFraction: 0.55)) { tilt = 25 }
            withAnimation(.spring(response: 0.45, dampingFraction: 0.6).delay(0.25)) { bubble = true }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Piks: \(text)")
    }
}

/// Zwischenbild nach einer Combo-Serie (Referenz 7366): weißer Bildschirm (Kopfleiste bleibt sichtbar), Wort fett 40 pt blau,
/// darunter Piks staunend mit Elektro-Umriss #3CFEFE, ringsum dünne gezackte Cyan-Blitze (V-förmig nach oben-außen),
/// die 2–3× aufflackern. Geht nach ≈ 1,6 s von selbst weiter (Aufrufer).
@MainActor struct CheerWordOverlay: View {
    let word: String
    @State private var stamp = false
    @State private var t0 = Date()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private static let cyan = Theme.blue   // Blitze und Elektro-Umriss blau

    var body: some View {
        ZStack {
            Theme.paper.ignoresSafeArea(edges: .bottom).padding(.top, 64)
            ZStack {
                if !reduceMotion {
                    TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { tl in
                        let t = tl.date.timeIntervalSince(t0)
                        Canvas { ctx, size in
                            // sichtbar: 0–0,12 s, 0,2–0,3 s, ab 0,4 s
                            let on = t < 0.12 || (t > 0.2 && t < 0.3) || t > 0.4
                            guard on else { return }
                            let c = CGPoint(x: size.width / 2, y: size.height / 2)
                            var rng = SeededRandom(seed: 7366)
                            let angles: [Double] = [-160, -135, -112, -68, -45, -20, 200, -10]
                            for (i, a) in angles.enumerated() {
                                let rad = a * Double.pi / 180
                                let r0 = 120 + rng.range(0, 30)
                                let len = rng.range(70, 120)
                                var pts: [CGPoint] = []
                                for k in 0...4 {
                                    let d = r0 + len * Double(k) / 4
                                    let wob = (k % 2 == 0 ? 1.0 : -1.0) * rng.range(6, 14) * (k == 0 || k == 4 ? 0 : 1)
                                    pts.append(CGPoint(x: c.x + CGFloat(cos(rad) * d * 1.3 - sin(rad) * wob),
                                                       y: c.y + CGFloat(sin(rad) * d + cos(rad) * wob)))
                                }
                                for k in 0..<4 {
                                    var p = Path()
                                    p.move(to: pts[k]); p.addLine(to: pts[k + 1])
                                    let wdt = CGFloat(12 - 2.4 * Double(k)) * (i % 2 == 0 ? 1 : 0.7)
                                    ctx.stroke(p, with: .color(Self.cyan), style: StrokeStyle(lineWidth: max(3, wdt), lineCap: .round))
                                }
                            }
                        }
                    }
                }
                VStack(spacing: 12) {
                    Text(word)
                        .bvFont(40, .black, relativeTo: .largeTitle)
                        .foregroundStyle(Theme.blue)
                        .scaleEffect(stamp ? 1 : 1.8)
                        .opacity(stamp ? 1 : 0)
                    MascotView(kind: .piks, mood: .zap, width: 150)
                        // Elektro-Umriss: vier harte Schatten in Cyan ergeben einen 2,5-pt-Rand um die ganze Figur
                        .shadow(color: Self.cyan, radius: 0, x: 2.5, y: 0)
                        .shadow(color: Self.cyan, radius: 0, x: -2.5, y: 0)
                        .shadow(color: Self.cyan, radius: 0, x: 0, y: 2.5)
                        .shadow(color: Self.cyan, radius: 0, x: 0, y: -2.5)
                        .scaleEffect(stamp ? 1 : 0.4, anchor: .bottom)
                }
            }
        }
        .onAppear {
            t0 = Date()
            if reduceMotion { stamp = true; return }
            withAnimation(.spring(response: 0.32, dampingFraction: 0.5)) { stamp = true }
        }
        .accessibilityElement()
        .accessibilityLabel(word)
    }
}

/// „Perfekte Lektion!“ (Referenz 7501/7507): diagonales Band (steigt nach rechts ≈ 15°) mit Kern #38EDFF und hellen,
/// versetzten Säumen #CCFAFF zischt herein, Speed-Striche laufen durch; Piks springt als großer Sticker (heller Rand #C7FFFE)
/// von unten durchs Band und federt, der Schriftzug ploppt, cyan Konfetti-Quadrate schweben. Danach der Abschluss.
@MainActor struct PerfectSwooshView: View {
    @State private var t0 = Date()

    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation) { tl in
                let t = tl.date.timeIntervalSince(t0)
                let w = geo.size.width, h = geo.size.height
                let band = Motion.clamp01(t / 0.32)
                let jump = Motion.clamp01((t - 0.18) / 0.75)
                let word = Motion.clamp01((t - 0.62) / 0.38)
                let thick = h * 0.3
                let fig = min(w * 0.86, h * 0.56)
                ZStack {
                    Theme.paper.ignoresSafeArea()
                    ZStack {
                        Rectangle().fill(Color(hex: 0xCCFAFF)).frame(width: w * 2.8, height: thick * 1.55).offset(y: -thick * 0.08)
                        Rectangle().fill(Color(hex: 0xCCFAFF)).frame(width: w * 2.8, height: thick * 1.24).offset(y: thick * 0.1)
                        Rectangle().fill(Color(hex: 0x38EDFF)).frame(width: w * 2.8, height: thick)
                        ForEach(0..<6, id: \.self) { i in
                            let run = (t * 1.6 + Double(i) * 0.37).truncatingRemainder(dividingBy: 1.2) / 1.2
                            Capsule().fill(i % 2 == 0 ? Color(hex: 0x67F1F8) : Color.white.opacity(0.75))
                                .frame(width: 70 + CGFloat(i % 3) * 40, height: i % 2 == 0 ? 7 : 5)
                                .offset(x: CGFloat(run) * w * 2.4 - w * 1.2,
                                        y: CGFloat([-0.32, 0.18, -0.08, 0.36, -0.22, 0.04][i]) * thick)
                        }
                    }
                    .rotationEffect(.degrees(-15))
                    .offset(x: CGFloat(1 - Motion.ease(band)) * -w * 1.7)
                    confetti(t: t, w: w, h: h)
                    SVGView(name: "piks-sticker", bleed: 0.08)
                        .frame(width: fig, height: fig)
                        .rotationEffect(.degrees(-8 + 8 * Motion.pop(jump)))
                        .scaleEffect(0.55 + 0.45 * CGFloat(Motion.pop(jump)))
                        .offset(y: CGFloat(1 - Motion.ease(jump)) * h * 0.7 - h * 0.08)
                    Text("Perfekte\nLektion!")
                        .bvFont(52, .black, relativeTo: .largeTitle)
                        .multilineTextAlignment(.center)
                        .foregroundStyle(Theme.blue)
                        .scaleEffect(CGFloat(0.5 + 0.5 * Motion.pop(word)))
                        .opacity(word)
                        .offset(y: h * 0.3)
                }
            }
        }
        .onAppear { t0 = Date() }
        .accessibilityElement()
        .accessibilityLabel("Perfekte Lektion!")
    }

    /// Kleine gedrehte Cyan-Quadrate, halbtransparent, sinken langsam.
    private func confetti(t: Double, w: CGFloat, h: CGFloat) -> some View {
        Canvas { ctx, _ in
            var rng = SeededRandom(seed: 7507)
            for _ in 0..<18 {
                let x = rng.range(0.04, 0.96) * Double(w)
                let y0 = rng.range(0.05, 0.75) * Double(h)
                let s = rng.range(7, 15)
                let rot = rng.range(0, 90) + t * rng.range(-40, 40)
                let a = min(1, max(0, (t - 0.3) / 0.4)) * rng.range(0.35, 0.8)
                var c = ctx
                c.translateBy(x: x, y: y0 + t * 18)
                c.rotate(by: .degrees(rot))
                c.fill(Path(roundedRect: CGRect(x: -s / 2, y: -s / 2, width: s, height: s), cornerRadius: 2),
                       with: .color(Color(hex: 0x38EDFF).opacity(a)))
            }
        }
        .allowsHitTesting(false)
    }
}
