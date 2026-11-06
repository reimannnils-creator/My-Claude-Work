// TagStreamParser.swift – zerlegt gestreamten Text lokaler Modelle in
// Antworttext, Gedanken (<think>) und Werkzeugaufrufe (<tool_call>).

import Foundation

struct TagStreamParser {
    enum Output: Equatable {
        case text(String)
        case reasoning(String)
        case toolCall(name: String, arguments: String)
    }

    private enum Mode { case text, think, tool }
    private var mode: Mode = .text
    private var buffer = ""
    private var toolBuffer = ""
    private static let tags = ["<think>", "</think>", "<tool_call>", "</tool_call>"]

    init(startInThinking: Bool = false) {
        if startInThinking { mode = .think }
    }

    mutating func feed(_ chunk: String) -> [Output] {
        buffer += chunk
        var out: [Output] = []
        while true {
            // nächstes Tag suchen
            var found: (Range<String.Index>, String)?
            for t in TagStreamParser.tags {
                if let r = buffer.range(of: t), found == nil || r.lowerBound < found!.0.lowerBound { found = (r, t) }
            }
            if let hit = found {
                let (r, tag) = hit
                let before = String(buffer[..<r.lowerBound])
                emit(before, into: &out)
                buffer = String(buffer[r.upperBound...])
                switch tag {
                case "<think>": mode = .think
                case "</think>": mode = .text; buffer = String(buffer.drop(while: { $0 == "\n" }))
                case "<tool_call>": mode = .tool; toolBuffer = ""
                case "</tool_call>":
                    if let call = TagStreamParser.parseCall(toolBuffer) { out.append(call) }
                    toolBuffer = ""
                    mode = .text
                default: break
                }
                continue
            }
            // Ende des Puffers zurückhalten, falls es ein Tag-Anfang sein könnte
            var keep = 0
            for t in TagStreamParser.tags {
                var len = min(t.count - 1, buffer.count)
                while len > 0 {
                    if buffer.hasSuffix(String(t.prefix(len))) { keep = max(keep, len); break }
                    len -= 1
                }
            }
            let cut = buffer.index(buffer.endIndex, offsetBy: -keep)
            emit(String(buffer[..<cut]), into: &out)
            buffer = String(buffer[cut...])
            return out
        }
    }

    mutating func finish() -> [Output] {
        var out: [Output] = []
        emit(buffer, into: &out)
        buffer = ""
        if mode == .tool, let call = TagStreamParser.parseCall(toolBuffer) { out.append(call) }
        toolBuffer = ""
        return out
    }

    private mutating func emit(_ s: String, into out: inout [Output]) {
        guard !s.isEmpty else { return }
        switch mode {
        case .text: out.append(.text(s))
        case .think: out.append(.reasoning(s))
        case .tool: toolBuffer += s
        }
    }

    /// Akzeptiert {"name": "...", "arguments": {...}} (auch "parameters").
    static func parseCall(_ raw: String) -> Output? {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("```") {
            s = s.replacingOccurrences(of: "```json", with: "").replacingOccurrences(of: "```", with: "")
            s = s.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        guard let start = s.firstIndex(of: "{"), let end = s.lastIndex(of: "}") else { return nil }
        let json = String(s[start...end])
        guard let v = JSONValue.parse(json), let name = v["name"]?.string else { return nil }
        let args = v["arguments"] ?? v["parameters"] ?? [:]
        if let str = args.string, let inner = JSONValue.parse(str) { return .toolCall(name: name, arguments: inner.jsonString) }
        return .toolCall(name: name, arguments: args.jsonString)
    }
}
