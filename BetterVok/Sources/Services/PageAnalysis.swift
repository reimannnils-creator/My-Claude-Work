import Foundation
import NaturalLanguage

// ============================================================================
// Vier Analysen je Foto (v3), damit die KI nicht raten muss:
//  1. Aufbau:   Tabelle (wie viele Spalten), Liste, Fließtext, Überschriften
//  2. Sprachen: welche Sprache steht in welcher Spalte (Latein erkennt eine eigene Regel, NaturalLanguage kennt es nicht)
//  3. Inhalt:   Vokabelliste, Grammatik-Tabelle, Fließtext, Mathe oder Merkzettel
//  4. KI-Blick: die KI sieht das Foto selbst an (Cloud-Modell mit Bild) oder prüft die Lesung auf Lesefehler
// Dazu kommen die zwei Lesungen (OCRConsensus). Alles landet als ehrliches Protokoll in der Info-Tabelle.
// ============================================================================

enum PageContentType: String, Codable {
    case vocabList, grammarTable, prose, math, notes
    var title: String {
        switch self {
        case .vocabList: return "Vokabelliste"
        case .grammarTable: return "Grammatik-Tabelle"
        case .prose: return "Fließtext"
        case .math: return "Mathe"
        case .notes: return "Merkzettel"
        }
    }
}

struct PageAnalysis {
    var label: String
    var agreement: Double = 0
    var addedLines = 0
    var disputed = 0
    var layoutText = ""
    var languages: [String] = []
    var contentType: PageContentType = .notes
    var aiCheck = "ohne KI"

    /// Eine Zeile fürs Protokoll.
    var summary: String {
        let langs = languages.isEmpty ? "Sprache unklar" : languages.map { PageAnalyzer.languageName($0) }.joined(separator: "/")
        let read = "2 Lesungen, \(Int((agreement * 100).rounded())) % gleich" + (addedLines > 0 ? ", \(addedLines) Zeilen ergänzt" : "")
        return "\(label): \(read) · \(layoutText) · \(langs) · \(contentType.title) · \(aiCheck)"
    }
}

enum PageAnalyzer {

    // MARK: 1. Aufbau

    static func layoutText(_ l: PageLayout) -> String {
        if l.lines.isEmpty { return "kein Text" }
        if l.isTable { return "Tabelle mit \(l.columns) Spalten" + (l.header != nil ? " und Kopfzeile" : "") }
        let listy = l.lines.filter { $0.kind == .numbered || $0.kind == .bullet }.count
        if listy * 2 >= l.lines.count { return "Liste mit \(l.lines.count) Zeilen" }
        let heads = l.lines.filter { $0.kind == .heading }.count
        return heads > 0 ? "Text mit \(heads) Überschrift\(heads == 1 ? "" : "en")" : "Fließtext"
    }

    // MARK: 2. Sprachen

    static func languageName(_ code: String) -> String {
        switch code {
        case "la": return "Latein"
        case "de": return "Deutsch"
        case "en": return "Englisch"
        case "fr": return "Französisch"
        case "es": return "Spanisch"
        case "it": return "Italienisch"
        default: return code
        }
    }

    /// Wie lateinisch wirkt ein Text? (Endungen und kleine Wörter; 0...1)
    static func latinScore(_ text: String) -> Double {
        let words = text.lowercased().split(whereSeparator: { !$0.isLetter }).map(String.init).filter { $0.count >= 2 }
        if words.isEmpty { return 0 }
        let endings = ["us", "um", "ae", "is", "orum", "arum", "ibus", "are", "ere", "ire", "avi", "atum", "itum", "tur", "nt", "unt", "ius", "o"]
        let small: Set<String> = ["et", "est", "sunt", "in", "cum", "non", "sed", "ad", "ex", "de", "quod", "qui", "quae", "atque", "neque", "ab", "per"]
        let germanish: Set<String> = ["der", "die", "das", "und", "ist", "ein", "eine", "nicht", "mit", "zu", "von", "sich", "auf"]
        var hits = 0.0
        for w in words {
            if small.contains(w) { hits += 1; continue }
            if germanish.contains(w) { hits -= 1; continue }
            if endings.contains(where: { w.hasSuffix($0) && w.count > $0.count + 1 }) { hits += 0.6 }
        }
        return max(0, min(1, hits / Double(words.count)))
    }

    /// Sprache eines Textstücks: Latein per Regel, sonst NaturalLanguage.
    static func language(of text: String) -> String? {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.count < 3 { return nil }
        if latinScore(t) >= 0.45 { return "la" }
        let r = NLLanguageRecognizer()
        r.languageConstraints = [.german, .english, .french, .spanish, .italian]
        r.processString(t)
        return r.dominantLanguage?.rawValue
    }

    /// Sprachen je Spalte (bei Tabellen) oder des ganzen Textes.
    static func languages(_ l: PageLayout) -> [String] {
        if l.isTable {
            var out: [String] = []
            for c in 0..<l.columns {
                let col = l.lines.compactMap { $0.cells.count > c ? $0.cells[c] : nil }.joined(separator: " ")
                if let lang = language(of: col), !out.contains(lang) { out.append(lang) }
            }
            return out
        }
        let all = l.lines.map { $0.text }.joined(separator: " ")
        // Zeilen wie „amicus – Freund“: beide Seiten getrennt prüfen
        var left: [String] = [], right: [String] = []
        for line in l.lines {
            for sep in [" – ", " - ", " = ", ": ", "\t"] {
                if let r = line.text.range(of: sep) {
                    left.append(String(line.text[..<r.lowerBound])); right.append(String(line.text[r.upperBound...]))
                    break
                }
            }
        }
        if left.count >= 3 {
            var out: [String] = []
            for side in [left, right] { if let lang = language(of: side.joined(separator: " ")), !out.contains(lang) { out.append(lang) } }
            if !out.isEmpty { return out }
        }
        return language(of: all).map { [$0] } ?? []
    }

    // MARK: 3. Inhalt

    static func contentType(_ l: PageLayout) -> PageContentType {
        let texts = l.lines.map { $0.text }
        if texts.isEmpty { return .notes }
        let joined = texts.joined(separator: "\n")
        let mathChars = joined.filter { "=+−-×·:÷/^√²³%<>∫π".contains($0) || $0.isNumber }.count
        let letters = joined.filter { $0.isLetter }.count
        if mathChars > 0 && Double(mathChars) > 0.35 * Double(max(1, letters)) && joined.contains("=") { return .math }
        let low = joined.lowercased()
        let grammarWords = ["nominativ", "genitiv", "dativ", "akkusativ", "ablativ", "vokativ", "singular", "plural", "präsens", "perfekt",
                            "imperfekt", "futur", "konjugation", "deklination", "1. person", "2. person", "3. person", "infinitiv"]
        let g = grammarWords.filter { low.contains($0) }.count
        if g >= 2 { return .grammarTable }
        let pairish = texts.filter { t in [" – ", " - ", " = ", ": ", "\t"].contains(where: { t.contains($0) }) }.count
        if l.isTable || Double(pairish) >= 0.45 * Double(texts.count) { return .vocabList }
        let avgWords = Double(texts.map { $0.split(separator: " ").count }.reduce(0, +)) / Double(texts.count)
        if avgWords >= 9 { return .prose }
        return .notes
    }

    /// Analysen 1 bis 3 auf einen Schlag (4 = KI-Blick wird vom CourseBuilder ergänzt).
    static func analyze(label: String, merge: OCRMergeResult) -> PageAnalysis {
        var a = PageAnalysis(label: label)
        a.agreement = merge.agreement
        a.addedLines = merge.addedLines
        a.disputed = merge.disputed.count
        a.layoutText = layoutText(merge.layout)
        a.languages = languages(merge.layout)
        a.contentType = contentType(merge.layout)
        return a
    }

    /// Kurzer Steckbrief für die KI (hilft beim Sortieren und bei den Spalten).
    static func briefing(_ analyses: [PageAnalysis]) -> String {
        return analyses.map { a in
            "- \(a.label): \(a.layoutText); Sprachen: \(a.languages.map { languageName($0) }.joined(separator: ", ")); Inhalt: \(a.contentType.title); unsichere Wörter: \(a.disputed)"
        }.joined(separator: "\n")
    }
}
