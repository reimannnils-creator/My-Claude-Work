import SwiftUI

// ============================================================================
// Serie zündet: graue Flamme, Stauchen, Zünden mit Funken, Zahl rollt hoch, Wochenreihe Mo bis So, Piks sagt etwas Persönliches
// („X Stunden vor Tagesende“). Hat der Winterschlaf gestern gerettet, steht das da. Bei Meilenstein folgt eine Truhe.
// Hell: Morgenlicht. Dunkel: Glut im Wald. Eine Bewegung für alles: .settle.
// ============================================================================

@MainActor struct StreakIgnitionView: View {
    let streak: Int
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var lit = false
    @State private var burst = 0
    @State private var shownN: Int = 0
    @State private var weekLit = false
    // v5: Zünden in Stufen (Ducken, Strecken mit halber Drehung, Nachwippen), Zahl rollt, Tage poppen nacheinander
    @State private var fx: CGFloat = 1
    @State private var fy: CGFloat = 1
    @State private var spin: Double = 0
    @State private var numberPop: CGFloat = 1
    @State private var daysShown = 0
    @State private var sparkStart: Date? = nil
    @State private var line = ""
    @State private var dots: [WeekDot] = []

    private var milestone: ChestRarity? { return Chests.milestone(streak: streak) }

    private static let bgTop = Color(light: 0xFFF4DC, dark: 0x2B1E14)
    private static let bgBottom = Color(light: 0xFFD9A8, dark: 0x3D2512)

    var body: some View {
        ZStack {
            LinearGradient(colors: [StreakIgnitionView.bgTop, StreakIgnitionView.bgBottom], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: Space.s) {
                Spacer()
                ZStack {
                    if let ss = sparkStart {
                        RisingSparkles(start: ss, origin: CGPoint(x: 160, y: 190), width: 120, count: 12, color: Color(hex: 0xFFC94A), lifetime: 1.4)
                            .frame(width: 320, height: 240)
                    }
                    FlameView(size: 190, lit: lit, sparks: lit, glow: lit)
                        .rotation3DEffect(.degrees(spin), axis: (x: 0, y: 1, z: 0), perspective: 0.6)
                        .scaleEffect(x: fx, y: fy, anchor: .bottom)
                    BurstView(trigger: burst, count: 22, colors: [Color(hex: 0xFFB347), Color(hex: 0xFF5A3A), Color(hex: 0xFFE08A), .white], radius: 170)
                        .frame(width: 320, height: 320)
                }
                .frame(height: 200)
                Text("\(shownN)")
                    .bvDisplay(92, relativeTo: .largeTitle)
                    .monospacedDigit()
                    .contentTransition(.numericText(value: Double(shownN)))
                    .foregroundStyle(lit ? Theme.orangeInk : Theme.hare)
                    .scaleEffect(numberPop)
                    .accessibilityLabel("\(streak) \(streak == 1 ? "Tag" : "Tage") in Folge")
                Text(streak == 1 ? "Tag in Folge" : "Tage in Folge").bvFont(20, .heavy).foregroundStyle(Theme.orangeInk)
                weekRow
                pikSays
                if let m = milestone {
                    HStack(spacing: Space.xs) {
                        ChestView(rarity: m, mode: .ready, width: 48)
                        Text("Meilenstein! Eine \(m.title) wartet.").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                    }
                    .padding(Space.s)
                    .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow.opacity(0.85)))
                }
                Spacer()
                ChunkyButton(tone: .orange, wide: true, action: { proceed() }, label: { Text(milestone == nil ? "Weiter" : "Truhe öffnen") })
                    .frame(maxWidth: 420)
                    .padding(.bottom, Space.s)
            }
            .padding(.horizontal, Space.l)
        }
        .onAppear {
            dots = store.weekRow()
            line = personalLine()
            run()
        }
    }

    /// Piks sagt es: kurz, konkret, nie erfunden. Die Stunden kommen von der Uhr, nicht aus einer Vorlage.
    private var pikSays: some View {
        HStack(alignment: .center, spacing: Space.xs) {
            MascotView(kind: .piks, mood: lit ? .cheer : .idle, width: 84)
            SpeechBubble(tail: .left) {
                Text(line).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: 420)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Piks sagt: \(line)")
    }

    private func personalLine() -> String {
        if store.freezeSavedYesterday {
            return "Der Winterschlaf hat gestern deine Serie gerettet. Heute hast du sie selbst verlängert."
        }
        if streak <= 1 { return "Der erste Tag. Komm morgen wieder, dann wächst die Flamme." }
        let m = store.minutesLeftToday
        let h = m / 60
        if h >= 1 { return "Du hast deine Serie \(h) \(h == 1 ? "Stunde" : "Stunden") vor Tagesende verlängert." }
        return "Knapp! Nur noch \(m) \(m == 1 ? "Minute" : "Minuten") bis Mitternacht, und du bist durch."
    }

    private var weekRow: some View {
        HStack(spacing: Space.xs) {
            ForEach(Array(dots.enumerated()), id: \.element.id) { idx, d in
                let on = d.today ? weekLit : d.learned
                let shown = idx < daysShown || reduceMotion
                VStack(spacing: Space.xxs) {
                    Text(d.label).bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(d.today ? Theme.orangeInk : Theme.wolf)
                    ZStack {
                        Circle().fill(on ? Theme.flame : (d.frozen ? Theme.blueB : Theme.snow.opacity(d.future ? 0.35 : 0.7))).frame(width: 30, height: 30)
                        if on { ArtIcon.ic("check", 16, tint: .white) }
                        else if d.frozen { ArtIcon.ic("clock", 16, tint: .white) }
                    }
                    .scaleEffect(d.today && weekLit ? 1.15 : 1)
                    .scaleEffect(shown ? 1 : 0.2)
                    .opacity(shown ? 1 : 0)
                    .animation(.spring(response: 0.36, dampingFraction: 0.5), value: shown)
                    .animation(.spring(response: 0.36, dampingFraction: 0.45), value: weekLit)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel("\(d.label): \(on ? "gelernt" : (d.frozen ? "vom Winterschlaf gerettet" : (d.future ? "kommt noch" : "nicht gelernt")))")
            }
        }
        .padding(.vertical, 6)
    }

    private func run() {
        let from = max(0, streak - 1)
        shownN = from
        if reduceMotion {
            lit = true; shownN = streak; weekLit = true; daysShown = dots.count
            return
        }
        Task { @MainActor in
            // Tage tauchen nacheinander auf
            for i in 0..<dots.count {
                try? await Task.sleep(nanoseconds: 50_000_000)
                daysShown = i + 1
            }
            try? await Task.sleep(nanoseconds: 220_000_000)
            // 1) Ducken (graue Flamme holt Luft)
            withAnimation(.easeOut(duration: 0.22)) { fx = 1.22; fy = 0.72 }
            try? await Task.sleep(nanoseconds: 240_000_000)
            // 2) Zünden: strecken, halbe Drehung, Farbe kommt
            lit = true
            burst += 1
            sparkStart = Date()
            services.feedback.play(.streak)
            withAnimation(.easeOut(duration: 0.16)) { fx = 0.82; fy = 1.26; spin = 180 }
            try? await Task.sleep(nanoseconds: 160_000_000)
            // 3) Nachwippen und fertig drehen
            withAnimation(.spring(response: 0.42, dampingFraction: 0.42)) { fx = 1; fy = 1; spin = 360 }
            // 4) Zahl rollt hoch und hüpft
            withAnimation(.spring(response: 0.5, dampingFraction: 0.7)) { shownN = streak }
            withAnimation(.spring(response: 0.22, dampingFraction: 0.4)) { numberPop = 1.18 }
            try? await Task.sleep(nanoseconds: 180_000_000)
            withAnimation(.spring(response: 0.35, dampingFraction: 0.55)) { numberPop = 1 }
            try? await Task.sleep(nanoseconds: 900_000_000)
            // 5) Heute bekommt seinen Haken
            withAnimation(.settle) { weekLit = true }
            services.feedback.play(.tap)
        }
    }

    private func proceed() {
        if let m = milestone {
            // Hat LessonSession den Bonus schon vergeben (Lektion), zeigt die Truhe ihn nur. Nach Spielen vergibt sie ihn beim Öffnen.
            let already = store.lastMilestoneAwarded == streak
            var opened: (() -> Void)? = nil
            if !already {
                opened = {
                    store.bonusXp(m.xp)
                    _ = store.grantChestExtras(m)
                }
            }
            let launch = ChestLaunch(rarity: m, title: "\(streak) Tage Serie", xp: m.xp, awarded: already, onOpened: opened, extras: Chests.extras(m))
            router.present(.chest(launch))
        } else {
            router.dismissCover()
        }
    }
}
