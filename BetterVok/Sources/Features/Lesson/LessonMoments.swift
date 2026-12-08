import SwiftUI

// ============================================================================
// Kleine Momente in der Lektion (v5):
//  - PeekInView: Piks schaut schräg vom linken Rand herein und sagt etwas (vor der Fehler-Wiederholung).
//  - CheerWordOverlay: großes Lobwort mit zuckenden Blitzen und hüpfender Fach-Figur (nach 3 richtigen in Folge).
// Alles mit Feder-Bewegung, Überschwingen und Nachwippen statt bloßem Einblenden.
// ============================================================================

/// Piks lugt vom linken Rand herein (docs/ANIMATIONEN.md): gleitet seitlich, erst nur der Kopf (0,0 s), kurzes Zögern, dann ganz herein
/// und anlehnen (0,5 s), kleines Nicken (0,95 s); die Sprechblase wächst aus dem Mund (0,75 s). Ab 2,15 s schrumpft die Blase,
/// Piks holt kurz aus und huscht wieder hinaus (fertig bei 2,55 s; der Aufrufer nimmt die Ansicht bei 2,6 s weg).
@MainActor struct PeekInView: View {
    let text: String
    /// Figur des Fachs (Standard Piks). Sie lugt vom RECHTEN Rand herein (Einzelbild 43): Kopf zur Blase geneigt, Körper angeschnitten.
    var kind: CharacterKind = .piks
    var fromRight = true
    @State private var start = Date()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Seitlich herein (Anteil der Figurbreite, 0 = Endlage): Kopf (−0,43), dann ganz (0); zum Gehen wieder hinaus (−1,05).
    static func slide(_ t: Double) -> Double {
        let peek = Motion.spring(t, response: 0.34, damping: 0.7)
        let come = Motion.spring(t - 0.5, response: 0.42, damping: 0.62)
        let out = Motion.easeInCubic(Motion.window(t, 2.25, 2.55))
        return (-1.05 + 0.62 * peek + 0.43 * come) * (1 - out) + (-1.05) * out
    }

    /// Neigung um die Fußecke: beim Herein-Lugen neugierig zurück (−6°), dann anlehnen (22°), Nicken, Ausholen vor dem Gehen.
    static func tilt(_ t: Double) -> Double {
        let peek = Motion.spring(t - 0.1, response: 0.3, damping: 0.6)
        let come = Motion.spring(t - 0.55, response: 0.46, damping: 0.5)
        let nod = sin(Motion.window(t, 0.95, 1.35) * Double.pi) * 6
        let lean = sin(Motion.window(t, 2.15, 2.27) * Double.pi) * 5
        let out = Motion.window(t, 2.25, 2.55)
        return (-6 * peek + 28 * come + nod + lean) * (1 - out)
    }

    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = reduceMotion ? 1.6 : tl.date.timeIntervalSince(start)
                let bub = Motion.spring(t - 0.75, response: 0.4, damping: 0.6) * (1 - Motion.easeInCubic(Motion.window(t, 2.12, 2.28)))
                HStack(alignment: .center, spacing: 0) {
                    if fromRight { Spacer(minLength: 0) }
                    if !fromRight { figure(t, bub) }
                    // Blase: Rand 2 pt, Spitze zur Figur, Text 19 pt normal
                    SpeechBubble(tail: fromRight ? .right : .left) {
                        Text(text).bvFont(19, .regular).foregroundStyle(Theme.eel)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: 340, alignment: fromRight ? .trailing : .leading)
                    .scaleEffect(max(0.001, bub), anchor: fromRight ? .trailing : .leading)
                    .opacity(Motion.clamp01(bub * 3))
                    if fromRight { figure(t, bub) }
                    if !fromRight { Spacer(minLength: 0) }
                }
                .frame(width: geo.size.width, height: geo.size.height, alignment: fromRight ? .trailing : .leading)
                .offset(y: -geo.size.height * 0.12)
            }
        }
        .onAppear { start = Date() }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(kind.title): \(text)")
    }

    /// Die Figur; vom rechten Rand gespiegelt (blickt nach links zur Blase), Bewegung und Neigung ebenfalls gespiegelt.
    private func figure(_ t: Double, _ bub: Double) -> some View {
        let s: CGFloat = fromRight ? -1 : 1
        return MascotView(kind: kind, mood: .think, width: 150, talking: bub > 0.6 && t < 2.1)
            .scaleEffect(x: s, y: 1)
            .rotationEffect(.degrees(Self.tilt(t) * Double(s)), anchor: fromRight ? .bottomTrailing : .bottomLeading)
            .offset(x: s * (-42 + 150 * CGFloat(Self.slide(t))))
    }
}

/// Zwischenbild nach einer Combo-Serie (Referenz 7366): weißer Bildschirm (Kopfleiste bleibt sichtbar), Wort fett 40 pt blau,
/// darunter Piks staunend mit Elektro-Umriss #3CFEFE, ringsum dünne gezackte Cyan-Blitze (V-förmig nach oben-außen),
/// die 2–3× aufflackern. Geht nach ≈ 1,6 s von selbst weiter (Aufrufer).
/// Ablauf (docs/ANIMATIONEN.md): Piks springt vom unteren Rand herein (Wurfbahn, gestreckt im Flug), landet bei 0,36 s mit
/// Stauchen und federt nach; genau bei der Landung zucken die Blitze; das Wort steigt hinter Piks hoch und federt ein.
@MainActor struct CheerWordOverlay: View {
    let word: String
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
                            // zucken ab der Landung: 0,36–0,48 s, 0,56–0,66 s, ab 0,76 s
                            let on = (t > 0.36 && t < 0.48) || (t > 0.56 && t < 0.66) || t > 0.76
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
                TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                    let t = reduceMotion ? 2 : tl.date.timeIntervalSince(t0)
                    let u = Motion.window(t, 0, 0.36)
                    let flightK = 0.14 * (1 - u) * (t < 0.36 ? 1 : 0)
                    let land = t >= 0.36 ? -0.2 * (1 - Motion.spring(t - 0.36, response: 0.32, damping: 0.32)) : 0
                    let sq = Motion.squash(flightK + land)
                    let y = (1 - Motion.easeOutCubic(u)) * 320 - Motion.arc(u, 60)
                    let w = Motion.spring(t - 0.42, response: 0.4, damping: 0.5)
                    VStack(spacing: 12) {
                        Text(word)
                            .bvFont(40, .black, relativeTo: .largeTitle)
                            .foregroundStyle(Theme.blue)
                            .scaleEffect(0.4 + 0.6 * w)
                            .rotationEffect(.degrees(-8 * (1 - Motion.spring(t - 0.42, response: 0.5, damping: 0.4))))
                            .offset(y: 80 * (1 - w))
                            .opacity(Motion.clamp01(w * 4))
                            .zIndex(0)
                        MascotView(kind: .piks, mood: .zap, width: 150)
                            // Elektro-Umriss: vier harte Schatten in Cyan ergeben einen 2,5-pt-Rand um die ganze Figur
                            .shadow(color: Self.cyan, radius: 0, x: 2.5, y: 0)
                            .shadow(color: Self.cyan, radius: 0, x: -2.5, y: 0)
                            .shadow(color: Self.cyan, radius: 0, x: 0, y: 2.5)
                            .shadow(color: Self.cyan, radius: 0, x: 0, y: -2.5)
                            .scaleEffect(x: sq.x, y: sq.y, anchor: .bottom)
                            .offset(y: y)
                            .zIndex(1)
                    }
                }
            }
        }
        .onAppear { t0 = Date() }
        .accessibilityElement()
        .accessibilityLabel(word)
    }
}

/// „Perfekte Lektion!“ (Referenz 7501/7507): diagonales Band (steigt nach rechts ≈ 15°), Kern #38EDFF, helle versetzte Säume #CCFAFF.
/// Ablauf (docs/ANIMATIONEN.md), Dauer 1,9 s (Aufrufer):
/// 0,00–0,45 s das Band rollt sich von links ab – vorne läuft die Rolle mit, die dabei dünner wird; danach Speed-Striche.
/// 0,30 s Piks-Sticker kommt groß und gedreht von „vorn“ und wird bei 0,50 s aufs Band geklatscht (Stauchen, Nachwackeln);
///         im Aufprall schießt Konfetti aus dem Sticker (Wurf, Schwerkraft, Flattern).
/// 0,62 / 0,74 s die beiden Zeilen stempeln auf (fallen von groß, prallen, federn).
/// 1,50–1,85 s Abgang: Schrift und Sticker holen aus und schrumpfen weg, das Band wird nach rechts abgezogen.
@MainActor struct PerfectSwooshView: View {
    @State private var t0 = Date()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    static let core = Color(hex: 0x38EDFF), hem = Color(hex: 0xCCFAFF), roll = Color(hex: 0x1FCFE6)

    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = reduceMotion ? 1.2 : tl.date.timeIntervalSince(t0)
                let w = geo.size.width, h = geo.size.height
                let thick = h * 0.3
                let fig = min(w * 0.86, h * 0.56)
                let L = w * 2.8                                       // Bandlänge (gedreht, über den Rand hinaus)
                let unroll = Motion.spring(t, response: 0.45, damping: 0.86)
                let pull = Motion.easeInCubic(Motion.window(t, 1.55, 1.85))
                let leave = Self.leave(t)
                ZStack {
                    Theme.paper.ignoresSafeArea()
                    band(t: t, w: w, thick: thick, L: L, unroll: unroll, pull: pull)
                        .rotationEffect(.degrees(-15))
                    confetti(t: t, w: w, h: h, origin: CGPoint(x: w / 2, y: h / 2 - h * 0.08))
                    sticker(t: t, fig: fig, leave: leave)
                        .offset(y: -h * 0.08)
                    VStack(spacing: -6) {
                        stampLine("Perfekte", t: t - 0.62)
                        stampLine("Lektion!", t: t - 0.74)
                    }
                    .scaleEffect(leave)
                    .offset(y: h * 0.3)
                }
            }
        }
        .onAppear { t0 = Date() }
        .accessibilityElement()
        .accessibilityLabel("Perfekte Lektion!")
    }

    /// Abgang: erst 6 % größer (Ausholen), dann weg.
    static func leave(_ t: Double) -> CGFloat {
        let u = Motion.window(t, 1.5, 1.8)
        if u <= 0 { return 1 }
        return u < 0.3 ? CGFloat(1 + 0.06 * u / 0.3) : CGFloat(1.06 * (1 - Motion.easeInCubic((u - 0.3) / 0.7)))
    }

    /// Band: sichtbarer Abschnitt wächst von links (Abrollen); an der Vorderkante die Rolle (dunklerer Zylinder mit Glanz),
    /// deren Durchmesser mit dem Abrollen abnimmt. Am Ende zieht der Anfang nach rechts weg.
    private func band(t: Double, w: CGFloat, thick: CGFloat, L: CGFloat, unroll: Double, pull: Double) -> some View {
        let lead = -L / 2 + L * CGFloat(min(1.02, unroll))
        let tail = -L / 2 + L * CGFloat(pull)
        let rollD = thick * 0.42 * CGFloat(max(0, 1 - unroll * 1.05))
        return ZStack {
            ZStack {
                Rectangle().fill(Self.hem).frame(width: L, height: thick * 1.55).offset(y: -thick * 0.08)
                Rectangle().fill(Self.hem).frame(width: L, height: thick * 1.24).offset(y: thick * 0.1)
                Rectangle().fill(Self.core).frame(width: L, height: thick)
                ForEach(0..<6, id: \.self) { i in
                    let run = (t * 1.6 + Double(i) * 0.37).truncatingRemainder(dividingBy: 1.2) / 1.2
                    Capsule().fill(i % 2 == 0 ? Color(hex: 0x67F1F8) : Color.white.opacity(0.75))
                        .frame(width: 70 + CGFloat(i % 3) * 40, height: i % 2 == 0 ? 7 : 5)
                        .offset(x: CGFloat(run) * w * 2.4 - w * 1.2, y: CGFloat([-0.32, 0.18, -0.08, 0.36, -0.22, 0.04][i]) * thick)
                        .opacity(Motion.window(t, 0.4, 0.6))
                }
            }
            .mask(Rectangle().frame(width: max(0, lead - tail), height: thick * 2).offset(x: (lead + tail) / 2))
            if rollD > 1 {
                Capsule().fill(Self.roll)
                    .overlay(Capsule().fill(Color.white.opacity(0.45)).frame(width: rollD * 0.22).offset(x: -rollD * 0.18))
                    .frame(width: rollD, height: thick * 1.6)
                    .offset(x: lead)
            }
        }
    }

    private func sticker(t: Double, fig: CGFloat, leave: CGFloat) -> some View {
        let t1 = t - 0.3
        let fall = Motion.easeInCubic(Motion.window(t1, 0, 0.2))                       // kommt von vorn (groß) auf das Band zu
        let hit = Motion.window(t1, 0.2, 0.2001)
        let settle = Motion.spring(t1 - 0.2, response: 0.34, damping: 0.42)
        let k = hit > 0 ? -0.16 * (1 - settle) : 0
        let sq = Motion.squash(k)
        let scale = t1 < 0.2 ? 1.6 - 0.6 * fall : 1.0
        let rot = t1 < 0.2 ? -24 + 14 * fall : -10 * (1 - Motion.spring(t1 - 0.2, response: 0.5, damping: 0.35)) - 0
        return SVGView(name: "piks-sticker", bleed: 0.08)
            .frame(width: fig, height: fig)
            .scaleEffect(x: CGFloat(scale * sq.x) * leave, y: CGFloat(scale * sq.y) * leave)
            .rotationEffect(.degrees(rot))
            .opacity(t1 < 0 ? 0 : Motion.clamp01(t1 / 0.06))
    }

    /// Stempel: fällt von 1,7-facher Größe in 0,13 s auf, staucht beim Aufprall und federt aus.
    private func stampLine(_ s: String, t: Double) -> some View {
        let fall = Motion.easeInCubic(Motion.window(t, 0, 0.13))
        let k = t >= 0.13 ? -0.14 * (1 - Motion.spring(t - 0.13, response: 0.3, damping: 0.4)) : 0
        let sq = Motion.squash(k)
        let scale = t < 0.13 ? 1.7 - 0.7 * fall : 1
        return Text(s)
            .bvFont(52, .black, relativeTo: .largeTitle)
            .foregroundStyle(Theme.blue)
            .scaleEffect(x: CGFloat(scale * sq.x), y: CGFloat(scale * sq.y))
            .opacity(t < 0 ? 0 : Motion.clamp01(t / 0.05))
    }

    /// Konfetti schießt im Aufprall (0,5 s) aus dem Sticker: Wurf, Luftwiderstand, Schwerkraft, Flattern (Breite schwankt), verblasst.
    private func confetti(t: Double, w: CGFloat, h: CGFloat, origin: CGPoint) -> some View {
        Canvas { ctx, _ in
            let tt = t - 0.5
            guard tt > 0, tt < 1.4 else { return }
            var rng = SeededRandom(seed: 7507)
            let cols = [Self.core, Theme.blue, Color.white, Theme.blueB, Theme.gold]
            for i in 0..<26 {
                let ang = rng.range(-Double.pi * 0.95, -Double.pi * 0.05)
                let sp = rng.range(500, 950)
                let drag = 2.6
                let travel = (1 - exp(-drag * tt)) / drag
                let x = Double(origin.x) + cos(ang) * sp * travel + 30 * sin(tt * rng.range(4, 7) + Double(i))
                let y = Double(origin.y) + sin(ang) * sp * travel + 520 * tt * tt * 0.5
                let size = rng.range(8, 15)
                let flip = cos(tt * rng.range(9, 15) + Double(i))
                let a = 1 - Motion.window(tt, 0.9, 1.4)
                var c = ctx
                c.translateBy(x: x, y: y)
                c.rotate(by: .degrees(rng.range(0, 180) + tt * rng.range(-260, 260)))
                c.scaleBy(x: CGFloat(max(0.12, abs(flip))), y: 1)
                c.fill(Path(roundedRect: CGRect(x: -size / 2, y: -size * 0.35, width: size, height: size * 0.7), cornerRadius: 2),
                       with: .color(cols[i % cols.count].opacity(a)))
            }
        }
        .allowsHitTesting(false)
    }
}
