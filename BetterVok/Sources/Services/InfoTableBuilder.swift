import Foundation

// ============================================================================
// Info-Tabelle (v3): aus allen Karten eines Kurses eine ordentliche, sortierte Tabelle mit Wortart, Formen, Genus,
// Stammformen und Hinweisen, dazu Wissens-Einträge (Regeln, Definitionen, Formeln).
//  - Regeln erkennen schon ohne KI: „amicus, -i m.“, „bonus, a, um“, „amare, amo, amavi, amatum“, „go – went – gone“,
//    „der/die/das …“, „le/la …“, „to …“.
//  - Mit KI: eine Anfrage je bis zu 40 Karten, Antwort als kleines JSON; die KI darf Lesefehler verbessern.
// Reihenfolge = Reihenfolge der Vorlage (Einheit, dann Zeile). Die Ansicht kann zusätzlich A–Z und nach Wortart sortieren.
// ============================================================================

enum InfoSort: String, CaseIterable, Identifiable {
    case source, alpha, pos
    var id: String { rawValue }
    var title: String {
        switch self { case .source: return "Wie im Buch"; case .alpha: return "A–Z"; case .pos: return "Wortart" }
    }
}

enum InfoTableBuilder {

    // MARK: Spalten je Fach

    static func columns(subject: String, subjectName: String, kind: CourseKind) -> [String] {
        switch subject {
        case "la": return ["Latein", "Deutsch", "Wortart", "Formen", "Genus", "Hinweis"]
        case "en", "fr", "es", "it": return [subjectName, "Deutsch", "Wortart", "Formen", "Hinweis"]
        case "ma": return ["Aufgabe / Begriff", "Lösung / Erklärung", "Hinweis"]
        case "de": return ["Begriff", "Erklärung", "Wortart", "Hinweis"]
        default: return kind == .vocab ? [subjectName, "Deutsch", "Wortart", "Hinweis"] : ["Begriff", "Erklärung", "Hinweis"]
        }
    }

    // MARK: Regeln ohne KI

    static let prepositionsDE: Set<String> = ["in", "an", "auf", "mit", "von", "zu", "für", "über", "unter", "vor", "hinter", "neben", "zwischen", "durch", "gegen", "ohne", "um", "aus", "bei", "nach", "seit"]

    /// Wörter einer Angabe wie „go – went – gone“ oder „amare, amo, amavi, amatum“.
    static func splitParts(_ s: String) -> [String] {
        var t = s
        for sep in ["–", "—", " - ", "/", ";"] { t = t.replacingOccurrences(of: sep, with: ",") }
        return t.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }

    /// Erkennt Wortart, Genus, Formen und Stammformen aus dem Text der Karte.
    static func rules(_ card: Card, subject: String) -> (pos: String?, gender: String?, forms: String?, parts: [String]?) {
        let a = card.a.trimmingCharacters(in: .whitespaces)
        let b = card.b.trimmingCharacters(in: .whitespaces)
        let la = a.lowercased()
        var pos: String? = nil, gender: String? = nil, forms: String? = nil, parts: [String]? = nil

        if subject == "la" {
            let p = splitParts(a)
            // Genus am Ende: „amicus, -i m.“ / „res, rei f“
            if let last = la.split(separator: " ").last {
                let g = last.trimmingCharacters(in: CharacterSet(charactersIn: ".()"))
                if ["m", "f", "n"].contains(g) && p.count >= 2 {
                    gender = g; pos = "Nomen"
                    let genitive = p[1].split(separator: " ").first.map(String.init) ?? ""
                    if !genitive.isEmpty { forms = "Gen. " + genitive.trimmingCharacters(in: CharacterSet(charactersIn: ".")) }
                }
            }
            // Adjektiv: „bonus, a, um“ / „fortis, e“
            if pos == nil && p.count >= 2 && ["a", "-a", "e", "-e"].contains(p[1].lowercased()) {
                pos = "Adjektiv"; forms = p.dropFirst().joined(separator: ", ")
            }
            // Verb: Infinitiv auf -re oder Formen wie „amo, amavi, amatum“
            if pos == nil && p.count >= 3 && p.allSatisfy({ !$0.contains(" ") || $0.split(separator: " ").count <= 2 }) &&
                (p[0].hasSuffix("re") || p[0].hasSuffix("o") || p[0].hasSuffix("or")) {
                pos = "Verb"; parts = p
            }
            if pos == nil && la.hasSuffix("re") && !la.contains(" ") { pos = "Verb" }
        } else if subject == "en" {
            let p = splitParts(a)
            if p.count == 3 && p.allSatisfy({ !$0.contains(" ") || $0.lowercased().hasPrefix("to ") }) {
                pos = "Verb"; parts = p
            } else if la.hasPrefix("to ") {
                pos = "Verb"
            } else if la.hasPrefix("a ") || la.hasPrefix("an ") || la.hasPrefix("the ") {
                pos = "Nomen"
            } else if la.hasSuffix("ly") && !la.contains(" ") {
                pos = "Adverb"
            }
        } else if subject == "fr" || subject == "es" || subject == "it" {
            let arts: [(String, String)] = [("le ", "m"), ("la ", "f"), ("un ", "m"), ("une ", "f"), ("el ", "m"), ("los ", "m"), ("las ", "f"), ("il ", "m"), ("lo ", "m"), ("gli ", "m"), ("le ", "f")]
            for (art, g) in arts where la.hasPrefix(art) { gender = g; pos = "Nomen"; break }
            if pos == nil, la.hasSuffix("er") || la.hasSuffix("ir") || la.hasSuffix("re") || la.hasSuffix("ar"), !la.contains(" ") { pos = "Verb" }
        }
        // Deutsches Genus aus der Übersetzung (hilft bei Artikel-Aufgaben in Deutsch)
        if subject == "de" || pos == nil {
            let lb = (subject == "de" ? la : b.lowercased())
            if lb.hasPrefix("der ") { if subject == "de" { gender = "m" }; pos = pos ?? "Nomen" }
            else if lb.hasPrefix("die ") { if subject == "de" { gender = "f" }; pos = pos ?? "Nomen" }
            else if lb.hasPrefix("das ") { if subject == "de" { gender = "n" }; pos = pos ?? "Nomen" }
            else if subject != "ma", prepositionsDE.contains(lb) { pos = pos ?? "Präposition" }
        }
        if pos == nil && a.split(separator: " ").count >= 3 { pos = "Ausdruck" }
        return (pos, gender, forms, parts)
    }

    // MARK: Tabelle bauen

    /// Tabelle nur aus Regeln (ohne KI). Reihenfolge = Einheit, dann Karte.
    static func fromCourse(_ course: Course, subjectName: String, analysis: [String]) -> InfoTable {
        var t = InfoTable()
        t.columns = columns(subject: course.subj, subjectName: subjectName, kind: course.kind)
        t.analysis = analysis
        var order = 0
        for u in course.units {
            for c in u.cards {
                let r = rules(c, subject: course.subj)
                t.rows.append(InfoRow(id: "r\(order)", cardID: c.id, unit: u.title, order: order, a: c.a, b: c.b,
                                      pos: c.pos ?? r.pos, gender: c.gender ?? r.gender, forms: c.forms ?? r.forms, parts: c.parts ?? r.parts,
                                      note: nil, example: c.ex?.first, exampleTr: (c.ex?.count ?? 0) > 1 ? c.ex?[1] : nil))
                order += 1
            }
        }
        return t
    }

    /// Prompt für die KI: Zeilen mit Index, Steckbrief der Analysen, Ausschnitt der Lesung.
    static func prompt(rows: [InfoRow], subjectName: String, subject: String, briefing: String, sourceText: String) -> [ChatMessage] {
        let list = rows.enumerated().map { i, r in "\(i)\t\(r.unit)\t\(r.a)\t\(r.b)" }.joined(separator: "\n")
        let fieldsHelp: String
        switch subject {
        case "la": fieldsHelp = "pos (Nomen, Verb, Adjektiv, Adverb, Präposition, Konjunktion, Pronomen, Ausdruck), gender (m/f/n bei Nomen), forms (Nomen: Genitiv, z. B. \"amici\"; Adjektiv: \"a, um\"), parts (Verb: Stammformen als Liste, z. B. [\"amare\",\"amo\",\"amavi\",\"amatum\"]), note (z. B. \"o-Deklination\", \"a-Konjugation\")"
        case "en": fieldsHelp = "pos, forms (Plural oder Steigerung, wenn unregelmäßig), parts (unregelmäßige Verben: [\"go\",\"went\",\"gone\"]), note (z. B. \"britisch\", \"Phrasal Verb\")"
        case "fr", "es", "it": fieldsHelp = "pos, gender (m/f bei Nomen), forms (Plural/weibliche Form, wenn besonders), note"
        case "ma": fieldsHelp = "pos (\"Formel\", \"Regel\", \"Aufgabe\", \"Begriff\"), note (kurzer Rechenweg oder Merksatz)"
        default: fieldsHelp = "pos (Wortart oder \"Begriff\"), note (kurzer Merksatz)"
        }
        let system = """
        Du ordnest Lernstoff für Schüler in eine saubere Tabelle. Fach: \(subjectName).
        Antworte NUR mit JSON: {"rows":[{"i":0,"pos":"…","gender":"…","forms":"…","parts":["…"],"note":"…","a":"…","b":"…"}],"facts":[{"term":"…","info":"…"}]}
        Felder je Zeile (nur, wenn sicher; sonst weglassen): \(fieldsHelp).
        "a"/"b" nur angeben, wenn die Lesung einen klaren Lesefehler hat (z. B. "arnicus" statt "amicus"); sonst weglassen.
        "facts": Regeln, Definitionen, Formeln oder Merksätze aus dem Ausschnitt, die KEINE Vokabel sind (höchstens 12, kurz).
        Erfinde nichts, was nicht im Lernstoff steht. Deutsch für alle Erklärungen.
        """
        let user = """
        Analyse der Fotos:
        \(briefing.isEmpty ? "- (nur Text)" : briefing)

        Einträge (Index, Einheit, A, B):
        \(list)

        Ausschnitt der Vorlage:
        \(String(sourceText.prefix(2500)))
        """
        return [ChatMessage(.system, system), ChatMessage(.user, user)]
    }

    /// Wendet die KI-Antwort an. Gibt die Zahl der verbesserten Zeilen zurück.
    @discardableResult
    static func apply(reply: String, to table: inout InfoTable, offset: Int, count: Int) -> Int {
        guard let obj = CourseJSON.extractJSON(from: reply) as? [String: Any] else { return 0 }
        var changed = 0
        if let rows = obj["rows"] as? [[String: Any]] {
            for r in rows {
                guard let i = (r["i"] as? Int) ?? (r["i"] as? String).flatMap({ Int($0) }), i >= 0, i < count else { continue }
                let k = offset + i
                guard k < table.rows.count else { continue }
                func str(_ key: String) -> String? {
                    guard let v = r[key] as? String else { return nil }
                    let t = v.trimmingCharacters(in: .whitespacesAndNewlines)
                    return t.isEmpty ? nil : String(t.prefix(80))
                }
                if let v = str("pos") { table.rows[k].pos = v }
                if let v = str("gender"), ["m", "f", "n"].contains(v.lowercased().prefix(1).description) { table.rows[k].gender = String(v.lowercased().prefix(1)) }
                if let v = str("forms") { table.rows[k].forms = v }
                if let v = r["parts"] as? [String] {
                    let p = v.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
                    if p.count >= 2 && p.count <= 6 { table.rows[k].parts = p }
                }
                if let v = str("note") { table.rows[k].note = v }
                if let v = str("a"), OCRConsensus.similarity(v, table.rows[k].a) >= 0.6, v != table.rows[k].a { table.rows[k].a = v; changed += 1 }
                if let v = str("b"), OCRConsensus.similarity(v, table.rows[k].b) >= 0.5, v != table.rows[k].b { table.rows[k].b = v; changed += 1 }
            }
        }
        if let facts = obj["facts"] as? [[String: Any]] {
            for f in facts.prefix(12) {
                guard let term = (f["term"] as? String)?.trimmingCharacters(in: .whitespaces), !term.isEmpty,
                      let info = (f["info"] as? String)?.trimmingCharacters(in: .whitespaces), !info.isEmpty else { continue }
                if table.facts.contains(where: { $0.term.lowercased() == term.lowercased() }) { continue }
                table.facts.append(InfoFact(id: "f\(table.facts.count)", term: String(term.prefix(80)), info: String(info.prefix(240)), unit: "", order: table.facts.count))
            }
        }
        return changed
    }

    /// Überträgt Tabelle → Karten (Wortart, Genus, Formen, Stammformen; verbesserte Lesungen).
    static func applyToCards(_ table: InfoTable, course: inout Course) {
        var byID: [String: InfoRow] = [:]
        for r in table.rows { if let id = r.cardID { byID[id] = r } }
        for ui in course.units.indices {
            for ci in course.units[ui].cards.indices {
                let id = course.units[ui].cards[ci].id
                guard let r = byID[id] else { continue }
                course.units[ui].cards[ci].pos = r.pos
                course.units[ui].cards[ci].gender = r.gender
                course.units[ui].cards[ci].forms = r.forms
                course.units[ui].cards[ci].parts = r.parts
                if !r.a.isEmpty { course.units[ui].cards[ci].a = r.a }
                if !r.b.isEmpty { course.units[ui].cards[ci].b = r.b }
            }
        }
    }

    // MARK: Sortieren

    static func sorted(_ rows: [InfoRow], by sort: InfoSort) -> [InfoRow] {
        switch sort {
        case .source: return rows.sorted { $0.order < $1.order }
        case .alpha: return rows.sorted { $0.a.localizedCaseInsensitiveCompare($1.a) == .orderedAscending }
        case .pos:
            let rank = ["Nomen": 0, "Verb": 1, "Adjektiv": 2, "Adverb": 3, "Präposition": 4, "Konjunktion": 5, "Pronomen": 6, "Ausdruck": 7]
            return rows.sorted { (rank[$0.pos ?? ""] ?? 9, $0.order) < (rank[$1.pos ?? ""] ?? 9, $1.order) }
        }
    }

    /// Zelle einer Zeile für Spalte `col` (Index in table.columns).
    static func cell(_ r: InfoRow, column: String) -> String {
        switch column {
        case "Deutsch", "Erklärung", "Lösung / Erklärung": return r.b
        case "Wortart": return r.pos ?? ""
        case "Formen": return r.parts?.joined(separator: ", ") ?? (r.forms ?? "")
        case "Genus": return r.gender ?? ""
        case "Hinweis": return r.note ?? ""
        default: return r.a
        }
    }
}
