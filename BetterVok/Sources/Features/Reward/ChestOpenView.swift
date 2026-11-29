import SwiftUI

// ============================================================================
// Truhe öffnen (reward.js openChest): Vollbild in der Farbe der Seltenheit, Strahlen, antippen → Wackeln → Deckel springt auf,
// Funken, danach „+XP“ und ein Haufen Eicheln. Die XP sind beim Aufrufer schon vergeben (store.openChest); hier wird nur gezählt.
// ============================================================================

@MainActor struct RaysView: View {
    var opacity: Double = 0.3
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { tl in
            Canvas { ctx, size in
                let t = tl.date.timeIntervalSinceReferenceDate
                let rot = reduceMotion ? 0 : (t.truncatingRemainder(dividingBy: 22) / 22) * 360
                let c = CGPoint(x: size.width / 2, y: size.height * 0.44)
                let r = max(size.width, size.height)
                var i = 0
                while i < 18 {
                    let a0 = Double(i) * 20 + rot
                    var p = Path()
                    p.move(to: c)
                    p.addArc(center: c, radius: r, startAngle: .degrees(a0), endAngle: .degrees(a0 + 7), clockwise: false)
                    p.closeSubpath()
                    ctx.fill(p, with: .color(Color.white.opacity(0.34)))
                    i += 1
                }
            }
        }
        .mask(
            RadialGradient(colors: [Color.white, Color.white.opacity(0)], center: UnitPoint(x: 0.5, y: 0.44), startRadius: 10, endRadius: 520)
        )
        .opacity(opacity)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Haufen aus Eicheln mit Aufpoppen nacheinander.
@MainActor struct AcornPile: View {
    let count: Int
    @State private var pop = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let size = w * 0.21
            ZStack {
                Ellipse().fill(Color(red: 40 / 255, green: 20 / 255, blue: 60 / 255).opacity(0.16))
                    .frame(width: w * 0.84, height: h * 0.2)
                    .position(x: w / 2, y: h * 0.96)
                ForEach(0..<count, id: \.self) { i in
                    let pos = position(i, w: w, h: h, size: size)
                    AcornView(size: size)
                        .shadow(color: Color(red: 90 / 255, green: 45 / 255, blue: 10 / 255).opacity(0.22), radius: 0, x: 0, y: 5)
                        .rotationEffect(.degrees(Double((i * 37) % 31) - 15))
                        .scaleEffect(pop || reduceMotion ? 1 : 0.01)
                        .animation(.spring(response: 0.45, dampingFraction: 0.55).delay(Double(i) * 0.07), value: pop)
                        .position(pos)
                }
            }
        }
        .onAppear { pop = true }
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
        let y = h * 0.82 - CGFloat(row) * size * 0.62 - size / 2
        return CGPoint(x: x, y: y)
    }
}

@MainActor struct ChestOpenView: View {
    let launch: ChestLaunch
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private enum Phase { case waiting, shaking, open, reward }
    @State private var phase: Phase = .waiting
    @State private var burst = 0
    @State private var confetti = 0
    @State private var shownXP: Double = 0
    @State private var counterPulse = false
    // v5: Quetschen/Strecken der Truhe, Funken aus der Öffnung, Eicheln fliegen zum Zähler
    @State private var sqX: CGFloat = 1
    @State private var sqY: CGFloat = 1
    @State private var sparkStart: Date? = nil
    @State private var flyStart: Date? = nil
    @State private var hintBob = false

    private var pal: ChestPalette { return ChestPalette.of(launch.rarity) }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                LinearGradient(colors: [pal.bg1, pal.bg2], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
                RaysView(opacity: phase == .open || phase == .reward ? 1 : 0.22).ignoresSafeArea()
                twinkles(geo.size)

                VStack {
                    HStack {
                        Spacer()
                        HStack(spacing: 6) {
                            AcornView(size: 28)
                            CountingNumber(value: shownXP).bvFont(20, .heavy).foregroundStyle(Theme.goldInk)
                        }
                        .padding(.leading, 8).padding(.trailing, 14).padding(.vertical, 6)
                        .background(Capsule().fill(Color.white.opacity(0.94)))
                        .scaleEffect(counterPulse ? 1.25 : 1)
                        .liftSmall()
                        .accessibilityElement()
                        .accessibilityLabel("XP gesamt: \(Int(shownXP))")
                    }
                    .padding(.horizontal, 16).padding(.top, 12)
                    Spacer()
                }

                if phase == .reward {
                    rewardColumn(geo.size)
                } else {
                    chestColumn(geo.size)
                }

                if let ss = sparkStart, phase != .reward {
                    RisingSparkles(start: ss, origin: CGPoint(x: geo.size.width / 2, y: geo.size.height * 0.46),
                                   width: min(geo.size.width * 0.5, 220), count: 16, color: .white)
                }
                if let fs = flyStart {
                    FlyingItems(start: fs, from: CGPoint(x: geo.size.width / 2, y: geo.size.height * 0.46),
                                to: CGPoint(x: geo.size.width - 64, y: 34), count: launch.rarity == .mega ? 10 : 7, size: 36) {
                        AcornView(size: 34)
                    }
                }

                BurstView(trigger: burst, count: 18, radius: 170)
                ConfettiView(trigger: confetti)

                if phase == .reward {
                    VStack {
                        Spacer()
                        ChunkyButton(wide: true, action: {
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
                        }, label: { Text("Weiter") })
                            .frame(maxWidth: 420)
                            .padding(.horizontal, 20).padding(.bottom, 12)
                    }
                }
            }
        }
        .onAppear {
            shownXP = Double(max(0, launch.awarded ? store.xp - launch.xp : store.xp))
        }
    }

    // MARK: Teile

    private func twinkles(_ size: CGSize) -> some View {
        let spots: [(CGFloat, CGFloat, CGFloat)] = [(0.12, 0.16, 20), (0.80, 0.12, 26), (0.22, 0.62, 14), (0.86, 0.52, 20), (0.08, 0.40, 28), (0.68, 0.74, 16), (0.44, 0.09, 14), (0.30, 0.82, 22)]
        return ZStack {
            ForEach(spots.indices, id: \.self) { i in
                TwinkleView(size: spots[i].2, color: .white, period: 2.6, delay: Double(i) * 0.33)
                    .position(x: size.width * spots[i].0, y: size.height * spots[i].1)
            }
        }
        .allowsHitTesting(false)
    }

    private func chestColumn(_ size: CGSize) -> some View {
        let w = min(size.width * 0.66, 320)
        let open = phase == .open
        return VStack(spacing: 16) {
            Spacer()
            Text(launch.title.isEmpty ? launch.rarity.title : launch.title)
                .bvDisplay(34, relativeTo: .largeTitle).foregroundStyle(Theme.ink)
                .multilineTextAlignment(.center)
                .shadow(color: Color.white.opacity(0.55), radius: 0, x: 0, y: 3)
                .opacity(open ? 0 : 1)
                .padding(.horizontal, 20)
            Button { openIt() } label: {
                ZStack {
                    Circle()
                        .fill(RadialGradient(colors: [pal.glow, pal.glow.opacity(0)], center: .center, startRadius: 0, endRadius: w * 0.8))
                        .frame(width: w * 1.6, height: w * 1.6)
                        .opacity(open ? 1 : 0.55)
                        .scaleEffect(open ? 1.3 : 1)
                        .animation(.spring(response: 0.7, dampingFraction: 0.6), value: open)
                    if open {
                        Path { p in
                            p.move(to: CGPoint(x: w * 0.13, y: w * 0.5))
                            p.addLine(to: CGPoint(x: w * 0.87, y: w * 0.5))
                            p.addLine(to: CGPoint(x: w * 1.0, y: -w * 0.8))
                            p.addLine(to: CGPoint(x: 0, y: -w * 0.8))
                            p.closeSubpath()
                        }
                        .fill(LinearGradient(colors: [Color.white.opacity(0.95), Color.white.opacity(0)], startPoint: .bottom, endPoint: .top))
                        .frame(width: w, height: w)
                        .offset(y: -w * 0.35)
                        .transition(.opacity)
                    }
                    ChestView(rarity: launch.rarity, mode: open ? .open : .closed, width: w, shaking: phase == .shaking, idleShake: phase == .waiting)
                        .scaleEffect(x: sqX, y: sqY, anchor: .bottom)
                }
                .frame(width: w, height: w * 112 / 120)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(launch.rarity.title) öffnen")
            Text("Zum Öffnen antippen!")
                .bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                .opacity(phase == .waiting ? 1 : 0)
                .offset(y: hintBob && !reduceMotion ? -5 : 0)
                .animation(reduceMotion ? nil : .easeInOut(duration: 0.8).repeatForever(autoreverses: true), value: hintBob)
                .onAppear { hintBob = true }
            Spacer()
            Spacer().frame(height: 70)
        }
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
        .onTapGesture { openIt() }
    }

    private func rewardColumn(_ size: CGSize) -> some View {
        VStack(spacing: 14) {
            Spacer()
            Text("+\(launch.xp) XP")
                .bvDisplay(58, relativeTo: .largeTitle)
                .foregroundStyle(Color.white)
                .shadow(color: pal.ink, radius: 0, x: 0, y: 4)
                .shadow(color: pal.ink.opacity(0.5), radius: 10, x: 0, y: 8)
            AcornPile(count: launch.rarity == .mega ? 10 : (launch.rarity == .wald ? 3 : 6))
                .frame(width: min(size.width * 0.7, 300), height: min(size.width * 0.44, 190))
            Text(launch.rarity.title + (launch.title.isEmpty ? "" : " · " + launch.title))
                .bvFont(18, .heavy).foregroundStyle(pal.ink)
            extrasRow
            Spacer()
            Spacer().frame(height: 70)
        }
        .padding(.horizontal, 20)
        .transition(.scale(scale: 0.6).combined(with: .opacity))
    }

    /// Pilze und Lichtstrahl, falls diese Truhe sie gibt.
    @ViewBuilder private var extrasRow: some View {
        let e = launch.extras
        if e.pilze > 0 || e.boostMinutes > 0 {
            HStack(spacing: 10) {
                if e.pilze > 0 {
                    HStack(spacing: 6) {
                        ArtIcon.il("mushroom", 26)
                        Text("+\(e.pilze) \(e.pilze == 1 ? "Pilz" : "Pilze")").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                    }
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(Capsule().fill(Color.white.opacity(0.94)))
                }
                if e.boostMinutes > 0 {
                    HStack(spacing: 6) {
                        ArtIcon.il("bolt", 26)
                        Text("Lichtstrahl ×1,5 · \(e.boostMinutes) Min.").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                    }
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(Capsule().fill(Color.white.opacity(0.94)))
                }
            }
            .accessibilityElement(children: .combine)
        }
    }

    // MARK: Ablauf

    private func openIt() {
        guard phase == .waiting else { return }
        let quick = reduceMotion
        withAnimation(.easeOut(duration: 0.2)) { phase = .shaking }
        services.feedback.play(.tap)
        Task { @MainActor in
            if !quick {
                // Ausholen: Truhe duckt sich, dann zittert sie immer stärker (ChestView: Naht blitzt)
                withAnimation(.easeOut(duration: 0.12)) { sqX = 1.12; sqY = 0.84 }
                try? await Task.sleep(nanoseconds: 120_000_000)
                withAnimation(.spring(response: 0.28, dampingFraction: 0.35)) { sqX = 0.96; sqY = 1.05 }
                try? await Task.sleep(nanoseconds: 380_000_000)
                withAnimation(.easeIn(duration: 0.25)) { sqX = 1.08; sqY = 0.9 }
                try? await Task.sleep(nanoseconds: 300_000_000)
            } else {
                try? await Task.sleep(nanoseconds: 100_000_000)
            }
            services.feedback.play(.chestOpen)
            launch.onOpened?()
            withAnimation(.spring(response: 0.5, dampingFraction: 0.7)) { phase = .open }
            burst += 1
            if !quick {
                // Aufspringen: strecken, dann federnd zurück
                withAnimation(.easeOut(duration: 0.08)) { sqX = 0.88; sqY = 1.16 }
                sparkStart = Date()
                try? await Task.sleep(nanoseconds: 90_000_000)
                withAnimation(.spring(response: 0.45, dampingFraction: 0.45)) { sqX = 1; sqY = 1 }
                try? await Task.sleep(nanoseconds: 500_000_000)
                // Eicheln fliegen zum Zähler, der Zähler hüpft bei jeder Ankunft
                flyStart = Date()
                for _ in 0..<3 {
                    try? await Task.sleep(nanoseconds: 260_000_000)
                    withAnimation(.spring(response: 0.18, dampingFraction: 0.45)) { counterPulse = true }
                    try? await Task.sleep(nanoseconds: 120_000_000)
                    withAnimation(.spring(response: 0.25, dampingFraction: 0.6)) { counterPulse = false }
                }
            } else {
                try? await Task.sleep(nanoseconds: 200_000_000)
            }
            withAnimation(.spring(response: 0.5, dampingFraction: 0.7)) { phase = .reward }
            confetti += 1
            let target = Double(store.xp)
            if quick { shownXP = target } else { withAnimation(.easeOut(duration: 0.8)) { shownXP = target } }
            withAnimation(.spring(response: 0.3, dampingFraction: 0.5)) { counterPulse = true }
            try? await Task.sleep(nanoseconds: 700_000_000)
            withAnimation(.spring(response: 0.3, dampingFraction: 0.6)) { counterPulse = false }
            flyStart = nil
        }
    }
}
