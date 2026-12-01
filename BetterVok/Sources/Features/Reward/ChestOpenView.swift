import SwiftUI

// ============================================================================
// Truhe öffnen (v6, Ablauf wie Referenz 7381 → 7382 → 7383, eigene Waldtruhen):
// 1) Vollbild in der Seltenheitsfarbe, oben „SELTEN“, unten „Zum Öffnen antippen!“, Truhe wippt, weiße Funkeln pulsieren.
//    Gewöhnliche Holztruhe (Referenz 7514): weißer Grund, Titel in Holzfarbe.
// 2) Antippen (eine Uhr, docs/ANIMATIONEN.md): 0,00–0,55 s rüttelt dreimal, jedes Mal stärker (Naht blitzt) · 0,55 duckt sich ·
//    0,68 Absprung gestreckt, Schatten bleibt am Boden · 0,80 Deckel springt in der Luft auf · 1,22 Landung mit Stauchen,
//    Licht flutet, Lichtkegel wachsen aus der Öffnung, Funken steigen · 2,5 Inhalt.
// 3) Inhalt auf Weiß: „+10 XP“ stempelt auf, XP-Münzen werden auf den Haufen geworfen (Wurfbahn, Aufprall), Pilze/Lichtstrahl darunter,
//    Zähler oben rechts zählt mit Hüpfer hoch, „Weiter“ unten rechts.
// Die XP sind beim Aufrufer schon vergeben (store.openChest) oder werden in `onOpened` vergeben; hier wird nur gezählt.
// ============================================================================

/// Haufen aus XP-Münzen auf grauer Bodenellipse: jede Münze wird von oben auf ihren Platz geworfen (Wurfbahn, dreht sich im Flug),
/// prallt mit Stauchen auf und federt; unterste Reihe zuerst, 0,07 s Versatz.
@MainActor struct AcornPile: View {
    let count: Int
    @State private var start: Date? = nil
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let size = w * 0.21
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion || start == nil)) { tl in
                let t = reduceMotion ? 9 : (start.map { tl.date.timeIntervalSince($0) } ?? -1)
                ZStack {
                    Ellipse().fill(Theme.swan)
                        .frame(width: w, height: h * 0.26)
                        .position(x: w / 2, y: h * 0.87)
                    ForEach(0..<count, id: \.self) { i in
                        let pos = position(i, w: w, h: h, size: size)
                        let d = 0.15 + Double(i) * 0.07
                        let u = Motion.window(t, d, d + 0.38)
                        let fromX = w / 2 + CGFloat((i % 2 == 0 ? -1 : 1) * 18)
                        let fromY = -h * 0.6
                        let x = fromX + (pos.x - fromX) * CGFloat(u)
                        let y = fromY + (pos.y - fromY) * CGFloat(Motion.easeInCubic(u) * 0.7 + u * 0.3) - CGFloat(Motion.arc(u, Double(h) * 0.25))
                        let land = t >= d + 0.38 ? -0.22 * (1 - Motion.spring(t - d - 0.38, response: 0.28, damping: 0.4)) : 0
                        let sq = Motion.squash(land)
                        let spin = (1 - u) * 300 * (i % 2 == 0 ? 1 : -1)
                        AcornView(size: size)
                            .scaleEffect(x: CGFloat(sq.x), y: CGFloat(sq.y), anchor: .bottom)
                            .rotationEffect(.degrees(Double((i * 37) % 31) - 15 + spin))
                            .opacity(t < d ? 0 : 1)
                            .position(x: x, y: y)
                    }
                }
            }
        }
        .onAppear { start = Date() }
        .accessibilityHidden(true)
    }

    private func position(_ i: Int, w: CGFloat, h: CGFloat, size: CGFloat) -> CGPoint {
        // Reihen von unten nach oben: 4, 3, 2, 1 (je nach Anzahl)
        var row = 0
        var idx = i
        var rowCap = max(1, min(4, Int((Double(count) / 2.0).rounded(.up))))
        while idx >= rowCap {
            idx -= rowCap
            row += 1
            rowCap = max(1, rowCap - 1)
        }
        let inRow = min(rowCap, count - (i - idx))
        let step = size * 0.92
        let rowW = step * CGFloat(max(1, inRow) - 1)
        let x = w / 2 - rowW / 2 + CGFloat(idx) * step + CGFloat((i * 13) % 5) - 2
        let y = h * 0.84 - CGFloat(row) * size * 0.62 - size / 2
        return CGPoint(x: x, y: y)
    }
}

@MainActor struct ChestOpenView: View {
    let launch: ChestLaunch
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private enum Phase { case waiting, opening, open, reward }
    @State private var phase: Phase = .waiting
    @State private var shownXP: Double = 0
    @State private var counterPulse = false
    @State private var openStart: Date? = nil     // Uhr des Öffnens (Antippen = 0)
    @State private var sparkStart: Date? = nil
    @State private var hintBob = false

    private var pal: ChestPalette { return ChestPalette.of(launch.rarity) }
    /// Gewöhnliche Holztruhe steht auf Weiß (Referenz 7514), die anderen auf ihrer Farbe (7381).
    private var onColor: Bool { return launch.rarity != .wald }
    private var textColor: Color { return onColor ? .white : pal.ink }
    private var groundShadow: Color { return onColor ? Color.black.opacity(0.08) : Color(hex: 0xE7E7E7) }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                (onColor ? pal.bg2 : Theme.paper).ignoresSafeArea()
                // Licht flutet von oben (Verlauf hell → Seltenheitsfarbe)
                TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: openStart == nil || phase == .reward)) { tl in
                    LinearGradient(colors: [pal.glow, pal.bg1, onColor ? pal.bg2 : Theme.paper], startPoint: .top, endPoint: .bottom)
                        .opacity(Self.light(openT(tl.date)))
                }
                .ignoresSafeArea()
                if phase == .reward {
                    Theme.paper.ignoresSafeArea().transition(.opacity)
                    rewardColumn(geo.size)
                } else {
                    twinkles(geo.size)
                    chestColumn(geo.size)
                }
                if let ss = sparkStart, phase != .reward {
                    RisingSparkles(start: ss, origin: CGPoint(x: geo.size.width / 2, y: geo.size.height * 0.44),
                                   width: min(geo.size.width * 0.4, 180), count: 14, color: .white, lifetime: 1.6)
                        .allowsHitTesting(false)
                }
            }
        }
        .overlay(alignment: .topTrailing) {
            if phase == .reward { counter.padding(.horizontal, 20).padding(.top, 14).transition(.opacity) }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if phase == .reward { footer.transition(.move(edge: .bottom).combined(with: .opacity)) }
        }
        .onAppear {
            shownXP = Double(max(0, launch.awarded ? store.xp - launch.xp : store.xp))
        }
    }

    // MARK: Teile

    /// Weiße Rauten und 4-Zack-Funkeln, halbtransparent, pulsieren langsam (Referenz 7381).
    private func twinkles(_ size: CGSize) -> some View {
        let spots: [(CGFloat, CGFloat, CGFloat)] = [(0.18, 0.30, 22), (0.80, 0.26, 30), (0.26, 0.58, 14), (0.84, 0.56, 20),
                                                     (0.12, 0.46, 30), (0.70, 0.70, 16), (0.40, 0.20, 14), (0.32, 0.74, 20)]
        let color: Color = onColor ? .white : Theme.gold
        return ZStack {
            ForEach(spots.indices, id: \.self) { i in
                TwinkleView(size: spots[i].2, color: color.opacity(i % 3 == 0 ? 0.7 : 0.45), period: 2.8, delay: Double(i) * 0.33)
                    .position(x: size.width * spots[i].0, y: size.height * spots[i].1)
            }
        }
        .opacity(phase == .waiting ? 1 : 0)
        .allowsHitTesting(false)
    }

    private func chestColumn(_ size: CGSize) -> some View {
        let w = min(size.width * 0.62, 250)
        let open = phase == .open
        return VStack(spacing: 0) {
            Spacer()
            VStack(spacing: 4) {
                Text(launch.rarity.label.uppercased())
                    .bvFont(32, .black, relativeTo: .largeTitle).tracking(0.6)
                    .foregroundStyle(textColor)
                if !launch.title.isEmpty {
                    Text(launch.title).bvFont(19, .bold).foregroundStyle(textColor.opacity(0.85))
                }
            }
            .multilineTextAlignment(.center)
            .opacity(phase == .waiting ? 1 : 0)
            .padding(.horizontal, 24)
            Spacer().frame(height: 40)
            Button { openIt() } label: {
                TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: openStart == nil || phase == .reward)) { tl in
                    let t = openT(tl.date)
                    let lift = CGFloat(Self.lift(t))
                    let sq = Motion.squash(Self.squashK(t))
                    ZStack(alignment: .bottom) {
                        // Schatten bleibt am Boden, wird kleiner, wenn die Truhe hochspringt
                        RoundedRectangle(cornerRadius: 14, style: .continuous).fill(groundShadow)
                            .frame(width: w * 0.66 * (1 - lift / 260), height: 26)
                            .offset(y: 8)
                        if open { lightCones(w, t: t).offset(y: -w * 0.52 - lift) }
                        ChestView(rarity: launch.rarity, mode: open ? .open : .closed, width: w,
                                  shaking: phase == .opening, idleShake: phase == .waiting, showShadow: false)
                            .scaleEffect(x: CGFloat(sq.x), y: CGFloat(sq.y), anchor: .bottom)
                            .rotationEffect(.degrees(Self.rattle(t)), anchor: .bottom)
                            .offset(y: -lift)
                    }
                }
                .frame(width: w, height: w * 112 / 120 + 10)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(launch.rarity.title) öffnen")
            Spacer().frame(height: 56)
            Text("Zum Öffnen antippen!")
                .bvFont(22, .black, relativeTo: .title3).foregroundStyle(textColor)
                .opacity(phase == .waiting ? 1 : 0)
                .offset(y: hintBob && !reduceMotion ? -4 : 0)
                .animation(reduceMotion ? nil : .easeInOut(duration: 0.8).repeatForever(autoreverses: true), value: hintBob)
                .onAppear { hintBob = true }
            Spacer()
        }
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
        .onTapGesture { openIt() }
    }

    // MARK: Uhr des Öffnens

    private func openT(_ now: Date) -> Double {
        if reduceMotion { return openStart == nil ? -1 : 9 }
        return openStart.map { now.timeIntervalSince($0) } ?? -1
    }

    /// Drei Rüttel-Stöße, jeder stärker (3°, 5°, 8°), 16 Hz, klingen innerhalb des Stoßes ab.
    static func rattle(_ t: Double) -> Double {
        let bursts: [(Double, Double, Double)] = [(0.0, 0.12, 3), (0.18, 0.32, 5), (0.38, 0.55, 8)]
        var r = 0.0
        for (a, b, amp) in bursts where t >= a && t < b {
            let u = (t - a) / (b - a)
            r += amp * sin(2 * Double.pi * 16 * (t - a)) * (1 - u)
        }
        return r
    }

    /// Sprunghöhe: Absprung 0,68 s, Landung 1,22 s (Wurfparabel, 70 pt).
    static func lift(_ t: Double) -> Double { return Motion.arc(Motion.window(t, 0.68, 1.22), 70) }

    /// Strecken/Stauchen: ducken vor dem Sprung, gestreckt beim Absprung, gestaucht bei der Landung, nachfedern.
    static func squashK(_ t: Double) -> Double {
        if t < 0.55 { return 0 }
        if t < 0.68 { return -0.18 * Motion.easeOutCubic(Motion.window(t, 0.55, 0.68)) }
        if t < 1.22 { return 0.16 * (1 - Motion.window(t, 0.68, 0.92)) }
        return -0.17 * (1 - Motion.spring(t - 1.22, response: 0.3, damping: 0.38))
    }

    /// Licht flutet nach der Landung.
    static func light(_ t: Double) -> Double { return Motion.easeOutCubic(Motion.window(t, 1.22, 1.6)) }

    /// Zwei Lichtkegel schräg nach oben-außen (weiß 40 %), wachsen ab der Landung aus der Öffnung; Kern in der Öffnung glüht.
    private func lightCones(_ w: CGFloat, t: Double) -> some View {
        ZStack {
            Canvas { ctx, size in
                let c = CGPoint(x: size.width / 2, y: size.height * 0.78)
                var l = Path()
                l.move(to: CGPoint(x: c.x - w * 0.30, y: c.y))
                l.addLine(to: CGPoint(x: c.x - w * 0.04, y: c.y))
                l.addLine(to: CGPoint(x: c.x - w * 0.36, y: 0))
                l.addLine(to: CGPoint(x: c.x - w * 0.92, y: size.height * 0.12))
                l.closeSubpath()
                var r = Path()
                r.move(to: CGPoint(x: c.x + w * 0.04, y: c.y))
                r.addLine(to: CGPoint(x: c.x + w * 0.30, y: c.y))
                r.addLine(to: CGPoint(x: c.x + w * 0.92, y: size.height * 0.12))
                r.addLine(to: CGPoint(x: c.x + w * 0.36, y: 0))
                r.closeSubpath()
                let g = Gradient(colors: [Color.white.opacity(0.42), Color.white.opacity(0)])
                ctx.fill(l, with: .linearGradient(g, startPoint: c, endPoint: CGPoint(x: c.x - w * 0.6, y: 0)))
                ctx.fill(r, with: .linearGradient(g, startPoint: c, endPoint: CGPoint(x: c.x + w * 0.6, y: 0)))
            }
            .frame(width: w * 2.2, height: w * 1.3)
            Circle()
                .fill(RadialGradient(colors: [Color.white, Color.white.opacity(0)], center: .center, startRadius: 0, endRadius: w * 0.32))
                .frame(width: w * 0.64, height: w * 0.64)
                .offset(y: w * 0.36)
        }
        .scaleEffect(x: 1, y: CGFloat(max(0.001, Motion.spring(t - 1.25, response: 0.45, damping: 0.7))), anchor: UnitPoint(x: 0.5, y: 0.78))
        .opacity(Motion.window(t, 0.82, 1.0))
        .allowsHitTesting(false)
    }

    private var counter: some View {
        HStack(spacing: 6) {
            AcornView(size: 26)
            CountingNumber(value: shownXP).bvFont(17, .black).foregroundStyle(Theme.goldD).monospacedDigit()
        }
        .scaleEffect(counterPulse ? 1.22 : 1)
        .accessibilityElement()
        .accessibilityLabel("XP gesamt: \(Int(shownXP))")
    }

    private func rewardColumn(_ size: CGSize) -> some View {
        VStack(spacing: 18) {
            Spacer()
            StampIn(delay: 0.05) { StickerText(text: "+\(launch.xp) XP", size: 44, outline: Theme.goldD) }
            AcornPile(count: launch.rarity == .mega ? 10 : (launch.rarity == .wald ? 3 : 6))
                .frame(width: min(size.width * 0.6, 240), height: min(size.width * 0.4, 160))
            Text(launch.rarity.title + (launch.title.isEmpty ? "" : " · " + launch.title))
                .bvFont(19, .black).foregroundStyle(Theme.eel).multilineTextAlignment(.center)
            extrasRow
            if let c = store.lastGrantedCoin {
                HStack(spacing: 10) {
                    CoinView(coin: c, size: 52)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("XP-Münze · \(c.rarityName)").bvFont(14, .black, relativeTo: .caption).textCase(.uppercase).foregroundStyle(Theme.label)
                        Text("Vor einer Lektion einsetzen: \(c.label) XP").bvFont(17, .black).foregroundStyle(Theme.purple)
                    }
                }
                .padding(.top, 4)
                .transition(.scale(scale: 0.5).combined(with: .opacity))
                .accessibilityElement(children: .combine)
            }
            Spacer()
        }
        .padding(.horizontal, 24)
        .transition(.scale(scale: 0.7).combined(with: .opacity))
    }

    /// Pilze und Lichtstrahl, falls diese Truhe sie gibt.
    @ViewBuilder private var extrasRow: some View {
        let e = launch.extras
        if e.pilze > 0 || e.boostMinutes > 0 {
            HStack(spacing: 22) {
                if e.pilze > 0 {
                    HStack(spacing: 6) {
                        ArtIcon.il("mushroom", 28)
                        Text("+\(e.pilze) \(e.pilze == 1 ? "Pilz" : "Pilze")").bvFont(17, .black).foregroundStyle(Theme.red)
                    }
                }
                if e.boostMinutes > 0 {
                    HStack(spacing: 6) {
                        ArtIcon.il(BoostArt.name(minutes: e.boostMinutes), 30)
                        Text("×1,5 XP · \(e.boostMinutes) Min.").bvFont(17, .black).foregroundStyle(Theme.purple)
                    }
                }
            }
            .accessibilityElement(children: .combine)
        }
    }

    private var footer: some View {
        HStack {
            Spacer(minLength: 0)
            ChunkyButton(tone: .blue, wide: true, action: { proceed() }, label: { Text("Weiter") })
                .frame(maxWidth: 343)
        }
        .padding(.horizontal, 24).padding(.top, 16).padding(.bottom, 12)
        .frame(maxWidth: Theme.columnWide).frame(maxWidth: .infinity)
        .background(
            VStack(spacing: 0) {
                Rectangle().fill(Theme.swan).frame(height: 2)
                Theme.paper
            }
            .ignoresSafeArea(edges: .bottom)
        )
    }

    // MARK: Ablauf

    private func proceed() {
        // Truhe mit Lichtstrahl: danach die eigene Feier (×1,5)
        if launch.extras.boostMinutes > 0 {
            let minutes = launch.extras.boostMinutes
            router.dismissCover()
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 500_000_000)
                router.present(.boost(minutes))
            }
        } else {
            router.dismissCover()
        }
    }

    private func openIt() {
        guard phase == .waiting else { return }
        let quick = reduceMotion
        phase = .opening
        openStart = Date()
        services.feedback.play(.tap)
        Task { @MainActor in
            if !quick { try? await Task.sleep(nanoseconds: 800_000_000) }   // rütteln, ducken, abspringen
            services.feedback.play(.chestOpen)                               // Deckel springt in der Luft auf
            launch.onOpened?()
            phase = .open
            if !quick {
                try? await Task.sleep(nanoseconds: 420_000_000)              // Landung
                sparkStart = Date()
                services.feedback.play(.tap)
                try? await Task.sleep(nanoseconds: 1_280_000_000)
            } else {
                try? await Task.sleep(nanoseconds: 250_000_000)
            }
            // Inhalt
            withAnimation(.easeInOut(duration: 0.35)) { phase = .reward }
            services.feedback.play(.win)
            try? await Task.sleep(nanoseconds: 450_000_000)
            let target = Double(store.xp)
            if quick { shownXP = target } else { withAnimation(.easeOut(duration: 0.8)) { shownXP = target } }
            withAnimation(.spring(response: 0.22, dampingFraction: 0.45)) { counterPulse = true }
            try? await Task.sleep(nanoseconds: 220_000_000)
            withAnimation(.spring(response: 0.3, dampingFraction: 0.6)) { counterPulse = false }
        }
    }
}
