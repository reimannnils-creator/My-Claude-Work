import SwiftUI

// ============================================================================
// Echter Blitz aus der HTML-Version (reward.js realBolt + lightning), nach SwiftUI übertragen.
//  - LightningStrike: ein dünner, gezackter Blitz von ganz oben bis ganz unten (Mittelpunkt-Verschiebung, 7 Stufen),
//    drei Äste, Leuchten + blauer Strich + weißer Kern. Schlägt in 0,16 s ein und flackert 5-mal mit neuer Form.
//  - LightningBurst: verästelte Blitze, die rund um eine Mitte ständig neu aufzucken (hinter dem Combo-Stempel).
//  - ComboStrikeOverlay: Blitz + Lichtblitz + Stempel „COMBO ×n“ + Funken. Läuft ~1,6 s, dann weg.
// Bei „Bewegung reduzieren“: ein ruhiger Blitz ohne Flackern.
// ============================================================================

enum LightningGeometry {
    /// Gezackte Linie (Mittelpunkt-Verschiebung). rough schrumpft je Stufe.
    static func zig(_ a: CGPoint, _ b: CGPoint, depth: Int, rough: Double, rng: inout SeededRandom, perpendicular: Bool = false) -> [CGPoint] {
        var pts = [a, b]
        var r = rough
        for _ in 0..<depth {
            var out: [CGPoint] = [pts[0]]
            for i in 1..<pts.count {
                let p = pts[i - 1], q = pts[i]
                let l = max(1, hypot(q.x - p.x, q.y - p.y))
                let mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2
                if perpendicular {
                    let o = (rng.next() - 0.5) * Double(l) * r
                    out.append(CGPoint(x: mx - (q.y - p.y) / l * CGFloat(o), y: my + (q.x - p.x) / l * CGFloat(o)))
                } else {
                    out.append(CGPoint(x: mx + CGFloat((rng.next() - 0.5) * Double(l) * r), y: my + CGFloat((rng.next() - 0.5) * Double(l) * 0.08)))
                }
                out.append(q)
            }
            pts = out
            r *= perpendicular ? 0.92 : 0.85
        }
        return pts
    }

    /// Hauptblitz von oben nach unten plus drei Äste.
    static func strike(size: CGSize, seed: UInt64) -> [[CGPoint]] {
        var rng = SeededRandom(seed: seed)
        let w = Double(size.width), h = Double(size.height)
        let x0 = w * rng.range(0.38, 0.62)
        let main = zig(CGPoint(x: x0, y: -8), CGPoint(x: w * rng.range(0.3, 0.7), y: h + 8), depth: 7, rough: 0.42, rng: &rng)
        var all = [main]
        for _ in 0..<3 {
            let k = Int(rng.range(0.2, 0.8) * Double(main.count))
            let s = main[max(0, min(main.count - 1, k))]
            let dir: Double = rng.next() < 0.5 ? -1 : 1
            let e = CGPoint(x: Double(s.x) + dir * w * rng.range(0.12, 0.3), y: Double(s.y) + h * rng.range(0.12, 0.26))
            all.append(zig(s, e, depth: 5, rough: 0.5, rng: &rng))
        }
        return all
    }

    static func path(_ pts: [CGPoint], upTo fraction: Double = 1) -> Path {
        var p = Path()
        guard let first = pts.first else { return p }
        let n = max(2, Int(Double(pts.count) * max(0, min(1, fraction))))
        p.move(to: first)
        for q in pts.prefix(n).dropFirst() { p.addLine(to: q) }
        return p
    }

    /// Zeichnet Leuchten, Strich und Kern.
    static func draw(_ lines: [[CGPoint]], in ctx: inout GraphicsContext, fraction: Double, alpha: Double, scale: CGFloat = 1, gold: Bool = false) {
        let glow = gold ? Color(red: 1, green: 0.84, blue: 0.35) : Color(red: 0.16, green: 0.75, blue: 1)
        let mid = gold ? Color(red: 1, green: 0.89, blue: 0.48) : Color(red: 0.17, green: 0.76, blue: 1)
        let style = { (w: CGFloat) in StrokeStyle(lineWidth: w * scale, lineCap: .round, lineJoin: .round) }
        var g = ctx
        g.opacity = alpha
        g.drawLayer { layer in
            layer.addFilter(.blur(radius: 4 * scale))
            for (i, l) in lines.enumerated() {
                layer.stroke(path(l, upTo: fraction), with: .color(glow.opacity(0.5)), style: style(i == 0 ? 16 : 9))
            }
        }
        for (i, l) in lines.enumerated() {
            g.stroke(path(l, upTo: fraction), with: .color(mid), style: style(i == 0 ? 4.5 : 2.6))
        }
        for l in lines {
            g.stroke(path(l, upTo: fraction), with: .color(.white), style: style(1.8))
        }
    }
}

/// Ein Einschlag über die ganze Fläche (oben bis unten).
@MainActor struct LightningStrike: View {
    var seed: UInt64 = 1
    var start: Date
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private static let flickers: [Double] = [0, 0.09, 0.17, 0.26, 0.36, 0.47]

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
            let t = reduceMotion ? 0.2 : tl.date.timeIntervalSince(start)
            Canvas { ctx, size in
                guard t >= 0, t < 1.05 else { return }
                let idx = Self.flickers.lastIndex(where: { t >= $0 }) ?? 0
                let lines = LightningGeometry.strike(size: size, seed: seed &+ UInt64(reduceMotion ? 0 : idx) &* 7919)
                let fraction = idx == 0 ? min(1, t / 0.16) : 1
                var alpha = idx % 2 == 1 ? 0.75 : 1.0
                if t > 0.6 { alpha *= max(0, 1 - (t - 0.6) / 0.45) }
                LightningGeometry.draw(lines, in: &ctx, fraction: fraction, alpha: alpha, scale: max(1, size.width / 600))
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Verästelte Blitze rund um die Mitte (hinter Stempeln und Figuren).
@MainActor struct LightningBurst: View {
    var bolts = 7
    var arcs = 3
    var inner = 0.3
    var outer = 0.62
    var gold = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 25.0, paused: reduceMotion)) { tl in
            let t = tl.date.timeIntervalSince(born)
            Canvas { ctx, size in
                let frame = UInt64(max(0, t) / 0.04)
                let cx = size.width / 2, cy = size.height / 2
                let R = Double(min(size.width, size.height)) / 2
                var lines: [[CGPoint]] = []
                let count = bolts + arcs
                for b in 0..<count {
                    // eigene Lebensdauer und Pause je Blitz
                    var cfg = SeededRandom(seed: UInt64(b + 1) &* 2654435761)
                    let life = cfg.range(0.26, 0.62), gap = cfg.range(0.14, 0.7), off = cfg.range(0, 0.9)
                    let baseA = Double(b) / Double(max(1, bolts)) * 2 * Double.pi + cfg.range(-0.45, 0.45)
                    let p = (t + off).truncatingRemainder(dividingBy: life + gap)
                    if p > life && !reduceMotion { continue }
                    var rng = SeededRandom(seed: (frame / 2 &+ UInt64(b) &* 977) &* 31 &+ 7)
                    let a = baseA + rng.range(-0.3, 0.3)
                    if b >= bolts {
                        let r = R * inner * rng.range(0.85, 1.15)
                        let a2 = a + rng.range(0.6, 1.2) * (rng.next() < 0.5 ? -1 : 1)
                        lines.append(LightningGeometry.zig(CGPoint(x: Double(cx) + cos(a) * r, y: Double(cy) + sin(a) * r),
                                                           CGPoint(x: Double(cx) + cos(a2) * r, y: Double(cy) + sin(a2) * r), depth: 4, rough: 0.8, rng: &rng, perpendicular: true))
                    } else {
                        let r0 = R * inner * rng.range(0.9, 1.1), r1 = R * (inner + outer * cfg.range(0.6, 1.2))
                        let pts = LightningGeometry.zig(CGPoint(x: Double(cx) + cos(a) * r0, y: Double(cy) + sin(a) * r0),
                                                        CGPoint(x: Double(cx) + cos(a) * r1, y: Double(cy) + sin(a) * r1), depth: 4, rough: 0.62, rng: &rng, perpendicular: true)
                        lines.append(pts)
                        if rng.next() < 0.6, pts.count > 8 {
                            let k = 3 + Int(rng.next() * Double(pts.count - 8))
                            let s = pts[k]
                            let aa = a + (rng.next() < 0.5 ? -1 : 1) * rng.range(0.35, 0.9)
                            let L = (r1 - r0) * rng.range(0.22, 0.45)
                            lines.append(LightningGeometry.zig(s, CGPoint(x: Double(s.x) + cos(aa) * L, y: Double(s.y) + sin(aa) * L), depth: 4, rough: 0.6, rng: &rng, perpendicular: true))
                        }
                    }
                }
                LightningGeometry.draw(lines, in: &ctx, fraction: 1, alpha: 0.95, scale: 0.8, gold: gold)
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Text mit dickem farbigem Rand und tiefer Kante („Blasen-Schrift“), z. B. COMBO ×5.
@MainActor struct BubbleText: View {
    let text: String
    var size: CGFloat = 44
    var fill: Color = .white
    var stroke: Color = Color(red: 0.11, green: 0.56, blue: 0.9)
    var deep: Color = Color(red: 0.05, green: 0.35, blue: 0.66)

    var body: some View {
        ZStack {
            ForEach(0..<16, id: \.self) { i in
                let a = Double(i) / 16 * 2 * Double.pi
                label.foregroundStyle(i < 8 ? deep : stroke)
                    .offset(x: CGFloat(cos(a)) * size * 0.09, y: CGFloat(sin(a)) * size * 0.09 + (i < 8 ? size * 0.09 : 0))
            }
            label.foregroundStyle(fill)
        }
        .accessibilityLabel(text)
    }

    private var label: some View {
        Text(text).bvDisplay(size, relativeTo: .largeTitle)
    }
}

/// Combo-Einschlag über der ganzen Lektion.
@MainActor struct ComboStrikeOverlay: View {
    let combo: Int
    static let zapTitles = ["Unglaublich!", "Blitzschnell!", "Nicht zu stoppen!", "Wahnsinn!"]
    @State private var start = Date()
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            // Lichtblitz
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                let t = tl.date.timeIntervalSince(start)
                Color(red: 0.85, green: 0.96, blue: 1).opacity(reduceMotion ? 0 : max(0, 0.42 - t * 2.2) + (t > 0.17 && t < 0.22 ? 0.18 : 0))
            }
            .ignoresSafeArea()
            LightningStrike(seed: UInt64(combo) &* 101 &+ 7, start: start)
                .ignoresSafeArea()
            if combo % 10 == 0 {
                // Jede 10. richtige in Folge: großer Blitz-Moment mit Piks im Blitzkranz (HTML: zapScreen)
                Color.black.opacity(shown ? 0.28 : 0).ignoresSafeArea()
                VStack(spacing: 10) {
                    BubbleText(text: Self.zapTitles[(combo / 10 - 1) % Self.zapTitles.count], size: 44)
                        .scaleEffect(shown ? 1 : (reduceMotion ? 1 : 0.3))
                        .opacity(shown ? 1 : 0)
                    ZStack {
                        LightningBurst(bolts: 8, arcs: 4, inner: 0.26, outer: 0.7)
                            .frame(width: 330, height: 330)
                        MascotView(kind: .piks, mood: .zap, width: 190)
                    }
                    Text("\(combo) richtig in Folge").bvFont(20, .heavy).foregroundStyle(.white)
                        .padding(.horizontal, 16).padding(.vertical, 8)
                        .background(Capsule().fill(Color(red: 0.05, green: 0.35, blue: 0.66)))
                        .opacity(shown ? 1 : 0)
                }
            } else {
                ZStack {
                    LightningBurst(bolts: 6, arcs: 0, inner: 0.18, outer: 0.78)
                        .frame(width: 360, height: 220)
                    BubbleText(text: "COMBO ×\(combo)", size: 48)
                        .scaleEffect(shown ? 1 : (reduceMotion ? 1 : 2.2))
                        .rotationEffect(.degrees(shown ? -3 : -8))
                        .opacity(shown ? 1 : 0)
                }
            }
            BurstView(trigger: shown ? 1 : 0, colors: [Color(red: 0.5, green: 0.9, blue: 1), .white, Color(red: 1, green: 0.88, blue: 0.4)])
                .frame(width: 340, height: 340)
        }
        .allowsHitTesting(false)
        .onAppear {
            start = Date()
            withAnimation(.spring(response: 0.42, dampingFraction: 0.55)) { shown = true }
        }
        .accessibilityElement()
        .accessibilityLabel("Combo \(combo)")
    }
}
