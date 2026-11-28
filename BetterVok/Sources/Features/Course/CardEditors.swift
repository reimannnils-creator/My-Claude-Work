import SwiftUI

// ============================================================================
// Bearbeiten von Karten und Einheiten (Vorschau und Kurs-Editor teilen sich diese Bausteine).
// ============================================================================

extension String {
    var bvTrimmed: String { return trimmingCharacters(in: .whitespacesAndNewlines) }
}

enum CardFactory {
    static func blank() -> Card { return Card(id: "c" + UUID().uuidString.prefix(8).lowercased(), a: "", b: "") }
    static func blankUnit(title: String) -> CourseUnit {
        return CourseUnit(id: "u" + UUID().uuidString.prefix(8).lowercased(), title: title, cards: [blank()])
    }
}

/// Eine Karte bearbeiten: Begriff, Erklärung, auf Wunsch Beispielsatz, Übersetzung, Eselsbrücke.
@MainActor struct CardEditRow: View {
    @Binding var card: Card
    let labelA: String
    let labelB: String
    var issue: DraftIssue? = nil
    var onDelete: () -> Void
    var onApplySuggestion: (() -> Void)? = nil
    var onDismissIssue: (() -> Void)? = nil

    @State private var more = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let i = issue {
                issueBanner(i)
            }
            field(labelA, text: $card.a)
            field(labelB, text: $card.b)
            if more {
                field("Beispielsatz", text: Binding(get: { (card.ex ?? []).first ?? "" }, set: { setEx(0, $0) }))
                field("Übersetzung des Beispiels", text: Binding(get: { (card.ex ?? []).count > 1 ? card.ex![1] : "" }, set: { setEx(1, $0) }))
                field("Eselsbrücke", text: Binding(get: { card.mnemonic ?? "" }, set: { card.mnemonic = $0.isEmpty ? nil : $0 }))
            }
            HStack {
                Button(more ? "Weniger" : "Beispiel und Eselsbrücke") { withAnimation(.easeOut(duration: 0.15)) { more.toggle() } }
                    .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.blueInk).frame(minHeight: 44)
                Spacer()
                Button(role: .destructive, action: onDelete) {
                    HStack(spacing: 4) {
                        ArtIcon.ic("trash", 18, tint: Theme.redInk)
                        Text("Löschen").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.redInk)
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .accessibilityLabel("Karte löschen")
            }
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
        .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(issue == nil ? Color.clear : Theme.gold, lineWidth: 2))
        .liftSmall()
    }

    private func setEx(_ i: Int, _ v: String) {
        var ex = card.ex ?? ["", ""]
        while ex.count < 2 { ex.append("") }
        ex[i] = v
        card.ex = (ex[0].isEmpty && ex[1].isEmpty) ? nil : ex
    }

    private func field(_ label: String, text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(label).bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            BVField(placeholder: label, text: text, capitalization: .never)
        }
    }

    private func issueBanner(_ i: DraftIssue) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top, spacing: 8) {
                ArtIcon.ic("info", 18, tint: Theme.goldInk)
                Text(i.message).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.goldInk)
                Spacer(minLength: 0)
            }
            HStack(spacing: 10) {
                if i.suggestion != nil, let a = onApplySuggestion {
                    Button("Vorschlag übernehmen", action: a)
                        .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.greenInk).frame(minHeight: 44)
                }
                if let d = onDismissIssue {
                    Button("Passt so", action: d)
                        .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf).frame(minHeight: 44)
                }
            }
        }
        .padding(10)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.goldL))
        .accessibilityElement(children: .combine)
    }
}

/// Eine Einheit mit allen Karten (Titel, Karten, „Karte hinzufügen“).
@MainActor struct UnitEditBlock: View {
    @Binding var unit: CourseUnit
    let labelA: String
    let labelB: String
    var issues: [DraftIssue] = []
    var startsOpen = false
    var onDeleteUnit: () -> Void
    var onApply: (DraftIssue) -> Void = { _ in }
    var onDismiss: (DraftIssue) -> Void = { _ in }

    @State private var isOpen = false
    @State private var didInit = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button {
                withAnimation(.easeOut(duration: 0.2)) { isOpen.toggle() }
            } label: {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(unit.title.isEmpty ? "Einheit ohne Titel" : unit.title).bvFont(18, .heavy).foregroundStyle(Theme.ink).multilineTextAlignment(.leading)
                        HStack(spacing: 8) {
                            Text(Fmt.plural(unit.cards.count, "Karte", "Karten")).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                            if !issues.isEmpty {
                                Pill(text: issues.count == 1 ? "1 Hinweis" : "\(issues.count) Hinweise", fg: Theme.goldInk, bg: Theme.goldL)
                            }
                        }
                    }
                    Spacer()
                    ArtIcon.ic("caret", 18, tint: Theme.wolf).rotationEffect(.degrees(isOpen ? 180 : 0))
                }
                .frame(minHeight: 56)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(unit.title), \(unit.cards.count) Karten, \(isOpen ? "aufgeklappt" : "zugeklappt")")

            if isOpen {
                BVField(placeholder: "Titel der Einheit", text: $unit.title, capitalization: .sentences)
                ForEach($unit.cards) { $card in
                    let cardID = card.id
                    let issue = issues.first(where: { $0.cardID == cardID })
                    CardEditRow(card: $card, labelA: labelA, labelB: labelB, issue: issue,
                                onDelete: { unit.cards.removeAll { $0.id == cardID } },
                                onApplySuggestion: issue == nil ? nil : { if let i = issue { onApply(i) } },
                                onDismissIssue: issue == nil ? nil : { if let i = issue { onDismiss(i) } })
                }
                HStack {
                    ChunkyButton(tone: .white, small: true, action: { unit.cards.append(CardFactory.blank()) }, label: { Text("Karte hinzufügen") })
                    Spacer()
                    Button(role: .destructive, action: onDeleteUnit) {
                        Text("Einheit löschen").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.redInk).frame(minHeight: 44)
                    }
                }
            }
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.polar))
        .onAppear {
            if !didInit { didInit = true; isOpen = startsOpen || !issues.isEmpty }
        }
    }
}
