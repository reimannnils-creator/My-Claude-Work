import Foundation
import Combine

// ============================================================================
// AppServices: hält alle Dienste und verdrahtet sie miteinander (Vertrag: CONTRACT_V2.md Punkt 6).
// Die Oberfläche legt eine Instanz in die Umgebung (BetterVokApp) und liest `services.speech`, `.ai`, `.voice` usw.
//
// Verdrahtung:
//  - store.ttsAvailable   -> SpeechService.hasVoice(for:)   (Hör-Aufgaben nur, wenn es eine Stimme gibt)
//  - store.micAvailable   -> DictationService.isAvailable   (Sprech-Aufgaben nur, wenn Spracherkennung geht)
//  - store.sessionHook    -> KI-Bewertung freier Antworten in jeder neuen Lektion (session.semanticGrader)
//  - Sprachmodus          -> gleiche KI-Bewertung und Rückmeldungs-Töne
//  - speech.rate          -> profile.speechRate (Vorlesetempo aus den Einstellungen)
//  - engines/speech       -> objectWillChange, damit Ansichten auf Engine- und Stimmwechsel reagieren
// ============================================================================

@MainActor
final class AppServices: ObservableObject {

    let store: AppStore
    let engines: EngineStore
    let speech: SpeechService
    let dictation: DictationService
    let voice: VoiceChatService
    let ai: ExerciseAI
    let builder: CourseBuilder
    let feedback: Feedback
    let notifications: NotificationService
    let plans: PlanService
    let icons: AppIconService
    let ranking: RankingService

    private var cancellables = Set<AnyCancellable>()

    /// `store` darf nil sein; dann wird hier (auf dem MainActor) ein neuer AppStore angelegt.
    init(store givenStore: AppStore? = nil) {
        let store = givenStore ?? AppStore()
        let engines = EngineStore()
        let speech = SpeechService()
        let dictation = DictationService()
        let ai = ExerciseAI(engines: engines, store: store)
        let feedback = Feedback(store: store)
        let voice = VoiceChatService(store: store, engines: engines, speech: speech, dictation: dictation)
        let builder = CourseBuilder(engines: engines, store: store)
        let notifications = NotificationService()
        let plans = PlanService(store: store)
        let icons = AppIconService()
        let ranking = RankingService(store: store)

        self.store = store
        self.engines = engines
        self.speech = speech
        self.dictation = dictation
        self.ai = ai
        self.feedback = feedback
        self.voice = voice
        self.builder = builder
        self.notifications = notifications
        self.plans = plans
        self.icons = icons
        self.ranking = ranking

        // Fähigkeiten des Geräts für den Aufgaben-Bau
        store.ttsAvailable = { [weak speech] lang in speech?.hasVoice(for: lang) ?? false }
        store.micAvailable = { [weak dictation] in dictation?.isAvailable ?? false }

        // KI-Bewertung freier Antworten (ohne KI fällt ExerciseAI.grade auf die Regeln zurück)
        store.sessionHook = { [weak ai, weak engines, weak store] session in
            session.semanticGrader = { ctx in
                if let ai = ai { return await ai.grade(ctx: ctx) }
                return AIGrade(verdict: AnswerJudge.judge(ctx.correct, ctx.userAnswer ?? ""), feedback: "")
            }
            // v3: Die KI baut zusätzlich fachgerechte Aufgaben aus Karten, Info-Tabelle und Lernwünschen.
            // Sie kommen nach ein paar Sekunden in den Rest der Lektion; die Lektion startet sofort mit den Regel-Aufgaben.
            guard session.mode == .lesson || session.mode == .test || session.mode == .mini,
                  let engines = engines, let store = store, let course = store.currentCourse,
                  let engine = engines.currentEngine() ?? engines.bestAvailableEngine(),
                  engine.kind == .byok || engine.kind == .apple,
                  let planner = store.lessonBuilder().planner else { return }
            let cards = Array(session.sourceCards.prefix(12))
            if cards.count < 2 { return }
            let msgs = planner.aiPrompt(cards: cards, count: session.mode == .test ? 5 : 4,
                                        subjectName: store.subject(id: course.subj).name, level: store.profile.level,
                                        wishes: store.learnerWishes(for: course))
            Task { @MainActor [weak session] in
                guard let reply = try? await AITimeout.run(seconds: 14, { try await engine.generate(msgs, maxTokens: 1500) }) else { return }
                let qs = planner.parseAI(reply, cards: cards)
                session?.insertAI(qs)
            }
        }
        voice.semanticGrader = { [weak ai] ctx in
            if let ai = ai { return await ai.grade(ctx: ctx) }
            return AIGrade(verdict: AnswerJudge.judge(ctx.correct, ctx.userAnswer ?? ""), feedback: "")
        }
        voice.feedback = feedback

        // Vorlesetempo aus dem Profil (auch bei späteren Änderungen in den Einstellungen)
        speech.rate = store.profile.speechRate
        store.$state
            .map { $0.profile.profile.speechRate }
            .removeDuplicates()
            .sink { [weak speech] rate in speech?.rate = rate }
            .store(in: &cancellables)

        // Ansichten, die `services` beobachten, sollen auf Engine- und Stimmwechsel reagieren
        // (Dictation und Sprachchat melden sich nicht weiter: ihr Pegel ändert sich 20-mal pro Sekunde).
        engines.objectWillChange
            .sink { [weak self] _ in self?.objectWillChange.send() }
            .store(in: &cancellables)
        speech.objectWillChange
            .sink { [weak self] _ in self?.objectWillChange.send() }
            .store(in: &cancellables)
        // Preise, Kauf-Status und das gewählte App-Symbol ändern sich selten; Ansichten sollen dann neu zeichnen
        plans.objectWillChange
            .sink { [weak self] _ in self?.objectWillChange.send() }
            .store(in: &cancellables)
        icons.objectWillChange
            .sink { [weak self] _ in self?.objectWillChange.send() }
            .store(in: &cancellables)

        ranking.objectWillChange
            .sink { [weak self] _ in self?.objectWillChange.send() }
            .store(in: &cancellables)
        // Eigene XP an die Rangliste melden (höchstens einmal pro Minute, erst wenn sich die XP ändern)
        store.$state
            .map { $0.st.xp }
            .removeDuplicates()
            .debounce(for: 8, scheduler: DispatchQueue.main)
            .sink { [weak ranking] _ in Task { @MainActor in await ranking?.sync() } }
            .store(in: &cancellables)

        // Fertige Sprachaufnahmen aus Kurs-Dateien (Maxvok) finden
        CourseAudio.shared.rebuild(store.courses)

        feedback.prepare()
    }
}
