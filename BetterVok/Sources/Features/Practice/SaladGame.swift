import SwiftUI

// ============================================================================
// Wortsalat: Buchstaben in die richtige Reihenfolge setzen. 6 Runden, Hinweis kostet XP.
// Ohne Hinweis 3 XP je Wort, mit Hinweis 1 XP (maximal 18 XP, wie im Prototyp).
// ============================================================================

@MainActor struct SaladGameView: View {
    let pool: GamePool
    var onFinish: (GameOutcome) -> Void
    @EnvironmentObject private var services: AppServices

    private struct Tile: Identifiable, Equatable { let id: Int; let ch: String }

    @State private var cards: [EnrichedCard] = []
    @State private var round = 0
    @State private var tiles: [Tile] = []
    @State private var placed: [Int] = []          // Kachel-IDs in Reihenfolge der Plätze
    @State private var hinted = false
    @State private var solved = false
    @State private var wrong = false
    @State private var clean = 0
    @State private var hintedCount = 0
    @State private var shake: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private let rounds = 6

    private var card: EnrichedCard? { return round < cards.count ? cards[round] : nil }
    private var word: [String] { return (card?.card.a.trimmingCharacters(in: .whitespacesAndNewlines) ?? "").map { String($0).lowercased() } }

    var body: some View {
        VStack(spacing: 16) {
            HStack {
                Text("Wort \(min(round + 1, cards.count)) von \(cards.count)").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                Text("+\(clean * 3 + hintedCount) XP").bvFont(17, .heavy).foregroundStyle(Theme.goldInk)
            }
            .accessibilityElement(children: .combine)
            if let c = card {
                VStack(spacing: 4) {
                    Text(c.labelA.isEmpty ? "Gesucht" : "Gesucht: \(c.labelA)").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    Text(c.card.b).bvDisplay(26, relativeTo: .title2).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(16)
                .bvCard()
                .accessibilityElement(children: .combine)

                slots
                    .modifier(ShakeEffect(amount: shake))
                tilesView
                HStack(spacing: 12) {
                    ChunkyButton(tone: .white, small: true, wide: true, action: { removeLast() }) {
                        Text("Löschen").bvFont(16, .heavy)
                    }
                    .disabled(placed.isEmpty || solved)
                    ChunkyButton(tone: .purple, small: true, wide: true, action: { giveHint() }) {
                        Text("Hinweis").bvFont(16, .heavy)
                    }
                    .disabled(solved || (placed.count >= word.count && !wrong))
                }
                Text(hinted ? "Hinweis genutzt: dieses Wort bringt 1 XP." : "Ohne Hinweis bringt dieses Wort 3 XP.")
                    .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
        }
        .onAppear { if cards.isEmpty { setup() } }
    }

    private var slots: some View {
        HStack(spacing: 6) {
            ForEach(0..<word.count, id: \.self) { i in
                let t: Tile? = i < placed.count ? tiles.first(where: { $0.id == placed[i] }) : nil
                let ok = solved
                let bad = wrong && t != nil
                Text(t?.ch ?? "")
                    .bvFont(22, .heavy).foregroundStyle(ok ? Theme.greenInk : (bad ? Theme.redInk : Theme.ink))
                    .frame(minWidth: 28, maxWidth: 44, minHeight: 52)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(ok ? Theme.greenL : (bad ? Theme.redL : Theme.snow)))
                    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(ok ? Theme.green : (bad ? Theme.red : (t == nil ? Theme.swan : Theme.purpleB)), lineWidth: 2.5))
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement()
        .accessibilityLabel("Bisher gelegt: " + (placed.isEmpty ? "nichts" : placed.compactMap { id in tiles.first(where: { $0.id == id })?.ch }.joined(separator: " ")))
    }

    private var tilesView: some View {
        FlowLayout(spacing: 8, lineSpacing: 8, alignment: .center) {
            ForEach(tiles) { t in
                let used = placed.contains(t.id)
                Button { place(t) } label: {
                    Text(t.ch).bvFont(24, .heavy).foregroundStyle(used ? Theme.hare : Theme.purpleInk)
                        .frame(width: 48, height: 52)
                        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(used ? Theme.polar : Theme.purpleL))
                        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(used ? Theme.swan : Theme.purpleB, lineWidth: 2.5))
                        .opacity(used ? 0.5 : 1)
                }
                .buttonStyle(PressableStyle(scale: 0.94))
                .disabled(used || solved || wrong)
                .accessibilityLabel("Buchstabe \(t.ch)" + (used ? ", schon gelegt" : ""))
            }
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: Ablauf

    private func setup() {
        cards = Array(pool.cards.shuffled().prefix(rounds))
        startRound()
    }

    private func startRound() {
        guard card != nil else { return }
        let w = word
        var t = w.enumerated().map { Tile(id: $0.offset, ch: $0.element) }
        if Set(w).count > 1 {
            var tries = 0
            repeat { t.shuffle(); tries += 1 } while t.map({ $0.ch }) == w && tries < 20
        } else {
            t.shuffle()
        }
        tiles = t
        placed = []
        hinted = false
        solved = false
        wrong = false
    }

    private func place(_ t: Tile) {
        if solved || wrong || placed.contains(t.id) || placed.count >= word.count { return }
        services.feedback.play(.tap)
        placed.append(t.id)
        if placed.count == word.count { check() }
    }

    private func removeLast() {
        if solved || placed.isEmpty { return }
        services.feedback.play(.tap)
        placed.removeLast()
        wrong = false
    }

    private func current() -> [String] { return placed.compactMap { id in tiles.first(where: { $0.id == id })?.ch } }

    private func check() {
        let ok = current() == word
        if ok {
            solved = true
            services.feedback.play(.correct)
            if hinted { hintedCount += 1 } else { clean += 1 }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 850_000_000)
                advance()
            }
        } else {
            wrong = true
            services.feedback.play(.wrong)
            if !reduceMotion { withAnimation(.linear(duration: 0.4)) { shake += 1 } }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 700_000_000)
                if wrong {
                    wrong = false
                    placed = []
                }
            }
        }
    }

    /// Hinweis: behält den richtigen Anfang und legt den nächsten Buchstaben.
    private func giveHint() {
        if solved { return }
        services.feedback.play(.tap)
        hinted = true
        wrong = false
        let w = word
        let have = current()
        var good = 0
        while good < have.count && good < w.count && have[good] == w[good] { good += 1 }
        placed = Array(placed.prefix(good))
        if good >= w.count { return }
        let want = w[good]
        if let t = tiles.first(where: { $0.ch == want && !placed.contains($0.id) }) {
            placed.append(t.id)
            if placed.count == w.count { check() }
        }
    }

    private func advance() {
        if round + 1 >= cards.count {
            finish()
        } else {
            round += 1
            startRound()
        }
    }

    private func finish() {
        let xp = clean * 3 + hintedCount
        let total = cards.count
        onFinish(GameOutcome(score: xp, xp: xp,
                             stats: [GameStat(label: "XP", value: "+\(xp)", tint: Theme.gold, ink: Theme.goldInk),
                                     GameStat(label: "Ohne Hinweis", value: "\(clean) von \(total)", tint: Theme.greenB, ink: Theme.greenInk),
                                     GameStat(label: "Mit Hinweis", value: "\(hintedCount)", tint: Theme.blueT, ink: Theme.blueInk)],
                             title: { _ in "Alle Wörter gelegt" },
                             text: { _ in clean == total ? "Kein Hinweis gebraucht. Stark." : "Mit etwas Hilfe geschafft. Beim nächsten Mal noch ohne." }))
    }
}

/// Wackeln bei falscher Reihenfolge (ruhig, nur seitlich).
struct ShakeEffect: ViewModifier, Animatable {
    var amount: CGFloat
    var animatableData: CGFloat {
        get { amount }
        set { amount = newValue }
    }
    func body(content: Content) -> some View {
        content.offset(x: 8 * sin(amount * .pi * 4))
    }
}
