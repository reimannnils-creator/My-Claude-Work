import Foundation

// ============================================================================
// Regelbasierter Text → Paare (Port von parsePairs / SEPS aus core.js, 1:1).
// Fallback der Kurserstellung, wenn keine KI da ist oder sie nichts Brauchbares liefert.
// ============================================================================

enum PairParser {
    struct Row: Equatable {
        var a: String
        var b: String
    }

    struct Result: Equatable {
        var rows: [Row]
        var skipped: Int
    }

    /// Trennzeichen in dieser Reihenfolge (wie SEPS im Prototyp): Tab, " – ", "=", "→", ";", "|", ": ".
    private static let separators: [NSRegularExpression] = {
        let patterns = ["\\t", "\\s[–—-]\\s", "\\s*=\\s*", "\\s*→\\s*", "\\s*;\\s*", "\\s*\\|\\s*", ":\\s+"]
        return patterns.compactMap { try? NSRegularExpression(pattern: $0, options: []) }
    }()

    private static let numbering: NSRegularExpression? = try? NSRegularExpression(pattern: "^\\s*\\d+[.)]\\s+", options: [])

    /// String.prototype.trim aus JavaScript: auch das Byte-Order-Mark (U+FEFF) fliegt raus.
    static func trimmed(_ s: String) -> String {
        var set = CharacterSet.whitespacesAndNewlines
        set.insert(charactersIn: "\u{FEFF}")
        return s.trimmingCharacters(in: set)
    }

    /// Zeilen ohne führende Nummerierung („1. “, „2) “), getrimmt, ohne leere Zeilen.
    static func cleanLines(_ text: String) -> [String] {
        var out: [String] = []
        for raw in text.components(separatedBy: CharacterSet.newlines) {
            var line = raw
            if let re = numbering {
                let ns = line as NSString
                line = re.stringByReplacingMatches(in: line, options: [], range: NSRange(location: 0, length: ns.length), withTemplate: "")
            }
            line = trimmed(line)
            if !line.isEmpty { out.append(line) }
        }
        return out
    }

    /// Teilt eine Zeile am ersten passenden Trennzeichen (nicht am Zeilenanfang). nil, wenn keines passt oder eine Seite leer bleibt.
    static func splitLine(_ line: String) -> Row? {
        let ns = line as NSString
        let full = NSRange(location: 0, length: ns.length)
        for re in separators {
            guard let m = re.firstMatch(in: line, options: [], range: full), m.range.location > 0 else { continue }
            let a = trimmed(ns.substring(to: m.range.location))
            let b = trimmed(ns.substring(from: m.range.location + m.range.length))
            if !a.isEmpty && !b.isEmpty { return Row(a: a, b: b) }
            return nil
        }
        return nil
    }

    static func parse(_ text: String) -> Result {
        var rows: [Row] = []
        var skipped = 0
        for line in cleanLines(text) {
            if let r = splitLine(line) { rows.append(r) } else { skipped += 1 }
        }
        return Result(rows: rows, skipped: skipped)
    }
}
