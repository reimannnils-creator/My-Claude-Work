import Foundation

// ============================================================================
// BYOK: eigener API-Schlüssel. 14 Anbieter, reine URLSession-Clients, keine Fremdpakete.
//   - anthropic: Messages-API (x-api-key)
//   - gemini:    generateContent / streamGenerateContent?alt=sse (x-goog-api-key im Header, nicht in der URL)
//   - alle anderen: OpenAI-kompatibles /chat/completions (Bearer), auch Ollama, LM Studio, eigener Endpunkt
// Streaming echt per SSE (`URLSession.bytes`), Bilder als base64 (Anthropic/Gemini) bzw. `image_url` (OpenAI-Format).
// Der Schlüssel geht nur im Header an den gewählten Anbieter. Fehlertexte sind deutsch.
// ============================================================================

struct ByokEngine: LLMEngine {
    let provider: BYOKProvider
    let apiKey: String
    let baseURL: String
    let model: String
    let vision: Bool

    init(provider: BYOKProvider, apiKey: String, baseURL: String? = nil, model: String? = nil, vision: Bool? = nil) {
        let b = (baseURL ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let m = (model ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let resolvedModel = m.isEmpty ? ByokDefaults.defaultModel(for: provider) : m
        self.provider = provider
        self.apiKey = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        self.baseURL = b.isEmpty ? ByokDefaults.baseURL(for: provider) : b
        self.model = resolvedModel
        self.vision = vision ?? ByokDefaults.guessVision(provider: provider, model: resolvedModel)
    }

    init(config: ProviderConfig, apiKey: String) {
        self.init(provider: config.provider, apiKey: apiKey, baseURL: config.baseURL, model: config.model, vision: config.supportsVision)
    }

    var kind: EngineKind { .byok }
    var supportsVision: Bool { vision }

    // MARK: Sitzung

    private static let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 60
        c.timeoutIntervalForResource = 300
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    // MARK: LLMEngine

    func generate(_ messages: [ChatMessage], maxTokens: Int) async throws -> String {
        let request = try makeRequest(messages, maxTokens: maxTokens, stream: false)
        let data = try await perform(request)
        var text = try extractText(data)
        if ByokDefaults.isOpenAICompatible(provider) { text = ThinkTagFilter.strip(text) }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { throw EngineError.badResponse("Leere Antwort vom Anbieter.") }
        return trimmed
    }

    func stream(_ messages: [ChatMessage], maxTokens: Int) -> AsyncThrowingStream<String, Error> {
        let engine = self
        return AsyncThrowingStream<String, Error> { continuation in
            let task = Task {
                do {
                    try await engine.runStream(messages, maxTokens: maxTokens) { piece in
                        continuation.yield(piece)
                    }
                    continuation.finish()
                } catch is CancellationError {
                    continuation.finish()
                } catch let e as URLError where e.code == .cancelled {
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    /// Winzige Testanfrage für „Verbindung testen“. Wirft eine deutsche Fehlermeldung; eine leere Antwort zählt als Erfolg.
    func ping() async throws {
        if let problem = setupProblem() { throw EngineError.notAvailable(problem) }
        let request = try makeRequest([ChatMessage(.user, "Antworte nur mit: OK")], maxTokens: 16, stream: false)
        _ = try await perform(request)
    }

    /// Fehlt etwas Grundlegendes (Schlüssel, Adresse, Modell)? Dann ein deutscher Hinweis, sonst nil.
    func setupProblem() -> String? {
        if provider.needsKey && apiKey.isEmpty { return "Es ist noch kein API-Schlüssel gespeichert." }
        if ByokDefaults.normalizedBaseURL(provider: provider, raw: baseURL).isEmpty {
            return "Trage zuerst die Adresse ein, zum Beispiel \(ByokDefaults.baseURLExample(for: provider))."
        }
        if model.isEmpty { return "Trage zuerst einen Modellnamen ein oder tippe auf „Modelle laden“." }
        return nil
    }

    // MARK: Nachrichten aufbereiten

    private struct Turn {
        var isUser: Bool
        var text: String
        var images: [Data]
    }

    private func systemText(_ messages: [ChatMessage]) -> String {
        return messages
            .filter { $0.role == .system }
            .map { $0.content }
            .joined(separator: "\n\n")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Ohne System-Nachrichten; gleiche Rollen hintereinander werden verbunden; beginnt mit einer Nutzernachricht
    /// (Anthropic, Gemini und Perplexity verlangen das). Bilder nur, wenn das Modell Bilder versteht.
    private func mergedTurns(_ messages: [ChatMessage]) -> [Turn] {
        var turns: [Turn] = []
        for message in messages where message.role != .system {
            let isUser = message.role == .user
            let images = (vision && isUser) ? message.images : []
            if let last = turns.last, last.isUser == isUser {
                var merged = last
                if !message.content.isEmpty {
                    merged.text = merged.text.isEmpty ? message.content : merged.text + "\n\n" + message.content
                }
                merged.images += images
                turns[turns.count - 1] = merged
            } else {
                turns.append(Turn(isUser: isUser, text: message.content, images: images))
            }
        }
        while let first = turns.first, !first.isUser { turns.removeFirst() }
        return turns
    }

    /// Bilder für die Cloud verkleinern (längste Kante 1600 px, JPEG) und als base64 kodieren. Unlesbare Bilder werden übersprungen.
    private func base64Images(_ images: [Data]) -> [String] {
        var out: [String] = []
        for d in images.prefix(8) {
            if let j = PhotoPrep.jpeg(d, maxSide: 1600, quality: 0.8) { out.append(j.base64EncodedString()) }
        }
        return out
    }

    // MARK: Requests

    private func endpoint(_ path: String, query: [URLQueryItem] = []) throws -> URL {
        let base = ByokDefaults.normalizedBaseURL(provider: provider, raw: baseURL)
        if base.isEmpty { throw EngineError.notAvailable("Es ist keine Adresse eingetragen.") }
        guard var comps = URLComponents(string: base + path) else {
            throw EngineError.notAvailable("Die Adresse „\(baseURL)“ ist ungültig.")
        }
        if !query.isEmpty { comps.queryItems = query }
        guard let url = comps.url, comps.host != nil, let scheme = comps.scheme?.lowercased(), scheme == "http" || scheme == "https" else {
            throw EngineError.notAvailable("Die Adresse „\(baseURL)“ ist ungültig.")
        }
        return url
    }

    private func baseRequest(_ url: URL, post: Bool, timeout: TimeInterval) -> URLRequest {
        var request = URLRequest(url: url)
        request.httpMethod = post ? "POST" : "GET"
        request.timeoutInterval = timeout
        if post { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        switch provider {
        case .anthropic:
            request.setValue(apiKey, forHTTPHeaderField: "x-api-key")
            request.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        case .gemini:
            request.setValue(apiKey, forHTTPHeaderField: "x-goog-api-key")
        default:
            if !apiKey.isEmpty { request.setValue("Bearer " + apiKey, forHTTPHeaderField: "Authorization") }
        }
        return request
    }

    private func makeRequest(_ messages: [ChatMessage], maxTokens: Int, stream: Bool) throws -> URLRequest {
        if let problem = setupProblem() { throw EngineError.notAvailable(problem) }
        let turns = mergedTurns(messages)
        guard !turns.isEmpty else { throw EngineError.badResponse("Keine Nachricht zum Senden.") }
        let system = systemText(messages)
        let limit = max(16, maxTokens)
        let hasImages = turns.contains { !$0.images.isEmpty }
        let timeout: TimeInterval = hasImages ? 120 : 60

        switch provider {
        case .anthropic:
            return try anthropicRequest(system: system, turns: turns, limit: limit, stream: stream, timeout: timeout)
        case .gemini:
            return try geminiRequest(system: system, turns: turns, limit: limit, stream: stream, timeout: timeout)
        default:
            return try openAIRequest(system: system, turns: turns, limit: limit, stream: stream, timeout: timeout)
        }
    }

    private func anthropicRequest(system: String, turns: [Turn], limit: Int, stream: Bool, timeout: TimeInterval) throws -> URLRequest {
        var items: [[String: Any]] = []
        for t in turns {
            let role = t.isUser ? "user" : "assistant"
            let images = base64Images(t.images)
            if images.isEmpty {
                items.append(["role": role, "content": t.text])
            } else {
                var blocks: [[String: Any]] = []
                for b64 in images {
                    blocks.append(["type": "image", "source": ["type": "base64", "media_type": "image/jpeg", "data": b64]])
                }
                if !t.text.isEmpty { blocks.append(["type": "text", "text": t.text]) }
                items.append(["role": role, "content": blocks])
            }
        }
        var body: [String: Any] = ["model": model, "max_tokens": limit, "messages": items]
        if !system.isEmpty { body["system"] = system }
        if stream { body["stream"] = true }
        var request = baseRequest(try endpoint("/messages"), post: true, timeout: timeout)
        request.httpBody = try encode(body)
        return request
    }

    private func geminiRequest(system: String, turns: [Turn], limit: Int, stream: Bool, timeout: TimeInterval) throws -> URLRequest {
        var contents: [[String: Any]] = []
        for t in turns {
            var parts: [[String: Any]] = []
            for b64 in base64Images(t.images) {
                parts.append(["inlineData": ["mimeType": "image/jpeg", "data": b64]])
            }
            if !t.text.isEmpty { parts.append(["text": t.text]) }
            if parts.isEmpty { continue }
            contents.append(["role": t.isUser ? "user" : "model", "parts": parts])
        }
        var generation: [String: Any] = ["maxOutputTokens": limit]
        let lower = model.lowercased()
        // Gemini 2.5 Flash „denkt“ sonst mit und verbraucht das Token-Limit: Denkbudget 0 (bei Pro nicht erlaubt).
        if lower.contains("2.5") && lower.contains("flash") { generation["thinkingConfig"] = ["thinkingBudget": 0] }
        var body: [String: Any] = ["contents": contents, "generationConfig": generation]
        if !system.isEmpty { body["systemInstruction"] = ["parts": [["text": system]]] }

        var name = model
        if name.hasPrefix("models/") { name = String(name.dropFirst("models/".count)) }
        let encoded = name.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? name
        let method = stream ? ":streamGenerateContent" : ":generateContent"
        let query = stream ? [URLQueryItem(name: "alt", value: "sse")] : []
        var request = baseRequest(try endpoint("/models/" + encoded + method, query: query), post: true, timeout: timeout)
        request.httpBody = try encode(body)
        return request
    }

    private func openAIRequest(system: String, turns: [Turn], limit: Int, stream: Bool, timeout: TimeInterval) throws -> URLRequest {
        var items: [[String: Any]] = []
        if !system.isEmpty { items.append(["role": "system", "content": system]) }
        for t in turns {
            let role = t.isUser ? "user" : "assistant"
            let images = base64Images(t.images)
            if images.isEmpty {
                items.append(["role": role, "content": t.text])
            } else {
                var parts: [[String: Any]] = []
                if !t.text.isEmpty { parts.append(["type": "text", "text": t.text]) }
                for b64 in images {
                    parts.append(["type": "image_url", "image_url": ["url": "data:image/jpeg;base64," + b64]])
                }
                items.append(["role": role, "content": parts])
            }
        }
        var body: [String: Any] = ["model": model, "messages": items]
        if provider == .openai {
            // Neuere OpenAI-Modelle (gpt-5, o-Reihe) kennen nur max_completion_tokens und zählen das Nachdenken mit.
            let lower = model.lowercased()
            let reasoning = lower.hasPrefix("gpt-5") || lower.hasPrefix("o1") || lower.hasPrefix("o3") || lower.hasPrefix("o4")
            body["max_completion_tokens"] = reasoning ? max(limit * 3, 2048) : limit
        } else {
            body["max_tokens"] = limit
        }
        if stream { body["stream"] = true }
        var request = baseRequest(try endpoint("/chat/completions"), post: true, timeout: timeout)
        if stream { request.setValue("text/event-stream", forHTTPHeaderField: "Accept") }
        request.httpBody = try encode(body)
        return request
    }

    private func encode(_ body: [String: Any]) throws -> Data {
        do {
            return try JSONSerialization.data(withJSONObject: body, options: [])
        } catch {
            throw EngineError.badResponse("Die Anfrage konnte nicht erstellt werden.")
        }
    }

    // MARK: Senden (ganze Antwort)

    private func perform(_ request: URLRequest) async throws -> Data {
        var retried = false
        while true {
            do {
                let (data, response) = try await ByokEngine.session.data(for: request)
                guard let http = response as? HTTPURLResponse else { throw EngineError.badResponse("Keine HTTP-Antwort erhalten.") }
                if (200..<300).contains(http.statusCode) { return data }
                if !retried, let wait = ByokEngine.retryDelay(http, data: data) {
                    retried = true
                    try await Task.sleep(nanoseconds: wait)
                    continue
                }
                throw httpError(status: http.statusCode, data: data)
            } catch let e as EngineError {
                throw e
            } catch is CancellationError {
                throw CancellationError()
            } catch {
                throw networkError(error)
            }
        }
    }

    /// Einmal wiederholen bei kurzer Überlastung (503/529) oder 429 mit kurzer Wartezeit, nie bei leerem Guthaben/Kontingent.
    private static func retryDelay(_ http: HTTPURLResponse, data: Data) -> UInt64? {
        let code = http.statusCode
        guard code == 429 || code == 503 || code == 529 else { return nil }
        let detail = (errorMessage(inData: data) ?? "").lowercased()
        if detail.contains("quota") || detail.contains("billing") || detail.contains("credit") { return nil }
        if let raw = http.value(forHTTPHeaderField: "retry-after"), let secs = Double(raw.trimmingCharacters(in: .whitespaces)) {
            if secs > 6 { return nil }
            return UInt64(max(0.5, secs) * 1_000_000_000)
        }
        return code == 429 ? nil : 1_500_000_000
    }

    // MARK: Senden (Streaming per SSE)

    private func runStream(_ messages: [ChatMessage], maxTokens: Int, emit: @escaping (String) -> Void) async throws {
        let request = try makeRequest(messages, maxTokens: maxTokens, stream: true)
        let bytes: URLSession.AsyncBytes
        let response: URLResponse
        do {
            let result = try await ByokEngine.session.bytes(for: request)
            bytes = result.0
            response = result.1
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            throw networkError(error)
        }
        guard let http = response as? HTTPURLResponse else { throw EngineError.badResponse("Keine HTTP-Antwort erhalten.") }
        if !(200..<300).contains(http.statusCode) {
            var body = Data()
            do {
                for try await b in bytes {
                    body.append(b)
                    if body.count >= 16_384 { break }
                }
            } catch {}
            throw httpError(status: http.statusCode, data: body)
        }

        var filter = ThinkTagFilter()
        let filterThink = ByokDefaults.isOpenAICompatible(provider)
        var produced = 0
        var rawLines: [String] = []
        var rawSize = 0

        func push(_ piece: String) {
            if piece.isEmpty { return }
            let shown = filterThink ? filter.feed(piece) : piece
            if shown.isEmpty { return }
            produced += 1
            emit(shown)
        }

        do {
            for try await line in bytes.lines {
                try Task.checkCancellation()
                guard line.hasPrefix("data:") else {
                    // Kein SSE: manche eigene Server ignorieren „stream“ und schicken ein JSON. Zeilen sammeln (begrenzt).
                    if rawSize < 262_144 { rawLines.append(line); rawSize += line.utf8.count }
                    continue
                }
                let payload = line.dropFirst(5).trimmingCharacters(in: .whitespaces)
                if payload.isEmpty { continue }
                if payload == "[DONE]" { break }
                guard let obj = (try? JSONSerialization.jsonObject(with: Data(payload.utf8))) as? [String: Any] else { continue }
                if let msg = ByokEngine.errorMessage(in: obj) { throw apiError(msg) }
                let step = deltaText(obj)
                push(step.text)
                if step.stop { break }
            }
        } catch is CancellationError {
            throw CancellationError()
        } catch let e as EngineError {
            throw e
        } catch {
            if produced > 0, let u = error as? URLError, u.code == .networkConnectionLost || u.code == .timedOut {
                // Verbindung riss mitten in der Antwort ab: bisherigen Text behalten.
            } else {
                throw networkError(error)
            }
        }

        if filterThink {
            let rest = filter.flush()
            if !rest.isEmpty { produced += 1; emit(rest) }
        }
        if produced == 0 {
            if !rawLines.isEmpty, let data = rawLines.joined(separator: "\n").data(using: .utf8),
               let text = try? extractText(data) {
                let cleaned = (filterThink ? ThinkTagFilter.strip(text) : text).trimmingCharacters(in: .whitespacesAndNewlines)
                if !cleaned.isEmpty { emit(cleaned); return }
            }
            throw EngineError.badResponse("Leere Antwort vom Anbieter.")
        }
    }

    /// Neuer Textteil und Ende-Signal aus einem Stream-Ereignis.
    private func deltaText(_ obj: [String: Any]) -> (text: String, stop: Bool) {
        switch provider {
        case .anthropic:
            let type = obj["type"] as? String ?? ""
            if type == "message_stop" { return ("", true) }
            if type == "content_block_delta", let delta = obj["delta"] as? [String: Any],
               (delta["type"] as? String ?? "text_delta") == "text_delta", let t = delta["text"] as? String {
                return (t, false)
            }
            return ("", false)
        case .gemini:
            return (ByokEngine.geminiText(obj), false)
        default:
            guard let choices = obj["choices"] as? [[String: Any]], let first = choices.first else { return ("", false) }
            if let delta = first["delta"] as? [String: Any] { return (ByokEngine.contentString(delta["content"]), false) }
            if let t = first["text"] as? String { return (t, false) }
            return ("", false)
        }
    }

    // MARK: Antworten lesen

    private func extractText(_ data: Data) throws -> String {
        guard let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            throw EngineError.badResponse("Die Antwort des Anbieters war kein gültiges JSON.")
        }
        if let msg = ByokEngine.errorMessage(in: obj) { throw apiError(msg) }
        switch provider {
        case .anthropic:
            let blocks = obj["content"] as? [[String: Any]] ?? []
            return blocks.compactMap { ($0["type"] as? String ?? "text") == "text" ? $0["text"] as? String : nil }.joined()
        case .gemini:
            let text = ByokEngine.geminiText(obj)
            if text.isEmpty {
                if let fb = obj["promptFeedback"] as? [String: Any], fb["blockReason"] != nil {
                    throw EngineError.notAvailable("Der Anbieter hat die Anfrage blockiert (Sicherheitsfilter).")
                }
                if let c = (obj["candidates"] as? [[String: Any]])?.first, let reason = c["finishReason"] as? String,
                   reason == "SAFETY" || reason == "RECITATION" || reason == "PROHIBITED_CONTENT" {
                    throw EngineError.notAvailable("Der Anbieter hat die Antwort blockiert (Sicherheitsfilter).")
                }
            }
            return text
        default:
            guard let choices = obj["choices"] as? [[String: Any]], let first = choices.first else {
                throw EngineError.badResponse("Die Antwort enthält keinen Text.")
            }
            if let message = first["message"] as? [String: Any] { return ByokEngine.contentString(message["content"]) }
            if let t = first["text"] as? String { return t }
            return ""
        }
    }

    /// „content“ kann ein Text oder eine Liste von Textteilen sein.
    private static func contentString(_ value: Any?) -> String {
        if let s = value as? String { return s }
        if let parts = value as? [[String: Any]] {
            return parts.compactMap { ($0["type"] as? String ?? "text") == "text" ? $0["text"] as? String : nil }.joined()
        }
        return ""
    }

    private static func geminiText(_ obj: [String: Any]) -> String {
        guard let candidates = obj["candidates"] as? [[String: Any]], let first = candidates.first,
              let content = first["content"] as? [String: Any], let parts = content["parts"] as? [[String: Any]] else { return "" }
        var out = ""
        for p in parts {
            if (p["thought"] as? Bool) == true { continue }
            if let t = p["text"] as? String { out += t }
        }
        return out
    }

    // MARK: Fehler

    /// Fehlermeldung des Anbieters aus einem JSON-Objekt (OpenAI, Anthropic, Gemini, Ollama), sonst nil.
    private static func errorMessage(in obj: [String: Any]) -> String? {
        if let e = obj["error"] as? [String: Any] {
            if let m = e["message"] as? String, !m.isEmpty { return m }
            if let m = e["detail"] as? String, !m.isEmpty { return m }
            return "Unbekannter Fehler des Anbieters."
        }
        if let s = obj["error"] as? String, !s.isEmpty { return s }
        if (obj["type"] as? String) == "error" { return "Unbekannter Fehler des Anbieters." }
        return nil
    }

    private static func errorMessage(inData data: Data) -> String? {
        guard let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
        return errorMessage(in: obj)
    }

    /// Mitten in einer Antwort gemeldeter Fehler (HTTP war 200).
    private func apiError(_ message: String) -> EngineError {
        let lower = message.lowercased()
        if lower.contains("overloaded") { return .notAvailable("Der Anbieter ist gerade überlastet. Versuche es gleich nochmal.") }
        if lower.contains("rate") && lower.contains("limit") { return .notAvailable("Zu viele Anfragen. Warte kurz und versuche es nochmal.") }
        return .notAvailable("Der Anbieter meldet einen Fehler: \(ByokEngine.shorten(message))")
    }

    private static func shorten(_ s: String) -> String {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "\n", with: " ")
        return t.count > 220 ? String(t.prefix(220)) + " …" : t
    }

    private func httpError(status: Int, data: Data) -> EngineError {
        let detail = ByokEngine.errorMessage(inData: data) ?? ""
        let lower = detail.lowercased()
        let title = provider.title

        // Leeres Guthaben/Kontingent kommt je nach Anbieter als 400, 402, 403 oder 429.
        if lower.contains("credit balance") || lower.contains("insufficient_quota") || lower.contains("exceeded your current quota")
            || lower.contains("billing") || status == 402 {
            return .notAvailable("Bei \(title) ist das Guthaben oder Kontingent aufgebraucht. Prüfe dein Konto beim Anbieter.")
        }
        let imageProblem = lower.contains("image") || lower.contains("vision") || lower.contains("multimodal") || lower.contains("content type")
        var text: String
        switch status {
        case 400:
            if imageProblem {
                text = "Dieses Modell kann keine Bilder lesen. Wähle ein Modell mit Bildverständnis oder schalte den Bild-Schalter aus."
            } else {
                text = "\(title) hat die Anfrage abgelehnt."
            }
        case 401:
            text = ByokDefaults.isLocalNetwork(provider)
                ? "Der Server verlangt einen Schlüssel oder lehnt ihn ab. Prüfe den Schlüssel in den Einstellungen."
                : "Der Schlüssel ist ungültig oder abgelaufen. Prüfe ihn in den Einstellungen."
        case 403:
            text = "Zugriff verweigert. Der Schlüssel darf dieses Modell nicht benutzen (oder die Region ist gesperrt)."
        case 404:
            text = "Modell oder Adresse nicht gefunden. Prüfe den Modellnamen und die Adresse in den Einstellungen."
            if provider == .ollama && lower.contains("not found") {
                text = "Dieses Modell ist auf dem Ollama-Rechner nicht installiert. Lade es dort mit „ollama pull \(model)“."
            }
        case 408, 504:
            text = "Zeitüberschreitung beim Anbieter. Versuche es nochmal."
        case 413:
            text = "Die Anfrage ist zu groß (zu viele oder zu große Bilder). Nimm weniger Seiten auf einmal."
        case 422:
            text = "\(title) kann die Anfrage nicht verarbeiten."
        case 429:
            text = "Zu viele Anfragen oder das Limit ist erreicht. Warte kurz und versuche es nochmal."
        case 529:
            text = "Der Anbieter ist gerade überlastet. Versuche es gleich nochmal."
        case 500...599:
            text = "Der Anbieter hat gerade ein Problem (Fehler \(status)). Versuche es gleich nochmal."
        default:
            text = "Unerwarteter Fehler vom Anbieter (\(status))."
        }
        if !detail.isEmpty && status != 401 && status != 429 {
            text += " Meldung: \(ByokEngine.shorten(detail))"
        }
        return .notAvailable(text)
    }

    /// Übersetzt Verbindungsfehler in verständliche deutsche Texte (Abbruch bleibt ein CancellationError).
    private func networkError(_ error: Error) -> Error {
        guard let e = error as? URLError else { return EngineError.network(error.localizedDescription) }
        let local = ByokDefaults.isLocalNetwork(provider)
        switch e.code {
        case .cancelled:
            return CancellationError()
        case .notConnectedToInternet, .dataNotAllowed, .internationalRoamingOff:
            return EngineError.network(local
                ? "Keine Verbindung. Prüfe das WLAN und erlaube der App in den iOS-Einstellungen den Zugriff aufs lokale Netzwerk."
                : "Keine Internetverbindung.")
        case .timedOut:
            return EngineError.network("Zeitüberschreitung. Der Server antwortet nicht.")
        case .cannotFindHost, .dnsLookupFailed:
            return EngineError.network("Die Adresse wurde nicht gefunden. Prüfe sie in den Einstellungen.")
        case .cannotConnectToHost:
            return EngineError.network(local
                ? "Der Rechner nimmt keine Verbindung an. Läuft der Server, seid ihr im selben WLAN und stimmt der Port?"
                : "Der Server nimmt keine Verbindung an.")
        case .networkConnectionLost:
            return EngineError.network("Die Verbindung ist abgebrochen. Versuche es nochmal.")
        case .appTransportSecurityRequiresSecureConnection:
            return EngineError.network("iOS blockiert unverschlüsselte Adressen (http) außerhalb des lokalen Netzes. Nutze https oder die IP-Adresse deines Rechners.")
        case .secureConnectionFailed, .serverCertificateUntrusted, .serverCertificateHasBadDate, .serverCertificateHasUnknownRoot, .serverCertificateNotYetValid, .clientCertificateRejected:
            return EngineError.network("Die sichere Verbindung ist fehlgeschlagen (Zertifikat). Prüfe die Adresse.")
        case .badURL, .unsupportedURL:
            return EngineError.network("Die Adresse ist ungültig.")
        default:
            return EngineError.network(e.localizedDescription)
        }
    }

    // MARK: Modellliste

    /// Fragt die Modellliste ab (GET /models). Leer bei Fehler. Perplexity hat keine Liste: dort kommen die Vorschläge.
    func listModels() async -> [String] {
        if provider == .perplexity { return ByokDefaults.suggestedModels(for: provider) }
        if provider.needsKey && apiKey.isEmpty { return [] }
        do {
            var query: [URLQueryItem] = []
            if provider == .anthropic { query = [URLQueryItem(name: "limit", value: "100")] }
            if provider == .gemini { query = [URLQueryItem(name: "pageSize", value: "200")] }
            let request = baseRequest(try endpoint("/models", query: query), post: false, timeout: 20)
            let (data, response) = try await ByokEngine.session.data(for: request)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { return [] }
            return ByokEngine.parseModelList(data, provider: provider)
        } catch {
            return []
        }
    }

    static func parseModelList(_ data: Data, provider: BYOKProvider) -> [String] {
        guard let json = try? JSONSerialization.jsonObject(with: data) else { return [] }
        var items: [[String: Any]] = []
        if let obj = json as? [String: Any] {
            if let list = obj["data"] as? [[String: Any]] { items = list }
            else if let list = obj["models"] as? [[String: Any]] { items = list }
        } else if let list = json as? [[String: Any]] {
            items = list   // Together AI liefert eine nackte Liste
        }
        var ids: [String] = []
        for item in items {
            if provider == .gemini {
                if let methods = item["supportedGenerationMethods"] as? [String], !methods.contains("generateContent") { continue }
                guard var name = item["name"] as? String else { continue }
                if name.hasPrefix("models/") { name = String(name.dropFirst("models/".count)) }
                ids.append(name)
            } else if let id = (item["id"] as? String) ?? (item["name"] as? String) {
                ids.append(id)
            }
        }
        let skip = ["embed", "whisper", "tts", "dall-e", "moderation", "davinci", "babbage", "audio", "realtime", "transcribe", "rerank", "guard", "speech", "image-generation"]
        var seen = Set<String>()
        var out: [String] = []
        for id in ids {
            let lower = id.lowercased()
            if skip.contains(where: { lower.contains($0) }) { continue }
            if seen.insert(id).inserted { out.append(id) }
        }
        return out.sorted { $0.localizedStandardCompare($1) == .orderedAscending }
    }
}

// MARK: - <think>-Blöcke entfernen

/// Manche Modelle (DeepSeek-R1, Qwen3 über Ollama oder LM Studio) schreiben ihr Nachdenken als <think>…</think> in die Antwort.
/// Das soll der Nutzer nicht sehen. Funktioniert auch, wenn die Tags über mehrere Stream-Stücke verteilt sind.
struct ThinkTagFilter {
    private static let openTag = "<think>"
    private static let closeTag = "</think>"
    private var buffer = ""
    private var inside = false
    private var trimNext = false

    /// Ganzer Text auf einmal.
    static func strip(_ text: String) -> String {
        if !text.contains(openTag) { return text }
        var f = ThinkTagFilter()
        let out = f.feed(text) + f.flush()
        return out
    }

    /// Nimmt ein neues Textstück entgegen und gibt zurück, was sicher angezeigt werden darf.
    mutating func feed(_ piece: String) -> String {
        buffer += piece
        var out = ""
        while true {
            if inside {
                if let r = buffer.range(of: ThinkTagFilter.closeTag) {
                    buffer = String(buffer[r.upperBound...])
                    inside = false
                    trimNext = true
                    continue
                }
                // Nur ein möglicher Anfang von </think> bleibt im Puffer, der Rest ist Gedankentext.
                let hold = ThinkTagFilter.partialSuffix(buffer, of: ThinkTagFilter.closeTag)
                buffer = String(buffer.suffix(hold))
                return out
            } else {
                if let r = buffer.range(of: ThinkTagFilter.openTag) {
                    out += emit(String(buffer[..<r.lowerBound]))
                    buffer = String(buffer[r.upperBound...])
                    inside = true
                    continue
                }
                let hold = ThinkTagFilter.partialSuffix(buffer, of: ThinkTagFilter.openTag)
                let safe = String(buffer.dropLast(hold))
                buffer = String(buffer.suffix(hold))
                out += emit(safe)
                return out
            }
        }
    }

    /// Am Ende: was noch im Puffer liegt (außerhalb eines Denkblocks) ausgeben.
    mutating func flush() -> String {
        let rest = inside ? "" : buffer
        buffer = ""
        return emit(rest)
    }

    private mutating func emit(_ s: String) -> String {
        if s.isEmpty { return "" }
        if trimNext {
            let t = String(s.drop(while: { $0.isWhitespace || $0.isNewline }))
            if !t.isEmpty { trimNext = false }
            return t
        }
        return s
    }

    /// Länge des längsten Endstücks von `text`, das ein echter Anfang von `tag` ist (aber nicht der ganze Tag).
    private static func partialSuffix(_ text: String, of tag: String) -> Int {
        let maxLen = min(text.count, tag.count - 1)
        if maxLen <= 0 { return 0 }
        var k = maxLen
        while k > 0 {
            if text.hasSuffix(String(tag.prefix(k))) { return k }
            k -= 1
        }
        return 0
    }
}
