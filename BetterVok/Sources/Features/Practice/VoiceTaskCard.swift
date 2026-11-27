import SwiftUI

// ============================================================================
// Aufgaben-Karten im Sprachmodus: Auswahl, Eingabe, Paare zuordnen.
// Antworten gehen über voice.answer(turnID:choice:text:pairs:) an den Sprachchat.
// ============================================================================

@MainActor struct VoiceTaskCard: View {
    let task: VoiceTask
    let enabled: Bool
    let onAnswer: (_ choice: String?, _ text: String?, _ pairs: [[String]]?) -> Void

    @State private var chosen: String? = nil
    @State private var typed = ""
    @State private var sent = false
    @State private var rightOrder: [Int] = []
    @State private var leftSel: Int? = nil
    @State private var assign: [Int: Int] = [:]     // links (Index) -> rechts (Index)

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            switch task {
            case .choice(let prompt, let options): choiceCard(prompt, options)
            case .input(let prompt, let placeholder): inputCard(prompt, placeholder)
            case .pair(let prompt, let pairs): pairCard(prompt, pairs)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
        .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(Theme.blueB, lineWidth: 2.5))
        .opacity(enabled || sent ? 1 : 0.7)
    }

    // MARK: Auswahl

    private func choiceCard(_ prompt: String, _ options: [String]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(prompt).bvFont(17, .heavy).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            ForEach(options, id: \.self) { o in
                GameTile(text: o, state: chosen == o ? .selected : .normal, minHeight: 52, action: {
                    if !enabled || chosen != nil { return }
                    chosen = o
                    sent = true
                    onAnswer(o, nil, nil)
                })
            }
        }
    }

    // MARK: Eingabe

    private func inputCard(_ prompt: String, _ placeholder: String) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(prompt).bvFont(17, .heavy).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            if sent {
                Text(typed).bvFont(17, .bold).foregroundStyle(Theme.wolf)
            } else {
                BVField(placeholder: placeholder, text: $typed, autocorrect: false, submit: { sendTyped() })
                ChunkyButton("Senden", small: true, wide: true, action: { sendTyped() })
                    .disabled(!enabled || typed.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
    }

    private func sendTyped() {
        let t = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        if !enabled || t.isEmpty || sent { return }
        sent = true
        onAnswer(nil, t, nil)
    }

    // MARK: Paare

    private static let pairColors: [Color] = [Theme.blueT, Theme.purpleB, Theme.greenB, Theme.flame, Theme.gold, Theme.heart, Theme.blueD, Theme.purple]

    private func pairColor(_ i: Int) -> Color { return VoiceTaskCard.pairColors[i % VoiceTaskCard.pairColors.count] }

    private func pairCard(_ prompt: String, _ pairs: [[String]]) -> some View {
        let n = pairs.count
        let order = rightOrder.count == n ? rightOrder : Array(0..<n)
        return VStack(alignment: .leading, spacing: 10) {
            Text(prompt).bvFont(17, .heavy).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            HStack(alignment: .top, spacing: 10) {
                VStack(spacing: 8) {
                    ForEach(0..<n, id: \.self) { i in
                        pairTile(pairs[i].first ?? "", color: assign[i] != nil ? pairColor(i) : nil, selected: leftSel == i) { tapLeft(i) }
                    }
                }
                VStack(spacing: 8) {
                    ForEach(order, id: \.self) { j in
                        let owner = assign.first(where: { $0.value == j })?.key
                        pairTile(pairs[j].count > 1 ? pairs[j][1] : "", color: owner.map { pairColor($0) }, selected: false) { tapRight(j) }
                    }
                }
            }
            if !sent {
                ChunkyButton("Abschicken", small: true, wide: true, action: { submitPairs(pairs) })
                    .disabled(!enabled || assign.count < n)
            }
        }
        .onAppear {
            if rightOrder.count != n { rightOrder = Array(0..<n).shuffled() }
        }
    }

    private func pairTile(_ text: String, color: Color?, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(text).bvFont(16, .heavy).foregroundStyle(Theme.ink)
                .multilineTextAlignment(.center).minimumScaleFactor(0.7)
                .padding(6)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(selected ? Theme.blueL : (color != nil ? color!.opacity(0.18) : Theme.snow)))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(selected ? Theme.blueB : (color ?? Theme.swan), lineWidth: 2.5))
        }
        .buttonStyle(PressableStyle(scale: 0.97))
        .disabled(sent || !enabled)
        .accessibilityLabel(text + (color != nil ? ", zugeordnet" : "") + (selected ? ", ausgewählt" : ""))
    }

    private func tapLeft(_ i: Int) {
        if assign[i] != nil { assign[i] = nil; leftSel = nil; return }
        leftSel = leftSel == i ? nil : i
    }

    private func tapRight(_ j: Int) {
        if let owner = assign.first(where: { $0.value == j })?.key {
            assign[owner] = nil
            return
        }
        if let l = leftSel {
            assign[l] = j
            leftSel = nil
        }
    }

    private func submitPairs(_ pairs: [[String]]) {
        if sent || assign.count < pairs.count { return }
        sent = true
        var out: [[String]] = []
        for i in 0..<pairs.count {
            if let j = assign[i] { out.append([pairs[i].first ?? "", pairs[j].count > 1 ? pairs[j][1] : ""]) }
        }
        onAnswer(nil, nil, out)
    }
}
