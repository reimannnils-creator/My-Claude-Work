// Extras.swift – Bausteine für Lotse 1.3: Diagramme als SVG, Websuche (Wikipedia + DuckDuckGo-Kurzantworten),
// Skript-Bibliothek, Zeilen-Vergleich (Diff) und automatische Werkzeugwahl pro Nachricht.

import Foundation

// MARK: - Diagramme

enum ChartMaker {
    struct Series {
        var name: String
        var values: [Double]
    }

    static let palette = ["#1F3A6B", "#C28B10", "#287251", "#7C93BF", "#B3261E", "#555B67", "#3A5A94", "#9A5B0B"]

    /// Baut ein Diagramm als eigenständiges SVG (800 × 500). Typen: bar, line, area, pie, scatter.
    static func svg(type rawType: String, title: String, labels: [String], series: [Series], xLabel: String = "", yLabel: String = "") -> String {
        let type = rawType.lowercased()
        let W = 800.0, H = 500.0
        var out = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 500\" width=\"800\" height=\"500\" font-family=\"Helvetica, Arial, sans-serif\">"
        out += "<rect width=\"800\" height=\"500\" fill=\"#FAF9F6\"/>"
        if !title.isEmpty {
            out += "<text x=\"400\" y=\"36\" text-anchor=\"middle\" font-size=\"22\" font-weight=\"600\" fill=\"#15181E\">\(esc(title))</text>"
        }
        let series = series.filter { !$0.values.isEmpty }
        guard !series.isEmpty else {
            out += "<text x=\"400\" y=\"250\" text-anchor=\"middle\" font-size=\"16\" fill=\"#6B7180\">Keine Daten</text></svg>"
            return out
        }
        if type == "pie" || type == "donut" {
            out += pie(labels: labels, values: series[0].values, donut: type == "donut")
            return out + "</svg>"
        }
        // Achsenrahmen
        let left = 76.0, right = W - 30, top = 64.0, bottom = H - 70
        let all = series.flatMap(\.values)
        var minV = min(0, all.min() ?? 0)
        var maxV = max(all.max() ?? 1, 0)
        if maxV == minV { maxV = minV + 1 }
        let (tickMin, tickMax, step) = niceScale(minV, maxV)
        minV = tickMin
        maxV = tickMax
        func y(_ v: Double) -> Double { bottom - (v - minV) / (maxV - minV) * (bottom - top) }
        var t = tickMin
        var guardCount = 0
        while t <= tickMax + step * 0.001 && guardCount < 20 {
            let yy = y(t)
            out += "<line x1=\"\(f(left))\" y1=\"\(f(yy))\" x2=\"\(f(right))\" y2=\"\(f(yy))\" stroke=\"#E4E2DD\" stroke-width=\"1\"/>"
            out += "<text x=\"\(f(left - 8))\" y=\"\(f(yy + 4))\" text-anchor=\"end\" font-size=\"12\" fill=\"#555B67\">\(num(t))</text>"
            t += step
            guardCount += 1
        }
        out += "<line x1=\"\(f(left))\" y1=\"\(f(y(max(0, minV))))\" x2=\"\(f(right))\" y2=\"\(f(y(max(0, minV))))\" stroke=\"#A3A7AF\" stroke-width=\"1.2\"/>"
        let count = max(labels.count, series.map(\.values.count).max() ?? 0)
        let slot = (right - left) / Double(max(count, 1))
        // Beschriftung X
        let every = max(1, Int(ceil(Double(count) / 14)))
        for i in 0..<count where i % every == 0 {
            let label = i < labels.count ? labels[i] : "\(i + 1)"
            let x = left + slot * (Double(i) + 0.5)
            out += "<text x=\"\(f(x))\" y=\"\(f(bottom + 20))\" text-anchor=\"middle\" font-size=\"12\" fill=\"#555B67\">\(esc(String(label.prefix(14))))</text>"
        }
        if !xLabel.isEmpty { out += "<text x=\"\(f((left + right) / 2))\" y=\"\(f(H - 18))\" text-anchor=\"middle\" font-size=\"13\" fill=\"#15181E\">\(esc(xLabel))</text>" }
        if !yLabel.isEmpty { out += "<text transform=\"translate(18 \(f((top + bottom) / 2))) rotate(-90)\" text-anchor=\"middle\" font-size=\"13\" fill=\"#15181E\">\(esc(yLabel))</text>" }

        switch type {
        case "line", "area", "scatter":
            for (si, s) in series.enumerated() {
                let color = palette[si % palette.count]
                var pts: [(Double, Double)] = []
                for (i, v) in s.values.enumerated() where i < count {
                    pts.append((left + slot * (Double(i) + 0.5), y(v)))
                }
                if type == "area", let first = pts.first, let last = pts.last {
                    let base = y(max(0, minV))
                    var d = "M\(f(first.0)) \(f(base)) "
                    for p in pts { d += "L\(f(p.0)) \(f(p.1)) " }
                    d += "L\(f(last.0)) \(f(base)) Z"
                    out += "<path d=\"\(d)\" fill=\"\(color)\" fill-opacity=\"0.18\"/>"
                }
                if type != "scatter" && pts.count > 1 {
                    let d = pts.enumerated().map { (i, p) in (i == 0 ? "M" : "L") + "\(f(p.0)) \(f(p.1))" }.joined(separator: " ")
                    out += "<path d=\"\(d)\" fill=\"none\" stroke=\"\(color)\" stroke-width=\"2.5\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/>"
                }
                for p in pts {
                    out += "<circle cx=\"\(f(p.0))\" cy=\"\(f(p.1))\" r=\"\(type == "scatter" ? 5 : 3.5)\" fill=\"\(color)\"/>"
                }
            }
        default: // bar
            let groupW = slot * 0.74
            let barW = groupW / Double(series.count)
            for (si, s) in series.enumerated() {
                let color = palette[si % palette.count]
                for (i, v) in s.values.enumerated() where i < count {
                    let x = left + slot * Double(i) + (slot - groupW) / 2 + barW * Double(si)
                    let y0 = y(max(0, minV)), y1 = y(v)
                    out += "<rect x=\"\(f(x + 1))\" y=\"\(f(min(y0, y1)))\" width=\"\(f(max(1, barW - 2)))\" height=\"\(f(abs(y0 - y1)))\" rx=\"3\" fill=\"\(color)\"/>"
                    if count <= 12 && series.count <= 2 {
                        out += "<text x=\"\(f(x + barW / 2))\" y=\"\(f(min(y0, y1) - 6))\" text-anchor=\"middle\" font-size=\"11\" fill=\"#15181E\">\(num(v))</text>"
                    }
                }
            }
        }
        if series.count > 1 || !series[0].name.isEmpty {
            out += legend(series.map(\.name), x: left, y: top - 14)
        }
        return out + "</svg>"
    }

    private static func pie(labels: [String], values: [Double], donut: Bool) -> String {
        let vals = values.map { max(0, $0) }
        let total = vals.reduce(0, +)
        guard total > 0 else { return "" }
        let cx = 300.0, cy = 270.0, r = 170.0
        var out = ""
        var a0 = -Double.pi / 2
        for (i, v) in vals.enumerated() {
            let a1 = a0 + v / total * 2 * .pi
            let color = palette[i % palette.count]
            if v / total >= 0.9999 {
                out += "<circle cx=\"\(f(cx))\" cy=\"\(f(cy))\" r=\"\(f(r))\" fill=\"\(color)\"/>"
            } else {
                let large = (a1 - a0) > .pi ? 1 : 0
                let x0 = cx + r * cos(a0), y0 = cy + r * sin(a0)
                let x1 = cx + r * cos(a1), y1 = cy + r * sin(a1)
                out += "<path d=\"M\(f(cx)) \(f(cy)) L\(f(x0)) \(f(y0)) A\(f(r)) \(f(r)) 0 \(large) 1 \(f(x1)) \(f(y1)) Z\" fill=\"\(color)\" stroke=\"#FAF9F6\" stroke-width=\"2\"/>"
            }
            let mid = (a0 + a1) / 2
            if v / total > 0.04 {
                out += "<text x=\"\(f(cx + r * 0.68 * cos(mid)))\" y=\"\(f(cy + r * 0.68 * sin(mid) + 5))\" text-anchor=\"middle\" font-size=\"13\" font-weight=\"600\" fill=\"#FFFFFF\">\(Int((v / total * 100).rounded())) %</text>"
            }
            a0 = a1
        }
        if donut { out += "<circle cx=\"\(f(cx))\" cy=\"\(f(cy))\" r=\"\(f(r * 0.55))\" fill=\"#FAF9F6\"/>" }
        // Legende rechts
        for (i, v) in vals.enumerated().prefix(12) {
            let y = 120.0 + Double(i) * 28
            let label = i < labels.count ? labels[i] : "Wert \(i + 1)"
            out += "<rect x=\"520\" y=\"\(f(y - 12))\" width=\"16\" height=\"16\" rx=\"4\" fill=\"\(palette[i % palette.count])\"/>"
            out += "<text x=\"544\" y=\"\(f(y + 1))\" font-size=\"14\" fill=\"#15181E\">\(esc(String(label.prefix(22)))) (\(num(v)))</text>"
        }
        return out
    }

    private static func legend(_ names: [String], x: Double, y: Double) -> String {
        var out = ""
        var cx = x
        for (i, n) in names.enumerated() {
            let name = n.isEmpty ? "Reihe \(i + 1)" : n
            out += "<rect x=\"\(f(cx))\" y=\"\(f(y - 10))\" width=\"12\" height=\"12\" rx=\"3\" fill=\"\(palette[i % palette.count])\"/>"
            out += "<text x=\"\(f(cx + 18))\" y=\"\(f(y))\" font-size=\"12\" fill=\"#15181E\">\(esc(String(name.prefix(24))))</text>"
            cx += 30 + Double(min(name.count, 24)) * 7
        }
        return out
    }

    /// Schöne Achsenteilung.
    static func niceScale(_ lo: Double, _ hi: Double) -> (Double, Double, Double) {
        let range = hi - lo
        let rough = range / 5
        let mag = pow(10, floor(log10(max(rough, 1e-12))))
        let norm = rough / mag
        let step: Double = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag
        return (floor(lo / step) * step, ceil(hi / step) * step, step)
    }

    static func f(_ v: Double) -> String { String(format: "%.1f", v) }

    static func num(_ v: Double) -> String {
        if v == v.rounded() && abs(v) < 1e12 { return String(Int(v)) }
        let s = String(format: abs(v) >= 100 ? "%.0f" : (abs(v) >= 10 ? "%.1f" : "%.2f"), v)
        return s.replacingOccurrences(of: ".", with: ",")
    }

    static func esc(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;")
    }
}

// MARK: - Websuche

enum WebSearch {
    /// Sucht in Wikipedia (Deutsch und Englisch) und bei DuckDuckGo (Kurzantworten). Kein Schlüssel nötig.
    static func search(_ query: String, language: String = "de") async -> String {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return "Fehler: leere Suchanfrage." }
        var sections: [String] = []
        if let ddg = await duckDuckGo(q) { sections.append(ddg) }
        for lang in [language, "en"] where !(lang == "en" && language == "en") {
            if let w = await wikipedia(q, lang: lang) { sections.append(w) }
            if sections.count >= 2 { break }
        }
        if sections.isEmpty { return "Keine Treffer für „\(q)“. Versuche andere Stichworte oder öffne eine bekannte Seite mit fetch_url." }
        return "Suchergebnisse für „\(q)“:\n\n" + sections.joined(separator: "\n\n") + "\n\nTipp: Öffne eine Fundstelle mit fetch_url, um den ganzen Text zu lesen. Nenne Quellen mit Adresse."
    }

    private static func get(_ url: URL) async -> Data? {
        var req = URLRequest(url: url)
        req.timeoutInterval = 20
        req.setValue("Lotse/1.3 (iOS; Assistent-App)", forHTTPHeaderField: "User-Agent")
        guard let result = try? await HTTP.session.data(for: req),
              let code = (result.1 as? HTTPURLResponse)?.statusCode, (200..<300).contains(code) else { return nil }
        return result.0
    }

    private static func wikipedia(_ q: String, lang: String) async -> String? {
        var c = URLComponents(string: "https://\(lang).wikipedia.org/w/api.php")
        c?.queryItems = [URLQueryItem(name: "action", value: "query"), URLQueryItem(name: "list", value: "search"),
                         URLQueryItem(name: "srsearch", value: q), URLQueryItem(name: "format", value: "json"),
                         URLQueryItem(name: "srlimit", value: "5"), URLQueryItem(name: "utf8", value: "1")]
        guard let url = c?.url, let data = await get(url), let j = JSONValue.parse(data),
              let hits = j["query"]?["search"]?.array, !hits.isEmpty else { return nil }
        var lines: [String] = ["Wikipedia (\(lang)):"]
        for (i, h) in hits.prefix(5).enumerated() {
            let title = h["title"]?.string ?? ""
            let snippet = HTMLText.extract(h["snippet"]?.string ?? "")
            let page = "https://\(lang).wikipedia.org/wiki/" + (title.replacingOccurrences(of: " ", with: "_").addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? title)
            lines.append("\(i + 1). \(title) – \(snippet) (\(page))")
        }
        // Zusammenfassung des besten Treffers
        if let top = hits.first?["title"]?.string,
           let enc = top.replacingOccurrences(of: " ", with: "_").addingPercentEncoding(withAllowedCharacters: .urlPathAllowed),
           let sURL = URL(string: "https://\(lang).wikipedia.org/api/rest_v1/page/summary/\(enc)"),
           let sData = await get(sURL), let s = JSONValue.parse(sData), let extract = s["extract"]?.string, !extract.isEmpty {
            lines.append("Zusammenfassung „\(top)“: \(extract.prefix(1500))")
        }
        return lines.joined(separator: "\n")
    }

    private static func duckDuckGo(_ q: String) async -> String? {
        var c = URLComponents(string: "https://api.duckduckgo.com/")
        c?.queryItems = [URLQueryItem(name: "q", value: q), URLQueryItem(name: "format", value: "json"),
                         URLQueryItem(name: "no_html", value: "1"), URLQueryItem(name: "skip_disambig", value: "1")]
        guard let url = c?.url, let data = await get(url), let j = JSONValue.parse(data) else { return nil }
        var lines: [String] = []
        if let a = j["Answer"]?.string, !a.isEmpty { lines.append("Antwort: \(a)") }
        if let a = j["AbstractText"]?.string, !a.isEmpty {
            lines.append("\(a) (\(j["AbstractURL"]?.string ?? ""))")
        }
        if let d = j["Definition"]?.string, !d.isEmpty { lines.append("Definition: \(d)") }
        for t in (j["RelatedTopics"]?.array ?? []).prefix(5) {
            if let text = t["Text"]?.string, !text.isEmpty {
                lines.append("• \(text) (\(t["FirstURL"]?.string ?? ""))")
            }
        }
        return lines.isEmpty ? nil : "DuckDuckGo:\n" + lines.joined(separator: "\n")
    }
}

// MARK: - Skript-Bibliothek

struct SavedScript: Codable, Identifiable, Equatable, Sendable {
    enum Language: String, Codable, CaseIterable, Sendable {
        case javascript, python
        var label: String { self == .python ? "Python" : "JavaScript" }
        var symbol: String { self == .python ? "chevron.left.forwardslash.chevron.right" : "curlybraces" }
    }
    var id: String = UUID().uuidString
    var name: String
    var language: Language
    var code: String
    var summary: String = ""
    var createdAt: Date = Date()
    var updatedAt: Date = Date()
    var lastOutput: String? = nil
}

enum ScriptRunner {
    /// Führt ein gespeichertes Skript aus. `input` steht im Skript als Variable INPUT (Text) bereit.
    @MainActor
    static func run(_ s: SavedScript, input: String = "", files: [String: String] = [:]) async -> (text: String, isError: Bool, files: [String: String]) {
        switch s.language {
        case .javascript:
            let prelude = "const INPUT = \(jsonString(input));\n"
            let o = await CodeRunner.runJavaScript(prelude + s.code)
            return (o.text, o.isError, [:])
        case .python:
            let prelude = "INPUT = \(jsonString(input))\n"
            let o = await PythonRunner.shared.run(prelude + s.code, files: files, timeout: 120)
            return (o.report, o.isError, o.files)
        }
    }

    /// Text als JSON-Stringliteral (gültig in JavaScript und Python).
    static func jsonString(_ s: String) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: [s]), var t = String(data: d, encoding: .utf8) else { return "\"\"" }
        t.removeFirst()
        t.removeLast()
        return t
    }
}

// MARK: - Zeilen-Vergleich

enum LineDiff {
    struct Result: Codable, Equatable, Sendable {
        var added: Int
        var removed: Int
        /// Kompakte Vorschau mit „+ “/„- “-Zeilen
        var preview: String
    }

    static func compare(_ old: String, _ new: String, maxPreviewLines: Int = 60) -> Result {
        let a = old.components(separatedBy: "\n")
        let b = new.components(separatedBy: "\n")
        if old.isEmpty { return Result(added: b.count, removed: 0, preview: b.prefix(maxPreviewLines).map { "+ " + $0 }.joined(separator: "\n")) }
        // gemeinsamen Anfang/Ende abschneiden
        var start = 0
        while start < a.count && start < b.count && a[start] == b[start] { start += 1 }
        var endA = a.count, endB = b.count
        while endA > start && endB > start && a[endA - 1] == b[endB - 1] { endA -= 1; endB -= 1 }
        let ma = Array(a[start..<endA]), mb = Array(b[start..<endB])
        var lines: [String] = []
        if ma.count * mb.count <= 250_000 {
            // LCS-Tabelle
            let n = ma.count, m = mb.count
            var dp = Array(repeating: Array(repeating: 0, count: m + 1), count: n + 1)
            if n > 0 && m > 0 {
                for i in stride(from: n - 1, through: 0, by: -1) {
                    for j in stride(from: m - 1, through: 0, by: -1) {
                        dp[i][j] = ma[i] == mb[j] ? dp[i + 1][j + 1] + 1 : max(dp[i + 1][j], dp[i][j + 1])
                    }
                }
            }
            var i = 0, j = 0
            while i < n || j < m {
                if i < n && j < m && ma[i] == mb[j] { lines.append("  " + ma[i]); i += 1; j += 1 }
                else if j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j]) { lines.append("+ " + mb[j]); j += 1 }
                else { lines.append("- " + ma[i]); i += 1 }
            }
        } else {
            lines = ma.map { "- " + $0 } + mb.map { "+ " + $0 }
        }
        let added = lines.filter { $0.hasPrefix("+ ") }.count
        let removed = lines.filter { $0.hasPrefix("- ") }.count
        var preview = lines.filter { !$0.hasPrefix("  ") }.prefix(maxPreviewLines).joined(separator: "\n")
        if start > 0 { preview = "@@ ab Zeile \(start + 1) @@\n" + preview }
        return Result(added: added, removed: removed, preview: preview)
    }
}

// MARK: - Automatische Werkzeugwahl

enum ToolRouter {
    /// Wählt für kleine Modelle passende Werkzeuge anhand der Nachricht. Große Cloud-Modelle bekommen alle.
    static func select(_ specs: [ToolSpec], message: String, hasAttachments: Bool, cls: ModelClass, largeLocal: Bool) -> [ToolSpec] {
        if case .cloud = cls { return specs }
        let t = message.lowercased()
        func has(_ words: [String]) -> Bool { words.contains { t.contains($0) } }
        var keep: Set<String> = ["calculate"]
        if largeLocal { keep.formUnion(["create_file", "run_code", "remember"]) }
        if has(["bild", "foto", "zeichne", "male ", "mal mir", "illustr", "image", "picture", "draw", "poster", "wallpaper", "hintergrundbild"]) { keep.insert("generate_image") }
        if has(["svg", "vektor", "vector", "icon", "symbol", "logo", "grafik", "piktogramm"]) { keep.insert("create_svg") }
        if has(["diagramm", "chart", "balken", "kurve", "kreisdiagramm", "torte", "statistik", "plot", "graph", "verlauf über", "visualis"]) { keep.insert("create_chart") }
        if has(["datei", "pdf", "csv", "tabelle", "json", "html", "markdown", ".md", ".txt", "dokument", "exportier", "speichere", "file", "liste als", "download"]) { keep.insert("create_file") }
        if has(["python", "pandas", "numpy", ".py", "skript", "script", "auswert", "analysier", "daten", "statistik"]) { keep.insert("run_python") }
        if has(["code", "javascript", " js", "programm", "algorithm", "berechne", "rechne", "sortier", "regex", "funktion", "simulier", "zufall", "teste"]) {
            keep.insert("run_code")
            keep.insert("run_python")
        }
        if has(["erinner", "wecker", "timer", "termin", "remind", " uhr", "minuten", "morgen um", "benachrichtig"]) { keep.insert("set_reminder") }
        if has(["merk", "vergiss", "erinnerst du", "remember", "forget", "weißt du noch", "über mich"]) { keep.formUnion(["remember", "forget", "search_memory"]) }
        if has(["http", "www.", "webseite", "website", "link", "url", "internet", "google", "wikipedia", "aktuell", "news", "nachrichten", "suche nach", "recherch", "wer ist", "was ist"]) {
            keep.formUnion(["fetch_url", "web_search"])
        }
        if has(["agent", "schritt für schritt", "mehrere schritte", "recherchiere", "projekt", "plane und", "unteraufgaben", "subagent"]) { keep.formUnion(["run_agent", "run_subagents"]) }
        if has(["frag ", "zweite meinung", "anderes modell", "größeres modell", "cloud"]) { keep.insert("ask_model") }
        if has(["kette", "chain"]) { keep.insert("run_chain") }
        if has(["skript", "script"]) { keep.formUnion(["run_script", "save_script"]) }
        if has(["skill", "anleitung"]) { keep.insert("use_skill") }
        if has(["uhrzeit", "datum", "heute", "welcher tag", "wie spät"]) { keep.insert("current_datetime") }
        if hasAttachments { keep.insert("read_attachment") }
        return specs.filter { keep.contains($0.name) }
    }
}
