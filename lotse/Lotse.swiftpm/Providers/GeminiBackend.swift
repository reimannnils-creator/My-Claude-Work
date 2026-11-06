// GeminiBackend.swift – Google Gemini (generateContent, Streaming, Funktionsaufrufe, Bilder, PDFs).

import Foundation

struct GeminiBackend: ChatBackend {
    let baseURL: String
    let apiKey: String?

    func key() throws -> String {
        guard let k = apiKey, !k.isEmpty else { throw ProviderError.missingKey("Google Gemini") }
        return k
    }

    /// Gemini erwartet OpenAPI-Typen in Großbuchstaben und kennt nicht alle JSON-Schema-Felder.
    static func geminiSchema(_ v: JSONValue) -> JSONValue {
        guard case .object(let o) = v else { return v }
        var out: [String: JSONValue] = [:]
        for (k, val) in o {
            switch k {
            case "type":
                if let s = val.string { out["type"] = .string(s.uppercased()) }
            case "properties":
                if case .object(let props) = val {
                    var p: [String: JSONValue] = [:]
                    for (pk, pv) in props { p[pk] = geminiSchema(pv) }
                    out["properties"] = .object(p)
                }
            case "items":
                out["items"] = geminiSchema(val)
            case "description", "enum", "required", "nullable", "format":
                out[k] = val
            default:
                break
            }
        }
        return .object(out)
    }

    /// Gemini 3 und neuer steuern das Denken über `thinkingLevel`, Gemini 2.x über `thinkingBudget`.
    static func thinkingStyle(_ id: String) -> (thinks: Bool, levels: Bool) {
        let m = id.lowercased()
        guard m.contains("gemini") else { return (false, false) }
        if m.contains("gemini-1") || m.contains("gemini-2.0") { return (false, false) }
        if m.contains("gemini-2") { return (true, false) }
        return (true, true)
    }

    /// Anfrage-Varianten von „genau wie gewünscht“ bis „ohne Denk-Einstellungen“.
    func buildBodies(_ r: ChatRequest) -> [JSONValue] {
        guard case .object(var base) = buildBody(r), case .object(var gen)? = base["generationConfig"] else { return [buildBody(r)] }
        let style = GeminiBackend.thinkingStyle(r.model)
        guard style.thinks else { return [.object(base)] }
        // Denk-Token zählen bei Gemini zu maxOutputTokens – genug Luft lassen.
        let need = r.reasoning == .off ? 2048 : (r.reasoning == .high ? 32000 : 16000)
        gen["maxOutputTokens"] = .number(Double(max(r.maxTokens, need)))
        base["generationConfig"] = .object(gen)
        func with(_ cfg: JSONValue?) -> JSONValue {
            var g = gen
            if let cfg { g["thinkingConfig"] = cfg } else { g.removeValue(forKey: "thinkingConfig") }
            var b = base
            b["generationConfig"] = .object(g)
            return .object(b)
        }
        if style.levels {
            switch r.reasoning {
            case .off:
                return [with(["thinkingLevel": "minimal"]), with(["thinkingLevel": "low"]), with(nil)]
            case .low:
                return [with(["includeThoughts": true, "thinkingLevel": "low"]), with(["includeThoughts": true]), with(nil)]
            case .medium:
                return [with(["includeThoughts": true, "thinkingLevel": "medium"]), with(["includeThoughts": true, "thinkingLevel": "high"]), with(["includeThoughts": true]), with(nil)]
            case .high:
                return [with(["includeThoughts": true, "thinkingLevel": "high"]), with(["includeThoughts": true]), with(nil)]
            }
        }
        switch r.reasoning {
        case .off: return [with(["thinkingBudget": 0]), with(nil)]
        case .low: return [with(["includeThoughts": true, "thinkingBudget": 1024]), with(nil)]
        case .medium: return [with(["includeThoughts": true, "thinkingBudget": 4096]), with(nil)]
        case .high: return [with(["includeThoughts": true, "thinkingBudget": 12000]), with(["includeThoughts": true, "thinkingBudget": -1]), with(nil)]
        }
    }

    func buildBody(_ r: ChatRequest) -> JSONValue {
        var contents: [JSONValue] = []
        func append(_ role: String, _ parts: [JSONValue]) {
            guard !parts.isEmpty else { return }
            if case .object(var last)? = contents.last, last["role"]?.string == role, case .array(var lp)? = last["parts"] {
                lp += parts
                last["parts"] = .array(lp)
                contents[contents.count - 1] = .object(last)
            } else {
                contents.append(["role": .string(role), "parts": .array(parts)])
            }
        }
        for m in r.messages {
            switch m.role {
            case .user:
                var parts: [JSONValue] = []
                for d in m.documents { parts.append(["inline_data": ["mime_type": .string(d.mime), "data": .string(d.data.base64)]]) }
                for img in m.images { parts.append(["inline_data": ["mime_type": .string(img.mime), "data": .string(img.data.base64)]]) }
                if !m.text.isEmpty || parts.isEmpty { parts.append(["text": .string(m.text.isEmpty ? " " : m.text)]) }
                append("user", parts)
            case .assistant:
                var parts: [JSONValue] = []
                if !m.text.isEmpty { parts.append(["text": .string(m.text)]) }
                for tc in m.toolCalls {
                    var p: [String: JSONValue] = ["functionCall": ["name": .string(tc.name), "args": JSONValue.parse(tc.arguments) ?? [:]]]
                    if let s = tc.signature { p["thoughtSignature"] = .string(s) }
                    parts.append(.object(p))
                }
                if parts.isEmpty { parts.append(["text": "…"]) }
                append("model", parts)
            case .tool:
                let resp: JSONValue = JSONValue.parse(m.text).flatMap { $0.object != nil ? $0 : nil } ?? ["result": .string(m.text)]
                append("user", [["functionResponse": ["name": .string(m.toolName ?? "tool"), "response": resp]]])
            }
        }
        var gen: [String: JSONValue] = ["maxOutputTokens": .number(Double(r.maxTokens))]
        if let t = r.temperature { gen["temperature"] = .number(t) }
        var body: [String: JSONValue] = ["contents": .array(contents), "generationConfig": .object(gen)]
        if !r.system.isEmpty { body["systemInstruction"] = ["parts": [["text": .string(r.system)]]] }
        if !r.tools.isEmpty {
            body["tools"] = [["functionDeclarations": .array(r.tools.map {
                ["name": .string($0.name), "description": .string($0.description), "parameters": GeminiBackend.geminiSchema($0.parameters)]
            })]]
        }
        return .object(body)
    }

    func stream(_ r: ChatRequest) -> AsyncThrowingStream<StreamEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    let base = baseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
                    let model = r.model.hasPrefix("models/") ? String(r.model.dropFirst(7)) : r.model
                    let k = try key()
                    let reqs = try buildBodies(r).map {
                        try HTTP.request("\(base)/models/\(model):streamGenerateContent?alt=sse", headers: ["x-goog-api-key": k], body: $0)
                    }
                    var finish: String?
                    var n = 0
                    for try await line in HTTP.sse(variants: reqs) {
                        guard let j = JSONValue.parse(line) else { continue }
                        if let err = j["error"] { throw ProviderError.http(err["code"]?.int ?? 0, err["message"]?.string ?? "") }
                        if let u = j["usageMetadata"] {
                            continuation.yield(.usage(input: u["promptTokenCount"]?.int, output: u["candidatesTokenCount"]?.int))
                        }
                        guard let cand = j["candidates"]?[0] else { continue }
                        for part in cand["content"]?["parts"]?.array ?? [] {
                            if let fc = part["functionCall"] {
                                n += 1
                                continuation.yield(.toolCall(ProviderToolCall(id: "gem_\(n)_\(UUID().uuidString.prefix(6))",
                                                                              name: fc["name"]?.string ?? "",
                                                                              arguments: (fc["args"] ?? [:]).jsonString,
                                                                              signature: part["thoughtSignature"]?.string)))
                            } else if let t = part["text"]?.string {
                                if part["thought"]?.bool == true { continuation.yield(.reasoning(t)) } else { continuation.yield(.text(t)) }
                            }
                        }
                        if let f = cand["finishReason"]?.string { finish = f }
                    }
                    if finish == "SAFETY" || finish == "PROHIBITED_CONTENT" {
                        continuation.yield(.text("\n\n_(Antwort vom Sicherheitsfilter des Anbieters gestoppt.)_"))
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

    func listModels() async throws -> [String] {
        let base = baseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let req = try HTTP.request("\(base)/models?pageSize=200", method: "GET", headers: ["x-goog-api-key": try key()], body: nil)
        let j = try await HTTP.json(req)
        return (j["models"]?.array ?? []).compactMap { m -> String? in
            guard let name = m["name"]?.string else { return nil }
            let methods = m["supportedGenerationMethods"]?.array?.compactMap { $0.string } ?? []
            guard methods.contains("generateContent") else { return nil }
            return name.hasPrefix("models/") ? String(name.dropFirst(7)) : name
        }
    }
}
