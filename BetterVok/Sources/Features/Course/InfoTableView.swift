import SwiftUI

// ============================================================================
// Info-Tabelle (v3): alles, was aus den Fotos gelesen und analysiert wurde, als ordentliche Tabelle.
// Sortierbar (wie im Buch, A–Z, Wortart), Spalten je Fach, gruppiert nach Einheit, Wissens-Einträge darunter,
// unten das ehrliche Protokoll (zwei Lesungen und vier Analysen je Foto).
// ============================================================================

@MainActor struct InfoTableView: View {
    let table: InfoTable
    var title: String = "Info-Tabelle"
    @Environment(\.dismiss) private var dismiss
    @State private var sort: InfoSort = .source
    @State private var query = ""

    private var rows: [InfoRow] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        let all = InfoTableBuilder.sorted(table.rows, by: sort)
        if q.isEmpty { return all }
        return all.filter { $0.a.lowercased().contains(q) || $0.b.lowercased().contains(q) || ($0.note ?? "").lowercased().contains(q) }
    }

    /// Breite je Spalte (erste zwei breit, Rest schmal).
    private func width(_ i: Int) -> CGFloat { return i == 0 ? 190 : (i == 1 ? 210 : (table.columns[i] == "Hinweis" ? 200 : 120)) }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).bvFont(20, .heavy, relativeTo: .title3).foregroundStyle(Theme.ink)
                    Text("\(table.rows.count) Einträge" + (table.facts.isEmpty ? "" : " · \(table.facts.count) Merksätze") + (table.madeByAI ? " · von der KI geprüft" : " · ohne KI"))
                        .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
                }
                Spacer()
                Button { dismiss() } label: {
                    ArtIcon.ic("x", 22, tint: Theme.wolf).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(scale: 0.9))
                .accessibilityLabel("Schließen")
            }
            .padding(.horizontal, 16).frame(minHeight: 60)

            HStack(spacing: 8) {
                ForEach(InfoSort.allCases) { s in
                    Button { withAnimation(.settle) { sort = s } } label: {
                        Text(s.title).bvFont(14, .heavy, relativeTo: .footnote)
                            .foregroundStyle(sort == s ? Color.white : Theme.ink)
                            .padding(.horizontal, 14).frame(minHeight: 38)
                            .background(Capsule().fill(sort == s ? Theme.green : Theme.polar))
                    }
                    .buttonStyle(PressableStyle(scale: 0.95))
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16)
            TextField("Suchen", text: $query)
                .bvFont(16, .bold)
                .padding(.horizontal, 14).frame(minHeight: 46)
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
                .padding(.horizontal, 16).padding(.vertical, 8)

            ScrollView([.vertical]) {
                VStack(alignment: .leading, spacing: Space.m) {
                    ScrollView(.horizontal, showsIndicators: true) {
                        VStack(alignment: .leading, spacing: 0) {
                            headerRow
                            ForEach(Array(rows.enumerated()), id: \.element.id) { i, r in
                                if sort == .source && (i == 0 || rows[i - 1].unit != r.unit) && !r.unit.isEmpty {
                                    Text(r.unit).bvFont(13, .black, relativeTo: .caption).foregroundStyle(Theme.greenInk)
                                        .padding(.horizontal, 12).padding(.top, 12).padding(.bottom, 4)
                                }
                                dataRow(r, odd: i % 2 == 1)
                            }
                        }
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
                        .clipShape(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous))
                        .padding(.horizontal, 16)
                    }
                    if !table.facts.isEmpty { factsBlock }
                    if !table.analysis.isEmpty { protocolBlock }
                }
                .padding(.bottom, 30)
            }
        }
        .background(Theme.paper.ignoresSafeArea())
    }

    private var headerRow: some View {
        HStack(spacing: 0) {
            ForEach(Array(table.columns.enumerated()), id: \.offset) { i, c in
                Text(c.uppercased()).bvFont(12, .black, relativeTo: .caption2).foregroundStyle(.white).tracking(0.5)
                    .frame(width: width(i), alignment: .leading)
                    .padding(.horizontal, 10).padding(.vertical, 10)
            }
        }
        .background(Theme.green)
    }

    private func dataRow(_ r: InfoRow, odd: Bool) -> some View {
        HStack(alignment: .top, spacing: 0) {
            ForEach(Array(table.columns.enumerated()), id: \.offset) { i, c in
                let v = InfoTableBuilder.cell(r, column: c)
                Text(v.isEmpty ? "–" : v)
                    .bvFont(i == 0 ? 16 : 15, i == 0 ? .heavy : .bold, relativeTo: .body)
                    .foregroundStyle(v.isEmpty ? Theme.swan : (i == 0 ? Theme.ink : Theme.eel))
                    .frame(width: width(i), alignment: .leading)
                    .padding(.horizontal, 10).padding(.vertical, 9)
                    .textSelection(.enabled)
            }
        }
        .background(odd ? Theme.polar.opacity(0.55) : Color.clear)
        .accessibilityElement(children: .combine)
    }

    private var factsBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Merksätze und Regeln").bvFont(17, .heavy).foregroundStyle(Theme.ink)
            ForEach(table.facts) { f in
                VStack(alignment: .leading, spacing: 3) {
                    Text(f.term).bvFont(16, .heavy).foregroundStyle(Theme.blueInk)
                    Text(f.info).bvFont(15, .bold).foregroundStyle(Theme.eel)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.blueL))
            }
        }
        .padding(.horizontal, 16)
    }

    private var protocolBlock: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("So wurde gelesen").bvFont(17, .heavy).foregroundStyle(Theme.ink)
            Text("Jedes Foto: 2 Lesungen (Original und aufbereitet), dann 4 Analysen (Aufbau, Sprachen, Inhalt, KI-Blick).")
                .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            ForEach(table.analysis, id: \.self) { line in
                HStack(alignment: .top, spacing: 8) {
                    ArtIcon.il("scan", 22)
                    Text(line).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.eel)
                }
            }
        }
        .padding(.horizontal, 16)
    }
}
