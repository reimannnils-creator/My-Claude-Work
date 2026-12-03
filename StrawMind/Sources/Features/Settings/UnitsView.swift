import SwiftUI

/// Balken für Einheiten (heute oder diese Woche).
struct UnitsMeter: View {
    var title: String
    var item: UsageItem?

    var body: some View {
        let used = item?.used ?? 0
        let limit = item?.limit
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).font(.subheadline)
                Spacer()
                if let limit {
                    Text("\(Int(used)) von \(Int(limit)) E")
                        .font(.subheadline.monospacedDigit())
                        .foregroundStyle(Brand.ink2)
                } else {
                    Text("\(Int(used)) E · unbegrenzt").font(.subheadline.monospacedDigit()).foregroundStyle(Brand.ink2)
                }
            }
            if let limit, limit > 0 {
                GeometryReader { g in
                    let f = min(1, used / limit)
                    ZStack(alignment: .leading) {
                        Capsule().fill(Brand.fill)
                        Capsule()
                            .fill(f >= 1 ? AnyShapeStyle(Brand.berry) : AnyShapeStyle(LinearGradient(colors: [Brand.lemon, Brand.lightYellow], startPoint: .leading, endPoint: .trailing)))
                            .overlay(Capsule().stroke(Brand.line, lineWidth: 0.5))
                            .frame(width: max(6, g.size.width * f))
                    }
                }
                .frame(height: 8)
                Text(remaining(used: used, limit: limit))
                    .font(.caption2)
                    .foregroundStyle(Brand.ink3)
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }

    private func remaining(used: Double, limit: Double) -> String {
        let left = max(0, Int(limit - used))
        return left == 0 ? "Aufgebraucht" : "Noch \(left) Einheiten"
    }
}

/// „Was kostet was“: Einheiten je Aktion, Tages- und Wochenlimit, Verbrauch dieser Woche.
struct UnitsView: View {
    @Environment(AppModel.self) private var app

    private let kindLabels: [String: String] = [
        "chat": "Chat", "image": "Bilder", "video": "Videos", "research": "Recherchen", "speech": "Vorlesen", "music": "Musik", "podcast": "Podcasts",
        "agent": "Agent", "app_edit": "Apps", "slide_edit": "Präsentationen", "widget_html": "Widgets", "ask": "Kurzbefehle", "tournament": "KI-Turniere", "delegate": "Hilfsagenten",
    ]

    var body: some View {
        List {
            Section {
                UnitsMeter(title: "Heute", item: app.unitsDay)
                UnitsMeter(title: "Diese Woche", item: app.unitsWeek)
            } footer: {
                Text("Im \(app.planLabel)-Plan: \(app.me?.units?.day_limit ?? 0) Einheiten pro Tag, \(app.me?.units?.week_limit ?? 0) pro Woche (vier Tageslimits). Eine Aufgabe startet, solange das Tageslimit nicht erreicht ist und die Woche sie noch deckt. Neue Woche: montags.")
            }
            let used = weekKinds
            if !used.isEmpty {
                Section("Diese Woche verbraucht") {
                    ForEach(used, id: \.0) { k, v in
                        LabeledContent(kindLabels[k] ?? k, value: "\(Int(v)) E")
                    }
                }
            }
            ForEach(groups, id: \.0) { group, rows in
                Section(group) {
                    ForEach(rows) { r in
                        HStack {
                            Text(r.label).font(.subheadline)
                            Spacer()
                            Text(r.note ?? "\(r.units)")
                                .font(.subheadline.monospacedDigit())
                                .foregroundStyle(Brand.ink)
                                .padding(.horizontal, 8).padding(.vertical, 2)
                                .background(Brand.lightYellow.opacity(0.8), in: Capsule())
                            Text("E").font(.caption2).foregroundStyle(Brand.ink3)
                        }
                    }
                }
            }
        }
        .brandListBackground()
        .navigationTitle("Was kostet was")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await app.refreshMe() }
    }

    private var weekKinds: [(String, Double)] {
        (app.me?.usage ?? [:])
            .filter { $0.key.hasPrefix("kind_") && ($0.value.used ?? 0) > 0 }
            .map { (String($0.key.dropFirst(5)), $0.value.used ?? 0) }
            .sorted { $0.1 > $1.1 }
    }

    private var groups: [(String, [UnitTable.Row])] {
        let rows = app.me?.units?.rows ?? []
        var order: [String] = []
        var map: [String: [UnitTable.Row]] = [:]
        for r in rows {
            if map[r.group] == nil { order.append(r.group) }
            map[r.group, default: []].append(r)
        }
        return order.map { ($0, map[$0] ?? []) }
    }
}
