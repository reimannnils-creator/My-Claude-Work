import SwiftUI

// ============================================================================
// Abschluss der Lektion (lesson.js finish): Ergebnis-Karten, Abzeichen, Serie, danach die Belohnungs-Folge
// (Serie zündet, Liga). Fortschritt im Pfad wird gesichert, falls die Sitzung ihn nicht schon gesetzt hat.
// ============================================================================

@MainActor struct LessonFinishView: View {
    let launch: LessonLaunch
    let result: LessonResult

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var shown = false
    @State private var pop = false
    @State private var confetti = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var sharePayload: SharePayload? = nil
    @State private var swoosh = false
    @State private var questGrow = false
    /// Knöpfe erst nach der Einfall-Animation bedienbar (Einzelbild 40: erst gedimmt, dann volle Deckkraft).
    @State private var buttonsReady = false
    /// „Lektion fertig“-Bild vor den Ergebnis-Karten (Referenz 7688).
    @State private var splash = false

    private var accuracy: Int {
        return result.total > 0 ? Int((Double(result.correct) / Double(result.total) * 100).rounded()) : 0
    }

    /// Überschrift im gewählten Ton: kurz, wie ein Mensch, nie dasselbe Wort für gut und schlecht.
    private var headline: String {
        if launch.mode == .focus { return "Sprint geschafft" }
        let tone = store.profile.tone
        if result.perfect {
            switch tone {
            case "sachlich": return "Fehlerfrei."
            case "witzig": return "Stachelig gut. Kein einziger Fehler."
            case "ermutigend": return "Fehlerfrei! Das war richtig stark."
            default: return "Fehlerfrei. Läuft bei dir."
            }
        }
        if accuracy >= 80 {
            switch tone {
            case "sachlich": return "Gut gelöst."
            case "witzig": return "Fast ohne Stacheln im Fuß."
            case "ermutigend": return "Starke Runde! Du wirst jeden Tag besser."
            default: return "Starke Runde."
            }
        }
        switch tone {
        case "sachlich": return "Geschafft. Fehler stehen unter Üben."
        case "witzig": return "Geschafft. Die Fehlerwörter bekommen Stachelbesuch."
        case "ermutigend": return "Geschafft! Aus Fehlern wird Wissen."
        default: return "Geschafft. Die schweren Wörter üben wir noch."
        }
    }

    /// Titelpaar wie im Vorbild: große Zeile + Satz darunter, die Farbe wechselt zwischen Blau und Gold.
    private var copy: (title: String, sub: String, gold: Bool) {
        if launch.mode == .focus { return ("Sprint geschafft", "", false) }
        let tone = store.profile.tone
        let seed = abs(result.xp &+ result.total &* 7 &+ result.correct &* 3)
        let qs = launch.session.questions
        let speakShare = qs.isEmpty ? 0 : Double(qs.filter { $0.t == .speak }.count) / Double(qs.count)
        var pool: [(String, String)]
        if speakShare >= 0.34 && accuracy >= 70 {
            pool = [("Sprechkanone!", "Du hast laut und deutlich geübt.")]
        } else if result.perfect {
            pool = [("Eins mit Sternchen!", "Keine Fehler? Du bist eine ziemlich große Nummer."),
                    ("Angeben erlaubt!", "0 Fehler? Du hast's wirklich drauf."),
                    ("Fehlerfrei!", "Das war richtig stark.")]
        } else if accuracy >= 80 {
            pool = [("Punktejäger!", "Du hast \(result.xp) XP verdient!"),
                    ("Starke Runde!", "Du wirst jeden Tag besser."),
                    ("Genau so!", "\(result.correct) von \(result.total) richtig.")]
        } else {
            pool = [("Geschafft!", "Aus Fehlern wird Wissen."), ("Drangeblieben!", "Die schweren Wörter üben wir noch.")]
        }
        let pick = pool[seed % pool.count]
        if tone == "sachlich" { return (headline, "", seed % 2 == 0) }
        let sub = (tone == "witzig" || tone == "ermutigend") ? headline : pick.1
        return (pick.0, sub == pick.0 ? "" : sub, seed % 2 == 0)
    }

    private var newBadges: [BadgeDef] {
        return store.allBadges.filter { result.newBadgeIDs.contains($0.id) }
    }

    var body: some View {
        ZStack {
            ScrollView {
                VStack(spacing: 18) {
                    // Piks feiert mit der Fach-Figur (Latein → Prof. Fuchs, Englisch → Otti …)
                    let buddy = CharacterKind.forSubject(store.course(id: launch.courseID ?? "")?.subj ?? "")
                    HStack(alignment: .bottom, spacing: -10) {
                        MascotView(kind: .piks, mood: result.perfect ? .proud : .happy, width: 190)
                            .scaleEffect(pop || reduceMotion ? 1 : 0.7)
                            .opacity(pop || reduceMotion ? 1 : 0)
                        if buddy != .piks {
                            MascotView(kind: buddy, mood: result.perfect ? .cheer : .happy, width: 118)
                                .scaleEffect(pop || reduceMotion ? 1 : 0.5, anchor: .bottom)
                                .opacity(pop || reduceMotion ? 1 : 0)
                                .animation(.spring(response: 0.45, dampingFraction: 0.6).delay(0.25), value: pop)
                        }
                    }
                    .padding(.top, 20)
                    let c = copy
                    Text(c.title)
                        .bvFont(37, .black, relativeTo: .largeTitle).tracking(-0.9)
                        .foregroundStyle(c.gold ? Theme.gold : Theme.blue).multilineTextAlignment(.center)
                        .padding(.horizontal, Space.s)
                        .scaleEffect(pop || reduceMotion ? 1 : 0.8)
                        .opacity(pop || reduceMotion ? 1 : 0)
                        .animation(.spring(response: 0.45, dampingFraction: 0.55).delay(0.2), value: pop)
                    if !c.sub.isEmpty {
                        Text(c.sub).bvFont(21, .bold, relativeTo: .title3).foregroundStyle(Theme.eel).multilineTextAlignment(.center)
                            .padding(.horizontal, Space.m)
                            .opacity(pop || reduceMotion ? 1 : 0)
                            .animation(.easeOut(duration: 0.3).delay(0.5), value: pop)
                    }
                    Text(launch.title).bvFont(16, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)

                    // Statistik-Karten wie im Original: 102 × 86 pt, Kopfband in Farbe, weißes Feld mit Rand, fallen nacheinander ein
                    HStack(spacing: 10) {
                        statCard(title: store.lastLessonCoin != nil ? "XP mit Münze" : (store.lastLessonBoosted ? "XP mit Boost" : "XP insgesamt"),
                                 tint: (store.lastLessonBoosted || store.lastLessonCoin != nil) ? Theme.purpleB : Theme.gold,
                                 ink: (store.lastLessonBoosted || store.lastLessonCoin != nil) ? Theme.purpleB : Theme.gold, order: 0) {
                            HStack(spacing: 5) { AcornView(size: 20); CountUpText(value: result.xp).bvFont(19, .black) }
                        }
                        statCard(title: Self.accuracyLabel(accuracy), tint: Theme.green, ink: Theme.green, order: 1) {
                            Text("\(accuracy) %").bvFont(19, .black)
                        }
                        statCard(title: Self.timeLabel(result.durationSeconds), tint: result.durationSeconds < 240 ? Theme.mint : Theme.blue,
                                 ink: result.durationSeconds < 240 ? Theme.mint : Theme.blue, order: 2) {
                            Text(Fmt.time(seconds: result.durationSeconds)).bvFont(19, .black).monospacedDigit()
                        }
                    }
                    .padding(.top, 8)

                    if result.weakAdded > 0 {
                        NoticeCard(style: .info, text: result.weakAdded == 1 ? "1 Wort kommt zum Üben dazu." : "\(result.weakAdded) Wörter kommen zum Üben dazu.",
                                   detail: "Du findest sie unter Üben → Fehler üben.")
                            .frame(maxWidth: 420)
                    }
                    if launch.mode == .lesson || launch.mode == .test {
                        PilzBelohnung(count: store.lessonPilze(perfect: result.perfect), total: store.pilze,
                                      delay: result.perfect && !reduceMotion && launch.mode != .focus ? 2.3 : 0.7)
                            .frame(maxWidth: 420)
                    }
                    if let c = store.lastLessonCoin, result.xp > 0 {
                        HStack(spacing: Space.xs) {
                            CoinView(coin: c, size: 34)
                            Text("Münze \(c.label) eingesetzt: deine XP zählten \(c.label.replacingOccurrences(of: "×", with: ""))-fach").bvFont(16, .heavy).foregroundStyle(Theme.purple)
                            Spacer()
                        }
                        .padding(Space.s)
                        .frame(maxWidth: 420)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.purpleL))
                        .accessibilityElement(children: .combine)
                    }
                    if store.lastLessonBoosted && result.xp > 0 {
                        HStack(spacing: Space.xs) {
                            ArtIcon.il("boost", 30)
                            Text("Lichtstrahl: deine XP zählten ×1,5").bvFont(16, .heavy).foregroundStyle(Theme.goldInk)
                            Spacer()
                        }
                        .padding(Space.s)
                        .frame(maxWidth: 420)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.goldL))
                        .accessibilityElement(children: .combine)
                    }
                    if result.streakUp {
                        HStack(spacing: 10) {
                            FlameView(size: 48, lit: true, sparks: false, glow: false)
                            Text("Deine Serie wächst auf \(store.streak) \(store.streak == 1 ? "Tag" : "Tage").")
                                .bvFont(17, .heavy).foregroundStyle(Theme.orangeInk)
                        }
                        .padding(12)
                        .frame(maxWidth: 420, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.orangeL))
                    }
                    ForEach(newBadges) { b in
                        HStack(spacing: 10) {
                            ArtIcon.il(ArtNames.safeIL(b.icon), 36)
                            VStack(alignment: .leading, spacing: 1) {
                                Text("Neues Abzeichen").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.goldInk)
                                Text(b.name).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                            }
                            Spacer()
                        }
                        .padding(12)
                        .frame(maxWidth: 420)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.goldL))
                    }
                    questBlock
                    Spacer(minLength: 90)
                }
                .padding(.horizontal, 20)
                .frame(maxWidth: .infinity)
            }
            ConfettiView(trigger: confetti, count: result.perfect ? 110 : 64)
            if swoosh {
                PerfectSwooshView()
                    .transition(.opacity)
                    .zIndex(20)
            }
            if splash {
                LessonDoneSplash()
                    .transition(.opacity)
                    .zIndex(30)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            HStack(spacing: 16) {
                ChunkyButton(tone: .white, wide: true, action: { sharePayload = makePayload() }, label: { Text("Teilen") })
                ChunkyButton(tone: .blue, wide: true, action: { proceed() }, label: { Text("XP abholen") })
            }
            .opacity(buttonsReady || reduceMotion ? 1 : 0.35)
            .allowsHitTesting(buttonsReady || reduceMotion)
            .animation(.easeOut(duration: 0.35), value: buttonsReady)
            .padding(.horizontal, 24).padding(.top, 16).padding(.bottom, 12)
            .frame(maxWidth: 824).frame(maxWidth: .infinity)
            .background(
                VStack(spacing: 0) {
                    Rectangle().fill(Theme.swan).frame(height: 2)
                    Theme.paper
                }
                .ignoresSafeArea(edges: .bottom)
            )
            .opacity(splash ? 0 : 1)
        }
        .sheet(item: $sharePayload) { p in ShareCardSheet(payload: p) }
        .onAppear {
            guard !shown else { return }
            shown = true
            // Erst das Jubelbild (Referenz 7688), danach fallen die Ergebnis-Karten ein. Fehlerfrei hat sein eigenes Band, Sprint und
            // „Bewegung reduzieren“ überspringen das Bild.
            if !result.perfect && !reduceMotion && launch.mode != .focus {
                splash = true
                services.feedback.play(.win)
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 1_900_000_000)
                    withAnimation(.easeOut(duration: 0.3)) { splash = false }
                    begin(silent: true)
                }
            } else {
                begin(silent: false)
            }
        }
    }

    /// Start der Ergebnis-Folge (Ton, Konfetti, Karten).
    private func begin(silent: Bool) {
        if !silent { services.feedback.play(result.perfect ? .levelUp : .win) }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: result.perfect && !reduceMotion && launch.mode != .focus ? 3_200_000_000 : 1_300_000_000)
            buttonsReady = true
        }
        if result.perfect && !reduceMotion && launch.mode != .focus {
            // Fehlerfrei: erst das Band mit Piks quer durchs Bild, dann der Abschluss
            swoosh = true
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 1_900_000_000)
                withAnimation(.easeOut(duration: 0.35)) { swoosh = false }
                confetti += 1
                withAnimation(.settle) { pop = true }
            }
            return
        }
        confetti += 1
        withAnimation(.settle) { pop = true }
        // Fehlerfrei bekommt eine zweite Welle: große Momente dürfen groß sein.
        if result.perfect && !reduceMotion {
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 750_000_000)
                confetti += 1
            }
        }
    }

    /// Statistik-Karte (gemessen 102 × 86 pt): Kopfband in Farbe mit weißem Etikett, darin weißes Feld mit Farbrand und Wert.
    /// Fällt nacheinander mit Überschwingen ein (1,15 → 1,0), danach ein heller Lichthof.
    /// Stufen wie im Vorbild: je besser, desto stärker das Wort.
    static func accuracyLabel(_ percent: Int) -> String {
        if percent >= 100 { return "Perfekt" }
        if percent >= 90 { return "Genial" }
        if percent >= 75 { return "Solide" }
        return "Weiter üben"
    }

    static func timeLabel(_ seconds: Int) -> String {
        if seconds < 150 { return "Zügig" }
        if seconds < 240 { return "Flink" }
        return "Gründlich"
    }

    private func statCard<C: View>(title: String, tint: Color, ink: Color, order: Int, @ViewBuilder _ value: () -> C) -> some View {
        VStack(spacing: 0) {
            Text(title.uppercased()).bvFont(11, .black, relativeTo: .caption2).foregroundStyle(.white).tracking(0.6)
                .lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity).frame(height: 22)
            value()
                .foregroundStyle(ink)
                .frame(maxWidth: .infinity, minHeight: 56)
                .background(
                    RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.snow)
                        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(tint, lineWidth: 2))
                )
        }
        .padding(.horizontal, 2.5).padding(.bottom, 2.5)
        .frame(width: 102)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(tint))
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(tint.opacity(0.14)).padding(-7)
                        .opacity(pop || reduceMotion ? 1 : 0)
                        .animation(.easeOut(duration: 0.4).delay(0.75 + Double(order) * 0.35), value: pop))
        .scaleEffect(pop || reduceMotion ? 1 : 1.18)
        .offset(y: pop || reduceMotion ? 0 : -16)
        .opacity(pop || reduceMotion ? 1 : 0)
        .animation(.spring(response: 0.45, dampingFraction: 0.6).delay(0.45 + Double(order) * 0.35), value: pop)
        .accessibilityElement(children: .combine)
    }

    private func makePayload() -> SharePayload {
        return SharePayload(title: result.perfect ? "Fehlerfrei!" : "Lektion geschafft!",
                            subtitle: launch.title,
                            stats: [("XP", Fmt.n(result.xp)), ("Richtig", "\(result.correct) von \(result.total)"), ("Serie", "\(store.streak) \(store.streak == 1 ? "Tag" : "Tage")")],
                            streak: store.streak, name: store.profile.displayName)
    }

    private func proceed() {
        var covers: [Cover] = []
        // Der Serien-Bildschirm zeigt bei einem Meilenstein selbst die Truhe (die XP sind in LessonSession.finish schon vergeben).
        // Früher kam sie hier ein zweites Mal: doppelte Truhe und doppelte XP.
        // Gute Runde (≥ 90 %, mindestens 8 Aufgaben): Erfolgsquote-Bild wie Referenz 7646, vor der Serie
        if (launch.mode == .lesson || launch.mode == .test) && accuracy >= 90 && result.total >= 8 { covers.append(.accuracy(accuracy, result.total)) }
        if result.streakUp { covers.append(.streak(store.streak)) }
        if let lr = store.leagueResult { covers.append(.leaguePromotion(lr)) }
        if covers.isEmpty { router.dismissCover() } else { router.presentSequence(covers) }
    }

    /// Fortschritt der Aufgaben (Tag, Woche, Monat) durch diese Lektion.
    /// Aufgaben nach der Lektion wie Referenz 7380: pinke Überschrift, Missions-Leisten (24 pt) füllen sich vom alten
    /// auf den neuen Stand, Truhe am Leistenende; gerade geschaffte Aufgabe liegt auf der gelben Glanzkarte.
    @ViewBuilder private var questBlock: some View {
        let deltas = launch.session.questDeltas
        if !deltas.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                Text(deltas.contains(where: { $0.fresh }) ? "Aufgabe geschafft!" : "Fortschritt bei deinen Aufgaben")
                    .bvFont(24, .black, relativeTo: .title2).foregroundStyle(Theme.pink)
                    .frame(maxWidth: .infinity)
                ForEach(deltas) { d in
                    let shown = questGrow || reduceMotion ? d.val : d.valBefore
                    let shine = d.fresh
                    VStack(alignment: .leading, spacing: 8) {
                        Text(d.title).bvFont(19, .black).foregroundStyle(shine ? Theme.goldInk : Theme.eel)
                            .fixedSize(horizontal: false, vertical: true)
                        MissionBar(value: Double(min(shown, d.goal)) / Double(max(1, d.goal)), label: "\(min(shown, d.goal)) / \(d.goal)") {
                            ChestView(rarity: Chests.scopeRarity(d.scope), mode: shine ? .ready : .closed, width: 50)
                                .frame(width: 54, height: 48)
                        }
                        .animation(.easeOut(duration: 0.7), value: questGrow)
                        if shine {
                            Text(d.claimed ? "Geschafft" : "Die Truhe holst du unter Aufgaben ab.")
                                .bvFont(14, .black, relativeTo: .caption).foregroundStyle(Theme.goldInk)
                        }
                    }
                    .padding(.horizontal, shine ? 16 : 0).padding(.vertical, shine ? 14 : 4)
                    .background { if shine { GoldShimmerCard() } }
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("\(d.title): \(min(d.val, d.goal)) von \(d.goal)\(shine ? ", geschafft" : "")")
                }
            }
            .frame(maxWidth: 560)
            .padding(.top, 10)
            .onAppear {
                if reduceMotion { questGrow = true; return }
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 1_700_000_000)
                    questGrow = true
                }
            }
        }
    }
}

// MARK: - Keine Herzen mehr

@MainActor struct LessonFailedView: View {
    let launch: LessonLaunch
    @ObservedObject var session: LessonSession
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        VStack(spacing: 16) {
            Spacer()
            MascotView(kind: .piks, mood: .sad, width: 200)
            Text("Keine Herzen mehr").bvDisplay(30, relativeTo: .largeTitle).foregroundStyle(Theme.redInk)
            Text("Das passiert jedem. Hol dir mit ein paar Fehler-Wörtern ein Herz zurück, oder lern später weiter. Alle zehn Minuten kommt von allein eins.")
                .bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center).frame(maxWidth: 440)
            Spacer()
            VStack(spacing: 8) {
                if !store.weakCards().isEmpty {
                    ChunkyButton(tone: .red, wide: true, action: {
                        let cards = Array(store.weakCards().prefix(8))
                        let s = store.makeLesson(cards: cards, mode: .refill)
                        session.quit()
                        router.present(.lesson(LessonLaunch(session: s, title: "Herz zurückholen", mode: .refill)))
                    }, label: { Text("Fehler üben, Herz zurückholen") })
                }
                ChunkyButton(tone: .white, wide: true, action: {
                    session.quit()
                    router.dismissCover()
                }, label: { Text("Später weiter") })
            }
            .frame(maxWidth: 440)
            .padding(.bottom, 12)
        }
        .padding(.horizontal, 20)
        .frame(maxWidth: .infinity)
    }
}
