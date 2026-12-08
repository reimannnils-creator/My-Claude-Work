import Foundation
import NaturalLanguage

// ============================================================================
// Aus erkannten Einheiten wird ein fertiger Kurs: Doppelte raus, Fach und Art bestimmen, Fremdsprache nach links (a),
// Einheiten formen, Abschnitte für lange Kurse, Farbe, IDs. Reine Logik, ohne KI.
// ============================================================================

enum CourseAssembler {

    struct Result {
        var course: Course
        var notes: [String]
        var swapped: Bool
        var removedDuplicates: Int
        var subjectGuessed: Bool
    }

    /// Farbe je Fach (wie die Beispielkurse im Prototyp).
    static func color(forSubject id: String) -> String {
        switch id {
        case "en": return "green"
        case "la": return "orange"
        case "fr": return "blue"
        case "es": return "red"
        case "it": return "teal"
        case "bio": return "purple"
        case "ma": return "blue"
        case "ge": return "red"
        case "ch": return "teal"
        default: return "green"
        }
    }

    private static let foreignSubjectIDs: Set<String> = ["en", "la", "fr", "es", "it"]
    private static let germanHeader: Set<String> = ["deutsch", "german", "bedeutung", "übersetzung", "uebersetzung", "translation"]

    // MARK: Zusammenbau

    static func assemble(units parsed: [CourseJSON.ParsedUnit],
                         aiSubject: String?,
                         aiKind: CourseKind?,
                         aiTitle: String?,
                         headings: [String],
                         header: [String]?,
                         inputs: CourseInputs,
                         profileSubjects: [String],
                         usedAI: Bool,
                         fromPhotos: Bool,
                         content: ContentStore,
                         now: Date = Date()) -> Result {
        var notes: [String] = []

        // 1. Aufräumen und exakte Doppelte entfernen.
        var seen = Set<String>()
        var removed = 0
        var sections: [(title: String, cards: [CourseJSON.ParsedCard])] = []
        for u in parsed {
            var cards: [CourseJSON.ParsedCard] = []
            for var c in u.cards {
                c.a = CourseJSON.clean(c.a)
                c.b = CourseJSON.clean(c.b)
                if c.a.isEmpty { continue }
                let key = CourseReview.dedupeKey(c.a) + "\u{1}" + AnswerJudge.fold(AnswerJudge.norm(c.b))
                if !seen.insert(key).inserted { removed += 1; continue }
                cards.append(c)
            }
            if !cards.isEmpty { sections.append((CourseJSON.clean(u.title), cards)) }
        }
        if removed > 0 { notes.append(removed == 1 ? "Eine doppelte Karte wurde entfernt." : "\(removed) doppelte Karten wurden entfernt.") }

        let all = sections.flatMap { $0.cards }
        let joinedA = sample(all.map { $0.a })
        let joinedB = sample(all.map { $0.b })
        let langA = dominantLanguage(joinedA)
        let langB = dominantLanguage(joinedB)

        // 2. Fach: Wunsch des Nutzers, dann KI, dann Sprach-Erkennung, dann Profil.
        var subjectID: String? = nil
        var guessed = false
        if let hint = inputs.subjectHint, isValid(hint, content) { subjectID = hint }
        if subjectID == nil, let s = aiSubject?.lowercased(), isValid(s, content), s != "xx" { subjectID = s }

        // 3. Art: aus dem Fach, sonst KI, sonst Schätzung.
        var kind: CourseKind? = nil
        if let id = subjectID, id != "xx" { kind = content.subject(id: id).kind }
        if kind == nil { kind = aiKind }

        // 4. Fremdsprache links: Tabellenkopf oder Sprache der Spalten entscheidet.
        var swapped = false
        let looksVocab = (kind ?? guessKind(all, langA: langA, langB: langB)) == .vocab
        if looksVocab {
            if let h = header, h.count >= 2 {
                let first = h[0].lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ": "))
                let second = h[1].lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ": "))
                if germanHeader.contains(first) && !germanHeader.contains(second) { swapped = true }
            } else if langA == .german, let b = langB, b != .german {
                swapped = true
            }
        }
        if swapped {
            for i in sections.indices {
                for j in sections[i].cards.indices {
                    let c = sections[i].cards[j]
                    sections[i].cards[j].a = c.b
                    sections[i].cards[j].b = c.a
                }
            }
            notes.append("Die Spalten standen andersherum. Jetzt steht die Fremdsprache links und Deutsch rechts.")
        }
        let frontLang = swapped ? langB : langA

        // Fach aus der Sprache der Begriffe (links), wenn noch unbekannt.
        if subjectID == nil && looksVocab {
            if let l = frontLang, let id = subjectIDFor(language: l) {
                subjectID = id
                guessed = true
            } else {
                let foreign = profileSubjects.filter { foreignSubjectIDs.contains($0) }
                if foreign.count == 1 { subjectID = foreign[0]; guessed = true }
            }
        }
        if subjectID == nil { subjectID = "xx"; guessed = true }
        let finalSubject = subjectID ?? "xx"
        if kind == nil { kind = looksVocab ? .vocab : .qa }
        let finalKind = kind ?? .qa
        if guessed && finalSubject == "xx" {
            notes.append("Das Fach konnte nicht sicher erkannt werden. Du kannst es beim Bearbeiten ändern.")
        }

        // 5. Einheiten formen, Titel, IDs.
        let shaped = RuleCourse.shape(sections.map { (title: $0.title, cards: $0.cards) })
        var units: [CourseUnit] = []
        for u in shaped {
            var cards: [Card] = []
            for pc in u.cards {
                var card = Card(id: IDMaker.next(), a: pc.a, b: pc.b)
                if let ex = pc.ex, let tr = pc.exTr, !ex.isEmpty { card.ex = [ex, tr] }
                else if let ex = pc.ex, !ex.isEmpty { card.ex = [ex, ""] }
                if let m = pc.mnemonic, !m.isEmpty { card.mnemonic = m }
                if finalKind == .qa && isFormulaLike(pc.a) { card.nt = true }
                cards.append(CardPrep.prepared(card, subject: finalSubject, kind: finalKind))
            }
            units.append(CourseUnit(id: IDMaker.next(), title: u.title, cards: cards))
        }

        // 6. Abschnitte bei langen Kursen (mehr als 8 Einheiten): je 5 Einheiten.
        var secs: [CourseSection]? = nil
        if units.count > 8 {
            var list: [CourseSection] = []
            var start = 0
            while start < units.count {
                let end = min(units.count, start + 5)
                let first = units[start].title
                let last = units[end - 1].title
                list.append(CourseSection(t: "Teil \(list.count + 1)", d: first == last ? first : "\(first) bis \(last)"))
                for k in start..<end { units[k].s = list.count - 1 }
                start = end
            }
            secs = list
        }

        // 7. Titel.
        var title = (inputs.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if title.isEmpty, let t = aiTitle { title = CourseJSON.clean(t) }
        if title.isEmpty, let h = headings.first(where: { !$0.isEmpty }) { title = h }
        if title.isEmpty {
            let subjectName = finalSubject == "xx" ? "Kurs" : content.subject(id: finalSubject).name
            let f = DateFormatter()
            f.locale = Locale(identifier: "de_DE")
            f.dateFormat = "d.M."
            title = "\(subjectName) · \(f.string(from: now))"
        }
        if title.count > 60 { title = String(title.prefix(60)) }

        let course = Course(id: IDMaker.next(), title: title, subj: finalSubject, kind: finalKind,
                            color: color(forSubject: finalSubject), secs: secs, units: units,
                            createdAt: now, aiMade: usedAI || fromPhotos)
        return Result(course: course, notes: notes, swapped: swapped, removedDuplicates: removed, subjectGuessed: guessed)
    }

    // MARK: Sprache und Art

    /// Mehrere Einträge zu einem Text für die Spracherkennung (einzelne Wörter erkennt sie schlecht, viele zusammen gut).
    private static func sample(_ parts: [String]) -> String {
        var out = ""
        for p in parts {
            if out.count > 4000 { break }
            out += p + ". "
        }
        return out
    }

    static func dominantLanguage(_ text: String) -> NLLanguage? {
        if text.count < 12 { return nil }
        let r = NLLanguageRecognizer()
        r.languageConstraints = [.german, .english, .french, .spanish, .italian]
        r.processString(text)
        return r.dominantLanguage
    }

    private static func subjectIDFor(language: NLLanguage) -> String? {
        switch language {
        case .english: return "en"
        case .french: return "fr"
        case .spanish: return "es"
        case .italian: return "it"
        default: return nil
        }
    }

    private static func isValid(_ id: String, _ content: ContentStore) -> Bool {
        return content.allSubjects.contains(where: { $0.id == id })
    }

    /// Vokabeln (kurze Einträge, andere Sprache links) oder Wissensfragen (längere Antworten)?
    private static func guessKind(_ cards: [CourseJSON.ParsedCard], langA: NLLanguage?, langB: NLLanguage?) -> CourseKind {
        if cards.isEmpty { return .vocab }
        if let a = langA, let b = langB, a != b, (a == .german) != (b == .german) { return .vocab }
        let wordsA = Double(cards.reduce(0) { $0 + $1.a.split(separator: " ").count }) / Double(cards.count)
        let wordsB = Double(cards.reduce(0) { $0 + $1.b.split(separator: " ").count }) / Double(cards.count)
        return (wordsA <= 2.5 && wordsB <= 3.5) ? .vocab : .qa
    }

    /// Formeln und Zahlenausdrücke lassen sich schlecht eintippen: bei Wissenskarten „nicht tippen“.
    static func isFormulaLike(_ text: String) -> Bool {
        let marks = text.filter { "=²³√∑π∫≈≤≥±×÷^".contains($0) }.count
        return marks >= 1 && text.contains(where: { $0.isNumber || "=²³√∑π".contains($0) }) && text.count > 6
    }
}
