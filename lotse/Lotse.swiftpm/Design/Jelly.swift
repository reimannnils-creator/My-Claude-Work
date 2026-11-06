// Jelly.swift – die Lotse-Qualle: minimalistisches, animiertes Maskottchen in Navy.
// Sie steht für die KI selbst und zeigt ihren Zustand: ruhig schwebend (bereit), schneller pulsierend
// (denkt nach), gleichmäßig (schreibt), fröhlich (geschafft), traurig (Fehler), schlafend (leer).
// Gezeichnet mit Canvas statt Bilddateien – bleibt bei jeder Größe scharf und kostet kaum Rechenzeit.

import SwiftUI

enum JellyMood: Equatable, Sendable {
    case idle, thinking, writing, happy, sad, sleeping
}

struct Jelly: View {
    var size: CGFloat = 40
    var mood: JellyMood = .idle
    var animated = true
    var tint: Color = Theme.accent
    var eye: Color = .white
    var tentacle: Color? = nil
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let live = animated && !reduceMotion
        // ruhige Stimmungen brauchen weniger Bilder pro Sekunde (spart Akku, z. B. in der iPad-Seitenleiste)
        let fps: Double = (mood == .idle || mood == .sleeping || mood == .sad) ? 24 : 40
        TimelineView(.animation(minimumInterval: 1.0 / fps, paused: !live)) { timeline in
            let t = live ? timeline.date.timeIntervalSinceReferenceDate : 0
            Canvas { ctx, canvasSize in
                // deckende Tentakelfarbe: halbtransparente Segmente würden an den Gelenken dunkle Punkte bilden
                JellyPainter(mood: mood, tint: tint, eye: eye, tentacle: tentacle ?? (tint == Theme.accent ? Color(hex: 0x4A628C) : tint))
                    .draw(in: &ctx, size: canvasSize, time: t)
            }
        }
        .frame(width: size, height: size * 1.3)
        .accessibilityHidden(true)
    }
}

/// Zeichnet die Qualle. Alle Maße relativ zur Breite – dieselbe Geometrie nutzt auch das App-Symbol
/// (dev/icon/make_icon.py), damit Symbol und Maskottchen gleich aussehen.
struct JellyPainter {
    var mood: JellyMood
    var tint: Color
    var eye: Color
    var tentacle: Color

    func draw(in ctx: inout GraphicsContext, size: CGSize, time t: Double) {
        let w = Double(size.width), h = Double(size.height)
        let period: Double, swing: Double, lift: Double
        switch mood {
        case .idle: period = 3.4; swing = 1.0; lift = 1.0
        case .thinking: period = 1.3; swing = 1.35; lift = 0.8
        case .writing: period = 1.9; swing = 1.1; lift = 0.9
        case .happy: period = 0.95; swing = 1.25; lift = 1.5
        case .sad: period = 4.8; swing = 0.55; lift = 0.35
        case .sleeping: period = 5.6; swing = 0.4; lift = 0.3
        }
        let ph = (t / period).truncatingRemainder(dividingBy: 1)
        // Pulsschlag: Glocke zieht sich zusammen (schmaler, höher) und stößt die Qualle nach oben
        let pulse = 0.5 - 0.5 * cos(2 * .pi * ph)
        let wf = 1 - 0.10 * pulse
        let hf = 1 + 0.08 * pulse
        let float = -0.03 * h * lift * sin(2 * .pi * ph - 0.9)
        let cx = w / 2
        let bw = w * 0.90 * wf
        let bh = w * 0.50 * hf
        let y0 = h * 0.07 + float + (mood == .sad ? h * 0.025 : 0)
        let yb = y0 + bh

        // Tentakel (hinter der Glocke), zur Spitze hin dünner
        // klein (unter 28 pt): drei Tentakel, damit es nicht unruhig wirkt
        let small = w < 28
        let xs: [Double] = small ? [-0.24, 0, 0.24] : [-0.30, -0.10, 0.10, 0.30]
        let lens: [Double] = small ? [0.34, 0.40, 0.34] : [0.34, 0.42, 0.40, 0.33]
        for (i, f) in xs.enumerated() {
            let x0 = cx + bw * f
            let len = h * lens[i] * (1 - 0.06 * pulse) * (mood == .sad ? 0.9 : 1)
            let n = 14
            var prev = CGPoint(x: x0, y: yb - w * 0.03)
            for k in 1...n {
                let s = Double(k) / Double(n)
                let amp = w * 0.07 * swing * s
                let x = x0 + amp * sin(2 * .pi * (ph - s * 0.85) + Double(i) * 1.3) + f * w * 0.12 * pulse * s
                let y = yb - w * 0.03 + len * s
                let p = CGPoint(x: x, y: y)
                var seg = Path()
                seg.move(to: prev)
                seg.addLine(to: p)
                ctx.stroke(seg, with: .color(tentacle),
                           style: StrokeStyle(lineWidth: w * (small ? 0.075 : 0.056) * (1 - 0.5 * s), lineCap: .round, lineJoin: .round))
                prev = p
            }
        }

        // Glocke mit gewelltem Saum
        var bell = Path()
        let left = CGPoint(x: cx - bw / 2, y: yb)
        let right = CGPoint(x: cx + bw / 2, y: yb)
        bell.move(to: left)
        bell.addCurve(to: CGPoint(x: cx, y: y0),
                      control1: CGPoint(x: cx - bw / 2, y: yb - bh * 0.56),
                      control2: CGPoint(x: cx - bw * 0.27, y: y0))
        bell.addCurve(to: right,
                      control1: CGPoint(x: cx + bw * 0.27, y: y0),
                      control2: CGPoint(x: cx + bw / 2, y: yb - bh * 0.56))
        let bumps = 4
        let depth = w * 0.05
        for j in 0..<bumps {
            let xa = right.x - bw * Double(j) / Double(bumps)
            let xb = right.x - bw * Double(j + 1) / Double(bumps)
            bell.addQuadCurve(to: CGPoint(x: xb, y: yb), control: CGPoint(x: (xa + xb) / 2, y: yb + depth))
        }
        bell.closeSubpath()
        ctx.fill(bell, with: .color(tint))


        // Augen – groß, tief sitzend (Kindchenschema), mit gelegentlichem Blinzeln
        var ey = y0 + bh * 0.63
        let ex = bw * 0.17
        let ew = w * 0.095, eh = w * 0.125
        // Blickrichtung macht die Zustände auch im Standbild unterscheidbar:
        // denkt nach = Blick nach oben rechts, schreibt = konzentriert nach unten links
        var look = 0.0
        var squint = 1.0
        switch mood {
        case .thinking:
            ey -= eh * 0.38
            look = w * 0.035 + w * 0.01 * sin(t * 1.7)
        case .writing:
            ey += eh * 0.32
            look = -w * 0.025
            squint = 0.8
        default: break
        }
        let lx = cx + look
        let blink = t.truncatingRemainder(dividingBy: 4.3) > 4.14
        let stroke = StrokeStyle(lineWidth: w * 0.042, lineCap: .round)
        switch mood {
        case .happy:
            for sgn in [-1.0, 1.0] {
                var a = Path()
                a.move(to: CGPoint(x: cx + sgn * ex - ew * 0.62, y: ey + eh * 0.18))
                a.addQuadCurve(to: CGPoint(x: cx + sgn * ex + ew * 0.62, y: ey + eh * 0.18),
                               control: CGPoint(x: cx + sgn * ex, y: ey - eh * 0.62))
                ctx.stroke(a, with: .color(eye), style: stroke)
            }
            var m = Path()
            m.move(to: CGPoint(x: cx - ew * 0.55, y: ey + eh * 0.72))
            m.addQuadCurve(to: CGPoint(x: cx + ew * 0.55, y: ey + eh * 0.72), control: CGPoint(x: cx, y: ey + eh * 1.25))
            ctx.stroke(m, with: .color(eye), style: StrokeStyle(lineWidth: w * 0.034, lineCap: .round))
        case .sleeping:
            for sgn in [-1.0, 1.0] {
                var a = Path()
                a.move(to: CGPoint(x: cx + sgn * ex - ew * 0.6, y: ey))
                a.addQuadCurve(to: CGPoint(x: cx + sgn * ex + ew * 0.6, y: ey), control: CGPoint(x: cx + sgn * ex, y: ey + eh * 0.55))
                ctx.stroke(a, with: .color(eye), style: stroke)
            }
        default:
            let eyeH = blink ? eh * 0.14 : (mood == .sad ? eh * 0.78 : eh * squint)
            for sgn in [-1.0, 1.0] {
                let r = CGRect(x: lx + sgn * ex - ew / 2, y: ey - eyeH / 2, width: ew, height: eyeH)
                ctx.fill(Path(ellipseIn: r), with: .color(eye))
            }
            if mood == .sad {
                var m = Path()
                m.move(to: CGPoint(x: cx - ew * 0.45, y: ey + eh * 1.05))
                m.addQuadCurve(to: CGPoint(x: cx + ew * 0.45, y: ey + eh * 1.05), control: CGPoint(x: cx, y: ey + eh * 0.7))
                ctx.stroke(m, with: .color(eye), style: StrokeStyle(lineWidth: w * 0.032, lineCap: .round))
            }
        }
    }
}

/// Qualle mit kurzem Zustandstext („Denkt nach …“) – erscheint erst nach 0,35 s,
/// damit schnelle Antworten nicht kurz aufblitzen (Doherty-Schwelle).
struct JellyStatus: View {
    var text: String?
    var mood: JellyMood = .thinking
    @State private var visible = false

    var body: some View {
        HStack(spacing: 10) {
            Jelly(size: 22, mood: mood)
            if let text {
                ShimmerText(text: text)
            }
        }
        .opacity(visible ? 1 : 0)
        .task {
            try? await Task.sleep(nanoseconds: 350_000_000)
            withAnimation(Theme.spring) { visible = true }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text ?? "Antwort wird erstellt")
    }
}

/// Übersicht aller Stimmungen (Diagnose und Vorführung).
struct JellyShowcase: View {
    private let moods: [(JellyMood, String)] = [(.idle, "Bereit"), (.thinking, "Denkt nach"), (.writing, "Schreibt"),
                                                 (.happy, "Geschafft"), (.sad, "Fehler"), (.sleeping, "Schläft")]
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Die Qualle")
                    .font(Typo.display)
                    .foregroundStyle(Theme.ink)
                Text("Das Maskottchen zeigt, was die KI gerade tut.")
                    .font(Typo.subhead)
                    .foregroundStyle(Theme.inkSecondary)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 16)], spacing: 22) {
                    ForEach(moods, id: \.1) { m in
                        VStack(spacing: 8) {
                            Jelly(size: 70, mood: m.0)
                            Text(m.1).font(Typo.footnoteMedium).foregroundStyle(Theme.inkSecondary)
                        }
                    }
                }
                HStack(alignment: .bottom, spacing: 18) {
                    ForEach([18.0, 26.0, 40.0, 60.0], id: \.self) { s in Jelly(size: s) }
                    Spacer()
                    Jelly(size: 60, tint: .white, eye: Theme.accent, tentacle: Color(hex: 0xA9BCDD))
                        .padding(10)
                        .background(Theme.accent, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
            }
            .padding(24)
        }
        .background(AppBackground())
    }
}
