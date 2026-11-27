import Foundation

// ============================================================================
// Kurs-Austausch: Export und Import als JSON (eigenes Format), CSV (Semikolon, Excel-tauglich) und Anki-Text (Tabulator).
// Reine Funktionen ohne Oberfläche und ohne Netz. Beim Import bekommen Kurs, Einheiten und Karten immer neue IDs,
// damit Fortschritt und Schwächen anderer Kurse nicht durcheinander geraten.
// ============================================================================

enum TransferFormat: String, CaseIterable, Identifiable {
    case json, csv, anki
    var id: String { return rawValue }

    var title: String {
        switch self {
        case .json: return "JSON"
        case .csv: return "CSV"
        case .anki: return "Anki-Text"
        }
    }

    var fileExtension: String {
        switch self {
        case .json: return "json"
        case .csv: return "csv"
        case .anki: return "txt"
        }
    }

    var hint: String {
        switch self {
        case .json: return "Alles drin: Einheiten, Karten, Beispiele, Eselsbrücken. Zum Sichern und Weitergeben."
        case .csv: return "Tabelle mit Semikolon. Öffnet sich in Excel, Numbers und Google Tabellen."
        case .anki: return "Text mit Tabulator zwischen Vorder- und Rückseite. Passt zum Textimport in Anki."
        }
    }
}

/// Ergebnis eines Imports, noch kein Kurs im Speicher.
struct TransferResult {
    var format: TransferFormat
    var title: String
    var subj: String?
    var kind: CourseKind?
    var color: String?
    var units: [CourseUnit]
    var skipped: Int
    var cardCount: Int { return units.reduce(0) { $0 + $1.cards.count } }
}

enum CourseTransfer {
    static let maxCards = 5000

    // MARK: - Export

    private struct Envelope: Codable {
        var format: String
        var version: Int
        var course: Course
    }

    static func export(_ c: Course, as f: TransferFormat) -> String {
        switch f {
        case .json: return exportJSON(c)
        case .csv: return exportCSV(c)
        case .anki: return exportAnki(c)
        }
    }

    static func fileName(_ c: Course, as f: TransferFormat) -> String {
        let bad = CharacterSet(charactersIn: "/\\:*?\"<>|\n\r\t")
        var base = c.title.components(separatedBy: bad).joined(separator: " ").trimmingCharacters(in: .whitespaces)
        if base.isEmpty { base = "Kurs" }
        if base.count > 40 { base = String(base.prefix(40)) }
        return base + "." + f.fileExtension
    }

    private static func exportJSON(_ c: Course) -> String {
        let enc = JSONEncoder()
        enc.outputFormatting = [.prettyPrinted, .sortedKeys]
        enc.dateEncodingStrategy = .iso8601
        guard let data = try? enc.encode(Envelope(format: "bettervok.course", version: 1, course: c)) else { return "" }
        return String(data: data, encoding: .utf8) ?? ""
    }

    private static func csvField(_ s: String) -> String {
        if s.contains(";") || s.contains("\"") || s.contains("\n") || s.contains("\r") || s.contains(",") {
            return "\"" + s.replacingOccurrences(of: "\"", with: "\"\"") + "\""
        }
        return s
    }

    private static func exportCSV(_ c: Course) -> String {
        var lines = ["\u{FEFF}Einheit;Begriff;Erklärung;Beispiel;Beispiel (Übersetzung);Eselsbrücke"]
        for u in c.units {
            for card in u.cards {
                let ex = card.ex ?? []
                let cols = [u.title, card.a, card.b, ex.count > 0 ? ex[0] : "", ex.count > 1 ? ex[1] : "", card.mnemonic ?? ""]
                lines.append(cols.map { csvField($0) }.joined(separator: ";"))
            }
        }
        return lines.joined(separator: "\r\n") + "\r\n"
    }

    private static func ankiClean(_ s: String) -> String {
        return s.replacingOccurrences(of: "\t", with: " ").replacingOccurrences(of: "\r", with: " ").replacingOccurrences(of: "\n", with: " ")
    }

    private static func exportAnki(_ c: Course) -> String {
        var lines = ["#separator:tab", "#html:false", "#tags column:3"]
        for u in c.units {
            let tag = ankiClean(u.title).replacingOccurrences(of: " ", with: "_")
            for card in u.cards {
                lines.append([ankiClean(card.a), ankiClean(card.b), tag].joined(separator: "\t"))
            }
        }
        return lines.joined(separator: "\n") + "\n"
    }

    // MARK: - Import

    /// Liest Text (aus Datei oder Zwischenablage). Gibt entweder ein Ergebnis oder eine Fehlermeldung zurück.
    static func parse(_ raw: String, fileName: String? = nil) -> (result: TransferResult?, error: String?) {
        var text = raw
        if text.hasPrefix("\u{FEFF}") { text.removeFirst() }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return (nil, "Die Datei ist leer.") }
        let baseTitle = fileName.map { ($0 as NSString).deletingPathExtension } ?? ""

        if trimmed.hasPrefix("{") || trimmed.hasPrefix("[") {
            return parseJSON(trimmed, fallbackTitle: baseTitle)
        }
        let isTxt = fileName?.lowercased().hasSuffix(".txt") ?? false
        if trimmed.hasPrefix("#separator") || trimmed.hasPrefix("#html") || (isTxt && trimmed.contains("\t")) {
            return parseAnki(text, fallbackTitle: baseTitle)
        }
        // CSV oder Tabulator-Text ohne Anki-Kopf
        let firstLine = trimmed.components(separatedBy: "\n").first ?? ""
        if !firstLine.contains(";") && !firstLine.contains(",") && firstLine.contains("\t") {
            return parseAnki(text, fallbackTitle: baseTitle)
        }
        return parseCSV(text, fallbackTitle: baseTitle)
    }

    private static func newID(_ prefix: String) -> String {
        return prefix + String(UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "").prefix(12))
    }

    private static func finish(_ format: TransferFormat, title: String, subj: String? = nil, kind: CourseKind? = nil, color: String? = nil,
                               groups: [(title: String, cards: [Card])], skipped: Int) -> (result: TransferResult?, error: String?) {
        let units = groups.filter { !$0.cards.isEmpty }.map { g in
            CourseUnit(id: newID("u"), title: g.title, cards: g.cards)
        }
        let total = units.reduce(0) { $0 + $1.cards.count }
        if total == 0 { return (nil, "Ich habe keine Karten gefunden. Pro Zeile braucht es einen Begriff und eine Erklärung.") }
        if total > maxCards { return (nil, "Das sind mehr als \(maxCards) Karten. Teile die Datei in mehrere Kurse.") }
        let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
        return (TransferResult(format: format, title: t.isEmpty ? "Importierter Kurs" : t, subj: subj, kind: kind, color: color, units: units, skipped: skipped), nil)
    }

    private static func newCard(a: String, b: String, ex: String = "", exTr: String = "", mnemonic: String = "") -> Card {
        var c = Card(id: newID("c"), a: a, b: b)
        if !ex.isEmpty || !exTr.isEmpty { c.ex = [ex, exTr] }
        if !mnemonic.isEmpty { c.mnemonic = mnemonic }
        return c
    }

    /// Karten nach Einheitentitel gruppieren, Reihenfolge des ersten Auftretens bleibt.
    private static func group(_ rows: [(unit: String, card: Card)], fallback: String) -> [(title: String, cards: [Card])] {
        var order: [String] = []
        var map: [String: [Card]] = [:]
        for r in rows {
            let t = r.unit.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? fallback : r.unit.trimmingCharacters(in: .whitespacesAndNewlines)
            if map[t] == nil { order.append(t); map[t] = [] }
            map[t]?.append(r.card)
        }
        return order.map { (title: $0, cards: map[$0] ?? []) }
    }

    // JSON

    private static func parseJSON(_ text: String, fallbackTitle: String) -> (result: TransferResult?, error: String?) {
        let dec = JSONDecoder()
        dec.dateDecodingStrategy = .iso8601
        if let data = text.data(using: .utf8) {
            var course: Course? = nil
            if let env = try? dec.decode(Envelope.self, from: data) { course = env.course }
            else if let c = try? dec.decode(Course.self, from: data) { course = c }
            if let c = course {
                var groups: [(title: String, cards: [Card])] = []
                for u in c.units {
                    let cards = u.cards.filter { !$0.a.bvTrimmed.isEmpty && !$0.b.bvTrimmed.isEmpty }.map { old -> Card in
                        var n = old
                        n.id = newID("c")
                        return n
                    }
                    groups.append((title: u.title.isEmpty ? "Einheit" : u.title, cards: cards))
                }
                return finish(.json, title: c.title, subj: c.subj, kind: c.kind, color: c.color, groups: groups, skipped: 0)
            }
        }
        // Tolerant: JSON aus einer KI-Antwort (Einheiten mit Karten)
        if let p = CourseJSON.parseCourse(text), p.cardCount > 0 {
            var groups: [(title: String, cards: [Card])] = []
            for u in p.units {
                let cards: [Card] = u.cards.map { pc in newCard(a: pc.a, b: pc.b, ex: pc.ex ?? "", exTr: pc.exTr ?? "", mnemonic: pc.mnemonic ?? "") }
                groups.append((title: u.title, cards: cards))
            }
            return finish(.json, title: p.title ?? fallbackTitle, subj: p.subject, kind: p.kind, groups: groups, skipped: 0)
        }
        return (nil, "Das JSON passt nicht zu einem Kurs. Erwartet wird ein Export aus BetterVok.")
    }

    // CSV

    /// Zerlegt CSV nach RFC 4180 (Anführungszeichen, doppelte Anführungszeichen, Zeilenumbrüche in Feldern).
    static func csvRows(_ text: String, delimiter: Character) -> [[String]] {
        var rows: [[String]] = []
        var row: [String] = []
        var field = ""
        var inQuotes = false
        let chars = Array(text)
        var i = 0
        while i < chars.count {
            let ch = chars[i]
            if inQuotes {
                if ch == "\"" {
                    if i + 1 < chars.count && chars[i + 1] == "\"" { field.append("\""); i += 1 } else { inQuotes = false }
                } else {
                    field.append(ch)
                }
            } else if ch == "\"" && field.isEmpty {
                inQuotes = true
            } else if ch == delimiter {
                row.append(field); field = ""
            } else if ch == "\n" || ch == "\r" || ch == "\r\n" {
                // "\r\n" ist in Swift ein einzelnes Character
                row.append(field); field = ""
                if !(row.count == 1 && row[0].isEmpty) { rows.append(row) }
                row = []
            } else {
                field.append(ch)
            }
            i += 1
        }
        if !field.isEmpty || !row.isEmpty {
            row.append(field)
            if !(row.count == 1 && row[0].isEmpty) { rows.append(row) }
        }
        return rows
    }

    private static func detectDelimiter(_ text: String) -> Character {
        let first = text.components(separatedBy: CharacterSet.newlines).first(where: { !$0.isEmpty }) ?? ""
        let counts: [(Character, Int)] = [(";", first.filter { $0 == ";" }.count), ("\t", first.filter { $0 == "\t" }.count), (",", first.filter { $0 == "," }.count)]
        let best = counts.max(by: { $0.1 < $1.1 })
        return (best?.1 ?? 0) > 0 ? (best?.0 ?? ";") : ";"
    }

    private static func parseCSV(_ text: String, fallbackTitle: String) -> (result: TransferResult?, error: String?) {
        let rows = csvRows(text, delimiter: detectDelimiter(text))
        if rows.isEmpty { return (nil, "Die Datei ist leer.") }
        func norm(_ s: String) -> String { return s.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
        func find(_ head: [String], _ names: [String]) -> Int? { return head.firstIndex(where: { names.contains($0) }) }
        let head = rows[0].map(norm)
        let ia = find(head, ["begriff", "front", "vorderseite", "wort", "frage", "a"])
        let ib = find(head, ["erklärung", "erklaerung", "back", "rückseite", "rueckseite", "übersetzung", "uebersetzung", "antwort", "b"])
        let hasHeader = ia != nil && ib != nil && ia != ib
        let iu = hasHeader ? find(head, ["einheit", "unit", "kapitel", "lektion"]) : nil
        let ie = hasHeader ? find(head, ["beispiel", "example"]) : nil
        let it = hasHeader ? find(head, ["beispiel (übersetzung)", "beispielübersetzung", "beispiel-übersetzung", "example translation"]) : nil
        let im = hasHeader ? find(head, ["eselsbrücke", "eselsbruecke", "merkhilfe", "mnemonic"]) : nil
        let a = hasHeader ? ia! : 0
        let b = hasHeader ? ib! : 1

        var out: [(unit: String, card: Card)] = []
        var skipped = 0
        for r in rows.dropFirst(hasHeader ? 1 : 0) {
            func cell(_ i: Int?) -> String {
                guard let i = i, i < r.count else { return "" }
                return r[i].trimmingCharacters(in: .whitespacesAndNewlines)
            }
            let ca = cell(a), cb = cell(b)
            if ca.isEmpty || cb.isEmpty { skipped += 1; continue }
            out.append((unit: cell(iu), card: newCard(a: ca, b: cb, ex: cell(ie), exTr: cell(it), mnemonic: cell(im))))
        }
        return finish(.csv, title: fallbackTitle, groups: group(out, fallback: "Importiert"), skipped: skipped)
    }

    // Anki

    private static func stripHTML(_ s: String) -> String {
        var t = s
        for br in ["<br>", "<br/>", "<br />", "<BR>"] { t = t.replacingOccurrences(of: br, with: " ") }
        if let re = try? NSRegularExpression(pattern: "<[^>]+>", options: []) {
            t = re.stringByReplacingMatches(in: t, options: [], range: NSRange(location: 0, length: (t as NSString).length), withTemplate: "")
        }
        for (k, v) in [("&nbsp;", " "), ("&amp;", "&"), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\"")] { t = t.replacingOccurrences(of: k, with: v) }
        return t.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func parseAnki(_ text: String, fallbackTitle: String) -> (result: TransferResult?, error: String?) {
        var out: [(unit: String, card: Card)] = []
        var skipped = 0
        for line in text.components(separatedBy: CharacterSet.newlines) {
            if line.isEmpty || line.hasPrefix("#") { continue }
            let cells = line.components(separatedBy: "\t")
            if cells.count < 2 { skipped += 1; continue }
            let a = stripHTML(cells[0]), b = stripHTML(cells[1])
            if a.isEmpty || b.isEmpty { skipped += 1; continue }
            var unit = ""
            if cells.count > 2 {
                let tag = cells[2].trimmingCharacters(in: .whitespaces).components(separatedBy: " ").first ?? ""
                unit = tag.replacingOccurrences(of: "_", with: " ")
            }
            out.append((unit: unit, card: newCard(a: a, b: b)))
        }
        return finish(.anki, title: fallbackTitle, groups: group(out, fallback: "Importiert"), skipped: skipped)
    }
}
