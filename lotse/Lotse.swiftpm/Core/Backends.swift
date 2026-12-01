// Backends.swift – wählt zu einem Modell das passende Backend und baut den System-Prompt.

import Foundation

enum ModelClass {
    case cloud(ProviderKind)
    case apple
    case local

    var compact: Bool {
        switch self {
        case .cloud: return false
        default: return true
        }
    }

    var isCloud: Bool { !compact }
}

@MainActor
enum Backends {
    static func modelClass(_ m: ModelRef, store: AppStore) -> ModelClass {
        if m.isApple { return .apple }
        if m.isLocal { return .local }
        return .cloud(store.provider(m.providerID)?.kind ?? .custom)
    }

    static func make(for m: ModelRef, store: AppStore, executor: @escaping ToolExecutorFn) throws -> ChatBackend {
        let s = store.settings
        if m.isApple {
            #if canImport(FoundationModels)
            if #available(iOS 26.0, *) {
                guard AppleIntelligence.isAvailable else { throw ProviderError.unavailable(AppleIntelligence.statusText) }
                var tools: Set<String> = []
                if s.toolsEnabled {
                    tools = ["generate_image", "calculate", "ask_model", "create_file"]
                    if s.codeRunEnabled { tools.insert("run_code") }
                    if s.memoryEnabled { tools.formUnion(["remember", "search_memory"]) }
                    if store.skills.contains(where: \.enabled) { tools.insert("use_skill") }
                }
                return AppleBackend(executor: executor, enabledTools: tools)
            }
            #endif
            throw ProviderError.unavailable(AppleIntelligence.statusText)
        }
        if m.isLocal {
            guard let e = store.localModels.first(where: { $0.id == m.modelID }) else {
                throw ProviderError.unavailable("Lokales Modell nicht gefunden.")
            }
            if e.usesLlama {
                return LlamaBackend(entry: e, contextLength: s.localContext, useGPU: s.localUseGPU,
                                    thinking: s.localThinking && e.supportsThinking, sampling: s.localSampling,
                                    toolsEnabled: s.localTools && e.supportsTools)
            }
            return LocalBackend(entry: e, contextLength: s.localContext, useGPU: s.localUseGPU,
                                thinking: s.localThinking && e.supportsThinking, sampling: s.localSampling,
                                toolsEnabled: s.localTools && e.supportsTools)
        }
        if DemoMode.isActive && m.providerID == "demo-mock" { return MockBackend() }
        guard let p = store.provider(m.providerID) else { throw ProviderError.unavailable("Anbieter nicht gefunden.") }
        let key = store.apiKey(for: p)
        if p.kind.needsKey && (key ?? "").isEmpty { throw ProviderError.missingKey(p.name) }
        switch p.kind.wire {
        case .anthropic: return AnthropicBackend(baseURL: p.baseURL, apiKey: key)
        case .gemini: return GeminiBackend(baseURL: p.baseURL, apiKey: key)
        case .openai: return OpenAIBackend(kind: p.kind, baseURL: p.baseURL, apiKey: key)
        }
    }

    static func supportsVision(_ m: ModelRef, store: AppStore) -> Bool {
        if m.isApple || m.isLocal { return false }
        guard let p = store.provider(m.providerID) else { return false }
        let id = m.modelID.lowercased()
        switch p.kind {
        case .anthropic, .gemini: return true
        case .openai: return !(id.hasPrefix("gpt-3.5") || id.contains("o1-mini") || id.contains("o3-mini"))
        case .xai: return id.contains("vision") || id.contains("grok-4") || id.contains("grok-2-v")
        case .mistral: return id.contains("pixtral") || id.contains("medium") || id.contains("small-3") || id.contains("large")
        case .groq: return id.contains("llama-4") || id.contains("vision") || id.contains("scout") || id.contains("maverick")
        case .deepseek, .cerebras, .perplexity, .zai: return id.contains("vision") || id.contains("-vl") || id.contains("4.5v") || id.contains("glm-4v")
        case .together, .fireworks, .huggingface, .nvidia, .qwen, .moonshot:
            return id.contains("vision") || id.contains("-vl") || id.contains("vl-") || id.contains("llama-4") || id.contains("gemma-3") || id.contains("kimi-k2.5") || id.contains("qwen-vl") || id.contains("qvq")
        case .openrouter: return !id.contains("deepseek")
        case .ollama, .lmstudio, .custom:
            return id.contains("vision") || id.contains("llava") || id.contains("gemma3") || id.contains("qwen2.5vl") || id.contains("-vl")
        }
    }

    static func supportsPDF(_ m: ModelRef, store: AppStore) -> Bool {
        guard let p = store.provider(m.providerID) else { return false }
        return p.kind == .anthropic || p.kind == .gemini
    }

    /// Modell für einen Ketten-/Sub-Agent-Hinweis bestimmen.
    static func resolve(hint: ChainStep.ModelHint, current: ModelRef?, store: AppStore) -> ModelRef? {
        let s = store.settings
        switch hint {
        case .current: return current ?? store.effectiveDefaultModel
        case .fast:
            if let f = s.fastModel, store.isUsable(f) { return f }
            return current ?? store.effectiveDefaultModel
        case .smart:
            if let f = s.smartModel, store.isUsable(f) { return f }
            // stärkstes Cloud-Modell bevorzugen
            if let c = current, !c.isApple, !c.isLocal { return c }
            for p in store.providers where p.enabled && store.apiKey(for: p) != nil {
                if let m = p.favoriteModels.first ?? p.models.first { return ModelRef(providerID: p.id, modelID: m) }
            }
            return current ?? store.effectiveDefaultModel
        case .local:
            if let l = store.localModels.first { return ModelRef(providerID: ModelRef.localProvider, modelID: l.id) }
            return nil
        case .apple:
            return AppleIntelligence.isAvailable ? .apple : nil
        }
    }

    /// Einfache Komplettanfrage ohne Werkzeuge (für Titel, Ketten, Sub-Agenten, Erinnerung).
    static func complete(model: ModelRef, system: String, user: String, store: AppStore, maxTokens: Int = 2048, temperature: Double? = nil) async throws -> String {
        let backend = try make(for: model, store: store) { _, _ in "Werkzeuge sind hier nicht verfügbar." }
        let req = ChatRequest(model: model.modelID, system: system, messages: [ProviderMessage(role: .user, text: user)],
                              tools: [], temperature: temperature ?? store.settings.temperature, maxTokens: maxTokens, reasoning: .off)
        var out = ""
        for try await ev in backend.stream(req) {
            if case .text(let t) = ev { out += t }
        }
        return out.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    // MARK: System-Prompt

    static func systemPrompt(for m: ModelRef, conversation: Conversation, store: AppStore, toolNames: [String]) -> String {
        let s = store.settings
        let cls = modelClass(m, store: store)
        var template: String
        switch cls {
        case .cloud: template = s.advancedSystemPrompt?.isEmpty == false ? s.advancedSystemPrompt! : Prompts.main
        case .apple: template = Prompts.apple
        case .local: template = Prompts.local
        }
        if let o = conversation.systemOverride, !o.isEmpty { template += "\n\n# Anweisung für diesen Chat\n" + o }

        let df = DateFormatter()
        df.locale = Locale(identifier: "de_DE")
        df.dateFormat = "EEEE, d. MMMM yyyy"
        let tf = DateFormatter()
        tf.locale = Locale(identifier: "de_DE")
        tf.dateFormat = "HH:mm"

        // Erinnerungen
        let mems = (s.memoryEnabled && !conversation.isIncognito) ? store.memories.filter(\.enabled) : []
        let memLimit = cls.compact ? 12 : 80
        let memText = mems.isEmpty ? "(noch keine Erinnerungen gespeichert)" : mems.prefix(memLimit).map { "- \($0.text)" }.joined(separator: "\n")

        // Skills-Index
        let enabledSkills = store.skills.filter(\.enabled)
        let skillLimit = cls.compact ? 8 : 60
        let skillsIndex = enabledSkills.isEmpty ? "(keine Skills aktiv)" : enabledSkills.prefix(skillLimit).map { "- \($0.name): \($0.summary)" }.joined(separator: "\n")

        var style: [String] = []
        style.append("Tonfall: \(s.tone.label). Antwortlänge: \(s.length.label).")
        if !s.customStyle.isEmpty { style.append(s.customStyle) }

        let device: String = {
            #if os(iOS)
            return "iPhone/iPad"
            #else
            return "Gerät"
            #endif
        }()

        let replacements: [String: String] = [
            "{{assistant_name}}": s.assistantName.isEmpty ? "Lotse" : s.assistantName,
            "{{date}}": df.string(from: Date()),
            "{{time}}": tf.string(from: Date()),
            "{{weekday}}": { let f = DateFormatter(); f.locale = Locale(identifier: "de_DE"); f.dateFormat = "EEEE"; return f.string(from: Date()) }(),
            "{{user_name}}": s.userName.isEmpty ? "unbekannt" : s.userName,
            "{{language}}": s.language,
            "{{model_name}}": store.displayName(m),
            "{{provider}}": store.providerName(m),
            "{{device}}": device,
            "{{memory}}": memText,
            "{{skills_index}}": skillsIndex,
            "{{custom_about}}": s.aboutMe.isEmpty ? "(keine Angaben)" : s.aboutMe,
            "{{custom_style}}": style.joined(separator: "\n"),
            "{{tools}}": toolNames.isEmpty ? "(keine)" : toolNames.joined(separator: ", "),
            "{{attachments}}": ""
        ]
        for (k, v) in replacements { template = template.replacingOccurrences(of: k, with: v) }

        // Im Chat aktivierte Skills vollständig anhängen
        let active = store.skills.filter { conversation.activeSkillIDs.contains($0.id) }
        for sk in active {
            template += "\n\n# Aktiver Skill: \(sk.name)\n\(sk.instructions)"
        }
        return template
    }
}
