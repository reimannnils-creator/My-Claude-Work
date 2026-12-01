import SwiftUI

// ============================================================================
// Serie in Gefahr: zwei ehrliche Wege. Jetzt lernen, oder einen Winterschlaf holen (kostet Pilze), dann darf heute ausfallen.
// Kommt abends einmal von selbst (store.shouldShowRescue) und jederzeit über die Heute-Zeile.
// ============================================================================

@MainActor struct RescueSheet: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.dismiss) private var dismiss
    @State private var bought = false

    private var actions: LearnActions { return LearnActions(store: store, services: services, router: router) }

    private var untilMidnight: String {
        let m = store.minutesLeftToday
        if m >= 120 { return "\(m / 60) Stunden" }
        if m >= 60 { return "1 Stunde" }
        return "\(max(1, m)) \(m == 1 ? "Minute" : "Minuten")"
    }

    var body: some View {
        ScrollView {
            VStack(spacing: Space.m) {
                ZStack(alignment: .bottomTrailing) {
                    MascotView(kind: .piks, mood: bought ? .sleep : .think, width: 150)
                    if bought { FrostFlameIn(size: 72).offset(x: 46, y: 6) }   // Eis-Flamme friert ein
                }
                Text(bought ? "Piks hält Winterschlaf" : "Deine Serie endet in \(untilMidnight)")
                    .bvDisplay(26, relativeTo: .title).foregroundStyle(bought ? Theme.blueInk : Theme.orangeInk).multilineTextAlignment(.center)
                Text(bought
                     ? "Wenn du heute nicht mehr lernst, fängt der Winterschlaf den Tag auf. Deine Serie von \(store.streak) Tagen bleibt."
                     : "\(store.streak) Tage in Folge. Eine kurze Lektion rettet sie. Oder du holst dir einen Winterschlaf und darfst heute auslassen.")
                    .bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center).frame(maxWidth: 440)

                if !bought {
                    ChunkyButton(tone: .orange, wide: true, action: {
                        dismiss()
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { actions.startNextLesson() }
                    }, label: { Text("Jetzt eine Lektion") })
                    freezeBox
                } else {
                    ChunkyButton(tone: .white, wide: true, action: { dismiss() }, label: { Text("Gut") })
                }
            }
            .padding(Space.l)
            .frame(maxWidth: 480)
            .frame(maxWidth: .infinity)
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationCornerRadius(Theme.rL)
        .presentationBackground(Theme.snow)
    }

    @ViewBuilder private var freezeBox: some View {
        let missing = max(0, AppStore.freezeCost - store.pilze)
        VStack(spacing: Space.xs) {
            HStack(spacing: Space.xs) {
                ArtIcon.il("mushroom", 28)
                Text("\(store.pilze) \(store.pilze == 1 ? "Pilz" : "Pilze")").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                Spacer()
                Text("Winterschlaf: \(AppStore.freezeCost) Pilze").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.blueInk)
            }
            if store.freezes >= AppStore.maxFreezes {
                Text("Du hast schon \(AppStore.maxFreezes) Winterschlaf-Plätze belegt.").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            } else if store.canBuyFreeze {
                ChunkyButton(tone: .blue, small: true, wide: true, action: {
                    if store.buyFreeze() { withAnimation(.settle) { bought = true } }
                }, label: { Text("Winterschlaf holen") })
            } else {
                Text("Dir fehlen noch \(missing) \(missing == 1 ? "Pilz" : "Pilze"). Pilze gibt es für Lektionen und aus Truhen.")
                    .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
            }
        }
        .padding(Space.m)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.blueL))
    }
}
