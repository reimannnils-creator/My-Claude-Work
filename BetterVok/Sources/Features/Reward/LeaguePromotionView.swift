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
            Theme.paper.ignoresSafeArea()
            VStack(spacing: 14) {
                Spacer()
                MascotView(kind: .flitz, mood: up ? .cheer : (down ? .sad : .happy), width: 130)
                if up {
                    StickerText(text: "Aufstieg!", size: 46, outline: Theme.green)
                        .scaleEffect(arrived ? 1 : 1.6)
                        .animation(.spring(response: 0.45, dampingFraction: 0.55).delay(0.5), value: arrived)
                } else {
                    Text(down ? "Abstieg" : "Du bleibst dabei")
                        .bvFont(34, .black, relativeTo: .largeTitle).foregroundStyle(down ? Theme.redD : Theme.eel)
                }
                HStack(spacing: 18) {
                    ArtIcon.tier(result.from, 72).opacity(up || down ? 0.55 : 1)
                    if result.from != result.to { ArtIcon.ic("caret", 26, tint: Theme.wolf).rotationEffect(.degrees(-90)) }
                    if result.from != result.to {
                        ZStack {
                            // heller Ring mit Funkeln hinter dem neuen Abzeichen
                            Circle().fill(up ? Theme.goldL : Theme.polar).frame(width: 140, height: 140)
                            ForEach(0..<6, id: \.self) { k in
                                let a = Double(k) / 6 * 2 * Double.pi
                                TwinkleView(size: k % 2 == 0 ? 16 : 11, color: Theme.gold, period: 2.2, delay: Double(k) * 0.3)
                                    .offset(x: CGFloat(cos(a)) * 78, y: CGFloat(sin(a)) * 78)
                                    .opacity(up ? 1 : 0)
                            }
                            ArtIcon.tier(result.to, 104)
                        }
                        .scaleEffect(arrived ? 1 : 0.3)
                        .animation(.spring(response: 0.6, dampingFraction: 0.5), value: arrived)
                    }
                }
                Text(up ? "Jetzt in der \(tierName(result.to))." : (down ? "Zurück in die \(tierName(result.to))." : "Du bleibst in der \(tierName(result.to))."))
                    .bvFont(22, .black).foregroundStyle(Theme.eel).multilineTextAlignment(.center)
                Text("Platz \(result.rank) mit \(Fmt.n(result.xp)) XP in der letzten Woche.")
                    .bvFont(19, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
                NoticeCard(style: .info, text: "Die Liga ist simuliert.", detail: "Deine Mitspieler sind Beispielspieler, keine echten Menschen. Es gibt keinen Online-Vergleich.")
                    .frame(maxWidth: 420)
                Spacer()
                HStack {
                    Spacer(minLength: 0)
                    ChunkyButton(tone: .blue, wide: true, action: { store.dismissLeagueResult(); router.dismissCover() }, label: { Text("Weiter") })
                        .frame(maxWidth: 343)
                }
                .frame(maxWidth: Theme.columnWide)
                .padding(.bottom, 12)
            }
            .padding(.horizontal, 24)
            ConfettiView(trigger: confetti)
        }
        .onAppear {
            arrived = true
            if up { confetti += 1; services.feedback.play(.levelUp) } else { services.feedback.play(down ? .lose : .tap) }
        }
    }
}
