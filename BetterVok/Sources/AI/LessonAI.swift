import Foundation

/// Macht aus Thema/Text Vokabeln und kurze Tutor-Antworten. Funktioniert mit jeder `LLMEngine`.
struct LessonAI: LessonAIProviding {
    init() {}

    // MARK: makeVocab

    func makeVocab(topic: String, subject: String, level: String, count: Int, engine: LLMEngine) async throws -> [VocabItem] {
        let wanted = max(1, min(count, 60))
        let system = "Du bist ein präziser Vokabel-Generator für eine Lern-App. Du antwortest ausschließlich mit einem JSON-Array, ohne Erklärung und ohne Markdown."
        let user = """
        Erstelle genau \(wanted) Vokabelpaare.
        Fach/Sprache: \(subject)
        Thema: \(topic)
        Niveau: \(level)

        Regeln:
        - "term" ist der Begriff (bei Sprachen das Wort in der Fremdsprache, sonst der Fachbegriff).
        - "translation" ist die deutsche Übersetzung bzw. bei Sachfächern eine kurze Erklärung (höchstens 10 Wörter).
        - Keine Dubletten, keine Beispielsätze.

        Antworte NUR mit einem JSON-Array in genau diesem Format:
        [{"term":"…","translation":"…"}]
        """
        let tokenBudget = max(400, wanted * 50)

        var lastReply = ""
        for attempt in 0..<2 {
            var prompt = user
            if attempt > 0 {
                prompt += "\n\nAntworte ausschließlich mit gültigem JSON."
            }
            let messages = [ChatMessage(.system, system), ChatMessage(.user, prompt)]
            let reply = try await engine.generate(messages, maxTokens: tokenBudget)
            let items = LessonAI.extractVocab(from: reply)
            if !items.isEmpty {
                return Array(items.prefix(wanted))
            }
            lastReply = reply
        }
        let preview = String(lastReply.prefix(120))
        throw EngineError.badResponse("Die KI hat keine lesbaren Vokabeln geliefert. (\(preview))")
    }

    // MARK: explain

    func explain(_ question: String, context: String, engine: LLMEngine) async throws -> String {
        let system = "Du bist ein freundlicher, präziser Tutor in einer Lern-App. Antworte kurz (höchstens 5 Sätze), klar und auf Deutsch. Wenn du etwas nicht sicher weißt, sag es offen."
        var user = ""
        let trimmedContext = context.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmedContext.isEmpty {
            user += "Kontext:\n\(trimmedContext)\n\n"
        }
        user += "Frage: \(question)"
        let messages = [ChatMessage(.system, system), ChatMessage(.user, user)]
        let reply = try await engine.generate(messages, maxTokens: 500)
        return reply.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    // MARK: parseVocab

    func parseVocab(fromText text: String, engine: LLMEngine?) async -> [VocabItem] {
        let ruleBased = LessonAI.ruleBasedPairs(from: text)
        guard ruleBased.count < 3, let engine = engine else { return ruleBased }

        let clipped = String(text.prefix(4000))
        let system = "Du liest Vokabellisten aus Text, der per Texterkennung entstanden ist und Fehler enthalten kann. Du antwortest ausschließlich mit einem JSON-Array, ohne Erklärung und ohne Markdown."
        let user = """
        Hier ist der erkannte Text einer Vokabelliste:

        \(clipped)

        Extrahiere alle Vokabelpaare. Korrigiere offensichtliche Erkennungsfehler. Lass Überschriften und Seitenzahlen weg.
        Antworte NUR mit einem JSON-Array in genau diesem Format:
        [{"term":"…","translation":"…"}]
        """
        do {
            let messages = [ChatMessage(.system, system), ChatMessage(.user, user)]
            let reply = try await engine.generate(messages, maxTokens: 1500)
            let fromAI = LessonAI.extractVocab(from: reply)
            return fromAI.count > ruleBased.count ? fromAI : ruleBased
        } catch {
            return ruleBased
        }
    }

    // MARK: Regelbasiertes Lesen

    /// Trennzeichen in Prioritätsreihenfolge. Das erste, das in der Zeile vorkommt, gewinnt.
    private static let separators = ["\t", " - ", " – ", " — ", " | ", " = ", ":", "="]

    static func ruleBasedPairs(from text: String) -> [VocabItem] {
        var items: [VocabItem] = []
        var seen = Set<String>()
        let bulletPattern = "^\\s*(?:\\d{1,3}[\\.\\)]\\s*|[-•*·▪●–—]\\s+)"

        let lines = text.components(separatedBy: CharacterSet.newlines)
        for rawLine in lines {
            var line = rawLine.replacingOccurrences(of: bulletPattern, with: "", options: .regularExpression)
            line = line.trimmingCharacters(in: .whitespacesAndNewlines)
            if line.isEmpty || line.count > 160 { continue }

            guard let (left, right) = splitLine(line) else { continue }
            let term = left.trimmingCharacters(in: .whitespacesAndNewlines)
            let translation = right.trimmingCharacters(in: .whitespacesAndNewlines)
            if term.isEmpty || translation.isEmpty { continue }
            if term.count > 60 || translation.count > 120 { continue }
            if term.lowercased() == translation.lowercased() { continue }

            let key = term.lowercased()
            if seen.contains(key) { continue }
            seen.insert(key)
            items.append(VocabItem(term: term, translation: translation))
        }
        return items
    }

    private static func splitLine(_ line: String) -> (String, String)? {
        for separator in separators {
            if separator == "\t" {
                if line.contains("\t") {
                    let columns = line
                        .components(separatedBy: "\t")
                        .map { $0.trimmingCharacters(in: .whitespaces) }
                        .filter { !$0.isEmpty }
                    if columns.count >= 2 { return (columns[0], columns[1]) }
                }
                continue
            }
            if let range = line.range(of: separator) {
                let left = String(line[..<range.lowerBound])
                let right = String(line[range.upperBound...])
                return (left, right)
            }
        }
        return nil
    }

    // MARK: JSON-robustes Lesen

    /// Liest Vokabeln aus einer KI-Antwort. Entfernt Codeblock-Zäune, nimmt das erste '[' bis zum
    /// letzten ']' und fällt bei kaputtem/abgeschnittenem JSON auf das Einzel-Objekt-Lesen zurück.
    /// Entfernt leere Einträge und Dubletten (nach `term`, Groß/Klein egal).
    static func extractVocab(from raw: String) -> [VocabItem] {
        let cleaned = raw
            .replacingOccurrences(of: "```json", with: "")
            .replacingOccurrences(of: "```JSON", with: "")
            .replacingOccurrences(of: "```", with: "")

        var objects: [[String: Any]] = []

        if let first = cleaned.firstIndex(of: "["),
           let last = cleaned.lastIndex(of: "]"),
           first < last {
            let slice = String(cleaned[first...last])
            if let data = slice.data(using: .utf8),
               let parsed = try? JSONSerialization.jsonObject(with: data) as? [Any] {
                for element in parsed {
                    if let dictionary = element as? [String: Any] { objects.append(dictionary) }
                }
            }
        }
        if objects.isEmpty {
            objects = singleObjects(in: cleaned)
        }

        var items: [VocabItem] = []
        var seen = Set<String>()
        for object in objects {
            let term = (object["term"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let translation = (object["translation"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if term.isEmpty || translation.isEmpty { continue }
            let key = term.lowercased()
            if seen.contains(key) { continue }
            seen.insert(key)
            items.append(VocabItem(term: term, translation: translation))
        }
        return items
    }

    /// Findet jedes flache `{ ... }` im Text und parst es einzeln (rettet abgeschnittene Antworten).
    private static func singleObjects(in text: String) -> [[String: Any]] {
        var results: [[String: Any]] = []
        var start: String.Index? = nil
        var index = text.startIndex
        while index < text.endIndex {
            let character = text[index]
            if character == "{" {
                start = index
            } else if character == "}", let begin = start {
                let piece = String(text[begin...index])
                if let data = piece.data(using: .utf8),
                   let parsed = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                    results.append(parsed)
                }
                start = nil
            }
            index = text.index(after: index)
        }
        return results
    }
}
