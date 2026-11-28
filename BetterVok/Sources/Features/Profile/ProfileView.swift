import SwiftUI

// ============================================================================
// Tab „Profil“: Name und Stufe, Kacheln, Woche, Kurse, Abzeichen, Links zu Statistik, Teilen, Einstellungen.
// ============================================================================

@MainActor struct ProfileView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        let lv = store.level
        let s = store.streak
        let badges = store.allBadges
        let got = badges.filter { $0.earned }.count
        return ScrollView {
            VStack(spacing: 18) {
                head(lv: lv, streak: s)
                tiles(streak: s, got: got, total: badges.count)
                section("Diese Woche") {
                    WeekBarsView(bars: store.weekBars(), goal: store.profile.goal)
                        .padding(14).frame(maxWidth: .infinity).bvCard()
                }
                coursesSection
                section("Abzeichen") {
                    VStack(spacing: 10) {
                        ForEach(Array(badges.prefix(4))) { b in BadgeRow(badge: b) }
                        Button { router.push(.badges) } label: {
                            Text("Alle \(badges.count) Abzeichen ansehen").bvFont(16, .heavy).foregroundStyle(Theme.blueInk).frame(maxWidth: .infinity, minHeight: 48)
                        }
                        .buttonStyle(PressableStyle(scale: 0.98))
                    }
                }
                SettingsGroup {
                    NavRow(icon: "calendar", title: "Statistik", detail: "Zahlen zu deinem Lernen") { router.push(.statistics) }
                    NavRow(icon: "flame", title: "Serie teilen", detail: "Karte als Bild speichern oder senden") { router.present(.share) }
                    NavRow(icon: "book", title: "Kurse exportieren und importieren") { router.push(.dataTools) }
                }
            }
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
            .bvColumn(Theme.column)
        }
    }

    // MARK: Kopf

    private func head(lv: (n: Int, into: Int), streak: Int) -> some View {
        ZStack(alignment: .topTrailing) {
            VStack(spacing: 6) {
                MascotView(kind: store.profile.companion, mood: streak > 0 ? .happy : .idle, width: 170)
                Text(store.profile.displayName).bvDisplay(30, relativeTo: .largeTitle).foregroundStyle(Theme.ink)
                VStack(spacing: 6) {
                    Text("Stufe \(lv.n) · \(lv.into) von 100 XP").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                    BVProgressBar(value: Double(lv.into) / 100, tint: Theme.gold, height: 12)
                        .frame(maxWidth: 260)
                }
                .accessibilityElement(children: .combine)
            }
            .frame(maxWidth: .infinity)
            IconButton(icon: "gear", label: "Einstellungen", tint: Theme.wolf, size: 26) { router.push(.settings) }
        }
    }

    // MARK: Kacheln

    private func tiles(streak: Int, got: Int, total: Int) -> some View {
        let cols = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
        let tierName = store.tiers.indices.contains(store.leagueTier) ? store.tiers[store.leagueTier].name : ""
        return LazyVGrid(columns: cols, spacing: 12) {
            tile(icon: AnyView(ArtIcon.il("flame", 36)), value: "\(streak)", label: streak == 1 ? "Tag Serie" : "Tage Serie") { router.sheet = .stat("fire") }
            tile(icon: AnyView(ArtIcon.il("acorn", 36)), value: Fmt.n(store.xp), label: "XP gesamt") { router.sheet = .stat("xp") }
            tile(icon: AnyView(ArtIcon.tier(store.leagueTier, 36)), value: tierName, label: "Liga (simuliert)") { router.tab = .league }
            tile(icon: AnyView(ArtIcon.il("star", 36)), value: "\(got)/\(total)", label: "Abzeichen") { router.push(.badges) }
        }
    }

    private func tile(icon: AnyView, value: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                icon
                VStack(alignment: .leading, spacing: 0) {
                    Text(value).bvFont(21, .heavy).foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.6)
                    Text(label).bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).lineLimit(1).minimumScaleFactor(0.8)
                }
                Spacer(minLength: 0)
            }
            .padding(12)
            .frame(maxWidth: .infinity, minHeight: 64, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
            .liftSmall()
        }
        .buttonStyle(PressableStyle(scale: 0.97))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(value) \(label)")
    }

    // MARK: Kurse

    private var coursesSection: some View {
        section("Meine Kurse") {
            VStack(spacing: 10) {
                if store.courses.isEmpty {
                    Text("Noch kein Kurs.").bvFont(16, .bold).foregroundStyle(Theme.wolf).frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    VStack(spacing: 0) {
                        ForEach(store.courses) { c in
                            Button { router.push(.courseEditor(c.id)) } label: {
                                CourseRowLabel(course: c, current: c.id == store.currentCourseID)
                                    .padding(.horizontal, 12).padding(.vertical, 8).frame(minHeight: 60)
                                    .contentShape(Rectangle())
                            }
                            .buttonStyle(PressableStyle(scale: 0.99))
                            .accessibilityHint("Kurs bearbeiten")
                            if c.id != store.courses.last?.id { SoftDivider() }
                        }
                    }
                    .bvCard()
                }
                HStack(spacing: 10) {
                    ChunkyButton(tone: .blue, small: true, wide: true, action: { router.sheet = .createChoice }) { Text("Neuer Kurs") }
                    if !store.courses.isEmpty {
                        ChunkyButton(tone: .white, small: true, wide: true, action: { router.push(.courses) }) { Text("Verwalten") }
                    }
                }
            }
        }
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(text: title).padding(.leading, 4)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
