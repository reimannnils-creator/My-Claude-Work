import SwiftUI

// ============================================================================
// Liga und Ranglisten. ALLES SIMULIERT: Namen und Zahlen außer den eigenen sind erfunden.
// Echte Ranglisten brauchen später einen Server, das steht auch auf dem Bildschirm.
// ============================================================================

@MainActor struct LeagueView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @State private var board: BoardKind = .league
    @State private var ladder = false

    private var isLeague: Bool { return board == .league }
    private var unit: String { return board == .serie ? "Tage" : "XP" }

    var body: some View {
        let rows = store.boardRows(board)
        let tier = store.leagueTier
        let topTier = tier >= store.tiers.count - 1
        let bottomTier = tier == 0
        let myIndex = rows.firstIndex(where: { $0.me }) ?? 0
        return ScrollView {
            VStack(spacing: 14) {
                head(rows: rows, myIndex: myIndex, tier: tier)
                BVSegmented(options: [(value: BoardKind.league, title: "Liga"), (value: BoardKind.serie, title: "Serie"), (value: BoardKind.xp, title: "Gesamt")], selection: $board)
                Text(subtitle(topTier: topTier, bottomTier: bottomTier)).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if isLeague && !topTier { zone(up: true, text: "Aufstieg: Plätze 1 bis 10") }
                if rows.count >= 3 { podium(rows) }
                list(rows, topTier: topTier, bottomTier: bottomTier)
                note
            }
            .padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 24)
            .bvColumn(Theme.column)
        }
        .sheet(isPresented: $ladder) { LadderSheet() }
        .onAppear {
            if let r = store.leagueResult { router.present(.leaguePromotion(r)) }
        }
    }

    private func subtitle(topTier: Bool, bottomTier: Bool) -> String {
        switch board {
        case .league: return topTier ? "Höchste Liga: Bleib in den Top 10." : (bottomTier ? "Die Top 10 steigen auf." : "Die Top 10 steigen auf, die letzten 5 ab.")
        case .serie: return "Wer lernt die meisten Tage am Stück?"
        case .xp: return "Alle XP seit dem Start."
        }
    }

    // MARK: Kopf

    private func head(rows: [LeagueRow], myIndex: Int, tier: Int) -> some View {
        let name = store.tiers.indices.contains(tier) ? store.tiers[tier].name : ""
        let d = store.daysLeftWeek
        return HStack(spacing: 14) {
            Button { ladder = true } label: {
                ArtIcon.tier(tier, 64).frame(width: 76, height: 84).contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.94))
            .accessibilityLabel("Alle Ligen ansehen, deine Liga: \(name)")
            VStack(alignment: .leading, spacing: 3) {
                Text("\(name)-Liga").bvDisplay(28, relativeTo: .title).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                Text("Platz \(myIndex + 1) von \(rows.count) · \(Fmt.n(store.leagueXP)) XP").bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                HStack(spacing: 4) {
                    ArtIcon.ic("clock", 15, tint: Theme.orangeInk)
                    Text("Noch \(Fmt.plural(d, "Tag", "Tage"))").bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(Theme.orangeInk)
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Zonen

    private func zone(up: Bool, text: String) -> some View {
        HStack(spacing: 6) {
            ArtIcon.ic(up ? "up" : "down", 16, tint: up ? Theme.greenInk : Theme.redInk)
            Text(text).bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(up ? Theme.greenInk : Theme.redInk)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(up ? Theme.greenL : Theme.redL))
        .accessibilityElement(children: .combine)
    }

    // MARK: Podium

    private func podium(_ rows: [LeagueRow]) -> some View {
        HStack(alignment: .bottom, spacing: 8) {
            podiumSlot(rows[1], place: 2, height: 64, color: Theme.hare)
            podiumSlot(rows[0], place: 1, height: 92, color: Theme.gold)
            podiumSlot(rows[2], place: 3, height: 48, color: Theme.woodD)
        }
        .padding(.top, 6)
        .accessibilityElement(children: .contain)
    }

    private func podiumSlot(_ r: LeagueRow, place: Int, height: CGFloat, color: Color) -> some View {
        VStack(spacing: 4) {
            if place == 1 { ArtIcon.il("crown", 26) } else { Color.clear.frame(height: 26) }
            ArtIcon.avatar(r.avatar, place == 1 ? 56 : 46)
            Text(displayName(r)).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(r.me ? Theme.greenInk : Theme.ink).lineLimit(1).minimumScaleFactor(0.7)
            Text("\(Fmt.n(r.xp)) \(unit)").bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).lineLimit(1)
            Text("\(place)").bvDisplay(24).foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: height)
                .background(UnevenRoundedRectangle(topLeadingRadius: 14, bottomLeadingRadius: 0, bottomTrailingRadius: 0, topTrailingRadius: 14, style: .continuous).fill(color))
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 6)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(r.me ? Theme.greenL.opacity(0.7) : Color.clear))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Platz \(place): \(displayName(r)), \(Fmt.n(r.xp)) \(unit)")
    }

    private func displayName(_ r: LeagueRow) -> String { return r.name + (r.me && r.name != "Du" ? " (du)" : "") }

    // MARK: Liste

    private func list(_ rows: [LeagueRow], topTier: Bool, bottomTier: Bool) -> some View {
        VStack(spacing: 0) {
            ForEach(3..<max(3, rows.count), id: \.self) { i in
                let r = rows[i]
                if isLeague && !bottomTier && i == 25 {
                    zone(up: false, text: "Abstieg: Plätze 26 bis 30").padding(8)
                }
                row(r, index: i, up: isLeague && !topTier && i < 10, down: isLeague && !bottomTier && i >= 25)
            }
        }
        .bvCard()
    }

    private func row(_ r: LeagueRow, index: Int, up: Bool, down: Bool) -> some View {
        HStack(spacing: 10) {
            Text("\(index + 1)").bvFont(16, .heavy).foregroundStyle(up ? Theme.greenInk : (down ? Theme.redInk : Theme.wolf)).frame(width: 30)
            ArtIcon.avatar(r.avatar, 38)
            Text(displayName(r)).bvFont(16, .heavy).foregroundStyle(Theme.ink).lineLimit(1)
            Spacer(minLength: 6)
            Text("\(Fmt.n(r.xp)) \(unit)").bvFont(15, .heavy).foregroundStyle(Theme.wolf).monospacedDigit()
        }
        .padding(.horizontal, 12)
        .frame(minHeight: 54)
        .background(r.me ? Theme.greenL : Color.clear)
        .overlay(alignment: .leading) {
            Rectangle().fill(up ? Theme.greenB : (down ? Theme.red : Color.clear)).frame(width: 4)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Platz \(index + 1): \(displayName(r)), \(Fmt.n(r.xp)) \(unit)" + (r.me ? ", das bist du" : ""))
    }

    private var note: some View {
        HStack(alignment: .top, spacing: 8) {
            ArtIcon.ic("info", 18, tint: Theme.hare)
            Text("Simuliert: Alle Namen und Zahlen außer deinen sind erfunden. Echte Ranglisten brauchen später einen Server.")
                .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }
}

// MARK: - Alle Ligen

@MainActor struct LadderSheet: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let cur = store.leagueTier
        let n = store.tiers.count
        return ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    SheetHeader(title: "Alle Ligen", subtitle: "\(n) Stufen von \(store.tiers.first?.name ?? "Bronze") bis \(store.tiers.last?.name ?? "Diamant"). Jede Woche steigen die Top 10 auf.")
                    VStack(spacing: 0) {
                        ForEach(Array((0..<n).reversed()), id: \.self) { i in
                            let t = store.tiers[i]
                            HStack(spacing: 12) {
                                ArtIcon.tier(i, 40).opacity(i > cur ? 0.45 : 1).saturation(i > cur ? 0 : 1)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text("\(t.name)-Liga").bvFont(17, .heavy).foregroundStyle(i > cur ? Theme.hare : Theme.ink)
                                    if !t.desc.isEmpty { Text(t.desc).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf) }
                                }
                                Spacer(minLength: 6)
                                Text(i == cur ? "Deine Liga" : (i < cur ? "Geschafft" : "Gesperrt")).bvFont(13, .heavy, relativeTo: .footnote)
                                    .foregroundStyle(i == cur ? Theme.greenInk : Theme.wolf)
                            }
                            .padding(.horizontal, 12).frame(minHeight: 64)
                            .background(i == cur ? Theme.greenL : Color.clear)
                            .id(i)
                            .accessibilityElement(children: .combine)
                            .accessibilityAddTraits(i == cur ? .isSelected : [])
                        }
                    }
                    .bvCard()
                    Text("Die Ligen sind simuliert.").bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.hare)
                }
                .padding(20)
            }
            .onAppear { proxy.scrollTo(cur, anchor: .center) }
        }
        .bvSheetStyle([.large])
        .bvScreen()
    }
}
