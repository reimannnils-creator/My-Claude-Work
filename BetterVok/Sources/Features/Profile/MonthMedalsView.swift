import SwiftUI

// ============================================================================
// Monatsmedaillen (Referenz 7351): runde Medaille, der Lernbegleiter ragt oben mit dem Kopf heraus.
// Erreicht: Gold, Figur munter. Noch nicht erreicht: kühles Pastell-Blau (nicht grau), Figur schläft, darunter „7 von 15“.
// ============================================================================

@MainActor struct MonthMedalsRow: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let medals = store.monthMedals(count: 4)
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: 14) {
                ForEach(medals) { m in
                    MonthMedalView(medal: m, kind: store.profile.companion)
                }
            }
            .padding(.horizontal, 2)
            .padding(.bottom, 2)
        }
    }
}

@MainActor struct MonthMedalView: View {
    let medal: MonthMedal
    let kind: CharacterKind
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pop = false

    private var ringFill: Color { medal.earned ? Theme.goldL : Theme.blueL }
    private var ringEdge: Color { medal.earned ? Theme.gold : Theme.blueB }

    var body: some View {
        VStack(spacing: 8) {
            ZStack(alignment: .top) {
                // Figur steht hinter der Medaille: nur der Kopf schaut oben heraus
                MascotView(kind: kind, mood: medal.earned ? .happy : .sleep, width: 66, animated: medal.earned, autoBlink: false)
                    .frame(width: 66, height: 66)
                    .saturation(medal.earned ? 1 : 0.45)
                    .offset(y: pop || reduceMotion || !medal.earned ? 0 : 22)
                ZStack {
                    Circle().fill(ringFill)
                    Circle().strokeBorder(ringEdge, lineWidth: 5)
                    Text(medal.earned ? "\(medal.days)" : "\(medal.days)/\(medal.need)")
                        .bvFont(medal.earned ? 26 : 18, .black)
                        .foregroundStyle(medal.earned ? Theme.goldInk : Theme.blueInk)
                        .monospacedDigit()
                }
                .frame(width: 76, height: 76)
                .offset(y: 34)
            }
            .frame(width: 80, height: 110, alignment: .top)
            Text(medal.title).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(medal.earned ? Theme.ink : Theme.label)
                .lineLimit(1)
        }
        .frame(width: 88)
        .onAppear { withAnimation(.spring(response: 0.5, dampingFraction: 0.55).delay(0.15)) { pop = true } }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(medal.title): \(medal.days) von \(medal.need) Lerntagen" + (medal.earned ? ", Medaille erreicht" : ""))
    }
}
