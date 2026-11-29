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
                Text("Schreibe, was du hörst.").bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
            } else {
                CharacterPrompt(text: c.card.b, lang: nil, courseID: c.courseID, speech: services.speech)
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
    @EnvironmentObject private var services: AppServices

    @State private var bank: [BankToken] = []
    @State private var placed: [BankToken] = []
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
            CharacterPrompt(text: prompt, lang: nil, courseID: c.courseID, size: 24, speech: services.speech)

            FlowLayout(spacing: 8, lineSpacing: 8) {
                ForEach(placed) { t in
                    chip(t.text, filled: true) { remove(t) }
                        .matchedGeometryEffect(id: t.id, in: wordSpace)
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
    }

    private func chip(_ text: String, filled: Bool, action: @escaping () -> Void) -> some View {
        Button {
            if locked { return }
            services.feedback.play(.select)
            action()
        } label: {
            Text(text).bvFont(19, .bold).foregroundStyle(locked ? Theme.hare : Theme.ink)
                .padding(.horizontal, 12)
                .frame(minHeight: 40)
                .contentShape(Rectangle())
        }
        .buttonStyle(TileButtonStyle(radius: Theme.rS))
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

    var body: some View {
        guard let c = question.card else { return AnyView(EmptyView()) }
        return AnyView(content(c))
    }

    private func content(_ c: EnrichedCard) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: "Sag es auf \(c.labelA)")
            CharacterPrompt(text: c.card.b, lang: nil, courseID: c.courseID, speech: services.speech)
            Text("Tippe auf das Mikrofon und sprich. Nochmal tippen beendet die Aufnahme.")
                .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)

            VStack(spacing: 12) {
                LevelWaveView(level: dictation.level, active: dictation.isListening)
                Button { toggle(c) } label: {
                    HStack(spacing: 10) {
                        ArtIcon.ic("mic", 26, tint: dictation.isListening ? .white : Theme.blue)
                        Text(dictation.isListening ? "Fertig gesprochen" : "Tippen und sprechen")
                            .bvFont(17, .black).textCase(.uppercase).tracking(0.6)
                            .foregroundStyle(dictation.isListening ? Color.white : Theme.blueInk)
                    }
                    .frame(maxWidth: .infinity, minHeight: 64)
                }
                .buttonStyle(dictation.isListening
                             ? TileButtonStyle(fill: Theme.red, border: Theme.red, lip: Theme.redD)
                             : TileButtonStyle())
                .disabled(locked)
                .accessibilityLabel(dictation.isListening ? "Aufnahme beenden" : "Aufnahme starten")
            }
            .frame(maxWidth: .infinity)

            let heard = dictation.isListening ? dictation.transcript : draft.spoken
            if !heard.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Verstanden").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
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
    }

    private func toggle(_ c: EnrichedCard) {
        if dictation.isListening {
            draft.spoken = dictation.stop()
            return
        }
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
