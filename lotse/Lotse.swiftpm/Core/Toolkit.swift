// Toolkit.swift – Werkzeugkasten (neu in 1.4): 120 kleine Offline-Werkzeuge für Text, Zahlen, Umrechnungen,
// Datum, Zufall und Entwickler-Aufgaben. Alles läuft sofort auf dem Gerät, ohne Modell und ohne Internet.
// Die KI kann die Werkzeuge über „use_toolkit“ ebenfalls aufrufen.

import Foundation
import CryptoKit

enum MiniToolCategory: String, CaseIterable, Identifiable, Sendable {
    case text, numbers, convert, date, random, developer
    var id: String { rawValue }
    var label: String {
        switch self {
        case .text: return "Text"
        case .numbers: return "Zahlen & Rechnen"
        case .convert: return "Umrechnen"
        case .date: return "Datum & Zeit"
        case .random: return "Zufall & Erzeugen"
        case .developer: return "Entwickler"
        }
    }
    var symbol: String {
        switch self {
        case .text: return "textformat"
        case .numbers: return "function"
        case .convert: return "arrow.left.arrow.right"
        case .date: return "calendar"
        case .random: return "dice"
        case .developer: return "chevron.left.forwardslash.chevron.right"
        }
    }
}

struct MiniTool: Identifiable {
    let id: String
    let category: MiniToolCategory
    let name: String
    let symbol: String
    let hint: String
    let inputLabel: String
    let paramLabel: String?
    let paramDefault: String
    let run: (String, String) -> String

    init(_ id: String, _ category: MiniToolCategory, _ name: String, _ symbol: String, _ hint: String,
         input: String = "Text", param: String? = nil, paramDefault: String = "",
         run: @escaping (String, String) -> String) {
        self.id = id
        self.category = category
        self.name = name
        self.symbol = symbol
        self.hint = hint
        self.inputLabel = input
        self.paramLabel = param
        self.paramDefault = paramDefault
        self.run = run
    }
}

// MARK: - Hilfsfunktionen

enum TK {
    static func lines(_ s: String) -> [String] { s.components(separatedBy: "\n") }

    static func words(_ s: String) -> [String] {
        s.components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }
    }

    /// Zahlen aus Text – deutsches Komma oder Punkt als Dezimaltrenner.
    static func numbers(_ s: String) -> [Double] {
        guard let re = try? NSRegularExpression(pattern: "-?\\d+(?:[.,]\\d+)?") else { return [] }
        let ns = s as NSString
        return re.matches(in: s, range: NSRange(location: 0, length: ns.length)).compactMap { m in
            Double(ns.substring(with: m.range).replacingOccurrences(of: ",", with: "."))
        }
    }

    static func number(_ s: String) -> Double? { numbers(s).first }

    /// Sichere Umwandlung in Int (riesige Zahlen oder NaN brachten Int() zum Absturz).
    static func int(_ d: Double?, _ fallback: Int) -> Int {
        guard let d, d.isFinite else { return fallback }
        return Int(max(-1e15, min(1e15, d)))
    }

    static let formatter: NumberFormatter = {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.numberStyle = .decimal
        f.maximumFractionDigits = 6
        return f
    }()

    static func fmt(_ d: Double, digits: Int = 4) -> String {
        guard d.isFinite else { return "–" }
        let f = NumberFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.numberStyle = .decimal
        f.maximumFractionDigits = digits
        return f.string(from: NSNumber(value: d)) ?? String(d)
    }

    static func money(_ d: Double) -> String { fmt(d, digits: 2) + " €" }

    static let dateFormats = ["dd.MM.yyyy", "d.M.yyyy", "yyyy-MM-dd", "dd.MM.yy", "d.M.yy"]

    static func date(_ s: String) -> Date? {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        for f in dateFormats {
            let df = DateFormatter()
            df.locale = Locale(identifier: "de_DE")
            df.dateFormat = f
            if let d = df.date(from: t) { return d }
        }
        return nil
    }

    static func dates(_ s: String) -> [Date] {
        s.components(separatedBy: CharacterSet(charactersIn: " \n;–")).filter { $0.contains(".") || $0.count == 10 }.compactMap { date($0) }
    }

    static func show(_ d: Date, time: Bool = false) -> String {
        let df = DateFormatter()
        df.locale = Locale(identifier: "de_DE")
        df.dateFormat = time ? "EEEE, d. MMMM yyyy, HH:mm:ss" : "EEEE, d. MMMM yyyy"
        return df.string(from: d)
    }

    static func regexAll(_ pattern: String, _ s: String) -> [String] {
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return [] }
        let ns = s as NSString
        return re.matches(in: s, range: NSRange(location: 0, length: ns.length)).map { ns.substring(with: $0.range) }
    }

    static func isPrime(_ n: Int) -> Bool {
        if n < 2 { return false }
        if n < 4 { return true }
        if n % 2 == 0 { return false }
        var i = 3
        while i * i <= n {
            if n % i == 0 { return false }
            i += 2
        }
        return true
    }

    static func gcd(_ a: Int, _ b: Int) -> Int { b == 0 ? abs(a) : gcd(b, a % b) }

    static func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }

    static func caseWords(_ s: String) -> [String] {
        // trennt auch camelCase und snake_case
        var spaced = ""
        var prevLower = false
        for ch in s {
            if ch.isUppercase && prevLower { spaced.append(" ") }
            spaced.append(ch)
            prevLower = ch.isLowercase
        }
        return spaced.components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }.map { $0.lowercased() }
    }

    static func umlauts(_ s: String) -> String {
        var t = s
        for (a, b) in [("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("Ä", "Ae"), ("Ö", "Oe"), ("Ü", "Ue"), ("ß", "ss")] {
            t = t.replacingOccurrences(of: a, with: b)
        }
        return t.folding(options: .diacriticInsensitive, locale: Locale(identifier: "de_DE"))
    }

    static func roman(_ n: Int) -> String {
        guard n > 0 && n < 4000 else { return "Nur 1 bis 3999 möglich." }
        let table: [(Int, String)] = [(1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"), (90, "XC"),
                                      (50, "L"), (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]
        var rest = n
        var out = ""
        for (v, s) in table {
            while rest >= v { out += s; rest -= v }
        }
        return out
    }

    static func fromRoman(_ s: String) -> Int? {
        let map: [Character: Int] = ["I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000]
        let chars = Array(s.uppercased().filter { !$0.isWhitespace })
        guard !chars.isEmpty else { return nil }
        var total = 0
        for i in 0..<chars.count {
            guard let v = map[chars[i]] else { return nil }
            if i + 1 < chars.count, let n = map[chars[i + 1]], n > v { total -= v } else { total += v }
        }
        return total
    }

    static let morse: [Character: String] = [
        "a": ".-", "b": "-...", "c": "-.-.", "d": "-..", "e": ".", "f": "..-.", "g": "--.", "h": "....", "i": "..", "j": ".---",
        "k": "-.-", "l": ".-..", "m": "--", "n": "-.", "o": "---", "p": ".--.", "q": "--.-", "r": ".-.", "s": "...", "t": "-",
        "u": "..-", "v": "...-", "w": ".--", "x": "-..-", "y": "-.--", "z": "--..", "0": "-----", "1": ".----", "2": "..---",
        "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.", ".": ".-.-.-", ",": "--..--", "?": "..--.."
    ]

    static let passWords = ["Anker", "Birke", "Wolke", "Leuchtturm", "Hafen", "Kompass", "Möwe", "Brise", "Düne", "Flut", "Ebbe", "Segel", "Welle",
                            "Fjord", "Insel", "Kran", "Muschel", "Qualle", "Robbe", "Sturm", "Tau", "Ufer", "Watt", "Zander", "Boje", "Deich",
                            "Fähre", "Gischt", "Kutter", "Lotse", "Mole", "Riff", "Sand", "Tide", "Wind", "Bucht", "Kap", "Lagune", "Strand", "Koje"]

    static func randomPassword(_ length: Int, symbols: Bool) -> String {
        let base = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        let chars = Array(base + (symbols ? "!#$%&*+-=?@_" : ""))
        var out = ""
        for _ in 0..<max(4, min(length, 128)) { out.append(chars.randomElement() ?? "x") }
        return out
    }

    static func linear(_ id: String, _ name: String, from: String, to: String, factor: Double, symbol: String) -> MiniTool {
        MiniTool(id, .convert, name, symbol, "Rechnet \(from) in \(to) um (mehrere Werte möglich).", input: "Werte in \(from)") { input, _ in
            let ns = TK.numbers(input)
            guard !ns.isEmpty else { return "Bitte eine Zahl eingeben." }
            return ns.map { "\(TK.fmt($0)) \(from) = \(TK.fmt($0 * factor)) \(to)" }.joined(separator: "\n")
        }
    }
}

// MARK: - Katalog

enum Toolkit {
    static let all: [MiniTool] = textTools + numberTools + convertTools + dateTools + randomTools + developerTools

    static func tool(_ id: String) -> MiniTool? { all.first { $0.id == id } }

    // MARK: Text (30)
    static let textTools: [MiniTool] = [
        MiniTool("upper", .text, "GROSSBUCHSTABEN", "textformat.size.larger", "Alles in Großbuchstaben.") { t, _ in t.uppercased() },
        MiniTool("lower", .text, "kleinbuchstaben", "textformat.size.smaller", "Alles in Kleinbuchstaben.") { t, _ in t.lowercased() },
        MiniTool("title", .text, "Jedes Wort Groß", "textformat", "Jedes Wort beginnt groß.") { t, _ in t.capitalized(with: Locale(identifier: "de_DE")) },
        MiniTool("sentence", .text, "Satzanfänge groß", "textformat.abc", "Nur der Anfang jedes Satzes groß.") { t, _ in
            var out = ""
            var cap = true
            for ch in t.lowercased() {
                if cap && ch.isLetter { out += String(ch).uppercased(); cap = false } else { out.append(ch) }
                if ".!?\n".contains(ch) { cap = true }
            }
            return out
        },
        MiniTool("count", .text, "Zählen", "number", "Zeichen, Wörter, Zeilen, Sätze und Absätze.") { t, _ in
            let sentences = t.components(separatedBy: CharacterSet(charactersIn: ".!?")).filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }.count
            let paragraphs = t.components(separatedBy: "\n\n").filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }.count
            return """
            Zeichen: \(t.count)
            Zeichen ohne Leerzeichen: \(t.filter { !$0.isWhitespace }.count)
            Wörter: \(TK.words(t).count)
            Zeilen: \(t.isEmpty ? 0 : TK.lines(t).count)
            Sätze: \(sentences)
            Absätze: \(paragraphs)
            """
        },
        MiniTool("reverse", .text, "Text umdrehen", "arrow.uturn.left", "Zeichen in umgekehrter Reihenfolge.") { t, _ in String(t.reversed()) },
        MiniTool("reverselines", .text, "Zeilen umdrehen", "arrow.up.arrow.down", "Letzte Zeile zuerst.") { t, _ in TK.lines(t).reversed().joined(separator: "\n") },
        MiniTool("sortaz", .text, "Zeilen sortieren A–Z", "arrow.down", "Alphabetisch, Groß/klein egal.") { t, _ in
            TK.lines(t).sorted { $0.localizedCaseInsensitiveCompare($1) == .orderedAscending }.joined(separator: "\n")
        },
        MiniTool("sortza", .text, "Zeilen sortieren Z–A", "arrow.up", "Umgekehrt alphabetisch.") { t, _ in
            TK.lines(t).sorted { $0.localizedCaseInsensitiveCompare($1) == .orderedDescending }.joined(separator: "\n")
        },
        MiniTool("sortlen", .text, "Zeilen nach Länge", "text.alignleft", "Kürzeste Zeile zuerst.") { t, _ in TK.lines(t).sorted { $0.count < $1.count }.joined(separator: "\n") },
        MiniTool("unique", .text, "Doppelte Zeilen entfernen", "line.3.horizontal.decrease", "Jede Zeile nur einmal, Reihenfolge bleibt.") { t, _ in
            var seen = Set<String>()
            return TK.lines(t).filter { seen.insert($0).inserted }.joined(separator: "\n")
        },
        MiniTool("shuffle", .text, "Zeilen mischen", "shuffle", "Zufällige Reihenfolge.") { t, _ in TK.lines(t).shuffled().joined(separator: "\n") },
        MiniTool("clean", .text, "Leerzeichen bereinigen", "sparkle.magnifyingglass", "Doppelte Leerzeichen und Ränder entfernen.") { t, _ in
            TK.lines(t).map { line in
                line.components(separatedBy: " ").filter { !$0.isEmpty }.joined(separator: " ")
            }.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
        },
        MiniTool("noempty", .text, "Leere Zeilen entfernen", "minus.circle", "Nur Zeilen mit Inhalt behalten.") { t, _ in
            TK.lines(t).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }.joined(separator: "\n")
        },
        MiniTool("numberlines", .text, "Zeilen nummerieren", "list.number", "1. 2. 3. vor jede Zeile.") { t, _ in
            TK.lines(t).enumerated().map { "\($0.offset + 1). \($0.element)" }.joined(separator: "\n")
        },
        MiniTool("bullets", .text, "Als Aufzählung", "list.bullet", "• vor jede Zeile.") { t, _ in
            TK.lines(t).filter { !$0.isEmpty }.map { "• " + $0 }.joined(separator: "\n")
        },
        MiniTool("joinlines", .text, "Zeilen verbinden", "arrow.right.to.line", "Zeilen mit Trennzeichen zu einer Zeile.", param: "Trennzeichen", paramDefault: ", ") { t, p in
            TK.lines(t).filter { !$0.isEmpty }.joined(separator: p)
        },
        MiniTool("splitlines", .text, "In Zeilen aufteilen", "arrow.turn.down.right", "Text an einem Trennzeichen in Zeilen teilen.", param: "Trennzeichen", paramDefault: ",") { t, p in
            t.components(separatedBy: p.isEmpty ? "," : p).map { $0.trimmingCharacters(in: .whitespaces) }.joined(separator: "\n")
        },
        MiniTool("oneline", .text, "Umbrüche entfernen", "text.word.spacing", "Mehrere Zeilen zu einem Absatz.") { t, _ in
            TK.lines(t).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }.joined(separator: " ")
        },
        MiniTool("replace", .text, "Suchen & Ersetzen", "arrow.2.squarepath", "Format im zweiten Feld: alt => neu", param: "alt => neu", paramDefault: " => ") { t, p in
            let parts = p.components(separatedBy: "=>")
            guard parts.count == 2 else { return "Bitte „alt => neu“ eingeben." }
            let a = parts[0].trimmingCharacters(in: .whitespaces)
            guard !a.isEmpty else { return t }
            return t.replacingOccurrences(of: a, with: parts[1].trimmingCharacters(in: .whitespaces))
        },
        MiniTool("emails", .text, "E-Mail-Adressen finden", "envelope", "Alle E-Mail-Adressen aus einem Text.") { t, _ in
            let r = TK.regexAll("[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}", t)
            return r.isEmpty ? "Keine gefunden." : Array(Set(r)).sorted().joined(separator: "\n")
        },
        MiniTool("urls", .text, "Links finden", "link", "Alle Web-Adressen aus einem Text.") { t, _ in
            let r = TK.regexAll("https?://[^\\s)\\]>\"]+", t)
            return r.isEmpty ? "Keine gefunden." : r.joined(separator: "\n")
        },
        MiniTool("extractnumbers", .text, "Zahlen herausziehen", "number.circle", "Alle Zahlen aus einem Text.") { t, _ in
            let n = TK.numbers(t)
            return n.isEmpty ? "Keine Zahlen gefunden." : n.map { TK.fmt($0) }.joined(separator: "\n")
        },
        MiniTool("wordfreq", .text, "Häufigste Wörter", "chart.bar", "Die 20 häufigsten Wörter (ab 3 Buchstaben).") { t, _ in
            var counts: [String: Int] = [:]
            for w in TK.words(t.lowercased()) where w.count >= 3 { counts[w, default: 0] += 1 }
            let top = counts.sorted { $0.value == $1.value ? $0.key < $1.key : $0.value > $1.value }.prefix(20)
            return top.isEmpty ? "Kein Text." : top.map { "\($0.value)× \($0.key)" }.joined(separator: "\n")
        },
        MiniTool("readtime", .text, "Lese- und Sprechzeit", "clock", "Bei 230 Wörtern/Minute lesen, 140 sprechen.") { t, _ in
            let w = Double(TK.words(t).count)
            return "Wörter: \(Int(w))\nLesezeit: ca. \(TK.fmt(w / 230, digits: 1)) Minuten\nSprechzeit: ca. \(TK.fmt(w / 140, digits: 1)) Minuten"
        },
        MiniTool("slug", .text, "URL-Slug", "link.badge.plus", "„Mein toller Titel“ → mein-toller-titel") { t, _ in
            TK.caseWords(TK.umlauts(t)).joined(separator: "-")
        },
        MiniTool("camel", .text, "camelCase", "character.cursor.ibeam", "Für Variablennamen.") { t, _ in
            let w = TK.caseWords(TK.umlauts(t))
            guard let first = w.first else { return "" }
            return first + w.dropFirst().map { $0.prefix(1).uppercased() + $0.dropFirst() }.joined()
        },
        MiniTool("snake", .text, "snake_case", "underline", "Wörter mit Unterstrich.") { t, _ in TK.caseWords(TK.umlauts(t)).joined(separator: "_") },
        MiniTool("umlaut", .text, "Umlaute umschreiben", "character", "ä → ae, ß → ss, Akzente entfernen.") { t, _ in TK.umlauts(t) },
        MiniTool("rot13", .text, "ROT13", "lock.rotation", "Einfache Verschlüsselung (zweimal = Original).") { t, _ in
            String(t.map { ch -> Character in
                guard let a = ch.asciiValue, ch.isLetter else { return ch }
                let base: UInt8 = ch.isUppercase ? 65 : 97
                return Character(UnicodeScalar((a - base + 13) % 26 + base))
            })
        },
        MiniTool("morse", .text, "Morsecode", "dot.radiowaves.left.and.right", "Text in Morsezeichen.") { t, _ in
            t.lowercased().map { ch -> String in ch == " " ? "/" : (TK.morse[ch] ?? "") }.filter { !$0.isEmpty }.joined(separator: " ")
        },
        MiniTool("palindrome", .text, "Palindrom prüfen", "arrow.left.and.right.righttriangle.left.righttriangle.right", "Vorwärts wie rückwärts gleich?") { t, _ in
            let s = t.lowercased().filter { $0.isLetter || $0.isNumber }
            guard !s.isEmpty else { return "Bitte Text eingeben." }
            return s == String(s.reversed()) ? "Ja – „\(t)“ ist ein Palindrom." : "Nein, kein Palindrom."
        }
    ]

    // MARK: Zahlen (20)
    static let numberTools: [MiniTool] = [
        MiniTool("stats", .numbers, "Statistik", "chart.bar.xaxis", "Summe, Mittelwert, Median, Minimum, Maximum, Streuung.", input: "Zahlen") { t, _ in
            let n = TK.numbers(t).sorted()
            guard !n.isEmpty else { return "Bitte Zahlen eingeben." }
            let sum = n.reduce(0, +)
            let mean = sum / Double(n.count)
            let median = n.count % 2 == 1 ? n[n.count / 2] : (n[n.count / 2 - 1] + n[n.count / 2]) / 2
            let variance = n.map { ($0 - mean) * ($0 - mean) }.reduce(0, +) / Double(n.count)
            return """
            Anzahl: \(n.count)
            Summe: \(TK.fmt(sum))
            Mittelwert: \(TK.fmt(mean))
            Median: \(TK.fmt(median))
            Minimum: \(TK.fmt(n.first ?? 0))
            Maximum: \(TK.fmt(n.last ?? 0))
            Spannweite: \(TK.fmt((n.last ?? 0) - (n.first ?? 0)))
            Standardabweichung: \(TK.fmt(variance.squareRoot()))
            """
        },
        MiniTool("percentof", .numbers, "Prozent von", "percent", "Wie viel sind X % von einem Wert?", input: "Grundwert", param: "Prozent", paramDefault: "19") { t, p in
            guard let g = TK.number(t), let pr = TK.number(p) else { return "Bitte Grundwert und Prozent eingeben." }
            return "\(TK.fmt(pr)) % von \(TK.fmt(g)) = \(TK.fmt(g * pr / 100))"
        },
        MiniTool("percentshare", .numbers, "Anteil in Prozent", "chart.pie", "Wie viel Prozent ist A von B?", input: "A und B, z. B. 30 120") { t, _ in
            let n = TK.numbers(t)
            guard n.count >= 2, n[1] != 0 else { return "Bitte zwei Zahlen eingeben." }
            return "\(TK.fmt(n[0])) ist \(TK.fmt(n[0] / n[1] * 100, digits: 2)) % von \(TK.fmt(n[1]))"
        },
        MiniTool("percentchange", .numbers, "Prozentuale Änderung", "arrow.up.right", "Von alt auf neu, z. B. 80 100", input: "alt neu") { t, _ in
            let n = TK.numbers(t)
            guard n.count >= 2, n[0] != 0 else { return "Bitte zwei Zahlen eingeben (alt neu)." }
            let c = (n[1] - n[0]) / abs(n[0]) * 100
            return "Änderung: \(c >= 0 ? "+" : "")\(TK.fmt(c, digits: 2)) % (\(TK.fmt(n[1] - n[0])))"
        },
        MiniTool("vat", .numbers, "Mehrwertsteuer", "eurosign", "Netto ↔ Brutto.", input: "Betrag", param: "Steuersatz %", paramDefault: "19") { t, p in
            guard let b = TK.number(t) else { return "Bitte einen Betrag eingeben." }
            let r = (TK.number(p) ?? 19) / 100
            return """
            Wenn \(TK.money(b)) netto: \(TK.money(b * (1 + r))) brutto (Steuer \(TK.money(b * r)))
            Wenn \(TK.money(b)) brutto: \(TK.money(b / (1 + r))) netto (Steuer \(TK.money(b - b / (1 + r))))
            """
        },
        MiniTool("discount", .numbers, "Rabatt", "tag", "Preis nach Rabatt.", input: "Preis", param: "Rabatt %", paramDefault: "20") { t, p in
            guard let b = TK.number(t), let r = TK.number(p) else { return "Bitte Preis und Rabatt eingeben." }
            return "Ersparnis: \(TK.money(b * r / 100))\nNeuer Preis: \(TK.money(b * (1 - r / 100)))"
        },
        MiniTool("tip", .numbers, "Trinkgeld & Teilen", "person.2", "Trinkgeld und Betrag pro Person.", input: "Rechnungsbetrag", param: "Prozent; Personen", paramDefault: "10; 2") { t, p in
            guard let b = TK.number(t) else { return "Bitte einen Betrag eingeben." }
            let ps = TK.numbers(p)
            let pct = ps.first ?? 10
            let people = max(1, ps.count > 1 ? ps[1] : 1)
            let total = b * (1 + pct / 100)
            return "Trinkgeld: \(TK.money(b * pct / 100))\nGesamt: \(TK.money(total))\nPro Person (\(TK.int(people, 1))): \(TK.money(total / people))"
        },
        MiniTool("prime", .numbers, "Primzahl?", "number.square", "Prüft, ob eine Zahl prim ist.", input: "Ganze Zahl") { t, _ in
            guard let d = TK.number(t), d.isFinite, abs(d) < 1e15 else { return "Bitte eine ganze Zahl eingeben." }
            let n = Int(d)
            if TK.isPrime(n) { return "\(n) ist eine Primzahl." }
            var k = n + 1
            while !TK.isPrime(k) && k < n + 100_000 { k += 1 }
            return "\(n) ist keine Primzahl. Nächste Primzahl: \(k)"
        },
        MiniTool("factors", .numbers, "Primfaktoren", "square.grid.3x3", "Zerlegung in Primfaktoren.", input: "Ganze Zahl") { t, _ in
            guard let d = TK.number(t), d.isFinite, d >= 2, d < 1e13 else { return "Bitte eine ganze Zahl ab 2 eingeben." }
            var n = Int(d)
            var out: [Int] = []
            var f = 2
            while f * f <= n {
                while n % f == 0 { out.append(f); n /= f }
                f += f == 2 ? 1 : 2
            }
            if n > 1 { out.append(n) }
            return "\(Int(d)) = " + out.map(String.init).joined(separator: " × ")
        },
        MiniTool("gcd", .numbers, "ggT und kgV", "divide", "Größter gemeinsamer Teiler, kleinstes gemeinsames Vielfaches.", input: "Ganze Zahlen") { t, _ in
            let n = TK.numbers(t).filter { $0.isFinite && abs($0) < 1e12 }.map { Int($0) }.filter { $0 != 0 }
            guard n.count >= 2 else { return "Bitte mindestens zwei ganze Zahlen eingeben." }
            let g = n.dropFirst().reduce(n[0]) { TK.gcd($0, $1) }
            var l = n[0]
            for x in n.dropFirst() {
                let gg = TK.gcd(l, x)
                if gg == 0 { continue }
                let (m, overflow) = (l / gg).multipliedReportingOverflow(by: x)
                if overflow { return "ggT: \(g)\nkgV: zu groß" }
                l = abs(m)
            }
            return "ggT: \(g)\nkgV: \(l)"
        },
        MiniTool("factorial", .numbers, "Fakultät", "exclamationmark", "n! bis 170.", input: "n") { t, _ in
            guard let d = TK.number(t), d >= 0, d <= 170 else { return "Bitte eine Zahl von 0 bis 170." }
            var r = 1.0
            var i = 2.0
            while i <= d.rounded(.down) { r *= i; i += 1 }
            return "\(Int(d))! = \(r < 1e15 ? String(Int(r)) : String(format: "%.6e", r))"
        },
        MiniTool("fibonacci", .numbers, "Fibonacci-Folge", "point.3.connected.trianglepath.dotted", "Die ersten n Fibonacci-Zahlen (bis 90).", input: "n") { t, _ in
            let n = min(90, max(1, TK.int(TK.number(t), 10)))
            var a = 0, b = 1
            var out: [String] = []
            for _ in 0..<n { out.append(String(a)); (a, b) = (b, a &+ b) }
            return out.joined(separator: ", ")
        },
        MiniTool("roman", .numbers, "In römische Zahl", "building.columns", "1 bis 3999.", input: "Zahl") { t, _ in
            guard let d = TK.number(t) else { return "Bitte eine Zahl eingeben." }
            return TK.roman(TK.int(d, 0))
        },
        MiniTool("fromroman", .numbers, "Römische Zahl lesen", "building.columns.fill", "z. B. MMXXVI", input: "Römische Zahl") { t, _ in
            guard let n = TK.fromRoman(t) else { return "Keine gültige römische Zahl." }
            return "\(t.uppercased()) = \(n)"
        },
        MiniTool("tobase", .numbers, "Dezimal → Binär/Hex", "01.square", "Zahlensysteme umrechnen.", input: "Ganze Zahl") { t, _ in
            guard let d = TK.number(t), d.isFinite, abs(d) < 9e15 else { return "Bitte eine ganze Zahl eingeben." }
            let n = Int(d)
            return "Binär: \(String(n, radix: 2))\nOktal: \(String(n, radix: 8))\nHexadezimal: \(String(n, radix: 16).uppercased())"
        },
        MiniTool("frombase", .numbers, "Binär/Hex → Dezimal", "10.square", "Mit Präfix 0b, 0o oder 0x.", input: "z. B. 0xFF oder 0b1010") { t, _ in
            let s = t.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            let (radix, body): (Int, String) = s.hasPrefix("0x") ? (16, String(s.dropFirst(2))) : s.hasPrefix("0b") ? (2, String(s.dropFirst(2))) : s.hasPrefix("0o") ? (8, String(s.dropFirst(2))) : (16, s)
            guard let v = Int(body, radix: radix) else { return "Ungültige Zahl." }
            return "Dezimal: \(v)"
        },
        MiniTool("round", .numbers, "Runden", "plusminus", "Auf n Nachkommastellen.", input: "Zahlen", param: "Stellen", paramDefault: "2") { t, p in
            let digits = TK.int(TK.number(p), 2)
            let n = TK.numbers(t)
            guard !n.isEmpty else { return "Bitte Zahlen eingeben." }
            let f = pow(10.0, Double(max(0, min(10, digits))))
            return n.map { TK.fmt(($0 * f).rounded() / f, digits: digits) }.joined(separator: "\n")
        },
        MiniTool("compound", .numbers, "Zinseszins", "chart.line.uptrend.xyaxis", "Endkapital nach Jahren.", input: "Startkapital", param: "Zins %; Jahre", paramDefault: "3; 10") { t, p in
            guard let k = TK.number(t) else { return "Bitte ein Startkapital eingeben." }
            let ps = TK.numbers(p)
            let z = (ps.first ?? 3) / 100
            let years = TK.int(ps.count > 1 ? ps[1] : 10, 10)
            var lines: [String] = []
            for y in stride(from: 1, through: max(1, min(100, years)), by: 1) where y <= 5 || y % 5 == 0 || y == years {
                lines.append("Jahr \(y): \(TK.money(k * pow(1 + z, Double(y))))")
            }
            return lines.joined(separator: "\n")
        },
        MiniTool("loan", .numbers, "Kreditrate", "banknote", "Monatsrate eines Annuitätendarlehens.", input: "Kreditbetrag", param: "Zins % p. a.; Jahre", paramDefault: "4; 10") { t, p in
            guard let k = TK.number(t), k > 0 else { return "Bitte einen Kreditbetrag eingeben." }
            let ps = TK.numbers(p)
            let i = (ps.first ?? 4) / 100 / 12
            let n = max(1, (ps.count > 1 ? ps[1] : 10) * 12)
            let rate = i == 0 ? k / n : k * i / (1 - pow(1 + i, -n))
            return "Monatsrate: \(TK.money(rate))\nGesamt: \(TK.money(rate * n))\nZinsen: \(TK.money(rate * n - k))"
        },
        MiniTool("bmi", .numbers, "BMI", "figure.stand", "Gewicht in kg und Größe in cm, z. B. 70 175", input: "kg cm") { t, _ in
            let n = TK.numbers(t)
            guard n.count >= 2, n[1] > 0 else { return "Bitte Gewicht (kg) und Größe (cm) eingeben." }
            let bmi = n[0] / pow(n[1] / 100, 2)
            let cls = bmi < 18.5 ? "Untergewicht" : bmi < 25 ? "Normalgewicht" : bmi < 30 ? "Übergewicht" : "Adipositas"
            return "BMI: \(TK.fmt(bmi, digits: 1)) (\(cls) laut WHO-Einteilung für Erwachsene)"
        }
    ]

    // MARK: Umrechnen (25)
    static let convertTools: [MiniTool] = [
        TK.linear("km-mi", "Kilometer → Meilen", from: "km", to: "mi", factor: 0.621371, symbol: "ruler"),
        TK.linear("mi-km", "Meilen → Kilometer", from: "mi", to: "km", factor: 1.609344, symbol: "ruler"),
        TK.linear("m-ft", "Meter → Fuß", from: "m", to: "ft", factor: 3.28084, symbol: "ruler"),
        TK.linear("ft-m", "Fuß → Meter", from: "ft", to: "m", factor: 0.3048, symbol: "ruler"),
        TK.linear("cm-in", "Zentimeter → Zoll", from: "cm", to: "in", factor: 0.393701, symbol: "ruler"),
        TK.linear("in-cm", "Zoll → Zentimeter", from: "in", to: "cm", factor: 2.54, symbol: "ruler"),
        TK.linear("kg-lb", "Kilogramm → Pfund (lb)", from: "kg", to: "lb", factor: 2.204623, symbol: "scalemass"),
        TK.linear("lb-kg", "Pfund (lb) → Kilogramm", from: "lb", to: "kg", factor: 0.453592, symbol: "scalemass"),
        TK.linear("g-oz", "Gramm → Unzen", from: "g", to: "oz", factor: 0.035274, symbol: "scalemass"),
        TK.linear("l-gal", "Liter → US-Gallonen", from: "l", to: "gal", factor: 0.264172, symbol: "drop"),
        TK.linear("gal-l", "US-Gallonen → Liter", from: "gal", to: "l", factor: 3.785412, symbol: "drop"),
        TK.linear("ml-cup", "Milliliter → US-Cups", from: "ml", to: "cups", factor: 0.004227, symbol: "cup.and.saucer"),
        TK.linear("kmh-mph", "km/h → mph", from: "km/h", to: "mph", factor: 0.621371, symbol: "speedometer"),
        TK.linear("ms-kmh", "m/s → km/h", from: "m/s", to: "km/h", factor: 3.6, symbol: "speedometer"),
        TK.linear("kn-kmh", "Knoten → km/h", from: "kn", to: "km/h", factor: 1.852, symbol: "sailboat"),
        TK.linear("m2-ft2", "m² → ft²", from: "m²", to: "ft²", factor: 10.7639, symbol: "square.dashed"),
        TK.linear("ha-acre", "Hektar → Acres", from: "ha", to: "acre", factor: 2.471054, symbol: "square.dashed"),
        TK.linear("kcal-kj", "kcal → kJ", from: "kcal", to: "kJ", factor: 4.184, symbol: "flame"),
        TK.linear("bar-psi", "bar → psi", from: "bar", to: "psi", factor: 14.5038, symbol: "gauge"),
        TK.linear("kw-ps", "kW → PS", from: "kW", to: "PS", factor: 1.359622, symbol: "bolt.car"),
        TK.linear("deg-rad", "Grad → Bogenmaß", from: "°", to: "rad", factor: Double.pi / 180, symbol: "angle"),
        MiniTool("c-f", .convert, "°C ↔ °F", "thermometer.medium", "Celsius und Fahrenheit in beide Richtungen.", input: "Temperaturen") { t, _ in
            let n = TK.numbers(t)
            guard !n.isEmpty else { return "Bitte eine Temperatur eingeben." }
            return n.map { "\(TK.fmt($0)) °C = \(TK.fmt($0 * 9 / 5 + 32, digits: 1)) °F  ·  \(TK.fmt($0)) °F = \(TK.fmt(($0 - 32) * 5 / 9, digits: 1)) °C" }.joined(separator: "\n")
        },
        MiniTool("c-k", .convert, "°C → Kelvin", "thermometer.snowflake", "Celsius in Kelvin.", input: "°C") { t, _ in
            let n = TK.numbers(t)
            guard !n.isEmpty else { return "Bitte eine Temperatur eingeben." }
            return n.map { "\(TK.fmt($0)) °C = \(TK.fmt($0 + 273.15)) K" }.joined(separator: "\n")
        },
        MiniTool("fuel", .convert, "l/100 km ↔ mpg", "fuelpump", "Verbrauch umrechnen (US-mpg).", input: "Wert") { t, _ in
            guard let v = TK.number(t), v > 0 else { return "Bitte einen Wert eingeben." }
            return "\(TK.fmt(v)) l/100 km = \(TK.fmt(235.215 / v, digits: 1)) mpg\n\(TK.fmt(v)) mpg = \(TK.fmt(235.215 / v, digits: 2)) l/100 km"
        },
        MiniTool("bytes", .convert, "Datenmenge", "internaldrive", "Bytes in KB, MB, GB (1000er) und KiB, MiB, GiB (1024er).", input: "Bytes") { t, _ in
            guard let b = TK.number(t), b >= 0 else { return "Bitte eine Zahl (Bytes) eingeben." }
            return """
            \(TK.fmt(b / 1e3, digits: 3)) KB · \(TK.fmt(b / 1e6, digits: 3)) MB · \(TK.fmt(b / 1e9, digits: 3)) GB
            \(TK.fmt(b / 1024, digits: 3)) KiB · \(TK.fmt(b / 1_048_576, digits: 3)) MiB · \(TK.fmt(b / 1_073_741_824, digits: 3)) GiB
            """
        }
    ]

    // MARK: Datum & Zeit (12)
    static let dateTools: [MiniTool] = [
        MiniTool("today", .date, "Heute", "calendar", "Datum, Kalenderwoche, Tag im Jahr.", input: "(leer lassen)") { _, _ in
            let now = Date()
            let cal = Calendar(identifier: .iso8601)
            let week = cal.component(.weekOfYear, from: now)
            let day = cal.ordinality(of: .day, in: .year, for: now) ?? 0
            let year = cal.component(.year, from: now)
            let isLeap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
            let total = isLeap ? 366 : 365
            return "\(TK.show(now, time: true))\nKalenderwoche \(week)\nTag \(day) von \(total) (noch \(total - day) Tage im Jahr)"
        },
        MiniTool("between", .date, "Tage zwischen zwei Daten", "calendar.badge.clock", "z. B. 01.01.2026 24.12.2026", input: "Datum Datum") { t, _ in
            let d = TK.dates(t)
            guard d.count >= 2 else { return "Bitte zwei Daten eingeben (TT.MM.JJJJ)." }
            let days = Calendar.current.dateComponents([.day], from: d[0], to: d[1]).day ?? 0
            return "\(abs(days)) Tage (\(TK.fmt(Double(abs(days)) / 7, digits: 1)) Wochen)"
        },
        MiniTool("addDays", .date, "Datum plus Tage", "calendar.badge.plus", "Welches Datum ist es in n Tagen?", input: "Datum (leer = heute)", param: "Tage (auch negativ)", paramDefault: "30") { t, p in
            let start = TK.date(t) ?? Date()
            let n = TK.int(TK.number(p), 0)
            guard let d = Calendar.current.date(byAdding: .day, value: n, to: start) else { return "Ungültig." }
            return TK.show(d)
        },
        MiniTool("weekday", .date, "Wochentag", "calendar.day.timeline.left", "Auf welchen Tag fällt ein Datum?", input: "Datum") { t, _ in
            guard let d = TK.date(t) else { return "Bitte ein Datum eingeben (TT.MM.JJJJ)." }
            return TK.show(d)
        },
        MiniTool("age", .date, "Alter berechnen", "birthday.cake", "Alter in Jahren, Monaten und Tagen.", input: "Geburtsdatum") { t, _ in
            guard let d = TK.date(t) else { return "Bitte ein Datum eingeben (TT.MM.JJJJ)." }
            let c = Calendar.current.dateComponents([.year, .month, .day], from: d, to: Date())
            let total = Calendar.current.dateComponents([.day], from: d, to: Date()).day ?? 0
            return "\(c.year ?? 0) Jahre, \(c.month ?? 0) Monate, \(c.day ?? 0) Tage\n(\(total) Tage insgesamt)"
        },
        MiniTool("countdown", .date, "Countdown", "hourglass", "Wie lange noch bis zu einem Datum?", input: "Datum") { t, _ in
            guard let d = TK.date(t) else { return "Bitte ein Datum eingeben (TT.MM.JJJJ)." }
            let s = d.timeIntervalSinceNow
            if s < 0 { return "Das Datum liegt in der Vergangenheit." }
            let days = TK.int(s / 86_400, 0)
            return "Noch \(days) Tage, \(TK.int(s.truncatingRemainder(dividingBy: 86_400) / 3600, 0)) Stunden"
        },
        MiniTool("workdays", .date, "Arbeitstage zählen", "briefcase", "Mo–Fr zwischen zwei Daten (ohne Feiertage).", input: "Datum Datum") { t, _ in
            let d = TK.dates(t)
            guard d.count >= 2 else { return "Bitte zwei Daten eingeben." }
            let cal = Calendar.current
            var cur = min(d[0], d[1])
            let end = max(d[0], d[1])
            var n = 0
            var guardCount = 0
            while cur <= end && guardCount < 40_000 {
                let wd = cal.component(.weekday, from: cur)
                if wd != 1 && wd != 7 { n += 1 }
                cur = cal.date(byAdding: .day, value: 1, to: cur) ?? end.addingTimeInterval(1)
                guardCount += 1
            }
            return "\(n) Arbeitstage (Montag bis Freitag, beide Tage eingeschlossen)"
        },
        MiniTool("unixto", .date, "Unix-Zeit → Datum", "number", "Sekunden seit 1970.", input: "Zeitstempel") { t, _ in
            guard var v = TK.number(t) else { return "Bitte einen Zeitstempel eingeben." }
            if v > 1e12 { v /= 1000 }
            return TK.show(Date(timeIntervalSince1970: v), time: true)
        },
        MiniTool("tounix", .date, "Datum → Unix-Zeit", "number.circle", "Datum (leer = jetzt) als Zeitstempel.", input: "Datum") { t, _ in
            let d = TK.date(t) ?? Date()
            return "\(Int(d.timeIntervalSince1970))"
        },
        MiniTool("duration", .date, "Sekunden → Dauer", "timer", "z. B. 9000 → 2 h 30 min", input: "Sekunden") { t, _ in
            guard let s = TK.number(t), s >= 0 else { return "Bitte Sekunden eingeben." }
            let n = TK.int(s, 0)
            return "\(n / 86_400) Tage, \(n % 86_400 / 3600) h, \(n % 3600 / 60) min, \(n % 60) s"
        },
        MiniTool("leap", .date, "Schaltjahr?", "calendar.circle", "Prüft ein Jahr.", input: "Jahr") { t, _ in
            guard let y = TK.number(t).map({ TK.int($0, 0) }) else { return "Bitte ein Jahr eingeben." }
            let leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
            return leap ? "\(y) ist ein Schaltjahr (366 Tage)." : "\(y) ist kein Schaltjahr."
        },
        MiniTool("worldclock", .date, "Weltzeit", "globe", "Aktuelle Uhrzeit in großen Städten.", input: "(leer lassen)") { _, _ in
            let zones: [(String, String)] = [("Berlin", "Europe/Berlin"), ("London", "Europe/London"), ("New York", "America/New_York"),
                                             ("San Francisco", "America/Los_Angeles"), ("São Paulo", "America/Sao_Paulo"), ("Dubai", "Asia/Dubai"),
                                             ("Neu-Delhi", "Asia/Kolkata"), ("Peking", "Asia/Shanghai"), ("Tokio", "Asia/Tokyo"), ("Sydney", "Australia/Sydney")]
            let df = DateFormatter()
            df.locale = Locale(identifier: "de_DE")
            df.dateFormat = "EEE HH:mm"
            return zones.map { name, id in
                df.timeZone = TimeZone(identifier: id)
                return "\(name): \(df.string(from: Date()))"
            }.joined(separator: "\n")
        }
    ]

    // MARK: Zufall & Erzeugen (13)
    static let randomTools: [MiniTool] = [
        MiniTool("password", .random, "Passwort", "key", "Sicheres Zufallspasswort.", input: "(leer lassen)", param: "Länge", paramDefault: "20") { _, p in
            let n = TK.int(TK.number(p), 20)
            return (0..<5).map { _ in TK.randomPassword(n, symbols: true) }.joined(separator: "\n")
        },
        MiniTool("passphrase", .random, "Merk-Passwort", "key.horizontal", "Mehrere Wörter mit Zahl – gut zu merken.", input: "(leer lassen)", param: "Wörter", paramDefault: "4") { _, p in
            let n = max(3, min(10, TK.int(TK.number(p), 4)))
            return (0..<5).map { _ in
                (0..<n).map { _ in TK.passWords.randomElement() ?? "Anker" }.joined(separator: "-") + "-\(Int.random(in: 10...99))"
            }.joined(separator: "\n")
        },
        MiniTool("pin", .random, "PIN", "lock", "Zufällige Ziffernfolge.", input: "(leer lassen)", param: "Stellen", paramDefault: "6") { _, p in
            let n = max(3, min(32, TK.int(TK.number(p), 6)))
            return (0..<5).map { _ in (0..<n).map { _ in String(Int.random(in: 0...9)) }.joined() }.joined(separator: "\n")
        },
        MiniTool("uuid", .random, "UUID", "number.square", "Eindeutige Kennungen.", input: "(leer lassen)", param: "Anzahl", paramDefault: "5") { _, p in
            (0..<max(1, min(100, TK.int(TK.number(p), 5)))).map { _ in UUID().uuidString }.joined(separator: "\n")
        },
        MiniTool("randomnumber", .random, "Zufallszahl", "die.face.3", "Zwischen zwei Grenzen, z. B. 1 100", input: "von bis", param: "Anzahl", paramDefault: "1") { t, p in
            let n = TK.numbers(t)
            let lo = TK.int(n.first, 1), hi = TK.int(n.count > 1 ? n[1] : 100, 100)
            guard lo <= hi else { return "Die erste Zahl muss kleiner sein." }
            return (0..<max(1, min(1000, TK.int(TK.number(p), 1)))).map { _ in String(Int.random(in: lo...hi)) }.joined(separator: ", ")
        },
        MiniTool("dice", .random, "Würfeln", "dice", "Würfel im Format 2W6 oder 3d20.", input: "z. B. 2W6") { t, _ in
            let s = t.lowercased().replacingOccurrences(of: "w", with: "d")
            let parts = s.components(separatedBy: "d")
            let count = max(1, min(100, Int(parts.first?.trimmingCharacters(in: .whitespaces) ?? "") ?? 1))
            let sides = max(2, min(1000, Int(parts.count > 1 ? parts[1].trimmingCharacters(in: .whitespaces) : "6") ?? 6))
            let rolls = (0..<count).map { _ in Int.random(in: 1...sides) }
            return "Würfe: " + rolls.map(String.init).joined(separator: ", ") + "\nSumme: \(rolls.reduce(0, +))"
        },
        MiniTool("coin", .random, "Münzwurf", "circle.lefthalf.filled", "Kopf oder Zahl.", input: "(leer lassen)") { _, _ in Bool.random() ? "Kopf" : "Zahl" },
        MiniTool("pick", .random, "Los ziehen", "hand.point.up.left", "Wählt zufällig einen Eintrag (eine Zeile pro Eintrag).", input: "Einträge") { t, _ in
            let items = TK.lines(t).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
            return items.randomElement().map { "Gezogen: \($0)" } ?? "Bitte Einträge eingeben (eine Zeile pro Eintrag)."
        },
        MiniTool("teams", .random, "Teams bilden", "person.3", "Namen zufällig auf Teams verteilen.", input: "Namen (eine Zeile pro Name)", param: "Anzahl Teams", paramDefault: "2") { t, p in
            let names = TK.lines(t).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }.shuffled()
            let k = max(1, min(names.count, TK.int(TK.number(p), 2)))
            guard !names.isEmpty else { return "Bitte Namen eingeben." }
            var teams = Array(repeating: [String](), count: k)
            for (i, n) in names.enumerated() { teams[i % k].append(n) }
            return teams.enumerated().map { "Team \($0.offset + 1): " + $0.element.joined(separator: ", ") }.joined(separator: "\n")
        },
        MiniTool("lorem", .random, "Blindtext", "text.justify", "Lorem ipsum für Entwürfe.", input: "(leer lassen)", param: "Absätze", paramDefault: "2") { _, p in
            let base = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur."
            return Array(repeating: base, count: max(1, min(20, TK.int(TK.number(p), 2)))).joined(separator: "\n\n")
        },
        MiniTool("color", .random, "Zufallsfarbe", "paintpalette", "Ruhige Zufallsfarben als Hex und RGB.", input: "(leer lassen)") { _, _ in
            (0..<5).map { _ -> String in
                let r = Int.random(in: 40...200), g = Int.random(in: 40...200), b = Int.random(in: 40...200)
                return String(format: "#%02X%02X%02X  ·  rgb(%d, %d, %d)", r, g, b, r, g, b)
            }.joined(separator: "\n")
        },
        MiniTool("yesno", .random, "Ja oder Nein", "questionmark.circle", "Wenn du dich nicht entscheiden kannst.", input: "Deine Frage (optional)") { _, _ in
            ["Ja.", "Nein.", "Eher ja.", "Eher nein.", "Frag morgen noch einmal.", "Auf jeden Fall.", "Lieber nicht."].randomElement() ?? "Ja."
        },
        MiniTool("shufflelist", .random, "Reihenfolge auslosen", "list.number", "Nummerierte Zufallsreihenfolge.", input: "Einträge") { t, _ in
            let items = TK.lines(t).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }.shuffled()
            return items.isEmpty ? "Bitte Einträge eingeben." : items.enumerated().map { "\($0.offset + 1). \($0.element)" }.joined(separator: "\n")
        }
    ]

    // MARK: Entwickler (20)
    static let developerTools: [MiniTool] = [
        MiniTool("jsonpretty", .developer, "JSON formatieren", "curlybraces", "Lesbar eingerückt und sortiert.", input: "JSON") { t, _ in
            guard let d = t.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d, options: [.fragmentsAllowed]),
                  let out = try? JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes, .fragmentsAllowed]) else {
                return "Kein gültiges JSON."
            }
            return String(decoding: out, as: UTF8.self)
        },
        MiniTool("jsonmin", .developer, "JSON verkleinern", "curlybraces.square", "Ohne Leerzeichen und Umbrüche.", input: "JSON") { t, _ in
            guard let d = t.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d, options: [.fragmentsAllowed]),
                  let out = try? JSONSerialization.data(withJSONObject: o, options: [.withoutEscapingSlashes, .fragmentsAllowed]) else {
                return "Kein gültiges JSON."
            }
            return String(decoding: out, as: UTF8.self)
        },
        MiniTool("jsonvalid", .developer, "JSON prüfen", "checkmark.seal", "Gültig? Mit Fehlermeldung.", input: "JSON") { t, _ in
            guard let d = t.data(using: .utf8) else { return "Leer." }
            do {
                _ = try JSONSerialization.jsonObject(with: d, options: [.fragmentsAllowed])
                return "Gültiges JSON."
            } catch {
                return "Ungültig: \(error.localizedDescription)"
            }
        },
        MiniTool("b64enc", .developer, "Base64 kodieren", "arrow.right.doc.on.clipboard", "Text → Base64.") { t, _ in Data(t.utf8).base64EncodedString() },
        MiniTool("b64dec", .developer, "Base64 dekodieren", "arrow.left.doc.on.clipboard", "Base64 → Text.", input: "Base64") { t, _ in
            var s = t.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
            while s.count % 4 != 0 { s += "=" }
            guard let d = Data(base64Encoded: s) else { return "Kein gültiges Base64." }
            return String(data: d, encoding: .utf8) ?? "(Binärdaten, \(d.count) Bytes)"
        },
        MiniTool("urlenc", .developer, "URL kodieren", "link", "Sonderzeichen für Adressen kodieren.") { t, _ in
            t.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed.subtracting(CharacterSet(charactersIn: "&=+?"))) ?? t
        },
        MiniTool("urldec", .developer, "URL dekodieren", "link.circle", "%20 → Leerzeichen usw.") { t, _ in t.removingPercentEncoding ?? t },
        MiniTool("htmlesc", .developer, "HTML maskieren", "chevron.left.slash.chevron.right", "< > & \" für HTML sicher machen.") { t, _ in
            t.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;")
        },
        MiniTool("htmlunesc", .developer, "HTML zurückwandeln", "chevron.left.forwardslash.chevron.right", "&lt; → < usw.") { t, _ in
            t.replacingOccurrences(of: "&lt;", with: "<").replacingOccurrences(of: "&gt;", with: ">").replacingOccurrences(of: "&quot;", with: "\"").replacingOccurrences(of: "&#39;", with: "'").replacingOccurrences(of: "&amp;", with: "&")
        },
        MiniTool("sha256", .developer, "SHA-256", "number.square.fill", "Prüfsumme eines Textes.") { t, _ in TK.hex(Data(SHA256.hash(data: Data(t.utf8)))) },
        MiniTool("sha1", .developer, "SHA-1", "number.square", "Ältere Prüfsumme (nicht mehr sicher).") { t, _ in TK.hex(Data(Insecure.SHA1.hash(data: Data(t.utf8)))) },
        MiniTool("md5", .developer, "MD5", "number", "Sehr alte Prüfsumme (nur für Vergleiche).") { t, _ in TK.hex(Data(Insecure.MD5.hash(data: Data(t.utf8)))) },
        MiniTool("hexenc", .developer, "Text → Hex", "01.square", "Bytes als Hexadezimal.") { t, _ in TK.hex(Data(t.utf8)) },
        MiniTool("regex", .developer, "Regex testen", "magnifyingglass", "Treffer eines regulären Ausdrucks.", input: "Text", param: "Muster", paramDefault: "\\d+") { t, p in
            guard (try? NSRegularExpression(pattern: p)) != nil else { return "Ungültiges Muster." }
            let r = TK.regexAll(p, t)
            return r.isEmpty ? "Keine Treffer." : "\(r.count) Treffer:\n" + r.prefix(200).joined(separator: "\n")
        },
        MiniTool("csvmd", .developer, "CSV → Markdown-Tabelle", "tablecells", "Erste Zeile wird Überschrift. Trennzeichen , oder ;", input: "CSV") { t, _ in
            let rows = TK.lines(t).filter { !$0.isEmpty }
            guard let first = rows.first else { return "Bitte CSV eingeben." }
            let sep: String = first.contains(";") ? ";" : ","
            let table = rows.map { $0.components(separatedBy: sep).map { $0.trimmingCharacters(in: .whitespaces) } }
            let cols = table.map(\.count).max() ?? 1
            func row(_ r: [String]) -> String { "| " + (r + Array(repeating: "", count: max(0, cols - r.count))).joined(separator: " | ") + " |" }
            return ([row(table[0]), "|" + Array(repeating: " --- |", count: cols).joined()] + table.dropFirst().map(row)).joined(separator: "\n")
        },
        MiniTool("mdstrip", .developer, "Markdown entfernen", "doc.plaintext", "Nur reiner Text, ohne #, *, ` usw.", input: "Markdown") { t, _ in
            var s = t
            for p in ["#", "*", "`", "_", ">", "~~"] { s = s.replacingOccurrences(of: p, with: "") }
            return TK.lines(s).map { $0.trimmingCharacters(in: .whitespaces) }.joined(separator: "\n")
        },
        MiniTool("unicode", .developer, "Zeichen-Codes", "character.textbox", "Unicode-Codepunkt jedes Zeichens.") { t, _ in
            t.prefix(200).map { ch in "\(ch)  " + ch.unicodeScalars.map { String(format: "U+%04X", $0.value) }.joined(separator: " ") }.joined(separator: "\n")
        },
        MiniTool("jwt", .developer, "JWT lesen", "key.viewfinder", "Kopf und Inhalt eines JSON Web Tokens (ohne Prüfung der Signatur).", input: "Token") { t, _ in
            let parts = t.trimmingCharacters(in: .whitespacesAndNewlines).components(separatedBy: ".")
            guard parts.count >= 2 else { return "Kein JWT (erwartet drei Teile mit Punkten)." }
            func decode(_ s: String) -> String {
                var b = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
                while b.count % 4 != 0 { b += "=" }
                guard let d = Data(base64Encoded: b) else { return "(nicht lesbar)" }
                if let o = try? JSONSerialization.jsonObject(with: d), let p = try? JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys]) {
                    return String(decoding: p, as: UTF8.self)
                }
                return String(decoding: d, as: UTF8.self)
            }
            return "Kopf:\n\(decode(parts[0]))\n\nInhalt:\n\(decode(parts[1]))\n\nHinweis: Die Signatur wurde nicht geprüft."
        },
        MiniTool("hexrgb", .developer, "Hex ↔ RGB", "eyedropper", "#1F3A6B → rgb(31, 58, 107) und zurück.", input: "Farbe") { t, _ in
            let s = t.trimmingCharacters(in: .whitespacesAndNewlines)
            let n = TK.numbers(s)
            if !s.hasPrefix("#") && n.count >= 3 {
                return String(format: "#%02X%02X%02X", Int(n[0]) & 255, Int(n[1]) & 255, Int(n[2]) & 255)
            }
            let h = s.replacingOccurrences(of: "#", with: "")
            guard h.count == 6, let v = UInt32(h, radix: 16) else { return "Bitte #RRGGBB oder drei Zahlen eingeben." }
            return "rgb(\((v >> 16) & 255), \((v >> 8) & 255), \(v & 255))"
        },
        MiniTool("isodate", .developer, "Zeitstempel ISO 8601", "clock.badge", "Aktuelle Zeit in UTC und lokal.", input: "(leer lassen)") { _, _ in
            let iso = ISO8601DateFormatter()
            iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            let local = ISO8601DateFormatter()
            local.timeZone = .current
            return "UTC: \(iso.string(from: Date()))\nLokal: \(local.string(from: Date()))\nUnix: \(Int(Date().timeIntervalSince1970))"
        }
    ]
}
