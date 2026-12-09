import SwiftUI

// ============================================================================
// Aufgaben: neue Wörter (Intro), Auswahl (Übersetzung, Hören, Lücke), Paare.
// ============================================================================

enum AskContextFactory {
    /// Kontext für KI-Aufrufe ohne laufende Lektion (Intro-Anreicherung, Foto-Fragen).
    @MainActor
    static func make(card: EnrichedCard, store: AppStore, shown: String) -> AskContext {
        return AskContext(subjectName: card.subjectName, kind: card.kind, level: store.profile.level, tone: store.profile.tone,
                          userName: store.profile.displayName, card: card.card, labelA: card.labelA, labelB: card.labelB,
                          dir: "ab", shown: shown, options: [], userAnswer: nil, correct: card.card.b)
    }
}

/// Lautsprecher-Knopf (nur sichtbar, wenn das Gerät eine Stimme für die Sprache hat).
@MainActor struct SpeakerButton: View {
    let text: String
    let lang: String?
    var size: CGFloat = 26
    @EnvironmentObject private var services: AppServices

    var body: some View {
        if lang == nil || services.speech.hasVoice(for: lang ?? "") {
            Button {
                services.speech.speak(text, lang: lang)
            } label: {
                ArtIcon.ic("speaker", size, tint: .white)
                    .frame(width: 52, height: 50)
            }
            .buttonStyle(TileButtonStyle(fill: Theme.blue, border: Theme.blue, lip: Theme.blueD, radius: Theme.rS))
            .accessibilityLabel("Vorlesen")
        }
    }
}

@MainActor struct QuestionTitle: View {
    let text: String
    var body: some View {
        Text(text)
            .bvDisplay(24, relativeTo: .title2)
            .foregroundStyle(Theme.ink)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
    }
}

// MARK: - Neue Wörter

@MainActor struct IntroQuestionView: View {
    let question: Question
    @ObservedObject var session: LessonSession
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices

    @State private var extra: [String: CardEnrichment] = [:]
    @State private var loadingExtra = false

    private var index: Int { return max(0, min(session.introIndex, question.cards.count - 1)) }

    var body: some View {
        if question.cards.isEmpty {
            EmptyView()
        } else {
            let c = question.cards[index]
            let more = extra[c.card.id]
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    QuestionTitle(text: "Neue Wörter")
                    Spacer()
                    Text("\(index + 1) von \(question.cards.count)").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                let role = ExerciseRole.of(.intro, subject: CharacterKind.forSubject(store.course(id: c.courseID)?.subj ?? ""))
                HStack(alignment: .center, spacing: 10) {
                    MascotView(kind: role.kind, mood: role.mood, width: 88)
                    SpeechBubble(tail: .left) {
                        Text(role.tip).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink)
                    }
                }
                VStack(alignment: .leading, spacing: 12) {
                    Text(c.labelA).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    HStack {
                        Text(c.card.a).bvDisplay(36, relativeTo: .largeTitle).foregroundStyle(Theme.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 8)
                        SpeakerButton(text: c.card.a, lang: c.tts)
                    }
                    SoftDivider()
                    Text(c.labelB).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    Text(c.card.b).bvDisplay(26, relativeTo: .title2).foregroundStyle(Theme.greenInk)
                        .fixedSize(horizontal: false, vertical: true)
                    exampleBlock(c, more)
                    mnemonicBlock(c, more)
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .bvTile(radius: Theme.rL)

                if (c.card.ex ?? []).isEmpty && more == nil {
                    enrichButton(c)
                }
            }
            .id(c.card.id)
            .onAppear { if store.profile.autoSpeakNewWords { services.speech.speak(c.card.a, lang: c.tts) } }
        }
    }

    @ViewBuilder
    private func exampleBlock(_ c: EnrichedCard, _ more: CardEnrichment?) -> some View {
        let ex = c.card.ex ?? []
        let s1 = ex.first ?? more?.example ?? ""
        let s2 = ex.count > 1 ? ex[1] : (more?.exampleTranslation ?? "")
        if !s1.isEmpty {
            VStack(alignment: .leading, spacing: 3) {
                Text(s1).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                if !s2.isEmpty { Text(s2).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf) }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
        }
    }

    @ViewBuilder
    private func mnemonicBlock(_ c: EnrichedCard, _ more: CardEnrichment?) -> some View {
        let m = (c.card.mnemonic ?? "").isEmpty ? (more?.mnemonic ?? "") : (c.card.mnemonic ?? "")
        if !m.isEmpty {
            HStack(alignment: .top, spacing: 8) {
                ArtIcon.il("star", 22)
                Text(m).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.goldInk)
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.goldL))
            .accessibilityLabel("Eselsbrücke: \(m)")
        }
    }

    private func enrichButton(_ c: EnrichedCard) -> some View {
        ChunkyButton(tone: .white, small: true, action: {
            loadingExtra = true
            let ctx = AskContextFactory.make(card: c, store: store, shown: c.card.a)
            Task {
                if let e = await services.ai.enrich(ctx: ctx) { extra[c.card.id] = e }
                loadingExtra = false
            }
        }, label: { Text(loadingExtra ? "Piks überlegt …" : "Beispiel und Eselsbrücke") })
        .disabled(loadingExtra)
    }
}

// MARK: - Auswahl

@MainActor struct ChoiceQuestionView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    let feedback: AnswerFeedback?
    @EnvironmentObject private var services: AppServices

    var body: some View {
        guard let c = question.card else { return AnyView(EmptyView()) }
        return AnyView(content(c))
    }

    private func content(_ c: EnrichedCard) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: LessonText.promptTitle(question, labelA: c.labelA, labelB: c.labelB))
            prompt(c)
            VStack(spacing: 10) {
                ForEach(question.opts) { o in
                    optionButton(o)
                }
            }
        }
    }

    @ViewBuilder
    private func prompt(_ c: EnrichedCard) -> some View {
        switch question.dir {
        case "hr":
            HStack(alignment: .bottom, spacing: 10) {
                Button { services.speech.speak(c.card.a, lang: c.tts) } label: {
                    ArtIcon.ic("speaker", 44, tint: .white)
                        .frame(width: 104, height: 96)
                }
                .buttonStyle(TileButtonStyle(fill: Theme.blue, border: Theme.blue, lip: Theme.blueD, radius: Theme.rL))
                .accessibilityLabel("Wort anhören")
                TaskCompanion(question: question, moves: true)
            }
        case "cz":
            if let cz = question.cloze {
                // Lücke live gefüllt: gewähltes Wort blau mit Unterstreichung, nach der Prüfung grün/rot
                let picked = question.opts.first(where: { $0.id == draft.selected })?.text
                let gapColor: Color = {
                    guard locked, let f = feedback else { return Theme.blue }
                    return f.kind == .correct || f.kind == .typo ? Theme.greenInk : Theme.redInk
                }()
                let gap: Text = picked == nil
                    ? Text(" ＿＿＿ ").foregroundColor(Theme.blue).bold()
                    : Text(" \(picked ?? "") ").foregroundColor(gapColor).bold().underline(true, color: Theme.hare)
                StackedSentenceCard {
                    (Text(cz.pre) + gap + Text(cz.post))
                        .bvFont(24, .heavy, relativeTo: .title2)
                        .foregroundStyle(Theme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                        .animation(.easeOut(duration: 0.18), value: picked)
                        .accessibilityLabel("\(cz.pre) \(picked ?? "Lücke") \(cz.post)")
                }
                if let t = (c.card.ex ?? []).dropFirst().first, !t.isEmpty {
                    Text(t).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                }
            }
        case "ba":
            CharacterPrompt(text: c.card.b, lang: nil, courseID: c.courseID, task: .mc, dir: "ba", character: question.character, speech: services.speech)
        default:
            CharacterPrompt(text: c.card.a, lang: c.tts, courseID: c.courseID, task: .mc, dir: question.dir, character: question.character, speech: services.speech)
        }
    }

    private func optionButton(_ o: McOption) -> some View {
        let selected = draft.selected == o.id
        let isCorrect = locked && feedback != nil && o.text == feedback?.correctText
        let isWrongPick = locked && selected && !isCorrect
        let state: TileState = isCorrect ? .correct : (isWrongPick ? .wrong : (selected ? .selected : (locked ? .disabled : .normal)))
        let n = (question.opts.firstIndex(where: { $0.id == o.id }) ?? 0) + 1
        return Button {
            if locked { return }
            services.feedback.play(.select)
            draft.selected = o.id
        } label: {
            HStack(spacing: 12) {
                TileNumber(n: n, state: state)
                Text(o.text).bvFont(18, .heavy).foregroundStyle(state.text).multilineTextAlignment(.leading)
                Spacer(minLength: 8)
                if isCorrect { ArtIcon.ic("check", 22, tint: Theme.greenInk) }
                if isWrongPick { ArtIcon.ic("x", 22, tint: Theme.redInk) }
            }
            .padding(.horizontal, 14)
            .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(state.style)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityLabel(o.text + (isCorrect ? ", richtig" : (isWrongPick ? ", falsch" : "")))
    }
}

/// Satz-Karte mit zwei schmaleren Karten dahinter (Foto: „die nächsten Sätze warten“).
@MainActor struct StackedSentenceCard<Content: View>: View {
    let content: () -> Content

    init(@ViewBuilder content: @escaping () -> Content) { self.content = content }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 24, style: .continuous)
        content()
            .padding(.horizontal, 20).padding(.vertical, 18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(shape.fill(Theme.snow))
            .overlay(shape.strokeBorder(Theme.swan, lineWidth: 2))
            .background(alignment: .top) {
                ZStack(alignment: .top) {
                    shape.fill(Theme.snow).overlay(shape.strokeBorder(Theme.swan, lineWidth: 2))
                        .padding(.horizontal, 30).offset(y: -12)
                    shape.fill(Theme.snow).overlay(shape.strokeBorder(Theme.swan, lineWidth: 2))
                        .padding(.horizontal, 15).offset(y: -6)
                }
            }
            .padding(.top, 12)
    }
}

// MARK: - Paare

@MainActor struct MatchQuestionView: View {
    let question: Question
    @ObservedObject var session: LessonSession
    @EnvironmentObject private var services: AppServices

    @State private var leftPick: String? = nil
    @State private var rightPick: String? = nil
    @State private var matched: Set<String> = []
    @State private var mistakes = 0
    @State private var wrongFlash: Set<String> = []
    @State private var rightOrder: [String] = []
    @State private var submitted = false

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: "Finde die Paare")
            TaskCompanion(question: question)
            HStack(alignment: .top, spacing: 12) {
                VStack(spacing: 10) {
                    ForEach(question.cards, id: \.card.id) { c in
                        tile(text: c.card.a, id: c.card.id, left: true)
                    }
                }
                VStack(spacing: 10) {
                    ForEach(rightOrder, id: \.self) { id in
                        if let c = question.cards.first(where: { $0.card.id == id }) {
                            tile(text: c.card.b, id: id, left: false)
                        }
                    }
                }
            }
        }
        .onAppear {
            if rightOrder.isEmpty { rightOrder = question.cards.map { $0.card.id }.shuffled() }
        }
    }

    private func tile(text: String, id: String, left: Bool) -> some View {
        let done = matched.contains(id)
        let picked = left ? leftPick == id : rightPick == id
        let flash = wrongFlash.contains((left ? "l" : "r") + id)
        let state: TileState = done ? .disabled : (flash ? .wrong : (picked ? .selected : .normal))
        return Button {
            tapped(id: id, left: left)
        } label: {
            Text(text).bvFont(17, .heavy).foregroundStyle(state.text)
                .multilineTextAlignment(.center)
                .padding(8)
                .frame(maxWidth: .infinity, minHeight: 62)
                .contentShape(Rectangle())
        }
        .buttonStyle(state.style)
        .disabled(done)
        .accessibilityLabel(text + (done ? ", gepaart" : (picked ? ", ausgewählt" : "")))
    }

    private func tapped(id: String, left: Bool) {
        if submitted { return }
        services.feedback.play(.select)
        if left { leftPick = leftPick == id ? nil : id } else { rightPick = rightPick == id ? nil : id }
        guard let l = leftPick, let r = rightPick else { return }
        if l == r {
            matched.insert(l)
            services.feedback.play(.correct)
            leftPick = nil
            rightPick = nil
            if matched.count == question.cards.count {
                submitted = true
                let m = mistakes
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 450_000_000)
                    session.submitMatch(correct: m == 0, mistakes: m)
                }
            }
        } else {
            mistakes += 1
            services.feedback.play(.wrong)
            let keys: Set<String> = ["l" + l, "r" + r]
            wrongFlash = keys
            leftPick = nil
            rightPick = nil
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 450_000_000)
                wrongFlash = []
            }
        }
    }
}
