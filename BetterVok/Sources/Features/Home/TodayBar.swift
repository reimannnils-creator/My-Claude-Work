import SwiftUI

// ============================================================================
// „Heute“: eine schmale Zeile über dem Pfad (statt vier Karten) und das Blatt dahinter.
// Die Zeile sagt in einem Satz, wie es der Serie geht. Das Blatt hat Nächster Schritt, Tagesziel, Piks-Tipp, fällige Wörter, Waldpost.
// Ein Job pro Bildschirm: Der Pfad bleibt das Wichtigste.
// ============================================================================

@MainActor struct TodayBar: View {
    @EnvironmentObject private var store: AppStore
    var onTap: () -> Void

    private var mood: StreakMood { return store.streakMood }

    private var untilMidnight: String {
        let m = store.minutesLeftToday
        if m >= 120 { return "\(m / 60) Stunden" }
        if m >= 60 { return "1 Stunde" }
        return "\(max(1, m)) \(m == 1 ? "Minute" : "Minuten")"
    }

    private var texts: (title: String, sub: String, urgent: Bool) {
        let goal = max(1, store.profile.goal)
        switch mood {
        case .atRisk:
            if store.freezes > 0 {
                return ("Heute noch nicht gelernt", "Der Winterschlaf schützt deine Serie. Eine Lektion ist trotzdem schöner.", false)
            }
            return ("Deine Serie endet in \(untilMidnight)", "\(store.streak) \(store.streak == 1 ? "Tag" : "Tage") stehen auf dem Spiel. Eine Lektion reicht.", true)
        case .sleeping:
            return ("Piks hat für dich geschlafen", "Gestern hat der Winterschlaf geholfen. Heute lernst du selbst, sonst ist die Serie weg.", true)
        case .lost(let n):
            return ("Neu anfangen?", "Deine Serie von \(n) Tagen ist gerissen. Eine Lektion, und die Flamme brennt wieder.", false)
        case .safe, .none:
            if store.xpToday >= goal { return ("Tagesziel geschafft", "\(store.xpToday) von \(goal) XP. Alles darüber ist Zugabe.", false) }
            return ("Heute", "\(store.xpToday) von \(goal) XP · \(store.dueCount > 0 ? "\(store.dueCount) Wörter fällig" : "nichts fällig")", false)
        }
    }

    var body: some View {
        let t = texts
        Button(action: onTap) {
            HStack(spacing: Space.s) {
                ArtIcon.il(t.urgent ? "flame" : "calendar", 30)
                    .saturation(mood == .none ? 0 : 1)
                VStack(alignment: .leading, spacing: 1) {
                    Text(t.title).bvFont(17, .heavy).foregroundStyle(t.urgent ? Theme.orangeInk : Theme.ink)
                        .lineLimit(1).minimumScaleFactor(0.8)
                    Text(t.sub).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).lineLimit(2)
                }
                Spacer(minLength: 0)
                ArtIcon.ic("caret", 18, tint: Theme.wolf).rotationEffect(.degrees(-90))
            }
            .padding(.horizontal, Space.m).padding(.vertical, Space.xs)
            .frame(minHeight: 56)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(t.urgent ? Theme.orangeL : Theme.snow))
            .liftSmall()
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityLabel("\(t.title). \(t.sub)")
        .accessibilityHint("Öffnet Heute")
    }
}

/// Karte „Heute fällig“ (früher direkt auf Home).
@MainActor struct DueCard: View {
    @EnvironmentObject private var store: AppStore
    var onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: Space.s) {
                ArtIcon.il("calendar", 32)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Heute fällig").bvFont(18, .heavy).foregroundStyle(Theme.ink)
                    Text(store.dueCount == 1 ? "1 Wort wartet auf Wiederholung" : "\(store.dueCount) Wörter warten auf Wiederholung")
                        .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer()
                ArtIcon.ic("caret", 18, tint: Theme.wolf).rotationEffect(.degrees(-90))
            }
            .padding(14)
            .frame(minHeight: 64)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
            .liftSmall()
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
    }
}

@MainActor struct TodaySheet: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.dismiss) private var dismiss
    @State private var tip = ""

    private var actions: LearnActions { return LearnActions(store: store, services: services, router: router) }

    /// Erst das Blatt schließen, dann (nach der Animation) die Aktion starten, weil iOS nur eine Präsentation zugleich zeigt.
    private func later(_ f: @escaping () -> Void) {
        dismiss()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { f() }
    }

    var body: some View {
        let goal = max(1, store.profile.goal)
        return ScrollView {
            VStack(spacing: Space.m) {
                SheetHeader(title: "Heute", subtitle: "Was heute zählt, an einem Ort.")
                VStack(alignment: .leading, spacing: Space.xs) {
                    HStack {
                        Text("Tagesziel").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                        Spacer()
                        Text("\(min(store.xpToday, 9999)) von \(goal) XP").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.goldInk)
                    }
                    BVProgressBar(value: min(1, Double(store.xpToday) / Double(goal)), tint: Theme.gold, height: 14)
                }
                .padding(Space.m)
                .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
                .accessibilityElement(children: .combine)
                NextStepCard(step: store.nextStep(), onGo: { let n = store.nextStep(); later { actions.runNextStep(n, store.currentCourse) } })
                if store.dueCount > 0 { DueCard(onTap: { later { actions.startDue() } }) }
                if !tip.isEmpty { PiksTipCard(text: tip) }
                WaldpostCard(onOpen: { later { router.present(.waldpost) } })
            }
            .padding(Space.l)
        }
        .onAppear { if tip.isEmpty { tip = store.tip() } }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationCornerRadius(Theme.rL)
        .presentationBackground(Theme.paper)
    }
}
