import SwiftUI

// ============================================================================
// Upgrade-Bildschirm (Vollbild) für Supervok und Maxvok, im Aufbau wie bei Duolingo Super und Max:
// Verlauf in der Farbe der Stufe, oben Wechsel Supervok | Maxvok, Piks im Kreis, Vorteile, Vergleich mit Gratis,
// zwei Preiskarten (12 Monate / 1 Monat) und unten ein weißer Knopf. Preise kommen vom App Store (PlanService).
// Solange der App Store die Abos noch nicht kennt, gibt es den 7-Tage-Testzugang (rein lokal).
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
        let st = PlanStyle.of(shown)
        ZStack {
            st.gradient.ignoresSafeArea()
            VStack(spacing: 0) {
                topBar(st)
                ScrollView {
                    VStack(spacing: 18) {
                        hero(st)
                        benefitsCard(st)
                        compareCard(st)
                        if !owned { periodPicker(st) }
                        Color.clear.frame(height: 4)
                    }
                    .padding(.horizontal, 16)
                    .frame(maxWidth: 560)
                    .frame(maxWidth: .infinity)
                }
                bottomBar(st)
            }
        }
        .animation(.easeOut(duration: 0.25), value: shown)
        .environment(\.colorScheme, .light)
        .onChange(of: store.plan) { old, new in
            if new > old { router.toast("Willkommen bei \(new.title)!") }
        }
    }

    // MARK: Kopf

    private func topBar(_ st: PlanStyle) -> some View {
        HStack(spacing: 0) {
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
                            .foregroundStyle(shown == p ? st.ink : Color.white)
                            .padding(.horizontal, 16)
                            .frame(minHeight: 38)
                            .background(Capsule().fill(shown == p ? Color.white : Color.white.opacity(0.2)))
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

    private func hero(_ st: PlanStyle) -> some View {
        let isMax = shown == .maxVok
        return VStack(spacing: 8) {
            ZStack {
                Circle().fill(Color.white.opacity(0.18)).frame(width: 206, height: 206)
                Circle().strokeBorder(isMax ? st.spark : Color.white.opacity(0.55), lineWidth: isMax ? 8 : 4).frame(width: 206, height: 206)
                MascotView(kind: .piks, mood: .cheer, style: isMax ? .gold : .normal, width: 150)
                ArtIcon.il("sparkle", 34).offset(x: 92, y: -88)
                ArtIcon.il("sparkle", 22).offset(x: -98, y: -50)
                ArtIcon.il("sparkle", 26).offset(x: 90, y: 72)
            }
            .frame(height: 220)
            Text(shown.title).bvSticker(42).foregroundStyle(Color.white)
            Text(isMax ? "Alles aus Supervok. Nur mehr davon." : "Lernen ohne Herzen und mit mehr Belohnung.")
                .bvFont(17, .bold)
                .foregroundStyle(Color.white.opacity(0.95))
                .multilineTextAlignment(.center)
        }
        .padding(.top, 2)
    }

    // MARK: Vorteile

    private func benefitsCard(_ st: PlanStyle) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            if shown == .maxVok {
                Text("Alles aus Supervok, dazu:")
                    .bvFont(15, .black)
                    .foregroundStyle(Theme.wolf)
            }
            ForEach(shown.newBenefits) { b in
                HStack(alignment: .top, spacing: 12) {
                    ArtIcon.il(b.icon, 34)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(b.title).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                        Text(b.detail).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .bvCard(padding: 16)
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
            CompareRow(id: "icon", title: "Eigenes Symbol", values: all.map { $0 == .free ? "-" : "ja" })
        ]
    }

    private func compareCard(_ st: PlanStyle) -> some View {
        let cols: [Plan] = [.free, .superVok, .maxVok]
        return VStack(spacing: 0) {
            HStack(spacing: 0) {
                Text("Vergleich").bvFont(15, .black).foregroundStyle(Theme.wolf)
                    .frame(maxWidth: .infinity, alignment: .leading)
                ForEach(cols) { p in
                    Text(p.title).bvFont(12, .black, relativeTo: .caption)
                        .foregroundStyle(p == shown ? st.ink : Theme.label)
                        .frame(width: 66)
                }
            }
            .padding(.bottom, 8)
            ForEach(compareRows) { r in
                HStack(spacing: 0) {
                    Text(r.title).bvFont(15, .bold).foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    ForEach(0..<3, id: \.self) { i in
                        Text(r.values[i])
                            .bvFont(16, cols[i] == shown ? .black : .bold)
                            .foregroundStyle(cols[i] == shown ? st.ink : Theme.wolf)
                            .frame(width: 66, height: 38)
                            .background(cols[i] == shown ? st.ink.opacity(0.08) : Color.clear)
                    }
                }
                .frame(minHeight: 38)
            }
        }
        .frame(maxWidth: .infinity)
        .bvCard(padding: 16)
    }

    // MARK: Preise

    private func periodPicker(_ st: PlanStyle) -> some View {
        HStack(spacing: 12) {
            ForEach([PlanService.Period.year, PlanService.Period.month]) { p in
                periodCard(p, st)
            }
        }
    }

    private func periodCard(_ p: PlanService.Period, _ st: PlanStyle) -> some View {
        let selected = period == p
        let price = services.plans.price(shown, p)
        let sub: String = p == .year ? (services.plans.perMonthOfYear(shown).map { "\($0) pro Monat" } ?? "") : "pro Monat"
        let shape = RoundedRectangle(cornerRadius: Theme.rM, style: .continuous)
        return Button { period = p } label: {
            VStack(spacing: 4) {
                if p == .year {
                    Text("BESTER PREIS").bvFont(11, .black, relativeTo: .caption2).foregroundStyle(Color.white)
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .background(Capsule().fill(st.ink))
                } else {
                    Color.clear.frame(height: 20)
                }
                Text(p.title).bvFont(16, .black).foregroundStyle(Theme.ink)
                Text(price ?? "Preis folgt").bvFont(20, .black).foregroundStyle(st.ink)
                Text(sub).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).frame(minHeight: 17)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
            .background(shape.fill(Color.white))
            .overlay(shape.strokeBorder(selected ? st.ink : Color.clear, lineWidth: 3))
        }
        .buttonStyle(PressableStyle(scale: 0.97))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    // MARK: Unten

    private func bottomBar(_ st: PlanStyle) -> some View {
        let tone = ChunkyTone.custom(base: Color.white, lip: st.lip, text: st.ink)
        return VStack(spacing: 8) {
            if let m = services.plans.message, m != PlanService.notReady {
                Text(m).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Color.white).multilineTextAlignment(.center)
            }
            if owned {
                ownedBar(st, tone)
            } else {
                buyBar(st, tone)
            }
            Button {
                Task { await services.plans.restore() }
            } label: {
                Text("Käufe wiederherstellen").bvFont(13, .black, relativeTo: .footnote).foregroundStyle(Color.white.opacity(0.9))
                    .frame(minHeight: 32)
            }
            .buttonStyle(PressableStyle(scale: 0.97))
            .disabled(services.plans.busy)
            if !owned && services.plans.storeReady {
                Text("Das Abo verlängert sich automatisch und lässt sich jederzeit in den Einstellungen deines Apple-Kontos beenden.")
                    .bvFont(11, .bold, relativeTo: .caption2)
                    .foregroundStyle(Color.white.opacity(0.85))
                    .multilineTextAlignment(.center)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .padding(.bottom, 6)
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder private func ownedBar(_ st: PlanStyle, _ tone: ChunkyTone) -> some View {
        VStack(spacing: 8) {
            Text(ownedLine).bvFont(16, .black).foregroundStyle(Color.white).multilineTextAlignment(.center)
            ChunkyButton(tone: tone, wide: true, action: {
                router.dismissCover()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { router.push(.appIcons) }
            }, label: { Text("App-Symbol wählen") })
        }
    }

    private var ownedLine: String {
        if store.plan > shown { return "Du hast \(store.plan.title). Das schließt \(shown.title) ein." }
        if case .trial(let d) = store.planSource { return "Testzugang: noch \(d) \(d == 1 ? "Tag" : "Tage")" }
        return "Du hast \(shown.title)."
    }

    @ViewBuilder private func buyBar(_ st: PlanStyle, _ tone: ChunkyTone) -> some View {
        let trial = store.canStartTrial(shown)
        VStack(spacing: 8) {
            if services.plans.storeReady {
                let price = services.plans.price(shown, period) ?? ""
                ChunkyButton(tone: tone, wide: true, action: {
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
                ChunkyButton(tone: tone, wide: true, action: {
                    _ = store.startTrial(shown)
                }, label: { Text("\(AppStore.trialDays) Tage gratis testen") })
                Text("Der App Store kennt die Abos noch nicht. Der Testzugang läuft nur auf diesem Gerät.")
                    .bvFont(11, .bold, relativeTo: .caption2)
                    .foregroundStyle(Color.white.opacity(0.85))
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
