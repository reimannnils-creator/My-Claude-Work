import SwiftUI

// ============================================================================
// Figuren: Piks (Igel), Flitz (blauer Vogel), Bär Waldpost, Prof. Fuchs.
// Stimmungen = eigene SVG-Dateien (piks-idle … piks-zap, flitz-*, char-baer-*, char-fuchs-*).
// Bewegungen sind aus glanz.css / app.css nachgebaut (Atmen, Hüpfen, Senken, Blitz-Zittern, Flügelschlag, Sprechen, Zuhören).
// Bei „Bewegung reduzieren“ steht die Figur still.
// ============================================================================

enum MascotMood: String, CaseIterable {
    case idle, happy, cheer, sad, think, sleep, zap, blink
}

struct MascotPose {
    var dx: CGFloat = 0
    var dy: CGFloat = 0
    var rotate: Double = 0
    var sx: CGFloat = 1
    var sy: CGFloat = 1
}

enum MascotMotion {
    static func ease(_ x: Double) -> Double {
        let c = max(0, min(1, x))
        return c * c * (3 - 2 * c)
    }

    /// Wert zwischen Schlüsselbildern (u = 0...1), mit weichem Übergang je Abschnitt.
    static func kf(_ u: Double, _ frames: [(Double, Double)]) -> Double {
        guard let first = frames.first else { return 0 }
        if u <= first.0 { return first.1 }
        var i = 1
        while i < frames.count {
            let a = frames[i - 1]
            let b = frames[i]
            if u <= b.0 {
                let k = (u - a.0) / max(0.0001, b.0 - a.0)
                return a.1 + (b.1 - a.1) * ease(k)
            }
            i += 1
        }
        return frames[frames.count - 1].1
    }

    /// 0 → 1 → 0 über eine Periode.
    static func wave(_ t: Double, _ period: Double) -> Double {
        return 0.5 - 0.5 * cos(2 * Double.pi * t / max(0.001, period))
    }

    /// Hüpfen (hop in app.css): Dauer d, `count` Wiederholungen.
    static func hop(_ t: Double, duration d: Double, count: Int, height: CGFloat) -> MascotPose {
        var pose = MascotPose()
        let total = d * Double(count)
        if t < 0 || t >= total { return pose }
        let u = (t.truncatingRemainder(dividingBy: d)) / d
        let lift = min(16, height * 0.17)
        pose.dy = CGFloat(kf(u, [(0, 0), (0.3, 0), (0.6, -Double(lift)), (1, 0)]))
        pose.sx = CGFloat(kf(u, [(0, 1), (0.3, 1.06), (0.6, 0.96), (1, 1)]))
        pose.sy = CGFloat(kf(u, [(0, 1), (0.3, 0.93), (0.6, 1.05), (1, 1)]))
        return pose
    }
}

@MainActor struct MascotView: View {
    var kind: CharacterKind = .piks
    var mood: MascotMood = .idle
    var width: CGFloat = 96
    var talking = false
    var listening = false
    var animated = true
    var autoBlink = true

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()
    @State private var moodStart = Date()

    private var aspect: CGFloat { return kind == .piks ? 522.0 / 344.0 : 1 }
    private var height: CGFloat { return width / aspect }

    var body: some View {
        Group {
            if animated && !reduceMotion {
                TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { tl in
                    figure(at: tl.date)
                }
            } else {
                figure(at: nil)
            }
        }
        .frame(width: width, height: height)
        .onChange(of: mood) { _, _ in moodStart = Date() }
        .accessibilityHidden(true)
    }

    // MARK: Datei je Figur und Stimmung

    private func fileName(_ m: MascotMood) -> String {
        switch kind {
        case .piks: return "piks-\(m.rawValue)"
        case .flitz: return "flitz-\(m.rawValue)"
        case .baer, .fuchs:
            let prefix = kind.artPrefix
            switch m {
            case .idle: return "\(prefix)-idle"
            case .happy, .cheer, .zap: return "\(prefix)-happy"
            case .think: return "\(prefix)-think"
            case .sad: return "\(prefix)-sad"
            case .blink, .sleep: return "\(prefix)-blink"
            }
        }
    }

    private func figure(at date: Date?) -> some View {
        let t = date.map { $0.timeIntervalSince(moodStart) } ?? 100
        let tg = date.map { $0.timeIntervalSince(born) } ?? 0
        let moving = date != nil
        let blinking = moving && autoBlink && (mood == .idle) && tg.truncatingRemainder(dividingBy: 3.2) > 3.04
        let name = fileName(blinking ? .blink : mood)
        let pose = wholePose(t: t, tg: tg, moving: moving)
        var parts = partStates(t: t, tg: tg, moving: moving)

        let openMouth = moving && talking && kind == .piks && mood != .happy && mood != .cheer && Int(tg / 0.18) % 2 == 0
        if openMouth { parts["mo-smile"] = SVGPartState.hiddenPart }

        let anchor = UnitPoint(x: 0.5, y: kind == .flitz ? 0.94 : 0.96)
        return ZStack {
            SVGView(name: name, parts: parts, bleed: 0.22)
            if openMouth {
                SVGView(name: "piks-happy", parts: [:], only: ["mo-open"], bleed: 0.22)
            }
        }
        .scaleEffect(x: pose.sx, y: pose.sy, anchor: anchor)
        .rotationEffect(.degrees(pose.rotate), anchor: anchor)
        .offset(x: pose.dx, y: pose.dy)
    }

    // MARK: Bewegung der ganzen Figur

    private func wholePose(t: Double, tg: Double, moving: Bool) -> MascotPose {
        var p = MascotPose()
        guard moving else { return p }
        switch kind {
        case .piks:
            switch mood {
            case .happy: p = MascotMotion.hop(t, duration: 0.6, count: 1, height: height)
            case .cheer: p = MascotMotion.hop(t, duration: 0.7, count: 3, height: height)
            case .sad:
                let k = MascotMotion.ease(t / 0.5)
                p.sx = CGFloat(1 + 0.02 * k)
                p.sy = CGFloat(1 - 0.03 * k)
            case .think: p.rotate = -2
            case .zap:
                let u = tg.truncatingRemainder(dividingBy: 0.52) / 0.52
                p.dy = CGFloat(MascotMotion.kf(u, [(0, 0), (0.38, -0.10 * Double(height)), (0.7, 0), (1, 0)]))
                p.sx = CGFloat(MascotMotion.kf(u, [(0, 1), (0.38, 0.97), (0.7, 1.05), (1, 1)]))
                p.sy = CGFloat(MascotMotion.kf(u, [(0, 1), (0.38, 1.05), (0.7, 0.95), (1, 1)]))
            default: break
            }
        case .flitz:
            switch mood {
            case .idle, .think, .sleep, .blink:
                let w = MascotMotion.wave(tg, 2.8)
                p.dy = CGFloat(-0.025 * Double(height) * w)
                p.sx = CGFloat(1 + 0.015 * w)
                p.sy = CGFloat(1 - 0.015 * w)
            case .happy: p = MascotMotion.hop(t, duration: 0.6, count: 1, height: height)
            case .sad:
                let k = MascotMotion.ease(t / 0.5)
                p.sx = CGFloat(1 + 0.02 * k)
                p.sy = CGFloat(1 - 0.03 * k)
            case .cheer, .zap:
                let u = tg.truncatingRemainder(dividingBy: 0.64) / 0.64
                p.dy = CGFloat(MascotMotion.kf(u, [(0, 0), (0.35, -0.11 * Double(height)), (0.7, 0), (1, 0)]))
                p.sx = CGFloat(MascotMotion.kf(u, [(0, 1), (0.35, 0.95), (0.7, 1.06), (1, 1)]))
                p.sy = CGFloat(MascotMotion.kf(u, [(0, 1), (0.35, 1.06), (0.7, 0.94), (1, 1)]))
            }
            if talking {
                let w = MascotMotion.wave(tg, 1.1)
                p.dy = CGFloat(-0.025 * Double(height) * w)
            }
        case .baer, .fuchs:
            switch mood {
            case .happy, .cheer, .zap: p = MascotMotion.hop(t, duration: 0.6, count: mood == .cheer ? 3 : 1, height: height)
            case .sad:
                let k = MascotMotion.ease(t / 0.5)
                p.sx = CGFloat(1 + 0.02 * k)
                p.sy = CGFloat(1 - 0.03 * k)
            default:
                let w = MascotMotion.wave(tg, 3.4)
                p.sx = CGFloat(1 + 0.008 * w)
                p.sy = CGFloat(1 + 0.014 * w)
            }
            if talking {
                let w = MascotMotion.wave(tg, 0.72)
                p.dy = CGFloat(-0.03 * Double(height) * w)
            }
        }
        return p
    }

    // MARK: Bewegung einzelner Teile

    private func partStates(t: Double, tg: Double, moving: Bool) -> [String: SVGPartState] {
        var parts: [String: SVGPartState] = [:]
        guard moving else { return parts }
        switch kind {
        case .piks: piksParts(&parts, tg: tg)
        case .flitz: flitzParts(&parts, tg: tg)
        case .baer:
            let w = MascotMotion.wave(tg, 3.6)
            parts["bear-head"] = SVGPartState(rotate: 1.6 * (w - 0.5) * 2, origin: .box(0.5, 1.0))
            let s = MascotMotion.wave(tg + 0.7, 4.2)
            parts["bear-paper"] = SVGPartState(rotate: 1.2 * (s - 0.5) * 2, origin: .box(0.5, 0.8))
        case .fuchs:
            let w = MascotMotion.wave(tg, 1.8)
            parts["fox-tail"] = SVGPartState(rotate: 7 * (w - 0.5) * 2, origin: .box(0.1, 0.85))
            let h = MascotMotion.wave(tg, 3.8)
            parts["fox-head"] = SVGPartState(rotate: 1.4 * (h - 0.5) * 2, origin: .box(0.5, 1.0))
        }
        return parts
    }

    private func piksParts(_ parts: inout [String: SVGPartState], tg: Double) {
        if mood == .idle || mood == .think {
            let w = MascotMotion.wave(tg, 3.4)
            parts["pk-body"] = SVGPartState(scaleX: 1 + 0.012 * w, scaleY: 1 + 0.022 * w, origin: .box(0.5, 1.0))
        }
        if talking {
            let w = MascotMotion.wave(tg, 0.72)
            parts["pk-body"] = SVGPartState(dy: -8 * w, scaleX: 1 + 0.012 * w, scaleY: 1 + 0.012 * w, origin: .box(0.5, 1.0))
        }
        if listening {
            let w = MascotMotion.wave(tg, 2.4)
            parts["pk-head"] = SVGPartState(dy: -2 * w, rotate: -4.5 * w, origin: .box(0.5, 1.0))
        }
        if mood == .zap {
            let on = Int(tg / 0.09) % 2 == 0
            parts["pk-body"] = SVGPartState(dx: on ? 0 : 3, dy: on ? 0 : -4, scaleX: on ? 1.05 : 1.09, scaleY: on ? 1.15 : 1.22, skewX: on ? -5 : -8, origin: .box(0.72, 1.0))
            let h = MascotMotion.wave(tg, 0.9)
            parts["pk-head"] = SVGPartState(dy: -4 * h, rotate: -2 - 7 * h, origin: .box(0.15, 0.85))
            let f = Int(tg / 0.125) % 2 == 0
            parts["pk-feet"] = SVGPartState(dx: f ? 0 : 8, rotate: f ? 0 : 4, origin: .box(0.5, 0))
            parts["ey-open"] = SVGPartState(scaleX: 1.3, scaleY: 1.3, origin: .box(0.5, 0.5))
        }
    }

    private func flitzParts(_ parts: inout [String: SVGPartState], tg: Double) {
        let wl = CGPoint(x: 62, y: 118)
        let wr = CGPoint(x: 178, y: 118)
        switch mood {
        case .idle, .think, .sleep, .blink:
            // Schwanz und Haube wackeln kurz alle 3,4 Sekunden
            let u = tg.truncatingRemainder(dividingBy: 3.4) / 3.4
            let tail = MascotMotion.kf(u, [(0, 0), (0.78, 0), (0.84, -14), (0.9, 8), (1, 0)])
            parts["fz-tail"] = SVGPartState(rotate: tail, origin: .point(CGPoint(x: 186, y: 180)))
            let crest = MascotMotion.kf(u, [(0, 0), (0.70, 0), (0.76, -8), (0.84, 6), (1, 0)])
            parts["fz-crest"] = SVGPartState(rotate: crest, origin: .point(CGPoint(x: 124, y: 44)))
        case .cheer:
            let k = MascotMotion.wave(tg, 0.56)
            parts["fz-wl"] = SVGPartState(rotate: 18 + 60 * k, origin: .point(wl))
            parts["fz-wr"] = SVGPartState(rotate: -18 - 60 * k, origin: .point(wr))
            parts["bk-l"] = SVGPartState(dy: 9)
        case .happy:
            parts["bk-l"] = SVGPartState(dy: 9)
        case .zap:
            let on = Int(tg / 0.08) % 2 == 0
            parts["fz-crest"] = SVGPartState(rotate: on ? 0 : 4, scaleX: on ? 1.1 : 1.16, scaleY: on ? 1.3 : 1.42, origin: .point(CGPoint(x: 124, y: 44)))
            parts["fz-tail"] = SVGPartState(rotate: on ? 0 : 4, scaleX: on ? 1.1 : 1.16, scaleY: on ? 1.3 : 1.42, origin: .point(CGPoint(x: 186, y: 180)))
            let k = MascotMotion.wave(tg, 0.56)
            parts["fz-wl"] = SVGPartState(rotate: 18 + 60 * k, origin: .point(wl))
            parts["fz-wr"] = SVGPartState(rotate: -18 - 60 * k, origin: .point(wr))
        case .sad:
            break
        }
        if talking {
            let b = MascotMotion.wave(tg, 0.34)
            parts["bk-l"] = SVGPartState(dy: 8 * b)
            let w = MascotMotion.wave(tg, 1.0)
            parts["fz-wr"] = SVGPartState(rotate: -6 - 34 * w, origin: .point(wr))
        }
    }
}
