import Foundation

// ============================================================================
// Wortschatz-Format: wie ein Wort in einem Kurs gespeichert wird.
// Gespeichert wird nur, was es gibt: Wortart, Bedeutungen und je Sprache die Formen, die man dort lernt.
// Was es bei einem Wort nicht gibt (z. B. kein Genitiv bei „hodie“), steht nicht drin, wird nie abgefragt und nie erfunden.
// Kein Semikolon und keine Sammel-Zeichenkette: jede Bedeutung und jede Form ist ein eigener Eintrag.
//
// Sprachen: Latein (la), Altgriechisch (grc), Englisch (en), Spanisch (es), Französisch (fr), Italienisch (it), Portugiesisch (pt).
// Reine Logik ohne Oberfläche, läuft im Linux-Test.
// ============================================================================

/// Ein Wort mit allen Formen, die es gibt.
struct Lexeme: Codable, Hashable {
    var pos: String                    // noun, verb, adj, adv, prep, conj, pron, num, interj, other
    var meaning: [String]              // Bedeutungen (Deutsch), jede für sich, ohne Semikolon
    var nomSg: String? = nil           // Nomen: Nominativ Singular
    var gender: String? = nil          // Nomen: m, f, n
    var gen: String? = nil             // Nomen: Genitiv Singular (Latein, Altgriechisch)
    var plural: String? = nil          // Nomen: Plural (englisch, spanisch, französisch, italienisch, portugiesisch)
    var inf: String? = nil             // Verb: Infinitiv
    var pres1: String? = nil           // Verb: 1. Person Singular Präsens
    var perf1: String? = nil           // Verb Latein: 1. Person Singular Perfekt
    var aor1: String? = nil            // Verb Altgriechisch: 1. Person Singular Aorist
    var past: String? = nil            // Verb Englisch: Simple Past
    var pret1: String? = nil           // Verb Spanisch, Portugiesisch: 1. Person Singular Pretérito
    var pp: String? = nil              // Verb: Partizip Perfekt (en, es, fr, it, pt)
    var adj: [String]? = nil           // Adjektiv: Latein/Griechisch m, f, n · Englisch Grundform, Komparativ, Superlativ · sonst m, f
    var word: String? = nil            // alles ohne Beugung (Adverb, Präposition …) und Begriffe aus Wissens-Kursen

    /// Das Wort, das auf der Karte steht und das man tippt.
    func headword(lang: String) -> String {
        switch pos {
        case "noun": return nomSg ?? word ?? ""
        case "verb":
            if lang == "la" || lang == "grc" { return pres1 ?? inf ?? word ?? "" }
            return inf ?? pres1 ?? word ?? ""
        case "adj": return adj?.first ?? word ?? ""
        default: return word ?? nomSg ?? ""
        }
    }
}

/// Eine Form, nach der gefragt werden kann.
struct LexiconField: Hashable {
    var key: String            // Schlüssel in Lexeme
    var label: String          // wie in der Frage genannt, z. B. „Genitiv Singular“
    var index: Int? = nil      // bei adj: Stelle in der Liste
}

/// Welche Formen es in welcher Sprache und Wortart gibt (die Quelle für Prüfung, Fragen und den Kursbauer-Skill).
enum LexiconSpec {
    static let languages: [(id: String, name: String)] = [
        ("la", "Latein"), ("grc", "Altgriechisch"), ("en", "Englisch"), ("es", "Spanisch"),
        ("fr", "Französisch"), ("it", "Italienisch"), ("pt", "Portugiesisch")
    ]
    static let positions: [String] = ["noun", "verb", "adj", "adv", "prep", "conj", "pron", "num", "interj", "other"]
    static let genders: [String: [String]] = [
        "la": ["m", "f", "n"], "grc": ["m", "f", "n"], "en": [], "es": ["m", "f"],
        "fr": ["m", "f"], "it": ["m", "f"], "pt": ["m", "f"]
    ]

    /// Formen je Sprache und Wortart (ohne Bedeutung und Grundwort, die immer abgefragt werden).
    static func fields(lang: String, pos: String) -> [LexiconField] {
        switch (lang, pos) {
        case ("la", "noun"), ("grc", "noun"):
            return [LexiconField(key: "gender", label: "Genus"), LexiconField(key: "gen", label: "Genitiv Singular")]
        case ("la", "verb"):
            return [LexiconField(key: "inf", label: "Infinitiv"), LexiconField(key: "perf1", label: "1. Person Singular Perfekt")]
        case ("grc", "verb"):
            return [LexiconField(key: "inf", label: "Infinitiv"), LexiconField(key: "aor1", label: "1. Person Singular Aorist")]
        case ("la", "adj"), ("grc", "adj"):
            return [LexiconField(key: "adj", label: "maskulin", index: 0), LexiconField(key: "adj", label: "feminin", index: 1), LexiconField(key: "adj", label: "neutrum", index: 2)]
        case ("en", "noun"):
            return [LexiconField(key: "plural", label: "Plural")]
        case ("en", "verb"):
            return [LexiconField(key: "past", label: "Simple Past"), LexiconField(key: "pp", label: "Past Participle")]
        case ("en", "adj"):
            return [LexiconField(key: "adj", label: "Komparativ", index: 1), LexiconField(key: "adj", label: "Superlativ", index: 2)]
        case ("es", "noun"), ("fr", "noun"), ("it", "noun"), ("pt", "noun"):
            return [LexiconField(key: "gender", label: "Genus"), LexiconField(key: "plural", label: "Plural")]
        case ("es", "verb"), ("pt", "verb"):
            return [LexiconField(key: "pres1", label: "1. Person Singular Präsens"), LexiconField(key: "pret1", label: "1. Person Singular Pretérito"), LexiconField(key: "pp", label: "Partizip Perfekt")]
        case ("fr", "verb"), ("it", "verb"):
            return [LexiconField(key: "pres1", label: "1. Person Singular Präsens"), LexiconField(key: "pp", label: "Partizip Perfekt")]
        case ("es", "adj"), ("fr", "adj"), ("it", "adj"), ("pt", "adj"):
            return [LexiconField(key: "adj", label: "feminin", index: 1)]
        default:
            return []
        }
    }

    /// Wert einer Form, nil wenn es sie bei diesem Wort nicht gibt.
    static func value(_ l: Lexeme, _ f: LexiconField) -> String? {
        func clean(_ s: String?) -> String? {
            guard let t = s?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return nil }
            return t
        }
        switch f.key {
        case "gender": return clean(l.gender)
        case "gen": return clean(l.gen)
        case "plural": return clean(l.plural)
        case "inf": return clean(l.inf)
        case "pres1": return clean(l.pres1)
        case "perf1": return clean(l.perf1)
        case "aor1": return clean(l.aor1)
        case "past": return clean(l.past)
        case "pret1": return clean(l.pret1)
        case "pp": return clean(l.pp)
        case "nomSg": return clean(l.nomSg)
        case "adj":
            guard let a = l.adj, let i = f.index, i < a.count else { return nil }
            return clean(a[i])
        default: return nil
        }
    }

    // MARK: Prüfen

    private static let forbidden: [Character] = [";", "•", "·", "▪", "‣", "◦", "\n"]

    /// Fehlertext (deutsch) oder nil. lang = Sprach-Kürzel des Kurses.
    static func problem(_ l: Lexeme, id: String, lang: String) -> String? {
        let name = "Wort \(id)"
        if !positions.contains(l.pos) { return "\(name): unbekannte Wortart „\(l.pos)“." }
        if l.meaning.map({ $0.trimmingCharacters(in: .whitespacesAndNewlines) }).filter({ !$0.isEmpty }).isEmpty {
            return "\(name): „meaning“ ist leer."
        }
        let all: [String] = l.meaning + [l.nomSg, l.gen, l.plural, l.inf, l.pres1, l.perf1, l.aor1, l.past, l.pret1, l.pp, l.word].compactMap { $0 } + (l.adj ?? [])
        if all.contains(where: { s in s.contains(where: { forbidden.contains($0) }) }) {
            return "\(name): kein Semikolon, Aufzählungszeichen oder Zeilenumbruch erlaubt, jede Angabe ist ein eigener Eintrag."
        }
        if l.headword(lang: lang).trimmingCharacters(in: .whitespaces).isEmpty {
            return "\(name): es fehlt das Wort selbst (nomSg, inf/pres1, adj oder word)."
        }
        if let g = l.gender, !g.isEmpty {
            let ok = genders[lang] ?? ["m", "f", "n"]
            if !ok.contains(g) { return "\(name): Genus „\(g)\" gibt es in dieser Sprache nicht." }
        }
        if let a = l.adj, a.count > 3 || a.isEmpty { return "\(name): „adj“ hat 1 bis 3 Einträge." }
        return nil
    }

    // MARK: Karte

    /// Karte für die App: a = das Wort, b = Bedeutungen mit Komma, gender/forms/parts für die Anzeige.
    static func card(id: String, _ l: Lexeme, lang: String) -> Card {
        let b = l.meaning.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }.joined(separator: ", ")
        var c = Card(id: id, a: l.headword(lang: lang), b: b)
        c.lex = l
        c.pos = posName(l.pos)
        c.gender = l.gender
        if let g = l.gen { c.forms = g } else if let p = l.plural { c.forms = p }
        if l.pos == "verb" {
            let parts: [String?] = lang == "la" ? [l.pres1, l.inf, l.perf1]
                : lang == "grc" ? [l.pres1, l.inf, l.aor1]
                : lang == "en" ? [l.inf, l.past, l.pp]
                : [l.inf, l.pres1, l.pret1, l.pp]
            let list = parts.compactMap { $0 }.filter { !$0.isEmpty }
            if list.count >= 2 { c.parts = list }
        }
        if l.pos == "adj", let a = l.adj, a.count > 1 { c.forms = a.joined(separator: ", ") }
        return c
    }

    static func posName(_ p: String) -> String {
        switch p {
        case "noun": return "Nomen"
        case "verb": return "Verb"
        case "adj": return "Adjektiv"
        case "adv": return "Adverb"
        case "prep": return "Präposition"
        case "conj": return "Konjunktion"
        case "pron": return "Pronomen"
        case "num": return "Zahl"
        case "interj": return "Ausruf"
        default: return "Ausdruck"
        }
    }
}

/// Aufgaben zu allen Formen eines Kurses, fertig als AuthoredTask (Wörter-Markierung inklusive, damit Schwächen stimmen).
enum LexiconTasks {

    /// Zwei Aufgaben je vorhandener Form: Auswahl (nur wenn es echte falsche Antworten aus anderen Wörtern gibt) und Eintippen.
    /// Nichts wird erfunden: falsche Antworten stammen aus denselben Formen anderer Wörter des Kurses.
    static func make(cards: [Card], lang: String, character: String? = nil, unitFor: (String) -> String? = { _ in nil }) -> [AuthoredTask] {
        var out: [AuthoredTask] = []
        // Form-Werte aller Wörter je Wortart und Schlüssel für falsche Antworten
        func pool(_ f: LexiconField, pos: String, except id: String) -> [String] {
            var seen = Set<String>()
            var r: [String] = []
            for c in cards where c.id != id {
                guard let l = c.lex, l.pos == pos, let v = LexiconSpec.value(l, f) else { continue }
                let k = AnswerJudge.norm(v)
                if seen.insert(k).inserted { r.append(v) }
            }
            return r
        }
        for c in cards {
            guard let l = c.lex else { continue }
            let head = l.headword(lang: lang)
            if head.isEmpty { continue }
            for f in LexiconSpec.fields(lang: lang, pos: l.pos) {
                guard let v = LexiconSpec.value(l, f) else { continue }
                let slug = "\(f.key)\(f.index.map { String($0) } ?? "")"
                let question = f.key == "gender" ? "Welches Genus hat „\(head)“?" : "\(f.label) von „\(head)“?"
                if f.key == "gender" {
                    let opts = LexiconSpec.genders[lang] ?? []
                    if opts.count >= 2, opts.contains(v) {
                        var t = AuthoredTask(id: "lx-\(c.id)-\(slug)-c", type: "gender", words: [c.id])
                        t.prompt = question
                        t.subject = head
                        t.options = opts
                        t.answer = v
                        t.character = character
                        t.unit = unitFor(c.id)
                        out.append(t)
                    }
                    continue
                }
                let wrong = pool(f, pos: l.pos, except: c.id).filter { AnswerJudge.norm($0) != AnswerJudge.norm(v) }
                if wrong.count >= 2 {
                    // fest verteilt statt zufällig, damit der Kurs bei jedem Import gleich bleibt
                    let start = abs(c.id.hashValue) % wrong.count
                    var picks: [String] = []
                    var i = 0
                    while picks.count < min(3, wrong.count) { picks.append(wrong[(start + i) % wrong.count]); i += 1 }
                    var t = AuthoredTask(id: "lx-\(c.id)-\(slug)-c", type: "forms", words: [c.id])
                    t.prompt = question
                    t.subject = head
                    t.options = picks + [v]
                    t.answer = v
                    t.character = character
                    t.unit = unitFor(c.id)
                    t.level = 1
                    out.append(t)
                }
                var w = AuthoredTask(id: "lx-\(c.id)-\(slug)-w", type: "write", words: [c.id])
                w.prompt = question
                w.subject = head
                w.answer = v
                w.character = character
                w.unit = unitFor(c.id)
                w.level = 2
                out.append(w)
            }
        }
        return out
    }
}
