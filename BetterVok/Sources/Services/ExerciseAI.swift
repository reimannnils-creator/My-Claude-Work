import Foundation
import Combine

// ============================================================================
// KI in jeder Aufgabe (ExerciseAIProviding): Hinweise in 3 Stufen, „Warum?“, semantische Bewertung,
// Beispielsätze, freie Fragen (gestreamt), Fragen zu Fotos, Lesetext der Waldpost, Fehlermuster, Aussprache-Bewertung.
// Jede Funktion hat einen regelbasierten Offline-Fallback; die KI verrät die Lösung nie vor der Antwort.
// ============================================================================

@MainActor
final class ExerciseAI: ObservableObject, ExerciseAIProviding {

    private let engines: EngineStore
    private weak var store: AppStore?
    private let content = ContentStore.shared

    init(engines: EngineStore, store: AppStore) {
        self.engines = engines
        self.store = store
    }

    // MARK: Verfügbarkeit

    /// false = Offline-Fallback aktiv (Banner in der Oberfläche).
    var isAIAvailable: Bool { return engines.hasUsableEngine }
    var visionAvailable: Bool { return engines.hasVision }

    private func engine() -> LLMEngine? {
        return engines.currentEngine() ?? engines.bestAvailableEngine()
    }

    /// Zeitlimit je Engine: lokale Modelle brauchen länger.
    private func limit(for e: LLMEngine) -> Double {
        switch e.kind {
        case .gemma3_1b, .qwen3_0_6b, .llama3_2_1b, .qwen2_5_1_5b, .qwen3_1_7b, .llama3_2_3b, .qwen2_5_3b, .phi3_5_mini, .qwen3_4b, .qwen3_8b: return 90
        case .apple: return 45
        case .byok: return 40
        }
    }

    private func run(_ messages: [ChatMessage], maxTokens: Int) async -> String? {
        guard let e = engine() else { return nil }
        do {
            let text = try await AITimeout.run(seconds: limit(for: e)) { try await e.generate(messages, maxTokens: maxTokens) }
            let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
            return t.isEmpty ? nil : t
        } catch {
            return nil
        }
    }

    // MARK: Prompt-Bausteine

    private func style(_ tone: String) -> String {
        switch tone {
        case "ermutigend": return "ermutigend und warm"
        case "sachlich": return "sachlich und knapp"
        case "witzig": return "freundlich mit einem kleinen Augenzwinkern, aber klar"
        default: return "locker und freundlich, wie ein netter Mitschüler"
        }
    }

    private func persona(_ ctx: AskContext, extra: String = "") -> String {
        var s = "Du bist Prof. Fuchs, ein freundlicher Lernhelfer in einer Schul-App. Du schreibst Deutsch, \(style(ctx.tone)), kurz (höchstens 3 Sätze) und ohne Markdown. "
        if !ctx.userName.isEmpty && ctx.userName != "Du" { s += "Der Nutzer heißt \(ctx.userName). " }
        if !ctx.level.isEmpty { s += "Klassenstufe: \(ctx.level). " }
        s += "Fach: \(ctx.subjectName). "
        s += extra
        return s
    }

    /// Beschreibt die Aufgabe für das Modell. Die Lösung steht nur drin, wenn `includeSolution` gesetzt ist.
    private func describe(_ ctx: AskContext, includeSolution: Bool) -> String {
        var s = "Aufgabe: \(ctx.shown)\n"
        s += "Karte: \(ctx.labelA) „\(ctx.card.a)“ = \(ctx.labelB) „\(ctx.card.b)“\n"
        switch ctx.dir {
        case "ab": s += "Gefragt ist \(ctx.labelB) zu „\(ctx.card.a)“.\n"
        case "ba": s += "Gefragt ist \(ctx.labelA) zu „\(ctx.card.b)“.\n"
        case "hr": s += "Der Nutzer hört das Wort und soll es verstehen oder aufschreiben.\n"
        case "cz": s += "Es ist ein Lückentext.\n"
        default: break
        }
        if !ctx.options.isEmpty { s += "Antwortmöglichkeiten: \(ctx.options.joined(separator: " | "))\n" }
        if let u = ctx.userAnswer, !u.isEmpty { s += "Antwort des Nutzers: \(u)\n" }
        if includeSolution { s += "Richtige Lösung: \(ctx.correct)\n" }
        return s
    }

    /// Steht die Lösung (eine der Alternativen) im Text?
    static func leaks(_ text: String, solution: String) -> Bool {
        let t = AnswerJudge.fold(AnswerJudge.norm(text))
        for alt in AnswerJudge.alts(solution) {
            let a = AnswerJudge.fold(AnswerJudge.stripArt(alt))
            if a.count >= 3 && t.contains(a) { return true }
        }
        return false
    }

    // MARK: Hinweise (Stufe 1 bis 3)

    func hint(level: Int, ctx: AskContext) async -> String {
        let lv = min(3, max(1, level))
        let fallback = offlineHint(level: lv, ctx: ctx)
        guard engine() != nil else { return fallback }
        let rule: String
        switch lv {
        case 1: rule = "Gib Stufe 1: nur einen kleinen Stups, der zum Nachdenken anregt. Nenne weder die Lösung noch ihre Buchstaben."
        case 2: rule = "Gib Stufe 2: verrate den Anfangsbuchstaben und die Länge der Lösung oder eine kurze Eselsbrücke. Schreibe die Lösung nicht hin."
        default: rule = "Gib Stufe 3: ein sehr starker Hinweis, zum Beispiel die Lösung als Lückenwort mit einigen Buchstaben und Unterstrichen oder ein Satz, in dem sie fehlt. Schreibe die Lösung NIE vollständig hin."
        }
        let system = persona(ctx, extra: "Du gibst einen Hinweis zu einer Aufgabe. " + rule + " Antworte nur mit dem Hinweis.")
        let messages = [ChatMessage(.system, system), ChatMessage(.user, describe(ctx, includeSolution: true))]
        guard let reply = await run(messages, maxTokens: 140) else { return fallback }
        if Self.leaks(reply, solution: ctx.correct) { return fallback }
        return reply
    }

    private func offlineHint(level: Int, ctx: AskContext) -> String {
        let opener: String
        switch ctx.tone {
        case "ermutigend": opener = "Du schaffst das!"
        case "sachlich": opener = "Hinweis:"
        case "witzig": opener = "Psst, Geheimtipp:"
        default: opener = "Kleiner Stups:"
        }
        let solution = AnswerJudge.alts(ctx.correct).first ?? ctx.correct
        switch level {
        case 1:
            let nudge = ctx.kind == .vocab
                ? "Lies das Wort nochmal in Ruhe. Erinnert es dich an ein Wort, das du schon kennst?"
                : "Überleg, wo du das im Unterricht gehört hast. Welches Stichwort fällt dir als Erstes ein?"
            return "\(opener) \(nudge)"
        case 2:
            return "\(opener) \(Self.lengthHint(solution))"
        default:
            let masked = Self.maskedSolution(solution)
            var text = "\(opener) So sieht die Lösung fast aus: \(masked)"
            if let m = ctx.card.mnemonic, !m.isEmpty, !Self.leaks(m, solution: ctx.correct) { text += "\nEselsbrücke: \(m)" }
            return text
        }
    }

    /// „Sie beginnt mit B und hat 5 Buchstaben.“ bzw. Wortanzahl bei mehreren Wörtern.
    static func lengthHint(_ solution: String) -> String {
        let words = solution.split(whereSeparator: { $0.isWhitespace })
        let letters = solution.filter { $0.isLetter }.count
        guard let first = solution.first(where: { $0.isLetter }) else { return "Die Lösung hat \(solution.count) Zeichen." }
        if words.count > 1 {
            return "Die Lösung besteht aus \(words.count) Wörtern und beginnt mit „\(String(first).uppercased())“."
        }
        return "Die Lösung beginnt mit „\(String(first).uppercased())“ und hat \(letters) Buchstaben."
    }

    /// Lückenwort: erster und letzter Buchstabe und jeder zweite dazwischen bleiben stehen, mindestens eine Lücke bleibt.
    static func maskedSolution(_ solution: String) -> String {
        let chars = Array(solution)
        var letterIndexes: [Int] = []
        for (i, c) in chars.enumerated() where c.isLetter { letterIndexes.append(i) }
        if letterIndexes.count <= 2 {
            // Sehr kurz: nur den ersten Buchstaben zeigen.
            return chars.enumerated().map { (i, c) -> String in
                if !c.isLetter { return String(c) }
                return i == letterIndexes.first ? String(c) : "_"
            }.joined(separator: " ")
        }
        var show = Set<Int>()
        for (n, idx) in letterIndexes.enumerated() where n == 0 || n == letterIndexes.count - 1 || n % 2 == 0 { show.insert(idx) }
        if show.count >= letterIndexes.count, let drop = letterIndexes.dropFirst().first { show.remove(drop) }
        return chars.enumerated().map { (i, c) -> String in
            if !c.isLetter { return String(c) }
            return show.contains(i) ? String(c) : "_"
        }.joined(separator: " ")
    }

    // MARK: „Warum?“

    func explainWhy(ctx: AskContext) async -> String {
        let fallback = offlineWhy(ctx)
        guard engine() != nil else { return fallback }
        let system = persona(ctx, extra: "Erkläre nach einer Antwort kurz, warum die richtige Lösung stimmt, und gib eine Eselsbrücke, wenn sie hilft. Wenn der Nutzer falsch lag, erkläre den Unterschied freundlich. Antworte nur mit der Erklärung.")
        let messages = [ChatMessage(.system, system), ChatMessage(.user, describe(ctx, includeSolution: true))]
        return await run(messages, maxTokens: 260) ?? fallback
    }

    private func offlineWhy(_ ctx: AskContext) -> String {
        var parts: [String] = []
        if ctx.kind == .vocab {
            parts.append("„\(ctx.card.a)“ heißt auf \(ctx.labelB): „\(ctx.card.b)“.")
        } else {
            parts.append("Richtig ist: \(ctx.correct).")
            if let kb = store?.knowledgeAnswer(for: ctx.card.a) { parts.append("\(kb.title): \(kb.text)") }
        }
        if let ex = ctx.card.ex, ex.count >= 1, !ex[0].isEmpty {
            parts.append("Im Satz: „\(ex[0])“" + (ex.count > 1 && !ex[1].isEmpty ? " (\(ex[1]))" : ""))
        }
        if let m = ctx.card.mnemonic, !m.isEmpty { parts.append("Eselsbrücke: \(m)") }
        if parts.count == 1 { parts.append("Sag es dir ein paarmal laut vor, dann bleibt es besser hängen.") }
        return parts.joined(separator: "\n")
    }

    // MARK: Semantische Bewertung

    func grade(ctx: AskContext) async -> AIGrade {
        let answer = (ctx.userAnswer ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let rule = AnswerJudge.judge(ctx.correct, answer)
        if answer.isEmpty { return AIGrade(verdict: .no, feedback: "Keine Antwort.") }
        if rule == .ok { return AIGrade(verdict: .ok, feedback: "") }
        guard engine() != nil else { return AIGrade(verdict: rule, feedback: "") }

        let system = """
        Du bewertest die freie Antwort eines Schülers. Antworte NUR mit JSON: {"verdict":"ok|typo|no","feedback":"ein kurzer deutscher Satz"}.
        ok = bedeutet dasselbe wie die richtige Lösung (Synonym, andere richtige Wortform, gleiche Aussage).
        typo = gemeint ist die Lösung, aber mit Schreibfehler oder falscher Endung.
        no = falsch, unvollständig oder ein anderes Wort.
        Sei fair, aber nicht großzügig: Eine Antwort mit anderer Bedeutung ist no. Verrate bei no die Lösung nicht im Feedback.
        """
        let user = describe(ctx, includeSolution: true) + "Bewerte die Antwort des Nutzers."
        let messages = [ChatMessage(.system, system), ChatMessage(.user, user)]
        guard let reply = await run(messages, maxTokens: 120),
              let obj = CourseJSON.extractJSON(from: reply) as? [String: Any],
              let raw = (obj["verdict"] as? String)?.lowercased() else {
            return AIGrade(verdict: rule, feedback: "")
        }
        let feedback = (obj["feedback"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        var verdict: Verdict = rule
        if raw.hasPrefix("ok") { verdict = .ok } else if raw.hasPrefix("typo") { verdict = .typo } else if raw.hasPrefix("no") { verdict = .no }
        // Absicherung: sehr kurze Antworten zählen nie als richtig, und die Regel-Bewertung „typo“ wird nicht verschlechtert.
        if answer.count < 2 { verdict = .no }
        if rule == .typo && verdict == .no { verdict = .typo }
        let safeFeedback = (verdict == .no && Self.leaks(feedback, solution: ctx.correct)) ? "" : feedback
        return AIGrade(verdict: verdict, feedback: safeFeedback)
    }

    // MARK: Beispielsatz + Eselsbrücke

    func enrich(ctx: AskContext) async -> CardEnrichment? {
        guard engine() != nil else { return nil }
        let isVocab = ctx.kind == .vocab
        let system: String
        if isVocab {
            system = "Du ergänzt eine Vokabelkarte. Antworte NUR mit JSON: {\"ex\":\"kurzer Beispielsatz in der Fremdsprache mit dem Wort\",\"ex_tr\":\"deutsche Übersetzung des Satzes\",\"mnemonic\":\"kurze Eselsbrücke auf Deutsch oder leer\"}. Der Satz hat höchstens 12 Wörter und enthält das Wort aus a."
        } else {
            system = "Du ergänzt eine Lernkarte. Antworte NUR mit JSON: {\"ex\":\"\",\"ex_tr\":\"\",\"mnemonic\":\"kurze, einprägsame Merkhilfe auf Deutsch\"}."
        }
        let user = "Fach: \(ctx.subjectName). Klassenstufe: \(ctx.level).\nKarte: a = \(ctx.card.a); b = \(ctx.card.b)"
        guard let reply = await run([ChatMessage(.system, system), ChatMessage(.user, user)], maxTokens: 260),
              let obj = CourseJSON.extractJSON(from: reply) as? [String: Any] else { return nil }
        let ex = CourseJSON.clean((obj["ex"] as? String) ?? "")
        let tr = CourseJSON.clean((obj["ex_tr"] as? String) ?? "")
        let mn = CourseBuilder.cleanMnemonic((obj["mnemonic"] as? String) ?? "", for: ctx.card)
        let goodExample = isVocab && CourseBuilder.acceptExample(ex, tr, for: ctx.card)
        if !goodExample && mn.isEmpty { return nil }
        return CardEnrichment(example: goodExample ? ex : "", exampleTranslation: goodExample ? tr : "", mnemonic: mn)
    }

    // MARK: Freie Fragen (gestreamt)

    func ask(_ question: String, ctx: AskContext) -> AsyncThrowingStream<String, Error> {
        store?.bump(.msgs, by: 1)
        let q = question.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let e = engine() else { return Self.textStream(offlineAnswer(q, ctx)) }
        let answered = !(ctx.userAnswer ?? "").isEmpty
        var extra = "Der Nutzer fragt dich etwas zu seiner aktuellen Lernaufgabe. Hilf beim Verstehen."
        if !answered { extra += " Der Nutzer hat noch nicht geantwortet: Verrate die richtige Lösung NICHT, gib nur Hinweise." }
        let system = persona(ctx, extra: extra)
        let messages = [ChatMessage(.system, system),
                        ChatMessage(.user, describe(ctx, includeSolution: true) + "\nFrage des Nutzers: \(q)")]
        return e.stream(messages, maxTokens: 500)
    }

    private func offlineAnswer(_ question: String, _ ctx: AskContext) -> String {
        if let kb = store?.knowledgeAnswer(for: question) {
            return "\(kb.title)\n\(kb.text)"
        }
        var s = "Frei antworten kann ich nur mit einer KI. Richte in den Einstellungen unter „KI“ eine ein (Apple Intelligence, ein lokales Modell oder deinen eigenen Schlüssel)."
        if ctx.userAnswer != nil { s += "\n\n" + offlineWhy(ctx) }
        return s
    }

    /// Ein Textstück als Stream (für Offline-Antworten, damit die Oberfläche nur einen Weg kennt).
    static func textStream(_ text: String) -> AsyncThrowingStream<String, Error> {
        return AsyncThrowingStream<String, Error> { continuation in
            continuation.yield(text)
            continuation.finish()
        }
    }

    // MARK: Foto-Fragen

    func askAboutPhoto(_ image: Data, question: String, ctx: AskContext?) -> AsyncThrowingStream<String, Error> {
        store?.bump(.msgs, by: 1)
        let q = question.trimmingCharacters(in: .whitespacesAndNewlines)
        let vision = engines.visionEngine()
        let text = engines.currentEngine() ?? engines.bestAvailableEngine()
        guard vision != nil || text != nil else {
            return Self.textStream("Zu Fotos antworte ich mit einer KI. Richte in den Einstellungen unter „KI“ eine ein. Mit einem Cloud-Modell (Claude, GPT, Gemini) sehe ich das Bild selbst.")
        }
        var system = "Du bist Prof. Fuchs, ein freundlicher Lernhelfer in einer Schul-App. Du schreibst Deutsch, kurz und ohne Markdown. Beantworte die Frage zum Foto (Heftseite, Tafel, Aufgabe)."
        if let c = ctx {
            system += " Der Nutzer lernt gerade \(c.subjectName)"
            if !c.level.isEmpty { system += " (\(c.level))" }
            system += "."
            if c.userAnswer == nil { system += " Verrate keine Lösung einer offenen Aufgabe, gib nur Hinweise." }
        }
        let prompt = q.isEmpty ? "Was steht auf dem Foto und was soll ich dazu wissen?" : q
        // Kopie als `let`: der Task darf keine veränderliche lokale Variable erfassen.
        let systemText = system

        return AsyncThrowingStream<String, Error> { continuation in
            let task = Task { @MainActor in
                do {
                    var messages: [ChatMessage]
                    var engine: LLMEngine
                    if let v = vision {
                        engine = v
                        let jpeg = PhotoPrep.jpeg(image, maxSide: 1800, quality: 0.8) ?? image
                        messages = [ChatMessage(.system, systemText), ChatMessage(.user, prompt, images: [jpeg])]
                    } else if let t = text {
                        // Ohne Bildverständnis: Texterkennung liest das Foto, die Text-KI antwortet darauf.
                        engine = t
                        let result = await OCRReader.read(photo: image)
                        let recognized = result.map { OCRLayout.structuredText($0.layout) } ?? ""
                        if PairParser.trimmed(recognized).isEmpty {
                            continuation.yield("Ich konnte auf dem Foto keinen Text erkennen. Ohne Cloud-Modell mit Bildverständnis sehe ich nur Schrift, keine Bilder. Versuche ein schärferes Foto von der Schrift.")
                            continuation.finish()
                            return
                        }
                        let note = "Hinweis: Du siehst das Bild nicht, nur den Text, den die Texterkennung gelesen hat (kann Fehler enthalten)."
                        messages = [ChatMessage(.system, systemText + " " + note),
                                    ChatMessage(.user, "Text vom Foto:\n---\n\(String(recognized.prefix(4000)))\n---\n\(prompt)")]
                    } else {
                        continuation.finish()
                        return
                    }
                    for try await piece in engine.stream(messages, maxTokens: 600) {
                        continuation.yield(piece)
                    }
                    continuation.finish()
                } catch is CancellationError {
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    // MARK: Lesetext der Waldpost

    func readingPassage(course: Course, level: String) async throws -> ReadingPassage {
        let sb = content.subject(id: course.subj)
        let lang = (sb.tts ?? "de-DE")
        let isGerman = lang.hasPrefix("de")
        let words = course.units.flatMap { $0.cards }.shuffled().prefix(8).map { "\($0.a) = \($0.b)" }

        if engine() != nil {
            let system = """
            Du bist Bär Waldpost und schreibst für eine Lern-App kurze Lesetexte mit Verständnisfragen. Antworte NUR mit JSON ohne Markdown:
            {"title":"Titel","text":"Lesetext","questions":[{"q":"Frage","options":["A","B","C","D"],"correct":0,"explanation":"kurze Erklärung auf Deutsch"}]}
            Regeln: Der Text ist 60 bis 100 Wörter lang, leicht verständlich, passend zur Klassenstufe und enthält einige der vorgegebenen Wörter. Es gibt genau 3 Fragen mit je 4 Antworten; "correct" ist der Index (0 bis 3) der richtigen Antwort. Die Antworten stehen nicht in derselben Reihenfolge wie im Text. Fragen und Erklärungen sind auf Deutsch.
            """
            let langName = isGerman ? "Deutsch" : sb.name
            let user = "Fach: \(course.title) (\(sb.name)). Textsprache: \(langName). Klassenstufe: \(level.isEmpty ? "beliebig" : level).\nWörter aus dem Kurs: \(words.joined(separator: "; "))"
            if let reply = await run([ChatMessage(.system, system), ChatMessage(.user, user)], maxTokens: 1100),
               let passage = Self.parsePassage(reply, language: lang) {
                return passage
            }
        }
        if let offline = offlinePassage(course: course, language: lang) { return offline }
        throw EngineError.notAvailable("Für einen Lesetext brauche ich eine KI oder Karten mit Beispielsätzen. Richte in den Einstellungen eine KI ein.")
    }

    /// Liest die KI-Antwort; Fragen mit unbrauchbaren Antworten fliegen raus. nil, wenn nichts übrig bleibt.
    static func parsePassage(_ reply: String, language: String) -> ReadingPassage? {
        guard let obj = CourseJSON.extractJSON(from: reply) as? [String: Any] else { return nil }
        let title = CourseJSON.clean((obj["title"] as? String) ?? "Waldpost")
        let text = ((obj["text"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if text.count < 40 { return nil }
        var questions: [ReadingQuestion] = []
        for item in (obj["questions"] as? [Any]) ?? [] {
            guard let d = item as? [String: Any], let q = d["q"] as? String ?? d["question"] as? String else { continue }
            let options = ((d["options"] as? [Any]) ?? []).compactMap { ($0 as? String).map { CourseJSON.clean($0) } }.filter { !$0.isEmpty }
            var idx = -1
            if let n = d["correct"] as? Int { idx = n } else if let n = d["correct"] as? Double { idx = Int(n) }
            else if let s = d["correct"] as? String, let n = Int(s) { idx = n }
            if options.count < 2 || idx < 0 || idx >= options.count { continue }
            questions.append(ReadingQuestion(q: CourseJSON.clean(q), options: options, correctIndex: idx,
                                             explanation: CourseJSON.clean((d["explanation"] as? String) ?? "")))
        }
        if questions.isEmpty { return nil }
        return ReadingPassage(title: title.isEmpty ? "Waldpost" : title, text: text, language: language, questions: Array(questions.prefix(3)))
    }

    /// Ohne KI: Beispielsätze des Kurses als kurzer Text, Fragen nach Wortbedeutungen.
    private func offlinePassage(course: Course, language: String) -> ReadingPassage? {
        let cards = course.units.flatMap { $0.cards }
        let withEx = cards.filter { ($0.ex?.first ?? "").count > 8 }
        if withEx.count < 3 { return nil }
        let chosen = Array(withEx.shuffled().prefix(5))
        let text = chosen.compactMap { $0.ex?.first }.joined(separator: " ")
        var questions: [ReadingQuestion] = []
        for c in chosen.prefix(3) {
            var options = [c.b]
            for other in cards.shuffled() where other.id != c.id && AnswerJudge.norm(other.b) != AnswerJudge.norm(c.b) {
                if options.count >= 4 { break }
                if !options.contains(other.b) { options.append(other.b) }
            }
            if options.count < 2 { continue }
            options.shuffle()
            let idx = options.firstIndex(of: c.b) ?? 0
            questions.append(ReadingQuestion(q: "Was bedeutet „\(c.a)“ in diesem Text?", options: options, correctIndex: idx,
                                             explanation: "„\(c.a)“ heißt „\(c.b)“."))
        }
        if questions.isEmpty { return nil }
        return ReadingPassage(title: "Waldpost: \(course.title)", text: text, language: language, questions: questions)
    }

    // MARK: Fehlermuster

    func analyseWeakness(cards: [EnrichedCard]) async -> WeaknessReport? {
        if cards.isEmpty { return nil }
        let focus = Array(cards.prefix(6)).map { $0.card.id }
        let offline = offlineWeakness(cards, focus: focus)
        guard engine() != nil else { return offline }
        let list = cards.prefix(20).map { "\($0.card.a) = \($0.card.b)" }.joined(separator: "\n")
        let system = "Du analysierst, welche Vokabeln oder Begriffe ein Schüler oft falsch hat. Antworte NUR mit JSON: {\"summary\":\"ein bis zwei Sätze: welches Muster siehst du?\",\"tips\":[\"Tipp 1\",\"Tipp 2\",\"Tipp 3\"]}. Deutsch, freundlich, konkret, ohne Markdown."
        let user = "Fach: \(cards[0].subjectName). Diese Karten hakt der Schüler:\n\(list)"
        guard let reply = await run([ChatMessage(.system, system), ChatMessage(.user, user)], maxTokens: 420),
              let obj = CourseJSON.extractJSON(from: reply) as? [String: Any],
              let summary = (obj["summary"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !summary.isEmpty else { return offline }
        let tips = ((obj["tips"] as? [Any]) ?? []).compactMap { ($0 as? String).map { CourseJSON.clean($0) } }.filter { !$0.isEmpty }
        return WeaknessReport(summary: summary, tips: Array(tips.prefix(4)).isEmpty ? offline.tips : Array(tips.prefix(4)), focusCardIDs: focus)
    }

    private func offlineWeakness(_ cards: [EnrichedCard], focus: [String]) -> WeaknessReport {
        var byUnit: [String: Int] = [:]
        for c in cards { byUnit[c.unitID, default: 0] += 1 }
        var parts: [String] = []
        if let top = byUnit.max(by: { $0.value < $1.value }), byUnit.count > 1, let course = store?.findUnit(top.key) {
            parts.append("Die meisten Fehler kommen aus „\(course.unit.title)“ (\(top.value) von \(cards.count)).")
        }
        let vocab = cards.filter { $0.kind == .vocab }
        let verbs = vocab.filter { $0.card.a.lowercased().hasPrefix("to ") }.count
        if !vocab.isEmpty && Double(verbs) >= 0.4 * Double(vocab.count) && verbs >= 2 { parts.append("Besonders Verben (to …) machen dir Mühe.") }
        let accents = vocab.filter { c in c.card.a.contains(where: { "àâçéèêëîïôùûüœáíñóúäöß".contains($0) }) }.count
        if accents >= 2 && Double(accents) >= 0.4 * Double(vocab.count) { parts.append("Sonderzeichen und Akzente sind eine Stolperstelle.") }
        let long = cards.filter { $0.card.a.count > 12 }.count
        if long >= 3 && Double(long) >= 0.5 * Double(cards.count) { parts.append("Lange Wörter und Wendungen hakten öfter.") }
        if parts.isEmpty { parts.append("\(cards.count) \(cards.count == 1 ? "Karte hakt" : "Karten haken") noch. Zeit für eine kurze Übung.") }
        let tips = [
            "Übe die schwersten Karten in kurzen Runden, lieber täglich 5 Minuten als einmal lang.",
            "Sprich die Wörter laut und schreibe sie einmal von Hand auf.",
            "Bilde zu jedem Wort einen eigenen kurzen Satz."
        ]
        return WeaknessReport(summary: parts.joined(separator: " "), tips: tips, focusCardIDs: focus)
    }

    // MARK: Aussprache

    /// Bewertet ein gesprochenes Transkript gegen die Lösung (0 bis 1) und gibt eine kurze Rückmeldung.
    func gradeSpoken(transcript: String, ctx: AskContext) -> (score: Double, feedback: String) {
        let target = ctx.correct.isEmpty ? ctx.card.a : ctx.correct
        let heard = transcript.trimmingCharacters(in: .whitespacesAndNewlines)
        if heard.isEmpty { return (0, "Ich habe nichts gehört. Tippe aufs Mikrofon und sprich deutlich.") }
        let score = AnswerJudge.spokenScore(target: target, transcript: heard)
        switch AnswerJudge.spokenVerdict(score: score) {
        case .ok:
            return (score, "Klingt gut! Verstanden habe ich: „\(heard)“.")
        case .typo:
            let missed = Self.missedWords(target: target, heard: heard)
            let tail = missed.isEmpty ? "" : " Achte auf: \(missed.joined(separator: ", "))."
            return (score, "Fast! Ich habe „\(heard)“ verstanden.\(tail)")
        case .no:
            return (score, "Noch nicht ganz. Ich habe „\(heard)“ verstanden, gesucht war „\(target)“. Hör dir das Wort nochmal an und sprich es nach.")
        }
    }

    /// Wörter der Lösung, die im Transkript fehlen.
    static func missedWords(target: String, heard: String) -> [String] {
        let h = Set(AnswerJudge.fold(AnswerJudge.norm(heard)).split(separator: " ").map(String.init))
        var out: [String] = []
        for w in AnswerJudge.norm(AnswerJudge.alts(target).first ?? target).split(separator: " ").map(String.init) {
            if !h.contains(AnswerJudge.fold(w)) && w.count >= 2 { out.append(w) }
        }
        return out
    }
}
