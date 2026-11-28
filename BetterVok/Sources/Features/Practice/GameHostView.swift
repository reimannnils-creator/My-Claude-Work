import SwiftUI

// ============================================================================
// Spiel-Vollbild: Einstieg (Regeln + Start), Spiel, Ergebnis. Rekorde und XP über store.recordGame.
// ============================================================================

enum GameStyle {
    static func tone(_ color: String) -> ChunkyTone {
        switch color {
        case "blue": return .blue
        case "orange": return .orange
        case "purple": return .purple
        case "red": return .red
        case "gold": return .gold
        default: return .green
        }
    }
}

@MainActor struct GameHostView: View {
    let kind: GameKind

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    private enum Phase { case intro, play, result }

    @State private var phase: Phase = .intro
    @State private var pool: GamePool? = nil
    @State private var runID = 0
    @State private var outcome: GameOutcome? = nil
    @State private var isRecord = false
    @State private var streakUp = false
    @State private var newBadges: [BadgeDef] = []
    @State private var confirmClose = false
    @State private var shownRules = false

    private var info: GameInfo? { return store.games.first(where: { $0.id == kind }) }

    var body: some View {
        VStack(spacing: 0) {
            header
            Group {
                switch phase {
                case .intro: intro
                case .play: play
                case .result: result
                }
            }
        }
        .bvScreen()
        .alert("Spiel abbrechen?", isPresented: $confirmClose) {
            Button("Weiterspielen", role: .cancel) {}
            Button("Abbrechen", role: .destructive) { router.dismissCover() }
        } message: {
            Text("Dein Stand in diesem Spiel geht verloren.")
        }
        .sheet(isPresented: $shownRules) {
            if let i = info { GameRulesSheet(info: i) }
        }
        .onAppear { pool = store.gamePool(kind) }
    }

    // MARK: Kopf

    private var header: some View {
        HStack(spacing: 6) {
            IconButton(icon: "x", label: "Schließen", tint: Theme.wolf) {
                if phase == .play { confirmClose = true } else { router.dismissCover() }
            }
            Spacer()
            Text(info?.name ?? "Spiel").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            IconButton(icon: "info", label: "Regeln", tint: Theme.wolf) { shownRules = true }
        }
        .padding(.horizontal, 8)
        .frame(height: 52)
    }

    // MARK: Einstieg

    private var intro: some View {
        ScrollView {
            VStack(spacing: 16) {
                MascotView(kind: .piks, mood: .happy, width: 170)
                    .padding(.top, 8)
                if let i = info {
                    Text(i.subtitle).bvDisplay(24, relativeTo: .title2).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
                    Text(i.rule).bvFont(17, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
                        .frame(maxWidth: 460)
                    HStack(spacing: 8) {
                        Pill(text: i.xpText, fg: Theme.goldInk, bg: Theme.goldL)
                        let b = store.bestText(kind)
                        if !b.isEmpty { Pill(text: b, fg: Theme.blueInk, bg: Theme.blueL) }
                    }
                    if let p = pool {
                        Text("Wörter aus „\(p.title)“").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.hare)
                    } else {
                        NoticeCard(style: .warn, text: i.need)
                            .frame(maxWidth: 460)
                    }
                }
                Spacer(minLength: 20)
                ChunkyButton(tone: GameStyle.tone(info?.color ?? "green"), wide: true, action: { start() }) {
                    Text("Los geht's")
                }
                .disabled(pool == nil)
                .frame(maxWidth: 420)
            }
            .padding(20)
            .frame(maxWidth: .infinity)
        }
    }

    private func start() {
        pool = store.gamePool(kind)
        guard pool != nil else { return }
        outcome = nil
        runID += 1
        phase = .play
    }

    // MARK: Spiel

    @ViewBuilder
    private var play: some View {
        if let p = pool {
            ScrollView {
                Group {
                    switch kind {
                    case .mem: MemoryGameView(pool: p, onFinish: { finish($0) })
                    case .race: RaceGameView(pool: p, onFinish: { finish($0) })
                    case .salat: SaladGameView(pool: p, onFinish: { finish($0) })
                    case .blitz: BlitzGameView(pool: p, onFinish: { finish($0) })
                    case .regen: WordRainGameView(pool: p, onFinish: { finish($0) })
                    case .raten: LetterGuessGameView(pool: p, onFinish: { finish($0) })
                    case .wisch: SwipeQuizGameView(pool: p, onFinish: { finish($0) })
                    }
                }
                .id(runID)
                .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
                .bvColumn(560)
            }
            .scrollDisabled(kind == .race || kind == .blitz || kind == .regen || kind == .wisch)
        } else {
            EmptyStateView(title: "Zu wenige Wörter", message: info?.need ?? "")
        }
    }

    private func finish(_ o: GameOutcome) {
        if phase == .result { return }
        let before = store.streak
        let rec = store.recordGame(kind, score: o.score, xp: o.xp)
        streakUp = store.streak > before
        newBadges = store.checkBadges()
        isRecord = rec
        outcome = o
        phase = .result
    }

    // MARK: Ergebnis

    @ViewBuilder
    private var result: some View {
        if let o = outcome {
            GameResultView(outcome: o, isRecord: isRecord, streakUp: streakUp, badges: newBadges, tone: GameStyle.tone(info?.color ?? "green"),
                           onAgain: { start() }, onDone: { finishAndClose() })
        }
    }

    private func finishAndClose() {
        var covers: [Cover] = []
        if streakUp { covers.append(.streak(store.streak)) }
        if let lr = store.leagueResult { covers.append(.leaguePromotion(lr)) }
        if covers.isEmpty { router.dismissCover() } else { router.presentSequence(covers) }
    }
}

// MARK: - Ergebnis

@MainActor struct GameResultView: View {
    let outcome: GameOutcome
    let isRecord: Bool
    let streakUp: Bool
    let badges: [BadgeDef]
    var tone: ChunkyTone = .green
    var onAgain: () -> Void
    var onDone: () -> Void

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @State private var confetti = 0
    @State private var played = false

    var body: some View {
        ZStack {
            ScrollView {
                VStack(spacing: 16) {
                    MascotView(kind: .piks, mood: outcome.mood, width: 170).padding(.top, 8)
                    Text(outcome.title(isRecord)).bvDisplay(30, relativeTo: .largeTitle)
                        .foregroundStyle(isRecord ? Theme.goldInk : Theme.ink).multilineTextAlignment(.center)
                    Text(outcome.text(isRecord)).bvFont(17, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
                        .frame(maxWidth: 440)
                    HStack(spacing: 10) {
                        ForEach(outcome.stats) { s in
                            GameStatCard(stat: s)
                        }
                    }
                    .frame(maxWidth: 440)
                    if streakUp {
                        HStack(spacing: 10) {
                            FlameView(size: 44, lit: true, sparks: false, glow: false)
                            Text("Deine Serie wächst auf \(store.streak) \(store.streak == 1 ? "Tag" : "Tage").")
                                .bvFont(16, .heavy).foregroundStyle(Theme.orangeInk)
                            Spacer(minLength: 0)
                        }
                        .padding(12)
                        .frame(maxWidth: 440)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.orangeL))
                    }
                    ForEach(badges) { b in
                        HStack(spacing: 10) {
                            ArtIcon.il(ArtNames.safeIL(b.icon), 36)
                            VStack(alignment: .leading, spacing: 1) {
                                Text("Neues Abzeichen").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.goldInk)
                                Text(b.name).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(12)
                        .frame(maxWidth: 440)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.goldL))
                    }
                    Spacer(minLength: 100)
                }
                .padding(.horizontal, 20)
                .frame(maxWidth: .infinity)
            }
            ConfettiView(trigger: confetti)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            HStack(spacing: 12) {
                ChunkyButton(tone: .white, wide: true, action: { onAgain() }) { Text("Nochmal") }
                ChunkyButton(tone: tone, wide: true, action: { onDone() }) { Text("Fertig") }
            }
            .padding(.horizontal, 20).padding(.top, 10).padding(.bottom, 8)
            .frame(maxWidth: 560).frame(maxWidth: .infinity)
            .background(Theme.paper.shadow(color: Theme.shadowBase.opacity(0.12), radius: 8, x: 0, y: -4).ignoresSafeArea(edges: .bottom))
        }
        .onAppear {
            if played { return }
            played = true
            services.feedback.play(isRecord ? .levelUp : (outcome.xp > 0 ? .win : .lose))
            if outcome.xp >= 12 || isRecord { confetti += 1 }
        }
    }
}

@MainActor struct GameStatCard: View {
    let stat: GameStat

    var body: some View {
        VStack(spacing: 0) {
            Text(stat.label).bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(stat.ink)
                .lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity).padding(.vertical, 7)
            Text(stat.value).bvDisplay(24).foregroundStyle(stat.ink)
                .lineLimit(1).minimumScaleFactor(0.6)
                .frame(maxWidth: .infinity, minHeight: 54)
                .background(RoundedRectangle(cornerRadius: 17, style: .continuous).fill(Theme.snow))
        }
        .padding(.horizontal, 3).padding(.bottom, 3)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(stat.tint))
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Regeln

@MainActor struct GameRulesSheet: View {
    let info: GameInfo
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            SheetHeader(title: info.name, subtitle: info.subtitle)
            HStack(spacing: 12) {
                ArtIcon.il(ArtNames.safeIL(info.icon), 44)
                Text(info.rule).bvFont(17, .bold).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            }
            Pill(text: info.xpText, fg: Theme.goldInk, bg: Theme.goldL)
            Text("Mindestens \(info.minCards) Wörter nötig.").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            Spacer(minLength: 0)
            ChunkyButton("Verstanden", wide: true, action: { dismiss() })
        }
        .padding(20)
        .bvSheetStyle([.medium])
        .bvScreen()
    }
}
