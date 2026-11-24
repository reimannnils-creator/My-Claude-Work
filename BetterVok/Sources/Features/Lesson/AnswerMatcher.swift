import Foundation

/// Toleranter Antwortvergleich: Groß-/Kleinschreibung, Leerzeichen und Satzzeichen sind egal.
enum AnswerMatcher {
    /// Kleinbuchstaben, Satzzeichen weg, Bindestriche und Schrägstriche werden zu Leerzeichen.
    static func normalize(_ text: String) -> String {
        let composed = text.precomposedStringWithCanonicalMapping.lowercased()
        var out = ""
        for ch in composed {
            if ch.isLetter || ch.isNumber {
                out.append(ch)
            } else if ch.isWhitespace || ch == "-" || ch == "–" || ch == "—" || ch == "/" {
                out.append(" ")
            }
        }
        return out.split(separator: " ").joined(separator: " ")
    }

    /// Stimmt die Eingabe? Mehrere richtige Antworten dürfen mit „;“ oder „/“ getrennt sein.
    static func isCorrect(given: String, expected: String) -> Bool {
        let g = normalize(given)
        guard !g.isEmpty else { return false }
        if g == normalize(expected) { return true }
        let alternatives = expected
            .split(whereSeparator: { $0 == ";" || $0 == "/" })
            .map { normalize(String($0)) }
            .filter { !$0.isEmpty }
        return alternatives.count > 1 && alternatives.contains(g)
    }
}
