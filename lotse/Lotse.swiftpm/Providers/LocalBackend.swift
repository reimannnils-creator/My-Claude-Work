// LocalBackend.swift – Chat-Backend für heruntergeladene GGUF-Modelle (eigene Engine).

import Foundation

struct LocalBackend: ChatBackend {
    let entry: LocalModelEntry
    let contextLength: Int
    let useGPU: Bool
    let thinking: Bool
    let sampling: SamplingParams
    let toolsEnabled: Bool

    static func toolBlock(_ tools: [ToolSpec]) -> String {
        var lines: [String] = []
        for t in tools {
            let fn: JSONValue = ["type": "function", "function": ["name": .string(t.name), "description": .string(t.description), "parameters": t.parameters]]
            lines.append(fn.jsonString)
        }
        return Prompts.localToolInstructions.replacingOccurrences(of: "{{tools}}", with: lines.joined(separator: "\n"))
    }

    func stream(_ r: ChatRequest) -> AsyncThrowingStream<StreamEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    let path = AppPaths.models.appendingPathComponent(entry.filename).path
                    guard FileManager.default.fileExists(atPath: path) else {
                        throw ProviderError.unavailable("Die Modelldatei fehlt. Bitte unter Modelle erneut laden.")
                    }
                    if LocalLLM.shared.loadedPath != path { continuation.yield(.status("Lädt \(entry.displayName)")) }
                    // nie zwei große Modelle gleichzeitig im Speicher (1.4: llama.cpp als zweite Engine)
                    if LlamaEngine.shared.loadedPath != nil { await LlamaEngine.shared.unload() }
                    _ = try await LocalLLM.shared.load(path: path, contextLength: contextLength, preferGPU: useGPU)
                    continuation.yield(.status("Liest deine Nachricht"))
                    var system = r.system
                    let useTools = toolsEnabled && !r.tools.isEmpty
                    if useTools { system += "\n\n" + LocalBackend.toolBlock(r.tools) }
                    var turns: [ChatTurn] = []
                    for m in r.messages {
                        switch m.role {
                        case .user:
                            turns.append(ChatTurn(role: .user, content: m.text))
                        case .assistant:
                            var t = m.text
                            for tc in m.toolCalls {
                                let call: JSONValue = ["name": .string(tc.name), "arguments": JSONValue.parse(tc.arguments) ?? [:]]
                                t += (t.isEmpty ? "" : "\n") + "<tool_call>\n\(call.jsonString)\n</tool_call>"
                            }
                            turns.append(ChatTurn(role: .assistant, content: t))
                        case .tool:
                            turns.append(ChatTurn(role: .tool, content: m.text))
                        }
                    }
                    var params = sampling
                    params.maxTokens = r.maxTokens
                    if let t = r.temperature { params.temperature = t }
                    let parser = ParserBox()
                    // nil = Modellstandard (Qwen3 denkt), false = Denken abschalten
                    let thinkFlag: Bool? = (thinking || r.reasoning != .off) ? nil : false
                    let stats = try await LocalLLM.shared.generate(system: system, turns: turns,
                                                                   thinking: thinkFlag, params: params) { piece in
                        for o in parser.feed(piece) { LocalBackend.forward(o, continuation) }
                    }
                    for o in parser.finish() { LocalBackend.forward(o, continuation) }
                    continuation.yield(.usage(input: stats.promptTokens, output: stats.generatedTokens))
                    continuation.yield(.stats(tokensPerSecond: stats.tokensPerSecond))
                    continuation.yield(.finished(reason: stats.stoppedByLength ? "length" : "stop"))
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in
                LocalLLM.shared.requestStop()
                task.cancel()
            }
        }
    }

    private static func forward(_ o: TagStreamParser.Output, _ c: AsyncThrowingStream<StreamEvent, Error>.Continuation) {
        switch o {
        case .text(let t): c.yield(.text(t))
        case .reasoning(let t): c.yield(.reasoning(t))
        case .toolCall(let name, let args):
            c.yield(.toolCall(ProviderToolCall(id: "local_\(UUID().uuidString.prefix(8))", name: name, arguments: args)))
        }
    }
}

/// Thread-sicherer Behälter für den Parser (Callback kommt von der Engine-Queue).
final class ParserBox: @unchecked Sendable {
    private var parser = TagStreamParser()
    private let lock = NSLock()
    func feed(_ s: String) -> [TagStreamParser.Output] { lock.withLock { parser.feed(s) } }
    func finish() -> [TagStreamParser.Output] { lock.withLock { parser.finish() } }
}
