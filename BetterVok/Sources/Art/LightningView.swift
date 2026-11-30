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

/// Combo-Einschlag (Referenz 7365): ein dicker Zickzack-Blitz (Fläche #A2FFFE, Rand 5 pt #FCE56D, ≈ 85 pt breit) schlägt von der
/// Spitze der Fortschrittsleiste bis nach unten ein, um die Spitze ein Cyan-Kringel mit drei Funkeln, mittig „COMBO x25“
/// als Sticker-Schrift (weiß, dicker blauer Umriss, Extrusion nach unten). Kein Abdunkeln.
@MainActor struct ComboStrikeOverlay: View {
    let combo: Int
    /// Fortschritt der Lektion (0 … 1) = Lage der Leistenspitze.
    var progress: Double = 0.5
    static let zapTitles = ["Unglaublich!", "Blitzschnell!", "Nicht zu stoppen!", "Wahnsinn!"]
    @State private var start = Date()
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            let col = min(w, 1080)
            let left = (w - col) / 2 + 70
            let right = (w + col) / 2 - 84
            let tip = CGPoint(x: left + CGFloat(Motion.clamp01(progress)) * max(1, right - left), y: 36)
            let end = CGPoint(x: w * 0.5 + (tip.x < w * 0.5 ? 60 : -60), y: h - 70)
            ZStack {
                TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                    let t = reduceMotion ? 0.5 : tl.date.timeIntervalSince(start)
                    Canvas { ctx, _ in
                        guard t >= 0, t < 1.5 else { return }
                        // Aufblitzen: von oben einschlagen, 2× flackern, ausblenden
                        let reveal = min(1, t / 0.12)
                        var alpha = 1.0
                        if t > 0.16 && t < 0.22 { alpha = 0.45 }
                        if t > 0.3 && t < 0.35 { alpha = 0.7 }
                        if t > 1.05 { alpha = max(0, 1 - (t - 1.05) / 0.4) }
                        let lines = Self.boltLines(from: tip, to: end, seed: UInt64(combo) &+ 11)
                        var c = ctx
                        c.opacity = alpha
                        c.clip(to: Path(CGRect(x: 0, y: 0, width: w, height: tip.y + (end.y - tip.y + 40) * CGFloat(reveal))))
                        // dünn und verästelt: gelber Saum, cyan Kern, weiße Mitte (Hauptast dicker als Nebenäste)
                        for (k, l) in lines.enumerated() {
                            let s: CGFloat = k == 0 ? 1 : 0.6
                            var p = Path()
                            p.addLines(l)
                            c.stroke(p, with: .color(Color(hex: 0xFCE56D)), style: StrokeStyle(lineWidth: 9 * s, lineCap: .round, lineJoin: .round))
                            c.stroke(p, with: .color(Color(hex: 0xA2FFFE)), style: StrokeStyle(lineWidth: 5.5 * s, lineCap: .round, lineJoin: .round))
                            c.stroke(p, with: .color(.white), style: StrokeStyle(lineWidth: 2 * s, lineCap: .round, lineJoin: .round))
                        }
                        // Kringel und Funkeln an der Leistenspitze
                        let spin = t * 220
                        var ring = Path()
                        ring.addArc(center: tip, radius: 22, startAngle: .degrees(spin), endAngle: .degrees(spin + 300), clockwise: false)
                        c.stroke(ring, with: .color(Color(hex: 0x4FC9B9)), style: StrokeStyle(lineWidth: 4, lineCap: .round))
                        let stars: [(CGFloat, CGFloat, CGFloat)] = [(-30, -14, 9), (28, -20, 11), (34, 16, 7)]
                        for (dx, dy, r) in stars {
                            c.fill(Self.star4(CGPoint(x: tip.x + dx, y: tip.y + dy), r), with: .color(dx < 0 ? Color(hex: 0x4FC9B9) : Color(hex: 0xA2FFFE)))
                        }
                    }
                }
                StickerText(text: "COMBO x\(combo)", size: 60, outline: Theme.blue, stroke: 9)
                    .scaleEffect(shown ? 1 : (reduceMotion ? 1 : 2.2))
                    .rotationEffect(.degrees(shown ? -3 : -9))
                    .opacity(shown ? 1 : 0)
                    .position(x: w / 2, y: h * 0.4)
            }
        }
        .allowsHitTesting(false)
        .onAppear {
            start = Date()
            withAnimation(.spring(response: 0.42, dampingFraction: 0.55).delay(0.08)) { shown = true }
        }
        .accessibilityElement()
        .accessibilityLabel("Combo \(combo)")
    }

    /// Dünner, gezackter Blitz: Hauptast per Mittelpunkt-Verschiebung (64 Stücke), dazu 4 kurze Nebenäste.
    static func boltLines(from a: CGPoint, to b: CGPoint, seed: UInt64) -> [[CGPoint]] {
        var rng = SeededRandom(seed: seed)
        func jag(_ p: CGPoint, _ q: CGPoint, _ rough: CGFloat, _ depth: Int) -> [CGPoint] {
            var pts = [p, q]
            var amp = rough
            for _ in 0..<depth {
                var next: [CGPoint] = [pts[0]]
                for i in 1..<pts.count {
                    let u = pts[i - 1], v = pts[i]
                    let dx = v.x - u.x, dy = v.y - u.y
                    let len = max(1, sqrt(dx * dx + dy * dy))
                    let off = CGFloat(rng.range(-1, 1)) * amp
                    next.append(CGPoint(x: (u.x + v.x) / 2 - dy / len * off, y: (u.y + v.y) / 2 + dx / len * off))
                    next.append(v)
                }
                pts = next
                amp *= 0.55
            }
            return pts
        }
        let main = jag(a, b, 130, 6)
        var out = [main]
        for k in 0..<4 {
            let i = Int(Double(main.count) * (0.22 + 0.17 * Double(k)))
            let p = main[min(main.count - 1, i)]
            let side: CGFloat = k % 2 == 0 ? 1 : -1
            let q = CGPoint(x: p.x + side * CGFloat(rng.range(40, 80)), y: p.y + CGFloat(rng.range(40, 90)))
            out.append(jag(p, q, 26, 4))
        }
        return out
    }

    /// Dicker Zickzack-Blitz als Fläche (alt, nicht mehr benutzt): Mittellinie mit drei Knicken, Breite läuft zur Spitze aus.
    static func boltPath(from a: CGPoint, to b: CGPoint, halfWidth: CGFloat, seed: UInt64) -> Path {
        let dx = b.x - a.x, dy = b.y - a.y
        let len = max(1, sqrt(dx * dx + dy * dy))
        let ux = dx / len, uy = dy / len          // Richtung
        let nx = -uy, ny = ux                     // Normale
        let flip: CGFloat = seed % 2 == 0 ? 1 : -1
        // (Anteil der Länge, Querversatz in pt)
        let spine: [(CGFloat, CGFloat)] = [(0, 0), (0.3, 70 * flip), (0.36, -40 * flip), (0.64, 60 * flip), (0.7, -50 * flip), (1, 0)]
        let pts = spine.map { CGPoint(x: a.x + ux * len * $0.0 + nx * $0.1, y: a.y + uy * len * $0.0 + ny * $0.1) }
        var leftEdge: [CGPoint] = []
        var rightEdge: [CGPoint] = []
        for (i, p) in pts.enumerated() {
            let t = spine[i].0
            let hw = halfWidth * (1 - 0.8 * t) * (i == 0 ? 0.55 : 1)
            leftEdge.append(CGPoint(x: p.x + ux * hw, y: p.y + uy * hw))     // Versatz längs: ergibt die typische Stufe
            rightEdge.append(CGPoint(x: p.x - ux * hw, y: p.y - uy * hw))
        }
        var path = Path()
        path.move(to: leftEdge[0])
        for q in leftEdge.dropFirst().dropLast() { path.addLine(to: q) }
        path.addLine(to: pts[pts.count - 1])
        for q in rightEdge.reversed().dropFirst().dropLast() { path.addLine(to: q) }
        path.addLine(to: rightEdge[0])
        path.closeSubpath()
        return path
    }

    static func star4(_ c: CGPoint, _ r: CGFloat) -> Path {
        var p = Path()
        let k = r * 0.28
        p.move(to: CGPoint(x: c.x, y: c.y - r))
        p.addQuadCurve(to: CGPoint(x: c.x + r, y: c.y), control: CGPoint(x: c.x + k, y: c.y - k))
        p.addQuadCurve(to: CGPoint(x: c.x, y: c.y + r), control: CGPoint(x: c.x + k, y: c.y + k))
        p.addQuadCurve(to: CGPoint(x: c.x - r, y: c.y), control: CGPoint(x: c.x - k, y: c.y + k))
        p.addQuadCurve(to: CGPoint(x: c.x, y: c.y - r), control: CGPoint(x: c.x - k, y: c.y - k))
        p.closeSubpath()
        return p
    }
}
