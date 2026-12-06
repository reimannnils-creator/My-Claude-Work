import Foundation
import Combine

// ============================================================================
// Sprachmodus (VoiceChatting): Mikro -> Spracherkennung -> Antwort -> Vorlesen, dazu Aufgaben-Karten.
// Port von hub.js (vmSend, piksReply, makeTask, quizGrade, enAnswer, planReply) mit echter KI fürs freie Gespräch:
//  - Feste Regeln zuerst (Stopp, Abfragen, Englisch, Tagesplan, Erklär-Wissen, Wörterbuch aus den eigenen Kursen).
//  - Alles andere beantwortet die KI in 1 bis 3 gesprochenen Sätzen. Ohne KI gelten die Regel-Antworten des Prototyps.
//  - Aufgaben kommen immer aus den Karten des Kurses (geprüfte Lösungen), nie aus dem Modell.
// Alles läuft auf dem MainActor; veraltete Abläufe erkennt `epoch` (jede neue Eingabe, start() und end() zählen es hoch).
// ============================================================================

/// Ergebnis einer beantworteten Aufgaben-Karte (für die Oberfläche: Karte grün/rot färben).
struct VoiceTaskResult: Equatable {
    var verdict: Verdict
    var picked: String        // gewählte Option, getippter/gesprochener Text oder „2 von 3 Paaren“
    var correct: String       // richtige Lösung als Text
    var matched: Int          // richtige Paare (bei Auswahl/Eingabe: 1 oder 0)
    var total: Int            // Paare insgesamt (bei Auswahl/Eingabe: 1)
}

/// Kurze Meldung (Toast), z. B. „Neues Abzeichen: …“. `id` ändert sich bei jeder Meldung, auch bei gleichem Text.
struct VoiceNotice: Equatable, Identifiable {
    var id = UUID()
    var text: String
}

@MainActor
final class VoiceChatService: ObservableObject, VoiceChatting {

    // MARK: Vertrag

    @Published private(set) var phase: VoicePhase = .idle
    @Published private(set) var turns: [VoiceTurn] = []
    @Published private(set) var level: Double = 0
    @Published private(set) var partialTranscript = ""
    @Published private(set) var subjectLocale = "de-DE"

    // MARK: Zusätze (nicht im Vertrag)

    /// free = Gespräch, quiz = Piks fragt ab, english = Englisch plaudern.
    @Published private(set) var mode: VoiceMode = .free
    /// Vorschläge zum Antippen (Prototyp: Chips), z. B. „Frag mich ab“. Antippen = send(text:).
    @Published private(set) var suggestions: [String] = []
    /// Ergebnis je beantworteter Aufgaben-Karte (Schlüssel = Turn-ID).
    @Published private(set) var results: [UUID: VoiceTaskResult] = [:]
    /// Die Turn-ID der Aufgabe, die gerade beantwortet werden kann (nil = keine offen).
    @Published private(set) var openTurnID: UUID?
    /// Letzte Meldung für einen Toast.
    @Published private(set) var notice: VoiceNotice?
    /// Letzter Fehler als deutscher Hinweistext (Mikrofon nicht erlaubt, nichts gehört, KI nicht erreichbar). Wird bei der nächsten Eingabe geleert.
    @Published private(set) var lastError: String?
    /// Zählt hoch, wenn drei Antworten in Folge stimmen (Konfetti).
    @Published private(set) var celebrations = 0
    /// Urteil der letzten Aufgabe, nach etwa 1,5 Sekunden wieder nil (Piks freut sich oder schaut traurig).
    @Published private(set) var lastVerdict: Verdict?
    /// Antworten werden laut vorgelesen (Prototyp: „Ton an/aus“, speichert profile.speak).
    @Published private(set) var speaksAnswers = true
    @Published private(set) var character: CharacterKind = .piks
    /// v3: Freihändig – nach jeder Antwort hört Piks von selbst wieder zu (Mikrofon bleibt im Gespräch offen).
    @Published var handsFree: Bool = UserDefaults.standard.object(forKey: "bettervok.voice.handsfree") as? Bool ?? true {
        didSet {
            UserDefaults.standard.set(handsFree, forKey: "bettervok.voice.handsfree")
            AudioSessionCoordinator.shared.conversation = handsFree && sessionActive
            if handsFree && sessionActive && phase == .idle && !busy { scheduleAutoListen(epoch: epoch) }
        }
    }
    /// v3: Dazwischenreden – spricht der Schüler, während Piks redet, hört Piks auf und hört zu.
    @Published var bargeIn: Bool = UserDefaults.standard.object(forKey: "bettervok.voice.bargein") as? Bool ?? true {
        didSet { UserDefaults.standard.set(bargeIn, forKey: "bettervok.voice.bargein") }
    }
    /// v3: Etwas, das die Oberfläche tun soll (Lektion, Spiel, Rollenspiel starten). Die Ansicht setzt es danach zurück.
    @Published var appAction: VoiceAppAction? = nil
    /// v3: Zuhören ist pausiert (lange Stille oder „Pause“). Tippen aufs Mikrofon setzt fort.
    @Published private(set) var listeningPaused = false

    /// Nach einer beantworteten Aufgabe gleich die nächste stellen (ein durchgehender Frage-Antwort-Fluss).
    var autoContinue = true
    /// Wird vom AppServices gesetzt: KI-Bewertung für freie Antworten (fällt ohne KI auf die Regeln zurück).
    var semanticGrader: ((AskContext) async -> AIGrade)?
    /// Töne und Haptik für richtig und falsch.
    weak var feedback: Feedbacking?

    var canSpeak: Bool { return speech.hasVoice(for: Self.de) }
    var isBusy: Bool { return busy }
    var inputPlaceholder: String {
        if mode == .english { return "Write in English …" }
        if let id = openTurnID, let t = tasks[id], !t.done { return "Deine Antwort …" }
        return "Schreib \(character.title) …"
    }
    func isOpen(turnID: UUID) -> Bool { return openTurnID == turnID }
    func isDone(turnID: UUID) -> Bool { return results[turnID] != nil }

    // MARK: Abhängigkeiten und Zustand

    private let store: AppStore
    private let engines: EngineStore
    private let speech: SpeechService
    private let dictation: DictationService
    private var cancellables = Set<AnyCancellable>()

    private static let de = "de-DE"
    private static let en = "en-GB"

    private var courseID: String?
    private var epoch = 0
    private var busy = false
    private var job: Task<Void, Never>?
    private var pressStart: Date?
    private var tasks: [UUID: OpenTask] = [:]
    private var currentCard: EnrichedCard?
    private var englishIndex = 0
    private var freeTurns = 0
    private var quizCounter = 0
    private var okRun = 0
    private var lastCardID: String?
    private var speakInitialised = false
    private var verdictToken = 0
    private var sessionActive = false
    private var silentRetries = 0
    private var bargeCancellable: AnyCancellable?
    private var spokenNow = ""

    private enum TaskKind { case either, choice, input, match }
    private struct PairItem { var id: String; var left: String; var right: String }
    private struct OpenTask {
        var kind: TaskKind
        var card: EnrichedCard
        var dir: String
        var target: String
        var prompt: String
        var options: [McOption] = []
        var pairs: [PairItem] = []
        var done = false
    }
    private struct Segment {
        var text: String
        var lang: String
        init(_ text: String, _ lang: String) { self.text = text; self.lang = lang }
    }
    private struct BuiltTask { var task: OpenTask; var voice: VoiceTask; var speech: [Segment] }
    private struct Reply {
        var lines: [String]
        var speech: [Segment]
        var task: BuiltTask? = nil
    }

    init(store: AppStore, engines: EngineStore, speech: SpeechService, dictation: DictationService) {
        self.store = store
        self.engines = engines
        self.speech = speech
        self.dictation = dictation
        // Text und Pegel der Spracherkennung spiegeln, solange wir zuhören.
        dictation.$transcript
            .sink { [weak self] t in
                guard let self = self, self.phase == .listening else { return }
                self.partialTranscript = t
            }
            .store(in: &cancellables)
        dictation.$level
            .sink { [weak self] v in
                guard let self = self else { return }
                self.level = (self.phase == .listening) ? v : 0
            }
            .store(in: &cancellables)
    }

    // MARK: Sitzung

    func start(course: Course?, character: CharacterKind) {
        resetSession()
        sessionActive = true
        listeningPaused = false
        silentRetries = 0
        AudioSessionCoordinator.shared.conversation = handsFree
        self.character = character
        let co = course ?? store.currentCourse
        courseID = co?.id
        subjectLocale = co.map { store.subject(id: $0.subj).tts ?? Self.de } ?? Self.de
        if !speakInitialised {
            speakInitialised = true
            speaksAnswers = speech.hasVoice(for: Self.de)
        }
        let hello = handsFree
            ? "\(store.say(.hi)) Ich bin \(character.title). Sprich einfach mit mir, das Mikrofon bleibt an. Sag mir auch, was ich in deinen Lektionen ändern soll, zum Beispiel „mehr Verben“. Mit „Pause“ höre ich auf zuzuhören."
            : "\(store.say(.hi)) Ich bin \(character.title). Sprich mit mir: Ich frage dich ab, erkläre dir Themen oder übe Englisch mit dir. Mit „Stopp“ machen wir Pause."
        turns = [VoiceTurn(fromUser: false, text: hello)]
        refreshSuggestions()
        // Die Oberfläche hat keine Startknöpfe: Piks stellt gleich die erste Aufgabe.
        if chatCards().count >= 2 {
            let my = epoch
            job = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 450_000_000)
                guard let self = self, my == self.epoch else { return }
                let r = self.quizStart()
                await self.deliver(r, epoch: my)
            }
        }
    }

    func end() {
        epoch += 1
        job?.cancel()
        job = nil
        speech.stop()
        bargeCancellable = nil
        stopDictationIfNeeded()
        dictation.voiceProcessing = false
        dictation.autoStopSilence = 1.8
        sessionActive = false
        AudioSessionCoordinator.shared.conversation = false
        busy = false
        phase = .idle
        level = 0
        partialTranscript = ""
    }

    private func resetSession() {
        end()
        turns = []
        tasks = [:]
        results = [:]
        openTurnID = nil
        mode = .free
        currentCard = nil
        englishIndex = 0
        freeTurns = 0
        quizCounter = 0
        okRun = 0
        lastCardID = nil
        notice = nil
        lastError = nil
        lastVerdict = nil
        suggestions = []
    }

    // MARK: Mikrofon

    func pressMic() {
        if phase == .listening {
            finishListening()
            return
        }
        if phase == .speaking { stopSpeaking() }
        if busy { return }
        listeningPaused = false
        silentRetries = 0
        beginListening()
    }

    /// Loslassen: Wer die Taste gehalten hat (länger als 0,6 s), beendet damit die Aufnahme. Ein kurzes Tippen lässt sie weiterlaufen.
    func releaseMic() {
        guard phase == .listening, let t0 = pressStart else { return }
        if Date().timeIntervalSince(t0) >= 0.6 { finishListening() }
    }

    func stopSpeaking() {
        speech.stop()
        if phase == .speaking {
            epoch += 1
            phase = .idle
        }
    }

    func setSpeaksAnswers(_ on: Bool) {
        speaksAnswers = on
        if !on { stopSpeaking() }
        var p = store.profile
        if p.speak != on {
            p.speak = on
            store.profile = p
        }
    }

    private func beginListening() {
        epoch += 1
        let my = epoch
        speech.stop()
        bargeCancellable = nil
        stopDictationIfNeeded()
        dictation.voiceProcessing = handsFree
        dictation.autoStopSilence = handsFree ? 1.15 : 1.8
        partialTranscript = ""
        lastError = nil
        pressStart = Date()
        guard dictation.isAvailable else {
            phase = .idle
            post("Spracheingabe ist nicht verfügbar. Prüfe in den Einstellungen die Rechte für Mikrofon und Spracherkennung, oder tippe stattdessen.", isError: true)
            return
        }
        phase = .listening
        let locale = listenLocale()
        let hints = listenHints()
        Task { [weak self] in
            guard let self = self else { return }
            let ok = await self.dictation.requestPermission()
            guard my == self.epoch, self.phase == .listening else { return }
            if !ok {
                self.micFailed("Das Mikrofon ist nicht erlaubt. Erlaube es in den Einstellungen deines Geräts.")
                return
            }
            self.dictation.onFinished = { [weak self] text in
                self?.micFinished(text, epoch: my)
            }
            do {
                try self.dictation.start(localeID: locale, hints: hints)
            } catch {
                self.dictation.onFinished = nil
                self.micFailed(error.localizedDescription)
            }
        }
    }

    private func micFailed(_ text: String) {
        phase = .idle
        level = 0
        partialTranscript = ""
        post(text, isError: true)
    }

    /// Die Aufnahme endete von selbst (Stille, Endergebnis, Zeitlimit, Fehler).
    private func micFinished(_ text: String, epoch my: Int) {
        guard my == epoch, phase == .listening else { return }
        dictation.onFinished = nil
        partialTranscript = ""
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.isEmpty {
            phase = .idle
            if handsFree && sessionActive {
                // Stille: noch zweimal leise weiter zuhören, dann Pause (Akku, Datenschutz)
                silentRetries += 1
                if silentRetries <= 2 {
                    scheduleAutoListen(epoch: epoch, delay: 0.15)
                } else {
                    listeningPaused = true
                    feedback?.play(.listenOff)
                    post("Ich höre gerade nicht zu. Tippe aufs Mikrofon, wenn du weitermachen willst.")
                }
                return
            }
            post(dictation.lastError ?? "Ich habe nichts gehört. Tippe aufs Mikrofon und sprich deutlich.", isError: true)
            return
        }
        silentRetries = 0
        send(text: t)
        if phase == .listening { phase = .idle }
    }

    /// Der Nutzer beendet die Aufnahme selbst. Das Endergebnis der Erkennung bekommt noch einen Moment.
    private func finishListening() {
        guard phase == .listening else { return }
        let wasRunning = dictation.isListening
        let early = wasRunning ? dictation.stop() : ""
        dictation.onFinished = nil
        epoch += 1
        let my = epoch
        phase = .thinking
        job = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 350_000_000)
            guard let self = self, my == self.epoch else { return }
            let late = wasRunning ? self.dictation.transcript : ""
            let text = (late.count >= early.count ? late : early).trimmingCharacters(in: .whitespacesAndNewlines)
            self.partialTranscript = ""
            if text.isEmpty {
                self.phase = .idle
                self.post(self.dictation.lastError ?? "Ich habe nichts gehört. Tippe aufs Mikrofon und sprich deutlich.", isError: true)
                return
            }
            self.send(text: text)
        }
    }

    private func stopDictationIfNeeded() {
        dictation.onFinished = nil
        if dictation.isListening { _ = dictation.stop() }
    }

    /// In welcher Sprache wird die Antwort erwartet?
    private func listenLocale() -> String {
        if mode == .english { return Self.en }
        if let id = openTurnID, let t = tasks[id], !t.done, t.kind != .match {
            return answerLang(card: t.card, dir: t.dir)
        }
        return Self.de
    }

    private func listenHints() -> [String] {
        guard let id = openTurnID, let t = tasks[id], !t.done else { return [] }
        switch t.kind {
        case .input: return [t.target]
        case .either, .choice: return t.options.map { $0.text }
        case .match: return []
        }
    }

    /// Sprache der Lösung: Richtung ab = Deutsch (b), sonst die Fremdsprache der Karte (a).
    private func answerLang(card: EnrichedCard, dir: String) -> String {
        if dir == "ab" { return Self.de }
        return card.kind == .vocab ? (card.tts ?? Self.de) : Self.de
    }

    // MARK: Eingabe

    func send(text: String) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.isEmpty { return }
        if busy {
            if phase == .listening { phase = .idle }
            return
        }
        interrupt()
        // Gleich als „beschäftigt“ markieren: ein zweites send() vor dem Start der Aufgabe wird so abgewiesen.
        busy = true
        phase = .thinking
        let my = epoch
        job = Task { [weak self] in
            await self?.process(t, epoch: my)
        }
    }

    /// Eine neue Eingabe beendet Vorlesen und Aufnahme.
    private func interrupt() {
        epoch += 1
        speech.stop()
        if phase == .listening || dictation.isListening {
            stopDictationIfNeeded()
            partialTranscript = ""
        }
        phase = .idle
    }

    func answer(turnID: UUID, choice: String?, text: String?, pairs: [[String]]?) {
        guard !busy, openTurnID == turnID, let t = tasks[turnID], !t.done else { return }
        // Eingabe prüfen, bevor etwas gestartet wird.
        var index = 0
        var value = ""
        var given: [[String]] = []
        switch t.kind {
        case .either, .choice:
            guard let i = optionIndex(exact: choice ?? text ?? "", in: t) else { return }
            index = i
        case .input:
            value = (text ?? choice ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if value.isEmpty { return }
        case .match:
            guard let p = pairs, !p.isEmpty else { return }
            given = p
        }
        interrupt()
        busy = true
        phase = .thinking
        let my = epoch
        // Kopien als `let`: ein Task darf keine veränderlichen lokalen Variablen erfassen.
        let kind = t.kind
        let chosenIndex = index
        let typed = value
        let matched = given
        job = Task { [weak self] in
            guard let self = self else { return }
            switch kind {
            case .either, .choice: await self.gradeChoice(index: chosenIndex, turnID: turnID, epoch: my)
            case .input: await self.gradeText(typed, turnID: turnID, epoch: my)
            case .match: await self.gradePairs(matched, turnID: turnID, epoch: my)
            }
        }
    }

    // MARK: Ablauf einer Runde (Prototyp: vmSend)

    private func process(_ raw: String, epoch my: Int) async {
        busy = true
        phase = .thinking
        lastError = nil
        turns.append(VoiceTurn(fromUser: true, text: raw))
        store.bump(.msgs)
        let started = Date()

        // Offene Aufgabe: gesprochene oder getippte Antwort zählt.
        if let id = openTurnID, let t = tasks[id], !t.done {
            if !VoiceRules.isStopInTask(raw) {
                switch t.kind {
                case .input:
                    await gradeText(raw, turnID: id, epoch: my)
                    return
                case .either, .choice:
                    if let i = optionIndex(spoken: raw, in: t) {
                        await gradeChoice(index: i, turnID: id, epoch: my)
                        return
                    }
                    if VoiceRules.wordCount(raw) <= 2 {
                        await remind("Tippe eine Antwort an oder sag sie laut. Mit „Stopp“ hören wir auf.", epoch: my)
                        return
                    }
                case .match:
                    if VoiceRules.wordCount(raw) <= 2 {
                        await remind("Ordne die Paare auf dem Bildschirm zu. Mit „Stopp“ hören wir auf.", epoch: my)
                        return
                    }
                }
            }
            // Längerer Satz oder „Stopp“: die Aufgabe endet, der Satz wird normal beantwortet.
            openTurnID = nil
            currentCard = nil
            if mode == .quiz { mode = .free }
        }

        refreshSuggestions()
        // v3: Mit KI versteht Piks alles in normaler Sprache (agentReply). Ohne KI greifen die festen Regeln.
        let intent = VoiceRules.intent(for: raw, mode: mode)
        var r: Reply
        if intent == .stop {
            if handsFree { listeningPaused = true; feedback?.play(.listenOff) }
            r = await buildReply(raw)
        } else if intent == .englishAnswer || (intent == .quiz && mode == .quiz) {
            r = await buildReply(raw)
        } else if let a = await agentReply(raw) {
            r = a
        } else {
            r = await buildReply(raw)
        }
        let minWait = 0.52 + min(0.7, Double(raw.count) * 0.014)
        let elapsed = Date().timeIntervalSince(started)
        if elapsed < minWait { try? await Task.sleep(nanoseconds: UInt64((minWait - elapsed) * 1_000_000_000)) }
        guard my == epoch else { return }

        // Piks schaltet von sich aus alle drei Runden eine Aufgabe dazu.
        if r.task == nil && mode == .free {
            freeTurns += 1
            if freeTurns % 3 == 0 && chatCards().count >= 4 {
                if let built = nextTask(preset: nil) {
                    r.lines.append("Kleine Aufgabe zwischendurch:")
                    r.speech.append(Segment("Kleine Aufgabe zwischendurch:", Self.de))
                    r.task = built
                }
            }
        }
        checkBadgesNotice()
        await deliver(r, epoch: my)
    }

    private func remind(_ text: String, epoch my: Int) async {
        refreshSuggestions()
        try? await Task.sleep(nanoseconds: 380_000_000)
        guard my == epoch else { return }
        await deliver(makeReply([text]), epoch: my)
    }

    private func checkBadgesNotice() {
        let got = store.checkBadges()
        if let b = got.first { post("Neues Abzeichen: \(b.name)") }
    }

    // MARK: Antwort ausliefern (Prototyp: vmDeliver)

    private func deliver(_ r: Reply, epoch my: Int) async {
        guard my == epoch else { return }
        busy = false
        let text = r.lines.filter { !$0.isEmpty }.joined(separator: "\n")
        var turn = VoiceTurn(fromUser: false, text: text)
        if let b = r.task { turn.task = b.voice }
        turns.append(turn)
        if let b = r.task {
            tasks[turn.id] = b.task
            openTurnID = turn.id
        }
        trimHistory()
        refreshSuggestions()
        var segs = r.speech
        if let b = r.task { segs.append(contentsOf: b.speech) }
        phase = .speaking
        startBargeMonitor(text: segs.map { $0.text }.joined(separator: " ") + " " + text, epoch: my)
        await speakOrHold(segs, text: text, epoch: my)
        stopBargeMonitor(epoch: my)
        if my == epoch && phase == .speaking {
            phase = .idle
            // Freihändig: gleich wieder zuhören (außer bei Paare-Aufgaben, die man antippt)
            let tapOnly = r.task.map { $0.task.kind == .match } ?? false
            if handsFree && sessionActive && !listeningPaused && !tapOnly { scheduleAutoListen(epoch: my) }
        }
    }

    private func speakOrHold(_ segs: [Segment], text: String, epoch my: Int) async {
        if speaksAnswers && canSpeak && !segs.isEmpty {
            for s in segs {
                if my != epoch { return }
                if s.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { continue }
                let lang = speech.hasVoice(for: s.lang) ? s.lang : Self.de
                await speech.speakAndWait(s.text, lang: lang)
            }
        } else {
            // Ohne Ton bleibt Piks so lange „sprechend“, wie der Text zum Lesen braucht.
            let secs = min(8.0, Double(text.count) / 136.0 + 0.2)
            try? await Task.sleep(nanoseconds: UInt64(secs * 1_000_000_000))
        }
    }

    private func trimHistory() {
        if turns.count <= 120 { return }
        let drop = turns.prefix(40).map { $0.id }
        turns.removeFirst(40)
        for id in drop {
            tasks[id] = nil
            results[id] = nil
        }
    }

    private func post(_ text: String, isError: Bool = false) {
        notice = VoiceNotice(text: text)
        if isError { lastError = text }
    }

    private func setVerdict(_ v: Verdict) {
        lastVerdict = v
        verdictToken += 1
        let token = verdictToken
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            guard let self = self, token == self.verdictToken else { return }
            self.lastVerdict = nil
        }
    }

    private func refreshSuggestions() {
        var hasOpen = false
        if let id = openTurnID, let t = tasks[id], !t.done { hasOpen = true }
        if hasOpen {
            suggestions = []
        } else if mode == .quiz {
            suggestions = ["Nächste Aufgabe", "Stopp"]
        } else if mode == .english {
            suggestions = ["Stopp"]
        } else {
            var l = ["Frag mich ab"]
            if wantsEnglish() { l.append("Englisch plaudern") }
            l.append("Mein Plan für heute")
            suggestions = l
        }
    }

    /// Prototyp: wantsEn
    private func wantsEnglish() -> Bool {
        return store.courses.contains { $0.subj == "en" } || store.profile.subjects.contains("en") || store.courses.isEmpty
    }

    // MARK: Karten

    /// Prototyp: chatCards
    private func chatCards() -> [EnrichedCard] {
        let co = (courseID.flatMap { store.course(id: $0) }) ?? store.currentCourse
        let a = co.map { store.allCards(course: $0) } ?? []
        return a.count >= 2 ? a : store.allCards(course: nil)
    }

    private var builder: LessonBuilder { return store.lessonBuilder() }

    // MARK: Antworten (Prototyp: piksReply)

    private func makeReply(_ lines: [String], speech: [Segment]? = nil, task: BuiltTask? = nil) -> Reply {
        let spoken = speech ?? [Segment(lines.joined(separator: " "), Self.de)]
        return Reply(lines: lines, speech: spoken, task: task)
    }

    private func buildReply(_ raw: String) async -> Reply {
        switch VoiceRules.intent(for: raw, mode: mode) {
        case .stop:
            mode = .free
            currentCard = nil
            return makeReply(["Okay, Pause. Ich bin da, wenn du mich brauchst."])
        case .quiz:
            return quizStart()
        case .englishStart:
            return englishStart()
        case .englishAnswer:
            return await englishAnswer(raw)
        case .plan:
            return planReply()
        case .other:
            return await otherReply(raw)
        }
    }

    private func otherReply(_ raw: String) async -> Reply {
        if let kb = store.contentStore.knowledge(for: raw) {
            var lines = [kb.title, kb.text]
            if !kb.formula.isEmpty { lines.append(kb.formula) }
            return makeReply(lines, speech: [Segment("\(kb.title). \(kb.text)", Self.de)])
        }
        if let w = VoiceRules.lookupWord(in: raw) {
            if let r = lookupWord(w) { return r }
            if let ai = await aiAnswer() { return ai }
            return makeReply(["„\(w)“ steht in keinem deiner Kurse. Ein richtiges Wörterbuch braucht ein KI-Modell. Du kannst das Wort in eine Einheit eintragen."])
        }
        let names = store.contentStore.kbNames
        if VoiceRules.isExplain(raw) {
            if let ai = await aiAnswer() { return ai }
            let example = names.randomElement() ?? "Photosynthese"
            return makeReply(["Dazu habe ich ohne KI-Modell noch keine Erklärung. Ich kenne: \(names.joined(separator: ", ")) und einige mehr. Probier zum Beispiel „Erkläre \(example)“."])
        }
        if VoiceRules.isHelp(raw) {
            let extra = engines.hasUsableEngine
                ? "Du kannst mich auch frei etwas fragen."
                : "Freie Antworten zu allem kommen mit einem KI-Modell. Das richtest du in den Einstellungen ein."
            return makeReply(["Das kann ich:\n• abfragen, was in deinem Kurs steht\n• Themen kurz erklären\n• Englisch plaudern und kleine Fehler zeigen\n• einen Plan für heute machen\n" + extra],
                             speech: [Segment("Das kann ich: abfragen, was in deinem Kurs steht, Themen kurz erklären, Englisch plaudern und deinen Plan für heute machen. " + extra, Self.de)])
        }
        if VoiceRules.isGreeting(raw) {
            return makeReply(["\(store.say(.hi)) Was machen wir? Abfragen, Erklären oder Englisch plaudern?"])
        }
        if VoiceRules.isThanks(raw) {
            return makeReply([["Gern geschehen!", "Immer. Weiter so!"].randomElement() ?? "Gern geschehen!"])
        }
        if let ai = await aiAnswer() { return ai }
        if engines.hasUsableEngine {
            return makeReply(["Dazu fällt mir gerade keine Antwort ein. Versuch es gleich nochmal, oder frag mich etwas aus deinem Kurs."])
        }
        return makeReply(["Das kann ich ohne KI-Modell noch nicht. Ich kann abfragen, \(names.count)+ Themen erklären, Englisch plaudern und deinen Tagesplan machen. Tipp auf einen Vorschlag."])
    }

    /// Prototyp: lookupWord. nil = das Wort steht in keiner Karte.
    private func lookupWord(_ w: String) -> Reply? {
        let x = AnswerJudge.norm(w)
        guard let c = store.allCards(course: nil).first(where: { AnswerJudge.norm($0.card.a) == x || AnswerJudge.norm($0.card.b) == x }) else { return nil }
        var lines: [String]
        if AnswerJudge.norm(c.card.a) == x {
            lines = ["„\(c.card.a)“ bedeutet: \(c.card.b)"]
        } else {
            let on = c.kind == .vocab ? " auf \(c.labelA)" : ""
            lines = ["„\(c.card.b)“ heißt\(on): „\(c.card.a)“"]
        }
        var segs: [Segment] = []
        if AnswerJudge.norm(c.card.a) == x {
            segs = [Segment(c.card.a, c.tts ?? Self.de), Segment("bedeutet: \(c.card.b)", Self.de)]
        } else {
            let on = c.kind == .vocab ? " auf \(c.labelA)" : ""
            segs = [Segment("\(c.card.b) heißt\(on):", Self.de), Segment(c.card.a, c.tts ?? Self.de)]
        }
        var task: BuiltTask? = nil
        if chatCards().count >= 4 {
            lines.append("Üben wir es kurz?")
            segs.append(Segment("Üben wir es kurz?", Self.de))
            task = buildTask(card: c, kind: .either)
        }
        return Reply(lines: lines, speech: segs, task: task)
    }

    // MARK: Plan (Prototyp: planReply)

    private func planReply() -> Reply {
        let g = store.profile.goal
        let x = store.xpToday
        let left = max(0, g - x)
        let st = store.streak
        let w = store.weakCards().count
        let co = store.currentCourse
        let n = store.claimable
        var out: [String] = []
        out.append(left > 0 ? "Dein Ziel heute: \(g) XP. Es fehlen noch \(left) XP." : "Tagesziel geschafft (\(x) XP). Alles weitere ist Bonus.")
        let nextUnit = co?.units.first(where: { !store.unitDone($0) })
        if w >= 3 {
            out.append("Starte mit „Fehler üben“. \(w) Wörter haben zuletzt gehakt.")
        } else if let u = nextUnit, let c = co {
            out.append("Nächster Schritt: eine Lektion in „\(u.title)“ (\(c.title)).")
        } else if co != nil {
            out.append("Dein Kurs ist durch. Füge eine Einheit aus neuen Fotos hinzu.")
        } else {
            out.append("Du hast noch keinen Kurs. Erstelle einen aus Fotos.")
        }
        if n > 0 {
            out.append("Im Tab Aufgaben \(n == 1 ? "wartet" : "warten") \(n) \(n == 1 ? "Belohnung" : "Belohnungen").")
        }
        out.append(st > 0 ? "Deine Serie läuft seit \(st) \(st == 1 ? "Tag" : "Tagen")." : "Deine Serie steht bei 0. Eine Lektion startet sie neu.")
        return makeReply(out)
    }

    // MARK: Aufgaben (Prototyp: makeTask, quizStart)

    private func quizStart() -> Reply {
        let all = chatCards()
        if all.count < 2 {
            mode = .free
            return makeReply(["Du hast noch keine Wörter im Kurs. Erstelle einen Kurs aus Fotos, dann frage ich dich ab."])
        }
        guard let built = nextTask(preset: nil) else {
            mode = .free
            return makeReply(["Mir fällt gerade keine Aufgabe ein. Versuch es gleich nochmal."])
        }
        let intro = ["Los geht’s:", "Hier kommt eine Aufgabe:", "Schau mal:"].randomElement() ?? "Los geht’s:"
        return makeReply([intro], task: built)
    }

    /// Prototyp: ['pair', 'choice', 'input'][C.nq++ % 3]; neu ist als vierte Art das Zuordnen von Paaren.
    private func nextTask(preset: EnrichedCard?) -> BuiltTask? {
        let kinds: [TaskKind] = [.either, .choice, .input, .match]
        let kind = kinds[quizCounter % kinds.count]
        quizCounter += 1
        return buildTask(card: preset, kind: kind)
    }

    private func buildTask(card preset: EnrichedCard?, kind wanted: TaskKind) -> BuiltTask? {
        let all = chatCards()
        var card: EnrichedCard
        if let p = preset {
            card = p
        } else {
            guard let any = all.randomElement() else { return nil }
            card = any
            let weakOnes = store.weakCards().filter { w in all.contains { $0.card.id == w.card.id } }
            if let w = weakOnes.randomElement(), Double.random(in: 0..<1) < 0.6 { card = w }
            // Nicht zweimal dieselbe Karte hintereinander.
            if card.card.id == lastCardID, all.count > 1, let other = all.filter({ $0.card.id != lastCardID }).randomElement() { card = other }
        }
        lastCardID = card.card.id
        mode = .quiz
        currentCard = card

        let dir = (card.kind == .vocab && Bool.random()) ? "ab" : "ba"
        let target = dir == "ab" ? card.card.b : card.card.a
        let q: String
        var segs: [Segment]
        if dir == "ab" {
            q = "Was bedeutet „\(card.card.a)“?"
            segs = [Segment("Was bedeutet", Self.de), Segment(card.card.a, card.tts ?? Self.de)]
        } else if card.kind == .vocab {
            q = "Wie heißt „\(card.card.b)“ auf \(card.labelA)?"
            segs = [Segment(q, Self.de)]
        } else {
            q = "Welcher Begriff passt: „\(card.card.b)“?"
            segs = [Segment(q, Self.de)]
        }

        var kind = wanted
        var pairs: [PairItem] = []
        if kind == .match {
            if let p = matchPairs(for: card, in: all) { pairs = p } else { kind = .choice }
        }
        // Sehr lange Lösungen kann man nicht sinnvoll tippen oder sagen.
        if kind == .input && target.utf16.count > 40 { kind = .choice }
        var options: [McOption] = []
        if kind == .either || kind == .choice {
            var o = store.mcOptions(card, dir: dir)
            if kind == .either {
                let right = o.first(where: { $0.id == card.card.id })
                let wrong = o.first(where: { $0.id != card.card.id })
                o = builder.shuffle([right, wrong].compactMap { $0 })
            }
            if o.count < 2 { kind = .input } else { options = o }
        }

        var ot = OpenTask(kind: kind, card: card, dir: dir, target: target, prompt: q)
        let voice: VoiceTask
        switch kind {
        case .either, .choice:
            ot.options = options
            voice = .choice(prompt: q, options: options.map { $0.text })
        case .input:
            voice = .input(prompt: q, placeholder: "Deine Antwort …")
        case .match:
            ot.pairs = pairs
            ot.prompt = "Ordne die Paare zu."
            segs = [Segment("Ordne die Paare zu.", Self.de)]
            voice = .pair(prompt: "Ordne die Paare zu.", pairs: pairs.map { [$0.left, $0.right] })
        }
        return BuiltTask(task: ot, voice: voice, speech: segs)
    }

    /// 3 bis 4 Karten mit eindeutigen, kurzen Seiten für die Paar-Aufgabe.
    private func matchPairs(for card: EnrichedCard, in all: [EnrichedCard]) -> [PairItem]? {
        var seenA = Set<String>()
        var seenB = Set<String>()
        var out: [PairItem] = []
        func add(_ c: EnrichedCard) {
            let a = AnswerJudge.norm(c.card.a)
            let b = AnswerJudge.norm(c.card.b)
            if a.isEmpty || b.isEmpty || a == b || seenA.contains(a) || seenB.contains(b) { return }
            if c.card.a.utf16.count > 28 || c.card.b.utf16.count > 36 { return }
            seenA.insert(a)
            seenB.insert(b)
            out.append(PairItem(id: c.card.id, left: c.card.a, right: c.card.b))
        }
        add(card)
        if out.isEmpty { return nil }
        for c in builder.shuffle(all) {
            if out.count >= 4 { break }
            if c.card.id != card.card.id { add(c) }
        }
        return out.count >= 3 ? out : nil
    }

    // MARK: Aufgaben bewerten (Prototyp: vtAnswer, quizGrade)

    /// Prototyp: findIndex(norm(x) === norm(text) || (norm(text).length > 2 && norm(x).includes(norm(text))))
    private func optionIndex(spoken text: String, in t: OpenTask) -> Int? {
        let n = AnswerJudge.norm(text)
        return t.options.firstIndex(where: {
            let o = AnswerJudge.norm($0.text)
            return o == n || (n.utf16.count > 2 && o.contains(n))
        })
    }

    private func optionIndex(exact text: String, in t: OpenTask) -> Int? {
        if let i = t.options.firstIndex(where: { $0.text == text }) { return i }
        let n = AnswerJudge.norm(text)
        return t.options.firstIndex(where: { AnswerJudge.norm($0.text) == n })
    }

    private func gradeChoice(index: Int, turnID: UUID, epoch my: Int) async {
        guard let t = tasks[turnID], index >= 0, index < t.options.count else { busy = false; return }
        let opt = t.options[index]
        let verdict: Verdict = (opt.id == t.card.card.id) ? .ok : .no
        await finishTask(turnID: turnID, picked: opt.text, verdict: verdict, wrong: [], matched: verdict == .ok ? 1 : 0, total: 1, epoch: my)
    }

    private func gradeText(_ value: String, turnID: UUID, epoch my: Int) async {
        guard let t = tasks[turnID] else { busy = false; return }
        phase = .thinking
        var verdict = AnswerJudge.judge(t.target, value)
        if verdict == .no, let grader = semanticGrader {
            let p = store.profile
            let ctx = AskContext(subjectName: t.card.subjectName, kind: t.card.kind, level: p.level, tone: p.tone, userName: p.displayName,
                                 card: t.card.card, labelA: t.card.labelA, labelB: t.card.labelB, dir: t.dir, shown: t.prompt,
                                 options: [], userAnswer: value, correct: t.target)
            let ai = await grader(ctx)
            if ai.verdict != .no { verdict = ai.verdict }
        }
        guard my == epoch else { return }
        await finishTask(turnID: turnID, picked: value, verdict: verdict, wrong: [], matched: verdict == .no ? 0 : 1, total: 1, epoch: my)
    }

    private func gradePairs(_ given: [[String]], turnID: UUID, epoch my: Int) async {
        guard let t = tasks[turnID] else { busy = false; return }
        var wrong: [PairItem] = []
        var right = 0
        for item in t.pairs {
            let hit = given.first(where: { $0.count >= 2 && $0[0] == item.left })
            if let h = hit, h[1] == item.right { right += 1 } else { wrong.append(item) }
        }
        let verdict: Verdict = wrong.isEmpty ? .ok : .no
        await finishTask(turnID: turnID, picked: "\(right) von \(t.pairs.count) Paaren", verdict: verdict, wrong: wrong, matched: right, total: t.pairs.count, epoch: my)
    }

    private func finishTask(turnID: UUID, picked: String, verdict: Verdict, wrong: [PairItem], matched: Int, total: Int, epoch my: Int) async {
        guard my == epoch, var t = tasks[turnID], !t.done else { return }
        t.done = true
        tasks[turnID] = t
        if openTurnID == turnID { openTurnID = nil }
        let isMatch = t.kind == .match
        let correctText = isMatch ? t.pairs.map { "\($0.left) = \($0.right)" }.joined(separator: "; ") : t.target
        results[turnID] = VoiceTaskResult(verdict: verdict, picked: picked, correct: correctText, matched: matched, total: total)

        // Wiederholung und Fehlerliste (Prototyp: quizGrade; die Leitner-Boxen sind neu)
        if isMatch {
            for item in t.pairs {
                let missed = wrong.contains(where: { $0.id == item.id })
                store.recordReview(cardID: item.id, correct: !missed)
                if missed { store.markWeak(cardID: item.id) } else if verdict == .ok { store.clearWeak(cardID: item.id) }
            }
        } else {
            store.recordReview(cardID: t.card.card.id, correct: verdict != .no)
            if verdict == .ok { store.clearWeak(cardID: t.card.card.id) }
            if verdict == .no { store.markWeak(cardID: t.card.card.id) }
        }

        var xp = 0
        if verdict != .no {
            xp = store.awardChatXp()
            if xp > 0 && store.lastXpExtendedStreak {
                let s = store.streak
                post("Streak: \(s) \(s == 1 ? "Tag" : "Tage")")
            }
        }
        let xpText = xp > 0 ? " +\(xp) XP" : ""
        let lang = answerLang(card: t.card, dir: t.dir)
        var lines: [String]
        var segs: [Segment]
        switch verdict {
        case .ok:
            let s = store.say(.ok)
            lines = [s + xpText]
            segs = [Segment(s, Self.de)]
        case .typo:
            let s = store.say(.typo)
            lines = ["\(s) \(t.target)\(xpText)"]
            segs = [Segment(s, Self.de), Segment(t.target, lang)]
        case .no:
            let s = store.say(.no)
            if isMatch {
                lines = ["\(s) Richtig wäre: " + wrong.map { "\($0.left) = \($0.right)" }.joined(separator: "; ")]
                segs = [Segment(s, Self.de), Segment("Die richtigen Paare stehen im Chat.", Self.de)]
            } else {
                lines = ["\(s) Richtig wäre: \(t.target)"]
                segs = [Segment(s, Self.de), Segment("Richtig wäre:", Self.de), Segment(t.target, lang)]
            }
        }

        // Ton, Haptik, Serie richtiger Antworten (Prototyp: FX.fb.warn/success, Konfetti nach 3)
        feedback?.play(verdict == .no ? .wrong : .correct)
        setVerdict(verdict)
        if verdict == .no {
            okRun = 0
        } else {
            okRun += 1
            if okRun >= 3 {
                okRun = 0
                celebrations += 1
                feedback?.play(.combo)
            }
        }
        currentCard = nil

        var next: BuiltTask? = nil
        if autoContinue && chatCards().count >= 2 {
            next = nextTask(preset: nil)
            if next != nil {
                let intro = ["Weiter geht’s:", "Nächste Aufgabe:", "Und gleich noch eine:"].randomElement() ?? "Weiter geht’s:"
                lines.append(intro)
                segs.append(Segment(intro, Self.de))
            }
        }
        checkBadgesNotice()
        await deliver(Reply(lines: lines, speech: segs, task: next), epoch: my)
    }

    // MARK: Englisch plaudern (Prototyp: enStart, enAnswer)

    private func englishStart() -> Reply {
        mode = .english
        englishIndex = 0
        currentCard = nil
        let first = store.contentStore.enPrompts.first ?? "Let's chat in English! What did you do after school yesterday?"
        let hint = "Sprich oder schreib auf Englisch. Ich gebe dir kleine Tipps. „Stopp“ beendet das Gespräch."
        return Reply(lines: [first, hint], speech: [Segment(first, Self.en), Segment(hint, Self.de)])
    }

    private func englishAnswer(_ raw: String) async -> Reply {
        if VoiceRules.looksGerman(raw) {
            return Reply(lines: [VoiceRules.notEnglishReply],
                         speech: [Segment("Nice try!", Self.en), Segment("Versuch den Satz auf Englisch, fang einfach mit „I“ an.", Self.de)])
        }
        if VoiceRules.wordCount(raw) < 3 {
            return Reply(lines: [VoiceRules.tooShortReply], speech: [Segment(VoiceRules.tooShortReply, Self.en)])
        }
        if let ai = await englishAI(raw) { return ai }

        let content = store.contentStore
        let tip = VoiceRules.englishTip(for: raw)
        let xp = store.awardChatXp()
        if xp > 0 && store.lastXpExtendedStreak {
            let s = store.streak
            post("Streak: \(s) \(s == 1 ? "Tag" : "Tage")")
        }
        let praise = content.enPraise.randomElement() ?? "Nice one!"
        var lines = [praise + (xp > 0 ? " +\(xp) XP" : "")]
        if let t = tip {
            lines.append("Tipp: \(t)")
        } else if let w = content.enWords.randomElement(), w.count >= 3 {
            lines.append("Wort-Tipp: “\(w[0])” = \(w[1]). \(w[2])")
        }
        let prompts = content.enPrompts
        var segs = [Segment(praise, Self.en)]
        if !prompts.isEmpty {
            englishIndex = VoiceRules.nextPromptIndex(after: englishIndex, count: prompts.count)
            let next = prompts[min(englishIndex, prompts.count - 1)]
            lines.append(next)
            segs.append(Segment(next, Self.en))
        }
        return Reply(lines: lines, speech: segs)
    }

    /// Freies Englisch-Gespräch mit KI: kurze Antwort auf Englisch und ein deutscher Hinweis zum Fehler.
    private func englishAI(_ raw: String) async -> Reply? {
        guard engines.hasUsableEngine else { return nil }
        let p = store.profile
        var system = "Du bist \(personaDescription()) und übst mit einem deutschen Schüler freies Englisch. "
        if !p.level.isEmpty { system += "Klassenstufe: \(p.level). " }
        system += "Der Schüler schreibt oder spricht Englisch. Antworte NUR mit JSON: {\"reply\":\"...\",\"tip\":\"...\"}. "
        system += "reply: 1 bis 2 kurze Sätze in einfachem Englisch, die auf den Inhalt eingehen und mit einer einfachen Frage enden. "
        system += "tip: ein kurzer deutscher Satz mit dem wichtigsten Fehler im letzten Satz des Schülers und der Verbesserung, oder \"\" wenn alles stimmt. Lobe im tip nicht."
        guard let text = await aiRun(system: system, maxTokens: 220) else { return nil }
        var replyText = ""
        var tip = ""
        if let obj = CourseJSON.extractJSON(from: text) as? [String: Any] {
            replyText = (obj["reply"] as? String) ?? ""
            tip = (obj["tip"] as? String) ?? ""
        } else if !text.contains("{") {
            replyText = text
        }
        replyText = Self.cleanSpoken(replyText)
        tip = tip.trimmingCharacters(in: .whitespacesAndNewlines)
        if replyText.isEmpty { return nil }
        if tip.isEmpty { tip = VoiceRules.englishTip(for: raw) ?? "" }
        let xp = store.awardChatXp()
        if xp > 0 && store.lastXpExtendedStreak {
            let s = store.streak
            post("Streak: \(s) \(s == 1 ? "Tag" : "Tage")")
        }
        var lines = [replyText]
        if !tip.isEmpty { lines.append("Tipp: \(tip)") }
        if xp > 0 { lines.append("+\(xp) XP") }
        return Reply(lines: lines, speech: [Segment(replyText, Self.en)])
    }

    // MARK: KI (freie Antworten)

    private func personaDescription() -> String {
        switch character {
        case .piks: return "Piks, ein freundlicher Igel und Lernbegleiter"
        case .flitz: return "Flitz, ein flinker blauer Vogel, der Tempo und Spiele liebt"
        case .baer: return "Bär Waldpost, ein ruhiger Bär, der gern Geschichten und Zeitungstexte erzählt"
        case .fuchs: return "Prof. Fuchs, ein kluger Fuchs mit Brille, der erklärt, warum etwas so ist"
        case .nuss: return "Nuss, ein flinkes Eichhörnchen, das gern zählt, rechnet und Nüsse sortiert"
        case .bruno: return "Bruno Biber, ein neugieriger Forscher mit Helm und Lupe, der Dinge genau untersucht"
        case .otti: return "Otti Otter, ein höflicher Otter, der gern Tee trinkt und Englisch spricht"
        case .rocco: return "Rocco, ein verschmitzter Waschbär, der Spiele und Rollenspiele leitet"
        case .tilda: return "Tilda, eine geduldige Schildkröte, die alles in Ruhe wiederholt"
        case .hoppel: return "Hoppel, ein Hase mit Kopfhörern, der genau hinhört und auf die Aussprache achtet"
        }
    }

    private func toneStyle() -> String {
        switch store.profile.tone {
        case "ermutigend": return "ermutigend und warm"
        case "sachlich": return "sachlich und knapp"
        case "witzig": return "freundlich mit einem kleinen Augenzwinkern, aber klar"
        default: return "locker und freundlich, wie ein netter Mitschüler"
        }
    }

    private func aiAnswer() async -> Reply? {
        guard engines.hasUsableEngine else { return nil }
        let p = store.profile
        var system = "Du bist \(personaDescription()) in einer Lern-App für Schüler und sprichst gerade im Sprachmodus. "
        system += "Deine Antwort wird laut vorgelesen: Schreibe 1 bis 3 kurze, klare Sätze auf Deutsch, \(toneStyle()). "
        system += "Kein Markdown, keine Listen, keine Emojis; sprich Zahlen und Formeln aus. "
        system += "Erfinde nichts: Wenn du etwas nicht sicher weißt, sag das ehrlich. Biete am Ende gern an, den Schüler abzufragen. "
        if !p.firstName.isEmpty { system += "Der Schüler heißt \(p.firstName). " }
        if !p.level.isEmpty { system += "Klassenstufe: \(p.level). " }
        if let co = (courseID.flatMap { store.course(id: $0) }) ?? store.currentCourse {
            system += "Aktueller Kurs: \(co.title) (\(store.subject(id: co.subj).name))."
        }
        guard let text = await aiRun(system: system, maxTokens: 260) else { return nil }
        let clean = Self.cleanSpoken(text)
        if clean.isEmpty { return nil }
        return makeReply([clean])
    }

    /// Letzte Runden als Chat-Verlauf (beginnt immer mit dem Nutzer, gleiche Rollen werden zusammengelegt).
    private func historyMessages() -> [ChatMessage] {
        var out: [ChatMessage] = []
        for t in turns.suffix(12) {
            let role: ChatMessage.Role = t.fromUser ? .user : .assistant
            let text = t.text.trimmingCharacters(in: .whitespacesAndNewlines)
            if text.isEmpty { continue }
            if out.isEmpty && role == .assistant { continue }
            if let last = out.last, last.role == role {
                out[out.count - 1].content += "\n" + text
            } else {
                out.append(ChatMessage(role, text))
            }
        }
        return out
    }

    private func aiRun(system: String, maxTokens: Int) async -> String? {
        guard let e = engines.currentEngine() ?? engines.bestAvailableEngine() else { return nil }
        let seconds: Double
        switch e.kind {
        case .gemma3_1b, .qwen3_0_6b, .llama3_2_1b, .qwen2_5_1_5b, .qwen3_1_7b, .llama3_2_3b, .qwen2_5_3b, .phi3_5_mini, .qwen3_4b, .qwen3_8b: seconds = 90
        case .apple: seconds = 45
        case .byok: seconds = 40
        }
        var all = [ChatMessage(.system, system)]
        all.append(contentsOf: historyMessages())
        let messages = all
        do {
            let text = try await AITimeout.run(seconds: seconds) { try await e.generate(messages, maxTokens: maxTokens) }
            let clean = ThinkTagFilter.strip(text).trimmingCharacters(in: .whitespacesAndNewlines)
            return clean.isEmpty ? nil : clean
        } catch {
            if !(error is CancellationError) { post(error.localizedDescription, isError: true) }
            return nil
        }
    }

    /// Macht KI-Text sprechbar: ohne Markdown, Aufzählungszeichen und Zeilenumbrüche, höchstens `limit` Zeichen.
    static func cleanSpoken(_ s: String, limit: Int = 520) -> String {
        var parts: [String] = []
        for raw in s.components(separatedBy: .newlines) {
            var l = raw.trimmingCharacters(in: .whitespaces)
            if l.isEmpty { continue }
            while l.hasPrefix("#") { l.removeFirst() }
            for p in ["- ", "* ", "• ", "– "] {
                if l.hasPrefix(p) { l = String(l.dropFirst(p.count)); break }
            }
            l = l.trimmingCharacters(in: .whitespaces)
            if !l.isEmpty { parts.append(l) }
        }
        var t = parts.joined(separator: " ")
        for m in ["**", "__", "`"] { t = t.replacingOccurrences(of: m, with: "") }
        while t.contains("  ") { t = t.replacingOccurrences(of: "  ", with: " ") }
        if t.count > limit {
            let head = String(t.prefix(limit))
            if let idx = head.lastIndex(where: { ".!?".contains($0) }), head.distance(from: head.startIndex, to: idx) > limit / 3 {
                t = String(head[...idx])
            } else {
                t = head.trimmingCharacters(in: .whitespaces) + "…"
            }
        }
        return t.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

// MARK: - v3: Freihändig, Dazwischenreden, KI-Gesprächspartner

/// Was die Oberfläche nach einer Antwort im Sprachmodus tun soll.
enum VoiceAppAction: Equatable {
    case lesson
    case game(GameKind?)
    case roleplay(String?)
}

extension VoiceChatService {

    /// Nach kurzer Pause wieder zuhören (nur wenn nichts anderes läuft).
    private func scheduleAutoListen(epoch my: Int, delay: Double = 0.3) {
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
            guard let self = self, self.sessionActive, self.handsFree, !self.listeningPaused,
                  my == self.epoch, self.phase == .idle, !self.busy else { return }
            self.feedback?.play(.listenOn)
            self.beginListening()
        }
    }

    /// Wörter eines Textes (klein, ohne Satzzeichen) – für den Echo-Vergleich.
    static func words(_ s: String) -> [String] {
        return s.lowercased().split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init).filter { $0.count >= 2 }
    }

    /// Während Piks spricht, hört ein zweites Ohr mit (Echo-Unterdrückung an). Sagt der Schüler etwas,
    /// das nicht in Piks' eigenem Satz vorkommt, hört Piks auf und hört zu.
    private func startBargeMonitor(text: String, epoch my: Int) {
        guard handsFree, bargeIn, sessionActive, dictation.isAvailable else { return }
        spokenNow = text
        dictation.voiceProcessing = true
        dictation.autoStopSilence = 0
        dictation.onFinished = nil
        do { try dictation.start(localeID: listenLocale(), hints: []) } catch { return }
        let started = Date()
        bargeCancellable = dictation.$transcript.sink { [weak self] t in
            guard let self = self, Date().timeIntervalSince(started) > 0.5 else { return }
            self.checkBarge(t, epoch: my)
        }
    }

    private func stopBargeMonitor(epoch my: Int) {
        guard bargeCancellable != nil else { return }
        bargeCancellable = nil
        if phase != .listening { stopDictationIfNeeded() }
    }

    private func checkBarge(_ heardText: String, epoch my: Int) {
        guard my == epoch, phase == .speaking else { return }
        let spoken = Set(Self.words(spokenNow))
        let heard = Self.words(heardText)
        let foreign = heard.filter { !spoken.contains($0) }
        // Mindestens zwei fremde Wörter (Echo von Piks' Satz zählt nicht)
        guard foreign.count >= 2 else { return }
        bargeCancellable = nil
        epoch += 1
        let mine = epoch
        speech.stop()
        feedback?.play(.listenOn)
        phase = .listening
        dictation.autoStopSilence = 1.15
        dictation.onFinished = { [weak self] text in self?.micFinished(text, epoch: mine) }
        partialTranscript = foreign.joined(separator: " ")
    }

    // MARK: KI-Gesprächspartner

    /// Kontext für die KI: Kurs, ein Auszug der Wörter, Schwächen, Wünsche und Gemerktes.
    private func agentContext() -> String {
        var lines: [String] = []
        let p = store.profile
        if !p.firstName.isEmpty { lines.append("Schüler: \(p.firstName)" + (p.level.isEmpty ? "" : ", \(p.level)")) }
        if let co = (courseID.flatMap { store.course(id: $0) }) ?? store.currentCourse {
            lines.append("Kurs: \(co.title) (\(store.subject(id: co.subj).name))")
            let cards = store.courseCards(co).prefix(40).map { "\($0.card.a) = \($0.card.b)" }
            if !cards.isEmpty { lines.append("Wörter (Auszug): " + cards.joined(separator: "; ")) }
            let wishes = store.learnerWishes(for: co)
            lines.append("Aktuelle Lernwünsche: " + (wishes.isEmpty ? "keine" : wishes.joined(separator: "; ")))
            if let facts = co.info?.facts, !facts.isEmpty {
                lines.append("Merksätze: " + facts.prefix(6).map { "\($0.term): \($0.info)" }.joined(separator: " | "))
            }
        }
        let memory = store.voiceMemory
        if !memory.isEmpty { lines.append("Gemerkt über das Lernen: " + memory.joined(separator: "; ")) }
        lines.append("Serie: \(store.streak) Tage, heute \(store.xpToday) XP")
        return lines.joined(separator: "\n")
    }

    /// Freie Antwort mit Aktion. nil = keine KI oder keine brauchbare Antwort (dann greifen die Regeln).
    private func agentReply(_ raw: String) async -> Reply? {
        guard engines.hasUsableEngine else { return nil }
        var system = "Du bist \(personaDescription()) in einer Lern-App und führst ein Gespräch mit einem Schüler. "
        system += "Was du sagst, wird laut vorgelesen: 1 bis 3 kurze, natürliche Sätze auf Deutsch, \(toneStyle()), kein Markdown, keine Emojis, Zahlen ausgeschrieben, wenn es hilft. "
        system += "Erfinde nichts. Antworte NUR mit JSON: {\"say\":\"…\",\"action\":\"none\",\"value\":\"\"}. "
        system += "Aktionen: quiz (er will abgefragt werden; value = Schwerpunkt oder leer), "
        system += "wish (er sagt, was seine künftigen Lektionen anders machen sollen: mehr oder weniger von etwas, schwerer, leichter, bestimmte Wörter, kein Hören …; value = kurzer Wunsch, z. B. \"mehr Verben\", \"schwerer\", \"kein Hören\"), "
        system += "forget_wishes (alle Wünsche löschen), remember (er erzählt etwas über sein Lernen, das du dir merken sollst; value = kurzer Satz), "
        system += "lesson (eine Lektion starten), game (ein Spiel; value = blitz, mem, race, salat, regen, raten, wisch oder leer), roleplay (Rollenspiel; value = Thema oder leer), "
        system += "english (Englisch plaudern), plan (Plan für heute), none. "
        system += "Bei wish bestätige kurz, was sich ab der nächsten Lektion ändert. Frag am Ende gern, ob er weitermachen will.\n"
        system += agentContext()
        guard let text = await aiRun(system: system, maxTokens: 360) else { return nil }
        var say = text
        var action = "none"
        var value = ""
        if let obj = CourseJSON.extractJSON(from: text) as? [String: Any] {
            say = (obj["say"] as? String) ?? ""
            action = ((obj["action"] as? String) ?? "none").lowercased()
            value = ((obj["value"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        } else if text.contains("{") {
            return nil
        }
        let clean = Self.cleanSpoken(say)
        switch action {
        case "quiz":
            var r = quizStart()
            if !clean.isEmpty { r.lines.insert(clean, at: 0); r.speech.insert(Segment(clean, Self.de), at: 0) }
            return r
        case "english":
            var r = englishStart()
            if !clean.isEmpty { r.lines.insert(clean, at: 0); r.speech.insert(Segment(clean, Self.de), at: 0) }
            return r
        case "plan":
            return planReply()
        case "wish":
            if !value.isEmpty {
                store.addWish(value)
                post("Lernwunsch gespeichert: „\(value)“. Gilt ab der nächsten Lektion.")
            }
        case "forget_wishes":
            store.clearWishes()
            post("Alle Lernwünsche gelöscht.")
        case "remember":
            if !value.isEmpty { store.addVoiceMemory(value) }
        case "lesson":
            appAction = .lesson
        case "game":
            appAction = .game(GameKind(rawValue: value))
        case "roleplay":
            appAction = .roleplay(value.isEmpty ? nil : value)
        default:
            break
        }
        if clean.isEmpty { return nil }
        return makeReply([clean])
    }
}
