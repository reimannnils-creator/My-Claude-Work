// ProviderTypes.swift – gemeinsame Typen für alle Chat-Backends (Cloud, Apple, lokal).

import Foundation

// MARK: - Anfrage / Antwort

struct ToolSpec: Sendable {
    var name: String
    var description: String
    /// JSON-Schema der Parameter (type: object)
    var parameters: JSONValue
}

struct ProviderToolCall: Sendable, Equatable {
    var id: String
    var name: String
    var arguments: String
    /// Gemini 3 „thoughtSignature“, muss zurückgeschickt werden.
    var signature: String? = nil
}

struct BinaryPayload: Sendable {
    var data: Data
    var mime: String
    var name: String
}

struct ThinkingBlock: Sendable {
    var text: String
    var signature: String
}

struct ProviderMessage: Sendable {
    enum Role: Sendable { case user, assistant, tool }
    var role: Role
    var text: String
    var images: [BinaryPayload] = []
    var documents: [BinaryPayload] = []
    var toolCalls: [ProviderToolCall] = []
    var toolCallID: String? = nil
    var toolName: String? = nil
    var thinking: [ThinkingBlock] = []
}

enum ReasoningLevel: String, Codable, CaseIterable, Sendable {
    case off, low, medium, high
    var label: String {
        switch self {
        case .off: return "Aus"
        case .low: return "Kurz"
        case .medium: return "Mittel"
        case .high: return "Gründlich"
        }
    }
}

struct ChatRequest: Sendable {
    var model: String
    var system: String
    var messages: [ProviderMessage]
    var tools: [ToolSpec] = []
    var temperature: Double? = nil
    var maxTokens: Int = 4096
    var reasoning: ReasoningLevel = .off
}

enum StreamEvent: Sendable {
    case text(String)
    case reasoning(String)
    case toolCall(ProviderToolCall)
    case thinkingBlock(ThinkingBlock)
    case usage(input: Int?, output: Int?)
    case stats(tokensPerSecond: Double)
    case status(String)
    case finished(reason: String?)
}

protocol ChatBackend: Sendable {
    func stream(_ request: ChatRequest) -> AsyncThrowingStream<StreamEvent, Error>
}

enum ProviderError: Error, LocalizedError {
    case missingKey(String)
    case http(Int, String)
    case invalidURL(String)
    case decoding(String)
    case unavailable(String)
    case cancelled

    var errorDescription: String? {
        switch self {
        case .missingKey(let p): return "Für \(p) ist kein API-Schlüssel hinterlegt. Einstellungen → Anbieter."
        case .http(let code, let msg):
            switch code {
            case 401, 403: return "Schlüssel abgelehnt (\(code)). \(msg)"
            case 404: return "Modell oder Adresse nicht gefunden (404). \(msg)"
            case 429: return "Limit erreicht (429) – kurz warten oder Guthaben prüfen. \(msg)"
            case 500...599: return "Der Anbieter hat einen Serverfehler (\(code)). \(msg)"
            default: return "Fehler \(code): \(msg)"
            }
        case .invalidURL(let u): return "Ungültige Adresse: \(u)"
        case .decoding(let s): return "Antwort nicht lesbar: \(s)"
        case .unavailable(let s): return s
        case .cancelled: return "Abgebrochen."
        }
    }
}

// MARK: - HTTP & Server-Sent Events

enum HTTP {
    static let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 120
        c.timeoutIntervalForResource = 900
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    static func request(_ urlString: String, method: String = "POST", headers: [String: String], body: JSONValue?) throws -> URLRequest {
        guard let url = URL(string: urlString) else { throw ProviderError.invalidURL(urlString) }
        var r = URLRequest(url: url)
        r.httpMethod = method
        for (k, v) in headers { r.setValue(v, forHTTPHeaderField: k) }
        if let body {
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = body.data
        }
        return r
    }

    /// Fehlermeldung aus einem JSON-Fehlerkörper ziehen.
    static func errorMessage(from data: Data) -> String {
        if let j = JSONValue.parse(data) {
            if let m = j["error"]?["message"]?.string { return m }
            if let m = j["error"]?.string { return m }
            if let m = j["message"]?.string { return m }
            if let m = j[0]?["error"]?["message"]?.string { return m }
        }
        return String(decoding: data.prefix(400), as: UTF8.self)
    }

    static func json(_ req: URLRequest) async throws -> JSONValue {
        let (data, resp) = try await session.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else { throw ProviderError.http(code, errorMessage(from: data)) }
        guard let j = JSONValue.parse(data) else { throw ProviderError.decoding("kein JSON") }
        return j
    }

    /// Wie `json`, mit Ausweich-Varianten bei 400/422 (z. B. unbekannter Parameter).
    static func json(variants: [URLRequest]) async throws -> JSONValue {
        var last: Error = ProviderError.http(0, "Keine Anfrage")
        for (i, req) in variants.enumerated() {
            do { return try await json(req) }
            catch ProviderError.http(let code, let msg) where (code == 400 || code == 422) && i < variants.count - 1 {
                AppLog.shared.add("Variante \(i + 1) abgelehnt (\(code)): \(msg.prefix(160))")
                last = ProviderError.http(code, msg)
            }
        }
        throw last
    }

    /// Liefert die `data:`-Zeilen eines SSE-Streams.
    static func sse(_ req: URLRequest) -> AsyncThrowingStream<String, Error> {
        sse(variants: [req])
    }

    /// Wie `sse`, aber mit Ausweich-Varianten: Lehnt der Server eine Anfrage mit 400/422
    /// ab (z. B. weil ein Modell einen Denk-Parameter nicht kennt), wird die nächste,
    /// vorsichtigere Variante gesendet. Greift nur, solange noch keine Daten geflossen sind.
    static func sse(variants: [URLRequest]) -> AsyncThrowingStream<String, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    var chosen: (URLSession.AsyncBytes, Int)?
                    for (i, req) in variants.enumerated() {
                        let (bytes, resp) = try await session.bytes(for: req)
                        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                        if (200..<300).contains(code) { chosen = (bytes, code); break }
                        var body = Data()
                        for try await b in bytes {
                            body.append(b)
                            if body.count > 8000 { break }
                        }
                        let msg = errorMessage(from: body)
                        if (code == 400 || code == 422), i < variants.count - 1 {
                            AppLog.shared.add("Anfrage-Variante \(i + 1) abgelehnt (\(code)): \(msg.prefix(160)) – versuche kompatiblere Variante")
                            continue
                        }
                        throw ProviderError.http(code, msg)
                    }
                    guard let bytes = chosen?.0 else { throw ProviderError.http(0, "Keine Anfrage-Variante angenommen") }
                    for try await line in bytes.lines {
                        if Task.isCancelled { break }
                        if line.hasPrefix("data:") {
                            var payload = String(line.dropFirst(5))
                            if payload.hasPrefix(" ") { payload.removeFirst() }
                            if payload == "[DONE]" { break }
                            continuation.yield(payload)
                        } else if line.hasPrefix("{") {
                            // manche Server senden JSON ohne "data:"-Präfix (z. B. Fehler)
                            continuation.yield(line)
                        }
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }
}

extension Data {
    var base64: String { base64EncodedString() }
}

