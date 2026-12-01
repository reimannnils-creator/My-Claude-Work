import SwiftUI

// ============================================================================
// Truhe v8 (Vorlage Nils, tools/art/chars_v8.py → chest-*.svg): gewölbter Deckel, Beschläge, Schlüsselloch-Schloss, 4 Seltenheiten, Deckel fliegt beim Öffnen hoch und federt nach,
// Innenleben glüht, Funkeln, Naht blitzt beim Aufbrechen.
// Bewegung (docs/ANIMATIONEN.md): Deckel springt mit Feder auf (überschwingt, federt nach), Innenschein wächst mit;
// .ready steht still und klopft alle 3,4 s zweimal (wie von innen), Funkeln nur ab und zu; idleShake rattert in kurzen Stößen,
// der Deckel klappert mit.
// Die Innenseite (ch-in) ist im Export nicht enthalten und wird hier nativ als Zusatzzeichnung nach „ch-base“ gemalt.
// ============================================================================

enum ChestMode {
    case closed      // geschlossen, ruhig
    case ready       // geschlossen, hüpft und funkelt (bereit zum Öffnen)
    case open        // Deckel offen, Innenleben sichtbar
    case off         // verblasst (noch nicht erreichbar)
}

@MainActor struct ChestView: View {
    var rarity: ChestRarity
    var mode: ChestMode = .closed
    var width: CGFloat = 80
    /// Glühen hinter der Truhe (cn-glow).
    var glow = false
    /// Naht blitzt (Truhe wird gerade aufgebrochen).
    var shaking = false
    /// Sanftes Wackeln der Vollbild-Truhe (chidle).
    var idleShake = false
    /// Pillen-Schatten aus der Datei zeigen. Der Truhen-Bildschirm malt seinen eigenen (bleibt beim Hochspringen am Boden).
    var showShadow = true

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var openStart: Date? = nil

    private var height: CGFloat { return width * 112.0 / 120.0 }

    private var needsClock: Bool {
        if reduceMotion { return false }
        if mode == .ready || mode == .closed || shaking || idleShake || glow { return true }
        if mode == .open, let s = openStart, Date().timeIntervalSince(s) < 2.0 { return true }
        return false
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: !needsClock)) { tl in
            content(at: tl.date)
        }
        .frame(width: width, height: height)
        .saturation(mode == .off ? 0.55 : 1)
        .brightness(mode == .off ? 0.04 : 0)
        .opacity(mode == .off ? 0.8 : 1)
        .onAppear {
            if mode == .open && openStart == nil { openStart = Date.distantPast }
        }
        .onChange(of: mode) { _, new in
            if new == .open { openStart = Date() } else { openStart = nil }
        }
        .accessibilityHidden(true)
    }

    private func content(at date: Date) -> some View {
        let pal = ChestPalette.of(rarity)
        let t = date.timeIntervalSinceReferenceDate
        let moving = !reduceMotion
        var parts: [String: SVGPartState] = [:]
        if !showShadow { parts["ch-sh"] = SVGPartState.hiddenPart }
        var pose = MascotPose()

        // Deckel: springt mit Feder auf (überschwingt, federt in die offene Lage), bleibt am Scharnier rechts, linke Kante klappt hoch
        var openK = 1.0
        if mode == .open {
            let since = reduceMotion ? 10 : (openStart.map { date.timeIntervalSince($0) } ?? 10)
            let e = Motion.spring(since, response: 0.36, damping: 0.42)
            let r = Motion.spring(since - 0.02, response: 0.5, damping: 0.35)
            openK = Motion.window(since, 0.03, 0.3)
            parts["ch-lid"] = SVGPartState(dy: -20 * e, rotate: -18 * r, origin: .point(CGPoint(x: 104, y: 66)))   // v8: Scharnier rechts, linke Kante klappt hoch
        }

        // Funkeln auf dem Deckel: nur ab und zu (1,2–1,9 s in jedem 3,4-s-Takt)
        if mode == .closed || mode == .ready {
            if moving {
                let u = t.truncatingRemainder(dividingBy: 3.4)
                let k = sin(Motion.window(u, 1.2, 1.9) * Double.pi)
                parts["ch-tw"] = SVGPartState(rotate: 45 * k, scaleX: 0.3 + 0.7 * k, scaleY: 0.3 + 0.7 * k, origin: .box(0.5, 0.5), opacityOverride: k)
            } else {
                parts["ch-tw"] = SVGPartState(opacityOverride: 0)
            }
        } else {
            parts["ch-tw"] = SVGPartState.hiddenPart
        }

        // Naht blitzt beim Aufbrechen (das Rütteln macht der Truhen-Bildschirm)
        if shaking && mode != .open && moving {
            let on = Int(t / 0.09) % 2 == 0
            parts["ch-seam"] = SVGPartState(opacityOverride: on ? 0.35 : 1)
        }

        // Ganzer Körper
        if moving {
            if mode == .ready {
                // still, dann zweimal klopfen (zweites kleiner), jeweils kleiner Hüpfer mit Kippen
                let u = t.truncatingRemainder(dividingBy: 3.4)
                let k1 = Motion.window(u, 2.5, 2.72), k2 = Motion.window(u, 2.84, 3.02)
                pose.dy = -CGFloat(Motion.arc(k1, 0.06) + Motion.arc(k2, 0.04)) * height
                pose.rotate = -5 * sin(k1 * Double.pi) + 4 * sin(k2 * Double.pi)
            } else if idleShake && mode == .closed {
                // kurze Rattel-Stöße alle 2,6 s, Deckel klappert mit
                let u = t.truncatingRemainder(dividingBy: 2.6)
                let env = u < 0.5 ? 1 - u / 0.5 : 0
                let v = sin(2 * Double.pi * 14 * u)
                pose.rotate = 4.5 * v * env
                pose.dy = -CGFloat(0.015 * abs(v) * env) * height
                parts["ch-lid"] = SVGPartState(dy: -2.5 * abs(sin(2 * Double.pi * 14 * u + 0.8)) * env)
            }
        }

        var overlays: [String: SVGOverlay] = [:]
        if mode == .open {
            let openKv = openK
            let inside = pal.inside
            let glowColor = pal.glow
            overlays["ch-base"] = { ctx in
                // v6: Öffnung oben auf dem Korpus (Vorderansicht) – dunkles Inneres, darauf ein flacher Lichtschein
                let inner = Path(roundedRect: CGRect(x: 22, y: 56, width: 76, height: 9), cornerRadius: 4.5)
                ctx.fill(inner, with: .color(inside))
                var g = ctx
                g.translateBy(x: 60, y: 60)
                g.scaleBy(x: CGFloat(0.2 + 0.8 * openKv), y: CGFloat(5.0 / 36 * (0.2 + 0.8 * openKv)))
                g.opacity = openKv
                let disc = Path(ellipseIn: CGRect(x: -36, y: -36, width: 72, height: 72))
                let grad = Gradient(stops: [
                    Gradient.Stop(color: glowColor, location: 0),
                    Gradient.Stop(color: glowColor.opacity(0.55), location: 0.55),
                    Gradient.Stop(color: glowColor.opacity(0), location: 1)
                ])
                g.fill(disc, with: .radialGradient(grad, center: .zero, startRadius: 0, endRadius: 36))
            }
        }

        let anchor = UnitPoint(x: 0.5, y: 0.92)
        let glowPulse = moving ? Motion.clamp01(0.5 - 0.5 * cos(2 * Double.pi * t / 2.0)) : 0
        return ZStack {
            if glow {
                Circle()
                    .fill(RadialGradient(colors: [Color(hex: 0xFFE88C, opacity: 0.95), Color(hex: 0xFFD25A, opacity: 0)],
                                         center: .center, startRadius: 0, endRadius: width * 0.75))
                    .frame(width: width * 1.5, height: width * 1.5)
                    .scaleEffect(1 + 0.12 * glowPulse)
                    .opacity(1 - 0.25 * glowPulse)
                    .offset(y: height * 0.06)
            }
            SVGView(name: "chest-\(rarity.rawValue)", parts: parts, overlays: overlays, bleed: 0.5)
                .rotationEffect(.degrees(pose.rotate), anchor: anchor)
                .offset(x: pose.dx, y: pose.dy)
        }
    }
}
