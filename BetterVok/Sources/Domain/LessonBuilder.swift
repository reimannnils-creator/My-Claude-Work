import Foundation

// ============================================================================
// Lektion bauen. Port von buildLesson, mcOpts, clozeOf, clozeOpts, sentTokens/canBuild, typable, targetOf aus core.js.
// Zusätzliche Aufgabentypen: speak (Sprechen, nur mit Mikrofon und Sprachcode der Karte) und
// dictation (Hören → Tippen, nur wenn das Gerät eine Stimme für die Sprache hat).
// Neue Modi: due (Heute fällig), focus (5-Minuten-Sprint), mini (Mini-Lektion aus Schwächen).
// ============================================================================

struct LessonBuilder {
    /// Alle Karten, aus denen Falschantworten gezogen werden (Prototyp: poolFor = ganzer Kurs der Karte).
    var poolFor: (EnrichedCard) -> [EnrichedCard]
    /// true, wenn das Gerät für die Sprache der Karte vorlesen kann (Prototyp: canSpeak()).
    var canHear: (EnrichedCard) -> Bool
    /// true, wenn Spracheingabe verfügbar ist (Sprech-Aufgaben).
    var micAvailable: Bool
    /// Zufallszahl 0..<n (austauschbar für Tests).
    var rnd: (Int) -> Int = { n in n <= 1 ? 0 : Int.random(in: 0..<n) }
    /// Zufallszahl 0..<1.
    var chance: () -> Double = { Double.random(in: 0..<1) }
    /// v3: fachgerechte Zusatzaufgaben und Länge 8–20 (nil = wie im Prototyp).
    var planner: LessonPlanner? = nil
    /// v4: fertige Aufgaben aus einem Kurs-ZIP (Max). Karten nach ID, damit jede Aufgabe ihre Wörter findet.
    var authoredTasks: [AuthoredTask] = []
    var cardsByID: [String: EnrichedCard] = [:]
    /// Schwäche-Gewicht je Karte (0 = keine), für die Auswahl der Kurs-Aufgaben.
    var weakOf: (String) -> Double = { _ in 0 }

    init(poolFor: @escaping (EnrichedCard) -> [EnrichedCard], canHear: @escaping (EnrichedCard) -> Bool, micAvailable: Bool) {
        self.poolFor = poolFor
        self.canHear = canHear
        self.micAvailable = micAvailable
    }

    // MARK: Zufall

    func shuffle<T>(_ a: [T]) -> [T] {
        var x = a
        var i = x.count - 1
        while i > 0 {
            let j = rnd(i + 1)
            if j != i { x.swapAt(i, j) }
            i -= 1
        }
        return x
    }

    // MARK: Karten-Eigenschaften

    /// Prototyp: typable = !c.nt && String(c.a).length <= 28
    static func typable(_ c: EnrichedCard) -> Bool {
        return c.card.nt != true && c.card.a.utf16.count <= 28
    }

    /// Prototyp: stemOf = a ohne führendes to/the/a/an (JS: /^(to|the|a|an)\s+/i, danach trim)
    static func stemOf(_ a: String) -> String {
        var s = a
        if let sp = a.firstIndex(where: { $0.isWhitespace }) {
            let first = a[a.startIndex..<sp].lowercased()
            if first == "to" || first == "the" || first == "a" || first == "an" {
                s = String(a[sp...])
            }
        }
        return s.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func sentTokens(_ c: EnrichedCard) -> [String] {
        guard let ex = c.card.ex, let first = ex.first, !first.isEmpty else { return [] }
        return first.split(whereSeparator: { $0.isWhitespace }).map(String.init)
    }

    static func canBuild(_ c: EnrichedCard) -> Bool {
        let t = sentTokens(c)
        return c.kind == .vocab && t.count >= 3 && t.count <= 8
    }

    /// Lückentext: Beispielsatz mit dem Wort als Lücke, oder nil, wenn das Wort nicht im Satz steht.
    static func clozeOf(_ c: EnrichedCard) -> Cloze? {
        guard c.kind == .vocab, let ex = c.card.ex, let sentence = ex.first, !sentence.isEmpty else { return nil }
        let stem = stemOf(c.card.a)
        if stem.isEmpty { return nil }
        let pattern = "(^|[^\\p{L}’'])(" + NSRegularExpression.escapedPattern(for: stem) + ")(?![\\p{L}])"
        guard let rx = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return nil }
        let ns = sentence as NSString
        guard let m = rx.firstMatch(in: sentence, options: [], range: NSRange(location: 0, length: ns.length)) else { return nil }
        let g2 = m.range(at: 2)
        if g2.location == NSNotFound { return nil }
        let pre = ns.substring(to: g2.location)
        let word = ns.substring(with: g2)
        let post = ns.substring(from: g2.location + g2.length)
        return Cloze(pre: pre, word: word, post: post)
    }

    /// Richtige Lösung als Text (Prototyp: targetOf), für Rückmeldung und „Weiß nicht“.
    static func targetOf(_ q: Question) -> String {
        guard let c = q.card else { return "" }
        switch q.t {
        case .build:
            return c.card.ex?.first ?? ""
        case .mc:
            if q.dir == "ab" || q.dir == "hr" { return c.card.b }
            if q.dir == "cz" { return q.cloze?.word ?? c.card.a }
            return c.card.a
        case .type, .dictation, .speak:
            return c.card.a
        case .intro, .match:
            return ""
        case .trueFalse, .forms, .gender, .oddOne, .spell, .parts, .numeric, .explain:
            return q.answer
        case .order:
            return q.answers.joined(separator: " → ")
        case .sort:
            return q.groups.map { g in
                g + ": " + zip(q.items, q.answers).filter { $0.1 == g }.map { $0.0 }.joined(separator: ", ")
            }.joined(separator: " · ")
        }
    }

    // MARK: Auswahloptionen

    /// Vier Antworten (richtige + 3 Ablenker aus dem Kurs), keine doppelten Texte (Prototyp: mcOpts).
    func mcOpts(_ c: EnrichedCard, dir: String) -> [McOption] {
        let useB = (dir == "ab")
        let text: (EnrichedCard) -> String = { useB ? $0.card.b : $0.card.a }
        var seen: Set<String> = [AnswerJudge.norm(text(c))]
        var out: [McOption] = [McOption(id: c.card.id, text: text(c))]
        let others = poolFor(c).filter { $0.card.id != c.card.id }
        for x in shuffle(others) {
            if out.count >= 4 { break }
            let v = AnswerJudge.norm(text(x))
            if !seen.contains(v) {
                seen.insert(v)
                out.append(McOption(id: x.card.id, text: text(x)))
            }
        }
        return shuffle(out)
    }

    /// Lückenwörter: gleiche Wortart („to …“) zuerst, aus derselben Einheit/demselben Kurs (Prototyp: clozeOpts).
    func clozeOpts(_ c: EnrichedCard) -> [McOption] {
        let isVerb: (EnrichedCard) -> Bool = { $0.card.a.lowercased().hasPrefix("to ") }
        let verb = isVerb(c)
        let stem = LessonBuilder.stemOf(c.card.a)
        var seen: Set<String> = [AnswerJudge.norm(stem)]
        var out: [McOption] = [McOption(id: c.card.id, text: stem)]
        let pool = shuffle(poolFor(c).filter { $0.card.id != c.card.id })
        let ordered = pool.filter { isVerb($0) == verb } + pool.filter { isVerb($0) != verb }
        for x in ordered {
            if out.count >= 4 { break }
            let s = LessonBuilder.stemOf(x.card.a)
            let v = AnswerJudge.norm(s)
            if !seen.contains(v) && s.utf16.count <= 24 {
                seen.insert(v)
                out.append(McOption(id: x.card.id, text: s))
            }
        }
        return shuffle(out)
    }

    // MARK: Einzelne Aufgaben

    private func mcQuestion(_ c: EnrichedCard, _ dir: String) -> Question {
        let o = mcOpts(c, dir: dir)
        if o.count >= 2 { return Question(t: .mc, card: c, dir: dir, opts: o) }
        if LessonBuilder.typable(c) { return Question(t: .type, card: c) }
        return Question(t: .intro, cards: [c])
    }

    private func hearQuestion(_ c: EnrichedCard) -> Question? {
        guard canHear(c), c.tts != nil else { return nil }
        let o = mcOpts(c, dir: "ab")
        return o.count >= 2 ? Question(t: .mc, card: c, dir: "hr", opts: o) : nil
    }

    private func clozeQuestion(_ c: EnrichedCard) -> Question? {
        guard let cz = LessonBuilder.clozeOf(c) else { return nil }
        let o = clozeOpts(c)
        return o.count >= 2 ? Question(t: .mc, card: c, dir: "cz", opts: o, cloze: cz) : nil
    }

    private func buildQuestion(_ c: EnrichedCard) -> Question? {
        return LessonBuilder.canBuild(c) ? Question(t: .build, card: c) : nil
    }

    private func typeQuestion(_ c: EnrichedCard) -> Question {
        return Question(t: .type, card: c)
    }

    private func altQuestion(_ c: EnrichedCard, _ i: Int) -> Question {
        return (LessonBuilder.typable(c) && i % 2 == 0) ? typeQuestion(c) : mcQuestion(c, "ba")
    }

    private func dictationQuestion(_ c: EnrichedCard) -> Question? {
        guard c.tts != nil, canHear(c), LessonBuilder.typable(c) else { return nil }
        return Question(t: .dictation, card: c, dir: "hr")
    }

    private func speakQuestion(_ c: EnrichedCard) -> Question? {
        guard micAvailable, c.tts != nil, c.card.nt != true, c.card.a.utf16.count <= 28 else { return nil }
        return Question(t: .speak, card: c, dir: "ab")
    }

    private func matchQuestions(_ cs: [EnrichedCard]) -> [Question] {
        guard cs.count >= 3 else { return [] }
        return [Question(t: .match, cards: Array(shuffle(cs).prefix(4)))]
    }

    // MARK: Lektion

    /// Prototyp: buildLesson(cards, mode). Modi lesson/test wie im Prototyp, weak/refill = Übungsmodus,
    /// due/focus/mini sind neu.
    func build(_ cards: [EnrichedCard], mode: LessonMode) -> [Question] {
        let cs = shuffle(cards)
        var q: [Question?] = []

        switch mode {
        case .lesson:
            // Neue Wörter · Zuordnen aus 4 · Paare · Lücke / Satz bauen / Tippen · Diktat · Sprechen
            q.append(Question(t: .intro, cards: cards))
            for (i, c) in cs.enumerated() {
                if i % 3 == 1, let h = hearQuestion(c) { q.append(h) } else { q.append(mcQuestion(c, "ab")) }
            }
            q.append(contentsOf: matchQuestions(cs).map { Optional($0) })
            for (i, c) in cs.enumerated() {
                let k = i % 3
                if k == 0, let z = clozeQuestion(c) { q.append(z) }
                else if k == 1, let b = buildQuestion(c) { q.append(b) }
                else { q.append(altQuestion(c, i)) }
            }
            if let d = cs.compactMap({ dictationQuestion($0) }).first { q.append(d) }
            if let s = cs.reversed().compactMap({ speakQuestion($0) }).first { q.append(s) }

        case .test:
            let t = Array(shuffle(cards).prefix(8))
            for (i, c) in t.enumerated() {
                if i % 4 == 3, let h = hearQuestion(c) { q.append(h) }
                else if i % 4 == 2, let z = clozeQuestion(c) { q.append(z) }
                else { q.append(mcQuestion(c, i % 2 == 1 ? "ba" : "ab")) }
            }
            q.append(contentsOf: matchQuestions(cs).map { Optional($0) })
            for c in t.filter({ LessonBuilder.canBuild($0) }).prefix(2) { q.append(buildQuestion(c)) }
            for c in t.filter({ LessonBuilder.typable($0) }).prefix(3) { q.append(typeQuestion(c)) }
            if let s = t.compactMap({ speakQuestion($0) }).first { q.append(s) }

        case .weak, .refill:
            for c in cs { q.append(mcQuestion(c, chance() < 0.5 ? "ab" : "ba")) }
            q.append(contentsOf: matchQuestions(cs).map { Optional($0) })
            for c in cs.filter({ LessonBuilder.typable($0) }).prefix(3) { q.append(typeQuestion(c)) }

        case .due:
            for c in cs { q.append(mcQuestion(c, chance() < 0.5 ? "ab" : "ba")) }
            q.append(contentsOf: matchQuestions(cs).map { Optional($0) })
            for c in cs.filter({ LessonBuilder.typable($0) }).prefix(3) { q.append(typeQuestion(c)) }
            if let d = cs.compactMap({ dictationQuestion($0) }).first { q.append(d) }

        case .focus:
            // Sprint: zwei Durchgänge mit wechselnden Aufgabentypen; die Zeit beendet die Runde (Oberfläche ruft finish()).
            for c in cs { q.append(mcQuestion(c, chance() < 0.5 ? "ab" : "ba")) }
            q.append(contentsOf: matchQuestions(cs).map { Optional($0) })
            for (i, c) in cs.enumerated() {
                if i % 3 == 0, let z = clozeQuestion(c) { q.append(z) }
                else if i % 3 == 1, let b = buildQuestion(c) { q.append(b) }
                else { q.append(altQuestion(c, i)) }
            }
            for d in cs.compactMap({ dictationQuestion($0) }).prefix(2) { q.append(d) }
            if let s = cs.compactMap({ speakQuestion($0) }).first { q.append(s) }
            for c in shuffle(cs) { q.append(mcQuestion(c, chance() < 0.5 ? "ab" : "ba")) }
            for c in cs.filter({ LessonBuilder.typable($0) }) { q.append(typeQuestion(c)) }

        case .mini:
            // Mini-Lektion aus Schwächen: kurz ansehen, dann gezielt üben.
            q.append(Question(t: .intro, cards: cards))
            for (i, c) in cs.enumerated() { q.append(mcQuestion(c, i % 2 == 0 ? "ab" : "ba")) }
            q.append(contentsOf: matchQuestions(cs).map { Optional($0) })
            for (i, c) in cs.enumerated() {
                if let z = clozeQuestion(c) { q.append(z) }
                else if let b = buildQuestion(c) { q.append(b) }
                else { q.append(altQuestion(c, i + 1)) }
            }
        }
        var out = q.compactMap { $0 }
        // v3: fachgerechte Aufgaben dazu, Länge 8–20 (nur echte Lektionen, Tests und Mini-Lektionen)
        if let p = planner, mode == .lesson || mode == .test || mode == .mini, let first = cards.first {
            out = p.compose(base: out, extras: p.extras(cards, pool: poolFor(first)))
        }
        // v4: Kurs-Aufgaben (mit Wort-Markierung) zuerst für schwache Wörter
        if !authoredTasks.isEmpty, mode != .focus {
            let qs = authoredTasks.compactMap { AuthoredTasks.question($0, cards: cardsByID, rnd: rnd) }
            let share = (mode == .weak || mode == .refill || mode == .due || mode == .mini) ? 0.5 : 0.35
            let extra = max(2, min(10, Int((Double(max(out.count, 8)) * share).rounded())))
            out = AuthoredTasks.merge(base: out, authored: qs, lessonWords: Set(cards.map { $0.card.id }), weak: weakOf,
                                      maxExtra: extra, cap: max(20, out.count), allowSpeak: micAvailable)
        }
        return out
    }
}
