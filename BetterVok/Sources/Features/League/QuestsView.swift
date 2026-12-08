import SwiftUI

// ============================================================================
// Aufgaben: Tagesziel-Ring, Tages-/Wochenaufgaben, Monats-Challenge. Abholen öffnet eine Truhe.
// Alle Zahlen kommen aus dem eigenen Lernen (nichts erfunden).
// ============================================================================

@MainActor struct QuestsView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var ringShown = false

    private func rarity(_ s: QuestScope) -> ChestRarity {
        switch s {
        case .day: return .selten
        case .week: return .episch
        case .month: return .mega
        }
    }

    var body: some View {
        let goal = max(1, store.profile.goal)
        let xp = store.xpToday
        let hit = xp >= goal
        let day = store.questList(.day)
        let week = store.questList(.week)
        let month = store.questList(.month)
        return ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                hero(xp: xp, goal: goal, hit: hit)
                Text("Tagesaufgaben").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                group(day)
                HStack(alignment: .firstTextBaseline) {
                    Text("Diese Woche").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    Spacer()
                    timeLeft("Noch \(Fmt.plural(store.daysLeftWeek, "Tag", "Tage"))")
                }
                group(week)
                monthCard(month)
                shopCard
            }
            .padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 24)
            .bvColumn(Theme.column)
        }
        .onAppear {
            if reduceMotion { ringShown = true } else { withAnimation(.easeOut(duration: 0.8).delay(0.1)) { ringShown = true } }
        }
    }

    private func timeLeft(_ t: String) -> some View {
        HStack(spacing: 4) {
            ArtIcon.ic("clock", 14, tint: Theme.orangeInk)
            Text(t).bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(Theme.orangeInk)
        }
    }

    // MARK: Tagesziel

    private func hero(xp: Int, goal: Int, hit: Bool) -> some View {
        let frac = Double(min(xp, goal)) / Double(goal)
        return HStack(spacing: 18) {
            ZStack {
                Circle().stroke(Theme.barTrack, lineWidth: 12)
                Circle().trim(from: 0, to: ringShown ? CGFloat(frac) : 0)
                    .stroke(hit ? Theme.gold : Theme.greenB, style: StrokeStyle(lineWidth: 12, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                VStack(spacing: 0) {
                    CountUpText(value: xp).bvDisplay(30).foregroundStyle(Theme.ink)
                    Text("von \(goal) XP").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                }
            }
            .frame(width: 124, height: 124)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Tagesziel: \(xp) von \(goal) XP")
            VStack(alignment: .leading, spacing: 4) {
                Text(hit ? "Tagesziel geschafft" : "Heute").bvDisplay(24, relativeTo: .title2).foregroundStyle(Theme.ink)
                Text(hit ? "Mehr XP gehen immer." : "Noch \(goal - xp) XP bis zum Ziel.").bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                timeLeft("Noch \(store.hoursLeftToday) Std.")
            }
            Spacer(minLength: 0)
        }
        .padding(16)
        .frame(maxWidth: .infinity)
        .bvCard()
    }

    // MARK: Gruppen

    private func group(_ items: [QuestItem]) -> some View {
        VStack(spacing: 0) {
            ForEach(items.indices, id: \.self) { i in
                QuestRow(item: items[i], rarity: rarity(items[i].scope), onClaim: { claim(items[i]) })
                if i < items.count - 1 { SoftDivider() }
            }
        }
        .padding(Theme.border)
        .clipShape(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous))   // goldene Zeile endet bündig, keine runden Ecken mitten in der Liste
        .bvCard()
    }

    private func monthCard(_ items: [QuestItem]) -> some View {
        let done = items.filter { $0.claimed }.count
        return VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                ArtIcon.il("chest", 40)
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(Fmt.monthName())-Challenge").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                    Text("Noch \(Fmt.plural(store.daysLeftMonth, "Tag", "Tage")) · \(done) von \(items.count) geschafft")
                        .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer(minLength: 0)
            }
            .padding([.horizontal, .top], 14)
            VStack(spacing: 0) {
                ForEach(items.indices, id: \.self) { i in
                    SoftDivider()
                    QuestRow(item: items[i], rarity: rarity(items[i].scope), onClaim: { claim(items[i]) })
                }
            }
        }
        .padding(Theme.border)
        .clipShape(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous))
        .bvCard()
        .accessibilityElement(children: .contain)
    }

    /// Weg zum Pilz-Laden.
    private var shopCard: some View {
        Button { router.push(.shop) } label: {
            HStack(spacing: 12) {
                MascotView(kind: .nuss, mood: .idle, width: 64, animated: false)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Pilz-Laden").bvDisplay(20, relativeTo: .title3).foregroundStyle(Theme.ink)
                    Text("\(store.pilze) \(store.pilze == 1 ? "Pilz" : "Pilze") · Winterschlaf und Lichtstrahl").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer(minLength: 0)
                ArtIcon.ic("caret", 18, tint: Theme.hare).rotationEffect(.degrees(-90))
            }
            .padding(14)
            .contentShape(Rectangle())
        }
        .buttonStyle(TileButtonStyle())
        .accessibilityLabel("Pilz-Laden öffnen, \(store.pilze) Pilze")
    }

    private func claim(_ q: QuestItem) {
        let n = store.claimQuest(q.scope, id: q.id)
        if n <= 0 { return }
        router.present(.chest(ChestLaunch(rarity: rarity(q.scope), title: q.title, xp: n, extras: Chests.extras(rarity(q.scope)))))
    }
}

@MainActor struct QuestRow: View {
    let item: QuestItem
    let rarity: ChestRarity
    let onClaim: () -> Void

    private static let units: [String: (String, String)] = [
        "xp": ("XP", "XP"), "les": ("Lektion", "Lektionen"), "game": ("Spiel", "Spiele"), "games": ("Spiel", "Spiele"),
        "talk": ("Nachricht", "Nachrichten"), "days": ("Tag", "Tage")
    ]

    private var missing: String {
        let n = max(0, item.goal - item.val)
        let u = QuestRow.units[item.id] ?? ("Schritt", "Schritte")
        return "\(Fmt.plural(n, u.0, u.1)) \(n == 1 ? "fehlt" : "fehlen") noch"
    }

    private var detail: String {
        if item.claimed { return "Abgeholt" }
        if item.done { return "Geschafft" }
        return "\(item.val) von \(item.goal) · \(missing)"
    }

    var body: some View {
        let shine = item.done && !item.claimed
        return HStack(alignment: .center, spacing: 14) {
            ArtIcon.il(ArtNames.safeIL(item.icon), 40)
                .frame(width: 48, height: 48)
            VStack(alignment: .leading, spacing: 8) {
                // Titel fett 19 pt; erledigte Mission auf der Glanzkarte in Gold (Referenz 7380)
                Text(item.title).bvFont(19, .black).foregroundStyle(shine ? Theme.goldInk : Theme.eel)
                    .fixedSize(horizontal: false, vertical: true)
                MissionBar(value: Double(item.val) / Double(max(1, item.goal)), label: "\(min(item.val, item.goal)) / \(item.goal)") {
                    chest
                }
                if item.claimed || !item.done {
                    Text(detail).bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.hare)
                }
            }
        }
        .padding(.horizontal, shine ? 16 : 4).padding(.vertical, shine ? 14 : 10)
        .frame(minHeight: 96)
        .background { if shine { GoldShimmerCard(radius: 0) } }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(item.title). \(detail).")
    }

    @ViewBuilder
    private var chest: some View {
        if item.claimed {
            ChestView(rarity: rarity, mode: .open, width: 54)
                .frame(width: 58, height: 52)
                .accessibilityHidden(true)
        } else if item.done {
            Button(action: onClaim) {
                ChestView(rarity: rarity, mode: .ready, width: 54)
                    .frame(width: 58, height: 52)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.92))
            .accessibilityLabel("Truhe öffnen, plus \(item.reward) XP")
        } else {
            ChestView(rarity: rarity, mode: .closed, width: 54)
                .frame(width: 58, height: 52)
                .accessibilityHidden(true)
        }
    }
}
