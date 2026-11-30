import SwiftUI

// ============================================================================
// Truhe v8 (Vorlage Nils, tools/art/chars_v8.py → chest-*.svg): gewölbter Deckel, Beschläge, Schlüsselloch-Schloss, 4 Seltenheiten, Deckel fliegt beim Öffnen hoch und federt nach,
// Innenleben glüht, Funkeln, Naht blitzt beim Aufbrechen.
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
        if mode == .open, let s = openStart, Date().timeIntervalSince(s) < 1.2 { return true }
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

        // Deckel
        if mode == .open {
            let since = openStart.map { date.timeIntervalSince($0) } ?? 100
            let u = reduceMotion ? 1 : Motion.clamp01(since / 0.9)
            var dx = 0.0
            var dy = 0.0
            var rot = 0.0
            // Deckel fliegt hoch, dreht sich, fällt zurück und federt in der offenen Lage nach
            if u < 0.38 {
                let k = Motion.pop(u / 0.38)
                dx = -3 * k; dy = -78 * k; rot = 24 * k
            } else {
                let k = Motion.pop((u - 0.38) / 0.62)
                dx = -3 + 5 * k; dy = -78 + 48 * k; rot = 24 - 11 * k
            }
            parts["ch-lid"] = SVGPartState(dx: dx, dy: dy, rotate: rot, origin: .point(CGPoint(x: 104, y: 66)))   // v8: Scharnier hinten rechts am Deckelrand (Vorlage Nils)
        }

        // Funkeln auf dem Deckel (twk 2,4 s)
        if mode == .closed || mode == .ready {
            if moving {
                let u = (t.truncatingRemainder(dividingBy: 2.4)) / 2.4
                let k = u <= 0.5 ? u * 2 : (1 - u) * 2
                parts["ch-tw"] = SVGPartState(rotate: 45 * k, scaleX: 0.3 + 0.7 * k, scaleY: 0.3 + 0.7 * k, origin: .box(0.5, 0.5), opacityOverride: k)
            } else {
                parts["ch-tw"] = SVGPartState(opacityOverride: 0)
            }
        } else {
            parts["ch-tw"] = SVGPartState.hiddenPart
        }

        // Naht blitzt
        if shaking && mode != .open && moving {
            let on = Int(t / 0.15) % 2 == 0
            parts["ch-seam"] = SVGPartState(opacityOverride: on ? 0.35 : 1)
            pose.dx = CGFloat(Int(t / 0.05) % 2 == 0 ? -2 : 2)
        }

        // Ganzer Körper
        if moving {
            if mode == .ready {
                let u = (t.truncatingRemainder(dividingBy: 2.2)) / 2.2
                let ty = Motion.keyframes(u, [(0, 0), (0.52, 0), (0.60, -0.09), (0.68, -0.09), (0.76, -0.04), (0.84, 0), (1, 0)])
                let rot = Motion.keyframes(u, [(0, 0), (0.52, 0), (0.60, -7), (0.68, 7), (0.76, -3), (0.84, 0), (1, 0)])
                pose.dy = CGFloat(ty) * height
                pose.rotate = rot
            } else if idleShake && mode == .closed {
                let u = (t.truncatingRemainder(dividingBy: 2.6)) / 2.6
                let ty = Motion.keyframes(u, [(0, 0), (0.08, -0.05), (0.16, -0.05), (0.24, -0.02), (0.32, 0), (1, 0)])
                let rot = Motion.keyframes(u, [(0, 0), (0.08, -5), (0.16, 5), (0.24, -2), (0.32, 0), (1, 0)])
                pose.dy = CGFloat(ty) * height
                pose.rotate = rot
            }
        }

        var overlays: [String: SVGOverlay] = [:]
        if mode == .open {
            let inside = pal.inside
            let glowColor = pal.glow
            overlays["ch-base"] = { ctx in
                // v6: Öffnung oben auf dem Korpus (Vorderansicht) – dunkles Inneres, darauf ein flacher Lichtschein
                let inner = Path(roundedRect: CGRect(x: 22, y: 56, width: 76, height: 9), cornerRadius: 4.5)
                ctx.fill(inner, with: .color(inside))
                var g = ctx
                g.translateBy(x: 60, y: 60)
                g.scaleBy(x: 1, y: 5.0 / 36)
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
