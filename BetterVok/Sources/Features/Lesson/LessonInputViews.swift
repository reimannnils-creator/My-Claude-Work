import SwiftUI

// ============================================================================
// Aufgaben mit Eingabe: Tippen, Diktat, Satz bauen, Sprechen.
// ============================================================================

// MARK: - Tippen und Diktat

@MainActor struct TypeQuestionView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    var onSubmit: () -> Void
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices

    var body: some View {
        guard let c = question.card else { return AnyView(EmptyView()) }
        return AnyView(content(c))
    }

    private func content(_ c: EnrichedCard) -> some View {
        let subj = store.course(id: c.courseID)?.subj ?? ""
        let keys = Options.specialKeys(subject: subj)
        return VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: LessonText.promptTitle(question, labelA: c.labelA, labelB: c.labelB))
            if question.t == .dictation {
                HStack(spacing: 14) {
                    Button { services.speech.speak(c.card.a, lang: c.tts) } label: {
                        ArtIcon.ic("speaker", 44, tint: .white)
                            .frame(width: 104, height: 96)
                    }
                    .buttonStyle(TileButtonStyle(fill: Theme.blue, border: Theme.blue, lip: Theme.blueD, radius: Theme.rL))
                    .accessibilityLabel("Wort anhören")
                    Button { speakSlow(c) } label: {
                        HStack(spacing: 6) {
                            MascotView(kind: .tilda, mood: .idle, width: 30, animated: false, autoBlink: false)
                            Text("Langsam").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.blueInk)
                        }
                        .padding(.horizontal, 12).frame(minHeight: 56)
                    }
                    .buttonStyle(TileButtonStyle(fill: Theme.blueL, border: Theme.blueB, radius: Theme.rM))
                }
                TaskCompanion(question: question, moves: true)
            } else {
                // Einzelwort: Karte mit lugender Figur; Satz: Figur mit Sprechblase
                if Self.isSingleWord(c.card.b) {
                    let sk = CharacterKind.forSubject(subj)
                    let role = ExerciseRole.of(.type, subject: sk)
                    VocabPeekCard(text: c.card.b, kind: role.kind, mood: role.mood, subtitle: c.labelB)
                } else {
                    CharacterPrompt(text: c.card.b, lang: nil, courseID: c.courseID, task: .type, character: question.character, speech: services.speech)
                }
            }
            BVField(placeholder: "Deine Antwort", text: $draft.typed, capitalization: .never, autocorrect: false, autoFocus: question.t == .type) {
                if !locked { onSubmit() }
            }
            .disabled(locked)
            if !keys.isEmpty && !locked {
                specialKeyBar(keys)
            }
        }
    }

    /// Ein Wort oder zwei kurze: das ist eine Karte, kein Satz.
    static func isSingleWord(_ s: String) -> Bool {
        let words = s.split(whereSeparator: { $0.isWhitespace })
        return words.count <= 2 && s.count <= 24
    }

    private func specialKeyBar(_ keys: [String]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(keys, id: \.self) { k in
                    Button {
                        draft.typed += k
                        services.feedback.play(.select)
                    } label: {
                        Text(k).bvFont(20, .heavy).foregroundStyle(Theme.ink)
                            .frame(width: 44, height: 44)
                    }
                    .buttonStyle(TileButtonStyle(radius: Theme.rS))
                    .accessibilityLabel("Sonderzeichen \(k)")
                }
            }
            .padding(.vertical, 4)
        }
    }

    private func speakSlow(_ c: EnrichedCard) {
        let old = services.speech.rate
        services.speech.rate = min(old, 0.5)
        services.speech.speak(c.card.a, lang: c.tts)
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 3_500_000_000)
            services.speech.rate = old
        }
    }
}

// MARK: - Satz bauen

private struct BankToken: Identifiable, Equatable {
    let id: Int
    let text: String
}

@MainActor struct BuildQuestionView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    /// Antwort war richtig: die Kacheln hüpfen nacheinander von links nach rechts und werden grün.
    var correct: Bool = false
    @EnvironmentObject private var services: AppServices

    @State private var bank: [BankToken] = []
    @State private var placed: [BankToken] = []
    @State private var greenCount = 0
    @Namespace private var wordSpace

    var body: some View {
        guard let c = question.card else { return AnyView(EmptyView()) }
        return AnyView(content(c))
    }

    private func content(_ c: EnrichedCard) -> some View {
        let ex = c.card.ex ?? []
        let prompt = ex.count > 1 && !ex[1].isEmpty ? ex[1] : c.card.b
        return VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: "Baue den Satz auf \(c.labelA)")
            CharacterPrompt(text: prompt, lang: nil, courseID: c.courseID, size: 24, task: .build, character: question.character, speech: services.speech)

            FlowLayout(spacing: 8, lineSpacing: 8) {
                ForEach(Array(placed.enumerated()), id: \.element.id) { i, t in
                    chip(t.text, filled: true, green: i < greenCount) { remove(t) }
                        .matchedGeometryEffect(id: t.id, in: wordSpace)
                        .modifier(HopOnCorrect(index: i, active: correct))
                }
            }
            .frame(maxWidth: .infinity, minHeight: 118, alignment: .topLeading)
            .padding(.vertical, 4)
            .background(alignment: .top) {
                // Schreiblinien wie im Heft: die Wörter landen auf den Linien
                VStack(spacing: 0) {
                    Color.clear.frame(height: 58)
                    Rectangle().fill(Theme.swan).frame(height: 2)
                    Color.clear.frame(height: 56)
                    Rectangle().fill(Theme.swan).frame(height: 2)
                }
            }
            .accessibilityLabel("Dein Satz: " + (placed.isEmpty ? "noch leer" : placed.map { $0.text }.joined(separator: " ")))

            // Die Wortbank behält ihre Plätze: genommene Wörter hinterlassen eine graue Lücke, das Wort fliegt nach oben
            // (wie im Original zentriert, Abstand 6 pt)
            FlowLayout(spacing: 6, lineSpacing: 10, alignment: .center) {
                ForEach(bank) { t in
                    if placed.contains(t) {
                        Text(t.text).bvFont(19, .bold).foregroundStyle(Color.clear)
                            .padding(.horizontal, 12)
                            .frame(minHeight: 40)
                            .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.swan))
                            .padding(.bottom, Theme.lipH)
                            .accessibilityHidden(true)
                    } else {
                        chip(t.text, filled: false) { add(t) }
                            .matchedGeometryEffect(id: t.id, in: wordSpace)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .top)
            .padding(.top, 24)
        }
        .onAppear { if bank.isEmpty && placed.isEmpty { setup(c) } }
        .onChange(of: correct) { _, on in
            guard on else { return }
            // Farbe läuft im gleichen Takt (70 ms je Kachel) wie das Hüpfen
            Task { @MainActor in
                for i in 0..<placed.count {
                    greenCount = i + 1
                    try? await Task.sleep(nanoseconds: 70_000_000)
                }
            }
        }
    }

    @ViewBuilder
    private func chip(_ text: String, filled: Bool, green: Bool = false, action: @escaping () -> Void) -> some View {
        let label = Button {
            if locked { return }
            services.feedback.play(.select)
            action()
        } label: {
            Text(text).bvFont(19, .bold).foregroundStyle(green ? Theme.greenInk : (locked ? Theme.hare : Theme.ink))
                .padding(.horizontal, 12)
                .frame(minHeight: 40)
                .contentShape(Rectangle())
        }
        if green {
            label.buttonStyle(TileButtonStyle(fill: Theme.greenL, border: Theme.greenB, lip: Theme.greenB, radius: Theme.rS))
        } else {
            label.buttonStyle(TileButtonStyle(radius: Theme.rS))
        }
    }

    private func setup(_ c: EnrichedCard) {
        let tokens = LessonBuilder.sentTokens(c)
        var list = tokens.enumerated().map { BankToken(id: $0.offset, text: $0.element) }
        var tries = 0
        let target = tokens
        repeat {
            list.shuffle()
            tries += 1
        } while list.map({ $0.text }) == target && tries < 6 && list.count > 1
        bank = list
    }

    private func add(_ t: BankToken) {
        guard bank.contains(t), !placed.contains(t) else { return }
        withAnimation(.spring(response: 0.34, dampingFraction: 0.74)) { placed.append(t) }
        draft.built = placed.map { $0.text }
    }

    private func remove(_ t: BankToken) {
        guard let i = placed.firstIndex(of: t) else { return }
        withAnimation(.spring(response: 0.34, dampingFraction: 0.74)) { _ = placed.remove(at: i) }
        draft.built = placed.map { $0.text }
    }
}

// MARK: - Sprechen

@MainActor struct SpeakQuestionView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    let ctx: AskContext?
    @EnvironmentObject private var services: AppServices

    var body: some View {
        SpeakInner(dictation: services.dictation, question: question, draft: draft, locked: locked, ctx: ctx)
    }
}

@MainActor private struct SpeakInner<D: Dictating>: View {
    @ObservedObject var dictation: D
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    let ctx: AskContext?
    @EnvironmentObject private var services: AppServices
    @State private var error: String? = nil
    @State private var refined = false

    var body: some View {
        guard let c = question.card else { return AnyView(EmptyView()) }
        return AnyView(content(c))
    }

    private func content(_ c: EnrichedCard) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: "Sag es auf \(c.labelA)")
            CharacterPrompt(text: c.card.b, lang: nil, courseID: c.courseID, task: .speak, character: question.character, speech: services.speech)
            Text(dictation.isListening ? "Ich höre zu … nochmal tippen beendet die Aufnahme." : "Tippe auf den Knopf und sprich.")
                .bvFont(17, .medium, relativeTo: .subheadline).foregroundStyle(Theme.wolf)

            SpeakButton(listening: dictation.isListening, level: dictation.level) { toggle(c) }
                .disabled(locked)
                .frame(maxWidth: .infinity)
                .padding(.top, 8)

            let heard = dictation.isListening ? dictation.transcript : draft.spoken
            if !heard.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text(refined && !dictation.isListening ? "Verstanden (ElevenLabs)" : "Verstanden").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    Text(heard).bvFont(20, .heavy).foregroundStyle(Theme.eel)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
            }
            if let e = error { NoticeCard(style: .error, text: e) }
            if locked, !draft.spoken.isEmpty, let cx = ctx {
                let g = services.ai.gradeSpoken(transcript: draft.spoken, ctx: cx)
                VStack(alignment: .leading, spacing: 6) {
                    Text("Gehört wurde (blau):").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    HeardSentence(words: AnswerJudge.heardWords(target: c.card.a, transcript: draft.spoken))
                        .padding(.bottom, 4)
                    Text("Aussprache: \(Int((g.score * 100).rounded())) % Übereinstimmung").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                    BVProgressBar(value: g.score, tint: g.score >= 0.8 ? Theme.greenB : (g.score >= 0.5 ? Theme.gold : Theme.red), height: 10)
                    Text(g.feedback).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                    Text("Das ist ein Vergleich mit dem, was die Spracherkennung verstanden hat, keine Lautanalyse.")
                        .bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.hare)
                }
                .padding(14)
                .bvTile(radius: Theme.rM)
            }
        }
        .onDisappear { if dictation.isListening { _ = dictation.stop() } }
        // Beendet sich die Aufnahme von selbst (Stille), muss der Text trotzdem in die Antwort: bisher ging er dabei verloren.
        .onChange(of: dictation.isListening) { _, on in
            if !on && !locked {
                if !dictation.transcript.isEmpty { draft.spoken = dictation.transcript }
                refineWithMax(c)
            }
        }
        .onChange(of: dictation.transcript) { _, t in
            if !dictation.isListening && !locked && !t.isEmpty && !refined { draft.spoken = t }
        }
    }

    /// Max: die Aufnahme geht zusätzlich an ElevenLabs Scribe. Kommt der genauere Text rechtzeitig, ersetzt er den des Geräts.
    private func refineWithMax(_ c: EnrichedCard) {
        guard services.dictation.lastRecording != nil else { return }
        let loc = c.tts ?? "en-GB"
        Task {
            guard let better = await services.dictation.refineWithMax(localeID: loc), !locked else { return }
            refined = true
            draft.spoken = better
        }
    }

    private func toggle(_ c: EnrichedCard) {
        if dictation.isListening {
            draft.spoken = dictation.stop()
            return
        }
        refined = false
        error = nil
        guard dictation.isAvailable else { error = DictationHints.unavailable; return }
        Task {
            let ok = await dictation.requestPermission()
            if !ok { error = DictationHints.denied; return }
            do {
                try dictation.start(localeID: c.tts ?? "en-GB")
            } catch {
                self.error = DictationHints.message(for: error)
            }
        }
    }
}


/// Der Zielsatz Wort für Wort: gehörte Wörter blau, nicht gehörte rot mit Punkt-Unterstrich (nicht nur Farbe).
@MainActor private struct HeardSentence: View {
    let words: [HeardWord]
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown = 0

    var body: some View {
        FlowLayout(spacing: 7, lineSpacing: 6) {
            ForEach(Array(words.enumerated()), id: \.offset) { i, w in
                let on = reduceMotion || shown > i
                Text(w.word).bvFont(22, .heavy, relativeTo: .title3)
                    .foregroundStyle(on ? (w.heard ? Theme.blue : Theme.red) : Theme.hare)
                    .underline(on && !w.heard, pattern: .dot, color: Theme.red)
                    .scaleEffect(on ? 1 : 0.94)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(words.map { $0.heard ? $0.word : "\($0.word), nicht gehört" }.joined(separator: " "))
        .task {
            // die Wörter färben sich nacheinander (Foto: erkannte Wörter werden beim Sprechen blau)
            guard !reduceMotion else { return }
            for i in 1...max(1, words.count) {
                try? await Task.sleep(nanoseconds: 110_000_000)
                withAnimation(.easeOut(duration: 0.18)) { shown = i }
            }
        }
    }
}

// MARK: - Hüpfen bei richtiger Antwort

/// Eine Kachel hüpft: ducken, gestreckt hoch, fallen, beim Landen quetschen, ausfedern. `index` setzt den Versatz (70 ms je Kachel).
@MainActor private struct HopOnCorrect: ViewModifier {
    let index: Int
    let active: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var sx: CGFloat = 1
    @State private var sy: CGFloat = 1
    @State private var dy: CGFloat = 0

    func body(content: Content) -> some View {
        content
            .scaleEffect(x: sx, y: sy, anchor: .bottom)
            .offset(y: dy)
            .onChange(of: active) { _, on in
                guard on, !reduceMotion else { return }
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: UInt64(index) * 70_000_000)
                    withAnimation(.easeIn(duration: 0.08)) { sx = 1.1; sy = 0.86 }
                    try? await Task.sleep(nanoseconds: 80_000_000)
                    withAnimation(.easeOut(duration: 0.16)) { sx = 0.92; sy = 1.14; dy = -16 }
                    try? await Task.sleep(nanoseconds: 160_000_000)
                    withAnimation(.easeIn(duration: 0.13)) { sx = 1.0; sy = 1.0; dy = 0 }
                    try? await Task.sleep(nanoseconds: 130_000_000)
                    withAnimation(.spring(response: 0.2, dampingFraction: 0.45)) { sx = 1.09; sy = 0.88 }
                    try? await Task.sleep(nanoseconds: 90_000_000)
                    withAnimation(.spring(response: 0.3, dampingFraction: 0.6)) { sx = 1.0; sy = 1.0 }
                }
            }
    }
}
