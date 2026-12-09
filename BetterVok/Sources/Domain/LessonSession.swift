import Foundation
import Combine

// ============================================================================
// Lektionsablauf (Port der Zustandsmaschine aus lesson.js).
// Ablauf je Aufgabe: Antwort → Rückmeldung (feedback) → next(). Falsch beantwortete Aufgaben kommen einmal ans Ende zurück.
// Fehler kosten ein Herz (Ausnahme: Herz-Übung `refill`). XP wie im Prototyp:
//   lesson 10 (+5 ohne Fehler) · test 20 (+10) · weak 10 · refill 0 (dafür +1 Herz)
//   neue Modi: due 10 · mini 10 · focus 12
// Zusätzlich: Diktat (dictation), Sprechen (speak), semantische KI-Bewertung (submitTypedSemantic).
// ============================================================================

@MainActor
final class LessonSession: ObservableObject, LessonRunning {

    // MARK: Konfiguration

    let store: AppStore
    let mode: LessonMode
    let unitID: String?
    let node: Int?
    let sourceCards: [EnrichedCard]
    let startedAt: Date
    /// Fokus-Sprint: Zeitlimit in Sekunden (die Oberfläche ruft nach Ablauf finish()), sonst nil.
    let timeLimitSeconds: Int?

    /// Wird von AppServices gesetzt: bewertet freie Antworten per KI (ExerciseAI.grade).
    var semanticGrader: ((AskContext) async -> AIGrade)?

    // MARK: Zustand (LessonRunning)

    @Published private(set) var questions: [Question] = []
    @Published private(set) var index = 0
    @Published private(set) var hearts: Int = 5
    @Published private(set) var combo = 0
    @Published private(set) var xpEarned = 0
    @Published private(set) var feedback: AnswerFeedback? = nil
    @Published private(set) var isFinished = false
    @Published private(set) var failed = false
    @Published private(set) var result: LessonResult? = nil
    @Published private(set) var introIndex = 0

    // MARK: Zusätzliche Mitglieder (für die Oberfläche)

    @Published private(set) var bestCombo = 0
    @Published private(set) var hit = 0
    @Published private(set) var miss = 0
    /// true, solange die KI eine freie Antwort bewertet (Prüfen-Knopf sperren).
    @Published private(set) var isGrading = false
    /// Karten, die in dieser Lektion falsch waren (für den Rückblick: Haken oder „nochmal ansehen“).
    @Published private(set) var badCardIDs: Set<String> = []
    /// Nach finish(): Fortschritt der Aufgaben (Quests) in dieser Lektion, für den Aufgaben-Bildschirm nach dem Ergebnis.
    private(set) var questDeltas: [QuestProgressDelta] = []
    /// Nach finish(): neu erreichte Abzeichen.
    private(set) var newBadges: [BadgeDef] = []
    /// Serie vor der Lektion (für „Serie gewachsen“ und Meilensteine).
    private(set) var streakBefore: Int = 0
    /// Nach finish(): Truhe für einen Serien-Meilenstein (3, 7, 14, 30 ... Tage). Die XP sind bereits gutgeschrieben.
    private(set) var milestoneReward: ChestReward? = nil
    /// Wurde die Lektion mit quit() abgebrochen?
    private(set) var isQuit = false

    var current: Question? { return index >= 0 && index < questions.count ? questions[index] : nil }

    /// Anteil geschaffter Aufgaben (Prototyp: done / total; retry-Aufgaben vergrößern total).
    var progress: Double {
        if isFinished { return 1 }
        if questions.isEmpty { return 0 }
        return min(1, Double(index) / Double(questions.count))
    }

    /// Restzeit im Fokus-Sprint in Sekunden, sonst nil.
    var remainingSeconds: Int? {
        guard let limit = timeLimitSeconds else { return nil }
        return max(0, limit - Int(Date().timeIntervalSince(startedAt)))
    }

    // MARK: Intern

    private enum Phase { case asking, feedback, dead, done }
    private var phase: Phase = .asking
    private var bad = Set<String>()
    private var lastAnswer: String? = nil
    private var matchLost = false
    private var questSnapshot: [QuestItem] = []
    private let builder: LessonBuilder

    // MARK: Init

    init(store: AppStore, cards: [EnrichedCard], mode: LessonMode, unitID: String?, node: Int?) {
        self.store = store
        self.mode = mode
        self.unitID = unitID
        self.node = node
        self.startedAt = Date()
        self.timeLimitSeconds = (mode == .focus) ? max(1, store.profile.focusMinutes) * 60 : nil

        // Karten je Modus begrenzen (Prototyp: Training höchstens 6, Herz-Übung 5)
        var used = cards
        switch mode {
        case .weak, .mini: if used.count > 6 { used = Array(used.prefix(6)) }
        case .refill: if used.count > 5 { used = Array(used.prefix(5)) }
        case .due: if used.count > 10 { used = Array(used.prefix(10)) }
        case .focus: if used.count > 12 { used = Array(used.prefix(12)) }
        case .lesson, .test: break
        }
        self.sourceCards = used
        let b = store.lessonBuilder()
        self.builder = b
        self.questions = b.build(used, mode: mode)
        self.hearts = store.hearts
        self.streakBefore = store.streak
        self.questSnapshot = store.allQuestItems()
        if mode != .refill && store.hearts <= 0 {
            failed = true
            phase = .dead
        }
    }

    // MARK: Antworten

    /// Auswahlaufgabe (mc): `id` ist die ID der gewählten Option; richtig ist die Option mit der ID der Karte.
    func chooseOption(_ id: String) {
        guard phase == .asking, let x = current, x.t == .mc, let c = x.card else { return }
        lastAnswer = x.opts.first(where: { $0.id == id })?.text
        verdict(x, id == c.card.id ? .ok : .no, target: LessonBuilder.targetOf(x))
    }

    // MARK: v3-Aufgaben

    /// Auswahl bei Stimmt-das, Form, Genus, Was-passt-nicht.
    func submitChoice(_ id: String) {
        guard phase == .asking, let x = current, [.trueFalse, .forms, .gender, .oddOne].contains(x.t), x.card != nil else { return }
        lastAnswer = x.opts.first(where: { $0.id == id })?.text
        verdict(x, id == x.correctID ? .ok : .no, target: LessonBuilder.targetOf(x))
    }

    /// Text bei Buchstaben legen, Stammform, Rechnen (Erklären: submitExplain).
    func submitText(_ text: String) {
        guard phase == .asking, let x = current, x.card != nil else { return }
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.isEmpty { return }
        lastAnswer = t
        switch x.t {
        case .spell: verdict(x, AnswerJudge.norm(t) == AnswerJudge.norm(x.answer) ? .ok : .no, target: x.answer)
        case .parts: verdict(x, AnswerJudge.judge(x.answer, t), target: x.answer)
        case .numeric: verdict(x, NumberJudge.equal(x.answer, t) ? .ok : .no, target: x.answer)
        default: break
        }
    }

    /// Erklärung: mit KI nach Bedeutung, sonst über wichtige Wörter der Musterantwort.
    func submitExplain(_ text: String) async {
        guard phase == .asking, let x = current, x.t == .explain, x.card != nil else { return }
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.isEmpty { return }
        lastAnswer = t
        isGrading = true
        var v = ExplainJudge.judge(model: x.answer, answer: t)
        if let grader = semanticGrader, var ctx = makeContext(for: x) {
            ctx.userAnswer = t
            ctx.correct = x.answer
            let g = await grader(ctx)
            v = g.verdict
        }
        isGrading = false
        guard current?.id == x.id, phase == .asking else { return }
        verdict(x, v, target: x.answer)
    }

    /// Reihenfolge: alle Elemente an der richtigen Stelle.
    func submitOrder(_ items: [String]) {
        guard phase == .asking, let x = current, x.t == .order, x.card != nil, items.count == x.answers.count else { return }
        lastAnswer = items.joined(separator: " → ")
        verdict(x, items == x.answers ? .ok : .no, target: LessonBuilder.targetOf(x))
    }

    /// Sortieren: Gruppe je Element (gleiche Reihenfolge wie x.items).
    func submitSort(_ chosen: [String]) {
        guard phase == .asking, let x = current, x.t == .sort, x.card != nil, chosen.count == x.answers.count else { return }
        let wrong = zip(chosen, x.answers).filter { $0.0 != $0.1 }.count
        lastAnswer = zip(x.items, chosen).map { "\($0.0) → \($0.1)" }.joined(separator: ", ")
        verdict(x, wrong == 0 ? .ok : (wrong == 1 && x.answers.count >= 6 ? .typo : .no), target: LessonBuilder.targetOf(x))
    }

    /// KI-Aufgaben nachträglich einfügen (kommen meist 2–6 s nach dem Start). Verteilt über den Rest, Lektion bleibt ≤ 20 Aufgaben.
    func insertAI(_ new: [Question]) {
        guard !isFinished, !failed, !new.isEmpty else { return }
        let room = max(0, 20 - questions.filter { !$0.retry }.count)
        let take = Array(new.prefix(max(room, min(3, new.count))))
        if take.isEmpty { return }
        var qs = questions
        // Platz machen: wenn über 20, zuerst doppelte Auswahl-Aufgaben am Ende entfernen
        var over = qs.filter { !$0.retry }.count + take.count - 20
        var k = qs.count - 1
        while over > 0 && k > index + 1 {
            if qs[k].t == .mc && !qs[k].retry { qs.remove(at: k); over -= 1 }
            k -= 1
        }
        let start = min(qs.count, index + 2)
        let remaining = max(1, qs.count - start)
        for (i, q) in take.enumerated() {
            let pos = min(qs.count, start + (remaining * (i + 1)) / (take.count + 1) + i)
            qs.insert(q, at: pos)
        }
        questions = qs
    }

    /// Eingabe säubern: unsichtbare und kaputte Zeichen weg; Latein ohne ä/ö/ü und Längenstriche.
    static func typedAnswer(_ text: String, for c: EnrichedCard) -> String {
        let clean = TextClean.typed(text)
        return c.subjectID == "la" ? LatinText.input(clean) : clean
    }

    /// Tippaufgabe oder Diktat.
    func submitTyped(_ text: String) {
        guard phase == .asking, let x = current, x.t == .type || x.t == .dictation, let c = x.card else { return }
        let trimmed = Self.typedAnswer(text, for: c)
        if trimmed.isEmpty { return }
        lastAnswer = trimmed
        verdict(x, AnswerJudge.judge(c.card.a, trimmed), target: c.card.a)
    }

    /// Wie submitTyped, aber bei „falsch“ prüft zusätzlich die KI (Synonyme, Wortformen). Ohne KI identisch mit submitTyped.
    func submitTypedSemantic(_ text: String) async {
        guard phase == .asking, !isGrading, let x = current, x.t == .type || x.t == .dictation, let c = x.card else { return }
        let trimmed = Self.typedAnswer(text, for: c)
        if trimmed.isEmpty { return }
        var r = AnswerJudge.judge(c.card.a, trimmed)
        if r == .no, let grader = semanticGrader, var context = makeContext(for: x) {
            isGrading = true
            context.userAnswer = trimmed
            let ai = await grader(context)
            isGrading = false
            // Die Aufgabe kann inzwischen beendet worden sein.
            guard phase == .asking, current?.id == x.id else { return }
            if ai.verdict != .no { r = ai.verdict }
        }
        lastAnswer = trimmed
        verdict(x, r, target: c.card.a)
    }

    /// Satz bauen: Wörter in der gelegten Reihenfolge.
    func submitBuilt(_ tokens: [String]) {
        guard phase == .asking, let x = current, x.t == .build, let c = x.card else { return }
        let want = LessonBuilder.sentTokens(c)
        if tokens.count != want.count { return }
        lastAnswer = tokens.joined(separator: " ")
        verdict(x, tokens.joined(separator: " ") == want.joined(separator: " ") ? .ok : .no, target: c.card.ex?.first ?? "")
    }

    /// Ein Fehlgriff beim Paare-Finden: der erste je Aufgabe kostet ein Herz und markiert die Karte als schwach (Prototyp: H.mpick).
    func matchMistake(cardID: String) {
        guard phase == .asking, current?.t == .match, !matchLost else { return }
        matchLost = true
        miss += 1
        bad.insert(cardID)
        badCardIDs = bad
        store.markWeak(cardID: cardID)
        if mode != .refill { store.loseHeart() }
        hearts = store.hearts
        if mode != .refill && store.hearts <= 0 {
            failed = true
            phase = .dead
        }
    }

    /// Paare-Aufgabe abgeschlossen. `mistakes` > 0 zählt wie ein Fehlgriff (ein Herz je Aufgabe), falls matchMistake nicht schon aufgerufen wurde.
    func submitMatch(correct: Bool, mistakes: Int) {
        guard phase == .asking, let x = current, x.t == .match else { return }
        if (mistakes > 0 || !correct) && !matchLost {
            matchLost = true
            miss += 1
            if mode != .refill { store.loseHeart() }
            hearts = store.hearts
            if mode != .refill && store.hearts <= 0 {
                failed = true
                phase = .dead
                return
            }
        }
        if phase == .dead { return }
        let lost = matchLost
        if lost {
            combo = 0
        } else {
            hit += 1
            comboHit()
        }
        for c in x.cards { store.recordReview(cardID: c.card.id, correct: !lost) }
        matchLost = false
        phase = .feedback
        feedback = AnswerFeedback(kind: .correct, correctText: "", line: store.say(.ok), heartLost: false, comboNow: combo)
    }

    /// Sprech-Aufgabe: Transkript der Spracherkennung wird gegen die Karte geprüft (Aussprache).
    func submitSpoken(_ transcript: String) {
        guard phase == .asking, let x = current, x.t == .speak, let c = x.card else { return }
        let t = transcript.trimmingCharacters(in: .whitespacesAndNewlines)
        lastAnswer = t
        let score = AnswerJudge.spokenScore(target: c.card.a, transcript: t)
        verdict(x, AnswerJudge.spokenVerdict(score: score), target: c.card.a)
    }

    /// „Weiß nicht“: zählt als Fehler, zeigt die Lösung.
    func skipUnknown() {
        guard phase == .asking, let x = current else { return }
        if x.t == .intro || x.t == .match { return }
        lastAnswer = nil
        verdict(x, .no, target: LessonBuilder.targetOf(x), skipped: true)
    }

    // MARK: Einführung

    /// Intro: nächstes Wort; nach dem letzten Wort geht es zur ersten Aufgabe.
    func advanceIntro() {
        guard phase == .asking, let x = current, x.t == .intro else { return }
        if introIndex < x.cards.count - 1 {
            introIndex += 1
        } else {
            completeCurrent()
        }
    }

    /// Intro sofort beenden (wenn die Oberfläche alle Wörter als Liste zeigt).
    func finishIntro() {
        guard phase == .asking, let x = current, x.t == .intro else { return }
        completeCurrent()
    }

    // MARK: Weiter

    /// Nach der Rückmeldung zur nächsten Aufgabe (Prototyp: H.lsnext). Bei der Einführung zählt es als „Weiter“.
    func next() {
        guard !isFinished else { return }
        if phase == .asking, let x = current, x.t == .intro {
            completeCurrent()
            return
        }
        guard phase == .feedback else { return }
        completeCurrent()
    }

    private func completeCurrent() {
        index += 1
        introIndex = 0
        feedback = nil
        lastAnswer = nil
        matchLost = false
        if mode != .refill && store.hearts <= 0 {
            hearts = store.hearts
            failed = true
            phase = .dead
            return
        }
        hearts = store.hearts
        phase = .asking
        if index >= questions.count { finish() }
    }

    // MARK: Urteil

    private func verdict(_ x: Question, _ r: Verdict, target: String, skipped: Bool = false) {
        guard let c = x.card else { return }
        phase = .feedback
        var heartLost = false
        if r == .no {
            miss += 1
            bad.insert(c.card.id)
            badCardIDs = bad
            store.markWeak(cardID: c.card.id)
            if mode != .refill {
                store.loseHeart()
                heartLost = true
            }
            if !x.retry {
                var copy = x
                copy.id = UUID()
                copy.retry = true
                if !x.opts.isEmpty { copy.opts = builder.shuffle(x.opts) }
                questions.append(copy)
            }
            combo = 0
        } else {
            hit += 1
            comboHit()
            // Wiederholung nach einem Fehler löscht die Schwäche nicht
            if !x.retry && !bad.contains(c.card.id) && store.weakWeight(cardID: c.card.id) > 0 {
                store.clearWeak(cardID: c.card.id)
            }
        }
        if !x.retry { store.recordReview(cardID: c.card.id, correct: r != .no) }
        // v4: Kurs-Aufgaben lehren mehrere Wörter, alle bekommen das Ergebnis
        for w in x.words where w != c.card.id {
            if r == .no { store.markWeak(cardID: w) }
            else if !x.retry && !bad.contains(w) && store.weakWeight(cardID: w) > 0 { store.clearWeak(cardID: w) }
            if !x.retry { store.recordReview(cardID: w, correct: r != .no) }
        }
        hearts = store.hearts

        let kind: AnswerFeedback.Kind
        let line: String
        switch r {
        case .no:
            kind = skipped ? .skipped : .wrong
            line = store.say(.no)
        case .typo:
            kind = .typo
            line = store.say(.typo)
        case .ok:
            kind = .correct
            line = store.say(.ok)
        }
        feedback = AnswerFeedback(kind: kind, correctText: target, line: line, heartLost: heartLost, comboNow: combo)
    }

    private func comboHit() {
        combo += 1
        bestCombo = max(bestCombo, combo)
    }

    /// Combo-Stempel ab 5 richtigen in Folge (5, 10, 15 ...), Blitz-Bildschirm bei jedem 10. (Prototyp: comboHit).
    static func isComboStamp(_ n: Int) -> Bool { return n >= 5 && n % 5 == 0 }
    static func isComboZap(_ n: Int) -> Bool { return n >= 10 && n % 10 == 0 }

    // MARK: Ende

    /// Ergebnis berechnen: XP, Serie, Fortschritt im Pfad, Abzeichen (Prototyp: finish).
    func finish() {
        guard !isFinished else { return }
        let tot = hit + miss
        let perfect = (miss == 0)
        let counts = (tot > 0) || !(mode == .focus || mode == .due || mode == .mini)
        var xp = 0
        switch mode {
        case .lesson: xp = 10 + (perfect ? 5 : 0)
        case .test: xp = 20 + (perfect ? 10 : 0)
        case .weak: xp = 10
        case .refill: xp = 0
        case .due: xp = counts ? 10 : 0
        case .mini: xp = counts ? 10 : 0
        case .focus: xp = counts ? 12 : 0
        }
        xp = store.boostedXP(xp)       // Lichtstrahl: ×1,5, solange er läuft
        let up = xp > 0 ? store.addXp(xp) : false
        // Pilze: eine Lektion 1, fehlerfrei 2, mal Stufenfaktor (Supervok ×2, Maxvok ×3); nur echte Lektionen und Tests
        if (mode == .lesson || mode == .test) && counts { store.addPilze(store.lessonPilze(perfect: perfect)) }

        switch mode {
        case .lesson, .test:
            store.bump(.lessons)
            if let uid = unitID, let n = node { store.completeNode(unitID: uid, node: n) }
            if perfect { store.bump(.perfect) }
        case .weak:
            store.bump(.lessons)
        case .due, .focus, .mini:
            if counts { store.bump(.lessons) }
        case .refill:
            store.giveHeart()
        }

        newBadges = store.checkBadges()
        questDeltas = mode == .refill ? [] : Quests.delta(before: questSnapshot, after: store.allQuestItems())

        // Serien-Meilenstein: Truhe, XP sofort gutschreiben
        milestoneReward = nil
        if up, store.streak > streakBefore, let r = Chests.milestone(streak: store.streak) {
            store.bonusXp(r.xp)
            store.grantChestExtras(r)
            store.lastMilestoneAwarded = store.streak
            milestoneReward = ChestReward(rarity: r, xp: r.xp)
        }

        phase = .done
        isFinished = true
        xpEarned = xp
        hearts = store.hearts
        feedback = nil
        let secs = max(1, Int(Date().timeIntervalSince(startedAt).rounded()))
        result = LessonResult(xp: xp, correct: hit, total: tot, perfect: perfect, streakUp: up,
                              newBadgeIDs: newBadges.map { $0.id }, hearts: store.hearts, weakAdded: bad.count, durationSeconds: secs)
    }

    /// Lektion abbrechen: Fortschritt dieser Lektion geht verloren (bereits verlorene Herzen und Fehlermarkierungen bleiben).
    func quit() {
        isQuit = true
        if phase != .done { phase = .done }
    }

    // MARK: KI-Kontext

    var ctx: AskContext? {
        guard let x = current else { return nil }
        return makeContext(for: x)
    }

    private func shownText(_ x: Question) -> String {
        guard let c = x.card else { return "" }
        switch x.t {
        case .mc:
            if x.dir == "ab" { return c.card.a }
            if x.dir == "ba" { return c.card.b }
            if x.dir == "hr" { return "Hörübung: vorgelesen wird „\(c.card.a)“" }
            if x.dir == "cz", let cz = x.cloze {
                let tr = c.card.ex.flatMap { $0.count > 1 ? $0[1] : nil } ?? ""
                return cz.pre + "____" + cz.post + (tr.isEmpty ? "" : " (" + tr + ")")
            }
            return c.card.a
        case .type, .speak:
            return c.card.b
        case .build:
            return c.card.ex.flatMap { $0.count > 1 ? $0[1] : nil } ?? c.card.b
        case .dictation:
            return "Diktat: Das Wort wird vorgelesen"
        case .intro, .match:
            return c.card.a
        case .trueFalse, .forms, .gender, .spell, .parts, .numeric, .explain:
            return x.prompt + (x.subject.isEmpty ? "" : ": " + x.subject)
        case .order:
            return x.prompt + ": " + x.items.joined(separator: ", ")
        case .sort:
            return x.prompt + " (" + x.groups.joined(separator: " / ") + "): " + x.items.joined(separator: ", ")
        case .oddOne:
            return x.prompt + ": " + x.opts.map { $0.text }.joined(separator: ", ")
        }
    }

    private func makeContext(for x: Question) -> AskContext? {
        guard let c = x.card else { return nil }
        let p = store.profile
        return AskContext(subjectName: c.subjectName, kind: c.kind, level: p.level, tone: p.tone, userName: p.firstName,
                          card: c.card, labelA: c.labelA, labelB: c.labelB, dir: x.dir, shown: shownText(x),
                          options: x.opts.map { $0.text }, userAnswer: lastAnswer, correct: LessonBuilder.targetOf(x))
    }
}
