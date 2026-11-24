// ModelCatalog.swift – empfohlene lokale Modelle (geprüfte Dateinamen und Größen von Hugging Face)
// sowie Anzeigenamen und Favoriten für Cloud-Modelle.

import Foundation

struct CatalogModel: Identifiable, Equatable {
    var id: String
    var name: String
    var publisher: String
    var params: String
    var quant: String
    var repo: String
    var filename: String
    var sizeBytes: Int
    var license: String
    var summary: String
    var tags: [String]
    var recommended = false

    var url: URL { URL(string: "https://huggingface.co/\(repo)/resolve/main/\(filename)")! }
}

enum ModelCatalog {
    static let local: [CatalogModel] = [
        CatalogModel(id: "qwen3-1.7b-q4km", name: "Qwen3 1.7B", publisher: "Alibaba Qwen", params: "1,7 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-1.7B-GGUF", filename: "Qwen3-1.7B-Q4_K_M.gguf", sizeBytes: 1_107_409_472,
                     license: "Apache 2.0", summary: "Bester Allrounder für das iPad: gutes Deutsch, kann denken und Werkzeuge aufrufen (Bilder, Rechner).",
                     tags: ["Denken", "Werkzeuge"], recommended: true),
        CatalogModel(id: "qwen3-0.6b-q8", name: "Qwen3 0.6B", publisher: "Alibaba Qwen", params: "0,6 Mrd.", quant: "Q8_0",
                     repo: "Qwen/Qwen3-0.6B-GGUF", filename: "Qwen3-0.6B-Q8_0.gguf", sizeBytes: 639_446_688,
                     license: "Apache 2.0", summary: "Winzig und sehr schnell. Für einfache Fragen, Umformulieren und Tests.",
                     tags: ["Denken", "Schnell"]),
        CatalogModel(id: "qwen3-4b-2507-q4km", name: "Qwen3 4B Instruct 2507", publisher: "Alibaba Qwen", params: "4 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-4B-Instruct-2507-GGUF", filename: "Qwen3-4B-Instruct-2507-Q4_K_M.gguf", sizeBytes: 2_497_281_120,
                     license: "Apache 2.0", summary: "Deutlich klüger, langsamer. Gute Wahl für längere Texte, wenn genug Speicher frei ist.",
                     tags: ["Werkzeuge", "Stark"]),
        CatalogModel(id: "llama-3.2-1b-q4km", name: "Llama 3.2 1B Instruct", publisher: "Meta", params: "1,2 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Llama-3.2-1B-Instruct-GGUF", filename: "Llama-3.2-1B-Instruct-Q4_K_M.gguf", sizeBytes: 807_694_464,
                     license: "Llama 3.2 Community", summary: "Schnell und freundlich, solide für Alltagsfragen.",
                     tags: ["Schnell"]),
        CatalogModel(id: "llama-3.2-3b-q4km", name: "Llama 3.2 3B Instruct", publisher: "Meta", params: "3,2 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Llama-3.2-3B-Instruct-GGUF", filename: "Llama-3.2-3B-Instruct-Q4_K_M.gguf", sizeBytes: 2_019_377_696,
                     license: "Llama 3.2 Community", summary: "Ausgewogen, gutes Textverständnis.",
                     tags: ["Ausgewogen"]),
        CatalogModel(id: "gemma-3-1b-q4km", name: "Gemma 3 1B", publisher: "Google", params: "1 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/gemma-3-1b-it-GGUF", filename: "gemma-3-1b-it-Q4_K_M.gguf", sizeBytes: 806_058_272,
                     license: "Gemma Terms", summary: "Kompakt, mehrsprachig, angenehmer Schreibstil.",
                     tags: ["Mehrsprachig"]),
        CatalogModel(id: "gemma-3-4b-q4km", name: "Gemma 3 4B", publisher: "Google", params: "4 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/gemma-3-4b-it-GGUF", filename: "gemma-3-4b-it-Q4_K_M.gguf", sizeBytes: 2_489_894_016,
                     license: "Gemma Terms", summary: "Sehr gutes Deutsch und Schreiben, braucht viel Speicher.",
                     tags: ["Mehrsprachig", "Stark"]),
        CatalogModel(id: "qwen2.5-1.5b-q4km", name: "Qwen2.5 1.5B Instruct", publisher: "Alibaba Qwen", params: "1,5 Mrd.", quant: "Q4_K_M",
                     repo: "Qwen/Qwen2.5-1.5B-Instruct-GGUF", filename: "qwen2.5-1.5b-instruct-q4_k_m.gguf", sizeBytes: 1_117_320_736,
                     license: "Apache 2.0", summary: "Bewährt und zuverlässig, ohne Denkmodus.",
                     tags: ["Werkzeuge"]),
        CatalogModel(id: "smollm2-1.7b-q4km", name: "SmolLM2 1.7B Instruct", publisher: "Hugging Face", params: "1,7 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/SmolLM2-1.7B-Instruct-GGUF", filename: "SmolLM2-1.7B-Instruct-Q4_K_M.gguf", sizeBytes: 1_055_609_824,
                     license: "Apache 2.0", summary: "Offen trainiert, stark auf Englisch.",
                     tags: ["Englisch"]),
        CatalogModel(id: "smollm3-3b-q4km", name: "SmolLM3 3B", publisher: "Hugging Face", params: "3 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/SmolLM3-3B-GGUF", filename: "SmolLM3-3B-Q4_K_M.gguf", sizeBytes: 1_915_306_528,
                     license: "Apache 2.0", summary: "Mehrsprachig (inkl. Deutsch) mit Denkmodus.",
                     tags: ["Mehrsprachig"]),

        // Neu in 1.1 – kleine Helfer
        CatalogModel(id: "gemma-3-270m-q8", name: "Gemma 3 270M", publisher: "Google", params: "0,27 Mrd.", quant: "Q8_0",
                     repo: "unsloth/gemma-3-270m-it-GGUF", filename: "gemma-3-270m-it-Q8_0.gguf", sizeBytes: 291_546_144,
                     license: "Gemma Terms", summary: "Winzig und blitzschnell. Für kurze Antworten, Umformulieren und Tests – nicht für schwierige Aufgaben.",
                     tags: ["Schnell"]),
        CatalogModel(id: "smollm2-360m-q8", name: "SmolLM2 360M Instruct", publisher: "Hugging Face", params: "0,36 Mrd.", quant: "Q8_0",
                     repo: "bartowski/SmolLM2-360M-Instruct-GGUF", filename: "SmolLM2-360M-Instruct-Q8_0.gguf", sizeBytes: 386_405_280,
                     license: "Apache 2.0", summary: "Sehr klein, offen trainiert, vor allem für Englisch. Läuft auch auf älteren Geräten.",
                     tags: ["Schnell", "Englisch"]),

        // Neu in 1.1 – stark für unterwegs
        CatalogModel(id: "qwen3-4b-thinking-2507-q4km", name: "Qwen3 4B Thinking 2507", publisher: "Alibaba Qwen", params: "4 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-4B-Thinking-2507-GGUF", filename: "Qwen3-4B-Thinking-2507-Q4_K_M.gguf", sizeBytes: 2_497_281_152,
                     license: "Apache 2.0", summary: "Denkt immer erst nach, bevor es antwortet. Gut für Logik, Mathe und knifflige Aufgaben; die Antwort dauert dafür länger.",
                     tags: ["Denken", "Stark"]),
        CatalogModel(id: "qwen2.5-coder-7b-q4km", name: "Qwen2.5 Coder 7B Instruct", publisher: "Alibaba Qwen", params: "7,6 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Qwen2.5-Coder-7B-Instruct-GGUF", filename: "Qwen2.5-Coder-7B-Instruct-Q4_K_M.gguf", sizeBytes: 4_683_074_336,
                     license: "Apache 2.0", summary: "Spezialist fürs Programmieren: schreibt, erklärt und repariert Code in vielen Sprachen. Groß – braucht viel freien Speicher.",
                     tags: ["Code", "Groß"]),
        CatalogModel(id: "mistral-7b-v0.3-q4km", name: "Mistral 7B Instruct v0.3", publisher: "Mistral AI", params: "7,2 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Mistral-7B-Instruct-v0.3-GGUF", filename: "Mistral-7B-Instruct-v0.3-Q4_K_M.gguf", sizeBytes: 4_372_812_000,
                     license: "Apache 2.0", summary: "Der europäische Klassiker, gute Texte und solides Deutsch. Groß – langsamer als kleine Modelle.",
                     tags: ["Mehrsprachig", "Groß"]),

        // Neu in 1.1 – groß und langsam, dafür besonders klug
        CatalogModel(id: "qwen3-8b-q4km", name: "Qwen3 8B", publisher: "Alibaba Qwen", params: "8,2 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-8B-GGUF", filename: "Qwen3-8B-Q4_K_M.gguf", sizeBytes: 5_027_784_512,
                     license: "Apache 2.0", summary: "Sehr gutes Deutsch, Denkmodus und Werkzeuge. Deutlich klüger als die kleinen Modelle, braucht aber ca. 5 GB und rechnet merklich langsamer.",
                     tags: ["Denken", "Groß"]),
        CatalogModel(id: "qwen2.5-7b-q4km", name: "Qwen2.5 7B Instruct", publisher: "Alibaba Qwen", params: "7,6 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Qwen2.5-7B-Instruct-GGUF", filename: "Qwen2.5-7B-Instruct-Q4_K_M.gguf", sizeBytes: 4_683_074_240,
                     license: "Apache 2.0", summary: "Zuverlässiger Allrounder ohne Denkmodus, stark bei Texten und Werkzeugen. Groß und langsamer.",
                     tags: ["Werkzeuge", "Groß"]),
        CatalogModel(id: "llama-3.1-8b-q4km", name: "Llama 3.1 8B Instruct", publisher: "Meta", params: "8 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Meta-Llama-3.1-8B-Instruct-GGUF", filename: "Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf", sizeBytes: 4_920_739_232,
                     license: "Llama 3.1 Community", summary: "Metas bewährtes Modell: ausgewogen, gute Allgemeinbildung, lange Texte. Groß und langsamer.",
                     tags: ["Ausgewogen", "Groß"]),
        CatalogModel(id: "hermes-3-llama-3.1-8b-q4km", name: "Hermes 3 (Llama 3.1 8B)", publisher: "Nous Research", params: "8 Mrd.", quant: "Q4_K_M",
                     repo: "NousResearch/Hermes-3-Llama-3.1-8B-GGUF", filename: "Hermes-3-Llama-3.1-8B.Q4_K_M.gguf", sizeBytes: 4_920_733_824,
                     license: "Llama 3.1 Community", summary: "Auf Anweisungen, Rollenspiel und Werkzeugaufrufe trainiert. Groß und langsamer.",
                     tags: ["Werkzeuge", "Groß"]),
        CatalogModel(id: "gemma-3-12b-q4km", name: "Gemma 3 12B", publisher: "Google", params: "12 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/gemma-3-12b-it-GGUF", filename: "gemma-3-12b-it-Q4_K_M.gguf", sizeBytes: 7_300_778_336,
                     license: "Gemma Terms", summary: "Googles starkes Mittelklasse-Modell mit hervorragendem Deutsch. Sehr groß (7,3 GB): läuft nur mit viel freiem Speicher und braucht Geduld.",
                     tags: ["Mehrsprachig", "Sehr groß"]),
        CatalogModel(id: "qwen2.5-14b-q4km", name: "Qwen2.5 14B Instruct", publisher: "Alibaba Qwen", params: "14,7 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Qwen2.5-14B-Instruct-GGUF", filename: "Qwen2.5-14B-Instruct-Q4_K_M.gguf", sizeBytes: 8_988_110_976,
                     license: "Apache 2.0", summary: "Sehr starke Antworten, auch bei langen Aufgaben. Mit 9 GB für die meisten Geräte an der Grenze – rechnet sehr langsam.",
                     tags: ["Stark", "Sehr groß"]),
        CatalogModel(id: "qwen3-14b-q4km", name: "Qwen3 14B", publisher: "Alibaba Qwen", params: "14,8 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-14B-GGUF", filename: "Qwen3-14B-Q4_K_M.gguf", sizeBytes: 9_001_753_984,
                     license: "Apache 2.0", summary: "Das klügste Modell im Katalog: Denkmodus, Werkzeuge, sehr gutes Deutsch. Mit 9 GB nur für Geräte mit viel Speicher; Antworten dauern lange.",
                     tags: ["Denken", "Sehr groß"])
    ]

    /// Lesbarer Name aus einer Modell-ID ("claude-sonnet-4-5-20250929" → "Claude Sonnet 4.5").
    static func prettyName(_ id: String) -> String {
        var s = id
        if let slash = s.lastIndex(of: "/") { s = String(s[s.index(after: slash)...]) }
        if s.hasPrefix("models/") { s = String(s.dropFirst(7)) }
        // Datumsanhänge entfernen
        s = s.replacingOccurrences(of: "-\\d{8}$", with: "", options: .regularExpression)
        s = s.replacingOccurrences(of: "-\\d{4}-\\d{2}-\\d{2}$", with: "", options: .regularExpression)
        s = s.replacingOccurrences(of: ":latest", with: "")
        let parts = s.split(whereSeparator: { $0 == "-" || $0 == "_" || $0 == ":" }).map(String.init)
        var words: [String] = []
        for p in parts {
            let lower = p.lowercased()
            if let last = words.last, Int(p) != nil, p.count <= 2, let lastNum = Int(last.split(separator: ".").last ?? ""), last.allSatisfy({ $0.isNumber || $0 == "." }), lastNum < 100 {
                words[words.count - 1] = last + "." + p
                continue
            }
            switch lower {
            case "gpt": words.append("GPT")
            case "o1", "o3", "o4": words.append(lower)
            case "mini", "nano", "pro", "flash", "lite", "turbo", "preview", "latest", "instruct", "chat", "max", "plus", "fast", "reasoning", "thinking", "beta", "large", "medium", "small", "tiny", "vision":
                words.append(lower.prefix(1).uppercased() + lower.dropFirst())
            default:
                if lower.hasPrefix("gpt") { words.append(lower.uppercased()); continue }
                if p.first?.isNumber == true { words.append(p) } else { words.append(p.prefix(1).uppercased() + p.dropFirst()) }
            }
        }
        var out = words.joined(separator: " ")
        out = out.replacingOccurrences(of: "GPT ", with: "GPT-")
        return out.isEmpty ? id : out
    }

    /// Sinnvolle Vorauswahl der Favoriten (die neuesten Haupt-Modelle des Anbieters).
    static func suggestedFavorites(kind: ProviderKind, available: [String]) -> [String] {
        let prefs: [String]
        switch kind {
        // Stand November 2026; Präfixe greifen auch für neuere Varianten (z. B. „gpt-5.6“ → „gpt-5.6-sol“).
        case .openai: prefs = ["gpt-6", "gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.6", "gpt-5.5", "gpt-5.4-mini", "gpt-5"]
        case .anthropic: prefs = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-1", "claude-opus-5", "claude-sonnet-5", "claude-sonnet-4-6", "claude-haiku-4-5"]
        case .gemini: prefs = ["gemini-4", "gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.1-pro", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-pro", "gemini-2.5-flash"]
        case .xai: prefs = ["grok-5", "grok-4.3", "grok-4.2", "grok-4-1-fast", "grok-4", "grok-3-mini"]
        case .mistral: prefs = ["mistral-large-latest", "mistral-medium-latest", "mistral-small-latest", "magistral-medium-latest"]
        case .openrouter: prefs = ["anthropic/claude-sonnet-5", "openai/gpt-5.6", "google/gemini-3", "x-ai/grok-4", "deepseek/deepseek"]
        case .groq: prefs = ["openai/gpt-oss-120b", "moonshotai/kimi-k2", "qwen/qwen3", "llama-3.3-70b"]
        case .deepseek: prefs = ["deepseek-chat", "deepseek-reasoner"]
        case .ollama, .lmstudio, .custom: return Array(available.prefix(4))
        }
        var out: [String] = []
        for p in prefs {
            // exakter Treffer, sonst die kürzeste Chat-Variante mit diesem Präfix (meist der Alias ohne Datum)
            let chatOnly = available.filter { id in
                let l = id.lowercased()
                return !["audio", "realtime", "tts", "transcribe", "image", "embed", "search", "moderation", "whisper", "dall-e", "-live", "preview-tts", "computer-use"].contains { l.contains($0) }
            }
            if let m = chatOnly.first(where: { $0 == p }) ?? chatOnly.filter({ $0.hasPrefix(p) }).sorted(by: { ($0.count, $0) < ($1.count, $1) }).first, !out.contains(m) {
                out.append(m)
            }
            if out.count >= 4 { break }
        }
        if out.isEmpty { out = Array(available.prefix(3)) }
        return out
    }
}
