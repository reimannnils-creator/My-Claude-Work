// Markdown.swift – Block-Parser für Antworten (Überschriften, Listen, Code, Tabellen, Zitate).
// Inline-Formatierung übernimmt AttributedString in der Ansicht.

import Foundation

indirect enum MDBlock: Equatable, Identifiable {
    case heading(level: Int, text: String)
    case paragraph(String)
    case code(language: String, code: String, closed: Bool)
    case list(ordered: Bool, start: Int, items: [MDListItem])
    case quote([MDBlock])
    case table(header: [String], align: [MDAlign], rows: [[String]])
    case rule
    case math(String)

    var id: String {
        switch self {
        case .heading(let l, let t): return "h\(l):\(t.prefix(40))"
        case .paragraph(let t): return "p:\(t.hashValue)"
        case .code(let l, let c, _): return "c:\(l):\(c.count):\(c.prefix(20).hashValue)"
        case .list(let o, let s, let items): return "l:\(o):\(s):\(items.count):\(items.first?.text.prefix(20) ?? "")"
        case .quote(let b): return "q:\(b.count):\(b.first?.id ?? "")"
        case .table(let h, _, let r): return "t:\(h.joined()):\(r.count)"
        case .rule: return "hr"
        case .math(let m): return "m:\(m.hashValue)"
        }
    }
}

struct MDListItem: Equatable {
    var text: String
    var checked: Bool?
    var children: [MDBlock] = []
}

enum MDAlign: Equatable { case leading, center, trailing }

enum Markdown {
    static func parse(_ text: String) -> [MDBlock] {
        let lines = text.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n")
        var i = 0
        return parseBlocks(lines, &i, indent: 0)
    }

    private static func leadingSpaces(_ s: String) -> Int {
        var n = 0
        for c in s {
            if c == " " { n += 1 } else if c == "\t" { n += 4 } else { break }
        }
        return n
    }

    private static func isFence(_ t: String) -> Bool { t.hasPrefix("```") || t.hasPrefix("~~~") }

    private static func listMarker(_ line: String) -> (ordered: Bool, number: Int, content: String, indent: Int)? {
        let ind = leadingSpaces(line)
        let t = line.trimmingCharacters(in: .whitespaces)
        if t.hasPrefix("- ") || t.hasPrefix("* ") || t.hasPrefix("+ ") || t.hasPrefix("• ") {
            return (false, 0, String(t.dropFirst(2)), ind)
        }
        var digits = ""
        for c in t { if c.isNumber && digits.count < 4 { digits.append(c) } else { break } }
        if !digits.isEmpty {
            let rest = t.dropFirst(digits.count)
            if rest.hasPrefix(". ") || rest.hasPrefix(") ") {
                return (true, Int(digits) ?? 1, String(rest.dropFirst(2)), ind)
            }
        }
        return nil
    }

    private static func isRule(_ t: String) -> Bool {
        let s = t.replacingOccurrences(of: " ", with: "")
        guard s.count >= 3, let f = s.first, f == "-" || f == "*" || f == "_" else { return false }
        return s.allSatisfy { $0 == f }
    }

    private static func isTableSeparator(_ t: String) -> Bool {
        let s = t.trimmingCharacters(in: .whitespaces)
        guard s.contains("-"), s.contains("|") || s.hasPrefix(":") || s.hasPrefix("-") else { return false }
        return s.allSatisfy { "|:- ".contains($0) }
    }

    static func splitRow(_ t: String) -> [String] {
        var s = t.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("|") { s.removeFirst() }
        if s.hasSuffix("|") && !s.hasSuffix("\\|") { s.removeLast() }
        var cells: [String] = []
        var cur = ""
        var escaped = false
        var inCode = false
        for c in s {
            if escaped { cur.append(c); escaped = false; continue }
            if c == "\\" { escaped = true; continue }
            if c == "`" { inCode.toggle() }
            if c == "|" && !inCode { cells.append(cur.trimmingCharacters(in: .whitespaces)); cur = ""; continue }
            cur.append(c)
        }
        cells.append(cur.trimmingCharacters(in: .whitespaces))
        return cells
    }

    private static func parseBlocks(_ lines: [String], _ i: inout Int, indent: Int) -> [MDBlock] {
        var blocks: [MDBlock] = []
        var para: [String] = []
        func flushPara() {
            if !para.isEmpty {
                blocks.append(.paragraph(para.joined(separator: "\n")))
                para.removeAll()
            }
        }
        while i < lines.count {
            let line = lines[i]
            let t = line.trimmingCharacters(in: .whitespaces)
            if t.isEmpty {
                flushPara()
                i += 1
                continue
            }
            // Codeblock
            if isFence(t) {
                flushPara()
                let fence = String(t.prefix(3))
                let lang = String(t.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                var code: [String] = []
                i += 1
                var closed = false
                let baseIndent = leadingSpaces(line)
                while i < lines.count {
                    let l = lines[i]
                    if l.trimmingCharacters(in: .whitespaces).hasPrefix(fence) && l.trimmingCharacters(in: .whitespaces).count <= fence.count + 1 {
                        closed = true
                        i += 1
                        break
                    }
                    var stripped = l
                    var k = 0
                    while k < baseIndent && stripped.hasPrefix(" ") { stripped.removeFirst(); k += 1 }
                    code.append(stripped)
                    i += 1
                }
                blocks.append(.code(language: lang, code: code.joined(separator: "\n"), closed: closed))
                continue
            }
            // Formel-Block $$ … $$
            if t.hasPrefix("$$") {
                flushPara()
                var body = String(t.dropFirst(2))
                if body.hasSuffix("$$") && body.count >= 2 {
                    body.removeLast(2)
                    blocks.append(.math(body.trimmingCharacters(in: .whitespaces)))
                    i += 1
                    continue
                }
                var parts: [String] = body.isEmpty ? [] : [body]
                i += 1
                while i < lines.count {
                    let l = lines[i].trimmingCharacters(in: .whitespaces)
                    i += 1
                    if l.hasSuffix("$$") { let b = String(l.dropLast(2)); if !b.isEmpty { parts.append(b) }; break }
                    parts.append(l)
                }
                blocks.append(.math(parts.joined(separator: "\n")))
                continue
            }
            // Überschrift
            if t.hasPrefix("#") {
                var level = 0
                for c in t { if c == "#" { level += 1 } else { break } }
                if level <= 6, t.count > level, t[t.index(t.startIndex, offsetBy: level)] == " " {
                    flushPara()
                    let text = String(t.dropFirst(level + 1)).trimmingCharacters(in: CharacterSet(charactersIn: " #"))
                    blocks.append(.heading(level: level, text: text))
                    i += 1
                    continue
                }
            }
            // Trennlinie
            if isRule(t) && para.isEmpty {
                blocks.append(.rule)
                i += 1
                continue
            }
            // Zitat
            if t.hasPrefix(">") {
                flushPara()
                var inner: [String] = []
                while i < lines.count {
                    let l = lines[i].trimmingCharacters(in: .whitespaces)
                    guard l.hasPrefix(">") else { break }
                    var c = String(l.dropFirst())
                    if c.hasPrefix(" ") { c.removeFirst() }
                    inner.append(c)
                    i += 1
                }
                var j = 0
                blocks.append(.quote(parseBlocks(inner, &j, indent: 0)))
                continue
            }
            // Tabelle
            if t.contains("|"), i + 1 < lines.count, isTableSeparator(lines[i + 1]) {
                flushPara()
                let header = splitRow(t)
                let aligns: [MDAlign] = splitRow(lines[i + 1]).map { c in
                    let l = c.hasPrefix(":"), r = c.hasSuffix(":")
                    return l && r ? .center : (r ? .trailing : .leading)
                }
                i += 2
                var rows: [[String]] = []
                while i < lines.count {
                    let l = lines[i].trimmingCharacters(in: .whitespaces)
                    guard !l.isEmpty, l.contains("|") else { break }
                    var row = splitRow(l)
                    if row.count < header.count { row += Array(repeating: "", count: header.count - row.count) }
                    rows.append(Array(row.prefix(header.count)))
                    i += 1
                }
                var al = aligns
                if al.count < header.count { al += Array(repeating: .leading, count: header.count - al.count) }
                blocks.append(.table(header: header, align: Array(al.prefix(header.count)), rows: rows))
                continue
            }
            // Liste
            if let m = listMarker(line), para.isEmpty || m.indent <= indent {
                flushPara()
                let ordered = m.ordered
                let baseIndent = m.indent
                var items: [MDListItem] = []
                let start = m.number
                while i < lines.count {
                    let l = lines[i]
                    if l.trimmingCharacters(in: .whitespaces).isEmpty {
                        // Leerzeile innerhalb einer Liste: weiter, wenn danach ein Eintrag folgt
                        if i + 1 < lines.count, let nm = listMarker(lines[i + 1]), nm.indent >= baseIndent { i += 1; continue }
                        break
                    }
                    guard let mk = listMarker(l) else {
                        // Fortsetzungszeile des letzten Eintrags
                        if leadingSpaces(l) > baseIndent, !items.isEmpty {
                            items[items.count - 1].text += "\n" + l.trimmingCharacters(in: .whitespaces)
                            i += 1
                            continue
                        }
                        break
                    }
                    if mk.indent > baseIndent && !items.isEmpty {
                        // verschachtelte Liste
                        var sub: [String] = []
                        while i < lines.count {
                            let sl = lines[i]
                            if sl.trimmingCharacters(in: .whitespaces).isEmpty { break }
                            if let sm = listMarker(sl), sm.indent <= baseIndent { break }
                            if listMarker(sl) == nil && leadingSpaces(sl) <= baseIndent { break }
                            sub.append(String(sl.dropFirst(min(leadingSpaces(sl), mk.indent))))
                            i += 1
                        }
                        var j = 0
                        items[items.count - 1].children += parseBlocks(sub, &j, indent: 0)
                        continue
                    }
                    if mk.indent < baseIndent || mk.ordered != ordered { break }
                    var content = mk.content
                    var checked: Bool?
                    if content.hasPrefix("[ ] ") { checked = false; content = String(content.dropFirst(4)) }
                    else if content.hasPrefix("[x] ") || content.hasPrefix("[X] ") { checked = true; content = String(content.dropFirst(4)) }
                    items.append(MDListItem(text: content, checked: checked))
                    i += 1
                }
                blocks.append(.list(ordered: ordered, start: start, items: items))
                continue
            }
            para.append(t)
            i += 1
        }
        flushPara()
        return blocks
    }
}
