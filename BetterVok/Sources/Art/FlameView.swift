import SwiftUI

// ============================================================================
// Flamme v7: Nils' Vorlage streak-v2-auswahl.svg (tools/art/flame_v7.py) – Schatten, Schale, Innenflamme mit Verlauf, Glanz, weißer Kern.
// Farbe nach Serie: rot ab 5 Tagen am Stück ohne Eis-Tag, sonst orange; Magie (besondere Zahlen 5, 10, 25, 40, 50, 75, dann jede 50 – StreakMagic),
// Eis (geschützt), grau (heute noch nicht gelernt).
// Flackern wie echtes Feuer (docs/ANIMATIONEN.md): Rauschen statt Schleife, Spitzen bewegen sich mehr als der Fuß, alle paar
// Sekunden ein Auflodern; Funken lösen sich an den Spitzen, treiben im Wind und verglühen. FlameIgnition = Anzünden.
// ============================================================================

enum FlameTone {
    case orange, red, magic, frost
    init(_ f: StreakFlame) {
        switch f {
        case .orange: self = .orange
        case .red: self = .red
        case .magic: self = .magic
        }
    }
    /// Farbe aus Serienlänge und Tagen am Stück ohne Eis-Tag (Magie vor Rot vor Orange).
    static func of(streak: Int, run: Int) -> FlameTone { return FlameTone(StreakFlame.of(streak: streak, run: run)) }
    @MainActor static func of(_ store: AppStore) -> FlameTone { return FlameTone(store.streakFlame) }
    var file: String {
        switch self {
        case .orange: return "flame"
        case .red: return "flame-red"
        case .magic: return "flame-magic"
        case .frost: return "flame-frost"
        }
    }
    /// Symbol für Kopfleiste und Kacheln (il-*).
    var icon: String {
        switch self {
        case .orange, .frost: return "flame"
        case .red: return "flame-red"
        case .magic: return "flame-magic"
        }
    }
    /// Schriftfarbe (Schalenfarbe der Vorlage).
    var ink: Color {
        switch self {
        case .orange: return Color(hex: 0xE88A1A)
        case .red: return Color(hex: 0xDE3856)
        case .magic: return Color(hex: 0x2B2F9E)
        case .frost: return Theme.frost
        }
    }
    /// Farbe der Funken.
    var spark: Color {
        switch self {
        case .orange: return Color(hex: 0xFFD45A)
        case .red: return Color(hex: 0xFFB36B)
        case .magic: return Color(hex: 0xB9F3FF)
        case .frost: return Color(hex: 0xDDF4FF)
        }
    }
    /// Farbe des Hitzerings beim Anzünden.
    var heat: Color {
        switch self {
        case .orange: return Color(hex: 0xFFC731)
        case .red: return Color(hex: 0xF07E39)
        case .magic: return Color(hex: 0xB07BFF)
        case .frost: return Color(hex: 0x71BAFF)
        }
    }
    /// Verlauf der großen Serienzahl (Farben der Innenflamme der Vorlage).
    var numberGradient: LinearGradient {
        switch self {
        case .orange: return LinearGradient(colors: [Color(hex: 0xFFC731), Color(hex: 0xF28E1D)], startPoint: .top, endPoint: .bottom)
        case .red: return LinearGradient(colors: [Color(hex: 0xF07E39), Color(hex: 0xE03B5D)], startPoint: .top, endPoint: .bottom)
        case .magic: return LinearGradient(colors: [Color(hex: 0xFF7AD9), Color(hex: 0xB07BFF), Color(hex: 0x5B8CFF), Color(hex: 0x3DD6F5)],
                                           startPoint: .topLeading, endPoint: .bottomTrailing)
        case .frost: return LinearGradient(colors: [Color(hex: 0x71BAFF), Color(hex: 0x1C8CF6)], startPoint: .top, endPoint: .bottom)
        }
    }
}

@MainActor struct FlameView: View {
    var size: CGFloat = 120
    var lit = true
    var sparks = true
    var glow = false
    var tone: FlameTone = .orange

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let animated = lit && !reduceMotion
        return TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: !animated)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            ZStack {
                if lit && glow {
                    let k = animated ? 0.5 + 0.5 * Motion.noise(t * 0.9, 4) : 0
                    Circle()
                        .fill(RadialGradient(colors: [tone.heat.opacity(0.45), tone.heat.opacity(0)],
                                             center: .center, startRadius: 0, endRadius: size * 0.875))
                        .frame(width: size * 1.75, height: size * 1.75)
                        .scaleEffect(1 + 0.08 * k + 0.1 * FlameView.flare(t))
                        .offset(y: size * 0.12)
                }
                SVGView(name: lit ? tone.file : "flame-off", parts: animated ? FlameView.flicker(t: t) : FlameView.still, bleed: 0.06)
                    .frame(width: size, height: size)
                if lit && sparks && animated {
                    FlameSparks(t: t, size: size, color: tone.spark)
                }
            }
            .frame(width: size, height: size)
        }
        .frame(width: size, height: size)
        .opacity(lit ? 1 : 0.9)
        .accessibilityHidden(true)
    }

    static let foot = SVGOrigin.box(0.45, 1.0)
    static let still: [String: SVGPartState] = ["fl-o": SVGPartState(origin: foot), "fl-m": SVGPartState(origin: foot), "fl-i": SVGPartState(origin: foot)]

    /// Kurzes Auflodern etwa alle 5,3 s (0 … 1 … 0 in 0,45 s).
    static func flare(_ t: Double) -> Double {
        let p = 5.3
        let u = (t.truncatingRemainder(dividingBy: p) + p).truncatingRemainder(dividingBy: p)
        guard u < 0.45 else { return 0 }
        let k = u / 0.45
        return sin(k * Double.pi) * (1 - 0.35 * k)
    }

    /// Flackern aus Rauschen; `amp` 0 … 1 (beim Anzünden langsam einblenden). Neigung um den Fuß = Spitzen wandern mehr.
    static func flicker(t: Double, amp: Double = 1) -> [String: SVGPartState] {
        let f = flare(t) * amp
        let n1 = Motion.noise(t * 1.1, 1) * amp
        let n2 = Motion.noise(t * 1.45, 5) * amp
        let n3 = Motion.noise(t * 1.9, 9) * amp
        let o = SVGPartState(scaleX: 1 - 0.018 * n1 + 0.02 * f, scaleY: 1 + 0.032 * n1 + 0.07 * f,
                             skewX: 2.4 * Motion.noise(t * 0.85, 3) * amp, origin: foot)
        let m = SVGPartState(scaleX: 1 - 0.03 * n2 + 0.02 * f, scaleY: 1 + 0.055 * n2 + 0.09 * f,
                             skewX: 3.4 * Motion.noise(t * 1.15, 7) * amp, origin: foot)
        let i = SVGPartState(scaleX: 1 - 0.04 * n3, scaleY: 1 + 0.07 * n3 + 0.06 * f, origin: .box(0.5, 0.75),
                             opacity: 0.9 + 0.1 * Motion.noise(t * 2.6, 11) * amp)
        let gl = SVGPartState(dy: -1.2 * n1, opacity: 0.85 + 0.15 * Motion.noise(t * 1.3, 13) * amp)
        let sh = SVGPartState(scaleX: 1 + 0.035 * n1 + 0.06 * f, origin: .box(0.5, 0.5), opacity: 1 - 0.15 * f)
        return ["fl-o": o, "fl-m": m, "fl-i": i, "fl-g": gl, "fl-s": sh]
    }
}

/// Funken: lösen sich an den Spitzen (oberes Drittel), steigen mit Auftrieb, treiben im Wind, werden kleiner und verglühen.
/// Jeder Funke hat eigene Dauer und Startlage; nach jedem Zyklus würfelt er neu (wiederholbarer Zufall, kein Springen).
@MainActor struct FlameSparks: View {
    let t: Double
    let size: CGFloat
    let color: Color
    var count = 6
    var body: some View {
        Canvas { ctx, sz in
            var i = 0
            while i < count {
                let period = 1.6 + Double(i % 3) * 0.45 + Double(i) * 0.07
                let shifted = t + Double(i) * 0.83
                let cycle = floor(shifted / period)
                let u = (shifted - cycle * period) / period
                var r = SeededRandom(seed: UInt64(1000 + i * 97) &+ UInt64(max(0, cycle)) &* 7919)
                let x0 = sz.width * r.range(0.36, 0.62)
                let y0 = sz.height * r.range(0.22, 0.38)
                let rise = sz.height * r.range(0.28, 0.45)
                let drift = sz.width * 0.07 * Motion.noise(shifted * 1.7, Double(i))
                let x = x0 + drift + sz.width * 0.04 * u
                let y = y0 - rise * Motion.easeOutCubic(u)
                let rad = size * 0.028 * (1 - 0.75 * u) * r.range(0.7, 1.15)
                let alpha = u < 0.12 ? u / 0.12 : pow(1 - (u - 0.12) / 0.88, 1.6)
                ctx.fill(Path(ellipseIn: CGRect(x: x - rad, y: y - rad, width: rad * 2, height: rad * 2)), with: .color(color.opacity(alpha)))
                i += 1
            }
        }
        .frame(width: size, height: size)
        .allowsHitTesting(false)
    }
}

/// Anzünden (Serie, docs/ANIMATIONEN.md): kalte graue Flamme → Funke fliegt im Bogen zum Fuß → Farbe frisst sich mit welliger
/// Kante nach oben, die Flamme holt aus und schießt hoch (gestreckt, überschwingt), Innenflamme und Kern folgen versetzt,
/// Hitzering, Glut stiebt; danach geht sie fließend ins normale Flackern über. `t` = Sekunden seit Start (< 0: noch kalt).
@MainActor struct FlameIgnition: View {
    let t: Double
    var size: CGFloat = 176
    var tone: FlameTone = .orange

    /// Zeitpunkte (s)
    static let sparkStart = 0.45, ignite = 0.80, shoot = 0.95

    var body: some View {
        let fill = Motion.easeInOutCubic(Motion.window(t, FlameIgnition.ignite, FlameIgnition.ignite + 0.28))
        let s = Motion.spring(t - FlameIgnition.shoot, response: 0.46, damping: 0.36)
        let v = Motion.springVelocity(t - FlameIgnition.shoot, response: 0.46, damping: 0.36)
        let pre = Motion.easeOutCubic(Motion.window(t, FlameIgnition.ignite, FlameIgnition.shoot))
        let k = t < FlameIgnition.shoot ? -0.13 * pre : -0.13 * (1 - s) + 0.024 * v
        let sq = Motion.squash(k)
        let grow = t < FlameIgnition.shoot ? 0.9 : 0.9 + 0.1 * s
        return ZStack {
            heatRing
            ZStack {
                SVGView(name: "flame-off", parts: FlameView.still, bleed: 0.06)
                SVGView(name: tone.file, parts: litParts, bleed: 0.06)
                    .mask(alignment: .bottom) { WaveFill(level: fill, phase: t * 9) }
            }
            .frame(width: size, height: size)
            .scaleEffect(x: grow * sq.x, y: grow * sq.y, anchor: .bottom)
            embers
            flyingSpark
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    /// Innenflamme schießt 0,06 s nach der Schale hoch, der Kern blüht 0,14 s danach auf; ab 1,5 s blendet das Flackern ein.
    private var litParts: [String: SVGPartState] {
        var p = FlameView.flicker(t: t, amp: Motion.window(t, 1.5, 2.4))
        let m = Motion.spring(t - FlameIgnition.shoot - 0.06, response: 0.42, damping: 0.42)
        let c = Motion.spring(t - FlameIgnition.shoot - 0.14, response: 0.38, damping: 0.5)
        if var mm = p["fl-m"] { mm.scaleY *= 0.55 + 0.45 * m; mm.scaleX *= 0.8 + 0.2 * m; p["fl-m"] = mm }
        if var ii = p["fl-i"] { ii.scaleX *= max(0.01, c); ii.scaleY *= max(0.01, c); ii.origin = .box(0.5, 0.7); p["fl-i"] = ii }
        if var gg = p["fl-g"] { gg.opacity *= Motion.window(t, 1.05, 1.35); p["fl-g"] = gg }
        return p
    }

    private var heatRing: some View {
        let u = Motion.window(t, FlameIgnition.shoot, FlameIgnition.shoot + 0.9)
        return Circle()
            .fill(RadialGradient(colors: [tone.heat.opacity(0.5), tone.heat.opacity(0)], center: .center, startRadius: 0, endRadius: size * 0.6))
            .frame(width: size * 1.2, height: size * 1.2)
            .scaleEffect(0.4 + 1.3 * Motion.easeOutCubic(u))
            .opacity(u <= 0 ? 0 : (1 - u))
            .offset(y: size * 0.12)
    }

    /// Funke vom Streichholz: Bogen von oben rechts zum Fuß der Flamme, mit kurzem Schweif.
    private var flyingSpark: some View {
        Canvas { ctx, sz in
            let u0 = Motion.window(t, FlameIgnition.sparkStart, FlameIgnition.ignite)
            guard u0 > 0, u0 < 1 else { return }
            var j = 0
            while j < 4 {
                let u = max(0, u0 - Double(j) * 0.05)
                let e = Motion.easeInCubic(u) * 0.6 + u * 0.4
                let x = sz.width * (0.98 - 0.5 * e)
                let y = sz.height * (0.05 + 0.85 * e) - Motion.arc(u, sz.height * 0.22)
                let r = size * (0.035 - 0.007 * Double(j))
                ctx.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r)),
                         with: .color(tone.spark.opacity(j == 0 ? 1 : 0.5 - 0.12 * Double(j))))
                j += 1
            }
        }
        .frame(width: size, height: size)
        .allowsHitTesting(false)
    }

    /// Glut stiebt beim Hochschießen: 12 Teilchen fächern nach oben, Auftrieb und Luftwiderstand, verglühen nach ~1 s.
    private var embers: some View {
        Canvas { ctx, sz in
            let tt = t - FlameIgnition.shoot - 0.1
            guard tt > 0, tt < 1.3 else { return }
            var r = SeededRandom(seed: 4242)
            var i = 0
            while i < 12 {
                let ang = Double.pi * (-0.5 + r.range(-0.42, 0.42))
                let sp = sz.height * r.range(0.9, 1.6)
                let life = r.range(0.7, 1.25)
                let u = min(1, tt / life)
                let travel = (1 - exp(-3.2 * tt)) / 3.2
                let x = sz.width * 0.5 + cos(ang) * sp * travel + sz.width * 0.03 * Motion.noise(tt * 3, Double(i))
                let y = sz.height * 0.24 + sin(ang) * sp * travel - sz.height * 0.12 * tt
                let rad = size * 0.022 * (1 - 0.7 * u)
                if u < 1 {
                    ctx.fill(Path(ellipseIn: CGRect(x: x - rad, y: y - rad, width: 2 * rad, height: 2 * rad)),
                             with: .color(tone.spark.opacity(pow(1 - u, 1.3))))
                }
                i += 1
            }
        }
        .frame(width: size, height: size)
        .allowsHitTesting(false)
    }
}

/// Füllmaske mit welliger Oberkante (Farbe frisst sich wie Feuer nach oben, nicht als gerade Linie).
struct WaveFill: Shape {
    var level: Double
    var phase: Double
    func path(in rect: CGRect) -> Path {
        var p = Path()
        guard level > 0 else { return p }
        if level >= 1 { p.addRect(rect.insetBy(dx: -rect.width, dy: -rect.height)); return p }
        let h = rect.height * 1.15
        let top = rect.maxY - h * level
        let amp = rect.height * 0.045 * (1 - level)
        p.move(to: CGPoint(x: rect.minX - 10, y: rect.maxY + 10))
        p.addLine(to: CGPoint(x: rect.minX - 10, y: top))
        var x = rect.minX - 10
        while x <= rect.maxX + 10 {
            let xr = Double(x / rect.width)
            let w1: Double = sin(xr * 9 + phase)
            let w2: Double = sin(xr * 17 - phase * 1.3)
            let y: CGFloat = top + amp * CGFloat(w1 + 0.6 * w2)
            p.addLine(to: CGPoint(x: x, y: y))
            x += 4
        }
        p.addLine(to: CGPoint(x: rect.maxX + 10, y: rect.maxY + 10))
        p.closeSubpath()
        return p
    }
}

/// Eis-Flamme friert ein (Winterschlaf gekauft, docs/ANIMATIONEN.md): die Zapfen wachsen nach unten wie Eiszapfen,
/// der Körper gefriert aus der Mitte (Feder), der Kern blitzt auf, die Glanzrauten funkeln; danach alle 3 s ein Glanzlicht.
@MainActor struct FrostFlameIn: View {
    var size: CGFloat = 96
    @State private var start = Date()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
            let t = reduceMotion ? 9 : tl.date.timeIntervalSince(start)
            let drip = Motion.spring(t, response: 0.42, damping: 0.6)
            let bodyK = Motion.spring(t - 0.12, response: 0.4, damping: 0.5)
            let core = Motion.spring(t - 0.26, response: 0.32, damping: 0.45)
            let flash = sin(Motion.window(t, 0.36, 0.56) * Double.pi)
            let glint = sin(Motion.window((t - 0.8).truncatingRemainder(dividingBy: 3), 0, 0.4) * Double.pi) * (t > 0.8 ? 1 : 0)
            SVGView(name: "flame-frost", parts: [
                "fl-o": SVGPartState(scaleX: 0.85 + 0.15 * drip, scaleY: max(0.01, 0.3 + 0.7 * drip), origin: .box(0.5, 0.0)),
                "fl-m": SVGPartState(scaleX: max(0.01, bodyK), scaleY: max(0.01, bodyK), origin: .box(0.5, 0.55)),
                "fl-i": SVGPartState(scaleX: max(0.01, core), scaleY: max(0.01, core), origin: .box(0.5, 0.5)),
                "fl-g": SVGPartState(scaleX: 1 + 0.5 * flash, scaleY: 1 + 0.5 * flash, origin: .box(0.5, 0.5),
                                     opacity: Motion.window(t, 0.3, 0.45) * (0.75 + 0.25 * max(flash, glint))),
            ], bleed: 0.06)
            .frame(width: size, height: size)
        }
        .onAppear { start = Date() }
        .accessibilityHidden(true)
    }
}
