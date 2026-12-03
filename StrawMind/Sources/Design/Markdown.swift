import SwiftUI
import UIKit

/// Eigener Markdown-Leser für KI-Antworten: Überschriften, Listen, Checklisten, Zitate,
/// Codeblöcke (mit Kopieren), Tabellen (seitlich scrollbar), Trennlinien und Inline-Formatierung.
enum MDBlock: Hashable {
    case heading(Int, String)
    case paragraph(String)
    case bullet([MDListItem])
    case numbered([MDListItem])
    case quote(String)
    case code(lang: String, text: String)
    case table([[String]])
    case rule
}

struct MDListItem: Hashable {
    var text: String
    var checked: Bool?
    var level: Int
    /// Nummer aus dem Text („3.“), damit getrennte Listen richtig weiterzählen.
    var number: Int? = nil
}

enum MarkdownParser {
    static func parse(_ text: String) -> [MDBlock] {
        var blocks: [MDBlock] = []
        let lines = text.replacingOccurrences(of: "\r", with: "").components(separatedBy: "\n")
        var i = 0
        var para: [String] = []

        func flushPara() {
            let t = para.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            if !t.isEmpty { blocks.append(.paragraph(t)) }
            para = []
        }

        while i < lines.count {
            let line = lines[i]
            let trimmed = line.trimmingCharacters(in: .whitespaces)

            if trimmed.hasPrefix("```") {
                flushPara()
                let lang = String(trimmed.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                var code: [String] = []
                i += 1
                while i < lines.count, !lines[i].trimmingCharacters(in: .whitespaces).hasPrefix("```") {
                    code.append(lines[i]); i += 1
                }
                blocks.append(.code(lang: lang, text: code.joined(separator: "\n")))
                i += 1
                continue
            }
            if trimmed.isEmpty { flushPara(); i += 1; continue }
            if let h = heading(trimmed) { flushPara(); blocks.append(h); i += 1; continue }
            if trimmed.range(of: #"^(-{3,}|\*{3,}|_{3,})$"#, options: .regularExpression) != nil { flushPara(); blocks.append(.rule); i += 1; continue }
            if trimmed.hasPrefix("|") {
                flushPara()
                var rows: [[String]] = []
                while i < lines.count, lines[i].trimmingCharacters(in: .whitespaces).hasPrefix("|") {
                    let r = lines[i].trimmingCharacters(in: .whitespaces)
                    if r.range(of: #"^\|[\s:|-]+\|$"#, options: .regularExpression) == nil {
                        var cells = r.split(separator: "|", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
                        if cells.first == "" { cells.removeFirst() }
                        if cells.last == "" { cells.removeLast() }
                        rows.append(cells)
                    }
                    i += 1
                }
                if !rows.isEmpty { blocks.append(.table(rows)) }
                continue
            }
            if trimmed.hasPrefix(">") {
                flushPara()
                var q: [String] = []
                while i < lines.count, lines[i].trimmingCharacters(in: .whitespaces).hasPrefix(">") {
                    q.append(String(lines[i].trimmingCharacters(in: .whitespaces).dropFirst()).trimmingCharacters(in: .whitespaces)); i += 1
                }
                blocks.append(.quote(q.joined(separator: "\n")))
                continue
            }
            if listItem(line) != nil {
                flushPara()
                let numbered = numberedItem(line) != nil
                var items: [MDListItem] = []
                while i < lines.count {
                    if let item = numbered ? numberedItem(lines[i]) : bulletItem(lines[i]) {
                        items.append(item); i += 1; continue
                    }
                    // Eingerückte Folgezeilen gehören noch zum letzten Punkt.
                    let l = lines[i]
                    if !items.isEmpty, l.hasPrefix("  ") || l.hasPrefix("\t"), !l.trimmingCharacters(in: .whitespaces).isEmpty, listItem(l) == nil {
                        items[items.count - 1].text += "\n" + l.trimmingCharacters(in: .whitespaces)
                        i += 1
                        continue
                    }
                    break
                }
                blocks.append(numbered ? .numbered(items) : .bullet(items))
                continue
            }
            para.append(line)
            i += 1
        }
        flushPara()
        return blocks
    }

    private static func heading(_ s: String) -> MDBlock? {
        guard s.hasPrefix("#") else { return nil }
        let level = s.prefix(while: { $0 == "#" }).count
        guard level <= 6, s.dropFirst(level).hasPrefix(" ") else { return nil }
        return .heading(level, String(s.dropFirst(level + 1)))
    }

    private static func indent(_ s: String) -> Int { s.prefix(while: { $0 == " " || $0 == "\t" }).count / 2 }

    private static func listItem(_ s: String) -> MDListItem? { bulletItem(s) ?? numberedItem(s) }

    private static func bulletItem(_ s: String) -> MDListItem? {
        let t = s.trimmingCharacters(in: .whitespaces)
        guard t.hasPrefix("- ") || t.hasPrefix("* ") || t.hasPrefix("+ ") else { return nil }
        var text = String(t.dropFirst(2))
        var checked: Bool?
        if text.hasPrefix("[ ] ") { checked = false; text.removeFirst(4) }
        else if text.lowercased().hasPrefix("[x] ") { checked = true; text.removeFirst(4) }
        return MDListItem(text: text, checked: checked, level: indent(s))
    }

    private static func numberedItem(_ s: String) -> MDListItem? {
        let t = s.trimmingCharacters(in: .whitespaces)
        guard let r = t.range(of: #"^\d{1,3}[.)]\s+"#, options: .regularExpression) else { return nil }
        let n = Int(t[r].filter(\.isNumber))
        return MDListItem(text: String(t[r.upperBound...]), checked: nil, level: indent(s), number: n)
    }

    /// Inline-Markdown. Fett wird nicht fett gesetzt (die App nutzt nur Ultralight),
    /// sondern wie mit einem hellgelben Textmarker hervorgehoben.
    static func inline(_ s: String) -> AttributedString {
        let opts = AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace, failurePolicy: .returnPartiallyParsedIfPossible)
        var a = (try? AttributedString(markdown: s, options: opts)) ?? AttributedString(s)
        for run in a.runs {
            guard var intent = run.inlinePresentationIntent, intent.contains(.stronglyEmphasized) else { continue }
            intent.remove(.stronglyEmphasized)
            a[run.range].inlinePresentationIntent = intent.isEmpty ? nil : intent
            a[run.range].foregroundColor = Brand.ink
            a[run.range].backgroundColor = Brand.lightYellow
        }
        return a
    }
}

struct MarkdownView: View {
    @Environment(\.kit) private var kit
    var text: String
    var compact = false

    var body: some View {
        let blocks = MarkdownParser.parse(text)
        VStack(alignment: .leading, spacing: compact ? 6 : 10) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
                blockView(block)
            }
        }
        .textSelection(.enabled)
    }

    @ViewBuilder
    private func blockView(_ block: MDBlock) -> some View {
        switch block {
        case .heading(let level, let t):
            Text(MarkdownParser.inline(t))
                .font(level == 1 ? .title2.weight(.ultraLight) : level == 2 ? .title3.weight(.ultraLight) : .headline)
                .fontDesign(kit.titleDesign)
                .padding(.top, compact ? 0 : 4)
        case .paragraph(let t):
            Text(MarkdownParser.inline(t)).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
        case .bullet(let items):
            VStack(alignment: .leading, spacing: 5) {
                ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        if let checked = item.checked {
                            Image(systemName: checked ? "checkmark.square" : "square").foregroundStyle(checked ? Brand.ink : Brand.ink3)
                        } else {
                            Circle().fill(item.level == 0 ? Brand.ink : Brand.ink3).frame(width: 4.5, height: 4.5).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
                        }
                        Text(MarkdownParser.inline(item.text)).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.leading, CGFloat(item.level) * 16)
                }
            }
        case .numbered(let items):
            VStack(alignment: .leading, spacing: 5) {
                ForEach(Array(items.enumerated()), id: \.offset) { idx, item in
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("\(item.number ?? idx + 1)")
                            .font(.caption.weight(.regular).monospacedDigit())
                            .foregroundStyle(Brand.ink)
                            .frame(minWidth: 20, minHeight: 20)
                            .background(Brand.lightYellow, in: Circle())
                        Text(MarkdownParser.inline(item.text)).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.leading, CGFloat(item.level) * 16)
                }
            }
        case .quote(let t):
            HStack(spacing: 10) {
                RoundedRectangle(cornerRadius: 2).fill(Brand.lilac).frame(width: 3)
                Text(MarkdownParser.inline(t)).italic().foregroundStyle(kit.secondaryText)
            }
            .fixedSize(horizontal: false, vertical: true)
        case .code(let lang, let code):
            CodeBlockView(lang: lang, code: code)
        case .table(let rows):
            TableBlockView(rows: rows)
        case .rule:
            Divider().padding(.vertical, 4)
        }
    }
}

struct CodeBlockView: View {
    @Environment(\.kit) private var kit
    var lang: String
    var code: String
    @State private var copied = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(lang.isEmpty ? "Code" : lang).font(.caption.weight(.ultraLight)).foregroundStyle(.secondary)
                Spacer()
                Button {
                    UIPasteboard.general.string = code
                    copied = true
                    Task { try? await Task.sleep(for: .seconds(1.5)); copied = false }
                } label: {
                    Label(copied ? "Kopiert" : "Kopieren", systemImage: copied ? "checkmark" : "doc.on.doc")
                        .font(.caption.weight(.ultraLight))
                        .contentTransition(.symbolEffect(.replace))
                }
                .buttonStyle(.borderless)
                ShareLink(item: code) { Image(systemName: "square.and.arrow.up").font(.caption.weight(.light)) }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            Divider().opacity(0.5)
            ScrollView(.horizontal, showsIndicators: false) {
                Text(code)
                    .font(.system(.callout, design: .monospaced))
                    .padding(12)
                    .textSelection(.enabled)
            }
        }
        .background(Color.black.opacity(0.035), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Brand.line, lineWidth: 0.75))
        .sensoryFeedback(.success, trigger: copied) { _, new in new }
    }
}

struct TableBlockView: View {
    @Environment(\.kit) private var kit
    var rows: [[String]]

    var body: some View {
        let cols = rows.map(\.count).max() ?? 0
        ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
                ForEach(Array(rows.enumerated()), id: \.offset) { r, row in
                    GridRow {
                        ForEach(0..<cols, id: \.self) { c in
                            Text(MarkdownParser.inline(c < row.count ? row[c] : ""))
                                .font(r == 0 ? .subheadline.weight(.ultraLight) : .subheadline)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .frame(minWidth: 70, maxWidth: .infinity, alignment: .leading)
                                .background(r == 0 ? Brand.lightYellow.opacity(0.7) : (r.isMultiple(of: 2) ? Color.black.opacity(0.025) : .clear))
                        }
                    }
                    if r < rows.count - 1 { Divider().gridCellUnsizedAxes(.horizontal) }
                }
            }
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Brand.line))
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
    }
}
