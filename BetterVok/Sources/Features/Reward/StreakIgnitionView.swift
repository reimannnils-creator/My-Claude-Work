import SwiftUI

// ============================================================================
// Serie zündet (v7, Ablauf in docs/ANIMATIONEN.md, alles auf einer Uhr):
// 0,00 kalte graue Flamme · 0,45 Funke fliegt im Bogen zum Fuß · 0,80 Farbe frisst sich wellig nach oben, Flamme holt aus, 0,95
// schießt hoch (FlameIgnition) · 1,0 Zählwerk rollt (RollingNumber) · 1,60 Wochenkarte gleitet hoch · 2,00 heutiger Punkt füllt
// sich, Haken dreht ein, Punkt hüpft. Darunter Piks' Satz und die nächste Serien-Truhe.
// Rot ab 5 Tagen am Stück ohne Eis-Tag, Magie an besonderen Zahlen (FlameTone.of). Hat der Winterschlaf gestern gerettet, steht das da.
// ============================================================================

@MainActor struct StreakIgnitionView: View {
    let streak: Int
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var start: Date? = nil         // Uhr des Ablaufs
    @State private var restShown = false
    @State private var line = ""
    @State private var dots: [WeekDot] = []

    private var milestone: ChestRarity? { return Chests.milestone(streak: streak) }
    private var tone: FlameTone { return FlameTone.of(streak: streak, run: store.cleanRun) }
    private static let milestoneDays = [3, 7, 14, 30, 50, 100, 200, 365]

    /// Zahl-Verlauf und Schriftfarbe kommen aus der Flammenfarbe (Vorlage streak-v2-auswahl.svg).
    private var numberGradient: LinearGradient { return tone.numberGradient }
    private var toneInk: Color { return tone.ink }

    var body: some View {
        ZStack {
            Theme.paper.ignoresSafeArea()
            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: start == nil || reduceMotion)) { tl in
                let t = reduceMotion ? 99 : (start.map { tl.date.timeIntervalSince($0) } ?? -1)
                let card = Motion.spring(t - 1.6, response: 0.5, damping: 0.78)
                let reward = Motion.spring(t - 1.75, response: 0.5, damping: 0.78)
                VStack(spacing: 0) {
                    Spacer(minLength: 24)
                    FlameIgnition(t: t, size: 176, tone: tone)
                    number(t: t)
                    Text(streak == 1 ? "Tag in Folge" : "Tage in Folge")
                        .bvFont(26, .black, relativeTo: .title2)
                        .foregroundStyle(t > 1.0 ? toneInk : Theme.hare)
                        .animation(.easeOut(duration: 0.25), value: t > 1.0)
                        .padding(.top, -6)
                    weekCard(t: t)
                        .padding(.top, 22)
                        .opacity(Motion.clamp01(card * 1.4))
                        .offset(y: 18 * (1 - card))
                    if let next = nextReward {
                        rewardRow(day: next.day, rarity: next.rarity, now: next.day == streak)
                            .padding(.top, 14)
                            .opacity(Motion.clamp01(reward * 1.4))
                            .offset(y: 18 * (1 - reward))
                    }
                    Spacer(minLength: 24)
                }
                .padding(.horizontal, 24)
                .frame(maxWidth: 520)
            }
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

    /// Zählwerk: alte Zahl grau, neue Ziffern rollen ab 1,0 s im Flammen-Verlauf ein.
    private func number(t: Double) -> some View {
        RollingNumber(from: max(0, streak - 1), to: streak, t: t - 1.0, size: 150, oldColor: Theme.swan, newStyle: numberGradient)
            .lineLimit(1).minimumScaleFactor(0.5)
            .frame(height: 162)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(streak) \(streak == 1 ? "Tag" : "Tage") in Folge")
    }

    /// Wochenkarte (Rand 2 pt, Radius 16): Tage Mo bis So, gelernte Tage in Flammenfarbe mit Haken,
    /// Winterschlaf-Tage blau, darunter Piks' Satz.
    private func weekCard(t: Double) -> some View {
        VStack(spacing: 14) {
            HStack(spacing: 0) {
                ForEach(dots) { d in
                    let fillT = Motion.spring(t - 2.0, response: 0.36, damping: 0.55)
                    let checkT = Motion.spring(t - 2.14, response: 0.34, damping: 0.5)
                    let hop = Motion.arc(Motion.window(t, 2.3, 2.62), 7)
                    let on = d.today ? t >= 2.0 : d.learned
                    VStack(spacing: 8) {
                        Text(d.label).bvFont(15, .black, relativeTo: .footnote)
                            .foregroundStyle(d.today ? toneInk : Theme.hare)
                        ZStack {
                            Circle().fill(d.frozen ? Theme.frost : Theme.swan)
                            if d.today {
                                // heute: Farbe füllt sich von der Mitte, Haken dreht ein, Punkt hüpft
                                Circle().fill(toneInk).scaleEffect(max(0.001, fillT))
                                ArtIcon(.raw("gl-check"), size: 16, tint: .white)
                                    .scaleEffect(max(0.001, checkT))
                                    .rotationEffect(.degrees(-35 * (1 - checkT)))
                            } else if on {
                                Circle().fill(toneInk)
                                ArtIcon(.raw("gl-check"), size: 16, tint: .white)
                            } else if d.frozen { ArtIcon.il("freeze", 20) }
                        }
                        .frame(width: 30, height: 30)
                        .offset(y: d.today ? -hop : 0)
                    }
                    .frame(maxWidth: .infinity)
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("\(d.label): \(on ? "gelernt" : (d.frozen ? "vom Winterschlaf gerettet" : (d.future ? "kommt noch" : "nicht gelernt")))")
                }
            }
            Rectangle().fill(Theme.swan).frame(height: 2)
            HStack(alignment: .center, spacing: 10) {
                MascotView(kind: .piks, mood: t > 1.1 ? .happy : .idle, width: 44)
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
        if reduceMotion {
            restShown = true
            return
        }
        start = Date()
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 950_000_000)
            services.feedback.play(.streak)          // genau beim Hochschießen
            try? await Task.sleep(nanoseconds: 650_000_000)
            withAnimation(.easeOut(duration: 0.3)) { restShown = true }
            try? await Task.sleep(nanoseconds: 400_000_000)
            services.feedback.play(.tap)             // heutiger Punkt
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
