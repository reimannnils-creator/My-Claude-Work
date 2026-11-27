import Foundation

// ============================================================================
// Regeln des Sprachmodus ohne KI (Port von piksReply, enAnswer, EN_FIX, DE_WORDS aus hub.js/data.js).
// Reine Funktionen: gut testbar, kein Zustand. Die Muster stehen als Raw-Strings da, damit sie 1:1 wie im Prototyp lesbar sind.
// ============================================================================

enum VoiceMode: String, Equatable {
    case free, quiz, english
}

enum VoiceIntent: Equatable {
    case stop              // „Stopp“, „Ende“ …
    case quiz              // abfragen / nächste Aufgabe
    case englishStart      // Englisch plaudern
    case englishAnswer     // Antwort im Englisch-Gespräch
    case plan              // Tagesplan
    case other             // Wissen, Wörterbuch, Hilfe, Gruß, Dank oder freie Frage
}

enum VoiceRules {

    // MARK: Muster (kleingeschriebener Nutzertext)

    static let stopPattern = #"^(stopp|stop|ende|aufh[öo]ren|abbrechen)\b"#
    /// Im offenen Aufgabenfenster (vmSend): kürzere Liste ohne „aufhören“.
    static let stopInTaskPattern = #"^(stopp|stop|ende|abbrechen)\b"#
    static let yesPattern = #"^(ja|jo|klar|gern|weiter|n[äa]chste|noch eine|mehr)\b"#
    static let quizPattern = #"(frag mich|abfrag|quiz|teste mich|test mich|n[äa]chste (frage|aufgabe)|aufgabe)"#
    static let englishPattern = #"(englisch.*(plaud|gespr|sprech|unterhal)|talk english|plaudern|freies gespr)"#
    static let planPattern = #"(plan|heute|was soll ich|vorschlag|empfiehl)"#
    static let lookupPattern = #"(?:was hei(?:ß|ss)t|übersetze?|was bedeutet)\s+(.+?)\s*\??$"#
    static let explainPattern = #"(erkl|was ist|was sind|wie funktioniert)"#
    static let helpPattern = #"(hilfe|was kannst du|help)"#
    static let greetingPattern = #"^(hi|hallo|moin|hey|servus|guten (morgen|tag|abend))"#
    static let thanksPattern = #"(danke|thx|merci)"#
    /// Prototyp DE_WORDS (mit i-Flag).
    static let germanWordsPattern = #"\b(ich|und|nicht|habe|bin|ist|das|der|die|mit|aber|weil|auch|heute)\b"#
    static let englishFunctionPattern = #"\b(the|and|is|are|my|you|it)\b"#

    private static let stopRx = rx(stopPattern)
    private static let stopInTaskRx = rx(stopInTaskPattern)
    private static let yesRx = rx(yesPattern)
    private static let quizRx = rx(quizPattern)
    private static let englishRx = rx(englishPattern)
    private static let planRx = rx(planPattern)
    private static let lookupRx = rx(lookupPattern)
    private static let explainRx = rx(explainPattern)
    private static let helpRx = rx(helpPattern)
    private static let greetingRx = rx(greetingPattern)
    private static let thanksRx = rx(thanksPattern)
    private static let germanWordsRx = rx(germanWordsPattern, [.caseInsensitive])
    private static let englishFunctionRx = rx(englishFunctionPattern, [.caseInsensitive])

    private static func rx(_ pattern: String, _ options: NSRegularExpression.Options = []) -> NSRegularExpression? {
        return try? NSRegularExpression(pattern: pattern, options: options)
    }

    private static func first(_ r: NSRegularExpression?, in text: String) -> NSTextCheckingResult? {
        guard let r = r else { return nil }
        return r.firstMatch(in: text, options: [], range: NSRange(text.startIndex..., in: text))
    }

    private static func hit(_ r: NSRegularExpression?, _ text: String) -> Bool {
        return first(r, in: text) != nil
    }

    private static func group(_ m: NSTextCheckingResult, _ i: Int, in text: String) -> String? {
        guard i < m.numberOfRanges, m.range(at: i).location != NSNotFound, let range = Range(m.range(at: i), in: text) else { return nil }
        return String(text[range])
    }

    /// Prototyp: raw.toLowerCase().trim()
    static func lower(_ raw: String) -> String {
        return raw.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
    }

    // MARK: Absicht (Reihenfolge wie piksReply)

    static func intent(for raw: String, mode: VoiceMode) -> VoiceIntent {
        let t = lower(raw)
        if hit(stopRx, t) { return .stop }
        if mode == .quiz && hit(yesRx, t) { return .quiz }
        if mode == .english { return .englishAnswer }
        if hit(quizRx, t) { return .quiz }
        if hit(englishRx, t) { return .englishStart }
        if hit(planRx, t) { return .plan }
        return .other
    }

    /// „Stopp“ während einer offenen Aufgabe (vmSend).
    static func isStopInTask(_ raw: String) -> Bool {
        return hit(stopInTaskRx, raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased())
    }

    /// „was heißt …“, „übersetze …“, „was bedeutet …“: liefert das gesuchte Wort (kleingeschrieben wie im Prototyp).
    static func lookupWord(in raw: String) -> String? {
        let t = lower(raw)
        guard let m = first(lookupRx, in: t) else { return nil }
        return group(m, 1, in: t)
    }

    static func isExplain(_ raw: String) -> Bool { return hit(explainRx, lower(raw)) }
    static func isHelp(_ raw: String) -> Bool { return hit(helpRx, lower(raw)) }
    static func isGreeting(_ raw: String) -> Bool { return hit(greetingRx, lower(raw)) }
    static func isThanks(_ raw: String) -> Bool { return hit(thanksRx, lower(raw)) }

    // MARK: Englisch-Gespräch (Prototyp: enAnswer)

    /// Deutsche Wörter ohne englische Funktionswörter: Der Satz ist vermutlich nicht englisch.
    static func looksGerman(_ raw: String) -> Bool {
        return hit(germanWordsRx, raw) && !hit(englishFunctionRx, raw)
    }

    static func wordCount(_ raw: String) -> Int {
        return raw.trimmingCharacters(in: .whitespacesAndNewlines).split(whereSeparator: { $0.isWhitespace }).count
    }

    static let notEnglishReply = "Nice try! Versuch den Satz auf Englisch, fang einfach mit “I …” an."
    static let tooShortReply = "Try a longer sentence, please. Start with “I …”"

    private struct EnFix {
        var regex: NSRegularExpression?
        var tip: (NSTextCheckingResult, String) -> String
    }

    private static func fixed(_ s: String) -> (NSTextCheckingResult, String) -> String { return { _, _ in s } }

    private static let enFixes: [EnFix] = [
        EnFix(regex: rx(#"(^|[\s,.!?])i(?=[\s,.!?']|$)"#),
              tip: fixed("Das englische „I“ schreibst du immer groß.")),
        EnFix(regex: rx(#"\b(he|she|it) (have|go|do|like|play|want|eat|live|watch|read)\b"#, [.caseInsensitive]),
              tip: { m, text in
                let who = (group(m, 1, in: text) ?? "").lowercased()
                let v = (group(m, 2, in: text) ?? "").lowercased()
                let s: String
                if v == "have" { s = "has" } else if v == "go" { s = "goes" } else if v == "do" { s = "does" } else { s = v + "s" }
                return "Bei he/she/it braucht das Verb ein -s: “\(who) \(s)”."
              }),
        EnFix(regex: rx(#"\b(i am|he is|she is|we are|they are|you are) (go|play|eat|do|watch|read|learn|study|work)\b"#, [.caseInsensitive]),
              tip: { m, text in
                let pre = (group(m, 1, in: text) ?? "").lowercased()
                var verb = (group(m, 2, in: text) ?? "").lowercased()
                if verb.hasSuffix("e") { verb.removeLast() }
                return "Nach „\(pre)“ brauchst du die -ing-Form: “\(pre) \(verb)ing”."
              }),
        EnFix(regex: rx(#"\b(goed|buyed|seed|eated|runned)\b"#, [.caseInsensitive]),
              tip: fixed("Unregelmäßiges Verb: go → went, buy → bought, see → saw, eat → ate, run → ran.")),
        EnFix(regex: rx(#"\b(dont|doesnt|cant|isnt|wont|im|ive)\b"#, [.caseInsensitive]),
              tip: fixed("Beim Zusammenziehen fehlt der Apostroph: don’t, doesn’t, can’t, I’m, I’ve.")),
        EnFix(regex: rx(#"\b(more good|more bad|gooder)\b"#, [.caseInsensitive]),
              tip: fixed("Steigerung: good → better, bad → worse.")),
        EnFix(regex: rx(#"\bi have \d+ years\b"#, [.caseInsensitive]),
              tip: fixed("Das Alter sagst du mit „am“: “I am 14 years old”."))
    ]

    /// Erster passender Hinweis zu einem typischen Fehler (Prototyp: EN_FIX), sonst nil.
    static func englishTip(for raw: String) -> String? {
        for f in enFixes {
            if let m = first(f.regex, in: raw) { return f.tip(m, raw) }
        }
        return nil
    }

    /// Index des nächsten Gesprächsanfangs: (en + 1) % n, bei 0 aber 1 (Prototyp: `(C.en + 1) % EN_PROMPTS.length || 1`).
    static func nextPromptIndex(after current: Int, count: Int) -> Int {
        if count <= 0 { return 0 }
        let n = (current + 1) % count
        return n == 0 ? (count > 1 ? 1 : 0) : n
    }
}
