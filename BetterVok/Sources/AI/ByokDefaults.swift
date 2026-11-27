import Foundation

// ============================================================================
// Standardwerte je BYOK-Anbieter: Adresse, Modellvorschläge, Bild-Annahme, Hinweistexte.
// Alles Konstanten, bei Bedarf hier ändern. Die Modellnamen ändern sich bei den Anbietern oft;
// deshalb gibt es in den Einstellungen „Modelle laden“ (GET /models) und freie Eingabe.
// ============================================================================

enum ByokDefaults {

    /// Standard-Adresse (ohne abschließenden Schrägstrich). Leer = muss der Nutzer eintragen (Ollama, LM Studio, eigener Endpunkt).
    static func baseURL(for p: BYOKProvider) -> String {
        switch p {
        case .anthropic: return "https://api.anthropic.com/v1"
        case .openai: return "https://api.openai.com/v1"
        case .gemini: return "https://generativelanguage.googleapis.com/v1beta"
        case .mistral: return "https://api.mistral.ai/v1"
        case .groq: return "https://api.groq.com/openai/v1"
        case .deepseek: return "https://api.deepseek.com/v1"
        case .xai: return "https://api.x.ai/v1"
        case .openrouter: return "https://openrouter.ai/api/v1"
        case .together: return "https://api.together.xyz/v1"
        case .perplexity: return "https://api.perplexity.ai"
        case .fireworks: return "https://api.fireworks.ai/inference/v1"
        case .ollama, .lmstudio, .custom: return ""
        }
    }

    /// Beispiel-Adresse als Platzhalter im Eingabefeld (nur ein Beispiel, keine echte Adresse).
    static func baseURLExample(for p: BYOKProvider) -> String {
        switch p {
        case .ollama: return "http://192.168.1.20:11434/v1"
        case .lmstudio: return "http://192.168.1.20:1234/v1"
        case .custom: return "https://dein-server.example/v1"
        default: return baseURL(for: p)
        }
    }

    /// Muss der Nutzer die Adresse selbst eintragen?
    static func requiresBaseURL(_ p: BYOKProvider) -> Bool {
        return baseURL(for: p).isEmpty
    }

    /// Spricht der Anbieter das OpenAI-kompatible Chat-Format (alle außer Anthropic und Gemini)?
    static func isOpenAICompatible(_ p: BYOKProvider) -> Bool {
        return p != .anthropic && p != .gemini
    }

    /// Läuft der Server im eigenen Netz (Ollama, LM Studio, eigener Endpunkt)?
    static func isLocalNetwork(_ p: BYOKProvider) -> Bool {
        return p == .ollama || p == .lmstudio || p == .custom
    }

    /// Standard-Modell (bei Ollama/LM Studio/eigenem Endpunkt leer, außer Ollama mit einem gängigen Namen).
    static func defaultModel(for p: BYOKProvider) -> String {
        switch p {
        case .anthropic: return "claude-sonnet-4-5"
        case .openai: return "gpt-4o-mini"
        case .gemini: return "gemini-2.5-flash"
        case .mistral: return "mistral-small-latest"
        case .groq: return "llama-3.3-70b-versatile"
        case .deepseek: return "deepseek-chat"
        case .xai: return "grok-3-mini"
        case .openrouter: return "openai/gpt-4o-mini"
        case .together: return "meta-llama/Llama-3.3-70B-Instruct-Turbo"
        case .perplexity: return "sonar"
        case .fireworks: return "accounts/fireworks/models/llama-v3p3-70b-instruct"
        case .ollama: return "llama3.2"
        case .lmstudio, .custom: return ""
        }
    }

    /// Modellvorschläge für die Auswahl in den Einstellungen (zuerst das Standard-Modell).
    static func suggestedModels(for p: BYOKProvider) -> [String] {
        switch p {
        case .anthropic: return ["claude-sonnet-4-5", "claude-haiku-4-5", "claude-opus-4-1"]
        case .openai: return ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"]
        case .gemini: return ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"]
        case .mistral: return ["mistral-small-latest", "mistral-medium-latest", "mistral-large-latest", "pixtral-large-latest"]
        case .groq: return ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "meta-llama/llama-4-scout-17b-16e-instruct"]
        case .deepseek: return ["deepseek-chat", "deepseek-reasoner"]
        case .xai: return ["grok-3-mini", "grok-3", "grok-4"]
        case .openrouter: return ["openai/gpt-4o-mini", "anthropic/claude-sonnet-4.5", "google/gemini-2.5-flash", "meta-llama/llama-3.3-70b-instruct"]
        case .together: return ["meta-llama/Llama-3.3-70B-Instruct-Turbo", "meta-llama/Llama-4-Scout-17B-16E-Instruct", "Qwen/Qwen2.5-VL-72B-Instruct"]
        case .perplexity: return ["sonar", "sonar-pro"]
        case .fireworks: return ["accounts/fireworks/models/llama-v3p3-70b-instruct", "accounts/fireworks/models/qwen2p5-vl-32b-instruct"]
        case .ollama: return ["llama3.2", "qwen2.5", "gemma3", "llama3.2-vision", "qwen2.5vl"]
        case .lmstudio, .custom: return []
        }
    }

    /// Kurzer Hinweis, wo man den Schlüssel bekommt (nur Anzeigetext).
    static func keyHint(for p: BYOKProvider) -> String {
        switch p {
        case .anthropic: return "Den Schlüssel erstellst du in der Anthropic Console (console.anthropic.com)."
        case .openai: return "Den Schlüssel erstellst du auf platform.openai.com."
        case .gemini: return "Den Schlüssel bekommst du in Google AI Studio (aistudio.google.com)."
        case .mistral: return "Den Schlüssel erstellst du in der Mistral Console (console.mistral.ai)."
        case .groq: return "Den Schlüssel erstellst du in der Groq Console (console.groq.com)."
        case .deepseek: return "Den Schlüssel erstellst du auf platform.deepseek.com."
        case .xai: return "Den Schlüssel erstellst du in der xAI Console (console.x.ai)."
        case .openrouter: return "Den Schlüssel erstellst du auf openrouter.ai."
        case .together: return "Den Schlüssel erstellst du auf api.together.xyz."
        case .perplexity: return "Den Schlüssel erstellst du in den API-Einstellungen von Perplexity."
        case .fireworks: return "Den Schlüssel erstellst du auf fireworks.ai."
        case .ollama: return "Ollama braucht meist keinen Schlüssel. Trage die Adresse deines Rechners im selben WLAN ein."
        case .lmstudio: return "LM Studio braucht meist keinen Schlüssel. Starte dort den lokalen Server und trage die Adresse deines Rechners ein."
        case .custom: return "Trage die Adresse eines OpenAI-kompatiblen Servers ein (Endpunkt /chat/completions)."
        }
    }

    /// Schätzt, ob ein Modell Bilder versteht. Nur eine Annahme: der Nutzer kann sie in den Einstellungen überschreiben.
    static func guessVision(provider: BYOKProvider, model: String) -> Bool {
        let m = model.lowercased()
        if m.isEmpty { return false }
        func has(_ tokens: [String]) -> Bool {
            for t in tokens where m.contains(t) { return true }
            return false
        }
        switch provider {
        case .anthropic:
            return m.contains("claude") && !has(["claude-2", "claude-instant"])
        case .gemini:
            return m.contains("gemini") && !m.contains("embedding")
        case .openai:
            if has(["gpt-4o", "gpt-4.1", "gpt-4-turbo", "gpt-4.5", "gpt-5", "o3", "o4"]) { return true }
            return m.hasPrefix("o1") && !has(["o1-mini", "o1-preview"])
        case .mistral:
            return has(["pixtral", "mistral-small", "mistral-medium"])
        case .groq:
            return has(["llama-4", "vision"])
        case .deepseek, .perplexity:
            return false
        case .xai:
            return has(["vision", "grok-4"])
        case .openrouter:
            return has(["gpt-4o", "gpt-4.1", "gpt-5", "claude", "gemini", "pixtral", "vision", "-vl", "llava", "llama-4", "grok-4", "qwen2.5-vl", "qwen-vl"])
        case .together:
            return has(["vision", "llama-4", "-vl", "llava"])
        case .fireworks:
            return has(["vision", "-vl", "vl-", "llama4", "llama-4"])
        case .ollama, .lmstudio, .custom:
            if has(["gemma3", "gemma-3"]) && has(["1b", "270m"]) { return false }
            return has(["vision", "llava", "gemma3", "gemma-3", "-vl", "vl:", "vl-", "minicpm-v", "bakllava", "mistral-small3", "llama4", "llama-4", "pixtral", "gpt-4o", "claude"])
        }
    }

    /// Ordnet eine eingegebene Adresse ein: Leerzeichen weg, Schema ergänzen (http im eigenen Netz, sonst https),
    /// abschließende Schrägstriche und eine eingefügte komplette Endpunkt-Adresse entfernen, bei lokalen Servern ohne Pfad „/v1“ anhängen.
    static func normalizedBaseURL(provider: BYOKProvider, raw: String) -> String {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.isEmpty { s = baseURL(for: provider) }
        if s.isEmpty { return "" }
        if !s.lowercased().hasPrefix("http://") && !s.lowercased().hasPrefix("https://") {
            s = (isLocalNetwork(provider) ? "http://" : "https://") + s
        }
        while s.hasSuffix("/") { s.removeLast() }
        for tail in ["/chat/completions", "/messages"] where s.lowercased().hasSuffix(tail) {
            s = String(s.dropLast(tail.count))
        }
        while s.hasSuffix("/") { s.removeLast() }
        if isLocalNetwork(provider), let comps = URLComponents(string: s), comps.path.isEmpty {
            s += "/v1"
        }
        return s
    }
}
