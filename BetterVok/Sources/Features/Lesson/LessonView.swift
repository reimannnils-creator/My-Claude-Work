import SwiftUI

/// Spielt eine Lektion: Fortschritt, Herzen, Combo, Aufgaben, Feedback, Abschluss.
struct LessonView: View {
    let course: Course
    let lesson: Lesson

    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var session: LessonSession

    @State private var showQuit = false
    @State private var rewardApplied = false

    // Entwürfe der aktuellen Aufgabe
    @State private var choice: String? = nil
    @State private var typed = ""
    @State private var chosenWords: [Int] = []
    @State private var showHint = false
    @FocusState private var typeFocused: Bool

    init(course: Course, lesson: Lesson) {
        self.course = course
        self.lesson = lesson
        _session = StateObject(wrappedValue: LessonSession(lesson: lesson))
    }

    var body: some View {
        ZStack {
            Theme.cream.ignoresSafeArea()
            if session.isFinished {
                finishView
            } else if session.isOutOfHearts {
                outOfHeartsView
            } else {
                playingView
            }
        }
        .onChange(of: session.isFinished) { _, done in
            if done { applyReward() }
        }
        .onChange(of: session.current?.id) { _, _ in
            resetDrafts()
        }
        .alert("Lektion beenden?", isPresented: $showQuit) {
            Button("Weiterlernen", role: .cancel) {}
            Button("Beenden", role: .destructive) { dismiss() }
        } message: {
            Text("Dein Fortschritt in dieser Lektion geht verloren.")
        }
    }

    // MARK: Spielansicht

    private var playingView: some View {
        VStack(spacing: 0) {
            topBar
            if let item = session.current {
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        exerciseBody(item.exercise, item: item)
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 20)
                    .padding(.bottom, 24)
                    .bvReadable()
                }
                .scrollIndicators(.hidden)
                .scrollDismissesKeyboard(.interactively)
                .id(item.id)
            } else {
                Spacer()
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            bottomBar
        }
    }

    private var topBar: some View {
        VStack(spacing: 8) {
            HStack(spacing: 10) {
                Button {
                    showQuit = true
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 18, weight: .heavy))
                        .foregroundStyle(Theme.muted)
                        .frame(width: 44, height: 44)
                }
                .accessibilityLabel("Lektion schließen")

                BVProgressBar(value: session.progress)

                HStack(spacing: 4) {
                    Image(systemName: "heart.fill")
                        .foregroundStyle(Theme.red)
                    Text("\(session.hearts)")
                        .font(Font.bv(.headline, .heavy))
                        .foregroundStyle(Theme.red)
                }
                .frame(minWidth: 52, minHeight: 44)
                .accessibilityLabel("\(session.hearts) Herzen")
            }
            .padding(.horizontal, 12)

            if session.combo >= 3 {
                HStack(spacing: 6) {
                    Image(systemName: "flame.fill")
                    Text("\(session.combo) richtig in Folge")
                }
                .font(Font.bv(.footnote, .heavy))
                .foregroundStyle(Theme.ink)
                .padding(.horizontal, 12)
                .frame(minHeight: 30)
                .background(Capsule().fill(Theme.gold))
                .transition(.scale.combined(with: .opacity))
            }
        }
        .padding(.top, 8)
        .bvReadable()
        .animation(.spring(response: 0.35, dampingFraction: 0.7), value: session.combo >= 3)
    }

    // MARK: Aufgaben

    @ViewBuilder
    private func exerciseBody(_ ex: Exercise, item: LessonSession.Item) -> some View {
        switch ex.kind {
        case .multipleChoice:
            instruction("Wähle die richtige Antwort")
            promptText(ex.prompt)
            VStack(spacing: 12) {
                ForEach(Array(ex.options.enumerated()), id: \.offset) { entry in
                    optionButton(entry.element, exercise: ex)
                }
            }
        case .typeAnswer:
            instruction("Schreibe die Übersetzung")
            promptText(ex.prompt)
            typeField
            if let hint = ex.hint, !hint.isEmpty {
                Button {
                    showHint = true
                } label: {
                    Label(showHint ? hint : "Tipp anzeigen", systemImage: "lightbulb.fill")
                        .font(Font.bv(.footnote, .bold))
                        .foregroundStyle(Theme.goldDark)
                        .frame(minHeight: 44, alignment: .leading)
                }
                .disabled(showHint)
            }
        case .match:
            instruction("Finde die Paare")
            MatchExerciseView(pairs: ex.pairs) { allCorrect in
                session.submit(isCorrect: allCorrect,
                               correctText: allCorrect ? "" : "Einige Paare saßen nicht beim ersten Versuch.")
                if allCorrect { BVHaptics.success() } else { BVHaptics.error() }
            }
        case .buildSentence:
            instruction("Baue den Satz")
            promptText(ex.prompt)
            buildArea(ex)
        }
    }

    private func instruction(_ text: String) -> some View {
        Text(text)
            .font(Font.bv(.title3, .heavy))
            .foregroundStyle(Theme.forest)
    }

    private func promptText(_ text: String) -> some View {
        Text(text)
            .font(Font.bv(.largeTitle, .heavy))
            .foregroundStyle(Theme.ink)
            .multilineTextAlignment(.leading)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 6)
    }

    // Multiple Choice

    private func optionState(_ option: String, exercise ex: Exercise) -> OptionRow.State {
        if session.feedback != nil {
            if option == ex.answer { return .correct }
            if option == choice { return .wrong }
            return .dimmed
        }
        return option == choice ? .selected : .idle
    }

    private func optionButton(_ option: String, exercise ex: Exercise) -> some View {
        Button {
            guard session.feedback == nil else { return }
            choice = option
            BVHaptics.tap()
        } label: {
            OptionRow(text: option, state: optionState(option, exercise: ex))
        }
        .buttonStyle(.plain)
        .disabled(session.feedback != nil)
    }

    // Tippen

    private var typeField: some View {
        TextField("Antwort eingeben", text: $typed)
            .focused($typeFocused)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .submitLabel(.done)
            .onSubmit { checkCurrent() }
            .disabled(session.feedback != nil)
            .font(Font.bv(.title2, .semibold))
            .padding(.horizontal, 18)
            .frame(minHeight: 60)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.card))
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .stroke(typeFocused ? Theme.blue : Theme.line, lineWidth: 3)
            )
            .task {
                try? await Task.sleep(nanoseconds: 350_000_000)
                typeFocused = true
            }
    }

    // Satz bauen

    private func word(_ ex: Exercise, _ index: Int) -> String {
        index >= 0 && index < ex.words.count ? ex.words[index] : ""
    }

    private func buildArea(_ ex: Exercise) -> some View {
        VStack(alignment: .leading, spacing: 18) {
            FlowLayout(spacing: 8) {
                ForEach(chosenWords, id: \.self) { idx in
                    Button {
                        guard session.feedback == nil else { return }
                        chosenWords.removeAll { $0 == idx }
                        BVHaptics.tap()
                    } label: {
                        WordChip(text: word(ex, idx))
                    }
                    .buttonStyle(.plain)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 72, alignment: .topLeading)
            .padding(12)
            .background(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(Theme.creamDark.opacity(0.55))
            )

            FlowLayout(spacing: 8) {
                ForEach(Array(ex.words.indices), id: \.self) { idx in
                    let used = chosenWords.contains(idx)
                    Button {
                        guard session.feedback == nil, !used else { return }
                        chosenWords.append(idx)
                        BVHaptics.tap()
                    } label: {
                        WordChip(text: word(ex, idx))
                    }
                    .buttonStyle(.plain)
                    .opacity(used ? 0.25 : 1)
                    .disabled(used)
                }
            }
        }
    }

    // MARK: Untere Leiste

    @ViewBuilder
    private var bottomBar: some View {
        if let fb = session.feedback {
            feedbackBar(fb)
        } else if let item = session.current, item.exercise.kind != .match {
            Button {
                checkCurrent()
            } label: {
                Text("Prüfen")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .primary))
            .disabled(!canCheck(item.exercise))
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 8)
            .frame(maxWidth: Theme.maxContentWidth)
            .frame(maxWidth: .infinity)
            .background(Theme.cream.ignoresSafeArea(edges: .bottom))
        }
    }

    private func feedbackBar(_ fb: LessonSession.Feedback) -> some View {
        let tint = fb.isCorrect ? Theme.leafTint : Theme.redTint
        let strong = fb.isCorrect ? Theme.leafDark : Theme.redDark
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: fb.isCorrect ? "checkmark.circle.fill" : "xmark.circle.fill")
                    .font(.system(size: 34))
                    .foregroundStyle(strong)
                VStack(alignment: .leading, spacing: 4) {
                    Text(fb.isCorrect ? praise : "Nicht ganz")
                        .font(Font.bv(.title3, .heavy))
                        .foregroundStyle(strong)
                    if !fb.isCorrect, !fb.correctText.isEmpty {
                        Text("Richtig: \(fb.correctText)")
                            .font(Font.bv(.callout, .semibold))
                            .foregroundStyle(strong)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if fb.isCorrect, session.combo >= 3 {
                        Text("\(session.combo) richtig in Folge")
                            .font(Font.bv(.footnote, .bold))
                            .foregroundStyle(strong)
                    }
                }
                Spacer(minLength: 0)
            }
            Button {
                advance()
            } label: {
                Text("Weiter")
            }
            .buttonStyle(ChunkyButtonStyle(kind: fb.isCorrect ? .primary : .danger))
        }
        .padding(.horizontal, 20)
        .padding(.top, 16)
        .padding(.bottom, 8)
        .frame(maxWidth: Theme.maxContentWidth)
        .frame(maxWidth: .infinity)
        .background(tint.ignoresSafeArea(edges: .bottom))
    }

    private var praise: String {
        let words = ["Richtig!", "Stark!", "Super!", "Genau!", "Sehr gut!"]
        return words[session.solved % words.count]
    }

    // MARK: Logik

    private func canCheck(_ ex: Exercise) -> Bool {
        switch ex.kind {
        case .multipleChoice: return choice != nil
        case .typeAnswer: return !typed.bvTrimmed.isEmpty
        case .buildSentence: return !chosenWords.isEmpty
        case .match: return false
        }
    }

    private func checkCurrent() {
        guard session.feedback == nil, let item = session.current else { return }
        let ex = item.exercise
        guard canCheck(ex) else { return }
        var correct = false
        switch ex.kind {
        case .multipleChoice:
            correct = (choice == ex.answer)
        case .typeAnswer:
            correct = AnswerMatcher.isCorrect(given: typed, expected: ex.answer)
        case .buildSentence:
            let sentence = chosenWords.map { word(ex, $0) }.joined(separator: " ")
            correct = AnswerMatcher.isCorrect(given: sentence, expected: ex.answer)
        case .match:
            return
        }
        typeFocused = false
        if correct { BVHaptics.success() } else { BVHaptics.error() }
        session.submit(isCorrect: correct, correctText: ex.answer)
    }

    private func advance() {
        BVHaptics.tap()
        session.advance()
    }

    private func resetDrafts() {
        choice = nil
        typed = ""
        chosenWords = []
        showHint = false
    }

    private func applyReward() {
        guard !rewardApplied else { return }
        rewardApplied = true
        store.completeLesson(courseID: course.id, lessonID: lesson.id, xp: session.xpGained)
        BVHaptics.success()
    }

    // MARK: Abschluss

    private var finishView: some View {
        ZStack {
            ConfettiView()
            VStack(spacing: 20) {
                Spacer(minLength: 0)
                PiksView(mood: .happy, bounce: true)
                    .frame(maxWidth: 260)
                    .padding(.horizontal, 40)
                Text("Lektion geschafft!")
                    .font(Font.bv(.largeTitle, .heavy))
                    .foregroundStyle(Theme.forest)
                    .multilineTextAlignment(.center)
                HStack(spacing: 12) {
                    statTile(value: "+\(session.xpGained)", label: "XP", tint: Theme.goldTint, edge: Theme.goldDark)
                    statTile(value: "\(session.firstTryCorrect)/\(session.total)", label: "auf Anhieb", tint: Theme.leafTint, edge: Theme.leafDark)
                    statTile(value: "\(store.currentStreak)", label: store.currentStreak == 1 ? "Tag Serie" : "Tage Serie", tint: Theme.blueTint, edge: Theme.blueDark)
                }
                Spacer(minLength: 0)
                Button {
                    dismiss()
                } label: {
                    Text("Weiter")
                }
                .buttonStyle(ChunkyButtonStyle(kind: .primary))
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 16)
            .bvReadable()
        }
    }

    private func statTile(value: String, label: String, tint: Color, edge: Color) -> some View {
        VStack(spacing: 4) {
            Text(value)
                .font(Font.bv(.title2, .heavy))
                .foregroundStyle(Theme.ink)
                .minimumScaleFactor(0.7)
                .lineLimit(1)
            Text(label)
                .font(Font.bv(.caption, .bold))
                .foregroundStyle(Theme.muted)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, minHeight: 78)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(tint))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(edge.opacity(0.5), lineWidth: 2))
    }

    private var outOfHeartsView: some View {
        VStack(spacing: 18) {
            Spacer(minLength: 0)
            PiksView()
                .frame(maxWidth: 220)
                .padding(.horizontal, 40)
                .saturation(0.6)
            Image(systemName: "heart.slash.fill")
                .font(.system(size: 34))
                .foregroundStyle(Theme.red)
            Text("Keine Herzen mehr")
                .font(Font.bv(.largeTitle, .heavy))
                .foregroundStyle(Theme.forest)
                .multilineTextAlignment(.center)
            Text("Das war knapp. Versuch die Lektion gleich noch einmal, Piks drückt dir die Daumen.")
                .font(Font.bv(.callout, .medium))
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 16)
            Spacer(minLength: 0)
            Button {
                session.reset()
                resetDrafts()
            } label: {
                Text("Nochmal versuchen")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .primary))
            Button {
                dismiss()
            } label: {
                Text("Beenden")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .secondary))
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 16)
        .bvReadable()
    }
}

// MARK: - Bausteine

/// Eine Antwortzeile bei Multiple Choice.
private struct OptionRow: View {
    enum State { case idle, selected, correct, wrong, dimmed }

    let text: String
    let state: State

    private var fill: Color {
        switch state {
        case .idle, .dimmed: return Theme.card
        case .selected: return Theme.blueTint
        case .correct: return Theme.leafTint
        case .wrong: return Theme.redTint
        }
    }

    private var edge: Color {
        switch state {
        case .idle, .dimmed: return Theme.line
        case .selected: return Theme.blue
        case .correct: return Theme.leafDark
        case .wrong: return Theme.red
        }
    }

    var body: some View {
        HStack {
            Text(text)
                .font(Font.bv(.title3, .bold))
                .foregroundStyle(Theme.ink)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 8)
            if state == .correct {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.leafDark)
            } else if state == .wrong {
                Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.red)
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 14)
        .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(fill))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(edge, lineWidth: 2.5))
        .opacity(state == .dimmed ? 0.55 : 1)
        .contentShape(Rectangle())
    }
}

/// Wort-Chip beim Satzbauen.
private struct WordChip: View {
    let text: String

    var body: some View {
        Text(text)
            .font(Font.bv(.headline, .bold))
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 14)
            .frame(minHeight: 44)
            .background(
                ZStack {
                    RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.line).offset(y: 3)
                    RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.card)
                }
            )
            .padding(.bottom, 3)
            .contentShape(Rectangle())
    }
}

/// Zuordnen: links tippen, rechts tippen. Fertig, wenn alle Paare gefunden sind.
@MainActor
private struct MatchExerciseView: View {
    let pairs: [[String]]
    let onFinished: (Bool) -> Void

    @State private var rightOrder: [Int]
    @State private var selectedLeft: Int? = nil
    @State private var selectedRight: Int? = nil
    @State private var matchedLeft: Set<Int> = []
    @State private var matchedRight: Set<Int> = []
    @State private var flashLeft: Int? = nil
    @State private var flashRight: Int? = nil
    @State private var mistakes = 0
    @State private var reported = false

    init(pairs: [[String]], onFinished: @escaping (Bool) -> Void) {
        let valid = pairs.filter { $0.count >= 2 }
        self.pairs = valid
        self.onFinished = onFinished
        let identity = Array(valid.indices)
        var order = identity.shuffled()
        if order == identity, order.count > 1 {
            order.append(order.removeFirst())
        }
        _rightOrder = State(initialValue: order)
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(spacing: 12) {
                ForEach(pairs.indices, id: \.self) { i in
                    tile(pairs[i][0],
                         matched: matchedLeft.contains(i),
                         selected: selectedLeft == i,
                         wrong: flashLeft == i) {
                        tapLeft(i)
                    }
                }
            }
            VStack(spacing: 12) {
                ForEach(rightOrder, id: \.self) { j in
                    tile(pairs[j][1],
                         matched: matchedRight.contains(j),
                         selected: selectedRight == j,
                         wrong: flashRight == j) {
                        tapRight(j)
                    }
                }
            }
        }
    }

    private func tile(_ text: String, matched: Bool, selected: Bool, wrong: Bool, action: @escaping () -> Void) -> some View {
        let fill: Color = matched ? Theme.leafTint : (wrong ? Theme.redTint : (selected ? Theme.blueTint : Theme.card))
        let edge: Color = matched ? Theme.leafDark : (wrong ? Theme.red : (selected ? Theme.blue : Theme.line))
        return Button(action: action) {
            Text(text)
                .font(Font.bv(.headline, .bold))
                .foregroundStyle(Theme.ink)
                .multilineTextAlignment(.center)
                .minimumScaleFactor(0.8)
                .padding(.horizontal, 10)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, minHeight: 64)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(fill))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(edge, lineWidth: 2.5))
                .opacity(matched ? 0.5 : 1)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(matched)
    }

    private func tapLeft(_ i: Int) {
        guard flashLeft == nil, !matchedLeft.contains(i) else { return }
        selectedLeft = (selectedLeft == i) ? nil : i
        BVHaptics.tap()
        evaluate()
    }

    private func tapRight(_ j: Int) {
        guard flashLeft == nil, !matchedRight.contains(j) else { return }
        selectedRight = (selectedRight == j) ? nil : j
        BVHaptics.tap()
        evaluate()
    }

    private func evaluate() {
        guard let l = selectedLeft, let r = selectedRight else { return }
        let isMatch = (l == r) || pairs[l][1] == pairs[r][1]
        if isMatch {
            matchedLeft.insert(l)
            matchedRight.insert(r)
            selectedLeft = nil
            selectedRight = nil
            if matchedLeft.count == pairs.count, !reported {
                reported = true
                let allCorrect = mistakes == 0
                Task {
                    try? await Task.sleep(nanoseconds: 450_000_000)
                    onFinished(allCorrect)
                }
            }
        } else {
            mistakes += 1
            flashLeft = l
            flashRight = r
            selectedLeft = nil
            selectedRight = nil
            BVHaptics.error()
            Task {
                try? await Task.sleep(nanoseconds: 500_000_000)
                flashLeft = nil
                flashRight = nil
            }
        }
    }
}

/// Konfetti zum Abschluss (deterministisch, keine Zufallswerte pro Neuzeichnen).
private struct ConfettiView: View {
    private struct Piece: Identifiable {
        let id: Int
        let x: CGFloat
        let size: CGFloat
        let delay: Double
        let duration: Double
        let rotation: Double
        let color: Color
    }

    @State private var fall = false

    private let pieces: [Piece] = {
        let colors: [Color] = [Theme.gold, Theme.leaf, Theme.blue, Theme.forest, Theme.red]
        var result: [Piece] = []
        for i in 0..<36 {
            let x: CGFloat = CGFloat((i * 37) % 100) / 100
            let size: CGFloat = CGFloat(8 + (i * 7) % 8)
            let delay: Double = Double((i * 13) % 20) / 10
            let duration: Double = 2.4 + Double((i * 11) % 15) / 10
            let rotation: Double = Double((i * 53) % 360)
            let color: Color = colors[i % colors.count]
            result.append(Piece(id: i, x: x, size: size, delay: delay,
                                duration: duration, rotation: rotation, color: color))
        }
        return result
    }()

    var body: some View {
        GeometryReader { geo in
            ForEach(pieces) { p in
                RoundedRectangle(cornerRadius: 2, style: .continuous)
                    .fill(p.color)
                    .frame(width: p.size, height: p.size * 1.6)
                    .rotationEffect(.degrees(fall ? p.rotation + 540 : p.rotation))
                    .position(x: p.x * geo.size.width, y: fall ? geo.size.height + 40 : -40)
                    .animation(.linear(duration: p.duration).delay(p.delay), value: fall)
            }
        }
        .allowsHitTesting(false)
        .ignoresSafeArea()
        .onAppear { fall = true }
    }
}
