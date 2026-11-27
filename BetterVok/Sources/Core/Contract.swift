import Foundation
import Combine

// ============================================================================
// GEMEINSAMER VERTRAG zwischen KI-Schicht (Sources/AI) und App/UI (Sources/UI, Features).
// Diese Datei wird von keinem Agenten verändert. Alles hier ist Swift 5-Modus, iOS 17+.
// ============================================================================

/// Welche Engine Antworten erzeugt.
enum EngineKind: String, Codable, CaseIterable, Identifiable {
    case apple        // Apple Intelligence (FoundationModels, iOS 26+, nur auf unterstützten Geräten)
    case gemma3_1b    // lokal, per MLX, ~0,7 GB Download (mlx-community/gemma-3-1b-it-qat-4bit)
    case qwen3_0_6b   // lokal, per MLX, ~0,4 GB Download (mlx-community/Qwen3-0.6B-4bit)
    case byok         // eigener API-Schlüssel (Anthropic / OpenAI / Gemini)

    var id: String { rawValue }
    var title: String {
        switch self {
        case .apple: return "Apple Intelligence"
        case .gemma3_1b: return "Gemma 3 · 1B"
        case .qwen3_0_6b: return "Qwen3 · 0,6B"
        case .byok: return "Eigener Schlüssel"
        }
    }
    var isLocalDownload: Bool { self == .gemma3_1b || self == .qwen3_0_6b }
}

struct ChatMessage: Codable, Hashable {
    enum Role: String, Codable { case system, user, assistant }
    var role: Role
    var content: String
    /// Optionale Bilder (JPEG-Daten) zu dieser Nachricht. Engines ohne Bildverständnis ignorieren sie
    /// (der Dienst-Layer macht dann vorher Texterkennung, siehe AIServices).
    var images: [Data] = []
    init(_ role: Role, _ content: String, images: [Data] = []) { self.role = role; self.content = content; self.images = images }
}

/// Alle Anbieter für „Eigener Schlüssel“. Alle außer anthropic und gemini sprechen das OpenAI-kompatible Chat-Format.
enum BYOKProvider: String, Codable, CaseIterable, Identifiable {
    case anthropic, openai, gemini, mistral, groq, deepseek, xai, openrouter, together, perplexity, fireworks, ollama, lmstudio, custom
    var id: String { rawValue }
    var title: String {
        switch self {
        case .anthropic: return "Anthropic (Claude)"
        case .openai: return "OpenAI"
        case .gemini: return "Google Gemini"
        case .mistral: return "Mistral"
        case .groq: return "Groq"
        case .deepseek: return "DeepSeek"
        case .xai: return "xAI (Grok)"
        case .openrouter: return "OpenRouter"
        case .together: return "Together AI"
        case .perplexity: return "Perplexity"
        case .fireworks: return "Fireworks AI"
        case .ollama: return "Ollama (im WLAN)"
        case .lmstudio: return "LM Studio (im WLAN)"
        case .custom: return "Eigener Endpunkt (OpenAI-kompatibel)"
        }
    }
    /// Braucht einen API-Schlüssel? (Ollama/LM Studio meist nicht.)
    var needsKey: Bool { self != .ollama && self != .lmstudio }
}

enum EngineError: LocalizedError {
    case notAvailable(String)
    case notDownloaded
    case noKey
    case badResponse(String)
    case network(String)
    var errorDescription: String? {
        switch self {
        case .notAvailable(let s): return s
        case .notDownloaded: return "Das Modell ist noch nicht geladen. Öffne Einstellungen → KI-Modell."
        case .noKey: return "Es ist kein API-Schlüssel gespeichert."
        case .badResponse(let s): return "Unerwartete Antwort: \(s)"
        case .network(let s): return "Netzwerkfehler: \(s)"
        }
    }
}

/// Eine KI-Engine. Alle Engines (Apple, MLX, BYOK) implementieren das.
protocol LLMEngine {
    var kind: EngineKind { get }
    /// true, wenn die Engine ChatMessage.images wirklich versteht (Cloud-Modelle mit Bild-Eingabe).
    var supportsVision: Bool { get }
    /// Ganze Antwort auf einmal.
    func generate(_ messages: [ChatMessage], maxTokens: Int) async throws -> String
    /// Antwort Stück für Stück. Jedes Element ist ein NEUES Textstück (kein Gesamttext). Echtes Streaming wo der Anbieter es kann.
    func stream(_ messages: [ChatMessage], maxTokens: Int) -> AsyncThrowingStream<String, Error>
}

enum ModelState: Equatable {
    case notDownloaded
    case downloading(Double)   // 0...1
    case ready
    case failed(String)
}

/// Einstellungen je BYOK-Anbieter (persistiert vom EngineStore; der Schlüssel liegt NUR in der Keychain).
struct ProviderConfig: Equatable {
    var provider: BYOKProvider
    var baseURL: String        // z. B. https://api.openai.com/v1 (bei ollama/lmstudio/custom vom Nutzer eingetragen)
    var model: String          // Modellname, vom Nutzer änderbar
    var hasKey: Bool
    var supportsVision: Bool   // Annahme je Anbieter/Modell, vom Nutzer überschreibbar
}

/// Von der KI-Schicht (Agent A) bereitgestellt, von der UI (Agent B) benutzt. Konkrete Klasse: `EngineStore`.
@MainActor
protocol EngineProviding: ObservableObject {
    var selected: EngineKind { get set }
    var modelStates: [EngineKind: ModelState] { get }
    var appleIntelligenceAvailable: Bool { get }
    var byokProvider: BYOKProvider { get set }
    var hasByokKey: Bool { get }                       // Schlüssel für den gewählten Anbieter vorhanden (oder nicht nötig)
    func config(for provider: BYOKProvider) -> ProviderConfig
    func setByokKey(_ key: String, for provider: BYOKProvider)
    func clearByokKey(for provider: BYOKProvider)
    func setModel(_ model: String, for provider: BYOKProvider)
    func setBaseURL(_ url: String, for provider: BYOKProvider)
    func setVision(_ on: Bool, for provider: BYOKProvider)
    /// Schickt eine winzige Testanfrage; liefert nil bei Erfolg, sonst eine deutsche Fehlermeldung.
    func testConnection(_ provider: BYOKProvider) async -> String?
    /// Fragt die Modellliste des Anbieters ab (GET /models), leer bei Fehler.
    func fetchModels(_ provider: BYOKProvider) async -> [String]
    func download(_ kind: EngineKind)
    func cancelDownload(_ kind: EngineKind)
    func deleteModel(_ kind: EngineKind)
    func currentEngine() -> LLMEngine?
    func bestAvailableEngine() -> LLMEngine?
    /// Beste Engine, die Bilder versteht (nur BYOK mit Vision), sonst nil.
    func visionEngine() -> LLMEngine?
}
