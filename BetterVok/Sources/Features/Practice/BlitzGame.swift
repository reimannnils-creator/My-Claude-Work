import SwiftUI
import Combine

// ============================================================================
// Blitzrunde: 60 Sekunden, Multiple Choice mit vier Antworten. Richtig = Punkt, Kombo ab 3.
// Richtige Antworten senken die Fehlermarkierung der Karte, falsche setzen sie (wie im Prototyp).
// ============================================================================

@MainActor struct BlitzGameView: View {
    let pool: GamePool
    var onFinish: (GameOutcome) -> Void
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices

    private struct Q {
        var card: EnrichedCard
        var ab: Bool
        var options: [String]
        var correct: String
        var prompt: String
    }

    @State private var q: Q? = nil
    @State private var picked: String? = nil
    @State private var score = 0
    @State private var miss = 0
    @State private var combo = 0
    @State private var bestCombo = 0
    @State private var over = false
    @State private var busy = false
    @State private var lastID = ""
    @State private var endAt = Date().addingTimeInterval(60)
    @State private var remaining: Double = 60
    private let total: Double = 60
    private let ticker = Timer.publish(every: 0.25, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(spacing: 14) {
            GameTimerBar(left: remaining, total: total)
            HStack {
                Text("Richtig \(score)").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                if combo >= 3 {
                    Text("Kombo \u{00D7}\(combo)").bvFont(15, .heavy).foregroundStyle(Theme.orangeInk)
                        .padding(.horizontal, 10).padding(.vertical, 4)
                        .background(Capsule().fill(Theme.orangeL))
                }
            }
            .accessibilityElement(children: .combine)
            if let q = q {
                VStack(spacing: 4) {
                    Text(q.ab ? q.card.labelA : q.card.labelB).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    Text(q.prompt).bvDisplay(28, relativeTo: .title).foregroundStyle(Theme.ink)
                        .multilineTextAlignment(.center).minimumScaleFactor(0.6)
                }
                .frame(maxWidth: .infinity, minHeight: 90)
                .padding(14)
                .bvCard()
                .accessibilityElement(children: .combine)
                VStack(spacing: 10) {
                    ForEach(q.options, id: \.self) { o in
                        GameTile(text: o, state: tileState(o, q), minHeight: 56, action: { choose(o, q) })
                    }
                }
            }
        }
        .onAppear { if q == nil { endAt = Date().addingTimeInterval(total); remaining = total; next() } }
        .onReceive(ticker) { _ in tick() }
    }

    private func tileState(_ o: String, _ q: Q) -> GameTile.Mode {
        guard let p = picked else { return .normal }
        if o == q.correct { return .ok }
        if o == p { return .bad }
        return .normal
    }

    private func tick() {
        if over || q == nil { return }
        remaining = max(0, endAt.timeIntervalSinceNow)
        if remaining <= 0 { end() }
    }

    private func next() {
        var c = pool.cards.randomElement()!
        var guardCount = 0
        while c.card.id == lastID && guardCount < 10 && pool.cards.count > 1 {
            c = pool.cards.randomElement()!
            guardCount += 1
        }
        lastID = c.card.id
        let ab = Bool.random()
        let correct = ab ? c.card.b : c.card.a
        let prompt = ab ? c.card.a : c.card.b
        let nc = AnswerJudge.norm(correct)
        var distractors: [String] = []
        for o in pool.cards.shuffled() where o.card.id != c.card.id {
            let t = ab ? o.card.b : o.card.a
            let nt = AnswerJudge.norm(t)
            if nt == nc || distractors.contains(where: { AnswerJudge.norm($0) == nt }) { continue }
            distractors.append(t)
            if distractors.count == 3 { break }
        }
        var options = distractors + [correct]
        options.shuffle()
        q = Q(card: c, ab: ab, options: options, correct: correct, prompt: prompt)
        picked = nil
        busy = false
    }

    private func choose(_ o: String, _ question: Q) {
        if busy || over || picked != nil { return }
        busy = true
        picked = o
        if o == question.correct {
            score += 1
            combo += 1
            bestCombo = max(bestCombo, combo)
            services.feedback.play(combo >= 3 ? .combo : .correct)
            store.clearWeak(cardID: question.card.card.id)
        } else {
            miss += 1
            combo = 0
            services.feedback.play(.wrong)
            store.markWeak(cardID: question.card.card.id)
        }
        let wasRight = o == question.correct
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: wasRight ? 380_000_000 : 900_000_000)
            if over { return }
            next()
        }
    }

    private func end() {
        if over { return }
        over = true
        let s = score
        let xp = s > 0 ? min(25, 4 + s) : 0
        onFinish(GameOutcome(score: s, xp: xp,
                             stats: [GameStat(label: "XP", value: "+\(xp)", tint: Theme.gold, ink: Theme.goldInk),
                                     GameStat(label: "Richtig", value: "\(s)", tint: Theme.greenB, ink: Theme.greenInk),
                                     GameStat(label: "Beste Kombo", value: "\(bestCombo)", tint: Theme.blueT, ink: Theme.blueInk)],
                             mood: s > 0 ? .cheer : .think,
                             title: { rec in s == 0 ? "Zeit ist um" : (rec ? "Neuer Rekord" : "Zeit ist um") },
                             text: { rec in s == 0 ? "Diesmal keine Antwort richtig. Der nächste Versuch klappt besser." : (rec ? "\(s) richtig in 60 Sekunden." : "Gut gespielt. \(miss == 0 ? "Kein Fehler." : "\(miss) daneben.")") }))
    }
}
