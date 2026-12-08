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

    /// Kopf: Reihe aller Liga-Abzeichen (erreichte farbig, die eigene groß und hüpfend, kommende als Schloss-Silhouette),
    /// darunter Liga-Name, Satz zur Woche und Restzeit in Rot.
    private func head(rows: [LeagueRow], myIndex: Int, tier: Int) -> some View {
        let name = store.tiers.indices.contains(tier) ? store.tiers[tier].name : ""
        let d = store.daysLeftWeek
        return VStack(spacing: 8) {
            Button { ladder = true } label: {
                ScrollViewReader { proxy in
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(alignment: .center, spacing: 14) {
                            ForEach(0..<max(1, store.tiers.count), id: \.self) { i in
                                tierBadge(i, current: tier)
                                    .id(i)
                            }
                        }
                        .padding(.horizontal, 30).padding(.vertical, 8)
                    }
                    .onAppear { proxy.scrollTo(tier, anchor: .center) }
                }
                .frame(height: 112)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Alle Ligen ansehen, deine Liga: \(name)")
            Text("\(name)-Liga").bvFont(24, .black, relativeTo: .title).foregroundStyle(Theme.eel).accessibilityAddTraits(.isHeader)
            HStack(spacing: 6) {
                ArtIcon.ic("clock", 16, tint: Theme.redD)
                Text("Noch \(Fmt.plural(d, "Tag", "Tage"))").bvFont(17, .black, relativeTo: .subheadline).foregroundStyle(Theme.redD)
            }
            if isLeague, myIndex < rows.count { gapCard(rows: rows, myIndex: myIndex) }
        }
        .frame(maxWidth: .infinity)
    }

    @State private var badgeBob = false

    private func tierBadge(_ i: Int, current: Int) -> some View {
        let here = i == current
        let reached = i <= current
        return ArtIcon.tier(i, here ? 84 : 50)
            .saturation(reached ? 1 : 0)
            .opacity(reached ? 1 : 0.35)
            .overlay {
                if !reached { ArtIcon(.raw("gl-lock"), size: 16, tint: Theme.hare) }
            }
            // aktuelle Liga schwebt: auf und ab, der Schatten darunter wird beim Hochgehen kleiner und blasser
            .offset(y: here && badgeBob ? -6 : 0)
            .background(alignment: .bottom) {
                if here {
                    Ellipse().fill(Color.black.opacity(badgeBob ? 0.05 : 0.1))
                        .frame(width: badgeBob ? 40 : 54, height: 8)
                        .offset(y: 10)
                }
            }
            .animation(here ? .easeInOut(duration: 1.3).repeatForever(autoreverses: true) : nil, value: badgeBob)
            .onAppear { if here { badgeBob = true } }
            .accessibilityHidden(true)
    }

    /// Ehrlicher Abstand aus der Tabelle: wie viele XP bis zum Platz darüber bzw. bis zur Aufstiegszone.
    private func gapCard(rows: [LeagueRow], myIndex: Int) -> some View {
        let me = rows[myIndex]
        let text: String
        if myIndex == 0 {
            text = rows.count > 1 ? "Du führst mit \(Fmt.n(me.xp - rows[1].xp))\u{00A0}XP Vorsprung." : "Du führst."
        } else {
            let above = rows[myIndex - 1]
            let need = max(1, above.xp - me.xp + 1)
            text = myIndex >= 10
                ? "Noch \(Fmt.n(max(1, rows[9].xp - me.xp + 1)))\u{00A0}XP bis zur Aufstiegszone."
                : "Noch \(Fmt.n(need))\u{00A0}XP bis Platz\u{00A0}\(myIndex)."   // geschützte Leerzeichen: „Platz 1“ bricht nie auseinander
        }
        return HStack(spacing: 12) {
            ArtIcon.avatar(10, 40)
            Text(text).bvFont(17, .black).foregroundStyle(Theme.eel).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Text("Platz \(myIndex + 1)").bvFont(15, .black).foregroundStyle(Theme.blue)
                .padding(.horizontal, 10).padding(.vertical, 6)
                .background(Capsule().fill(Theme.blueL))
        }
        .padding(14)
        .bvCard()
        .padding(.top, 8)
        .accessibilityElement(children: .combine)
    }

    /// Trenner wie Referenz 7510: „⬆ AUFSTIEGSZONE ⬆“ fett 17 pt grün (Abstieg rot), mittig zwischen den Plätzen.
    private func zone(up: Bool, text: String) -> some View {
        HStack(spacing: 8) {
            ArtIcon.ic(up ? "up" : "down", 16, tint: up ? Theme.greenInk : Theme.redD)
            Text(text.uppercased()).bvFont(17, .black, relativeTo: .footnote).tracking(0.4).foregroundStyle(up ? Theme.greenInk : Theme.redD)
            ArtIcon.ic(up ? "up" : "down", 16, tint: up ? Theme.greenInk : Theme.redD)
        }
        .frame(maxWidth: .infinity, minHeight: 44)
        .accessibilityElement(children: .combine)
    }

    // MARK: Tabelle

    private func list(_ rows: [LeagueRow], topTier: Bool, bottomTier: Bool) -> some View {
        VStack(spacing: 0) {
            ForEach(rows.indices, id: \.self) { i in
                let r = rows[i]
                if isLeague && !topTier && i == 10 && rows.count > 10 {
                    zone(up: true, text: "Aufstiegszone")
                }
                if isLeague && !bottomTier && i == 25 && rows.count > 25 {
                    zone(up: false, text: "Abstiegszone")
                }
                row(r, index: i, up: isLeague && !topTier && i < 10, down: isLeague && !bottomTier && i >= 25)
            }
        }
        .padding(.vertical, 6)
        .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(Theme.swan, lineWidth: Theme.border))
    }

    /// Farben der eigenen Zeile = Medaillenfarbe des Platzes (Referenz 7511), sonst Hellblau.
    private func meColors(_ place: Int) -> (Color, Color) {
        switch place {
        case 1: return (Theme.goldL, Theme.goldInk)
        case 2: return (Color(light: 0xE0EBF3, dark: 0x2B3A45), Color(light: 0x849FB5, dark: 0xB7CAD8))
        case 3: return (Color(light: 0xFBDEC5, dark: 0x3D2E22), Color(light: 0xD7975D, dark: 0xE8B07D))
        default: return (Theme.blueL, Theme.blue)
        }
    }

    private func medal(_ place: Int) -> some View {
        let c: (Color, Color) = place == 1 ? (Theme.gold, Theme.goldD) : (place == 2 ? (Color(hex: 0xC9D6E0), Color(hex: 0x849FB5)) : (Color(hex: 0xF0B888), Color(hex: 0xD7975D)))
        return ZStack {
            Circle().fill(c.1).offset(y: 2)
            Circle().fill(c.0)
            Text("\(place)").bvFont(15, .black).foregroundStyle(.white)
        }
        .frame(width: 30, height: 30)
    }

    private func row(_ r: LeagueRow, index: Int, up: Bool, down: Bool) -> some View {
        let place = index + 1
        let mc = meColors(place)
        return HStack(spacing: 14) {
            Group {
                if place <= 3 { RankMedal(place: place, size: 42) }
                else { Text("\(place)").bvFont(17, .black).foregroundStyle(up ? Theme.greenInk : (down ? Theme.redD : Theme.label)) }
            }
            .frame(width: 34)
            ArtIcon.avatar(r.avatar, 48)
            Text(displayName(r)).bvFont(19, .black).foregroundStyle(r.me ? mc.1 : Theme.eel).lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 6)
            Text("\(Fmt.n(r.xp)) \(unit)").bvFont(17, .bold).foregroundStyle(r.me ? mc.1 : Theme.label).monospacedDigit()
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 72)
        .background(r.me ? mc.0 : Color.clear)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Platz \(place): \(displayName(r)), \(Fmt.n(r.xp)) \(unit)" + (r.me ? ", das bist du" : ""))
    }

    private func displayName(_ r: LeagueRow) -> String { return r.name + (r.me && r.name != "Du" ? " (du)" : "") }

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
