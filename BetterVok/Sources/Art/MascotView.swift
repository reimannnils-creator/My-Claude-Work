import SwiftUI

// ============================================================================
// Figuren v3: Piks (Igel), Flitz (blauer Vogel), Bär Waldpost, Prof. Fuchs. Alle 240×240, rund, ohne Umrisse.
// Stimmungen = eigene SVG-Dateien (erzeugt von tools/art/characters_v3.py), alle mit denselben Ebenen-Namen:
//   body · head · eyes · eyes-closed · pupils · brows · mo · mo-talk · arm-l · arm-r · feet · fx (+ spikes, ear, ear-l/r, wing-l/r, crest, tail, paper, glasses)
// Bewegung entsteht hier, Teil für Teil: Atmen, Blinzeln (auch doppelt), Umherschauen, Ohrenzucken, Schwanzwedeln,
// Winken, Flügelschlag, Hüpfen mit Stauchen, kleiner „Plopp“ beim Stimmungswechsel, Mund beim Sprechen, Kopfneigen beim Zuhören.
// Jede Figur hat eigene, nicht synchrone Zeiten. Bei „Bewegung reduzieren“ steht die Figur still.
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

    /// Fester Pseudo-Zufall 0...1 je Zahl (gleiches Ergebnis bei jedem Aufruf).
    static func rand(_ i: Int, _ seed: Int) -> Double {
        var x = UInt64(bitPattern: Int64(i &* 7919 &+ seed &* 104729 &+ 12345))
        x ^= x >> 33; x = x &* 0xff51afd7ed558ccd; x ^= x >> 33; x = x &* 0xc4ceb9fe1a85ec53; x ^= x >> 33
        return Double(x % 10_000) / 10_000.0
    }

    /// Ereignisse in unregelmäßigen Abständen (min...max Sekunden). Liefert die Zeit seit dem letzten Ereignis und dessen Nummer.
    static func irregular(_ t: Double, seed: Int, min a: Double, max b: Double) -> (since: Double, index: Int) {
        var start = rand(0, seed) * b
        var i = 0
        if t < start { return (since: 99, index: -1) }
        while i < 10_000 {
            let gap = a + (b - a) * rand(i + 1, seed)
            if t < start + gap { return (since: t - start, index: i) }
            start += gap
            i += 1
        }
        return (since: 99, index: i)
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

    /// Piks ist die Original-Zeichnung aus der HTML-Version (Seitenansicht, 522×344), alle anderen Figuren sind 240×240.
    private var aspect: CGFloat { return kind == .piks ? 522.0 / 344.0 : 1 }
    private var height: CGFloat { return width / aspect }
    private var seed: Int {
        return kind.animationSeed
    }

    var body: some View {
        Group {
            if animated && !reduceMotion {
                TimelineView(.animation(minimumInterval: 1.0 / 45.0)) { tl in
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
        return "\(kind.artPrefix)-\(m.rawValue)"
    }

    @ViewBuilder private func figure(at date: Date?) -> some View {
        if kind == .piks { piksFigure(at: date) } else { castFigure(at: date) }
    }

    private func castFigure(at date: Date?) -> some View {
        let t = date.map { $0.timeIntervalSince(moodStart) } ?? 100
        let tg = date.map { $0.timeIntervalSince(born) } ?? 0
        let moving = date != nil
        let pose = wholePose(t: t, tg: tg, moving: moving)
        let parts = moving ? partStates(t: t, tg: tg) : [:]
        let anchor = UnitPoint(x: 0.5, y: 0.93)
        return SVGView(name: fileName(mood), parts: parts, bleed: 0.22)
            .scaleEffect(x: pose.sx, y: pose.sy, anchor: anchor)
            .rotationEffect(.degrees(pose.rotate), anchor: anchor)
            .offset(x: pose.dx, y: pose.dy)
    }

    // MARK: Bewegung der ganzen Figur

    private func wholePose(t: Double, tg: Double, moving: Bool) -> MascotPose {
        var p = MascotPose()
        guard moving else { return p }
        let h = Double(height)
        switch mood {
        case .happy:
            p = MascotMotion.hop(t, duration: 0.56, count: 1, height: height)
            if t > 0.56 {
                let w = MascotMotion.wave(t, 1.4)
                p.dy = CGFloat(-0.012 * h * w)
            }
        case .cheer:
            if t < 3 * 0.62 {
                p = MascotMotion.hop(t, duration: 0.62, count: 3, height: height)
                p.rotate = (Int(t / 0.62) % 2 == 0 ? -1 : 1) * 4 * sin(Double.pi * t.truncatingRemainder(dividingBy: 0.62) / 0.62)
            } else {
                let u = (t - 1.86).truncatingRemainder(dividingBy: 1.3)
                p = MascotMotion.hop(u, duration: 0.5, count: 1, height: height * 0.6)
            }
        case .sad:
            let k = MascotMotion.ease(t / 0.5)
            p.sx = CGFloat(1 + 0.025 * k)
            p.sy = CGFloat(1 - 0.035 * k)
            p.rotate = 1.2 * sin(tg * 0.9)
        case .think:
            p.rotate = -2.5 + 1.0 * sin(tg * 0.8)
        case .sleep:
            let w = MascotMotion.wave(tg, 3.6)
            p.sx = CGFloat(1 + 0.015 * w)
            p.sy = CGFloat(1 - 0.02 * w)
            p.rotate = 3
        case .zap:
            let u = tg.truncatingRemainder(dividingBy: 0.5) / 0.5
            p.dy = CGFloat(MascotMotion.kf(u, [(0, 0), (0.38, -0.1 * h), (0.7, 0), (1, 0)]))
            p.sx = CGFloat(MascotMotion.kf(u, [(0, 1), (0.38, 0.96), (0.7, 1.06), (1, 1)]))
            p.sy = CGFloat(MascotMotion.kf(u, [(0, 1), (0.38, 1.06), (0.7, 0.94), (1, 1)]))
            p.dx = CGFloat(Int(tg / 0.05) % 2 == 0 ? 1.5 : -1.5)
        case .idle, .blink:
            if kind == .flitz {
                let w = MascotMotion.wave(tg + 0.4, 2.8)
                p.dy = CGFloat(-0.02 * h * w)
            }
        }
        if talking {
            let w = MascotMotion.wave(tg, 0.9)
            p.dy += CGFloat(-0.015 * h * w)
        }
        // kleiner Plopp beim Stimmungswechsel (0,35 s)
        if t < 0.35 && mood != .happy && mood != .cheer {
            let k = MascotMotion.kf(t / 0.35, [(0, 0.94), (0.55, 1.04), (1, 1)])
            p.sx *= CGFloat(k)
            p.sy *= CGFloat(2 - k)
        }
        return p
    }

    // MARK: Bewegung einzelner Teile

    private func pivot(_ part: String) -> SVGOrigin { return .point(MascotRig.pivot(kind, part)) }

    private var eyesOpenMood: Bool {
        switch mood { case .idle, .think, .sad, .zap: return true; default: return false }
    }

    private func partStates(t: Double, tg: Double) -> [String: SVGPartState] {
        var parts: [String: SVGPartState] = [:]
        let sd = seed

        // Atmen: Körper hebt und senkt sich leicht (Schlaf tiefer)
        let breathPeriod = mood == .sleep ? 3.6 : 3.1 + Double(sd % 5) * 0.12
        let br = MascotMotion.wave(tg, breathPeriod)
        let depth = mood == .sleep ? 0.035 : 0.02
        parts["body"] = SVGPartState(scaleX: 1 - depth * 0.35 * br, scaleY: 1 + depth * br, origin: pivot("body"))

        // Kopf: langsames Neigen, beim Zuhören zur Seite, beim Sprechen nicken
        var headRot = 2.0 * sin(tg * 2 * Double.pi / (5.3 + Double(sd % 3) * 0.4))
        var headDy = 0.0
        switch mood {
        case .think: headRot = -6 + 1.5 * sin(tg * 1.1)
        case .sad: headRot = 5; headDy = 3
        case .sleep: headRot = 7 + 1.5 * sin(tg * 1.7); headDy = 4
        case .cheer, .happy: headRot = 4 * sin(tg * 2 * Double.pi / 0.9)
        default: break
        }
        if listening { headRot = -8 + 1.5 * sin(tg * 2.2); headDy -= 2 }
        if talking { headRot += 3 * sin(tg * 2 * Double.pi / 0.62); headDy -= 1.5 * MascotMotion.wave(tg, 0.31) }
        parts["head"] = SVGPartState(dy: headDy, rotate: headRot, origin: pivot("head"))

        // Blinzeln: unregelmäßig alle 2,4 bis 4,6 s, manchmal doppelt
        if autoBlink && eyesOpenMood && !(mood == .zap) {
            let b = MascotMotion.irregular(tg, seed: sd, min: 2.4, max: 4.6)
            let double = MascotMotion.rand(b.index, sd + 3) < 0.25
            let closed = b.since < 0.12 || (double && b.since > 0.22 && b.since < 0.33)
            if closed {
                parts["eyes"] = SVGPartState.hiddenPart
                parts["eyes-closed"] = SVGPartState(opacityOverride: 1)
                parts["brows"] = SVGPartState(dy: 1.5)
            }
        }

        // Pupillen: schauen sich um (feste Blickziele, schnelle Sprünge wie echte Augen)
        if eyesOpenMood && mood != .think {
            let lk = MascotMotion.irregular(tg + 1.3, seed: sd + 7, min: 1.6, max: 3.4)
            let targets: [(Double, Double)] = [(0, 0), (3.2, -1.2), (-3, 1), (2, 2.2), (-1.5, -2), (0, 0)]
            let cur = targets[abs(lk.index) % targets.count]
            let prev = targets[abs(lk.index - 1) % targets.count]
            let k = MascotMotion.ease(lk.since / 0.12)
            var dx = prev.0 + (cur.0 - prev.0) * k
            var dy = prev.1 + (cur.1 - prev.1) * k
            if talking || listening { dx = 0; dy = 0 }
            let scale = kind == .flitz ? 1.4 : 1.0
            parts["pupils"] = SVGPartState(dx: dx * scale, dy: dy * scale)
        }

        // Mund beim Sprechen: offen/zu im Silbentakt (unregelmäßig, wirkt lebendig)
        if talking {
            let syl = Int(tg / 0.11)
            let open = MascotMotion.rand(syl, sd + 11) > 0.38
            if open {
                parts["mo"] = SVGPartState.hiddenPart
                parts["mo-talk"] = SVGPartState(opacityOverride: 1)
            }
        }

        armStates(&parts, t: t, tg: tg)
        extraStates(&parts, t: t, tg: tg)
        fxStates(&parts, t: t, tg: tg)
        return parts
    }

    /// Arme (bei Flitz: Flügel).
    private func armStates(_ parts: inout [String: SVGPartState], t: Double, tg: Double) {
        let flap = kind == .flitz
        var l = 0.0, r = 0.0
        switch mood {
        case .idle, .blink, .sleep, .sad:
            l = 3 * sin(tg * 1.3); r = -3 * sin(tg * 1.3 + 0.8)
            if flap && mood == .idle {
                // kurzes Flattern alle paar Sekunden
                let fl = MascotMotion.irregular(tg, seed: seed + 19, min: 4.5, max: 7.5)
                if fl.since < 0.6 { let w = sin(fl.since * 2 * Double.pi / 0.15); l += 22 * w; r -= 22 * w }
            }
        case .happy:
            let k = t < 1.6 ? 1.0 : 0.4
            r = -16 * k * sin(t * 2 * Double.pi / 0.5)
            l = flap ? 16 * k * sin(t * 2 * Double.pi / 0.5) : 4 * sin(tg)
        case .cheer:
            let per = flap ? 0.22 : 0.45
            let amp = flap ? 34.0 : 24.0
            r = -amp * sin(tg * 2 * Double.pi / per)
            l = amp * sin(tg * 2 * Double.pi / per + (flap ? 0 : 0.6))
        case .think:
            r = -4 * MascotMotion.wave(tg, 0.7) * (MascotMotion.irregular(tg, seed: seed + 5, min: 2, max: 3.5).since < 1.4 ? 1 : 0)
        case .zap:
            l = (Int(tg / 0.06) % 2 == 0 ? 6 : -6); r = -l
        }
        if talking && mood != .cheer {
            let g = MascotMotion.irregular(tg, seed: seed + 29, min: 1.2, max: 2.6)
            let k = g.since < 0.7 ? sin(Double.pi * g.since / 0.7) : 0
            r += (flap ? -24 : -22) * k
        }
        if l != 0 { parts["arm-l"] = SVGPartState(rotate: l, origin: pivot("arm-l")) }
        if r != 0 { parts["arm-r"] = SVGPartState(rotate: r, origin: pivot("arm-r")) }
        if flap {
            if l != 0 { parts["wing-l"] = SVGPartState(rotate: l, origin: pivot("wing-l")) }
            if r != 0 { parts["wing-r"] = SVGPartState(rotate: r, origin: pivot("wing-r")) }
        }
    }

    /// Ohren, Schwanz, Haube, Zeitung, Brille, Requisiten.
    private func extraStates(_ parts: inout [String: SVGPartState], t: Double, tg: Double) {
        // Ohrenzucken (unregelmäßig), beim Zuhören aufgestellt
        let tw = MascotMotion.irregular(tg, seed: seed + 41, min: 3.5, max: 6.5)
        let twitch = tw.since < 0.36 ? MascotMotion.kf(tw.since / 0.36, [(0, 0), (0.3, -12), (0.65, 6), (1, 0)]) : 0
        let perk = listening ? -8.0 : 0
        let joyful = mood == .happy || mood == .cheer
        switch kind {
        case .piks:
            break
        case .flitz:
            let cr = MascotMotion.irregular(tg, seed: seed + 13, min: 2.6, max: 4.2)
            var crest = cr.since < 0.4 ? MascotMotion.kf(cr.since / 0.4, [(0, 0), (0.3, -10), (0.7, 7), (1, 0)]) : 0
            if joyful { crest = 8 * sin(tg * 2 * Double.pi / 0.3) }
            if mood == .zap { crest = Int(tg / 0.06) % 2 == 0 ? -6 : 6 }
            parts["crest"] = SVGPartState(rotate: crest, scaleY: mood == .zap ? 1.2 : 1, origin: pivot("crest"))
            let tf = MascotMotion.irregular(tg, seed: seed + 17, min: 2.8, max: 4.6)
            let tail = tf.since < 0.45 ? MascotMotion.kf(tf.since / 0.45, [(0, 0), (0.3, -14), (0.6, 9), (1, 0)]) : 0
            parts["tail"] = SVGPartState(rotate: tail, origin: pivot("tail"))
        case .hoppel:
            // lange Ohren: einzeln zucken, beim Zuhören hoch und nach vorn
            let l = twitch * 1.3 + (listening ? -4 : 0)
            let r = MascotMotion.irregular(tg, seed: seed + 47, min: 3, max: 5.5).since < 0.36 ? -twitch * 0.8 : 0
            parts["ear-l"] = SVGPartState(rotate: l + (joyful ? 6 * sin(tg * 2 * Double.pi / 0.4) : 0), origin: pivot("ear-l"))
            parts["ear-r"] = SVGPartState(rotate: r + (listening ? 4 : 0) - (joyful ? 6 * sin(tg * 2 * Double.pi / 0.4) : 0), origin: pivot("ear-r"))
        default:
            parts["ear-l"] = SVGPartState(rotate: twitch * 0.8 + perk * 0.6, origin: pivot("ear-l"))
            parts["ear-r"] = SVGPartState(rotate: -0.6 * twitch - perk * 0.6, origin: pivot("ear-r"))
        }
        // Schwanz
        switch kind {
        case .fuchs, .rocco, .nuss, .otti:
            let amp = kind == .nuss ? 4.0 : 6.0
            var wag = amp * sin(tg * 2 * Double.pi / (kind == .nuss ? 2.8 : 2.2))
            if joyful { wag = (amp + 8) * sin(tg * 2 * Double.pi / 0.42) }
            if mood == .sad { wag = 1.5 * sin(tg) }
            if mood == .sleep { wag = 1.5 * sin(tg * 0.8) }
            parts["tail"] = SVGPartState(rotate: wag, origin: pivot("tail"))
        case .bruno:
            // Biberkelle klopft ab und zu auf den Boden
            let kn = MascotMotion.irregular(tg, seed: seed + 5, min: 3.5, max: 6)
            var slap = kn.since < 0.5 ? MascotMotion.kf(kn.since / 0.5, [(0, 0), (0.35, -12), (0.6, 2), (1, 0)]) : 0
            if joyful { slap = -8 * MascotMotion.wave(tg, 0.36) }
            parts["tail"] = SVGPartState(rotate: slap, origin: pivot("tail"))
        default:
            break
        }
        // Figuren-Extras
        switch kind {
        case .baer:
            var pd = 0.0
            var pr = 1.2 * sin(tg * 2 * Double.pi / 4.2)
            if talking || listening { pd = 10 }                 // Zeitung sinkt, er schaut darüber
            if joyful { pr = 4 * sin(tg * 2 * Double.pi / 0.5) }
            parts["paper"] = SVGPartState(dy: pd, rotate: pr, origin: pivot("paper"))
            if pd != 0 {
                parts["arm-l"] = SVGPartState(dy: pd, rotate: parts["arm-l"]?.rotate ?? 0, origin: pivot("arm-l"))
                parts["arm-r"] = SVGPartState(dy: pd, rotate: parts["arm-r"]?.rotate ?? 0, origin: pivot("arm-r"))
            }
        case .fuchs:
            // Brille hochschieben, ab und zu beim Denken und Erklären
            let gl = MascotMotion.irregular(tg, seed: seed + 23, min: 4, max: 7)
            if (mood == .think || talking) && gl.since < 0.5 {
                parts["glasses"] = SVGPartState(dy: -2.5 * sin(Double.pi * gl.since / 0.5))
            }
        case .nuss, .otti, .rocco, .bruno:
            // Requisite folgt der Hand, die sie hält
            let raised = mood == .happy || mood == .cheer || mood == .zap
            let heldLeft = kind == .rocco || kind == .bruno || mood == .think
            if raised && kind != .bruno {
                parts["prop"] = SVGPartState(rotate: parts["arm-r"]?.rotate ?? 0, origin: pivot("arm-r"))
            } else if heldLeft {
                parts["prop"] = SVGPartState(rotate: parts["arm-l"]?.rotate ?? 0, origin: pivot("arm-l"))
            } else if kind == .nuss && mood == .idle {
                // Eichel knabbern: kleines Heben alle paar Sekunden
                let nb = MascotMotion.irregular(tg, seed: seed + 9, min: 3, max: 5)
                if nb.since < 0.6 { parts["prop"] = SVGPartState(dy: -4 * sin(Double.pi * nb.since / 0.6)) }
            }
        case .tilda:
            // langsames Nicken, ganz gemütlich
            if mood == .idle || mood == .blink {
                let w = MascotMotion.wave(tg, 4.6)
                parts["head"] = SVGPartState(dy: 2 * w, rotate: parts["head"]?.rotate ?? 0, origin: pivot("head"))
            }
        default:
            break
        }
    }

    /// Funkeln, Zzz, Träne, Blitze.
    private func fxStates(_ parts: inout [String: SVGPartState], t: Double, tg: Double) {
        switch mood {
        case .cheer:
            let w = MascotMotion.wave(tg, 0.8)
            parts["fx"] = SVGPartState(scaleX: 0.9 + 0.2 * w, scaleY: 0.9 + 0.2 * w, opacity: 0.6 + 0.4 * w)
        case .sleep:
            let u = tg.truncatingRemainder(dividingBy: 2.4) / 2.4
            parts["fx"] = SVGPartState(dy: -10 * u, opacity: u < 0.15 ? u / 0.15 : (u > 0.8 ? (1 - u) / 0.2 : 1))
        case .sad:
            let u = tg.truncatingRemainder(dividingBy: 2.2) / 2.2
            parts["fx"] = SVGPartState(dy: 14 * u, opacity: u > 0.75 ? (1 - u) / 0.25 : 1)
        case .zap:
            parts["fx"] = SVGPartState(opacity: Int(tg / 0.08) % 3 == 0 ? 0.35 : 1)
        case .think:
            let w = MascotMotion.wave(tg, 1.6)
            parts["fx"] = SVGPartState(dy: -3 * w)
        default:
            break
        }
    }
}

// ============================================================================
// Piks: Original-Igel aus der HTML-Version (Ebenen pk-feet, pk-head, pk-body = Stacheln, pk-face,
// ey-open/ey-closed/ey-happy, mo-smile/mo-open/mo-sad/mo-o, blush, tear, pk-brow, brow-sad).
// Bewegung wie vorher, dazu unregelmäßiges Blinzeln, Sprechen im Silbentakt und atmende Stacheln.
// ============================================================================

extension MascotView {
    fileprivate func piksFigure(at date: Date?) -> some View {
        let t = date.map { $0.timeIntervalSince(moodStart) } ?? 100
        let tg = date.map { $0.timeIntervalSince(born) } ?? 0
        let moving = date != nil
        var blinking = false
        if moving && autoBlink && (mood == .idle || mood == .think || mood == .sad) {
            let b = MascotMotion.irregular(tg, seed: 11, min: 2.4, max: 4.6)
            let double = MascotMotion.rand(b.index, 14) < 0.25
            blinking = b.since < 0.12 || (double && b.since > 0.22 && b.since < 0.33)
        }
        let name = "piks-\((blinking ? MascotMood.blink : mood).rawValue)"
        let pose = piksPose(t: t, tg: tg, moving: moving)
        var parts = moving ? piksPartStates(t: t, tg: tg) : [:]
        var openMouth = false
        if moving && talking && mood != .happy && mood != .cheer {
            openMouth = MascotMotion.rand(Int(tg / 0.11), 22) > 0.38
            if openMouth {
                parts["mo-smile"] = SVGPartState.hiddenPart
                parts["mo-o"] = SVGPartState.hiddenPart
                parts["mo-sad"] = SVGPartState.hiddenPart
            }
        }
        let anchor = UnitPoint(x: 0.5, y: 0.96)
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

    fileprivate func piksPose(t: Double, tg: Double, moving: Bool) -> MascotPose {
        var p = MascotPose()
        guard moving else { return p }
        switch mood {
        case .happy: p = MascotMotion.hop(t, duration: 0.6, count: 1, height: height)
        case .cheer:
            if t < 3 * 0.7 {
                p = MascotMotion.hop(t, duration: 0.7, count: 3, height: height)
            } else {
                let u = (t - 2.1).truncatingRemainder(dividingBy: 1.4)
                p = MascotMotion.hop(u, duration: 0.55, count: 1, height: height * 0.6)
            }
        case .sad:
            let k = MascotMotion.ease(t / 0.5)
            p.sx = CGFloat(1 + 0.02 * k)
            p.sy = CGFloat(1 - 0.03 * k)
        case .think: p.rotate = -2
        case .sleep:
            let w = MascotMotion.wave(tg, 3.6)
            p.sx = CGFloat(1 + 0.012 * w)
            p.sy = CGFloat(1 - 0.016 * w)
        case .zap:
            let u = tg.truncatingRemainder(dividingBy: 0.52) / 0.52
            p.dy = CGFloat(MascotMotion.kf(u, [(0, 0), (0.38, -0.10 * Double(height)), (0.7, 0), (1, 0)]))
            p.sx = CGFloat(MascotMotion.kf(u, [(0, 1), (0.38, 0.97), (0.7, 1.05), (1, 1)]))
            p.sy = CGFloat(MascotMotion.kf(u, [(0, 1), (0.38, 1.05), (0.7, 0.95), (1, 1)]))
        default: break
        }
        if t < 0.35 && mood != .happy && mood != .cheer {
            let k = MascotMotion.kf(t / 0.35, [(0, 0.95), (0.55, 1.03), (1, 1)])
            p.sx *= CGFloat(k)
            p.sy *= CGFloat(2 - k)
        }
        return p
    }

    fileprivate func piksPartStates(t: Double, tg: Double) -> [String: SVGPartState] {
        var parts: [String: SVGPartState] = [:]
        // Stacheln atmen (Schlaf tiefer)
        let w = MascotMotion.wave(tg, mood == .sleep ? 3.8 : 3.4)
        let depth = mood == .sleep ? 0.035 : 0.022
        parts["pk-body"] = SVGPartState(scaleX: 1 + 0.55 * depth * w, scaleY: 1 + depth * w, origin: .box(0.5, 1.0))
        if mood == .happy || mood == .cheer {
            let k = sin(tg * 2 * Double.pi / 0.32)
            parts["pk-body"] = SVGPartState(rotate: 2.2 * k, scaleX: 1.02, scaleY: 1.04, origin: .box(0.55, 1.0))
        }
        if mood == .sad {
            parts["pk-body"] = SVGPartState(scaleX: 0.98, scaleY: 0.95, origin: .box(0.5, 1.0))
        }
        if talking {
            let k = MascotMotion.wave(tg, 0.72)
            parts["pk-body"] = SVGPartState(dy: -6 * k, scaleX: 1 + 0.012 * k, scaleY: 1 + 0.012 * k, origin: .box(0.5, 1.0))
            parts["pk-head"] = SVGPartState(dy: -2 * MascotMotion.wave(tg, 0.31), rotate: -1.5 * sin(tg * 2 * Double.pi / 0.62), origin: .box(0.3, 1.0))
            parts["pk-face"] = parts["pk-head"]
        }
        if listening {
            let k = MascotMotion.wave(tg, 2.4)
            parts["pk-head"] = SVGPartState(dy: -2 * k, rotate: -4.5 * k, origin: .box(0.5, 1.0))
            parts["pk-face"] = parts["pk-head"]
        }
        if mood == .zap {
            let on = Int(tg / 0.09) % 2 == 0
            parts["pk-body"] = SVGPartState(dx: on ? 0 : 3, dy: on ? 0 : -4, scaleX: on ? 1.05 : 1.09, scaleY: on ? 1.15 : 1.22, skewX: on ? -5 : -8, origin: .box(0.72, 1.0))
            let h = MascotMotion.wave(tg, 0.9)
            parts["pk-head"] = SVGPartState(dy: -4 * h, rotate: -2 - 7 * h, origin: .box(0.15, 0.85))
            parts["pk-face"] = parts["pk-head"]
            let f = Int(tg / 0.125) % 2 == 0
            parts["pk-feet"] = SVGPartState(dx: f ? 0 : 8, rotate: f ? 0 : 4, origin: .box(0.5, 0))
            parts["ey-open"] = SVGPartState(scaleX: 1.3, scaleY: 1.3, origin: .box(0.5, 0.5))
        }
        if mood == .idle {
            // ab und zu ein kleines Trippeln mit den Füßen
            let st = MascotMotion.irregular(tg, seed: 31, min: 5, max: 9)
            if st.since < 0.5 {
                let f = Int(st.since / 0.125) % 2 == 0
                parts["pk-feet"] = SVGPartState(dx: f ? 0 : 5, rotate: f ? 0 : 3, origin: .box(0.5, 0))
            }
        }
        return parts
    }
}
