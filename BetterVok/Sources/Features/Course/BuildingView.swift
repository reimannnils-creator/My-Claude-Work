import SwiftUI

// ============================================================================
// Bau-Bildschirm: Piks arbeitet, Fortschritt und Funde laufen live. Danach die bearbeitbare Vorschau (DraftPreviewView).
// Ehrlich: Fehler und „nichts gefunden“ werden benannt, nie ein leerer Kurs vorgetäuscht.
// ============================================================================

@MainActor struct BuildingView: View {
    let launch: BuildLaunch

    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    @State private var progress = BuildProgress(stage: .reading, fraction: 0, message: "Piks fängt an …", foundCards: 0, foundUnits: 0)
    @State private var draft: CourseDraft? = nil
    @State private var errorText: String? = nil
    @State private var task: Task<Void, Never>? = nil

    private let stages: [(BuildStage, String)] = [
        (.reading, "Seiten lesen"),
        (.understanding, "Inhalt verstehen"),
        (.structuring, "In Einheiten ordnen"),
        (.enriching, "Beispiele und Eselsbrücken"),
        (.checking, "Qualität prüfen")
    ]

    var body: some View {
        Group {
            if let d = draft {
                DraftPreviewView(draft: d, inputs: launch.inputs, firstCourse: launch.firstCourse)
            } else {
                buildingBody
            }
        }
        .bvScreen()
        .onAppear { start() }
        .onDisappear { task?.cancel() }
    }

    private var buildingBody: some View {
        VStack(spacing: 18) {
            Spacer(minLength: 10)
            MascotView(kind: .piks, mood: errorText == nil ? .think : .sad, width: 220, talking: false)
            Text(errorText == nil ? "Piks baut deinen Kurs" : "Das hat nicht geklappt")
                .bvDisplay(28, relativeTo: .title).foregroundStyle(Theme.ink).multilineTextAlignment(.center)

            if let e = errorText {
                NoticeCard(style: .error, text: e, detail: "Deine Fotos und dein Text sind noch da. Geh zurück und versuche es nochmal, oder gib den Text von Hand ein.")
                    .frame(maxWidth: 480)
                HStack(spacing: 12) {
                    ChunkyButton(tone: .white, small: true, action: { router.dismissCover() }, label: { Text("Schließen") })
                    ChunkyButton(small: true, action: { start() }, label: { Text("Nochmal versuchen") })
                }
            } else {
                VStack(spacing: 10) {
                    BVProgressBar(value: progress.fraction, tint: Theme.greenB, height: 14)
                    Text(progress.message).bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
                        .accessibilityAddTraits(.updatesFrequently)
                }
                .frame(maxWidth: 420)

                VStack(alignment: .leading, spacing: 8) {
                    ForEach(stages.indices, id: \.self) { i in
                        stageRow(stages[i].0, stages[i].1)
                    }
                }
                .padding(16)
                .frame(maxWidth: 420, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
                .liftSmall()

                HStack(spacing: 10) {
                    foundBadge(count: progress.foundCards, singular: "Karte", plural: "Karten")
                    foundBadge(count: progress.foundUnits, singular: "Einheit", plural: "Einheiten")
                }
                Button("Abbrechen") {
                    task?.cancel()
                    router.dismissCover()
                }
                .bvFont(16, .heavy).foregroundStyle(Theme.wolf).frame(minHeight: 44)
            }
            Spacer(minLength: 10)
        }
        .padding(.horizontal, 20)
        .frame(maxWidth: .infinity)
    }

    private func order(_ s: BuildStage) -> Int {
        switch s {
        case .reading: return 0
        case .understanding: return 1
        case .structuring: return 2
        case .enriching: return 3
        case .checking: return 4
        case .done: return 5
        }
    }

    private func stageRow(_ stage: BuildStage, _ title: String) -> some View {
        let cur = order(progress.stage)
        let mine = order(stage)
        let done = cur > mine
        let active = cur == mine
        return HStack(spacing: 10) {
            ZStack {
                Circle().fill(done ? Theme.green : (active ? Theme.goldL : Theme.polar)).frame(width: 26, height: 26)
                if done { ArtIcon.ic("check", 14, tint: Color.white) }
                else if active { ProgressView().scaleEffect(0.6) }
            }
            Text(title).bvFont(16, active ? .heavy : .bold).foregroundStyle(done || active ? Theme.ink : Theme.hare)
            Spacer()
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(done ? "fertig" : (active ? "läuft" : "wartet"))
    }

    private func foundBadge(count: Int, singular: String, plural: String) -> some View {
        Text(Fmt.plural(count, singular, plural))
            .bvFont(15, .heavy, relativeTo: .subheadline)
            .foregroundStyle(Theme.greenInk)
            .padding(.horizontal, 14).padding(.vertical, 8)
            .background(Capsule().fill(Theme.greenL))
    }

    private func start() {
        errorText = nil
        progress = BuildProgress(stage: .reading, fraction: 0, message: "Piks fängt an …", foundCards: 0, foundUnits: 0)
        task?.cancel()
        let inputs = launch.inputs
        task = Task {
            do {
                let result = try await services.builder.build(inputs, progress: { p in
                    Task { @MainActor in self.progress = p }
                })
                if Task.isCancelled { return }
                if result.course.units.allSatisfy({ $0.cards.isEmpty }) {
                    errorText = "Piks hat in deinem Material keine Karten gefunden."
                    return
                }
                services.feedback.play(.win)
                draft = result
            } catch {
                if Task.isCancelled { return }
                errorText = error.localizedDescription
            }
        }
    }
}
