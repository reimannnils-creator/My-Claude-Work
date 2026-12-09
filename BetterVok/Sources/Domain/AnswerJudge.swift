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
    /// Dazu alles, was beim Tippen nicht verlangt sein soll: Aufzählungszeichen, Klammerzusätze („(m. Akk.)“),
    /// Genus-Kürzel („genus, generis n“ → „genus“), jede Form einzeln („descendere, descendo“ → „descendere“ oder „descendo“).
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
        var out: [String] = []
        func add(_ raw: String) {
            let n = norm(raw)
            if !n.isEmpty && !out.contains(n) { out.append(n) }
        }
        for p in parts {
            let clean = TextClean.withoutBullet(p, numbering: true)
            add(clean)                                   // so, wie es dasteht (ohne Aufzählungszeichen)
            let bare = TextClean.withoutBrackets(clean)
            add(bare)                                    // Zusätze in Klammern sind freiwillig
            for form in formVariants(bare) { add(form) }
        }
        return out
    }

    /// Kürzel, die hinter einer Form stehen und beim Tippen nicht verlangt werden (Genus, Fall, Zahl).
    private static let gramTokens: Set<String> = [
        "m", "f", "n", "c", "mf", "pl", "sg", "nom", "gen", "dat", "akk", "abl", "vok", "lok",
        "mask", "fem", "neutr", "adj", "adv", "subst", "ind", "konj", "inf", "perf", "imp", "part", "refl", "trans", "intrans"
    ]

    private static func isGram(_ w: String) -> Bool {
        let t = fold(w.lowercased()).trimmingCharacters(in: CharacterSet(charactersIn: ".,;:()+"))
        return gramTokens.contains(t)
    }

    /// Teilformen eines Eintrags: „genus, generis n“ → [genus, generis, genus generis, …]. Ohne Komma: nur ohne Genus-Kürzel.
    private static func formVariants(_ s: String) -> [String] {
        var segs = s.split(separator: ",").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        // Endungen wie „-i“ / „-ae“ sind keine eigene Form.
        segs = segs.map { TextClean.withoutBullet($0) }
        func trimGram(_ seg: String) -> String {
            var w = seg.components(separatedBy: " ").filter { !$0.isEmpty }
            while w.count > 1, let l = w.last, isGram(l) { w.removeLast() }
            return w.joined(separator: " ")
        }
        func hasLetters(_ t: String, atLeast: Int) -> Bool { t.unicodeScalars.filter { CharacterSet.letters.contains($0) }.count >= atLeast }
        var out: [String] = []
        let trimmedAll = segs.map(trimGram)
        for (i, seg) in trimmedAll.enumerated() {
            if seg.hasPrefix("-") && i > 0 { continue }
            if hasLetters(seg, atLeast: 2), !isGram(seg) { out.append(seg) }
        }
        if trimmedAll.count >= 2 {
            var acc = ""
            for seg in trimmedAll {
                if seg.hasPrefix("-") { continue }
                acc = acc.isEmpty ? seg : acc + " " + seg
                if hasLetters(acc, atLeast: 2) { out.append(acc) }
            }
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

    /// Wie lev, aber zwei vertauschte Nachbarbuchstaben („teh“ statt „the“) zählen nur 1.
    static func osa(_ a: String, _ b: String) -> Int {
        let x = Array(a.utf16), y = Array(b.utf16)
        let m = x.count, n = y.count
        if m == 0 { return n }
        if n == 0 { return m }
        var d = [[Int]](repeating: [Int](repeating: 0, count: n + 1), count: m + 1)
        for i in 0...m { d[i][0] = i }
        for j in 0...n { d[0][j] = j }
        for i in 1...m {
            for j in 1...n {
                let cost = (x[i - 1] == y[j - 1]) ? 0 : 1
                d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
                if i > 1, j > 1, x[i - 1] == y[j - 2], x[i - 2] == y[j - 1] {
                    d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
                }
            }
        }
        return d[m][n]
    }

    /// Klang-Faltung für Rechtschreibfehler: c/k, ph/f, ae/oe/e, y/i, w/v, doppelte Buchstaben, th/t.
    static func sound(_ s: String) -> String {
        var t = fold(s)
        for (from, to) in [("ph", "f"), ("ae", "e"), ("oe", "e"), ("ck", "k"), ("th", "t"), ("qu", "kv"), ("c", "k"), ("y", "i"), ("w", "v"), ("z", "s"), ("x", "ks")] {
            t = t.replacingOccurrences(of: from, with: to)
        }
        var out = ""
        var last: Character? = nil
        for ch in t {
            if ch == last, ch.isLetter { continue }
            out.append(ch)
            last = ch
        }
        return out
    }

    /// Erlaubter Abstand je Wortlänge: kurze Wörter müssen stimmen, lange dürfen mehr Fehler haben.
    static func allowedTypos(_ len: Int) -> Int {
        if len >= 13 { return 3 }
        if len >= 8 { return 2 }
        if len >= 5 { return 1 }
        return 0
    }

    /// Fast richtig: Akzent, Tippfehler, Buchstabendreher, Klang-Schreibweise.
    private static func isNear(_ fv: String, _ fx: String) -> Bool {
        if fv == fx { return true }
        let len = max(fv.utf16.count, fx.utf16.count)
        // Vier Buchstaben: nur ein Dreher.
        if len == 4, fv.utf16.count == fx.utf16.count, osa(fv, fx) == 1, lev(fv, fx) == 2 { return true }
        let allowed = allowedTypos(min(fv.utf16.count, fx.utf16.count) >= 4 ? len : 0)
        if allowed > 0, osa(fv, fx) <= allowed { return true }
        let sv = sound(fv), sx = sound(fx)
        if sv == sx, sv.utf16.count >= 3 { return true }
        let sl = max(sv.utf16.count, sx.utf16.count)
        let sa = allowedTypos(min(sv.utf16.count, sx.utf16.count) >= 4 ? sl : 0)
        return sa > 0 && osa(sv, sx) <= sa
    }

    // MARK: Urteil (Prototyp: judge)

    /// ok = richtig, typo = fast (Akzent/Tippfehler), no = falsch.
    /// Aufzählungszeichen, Komma, Semikolon, Klammerzusätze und Genus-Kürzel braucht die Eingabe nicht,
    /// jede Form des Eintrags allein gilt, und Rechtschreibfehler sind „fast richtig“.
    static func judge(_ target: String, _ input: String) -> Verdict {
        let cleaned = TextClean.withoutBullet(input, numbering: true)
        var xs = [norm(cleaned)]
        let bare = norm(TextClean.withoutBrackets(cleaned))
        if !bare.isEmpty, !xs.contains(bare) { xs.append(bare) }
        if xs[0].isEmpty { return .no }
        let t = alts(target)
        for x in xs {
            let sx = stripArt(x)
            if t.contains(x) || t.contains(where: { stripArt($0) == sx }) { return .ok }
        }
        for x in xs {
            let fx = fold(stripArt(x))
            if t.contains(where: { fold(stripArt($0)) == fx }) { return .typo }
        }
        for x in xs {
            let fx = fold(stripArt(x))
            if t.contains(where: { isNear(fold(stripArt($0)), fx) }) { return .typo }
        }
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
