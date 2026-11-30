import SwiftUI

// ============================================================================
// Flamme v7: Nils' Vorlage streak-v2-auswahl.svg (tools/art/flame_v7.py) – Schatten, Schale, Innenflamme mit Verlauf, Glanz, weißer Kern.
// Farbe nach Serie: rot ab 5 Tagen am Stück ohne Eis-Tag, sonst orange; Magie (besondere Zahlen 5, 10, 25, 40, 50, 75, dann jede 50 – StreakMagic),
// Eis (geschützt), grau (heute noch nicht gelernt).
// Rand, Innenflamme und Kern flackern verschieden schnell, der Kern pulsiert, der Schatten atmet mit. Funken steigen auf.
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
                    let k = animated ? Motion.clamp01(0.5 - 0.5 * cos(2 * Double.pi * t / 2.4)) : 0
                    Circle()
                        .fill(RadialGradient(colors: [Color(red: 1, green: 0.72, blue: 0.55, opacity: 0.6), Color(red: 1, green: 0.45, blue: 0.45, opacity: 0)],
                                             center: .center, startRadius: 0, endRadius: size * 0.875))
                        .frame(width: size * 1.75, height: size * 1.75)
                        .scaleEffect(1 + 0.12 * k)
                        .opacity(1 - 0.25 * k)
                        .offset(y: size * 0.12)
                }
                SVGView(name: lit ? tone.file : "flame-off", parts: layerStates(t: t, animated: animated), bleed: 0.06)
                    .frame(width: size, height: size)
                if lit && sparks && animated {
                    sparkLayer(t: t)
                }
            }
            .frame(width: size, height: size)
        }
        .frame(width: size, height: size)
        .opacity(lit ? 1 : 0.9)
        .accessibilityHidden(true)
    }

    private func layerStates(t: Double, animated: Bool) -> [String: SVGPartState] {
        let origin = SVGOrigin.box(0.45, 1.0)
        if !animated {
            return ["fl-o": SVGPartState(origin: origin), "fl-m": SVGPartState(origin: origin), "fl-i": SVGPartState(origin: origin)]
        }
        func phase(_ period: Double, _ delay: Double) -> Double {
            let v = (t - delay).truncatingRemainder(dividingBy: period)
            return (v < 0 ? v + period : v) / period
        }
        let uo = phase(1.9, 0)
        let um = phase(1.35, -0.4)
        let ui = phase(1.05, -0.7)
        let o = SVGPartState(
            scaleX: Motion.keyframes(uo, [(0, 1), (0.25, 0.985), (0.55, 1.02), (0.8, 0.99), (1, 1)]),
            scaleY: Motion.keyframes(uo, [(0, 1), (0.25, 1.035), (0.55, 0.975), (0.8, 1.02), (1, 1)]),
            skewX: Motion.keyframes(uo, [(0, 0), (0.25, -1.6), (0.55, 1.2), (0.8, -0.6), (1, 0)]),
            origin: origin)
        let m = SVGPartState(
            scaleX: Motion.keyframes(um, [(0, 1), (0.3, 1.03), (0.65, 0.96), (1, 1)]),
            scaleY: Motion.keyframes(um, [(0, 1), (0.3, 0.95), (0.65, 1.06), (1, 1)]),
            skewX: Motion.keyframes(um, [(0, 0), (0.3, 2), (0.65, -2.4), (1, 0)]),
            origin: origin)
        let i = SVGPartState(
            scaleX: Motion.keyframes(ui, [(0, 1), (0.4, 0.93), (0.7, 1.07), (1, 1)]),
            scaleY: Motion.keyframes(ui, [(0, 1), (0.4, 1.08), (0.7, 0.95), (1, 1)]),
            origin: .box(0.5, 0.6),
            opacity: 0.86 + 0.14 * (0.5 - 0.5 * cos(2 * Double.pi * t / 0.9)))
        let gl = SVGPartState(dy: Motion.keyframes(uo, [(0, 0), (0.25, -1), (0.55, 0.6), (1, 0)]), opacity: 0.8 + 0.2 * (0.5 - 0.5 * cos(2 * Double.pi * t / 1.7)))
        let sh = SVGPartState(scaleX: Motion.keyframes(uo, [(0, 1), (0.25, 0.96), (0.55, 1.04), (1, 1)]), origin: .box(0.5, 0.5))
        return ["fl-o": o, "fl-m": m, "fl-i": i, "fl-g": gl, "fl-s": sh]
    }

    private func sparkLayer(t: Double) -> some View {
        return Canvas { ctx, sz in
            var i = 0
            while i < 7 {
                let delay = Double(i) * 0.32 + 0.6
                let local = t - delay
                if local >= 0 {
                    let u = local.truncatingRemainder(dividingBy: 2.3) / 2.3
                    let alpha = u < 0.15 ? u / 0.15 * 0.95 : 0.95 * (1 - (u - 0.15) / 0.85)
                    let rise = 130 * (1 - pow(1 - u, 2))
                    let scale = 1 - 0.7 * u
                    let x = sz.width * (0.30 + Double(i) * 0.065) + Double(i - 3) * 5 * u
                    let y = sz.height * 0.66 - rise
                    let r = 3.5 * scale
                    let dot = Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
                    ctx.fill(dot, with: .color(Color(hex: 0xFFD45A, opacity: max(0, alpha))))
                }
                i += 1
            }
        }
        .frame(width: size, height: size)
        .allowsHitTesting(false)
    }
}
