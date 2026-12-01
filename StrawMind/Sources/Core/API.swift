import Foundation

/// Fehler der StrawMind-API mit deutscher Meldung aus dem Backend.
struct APIError: LocalizedError, Sendable {
    var status: Int
    var message: String
    var code: String

    var errorDescription: String? { message }
    var isAuth: Bool { status == 401 }
    var isLimit: Bool { status == 429 || code == "limit" || code == "plan" }
    var needsConsent: Bool { status == 412 || code == "consent" }
}

/// Ein Server-Sent-Event (Chat-Streaming und Agenten-Liveansicht).
struct SSEEvent: Sendable {
    var event: String
    var data: JSONValue
}

/// Zugriff auf das StrawMind-Backend (Base44-App „StrawMind Core“).
@MainActor
final class API {
    static let shared = API()

    static let appId = "6b0efd9faf93924559f7a383"
    static let baseURL = URL(string: "https://straw-mind-core-59f7a383.base44.app")!
    static let authBase = URL(string: "https://base44.app/api/apps/\(appId)/auth")!

    var token: String?
    var onUnauthorized: (@MainActor () -> Void)?

    private let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 120
        c.timeoutIntervalForResource = 600
        c.waitsForConnectivity = true
        return URLSession(configuration: c)
    }()

    private func request(_ action: String, method: String = "POST") -> URLRequest {
        var r = URLRequest(url: API.baseURL.appendingPathComponent("api/v1/\(action)"))
        r.httpMethod = method
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token { r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        return r
    }

    private func check(_ data: Data, _ response: URLResponse) throws {
        guard let http = response as? HTTPURLResponse else { return }
        guard !(200..<300).contains(http.statusCode) else { return }
        let json = (try? JSONDecoder().decode(JSONValue.self, from: data)) ?? .null
        let message = json["error"].string ?? json["message"].string ?? json["detail"].string ?? "Fehler \(http.statusCode)"
        let err = APIError(status: http.statusCode, message: message, code: json["code"].string ?? "error")
        if err.isAuth { onUnauthorized?() }
        throw err
    }

    /// JSON-Aufruf, Antwort als beliebiger JSON-Wert.
    @discardableResult
    func call(_ action: String, _ body: [String: Any] = [:]) async throws -> JSONValue {
        var r = request(action)
        r.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await session.data(for: r)
        try check(data, response)
        return (try? JSONDecoder().decode(JSONValue.self, from: data)) ?? .null
    }

    /// JSON-Aufruf mit typisierter Antwort (`key` wählt ein Feld der Antwort, z. B. "items").
    func get<T: Decodable>(_ action: String, _ body: [String: Any] = [:], key: String? = nil, as type: T.Type = T.self) async throws -> T {
        let json = try await call(action, body)
        let part = key.map { json[$0] } ?? json
        let data = try JSONEncoder().encode(part)
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw APIError(status: 0, message: "Antwort konnte nicht gelesen werden (\(action)).", code: "decode")
        }
    }

    /// Server-Sent-Events, z. B. für chat/send und agent/run.
    func stream(_ action: String, _ body: [String: Any]) -> AsyncThrowingStream<SSEEvent, Error> {
        var r = request(action)
        r.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        r.timeoutInterval = 300
        r.httpBody = try? JSONSerialization.data(withJSONObject: body)
        let session = self.session
        return AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    let (bytes, response) = try await session.bytes(for: r)
                    if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
                        var data = Data()
                        for try await b in bytes { data.append(b) }
                        try await MainActor.run { try self.check(data, response) }
                        continuation.finish()
                        return
                    }
                    var event = "message"
                    var dataLines: [String] = []
                    for try await line in bytes.lines {
                        if line.isEmpty {
                            continue
                        }
                        if line.hasPrefix("event:") {
                            // Neues Ereignis beginnt: vorheriges abschließen
                            if !dataLines.isEmpty {
                                continuation.yield(SSEEvent(event: event, data: Self.parse(dataLines)))
                                dataLines = []
                            }
                            event = String(line.dropFirst(6)).trimmingCharacters(in: .whitespaces)
                        } else if line.hasPrefix("data:") {
                            dataLines.append(String(line.dropFirst(5)).trimmingCharacters(in: .whitespaces))
                            // Unser Backend schickt pro Ereignis genau eine data-Zeile.
                            continuation.yield(SSEEvent(event: event, data: Self.parse(dataLines)))
                            dataLines = []
                            event = "message"
                        }
                    }
                    if !dataLines.isEmpty { continuation.yield(SSEEvent(event: event, data: Self.parse(dataLines))) }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    nonisolated private static func parse(_ lines: [String]) -> JSONValue {
        let s = lines.joined(separator: "\n")
        guard let d = s.data(using: .utf8) else { return .string(s) }
        return (try? JSONDecoder().decode(JSONValue.self, from: d)) ?? .string(s)
    }

    /// Datei hochladen (multipart). `save` legt sie zusätzlich in StrawCloud ab.
    func upload(_ data: Data, name: String, mime: String, save: Bool = false, folder: String = "") async throws -> JSONValue {
        var r = request("upload")
        let boundary = "SM-\(UUID().uuidString)"
        r.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var body = Data()
        func field(_ n: String, _ v: String) {
            body.append("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(n)\"\r\n\r\n\(v)\r\n".data(using: .utf8)!)
        }
        field("save", save ? "true" : "false")
        if !folder.isEmpty { field("folder", folder) }
        let safe = name.replacingOccurrences(of: "\"", with: "")
        body.append("--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(safe)\"\r\nContent-Type: \(mime)\r\n\r\n".data(using: .utf8)!)
        body.append(data)
        body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
        r.httpBody = body
        let (resData, response) = try await session.data(for: r)
        try check(resData, response)
        return (try? JSONDecoder().decode(JSONValue.self, from: resData)) ?? .null
    }

    // MARK: Öffentliche Endpunkte

    func publicJSON(_ path: String) async throws -> JSONValue {
        let url = API.baseURL.appendingPathComponent("api/public/\(path)")
        let (data, response) = try await session.data(from: url)
        try check(data, response)
        return (try? JSONDecoder().decode(JSONValue.self, from: data)) ?? .null
    }

    // MARK: Anmeldung (Base44-Auth der App)

    func auth(_ path: String, _ body: [String: Any]) async throws -> JSONValue {
        var r = URLRequest(url: API.authBase.appendingPathComponent(path))
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue(API.appId, forHTTPHeaderField: "X-App-Id")
        r.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await session.data(for: r)
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            let json = (try? JSONDecoder().decode(JSONValue.self, from: data)) ?? .null
            let raw = json["detail"].string ?? json["message"].string ?? "Fehler \(http.statusCode)"
            throw APIError(status: http.statusCode, message: AuthText.german(raw), code: "auth")
        }
        return (try? JSONDecoder().decode(JSONValue.self, from: data)) ?? .null
    }
}

/// Übersetzt die englischen Meldungen der Anmeldung.
enum AuthText {
    static func german(_ s: String) -> String {
        let l = s.lowercased()
        if l.contains("invalid email or password") { return "E-Mail oder Passwort ist falsch." }
        if l.contains("already") && l.contains("exist") { return "Für diese E-Mail gibt es schon ein Konto. Melde dich an." }
        if l.contains("verif") && l.contains("code") { return "Der Code stimmt nicht oder ist abgelaufen." }
        if l.contains("password") && l.contains("short") { return "Das Passwort ist zu kurz (mindestens 8 Zeichen)." }
        if l.contains("not verified") { return "Bitte bestätige zuerst deine E-Mail-Adresse." }
        if l.contains("too many") { return "Zu viele Versuche. Bitte warte kurz." }
        return s
    }
}
