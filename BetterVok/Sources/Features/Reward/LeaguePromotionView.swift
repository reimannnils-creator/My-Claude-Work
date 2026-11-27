import SwiftUI

// ============================================================================
// Liga-Auswertung der letzten Woche: Aufstieg, Bleiben oder Abstieg. Die Liga ist simuliert (Beispielspieler).
// ============================================================================

@MainActor struct LeaguePromotionView: View {
    let result: LeagueResult
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var confetti = 0
    @State private var arrived = false

    private var up: Bool { return result.to > result.from }
    private var down: Bool { return result.to < result.from }

    private func tierName(_ i: Int) -> String {
        let t = store.tiers
        return i >= 0 && i < t.count ? t[i].name : "Liga \(i + 1)"
    }

    var body: some View {
        ZStack {
            LinearGradient(colors: up ? [Color(hex: 0xFFF1BF), Color(hex: 0xFFD25A)] : [Theme.polar, Theme.swan], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 14) {
                Spacer()
                MascotView(kind: .flitz, mood: up ? .cheer : (down ? .sad : .happy), width: 130)
                Text(up ? "Aufstieg!" : (down ? "Abstieg" : "Du bleibst dabei"))
                    .bvDisplay(36, relativeTo: .largeTitle).foregroundStyle(up ? Theme.goldInk : Theme.ink)
                HStack(spacing: 18) {
                    ArtIcon.tier(result.from, 72).opacity(up || down ? 0.55 : 1)
                    if result.from != result.to { ArtIcon.ic("caret", 26, tint: Theme.wolf).rotationEffect(.degrees(-90)) }
                    if result.from != result.to {
                        ArtIcon.tier(result.to, 96).scaleEffect(arrived ? 1 : 0.3)
                            .animation(.spring(response: 0.6, dampingFraction: 0.5), value: arrived)
                    }
                }
                Text(up ? "Jetzt in der \(tierName(result.to))." : (down ? "Zurück in die \(tierName(result.to))." : "Du bleibst in der \(tierName(result.to))."))
                    .bvFont(19, .heavy).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
                Text("Platz \(result.rank) mit \(Fmt.n(result.xp)) XP in der letzten Woche.")
                    .bvFont(16, .bold).foregroundStyle(Theme.wolf)
                NoticeCard(style: .info, text: "Die Liga ist simuliert.", detail: "Deine Mitspieler sind Beispielspieler, keine echten Menschen. Es gibt keinen Online-Vergleich.")
                    .frame(maxWidth: 420)
                Spacer()
                ChunkyButton(wide: true, action: { store.dismissLeagueResult(); router.dismissCover() }, label: { Text("Weiter") })
                    .frame(maxWidth: 420)
                    .padding(.bottom, 12)
            }
            .padding(.horizontal, 20)
            ConfettiView(trigger: confetti)
        }
        .onAppear {
            arrived = true
            if up { confetti += 1; services.feedback.play(.levelUp) } else { services.feedback.play(down ? .lose : .tap) }
        }
    }
}
