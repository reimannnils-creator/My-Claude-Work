// AppleBackend.swift – Apples Sprachmodell auf dem Gerät (Foundation Models, Apple Intelligence).

import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

typealias ToolExecutorFn = @Sendable (_ name: String, _ argumentsJSON: String) async -> String

enum AppleIntelligence {
    /// Status als Text für die Oberfläche.
    static var statusText: String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available:
                return "Bereit"
            case .unavailable(let reason):
                let d = String(describing: reason)
                if d.contains("deviceNotEligible") { return "Dieses Gerät unterstützt Apple Intelligence nicht." }
                if d.contains("appleIntelligenceNotEnabled") { return "Apple Intelligence ist ausgeschaltet (Einstellungen → Apple Intelligence & Siri)." }
                if d.contains("modelNotReady") { return "Das Modell wird noch geladen. Bitte später erneut versuchen." }
                return "Nicht verfügbar (\(d))."
            }
        }
        #endif
        return "Benötigt iOS 26 mit Apple Intelligence."
    }

    static var isAvailable: Bool {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            if case .available = SystemLanguageModel.default.availability { return true }
        }
        #endif
        return false
    }
}

#if canImport(FoundationModels)
@available(iOS 26.0, *)
struct AppleBackend: ChatBackend {
    let executor: ToolExecutorFn
    let enabledTools: Set<String>

    /// Etwa 4 096 Token Kontext insgesamt – Verlauf und Anweisungen werden knapp gehalten.
    static let historyBudget = 4500
    static let promptBudget = 3500

    func stream(_ r: ChatRequest) -> AsyncThrowingStream<StreamEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    let model = SystemLanguageModel.default
                    guard case .available = model.availability else {
                        throw ProviderError.unavailable(AppleIntelligence.statusText)
                    }
                    var tools: [any Tool] = []
                    if enabledTools.contains("generate_image") { tools.append(FMImageTool(run: executor)) }
                    if enabledTools.contains("remember") { tools.append(FMRememberTool(run: executor)) }
                    if enabledTools.contains("search_memory") { tools.append(FMSearchMemoryTool(run: executor)) }
                    if enabledTools.contains("use_skill") { tools.append(FMSkillTool(run: executor)) }
                    if enabledTools.contains("calculate") { tools.append(FMCalculatorTool(run: executor)) }
                    if enabledTools.contains("ask_model") { tools.append(FMAskModelTool(run: executor)) }
                    if enabledTools.contains("create_file") { tools.append(FMFileTool(run: executor)) }
                    if enabledTools.contains("run_code") { tools.append(FMCodeTool(run: executor)) }

                    // Verlauf (ohne letzte Nutzernachricht) kompakt in die Anweisungen
                    var history: [String] = []
                    var msgs = r.messages
                    var prompt = ""
                    if let lastUser = msgs.lastIndex(where: { $0.role == .user }) {
                        prompt = msgs[lastUser].text
                        msgs.remove(at: lastUser)
                    }
                    for m in msgs.reversed() {
                        let line: String
                        switch m.role {
                        case .user: line = "Nutzer: " + m.text
                        case .assistant: line = "Assistent: " + m.text
                        case .tool: line = "Werkzeug-Ergebnis: " + m.text
                        }
                        let used = history.reduce(0) { $0 + $1.count }
                        if used + line.count > AppleBackend.historyBudget { break }
                        history.insert(String(line.prefix(1500)), at: 0)
                    }
                    var instructions = r.system
                    if !history.isEmpty {
                        instructions += "\n\nBisheriger Gesprächsverlauf:\n" + history.joined(separator: "\n")
                    }
                    if prompt.count > AppleBackend.promptBudget {
                        prompt = String(prompt.prefix(AppleBackend.promptBudget)) + "\n[… gekürzt]"
                    }
                    if prompt.isEmpty { prompt = "Hallo" }

                    let session = LanguageModelSession(model: model, tools: tools, instructions: instructions)
                    let options = GenerationOptions(temperature: r.temperature, maximumResponseTokens: min(r.maxTokens, 1800))
                    let start = Date()
                    var last = ""
                    let stream = session.streamResponse(to: prompt, options: options)
                    for try await snapshot in stream {
                        let content = snapshot.content
                        if content.hasPrefix(last) {
                            let delta = String(content.dropFirst(last.count))
                            if !delta.isEmpty { continuation.yield(.text(delta)) }
                        } else {
                            continuation.yield(.text(content))
                        }
                        last = content
                    }
                    let secs = Date().timeIntervalSince(start)
                    if secs > 0 { continuation.yield(.stats(tokensPerSecond: Double(last.count) / 4 / secs)) }
                    continuation.yield(.finished(reason: "stop"))
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: AppleBackend.readable(error))
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    static func readable(_ error: Error) -> Error {
        if error is ProviderError { return error }
        let d = String(describing: error)
        if d.contains("exceededContextWindowSize") {
            return ProviderError.unavailable("Das Apple-Modell hat nur ein kleines Gedächtnis (ca. 4 000 Token). Bitte einen neuen Chat beginnen oder kürzer fragen.")
        }
        if d.contains("guardrailViolation") || d.contains("refusal") {
            return ProviderError.unavailable("Apples Sicherheitsfilter hat diese Anfrage abgelehnt. Formuliere sie anders oder nutze ein anderes Modell.")
        }
        if d.contains("unsupportedLanguageOrLocale") {
            return ProviderError.unavailable("Diese Sprache wird vom Apple-Modell nicht unterstützt.")
        }
        if d.contains("rateLimited") || d.contains("concurrentRequests") {
            return ProviderError.unavailable("Das Apple-Modell ist gerade ausgelastet. Bitte gleich noch einmal versuchen.")
        }
        if d.contains("assetsUnavailable") {
            return ProviderError.unavailable("Das Apple-Modell ist noch nicht geladen.")
        }
        if d.contains("GenerationError") || d.contains("FoundationModels") {
            return ProviderError.unavailable("Apple Intelligence konnte nicht antworten. Prüfe, ob Apple Intelligence aktiviert und das Modell vollständig geladen ist (Einstellungen → Apple Intelligence & Siri).")
        }
        return error
    }
}

// MARK: Werkzeuge für das Apple-Modell

@available(iOS 26.0, *)
struct FMImageTool: Tool {
    let name = "generate_image"
    let description = "Erzeugt ein Bild aus einer Beschreibung und zeigt es dem Nutzer im Chat."
    let run: ToolExecutorFn
    @Generable
    struct Arguments {
        @Guide(description: "Ausführliche Bildbeschreibung (Motiv, Stil, Licht, Farben)")
        var prompt: String
    }
    func call(arguments: Arguments) async throws -> String {
        await run(name, JSONValue.object(["prompt": .string(arguments.prompt)]).jsonString)
    }
}

@available(iOS 26.0, *)
struct FMRememberTool: Tool {
    let name = "remember"
    let description = "Speichert eine dauerhafte Information über den Nutzer im Gedächtnis, wenn er darum bittet oder sie offensichtlich wichtig ist."
    let run: ToolExecutorFn
    @Generable
    struct Arguments {
        @Guide(description: "Die Information als kurzer Satz, z. B. 'Mag keinen Koriander'")
        var fact: String
    }
    func call(arguments: Arguments) async throws -> String {
        await run(name, JSONValue.object(["fact": .string(arguments.fact)]).jsonString)
    }
}

@available(iOS 26.0, *)
struct FMSearchMemoryTool: Tool {
    let name = "search_memory"
    let description = "Durchsucht das Gedächtnis nach gespeicherten Informationen über den Nutzer."
    let run: ToolExecutorFn
    @Generable
    struct Arguments {
        @Guide(description: "Suchbegriff")
        var query: String
    }
    func call(arguments: Arguments) async throws -> String {
        await run(name, JSONValue.object(["query": .string(arguments.query)]).jsonString)
    }
}

@available(iOS 26.0, *)
struct FMSkillTool: Tool {
    let name = "use_skill"
    let description = "Lädt die ausführliche Anleitung eines Skills aus der Skill-Liste."
    let run: ToolExecutorFn
    @Generable
    struct Arguments {
        @Guide(description: "Name des Skills genau wie in der Liste")
        var name: String
    }
    func call(arguments: Arguments) async throws -> String {
        await run("use_skill", JSONValue.object(["name": .string(arguments.name)]).jsonString)
    }
}

@available(iOS 26.0, *)
struct FMCalculatorTool: Tool {
    let name = "calculate"
    let description = "Rechnet einen mathematischen Ausdruck exakt aus, z. B. '(12.5*3)^2/7'."
    let run: ToolExecutorFn
    @Generable
    struct Arguments {
        @Guide(description: "Mathematischer Ausdruck")
        var expression: String
    }
    func call(arguments: Arguments) async throws -> String {
        await run(name, JSONValue.object(["expression": .string(arguments.expression)]).jsonString)
    }
}

@available(iOS 26.0, *)
struct FMFileTool: Tool {
    let name = "create_file"
    let description = "Erstellt eine Datei (txt, md, csv, json, html oder pdf) mit dem vollständigen Inhalt und zeigt sie im Chat zum Öffnen und Teilen."
    let run: ToolExecutorFn
    @Generable
    struct Arguments {
        @Guide(description: "Dateiname mit Endung, z. B. Notizen.md")
        var fileName: String
        @Guide(description: "Kompletter Inhalt der Datei")
        var content: String
    }
    func call(arguments: Arguments) async throws -> String {
        await run(name, JSONValue.object(["name": .string(arguments.fileName), "content": .string(arguments.content)]).jsonString)
    }
}

@available(iOS 26.0, *)
struct FMCodeTool: Tool {
    let name = "run_code"
    let description = "Führt JavaScript-Code auf dem Gerät aus (ohne Netzwerk) und liefert die Ausgabe von console.log."
    let run: ToolExecutorFn
    @Generable
    struct Arguments {
        @Guide(description: "JavaScript-Code, Ausgaben mit console.log")
        var code: String
    }
    func call(arguments: Arguments) async throws -> String {
        await run(name, JSONValue.object(["code": .string(arguments.code)]).jsonString)
    }
}

@available(iOS 26.0, *)
struct FMAskModelTool: Tool {
    let name = "ask_model"
    let description = "Gibt eine schwierige Teilaufgabe an ein stärkeres Modell weiter und liefert dessen Ergebnis."
    let run: ToolExecutorFn
    @Generable
    struct Arguments {
        @Guide(description: "Die vollständige Teilaufgabe mit allem nötigen Kontext")
        var task: String
    }
    func call(arguments: Arguments) async throws -> String {
        await run(name, JSONValue.object(["task": .string(arguments.task), "model": "smart"]).jsonString)
    }
}
#endif
