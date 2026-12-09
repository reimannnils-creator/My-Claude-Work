import SwiftUI

// ============================================================================
// Karten im Profil: zeigen die Stufe und führen zum Upgrade- bzw. Verwalten-Bildschirm.
// Gratis: Werbung für Supervok (Komet) · Supervok: eigene Karte + Werbung für Maxvok (3D) · Maxvok: eigene Karte (3D, schwarz).
// Aufbau in UI/MaxStage.swift.
// ============================================================================

@MainActor struct PlanBanner: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        VStack(spacing: 12) {
            switch store.plan {
            case .free:
                PlanAdCard(target: .superVok, onOpen: { router.present(.upgrade(.superVok)) })
            case .superVok:
                PlanOwnCard(plan: .superVok, title: ownTitle(.superVok), subtitle: ownSubtitle(.superVok), onOpen: { router.push(.planManage) })
                PlanAdCard(target: .maxVok, onOpen: { router.present(.upgrade(.maxVok)) })
            case .maxVok:
                PlanOwnCard(plan: .maxVok, title: ownTitle(.maxVok), subtitle: ownSubtitle(.maxVok), onOpen: { router.push(.planManage) })
            }
        }
    }

    private func ownTitle(_ plan: Plan) -> String {
        switch store.planSource {
        case .trial(let d): return "\(plan.title) · noch \(d) \(d == 1 ? "Tag" : "Tage")"
        default: return "Du hast \(plan.title)"
        }
    }

    private func ownSubtitle(_ plan: Plan) -> String {
        switch store.planSource {
        case .trial: return "Dein Testzugang. Behalten oder beenden."
        default: return plan == .maxVok ? "Alle Vorteile sind an, auch das KI-Guthaben." : "Alle Super-Vorteile sind an."
        }
    }
}

/// Eigene Stufe als dunkle Karte, mit 3D-Piks (Max) oder Komet (Super) und dem Knopf „Verwalten“.
@MainActor struct PlanOwnCard: View {
    let plan: Plan
    let title: String
    let subtitle: String
    var onOpen: () -> Void

    var body: some View {
        let skin = PlanSkin.of(plan)
        HStack(alignment: .center, spacing: 6) {
            VStack(alignment: .leading, spacing: 8) {
                PlanBadge(plan: plan, size: 12)
                Text(title).bvFont(20, .black).foregroundStyle(skin.text).fixedSize(horizontal: false, vertical: true)
                Text(subtitle).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(skin.sub).fixedSize(horizontal: false, vertical: true)
                ChunkyButton(tone: skin.button, small: true, action: onOpen, label: { Text("Verwalten") })
            }
            Spacer(minLength: 0)
            if plan == .maxVok {
                MaxHero(piksWidth: 118, glowSize: 190, reflection: true)
                    .frame(width: 128, height: 168)
            } else {
                SuperHero(size: 128)
            }
        }
        .darkPanel(skin, padding: 14)
        .clipShape(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous))
        .accessibilityElement(children: .contain)
    }
}
