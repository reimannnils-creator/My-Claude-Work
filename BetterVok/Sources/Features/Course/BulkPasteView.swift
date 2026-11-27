import SwiftUI
import UIKit

// ============================================================================
// Mehrere Wörter auf einmal einfügen: eine Zeile je Paar. Der Parser ist derselbe wie beim Kurs-Bau ohne KI (PairParser).
// ============================================================================

@MainActor struct BulkPasteView: View {
    let courseID: String

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @Environment(\.dismiss) private var dismiss

    @State private var text = ""
    @State private var targetID = ""          // "" = neue Einheit
    @State private var swapSides = false

    private var course: Course? { return store.course(id: courseID) }

    var body: some View {
        PageScaffold(title: "Wörter einfügen") {
            if let c = course {
                content(c)
            } else {
                EmptyStateView(kind: .piks, mood: .think, title: "Kurs nicht gefunden", message: "Dieser Kurs existiert nicht mehr.")
            }
        }
        .onAppear {
            if targetID.isEmpty, let last = course?.units.last { targetID = last.id }
        }
    }

    @ViewBuilder
    private func content(_ c: Course) -> some View {
        let sb = store.subject(id: c.subj)
        let parsed = PairParser.parse(text)
        let rows = parsed.rows.map { swapSides ? PairParser.Row(a: $0.b, b: $0.a) : $0 }

        Text("Pro Zeile ein Paar: \(sb.labelA) und \(sb.labelB), getrennt durch Tabulator, – , =, →, ; , | oder Doppelpunkt.")
            .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)

        SettingsGroup(title: "Wohin?") {
            FlowLayout(spacing: 8, lineSpacing: 8) {
                ForEach(c.units) { u in
                    BVChip(title: u.title.isEmpty ? "Einheit" : u.title, selected: targetID == u.id) { targetID = u.id }
                }
                BVChip(title: "Neue Einheit", selected: targetID.isEmpty, icon: nil) { targetID = "" }
            }
        }

        SettingsGroup(title: "Liste") {
            BVTextArea(placeholder: "house = Haus\ndog = Hund\ncat = Katze", text: $text, minHeight: 170)
            ChunkyButton(tone: .white, small: true, wide: true, action: { paste() }) { Text("Aus Zwischenablage einfügen") }
            BVToggleRow(title: "Seiten tauschen", detail: "\(sb.labelB) steht links, \(sb.labelA) rechts", isOn: $swapSides)
        }

        if !text.bvTrimmed.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                if rows.isEmpty {
                    NoticeCard(style: .warn, text: "Ich erkenne noch kein Paar.", detail: "Prüfe, ob in jeder Zeile ein Trenner steht.")
                } else {
                    NoticeCard(style: .good, text: "\(Fmt.plural(rows.count, "Paar", "Paare")) erkannt" + (parsed.skipped > 0 ? ", \(Fmt.plural(parsed.skipped, "Zeile", "Zeilen")) übersprungen." : "."))
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(rows.prefix(5).indices, id: \.self) { i in
                            HStack(spacing: 8) {
                                Text(rows[i].a).bvFont(15, .heavy).foregroundStyle(Theme.ink).lineLimit(1)
                                ArtIcon.ic("caret", 12, tint: Theme.hare).rotationEffect(.degrees(-90))
                                Text(rows[i].b).bvFont(15, .bold).foregroundStyle(Theme.wolf).lineLimit(1)
                                Spacer(minLength: 0)
                            }
                        }
                        if rows.count > 5 { Text("… und \(rows.count - 5) weitere").bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.hare) }
                    }
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.polar))
                }
            }
        }

        ChunkyButton(rows.isEmpty ? "Hinzufügen" : "\(Fmt.plural(rows.count, "Karte", "Karten")) hinzufügen", wide: true, action: { add(rows, to: c) })
            .disabled(rows.isEmpty)
    }

    private func paste() {
        if let t = UIPasteboard.general.string, !t.bvTrimmed.isEmpty {
            text = text.bvTrimmed.isEmpty ? t : text + "\n" + t
        } else {
            router.toast("In der Zwischenablage liegt kein Text.")
        }
    }

    private func add(_ rows: [PairParser.Row], to c: Course) {
        if rows.isEmpty { return }
        var n = c
        let cards: [Card] = rows.map { r in
            var card = CardFactory.blank()
            card.a = r.a
            card.b = r.b
            return card
        }
        if let i = n.units.firstIndex(where: { $0.id == targetID }) {
            n.units[i].cards.append(contentsOf: cards)
        } else {
            n.units.append(CourseUnit(id: "u" + String(UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "").prefix(12)),
                                      title: "Eingefügt", cards: cards))
        }
        store.updateCourse(n)
        router.toast(cards.count == 1 ? "1 Karte hinzugefügt." : "\(cards.count) Karten hinzugefügt.")
        dismiss()
    }
}
