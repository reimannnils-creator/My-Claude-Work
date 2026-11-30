import SwiftUI

// ============================================================================
// Kleine Grafik-Bausteine: Funkelstern, Eichel, Kombi-Blitz, Konfetti, Funkenstoß, Zählanimation.
// ============================================================================

/// Vierzackiger Stern (SPARK aus art.js), gefüllt in der Textfarbe.
struct SparkShape: Shape {
    func path(in rect: CGRect) -> Path {
        let sx = rect.width / 20
        let sy = rect.height / 20
        func p(_ x: Double, _ y: Double) -> CGPoint {
            return CGPoint(x: rect.minX + CGFloat(x + 10) * sx, y: rect.minY + CGFloat(y + 10) * sy)
        }
        var path = Path()
        path.move(to: p(0, -10))
        path.addCurve(to: p(10, 0), control1: p(1, -2.6), control2: p(2.6, -1))
        path.addCurve(to: p(0, 10), control1: p(2.6, 1), control2: p(1, 2.6))
        path.addCurve(to: p(-10, 0), control1: p(-1, 2.6), control2: p(-2.6, 1))
        path.addCurve(to: p(0, -10), control1: p(-2.6, -1), control2: p(-1, -2.6))
        path.closeSubpath()
        return path
    }
}

/// Funkelnder Stern (twk: erscheint, dreht, verschwindet). `delay` in Sekunden.
@MainActor struct TwinkleView: View {
    var size: CGFloat = 16
    var color: Color = .white
    var period: Double = 2.4
    var delay: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Group {
            if reduceMotion {
                SparkShape().fill(color).frame(width: size, height: size).opacity(0.8)
            } else {
                TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { tl in
                    let t = tl.date.timeIntervalSinceReferenceDate - delay
                    let v = t.truncatingRemainder(dividingBy: period)
                    let u = (v < 0 ? v + period : v) / period
                    let k = u <= 0.5 ? u * 2 : (1 - u) * 2
                    SparkShape()
                        .fill(color)
                        .frame(width: size, height: size)
                        .scaleEffect(0.3 + 0.7 * k)
                        .rotationEffect(.degrees(45 * k))
                        .opacity(k)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

/// Eichel (Währung).
@MainActor struct AcornView: View {
    var size: CGFloat = 24
    var body: some View {
        SVGView(name: "xp").frame(width: size, height: size).accessibilityHidden(true)   // XP-Münze (gold, Blitz)
    }
}

/// Lichtstrahl-Gefäß je Dauer: bis 10 Min. Reagenzglas, bis 15 Min. Rundkolben, länger das große Lichtglas.
enum BoostArt {
    static func name(minutes: Int) -> String {
        if minutes <= 10 { return "flask-10" }
        if minutes <= 15 { return "flask-15" }
        return "jar"
    }
}

/// Kombi-Blitz (eigener Entwurf, bolt.svg 100×140).
@MainActor struct BoltView: View {
    var height: CGFloat = 40
    var body: some View {
        SVGView(name: "bolt").frame(width: height * 100.0 / 140.0, height: height).accessibilityHidden(true)
    }
}

// MARK: - Konfetti

@MainActor struct ConfettiView: View {
    /// Ändert sich der Wert, startet ein neuer Schauer.
    var trigger: Int = 0
    var count = 64
    var colors: [Color] = [Theme.gold, Theme.greenB, Theme.blueT, Theme.heart, Theme.purpleB, Theme.flame]
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var start = Date()

    private struct Piece {
        var x: Double; var vx: Double; var vy: Double; var spin: Double; var phase: Double
        var w: Double; var h: Double; var round: Bool; var color: Int
    }

    private func pieces() -> [Piece] {
        var rnd = SeededRandom(seed: UInt64(1234 + trigger * 7919))
        var list: [Piece] = []
        var i = 0
        while i < count {
            list.append(Piece(x: rnd.range(0.15, 0.85), vx: rnd.range(-110, 110), vy: rnd.range(-520, -220), spin: rnd.range(-7, 7),
                              phase: rnd.range(0, 6.28), w: rnd.range(6, 11), h: rnd.range(4, 7), round: rnd.next() < 0.25, color: i % max(1, colors.count)))
            i += 1
        }
        return list
    }

    var body: some View {
        Group {
            if reduceMotion {
                Color.clear
            } else {
                TimelineView(.animation(minimumInterval: 1.0 / 40.0, paused: Date().timeIntervalSince(start) > 3.4)) { tl in
                    Canvas { ctx, size in
                        let t = tl.date.timeIntervalSince(start)
                        if t < 0 || t > 3.4 { return }
                        let list = pieces()
                        for p in list {
                            let x = size.width * p.x + p.vx * t
                            let y = size.height * 0.55 + p.vy * t + 0.5 * 760 * t * t
                            let fade = t > 2.6 ? max(0, 1 - (t - 2.6) / 0.8) : 1
                            if y > size.height + 30 || fade <= 0 { continue }
                            var g = ctx
                            g.translateBy(x: x, y: y)
                            g.rotate(by: .radians(p.phase + p.spin * t))
                            g.scaleBy(x: 1, y: abs(cos(p.phase + t * 5)) * 0.8 + 0.2)
                            g.opacity = fade
                            let rect = CGRect(x: -p.w / 2, y: -p.h / 2, width: p.w, height: p.h)
                            let shape: Path = p.round ? Path(ellipseIn: rect) : Path(roundedRect: rect, cornerRadius: 1.5)
                            g.fill(shape, with: .color(colors[p.color]))
                        }
                    }
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .onAppear { start = Date() }
        .onChange(of: trigger) { _, _ in start = Date() }
    }
}

// MARK: - Funkenstoß (strahlenförmig, z. B. beim Truhe öffnen)

@MainActor struct BurstView: View {
    var trigger: Int = 0
    var count = 14
    var colors: [Color] = [Color(hex: 0xFFF3B0), Theme.gold, .white]
    var radius: CGFloat = 130
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var start = Date.distantPast

    var body: some View {
        Group {
            if reduceMotion {
                Color.clear
            } else {
                TimelineView(.animation(minimumInterval: 1.0 / 40.0, paused: Date().timeIntervalSince(start) > 1.3)) { tl in
                    Canvas { ctx, size in
                        let t = tl.date.timeIntervalSince(start)
                        if t < 0 || t > 1.2 { return }
                        let u = t / 1.2
                        let e = 1 - pow(1 - u, 3)
                        var rnd = SeededRandom(seed: UInt64(99 + trigger * 31))
                        var i = 0
                        while i < count {
                            let angle = Double(i) / Double(count) * 2 * Double.pi + rnd.range(-0.2, 0.2)
                            let dist = Double(radius) * rnd.range(0.55, 1.0) * e
                            let s = CGFloat(rnd.range(8, 16)) * CGFloat(1 - u * 0.7)
                            let c = colors[i % max(1, colors.count)]
                            let cx = size.width / 2 + CGFloat(cos(angle) * dist)
                            let cy = size.height / 2 + CGFloat(sin(angle) * dist)
                            let rect = CGRect(x: cx - s, y: cy - s, width: s * 2, height: s * 2)
                            var g = ctx
                            g.opacity = 1 - u * u
                            g.fill(SparkShape().path(in: rect), with: .color(c))
                            i += 1
                        }
                    }
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .onChange(of: trigger) { _, _ in start = Date() }
    }
}

// MARK: - Zählanimation (countUp)

/// Zahl, die weich auf den Zielwert hochzählt. Bei „Bewegung reduzieren“ sofort der Endwert.
@MainActor struct CountingNumber: View, Animatable {
    var value: Double
    var animatableData: Double {
        get { return value }
        set { value = newValue }
    }
    var body: some View {
        Text(Fmt.n(Int(value.rounded())))
            .monospacedDigit()
    }
}

@MainActor struct CountUpText: View {
    let value: Int
    var duration: Double = 0.9
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown: Double = 0

    var body: some View {
        CountingNumber(value: shown)
            .onAppear { go(to: value) }
            .onChange(of: value) { _, new in go(to: new) }
            .accessibilityLabel(Fmt.n(value))
    }

    private func go(to target: Int) {
        if reduceMotion {
            shown = Double(target)
        } else {
            withAnimation(.easeOut(duration: duration)) { shown = Double(target) }
        }
    }
}

// MARK: - v5: Bewegung mit Gewicht (Flugbahnen, aufsteigende Funken, Glanzstreifen, Quetschen)

/// Gegenstände fliegen in Bögen von A nach B (z. B. Eicheln aus der Truhe zum Zähler), einer nach dem anderen,
/// drehen sich dabei und werden am Ziel kleiner. `onLand` wird für jedes Stück einmal aufgerufen.
@MainActor struct FlyingItems<Item: View>: View {
    let start: Date
    let from: CGPoint
    let to: CGPoint
    var count: Int = 6
    var duration: Double = 0.75
    var stagger: Double = 0.09
    var size: CGFloat = 34
    @ViewBuilder var item: () -> Item

    var body: some View {
        TimelineView(.animation) { tl in
            let t = tl.date.timeIntervalSince(start)
            ZStack {
                ForEach(0..<count, id: \.self) { i in
                    let u = (t - Double(i) * stagger) / duration
                    if u > 0 && u < 1 {
                        let p = point(i, Motion.ease(u))
                        item()
                            .frame(width: size, height: size)
                            .scaleEffect(CGFloat(1.15 - 0.55 * u) * CGFloat(u < 0.12 ? u / 0.12 : 1))
                            .rotationEffect(.degrees((i % 2 == 0 ? 1 : -1) * 360 * u))
                            .position(p)
                    }
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func point(_ i: Int, _ u: Double) -> CGPoint {
        // Kontrollpunkt: erst hoch und zur Seite gestreut, dann zum Ziel
        var rng = SeededRandom(seed: UInt64(1000 + i * 7919))
        let spread = CGFloat(rng.range(-140, 140))
        let lift = CGFloat(rng.range(120, 230))
        let c = CGPoint(x: (from.x + to.x) / 2 + spread, y: min(from.y, to.y) - lift)
        let a = CGFloat(1 - u), b = CGFloat(u)
        return CGPoint(x: a * a * from.x + 2 * a * b * c.x + b * b * to.x,
                       y: a * a * from.y + 2 * a * b * c.y + b * b * to.y)
    }
}

/// Funken steigen aus einem Punkt auf (offene Truhe, Flamme), schwanken leicht und verglühen.
@MainActor struct RisingSparkles: View {
    let start: Date
    var origin: CGPoint
    var width: CGFloat = 160
    var count: Int = 14
    var color: Color = .white
    var lifetime: Double = 1.8
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
            let t = tl.date.timeIntervalSince(start)
            Canvas { ctx, _ in
                var rng = SeededRandom(seed: 4242)
                for i in 0..<count {
                    let delay = rng.range(0, 1.2)
                    let x0 = Double(origin.x) + rng.range(-Double(width) / 2, Double(width) / 2)
                    let rise = rng.range(140, 300)
                    let s = rng.range(6, 15)
                    let phase = rng.range(0, 6.28)
                    let loop = lifetime + 1.2
                    let local = (t - delay).truncatingRemainder(dividingBy: loop)
                    guard t > delay, local < lifetime else { continue }
                    let u = local / lifetime
                    let x = x0 + 10 * sin(phase + u * 6)
                    let y = Double(origin.y) - rise * Motion.ease(u)
                    let a = u < 0.2 ? u / 0.2 : (1 - u) / 0.8
                    let r = CGRect(x: x - s / 2, y: y - s / 2, width: s * (1 - 0.4 * u), height: s * (1 - 0.4 * u))
                    ctx.opacity = max(0, a)
                    ctx.fill(SparkShape().path(in: r), with: .color(color))
                    _ = i
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Glanzstreifen, der schräg über eine Fläche wandert (Start-Knopf, geschaffte Aufgabe, Rückmeldeleiste).
struct ShineSweep: ViewModifier {
    var active = true
    var period: Double = 2.6
    var opacity: Double = 0.45
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content.overlay {
            if active && !reduceMotion {
                TimelineView(.animation(minimumInterval: 1.0 / 60.0)) { tl in
                    GeometryReader { geo in
                        let t = tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: period) / period
                        let u = min(1, t / 0.45)                 // Streifen läuft in 45 % der Zeit durch, dann Pause
                        let w = geo.size.width
                        HStack(spacing: 10) {
                            Rectangle().fill(Color.white.opacity(opacity)).frame(width: 26)
                            Rectangle().fill(Color.white.opacity(opacity * 0.6)).frame(width: 10)
                        }
                        .frame(height: geo.size.height * 2)
                        .rotationEffect(.degrees(20))
                        .offset(x: -80 + CGFloat(Motion.ease(u)) * (w + 160), y: -geo.size.height / 2)
                        .opacity(u < 1 ? 1 : 0)
                    }
                    .allowsHitTesting(false)
                }
                .mask(content)
            }
        }
    }
}

extension View {
    func shineSweep(_ active: Bool = true, period: Double = 2.6, opacity: Double = 0.45) -> some View {
        modifier(ShineSweep(active: active, period: period, opacity: opacity))
    }
}
