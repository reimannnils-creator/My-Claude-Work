import SwiftUI
import Combine

// ============================================================================
// Drei neue Spiele (v3):
//  - Wortregen: ein Wort fällt, unten vier Übersetzungen; vor dem Boden antippen. Immer schneller, drei Leben.
//  - Buchstabenraten: Übersetzung sehen, Wort Buchstabe für Buchstabe raten; sechs Fehlversuche je Wort, fünf Wörter.
//  - Wisch-Quiz: Paar erscheint, rechts = stimmt, links = stimmt nicht (oder Knöpfe). 45 Sekunden.
// Alle melden das Ergebnis wie die anderen Spiele (GameOutcome) und markieren schwache Wörter.
// ============================================================================

// MARK: - Wortregen

@MainActor struct WordRainGameView: View {
    let pool: GamePool
    var onFinish: (GameOutcome) -> Void
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var card: EnrichedCard? = nil
    @State private var options: [String] = []
    @State private var spawnedAt = Date()
    @State private var fallTime: Double = 7.0
    @State private var caught = 0
    @State private var lives = 3
    @State private var over = false
    @State private var flash: Bool? = nil
    @State private var x: CGFloat = 0.5
    @State private var lastID = ""
    private let ticker = Timer.publish(every: 0.05, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(spacing: 12) {
            HStack {
                Text("Gefangen \(caught)").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                HStack(spacing: 4) {
                    ForEach(0..<3, id: \.self) { i in ArtIcon.il("heart", 24).saturation(i < lives ? 1 : 0).opacity(i < lives ? 1 : 0.35) }
                }
            }
            GeometryReader { geo in
                TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: over)) { tl in
                    let k = min(1, tl.date.timeIntervalSince(spawnedAt) / fallTime)
                    ZStack(alignment: .top) {
                        RoundedRectangle(cornerRadius: Theme.rL, style: .continuous)
                            .fill(LinearGradient(colors: [Theme.blueL, Theme.paper], startPoint: .top, endPoint: .bottom))
                        // Boden
                        VStack { Spacer(); Capsule().fill(Theme.greenB.opacity(0.5)).frame(height: 10).padding(.horizontal, 12) }
                        if let c = card {
                            Text(c.card.a)
                                .bvFont(22, .black).foregroundStyle(Theme.blueInk)
                                .padding(.horizontal, 16).padding(.vertical, 10)
                                .background(
                                    ZStack {
                                        Capsule().fill(Theme.blueB).offset(y: 4)
                                        Capsule().fill(Theme.snow)
                                    }
                                )
                                .rotationEffect(.degrees(reduceMotion ? 0 : 4 * sin(tl.date.timeIntervalSinceReferenceDate * 2)))
                                .position(x: max(90, min(geo.size.width - 90, geo.size.width * x)), y: 30 + (geo.size.height - 80) * CGFloat(k))
                        }
                        if let f = flash {
                            RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill((f ? Theme.greenB : Theme.heart).opacity(0.18))
                        }
                    }
                }
            }
            .frame(height: 330)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                ForEach(options, id: \.self) { o in
                    GameTile(text: o, minHeight: 56) { pick(o) }
                }
            }
        }
        .onAppear { if card == nil { spawn() } }
        .onReceive(ticker) { _ in tick() }
    }

    private func spawn() {
        guard !pool.cards.isEmpty else { return }
        var c = pool.cards.randomElement()!
        var n = 0
        while c.card.id == lastID && n < 8 && pool.cards.count > 1 { c = pool.cards.randomElement()!; n += 1 }
        lastID = c.card.id
        var opts = [c.card.b]
        for o in pool.cards.shuffled() where o.card.id != c.card.id && !opts.contains(o.card.b) {
            opts.append(o.card.b)
            if opts.count == 4 { break }
        }
        options = opts.shuffled()
        card = c
        x = CGFloat.random(in: 0.25...0.75)
        spawnedAt = Date()
    }

    private func tick() {
        guard !over, card != nil else { return }
        if Date().timeIntervalSince(spawnedAt) >= fallTime { missed() }
    }

    private func pick(_ o: String) {
        guard !over, let c = card else { return }
        if o == c.card.b {
            caught += 1
            services.feedback.play(caught % 5 == 0 ? .combo : .correct)
            store.clearWeak(cardID: c.card.id)
            fallTime = max(2.4, fallTime * 0.93)
            blink(true)
            spawn()
        } else {
            services.feedback.play(.wrong)
            store.markWeak(cardID: c.card.id)
            spawnedAt = spawnedAt.addingTimeInterval(-0.9)   // falsch: das Wort fällt ein Stück schneller
            blink(false)
        }
    }

    private func missed() {
        guard let c = card else { return }
        lives -= 1
        store.markWeak(cardID: c.card.id)
        services.feedback.play(.heartLost)
        blink(false)
        if lives <= 0 { end() } else { spawn() }
    }

    private func blink(_ ok: Bool) {
        flash = ok
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 220_000_000)
            flash = nil
        }
    }

    private func end() {
        if over { return }
        over = true
        card = nil
        let s = caught
        let xp = s > 0 ? min(25, 3 + s) : 0
        onFinish(GameOutcome(score: s, xp: xp,
                             stats: [GameStat(label: "XP", value: "+\(xp)", tint: Theme.gold, ink: Theme.goldInk),
                                     GameStat(label: "Gefangen", value: "\(s)", tint: Theme.blueT, ink: Theme.blueInk),
                                     GameStat(label: "Tempo", value: String(format: "%.1f s", fallTime), tint: Theme.greenB, ink: Theme.greenInk)],
                             mood: s >= 5 ? .cheer : .think,
                             title: { rec in rec ? "Neuer Rekord" : "Der Regen ist vorbei" },
                             text: { _ in s == 0 ? "Diesmal ist alles gefallen. Beim nächsten Mal fängst du welche." : "\(s) Wörter gefangen, bevor sie gelandet sind." }))
    }
}

// MARK: - Buchstabenraten

@MainActor struct LetterGuessGameView: View {
    let pool: GamePool
    var onFinish: (GameOutcome) -> Void
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices

    @State private var words: [EnrichedCard] = []
    @State private var index = 0
    @State private var guessed: Set<Character> = []
    @State private var misses = 0
    @State private var solved = 0
    @State private var revealed = false
    @State private var over = false
    private let maxMiss = 6
    private let rows = ["qwertzuiop", "asdfghjkl", "yxcvbnm", "äöüß"]

    private static let keys = Set("qwertzuiopasdfghjklyxcvbnmäöüß")
    private var word: String { return index < words.count ? words[index].card.a.lowercased() : "" }
    /// Buchstaben ohne Taste (é, ā …) sind von Anfang an sichtbar.
    private func isOpen(_ ch: Character) -> Bool { return !ch.isLetter || !Self.keys.contains(ch) || guessed.contains(ch) }
    private var done: Bool { return !word.isEmpty && word.allSatisfy { isOpen($0) } }

    var body: some View {
        VStack(spacing: 16) {
            HStack {
                Text("Wort \(min(index + 1, max(1, words.count))) von \(max(1, words.count))").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                Text("Gelöst \(solved)").bvFont(16, .heavy).foregroundStyle(Theme.greenInk)
            }
            if index < words.count {
                VStack(spacing: 6) {
                    Text(words[index].labelB).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    Text(words[index].card.b).bvDisplay(26).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity, minHeight: 80)
                .padding(12).bvCard()
                // Leben als Pilze
                HStack(spacing: 6) {
                    ForEach(0..<maxMiss, id: \.self) { i in ArtIcon.il("mushroom", 26).saturation(i < maxMiss - misses ? 1 : 0).opacity(i < maxMiss - misses ? 1 : 0.3) }
                }
                FlowLayout(spacing: 6, lineSpacing: 8, alignment: .center) {
                    ForEach(Array(word.enumerated()), id: \.offset) { _, ch in
                        let show = isOpen(ch) || revealed
                        Text(show ? String(ch) : " ").bvFont(26, .black).foregroundStyle(isOpen(ch) ? Theme.ink : Theme.redInk)
                            .frame(width: 34, height: 46)
                            .overlay(alignment: .bottom) { Rectangle().fill(Theme.swan).frame(height: 3) }
                    }
                }
                VStack(spacing: 6) {
                    ForEach(rows, id: \.self) { r in
                        HStack(spacing: 5) {
                            ForEach(Array(r), id: \.self) { ch in key(ch) }
                        }
                    }
                }
            }
        }
        .onAppear { if words.isEmpty { words = Array(pool.cards.shuffled().prefix(5)) } }
    }

    private func key(_ ch: Character) -> some View {
        let used = guessed.contains(ch)
        let hit = used && word.contains(ch)
        return Button { guess(ch) } label: {
            Text(String(ch)).bvFont(19, .heavy).foregroundStyle(used ? (hit ? Theme.greenInk : Theme.wolf) : Theme.ink)
                .frame(width: 34, height: 46)
                .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(used ? (hit ? Theme.greenL : Theme.polar) : Theme.snow))
                .overlay(RoundedRectangle(cornerRadius: 9, style: .continuous).strokeBorder(Theme.swan, lineWidth: used ? 0 : 1.5))
        }
        .buttonStyle(PressableStyle(scale: 0.9))
        .disabled(used || revealed || over)
        .accessibilityLabel("Buchstabe \(String(ch))")
    }

    private func guess(_ ch: Character) {
        guard !revealed, !over, index < words.count else { return }
        guessed.insert(ch)
        if word.contains(ch) {
            services.feedback.play(.select)
            if done {
                solved += 1
                services.feedback.play(.correct)
                store.clearWeak(cardID: words[index].card.id)
                advance(after: 0.9)
            }
        } else {
            misses += 1
            services.feedback.play(.wrong)
            if misses >= maxMiss {
                revealed = true
                store.markWeak(cardID: words[index].card.id)
                advance(after: 1.6)
            }
        }
    }

    private func advance(after s: Double) {
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(s * 1_000_000_000))
            if index + 1 >= words.count { end(); return }
            index += 1
            guessed = []
            misses = 0
            revealed = false
        }
    }

    private func end() {
        if over { return }
        over = true
        let s = solved
        let xp = s > 0 ? min(20, 4 * s) : 0
        onFinish(GameOutcome(score: s, xp: xp,
                             stats: [GameStat(label: "XP", value: "+\(xp)", tint: Theme.gold, ink: Theme.goldInk),
                                     GameStat(label: "Gelöst", value: "\(s) von \(words.count)", tint: Theme.greenB, ink: Theme.greenInk)],
                             mood: s >= 3 ? .cheer : .think,
                             title: { rec in rec ? "Neuer Rekord" : "Runde vorbei" },
                             text: { _ in s == words.count ? "Alle Wörter erraten." : "\(s) von \(words.count) Wörtern erraten." }))
    }
}

// MARK: - Wisch-Quiz

@MainActor struct SwipeQuizGameView: View {
    let pool: GamePool
    var onFinish: (GameOutcome) -> Void
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices

    @State private var card: EnrichedCard? = nil
    @State private var shownB = ""
    @State private var isTrue = true
    @State private var drag: CGSize = .zero
    @State private var score = 0
    @State private var miss = 0
    @State private var combo = 0
    @State private var over = false
    @State private var endAt = Date().addingTimeInterval(45)
    @State private var remaining: Double = 45
    private let total: Double = 45
    private let ticker = Timer.publish(every: 0.25, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(spacing: 16) {
            GameTimerBar(left: remaining, total: total)
            HStack {
                Text("Richtig \(score)").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                if combo >= 3 {
                    Text("Kombo ×\(combo)").bvFont(15, .heavy).foregroundStyle(Theme.orangeInk)
                        .padding(.horizontal, 10).padding(.vertical, 4).background(Capsule().fill(Theme.orangeL))
                }
            }
            ZStack {
                if let c = card {
                    VStack(spacing: 10) {
                        Text(c.card.a).bvFont(30, .black).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
                        Text("=").bvFont(22, .heavy).foregroundStyle(Theme.wolf)
                        Text(shownB).bvFont(26, .heavy).foregroundStyle(Theme.blueInk).multilineTextAlignment(.center)
                    }
                    .padding(24)
                    .frame(maxWidth: .infinity, minHeight: 260)
                    .background(
                        ZStack {
                            RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Theme.swan).offset(y: 6)
                            RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Theme.snow)
                            RoundedRectangle(cornerRadius: 26, style: .continuous)
                                .fill((drag.width > 0 ? Theme.greenB : Theme.heart).opacity(min(0.35, Double(abs(drag.width)) / 400)))
                        }
                    )
                    .offset(x: drag.width, y: drag.height * 0.2)
                    .rotationEffect(.degrees(Double(drag.width) / 18))
                    .gesture(
                        DragGesture()
                            .onChanged { v in drag = v.translation }
                            .onEnded { v in
                                if v.translation.width > 110 { answer(true) }
                                else if v.translation.width < -110 { answer(false) }
                                else { withAnimation(.settle) { drag = .zero } }
                            }
                    )
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("\(c.card.a) gleich \(shownB). Stimmt das?")
                }
            }
            .frame(height: 290)
            HStack(spacing: 12) {
                ChunkyButton(tone: .red, wide: true, action: { answer(false) }, label: { Text("Stimmt nicht") })
                ChunkyButton(tone: .green, wide: true, action: { answer(true) }, label: { Text("Stimmt") })
            }
        }
        .onAppear { if card == nil { endAt = Date().addingTimeInterval(total); next() } }
        .onReceive(ticker) { _ in
            if over { return }
            remaining = max(0, endAt.timeIntervalSinceNow)
            if remaining <= 0 { end() }
        }
    }

    private func next() {
        guard let c = pool.cards.randomElement() else { return }
        let others = pool.cards.filter { $0.card.id != c.card.id }
        isTrue = others.isEmpty || Bool.random()
        shownB = isTrue ? c.card.b : (others.randomElement()?.card.b ?? c.card.b)
        if shownB == c.card.b { isTrue = true }
        card = c
        drag = .zero
    }

    private func answer(_ saidTrue: Bool) {
        guard !over, let c = card else { return }
        let ok = saidTrue == isTrue
        if ok {
            score += 1; combo += 1
            services.feedback.play(combo >= 3 && combo % 3 == 0 ? .combo : .correct)
        } else {
            miss += 1; combo = 0
            services.feedback.play(.wrong)
            store.markWeak(cardID: c.card.id)
        }
        withAnimation(.easeIn(duration: 0.18)) { drag = CGSize(width: saidTrue ? 600 : -600, height: 0) }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 200_000_000)
            if !over { next() }
        }
    }

    private func end() {
        if over { return }
        over = true
        let s = score
        let xp = s > 0 ? min(20, 2 + s) : 0
        onFinish(GameOutcome(score: s, xp: xp,
                             stats: [GameStat(label: "XP", value: "+\(xp)", tint: Theme.gold, ink: Theme.goldInk),
                                     GameStat(label: "Richtig", value: "\(s)", tint: Theme.greenB, ink: Theme.greenInk),
                                     GameStat(label: "Daneben", value: "\(miss)", tint: Theme.heart, ink: Theme.redInk)],
                             mood: s >= 10 ? .cheer : .think,
                             title: { rec in rec ? "Neuer Rekord" : "Zeit ist um" },
                             text: { _ in "\(s) richtig gewischt\(miss == 0 ? ", kein Fehler" : ", \(miss) daneben")." }))
    }
}
