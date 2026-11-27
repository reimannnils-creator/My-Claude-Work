import SwiftUI
import Combine

// ============================================================================
// Fokus-Sprint: feste Zeit (Einstellungen, Standard 5 Minuten), so viele Aufgaben wie möglich.
// Die Aufgaben kommen aus LessonSession im Modus .focus, die Zeit beendet die Runde (finish()).
// ============================================================================

@MainActor struct FocusSprintView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @State private var launch: LessonLaunch? = nil

    var body: some View {
        if let l = launch {
            LessonView(launch: l)
        } else {
            intro
        }
    }

    private var intro: some View {
        let minutes = max(1, store.profile.focusMinutes)
        let noHearts = store.hearts <= 0
        return VStack(spacing: 0) {
            HStack {
                IconButton(icon: "x", label: "Schließen") { router.dismissCover() }
                Spacer()
            }
            .padding(.horizontal, 8)
            ScrollView {
                VStack(spacing: 16) {
                    MascotView(kind: .flitz, mood: .happy, width: 180).padding(.top, 8)
                    Text("Fokus-Sprint").bvDisplay(32, relativeTo: .largeTitle).foregroundStyle(Theme.ink)
                    Text("\(Fmt.plural(minutes, "Minute", "Minuten")), so viele Aufgaben wie möglich. Fällige und schwache Wörter kommen zuerst. Wenn die Zeit um ist, zählt alles, was du bis dahin geschafft hast.")
                        .bvFont(17, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center).frame(maxWidth: 440)
                    Text("Die Dauer änderst du in den Einstellungen.").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.hare)
                    if noHearts {
                        NoticeCard(style: .warn, text: "Du hast keine Herzen mehr.", detail: "Hol dir unter Üben mit „Fehler üben“ ein Herz zurück, oder warte kurz.")
                            .frame(maxWidth: 440)
                    }
                    Spacer(minLength: 20)
                    ChunkyButton(tone: .blue, wide: true, action: { start() }) { Text("Sprint starten") }
                        .disabled(noHearts)
                        .frame(maxWidth: 420)
                }
                .padding(20)
                .frame(maxWidth: .infinity)
            }
        }
        .bvScreen()
    }

    private func start() {
        let cards = store.focusCards()
        if cards.count < 2 {
            router.toast("Für den Sprint brauchst du mindestens 2 Wörter.")
            return
        }
        launch = LessonLaunch(session: store.makeLesson(cards: cards, mode: .focus), title: "Fokus-Sprint", mode: .focus)
    }
}

/// Restzeit im Kopf der Lektion. Bei Null beendet sie die Runde.
@MainActor struct FocusTimerPill: View {
    @ObservedObject var session: LessonSession
    @State private var left = 0
    private let ticker = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    var body: some View {
        HStack(spacing: 5) {
            ArtIcon.ic("timer", 16, tint: left <= 30 ? Theme.redInk : Theme.blueInk)
            Text(Fmt.time(seconds: left)).bvFont(15, .heavy, relativeTo: .subheadline).monospacedDigit()
                .foregroundStyle(left <= 30 ? Theme.redInk : Theme.blueInk)
        }
        .padding(.horizontal, 12).padding(.vertical, 5)
        .background(Capsule().fill(left <= 30 ? Theme.redL : Theme.blueL))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Noch \(left / 60) Minuten und \(left % 60) Sekunden")
        .onAppear { left = session.remainingSeconds ?? 0 }
        .onReceive(ticker) { _ in
            left = session.remainingSeconds ?? 0
            if left <= 0 && !session.isFinished { session.finish() }
        }
    }
}
