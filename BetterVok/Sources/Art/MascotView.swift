import SwiftUI

// ============================================================================
// Figuren v9: 10 Tiere als 3D-Modelle (tools/art/puppet3d.py + chars_v9.py), daraus berechnete Vektorbilder 240×240, ohne Umrisse.
// Stimmungen = eigene SVG-Dateien (Vorderansicht), alle mit denselben Ebenen-Namen:
//   body · head · eyes · eyes-closed · pupils · mo · mo-talk · arm-l · arm-r · feet · fx (+ spikes, ear-l/r, wing-l/r, crest, tail, shell)
// Bewegung entsteht hier, Teil für Teil: Atmen, Blinzeln (auch doppelt), Umherschauen, Ohrenzucken, Schwanzwedeln,
// Winken, Flügelschlag, Hüpfen mit Stauchen, kleiner Hüpfer beim Stimmungswechsel, Mund beim Sprechen, Kopfneigen beim Zuhören.
// Jede Figur hat eigene, nicht synchrone Zeiten. Bei „Bewegung reduzieren“ steht die Figur still.
// Rundum-Ansichten (24 Blickwinkel je Figur): MascotTurnView / MascotTurntable am Ende der Datei.
// ============================================================================

enum MascotMood: String, CaseIterable {
    case idle, happy, cheer, sad, think, sleep, zap, blink
    // v9: weitere Ausdrücke
    case proud, love, laugh, wow, angry, wink, shy, wave
    // v10 (nach den Ausschnitten): kecker Blick, Staunen mit Händen an den Wangen, Jubel mit Schaumfinger, Glühen (Funkelsterne)
    case smug, awe, foam, glow
}

/// Farbvariante der Figur: normal, Gold (Angebots-Bildschirm) oder Zauber-Verlauf (Sprech-Blase, Booster-Seiten).
/// Es gibt sie nur für einige Stimmungen – für alle anderen bleibt die normale Datei (kein fehlendes Bild).
enum MascotStyle {
    case normal, gold, magic

    var suffix: String? {
        switch self {
        case .normal: return nil
        case .gold: return "gold"
        case .magic: return "magic"
        }
    }

    func supports(_ m: MascotMood) -> Bool {
        switch self {
        case .normal: return true
        case .gold: return m == .glow || m == .idle || m == .cheer || m == .wow
        case .magic: return m == .idle || m == .wink || m == .happy || m == .cheer || m == .smug
        }
    }
}

struct MascotPose {
    var dx: CGFloat = 0
    var dy: CGFloat = 0
    var rotate: Double = 0
    var sx: CGFloat = 1
    var sy: CGFloat = 1
}

enum MascotMotion {
    /// Atemkurve 0 … 1 … 0: Einatmen in 42 % der Zeit (weich), Ausatmen langsamer.
    static func breath(_ t: Double, _ period: Double) -> Double {
        let u = ((t.truncatingRemainder(dividingBy: period)) + period).truncatingRemainder(dividingBy: period) / period
        if u < 0.42 { return ease(u / 0.42) }
        return 1 - ease((u - 0.42) / 0.58)
    }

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
    var style: MascotStyle = .normal
    var width: CGFloat = 96
    var talking = false
    var listening = false
    var animated = true
    var autoBlink = true

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var born = Date()
    @State private var moodStart = Date()

    /// Alle Figuren sind 240×240 (Piks in Seitenansicht, die anderen von vorn).
    private var height: CGFloat { return width }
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
        let base = "\(kind.artPrefix)-\(m.rawValue)"
        if let s = style.suffix, style.supports(m) { return base + "-" + s }
        return base
    }

    private func figure(at date: Date?) -> some View {
        let t = date.map { $0.timeIntervalSince(moodStart) } ?? 100
        let tg = date.map { $0.timeIntervalSince(born) } ?? 0
        let moving = date != nil
        let pose = wholePose(t: t, tg: tg, moving: moving)
        // Der Schaumfinger-Jubel ist ein fertiger Aufkleber (Figur + Requisite in einem Stück): er bewegt sich nur als Ganzes.
        let parts = (moving && mood != .foam) ? partStates(t: t, tg: tg) : [:]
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
        case .proud:
            // Brust raus: streckt sich einmal, dann ruhiges, stolzes Wippen
            let k = Motion.spring(t, response: 0.5, damping: 0.5)
            p.sy = CGFloat(1 + 0.03 * k + 0.008 * sin(tg * 2 * Double.pi / 1.8))
            p.sx = CGFloat(1 - 0.012 * k)
        case .love:
            p.rotate = 3 * sin(tg * 2 * Double.pi / 1.7)
            p.dy = CGFloat(-0.01 * h * MascotMotion.wave(tg, 1.7))
        case .laugh:
            // Lachen schüttelt den ganzen Körper
            let w = abs(sin(tg * 2 * Double.pi / 0.34))
            p.dy = CGFloat(-0.022 * h * w)
            p.sy = CGFloat(1 - 0.02 * (1 - w))
            p.rotate = 2.5 * sin(tg * 2 * Double.pi / 0.68)
        case .wow:
            if t < 0.42 { p = MascotMotion.hop(t, duration: 0.42, count: 1, height: height * 0.7) }
        case .angry:
            // bebt vor Ärger, stampft alle 1,2 s einmal auf
            p.dx = CGFloat(Int(tg / 0.06) % 2 == 0 ? 0.8 : -0.8)
            let u = tg.truncatingRemainder(dividingBy: 1.2)
            if u < 0.24 { p.sy = CGFloat(1 - 0.05 * sin(Double.pi * u / 0.24)); p.sx = CGFloat(1 + 0.03 * sin(Double.pi * u / 0.24)) }
        case .wink:
            if t < 0.5 { p = MascotMotion.hop(t, duration: 0.5, count: 1, height: height * 0.5) }
        case .shy:
            p.rotate = 2.5 * sin(tg * 2 * Double.pi / 2.6)
        case .wave:
            p.rotate = 2 * sin(tg * 2 * Double.pi / 0.9)
        case .smug:
            // lehnt sich schief zurück, wippt ganz leicht – „ich weiß es besser“
            let k = Motion.spring(t, response: 0.5, damping: 0.6)
            p.rotate = -2.5 * k + 0.8 * sin(tg * 2 * Double.pi / 2.4)
            p.dx = CGFloat(0.012 * h * k)
        case .awe:
            // kleiner Hüpfer beim Staunen, danach staunendes Atmen
            if t < 0.46 { p = MascotMotion.hop(t, duration: 0.46, count: 1, height: height * 0.55) }
            else { p.sy = CGFloat(1 + 0.012 * MascotMotion.wave(tg, 2.2)) }
        case .foam:
            // Jubel-Hüpfer im Takt, der Finger wippt mit
            let u = t.truncatingRemainder(dividingBy: 0.7)
            p = MascotMotion.hop(u, duration: 0.5, count: 1, height: height * 0.45)
            p.rotate = 3.5 * sin(t * 2 * Double.pi / 1.4)
        case .glow:
            // schwebt leicht, als würde sie leuchten
            p.dy = CGFloat(-0.02 * h * MascotMotion.wave(tg, 2.6))
        }
        if talking {
            let w = MascotMotion.wave(tg, 0.9)
            p.dy += CGFloat(-0.015 * h * w)
        }
        // Stimmungswechsel: ausholen (stauchen), kleiner Hüpfer, Landung in der neuen Stimmung (0,38 s)
        if t < 0.38 && mood != .happy && mood != .cheer {
            let k = MascotMotion.kf(t / 0.38, [(0, 0.92), (0.3, 1.05), (0.75, 0.97), (1, 1)])
            p.sx *= CGFloat(k)
            p.sy *= CGFloat(2 - k)
            p.dy -= CGFloat(Motion.arc(Motion.window(t, 0.08, 0.3), 0.035 * Double(h)))
        }
        return p
    }

    // MARK: Bewegung einzelner Teile

    private func pivot(_ part: String) -> SVGOrigin { return .point(MascotRig.pivot(kind, part)) }

    private var eyesOpenMood: Bool {
        switch mood { case .idle, .think, .sad, .zap, .happy, .proud, .wow, .angry, .shy, .wave, .smug, .awe, .glow: return true; default: return false }
    }

    private func partStates(t: Double, tg: Double) -> [String: SVGPartState] {
        var parts: [String: SVGPartState] = [:]
        let sd = seed

        // Atmen wie echt (docs/ANIMATIONEN.md): einatmen kürzer (≈ 42 %), ausatmen länger; Schlaf tiefer und langsamer.
        // Der Kopf folgt dem Körper mit 0,15 s Verzögerung.
        let breathPeriod = mood == .sleep ? 4.6 : 3.6 + Double(sd % 5) * 0.12
        let br = MascotMotion.breath(tg, breathPeriod)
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
        headDy -= (mood == .sleep ? 2.2 : 1.2) * MascotMotion.breath(tg - 0.15, breathPeriod)
        parts["head"] = SVGPartState(dy: headDy, rotate: headRot, origin: pivot("head"))

        // Blinzeln: unregelmäßig alle 2 bis 6 s (zu, kurz halten, auf ≈ 0,12 s), manchmal doppelt (Pupillen verschwinden mit, sonst schweben sie)
        var blinkClosed = false
        if autoBlink && eyesOpenMood && !(mood == .zap) {
            let b = MascotMotion.irregular(tg, seed: sd, min: 2.0, max: 6.0)
            let double = MascotMotion.rand(b.index, sd + 3) < 0.25
            let closed = b.since < 0.12 || (double && b.since > 0.22 && b.since < 0.33)
            if closed {
                blinkClosed = true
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
        if blinkClosed { parts["pupils"] = SVGPartState.hiddenPart }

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
        case .wave:
            r = -22 * sin(t * 2 * Double.pi / 0.46)
            l = 3 * sin(tg * 1.3)
        case .wink:
            r = -10 * sin(t * 2 * Double.pi / 0.6) * (t < 1.8 ? 1 : 0.3)
        case .proud:
            l = 5 * sin(tg * 2 * Double.pi / 0.9); r = -l
        case .laugh:
            l = 7 * sin(tg * 2 * Double.pi / 0.34); r = -9 * sin(tg * 2 * Double.pi / 0.34 + 0.5)
        case .angry:
            l = (Int(tg / 0.08) % 2 == 0 ? 4 : -4); r = -l
        case .love, .shy, .wow, .glow:
            l = 2.5 * sin(tg * 1.6); r = -2.5 * sin(tg * 1.6 + 0.6)
        case .smug:
            l = 2 * sin(tg * 1.2); r = -2 * sin(tg * 1.2 + 0.9)
        case .awe:
            // Hände bleiben an den Wangen, nur ein feines Zittern
            l = 1.5 * sin(tg * 5.2); r = -1.5 * sin(tg * 5.2 + 0.7)
        case .foam:
            break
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
        let joyful = mood == .happy || mood == .cheer || mood == .laugh || mood == .love
        switch kind {
        case .piks:
            parts["ear-l"] = SVGPartState(rotate: twitch * 0.8 + perk * 0.6, origin: pivot("ear-l"))
            parts["ear-r"] = SVGPartState(rotate: -0.6 * twitch - perk * 0.6, origin: pivot("ear-r"))
            // Stacheln: atmen mit, sträuben sich beim Blitz, wackeln vor Freude, liegen an, wenn er traurig ist
            var sc = 1 + 0.03 * MascotMotion.wave(tg, 3.1)
            var rot = 0.0
            if mood == .zap { sc = Int(tg / 0.07) % 2 == 0 ? 1.08 : 1.14 }
            if joyful { rot = 3 * sin(tg * 2 * Double.pi / 0.3) }
            if mood == .sad { sc = 0.97 }
            if listening { sc *= 1.03 }
            parts["spikes"] = SVGPartState(rotate: rot, scaleX: sc, scaleY: sc, origin: pivot("spikes"))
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
        case .love:
            // Herzen steigen auf und verblassen
            let u = tg.truncatingRemainder(dividingBy: 1.8) / 1.8
            parts["fx"] = SVGPartState(dy: -12 * u, scaleX: 0.85 + 0.25 * u, scaleY: 0.85 + 0.25 * u, opacity: u < 0.15 ? u / 0.15 : (u > 0.7 ? (1 - u) / 0.3 : 1))
        case .proud, .wow, .glow:
            let w = MascotMotion.wave(tg, 0.9)
            parts["fx"] = SVGPartState(scaleX: 0.9 + 0.2 * w, scaleY: 0.9 + 0.2 * w, opacity: 0.6 + 0.4 * w)
        default:
            break
        }
    }
}

// ============================================================================
// Rundum-Ansicht: jede Figur gibt es aus 24 Blickwinkeln (alle 15°, aus dem 3D-Modell berechnet, Dateien <figur>-turn-00 … -23,
// Feld 320×240 mit der Drehachse in der Mitte, gleicher Maßstab wie die Stimmungs-Dateien).
// ============================================================================

/// Figur aus einem festen Blickwinkel. 0 = von vorn, 90 = Front zeigt nach rechts, 180 = von hinten.
@MainActor struct MascotTurnView: View {
    var kind: CharacterKind = .piks
    var angle: Double = 0
    /// Breite einer normalen Figur (MascotView) – das Bild selbst ist 4/3 so breit, damit Schwanz und Ohren Platz haben.
    var width: CGFloat = 160

    static func frame(_ angle: Double) -> Int {
        let a = (angle.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        return Int((a / 15).rounded()) % 24
    }

    var body: some View {
        let i = MascotTurnView.frame(angle)
        return SVGView(name: "\(kind.artPrefix)-turn-\(i < 10 ? "0" : "")\(i)", bleed: 0.1)
            .frame(width: width * 4 / 3, height: width)
            .accessibilityHidden(true)
    }
}

/// Ganzkörper-Pose aus einem anderen Blickwinkel (aus demselben 3D-Modell): Sprung, Flug, Lauf, Um-die-Ecke-Schauen.
enum MascotPoseKind: String, CaseIterable { case jump, fly, run, peek }

@MainActor struct MascotPoseView: View {
    var kind: CharacterKind = .piks
    var pose: MascotPoseKind = .jump
    var width: CGFloat = 160

    var body: some View {
        SVGView(name: "\(kind.artPrefix)-pose-\(pose.rawValue)", bleed: 0.1)
            .frame(width: width * 4 / 3, height: width)
            .accessibilityHidden(true)
    }
}

/// Piks als Igel quer auf vier Füßen (von der Seite, Blick nach rechts; `faceLeft` spiegelt). Beim Gehen wechseln zwei Schrittbilder
/// im Viertelsekundentakt, dazu wippt der Körper leicht. Dateien: piks-quer-rechts / -laufen (tools/art/piks_quer.py).
@MainActor struct PiksQuerView: View {
    var walking: Bool = false
    var faceLeft: Bool = false
    var width: CGFloat = 200

    var body: some View {
        TimelineView(.animation(paused: !walking)) { ctx in
            let t = ctx.date.timeIntervalSinceReferenceDate
            let step = walking && Int(t * 4) % 2 == 0
            let bob = walking ? CGFloat(sin(t * 8 * Double.pi)) * width * 0.008 : 0
            SVGView(name: step ? "piks-quer-laufen" : "piks-quer-rechts")
                .frame(width: width, height: width * 300 / 420)
                .scaleEffect(x: faceLeft ? -1 : 1, y: 1)
                .offset(y: -abs(bob))
        }
        .accessibilityHidden(true)
    }
}

/// Drehteller: Die Figur lebt wie gewohnt (MascotView), solange sie nach vorn schaut. Mit dem Finger zur Seite ziehen dreht sie
/// (läuft nach dem Loslassen aus und rastet auf 15° ein); ändert sich `spin`, dreht sie sich einmal um sich selbst.
@MainActor struct MascotTurntable: View {
    var kind: CharacterKind = .piks
    var mood: MascotMood = .idle
    var width: CGFloat = 200
    var spin: Int = 0

    @State private var base: Double = 0            // Winkel in Ruhe
    @State private var drag: Double = 0            // Zusatz während des Ziehens
    @State private var animFrom: Double = 0
    @State private var animTo: Double = 0
    @State private var animDur: Double = 0.6
    @State private var animStart: Date? = nil
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private func angle(_ now: Date) -> Double {
        if let s = animStart {
            let u = Motion.clamp01(now.timeIntervalSince(s) / animDur)
            return animFrom + (animTo - animFrom) * Motion.easeOutCubic(u)
        }
        return base + drag
    }

    private func isFront(_ a: Double) -> Bool { return MascotTurnView.frame(a) == 0 }

    var body: some View {
        // Die Stimmungs-Dateien sind seitlich so verschoben, dass die Figur samt Schwanz mittig sitzt; die Drehachse liegt beim Drehpunkt "body".
        let shift = (MascotRig.pivot(kind, "body").x - 120) / 240 * width
        return TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: animStart == nil)) { tl in
            let a = angle(tl.date)
            ZStack {
                if isFront(a) && animStart == nil {
                    MascotView(kind: kind, mood: mood, width: width).offset(x: -shift)
                } else {
                    MascotTurnView(kind: kind, angle: a, width: width)
                }
            }
            .frame(width: width, height: width)
        }
        .contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 6)
            .onChanged { g in
                if animStart != nil { animStart = nil }
                drag = Double(g.translation.width) * 0.8
            }
            .onEnded { g in
                let now = base + drag
                let target = base + Double(g.predictedEndTranslation.width) * 0.8
                base = now
                drag = 0
                run(from: now, to: (target / 15).rounded() * 15, duration: 0.7)
            })
        .onChange(of: spin) { _, _ in run(from: base + 360, to: base, duration: 1.3) }
        .onChange(of: kind) { _, _ in run(from: 360, to: 0, duration: 1.3) }
        .accessibilityElement()
        .accessibilityLabel("\(kind.title), zum Drehen ziehen")
        .accessibilityAddTraits(.isImage)
    }

    private func run(from: Double, to: Double, duration: Double) {
        if reduceMotion { base = to; drag = 0; animStart = nil; return }
        animFrom = from
        animTo = to
        animDur = duration
        base = to
        drag = 0
        let started = Date()
        animStart = started
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64((duration + 0.05) * 1_000_000_000))
            if animStart == started { animStart = nil }
        }
    }
}
