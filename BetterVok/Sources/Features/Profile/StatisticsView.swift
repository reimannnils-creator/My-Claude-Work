import SwiftUI

// ============================================================================
// Statistik: Woche, Zähler, Kurse. Alles echte Zahlen aus dem Lernen, nichts erfunden.
// ============================================================================

@MainActor struct StatisticsView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        PageScaffold(title: "Statistik") {
            levelCard
            SettingsGroup(title: "Diese Woche") { WeekBarsView(bars: store.weekBars(), goal: store.profile.goal) }
            SettingsGroup(title: "Zahlen") {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    tile("book", "Lektionen", Fmt.n(store.lessonsDone))
                    tile("star", "Fehlerfrei", Fmt.n(store.perfectLessons))
                    tile("dice", "Spiele", Fmt.n(store.gamesPlayed))
                    tile("talk", "Nachrichten", Fmt.n(store.messagesSent))
                    tile("camera", "Foto-Kurse", Fmt.n(store.photoCourses))
                    tile("flame", "Längste Serie", "\(store.maxStreak) \(store.maxStreak == 1 ? "Tag" : "Tage")")
                }
            }
            SettingsGroup(title: "Heute") {
                row("XP heute", "\(Fmt.n(store.xpToday)) von \(store.profile.goal)")
                row("Lektionen heute", Fmt.n(store.lessonsToday))
                row("Wörter fällig", Fmt.n(store.dueCount))
                row("Wörter zum Üben", Fmt.n(store.weakCards().count))
            }
            if !store.courses.isEmpty {
                SettingsGroup(title: "Kurse") {
                    ForEach(store.courses) { c in
                        courseLine(c)
                    }
                }
            }
        }
    }

    private var levelCard: some View {
        let lv = store.level
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("Stufe \(lv.n)").bvDisplay(26, relativeTo: .title2).foregroundStyle(Theme.ink)
                Spacer()
                HStack(spacing: 4) { AcornView(size: 22); Text("\(Fmt.n(store.xp)) XP").bvFont(17, .heavy).foregroundStyle(Theme.goldInk) }
            }
            BVProgressBar(value: Double(lv.into) / 100, tint: Theme.gold, height: 14)
            Text("\(lv.into) von 100 XP bis Stufe \(lv.n + 1)").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
        .liftSmall()
        .accessibilityElement(children: .combine)
    }

    private func tile(_ icon: String, _ label: String, _ value: String) -> some View {
        HStack(spacing: 10) {
            ArtIcon.il(icon, 30)
            VStack(alignment: .leading, spacing: 0) {
                Text(value).bvFont(20, .heavy).foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.7)
                Text(label).bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .padding(10)
        .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.polar))
        .accessibilityElement(children: .combine)
    }

    private func row(_ t: String, _ v: String) -> some View {
        HStack {
            Text(t).bvFont(16, .bold).foregroundStyle(Theme.wolf)
            Spacer()
            Text(v).bvFont(16, .heavy).foregroundStyle(Theme.ink)
        }
        .frame(minHeight: 36)
        .accessibilityElement(children: .combine)
    }

    private func courseLine(_ c: Course) -> some View {
        let done = c.units.filter { store.unitDone($0) }.count
        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(c.title).bvFont(16, .heavy).foregroundStyle(Theme.ink).lineLimit(1)
                Spacer()
                Text("\(done) von \(c.units.count) Einheiten").bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
            BVProgressBar(value: c.units.isEmpty ? 0 : Double(done) / Double(c.units.count), tint: CourseTint.of(c.color).c, height: 10)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Wochen-Balken (XP je Tag).
@MainActor struct WeekBarsView: View {
    let bars: [DayBar]
    let goal: Int

    var body: some View {
        let mx = max(goal, bars.map { $0.xp }.max() ?? 0, 1)
        return HStack(alignment: .bottom, spacing: 8) {
            ForEach(bars) { b in
                VStack(spacing: 4) {
                    Text(b.xp > 0 ? "\(b.xp)" : "").bvFont(11, .heavy, relativeTo: .caption2).foregroundStyle(Theme.wolf).frame(height: 14)
                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .fill(b.today ? Theme.green : Theme.greenB.opacity(0.55))
                        .frame(height: max(8, CGFloat(b.xp) / CGFloat(mx) * 84))
                    Text(b.label).bvFont(12, b.today ? .heavy : .bold, relativeTo: .caption).foregroundStyle(b.today ? Theme.greenInk : Theme.wolf)
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(b.label): \(b.xp) XP" + (b.today ? ", heute" : ""))
            }
        }
        .frame(height: 130, alignment: .bottom)
    }
}
