import SwiftUI

// ============================================================================
// Code einlösen: Eingabe im Format xxxx-xxxx-xxxx-xxxx (Striche kommen von selbst, Groß/Klein egal).
// Ein Code kann Pilze, ein App-Symbol und Supervok oder Maxvok (befristet oder für immer) enthalten.
// ============================================================================

@MainActor struct RedeemCodeView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var text = ""
    @State private var busy = false
    @State private var error: String? = nil
    @State private var reward: RedeemReward? = nil

    var body: some View {
        PageScaffold(title: "Code einlösen") {
            SettingsGroup {
                Text("Gib deinen Code ein. Groß- und Kleinschreibung ist egal, die Striche setzt die App selbst.")
                    .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
                BVField(placeholder: "xxxx-xxxx-xxxx-xxxx", text: $text, keyboard: .asciiCapable, capitalization: .never, autocorrect: false, submit: { redeem() })
                    .onChange(of: text) { _, new in
                        let f = RedeemCode.format(new)
                        if f != new { text = f }
                        error = nil
                    }
                ChunkyButton(tone: .green, wide: true, action: { redeem() }, label: { Text(busy ? "Wird geprüft …" : "Einlösen") })
                    .disabled(busy || !RedeemCode.isComplete(text))
                if !services.ranking.available {
                    NoticeCard(style: .info, text: "Codes lassen sich bald einlösen.")
                }
                if let e = error { NoticeCard(style: .error, text: e) }
            }
            if let r = reward { rewardCard(r) }
        }
    }

    private func redeem() {
        guard !busy, RedeemCode.isComplete(text) else { return }
        busy = true; error = nil; reward = nil
        Task {
            let res = await services.ranking.redeem(text)
            busy = false
            if let r = res.reward {
                reward = r
                text = ""
                services.feedback.play(.win)
            } else {
                error = res.error
                services.feedback.play(.wrong)
            }
        }
    }

    private func rewardCard(_ r: RedeemReward) -> some View {
        var lines: [String] = []
        let pilze = r.gems + r.pilze
        if pilze > 0 { lines.append("\(Fmt.n(pilze)) \(pilze == 1 ? "Pilz" : "Pilze")") }
        if let i = r.iconID, let c = AppIconChoice(rawValue: i) { lines.append("App-Symbol „\(c.title)“") }
        if let p = r.plan.flatMap({ Plan(rawValue: $0) }) {
            lines.append(r.planDays == 0 ? "\(p.title) für immer" : "\(p.title) für \(r.planDays) \(r.planDays == 1 ? "Tag" : "Tage")")
        }
        return VStack(alignment: .leading, spacing: 8) {
            Text("Eingelöst").bvFont(18, .heavy).foregroundStyle(Theme.greenInk)
            ForEach(lines, id: \.self) { l in
                HStack(spacing: 8) { ArtIcon.ic("check", 16, tint: Theme.greenInk); Text(l).bvFont(17, .heavy).foregroundStyle(Theme.ink) }
            }
            if lines.isEmpty { Text("Der Code enthält nichts Neues.").bvFont(15, .bold).foregroundStyle(Theme.wolf) }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.greenL))
        .accessibilityElement(children: .combine)
    }
}
