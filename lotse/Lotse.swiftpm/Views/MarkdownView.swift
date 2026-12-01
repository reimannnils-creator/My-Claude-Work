// MarkdownView.swift – Darstellung der Antworten: Absätze, Überschriften, Listen, Code mit
// Kopieren-Knopf und Syntaxfarben, Tabellen, Zitate, Formeln.

import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// Zwischenspeicher für geparste Blöcke abgeschlossener Nachrichten.
@MainActor
final class MarkdownCache {
    static let shared = MarkdownCache()
    private var cache: [Int: [MDBlock]] = [:]
    func blocks(_ text: String) -> [MDBlock] {
        let key = text.hashValue
        if let b = cache[key] { return b }
        let b = Markdown.parse(text)
        if cache.count > 300 { cache.removeAll() }
        cache[key] = b
        return b
    }
}

enum InlineMD {
    static func attributed(_ s: String) -> AttributedString {
        var opts = AttributedString.MarkdownParsingOptions()
        opts.interpretedSyntax = .inlineOnlyPreservingWhitespace
        opts.failurePolicy = .returnPartiallyParsedIfPossible
        var a = (try? AttributedString(markdown: s, options: opts)) ?? AttributedString(s)
        // Inline-Code hervorheben
        for run in a.runs {
            if let intent = run.inlinePresentationIntent, intent.contains(.code) {
                a[run.range].font = .system(.body, design: .monospaced)
                a[run.range].backgroundColor = Theme.codeBackground
                a[run.range].foregroundColor = Theme.accentPressed
            }
            if run.link != nil {
                a[run.range].foregroundColor = Theme.accent
            }
        }
        return a
    }
}

struct MarkdownView: View {
    var text: String
    var streaming = false

    var body: some View {
        let blocks = streaming ? Markdown.parse(text) : MarkdownCache.shared.blocks(text)
        VStack(alignment: .leading, spacing: 12) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { i, b in
                MDBlockView(block: b, growing: streaming && i == blocks.count - 1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Blendet beim Streamen neu ankommende Zeichen weich ein, statt sie hart erscheinen zu lassen.
/// `revealed` zählt die sichtbaren Glyphen; die letzten `window` Glyphen laufen in der Deckkraft hoch.
struct StreamRevealRenderer: TextRenderer, Animatable {
    var revealed: Double
    var window: Double = 14
    var animatableData: Double {
        get { revealed }
        set { revealed = newValue }
    }
    func draw(layout: Text.Layout, in ctx: inout GraphicsContext) {
        var index = 0.0
        for line in layout {
            for run in line {
                for slice in run {
                    let o = min(1, max(0, (revealed - index) / window))
                    if o >= 0.999 {
                        ctx.draw(slice)
                    } else if o > 0.001 {
                        var c = ctx
                        c.opacity = o
                        c.draw(slice)
                    }
                    index += 1
                }
            }
        }
    }
}

/// Text eines wachsenden Blocks: neue Zeichen werden eingeblendet (nur während des Streamens).
struct RevealingText: View {
    var text: AttributedString
    var growing: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        let count = Double(text.characters.count)
        if growing && !reduceMotion {
            Text(text)
                .textRenderer(StreamRevealRenderer(revealed: count + 14))
                .animation(.linear(duration: 0.32), value: count)
        } else {
            Text(text)
        }
    }
}

struct MDBlockView: View {
    var block: MDBlock
    var growing = false

    var body: some View {
        switch block {
        case .heading(let level, let text):
            RevealingText(text: InlineMD.attributed(text), growing: growing)
                .font(level <= 1 ? .title2.weight(.bold) : level == 2 ? .title3.weight(.semibold) : .headline)
                .foregroundStyle(Theme.ink)
                .padding(.top, level <= 2 ? 6 : 2)
                .fixedSize(horizontal: false, vertical: true)
                .textSelection(.enabled)
        case .paragraph(let text):
            RevealingText(text: InlineMD.attributed(text), growing: growing)
                .font(Typo.body)
                .lineSpacing(4)
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
                .textSelection(.enabled)
        case .code(let lang, let code, _):
            CodeBlockView(language: lang, code: code)
        case .list(let ordered, let start, let items):
            VStack(alignment: .leading, spacing: 7) {
                ForEach(Array(items.enumerated()), id: \.offset) { idx, item in
                    HStack(alignment: .firstTextBaseline, spacing: 9) {
                        Group {
                            if let checked = item.checked {
                                Image(systemName: checked ? "checkmark.square.fill" : "square")
                                    .foregroundStyle(checked ? Theme.accent : Theme.inkTertiary)
                            } else if ordered {
                                Text("\(start + idx).").monospacedDigit().foregroundStyle(Theme.inkSecondary)
                            } else {
                                Circle().fill(Theme.inkSecondary).frame(width: 5, height: 5).offset(y: -3)
                            }
                        }
                        .font(Typo.body)
                        .frame(minWidth: ordered ? 22 : 12, alignment: .trailing)
                        VStack(alignment: .leading, spacing: 6) {
                            RevealingText(text: InlineMD.attributed(item.text), growing: growing && idx == items.count - 1 && item.children.isEmpty)
                                .font(Typo.body)
                                .lineSpacing(3)
                                .foregroundStyle(Theme.ink)
                                .fixedSize(horizontal: false, vertical: true)
                                .textSelection(.enabled)
                            if !item.children.isEmpty {
                                VStack(alignment: .leading, spacing: 6) {
                                    ForEach(Array(item.children.enumerated()), id: \.offset) { _, c in MDBlockView(block: c) }
                                }
                            }
                        }
                    }
                }
            }
        case .quote(let inner):
            HStack(alignment: .top, spacing: 12) {
                RoundedRectangle(cornerRadius: 2).fill(Theme.accentLine).frame(width: 3)
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(Array(inner.enumerated()), id: \.offset) { _, b in MDBlockView(block: b) }
                }
                .foregroundStyle(Theme.inkSecondary)
            }
            .fixedSize(horizontal: false, vertical: true)
        case .table(let header, let align, let rows):
            TableBlockView(header: header, align: align, rows: rows)
        case .rule:
            Rectangle().fill(Theme.hairline).frame(height: 1).padding(.vertical, 4)
        case .math(let m):
            ScrollView(.horizontal, showsIndicators: false) {
                Text(m)
                    .font(.system(.body, design: .serif).italic())
                    .foregroundStyle(Theme.ink)
                    .padding(.vertical, 10)
                    .padding(.horizontal, 14)
            }
            .background(Theme.accentFaint, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
            .textSelection(.enabled)
        }
    }
}

struct CodeBlockView: View {
    var language: String
    var code: String
    @State private var copied = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(language.isEmpty ? "Code" : language)
                    .font(Typo.captionStrong)
                    .foregroundStyle(Theme.inkSecondary)
                Spacer()
                Button {
                    #if canImport(UIKit)
                    UIPasteboard.general.string = code
                    #endif
                    withAnimation(Theme.quick) { copied = true }
                    Task { try? await Task.sleep(nanoseconds: 1_600_000_000); withAnimation(Theme.quick) { copied = false } }
                } label: {
                    Label(copied ? "Kopiert" : "Kopieren", systemImage: copied ? "checkmark" : "doc.on.doc")
                        .font(Typo.captionStrong)
                        .contentTransition(.symbolEffect(.replace))
                }
                .buttonStyle(.plain)
                .foregroundStyle(copied ? Theme.success : Theme.accent)
                .accessibilityLabel("Code kopieren")
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 9)
            Rectangle().fill(Theme.hairline).frame(height: 0.75)
            ScrollView(.horizontal, showsIndicators: false) {
                Text(SyntaxHighlighter.highlight(code, language: language))
                    .font(Typo.mono)
                    .lineSpacing(3)
                    .padding(14)
                    .textSelection(.enabled)
            }
        }
        .background(Theme.codeBackground, in: RoundedRectangle(cornerRadius: Theme.radiusS + 2, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusS + 2, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
    }
}

struct TableBlockView: View {
    var header: [String]
    var align: [MDAlign]
    var rows: [[String]]

    private func alignment(_ i: Int) -> Alignment {
        switch i < align.count ? align[i] : .leading {
        case .leading: return .leading
        case .center: return .center
        case .trailing: return .trailing
        }
    }

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
                GridRow {
                    ForEach(Array(header.enumerated()), id: \.offset) { i, h in
                        Text(InlineMD.attributed(h))
                            .font(Typo.callout.weight(.semibold))
                            .foregroundStyle(Theme.ink)
                            .frame(minWidth: 70, maxWidth: 280, alignment: alignment(i))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 9)
                    }
                }
                .background(Theme.accentFaint)
                ForEach(Array(rows.enumerated()), id: \.offset) { r, row in
                    Divider().gridCellUnsizedAxes(.horizontal)
                    GridRow {
                        ForEach(Array(row.enumerated()), id: \.offset) { i, cell in
                            Text(InlineMD.attributed(cell))
                                .font(Typo.callout)
                                .foregroundStyle(Theme.ink)
                                .frame(minWidth: 70, maxWidth: 280, alignment: alignment(i))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .background(r % 2 == 1 ? Theme.canvas.opacity(0.6) : Color.clear)
                }
            }
            .textSelection(.enabled)
            .background(Theme.surface)
            .clipShape(RoundedRectangle(cornerRadius: Theme.radiusS + 2, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.radiusS + 2, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
            .padding(1)
        }
        .scrollClipDisabled()
    }
}

/// Leichte Syntaxfärbung per regulären Ausdrücken (Schlüsselwörter, Texte, Kommentare, Zahlen).
enum SyntaxHighlighter {
    // ruhige Farben ohne Lila: Navy, Rostbraun, Petrol, Grau
    static var keywordColor: Color { Theme.palette.isDark ? Color(hex: 0x9DB8E8) : Color(hex: 0x1F3A6B) }
    static var stringColor: Color { Theme.palette.isDark ? Color(hex: 0xE3A372) : Color(hex: 0x9A4A12) }
    static var commentColor: Color { Theme.palette.isDark ? Color(hex: 0x8E95A1) : Color(hex: 0x6B7180) }
    static var numberColor: Color { Theme.palette.isDark ? Color(hex: 0x7CC7CF) : Color(hex: 0x0F6A73) }
    static var typeColor: Color { Theme.palette.isDark ? Color(hex: 0x8CCBA8) : Color(hex: 0x2D6A4F) }

    static let keywords: Set<String> = [
        "func", "let", "var", "if", "else", "guard", "return", "for", "while", "in", "switch", "case", "default", "struct", "class", "enum", "protocol", "extension", "import", "init", "self", "Self", "true", "false", "nil", "try", "catch", "throw", "throws", "async", "await", "public", "private", "static", "some", "any", "where", "do", "break", "continue",
        "def", "lambda", "None", "True", "False", "and", "or", "not", "is", "pass", "from", "as", "with", "yield", "elif", "except", "finally", "raise", "global",
        "function", "const", "new", "this", "typeof", "instanceof", "null", "undefined", "export", "interface", "type", "implements", "package", "void", "int", "float", "double", "bool", "string", "char", "long", "public", "fn", "mut", "impl", "pub", "use", "match", "SELECT", "FROM", "WHERE", "INSERT", "UPDATE", "DELETE", "JOIN", "ORDER", "BY", "GROUP"
    ]

    static func highlight(_ code: String, language: String) -> AttributedString {
        var out = AttributedString(code)
        out.foregroundColor = Theme.ink
        guard code.count < 40_000 else { return out }
        let ns = code as NSString
        func paint(_ pattern: String, _ color: Color, options: NSRegularExpression.Options = []) {
            guard let re = try? NSRegularExpression(pattern: pattern, options: options) else { return }
            for m in re.matches(in: code, range: NSRange(location: 0, length: ns.length)) {
                guard let r = Range(m.range, in: code),
                      let lower = AttributedString.Index(r.lowerBound, within: out),
                      let upper = AttributedString.Index(r.upperBound, within: out) else { continue }
                out[lower..<upper].foregroundColor = color
            }
        }
        paint("\\b\\d+(\\.\\d+)?\\b", numberColor)
        paint("\\b[A-Z][A-Za-z0-9_]+\\b", typeColor)
        if let re = try? NSRegularExpression(pattern: "\\b[A-Za-z_]+\\b") {
            for m in re.matches(in: code, range: NSRange(location: 0, length: ns.length)) {
                let w = ns.substring(with: m.range)
                guard keywords.contains(w), let r = Range(m.range, in: code),
                      let lower = AttributedString.Index(r.lowerBound, within: out),
                      let upper = AttributedString.Index(r.upperBound, within: out) else { continue }
                out[lower..<upper].foregroundColor = keywordColor
            }
        }
        paint("\"(\\\\.|[^\"\\\\])*\"|'(\\\\.|[^'\\\\\\n])*'", stringColor)
        let lang = language.lowercased()
        if ["python", "py", "bash", "sh", "shell", "ruby", "yaml", "yml", "toml", "r"].contains(lang) {
            paint("#[^\\n]*", commentColor)
        } else {
            paint("//[^\\n]*", commentColor)
            paint("/\\*[\\s\\S]*?\\*/", commentColor)
        }
        return out
    }
}
