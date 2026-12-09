import SwiftUI

// ============================================================================
// Rahmen der Hauptansicht: Kopfzeile (Kurs, Serie, XP, Herzen), Tab-Leiste, Offline-Banner, Kurs- und Statistik-Sheets.
// ============================================================================

@MainActor struct TopBar: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    /// Schwebend über der Lernwelt (durchsichtig, ohne eigene Fläche).
    var floating = false

    // v6 wie im Original (gemessen): Avatar links, dann die Werte gleichmäßig verteilt (Fach, Serie, Pilze, Herzen),
    // Symbole 26 pt, Zahlen 15 pt ExtraBold in der Farbe des Werts, inaktiv #AFAFAF.
    var body: some View {
        VStack(spacing: 8) {
            bar
            if store.boostActive && router.tab == .learn {
                BoostStrip()
                    .padding(.horizontal, 14)
                    .frame(maxWidth: Theme.columnWide)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .padding(.bottom, store.boostActive && router.tab == .learn ? 8 : 0)
        .background(floating ? Color.clear : Theme.paper)
        .animation(.settle, value: store.boostActive)
    }

    private var bar: some View {
        HStack(spacing: 0) {
            leading
            if router.tab == .learn {
                // Gleiche Lücken zwischen allen Werten, erster Wert links und letzter rechts bündig mit der Spalte (wie das Banner darunter).
                Spacer(minLength: 6)
                courseButton
                Spacer(minLength: 6)
                statButton("fire", icon: FlameTone.of(store).icon, value: store.streak, off: !store.learnedToday,
                           color: FlameTone.of(store).ink, label: "Serie: \(store.streak) Tage")
                Spacer(minLength: 6)
                Button { router.push(.shop) } label: {
                    StatBadge(icon: "mushroom", value: Fmt.n(store.pilze), color: Theme.red, gray: false)
                }
                .buttonStyle(PressableStyle(scale: 0.94))
                .accessibilityLabel("Pilze: \(store.pilze), Laden öffnen")
                Spacer(minLength: 6)
                statButton("heart", icon: "heart", value: store.hearts, off: store.hearts == 0, color: Theme.red,
                           label: store.plan.unlimitedHearts ? "Herzen: unbegrenzt" : "Herzen: \(store.hearts)",
                           text: store.plan.unlimitedHearts ? "∞" : nil)
            } else {
                Spacer(minLength: 4)
                HStack(spacing: 2) {
                    statButton("fire", icon: FlameTone.of(store).icon, value: store.streak, off: !store.learnedToday,
                               color: FlameTone.of(store).ink, label: "Serie: \(store.streak) Tage")
                    Button { router.push(.shop) } label: {
                        StatBadge(icon: "mushroom", value: Fmt.n(store.pilze), color: Theme.red, gray: false)
                    }
                    .buttonStyle(PressableStyle(scale: 0.94))
                    .accessibilityLabel("Pilze: \(store.pilze), Laden öffnen")
                }
            }
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 60)
        .frame(maxWidth: Theme.columnWide)
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder private var leading: some View {
        if router.tab == .learn {
            Button { router.tab = .me } label: {
                ProfileAvatar(size: 44)
            }
            .buttonStyle(PressableStyle(scale: 0.92))
            .accessibilityLabel("Profil öffnen")
        } else {
            Text(router.tab.title)
                .bvFont(22, .heavy, relativeTo: .title2)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.isHeader)
        }
    }

    /// Fach-Wahl: farbige Fach-Kachel (wie die Flagge im Original) + Stufe des Fachs.
    @ViewBuilder private var courseButton: some View {
        if let c = store.currentCourse {
            Button { router.sheet = .courseSwitcher } label: {
                HStack(spacing: 6) {
                    SubjectTile(subject: c.subj, color: c.color, width: 30)
                    Text("\(store.courseLevel(c))").bvFont(15, .black).monospacedDigit().foregroundStyle(Theme.ink)
                }
                .frame(minHeight: 44)
            }
            .buttonStyle(PressableStyle(scale: 0.94))
            .accessibilityLabel("Fach wechseln, jetzt: \(c.title)")
        } else {
            HStack(spacing: 0) {
                Text("better").foregroundStyle(Theme.ink)
                Text("/").foregroundStyle(Theme.green)
                Text("vok").foregroundStyle(Theme.ink)
            }
            .bvDisplay(20)
            .accessibilityLabel("better vok")
        }
    }

    private func statButton(_ key: String, icon: String, value: Int, off: Bool, color: Color, label: String, text: String? = nil) -> some View {
        Button {
            router.sheet = .stat(key)
        } label: {
            StatBadge(icon: icon, value: text ?? Fmt.n(value), color: color, gray: off)
        }
        .buttonStyle(PressableStyle(scale: 0.94))
        .accessibilityLabel(label)
    }
}

/// Fach-Kachel wie die Kurs-Flagge im Original: farbige runde Kachel (Seitenverhältnis 4:3) mit weißem Kürzel.
@MainActor struct SubjectTile: View {
    let subject: String
    let color: String
    var width: CGFloat = 30
    var body: some View {
        let t = CourseTint.of(color)
        Text(SubjectFlag.text(subject))
            .font(BVFonts.font(BVFonts.text(.black), size: width * 0.36, fallback: .black))
            .foregroundStyle(Color.white)
            .lineLimit(1)
            .minimumScaleFactor(0.5)
            .padding(.horizontal, 2)
            .frame(width: width, height: width * 0.76)
            .background(
                ZStack {
                    RoundedRectangle(cornerRadius: width * 0.2, style: .continuous).fill(t.cd).offset(y: 2)
                    RoundedRectangle(cornerRadius: width * 0.2, style: .continuous).fill(t.c)
                }
            )
            .padding(.bottom, 2)
            .accessibilityHidden(true)
    }
}

/// Avatar des Nutzers (gewähltes Tier oder Piks-Gesicht) im Kreis.
@MainActor struct ProfileAvatar: View {
    @EnvironmentObject private var store: AppStore
    var size: CGFloat = 44
    var body: some View {
        ZStack {
            Circle().fill(Theme.polar)
            SVGView(name: "piks-face").padding(size * 0.06)
        }
        .frame(width: size, height: size)
        .overlay(Circle().strokeBorder(Theme.swan, lineWidth: 2))
        .accessibilityHidden(true)
    }
}

// MARK: - Tab-Leiste

@MainActor struct TabBar: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var services: AppServices

    // v6 wie im Original: nur Symbole (34 pt), gewählter Tab in einem 48-pt-Quadrat (Fläche #DDF4FF, Rand 1,5 pt #84D8FF,
    // Radius 12), Linie 2 pt oben, rote Hinweis-Punkte.
    var body: some View {
        HStack(spacing: 0) {
            ForEach(MainTab.allCases) { t in
                tabButton(t)
            }
        }
        .padding(.horizontal, 8)
        .frame(height: 64)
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
                withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) { router.tab = t }
            }
        } label: {
            ZStack {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(Theme.blueL)
                    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Theme.blueB, lineWidth: 1.5))
                    .frame(width: 48, height: 48)
                    .scaleEffect(selected ? 1 : 0.6)
                    .opacity(selected ? 1 : 0)
                Group {
                    if t == .league {
                        ArtIcon.tier(store.leagueTier, 34)
                    } else {
                        ArtIcon.il(t.icon, 34)
                    }
                }
                .scaleEffect(selected ? 1.06 : 1)
            }
            .frame(maxWidth: .infinity)
            .frame(height: 56)
            .overlay(alignment: .topTrailing) {
                if hasDot {
                    Circle().fill(Theme.red).frame(width: 10, height: 10)
                        .offset(x: -18, y: 34)
                        .frame(maxWidth: .infinity, alignment: .center)
                        .offset(x: 18)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.92))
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

// MARK: - Lichtstrahl aktiv (Leiste unter der Kopfleiste)

/// Läuft ein Lichtstrahl (×1,5 XP), zeigt diese lila Leiste Lichtglas, „×1,5 XP“ und die Restzeit (zählt sekundengenau),
/// ein Glanz wandert durch. Der Balken schrumpft mit der Zeit. Tippen öffnet den Laden (verlängern).
@MainActor struct BoostStrip: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { _ in
            let left = max(0, store.boostSecondsLeft)
            let frac = min(1, Double(left) / Double(AppStore.boostCapSeconds))
            if left > 0 {
            Button { router.push(.shop) } label: {
                HStack(spacing: 10) {
                    ArtIcon.il(BoostArt.name(minutes: (left + 59) / 60), 30)
                    Text("×1,5 XP").bvFont(17, .black).foregroundStyle(.white)
                    Spacer(minLength: 6)
                    Text(String(format: "%d:%02d", left / 60, left % 60)).bvFont(17, .black).monospacedDigit().foregroundStyle(.white)
                }
                .padding(.horizontal, 12)
                .frame(height: 44)
                .background(
                    GeometryReader { g in
                        ZStack(alignment: .leading) {
                            RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.boostBottom)
                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                .fill(LinearGradient(colors: [Color(hex: 0xCE82FF), Theme.boostTop], startPoint: .leading, endPoint: .trailing))
                                .frame(width: max(28, g.size.width * CGFloat(frac)))
                                .animation(.linear(duration: 1), value: left)   // nimmt gleichmäßig ab, nicht sekundenweise
                        }
                    }
                )
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .shineSweep(true, period: 5, opacity: 0.35)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color(hex: 0x4A2A8C)).offset(y: 4))
            }
            .buttonStyle(PressableStyle(scale: 0.98))
            .accessibilityLabel("Lichtstrahl aktiv, XP zählen anderthalbfach, noch \(left / 60) Minuten")
            }
        }
    }
}

// MARK: - Kurs wechseln (Sheet)

@MainActor struct CourseSwitcherSheet: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @Environment(\.dismiss) private var dismiss

    // Aufbau wie Referenz 7477: Fach-Kacheln 70 × 54 pt in einer waagerechten Reihe, Name 19 pt darunter,
    // gewählter Kurs mit 3-pt-Rahmen #49C0F8 im Abstand 5 pt; darunter die Stufen-Karte des Kurses.
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                SheetHeader(title: "Deine Kurse")
                if store.courses.isEmpty {
                    Text("Du hast noch keinen Kurs. Lade Fotos oder Text hoch, Piks baut daraus deine Lektionen.")
                        .bvFont(17, .bold).foregroundStyle(Theme.wolf)
                } else {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(alignment: .top, spacing: 26) {
                            ForEach(store.courses) { c in courseTile(c) }
                            addTile
                        }
                        .padding(.horizontal, 4).padding(.vertical, 6)
                    }
                    if let cur = store.courses.first(where: { $0.id == store.currentCourseID }) ?? store.courses.first {
                        levelCard(cur)
                    }
                }
                ChunkyButton(tone: .white, wide: true, action: {
                    dismiss()
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { router.push(.courses) }
                }, label: { Text("Kurse verwalten") })
            }
            .padding(20)
        }
        .bvSheetStyle()
    }

    private func courseTile(_ c: Course) -> some View {
        let current = c.id == store.currentCourseID
        return Button {
            store.currentCourseID = c.id
            dismiss()
        } label: {
            VStack(spacing: 8) {
                SubjectTile(subject: c.subj, color: c.color, width: 70)
                    .padding(5)
                    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(current ? Theme.blueT : Color.clear, lineWidth: 3))
                Text(c.title).bvFont(17, .black).foregroundStyle(current ? Theme.blue : Theme.eel)
                    .lineLimit(2).multilineTextAlignment(.center).frame(width: 96)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.95))
        .accessibilityLabel("\(c.title)\(current ? ", aktuell" : "")")
    }

    private var addTile: some View {
        Button {
            dismiss()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { router.present(.upload(firstCourse: false)) }
        } label: {
            VStack(spacing: 8) {
                ZStack {
                    RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(Theme.swan, style: StrokeStyle(lineWidth: 2.5, dash: [6, 4]))
                    ArtIcon(.raw("gl-plus"), size: 22, tint: Theme.hare)
                }
                .frame(width: 70, height: 54)
                .padding(5)
                Text("Neuer Kurs").bvFont(17, .black).foregroundStyle(Theme.hare).frame(width: 96)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.95))
        .accessibilityLabel("Neuen Kurs erstellen")
    }

    /// Stufen-Karte: Rand 2 pt, Radius 12; Stufe links, Leiste 12 pt grün mit Lichtstreifen, nächste Stufe rechts.
    private func levelCard(_ c: Course) -> some View {
        let done = store.courseLevel(c)
        let total = max(1, c.units.count)
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Text("\(done)").bvFont(19, .black).foregroundStyle(Theme.eel).monospacedDigit()
                BVProgressBar(value: Double(done) / Double(total), tint: Color(hex: 0x93D333), height: 12)
                Text("\(total)").bvFont(19, .black).foregroundStyle(Theme.eel).monospacedDigit()
            }
            Text("\(c.title): \(done) von \(Fmt.plural(total, "Einheit", "Einheiten")) geschafft · \(Fmt.plural(store.wordCount(c), "Karte", "Karten")).")
                .bvFont(17, .medium).foregroundStyle(Theme.wolf)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Theme.swan, lineWidth: 2))
        .accessibilityElement(children: .combine)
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
        case "xp": return "XP"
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
            FlameView(size: 120, lit: store.streak > 0, tone: .of(store))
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
                    Text(store.freezes > 0 ? "\(store.freezes) von \(store.freezeCap) bereit. Er fängt einen verpassten Tag auf."
                                           : "Fängt einen verpassten Tag auf. Kostet \(AppStore.freezeCost) Pilze.")
                        .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer(minLength: 0)
            }
            HStack(spacing: Space.xs) {
                ArtIcon.il("mushroom", 24)
                Text("\(store.pilze) \(store.pilze == 1 ? "Pilz" : "Pilze")").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                if store.freezes < store.freezeCap {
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
            if store.plan.unlimitedHearts {
                unlimitedHearts
            } else {
                limitedHearts
            }
        }
    }

    /// Supervok und Maxvok: Herzen gehen nie aus.
    private var unlimitedHearts: some View {
        VStack(spacing: 12) {
            Text("Unbegrenzt").bvDisplay(26).foregroundStyle(Theme.redInk)
            Text("Mit \(store.plan.title) kosten Fehler keine Herzen. Lerne, so lange du willst.")
                .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
        }
    }

    private var limitedHearts: some View {
        VStack(spacing: 12) {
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
            Button { dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { router.present(.upgrade(.superVok)) } } label: {
                HStack(spacing: 8) {
                    ArtIcon.il("sparkle", 24)
                    Text("Unbegrenzte Herzen mit Supervok").bvFont(15, .black).foregroundStyle(Theme.purpleInk)
                }
                .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(PressableStyle(scale: 0.98))
        }
    }
}
