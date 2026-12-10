import Foundation

// ============================================================================
// Verbindung für Rangliste und Codes. Die Adresse steht in der Info.plist (BVBackendURL); leer = noch nicht eingerichtet,
// dann sagt die Oberfläche „bald verfügbar“. Es gibt keine Konten: ein Gerät wird über seine zufällige Kennung erkannt.
// Alle Anfragen sind JSON per POST. Fehlertexte sind deutsch und erwähnen nie den Dienst dahinter.
// ============================================================================

enum BackendError: LocalizedError {
    case notReady, offline, failed
    var errorDescription: String? {
        switch self {
        case .notReady: return "Das ist bald verfügbar."
        case .offline: return "Keine Verbindung. Prüfe dein Netz und versuche es noch einmal."
        case .failed: return "Das hat gerade nicht geklappt. Versuche es später noch einmal."
        }
    }
}

enum BackendClient {
    /// Adresse ohne „/“ am Ende; leer, wenn nicht eingerichtet oder nicht https.
    nonisolated static var baseURL: String {
        let raw = (Bundle.main.object(forInfoDictionaryKey: "BVBackendURL") as? String) ?? ""
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while s.hasSuffix("/") { s.removeLast() }
        return s.hasPrefix("https://") ? s : ""
    }

    nonisolated static var isConfigured: Bool { return !baseURL.isEmpty }

    private static let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 15
        c.timeoutIntervalForResource = 30
        return URLSession(configuration: c)
    }()

    /// POST {baseURL}/{name} mit JSON. Gibt das JSON-Objekt der Antwort zurück (auch bei Fehlern des Dienstes, die als {"ok":false,"error":…} kommen).
    static func post(_ name: String, _ body: [String: Any]) async throws -> [String: Any] {
        guard isConfigured, let url = URL(string: baseURL + "/" + name) else { throw BackendError.notReady }
        var r = URLRequest(url: url)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try? JSONSerialization.data(withJSONObject: body)
        do {
            let (data, resp) = try await session.data(for: r)
            guard let http = resp as? HTTPURLResponse else { throw BackendError.failed }
            let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            if let o = obj, (200..<300).contains(http.statusCode) || o["error"] != nil { return o }
            throw BackendError.failed
        } catch let e as BackendError {
            throw e
        } catch {
            throw BackendError.offline
        }
    }
}
