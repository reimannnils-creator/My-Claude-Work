import Foundation

/// Kleiner, deterministischer Zufallsgenerator (SplitMix64): gleiche Vokabeln ergeben gleiche Aufgaben.
struct SeededGenerator: RandomNumberGenerator {
    private var state: UInt64

    init(seed: UInt64) {
        state = seed == 0 ? 0x9E37_79B9_7F4A_7C15 : seed
    }

    mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
}

/// Baut OHNE KI aus Vokabeln Lektionen (je 8 Vokabeln, je Lektion 10 bis 12 Aufgaben).
enum LocalExerciseBuilder {
    static let vocabPerLesson = 8

    // MARK: Öffentliche API

    /// Komplett neuer Kurs mit Lektionen.
    static func makeCourse(title: String, subject: String, vocab: [VocabItem]) -> Course {
        let clean = cleaned(vocab)
        return Course(title: title, subject: subject, vocab: clean, lessons: buildLessons(from: clean))
    }

    /// Lektionen aus Vokabeln. Bei gleichem Eingang (und gleichem seed) ist der Inhalt identisch.
    static func buildLessons(from vocab: [VocabItem], seed: UInt64? = nil) -> [Lesson] {
        let clean = cleaned(vocab)
        guard !clean.isEmpty else { return [] }

        var rng = SeededGenerator(seed: seed ?? stableSeed(for: clean))

        var chunks: [[VocabItem]] = []
        var start = 0
        while start < clean.count {
            let end = min(start + vocabPerLesson, clean.count)
            chunks.append(Array(clean[start..<end]))
            start = end
        }
        // Ein sehr kurzer Rest wird an die vorige Lektion gehängt (Zuordnen braucht 4 Paare).
        if chunks.count > 1, let last = chunks.last, last.count < 4 {
            chunks.removeLast()
            chunks[chunks.count - 1].append(contentsOf: last)
        }

        var lessons: [Lesson] = []
        for (index, chunk) in chunks.enumerated() {
            let exercises = buildExercises(chunk: chunk, pool: clean, rng: &rng)
            lessons.append(Lesson(title: "Lektion \(index + 1)", exercises: exercises))
        }
        return lessons
    }

    // MARK: Aufbereitung

    /// Leere Einträge und doppelte Begriffe entfernen, Leerraum säubern.
    static func cleaned(_ vocab: [VocabItem]) -> [VocabItem] {
        var seen = Set<String>()
        var out: [VocabItem] = []
        for item in vocab {
            let term = item.term.trimmingCharacters(in: .whitespacesAndNewlines)
            let translation = item.translation.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !term.isEmpty, !translation.isEmpty else { continue }
            let key = term.lowercased()
            if seen.contains(key) { continue }
            seen.insert(key)
            out.append(VocabItem(id: item.id, term: term, translation: translation))
        }
        return out
    }

    private static func stableSeed(for vocab: [VocabItem]) -> UInt64 {
        // FNV-1a über die Begriffe (Swifts hashValue ist pro Start zufällig).
        var hash: UInt64 = 0xCBF2_9CE4_8422_2325
        for item in vocab {
            for byte in (item.term + "|" + item.translation).utf8 {
                hash ^= UInt64(byte)
                hash = hash &* 0x0000_0100_0000_01B3
            }
        }
        return hash
    }

    // MARK: Aufgaben einer Lektion

    private static func buildExercises(chunk: [VocabItem], pool: [VocabItem], rng: inout SeededGenerator) -> [Exercise] {
        let n = chunk.count
        let order = chunk.shuffled(using: &rng)

        // Aufgabenzahl: 10 bis 12 (bei sehr wenigen Vokabeln entsprechend weniger).
        let target = n >= 4 ? min(12, max(10, n + 2)) : max(2, n * 3)

        // Zuordnen (je 4 Paare)
        var matches: [Exercise] = []
        let matchCount = n >= 8 ? 2 : (n >= 4 ? 1 : 0)
        for j in 0..<matchCount {
            if let exercise = makeMatch(from: order, startingAt: j * 4) {
                matches.append(exercise)
            }
        }

        // Satz bauen (nur bei Begriffen aus mehreren Wörtern), längste zuerst
        var sentences: [Exercise] = []
        let candidates = order.enumerated()
            .filter { wordList($0.element.term).count >= 2 && wordList($0.element.term).count <= 9 }
            .sorted { lhs, rhs in
                let lc = wordList(lhs.element.term).count
                let rc = wordList(rhs.element.term).count
                return lc != rc ? lc > rc : lhs.offset < rhs.offset
            }
        for candidate in candidates.prefix(2) {
            sentences.append(makeBuildSentence(for: candidate.element, rng: &rng))
        }

        // Rest: Multiple Choice und Tippen
        let remaining = max(0, target - matches.count - sentences.count)
        let typeCount = remaining / 2
        let choiceCount = remaining - typeCount

        var choices: [Exercise] = []
        for j in 0..<choiceCount {
            let item = order[j % n]
            choices.append(makeMultipleChoice(for: item, forward: j % 2 == 0, chunk: chunk, pool: pool, rng: &rng))
        }
        var typed: [Exercise] = []
        for j in 0..<typeCount {
            let item = order[(choiceCount + j) % n]
            typed.append(makeTypeAnswer(for: item, fromTranslation: j % 2 == 0))
        }

        var all = choices + typed + matches + sentences
        all.shuffle(using: &rng)
        // Der Einstieg ist immer eine leichte Multiple-Choice-Aufgabe.
        if let firstChoice = all.firstIndex(where: { $0.kind == .multipleChoice }), firstChoice != 0 {
            all.swapAt(0, firstChoice)
        }
        return all
    }

    private static func wordList(_ text: String) -> [String] {
        text.split(whereSeparator: { $0.isWhitespace }).map { String($0) }
    }

    // MARK: Einzelne Aufgaben

    private static func makeMultipleChoice(for item: VocabItem, forward: Bool, chunk: [VocabItem],
                                           pool: [VocabItem], rng: inout SeededGenerator) -> Exercise {
        let prompt = forward ? item.term : item.translation
        let answer = forward ? item.translation : item.term

        let chunkIDs = Set(chunk.map { $0.id })
        let near = chunk.filter { $0.id != item.id }.shuffled(using: &rng)
        let far = pool.filter { !chunkIDs.contains($0.id) }.shuffled(using: &rng)

        var seen: Set<String> = [answer.lowercased()]
        var distractors: [String] = []
        for other in near + far {
            let text = forward ? other.translation : other.term
            let key = text.lowercased()
            if seen.contains(key) { continue }
            seen.insert(key)
            distractors.append(text)
            if distractors.count == 3 { break }
        }

        let options = (distractors + [answer]).shuffled(using: &rng)
        return Exercise(kind: .multipleChoice, prompt: prompt, options: options, answer: answer)
    }

    private static func makeTypeAnswer(for item: VocabItem, fromTranslation: Bool) -> Exercise {
        let prompt = fromTranslation ? item.translation : item.term
        let answer = fromTranslation ? item.term : item.translation
        let first = answer.first.map { String($0) } ?? ""
        let hint = "Beginnt mit „\(first)“ · \(answer.count) Zeichen"
        return Exercise(kind: .typeAnswer, prompt: prompt, answer: answer, hint: hint)
    }

    /// Vier Paare mit eindeutigen Begriffen und Übersetzungen; nil, wenn das nicht möglich ist.
    private static func makeMatch(from order: [VocabItem], startingAt offset: Int) -> Exercise? {
        guard order.count >= 4 else { return nil }
        var pairs: [[String]] = []
        var seenTerms = Set<String>()
        var seenTranslations = Set<String>()
        for k in 0..<order.count {
            let item = order[(offset + k) % order.count]
            let termKey = item.term.lowercased()
            let translationKey = item.translation.lowercased()
            if seenTerms.contains(termKey) || seenTranslations.contains(translationKey) { continue }
            seenTerms.insert(termKey)
            seenTranslations.insert(translationKey)
            pairs.append([item.term, item.translation])
            if pairs.count == 4 { break }
        }
        guard pairs.count == 4 else { return nil }
        return Exercise(kind: .match, prompt: "Finde die Paare", pairs: pairs)
    }

    private static func makeBuildSentence(for item: VocabItem, rng: inout SeededGenerator) -> Exercise {
        let original = wordList(item.term)
        var shuffled = original.shuffled(using: &rng)
        if shuffled == original, shuffled.count > 1 {
            shuffled.reverse()
            if shuffled == original { shuffled.append(shuffled.removeFirst()) }
        }
        return Exercise(kind: .buildSentence, prompt: item.translation, answer: original.joined(separator: " "), words: shuffled)
    }
}
