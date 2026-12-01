// Models.swift – Datenmodelle der App (alle Codable, stabile IDs für Abwärtskompatibilität).

import Foundation

// MARK: - Modelle & Anbieter

enum ProviderKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case openai, anthropic, gemini, xai, mistral, openrouter, groq, deepseek
    // Neu in 1.3 – alle OpenAI-kompatibel
    case cerebras, together, fireworks, perplexity, moonshot, qwen, zai, huggingface, nvidia
    case ollama, lmstudio, custom

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .openai: return "OpenAI"
        case .anthropic: return "Anthropic"
        case .gemini: return "Google Gemini"
        case .xai: return "xAI"
        case .mistral: return "Mistral"
        case .openrouter: return "OpenRouter"
        case .groq: return "Groq"
        case .deepseek: return "DeepSeek"
        case .cerebras: return "Cerebras"
        case .together: return "Together AI"
        case .fireworks: return "Fireworks AI"
        case .perplexity: return "Perplexity"
        case .moonshot: return "Moonshot (Kimi)"
        case .qwen: return "Qwen (Alibaba Cloud)"
        case .zai: return "Z.ai (GLM)"
        case .huggingface: return "Hugging Face"
        case .nvidia: return "NVIDIA NIM"
        case .ollama: return "Ollama"
        case .lmstudio: return "LM Studio"
        case .custom: return "Eigener Server"
        }
    }

    var defaultBaseURL: String {
        switch self {
        case .openai: return "https://api.openai.com/v1"
        case .anthropic: return "https://api.anthropic.com/v1"
        case .gemini: return "https://generativelanguage.googleapis.com/v1beta"
        case .xai: return "https://api.x.ai/v1"
        case .mistral: return "https://api.mistral.ai/v1"
        case .openrouter: return "https://openrouter.ai/api/v1"
        case .groq: return "https://api.groq.com/openai/v1"
        case .deepseek: return "https://api.deepseek.com/v1"
        case .cerebras: return "https://api.cerebras.ai/v1"
        case .together: return "https://api.together.xyz/v1"
        case .fireworks: return "https://api.fireworks.ai/inference/v1"
        case .perplexity: return "https://api.perplexity.ai"
        case .moonshot: return "https://api.moonshot.ai/v1"
        case .qwen: return "https://dashscope-intl.aliyuncs.com/compatible-mode/v1"
        case .zai: return "https://api.z.ai/api/paas/v4"
        case .huggingface: return "https://router.huggingface.co/v1"
        case .nvidia: return "https://integrate.api.nvidia.com/v1"
        case .ollama: return "http://192.168.0.10:11434/v1"
        case .lmstudio: return "http://192.168.0.10:1234/v1"
        case .custom: return "https://"
        }
    }

    /// Läuft im eigenen Netz und kostet nichts pro Anfrage (Agent darf ohne Nachfrage weiterarbeiten).
    var isSelfHosted: Bool { [.ollama, .lmstudio].contains(self) }

    /// Wire-Format der API.
    var wire: Wire {
        switch self {
        case .anthropic: return .anthropic
        case .gemini: return .gemini
        default: return .openai
        }
    }
    enum Wire { case openai, anthropic, gemini }

    var needsKey: Bool { ![.ollama, .lmstudio].contains(self) }

    var symbol: String {
        switch self {
        case .openai: return "circle.hexagongrid"
        case .anthropic: return "asterisk"
        case .gemini: return "sparkle"
        case .xai: return "xmark"
        case .mistral: return "wind"
        case .openrouter: return "arrow.triangle.branch"
        case .groq: return "bolt"
        case .deepseek: return "water.waves"
        case .cerebras: return "cpu"
        case .together: return "square.stack.3d.up"
        case .fireworks: return "flame"
        case .perplexity: return "magnifyingglass"
        case .moonshot: return "moon"
        case .qwen: return "cloud"
        case .zai: return "z.square"
        case .huggingface: return "face.smiling"
        case .nvidia: return "memorychip"
        case .ollama: return "server.rack"
        case .lmstudio: return "desktopcomputer"
        case .custom: return "link"
        }
    }

    var keyHint: String {
        switch self {
        case .openai: return "sk-…"
        case .anthropic: return "sk-ant-…"
        case .gemini: return "AIza…"
        case .xai: return "xai-…"
        case .openrouter: return "sk-or-…"
        case .groq: return "gsk_…"
        default: return "API-Schlüssel"
        }
    }

    var consoleURL: String? {
        switch self {
        case .openai: return "platform.openai.com/api-keys"
        case .anthropic: return "console.anthropic.com"
        case .gemini: return "aistudio.google.com/apikey"
        case .xai: return "console.x.ai"
        case .mistral: return "console.mistral.ai"
        case .openrouter: return "openrouter.ai/keys"
        case .groq: return "console.groq.com/keys"
        case .deepseek: return "platform.deepseek.com"
        case .cerebras: return "cloud.cerebras.ai"
        case .together: return "api.together.ai"
        case .fireworks: return "fireworks.ai/account/api-keys"
        case .perplexity: return "perplexity.ai/settings/api"
        case .moonshot: return "platform.moonshot.ai"
        case .qwen: return "modelstudio.console.alibabacloud.com"
        case .zai: return "z.ai/manage-apikey"
        case .huggingface: return "huggingface.co/settings/tokens"
        case .nvidia: return "build.nvidia.com"
        default: return nil
        }
    }

    /// Kann Bilder erzeugen (eigene Bild-API).
    var canGenerateImages: Bool { [.openai, .gemini, .xai, .openrouter].contains(self) }
}

struct ProviderConfig: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var kind: ProviderKind
    var name: String
    var baseURL: String
    var enabled: Bool = true
    var models: [String] = []
    var favoriteModels: [String] = []
    var lastChecked: Date? = nil
    var keychainAccount: String { "provider.\(id)" }
}

/// Verweis auf ein konkretes Modell.
struct ModelRef: Codable, Hashable, Sendable {
    static let appleProvider = "apple"
    static let localProvider = "local"

    var providerID: String
    var modelID: String

    static let apple = ModelRef(providerID: appleProvider, modelID: "system")
    var isApple: Bool { providerID == ModelRef.appleProvider }
    var isLocal: Bool { providerID == ModelRef.localProvider }
}

// MARK: - Chats

enum MessageRole: String, Codable, Sendable { case user, assistant, system, tool }

struct Attachment: Codable, Identifiable, Equatable, Sendable {
    enum Kind: String, Codable, Sendable { case image, pdf, text, file }
    var id: String = UUID().uuidString
    var kind: Kind
    var filename: String
    var mime: String
    /// Dateiname im Anhang-Ordner.
    var storedName: String
    var byteSize: Int
    /// Extrahierter Text (PDF, Textdatei, OCR).
    var extractedText: String? = nil
    var pageCount: Int? = nil
    /// Automatische Bildanalyse (Motive, Codes) für Modelle, die keine Bilder sehen können.
    var imageInfo: String? = nil
}

struct ToolCallRecord: Codable, Identifiable, Equatable, Sendable {
    enum Status: String, Codable, Sendable { case pending, running, done, failed }
    var id: String = UUID().uuidString
    var name: String
    var arguments: String
    var result: String = ""
    var status: Status = .running
    var startedAt: Date = Date()
    var finishedAt: Date? = nil
}

struct MessageStats: Codable, Equatable, Sendable {
    var inputTokens: Int? = nil
    var outputTokens: Int? = nil
    var tokensPerSecond: Double? = nil
    var seconds: Double? = nil
}

struct Message: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var role: MessageRole
    var text: String
    var reasoning: String? = nil
    var attachments: [Attachment] = []
    /// IDs erzeugter Bilder (GeneratedImage.id)
    var imageIDs: [String] = []
    /// IDs erzeugter Dateien (GeneratedFile.id) – optional, damit ältere Chats weiter laden.
    var fileIDs: [String]? = nil
    var toolCalls: [ToolCallRecord] = []
    var createdAt: Date = Date()
    var modelLabel: String? = nil
    var modelRef: ModelRef? = nil
    var stats: MessageStats? = nil
    var error: String? = nil
    /// frühere Varianten (Neu generieren)
    var alternatives: [String] = []
    var chainRun: ChainRun? = nil
    var feedback: Int = 0
    /// Wie lange das Modell vor der Antwort nachgedacht hat (Sekunden).
    var thoughtSeconds: Double? = nil
}

struct Conversation: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var title: String = "Neuer Chat"
    var createdAt: Date = Date()
    var updatedAt: Date = Date()
    var pinned: Bool = false
    var model: ModelRef? = nil
    var messages: [Message] = []
    var activeSkillIDs: [String] = []
    var systemOverride: String? = nil
    var titleGenerated: Bool = false
    var archived: Bool = false
    var folder: String? = nil
    /// Privater Chat: wird nicht gespeichert und nutzt keine Erinnerung.
    var incognito: Bool? = nil
    var isIncognito: Bool { incognito == true }
    /// Zusammenfassung älterer Nachrichten für kleine Modelle (automatische Kontext-Verdichtung).
    var contextSummary: String? = nil
    /// Wie viele Nachrichten am Anfang die Zusammenfassung ersetzt.
    var contextSummaryCount: Int? = nil

    var preview: String {
        let last = messages.last { ($0.role == .user || $0.role == .assistant) && !$0.text.isEmpty }
        var t = String((last?.text ?? "").prefix(220))
        for token in ["**", "__", "`", "#", "> ", "|"] { t = t.replacingOccurrences(of: token, with: "") }
        t = t.replacingOccurrences(of: "\n", with: " ")
        return String(t.trimmingCharacters(in: .whitespaces).prefix(140))
    }
}

// MARK: - Erinnerung, Skills, Ketten

struct MemoryItem: Codable, Identifiable, Equatable, Sendable {
    enum Source: String, Codable, Sendable { case user, assistant, automatic }
    var id: String = UUID().uuidString
    var text: String
    var createdAt: Date = Date()
    var updatedAt: Date = Date()
    var enabled: Bool = true
    var source: Source = .user
    var category: String? = nil
}

struct Skill: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var name: String
    var icon: String
    var summary: String
    var instructions: String
    var builtIn: Bool = false
    var enabled: Bool = true
    var createdAt: Date = Date()
}

struct ChainStep: Codable, Identifiable, Equatable, Sendable {
    /// text = Sprachmodell, image = Bild, agent = Agent mit Werkzeugen, file = Ergebnis als Datei speichern, svg = SVG-Grafik
    enum Kind: String, Codable, CaseIterable, Sendable { case text, image, agent, file, svg }
    enum ModelHint: String, Codable, CaseIterable, Sendable { case current, fast, smart, local, apple }
    var id: String = UUID().uuidString
    var title: String
    var kind: Kind = .text
    var model: ModelHint = .current
    var specificModel: ModelRef? = nil
    var prompt: String
    /// Nur für Dateischritte: Format der Datei (txt, md, csv, json, html, pdf). Der Titel ist der Dateiname.
    var fileFormat: String? = nil
}

/// Wiederkehrende Ausführung einer Kette: Lotse erinnert zur eingestellten Zeit, ein Tipp startet die Kette.
struct ChainSchedule: Codable, Equatable, Sendable {
    var hour: Int
    var minute: Int
    /// 1 = Sonntag … 7 = Samstag (Kalender-Wochentage); leer = täglich
    var weekdays: [Int] = []
    /// Eingabe, mit der die Kette startet
    var input: String
}

struct Chain: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var name: String
    var icon: String
    var summary: String
    var steps: [ChainStep]
    var builtIn: Bool = false
    var createdAt: Date = Date()
    var schedule: ChainSchedule? = nil
}

struct ChainRun: Codable, Equatable, Sendable {
    struct StepResult: Codable, Equatable, Sendable {
        var stepID: String
        var title: String
        var output: String = ""
        var imageID: String? = nil
        var fileID: String? = nil
        var modelLabel: String? = nil
        var status: ToolCallRecord.Status = .running
    }
    var chainID: String
    var chainName: String
    var input: String
    var steps: [StepResult]
}

// MARK: - Bilder & lokale Modelle

struct GeneratedImage: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var prompt: String
    var provider: String
    var style: String? = nil
    var storedName: String
    var createdAt: Date = Date()
    var conversationID: String? = nil
    var width: Int = 0
    var height: Int = 0
}

struct LocalModelEntry: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var displayName: String
    var filename: String
    var sizeBytes: Int
    var sourceURL: String? = nil
    var catalogID: String? = nil
    var addedAt: Date = Date()
    var architecture: String = ""
    var quantization: String = ""
    var family: String = ""
    var contextTrain: Int = 0
    var supportsTools: Bool = false
    var supportsThinking: Bool = false
    /// 1.4: „llama“ = läuft über llama.cpp, nil = eigene Engine (optional, damit alte Speicherstände laden)
    var engine: String? = nil
    /// 1.4: Chat-Vorlage (ChatFamily.rawValue) für llama.cpp
    var templateFamily: String? = nil

    var usesLlama: Bool { engine == "llama" }
    var engineLabel: String { usesLlama ? "llama.cpp" : "Lotse-Engine" }
}

// MARK: - Einstellungen

enum ImageEngine: String, Codable, CaseIterable, Identifiable, Sendable {
    case apple, local, openai, gemini, xai, openrouter
    var id: String { rawValue }
    var displayName: String {
        switch self {
        case .apple: return "Image Playground (auf dem Gerät)"
        case .local: return "Lokales Bildmodell (Stable Diffusion)"
        case .openai: return "OpenAI"
        case .gemini: return "Google Gemini"
        case .xai: return "xAI Grok"
        case .openrouter: return "OpenRouter"
        }
    }
    var shortName: String {
        switch self {
        case .apple: return "Auf dem Gerät"
        case .local: return "Lokal"
        case .openai: return "OpenAI"
        case .gemini: return "Gemini"
        case .xai: return "Grok"
        case .openrouter: return "OpenRouter"
        }
    }
    var symbol: String {
        switch self {
        case .apple: return "apple.image.playground"
        case .local: return "cpu"
        case .openai, .gemini, .xai, .openrouter: return "cloud"
        }
    }
}

enum ResponseLength: String, Codable, CaseIterable, Identifiable, Sendable {
    case short, balanced, detailed
    var id: String { rawValue }
    var label: String {
        switch self {
        case .short: return "Knapp"
        case .balanced: return "Ausgewogen"
        case .detailed: return "Ausführlich"
        }
    }
}

enum ToneStyle: String, Codable, CaseIterable, Identifiable, Sendable {
    case natural, friendly, professional, direct, playful
    var id: String { rawValue }
    var label: String {
        switch self {
        case .natural: return "Natürlich"
        case .friendly: return "Freundlich"
        case .professional: return "Professionell"
        case .direct: return "Direkt"
        case .playful: return "Locker"
        }
    }
}

/// Einstellungen der dauerhaften Modellkette (Stufe 1 plant, Stufe 2 antwortet).
struct AutoChainSettings: Codable, Equatable, Sendable {
    /// An = jede Nutzernachricht läuft automatisch durch die Kette.
    var enabled = false
    /// Modell für Stufe 1 (Planer); nil = schnelles Modell.
    var planner: ModelRef? = nil
    /// Modell für Stufe 2 (Antwort); nil = Modell des Chats.
    var answerer: ModelRef? = nil
    var plannerThinking = true
    var answererThinking = false
    /// Stufe 1 darf Dateien (Plan, Auszüge, Daten) für Stufe 2 anlegen.
    var plannerFiles = true
}

/// Voreinstellungen für den Agent-Modus.
struct AgentDefaults: Codable, Equatable, Sendable {
    /// Höchstzahl Runden eines Agent-Laufs.
    var maxRounds = 300
    /// Cloud-Modelle: nach so vielen Runden fragt der Agent, ob er weitermachen darf (Kosten).
    var approvalEvery = 10
    /// Höchstzahl Werkzeugaufrufe innerhalb einer Runde.
    var toolCallsPerRound = 14
    /// Bildschirm bleibt an, solange ein Agent arbeitet und Lotse offen ist.
    var keepAwake = true
    /// Offline-Agenten nach einem Neustart der App von selbst fortsetzen.
    var autoResumeOffline = true
    /// Kontextlänge für lokale Modelle im Agent-Modus (Token).
    var localContext = 8192
    /// Alle so viele Runden einen Schnappschuss des Arbeitsordners anlegen.
    var checkpointEvery = 10
    /// Mitteilung, wenn ein Agent fertig ist, fragt oder auf Freigabe wartet.
    var notify = true
    /// 1.4: Agent arbeitet weiter, wenn Lotse in den Hintergrund geht (iOS 26, mit Fortschritt im System)
    var backgroundWork = true
}

struct AppSettings: Codable, Equatable, Sendable {
    var onboardingDone = false
    /// 1.4: Farbschema
    var appearance = AppearanceSettings()
    var userName = ""
    var aboutMe = ""
    var customStyle = ""
    var assistantName = "Lotse"
    var tone: ToneStyle = .natural
    var length: ResponseLength = .balanced
    var language = "Deutsch"
    var defaultModel: ModelRef? = nil
    var fastModel: ModelRef? = nil
    var smartModel: ModelRef? = nil
    var memoryEnabled = true
    var autoMemory = false
    var toolsEnabled = true
    var webFetchEnabled = false
    var imageEngine: ImageEngine = .apple
    var imageModelOpenAI = "gpt-image-2"
    var imageModelGemini = "gemini-3.1-flash-image"
    var imageModelXAI = "grok-imagine-image"
    var imageModelOpenRouter = "google/gemini-3.1-flash-image-preview"
    var appleImageStyle = "illustration"
    /// Aktives lokales Bildmodell (ID aus LocalImageCatalog)
    var localImageModel = "sd15"
    var enhanceImagePrompts = true
    var codeRunEnabled = true
    var agentMaxSteps = 8
    var notifyWhenDone = true
    /// Always-on-Modellkette: jede Nachricht läuft über Planer → Antwortmodell.
    var autoChain = AutoChainSettings()
    /// Python auf dem Gerät (Pyodide/WebAssembly, ohne Netz).
    var pythonEnabled = true
    /// Werkzeuge pro Nachricht automatisch passend auswählen (wichtig für kleine Modelle).
    var autoToolSelection = true
    /// Lange Chats für kleine Modelle automatisch zusammenfassen statt abzuschneiden.
    var compactLongChats = true
    /// Agent-Modus
    var agent = AgentDefaults()
    var temperature: Double = 0.7
    var maxOutputTokens = 4096
    var reasoningDefault = false
    var localContext = 4096
    var localUseGPU = true
    var localThinking = false
    var localTools = true
    var localSampling = SamplingParams()
    var haptics = true
    var streamingAnimation = true
    var showTokenStats = false
    var sendWithReturn = false
    /// 1.4: Schriftgröße der App (klein, standard, gross, sehrgross)
    var textSize = "standard"
    var titleAuto = true
    var suggestFollowUps = true
    var speechVoice: String? = nil
    var speechRate: Double = 0.5
    var dictationLocale = "de-DE"
    var advancedSystemPrompt: String? = nil
    var appLock = false
}
