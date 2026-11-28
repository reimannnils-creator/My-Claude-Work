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
                        ArtIcon.ic("speaker", 40, tint: .white)
                            .frame(width: 96, height: 96)
                            .background(Circle().fill(Theme.blue))
                            .liftSmall()
                    }
                    .buttonStyle(PressableStyle(scale: 0.93))
                    .accessibilityLabel("Wort anhören")
                    Button { speakSlow(c) } label: {
                        Text("Langsam").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.blueInk)
                            .padding(.horizontal, 14).frame(minHeight: 44)
                            .background(Capsule().fill(Theme.blueL))
                    }
                    .buttonStyle(PressableStyle(scale: 0.95))
                }
                Text("Schreibe, was du hörst.").bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
            } else {
                Text(c.card.b).bvDisplay(32, relativeTo: .largeTitle).foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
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
                            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.snow))
                            .liftSmall()
                    }
                    .buttonStyle(PressableStyle(scale: 0.92))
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

    var body: some View {
        guard let c = question.card else { return AnyView(EmptyView()) }
        return AnyView(content(c))
    }

    private func content(_ c: EnrichedCard) -> some View {
        let ex = c.card.ex ?? []
        let prompt = ex.count > 1 && !ex[1].isEmpty ? ex[1] : c.card.b
        return VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: "Baue den Satz auf \(c.labelA)")
            Text(prompt).bvDisplay(26, relativeTo: .title2).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)

            FlowLayout(spacing: 8, lineSpacing: 8) {
                ForEach(placed) { t in
                    chip(t.text, filled: true) { remove(t) }
                }
            }
            .frame(maxWidth: .infinity, minHeight: 84, alignment: .topLeading)
            .padding(12)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
            .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(Theme.swan, lineWidth: 2))
            .accessibilityLabel("Dein Satz: " + (placed.isEmpty ? "noch leer" : placed.map { $0.text }.joined(separator: " ")))

            FlowLayout(spacing: 8, lineSpacing: 8) {
                ForEach(bank) { t in
                    chip(t.text, filled: false) { add(t) }
                }
            }
            .frame(maxWidth: .infinity, alignment: .topLeading)
        }
        .onAppear { if bank.isEmpty && placed.isEmpty { setup(c) } }
    }

    private func chip(_ text: String, filled: Bool, action: @escaping () -> Void) -> some View {
        Button {
            if locked { return }
            services.feedback.play(.select)
            action()
        } label: {
            Text(text).bvFont(18, .heavy).foregroundStyle(Theme.ink)
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(filled ? Theme.blueL : Theme.snow))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(filled ? Theme.blueB : Theme.swan, lineWidth: 2))
                .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.95))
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
        guard let i = bank.firstIndex(of: t) else { return }
        bank.remove(at: i)
        placed.append(t)
        draft.built = placed.map { $0.text }
    }

    private func remove(_ t: BankToken) {
        guard let i = placed.firstIndex(of: t) else { return }
        placed.remove(at: i)
        bank.append(t)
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
            Text(c.card.b).bvDisplay(32, relativeTo: .largeTitle).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            Text("Tippe auf das Mikrofon und sprich. Nochmal tippen beendet die Aufnahme.")
                .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)

            VStack(spacing: 12) {
                LevelWaveView(level: dictation.level, active: dictation.isListening)
                Button { toggle(c) } label: {
                    ArtIcon.ic("mic", 34, tint: .white)
                        .frame(width: 84, height: 84)
                        .background(Circle().fill(dictation.isListening ? Theme.red : Theme.blue))
                        .overlay(Circle().strokeBorder(Color.white.opacity(0.35), lineWidth: 2))
                        .liftSmall()
                }
                .buttonStyle(PressableStyle(scale: 0.92))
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
                .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
                .liftSmall()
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
