import SwiftUI

// ============================================================================
// Rahmen der Hauptansicht: Kopfzeile (Kurs, Serie, XP, Herzen), Tab-Leiste, Offline-Banner, Kurs- und Statistik-Sheets.
// ============================================================================

@MainActor struct TopBar: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    /// Schwebend über der Lernwelt (durchsichtig, ohne eigene Fläche).
    var floating = false

    var body: some View {
        HStack(spacing: 10) {
            leading
            Spacer(minLength: 4)
            HStack(spacing: 2) {
                statButton("fire", icon: "flame", value: store.streak, off: store.streak == 0, color: Theme.orangeInk, label: "Serie: \(store.streak) Tage")
                Button {
                    router.push(.shop)
                } label: {
                    StatBadge(icon: "mushroom", value: Fmt.n(store.pilze), color: Theme.redInk, gray: false)
                }
                .buttonStyle(PressableStyle(scale: 0.94))
                .accessibilityLabel("Pilze: \(store.pilze), Laden öffnen")
                statButton("heart", icon: "heart", value: store.hearts, off: store.hearts == 0, color: Theme.redInk, label: "Herzen: \(store.hearts)")
            }
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 56)
        .frame(maxWidth: Theme.columnWide)
        .frame(maxWidth: .infinity)
        .background(floating ? Color.clear : Theme.paper)
    }

    @ViewBuilder private var leading: some View {
        if router.tab == .learn {
            if let c = store.currentCourse {
                Button {
                    router.sheet = .courseSwitcher
                } label: {
                    HStack(spacing: 6) {
                        Text(SubjectFlag.text(c.subj))
                            .bvFont(14, .heavy)
                            .foregroundStyle(Color.white)
                            .padding(.horizontal, 6)
                            .frame(minWidth: 36, minHeight: 30)
                            .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(CourseTint.of(c.color).cd))
                        ArtIcon.ic("caret", 18, tint: Theme.wolf)
                    }
                    .padding(.leading, 6)
                    .padding(.trailing, 10)
                    .frame(minHeight: 44)
                }
                .buttonStyle(TileButtonStyle(radius: Theme.rS))
                .accessibilityLabel("Kurs wechseln, jetzt: \(c.title)")
            } else {
                HStack(spacing: 0) {
                    Text("better").foregroundStyle(Theme.ink)
                    Text("/").foregroundStyle(Theme.green)
                    Text("vok").foregroundStyle(Theme.ink)
                }
                .bvDisplay(24)
                .accessibilityLabel("better vok")
            }
        } else {
            Text(router.tab.title)
                .bvFont(22, .heavy, relativeTo: .title2)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.isHeader)
        }
    }

    private func statButton(_ key: String, icon: String, value: Int, off: Bool, color: Color, label: String) -> some View {
        Button {
            router.sheet = .stat(key)
        } label: {
            StatBadge(icon: icon, value: Fmt.n(value), color: color, gray: off)
        }
        .buttonStyle(PressableStyle(scale: 0.94))
        .accessibilityLabel(label)
    }
}

// MARK: - Tab-Leiste

@MainActor struct TabBar: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var services: AppServices

    var body: some View {
        HStack(spacing: 2) {
            ForEach(MainTab.allCases) { t in
                tabButton(t)
            }
        }
        .padding(.horizontal, 8)
        .frame(height: Theme.tabHeight)
        .frame(maxWidth: Theme.columnWide)
        .frame(maxWidth: .infinity)
        .background(
            VStack(spacing: 0) {
                Rectangle().fill(Theme.swan).frame(height: 2)
                Theme.snow
            }
            .ignoresSafeArea(edges: .bottom)
        )
    }

    private func tabButton(_ t: MainTab) -> some View {
        let selected = router.tab == t
        let hasDot = (t == .quests && store.claimable > 0) || (t == .league && store.leagueResult != nil)
        return Button {
            if router.tab != t {
                services.feedback.play(.tap)
                router.tab = t
            }
        } label: {
            VStack(spacing: 3) {
                if t == .league {
                    ArtIcon.tier(store.leagueTier, 30)
                } else {
                    ArtIcon.il(t.icon, 30)
                }
                Text(t.title)
                    .bvFont(12, .heavy, relativeTo: .caption)
                    .foregroundStyle(selected ? Theme.blueInk : Theme.wolf)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            .frame(maxWidth: 80)
            .frame(maxWidth: .infinity)
            .frame(height: 60)
            .background(
                RoundedRectangle(cornerRadius: Theme.rM, style: .continuous)
                    .fill(selected ? Theme.blueL : Color.clear)
                    .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous)
                        .strokeBorder(selected ? Theme.blueB : Color.clear, lineWidth: Theme.border))
            )
            .overlay(alignment: .topTrailing) {
                if hasDot {
                    Circle().fill(Theme.heart).frame(width: 12, height: 12)
                        .overlay(Circle().strokeBorder(Theme.snow, lineWidth: 2))
                        .padding(.top, 3)
                        .padding(.trailing, 14)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.94))
        .accessibilityLabel(t.title + (hasDot ? ", Neuigkeit" : ""))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

// MARK: - Offline-Banner (ehrlich: Netz oder KI fehlt)

@MainActor struct OfflineBanner: View {
    @EnvironmentObject private var net: NetworkMonitor
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        if !net.online {
            banner(text: "Du bist offline.",
                   detail: "Lernen, Spiele und Wiederholen gehen weiter. KI-Hilfen nutzen einfache Regeln, bis du wieder Netz hast.",
                   action: nil)
        } else if !services.ai.isAIAvailable {
            banner(text: "Keine KI verbunden.",
                   detail: "Hinweise und Erklärungen laufen mit einfachen Regeln. Wähle in den Einstellungen ein KI-Modell.",
                   action: { router.push(.aiCenter) })
        }
    }

    private func banner(text: String, detail: String, action: (() -> Void)?) -> some View {
        let content = HStack(alignment: .top, spacing: 10) {
            ArtIcon.ic("info", 20, tint: Theme.goldInk)
            VStack(alignment: .leading, spacing: 2) {
                Text(text).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.goldInk)
                Text(detail).bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.goldInk.opacity(0.9))
            }
            Spacer(minLength: 0)
            if action != nil {
                ArtIcon.ic("caret", 16, tint: Theme.goldInk)
                    .rotationEffect(.degrees(-90))
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .background(Theme.goldL)
        .accessibilityElement(children: .combine)

        return Group {
            if let a = action {
                Button(action: a) { content }.buttonStyle(.plain)
            } else {
                content
            }
        }
    }
}

// MARK: - Kurs wechseln (Sheet)

@MainActor struct CourseSwitcherSheet: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SheetHeader(title: "Deine Kurse")
                if store.courses.isEmpty {
                    Text("Du hast noch keinen Kurs. Lade Fotos oder Text hoch, Piks baut daraus deine Lektionen.")
                        .bvFont(16, .bold).foregroundStyle(Theme.wolf)
                }
                ForEach(store.courses) { c in
                    courseRow(c)
                }
                ChunkyButton(wide: true, action: {
                    dismiss()
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { router.present(.upload(firstCourse: false)) }
                }, label: { Text("Neuen Kurs erstellen") })
                ChunkyButton(tone: .white, small: true, wide: true, action: {
                    dismiss()
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { router.push(.courses) }
                }, label: { Text("Kurse verwalten") })
            }
            .padding(20)
        }
        .bvSheetStyle()
    }

    private func courseRow(_ c: Course) -> some View {
        let tint = CourseTint.of(c.color)
        let current = c.id == store.currentCourseID
        return Button {
            store.currentCourseID = c.id
            dismiss()
        } label: {
            HStack(spacing: 12) {
                Text(SubjectFlag.text(c.subj))
                    .bvFont(15, .heavy).foregroundStyle(Color.white)
                    .frame(minWidth: 44, minHeight: 36)
                    .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(tint.cd))
                VStack(alignment: .leading, spacing: 2) {
                    Text(c.title).bvFont(17, .heavy).foregroundStyle(Theme.ink).multilineTextAlignment(.leading)
                    Text("\(Fmt.plural(c.units.count, "Einheit", "Einheiten")) · \(Fmt.plural(store.wordCount(c), "Karte", "Karten"))")
                        .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer(minLength: 4)
                if current { ArtIcon.ic("check", 22, tint: Theme.green) }
            }
            .padding(12)
            .frame(minHeight: 60)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(current ? tint.cl : Theme.polar))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityLabel("\(c.title)\(current ? ", aktuell" : "")")
    }
}

// MARK: - Serie / XP / Herzen (Sheet)

@MainActor struct StatSheet: View {
    let kind: String
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var services: AppServices
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                SheetHeader(title: title)
                switch kind {
                case "fire": fire
                case "xp": xp
                default: hearts
                }
            }
            .padding(20)
        }
        .bvSheetStyle([.medium, .large])
    }

    private var title: String {
        switch kind {
        case "fire": return "Serie"
        case "xp": return "Eicheln"
        default: return "Herzen"
        }
    }

    private var fireLine: String {
        switch store.streakMood {
        case .none: return "Noch keine Serie. Eine Lektion heute, und die Flamme brennt."
        case .safe: return "Heute hast du schon gelernt. Die Serie läuft weiter."
        case .atRisk: return store.freezes > 0 ? "Heute noch nicht gelernt. Der Winterschlaf schützt dich, falls es heute nichts mehr wird."
                                               : "Heute noch nicht gelernt. Eine Lektion hält die Serie am Leben."
        case .sleeping: return "Gestern ist ausgefallen. Der Winterschlaf fängt das auf, sobald du heute lernst."
        case .lost(let n): return "Die Serie von \(n) Tagen ist gerissen. Eine Lektion, und du fängst neu an."
        }
    }

    private var fire: some View {
        VStack(spacing: Space.s) {
            FlameView(size: 120, lit: store.streak > 0)
            Text(store.streak == 1 ? "1 Tag in Folge" : "\(store.streak) Tage in Folge")
                .bvDisplay(28).foregroundStyle(Theme.orangeInk)
            weekRow
            Text(fireLine).bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
            if store.maxStreak > 0 {
                Text("Längste Serie: \(store.maxStreak) \(store.maxStreak == 1 ? "Tag" : "Tage")")
                    .bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.goldInk)
            }
            winterschlaf
        }
    }

    private var weekRow: some View {
        HStack(spacing: Space.xs) {
            ForEach(store.weekRow()) { d in
                VStack(spacing: Space.xxs) {
                    Text(d.label).bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(d.today ? Theme.orangeInk : Theme.wolf)
                    ZStack {
                        Circle().fill(d.learned ? Theme.flame : (d.frozen ? Theme.blueB : Theme.polar)).frame(width: 30, height: 30)
                        if d.learned { ArtIcon.ic("check", 16, tint: .white) }
                        else if d.frozen { ArtIcon.ic("clock", 16, tint: .white) }
                    }
                    .overlay(Circle().strokeBorder(d.today ? Theme.flame : Color.clear, lineWidth: 2.5).frame(width: 36, height: 36))
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel("\(d.label): \(d.learned ? "gelernt" : (d.frozen ? "vom Winterschlaf gerettet" : (d.future ? "kommt noch" : "nicht gelernt")))")
            }
        }
    }

    /// Winterschlaf: Vorrat, Pilze, Kauf. Die Zahlen stehen offen da.
    private var winterschlaf: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            HStack(spacing: Space.xs) {
                MascotView(kind: .piks, mood: store.freezes > 0 ? .sleep : .idle, width: 56)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Winterschlaf").bvFont(17, .heavy).foregroundStyle(Theme.blueInk)
                    Text(store.freezes > 0 ? "\(store.freezes) von \(AppStore.maxFreezes) bereit. Er fängt einen verpassten Tag auf."
                                           : "Fängt einen verpassten Tag auf. Kostet \(AppStore.freezeCost) Pilze.")
                        .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer(minLength: 0)
            }
            HStack(spacing: Space.xs) {
                ArtIcon.il("mushroom", 24)
                Text("\(store.pilze) \(store.pilze == 1 ? "Pilz" : "Pilze")").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                if store.freezes < AppStore.maxFreezes {
                    ChunkyButton(tone: .blue, small: true, action: { if store.buyFreeze() { services.feedback.play(.win) } else { services.feedback.play(.wrong) } },
                                 label: { Text("Holen") })
                        .disabled(!store.canBuyFreeze)
                }
            }
            Text("Pilze gibt es für Lektionen (fehlerfrei doppelt) und aus Truhen.").bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
        }
        .padding(Space.m)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.blueL))
    }

    private var xp: some View {
        let lv = store.level
        return VStack(spacing: 12) {
            AcornView(size: 72)
            Text("\(Fmt.n(store.xp)) XP").bvDisplay(28).foregroundStyle(Theme.goldInk)
            Text("Stufe \(lv.n)").bvFont(18, .heavy).foregroundStyle(Theme.ink)
            BVProgressBar(value: Double(lv.into) / 100.0, tint: Theme.gold, height: 14)
            Text("Noch \(max(0, 100 - lv.into)) XP bis Stufe \(lv.n + 1)")
                .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
            Text("Heute: \(store.xpToday) XP · Tagesziel \(store.profile.goal) XP")
                .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
        }
    }

    private var hearts: some View {
        VStack(spacing: 12) {
            HStack(spacing: 8) {
                ForEach(0..<5, id: \.self) { i in
                    ArtIcon.il("heart", 38).saturation(i < store.hearts ? 1 : 0).opacity(i < store.hearts ? 1 : 0.35)
                }
            }
            Text("\(store.hearts) von 5").bvDisplay(26).foregroundStyle(Theme.redInk)
            if store.hearts < 5 {
                TimelineView(.periodic(from: Date(), by: 1)) { _ in
                    Text(store.heartRefillSeconds > 0 ? "Nächstes Herz in \(Fmt.time(seconds: store.heartRefillSeconds))" : "Das nächste Herz ist gleich da.")
                        .bvFont(16, .heavy).foregroundStyle(Theme.wolf)
                }
            }
            Text("Ein falscher Treffer kostet ein Herz. Alle zehn Minuten kommt eins zurück.")
                .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
            if store.hearts < 5 && !store.weakCards().isEmpty {
                ChunkyButton(tone: .red, wide: true, action: {
                    let cards = Array(store.weakCards().prefix(8))
                    let session = store.makeLesson(cards: cards, mode: .refill)
                    dismiss()
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                        router.present(.lesson(LessonLaunch(session: session, title: "Herz zurückholen", mode: .refill)))
                    }
                }, label: { Text("Fehler üben, Herz zurückholen") })
            }
        }
    }
}
