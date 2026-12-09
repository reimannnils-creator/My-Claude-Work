import Foundation

// ============================================================================
// Fertige Aufgaben aus einem Kurs-ZIP (Claude-Skill „Kursbauer“, Max).
// Jede Aufgabe sagt selbst, welche Wörter sie lehrt (words = Karten-IDs). Daran hängen drei Dinge:
//  1. Schwächen: wer eine Aufgabe falsch löst, bekommt ALLE ihre Wörter als Schwäche; richtig löst sie alle Wörter in der Wiederholung.
//  2. Auswahl: Lektionen, Übungsrunden und Mini-Lektionen holen zuerst die Aufgaben, deren Wörter gerade schwach sind.
//  3. Figur: jede Aufgabe kann die Figur wählen, die sie zeigt (character), und einen eigenen Satz (tip).
// Reine Logik ohne Oberfläche, läuft im Linux-Test.
// ============================================================================

/// Eine Aufgabe im Kurs. Alle Felder außer id, type und words sind je nach Art optional.
struct AuthoredTask: Codable, Hashable, Identifiable {
    var id: String
    var type: String                 // choose, trueFalse, gender, forms, oddOne, listen, write, parts, numeric, explain, order, sort, speak
    var words: [String]              // Karten-IDs, die diese Aufgabe lehrt (mindestens eine)
    var character: String? = nil     // piks, flitz, baer, fuchs, nuss, bruno, otti, rocco, tilda, hoppel
    var unit: String? = nil          // Einheit, zu der sie gehört (nur zur Ordnung)
    var prompt: String? = nil        // Aufgabenstellung
    var subject: String? = nil       // groß gezeigter Begriff
    var statement: String? = nil     // trueFalse: die Aussage
    var yes: Bool? = nil             // trueFalse: stimmt sie?
    var options: [String]? = nil     // choose, gender, forms, oddOne, listen
    var answer: String? = nil        // richtige Option oder erwartete Eingabe
    var items: [String]? = nil       // order (richtige Reihenfolge), sort (Elemente)
    var groups: [String]? = nil      // sort: zwei Gruppen
    var itemGroups: [String]? = nil  // sort: Gruppe je Element
    var tip: String? = nil           // Satz der Figur
    var audio: String? = nil         // Sprachdatei, wird beim Stellen der Aufgabe abgespielt
    var explanation: String? = nil   // Erklärung nach der Antwort
    var level: Int? = nil            // 1 leicht … 3 schwer
}

enum AuthoredTasks {
    static let types: [String] = ["choose", "trueFalse", "gender", "forms", "oddOne", "listen", "write", "parts", "numeric", "explain", "order", "sort", "speak"]
    static let maxTasks = 2000

    private static func clean(_ s: String?) -> String {
        return (s ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    // MARK: Prüfen

    /// Fehlertext (deutsch) oder nil, wenn die Aufgabe in Ordnung ist. cardIDs = alle Karten des Kurses.
    static func problem(_ t: AuthoredTask, cardIDs: Set<String>) -> String? {
        if clean(t.id).isEmpty { return "Eine Aufgabe hat keine id." }
        let name = "Aufgabe \(t.id)"
        if !types.contains(t.type) { return "\(name): unbekannte Art „\(t.type)“." }
        if t.words.isEmpty { return "\(name): „words“ ist leer. Jede Aufgabe muss sagen, welche Wörter sie lehrt." }
        if let miss = t.words.first(where: { !cardIDs.contains($0) }) { return "\(name): das Wort „\(miss)“ gibt es im Kurs nicht." }
        if let c = t.character, CharacterKind(rawValue: c) == nil { return "\(name): unbekannte Figur „\(c)“." }
        switch t.type {
        case "trueFalse":
            if clean(t.statement).isEmpty || t.yes == nil { return "\(name): trueFalse braucht „statement“ und „yes“." }
        case "choose", "gender", "forms", "oddOne", "listen":
            let o = (t.options ?? []).map { clean($0) }
            if o.count < 2 || o.count > 5 { return "\(name): „options“ braucht 2 bis 5 Einträge." }
            if Set(o.map { AnswerJudge.norm($0) }).count != o.count { return "\(name): „options“ enthält Doppelte." }
            if o.contains(where: { $0.isEmpty }) { return "\(name): „options“ enthält einen leeren Eintrag." }
            if !o.contains(where: { AnswerJudge.norm($0) == AnswerJudge.norm(clean(t.answer)) }) { return "\(name): „answer“ steht nicht in „options“." }
            if clean(t.prompt).isEmpty && t.type != "listen" { return "\(name): „prompt“ fehlt." }
            if t.type == "listen" && clean(t.audio).isEmpty { return "\(name): listen braucht „audio“." }
        case "write", "parts", "explain":
            if clean(t.answer).isEmpty || clean(t.prompt).isEmpty { return "\(name): „prompt“ und „answer“ fehlen." }
        case "numeric":
            if clean(t.answer).isEmpty || clean(t.prompt).isEmpty { return "\(name): „prompt“ und „answer“ fehlen." }
            if NumberJudge.value(clean(t.answer)) == nil { return "\(name): „answer“ ist keine Zahl." }
        case "order":
            let i = (t.items ?? []).map { clean($0) }
            if i.count < 3 || i.count > 6 || Set(i).count != i.count { return "\(name): order braucht 3 bis 6 verschiedene „items“ in richtiger Reihenfolge." }
        case "sort":
            let g = (t.groups ?? []).map { clean($0) }
            let i = (t.items ?? []).map { clean($0) }
            let ig = (t.itemGroups ?? []).map { clean($0) }
            if g.count != 2 || g[0] == g[1] { return "\(name): sort braucht genau 2 verschiedene „groups“." }
            if i.count < 4 || i.count > 8 || ig.count != i.count { return "\(name): sort braucht 4 bis 8 „items“ und je eine Gruppe in „itemGroups“." }
            if ig.contains(where: { !g.contains($0) }) { return "\(name): „itemGroups“ nennt eine Gruppe, die es nicht gibt." }
            if Set(ig).count != 2 { return "\(name): beide Gruppen brauchen mindestens ein Element." }
        case "speak":
            break
        default:
            break
        }
        return nil
    }

    // MARK: In Aufgaben verwandeln

    /// Eine Aufgabe als Question. nil, wenn sie ungültig ist. rnd(n) = Zufallszahl 0..<n (für Tests austauschbar).
    static func question(_ t: AuthoredTask, cards: [String: EnrichedCard], rnd: (Int) -> Int = { n in n <= 1 ? 0 : Int.random(in: 0..<n) }) -> Question? {
        guard problem(t, cardIDs: Set(cards.keys)) == nil, let first = t.words.compactMap({ cards[$0] }).first else { return nil }
        func shuffled<T>(_ a: [T]) -> [T] {
            var x = a
            var i = x.count - 1
            while i > 0 { let j = rnd(i + 1); if i != j { x.swapAt(i, j) }; i -= 1 }
            return x
        }
        var q: Question
        let prompt = clean(t.prompt)
        let subject = clean(t.subject)
        switch t.type {
        case "trueFalse":
            q = Question(t: .trueFalse, card: first)
            q.prompt = prompt.isEmpty ? "Stimmt das?" : prompt
            q.subject = clean(t.statement)
            q.opts = [McOption(id: "yes", text: "Stimmt"), McOption(id: "no", text: "Stimmt nicht")]
            q.correctID = (t.yes ?? true) ? "yes" : "no"
            q.answer = (t.yes ?? true) ? "Ja, das stimmt." : "Nein, das stimmt nicht."
        case "choose", "gender", "forms", "oddOne", "listen":
            let opts = (t.options ?? []).map { clean($0) }
            guard let hit = opts.firstIndex(where: { AnswerJudge.norm($0) == AnswerJudge.norm(clean(t.answer)) }) else { return nil }
            let kind: QuestionType = t.type == "gender" ? .gender : (t.type == "oddOne" ? .oddOne : .forms)
            q = Question(t: kind, card: first)
            q.prompt = prompt.isEmpty ? (t.type == "listen" ? "Was hörst du?" : "Wähle die richtige Antwort") : prompt
            q.subject = t.type == "oddOne" ? "" : subject
            let all = opts.enumerated().map { McOption(id: "o\($0.offset)", text: $0.element) }
            q.opts = shuffled(all)
            q.correctID = "o\(hit)"
            q.answer = opts[hit]
        case "write", "parts", "explain", "numeric":
            let kind: QuestionType = t.type == "numeric" ? .numeric : (t.type == "explain" ? .explain : .parts)
            q = Question(t: kind, card: first)
            q.prompt = prompt
            q.subject = subject
            q.answer = clean(t.answer)
        case "order":
            let items = (t.items ?? []).map { clean($0) }
            q = Question(t: .order, card: first)
            q.prompt = prompt.isEmpty ? "Bring in die richtige Reihenfolge" : prompt
            q.answers = items
            var sh = shuffled(items)
            if sh == items { sh = Array(items.reversed()) }
            q.items = sh
        case "sort":
            let g = (t.groups ?? []).map { clean($0) }
            let items = (t.items ?? []).map { clean($0) }
            let ig = (t.itemGroups ?? []).map { clean($0) }
            let pairs = shuffled(Array(zip(items, ig)).map { (text: $0.0, group: $0.1) })
            q = Question(t: .sort, card: first)
            q.prompt = prompt.isEmpty ? "Sortiere in die richtige Gruppe" : prompt
            q.groups = g
            q.items = pairs.map { $0.text }
            q.answers = pairs.map { $0.group }
        case "speak":
            q = Question(t: .speak, card: first, dir: "ab")
            q.prompt = prompt
        default:
            return nil
        }
        q.words = t.words
        q.character = t.character.flatMap { CharacterKind(rawValue: $0) }
        q.tip = clean(t.tip)
        q.audioFile = clean(t.audio).isEmpty ? nil : clean(t.audio)
        q.explanation = clean(t.explanation)
        q.authoredID = t.id
        return q
    }

    // MARK: In die Lektion mischen

    /// Wie schwach sind die Wörter einer Aufgabe zusammen? weak(cardID) = Schwäche-Gewicht (0 = keine).
    static func weakScore(_ q: Question, weak: (String) -> Double) -> Double {
        return q.words.reduce(0) { $0 + weak($1) }
    }

    /// Mischt Kurs-Aufgaben in eine fertige Lektion.
    ///  - lessonWords: die Wörter dieser Lektion (nur Aufgaben, die mindestens eines davon lehren, kommen infrage)
    ///  - Zuerst kommen Aufgaben, deren Wörter schwach sind, dann solche mit den meisten Wörtern der Lektion.
    ///  - Einführung bleibt vorn. Zu lange Lektionen werden bei den allgemeinen Aufgaben gekürzt (nie bei Kurs-Aufgaben).
    static func merge(base: [Question], authored: [Question], lessonWords: Set<String>, weak: (String) -> Double,
                      maxExtra: Int, cap: Int, allowSpeak: Bool) -> [Question] {
        var cand = authored.filter { q in
            if q.t == .speak && !allowSpeak { return false }
            return q.words.contains(where: { lessonWords.contains($0) })
        }
        if cand.isEmpty || maxExtra <= 0 { return base }
        // Rangfolge: Schwäche zuerst, dann Abdeckung der Lektionswörter, dann Schwierigkeit, dann Reihenfolge im Kurs
        let ranked = cand.enumerated().map { i, q -> (q: Question, i: Int, weak: Double, cover: Int) in
            (q, i, weakScore(q, weak: weak), q.words.filter { lessonWords.contains($0) }.count)
        }.sorted { a, b in
            if a.weak != b.weak { return a.weak > b.weak }
            if a.cover != b.cover { return a.cover > b.cover }
            return a.i < b.i
        }
        // Jede Aufgabe höchstens einmal
        var picked: [Question] = []
        var seen = Set<String>()
        for r in ranked {
            let key = r.q.authoredID ?? r.q.id.uuidString
            if seen.contains(key) { continue }
            seen.insert(key)
            picked.append(r.q)
            if picked.count >= maxExtra { break }
        }
        cand = picked
        var intro: [Question] = []
        var rest: [Question] = []
        for q in base { if q.t == .intro && intro.isEmpty { intro.append(q) } else { rest.append(q) } }
        // Kurs-Aufgaben gleichmäßig in die zweite Hälfte der allgemeinen Aufgaben legen
        let half = rest.count / 2
        var head = Array(rest.prefix(half))
        var tail = Array(rest.dropFirst(half))
        var mixed: [Question] = []
        var extra = cand
        while !tail.isEmpty || !extra.isEmpty {
            if !extra.isEmpty { mixed.append(extra.removeFirst()) }
            if !tail.isEmpty { mixed.append(tail.removeFirst()) }
        }
        head.append(contentsOf: mixed)
        var all = intro + head
        // Zu lang: allgemeine Aufgaben von hinten streichen
        while all.count > cap {
            guard let idx = all.lastIndex(where: { $0.t != .intro && $0.authoredID == nil }) else { break }
            all.remove(at: idx)
        }
        return all
    }
}
