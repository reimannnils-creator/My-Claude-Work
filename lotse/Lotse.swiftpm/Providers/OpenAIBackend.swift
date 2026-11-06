// OpenAIBackend.swift – Chat Completions (OpenAI und alle kompatiblen Anbieter:
// xAI, Mistral, OpenRouter, Groq, DeepSeek, Ollama, LM Studio, eigene Server).

import Foundation

struct OpenAIBackend: ChatBackend {
    let kind: ProviderKind
    let baseURL: String
    let apiKey: String?

    private var isOpenAI: Bool { kind == .openai }

    static func isReasoningModel(_ id: String) -> Bool {
        let m = id.lowercased()
        return m.hasPrefix("o1") || m.hasPrefix("o3") || m.hasPrefix("o4") || m.hasPrefix("gpt-5") || m.contains("/o3") || m.contains("/o4") || m.contains("gpt-5")
    }

    func headers() throws -> [String: String] {
        var h: [String: String] = ["Accept": "text/event-stream"]
        if let k = apiKey, !k.isEmpty { h["Authorization"] = "Bearer \(k)" }
        else if kind.needsKey { throw ProviderError.missingKey(kind.displayName) }
        if kind == .openrouter {
            h["HTTP-Referer"] = "https://lotse.app"
            h["X-Title"] = "Lotse"
        }
        return h
    }

    func buildBody(_ r: ChatRequest) -> JSONValue {
        var msgs: [JSONValue] = []
        if !r.system.isEmpty {
            // OpenAI-Reasoning-Modelle akzeptieren "developer", alle anderen "system"
            msgs.append(["role": "system", "content": .string(r.system)])
        }
        for m in r.messages {
            switch m.role {
            case .user:
                if m.images.isEmpty {
                    msgs.append(["role": "user", "content": .string(m.text)])
                } else {
                    var parts: [JSONValue] = []
                    if !m.text.isEmpty { parts.append(["type": "text", "text": .string(m.text)]) }
                    for img in m.images {
                        parts.append(["type": "image_url", "image_url": ["url": .string("data:\(img.mime);base64,\(img.data.base64)")]])
                    }
                    msgs.append(["role": "user", "content": .array(parts)])
                }
            case .assistant:
                var o: [String: JSONValue] = ["role": "assistant"]
                o["content"] = m.text.isEmpty && !m.toolCalls.isEmpty ? .null : .string(m.text)
                if !m.toolCalls.isEmpty {
                    o["tool_calls"] = .array(m.toolCalls.map { tc in
                        ["id": .string(tc.id), "type": "function",
                         "function": ["name": .string(tc.name), "arguments": .string(tc.arguments.isEmpty ? "{}" : tc.arguments)]]
                    })
                }
                msgs.append(.object(o))
            case .tool:
                msgs.append(["role": "tool", "tool_call_id": .string(m.toolCallID ?? "call"), "content": .string(m.text)])
            }
        }
        var body: [String: JSONValue] = [
            "model": .string(r.model),
            "messages": .array(msgs),
            "stream": true
        ]
        let reasoningModel = OpenAIBackend.isReasoningModel(r.model)
        if [.openai, .openrouter, .xai, .groq, .deepseek].contains(kind) {
            body["stream_options"] = ["include_usage": true]
        }
        if isOpenAI {
            body["max_completion_tokens"] = .number(Double(r.maxTokens))
        } else {
            body["max_tokens"] = .number(Double(r.maxTokens))
        }
        if let t = r.temperature, !(isOpenAI && reasoningModel) {
            body["temperature"] = .number(t)
        }
        if r.reasoning != .off {
            if isOpenAI && reasoningModel {
                body["reasoning_effort"] = .string(r.reasoning.rawValue)
            } else if kind == .openrouter {
                body["reasoning"] = ["effort": .string(r.reasoning.rawValue)]
            }
        }
        if !r.tools.isEmpty {
            body["tools"] = .array(r.tools.map { t in
                ["type": "function", "function": ["name": .string(t.name), "description": .string(t.description), "parameters": t.parameters]]
            })
            body["tool_choice"] = "auto"
        }
        return .object(body)
    }

    func stream(_ r: ChatRequest) -> AsyncThrowingStream<StreamEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    let req = try HTTP.request(baseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + "/chat/completions",
                                               headers: try headers(), body: buildBody(r))
                    var calls: [Int: ProviderToolCall] = [:]
                    var finish: String?
                    var inThink = false
                    for try await line in HTTP.sse(req) {
                        guard let j = JSONValue.parse(line) else { continue }
                        if let err = j["error"] {
                            throw ProviderError.http(0, err["message"]?.string ?? err.jsonString)
                        }
                        if let u = j["usage"], u != .null {
                            continuation.yield(.usage(input: u["prompt_tokens"]?.int, output: u["completion_tokens"]?.int))
                        }
                        guard let choice = j["choices"]?[0] else { continue }
                        let delta = choice["delta"] ?? choice["message"] ?? .null
                        if let rc = delta["reasoning_content"]?.string ?? delta["reasoning"]?.string, !rc.isEmpty {
                            continuation.yield(.reasoning(rc))
                        }
                        if var c = delta["content"]?.string, !c.isEmpty {
                            // <think>…</think> von lokalen Servern (Ollama/LM Studio) in Gedanken umleiten
                            while !c.isEmpty {
                                if inThink {
                                    if let r = c.range(of: "</think>") {
                                        continuation.yield(.reasoning(String(c[..<r.lowerBound])))
                                        c = String(c[r.upperBound...])
                                        inThink = false
                                    } else { continuation.yield(.reasoning(c)); c = "" }
                                } else if let r = c.range(of: "<think>") {
                                    let before = String(c[..<r.lowerBound])
                                    if !before.isEmpty { continuation.yield(.text(before)) }
                                    c = String(c[r.upperBound...])
                                    inThink = true
                                } else { continuation.yield(.text(c)); c = "" }
                            }
                        }
                        if let tcs = delta["tool_calls"]?.array {
                            for tc in tcs {
                                let idx = tc["index"]?.int ?? 0
                                var cur = calls[idx] ?? ProviderToolCall(id: "", name: "", arguments: "")
                                if let id = tc["id"]?.string, !id.isEmpty { cur.id = id }
                                if let n = tc["function"]?["name"]?.string { cur.name += n }
                                if let a = tc["function"]?["arguments"]?.string { cur.arguments += a }
                                calls[idx] = cur
                            }
                        }
                        if let f = choice["finish_reason"]?.string { finish = f }
                    }
                    for idx in calls.keys.sorted() {
                        var c = calls[idx]!
                        if c.id.isEmpty { c.id = "call_\(UUID().uuidString.prefix(8))" }
                        if !c.name.isEmpty { continuation.yield(.toolCall(c)) }
                    }
                    continuation.yield(.finished(reason: finish))
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    /// Modellliste abrufen (GET /models).
    func listModels() async throws -> [String] {
        var h = try headers()
        h["Accept"] = "application/json"
        let req = try HTTP.request(baseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + "/models", method: "GET", headers: h, body: nil)
        let j = try await HTTP.json(req)
        let items = j["data"]?.array ?? j["models"]?.array ?? []
        return items.compactMap { $0["id"]?.string ?? $0["name"]?.string }.sorted()
    }
}
