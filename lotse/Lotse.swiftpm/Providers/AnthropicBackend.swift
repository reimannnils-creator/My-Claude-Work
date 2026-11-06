// AnthropicBackend.swift – Claude über die Messages-API (Streaming, Werkzeuge, Bilder, PDFs, Denken).

import Foundation

struct AnthropicBackend: ChatBackend {
    let baseURL: String
    let apiKey: String?

    func headers() throws -> [String: String] {
        guard let k = apiKey, !k.isEmpty else { throw ProviderError.missingKey("Anthropic") }
        return ["x-api-key": k, "anthropic-version": "2023-06-01", "Accept": "text/event-stream"]
    }

    /// Ältere Claude-Modelle (bis 4.5) denken mit festem Budget; ab 4.6 bzw. Claude 5
    /// gibt es nur noch „adaptives“ Denken mit `output_config.effort`.
    static func usesBudgetThinking(_ id: String) -> Bool {
        let m = id.lowercased()
        guard m.contains("claude") else { return true }   // fremde Modelle hinter Anthropic-kompatiblen Endpunkten
        if m.contains("claude-3") { return true }
        let legacy = ["opus-4-0", "sonnet-4-0", "opus-4-1", "opus-4-5", "sonnet-4-5", "haiku-4-5", "opus-4-2025", "sonnet-4-2025", "claude-opus-4@", "claude-sonnet-4@"]
        return legacy.contains { m.contains($0) }
    }

    /// Alle Anfrage-Varianten, von der besten zur kompatibelsten. Lehnt die API eine
    /// Variante ab (400), wird automatisch die nächste gesendet.
    func buildBodies(_ r: ChatRequest) -> [JSONValue] {
        guard case .object(let base) = buildBody(r) else { return [buildBody(r)] }
        guard r.reasoning != .off else { return [.object(base)] }
        let effort: String = { switch r.reasoning { case .low: return "low"; case .medium: return "medium"; default: return "high" } }()
        let budget: Int = { switch r.reasoning { case .low: return 2048; case .medium: return 6000; default: return 16000 } }()
        let roomy = Double(max(r.maxTokens, r.reasoning == .high ? 32000 : 16000))
        func adaptive(display: Bool) -> JSONValue {
            var b = base
            var t: [String: JSONValue] = ["type": "adaptive"]
            if display { t["display"] = "summarized" }
            b["thinking"] = .object(t)
            b["output_config"] = ["effort": .string(effort)]
            b["max_tokens"] = .number(roomy)
            return .object(b)
        }
        func fixed() -> JSONValue {
            var b = base
            b["thinking"] = ["type": "enabled", "budget_tokens": .number(Double(budget))]
            b["max_tokens"] = .number(Double(max(r.maxTokens, budget + 2048)))
            return .object(b)
        }
        let plain = JSONValue.object(base)
        if AnthropicBackend.usesBudgetThinking(r.model) {
            return [fixed(), adaptive(display: false), plain]
        }
        return [adaptive(display: true), adaptive(display: false), fixed(), plain]
    }

    func buildBody(_ r: ChatRequest) -> JSONValue {
        // Nachrichten zusammenführen, damit sich Rollen abwechseln
        var msgs: [(role: String, content: [JSONValue])] = []
        func append(_ role: String, _ blocks: [JSONValue]) {
            guard !blocks.isEmpty else { return }
            if let last = msgs.last, last.role == role {
                msgs[msgs.count - 1].content += blocks
            } else {
                msgs.append((role, blocks))
            }
        }
        for m in r.messages {
            switch m.role {
            case .user:
                var blocks: [JSONValue] = []
                for d in m.documents {
                    blocks.append(["type": "document", "source": ["type": "base64", "media_type": .string(d.mime), "data": .string(d.data.base64)], "title": .string(d.name)])
                }
                for img in m.images {
                    blocks.append(["type": "image", "source": ["type": "base64", "media_type": .string(img.mime), "data": .string(img.data.base64)]])
                }
                if !m.text.isEmpty || blocks.isEmpty { blocks.append(["type": "text", "text": .string(m.text.isEmpty ? " " : m.text)]) }
                append("user", blocks)
            case .assistant:
                var blocks: [JSONValue] = []
                for t in m.thinking {
                    blocks.append(["type": "thinking", "thinking": .string(t.text), "signature": .string(t.signature)])
                }
                if !m.text.isEmpty { blocks.append(["type": "text", "text": .string(m.text)]) }
                for tc in m.toolCalls {
                    let input = JSONValue.parse(tc.arguments) ?? [:]
                    blocks.append(["type": "tool_use", "id": .string(tc.id), "name": .string(tc.name), "input": input.object == nil ? [:] : input])
                }
                if blocks.isEmpty { blocks.append(["type": "text", "text": "…"]) }
                append("assistant", blocks)
            case .tool:
                append("user", [["type": "tool_result", "tool_use_id": .string(m.toolCallID ?? ""), "content": .string(m.text)]])
            }
        }
        var body: [String: JSONValue] = [
            "model": .string(r.model),
            "max_tokens": .number(Double(r.maxTokens)),
            "stream": true,
            "messages": .array(msgs.map { ["role": .string($0.role), "content": .array($0.content)] })
        ]
        if !r.system.isEmpty { body["system"] = .string(r.system) }
        if r.reasoning == .off, let t = r.temperature {
            body["temperature"] = .number(min(max(t, 0), 1))
        }
        if !r.tools.isEmpty {
            body["tools"] = .array(r.tools.map { ["name": .string($0.name), "description": .string($0.description), "input_schema": $0.parameters] })
        }
        return .object(body)
    }

    func stream(_ r: ChatRequest) -> AsyncThrowingStream<StreamEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    let url = baseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + "/messages"
                    let h = try headers()
                    let reqs = try buildBodies(r).map { try HTTP.request(url, headers: h, body: $0) }
                    struct Block { var type: String; var id = ""; var name = ""; var json = ""; var thinking = ""; var signature = "" }
                    var blocks: [Int: Block] = [:]
                    var stop: String?
                    for try await line in HTTP.sse(variants: reqs) {
                        guard let j = JSONValue.parse(line), let type = j["type"]?.string else { continue }
                        switch type {
                        case "message_start":
                            if let u = j["message"]?["usage"] { continuation.yield(.usage(input: u["input_tokens"]?.int, output: nil)) }
                        case "content_block_start":
                            let idx = j["index"]?.int ?? 0
                            let cb = j["content_block"] ?? .null
                            var b = Block(type: cb["type"]?.string ?? "text")
                            b.id = cb["id"]?.string ?? ""
                            b.name = cb["name"]?.string ?? ""
                            blocks[idx] = b
                        case "content_block_delta":
                            let idx = j["index"]?.int ?? 0
                            let d = j["delta"] ?? .null
                            switch d["type"]?.string ?? "" {
                            case "text_delta":
                                if let t = d["text"]?.string { continuation.yield(.text(t)) }
                            case "input_json_delta":
                                blocks[idx]?.json += d["partial_json"]?.string ?? ""
                            case "thinking_delta":
                                let t = d["thinking"]?.string ?? ""
                                blocks[idx]?.thinking += t
                                continuation.yield(.reasoning(t))
                            case "signature_delta":
                                blocks[idx]?.signature += d["signature"]?.string ?? ""
                            default: break
                            }
                        case "content_block_stop":
                            let idx = j["index"]?.int ?? 0
                            if let b = blocks[idx] {
                                if b.type == "tool_use" {
                                    continuation.yield(.toolCall(ProviderToolCall(id: b.id, name: b.name, arguments: b.json.isEmpty ? "{}" : b.json)))
                                } else if b.type == "thinking", !b.signature.isEmpty {
                                    continuation.yield(.thinkingBlock(ThinkingBlock(text: b.thinking, signature: b.signature)))
                                }
                            }
                        case "message_delta":
                            if let s = j["delta"]?["stop_reason"]?.string { stop = s }
                            if let u = j["usage"] { continuation.yield(.usage(input: nil, output: u["output_tokens"]?.int)) }
                        case "error":
                            throw ProviderError.http(0, j["error"]?["message"]?.string ?? "Unbekannter Fehler")
                        default:
                            break
                        }
                    }
                    continuation.yield(.finished(reason: stop))
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    func listModels() async throws -> [String] {
        var h = try headers()
        h["Accept"] = "application/json"
        let req = try HTTP.request(baseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + "/models?limit=100", method: "GET", headers: h, body: nil)
        let j = try await HTTP.json(req)
        return (j["data"]?.array ?? []).compactMap { $0["id"]?.string }
    }
}
