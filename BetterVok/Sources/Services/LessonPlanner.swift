import Foundation

// ============================================================================
// Lektionsplaner (v3): macht aus einer Grundlektion eine abwechslungsreiche Lektion mit 8 bis 20 Aufgaben.
//  - Regeln (ohne KI) bauen fachgerechte Aufgaben aus der Info-Tabelle der Karten:
//      Stimmt das?, Buchstaben legen, Genus/Artikel, Form bestimmen, Stammformen ergänzen und ordnen,
//      Sortieren (Wortart/Genus), Was passt nicht?, Rechnen (Mathe), Erklären (Wissen).
//  - Die KI darf zusätzlich Aufgaben schreiben (JSON); jede wird hier geprüft, bevor sie in die Lektion kommt.
//  - Lernwünsche aus dem Sprachmodus („mehr Verben“, „schwerer“, „kein Hören“) verschieben Auswahl und Länge.
// Reine Logik, läuft im Linux-Test.
// ============================================================================

/// Was die Lernwünsche bewirken.
struct LessonPrefs: Equatable {
    var minCount = 8
    var maxCount = 20
    var boost: Set<TaskKind> = []
    var avoid: Set<TaskKind> = []
    var focusPos: String? = nil        // z. B. "Verb"
    var harder = false
    var easier = false

    static func from(wishes: [String]) -> LessonPrefs {
        var p = LessonPrefs()
        for w in wishes.map({ $0.lowercased() }) {
            if w.contains("verb") { p.focusPos = "Verb"; p.boost.formUnion([.parts, .forms]) }
            if w.contains("nomen") || w.contains("substantiv") { p.focusPos = "Nomen"; p.boost.formUnion([.gender, .forms]) }
            if w.contains("adjektiv") { p.focusPos = "Adjektiv" }
            if w.contains("schreib") || w.contains("tipp") || w.contains("rechtschreib") { p.boost.formUnion([.write, .spell, .dictation]) }
            if w.contains("grammatik") || w.contains("form") { p.boost.formUnion([.forms, .parts, .gender, .sort]) }
            if w.contains("sprech") || w.contains("aussprache") { p.boost.insert(.speak) }
            if w.contains("hör") && (w.contains("kein") || w.contains("nicht") || w.contains("weniger")) { p.avoid.formUnion([.listen, .dictation]) }
            if w.contains("sprech") && (w.contains("kein") || w.contains("nicht") || w.contains("weniger")) { p.avoid.insert(.speak); p.boost.remove(.speak) }
            if w.contains("schwer") || w.contains("mehr aufgaben") || w.contains("länger") { p.harder = true; p.minCount = 14 }
            if w.contains("leicht") || w.contains("kürzer") || w.contains("weniger aufgaben") { p.easier = true; p.maxCount = 12 }
            if w.contains("erklär") || w.contains("verstehen") { p.boost.insert(.explain) }
            if w.contains("rechnen") || w.contains("mathe") { p.boost.insert(.numeric) }
        }
        return p
    }
}

/// Zahlen vergleichen: „7/8“, „0,875“, „x = 4“, „1 1/2“, „50 %“.
enum NumberJudge {
    static func value(_ raw: String) -> Double? {
        var s = raw.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        if let eq = s.lastIndex(of: "=") { s = String(s[s.index(after: eq)...]) }
        s = s.replacingOccurrences(of: ",", with: ".").replacingOccurrences(of: "−", with: "-").trimmingCharacters(in: .whitespaces)
        var factor = 1.0
        if s.hasSuffix("%") { factor = 0.01; s = String(s.dropLast()).trimmingCharacters(in: .whitespaces) }
        let parts = s.split(separator: " ").map(String.init)
        if parts.count == 2, let whole = Double(parts[0]), let frac = fraction(parts[1]) { return (whole + (whole < 0 ? -frac : frac)) * factor }
        if let f = fraction(s) { return f * factor }
        if let d = Double(s) { return d * factor }
        return nil
    }

    private static func fraction(_ s: String) -> Double? {
        let p = s.split(separator: "/").map { $0.trimmingCharacters(in: .whitespaces) }
        guard p.count == 2, let a = Double(p[0]), let b = Double(p[1]), b != 0 else { return nil }
        return a / b
    }

    static func equal(_ expected: String, _ given: String) -> Bool {
        if let a = value(expected), let b = value(given) {
            return abs(a - b) <= max(1e-6, abs(a) * 1e-4)
        }
        return AnswerJudge.norm(expected) == AnswerJudge.norm(given)
    }
}

/// Erklärungen ohne KI bewerten: wichtige Wörter der Musterantwort müssen vorkommen.
enum ExplainJudge {
    static let stop: Set<String> = ["der", "die", "das", "und", "oder", "eine", "einer", "einen", "einem", "ist", "sind", "wird", "werden", "mit",
                                    "von", "für", "auf", "den", "dem", "des", "nicht", "auch", "man", "wenn", "dass", "sich", "als", "wie", "bei", "aus"]
    static func keywords(_ s: String) -> [String] {
        return s.lowercased().split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init).filter { $0.count >= 4 && !stop.contains($0) }
    }
    static func judge(model: String, answer: String) -> Verdict {
        let k = Set(keywords(model))
        if k.isEmpty { return answer.trimmingCharacters(in: .whitespaces).count >= 8 ? .ok : .no }
        let given = keywords(answer)
        var hit = 0
        for w in k where given.contains(where: { $0 == w || ($0.count >= 5 && w.hasPrefix(String($0.prefix(5)))) }) { hit += 1 }
        let share = Double(hit) / Double(k.count)
        return share >= 0.4 ? .ok : (share >= 0.2 ? .typo : .no)
    }
}

struct LessonPlanner {
    var subject: String
    var prefs: LessonPrefs = LessonPrefs()
    var facts: [InfoFact] = []
    var rnd: (Int) -> Int = { n in n <= 1 ? 0 : Int.random(in: 0..<n) }
    var chance: () -> Double = { Double.random(in: 0..<1) }

    func shuffle<T>(_ a: [T]) -> [T] {
        var x = a
        var i = x.count - 1
        while i > 0 { let j = rnd(i + 1); if i != j { x.swapAt(i, j) }; i -= 1 }
        return x
    }

    private var allowed: Set<TaskKind> {
        guard let first = cardsKind else { return Set(TaskKind.allCases) }
        return Set(TaskKind.available(subject: subject, kind: first)).subtracting(prefs.avoid)
    }
    var cardsKind: CourseKind? = .vocab

    // MARK: Einzelne Aufgaben

    /// „amicus = Freund?“ – zur Hälfte mit falschem Partner aus dem Kurs.
    func trueFalse(_ c: EnrichedCard, pool: [EnrichedCard]) -> Question? {
        let others = pool.filter { $0.card.id != c.card.id && AnswerJudge.norm($0.card.b) != AnswerJudge.norm(c.card.b) }
        let wrong = !others.isEmpty && chance() < 0.5
        let shownB = wrong ? others[rnd(others.count)].card.b : c.card.b
        var q = Question(t: .trueFalse, card: c)
        q.prompt = "Stimmt das?"
        q.subject = "\(c.card.a)  =  \(shownB)"
        q.opts = [McOption(id: "yes", text: "Stimmt"), McOption(id: "no", text: "Stimmt nicht")]
        q.correctID = wrong ? "no" : "yes"
        q.answer = wrong ? "Nein: \(c.card.a) = \(c.card.b)" : "Ja: \(c.card.a) = \(c.card.b)"
        return q
    }

    /// Einzelnes Wort aus Buchstaben legen (3 bis 12 Buchstaben), zwei Ablenk-Buchstaben dazu.
    func spell(_ c: EnrichedCard) -> Question? {
        let w = c.card.a.trimmingCharacters(in: .whitespaces)
        guard !w.contains(" "), w.count >= 3, w.count <= 12, w.allSatisfy({ $0.isLetter }) else { return nil }
        let letters = w.lowercased().map { String($0) }
        let extra = ["e", "a", "r", "s", "n", "t", "i", "o"].filter { !letters.contains($0) }.prefix(2)
        var q = Question(t: .spell, card: c)
        q.prompt = "Lege das Wort für „\(c.card.b)“"
        q.subject = c.card.b
        q.items = shuffle(letters + extra)
        q.answer = w.lowercased()
        return q
    }

    /// Genus/Artikel wählen (Latein m/f/n, Französisch le/la, Spanisch el/la, Italienisch il/la, Deutsch der/die/das).
    func gender(_ c: EnrichedCard) -> Question? {
        guard let g = c.card.gender, ["m", "f", "n"].contains(g) else { return nil }
        var opts: [McOption]
        switch subject {
        case "la": opts = [McOption(id: "m", text: "maskulin (m.)"), McOption(id: "f", text: "feminin (f.)"), McOption(id: "n", text: "neutrum (n.)")]
        case "fr": opts = [McOption(id: "m", text: "le"), McOption(id: "f", text: "la")]
        case "es": opts = [McOption(id: "m", text: "el"), McOption(id: "f", text: "la")]
        case "it": opts = [McOption(id: "m", text: "il"), McOption(id: "f", text: "la")]
        default: opts = [McOption(id: "m", text: "der"), McOption(id: "f", text: "die"), McOption(id: "n", text: "das")]
        }
        guard opts.contains(where: { $0.id == g }) else { return nil }
        var q = Question(t: .gender, card: c)
        q.prompt = subject == "la" ? "Welches Genus hat das Wort?" : "Welcher Artikel passt?"
        q.subject = Self.stripArticle(c.card.a).components(separatedBy: ",").first ?? c.card.a
        q.opts = opts
        q.correctID = g
        q.answer = opts.first(where: { $0.id == g })?.text ?? g
        return q
    }

    static func stripArticle(_ s: String) -> String {
        let low = s.lowercased()
        for art in ["der ", "die ", "das ", "le ", "la ", "l'", "les ", "un ", "une ", "el ", "los ", "las ", "il ", "lo ", "gli "] where low.hasPrefix(art) {
            return String(s.dropFirst(art.count))
        }
        return s
    }

    /// Genitiv (Latein) aus den Formen: „Gen. amici“ → Auswahl mit typischen falschen Endungen.
    func forms(_ c: EnrichedCard) -> Question? {
        guard subject == "la", let f = c.card.forms, f.hasPrefix("Gen. ") else { return nil }
        var gen = String(f.dropFirst(5)).trimmingCharacters(in: .whitespaces)
        let lemma = c.card.a.components(separatedBy: ",").first?.trimmingCharacters(in: .whitespaces) ?? c.card.a
        if gen.hasPrefix("-") {   // „-i“ → an den Stamm hängen
            let ending = String(gen.dropFirst())
            let stems: [(String, Int)] = [("us", 2), ("um", 2), ("a", 1), ("er", 0), ("es", 2), ("is", 2), ("o", 1)]
            var stem = lemma
            for (e, cut) in stems where lemma.hasSuffix(e) { stem = String(lemma.dropLast(cut)); break }
            gen = stem + ending
        }
        guard gen.count >= 2 else { return nil }
        let base = String(gen.dropLast(gen.hasSuffix("is") || gen.hasSuffix("ae") || gen.hasSuffix("ei") || gen.hasSuffix("us") ? 2 : 1))
        var cand = [gen] + ["i", "ae", "is", "us", "ei", "um"].map { base + $0 }
        var seen = Set<String>()
        cand = cand.filter { seen.insert($0).inserted && $0 != lemma }
        let wrong = Array(shuffle(Array(cand.dropFirst())).prefix(3))
        var q = Question(t: .forms, card: c)
        q.prompt = "Wie lautet der Genitiv Singular?"
        q.subject = lemma
        q.opts = shuffle(([gen] + wrong).enumerated().map { McOption(id: "o\($0.offset)", text: $0.element) })
        q.correctID = q.opts.first(where: { $0.text == gen })?.id
        q.answer = gen
        return q.correctID == nil ? nil : q
    }

    /// Eine Stammform fehlt (nicht die erste): tippen.
    func parts(_ c: EnrichedCard) -> Question? {
        guard let p = c.card.parts, p.count >= 3 else { return nil }
        let k = 1 + rnd(p.count - 1)
        var shown = p
        shown[k] = "____"
        var q = Question(t: .parts, card: c)
        q.prompt = "Ergänze die fehlende Stammform (\(c.card.b))"
        q.subject = shown.joined(separator: ", ")
        q.answer = p[k]
        return q
    }

    /// Stammformen in die richtige Reihenfolge bringen.
    func partsOrder(_ c: EnrichedCard) -> Question? {
        guard let p = c.card.parts, p.count >= 3 else { return nil }
        var q = Question(t: .order, card: c)
        q.prompt = "Bring die Stammformen in die richtige Reihenfolge (\(c.card.b))"
        q.answers = p
        var items = shuffle(p)
        if items == p { items = Array(p.reversed()) }
        q.items = items
        return q
    }

    /// Zwei Gruppen nach Wortart oder Genus.
    func sort(_ cs: [EnrichedCard]) -> Question? {
        // nach Wortart
        var byPos: [String: [EnrichedCard]] = [:]
        for c in cs { if let p = c.card.pos, p != "Ausdruck" { byPos[p, default: []].append(c) } }
        let posGroups = byPos.filter { $0.value.count >= 2 }.sorted { $0.value.count > $1.value.count }
        var groups: [(String, [EnrichedCard])] = []
        if posGroups.count >= 2 { groups = [(posGroups[0].key, posGroups[0].value), (posGroups[1].key, posGroups[1].value)] }
        else {
            var byG: [String: [EnrichedCard]] = [:]
            for c in cs { if let g = c.card.gender { byG[g, default: []].append(c) } }
            let gg = byG.filter { $0.value.count >= 2 }.sorted { $0.key < $1.key }
            if gg.count >= 2 {
                let name: (String) -> String = { g in g == "m" ? "maskulin" : (g == "f" ? "feminin" : "neutrum") }
                groups = [(name(gg[0].key), gg[0].value), (name(gg[1].key), gg[1].value)]
            }
        }
        guard groups.count == 2, let anchor = groups[0].1.first else { return nil }
        let a = Array(shuffle(groups[0].1).prefix(3)), b = Array(shuffle(groups[1].1).prefix(3))
        var q = Question(t: .sort, card: anchor)
        q.prompt = "Sortiere in die richtige Gruppe"
        q.groups = [groups[0].0, groups[1].0]
        let pairs = shuffle(a.map { ($0.card.a, groups[0].0) } + b.map { ($0.card.a, groups[1].0) })
        q.items = pairs.map { $0.0 }
        q.answers = pairs.map { $0.1 }
        return q
    }

    /// Drei gleiche Wortarten und eine andere.
    func oddOne(_ cs: [EnrichedCard]) -> Question? {
        var byPos: [String: [EnrichedCard]] = [:]
        for c in cs { if let p = c.card.pos, p != "Ausdruck" { byPos[p, default: []].append(c) } }
        guard let main = byPos.filter({ $0.value.count >= 3 }).max(by: { $0.value.count < $1.value.count }),
              let odd = cs.first(where: { $0.card.pos != nil && $0.card.pos != main.key && $0.card.pos != "Ausdruck" }) else { return nil }
        let three = Array(shuffle(main.value).prefix(3))
        var q = Question(t: .oddOne, card: odd)
        q.prompt = "Was passt nicht zu den anderen?"
        q.opts = shuffle((three + [odd]).map { McOption(id: $0.card.id, text: $0.card.a) })
        q.correctID = odd.card.id
        q.answer = "\(odd.card.a) ist \(odd.card.pos ?? "anders"), die anderen sind \(main.key)"
        return q
    }

    /// Mathe: Vorderseite ist eine Rechnung, Rückseite eine Zahl.
    func numeric(_ c: EnrichedCard) -> Question? {
        guard NumberJudge.value(c.card.b) != nil else { return nil }
        let hasMath = c.card.a.contains(where: { "+-−×·*/:=^√%".contains($0) }) || c.card.a.contains(where: { $0.isNumber })
        guard hasMath else { return nil }
        var q = Question(t: .numeric, card: c)
        q.prompt = "Rechne aus"
        q.subject = c.card.a
        q.answer = c.card.b
        return q
    }

    /// Wissen: Begriff in eigenen Worten erklären.
    func explain(_ c: EnrichedCard) -> Question? {
        guard c.card.b.count >= 12 else { return nil }
        var q = Question(t: .explain, card: c)
        q.prompt = "Erkläre in eigenen Worten"
        q.subject = c.card.a
        q.answer = c.card.b
        return q
    }

    // MARK: Extras für eine Lektion

    /// Fachgerechte Zusatzaufgaben aus den Karten (ohne KI).
    func extras(_ cards: [EnrichedCard], pool: [EnrichedCard]) -> [Question] {
        let ok = allowed
        var cs = shuffle(cards)
        if let fp = prefs.focusPos {
            let focus = cs.filter { $0.card.pos == fp }
            cs = focus + cs.filter { $0.card.pos != fp }
        }
        var out: [Question] = []
        for (i, c) in cs.enumerated() {
            if ok.contains(.gender), let q = gender(c), i % 2 == 0 || prefs.boost.contains(.gender) { out.append(q) }
            if ok.contains(.forms), let q = forms(c) { out.append(q) }
            if ok.contains(.parts), c.card.parts != nil {
                if i % 2 == 0 || prefs.boost.contains(.parts), let q = parts(c) { out.append(q) }
                else if ok.contains(.order), let q = partsOrder(c) { out.append(q) }
            }
            if ok.contains(.numeric), let q = numeric(c) { out.append(q) }
            if ok.contains(.explain), cardsKind == .qa || subject == "de", i < 2 || prefs.boost.contains(.explain), let q = explain(c) { out.append(q) }
        }
        if ok.contains(.trueFalse), let c = cs.first, let q = trueFalse(c, pool: pool) { out.append(q) }
        if ok.contains(.spell) {
            for c in cs.prefix(prefs.boost.contains(.spell) ? 3 : 1) { if let q = spell(c) { out.append(q) } }
        }
        if ok.contains(.sort), let q = sort(pool.count >= cards.count ? pool : cards) { out.append(q) }
        if ok.contains(.oddOne), let q = oddOne(pool.count >= cards.count ? pool : cards) { out.append(q) }
        return out
    }

    /// Aus Grundlektion und Zusatzaufgaben eine Lektion mit min...max Aufgaben (Einführung bleibt vorn).
    func compose(base: [Question], extras: [Question]) -> [Question] {
        let minC = prefs.easier ? 8 : prefs.minCount
        let maxC = prefs.easier ? min(prefs.maxCount, 12) : prefs.maxCount
        var intro: [Question] = [], rest: [Question] = []
        for q in base { if q.t == .intro && intro.isEmpty { intro.append(q) } else { rest.append(q) } }
        // Erkennen zuerst, dann Bilden: Auswahl/Hören vorn, Schreiben/Sprechen/Erklären hinten
        let early = rest.filter { $0.t == .mc && $0.dir != "cz" || $0.t == .match }
        var late = rest.filter { !($0.t == .mc && $0.dir != "cz" || $0.t == .match) }
        let boosted = extras.filter { prefs.boost.contains(TaskKind.of($0)) }
        let normal = extras.filter { !prefs.boost.contains(TaskKind.of($0)) }
        var ex = boosted + normal
        // Zusatzaufgaben gleichmäßig in die zweite Hälfte mischen
        var mixed: [Question] = []
        while !late.isEmpty || !ex.isEmpty {
            if !ex.isEmpty { mixed.append(ex.removeFirst()) }
            if !late.isEmpty { mixed.append(late.removeFirst()) }
        }
        var all = intro + early + mixed
        // Zu lang: von den häufigsten Arten kürzen (nie die Einführung)
        while all.count > maxC {
            var count: [TaskKind: Int] = [:]
            for q in all.dropFirst(intro.count) { count[TaskKind.of(q), default: 0] += 1 }
            guard let most = count.filter({ !prefs.boost.contains($0.key) || count.count == 1 }).max(by: { $0.value < $1.value })?.key ?? count.max(by: { $0.value < $1.value })?.key,
                  let idx = all.lastIndex(where: { TaskKind.of($0) == most && $0.t != .intro }) else { break }
            all.remove(at: idx)
        }
        // Zu kurz: Auswahl in die andere Richtung nachlegen
        var k = 0
        let cards = base.compactMap { $0.card }
        while all.count < minC && !cards.isEmpty && k < 30 {
            let c = cards[k % cards.count]
            if let tf = trueFalse(c, pool: cards) { all.append(tf) } else { all.append(Question(t: .type, card: c)) }
            k += 1
        }
        return all
    }

    // MARK: KI-Aufgaben

    /// Auftrag an die KI: bis zu `count` Aufgaben der erlaubten Arten aus den Karten (und Merksätzen).
    func aiPrompt(cards: [EnrichedCard], count: Int, subjectName: String, level: String, wishes: [String]) -> [ChatMessage] {
        let kinds = TaskKind.available(subject: subject, kind: cardsKind ?? .vocab)
            .filter { [.trueFalse, .forms, .parts, .gender, .order, .numeric, .sort, .explain, .oddOne].contains($0) && !prefs.avoid.contains($0) }
        let list = cards.enumerated().map { i, c in
            var extra: [String] = []
            if let p = c.card.pos { extra.append(p) }
            if let g = c.card.gender { extra.append("Genus " + g) }
            if let f = c.card.forms { extra.append(f) }
            if let p = c.card.parts { extra.append("Stammformen " + p.joined(separator: ", ")) }
            return "\(i)\t\(c.card.a)\t\(c.card.b)" + (extra.isEmpty ? "" : "\t(" + extra.joined(separator: "; ") + ")")
        }.joined(separator: "\n")
        let factList = facts.prefix(8).map { "- \($0.term): \($0.info)" }.joined(separator: "\n")
        let system = """
        Du baust Übungsaufgaben für Schüler. Fach: \(subjectName). Niveau: \(level.isEmpty ? "Schule" : level).
        Erlaubte Arten: \(kinds.map { "\($0.rawValue) (\($0.aiHint))" }.joined(separator: "; ")).
        Antworte NUR mit JSON: {"tasks":[…]}. Formate:
        trueFalse: {"type":"trueFalse","card":0,"statement":"…","answer":true}
        forms|gender|oddOne: {"type":"forms","card":0,"prompt":"…","options":["…","…","…"],"answer":"…"}
        parts|numeric|explain: {"type":"parts","card":0,"prompt":"…","answer":"…"}
        order: {"type":"order","card":0,"prompt":"…","items":["erstes","zweites","drittes"]} (items in RICHTIGER Reihenfolge)
        sort: {"type":"sort","card":0,"prompt":"…","groups":["A","B"],"items":[{"text":"…","group":"A"}]}
        Regeln: nur Inhalte aus den Karten und Merksätzen; jede Aufgabe eindeutig lösbar; deutsch formulieren; "card" = Index der Karte, um die es geht.
        """
        let user = """
        Baue \(count) abwechslungsreiche Aufgaben.\(wishes.isEmpty ? "" : " Wünsche des Schülers: " + wishes.joined(separator: "; ") + ".")
        Karten (Index, Vorderseite, Rückseite, Angaben):
        \(list)
        \(factList.isEmpty ? "" : "Merksätze:\n" + factList)
        """
        return [ChatMessage(.system, system), ChatMessage(.user, user)]
    }

    /// KI-Antwort prüfen und in Aufgaben verwandeln. Unvollständige oder mehrdeutige Aufgaben fallen weg.
    func parseAI(_ reply: String, cards: [EnrichedCard]) -> [Question] {
        guard !cards.isEmpty, let obj = CourseJSON.extractJSON(from: reply) else { return [] }
        let list: [[String: Any]]
        if let d = obj as? [String: Any], let t = d["tasks"] as? [[String: Any]] { list = t }
        else if let t = obj as? [[String: Any]] { list = t }
        else { return [] }
        var out: [Question] = []
        func str(_ v: Any?) -> String? {
            if let s = v as? String { let t = s.trimmingCharacters(in: .whitespacesAndNewlines); return t.isEmpty ? nil : t }
            if let n = v as? NSNumber { return n.stringValue }
            return nil
        }
        for t in list.prefix(12) {
            guard let type = str(t["type"]) else { continue }
            let ci = (t["card"] as? Int) ?? Int(str(t["card"]) ?? "") ?? 0
            let card = cards[max(0, min(cards.count - 1, ci))]
            let prompt = str(t["prompt"]) ?? ""
            var q: Question
            switch type {
            case "trueFalse":
                guard let st = str(t["statement"]) else { continue }
                let yes: Bool
                if let b = t["answer"] as? Bool { yes = b } else if let s = str(t["answer"])?.lowercased() { yes = ["true", "ja", "stimmt", "richtig"].contains(s) } else { continue }
                q = Question(t: .trueFalse, card: card)
                q.prompt = prompt.isEmpty ? "Stimmt das?" : prompt
                q.subject = st
                q.opts = [McOption(id: "yes", text: "Stimmt"), McOption(id: "no", text: "Stimmt nicht")]
                q.correctID = yes ? "yes" : "no"
                q.answer = yes ? "Ja, das stimmt." : "Nein, das stimmt nicht."
            case "forms", "gender", "oddOne":
                guard let opts = (t["options"] as? [Any])?.compactMap({ str($0) }), let ans = str(t["answer"]),
                      opts.count >= 2, opts.count <= 5, Set(opts.map { AnswerJudge.norm($0) }).count == opts.count,
                      let hit = opts.firstIndex(where: { AnswerJudge.norm($0) == AnswerJudge.norm(ans) }), !prompt.isEmpty else { continue }
                q = Question(t: type == "forms" ? .forms : (type == "gender" ? .gender : .oddOne), card: card)
                q.prompt = prompt
                q.subject = type == "oddOne" ? "" : (str(t["word"]) ?? "")
                q.opts = opts.enumerated().map { McOption(id: "o\($0.offset)", text: $0.element) }
                q.correctID = "o\(hit)"
                q.answer = opts[hit]
            case "parts", "numeric", "explain":
                guard let ans = str(t["answer"]), !prompt.isEmpty else { continue }
                if type == "numeric" && NumberJudge.value(ans) == nil { continue }
                q = Question(t: type == "parts" ? .parts : (type == "numeric" ? .numeric : .explain), card: card)
                q.prompt = type == "numeric" ? "Rechne aus" : (type == "explain" ? "Erkläre in eigenen Worten" : "Ergänze")
                q.subject = prompt
                q.answer = ans
            case "order":
                guard let items = (t["items"] as? [Any])?.compactMap({ str($0) }), items.count >= 3, items.count <= 6,
                      Set(items).count == items.count else { continue }
                q = Question(t: .order, card: card)
                q.prompt = prompt.isEmpty ? "Bring in die richtige Reihenfolge" : prompt
                q.answers = items
                var sh = shuffle(items)
                if sh == items { sh = Array(items.reversed()) }
                q.items = sh
            case "sort":
                guard let groups = (t["groups"] as? [Any])?.compactMap({ str($0) }), groups.count == 2,
                      let raw = t["items"] as? [[String: Any]] else { continue }
                let pairs = raw.compactMap { d -> (String, String)? in
                    guard let tx = str(d["text"]), let gr = str(d["group"]), groups.contains(gr) else { return nil }
                    return (tx, gr)
                }
                guard pairs.count >= 4, pairs.count <= 8, Set(pairs.map { $0.1 }).count == 2 else { continue }
                let sh = shuffle(pairs)
                q = Question(t: .sort, card: card)
                q.prompt = prompt.isEmpty ? "Sortiere in die richtige Gruppe" : prompt
                q.groups = groups
                q.items = sh.map { $0.0 }
                q.answers = sh.map { $0.1 }
            default:
                continue
            }
            if prefs.avoid.contains(TaskKind.of(q)) { continue }
            q.fromAI = true
            out.append(q)
        }
        return out
    }
}
