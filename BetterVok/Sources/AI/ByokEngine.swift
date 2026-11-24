import Foundation

// ============================================================================
// BYOK: eigener API-Schlüssel für Anthropic, OpenAI oder Google Gemini.
// Reine URLSession-Clients, keine Fremdpakete. Der Schlüssel geht nur im
// Header an den jeweiligen Anbieter, nirgends sonst hin.
// ============================================================================

/// Modellnamen, bei Bedarf hier ändern.
enum ByokModels {
    static let anthropic = "claude-sonnet-4-5"
    static let openai = "gpt-4o-mini"
    static let gemini = "gemini-2.0-flash"
}

struct ByokEngine: LLMEngine {
    let provider: BYOKProvider
    let apiKey: String

    init(provider: BYOKProvider, apiKey: String) {
        self.provider = provider
        self.apiKey = apiKey
    }

    var kind: EngineKind { .byok }

    // MARK: LLMEngine

    func generate(_ messages: [ChatMessage], maxTokens: Int) async throws -> String {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else { throw EngineError.noKey }
        let limit = max(16, maxTokens)
        let turns = ByokEngine.mergedTurns(messages)
        guard !turns.isEmpty else { throw EngineError.badResponse("Keine Nachricht zum Senden.") }
        let system = ByokEngine.systemText(messages)

        let request: URLRequest
        switch provider {
        case .anthropic:
            request = try ByokEngine.anthropicRequest(key: key, system: system, turns: turns, maxTokens: limit)
        case .openai:
            request = try ByokEngine.openAIRequest(key: key, system: system, turns: turns, maxTokens: limit)
        case .gemini:
            request = try ByokEngine.geminiRequest(key: key, system: system, turns: turns, maxTokens: limit)
        }

        let data = try await ByokEngine.send(request)
        let text: String
        switch provider {
        case .anthropic: text = try ByokEngine.parseAnthropic(data)
        case .openai: text = try ByokEngine.parseOpenAI(data)
        case .gemini: text = try ByokEngine.parseGemini(data)
        }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { throw EngineError.badResponse("Leere Antwort vom Anbieter.") }
        return trimmed
    }

    /// VEREINFACHT: Es gibt hier kein echtes Server-Streaming. `stream()` holt die ganze
    /// Antwort per `generate()` und liefert sie danach in kleinen Teilstücken (Wörter)
    /// mit kurzer Pause, damit der Chat trotzdem "tippt".
    func stream(_ messages: [ChatMessage], maxTokens: Int) -> AsyncThrowingStream<String, Error> {
        let engine = self
        return AsyncThrowingStream<String, Error> { continuation in
            let task = Task {
                do {
                    let full = try await engine.generate(messages, maxTokens: maxTokens)
                    let words = full.split(separator: " ", omittingEmptySubsequences: false)
                    for (index, word) in words.enumerated() {
                        try Task.checkCancellation()
                        let piece = index < words.count - 1 ? String(word) + " " : String(word)
                        continuation.yield(piece)
                        try await Task.sleep(nanoseconds: 15_000_000)
                    }
                    continuation.finish()
                } catch is CancellationError {
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    // MARK: Nachrichten aufbereiten

    private struct Turn {
        var isUser: Bool
        var text: String
    }

    private static func systemText(_ messages: [ChatMessage]) -> String {
        return messages
            .filter { $0.role == .system }
            .map { $0.content }
            .joined(separator: "\n\n")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Entfernt System-Nachrichten, fasst direkt aufeinanderfolgende gleiche Rollen zusammen
    /// und sorgt dafür, dass die Liste mit einer Nutzernachricht beginnt (Anthropic/Gemini verlangen das).
    private static func mergedTurns(_ messages: [ChatMessage]) -> [Turn] {
        var turns: [Turn] = []
        for message in messages where message.role != .system {
            let isUser = message.role == .user
            if let last = turns.last, last.isUser == isUser {
                turns[turns.count - 1].text += "\n\n" + message.content
            } else {
                turns.append(Turn(isUser: isUser, text: message.content))
            }
        }
        while let first = turns.first, !first.isUser { turns.removeFirst() }
        return turns
    }

    // MARK: Requests

    private static func makeRequest(_ urlString: String) throws -> URLRequest {
        guard let url = URL(string: urlString) else { throw EngineError.badResponse("Ungültige URL.") }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 90
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        return request
    }

    private static func anthropicRequest(key: String, system: String, turns: [Turn], maxTokens: Int) throws -> URLRequest {
        var request = try makeRequest("https://api.anthropic.com/v1/messages")
        request.setValue(key, forHTTPHeaderField: "x-api-key")
        request.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        var chat: [[String: String]] = []
        for turn in turns {
            chat.append(["role": turn.isUser ? "user" : "assistant", "content": turn.text])
        }
        var body: [String: Any] = [
            "model": ByokModels.anthropic,
            "max_tokens": maxTokens,
            "messages": chat
        ]
        if !system.isEmpty { body["system"] = system }
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        return request
    }

    private static func openAIRequest(key: String, system: String, turns: [Turn], maxTokens: Int) throws -> URLRequest {
        var request = try makeRequest("https://api.openai.com/v1/chat/completions")
        request.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        var chat: [[String: String]] = []
        if !system.isEmpty { chat.append(["role": "system", "content": system]) }
        for turn in turns {
            chat.append(["role": turn.isUser ? "user" : "assistant", "content": turn.text])
        }
        let body: [String: Any] = [
            "model": ByokModels.openai,
            "max_tokens": maxTokens,
            "messages": chat
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        return request
    }

    private static func geminiRequest(key: String, system: String, turns: [Turn], maxTokens: Int) throws -> URLRequest {
        var request = try makeRequest("https://generativelanguage.googleapis.com/v1beta/models/\(ByokModels.gemini):generateContent")
        request.setValue(key, forHTTPHeaderField: "x-goog-api-key")
        var contents: [[String: Any]] = []
        for turn in turns {
            let parts: [[String: String]] = [["text": turn.text]]
            contents.append(["role": turn.isUser ? "user" : "model", "parts": parts])
        }
        var body: [String: Any] = [
            "contents": contents,
            "generationConfig": ["maxOutputTokens": maxTokens]
        ]
        if !system.isEmpty {
            body["systemInstruction"] = ["parts": [["text": system]]]
        }
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        return request
    }

    // MARK: Senden

    private static func send(_ request: URLRequest) async throws -> Data {
        let result: (Data, URLResponse)
        do {
            result = try await URLSession.shared.data(for: request)
        } catch let error as URLError {
            if error.code == .cancelled { throw CancellationError() }
            throw EngineError.network(error.localizedDescription)
        } catch let error as CancellationError {
            throw error
        } catch {
            throw EngineError.network(error.localizedDescription)
        }
        guard let http = result.1 as? HTTPURLResponse else {
            throw EngineError.network("Keine gültige HTTP-Antwort.")
        }
        guard (200..<300).contains(http.statusCode) else {
            let detail = errorMessage(from: result.0)
            switch http.statusCode {
            case 401, 403:
                throw EngineError.badResponse("HTTP \(http.statusCode): Schlüssel ungültig oder ohne Berechtigung. \(detail)")
            case 429:
                throw EngineError.badResponse("HTTP 429: Zu viele Anfragen oder Guthaben aufgebraucht. \(detail)")
            default:
                throw EngineError.badResponse("HTTP \(http.statusCode): \(detail)")
            }
        }
        return result.0
    }

    private static func errorMessage(from data: Data) -> String {
        if let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            if let error = object["error"] as? [String: Any], let message = error["message"] as? String {
                return message
            }
            if let message = object["error"] as? String { return message }
        }
        let raw = String(decoding: data, as: UTF8.self)
        return String(raw.prefix(200))
    }

    // MARK: Antworten lesen

    private static func parseAnthropic(_ data: Data) throws -> String {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let blocks = object["content"] as? [[String: Any]] else {
            throw EngineError.badResponse("Anthropic-Antwort ohne content.")
        }
        var text = ""
        for block in blocks {
            if (block["type"] as? String) == "text", let part = block["text"] as? String {
                text += part
            }
        }
        return text
    }

    private static func parseOpenAI(_ data: Data) throws -> String {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let choices = object["choices"] as? [[String: Any]],
              let first = choices.first,
              let message = first["message"] as? [String: Any],
              let content = message["content"] as? String else {
            throw EngineError.badResponse("OpenAI-Antwort ohne choices.")
        }
        return content
    }

    private static func parseGemini(_ data: Data) throws -> String {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let candidates = object["candidates"] as? [[String: Any]],
              let first = candidates.first,
              let content = first["content"] as? [String: Any],
              let parts = content["parts"] as? [[String: Any]] else {
            throw EngineError.badResponse("Gemini-Antwort ohne candidates (evtl. blockiert).")
        }
        var text = ""
        for part in parts {
            if let piece = part["text"] as? String { text += piece }
        }
        return text
    }
}
