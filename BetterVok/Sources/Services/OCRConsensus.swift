import Foundation

// ============================================================================
// Zwei Lesungen, ein Ergebnis (v3). Jedes Foto wird zweimal gelesen:
//  A = Originalbild mit Sprachkorrektur, B = aufbereitetes Bild (Graustufen, mehr Kontrast, geschärft, größer) ohne Korrektur.
// Hier werden die beiden Zeilenlisten aneinander ausgerichtet (wie ein Text-Vergleich):
//  - gleiche Zeilen bleiben, bei Abweichung gewinnt die sicherere Lesung, das Wort kommt auf die Liste „unsicher“;
//  - Zeilen, die nur eine Lesung gefunden hat, werden an der richtigen Stelle eingefügt (blasse Schrift, Rand).
// Reine Logik, ohne Apple-Frameworks: läuft auch im Linux-Test.
// ============================================================================

struct OCRMergeResult {
    var layout: PageLayout
    /// Anteil der Zeilen, die beide Lesungen gleich gelesen haben (0...1).
    var agreement: Double
    /// Wörter, bei denen die Lesungen auseinandergingen.
    var disputed: [String]
    /// Zeilen, die nur eine Lesung gefunden hat.
    var addedLines: Int
}

enum OCRConsensus {

    /// Kleingeschrieben, ohne Satzzeichen am Rand, Mehrfach-Leerzeichen zusammengezogen.
    static func norm(_ s: String) -> String {
        let lower = s.lowercased()
        let parts = lower.split(whereSeparator: { $0.isWhitespace }).map { $0.trimmingCharacters(in: CharacterSet.punctuationCharacters) }
        return parts.filter { !$0.isEmpty }.joined(separator: " ")
    }

    /// Ähnlichkeit 0...1 (1 = gleich), aus der Levenshtein-Distanz.
    static func similarity(_ a: String, _ b: String) -> Double {
        let x = Array(norm(a)), y = Array(norm(b))
        if x.isEmpty && y.isEmpty { return 1 }
        if x.isEmpty || y.isEmpty { return 0 }
        var prev = Array(0...y.count)
        var cur = [Int](repeating: 0, count: y.count + 1)
        for i in 1...x.count {
            cur[0] = i
            for j in 1...y.count {
                cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] == y[j - 1] ? 0 : 1))
            }
            swap(&prev, &cur)
        }
        let d = prev[y.count]
        return 1 - Double(d) / Double(max(x.count, y.count))
    }

    /// Richtet zwei Lesungen aus (Needleman-Wunsch auf Zeilen) und baut daraus eine Seite.
    static func merge(_ a: PageLayout, _ b: PageLayout) -> OCRMergeResult {
        if b.lines.isEmpty { return OCRMergeResult(layout: a, agreement: a.lines.isEmpty ? 0 : 1, disputed: [], addedLines: 0) }
        if a.lines.isEmpty { return OCRMergeResult(layout: b, agreement: 0, disputed: [], addedLines: b.lines.count) }
        let n = a.lines.count, m = b.lines.count
        // Punktetabelle: Zeilen passen, wenn sie sich zu mindestens 50 % ähneln
        var sim = [[Double]](repeating: [Double](repeating: 0, count: m), count: n)
        for i in 0..<n { for j in 0..<m { sim[i][j] = similarity(a.lines[i].text, b.lines[j].text) } }
        let gap = -0.2
        var score = [[Double]](repeating: [Double](repeating: 0, count: m + 1), count: n + 1)
        for i in 0...n { score[i][0] = Double(i) * gap }
        for j in 0...m { score[0][j] = Double(j) * gap }
        for i in 1...n {
            for j in 1...m {
                let s = sim[i - 1][j - 1]
                let match = score[i - 1][j - 1] + (s >= 0.5 ? s : -1)
                score[i][j] = max(match, score[i - 1][j] + gap, score[i][j - 1] + gap)
            }
        }
        // Rückweg
        var i = n, j = m
        var out: [LayoutLine] = []
        var same = 0, pairs = 0, added = 0
        var disputed: [String] = []
        while i > 0 || j > 0 {
            if i > 0 && j > 0 {
                let s = sim[i - 1][j - 1]
                if s >= 0.5 && abs(score[i][j] - (score[i - 1][j - 1] + s)) < 1e-9 {
                    let la = a.lines[i - 1], lb = b.lines[j - 1]
                    pairs += 1
                    if norm(la.text) == norm(lb.text) {
                        same += 1
                        var l = la
                        l.confidence = max(la.confidence, lb.confidence)
                        out.append(l)
                    } else {
                        // Sicherere Lesung gewinnt; abweichende Wörter merken
                        let win = lb.confidence > la.confidence + 0.08 && lb.cells.count == la.cells.count ? lb : la
                        out.append(win)
                        let wa = Set(norm(la.text).split(separator: " ").map(String.init))
                        let wb = Set(norm(lb.text).split(separator: " ").map(String.init))
                        for w in wa.symmetricDifference(wb) where w.count >= 3 && !disputed.contains(w) { disputed.append(w) }
                    }
                    i -= 1; j -= 1
                    continue
                }
            }
            if i > 0 && (j == 0 || abs(score[i][j] - (score[i - 1][j] + gap)) < 1e-9) {
                out.append(a.lines[i - 1]); i -= 1
            } else {
                // nur Lesung B hat diese Zeile: übernehmen, wenn sie nicht nur Rauschen ist
                let lb = b.lines[j - 1]
                if norm(lb.text).count >= 2 && lb.confidence >= 0.45 { out.append(lb); added += 1 }
                j -= 1
            }
        }
        out.reverse()
        var merged = a
        merged.lines = out
        merged.averageConfidence = max(a.averageConfidence, b.averageConfidence)
        var low = a.lowConfidenceWords
        for w in b.lowConfidenceWords where !low.contains(w) && a.lowConfidenceWords.contains(w) == false && disputed.contains(w) { low.append(w) }
        for w in disputed where !low.contains(w) { low.append(w) }
        merged.lowConfidenceWords = low
        if merged.header == nil { merged.header = b.header }
        let agreement = pairs == 0 ? 0 : Double(same) / Double(max(n, m))
        return OCRMergeResult(layout: merged, agreement: agreement, disputed: disputed, addedLines: added)
    }
}
