import SwiftUI

// ============================================================================
// Tab „Üben“: Sprachmodus, Rollenspiele (v3), Fehler üben, sieben Spiele.
// ============================================================================

@MainActor struct PracticeView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @State private var rules: GameInfo? = nil

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if store.currentCourse == nil && store.courses.isEmpty {
                    EmptyStateView(kind: .piks, mood: .think, title: "Erst ein Kurs",
                                   message: "Zum Üben brauche ich Wörter. Lade ein Foto hoch oder nimm einen Beispielkurs.",
                                   buttonTitle: "Kurs erstellen", action: { router.sheet = .createChoice })
                } else {
                    planAd
                    voiceCard
                    roleplayCard
                    weakCard
                    SectionLabel(text: "Spiele")
                    let cols = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
                    LazyVGrid(columns: cols, spacing: 12) {
                        ForEach(store.games) { g in
                            gameCard(g)
                        }
                    }
                    footer
                }
            }
            .padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 24)
            .bvColumn(Theme.column)
        }
        .sheet(item: $rules) { g in GameRulesSheet(info: g) }
    }

    // MARK: Werbung (Supervok / Maxvok), schließbar, kommt nach 7 Tagen wieder

    @AppStorage("bv.ad.practice.until") private var adUntil: Double = 0

    @ViewBuilder private var planAd: some View {
        if store.plan != .maxVok && Date().timeIntervalSince1970 > adUntil {
            let target: Plan = store.plan == .free ? .superVok : .maxVok
            PlanAdCard(target: target,
                       onOpen: { router.present(.upgrade(target)) },
                       onClose: { adUntil = Date().addingTimeInterval(7 * 86_400).timeIntervalSince1970 })
        }
    }

    // MARK: Sprachmodus

    private var voiceCard: some View {
        Button { router.present(.voice) } label: {
            HStack(spacing: 14) {
                ZStack {
                    Circle().fill(Theme.blueL)
                    ArtIcon.il("talk", 40)
                }
                .frame(width: 64, height: 64)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Sprachmodus").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                    Text("Sprich mit Piks. Er fragt dich ab.").bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                ArtIcon.ic("caret", 20, tint: Theme.hare)
            }
            .padding(14)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.snow))
            .overlay(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(Theme.blueB, lineWidth: 2.5))
            .liftSmall()
        }
        .buttonStyle(PressableStyle(scale: 0.98))
        .accessibilityLabel("Sprachmodus. Sprich mit Piks. Er fragt dich ab.")
    }

    // MARK: Rollenspiele (v3)

    private var roleplayCard: some View {
        Button { router.present(.roleplay(nil)) } label: {
            HStack(spacing: 14) {
                ZStack {
                    Circle().fill(Theme.purpleL)
                    ArtIcon.il("masks", 40)
                }
                .frame(width: 64, height: 64)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Rollenspiele").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                    Text("Bestell im Café in London, handle auf dem Forum. Die KI spielt mit.").bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                ArtIcon.ic("caret", 20, tint: Theme.hare)
            }
            .padding(14)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.snow))
            .overlay(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(Theme.purpleB, lineWidth: 2.5))
            .liftSmall()
        }
        .buttonStyle(PressableStyle(scale: 0.98))
        .accessibilityLabel("Rollenspiele. Die KI spielt eine Rolle, du erreichst Ziele.")
    }

    // MARK: Fehler üben

    private var weakCard: some View {
        let n = store.weakCards().count
        return Button {
            if n == 0 { return }
            let cards = Array(store.weakCards().prefix(12))
            router.present(.lesson(LessonLaunch(session: store.makeLesson(cards: cards, mode: .weak), title: "Fehler üben", mode: .weak)))
        } label: {
            HStack(spacing: 14) {
                MascotView(kind: .piks, mood: n == 0 ? .happy : .think, width: 64, animated: false, autoBlink: false)
                    .frame(width: 64, height: 64)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Fehler üben").bvDisplay(22, relativeTo: .title3).foregroundStyle(n == 0 ? Theme.wolf : Theme.ink)
                    Text(n == 0 ? "Noch keine Fehler. Das ist gut." : (n == 1 ? "1 Wort hakt noch" : "\(n) Wörter haken noch"))
                        .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                if n > 0 { ArtIcon.ic("caret", 20, tint: Theme.hare) }
            }
            .padding(14)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(n == 0 ? Theme.polar : Theme.snow))
            .overlay(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(n == 0 ? Theme.swan : Theme.orangeInk.opacity(0.5), lineWidth: 2.5))
            .liftSmall()
        }
        .buttonStyle(PressableStyle(scale: 0.98))
        .accessibilityLabel(n == 0 ? "Fehler üben. Noch keine Fehler." : "Fehler üben. \(n) Wörter haken noch.")
    }

    // MARK: Spielkarten

    private func gameCard(_ g: GameInfo) -> some View {
        let t = CourseTint.of(g.color)
        let ok = store.canPlay(g.id)
        let best = store.bestText(g.id)
        return ZStack(alignment: .topTrailing) {
            Button {
                if ok { router.present(.game(g.id)) } else { router.toast(g.need) }
            } label: {
                VStack(alignment: .leading, spacing: 8) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(ok ? t.cl : Theme.polar)
                        ArtIcon.il(ArtNames.safeIL(g.icon), 40).saturation(ok ? 1 : 0).opacity(ok ? 1 : 0.5)
                    }
                    .frame(width: 60, height: 60)
                    Text(g.name).bvDisplay(19, relativeTo: .headline).foregroundStyle(ok ? t.cd : Theme.wolf)
                    Text(ok ? g.subtitle : "Zu wenige Wörter").bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                    if ok {
                        Text(best.isEmpty ? g.xpText : best).bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(Theme.goldInk)
                    } else {
                        HStack(spacing: 4) {
                            ArtIcon.ic("lock", 14, tint: Theme.hare)
                            Text("Gesperrt").bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(Theme.hare)
                        }
                    }
                }
                .padding(14)
                .frame(maxWidth: .infinity, minHeight: 190, alignment: .topLeading)
                .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.snow))
                .overlay(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(ok ? t.c.opacity(0.55) : Theme.swan, lineWidth: 2.5))
                .liftSmall()
            }
            .buttonStyle(PressableStyle(scale: 0.97))
            .accessibilityLabel("\(g.name). \(g.subtitle). " + (ok ? (best.isEmpty ? g.xpText : best) : "Gesperrt. \(g.need)"))
            Button { rules = g } label: {
                ArtIcon.ic("info", 18, tint: Theme.hare).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("Regeln für \(g.name)")
        }
    }

    // MARK: Fuß

    @ViewBuilder
    private var footer: some View {
        if let c = store.currentCourse {
            Text("Wörter aus „\(c.title)“ · \(Fmt.n(store.wordCount(c))) \(store.wordCount(c) == 1 ? "Wort" : "Wörter")")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.hare)
                .frame(maxWidth: .infinity, alignment: .center)
        }
    }
}
