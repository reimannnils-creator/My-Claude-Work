import SwiftUI

// ============================================================================
// Upgrade-Bildschirm (Vollbild) für Supervok und Maxvok im dunklen Aufbau nach Duolingo Super und Max (UI/MaxStage.swift):
//   Supervok  dunkelblau, Piks als Komet, pinker Knopf
//   Maxvok    schwarz, Piks als 3D-Figur mit Spiegelung und mitgehendem Glow, „MAX“ grün zu cyan
// Oben Wechsel Supervok | Maxvok, dann Vorteile, Vergleich mit Gratis, zwei Preiskarten (12 Monate / 1 Monat) und unten der Knopf.
// Preise kommen vom App Store (PlanService). Solange der App Store die Abos noch nicht kennt, gibt es den 7-Tage-Testzugang (rein lokal).
// ============================================================================

@MainActor struct UpgradeView: View {
    let initial: Plan
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var shown: Plan
    @State private var period: PlanService.Period = .year

    init(initial: Plan) {
        self.initial = initial
        _shown = State(initialValue: initial == .free ? .superVok : initial)
    }

    private var owned: Bool { return store.plan >= shown }

    var body: some View {
        let skin = PlanSkin.of(shown)
        ZStack {
            skin.gradient.ignoresSafeArea()
            VStack(spacing: 0) {
                topBar(skin)
                ScrollView {
                    VStack(spacing: 18) {
                        hero(skin)
                        benefitsCard(skin)
                        compareCard(skin)
                        if !owned { periodPicker(skin) }
                        Color.clear.frame(height: 4)
                    }
                    .padding(.horizontal, 16)
                    .frame(maxWidth: 560)
                    .frame(maxWidth: .infinity)
                }
                bottomBar(skin)
            }
        }
        .animation(.easeOut(duration: 0.25), value: shown)
        .environment(\.colorScheme, .dark)
        .onChange(of: store.plan) { old, new in
            if new > old { router.toast("Willkommen bei \(new.title)!") }
        }
    }

    // MARK: Kopf

    private func topBar(_ skin: PlanSkin) -> some View {
        let onAccent = shown == .maxVok ? Color(hex: 0x03242A) : Color.white
        return HStack(spacing: 0) {
            Button { router.dismissCover() } label: {
                ArtIcon.ic("x", 22, tint: Color.white).frame(width: 48, height: 48).contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("Schließen")
            Spacer(minLength: 0)
            HStack(spacing: 4) {
                ForEach([Plan.superVok, Plan.maxVok]) { p in
                    Button { shown = p } label: {
                        Text(p.title)
                            .bvFont(15, .black)
                            .foregroundStyle(shown == p ? onAccent : Color.white)
                            .padding(.horizontal, 16)
                            .frame(minHeight: 38)
                            .background(Capsule().fill(shown == p ? skin.accent : Color.white.opacity(0.12)))
                    }
                    .buttonStyle(PressableStyle(scale: 0.95))
                    .accessibilityAddTraits(shown == p ? .isSelected : [])
                }
            }
            Spacer(minLength: 0)
            Color.clear.frame(width: 48, height: 48)
        }
        .padding(.horizontal, 8)
    }

    @ViewBuilder private func hero(_ skin: PlanSkin) -> some View {
        let isMax = shown == .maxVok
        VStack(spacing: 8) {
            if isMax {
                MaxHero(piksWidth: 270, glowSize: 380, reflection: true)
                    .frame(height: 270 * 1.40)
                MaxWordmark(size: 78)
            } else {
                SuperHero(size: 230)
                    .frame(height: 230)
                SuperWordmark(size: 52)
            }
            Text(isMax ? "Alles aus Supervok. Dazu KI-Guthaben von uns und Werkzeuge für große Kurse." : "Lernen ohne Herzen und mit mehr Belohnung.")
                .bvFont(17, .bold)
                .foregroundStyle(skin.sub)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.top, 2)
    }

    // MARK: Vorteile

    private func benefitsCard(_ skin: PlanSkin) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            if shown == .maxVok {
                Text("Alles aus Supervok, dazu:")
                    .bvFont(15, .black)
                    .foregroundStyle(skin.sub)
            }
            ForEach(shown.newBenefits) { b in
                HStack(alignment: .top, spacing: 12) {
                    ArtIcon.il(b.icon, 34)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(b.title).bvFont(17, .heavy).foregroundStyle(skin.text)
                        Text(b.detail).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(skin.sub)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .darkPanel(skin)
    }

    // MARK: Vergleich

    private struct CompareRow: Identifiable {
        let id: String
        let title: String
        let values: [String]    // Gratis, Supervok, Maxvok
    }

    private var compareRows: [CompareRow] {
        let all: [Plan] = [.free, .superVok, .maxVok]
        return [
            CompareRow(id: "hearts", title: "Herzen", values: all.map { $0.unlimitedHearts ? "∞" : "5" }),
            CompareRow(id: "freeze", title: "Winterschlaf", values: all.map { "\($0.freezeCap)" }),
            CompareRow(id: "pilze", title: "Pilze je Lektion", values: all.map { "x\($0.pilzFactor)" }),
            CompareRow(id: "chat", title: "Chat-XP am Tag", values: all.map { "\($0.chatXpCap)" }),
            CompareRow(id: "icon", title: "Eigenes Symbol", values: all.map { $0 == .free ? "-" : "ja" }),
            CompareRow(id: "credit", title: "KI-Guthaben von uns", values: all.map { $0 == .maxVok ? "ja" : "-" }),
            CompareRow(id: "skill", title: "Claude-Skill Kursbauer", values: all.map { $0 == .maxVok ? "ja" : "-" }),
            CompareRow(id: "zip", title: "Kurs-ZIP", values: all.map { $0 == .maxVok ? "ja" : "-" })
        ]
    }

    private func compareCard(_ skin: PlanSkin) -> some View {
        let cols: [Plan] = [.free, .superVok, .maxVok]
        return VStack(spacing: 0) {
            HStack(spacing: 0) {
                Text("Vergleich").bvFont(15, .black).foregroundStyle(skin.sub)
                    .frame(maxWidth: .infinity, alignment: .leading)
                ForEach(cols) { p in
                    Text(p.title).bvFont(12, .black, relativeTo: .caption)
                        .foregroundStyle(p == shown ? skin.accent : skin.sub)
                        .frame(width: 66)
                }
            }
            .padding(.bottom, 8)
            ForEach(compareRows) { r in
                HStack(spacing: 0) {
                    Text(r.title).bvFont(15, .bold).foregroundStyle(skin.text)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    ForEach(0..<3, id: \.self) { i in
                        Text(r.values[i])
                            .bvFont(16, cols[i] == shown ? .black : .bold)
                            .foregroundStyle(cols[i] == shown ? skin.accent : skin.sub)
                            .frame(width: 66, height: 38)
                            .background(cols[i] == shown ? skin.accent.opacity(0.14) : Color.clear)
                    }
                }
                .frame(minHeight: 38)
            }
        }
        .frame(maxWidth: .infinity)
        .darkPanel(skin)
    }

    // MARK: Preise

    private func periodPicker(_ skin: PlanSkin) -> some View {
        HStack(spacing: 12) {
            ForEach([PlanService.Period.year, PlanService.Period.month]) { p in
                periodCard(p, skin)
            }
        }
    }

    private func periodCard(_ p: PlanService.Period, _ skin: PlanSkin) -> some View {
        let selected = period == p
        let price = services.plans.price(shown, p)
        let sub: String = p == .year ? (services.plans.perMonthOfYear(shown).map { "\($0) pro Monat" } ?? "") : "pro Monat"
        let shape = RoundedRectangle(cornerRadius: Theme.rM, style: .continuous)
        let onAccent = shown == .maxVok ? Color(hex: 0x03242A) : Color.white
        return Button { period = p } label: {
            VStack(spacing: 4) {
                if p == .year {
                    Text("BESTER PREIS").bvFont(11, .black, relativeTo: .caption2).foregroundStyle(onAccent)
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .background(Capsule().fill(skin.accent))
                } else {
                    Color.clear.frame(height: 20)
                }
                Text(p.title).bvFont(16, .black).foregroundStyle(skin.text)
                Text(price ?? "Preis folgt").bvFont(20, .black).foregroundStyle(skin.accent)
                Text(sub).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(skin.sub).frame(minHeight: 17)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
            .background(shape.fill(skin.panel))
            .overlay(shape.strokeBorder(selected ? skin.accent : skin.edge, lineWidth: selected ? 3 : 1.5))
        }
        .buttonStyle(PressableStyle(scale: 0.97))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    // MARK: Unten

    private func bottomBar(_ skin: PlanSkin) -> some View {
        return VStack(spacing: 8) {
            if let m = services.plans.message, m != PlanService.notReady {
                Text(m).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Color.white).multilineTextAlignment(.center)
            }
            if owned {
                ownedBar(skin)
            } else {
                buyBar(skin)
            }
            Button {
                Task { await services.plans.restore() }
            } label: {
                Text("Käufe wiederherstellen").bvFont(13, .black, relativeTo: .footnote).foregroundStyle(skin.sub)
                    .frame(minHeight: 32)
            }
            .buttonStyle(PressableStyle(scale: 0.97))
            .disabled(services.plans.busy)
            if !owned && services.plans.storeReady {
                Text("Das Abo verlängert sich automatisch und lässt sich jederzeit in den Einstellungen deines Apple-Kontos beenden.")
                    .bvFont(11, .bold, relativeTo: .caption2)
                    .foregroundStyle(skin.sub)
                    .multilineTextAlignment(.center)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .padding(.bottom, 6)
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder private func ownedBar(_ skin: PlanSkin) -> some View {
        VStack(spacing: 8) {
            Text(ownedLine).bvFont(16, .black).foregroundStyle(Color.white).multilineTextAlignment(.center)
            ChunkyButton(tone: skin.button, wide: true, action: {
                router.dismissCover()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { router.push(.planManage) }
            }, label: { Text("\(store.plan.title) verwalten") })
        }
    }

    private var ownedLine: String {
        if store.plan > shown { return "Du hast \(store.plan.title). Das schließt \(shown.title) ein." }
        if case .trial(let d) = store.planSource { return "Testzugang: noch \(d) \(d == 1 ? "Tag" : "Tage")" }
        return "Du hast \(shown.title)."
    }

    @ViewBuilder private func buyBar(_ skin: PlanSkin) -> some View {
        let trial = store.canStartTrial(shown)
        VStack(spacing: 8) {
            if services.plans.storeReady {
                let price = services.plans.price(shown, period) ?? ""
                ChunkyButton(tone: skin.button, wide: true, action: {
                    Task { await services.plans.purchase(shown, period) }
                }, label: { Text(price.isEmpty ? "\(shown.title) holen" : "\(shown.title) holen · \(price)") })
                .disabled(services.plans.busy)
                if trial {
                    Button {
                        _ = store.startTrial(shown)
                    } label: {
                        Text("\(AppStore.trialDays) Tage testen").bvFont(15, .black).foregroundStyle(Color.white).frame(minHeight: 36)
                    }
                    .buttonStyle(PressableStyle(scale: 0.97))
                }
            } else if trial {
                ChunkyButton(tone: skin.button, wide: true, action: {
                    _ = store.startTrial(shown)
                }, label: { Text("\(AppStore.trialDays) Tage gratis testen") })
                Text("Der App Store kennt die Abos noch nicht. Der Testzugang läuft nur auf diesem Gerät.")
                    .bvFont(11, .bold, relativeTo: .caption2)
                    .foregroundStyle(skin.sub)
                    .multilineTextAlignment(.center)
            } else {
                Text("Der App Store kennt die Abos noch nicht. Dein Testzugang für \(shown.title) wurde schon genutzt.")
                    .bvFont(13, .bold, relativeTo: .footnote)
                    .foregroundStyle(Color.white)
                    .multilineTextAlignment(.center)
                    .padding(.vertical, 8)
            }
        }
    }
}
