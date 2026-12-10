import SwiftUI

// ============================================================================
// „Supervok verwalten“ / „Maxvok verwalten“: dunkle Karten mit Abo, App-Symbol (Schalter), Max-Guthaben und Vorteilen.
// Aufbau nach dem Einstellungsbildschirm von Duolingo Super: runde dunkle Karten, Knöpfe in der Farbe der Stufe.
// ============================================================================

@MainActor struct PlanManageView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @ObservedObject private var cloud = MaxCloud.shared
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var restoring = false

    private var plan: Plan { return store.plan == .free ? .superVok : store.plan }
    private var iconChoice: AppIconChoice { return plan == .maxVok ? .maxVok : .superVok }

    var body: some View {
        let skin = PlanSkin.of(plan)
        ZStack {
            skin.gradient.ignoresSafeArea()
            VStack(spacing: 0) {
                topBar(skin)
                ScrollView {
                    VStack(spacing: 14) {
                        hero(skin)
                        subscriptionCard(skin)
                        iconCard(skin)
                        if plan == .maxVok { creditCard(skin) }
                        benefitsCard(skin)
                        restoreButton(skin)
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 28)
                    .frame(maxWidth: 560)
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .environment(\.colorScheme, .dark)
        .toolbar(.hidden, for: .navigationBar)
        .task {
            await services.icons.reconcile(plan: store.plan, bestStreak: store.maxStreak, granted: store.grantedIconSet, all: store.adminAllIcons)
            if plan == .maxVok { await cloud.refreshUsage() }
        }
    }

    // MARK: Teile

    private func topBar(_ skin: PlanSkin) -> some View {
        HStack(spacing: 4) {
            Button { dismiss() } label: {
                ArtIcon.ic("back", 24, tint: Color.white).frame(width: 48, height: 48).contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("Zurück")
            Text("\(plan.title) verwalten").bvFont(22, .heavy, relativeTo: .title2).foregroundStyle(Color.white).accessibilityAddTraits(.isHeader)
            Spacer()
        }
        .padding(.horizontal, 8)
        .frame(minHeight: 56)
    }

    @ViewBuilder private func hero(_ skin: PlanSkin) -> some View {
        VStack(spacing: 6) {
            if plan == .maxVok {
                MaxHero(piksWidth: 220, glowSize: 320, reflection: true)
                    .frame(height: 220 * 1.38)
                MaxWordmark(size: 60)
            } else {
                SuperHero(size: 180)
                    .frame(height: 180)
                SuperWordmark(size: 36)
            }
        }
        .padding(.bottom, 4)
    }

    private func subscriptionCard(_ skin: PlanSkin) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Dein Abo").bvFont(13, .black, relativeTo: .caption).foregroundStyle(skin.sub)
            Text(statusLine).bvFont(18, .heavy).foregroundStyle(skin.text)
            Text(statusDetail).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(skin.sub).fixedSize(horizontal: false, vertical: true)
            switch store.planSource {
            case .store:
                ChunkyButton(tone: skin.button, small: true, wide: true, action: {
                    if let u = URL(string: "https://apps.apple.com/account/subscriptions") { openURL(u) }
                }, label: { Text("Abo im App Store verwalten") })
            case .trial:
                ChunkyButton(tone: skin.button, small: true, wide: true, action: {
                    router.present(.upgrade(plan))
                }, label: { Text("\(plan.title) behalten") })
            case .none, .gift:
                EmptyView()
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .darkPanel(skin)
    }

    private var statusLine: String {
        switch store.planSource {
        case .trial(let d): return "Testzugang · noch \(d) \(d == 1 ? "Tag" : "Tage")"
        case .store: return "\(plan.title) ist aktiv"
        case .gift(let d): return d == nil ? "\(plan.title) für immer" : "\(plan.title) · noch \(d ?? 0) \((d ?? 0) == 1 ? "Tag" : "Tage")"
        case .none: return "Kein Abo"
        }
    }

    private var statusDetail: String {
        switch store.planSource {
        case .trial: return "Der Testzugang läuft nur auf diesem Gerät. Er schaltet alle Vorteile frei, bis er endet."
        case .store: return "Das Abo läuft über den App Store. Dort kannst du es ändern oder beenden."
        case .gift: return "Freigeschaltet mit einem Code. Alle Vorteile sind an."
        case .none: return "Du hast gerade kein Abo."
        }
    }

    private func iconCard(_ skin: PlanSkin) -> some View {
        let on = Binding<Bool>(
            get: { return services.icons.current == iconChoice },
            set: { v in
                Task { await services.icons.set(v ? iconChoice : .standard, plan: store.plan, bestStreak: store.maxStreak, granted: store.grantedIconSet, all: store.adminAllIcons) }
            }
        )
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Image(iconChoice.previewName)
                    .resizable().scaledToFit()
                    .frame(width: 52, height: 52)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text("App-Symbol \(plan.title)").bvFont(17, .heavy).foregroundStyle(skin.text)
                    Text(services.icons.supported ? "Auf deinem Home-Bildschirm." : "Auf diesem Gerät nicht möglich.")
                        .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(skin.sub)
                }
                Spacer(minLength: 8)
                Toggle("", isOn: on).labelsHidden().tint(skin.accent).disabled(!services.icons.supported)
            }
            if let m = services.icons.message {
                Text(m).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Color(hex: 0xFF8A8A))
            }
            Button { router.push(.appIcons) } label: {
                Text("Alle App-Symbole ansehen").bvFont(14, .black, relativeTo: .footnote).foregroundStyle(skin.accent).frame(minHeight: 44, alignment: .leading)
            }
            .buttonStyle(PressableStyle(scale: 0.98))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .darkPanel(skin)
    }

    private func creditCard(_ skin: PlanSkin) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Dein KI-Guthaben").bvFont(13, .black, relativeTo: .caption).foregroundStyle(skin.sub)
            if let u = cloud.usage {
                meter("Claude und ChatGPT", u.chatFraction, skin)
                meter("Stimme (ElevenLabs)", u.ttsFraction, skin)
                meter("Spracherkennung", u.sttFraction, skin)
            } else {
                Text(cloud.isConfigured ? "Der Stand wird geladen, sobald dein Abo bestätigt ist." : "Das Max-Guthaben ist bald verfügbar. Bis dahin nutzt du deinen eigenen Schlüssel.")
                    .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(skin.sub).fixedSize(horizontal: false, vertical: true)
            }
            HStack(spacing: 10) {
                ChunkyButton(tone: skin.button, small: true, wide: true, action: { router.push(.aiCenter) }, label: { Text("KI-Zentrale") })
                ChunkyButton(tone: skin.button, small: true, wide: true, action: { router.push(.dataTools) }, label: { Text("Kurse und Skill") })
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .darkPanel(skin)
    }

    private func meter(_ title: String, _ fraction: Double, _ skin: PlanSkin) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(title).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(skin.text)
                Spacer()
                Text("\(Int((fraction * 100).rounded())) % benutzt").bvFont(12, .bold, relativeTo: .caption).foregroundStyle(skin.sub)
            }
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.white.opacity(0.10))
                    Capsule().fill(MaxPalette.wordFill).frame(width: max(6, g.size.width * CGFloat(fraction)))
                }
            }
            .frame(height: 10)
        }
        .accessibilityElement(children: .combine)
    }

    private func benefitsCard(_ skin: PlanSkin) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Das hast du").bvFont(13, .black, relativeTo: .caption).foregroundStyle(skin.sub)
            ForEach(plan.allBenefits) { b in
                HStack(spacing: 10) {
                    ArtIcon.il(b.icon, 26)
                    Text(b.title).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(skin.text)
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 32)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .darkPanel(skin)
    }

    private func restoreButton(_ skin: PlanSkin) -> some View {
        Button {
            restoring = true
            Task { await services.plans.restore(); restoring = false }
        } label: {
            Text(restoring ? "Prüft …" : "Käufe wiederherstellen").bvFont(14, .black, relativeTo: .footnote).foregroundStyle(skin.sub).frame(minHeight: 44)
        }
        .buttonStyle(PressableStyle(scale: 0.97))
        .disabled(restoring)
    }
}
