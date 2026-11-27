import SwiftUI

// ============================================================================
// Memory: sechs Paare (Wort und Übersetzung), Züge zählen, bis zu 3 Sterne.
// ============================================================================

@MainActor struct MemoryGameView: View {
    let pool: GamePool
    var onFinish: (GameOutcome) -> Void
    @EnvironmentObject private var services: AppServices

    private struct Piece: Identifiable { let id: Int; let cardID: String; let text: String }

    @State private var deck: [Piece] = []
    @State private var faceUp: [Int] = []
    @State private var done: Set<String> = []
    @State private var bad: Set<Int> = []
    @State private var moves = 0
    @State private var locked = false
    private let pairs = 6

    var body: some View {
        VStack(spacing: 14) {
            HStack {
                Text("Züge \(moves)").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                Text("Paare \(done.count)/\(pairs)").bvFont(17, .heavy).foregroundStyle(Theme.ink)
            }
            .accessibilityElement(children: .combine)
            let cols = [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)]
            LazyVGrid(columns: cols, spacing: 10) {
                ForEach(deck) { p in
                    card(p)
                }
            }
            Text("Finde Wort und Übersetzung.").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
        }
        .onAppear { if deck.isEmpty { setup() } }
    }

    private func isUp(_ p: Piece) -> Bool { return faceUp.contains(p.id) || done.contains(p.cardID) }

    private func card(_ p: Piece) -> some View {
        let up = isUp(p)
        let isBad = bad.contains(p.id)
        let isDone = done.contains(p.cardID)
        return Button { flip(p) } label: {
            ZStack {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(up ? (isDone ? Theme.greenL : (isBad ? Theme.redL : Theme.wood)) : Theme.wood)
                if up {
                    Text(p.text).bvFont(15, .heavy).foregroundStyle(isDone ? Theme.greenInk : Theme.woodInk)
                        .multilineTextAlignment(.center).minimumScaleFactor(0.6).padding(6)
                } else {
                    ArtIcon.il("leaf", 34).opacity(0.85)
                }
            }
            .frame(height: 96)
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(isDone ? Theme.green : (isBad ? Theme.red : Theme.woodD), lineWidth: 2.5))
            .animation(.easeOut(duration: 0.2), value: up)
        }
        .buttonStyle(PressableStyle(scale: 0.96))
        .accessibilityLabel(up ? "Karte: \(p.text)" : "Karte \(p.id + 1), verdeckt")
    }

    private func setup() {
        let cs = Array(pool.cards.shuffled().prefix(pairs))
        var pieces: [Piece] = []
        for c in cs {
            pieces.append(Piece(id: 0, cardID: c.card.id, text: c.card.a))
            pieces.append(Piece(id: 0, cardID: c.card.id, text: c.card.b))
        }
        pieces.shuffle()
        deck = pieces.enumerated().map { Piece(id: $0.offset, cardID: $0.element.cardID, text: $0.element.text) }
    }

    private func flip(_ p: Piece) {
        if locked || faceUp.contains(p.id) || done.contains(p.cardID) { return }
        services.feedback.play(.tap)
        faceUp.append(p.id)
        if faceUp.count < 2 { return }
        moves += 1
        locked = true
        let x = faceUp[0]
        let y = faceUp[1]
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 650_000_000)
            if deck[x].cardID == deck[y].cardID {
                done.insert(deck[x].cardID)
                services.feedback.play(.correct)
                faceUp = []
                locked = false
                if done.count == pairs {
                    try? await Task.sleep(nanoseconds: 600_000_000)
                    finish()
                }
            } else {
                bad = [x, y]
                services.feedback.play(.wrong)
                try? await Task.sleep(nanoseconds: 700_000_000)
                bad = []
                faceUp = []
                locked = false
            }
        }
    }

    private func finish() {
        let m = moves
        let stars = m <= pairs + 3 ? 3 : (m <= pairs * 2 ? 2 : 1)
        let xp = 6 + stars * 3
        onFinish(GameOutcome(score: m, xp: xp,
                             stats: [GameStat(label: "XP", value: "+\(xp)", tint: Theme.gold, ink: Theme.goldInk),
                                     GameStat(label: "Züge", value: "\(m)", tint: Theme.greenB, ink: Theme.greenInk),
                                     GameStat(label: "Sterne", value: "\(stars)", tint: Theme.blueT, ink: Theme.blueInk)],
                             title: { rec in rec ? "Neuer Rekord" : "Alle Paare gefunden" },
                             text: { rec in rec ? "\(m) Züge. So wenige hattest du noch nie." : "Sauber gespielt." }))
    }
}
