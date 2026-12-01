import SwiftUI

// ============================================================================
// Liga-Auswertung der letzten Woche: Aufstieg, Bleiben oder Abstieg. Die Liga ist simuliert (Beispielspieler).
// Aufstieg (docs/ANIMATIONEN.md): das neue Abzeichen dreht sich wie eine geworfene Medaille (3 Drehungen um die senkrechte Achse,
// immer langsamer), landet bei 1,4 s vorn, ein Glanz streicht drüber, der Funkelring dehnt sich aus; „Aufstieg!“ stempelt.
// ============================================================================

@MainActor struct LeaguePromotionView: View {
    let result: LeagueResult
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var confetti = 0
    @State private var start = Date()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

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
                    StampIn(delay: 1.4) { StickerText(text: "Aufstieg!", size: 46, outline: Theme.green) }
                } else {
                    Text(down ? "Abstieg" : "Du bleibst dabei")
                        .bvFont(34, .black, relativeTo: .largeTitle).foregroundStyle(down ? Theme.redD : Theme.eel)
                }
                HStack(spacing: 18) {
                    ArtIcon.tier(result.from, 72).opacity(up || down ? 0.55 : 1)
                    if result.from != result.to { ArtIcon.ic("caret", 26, tint: Theme.wolf).rotationEffect(.degrees(-90)) }
                    if result.from != result.to {
                        TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion)) { tl in
                            let t = reduceMotion ? 9 : tl.date.timeIntervalSince(start)
                            let turns = up ? 3.0 : 1.0
                            let spin = 360 * turns * (1 - Motion.easeOutCubic(Motion.window(t, 0.2, 1.4)))
                            let grow = Motion.spring(t - 0.2, response: 0.6, damping: 0.62)
                            let ring = Motion.easeOutCubic(Motion.window(t, 1.3, 1.9))
                            ZStack {
                                // heller Ring mit Funkeln hinter dem neuen Abzeichen; dehnt sich bei der Landung aus
                                Circle().fill(up ? Theme.goldL : Theme.polar).frame(width: 140, height: 140)
                                    .scaleEffect(0.6 + 0.4 * ring)
                                ForEach(0..<6, id: \.self) { k in
                                    let a = Double(k) / 6 * 2 * Double.pi
                                    TwinkleView(size: k % 2 == 0 ? 16 : 11, color: Theme.gold, period: 2.2, delay: Double(k) * 0.3)
                                        .offset(x: CGFloat(cos(a)) * (40 + 38 * ring), y: CGFloat(sin(a)) * (40 + 38 * ring))
                                        .opacity(up ? ring : 0)
                                }
                                ArtIcon.tier(result.to, 104)
                                    .rotation3DEffect(.degrees(spin), axis: (x: 0, y: 1, z: 0))
                                    .shineSweep(t > 1.4, period: 3.5, opacity: 0.5)
                            }
                            .scaleEffect(0.3 + 0.7 * grow)
                        }
                        .frame(width: 160, height: 160)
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
            start = Date()
            if up { confetti += 1; services.feedback.play(.levelUp) } else { services.feedback.play(down ? .lose : .tap) }
        }
    }
}
