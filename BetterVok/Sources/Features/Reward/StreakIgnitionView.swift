import SwiftUI

// ============================================================================
// Serie zündet (v6, Ablauf wie Referenz 7372 → 7375 → 7373 → 7374, eigene Wald-Flamme):
// 1) weißer Bildschirm, graue Flamme liegt gestaucht, alte Zahl riesig in Grau,
// 2) Farbe fließt von unten ein, alte Zahl verschwindet,
// 3) Flamme streckt sich mit Überschwingen nach oben, neue Zahl rollt ein (Verlauf in Flammenfarbe),
// 4) Wochenkarte: heute bekommt seinen Haken. Darunter Piks' Satz (Stunden von der Uhr, nie erfunden)
//    und die nächste Serien-Truhe als Belohnungs-Zeile („TAG 7 · Epische Truhe“).
// Ab 100 Tagen ist die Flamme rot (FlameTone.forStreak). Hat der Winterschlaf gestern gerettet, steht das da.
// ============================================================================

@MainActor struct StreakIgnitionView: View {
    let streak: Int
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var fill: CGFloat = 0          // 0 … 1: Farbe fließt von unten ein
    @State private var fx: CGFloat = 1.24         // Stauchen (breit)
    @State private var fy: CGFloat = 0.62         // Stauchen (flach)
    @State private var shownN: Int = 0
    @State private var numberLit = false
    @State private var oldGone = false
    @State private var numberPop: CGFloat = 1
    @State private var weekLit = false
    @State private var restShown = false
    @State private var line = ""
    @State private var dots: [WeekDot] = []

    private var milestone: ChestRarity? { return Chests.milestone(streak: streak) }
    private var tone: FlameTone { return FlameTone.forStreak(streak) }
    private static let milestoneDays = [3, 7, 14, 30, 50, 100, 200, 365]

    /// Zahl-Verlauf oben → unten (gemessen #FF3A50 → #FF080E bei Rot; Orange in eigener Abstufung).
    private var numberGradient: LinearGradient {
        switch tone {
        case .red: return LinearGradient(colors: [Theme.streakTop, Theme.streakBottom], startPoint: .top, endPoint: .bottom)
        default: return LinearGradient(colors: [Color(hex: 0xFFB100), Theme.orange], startPoint: .top, endPoint: .bottom)
        }
    }
    private var toneInk: Color { return tone == .red ? Theme.streakShell : Theme.orange }

    var body: some View {
        ZStack {
            Theme.paper.ignoresSafeArea()
            VStack(spacing: 0) {
                Spacer(minLength: 24)
                flame
                number
                Text(streak == 1 ? "Tag in Folge" : "Tage in Folge")
                    .bvFont(26, .black, relativeTo: .title2)
                    .foregroundStyle(numberLit ? toneInk : Theme.hare)
                    .padding(.top, -6)
                weekCard
                    .padding(.top, 22)
                    .opacity(restShown || reduceMotion ? 1 : 0)
                    .offset(y: restShown || reduceMotion ? 0 : 14)
                if let next = nextReward {
                    rewardRow(day: next.day, rarity: next.rarity, now: next.day == streak)
                        .padding(.top, 14)
                        .opacity(restShown || reduceMotion ? 1 : 0)
                }
                Spacer(minLength: 24)
            }
            .padding(.horizontal, 24)
            .frame(maxWidth: 520)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            ChunkyButton(tone: .blue, wide: true, action: { proceed() }, label: { Text(milestone == nil ? "Weiter" : "Truhe öffnen") })
                .frame(maxWidth: Theme.columnWide)
                .padding(.horizontal, 24).padding(.top, 12).padding(.bottom, 16)
                .opacity(restShown || reduceMotion ? 1 : 0)
                .animation(.easeOut(duration: 0.3), value: restShown)
        }
        .onAppear {
            dots = store.weekRow()
            line = personalLine()
            run()
        }
    }

    // MARK: Teile

    /// Graue Flamme unten, farbige Flamme darüber, die von unten nach oben einfließt (Maske).
    private var flame: some View {
        let size: CGFloat = 176
        return ZStack {
            FlameView(size: size, lit: false, sparks: false)
            FlameView(size: size, lit: true, sparks: false, tone: tone)
                .mask(alignment: .bottom) {
                    Rectangle().frame(height: size * 1.12 * fill)
                }
        }
        .frame(width: size, height: size)
        .scaleEffect(x: fx, y: fy, anchor: .bottom)
        .accessibilityHidden(true)
    }

    /// Alte Zahl grau, neue im Flammen-Verlauf; dieselbe Lage, rollt ein.
    private var number: some View {
        ZStack {
            Text("\(max(0, streak - 1))")
                .bvDisplay(150, relativeTo: .largeTitle).monospacedDigit()
                .foregroundStyle(Theme.swan)
                .opacity(oldGone ? 0 : 1)
                .scaleEffect(oldGone ? 0.86 : 1)
            if numberLit {
                Text("\(shownN)")
                    .bvDisplay(150, relativeTo: .largeTitle).monospacedDigit()
                    .foregroundStyle(numberGradient)
                    .contentTransition(.numericText(value: Double(shownN)))
                    .scaleEffect(numberPop)
                    .transition(.scale(scale: 0.6).combined(with: .opacity))
            }
        }
        .lineLimit(1).minimumScaleFactor(0.5)
        .frame(height: 150)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(streak) \(streak == 1 ? "Tag" : "Tage") in Folge")
    }

    /// Wochenkarte (Rand 2 pt, Radius 16): Tage Mo bis So, gelernte Tage in Flammenfarbe mit Haken,
    /// Winterschlaf-Tage blau, darunter Piks' Satz.
    private var weekCard: some View {
        VStack(spacing: 14) {
            HStack(spacing: 0) {
                ForEach(dots) { d in
                    let on = d.today ? weekLit : d.learned
                    VStack(spacing: 8) {
                        Text(d.label).bvFont(15, .black, relativeTo: .footnote)
                            .foregroundStyle(d.today ? toneInk : Theme.hare)
                        ZStack {
                            Circle().fill(on ? toneInk : (d.frozen ? Theme.frost : Theme.swan))
                            if on { ArtIcon(.raw("gl-check"), size: 16, tint: .white) }
                            else if d.frozen { ArtIcon.il("freeze", 20) }
                        }
                        .frame(width: 30, height: 30)
                        .scaleEffect(d.today && weekLit && !reduceMotion ? 1.12 : 1)
                        .animation(.spring(response: 0.36, dampingFraction: 0.45), value: weekLit)
                    }
                    .frame(maxWidth: .infinity)
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("\(d.label): \(on ? "gelernt" : (d.frozen ? "vom Winterschlaf gerettet" : (d.future ? "kommt noch" : "nicht gelernt")))")
                }
            }
            Rectangle().fill(Theme.swan).frame(height: 2)
            HStack(alignment: .center, spacing: 10) {
                MascotView(kind: .piks, mood: numberLit ? .happy : .idle, width: 44)
                Text(line).bvFont(16, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("Piks sagt: \(line)")
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(Theme.swan, lineWidth: Theme.border))
    }

    /// Belohnungs-Zeile wie in der Referenz: Truhe links, Etikett grau in Großbuchstaben, Titel dunkel.
    private func rewardRow(day: Int, rarity: ChestRarity, now: Bool) -> some View {
        HStack(spacing: 14) {
            ChestView(rarity: rarity, mode: .ready, width: 58)
            VStack(alignment: .leading, spacing: 2) {
                Text(now ? "HEUTE ERREICHT" : "TAG \(day) · NOCH \(day - streak) \(day - streak == 1 ? "TAG" : "TAGE")")
                    .bvFont(14, .black, relativeTo: .caption).tracking(0.6).foregroundStyle(now ? toneInk : Theme.hare)
                Text(rarity.title).bvFont(19, .black).foregroundStyle(Theme.eel)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }

    private var nextReward: (day: Int, rarity: ChestRarity)? {
        if let m = milestone { return (streak, m) }
        guard let d = StreakIgnitionView.milestoneDays.first(where: { $0 > streak }), let r = Chests.milestone(streak: d) else { return nil }
        return (d, r)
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

    // MARK: Ablauf

    private func run() {
        shownN = max(0, streak - 1)
        if reduceMotion {
            fill = 1; fx = 1; fy = 1; oldGone = true; numberLit = true; shownN = streak; weekLit = true; restShown = true
            return
        }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 450_000_000)
            // 2) Farbe fließt ein, alte Zahl geht
            withAnimation(.easeInOut(duration: 0.42)) { fill = 1 }
            withAnimation(.easeIn(duration: 0.25)) { oldGone = true }
            try? await Task.sleep(nanoseconds: 420_000_000)
            // 3) Strecken mit Überschwingen
            services.feedback.play(.streak)
            withAnimation(.easeOut(duration: 0.14)) { fx = 0.86; fy = 1.2 }
            try? await Task.sleep(nanoseconds: 140_000_000)
            withAnimation(.spring(response: 0.42, dampingFraction: 0.42)) { fx = 1; fy = 1 }
            // neue Zahl rollt ein und hüpft
            withAnimation(.spring(response: 0.45, dampingFraction: 0.7)) { numberLit = true }
            try? await Task.sleep(nanoseconds: 120_000_000)
            withAnimation(.spring(response: 0.5, dampingFraction: 0.75)) { shownN = streak }
            withAnimation(.spring(response: 0.22, dampingFraction: 0.4)) { numberPop = 1.1 }
            try? await Task.sleep(nanoseconds: 200_000_000)
            withAnimation(.spring(response: 0.35, dampingFraction: 0.55)) { numberPop = 1 }
            // 4) Wochenkarte, heute bekommt den Haken
            withAnimation(.settle) { restShown = true }
            try? await Task.sleep(nanoseconds: 450_000_000)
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
