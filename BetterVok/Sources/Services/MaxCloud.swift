import Foundation
import Combine

// ============================================================================
// Max-Guthaben: Claude, ChatGPT und ElevenLabs (Stimme und Spracherkennung) direkt in der App, ohne eigenen Schlüssel.
// Wie es geht: Die App spricht mit EINEM Server (server/max-proxy). Dort liegen die Schlüssel, nicht in der App.
// Als Ausweis schickt die App die signierte StoreKit-Transaktion des Max-Abos (JWS). Der Server prüft Apples Signatur,
// Produkt und Ablaufdatum und zählt das Monats-Guthaben. Ohne Server-Adresse (Info.plist: BVMaxCloudURL) bleibt alles wie vorher
// mit eigenem Schlüssel; die Oberfläche sagt das offen.
// ============================================================================

/// Welches Modell das Max-Guthaben benutzt. Die App sendet nur den neutralen Namen; welches echte Modell dahinter steckt, stellt der Server ein.
enum MaxModel: String, CaseIterable, Identifiable, Codable {
    case claude, gpt
    var id: String { rawValue }
    var title: String { return self == .claude ? "Claude" : "ChatGPT" }
    var logicalName: String { return self == .claude ? "max-claude" : "max-gpt" }
    var provider: BYOKProvider { return self == .claude ? .anthropic : .openai }
}

/// Verbrauch im laufenden Monat (vom Server).
struct MaxUsage: Equatable {
    var month: String = ""
    var chatUsed = 0, chatLimit = 0
    var ttsUsed = 0, ttsLimit = 0
    var sttUsed = 0, sttLimit = 0

    static func fraction(_ used: Int, _ limit: Int) -> Double { return limit <= 0 ? 0 : min(1, Double(used) / Double(limit)) }
    var chatFraction: Double { return Self.fraction(chatUsed, chatLimit) }
    var ttsFraction: Double { return Self.fraction(ttsUsed, ttsLimit) }
    var sttFraction: Double { return Self.fraction(sttUsed, sttLimit) }

    static func parse(_ data: Data) -> MaxUsage? {
        guard let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let used = o["used"] as? [String: Any], let lim = o["limits"] as? [String: Any] else { return nil }
        func n(_ d: [String: Any], _ k: String) -> Int { return (d[k] as? NSNumber)?.intValue ?? 0 }
        return MaxUsage(month: (o["month"] as? String) ?? "",
                        chatUsed: n(used, "chatTokens"), chatLimit: n(lim, "chatTokens"),
                        ttsUsed: n(used, "ttsChars"), ttsLimit: n(lim, "ttsChars"),
                        sttUsed: n(used, "sttSeconds"), sttLimit: n(lim, "sttSeconds"))
    }
}

enum MaxCloudError: LocalizedError {
    case notReady, http(Int, String), empty
    var errorDescription: String? {
        switch self {
        case .notReady: return "Das Max-Guthaben ist noch nicht eingerichtet."
        case .http(let c, let s):
            switch c {
            case 401, 403: return "Dein Max-Abo konnte nicht bestätigt werden. Öffne Upgrade und tippe auf „Käufe wiederherstellen“."
            case 402, 429: return "Dein Max-Guthaben für diesen Monat ist aufgebraucht."
            default: return "Der Max-Server hat nicht geantwortet (\(c))" + (s.isEmpty ? "." : ": \(s)")
            }
        case .empty: return "Der Max-Server hat nichts geliefert."
        }
    }
}

@MainActor
final class MaxCloud: ObservableObject {
    static let shared = MaxCloud()

    /// Signierte Transaktion des Max-Abos (leer = kein echtes Abo, z. B. nur Testzugang).
    @Published private(set) var token = ""
    @Published private(set) var usage: MaxUsage? = nil
    @Published private(set) var lastError: String? = nil

    /// Adresse des Max-Servers aus der Info.plist (BVMaxCloudURL), ohne „/“ am Ende. Leer = nicht eingerichtet.
    nonisolated static var baseURL: String {
        let raw = (Bundle.main.object(forInfoDictionaryKey: "BVMaxCloudURL") as? String) ?? ""
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while s.hasSuffix("/") { s.removeLast() }
        return s.hasPrefix("https://") ? s : ""
    }

    var isConfigured: Bool { return !Self.baseURL.isEmpty }
    /// Server eingerichtet UND echtes Max-Abo vorhanden.
    var isReady: Bool { return (isConfigured && !token.isEmpty) || AdminSettings.shared.hasAnyKey }

    func setToken(_ jws: String) {
        if token != jws { token = jws }
        if jws.isEmpty { usage = nil }
    }

    private static let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 60
        c.timeoutIntervalForResource = 120
        return URLSession(configuration: c)
    }()

    // MARK: Chat (Claude / ChatGPT) über die vorhandene BYOK-Schicht

    /// Engine für Claude oder ChatGPT mit dem Max-Guthaben. nil, wenn nicht bereit.
    func engine(_ m: MaxModel) -> ByokEngine? {
        // Admin-Schlüssel dieses Geräts gehen vor: direkt zum Anbieter
        if let key = AdminSettings.shared.key(m == .claude ? .anthropic : .openai) {
            return ByokEngine(provider: m.provider, apiKey: key, baseURL: ByokDefaults.baseURL(for: m.provider),
                              model: AdminSettings.shared.model(for: m) ?? ByokDefaults.defaultModel(for: m.provider), vision: true)
        }
        guard isConfigured, !token.isEmpty else { return nil }
        return ByokEngine(provider: m.provider, apiKey: token, baseURL: Self.baseURL + "/v1", model: m.logicalName, vision: true)
    }

    // MARK: Anfragen

    private func request(_ path: String, method: String = "GET", body: Data? = nil, contentType: String? = nil, query: [String: String] = [:], timeout: TimeInterval = 60) throws -> URLRequest {
        guard isConfigured, !token.isEmpty else { throw MaxCloudError.notReady }
        var comps = URLComponents(string: Self.baseURL + path)
        if !query.isEmpty { comps?.queryItems = query.map { URLQueryItem(name: $0.key, value: $0.value) } }
        guard let url = comps?.url else { throw MaxCloudError.notReady }
        var r = URLRequest(url: url)
        r.httpMethod = method
        r.timeoutInterval = timeout
        r.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        if let ct = contentType { r.setValue(ct, forHTTPHeaderField: "Content-Type") }
        r.httpBody = body
        return r
    }

    private func perform(_ r: URLRequest) async throws -> Data {
        let (data, resp) = try await Self.session.data(for: r)
        guard let http = resp as? HTTPURLResponse else { throw MaxCloudError.empty }
        if !(200..<300).contains(http.statusCode) {
            var msg = ""
            if let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                if let e = o["error"] as? [String: Any], let m = e["message"] as? String { msg = m }
                else if let m = o["error"] as? String { msg = m }
            }
            lastError = MaxCloudError.http(http.statusCode, msg).errorDescription
            throw MaxCloudError.http(http.statusCode, msg)
        }
        lastError = nil
        return data
    }

    /// Verbrauch laden (für die Anzeige „Dein Guthaben“).
    func refreshUsage() async {
        guard isConfigured, !token.isEmpty else { return }
        do {
            let d = try await perform(try request("/v1/usage"))
            if let u = MaxUsage.parse(d) { usage = u }
        } catch {}
    }

    // MARK: Stimme (ElevenLabs über den Server)

    /// Text → MP3. voice = ElevenLabs-Stimmen-ID oder leer (der Server wählt zur Sprache eine passende).
    func speech(text: String, voice: String, lang: String?) async throws -> Data {
        if let key = AdminSettings.shared.key(.elevenlabs) {
            let v = AdminSettings.shared.voice.isEmpty ? voice : AdminSettings.shared.voice
            guard !v.isEmpty else { throw MaxCloudError.notReady }
            let out = try await CloudVoice.elevenLabs(text, voice: v, key: key)
            if out.isEmpty { throw MaxCloudError.empty }
            return out
        }
        var body: [String: Any] = ["text": text]
        if !voice.isEmpty { body["voice"] = voice }
        if let l = lang, !l.isEmpty { body["lang"] = l }
        let data = try JSONSerialization.data(withJSONObject: body)
        let out = try await perform(try request("/v1/tts", method: "POST", body: data, contentType: "application/json", timeout: 45))
        if out.isEmpty { throw MaxCloudError.empty }
        Task { await self.refreshUsage() }
        return out
    }

    /// Verfügbare Stimmen (ElevenLabs-Konto des Servers): [(id, name)].
    func voices() async -> [(id: String, name: String)] {
        guard let d = try? await perform(try request("/v1/voices")),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let list = o["voices"] as? [[String: Any]] else { return [] }
        return list.compactMap { v in
            guard let id = v["id"] as? String, let name = v["name"] as? String else { return nil }
            return (id, name)
        }
    }

    // MARK: Spracherkennung (ElevenLabs Scribe über den Server)

    /// Aufnahme → Text. contentType z. B. „audio/wav“ oder „audio/m4a“. lang = BCP-47 wie „de-DE“, „la“, „en-GB“ (leer = automatisch).
    func transcribe(audio: Data, contentType: String, lang: String?) async throws -> String {
        var q: [String: String] = [:]
        if let l = lang, !l.isEmpty { q["lang"] = l }
        let out = try await perform(try request("/v1/stt", method: "POST", body: audio, contentType: contentType, query: q, timeout: 60))
        guard let o = try? JSONSerialization.jsonObject(with: out) as? [String: Any], let t = o["text"] as? String else { throw MaxCloudError.empty }
        Task { await self.refreshUsage() }
        return t.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
