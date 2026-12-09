import SwiftUI

// ============================================================================
// Karte im Profil: zeigt die Stufe und führt zum Upgrade-Bildschirm.
// Gratis: „Supervok ausprobieren“ · Testzugang · Supervok: „Auf Maxvok wechseln“ · Maxvok: „Du hast Maxvok“.
// ============================================================================

@MainActor struct PlanBanner: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        let plan = store.plan
        let st = PlanStyle.of(plan == .free ? .superVok : plan)
        let target: Plan = plan == .superVok ? .maxVok : (plan == .maxVok ? .maxVok : .superVok)
        return Button { router.present(.upgrade(target)) } label: {
            HStack(spacing: 12) {
                ArtIcon.il(plan == .maxVok ? "crown" : "sparkle", 38)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title(plan)).bvFont(18, .black).foregroundStyle(Color.white)
                    Text(subtitle(plan)).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Color.white)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 4)
                ArtIcon.ic("caret", 18, tint: Color.white).rotationEffect(.degrees(-90))
            }
            .padding(14)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(st.gradient))
        }
        .buttonStyle(PressableStyle(scale: 0.98))
        .accessibilityLabel(title(plan))
    }

    private func title(_ plan: Plan) -> String {
        switch store.planSource {
        case .trial(let d): return "\(plan.title) · noch \(d) \(d == 1 ? "Tag" : "Tage")"
        case .store: return "Du hast \(plan.title)"
        case .none: return "Supervok ausprobieren"
        }
    }

    private func subtitle(_ plan: Plan) -> String {
        switch store.planSource {
        case .trial: return plan == .superVok ? "Dein Testzugang. Behalten oder Maxvok ansehen." : "Dein Testzugang. Behalten oder beenden."
        case .store: return plan == .superVok ? "Mehr gibt es mit Maxvok." : "Alle Vorteile sind an."
        case .none: return "Unbegrenzte Herzen, mehr Pilze, eigenes App-Symbol."
        }
    }
}
