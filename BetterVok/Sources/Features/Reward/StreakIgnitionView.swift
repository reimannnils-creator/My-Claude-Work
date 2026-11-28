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
    @State private var squash = true
    @State private var burst = 0
    @State private var shownN: Double = 0
    @State private var weekLit = false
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
                    FlameView(size: 190, lit: lit, sparks: lit, glow: lit)
                        .scaleEffect(x: squash ? 1.24 : 1, y: squash ? 0.48 : 1, anchor: .bottom)
                        .animation(.spring(response: 0.45, dampingFraction: 0.45), value: squash)
                    BurstView(trigger: burst, count: 22, colors: [Color(hex: 0xFFB347), Color(hex: 0xFF5A3A), Color(hex: 0xFFE08A), .white], radius: 170)
                        .frame(width: 320, height: 320)
                }
                .frame(height: 200)
                CountingNumber(value: shownN)
                    .bvDisplay(84, relativeTo: .largeTitle)
                    .foregroundStyle(lit ? Theme.orangeInk : Theme.hare)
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
            ForEach(dots) { d in
                let on = d.today ? weekLit : d.learned
                VStack(spacing: Space.xxs) {
                    Text(d.label).bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(d.today ? Theme.orangeInk : Theme.wolf)
                    ZStack {
                        Circle().fill(on ? Theme.flame : (d.frozen ? Theme.blueB : Theme.snow.opacity(d.future ? 0.35 : 0.7))).frame(width: 30, height: 30)
                        if on { ArtIcon.ic("check", 16, tint: .white) }
                        else if d.frozen { ArtIcon.ic("clock", 16, tint: .white) }
                    }
                    .scaleEffect(d.today && weekLit ? 1.15 : 1)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel("\(d.label): \(on ? "gelernt" : (d.frozen ? "vom Winterschlaf gerettet" : (d.future ? "kommt noch" : "nicht gelernt")))")
            }
        }
        .padding(.vertical, 6)
    }

    private func run() {
        let from = Double(max(0, streak - 1))
        shownN = from
        if reduceMotion {
            lit = true; squash = false; shownN = Double(streak); weekLit = true
            return
        }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 520_000_000)
            lit = true
            squash = false
            burst += 1
            services.feedback.play(.streak)
            withAnimation(.easeOut(duration: 0.9)) { shownN = Double(streak) }
            try? await Task.sleep(nanoseconds: 1_400_000_000)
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
