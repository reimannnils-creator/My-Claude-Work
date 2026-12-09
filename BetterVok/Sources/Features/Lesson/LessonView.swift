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
    @State private var peekText: String? = nil

    /// Figur des Fachs der aktuellen Aufgabe (lugt bei der Fehler-Runde herein).
    private var peekKind: CharacterKind {
        let cid = (session.current?.card ?? session.current?.cards.first)?.courseID ?? ""
        return CharacterKind.forSubject(store.course(id: cid)?.subj ?? "")
    }
    @State private var didPeekRetry = false
    @State private var cheerWord: String? = nil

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
                ComboStrikeOverlay(combo: c, progress: session.progress)
                    .id(c)
                    .transition(.opacity)
                    .zIndex(10)
                    .allowsHitTesting(false)
            }
            if let p = peekText {
                PeekInView(text: p, kind: peekKind)
                    .transition(.move(edge: .trailing).combined(with: .opacity))
                    .zIndex(11)
                    .allowsHitTesting(false)
            }
            if let w = cheerWord {
                CheerWordOverlay(word: w)
                    .id(w)
                    .transition(.opacity)
                    .zIndex(12)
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
            // Vor der ersten Fehler-Wiederholung schaut Piks vom Rand herein
            if session.current?.retry == true && !didPeekRetry {
                didPeekRetry = true
                withAnimation(.spring(response: 0.5, dampingFraction: 0.68)) { peekText = "Jetzt verbessern wir die Aufgaben, bei denen du Fehler hattest!" }
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 2_600_000_000)
                    withAnimation(.easeIn(duration: 0.3)) { peekText = nil }
                }
            }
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
                if fb.comboNow == 3 || (fb.comboNow > 5 && fb.comboNow % 5 == 3) {
                    let words = ["Unglaublich!", "Stark!", "Du bist on fire!", "Weiter so!", "Spitze!"]
                    let w = words[(fb.comboNow / 5) % words.count]
                    Task { @MainActor in
                        try? await Task.sleep(nanoseconds: 250_000_000)
                        withAnimation(.spring(response: 0.4, dampingFraction: 0.6)) { cheerWord = w }
                        try? await Task.sleep(nanoseconds: 1_500_000_000)
                        withAnimation(.easeIn(duration: 0.25)) { if cheerWord == w { cheerWord = nil } }
                    }
                }
            case .typo: services.feedback.play(.correct)
            case .wrong, .skipped:
                services.feedback.play(fb.heartLost ? .heartLost : .wrong)
            }
        }
        .sheet(isPresented: $confirmQuit) {
            QuitLessonSheet(progress: session.progress, remaining: max(0, session.questions.count - session.index), onStay: { confirmQuit = false }, onQuit: {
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
                    .padding(.top, 14)
                    .padding(.bottom, 24)
                    .frame(maxWidth: Theme.columnWide)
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
                    ArtIcon(.raw("gl-x"), size: 20, tint: Theme.hare).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(scale: 0.9))
                .accessibilityLabel("Lektion schließen")
                // Balken (gemessen): 17 pt, grün; ab 5 richtigen in Folge GOLD mit hellerer Spitze (Einzelbild 17/55); „COMBO x9“ steht goldfarben mittig über der Füllung
                // Lichtstrahl aktiv: Balken lila (Referenz 7483); Combo hat Vorrang
                // Letzte 10 %: der Balken wird golden (Referenz 7368/7369); Combo und Lichtstrahl haben Vorrang. Lichtband läuft immer mit.
                let gold = session.progress >= 0.9 && session.combo < 5 && !store.boostActive
                BVProgressBar(value: session.progress,
                              tint: session.combo >= 5 ? Color(hex: 0xFFC800) : (store.boostActive ? Color(hex: 0xCE82FF) : (gold ? Color(hex: 0xFFE56B) : Theme.green)),
                              height: 17,
                              tint2: session.combo >= 5 ? Color(hex: 0xFFE98A) : (store.boostActive ? Theme.boostTop : (gold ? Color(hex: 0xFFC800) : nil)),
                              hot: session.combo >= 5 || store.boostActive,
                              shimmer: true)
                    .overlay(alignment: .topLeading) {
                        GeometryReader { geo in
                            if session.combo >= 2 {
                                Text("COMBO x\(session.combo)").bvFont(13, .black, relativeTo: .caption2)
                                    .tracking(0.5)
                                    .foregroundStyle(session.combo >= 5 ? Theme.goldInk : Theme.greenInk)
                                    .contentTransition(.numericText(value: Double(session.combo)))
                                    .fixedSize()
                                    .position(x: max(44, min(geo.size.width - 44, geo.size.width * CGFloat(Motion.clamp01(session.progress)) / 2)), y: -11)
                                    .transition(.scale(scale: 0.3, anchor: .bottom).combined(with: .opacity))
                            }
                        }
                    }
                    .accessibilityLabel("Fortschritt der Lektion")
                HStack(spacing: 6) {
                    ArtIcon.il("heart", 26)
                    Text("\(session.hearts)").bvFont(16, .black).monospacedDigit().foregroundStyle(Theme.red)
                }
                .frame(minHeight: 44)
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Herzen: \(session.hearts)")
            }
            if session.timeLimitSeconds != nil {
                FocusTimerPill(session: session)
            }
            if session.combo >= 2 {
                Color.clear.frame(height: 1)
                    .accessibilityElement()
                    .accessibilityLabel("Combo: \(session.combo) richtige in Folge")
            }
        }
        .padding(.horizontal, 14)
        .padding(.top, 14)
        .frame(maxWidth: 1080)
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
            BuildQuestionView(question: q, draft: draft, locked: locked,
                              correct: session.feedback?.kind == .correct || session.feedback?.kind == .typo)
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
        if let q = session.current, let f = q.audioFile, services.speech.speakFile(f, fallback: "", lang: nil) { return }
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
                        ChunkyButton(tone: .ghost, small: false, action: { session.skipUnknown() }, label: { Text("Weiß nicht") })
                            .fixedSize()
                            .accessibilityHint("Zeigt die Lösung und zählt als Fehler")
                    }
                    if q.t == .match {
                        Text("Tippe links und rechts passende Paare an.")
                            .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                    } else if q.t == .intro {
                        ChunkyButton(wide: true, action: { session.advanceIntro() }, label: { Text("Weiter") })
                    } else {
                        ChunkyButton(wide: true, action: { checkAnswer(q) }, label: { Text("Überprüfen") })
                            .disabled(!canCheck(q))
                    }
                }
            }
            .padding(.horizontal, 24)
            .padding(.top, 16)
            .padding(.bottom, 12)
            .frame(maxWidth: 1080)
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

/// Abbrechen-Frage als eigenes Blatt (Einzelbild 46): weinende Figur, „Warte, du brauchst nur noch N Minuten …“,
/// blauer Knopf „WEITERLERNEN“, roter Text „AUFHÖREN“.
@MainActor struct QuitLessonSheet: View {
    let progress: Double
    /// Noch offene Aufgaben (je etwa 0,4 Minuten).
    var remaining: Int = 0
    var onStay: () -> Void
    var onQuit: () -> Void

    var body: some View {
        VStack(spacing: 14) {
            MascotView(kind: .piks, mood: .sad, width: 168)
                .padding(.top, 18)
            let minutes = max(1, Int((Double(max(1, remaining)) * 0.4).rounded(.up)))
            Text("Warte, du brauchst nur noch \(minutes) \(minutes == 1 ? "Minute" : "Minuten"), um diese Lektion zu beenden!")
                .bvDisplay(24, relativeTo: .title2).foregroundStyle(Theme.eel)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 8)
            Text(progress > 0.05
                 ? "Dein Fortschritt von \(Int((progress * 100).rounded())) % geht sonst verloren."
                 : "Sonst zählt diese Lektion nicht.")
                .bvFont(15, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
            ChunkyButton(tone: .blue, wide: true, action: onStay) { Text("Weiterlernen") }
                .padding(.top, 6)
            Button(action: onQuit) {
                Text("Aufhören").bvFont(16, .black).textCase(.uppercase).tracking(0.8)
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
