import Foundation

// ============================================================================
// Robuster JSON-Leser für KI-Antworten (kleine lokale Modelle schreiben oft Text um das JSON,
// Markdown-Zäune, hängende Kommas, rohe Zeilenumbrüche, unmaskierte Anführungszeichen oder brechen mitten drin ab).
// Dazu die tolerante Umwandlung in Kurs-Bausteine (verschiedene Schlüsselnamen, Karten als Objekt, Liste oder Text).
// ============================================================================

enum CourseJSON {

    // MARK: Ergebnis-Typen

    struct ParsedCard: Equatable {
        var a: String
        var b: String
        var ex: String? = nil
        var exTr: String? = nil
        var mnemonic: String? = nil
    }

    struct ParsedUnit: Equatable {
        var title: String
        var cards: [ParsedCard]
    }

    struct ParsedCourse: Equatable {
        var subject: String? = nil
        var kind: CourseKind? = nil
        var title: String? = nil
        var units: [ParsedUnit] = []
        var cardCount: Int { return units.reduce(0) { $0 + $1.cards.count } }
    }

    struct Enrichment: Equatable {
        var example: String
        var exampleTranslation: String
        var mnemonic: String
    }

    // MARK: Text → JSON-Objekt

    /// Zieht das erste JSON-Objekt/-Array aus einer KI-Antwort und repariert es, wenn nötig. nil, wenn nichts Lesbares da ist.
    static func extractJSON(from text: String) -> Any? {
        var s = ThinkTagFilter.strip(text)
        s = insideFence(s)
        // Versuch 1: so, wie es ist (abgeschnittenes JSON wird dabei geschlossen).
        if let slice = balancedSlice(s), let obj = parse(slice) { return obj }
        // Versuch 2: Zeichen-Reparatur (Kommas, Zeilenumbrüche, innere Anführungszeichen), dann nochmal.
        let fixed = sanitize(s)
        if let slice = balancedSlice(fixed), let obj = parse(slice) { return obj }
        return nil
    }

    private static func parse(_ s: String) -> Any? {
        guard let data = s.data(using: .utf8) else { return nil }
        return try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed])
    }

    /// Inhalt des ersten ```-Zauns; bei einem nie geschlossenen Zaun alles nach dem öffnenden.
    private static func insideFence(_ s: String) -> String {
        guard let open = s.range(of: "```") else { return s }
        var rest = String(s[open.upperBound...])
        // Sprachkennung („json“) in der ersten Zeile weglassen.
        if let nl = rest.firstIndex(where: { $0 == "\n" || $0 == "\r" }) {
            let head = rest[rest.startIndex..<nl].trimmingCharacters(in: .whitespaces)
            if head.range(of: "^[A-Za-z]{0,12}$", options: .regularExpression) != nil { rest = String(rest[nl...]) }
        }
        if let close = rest.range(of: "```") { return String(rest[..<close.lowerBound]) }
        return rest
    }

    /// Schneidet vom ersten „{“ oder „[“ bis zur passenden schließenden Klammer. Ist die Antwort abgeschnitten,
    /// wird bis zur letzten vollständigen Klammer gekürzt und alles Offene geschlossen.
    static func balancedSlice(_ s: String) -> String? {
        let u = Array(s.unicodeScalars)
        guard let start = u.firstIndex(where: { $0 == "{" || $0 == "[" }) else { return nil }
        var stack: [Unicode.Scalar] = []
        var inString = false
        var escaped = false
        var lastClose = -1
        var i = start
        while i < u.count {
            let c = u[i]
            if inString {
                if escaped { escaped = false }
                else if c == "\\" { escaped = true }
                else if c == "\"" { inString = false }
            } else {
                switch c {
                case "\"": inString = true
                case "{": stack.append("}")
                case "[": stack.append("]")
                case "}", "]":
                    if let top = stack.last, top == c {
                        stack.removeLast()
                        lastClose = i + 1
                        if stack.isEmpty { return scalarString(u[start..<(i + 1)]) }
                    }
                default: break
                }
            }
            i += 1
        }
        // Abgeschnitten: bis zur letzten vollständigen Klammer kürzen und die offenen schließen.
        if lastClose <= start { return nil }
        let prefix = Array(u[start..<lastClose])
        var open: [Unicode.Scalar] = []
        var str = false
        var esc = false
        for c in prefix {
            if str {
                if esc { esc = false } else if c == "\\" { esc = true } else if c == "\"" { str = false }
                continue
            }
            switch c {
            case "\"": str = true
            case "{": open.append("}")
            case "[": open.append("]")
            case "}", "]": if let top = open.last, top == c { open.removeLast() }
            default: break
            }
        }
        var out = scalarString(prefix[...])
        for closer in open.reversed() { out.unicodeScalars.append(closer) }
        return out
    }

    private static func scalarString(_ slice: ArraySlice<Unicode.Scalar>) -> String {
        var s = String.UnicodeScalarView()
        s.append(contentsOf: slice)
        return String(s)
    }

    /// Repariert typische KI-Fehler: hängende Kommas vor } und ], rohe Zeilenumbrüche/Tabs in Strings,
    /// unmaskierte Anführungszeichen mitten im Text (ein schließendes „"“ wird von , } ] : oder dem Textende gefolgt).
    static func sanitize(_ s: String) -> String {
        let u = Array(s.unicodeScalars)
        var out = String.UnicodeScalarView()
        var inString = false
        var escaped = false
        var i = 0
        func nextSignificant(_ from: Int) -> Unicode.Scalar? {
            var j = from
            while j < u.count {
                let c = u[j]
                if c != " " && c != "\n" && c != "\r" && c != "\t" { return c }
                j += 1
            }
            return nil
        }
        while i < u.count {
            let c = u[i]
            if inString {
                if escaped {
                    escaped = false
                    out.append(c)
                } else if c == "\\" {
                    escaped = true
                    out.append(c)
                } else if c == "\"" {
                    let next = nextSignificant(i + 1)
                    if next == nil || next == "," || next == "}" || next == "]" || next == ":" {
                        inString = false
                        out.append(c)
                    } else {
                        out.append("\\")
                        out.append(c)
                    }
                } else if c == "\n" {
                    out.append(contentsOf: "\\n".unicodeScalars)
                } else if c == "\r" {
                    // verschlucken, der Umbruch kommt über \n
                } else if c == "\t" {
                    out.append(contentsOf: "\\t".unicodeScalars)
                } else if c.value < 0x20 {
                    out.append(" ")
                } else {
                    out.append(c)
                }
            } else {
                if c == "\"" {
                    inString = true
                    out.append(c)
                } else if c == "," {
                    let next = nextSignificant(i + 1)
                    if next == "}" || next == "]" { /* hängendes Komma weglassen */ } else { out.append(c) }
                } else {
                    out.append(c)
                }
            }
            i += 1
        }
        return String(out)
    }

    // MARK: JSON → Kurs-Bausteine

    private static let titleKeys = ["title", "titel", "name"]
    private static let unitListKeys = ["units", "einheiten", "chapters", "kapitel", "sections", "lessons", "lektionen"]
    private static let cardListKeys = ["cards", "karten", "items", "pairs", "paare", "vocab", "vokabeln", "words", "woerter", "wörter", "entries", "eintraege", "einträge"]
    private static let aKeys = ["a", "front", "term", "word", "vocab", "question", "q", "begriff", "wort", "foreign", "source", "frage"]
    private static let bKeys = ["b", "back", "translation", "definition", "answer", "meaning", "erklaerung", "erklärung", "uebersetzung", "übersetzung", "target", "antwort", "bedeutung"]
    private static let exKeys = ["ex", "example", "beispiel", "sentence", "example_sentence", "beispielsatz"]
    private static let exTrKeys = ["ex_tr", "extr", "exTr", "example_translation", "example_de", "beispiel_uebersetzung", "beispielsatz_uebersetzung", "ex_de", "translation_of_example"]
    private static let mnemonicKeys = ["mnemonic", "eselsbruecke", "eselsbrücke", "merkhilfe", "memory_hook", "tip"]

    /// Kurs-Antwort der KI in Bausteine umwandeln. nil, wenn keine einzige Karte erkannt wird.
    static func parseCourse(_ text: String) -> ParsedCourse? {
        guard let obj = extractJSON(from: text) else { return nil }
        return course(from: obj)
    }

    static func course(from obj: Any) -> ParsedCourse? {
        var result = ParsedCourse()
        var unitObjs: [Any] = []

        if let d = obj as? [String: Any] {
            result.subject = string(d, ["subject", "subj", "fach"])?.lowercased()
            result.kind = kind(from: string(d, ["kind", "type", "art"]))
            result.title = string(d, titleKeys)
            if let list = array(d, unitListKeys) {
                unitObjs = list
            } else if let list = array(d, cardListKeys) {
                unitObjs = [["title": result.title ?? "", "cards": list] as [String: Any]]
            }
        } else if let arr = obj as? [Any] {
            if let first = arr.first as? [String: Any], array(first, cardListKeys) != nil {
                unitObjs = arr
            } else {
                unitObjs = [["title": "", "cards": arr] as [String: Any]]
            }
        }

        for raw in unitObjs {
            var title = ""
            var cardObjs: [Any] = []
            if let u = raw as? [String: Any] {
                title = string(u, titleKeys) ?? ""
                cardObjs = array(u, cardListKeys) ?? []
            } else if let list = raw as? [Any] {
                cardObjs = list
            }
            var cards: [ParsedCard] = []
            for c in cardObjs { if let card = card(from: c) { cards.append(card) } }
            if !cards.isEmpty { result.units.append(ParsedUnit(title: clean(title), cards: cards)) }
        }
        return result.units.isEmpty ? nil : result
    }

    private static func card(from any: Any) -> ParsedCard? {
        if let d = any as? [String: Any] {
            let a = string(d, aKeys) ?? ""
            let b = string(d, bKeys) ?? ""
            if a.isEmpty { return nil }
            var card = ParsedCard(a: a, b: b)
            var exText: String? = nil
            var exTr: String? = nil
            if let pair = d["ex"] as? [Any] ?? d["example"] as? [Any] {
                exText = pair.count > 0 ? stringValue(pair[0]) : nil
                exTr = pair.count > 1 ? stringValue(pair[1]) : nil
            } else {
                exText = string(d, exKeys)
            }
            if exTr == nil || exTr?.isEmpty == true { exTr = string(d, exTrKeys) }
            if let e = exText, !e.isEmpty { card.ex = e }
            if let t = exTr, !t.isEmpty { card.exTr = t }
            if let m = string(d, mnemonicKeys), !m.isEmpty { card.mnemonic = m }
            return card
        }
        if let list = any as? [Any] {
            let parts = list.compactMap { stringValue($0) }
            if parts.count < 2 || parts[0].isEmpty { return nil }
            var card = ParsedCard(a: parts[0], b: parts[1])
            if parts.count > 2, !parts[2].isEmpty { card.ex = parts[2] }
            if parts.count > 3, !parts[3].isEmpty { card.exTr = parts[3] }
            return card
        }
        if let s = any as? String, let row = PairParser.splitLine(s) {
            return ParsedCard(a: clean(row.a), b: clean(row.b))
        }
        return nil
    }

    /// Antwort der Anreicherung: Liste von {i, ex, ex_tr, mnemonic} oder {"cards": [...]}.
    static func parseEnrichment(_ text: String) -> [Int: Enrichment] {
        guard let obj = extractJSON(from: text) else { return [:] }
        var list: [Any] = []
        if let arr = obj as? [Any] { list = arr }
        else if let d = obj as? [String: Any] { list = array(d, cardListKeys + ["results", "ergebnisse", "data"]) ?? [] }
        var out: [Int: Enrichment] = [:]
        for item in list {
            guard let d = item as? [String: Any] else { continue }
            var index: Int? = nil
            for key in ["i", "id", "n", "index", "nr"] {
                if let n = d[key] as? Int { index = n; break }
                if let n = d[key] as? Double { index = Int(n); break }
                if let s = d[key] as? String, let n = Int(s.trimmingCharacters(in: .whitespaces)) { index = n; break }
            }
            guard let i = index else { continue }
            let ex = string(d, exKeys) ?? ""
            let tr = string(d, exTrKeys) ?? ""
            let mn = string(d, mnemonicKeys) ?? ""
            if ex.isEmpty && mn.isEmpty { continue }
            out[i] = Enrichment(example: ex, exampleTranslation: tr, mnemonic: mn)
        }
        return out
    }

    /// Antwort auf „übersetze diese Wörter“: Liste von {i, b}.
    static func parseTranslations(_ text: String) -> [Int: String] {
        guard let obj = extractJSON(from: text) else { return [:] }
        var list: [Any] = []
        if let arr = obj as? [Any] { list = arr }
        else if let d = obj as? [String: Any] { list = array(d, cardListKeys + ["results", "ergebnisse", "data"]) ?? [] }
        var out: [Int: String] = [:]
        for item in list {
            guard let d = item as? [String: Any] else { continue }
            var index: Int? = nil
            for key in ["i", "id", "n", "index", "nr"] {
                if let n = d[key] as? Int { index = n; break }
                if let n = d[key] as? Double { index = Int(n); break }
                if let s = d[key] as? String, let n = Int(s.trimmingCharacters(in: .whitespaces)) { index = n; break }
            }
            guard let i = index, let b = string(d, bKeys), !b.isEmpty else { continue }
            out[i] = b
        }
        return out
    }

    // MARK: Hilfen

    private static func kind(from raw: String?) -> CourseKind? {
        guard let r = raw?.lowercased() else { return nil }
        if r.contains("vocab") || r.contains("vokabel") { return .vocab }
        if r == "qa" || r.contains("frage") || r.contains("question") || r.contains("wissen") { return .qa }
        return nil
    }

    private static func string(_ d: [String: Any], _ keys: [String]) -> String? {
        for key in keys {
            if let v = d[key], let s = stringValue(v) {
                let c = clean(s)
                if !c.isEmpty { return c }
            }
        }
        return nil
    }

    /// Zahl, Text oder Liste von Texten (dann mit „ / “ verbunden).
    private static func stringValue(_ v: Any) -> String? {
        if let s = v as? String { return clean(s) }
        if let n = v as? NSNumber { return n.stringValue }
        if let list = v as? [Any] {
            let parts = list.compactMap { stringValue($0) }.filter { !$0.isEmpty }
            return parts.isEmpty ? nil : parts.joined(separator: " / ")
        }
        return nil
    }

    private static func array(_ d: [String: Any], _ keys: [String]) -> [Any]? {
        for key in keys { if let a = d[key] as? [Any] { return a } }
        return nil
    }

    /// Mehrfache Leerzeichen und Umbrüche zusammenfassen, Ränder kürzen.
    static func clean(_ s: String) -> String {
        let parts = s.components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }
        return parts.joined(separator: " ")
    }
}
