import SwiftUI

// ============================================================================
// Lektion (lesson.js): Kopf mit Fortschritt, Herzen und Combo; Aufgabe; untere Leiste (KI-Leiste + Prüfen / Rückmeldung).
// Die Lösung steht nie vor der Antwort auf dem Bildschirm. Die KI-Hilfen bekommen sie nur über den Kontext.
// ============================================================================

@MainActor struct LessonView: View {
    let launch: LessonLaunch
    var body: some View {
        LessonBody(launch: launch, session: launch.session)
    }
}

@MainActor private struct LessonBody: View {
    let launch: LessonLaunch
    @ObservedObject var session: LessonSession

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @StateObject private var draft = AnswerDraft()

    @State private var confirmQuit = false
    @State private var finishCalled = false
    @State private var showFuchs = false
    @State private var showWhy = false
    @State private var stampCombo: Int? = nil

    var body: some View {
        ZStack {
            Theme.paper.ignoresSafeArea()
            if let r = session.result {
                LessonFinishView(launch: launch, result: r)
            } else if session.failed {
                LessonFailedView(launch: launch, session: session)
            } else {
                lessonColumn
            }
            if let c = stampCombo {
                ComboStrikeOverlay(combo: c)
                    .id(c)
                    .transition(.opacity)
                    .zIndex(10)
                    .allowsHitTesting(false)
            }
        }
        .onAppear {
            services.speech.rate = store.profile.speechRate
            autoSpeakIfNeeded()
        }
        .onChange(of: session.current?.id) { _, _ in
            draft.reset()
            autoSpeakIfNeeded()
        }
        .onChange(of: session.isFinished) { _, done in
            if done && !finishCalled {
                finishCalled = true
                session.finish()
            }
        }
        .onChange(of: session.feedback) { _, fb in
            guard let fb = fb else { return }
            switch fb.kind {
            case .correct:
                services.feedback.play(.correct)
                if fb.comboNow >= 5 && fb.comboNow % 5 == 0 {
                    // Blitz schlägt ein (HTML-Version): Donner, dann Combo-Klang
                    services.feedback.play(.lightning)
                    Task { @MainActor in
                        try? await Task.sleep(nanoseconds: 180_000_000)
                        services.feedback.play(.combo)
                    }
                    stampCombo = fb.comboNow
                    Task { @MainActor in
                        try? await Task.sleep(nanoseconds: fb.comboNow % 10 == 0 ? 2_600_000_000 : 1_650_000_000)
                        withAnimation(.easeOut(duration: 0.3)) { if stampCombo == fb.comboNow { stampCombo = nil } }
                    }
                }
            case .typo: services.feedback.play(.correct)
            case .wrong, .skipped:
                services.feedback.play(fb.heartLost ? .heartLost : .wrong)
            }
        }
        .sheet(isPresented: $confirmQuit) {
            QuitLessonSheet(progress: session.progress, onStay: { confirmQuit = false }, onQuit: {
                confirmQuit = false
                session.quit()
                router.dismissCover()
            })
            .presentationDetents([.height(430)])
            .presentationDragIndicator(.visible)
            .presentationCornerRadius(Theme.rL)
        }
        .sheet(isPresented: $showFuchs) {
            FuchsSheet(mode: .ask, ctx: session.ctx, answered: session.feedback != nil)
        }
        .sheet(isPresented: $showWhy) {
            FuchsSheet(mode: .why, ctx: session.ctx, answered: true)
        }
    }

    // MARK: Spalte

    private var lessonColumn: some View {
        VStack(spacing: 0) {
            header
            if let q = session.current {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        questionView(q)
                            .id(q.id)
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 8)
                    .padding(.bottom, 24)
                    .frame(maxWidth: 600)
                    .frame(maxWidth: .infinity)
                }
                .scrollDismissesKeyboard(.interactively)
            } else {
                Spacer()
                ProgressView()
                Spacer()
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            bottomBar
        }
    }

    private var header: some View {
        VStack(spacing: 6) {
            HStack(spacing: 10) {
                Button { confirmQuit = true } label: {
                    ArtIcon.ic("x", 24, tint: Theme.wolf).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(scale: 0.9))
                .accessibilityLabel("Lektion schließen")
                BVProgressBar(value: session.progress, tint: session.combo >= 5 ? Theme.flame : Theme.greenB, height: 16)
                    .accessibilityLabel("Fortschritt der Lektion")
                HStack(spacing: 4) {
                    ArtIcon.il("heart", 26)
                    Text("\(session.hearts)").bvFont(18, .heavy).monospacedDigit().foregroundStyle(Theme.redInk)
                }
                .frame(minHeight: 44)
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Herzen: \(session.hearts)")
            }
            if session.timeLimitSeconds != nil {
                FocusTimerPill(session: session)
            }
            if session.combo >= 2 {
                HStack(spacing: 4) {
                    BoltView(height: 18)
                    Text("\(session.combo) richtig in Folge").bvFont(14, .black, relativeTo: .footnote)
                        .textCase(.uppercase).tracking(0.6)
                        .foregroundStyle(session.combo >= 5 ? Theme.orangeInk : Theme.blueInk)
                }
                .padding(.horizontal, 12).padding(.vertical, 4)
                .transition(.scale.combined(with: .opacity))
                .accessibilityLabel("Combo: \(session.combo) richtige in Folge")
            }
        }
        .padding(.horizontal, 14)
        .padding(.top, 4)
        .frame(maxWidth: 640)
        .frame(maxWidth: .infinity)
        .animation(.spring(response: 0.35, dampingFraction: 0.7), value: session.combo)
    }

    // MARK: Aufgaben

    @ViewBuilder
    private func questionView(_ q: Question) -> some View {
        let locked = session.feedback != nil
        switch q.t {
        case .intro:
            IntroQuestionView(question: q, session: session)
        case .mc:
            ChoiceQuestionView(question: q, draft: draft, locked: locked, feedback: session.feedback)
        case .type:
            TypeQuestionView(question: q, draft: draft, locked: locked, onSubmit: { checkAnswer(q) })
        case .dictation:
            TypeQuestionView(question: q, draft: draft, locked: locked, onSubmit: { checkAnswer(q) })
        case .build:
            BuildQuestionView(question: q, draft: draft, locked: locked)
        case .match:
            MatchQuestionView(question: q, session: session)
        case .speak:
            SpeakQuestionView(question: q, draft: draft, locked: locked, ctx: session.ctx)
        case .trueFalse, .forms, .gender, .oddOne:
            ChoiceTaskView(question: q, draft: draft, locked: locked, feedback: session.feedback)
        case .spell:
            SpellTaskView(question: q, draft: draft, locked: locked)
        case .parts, .numeric, .explain:
            EntryTaskView(question: q, draft: draft, locked: locked, onSubmit: { checkAnswer(q) })
        case .order:
            OrderTaskView(question: q, draft: draft, locked: locked)
        case .sort:
            SortTaskView(question: q, draft: draft, locked: locked)
        }
    }

    private func autoSpeakIfNeeded() {
        guard let q = session.current, let c = q.card ?? q.cards.first else { return }
        if q.t == .mc && q.dir == "hr" {
            services.speech.speak(c.card.a, lang: c.tts)
        } else if q.t == .dictation {
            services.speech.speak(c.card.a, lang: c.tts)
        }
    }

    // MARK: Untere Leiste

    @ViewBuilder
    private var bottomBar: some View {
        if let fb = session.feedback {
            FeedbackBar(feedback: fb, question: session.current, onWhy: { showWhy = true }, onNext: { session.next() })
                .transition(.move(edge: .bottom).combined(with: .opacity))
        } else if let q = session.current {
            VStack(spacing: 10) {
                if q.t != .intro && q.t != .match {
                    AIBar(draft: draft, ctx: session.ctx, onAskFuchs: { showFuchs = true })
                }
                HStack(spacing: 12) {
                    if q.t != .intro {
                        ChunkyButton(tone: .white, small: false, action: { session.skipUnknown() }, label: { Text("Weiß nicht") })
                            .fixedSize()
                            .accessibilityHint("Zeigt die Lösung und zählt als Fehler")
                    }
                    if q.t == .match {
                        Text("Tippe links und rechts passende Paare an.")
                            .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                    } else if q.t == .intro {
                        ChunkyButton(wide: true, action: { session.advanceIntro() }, label: { Text("Weiter") })
                    } else {
                        ChunkyButton(wide: true, action: { checkAnswer(q) }, label: { Text("Prüfen") })
                            .disabled(!canCheck(q))
                    }
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 10)
            .padding(.bottom, 8)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
            .background(
                VStack(spacing: 0) {
                    Rectangle().fill(Theme.swan).frame(height: 2)
                    Theme.paper
                }
                .ignoresSafeArea(edges: .bottom)
            )
        }
    }

    private func canCheck(_ q: Question) -> Bool {
        switch q.t {
        case .mc: return draft.selected != nil
        case .type, .dictation: return !draft.typed.bvTrimmed.isEmpty
        case .build: return !draft.built.isEmpty
        case .speak: return !draft.spoken.bvTrimmed.isEmpty
        case .trueFalse, .forms, .gender, .oddOne: return draft.selected != nil
        case .spell, .parts, .numeric, .explain: return !draft.typed.bvTrimmed.isEmpty && !session.isGrading
        case .order: return draft.built.count == q.items.count
        case .sort: return draft.sorted.count == q.items.count
        default: return false
        }
    }

    private func checkAnswer(_ q: Question) {
        guard canCheck(q) else { return }
        switch q.t {
        case .mc: if let s = draft.selected { session.chooseOption(s) }
        case .type, .dictation: session.submitTyped(draft.typed)
        case .build: session.submitBuilt(draft.built)
        case .speak: session.submitSpoken(draft.spoken)
        case .trueFalse, .forms, .gender, .oddOne: if let s = draft.selected { session.submitChoice(s) }
        case .spell, .parts, .numeric: session.submitText(draft.typed)
        case .explain:
            let text = draft.typed
            Task { await session.submitExplain(text) }
        case .order: session.submitOrder(draft.built)
        case .sort: session.submitSort((0..<q.items.count).map { draft.sorted[$0] ?? "" })
        default: break
        }
    }
}

// MARK: - Combo-Stempel

@MainActor struct ComboStampView: View {
    let combo: Int
    var body: some View {
        VStack(spacing: 6) {
            BoltView(height: 120)
            Text("COMBO ×\(combo)").bvDisplay(34, relativeTo: .largeTitle).foregroundStyle(Theme.blueInk)
        }
        .padding(.horizontal, 30).padding(.vertical, 20)
        .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(Theme.snow.opacity(0.95)))
        .lift()
        .accessibilityElement()
        .accessibilityLabel("Combo \(combo)")
    }
}

/// Abbrechen-Frage als eigenes Blatt: trauriger Piks, ehrlicher Satz, großer „Weiterlernen“-Knopf, „Beenden“ als Text.
@MainActor struct QuitLessonSheet: View {
    let progress: Double
    var onStay: () -> Void
    var onQuit: () -> Void

    var body: some View {
        VStack(spacing: 14) {
            MascotView(kind: .piks, mood: .sad, width: 168)
                .padding(.top, 18)
            Text("Warte, nicht gehen!").bvDisplay(26, relativeTo: .title2).foregroundStyle(Theme.ink)
            Text(progress > 0.05
                 ? "Du hast schon \(Int((progress * 100).rounded())) % dieser Lektion geschafft. Wenn du jetzt aufhörst, ist dieser Fortschritt weg."
                 : "Wenn du jetzt aufhörst, zählt diese Lektion nicht.")
                .bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 8)
            ChunkyButton(tone: .blue, wide: true, action: onStay) { Text("Weiterlernen") }
                .padding(.top, 6)
            Button(action: onQuit) {
                Text("Lektion beenden").bvFont(16, .black).textCase(.uppercase).tracking(0.8)
                    .foregroundStyle(Theme.redInk)
                    .frame(maxWidth: .infinity, minHeight: 48)
            }
            .buttonStyle(PressableStyle(scale: 0.97))
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 12)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity)
        .background(Theme.paper.ignoresSafeArea())
    }
}
