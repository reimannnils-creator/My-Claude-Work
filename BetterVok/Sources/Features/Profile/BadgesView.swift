import SwiftUI

// ============================================================================
// Abzeichen: alle Abzeichen, erreichte farbig, die anderen grau.
// ============================================================================

@MainActor struct BadgesView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let all = store.allBadges
        let got = all.filter { $0.earned }.count
        PageScaffold(title: "Abzeichen") {
            Text("\(got) von \(all.count) erreicht").bvFont(16, .bold).foregroundStyle(Theme.wolf)
            VStack(spacing: 10) {
                ForEach(all) { b in
                    BadgeRow(badge: b)
                }
            }
        }
    }
}

@MainActor struct BadgeRow: View {
    let badge: BadgeDef

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle().fill(badge.earned ? Theme.goldL : Theme.swan)
                ArtIcon.il(ArtNames.safeIL(badge.icon), 32).saturation(badge.earned ? 1 : 0).opacity(badge.earned ? 1 : 0.5)
            }
            .frame(width: 56, height: 56)
            VStack(alignment: .leading, spacing: 2) {
                Text(badge.name).bvFont(17, .heavy).foregroundStyle(badge.earned ? Theme.ink : Theme.wolf)
                Text(badge.desc).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
            if badge.earned { ArtIcon.ic("check", 20, tint: Theme.green) }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(badge.earned ? Theme.snow : Theme.polar))
        .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(badge.earned ? Theme.gold.opacity(0.6) : Theme.swan, lineWidth: 2))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(badge.name). \(badge.desc). " + (badge.earned ? "Erreicht." : "Noch nicht erreicht."))
    }
}
