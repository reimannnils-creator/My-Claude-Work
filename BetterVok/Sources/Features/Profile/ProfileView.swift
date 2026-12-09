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
            VStack(spacing: 34) {
                head(lv: lv, streak: s)
                PlanBanner()
                section("Übersicht") { tiles(streak: s, got: got, total: badges.count) }
                section("Diese Woche") {
                    WeekBarsView(bars: store.weekBars(), goal: store.profile.goal)
                        .padding(14).frame(maxWidth: .infinity).bvCard()
                }
                section("Monatsmedaillen") { MonthMedalsRow() }
                coursesSection
                section("XP-Münzen") { coinsSection }
                section("Lernbegleiter") { cast }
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
                    NavRow(icon: "star", title: "App-Symbol", detail: store.newIconToShow != nil ? "Neues Symbol frei" : "Piks, Supervok, Maxvok und Flammen") { router.push(.appIcons) }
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
        VStack(alignment: .leading, spacing: 14) {
            ZStack(alignment: .topTrailing) {
                RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.blueL)
                    .frame(height: 170)
                    .overlay(alignment: .bottom) {
                        // Figur steht groß auf und wird unten von der Karte angeschnitten (Referenz 7351)
                        // v9: zum Drehen zur Seite ziehen (24 Ansichten); beim Wechsel des Lernbegleiters dreht sich die Figur einmal
                        MascotTurntable(kind: store.profile.companion, mood: streak > 0 ? .happy : .idle, width: 220)
                            .offset(y: 34)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous))
                IconButton(icon: "gear", label: "Einstellungen", tint: Theme.blue, size: 26) { router.push(.settings) }
                    .padding(8)
            }
            VStack(alignment: .leading, spacing: 6) {
                Text(store.profile.displayName).bvFont(28, .black, relativeTo: .largeTitle).foregroundStyle(Theme.eel)
                Text("Stufe \(lv.n) · \(lv.into) von 100 XP").bvFont(17, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                BVProgressBar(value: Double(lv.into) / 100, tint: Theme.gold, height: 12)
                    .frame(maxWidth: 320)
            }
            .accessibilityElement(children: .combine)
            Rectangle().fill(Theme.swan).frame(height: 2)
        }
    }

        // MARK: Kacheln

    private func tiles(streak: Int, got: Int, total: Int) -> some View {
        let cols = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
        let tierName = store.tiers.indices.contains(store.leagueTier) ? store.tiers[store.leagueTier].name : ""
        return LazyVGrid(columns: cols, spacing: 12) {
            tile(icon: AnyView(FlameView(size: 28, lit: streak > 0, sparks: false, tone: .of(streak: streak, run: store.cleanRun))), value: "\(streak)", label: streak == 1 ? "Tag Serie" : "Tage Serie") { router.sheet = .stat("fire") }
            tile(icon: AnyView(ArtIcon.il("xp", 28)), value: Fmt.n(store.xp), label: "XP gesamt") { router.sheet = .stat("xp") }
            tile(icon: AnyView(ArtIcon.tier(store.leagueTier, 28)), value: tierName, label: "Liga (simuliert)") { router.tab = .league }
            tile(icon: AnyView(ArtIcon.il("star", 28)), value: "\(got)/\(total)", label: "Abzeichen") { router.push(.badges) }
            tile(icon: AnyView(ArtIcon.il("book", 28)), value: Fmt.n(store.lessonsDone), label: store.lessonsDone == 1 ? "Lektion" : "Lektionen") { router.push(.statistics) }
            tile(icon: AnyView(ArtIcon.il("mushroom", 28)), value: Fmt.n(store.pilze), label: store.pilze == 1 ? "Pilz · Laden" : "Pilze · Laden") { router.push(.shop) }
        }
    }

    private func tile(icon: AnyView, value: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(alignment: .top, spacing: 10) {
                icon.frame(width: 28, height: 28)
                VStack(alignment: .leading, spacing: 0) {
                    Text(value).bvFont(19, .black).foregroundStyle(Theme.eel).lineLimit(1).minimumScaleFactor(0.6)
                    Text(label).bvFont(15, .bold, relativeTo: .caption).foregroundStyle(Theme.label).lineLimit(1).minimumScaleFactor(0.8)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
        }
        .buttonStyle(TileButtonStyle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(value) \(label)")
    }

        // MARK: Figuren

    /// Alle Tiere mit ihrer Rolle. Tippen macht das Tier zum Lernbegleiter.
    private var cast: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: 18) {
                ForEach(Array(CharacterKind.allCases.enumerated()), id: \.element) { i, k in
                    let on = store.profile.companion == k
                    Button {
                        store.profile.companion = k
                    } label: {
                        VStack(spacing: 8) {
                            ArtIcon.avatar(i, 64)
                                .padding(5)
                                .overlay(Circle().strokeBorder(on ? Theme.blueT : Color.clear, lineWidth: 3))
                            Text(k.title).bvFont(15, .black).foregroundStyle(on ? Theme.blue : Theme.eel).lineLimit(1).minimumScaleFactor(0.7)
                            Text(k.role).bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.label)
                                .multilineTextAlignment(.center).lineLimit(2).frame(height: 34, alignment: .top)
                        }
                        .frame(width: 96)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressableStyle(scale: 0.95))
                    .accessibilityLabel("\(k.title), \(k.animal): \(k.role)\(on ? ", dein Lernbegleiter" : "")")
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .padding(.horizontal, 2)
            .padding(.bottom, 2)
        }
    }

        // MARK: XP-Münzen

    /// Vorrat aller Münzen mit Anzahl und Seltenheit; einsetzen geht vor einer Lektion am Lernweg.
    private var coinsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                ForEach(XPCoin.allCases) { c in
                    VStack(spacing: 4) {
                        CoinView(coin: c, size: 56).opacity(store.coinCount(c) > 0 || store.armedCoin == c ? 1 : 0.35)
                        Text("\(store.coinCount(c))× · \(c.rarityName)").bvFont(13, .black, relativeTo: .caption).foregroundStyle(Theme.label)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
            Text(store.coinTotal == 0 && store.armedCoin == nil
                 ? "Münzen findest du in Truhen. Vor einer Lektion tippst du am Weg auf eine Münze, dann zählen die XP dieser Lektion mehrfach."
                 : "Vor einer Lektion am Weg antippen, dann zählen die XP dieser Lektion mehrfach.")
                .bvFont(15, .medium, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
        }
        .padding(16)
        .bvCard()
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
        VStack(alignment: .leading, spacing: 16) {
            SectionLabel(text: title).padding(.leading, 4)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
