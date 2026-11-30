import SwiftUI

// ============================================================================
// Pilz-Laden (v4): Pilze ausgeben für Winterschlaf (Serien-Schutz) und Lichtstrahl (×1,5 XP für 15 Minuten).
// Alle Preise und Grenzen stehen offen da; nichts kostet echtes Geld.
// ============================================================================

@MainActor struct ShopView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var bought: String? = nil

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                balance
                SectionLabel(text: "Serie schützen")
                item(id: "freeze", icon: "il-freeze", kind: .tilda, title: "Winterschlaf",
                     text: "Fängt einen verpassten Tag auf, damit die Serie weiterläuft. Du kannst \(AppStore.maxFreezes) auf Vorrat haben.",
                     status: "\(store.freezes) von \(AppStore.maxFreezes) im Vorrat",
                     price: AppStore.freezeCost, enabled: store.canBuyFreeze,
                     blocked: store.freezes >= AppStore.maxFreezes ? "Vorrat voll" : nil) {
                    if store.buyFreeze() { done("freeze") } else { services.feedback.play(.wrong) }
                }
                SectionLabel(text: "Mehr XP")
                item(id: "boost", icon: "il-sparkle", kind: .flitz, title: "Lichtstrahl",
                     text: "×\(String(format: "%.1f", AppStore.boostFactor).replacingOccurrences(of: ".", with: ",")) XP für \(AppStore.boostShopMinutes) Minuten. Läuft er schon, wird er verlängert (höchstens 30 Minuten).",
                     status: store.boostActive ? "Aktiv: noch \(Fmt.time(seconds: store.boostSecondsLeft))" : "Gerade nicht aktiv",
                     price: AppStore.boostCost, enabled: store.canBuyBoost,
                     blocked: store.boostSecondsLeft > AppStore.boostCapSeconds - AppStore.boostShopMinutes * 60 ? "Schon voll" : nil) {
                    if store.buyBoost() {
                        done("boost")
                        router.cover = .boost(AppStore.boostShopMinutes)
                    } else { services.feedback.play(.wrong) }
                }
                earn
            }
            .padding(20)
            .bvColumn()
        }
        .bvScreen()
        .navigationTitle("Laden")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var balance: some View {
        HStack(spacing: 14) {
            ArtIcon.il("mushroom", 54)
            VStack(alignment: .leading, spacing: 2) {
                Text("\(store.pilze)").bvDisplay(36).foregroundStyle(Theme.ink).monospacedDigit()
                    .contentTransition(.numericText())
                Text(store.pilze == 1 ? "Pilz im Korb" : "Pilze im Korb").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
            }
            Spacer(minLength: 0)
            MascotView(kind: .nuss, mood: bought != nil ? .cheer : .idle, width: 92)
        }
        .padding(16)
        .bvCard()
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: store.pilze)
    }

    private func item(id: String, icon: String, kind: CharacterKind, title: String, text: String, status: String,
                      price: Int, enabled: Bool, blocked: String?, buy: @escaping () -> Void) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(id == "freeze" ? Theme.blueL : Theme.purpleL)
                    if id == "boost" {
                        // Lichtstrahl: das Lichtglas statt einer Figur, wackelt nach dem Kauf
                        ArtIcon.il(BoostArt.name(minutes: AppStore.boostShopMinutes), 70)
                            .rotationEffect(.degrees(bought == id ? 8 : 0))
                            .animation(.spring(response: 0.3, dampingFraction: 0.3), value: bought)
                    } else {
                        MascotView(kind: kind, mood: bought == id ? .cheer : .idle, width: 64)
                    }
                }
                .frame(width: 84, height: 84)
                VStack(alignment: .leading, spacing: 4) {
                    Text(title).bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                    Text(text).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(status).bvFont(14, .heavy, relativeTo: .footnote)
                        .foregroundStyle(id == "freeze" ? Theme.blueInk : Theme.purpleInk)
                }
                Spacer(minLength: 0)
            }
            ChunkyButton(tone: id == "freeze" ? .blue : .purple, wide: true, action: buy) {
                HStack(spacing: 8) {
                    if let b = blocked {
                        Text(b)
                    } else {
                        Text("Holen für")
                        ArtIcon.il("mushroom", 22)
                        Text("\(price)")
                    }
                }
            }
            .disabled(!enabled)
            if blocked == nil && store.pilze < price {
                Text("Dir fehlen noch \(price - store.pilze) \(price - store.pilze == 1 ? "Pilz" : "Pilze").")
                    .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.hare)
            }
        }
        .padding(16)
        .bvCard()
    }

    private var earn: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel(text: "So bekommst du Pilze")
            row("book", "Jede Lektion", "+1 Pilz, fehlerfrei +2")
            row("chest", "Truhen am Weg und bei Aufgaben", "zufällig, manchmal mit Lichtstrahl")
            row("flame", "Serien-Meilensteine", "Truhe bei 3, 7, 14, 30 … Tagen")
        }
        .padding(16)
        .bvCard()
    }

    private func row(_ icon: String, _ title: String, _ detail: String) -> some View {
        HStack(spacing: 12) {
            ArtIcon.il(icon, 32)
            VStack(alignment: .leading, spacing: 1) {
                Text(title).bvFont(16, .heavy).foregroundStyle(Theme.ink)
                Text(detail).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }

    private func done(_ id: String) {
        services.feedback.play(.win)
        withAnimation(.spring(response: 0.35, dampingFraction: 0.6)) { bought = id }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_200_000_000)
            withAnimation { bought = nil }
        }
    }
}
