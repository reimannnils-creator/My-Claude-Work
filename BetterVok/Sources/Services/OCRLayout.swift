import Foundation

// ============================================================================
// Layout-Analyse der Texterkennung: macht aus Textstücken mit Positionen (Bounding Boxes) Zeilen, Spalten (Tabellen),
// Überschriften und nummerierte Listen. Reine Rechnung ohne Vision-Abhängigkeit (Vision liefert nur die Eingabe, siehe OCRReader).
//
// Koordinaten: y nach unten, die Einheit ist die BILDHÖHE (x ist schon mit dem Seitenverhältnis Breite/Höhe multipliziert).
// So sind Abstände in x und y direkt vergleichbar mit der Texthöhe.
// ============================================================================

struct OCRBox: Equatable {
    var x0: Double
    var y0: Double
    var x1: Double
    var y1: Double
    var width: Double { return x1 - x0 }
    var height: Double { return y1 - y0 }
    var midX: Double { return (x0 + x1) / 2 }
    var midY: Double { return (y0 + y1) / 2 }
}

struct OCRWordBox: Equatable {
    var text: String
    var box: OCRBox
}

/// Eine erkannte Textzeile (Vision: VNRecognizedTextObservation) mit Wortpositionen.
struct OCRObservation: Equatable {
    var text: String
    var box: OCRBox
    var confidence: Double
    var words: [OCRWordBox] = []
    /// Neigung der Grundlinie (dy/dx, y nach unten), wenn bekannt. Dient zum Geradeziehen schief fotografierter Seiten.
    var slope: Double? = nil
}

enum LayoutKind: String {
    case heading, table, numbered, bullet, text
}

struct LayoutLine: Equatable {
    var kind: LayoutKind
    /// Tabelle: eine Zelle je Spalte (leere erlaubt). Sonst genau ein Eintrag.
    var cells: [String]
    var number: Int? = nil
    var confidence: Double = 1
    /// Größerer Abstand zur Zeile davor (Absatzgrenze).
    var gapBefore: Bool = false
    var text: String { return cells.filter { !$0.isEmpty }.joined(separator: " ") }
}

struct PageLayout: Equatable {
    var lines: [LayoutLine] = []
    var columns: Int = 1
    var averageConfidence: Double = 1
    /// Wörter, die die Erkennung nur unsicher gelesen hat (klein geschrieben, ab 3 Zeichen).
    var lowConfidenceWords: [String] = []
    /// Kopfzeile einer Tabelle („Englisch | Deutsch“), falls vorhanden. Sie ist aus `lines` schon entfernt.
    var header: [String]? = nil
    var isTable: Bool { return columns >= 2 }
}

enum OCRLayout {

    /// Wörter, die als Spaltenkopf einer Tabelle gelten (kleingeschrieben, ohne Doppelpunkt).
    static let headerWords: Set<String> = [
        "englisch", "deutsch", "english", "german", "französisch", "franzoesisch", "français", "francais", "french",
        "spanisch", "spanish", "español", "espanol", "latein", "latin", "lateinisch", "italienisch", "italiano", "italian",
        "vokabel", "vokabeln", "vocabulary", "vocab", "wort", "wörter", "woerter", "bedeutung", "übersetzung", "uebersetzung",
        "translation", "begriff", "erklärung", "erklaerung", "definition", "beispiel", "beispielsatz", "example", "meaning",
        "frage", "antwort", "question", "answer", "singular", "plural", "infinitiv", "lösung", "loesung"
    ]

    // MARK: Hauptfunktion

    static func analyze(_ observations: [OCRObservation]) -> PageLayout {
        var layout = PageLayout()
        let usable = observations.filter { !trimmed($0.text).isEmpty }
        if usable.isEmpty { return layout }

        // Mittlere Sicherheit (nach Textlänge gewichtet) und unsichere Wörter.
        var weighted = 0.0
        var weight = 0.0
        for o in usable {
            let w = Double(max(1, o.text.count))
            weighted += o.confidence * w
            weight += w
        }
        layout.averageConfidence = weight > 0 ? weighted / weight : 1

        // 1. Textstücke (Zellen-Kandidaten): Zeilen an großen Lücken teilen.
        var pieces = usable.flatMap { splitPieces(of: $0) }
        if pieces.isEmpty { return layout }

        // 2. Schiefe der Seite ausgleichen.
        let slope = pageSlope(usable)
        if abs(slope) > 0.004 {
            for i in pieces.indices {
                // Beobachtetes y = wahres y + Neigung * x: die Neigung wieder abziehen.
                let dy = slope * pieces[i].box.midX
                pieces[i].box.y0 -= dy
                pieces[i].box.y1 -= dy
            }
        }
        let medianH = max(0.004, median(pieces.map { $0.box.height }))

        // 3. Zeilen bilden.
        let rows = cluster(pieces, medianHeight: medianH)

        // 4. Spalten bestimmen.
        let multi = rows.filter { $0.count >= 2 }
        var anchors: [Double] = []
        if multi.count >= 2 && Double(multi.count) >= 0.35 * Double(rows.count) {
            anchors = columnAnchors(multi, tolerance: medianH)
        }
        layout.columns = anchors.count >= 2 ? anchors.count : 1

        // 5. Zeilen klassifizieren.
        var lines: [LayoutLine] = []
        var previousMid: Double? = nil
        var pitches: [Double] = []
        for i in 1..<max(1, rows.count) { pitches.append(rowMid(rows[i]) - rowMid(rows[i - 1])) }
        let pitch = max(medianH, median(pitches.filter { $0 > 0 }))

        for row in rows {
            let mid = rowMid(row)
            let gap = previousMid != nil && (mid - (previousMid ?? mid)) > 1.8 * pitch
            previousMid = mid
            let conf = row.reduce(0.0) { $0 + $1.confidence } / Double(max(1, row.count))
            for p in row where p.confidence < 0.5 {
                for word in p.text.split(whereSeparator: { $0.isWhitespace }) {
                    let w = String(word).lowercased().trimmingCharacters(in: .punctuationCharacters)
                    if w.count >= 3 { layout.lowConfidenceWords.append(w) }
                }
            }

            if layout.columns >= 2 {
                if row.count >= 2 {
                    var cells = [String](repeating: "", count: anchors.count)
                    for p in row {
                        let j = columnIndex(of: p.box.x0, anchors: anchors, tolerance: medianH)
                        cells[j] = cells[j].isEmpty ? p.text : cells[j] + " " + p.text
                    }
                    lines.append(LayoutLine(kind: .table, cells: cells, confidence: conf, gapBefore: gap))
                    continue
                }
                if let only = row.first, let line = singleLine(only, medianHeight: medianH, confidence: conf, gap: gap) {
                    // Allein stehende Zelle direkt an einer Spalte (nicht Überschrift, nicht nummeriert): Zeile der Tabelle mit leeren Nachbarn.
                    if line.kind == .text {
                        let j = columnIndex(of: only.box.x0, anchors: anchors, tolerance: medianH)
                        let near = abs(only.box.x0 - anchors[j]) <= medianH
                        if near {
                            var cells = [String](repeating: "", count: anchors.count)
                            cells[j] = only.text
                            lines.append(LayoutLine(kind: .table, cells: cells, confidence: conf, gapBefore: gap))
                            continue
                        }
                    }
                    lines.append(line)
                }
                continue
            }

            // Keine Tabelle: mehrere Stücke einer Zeile (große Lücken) bleiben als Text mit Tab, damit der Regel-Parser sie trennen kann.
            if row.count >= 2 {
                let joined = row.map { $0.text }.joined(separator: "\t")
                lines.append(LayoutLine(kind: .text, cells: [joined], confidence: conf, gapBefore: gap))
            } else if let only = row.first, let line = singleLine(only, medianHeight: medianH, confidence: conf, gap: gap) {
                lines.append(line)
            }
        }

        // 6. Kopfzeile der Tabelle („Englisch | Deutsch“) erkennen und entfernen; davor dürfen nur Überschriften stehen.
        if layout.columns >= 2, let firstTable = lines.firstIndex(where: { $0.kind != .heading }),
           lines[firstTable].kind == .table, isHeader(lines[firstTable].cells) {
            layout.header = lines[firstTable].cells
            lines.remove(at: firstTable)
        }
        layout.lines = lines
        return layout
    }

    // MARK: Textstücke

    private struct Piece {
        var text: String
        var box: OCRBox
        var confidence: Double
    }

    private static func splitPieces(of o: OCRObservation) -> [Piece] {
        let words = o.words.filter { !trimmed($0.text).isEmpty }.sorted { $0.box.x0 < $1.box.x0 }
        if words.count < 2 {
            return [Piece(text: trimmed(o.text), box: o.box, confidence: o.confidence)]
        }
        let h = max(0.004, median(words.map { $0.box.height }))
        var out: [Piece] = []
        var curText = words[0].text
        var curBox = words[0].box
        for w in words.dropFirst() {
            let gap = w.box.x0 - curBox.x1
            if gap > 1.3 * h {
                out.append(Piece(text: trimmed(curText), box: curBox, confidence: o.confidence))
                curText = w.text
                curBox = w.box
            } else {
                curText += " " + w.text
                curBox = OCRBox(x0: min(curBox.x0, w.box.x0), y0: min(curBox.y0, w.box.y0), x1: max(curBox.x1, w.box.x1), y1: max(curBox.y1, w.box.y1))
            }
        }
        out.append(Piece(text: trimmed(curText), box: curBox, confidence: o.confidence))
        return out
    }

    /// Mittlere Neigung der Zeilen (Median), 0 wenn unbekannt.
    private static func pageSlope(_ observations: [OCRObservation]) -> Double {
        let slopes = observations.compactMap { $0.slope }
        if slopes.count < 3 { return 0 }
        return median(slopes)
    }

    // MARK: Zeilen und Spalten

    private static func rowMid(_ row: [Piece]) -> Double {
        return row.reduce(0.0) { $0 + $1.box.midY } / Double(max(1, row.count))
    }

    private static func cluster(_ pieces: [Piece], medianHeight: Double) -> [[Piece]] {
        let sorted = pieces.sorted { $0.box.midY < $1.box.midY }
        var rows: [[Piece]] = []
        for p in sorted {
            if var last = rows.last {
                let mean = rowMid(last)
                let rowH = median(last.map { $0.box.height })
                if abs(p.box.midY - mean) <= 0.55 * min(p.box.height, rowH) {
                    last.append(p)
                    rows[rows.count - 1] = last
                    continue
                }
            }
            rows.append([p])
        }
        return rows.map { $0.sorted { $0.box.x0 < $1.box.x0 } }
    }

    /// Linke Kanten der Stücke in Zeilen mit mehreren Stücken zu Spaltenankern bündeln.
    private static func columnAnchors(_ rows: [[Piece]], tolerance: Double) -> [Double] {
        let edges = rows.flatMap { $0.map { $0.box.x0 } }.sorted()
        var clusters: [[Double]] = []
        for e in edges {
            if var last = clusters.last, e - (last.last ?? e) <= tolerance {
                last.append(e)
                clusters[clusters.count - 1] = last
            } else {
                clusters.append([e])
            }
        }
        let need = max(2, Int((0.3 * Double(rows.count)).rounded(.up)))
        var kept = clusters.filter { $0.count >= need }
        if kept.count > 6 { kept = Array(kept.sorted { $0.count > $1.count }.prefix(6)) }
        return kept.map { $0.reduce(0, +) / Double($0.count) }.sorted()
    }

    private static func columnIndex(of x0: Double, anchors: [Double], tolerance: Double) -> Int {
        var idx = 0
        for (j, a) in anchors.enumerated() where a <= x0 + tolerance { idx = j }
        return idx
    }

    // MARK: Einzelne Zeilen (Überschrift, Nummer, Aufzählung, Text)

    private static let numberedRegex = try? NSRegularExpression(pattern: "^\\s*(\\d{1,3})\\s*[.)]\\s+(.+)$", options: [])
    private static let bulletRegex = try? NSRegularExpression(pattern: "^\\s*[•·▪‣◦*–—-]\\s+(.+)$", options: [])
    /// „Unit 3“, „Lektion 5“, „Kapitel II“ am Zeilenanfang: Überschrift, auch wenn danach ein Doppelpunkt oder Strich folgt.
    private static let numberedHeadingRegex = try? NSRegularExpression(
        pattern: "^(unit|lektion|kapitel|lesson|chapter|teil|part|section|abschnitt|topic|seite|page)\\s+(\\d+|[ivx]{1,4})\\b",
        options: [.caseInsensitive])
    /// Wörter wie „Vokabeln“ oder „Thema“ allein am Zeilenanfang (ohne Trennzeichen) sind Überschriften.
    private static let wordHeadingRegex = try? NSRegularExpression(
        pattern: "^(vocabulary|vokabeln|wortschatz|thema|wörter|words)\\b",
        options: [.caseInsensitive])

    private static func singleLine(_ p: Piece, medianHeight: Double, confidence: Double, gap: Bool) -> LayoutLine? {
        let text = trimmed(p.text)
        if text.isEmpty { return nil }
        let ns = text as NSString
        let full = NSRange(location: 0, length: ns.length)
        if let re = numberedRegex, let m = re.firstMatch(in: text, options: [], range: full), m.numberOfRanges == 3 {
            let n = Int(ns.substring(with: m.range(at: 1)))
            let rest = trimmed(ns.substring(with: m.range(at: 2)))
            return LayoutLine(kind: .numbered, cells: [rest], number: n, confidence: confidence, gapBefore: gap)
        }
        if let re = bulletRegex, let m = re.firstMatch(in: text, options: [], range: full), m.numberOfRanges == 2 {
            return LayoutLine(kind: .bullet, cells: [trimmed(ns.substring(with: m.range(at: 1)))], confidence: confidence, gapBefore: gap)
        }
        if looksLikeHeading(text, height: p.box.height, medianHeight: medianHeight) {
            var title = text
            while title.hasSuffix(":") { title.removeLast() }
            return LayoutLine(kind: .heading, cells: [trimmed(title)], confidence: confidence, gapBefore: gap)
        }
        return LayoutLine(kind: .text, cells: [text], confidence: confidence, gapBefore: gap)
    }

    /// Sieht die Zeile wie eine Überschrift aus? `contextual`: Texteingabe ohne Schriftgröße; dort entscheidet die Nachbarzeile (siehe layout(fromPlainText:)).
    static func looksLikeHeading(_ text: String, height: Double, medianHeight: Double, contextual: Bool = false) -> Bool {
        let words = text.split(whereSeparator: { $0.isWhitespace })
        if words.isEmpty || words.count > 8 || text.count > 60 { return false }
        let last = text.last ?? " "
        if last == "." || last == "!" || last == "?" || last == "," || last == ";" { return false }
        let ns = text as NSString
        let full = NSRange(location: 0, length: ns.length)
        if let re = numberedHeadingRegex, re.firstMatch(in: text, options: [], range: full) != nil { return true }
        if PairParser.splitLine(text) != nil { return false }
        if let re = wordHeadingRegex, re.firstMatch(in: text, options: [], range: full) != nil { return true }
        if contextual { return words.count <= 6 }
        if height >= 1.25 * medianHeight { return true }
        if last == ":" && words.count <= 6 { return true }
        let letters = text.filter { $0.isLetter }
        if letters.count >= 3 && letters.allSatisfy({ $0.isUppercase }) { return true }
        return false
    }

    static func isHeader(_ cells: [String]) -> Bool {
        let filled = cells.map { trimmed($0).lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ": ")) }.filter { !$0.isEmpty }
        if filled.count < 2 { return false }
        return filled.allSatisfy { headerWords.contains($0) }
    }

    // MARK: Ausgabe als Text

    /// Strukturierter Text für die KI und den Regel-Parser: „# Überschrift“, Zellen mit „ | “, Nummern bleiben, Absätze als Leerzeile.
    static func structuredText(_ layout: PageLayout) -> String {
        var out: [String] = []
        if let h = layout.header { out.append("[Spalten: " + h.joined(separator: " | ") + "]") }
        for line in layout.lines {
            if line.gapBefore && !out.isEmpty { out.append("") }
            switch line.kind {
            case .heading: out.append("# " + line.text)
            case .table: out.append(line.cells.map { $0.replacingOccurrences(of: "|", with: "/") }.joined(separator: " | "))
            case .numbered: out.append("\(line.number ?? 0). " + line.text)
            case .bullet: out.append("- " + line.text)
            case .text: out.append(line.text.replacingOccurrences(of: "\t", with: " | "))
            }
        }
        return out.joined(separator: "\n")
    }

    /// Layout aus eingefügtem Text (ohne Positionen): Überschriften erkennen, Rest bleibt Text.
    static func layout(fromPlainText text: String) -> PageLayout {
        let lines = text.components(separatedBy: CharacterSet.newlines).map { trimmed($0) }
        var layout = PageLayout()
        var i = 0
        var blank = false
        while i < lines.count {
            let line = lines[i]
            i += 1
            if line.isEmpty { blank = true; continue }
            let gap = blank
            blank = false
            let ns = line as NSString
            let full = NSRange(location: 0, length: ns.length)
            if let re = numberedRegex, let m = re.firstMatch(in: line, options: [], range: full), m.numberOfRanges == 3 {
                let rest = trimmed(ns.substring(with: m.range(at: 2)))
                layout.lines.append(LayoutLine(kind: .numbered, cells: [rest], number: Int(ns.substring(with: m.range(at: 1))), gapBefore: gap))
                continue
            }
            // Überschrift: kurz, ohne Trennzeichen, und danach kommt eine Zeile mit Trennzeichen (oder die Zeile endet mit „:“).
            var nextHasPair = false
            var j = i
            while j < lines.count && lines[j].isEmpty { j += 1 }
            if j < lines.count { nextHasPair = PairParser.splitLine(PairParser.cleanLines(lines[j]).first ?? "") != nil }
            if (nextHasPair || line.hasSuffix(":")) && looksLikeHeading(line, height: 1, medianHeight: 1, contextual: true) {
                var title = line
                while title.hasSuffix(":") { title.removeLast() }
                layout.lines.append(LayoutLine(kind: .heading, cells: [trimmed(title)], gapBefore: gap))
            } else {
                layout.lines.append(LayoutLine(kind: .text, cells: [line], gapBefore: gap))
            }
        }
        return layout
    }

    // MARK: Zahlen

    private static func trimmed(_ s: String) -> String { return PairParser.trimmed(s) }

    static func median(_ values: [Double]) -> Double {
        if values.isEmpty { return 0 }
        let s = values.sorted()
        let mid = s.count / 2
        return s.count % 2 == 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2
    }
}
