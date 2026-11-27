import Foundation

// ============================================================================
// Qualitätsprüfung eines Kurses (ohne KI): Doppelte, fehlende Übersetzung, verdächtige Erkennungsfehler,
// zu lange Karten, unsichere Texterkennung. Jede Meldung hat einen deutschen Satz und, wenn möglich, einen Vorschlag.
// ============================================================================

enum CourseReview {

    static let maxIssues = 80

    /// Alle Hinweise zu einem Kurs. `uncertainWords`: Wörter, die die Texterkennung nur unsicher gelesen hat (kleingeschrieben).
    static func issues(in course: Course, uncertainWords: Set<String> = []) -> [DraftIssue] {
        var out: [DraftIssue] = []
        var firstSeen: [String: (cardID: String, unit: String, b: String)] = [:]
        var uncertainCount = 0
        let isVocab = course.kind == .vocab

        for unit in course.units {
            for card in unit.cards {
                let a = card.a
                let b = card.b
                let key = dedupeKey(a)

                // Doppelte
                if !key.isEmpty {
                    if let first = firstSeen[key] {
                        if AnswerJudge.norm(first.b) == AnswerJudge.norm(b) {
                            out.append(DraftIssue(kind: .duplicate, cardID: card.id,
                                                  message: "„\(a)“ steht schon in „\(first.unit)“. Diese Karte ist doppelt.", suggestion: nil))
                        } else {
                            out.append(DraftIssue(kind: .duplicate, cardID: card.id,
                                                  message: "„\(a)“ gibt es schon mit anderer Übersetzung („\(first.b)“ und „\(b)“). Vielleicht zusammenführen?", suggestion: nil))
                        }
                    } else {
                        firstSeen[key] = (card.id, unit.title, b)
                    }
                }

                // Fehlende Übersetzung / Erklärung
                if PairParser.trimmed(b).isEmpty {
                    out.append(DraftIssue(kind: .missingTranslation, cardID: card.id,
                                          message: isVocab ? "Zu „\(a)“ fehlt die Übersetzung." : "Zu „\(a)“ fehlt die Erklärung.", suggestion: nil))
                }

                // Verdächtige Zeichen (Erkennungsfehler)
                if let (message, fixed) = suspicion(of: card, vocab: isVocab) {
                    out.append(DraftIssue(kind: .suspicious, cardID: card.id, message: message, suggestion: fixed))
                }

                // Zu lang
                if let message = lengthProblem(a: a, b: b, vocab: isVocab) {
                    out.append(DraftIssue(kind: .tooLong, cardID: card.id, message: message, suggestion: nil))
                }

                // Unsichere Texterkennung
                if !uncertainWords.isEmpty && uncertainCount < 30 && containsUncertain(a + " " + b, uncertainWords) {
                    uncertainCount += 1
                    out.append(DraftIssue(kind: .uncertainOCR, cardID: card.id,
                                          message: "Die Texterkennung war bei „\(a)“ unsicher (Handschrift oder schlechtes Foto). Stimmt die Schreibweise?", suggestion: nil))
                }
            }
        }
        if out.count > maxIssues { return Array(out.prefix(maxIssues)) }
        return out
    }

    // MARK: Einzelprüfungen

    /// Schlüssel zum Erkennen von Doppelten: ohne Artikel, Akzente, Groß-/Kleinschreibung.
    static func dedupeKey(_ a: String) -> String {
        return AnswerJudge.fold(AnswerJudge.stripArt(AnswerJudge.norm(a)))
    }

    private static let weirdChars = CharacterSet(charactersIn: "|_{}<>~^¬¦\\@#")
    private static let formulaToken = try? NSRegularExpression(pattern: "^([A-Z][a-z]?\\d*[+\\-]?)+$|^\\d+(st|nd|rd|th|er|e|ème)$|^\\d+[a-zA-Z]{1,3}$", options: [])

    /// Meldung und (wenn sinnvoll) bereinigte Karte, falls der Text nach Erkennungsfehler aussieht.
    static func suspicion(of card: Card, vocab: Bool) -> (String, Card?)? {
        var reasons: [String] = []
        var fixedA = card.a
        var fixedB = card.b

        for (label, text) in [("Begriff", card.a), ("Übersetzung", card.b)] {
            if text.isEmpty { continue }
            if vocab {
                if text.rangeOfCharacter(from: weirdChars) != nil {
                    reasons.append("Sonderzeichen im \(label == "Begriff" ? "Begriff" : "Text")")
                }
                if hasDigitInsideWord(text) { reasons.append("Ziffer mitten in einem Wort") }
            }
            if hasUnbalancedBrackets(text) { reasons.append("Klammer nicht geschlossen") }
            if text.hasSuffix("-") && text.count > 3 { reasons.append("Wort endet mit Bindestrich (abgeschnitten?)") }
            if hasLongRepeat(text) { reasons.append("Wiederholte Zeichen") }
            if !text.contains(where: { $0.isLetter || $0.isNumber }) { reasons.append("Enthält keine Buchstaben") }
        }
        if reasons.isEmpty { return nil }
        if vocab {
            fixedA = repair(fixedA)
            fixedB = repair(fixedB)
        }
        var suggestion: Card? = nil
        if fixedA != card.a || fixedB != card.b {
            var c = card
            c.a = fixedA
            c.b = fixedB
            suggestion = c
        }
        var seen = Set<String>()
        let unique = reasons.filter { seen.insert($0).inserted }
        return ("„\(card.a)“ sieht nach einem Erkennungsfehler aus: \(unique.joined(separator: ", ")).", suggestion)
    }

    /// Buchstabe-Ziffer-Buchstabe oder Ziffer am Wortende in einem sonst aus Buchstaben bestehenden Wort („b00k“, „he11o“, „cat5“).
    static func hasDigitInsideWord(_ text: String) -> Bool {
        for token in text.split(whereSeparator: { $0.isWhitespace || $0 == "/" || $0 == ";" || $0 == "," }) {
            if isMixedLetterDigit(String(token)) { return true }
        }
        return false
    }

    private static func isMixedLetterDigit(_ token: String) -> Bool {
        let t = token.trimmingCharacters(in: .punctuationCharacters)
        let letters = t.filter { $0.isLetter }.count
        let digits = t.filter { $0.isNumber }.count
        if letters < 2 || digits == 0 { return false }
        // Formeln (H2O, CO2), Ordnungszahlen (1st) und Maße (5km) sind in Ordnung.
        if let re = formulaToken {
            let ns = t as NSString
            if re.firstMatch(in: t, options: [], range: NSRange(location: 0, length: ns.length)) != nil { return false }
        }
        return letters >= digits
    }

    static func hasUnbalancedBrackets(_ text: String) -> Bool {
        let pairs: [(Character, Character)] = [("(", ")"), ("[", "]")]
        for (open, close) in pairs {
            let o = text.filter { $0 == open }.count
            let c = text.filter { $0 == close }.count
            if o != c { return true }
        }
        return false
    }

    private static func hasLongRepeat(_ text: String) -> Bool {
        var last: Character? = nil
        var run = 0
        for ch in text {
            if ch == last { run += 1 } else { run = 1; last = ch }
            if run >= 4 && (ch.isLetter || ch == "-" || ch == "." || ch == "_") { return true }
        }
        return false
    }

    /// Typische Verwechslungen in Wörtern: 0→o, 1→l, 5→s, 3→e, 4→a; Sonderzeichen weg. Nur in Wörtern, die überwiegend aus Buchstaben bestehen.
    static func repair(_ text: String) -> String {
        var cleaned = String(text.unicodeScalars.filter { !weirdChars.contains($0) })
        var parts: [String] = []
        for token in cleaned.components(separatedBy: " ") {
            if isMixedLetterDigit(token) {
                var fixed = ""
                for ch in token {
                    switch ch {
                    case "0": fixed.append("o")
                    case "1": fixed.append("l")
                    case "5": fixed.append("s")
                    case "3": fixed.append("e")
                    case "4": fixed.append("a")
                    default: fixed.append(ch)
                    }
                }
                parts.append(fixed)
            } else {
                parts.append(token)
            }
        }
        cleaned = parts.joined(separator: " ")
        // Bindestrich am Ende (abgeschnittenes Wort) bleibt: das muss der Mensch entscheiden.
        return cleaned.trimmingCharacters(in: .whitespaces)
    }

    static func lengthProblem(a: String, b: String, vocab: Bool) -> String? {
        if vocab {
            if a.count > 50 { return "Der Begriff ist sehr lang (\(a.count) Zeichen). Kürzer lernt sich leichter." }
            if b.count > 80 { return "Die Übersetzung ist sehr lang (\(b.count) Zeichen). Kürzer lernt sich leichter." }
        } else {
            if a.count > 120 { return "Die Frage ist sehr lang (\(a.count) Zeichen). Teile sie in zwei Karten." }
            if b.count > 280 { return "Die Antwort ist sehr lang (\(b.count) Zeichen). Teile sie in mehrere Karten." }
        }
        return nil
    }

    private static func containsUncertain(_ text: String, _ words: Set<String>) -> Bool {
        for token in text.split(whereSeparator: { $0.isWhitespace }) {
            let w = String(token).lowercased().trimmingCharacters(in: .punctuationCharacters)
            if w.count >= 3 && words.contains(w) { return true }
        }
        return false
    }
}
