import Foundation

// ============================================================================
// Antworten prüfen. Port von norm / fold / stripArt / alts / lev / judge aus core.js (1:1),
// dazu die Bewertung gesprochener Antworten (Aussprache über das Transkript).
// ============================================================================

enum AnswerJudge {

    // MARK: Normalisieren (Prototyp: norm, fold, stripArt, alts, lev)

    /// Zeichen, die norm() entfernt: „ “ ” " ' ’ ‘ . , ! ? ; : ( ) [ ] °
    private static let dropped: Set<Character> = ["„", "“", "”", "\"", "'", "’", "‘", ".", ",", "!", "?", ";", ":", "(", ")", "[", "]", "°"]

    /// kleinschreiben, NFC, kaputte und unsichtbare Zeichen weg (TextClean), Satzzeichen weg, Leerraum zusammenfassen.
    static func norm(_ s: String) -> String {
        let lowered = TextClean.display(s).lowercased().precomposedStringWithCanonicalMapping
        var kept = ""
        for ch in lowered where !dropped.contains(ch) { kept.append(ch) }
        let parts = kept.components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }
        return parts.joined(separator: " ")
    }

    /// Akzente entfernen und ß → ss (Prototyp: fold).
    static func fold(_ s: String) -> String {
        let decomposed = s.decomposedStringWithCanonicalMapping
        var out = String.UnicodeScalarView()
        for u in decomposed.unicodeScalars {
            if u.value >= 0x0300 && u.value <= 0x036F { continue }
            out.append(u)
        }
        return String(out).replacingOccurrences(of: "ß", with: "ss")
    }

    private static let articles: Set<String> = ["to", "the", "a", "an", "der", "die", "das", "ein", "eine"]

    /// Führenden Artikel samt Leerraum entfernen (Prototyp: /^(to|the|a|an|der|die|das|ein|eine)\s+/).
    static func stripArt(_ s: String) -> String {
        guard let space = s.firstIndex(where: { $0.isWhitespace }) else { return s }
        let first = String(s[s.startIndex..<space])
        guard articles.contains(first) else { return s }
        var rest = s[space...]
        while let c = rest.first, c.isWhitespace { rest = rest.dropFirst() }
        return String(rest)
    }

    /// Mehrere erlaubte Lösungen, getrennt durch / oder ; (Prototyp: alts).
    static func alts(_ s: String) -> [String] {
        var parts: [String] = []
        var cur = ""
        for ch in s {
            if ch == "/" || ch == ";" {
                parts.append(cur)
                cur = ""
            } else {
                cur.append(ch)
            }
        }
        parts.append(cur)
        // Zusätze in Klammern sind freiwillig: „to go (went, gone)“ gilt auch als „to go“.
        var out: [String] = []
        for p in parts {
            let full = norm(p)
            if full.isEmpty { continue }
            if !out.contains(full) { out.append(full) }
            let bare = norm(TextClean.withoutBrackets(p))
            if !bare.isEmpty && !out.contains(bare) { out.append(bare) }
        }
        return out
    }

    /// Levenshtein-Abstand über UTF-16-Einheiten (wie die String-Indizes in JS).
    static func lev(_ a: String, _ b: String) -> Int {
        let x = Array(a.utf16), y = Array(b.utf16)
        let m = x.count, n = y.count
        if m == 0 { return n }
        if n == 0 { return m }
        var prev = Array(0...n)
        for i in 1...m {
            var cur = [Int](repeating: 0, count: n + 1)
            cur[0] = i
            for j in 1...n {
                let cost = (x[i - 1] == y[j - 1]) ? 0 : 1
                cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
            }
            prev = cur
        }
        return prev[n]
    }

    // MARK: Urteil (Prototyp: judge)

    /// ok = richtig, typo = fast (Akzent/Tippfehler), no = falsch.
    static func judge(_ target: String, _ input: String) -> Verdict {
        let x = norm(input)
        if x.isEmpty { return .no }
        let t = alts(target)
        let sx = stripArt(x)
        if t.contains(x) || t.contains(where: { stripArt($0) == sx }) { return .ok }
        let fx = fold(sx)
        if t.contains(where: { fold(stripArt($0)) == fx }) { return .typo }
        if t.contains(where: { v in
            let fv = fold(stripArt(v))
            return fv.utf16.count >= 5 && lev(fv, fx) <= 1
        }) { return .typo }
        return .no
    }

    // MARK: Gesprochene Antworten

    /// Ähnlichkeit 0...1 zwischen Zielwort und Transkript der Spracherkennung.
    /// Sagt jemand mehr als das Wort („es heißt bread“), zählt das Wort als Ganzes.
    static func spokenScore(target: String, transcript: String) -> Double {
        let said = fold(stripArt(norm(transcript)))
        if said.isEmpty { return 0 }
        var best = 0.0
        for alt in alts(target) {
            let want = fold(stripArt(alt))
            if want.isEmpty { continue }
            if said == want { return 1.0 }
            let words = said.components(separatedBy: " ")
            let wantWords = want.components(separatedBy: " ")
            if wantWords.count == 1, words.contains(want) { best = max(best, 1.0); continue }
            if wantWords.count > 1, said.contains(want) { best = max(best, 1.0); continue }
            let d = Double(lev(want, said))
            let len = Double(max(want.utf16.count, said.utf16.count))
            if len > 0 { best = max(best, 1.0 - d / len) }
            // Einzelne Wörter des Transkripts mit dem Zielwort vergleichen (Spracherkennung hängt gern Wörter an).
            if wantWords.count == 1 {
                for w in words {
                    let dl = Double(lev(want, w))
                    let l2 = Double(max(want.utf16.count, w.utf16.count))
                    if l2 > 0 { best = max(best, 1.0 - dl / l2) }
                }
            }
        }
        return max(0.0, min(1.0, best))
    }

    /// Schwellen: ab 0.85 richtig, ab 0.6 „fast“, sonst falsch.
    static func spokenVerdict(score: Double) -> Verdict {
        if score >= 0.85 { return .ok }
        if score >= 0.6 { return .typo }
        return .no
    }
}

/// Ein Wort des Ziels samt der Frage, ob die Spracherkennung es gehört hat (Anzeige: erkannt = blau).
struct HeardWord: Equatable {
    let word: String
    let heard: Bool
}

extension AnswerJudge {
    /// Welche Wörter des Ziels stehen im Transkript? Gleiche Wörter zählen, bei Wörtern ab 4 Buchstaben auch
    /// fast gleiche (höchstens ein Viertel Abweichung). Bei mehreren erlaubten Lösungen gewinnt die mit den meisten Treffern.
    static func heardWords(target: String, transcript: String) -> [HeardWord] {
        let said = fold(norm(transcript)).components(separatedBy: " ").filter { !$0.isEmpty }
        var best: [HeardWord] = []
        var bestHits = -1
        // Anzeige in Originalform (Groß-/Kleinschreibung, Satzzeichen), Klammerzusätze weg
        let options = target.split(whereSeparator: { $0 == "/" || $0 == ";" }).map { TextClean.withoutBrackets(String($0)) }
        for alt in options {
            let shown = TextClean.display(alt).components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }
            if shown.isEmpty { continue }
            let marks: [HeardWord] = shown.map { w in
                let n = fold(norm(w))
                if n.isEmpty { return HeardWord(word: w, heard: true) }   // reine Satzzeichen zählen mit
                let hit = said.contains { x in
                    if x == n { return true }
                    let longest = max(x.utf16.count, n.utf16.count)
                    return longest >= 4 && 1.0 - Double(lev(n, x)) / Double(longest) >= 0.75
                }
                return HeardWord(word: w, heard: hit)
            }
            let hits = marks.filter { $0.heard }.count
            if hits > bestHits { bestHits = hits; best = marks }
        }
        return best
    }
}
