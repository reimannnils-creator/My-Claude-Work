import SwiftUI
import Combine

// ============================================================================
// Paare-Rennen: 60 Sekunden, links Wörter, rechts Übersetzungen; gefundene Paare werden sofort ersetzt.
// ============================================================================

@MainActor struct RaceGameView: View {
    let pool: GamePool
    var onFinish: (GameOutcome) -> Void
    @EnvironmentObject private var services: AppServices

    @State private var queue: [EnrichedCard] = []
    @State private var left: [EnrichedCard] = []
    @State private var right: [EnrichedCard] = []
    @State private var selL: Int? = nil
    @State private var selR: Int? = nil
    @State private var okL: Int? = nil
    @State private var okR: Int? = nil
    @State private var badL: Int? = nil
    @State private var badR: Int? = nil
    @State private var pairs = 0
    @State private var miss = 0
    @State private var busy = false
    @State private var over = false
    @State private var endAt = Date().addingTimeInterval(60)
    @State private var remaining: Double = 60
    private let total: Double = 60
    private let ticker = Timer.publish(every: 0.25, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(spacing: 12) {
            GameTimerBar(left: remaining, total: total)
            Text("Paare \(pairs)").bvFont(17, .heavy).foregroundStyle(Theme.ink)
            HStack(alignment: .top, spacing: 12) {
                VStack(spacing: 10) {
                    ForEach(left.indices, id: \.self) { i in
                        GameTile(text: left[i].card.a, state: state(i, true), action: { pick(i, isLeft: true) })
                    }
                }
                VStack(spacing: 10) {
                    ForEach(right.indices, id: \.self) { i in
                        GameTile(text: right[i].card.b, state: state(i, false), action: { pick(i, isLeft: false) })
                    }
                }
            }
            Text("Tippe ein Wort und seine Übersetzung.").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
        }
        .onAppear { if left.isEmpty { setup() } }
        .onReceive(ticker) { _ in tick() }
    }

    private func state(_ i: Int, _ isLeft: Bool) -> GameTile.Mode {
        if isLeft {
            if okL == i { return .ok }
            if badL == i { return .bad }
            return selL == i ? .selected : .normal
        }
        if okR == i { return .ok }
        if badR == i { return .bad }
        return selR == i ? .selected : .normal
    }

    private func setup() {
        var q = pool.cards.shuffled()
        let first = Array(q.prefix(5))
        q.removeFirst(min(5, q.count))
        queue = q
        left = first
        right = first.shuffled()
        endAt = Date().addingTimeInterval(total)
        remaining = total
    }

    private func nextCard() -> EnrichedCard {
        if queue.isEmpty {
            let shown = Set(left.map { $0.card.id })
            queue = pool.cards.filter { !shown.contains($0.card.id) }.shuffled()
        }
        return queue.isEmpty ? pool.cards[0] : queue.removeFirst()
    }

    private func tick() {
        if over || left.isEmpty { return }
        remaining = max(0, endAt.timeIntervalSinceNow)
        if remaining <= 0 { end() }
    }

    private func pick(_ i: Int, isLeft: Bool) {
        if busy || over { return }
        services.feedback.play(.tap)
        if isLeft { selL = selL == i ? nil : i } else { selR = selR == i ? nil : i }
        guard let l = selL, let r = selR else { return }
        busy = true
        if left[l].card.id == right[r].card.id {
            pairs += 1
            okL = l
            okR = r
            services.feedback.play(.correct)
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 260_000_000)
                if over { return }
                let n = nextCard()
                left[l] = n
                right[r] = n
                selL = nil; selR = nil; okL = nil; okR = nil
                busy = false
            }
        } else {
            miss += 1
            badL = l
            badR = r
            services.feedback.play(.wrong)
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 420_000_000)
                selL = nil; selR = nil; badL = nil; badR = nil
                busy = false
            }
        }
    }

    private func end() {
        if over { return }
        over = true
        let p = pairs
        let xp = p > 0 ? min(20, 4 + p) : 0
        onFinish(GameOutcome(score: p, xp: xp,
                             stats: [GameStat(label: "XP", value: "+\(xp)", tint: Theme.gold, ink: Theme.goldInk),
                                     GameStat(label: "Paare", value: "\(p)", tint: Theme.greenB, ink: Theme.greenInk),
                                     GameStat(label: "Fehler", value: "\(miss)", tint: Theme.blueT, ink: Theme.blueInk)],
                             mood: p > 0 ? .cheer : .think,
                             title: { rec in p == 0 ? "Zeit ist um" : (rec ? "Neuer Rekord" : "Zeit ist um") },
                             text: { rec in p == 0 ? "Diesmal ohne Paar. Der nächste Versuch klappt besser." : (rec ? "\(p) Paare in 60 Sekunden." : "Sauber gespielt.") }))
    }
}
