import Foundation

// ============================================================================
// Texte aus Fotos, KI-Antworten und Eingaben säubern.
//  - TextClean: unsichtbare und kaputte Zeichen raus, gerade Anführungszeichen und Striche, ein Leerzeichen, Ligaturen aufgelöst.
//  - LatinText: Latein kennt kein ä/ö/ü, keine Akzente und keinen Bindestrich im Wort; nur die Grundform, nur die Hauptbedeutung.
//  - CardPrep: wendet beides auf eine Karte an (beim Anreichern für die Lektion und beim Bauen eines Kurses).
// Reine Logik ohne UI, läuft auch unter Linux (run_logic.sh).
// ============================================================================

enum TextClean {

    /// Ein Zeichen abbilden: nil = weglassen, sonst der Ersatz.
    private static func map(_ u: Unicode.Scalar) -> String? {
        let v = u.value
        switch v {
        case 0x09, 0x0A, 0x0B, 0x0C, 0x0D, 0x85: return " "
        case 0x00...0x1F, 0x7F...0x9F: return nil                                   // Steuerzeichen
        case 0x00A0, 0x1680, 0x2000...0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000: return " "   // Leerzeichen-Arten
        case 0x00AD, 0x034F, 0x061C, 0x180E, 0x200B...0x200F, 0x202A...0x202E, 0x2060...0x206F, 0xFEFF: return nil   // unsichtbar
        case 0xFE00...0xFE0E: return nil                                            // Variationswähler (FE0F bleibt für Emoji)
        case 0xE000...0xF8FF, 0xFFF0...0xFFFF, 0xE0000...0xE007F: return nil        // private Zeichen, „�“, Tags
        case 0x2018, 0x2019, 0x201A, 0x201B, 0x2032, 0x02BC, 0x02B9, 0x0060, 0x00B4: return "'"
        case 0x201C, 0x201D, 0x201E, 0x201F, 0x2033, 0x00AB, 0x00BB: return "\""
        case 0x2010...0x2015, 0x2212, 0x2043, 0xFE58, 0xFE63, 0xFF0D: return "-"
        case 0x017F: return "s"                                                     // langes s
        case 0xFB00: return "ff"
        case 0xFB01: return "fi"
        case 0xFB02: return "fl"
        case 0xFB03: return "ffi"
        case 0xFB04: return "ffl"
        case 0xFB05, 0xFB06: return "st"
        case 0x2022, 0x2023, 0x25AA, 0x25AB: return nil                            // Aufzählungspunkte
        case 0x2500...0x25FF: return nil                                            // Rahmen-, Block- und Formzeichen (□ ■ ◊ …)
        case 0x2713...0x2718: return nil                                            // Haken und Kreuze aus der Texterkennung
        case 0xFF01...0xFF5E: return Unicode.Scalar(v - 0xFEE0).map { String($0) } // Vollbreite → normal
        default: return String(u)
        }
    }

    /// Anzeige- und Lerntext: sauber, NFC, ein Leerzeichen zwischen Wörtern, ohne Randleerzeichen.
    static func display(_ s: String) -> String {
        if s.isEmpty { return s }
        var mapped = ""
        mapped.reserveCapacity(s.utf8.count)
        for u in s.unicodeScalars {
            if let m = map(u) { mapped += m }
        }
        let nfc = mapped.precomposedStringWithCanonicalMapping
        // Übrig gebliebene Akzent-Zeichen ohne Buchstaben davor (Anfang, nach Leerzeichen) streichen.
        var out = String.UnicodeScalarView()
        var prevBase = false
        for u in nfc.unicodeScalars {
            let isMark = (u.value >= 0x0300 && u.value <= 0x036F)
            if isMark && !prevBase { continue }
            out.append(u)
            prevBase = !isMark && !u.properties.isWhitespace
        }
        let parts = String(out).components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }
        return parts.joined(separator: " ")
    }

    /// Eingabe des Nutzers vor dem Prüfen.
    static func typed(_ s: String) -> String { return display(s) }

    /// Enthält der Text noch ein Zeichen, das in einer Karte nichts zu suchen hat?
    static func hasOddCharacters(_ s: String) -> Bool {
        for u in s.unicodeScalars {
            let v = u.value
            if v == 0xFFFD || v < 0x20 || (v >= 0x7F && v <= 0x9F) || (v >= 0x200B && v <= 0x200F) || v == 0xFEFF || v == 0x00AD { return true }
            if v >= 0xE000 && v <= 0xF8FF { return true }
            if v >= 0x2500 && v <= 0x25FF { return true }
        }
        return false
    }

    /// Aufzählungszeichen und Nummerierung am Anfang weg: „• genus“ → „genus“, „-Descendere“ → „Descendere“, „2) Haus“ → „Haus“.
    /// Ein Bindestrich vor Kleinbuchstaben bleibt (das ist eine Endung wie „-ae“). Mit numbering: auch „2) “ / „3. “ am Anfang.
    static func withoutBullet(_ s: String, numbering: Bool = false) -> String {
        var t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        let marks: Set<Character> = ["•", "·", "▪", "▫", "‣", "◦", "●", "○", "■", "□", "*", "►", "▶", "→", "➤", "✓", "✔"]
        var changed = true
        while changed, let f = t.first {
            changed = false
            if marks.contains(f) {
                t.removeFirst()
                t = t.trimmingCharacters(in: .whitespaces)
                changed = true
            } else if f == "-" || f == "–" || f == "—" || f == "−" {
                let rest = t.dropFirst()
                if let n = rest.first, n.isWhitespace || (n.isUppercase && rest.filter({ $0.isLetter }).count >= 4) {
                    t = String(rest).trimmingCharacters(in: .whitespaces)
                    changed = true
                }
            }
        }
        if numbering, let r = t.range(of: "^\\(?\\d{1,2}[.)]\\s+", options: .regularExpression) { t.removeSubrange(r) }
        return t
    }

    /// Text ohne Klammerzusätze: „to go (went, gone)“ → „to go“.
    static func withoutBrackets(_ s: String) -> String {
        var out = ""
        var depth = 0
        for ch in s {
            if ch == "(" || ch == "[" || ch == "{" { depth += 1; continue }
            if ch == ")" || ch == "]" || ch == "}" { depth = max(0, depth - 1); continue }
            if depth == 0 { out.append(ch) }
        }
        return out.components(separatedBy: .whitespaces).filter { !$0.isEmpty }.joined(separator: " ")
    }
}

// ----------------------------------------------------------------------------

enum LatinText {

    private static let replacements: [(String, String)] = [
        ("ä", "ae"), ("Ä", "Ae"), ("ö", "oe"), ("Ö", "Oe"), ("ü", "u"), ("Ü", "U"),
        ("æ", "ae"), ("Æ", "Ae"), ("œ", "oe"), ("Œ", "Oe"), ("ë", "e"), ("ï", "i"), ("ÿ", "y"), ("ß", "ss")
    ]

    /// Reines Latein: kein ä/ö/ü, keine Längenstriche und Akzente.
    static func plain(_ s: String) -> String {
        var t = TextClean.display(s)
        for (from, to) in replacements { t = t.replacingOccurrences(of: from, with: to) }
        var out = String.UnicodeScalarView()
        for u in t.decomposedStringWithCanonicalMapping.unicodeScalars {
            if u.value >= 0x0300 && u.value <= 0x036F { continue }
            out.append(u)
        }
        return String(out).precomposedStringWithCanonicalMapping
    }

    /// Eingabe beim Tippen: wer „ä“, „ö“ oder „ā“ schreibt, meint a, o …
    static func input(_ s: String) -> String { return plain(s) }

    /// Bindestriche entfernen: im Wort zusammenziehen (ab-sum → absum), am Rand weg.
    static func withoutHyphens(_ s: String) -> String {
        var out = ""
        let chars = Array(s)
        for (i, ch) in chars.enumerated() {
            if ch != "-" { out.append(ch); continue }
            let prev = i > 0 ? chars[i - 1] : " "
            let next = i + 1 < chars.count ? chars[i + 1] : " "
            if prev.isLetter && next.isLetter {
                // Silbentrennung: klein weiter → zusammenziehen; groß weiter („Ost-West“) → Leerzeichen.
                if next.isLowercase { continue }
                out.append(" ")
            } else {
                out.append(" ")
            }
        }
        return out.components(separatedBy: .whitespaces).filter { !$0.isEmpty }.joined(separator: " ")
    }

    /// Kürzel hinter dem Stichwort: „amicus m.“, „puella f“.
    private static let genderTokens: Set<String> = ["m", "f", "n", "c", "m.", "f.", "n.", "c.", "(m)", "(f)", "(n)"]

    /// Grundform (Stichwort) und, wenn es Stammformen sind, deren Liste.
    /// „amicus, -i m.“ → ("amicus", nil) · „amare, amo, amavi, amatum“ → ("amare", [amare, amo, amavi, amatum])
    static func lemma(_ a: String) -> (lemma: String, parts: [String]?) {
        let base = TextClean.withoutBrackets(plain(TextClean.withoutBullet(a)))
        let segments = base.split(whereSeparator: { $0 == "," || $0 == ";" }).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        // Erstes Stück, das nicht mit „-“ beginnt (das sind Endungen wie „-ae“).
        let first = segments.first(where: { !$0.hasPrefix("-") }) ?? segments.first ?? base
        var words = withoutHyphens(first).components(separatedBy: " ").filter { !$0.isEmpty }
        while words.count > 1, let last = words.last, genderTokens.contains(last.lowercased()) { words.removeLast() }
        let lem = words.joined(separator: " ")
        var parts: [String]? = nil
        if segments.count >= 3 && segments.count <= 5 {
            let cleaned = segments.map { withoutHyphens($0) }
            let allWords = cleaned.allSatisfy { seg in
                !seg.isEmpty && !seg.contains(" ") && seg.unicodeScalars.allSatisfy { CharacterSet.letters.contains($0) }
            }
            if allWords && !segments.contains(where: { $0.hasPrefix("-") }) { parts = cleaned }
        }
        return (lem.isEmpty ? withoutHyphens(base) : lem, parts)
    }

    /// Nur die Hauptbedeutung: „Freund; Gefährte“ → „Freund“ · „Erde / Land (Boden)“ → „Erde“.
    static func mainMeaning(_ b: String) -> String {
        let shown = TextClean.display(b)
        var t = TextClean.withoutBrackets(shown)
        // Nummerierung am Anfang: „1. Freund“, „a) Freund“
        if let r = t.range(of: "^\\s*(\\d+[.)]|[a-z][.)])\\s+", options: .regularExpression) { t.removeSubrange(r) }
        let cut = t.split(whereSeparator: { $0 == ";" || $0 == "," || $0 == "/" || $0 == "|" }).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        var first = cut.first ?? t
        if let r = first.range(of: " oder ") { first = String(first[first.startIndex..<r.lowerBound]) }
        first = withoutHyphens(first)
        first = first.trimmingCharacters(in: CharacterSet(charactersIn: " .:=\"'"))
        if first.isEmpty { return withoutHyphens(TextClean.withoutBrackets(shown)).isEmpty ? shown : withoutHyphens(TextClean.withoutBrackets(shown)) }
        return first
    }
}

// ----------------------------------------------------------------------------

enum CardPrep {

    /// Karte für die Lektion vorbereiten. Gleiche ID, nur der Text ist sauber.
    static func prepared(_ c: Card, subject: String, kind: CourseKind) -> Card {
        var x = c
        x.a = TextClean.withoutBullet(TextClean.display(c.a))
        x.b = TextClean.withoutBullet(TextClean.display(c.b))
        x.ex = c.ex?.map { TextClean.display($0) }
        x.mnemonic = c.mnemonic.map { TextClean.display($0) }
        x.pos = c.pos.map { TextClean.display($0) }
        x.gender = c.gender.map { TextClean.display($0) }
        x.forms = c.forms.map { TextClean.display($0) }
        x.parts = c.parts?.map { TextClean.display($0) }
        guard subject == "la", kind == .vocab else { return x }

        // Latein: Grundform ohne ä/ö/ü, ohne „-“, nur die Hauptbedeutung auf Deutsch.
        let l = LatinText.lemma(x.a)
        x.a = l.lemma
        if x.parts == nil, let p = l.parts { x.parts = p }
        x.parts = x.parts?.map { LatinText.withoutHyphens(LatinText.plain($0)) }.filter { !$0.isEmpty }
        if let f = x.forms {
            let kept = LatinText.plain(f).components(separatedBy: " ").filter { !$0.hasPrefix("-") }.joined(separator: " ")
            x.forms = LatinText.withoutHyphens(kept)
            if x.forms?.isEmpty == true { x.forms = nil }
        }
        x.b = LatinText.mainMeaning(x.b)
        if var ex = x.ex, !ex.isEmpty {
            ex[0] = LatinText.withoutHyphens(LatinText.plain(ex[0]))
            x.ex = ex
        }
        return x
    }
}

// ----------------------------------------------------------------------------

/// Anzeigename einer Einheit: keine „(1/3)“, keine nackten Zahlen, keine Akzent-Reste, keine Bruchstücke aus der Vokabelliste.
/// Reine Logik, läuft auch unter Linux.
enum UnitTitle {

    /// Nummer des Teils aus „Titel (2/3)“, sonst nil.
    static func part(of raw: String) -> Int? {
        guard let r = raw.range(of: "\\(\\s*(\\d+)\\s*/\\s*(\\d+)\\s*\\)\\s*$", options: .regularExpression) else { return nil }
        let inner = raw[r].filter { $0.isNumber || $0 == "/" }
        return Int(inner.split(separator: "/").first ?? "")
    }

    /// Nur deutsche Umlaute behalten, alle anderen Akzente auf den Grundbuchstaben zurückführen.
    static func foldAccents(_ s: String) -> String {
        var out = String.UnicodeScalarView()
        var base: Unicode.Scalar? = nil
        for u in s.decomposedStringWithCanonicalMapping.unicodeScalars {
            if u.value >= 0x0300 && u.value <= 0x036F {
                if u.value == 0x0308, let b = base, "aouAOU".unicodeScalars.contains(b) { out.append(u) }
                continue
            }
            out.append(u)
            base = u
        }
        return String(out).precomposedStringWithCanonicalMapping
    }

    private static let keepPunct: Set<Character> = [" ", "&", "'", ",", ".", ":", "-", "·", "/", "!", "?", "+", "(", ")"]

    static func shown(_ raw: String, index: Int, latin: Bool = false) -> String {
        let part = UnitTitle.part(of: TextClean.display(raw))
        var t = TextClean.display(raw)
        if let r = t.range(of: "\\(\\s*\\d+\\s*/\\s*\\d+\\s*\\)\\s*$", options: .regularExpression) { t.removeSubrange(r) }
        t = latin ? LatinText.plain(t) : foldAccents(t)
        t = String(t.filter { $0.isLetter || $0.isNumber || keepPunct.contains($0) })
        t = t.components(separatedBy: .whitespaces).filter { !$0.isEmpty }.joined(separator: " ")
        t = t.trimmingCharacters(in: CharacterSet(charactersIn: " ,;:-·/"))
        let letters = t.filter { $0.isLetter }.count
        let words = t.split(separator: " ").map(String.init)
        let fragment = t.contains(",") && words.contains(where: { $0.filter { $0.isLetter }.count <= 2 })
        if letters < 3 || fragment { t = "Einheit \(index + 1)" }
        if t.count > 40 {
            var cut = String(t.prefix(40))
            if let sp = cut.lastIndex(of: " "), cut.distance(from: cut.startIndex, to: sp) > 16 { cut = String(cut[cut.startIndex..<sp]) }
            t = cut.trimmingCharacters(in: CharacterSet(charactersIn: " ,;:-·/"))
        }
        if let n = part { t += " · Teil \(n)" }
        return t
    }
}
