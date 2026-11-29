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
                        MascotView(kind: .piks, mood: result.perfect ? .cheer : .happy, width: 190)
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
                    Text(headline)
                        .bvDisplay(32, relativeTo: .largeTitle).foregroundStyle(Theme.goldInk).multilineTextAlignment(.center)
                        .padding(.horizontal, Space.s)
                    Text(launch.title).bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)

                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 12)], spacing: 12) {
                        statCard(title: "XP", tint: Theme.gold, ink: Theme.goldInk, order: 0) {
                            HStack(spacing: 6) { AcornView(size: 26); CountUpText(value: result.xp).bvDisplay(26) }
                        }
                        statCard(title: "Richtig", tint: Theme.greenB, ink: Theme.greenInk, order: 1) {
                            Text("\(result.correct) von \(result.total)").bvDisplay(24)
                        }
                        statCard(title: accuracy >= 95 ? "Stark" : (accuracy >= 80 ? "Gut" : "Treffer"), tint: Theme.blueT, ink: Theme.blueInk, order: 2) {
                            Text("\(accuracy) %").bvDisplay(26)
                        }
                        statCard(title: "Zeit", tint: Theme.heart, ink: Theme.redInk, order: 3) {
                            Text(Fmt.time(seconds: result.durationSeconds)).bvDisplay(26)
                        }
                    }
                    .frame(maxWidth: 680)

                    if result.weakAdded > 0 {
                        NoticeCard(style: .info, text: result.weakAdded == 1 ? "1 Wort kommt zum Üben dazu." : "\(result.weakAdded) Wörter kommen zum Üben dazu.",
                                   detail: "Du findest sie unter Üben → Fehler üben.")
                            .frame(maxWidth: 420)
                    }
                    if launch.mode == .lesson || launch.mode == .test {
                        HStack(spacing: Space.xs) {
                            ArtIcon.il("mushroom", 30)
                            Text("+\(result.perfect ? 2 : 1) \(result.perfect ? "Pilze" : "Pilz")").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                            Spacer()
                            Text("\(store.pilze) gesamt").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                        }
                        .padding(Space.s)
                        .frame(maxWidth: 420)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
                        .accessibilityElement(children: .combine)
                    }
                    if store.lastLessonBoosted && result.xp > 0 {
                        HStack(spacing: Space.xs) {
                            ArtIcon.il("bolt", 30)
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
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 8) {
                ChunkyButton(wide: true, action: { proceed() }, label: { Text("Weiter") })
                Button("Ergebnis teilen") { sharePayload = makePayload() }
                    .bvFont(16, .heavy).foregroundStyle(Theme.blueInk).frame(minHeight: 44)
            }
            .padding(.horizontal, 20).padding(.top, 10).padding(.bottom, 8)
            .frame(maxWidth: 640).frame(maxWidth: .infinity)
            .background(Theme.paper.shadow(color: Theme.shadowBase.opacity(0.12), radius: 8, x: 0, y: -4).ignoresSafeArea(edges: .bottom))
        }
        .sheet(item: $sharePayload) { p in ShareCardSheet(payload: p) }
        .onAppear {
            if !shown {
                shown = true
                services.feedback.play(result.perfect ? .levelUp : .win)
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
        }
    }

    /// Kachel: farbige Kopfzeile mit Wort, weißes Feld mit Zahl, Unterkante; erscheint nacheinander (je 0,09 s).
    private func statCard<C: View>(title: String, tint: Color, ink: Color, order: Int, @ViewBuilder _ value: () -> C) -> some View {
        VStack(spacing: 0) {
            Text(title.uppercased()).bvFont(13, .black, relativeTo: .caption).foregroundStyle(.white).tracking(0.8)
                .frame(maxWidth: .infinity).padding(.vertical, 7)
            value()
                .foregroundStyle(ink)
                .frame(maxWidth: .infinity, minHeight: 60)
                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.snow))
        }
        .padding(.horizontal, 3).padding(.bottom, 3)
        .background(
            ZStack {
                RoundedRectangle(cornerRadius: 20, style: .continuous).fill(tint.opacity(0.55)).offset(y: 4)
                RoundedRectangle(cornerRadius: 20, style: .continuous).fill(tint)
            }
        )
        // fällt von oben ein, kippt, prallt auf und wippt nach (nacheinander)
        .offset(y: pop || reduceMotion ? 0 : -54)
        .rotationEffect(.degrees(pop || reduceMotion ? 0 : (order % 2 == 0 ? -9 : 9)))
        .scaleEffect(pop || reduceMotion ? 1 : 0.55)
        .opacity(pop || reduceMotion ? 1 : 0)
        .animation(.spring(response: 0.5, dampingFraction: 0.5).delay(0.3 + Double(order) * 0.16), value: pop)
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
        if result.streakUp { covers.append(.streak(store.streak)) }
        if let lr = store.leagueResult { covers.append(.leaguePromotion(lr)) }
        if covers.isEmpty { router.dismissCover() } else { router.presentSequence(covers) }
    }

    /// Fortschritt der Aufgaben (Tag, Woche, Monat) durch diese Lektion.
    @ViewBuilder private var questBlock: some View {
        let deltas = launch.session.questDeltas
        if !deltas.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text("Aufgaben").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf).textCase(.uppercase)
                ForEach(deltas) { d in
                    VStack(alignment: .leading, spacing: 5) {
                        HStack {
                            Text(d.title).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink)
                            Spacer(minLength: 6)
                            Text("\(min(d.val, d.goal)) von \(d.goal)").bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                        }
                        BVProgressBar(value: Double(d.val) / Double(max(1, d.goal)), tint: d.done ? Theme.gold : Theme.greenB, height: 10)
                        if d.done && !d.wasDone {
                            Text(d.claimed ? "Geschafft" : "Geschafft. Die Truhe holst du unter Aufgaben ab.").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.goldInk)
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .padding(14)
            .frame(maxWidth: 420, alignment: .leading)
            .bvTile(radius: Theme.rM)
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
