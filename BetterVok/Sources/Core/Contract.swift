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
    init(_ role: Role, _ content: String) { self.role = role; self.content = content }
}

enum BYOKProvider: String, Codable, CaseIterable, Identifiable {
    case anthropic, openai, gemini
    var id: String { rawValue }
    var title: String {
        switch self { case .anthropic: return "Anthropic (Claude)"; case .openai: return "OpenAI"; case .gemini: return "Google Gemini" }
    }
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
    /// Ganze Antwort auf einmal.
    func generate(_ messages: [ChatMessage], maxTokens: Int) async throws -> String
    /// Antwort Stück für Stück (für Chat). Jedes Element ist ein NEUES Textstück (kein Gesamttext).
    func stream(_ messages: [ChatMessage], maxTokens: Int) -> AsyncThrowingStream<String, Error>
}

enum ModelState: Equatable {
    case notDownloaded
    case downloading(Double)   // 0...1
    case ready
    case failed(String)
}

/// Von der KI-Schicht (Agent A) bereitgestellt, von der UI (Agent B) benutzt.
/// Konkrete Klasse heißt `EngineStore` und erfüllt dieses Protokoll (siehe AI/EngineStore.swift).
@MainActor
protocol EngineProviding: ObservableObject {
    var selected: EngineKind { get set }
    var modelStates: [EngineKind: ModelState] { get }
    var appleIntelligenceAvailable: Bool { get }
    var byokProvider: BYOKProvider { get set }
    var hasByokKey: Bool { get }
    func setByokKey(_ key: String, for provider: BYOKProvider)
    func clearByokKey(for provider: BYOKProvider)
    func download(_ kind: EngineKind)          // startet Download, aktualisiert modelStates
    func cancelDownload(_ kind: EngineKind)
    func deleteModel(_ kind: EngineKind)
    /// Engine für die aktuelle Auswahl, nil wenn nicht benutzbar (nicht geladen / kein Schlüssel / nicht verfügbar).
    func currentEngine() -> LLMEngine?
    /// Beste verfügbare Engine als Rückfall (Apple → geladenes Modell → BYOK), nil wenn keine.
    func bestAvailableEngine() -> LLMEngine?
}

// ---------------------------------------------------------------- Lerninhalt

struct VocabItem: Codable, Hashable, Identifiable {
    var id = UUID()
    var term: String
    var translation: String
}

enum ExerciseKind: String, Codable {
    case multipleChoice   // prompt, options (4), answer = richtige Option
    case typeAnswer       // prompt, answer (Tippen)
    case match            // pairs: [[links, rechts]] (4 Paare)
    case buildSentence    // prompt (Übersetzung), words = Wörter gemischt, answer = richtiger Satz
}

struct Exercise: Codable, Identifiable, Hashable {
    var id = UUID()
    var kind: ExerciseKind
    var prompt: String
    var options: [String] = []
    var answer: String = ""
    var pairs: [[String]] = []
    var words: [String] = []
    var hint: String? = nil
}

struct Lesson: Codable, Identifiable, Hashable {
    var id = UUID()
    var title: String
    var exercises: [Exercise]
}

struct Course: Codable, Identifiable, Hashable {
    var id = UUID()
    var title: String
    var subject: String        // z. B. "Englisch", "Geschichte"
    var vocab: [VocabItem]     // Grundlage der Lektionen
    var lessons: [Lesson]
    var createdAt = Date()
}

struct UserProfile: Codable, Equatable {
    var firstName = ""
    var lastName = ""
    var age = 0
    var onboardingDone = false
    var chosenMemory: EngineKind? = nil   // Antwort auf "besseres Gedächtnis importieren?"
}

/// Von der KI-Schicht (Agent A): macht aus Thema/Text Vokabeln und Kurzantworten.
/// Konkrete Struktur `LessonAI` (AI/LessonAI.swift).
struct LessonAIResult { var vocab: [VocabItem] }
protocol LessonAIProviding {
    /// Erzeugt `count` Vokabelpaare zu einem Thema (JSON-robust geparst; wirft bei komplett unbrauchbarer Antwort).
    func makeVocab(topic: String, subject: String, level: String, count: Int, engine: LLMEngine) async throws -> [VocabItem]
    /// Erklärt/antwortet kurz auf Deutsch (Tutor).
    func explain(_ question: String, context: String, engine: LLMEngine) async throws -> String
    /// Liest Vokabeln aus erkanntem Text (OCR-Zeilen "term - übersetzung" o. ä.) und säubert sie.
    func parseVocab(fromText text: String, engine: LLMEngine?) async -> [VocabItem]
}
