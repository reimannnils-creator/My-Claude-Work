// AgentRunner.swift – Agent: löst ein Ziel selbstständig in mehreren Schritten mit Werkzeugen
// (Rechnen, Code, Dateien, SVG, Webseiten, Anhänge). Wird vom Werkzeug „run_agent“ und von Kettenschritten genutzt.

import Foundation

@MainActor
final class AgentBox {
    let toolbox: ToolBox
    let context: ToolContext
    var imageIDs: [String] = []
    var fileIDs: [String] = []
    var log: [String] = []
    var steps = 0

    init(toolbox: ToolBox, context: ToolContext) {
        self.toolbox = toolbox
        self.context = context
    }

    func run(name: String, arguments: String) async -> String {
        steps += 1
        let r = await toolbox.execute(name: name, arguments: arguments, context: context, session: nil)
        imageIDs += r.imageIDs
        fileIDs += r.fileIDs
        log.append(ToolLabels.done(name))
        return r.text
    }
}

struct AgentOutcome {
    var text: String
    var toolSteps: Int
    var imageIDs: [String]
    var fileIDs: [String]
    var log: [String]
    var error: String?
}

@MainActor
struct AgentRunner {
    let store: AppStore

    static let localTools: Set<String> = ["calculate", "run_code", "run_python", "create_file", "create_svg", "create_chart", "read_attachment", "current_datetime", "fetch_url", "web_search"]

    func run(goal: String, model: ModelRef, conversationID: String, attachments: [Attachment],
             maxRounds: Int = 8, onStatus: @escaping (String) -> Void = { _ in }) async -> AgentOutcome {
        let toolbox = ToolBox(store: store)
        let cls = Backends.modelClass(model, store: store)
        let ctx = ToolContext(conversationID: conversationID, currentModel: model, attachments: attachments, depth: 1, incognito: true)
        var specs = toolbox.specs(for: model, context: ctx, compact: cls.compact)
        if case .local = cls { specs = specs.filter { AgentRunner.localTools.contains($0.name) } }
        let df = DateFormatter()
        df.locale = Locale(identifier: "de_DE")
        df.dateFormat = "EEEE, d. MMMM yyyy, HH:mm"
        var system = Prompts.agent + "\n\nHeute ist \(df.string(from: Date())). Antworte in der Sprache des Ziels."
        if !specs.isEmpty { system += "\nVerfügbare Werkzeuge: " + specs.map(\.name).joined(separator: ", ") + "." }
        let box = AgentBox(toolbox: toolbox, context: ctx)
        let executor: ToolExecutorFn = { name, args in await box.run(name: name, arguments: args) }
        var messages: [ProviderMessage] = [ProviderMessage(role: .user, text: goal)]
        var finalText = ""
        do {
            let backend = try Backends.make(for: model, store: store, executor: executor)
            let usesFramework: Bool = { if case .apple = cls { return true }; return false }()
            var maxTokens = min(store.settings.maxOutputTokens, 4096)
            if case .local = cls { maxTokens = min(maxTokens, max(256, store.settings.localContext / 2)) }
            if case .apple = cls { maxTokens = min(maxTokens, 1500) }
            let rounds = max(1, min(maxRounds, 16))
            for round in 0..<rounds {
                try Task.checkCancellation()
                let req = ChatRequest(model: model.modelID, system: system, messages: messages,
                                      tools: usesFramework ? [] : specs,
                                      temperature: 0.3, maxTokens: maxTokens, reasoning: .off)
                var roundText = ""
                var calls: [ProviderToolCall] = []
                var thinking: [ThinkingBlock] = []
                for try await ev in backend.stream(req) {
                    switch ev {
                    case .text(let t): roundText += t
                    case .toolCall(let c): calls.append(c)
                    case .thinkingBlock(let b): thinking.append(b)
                    default: break
                    }
                }
                if calls.isEmpty {
                    finalText = roundText
                    break
                }
                messages.append(ProviderMessage(role: .assistant, text: roundText, toolCalls: calls, thinking: thinking))
                for c in calls {
                    try Task.checkCancellation()
                    onStatus(ToolLabels.running(c.name))
                    let out = await box.run(name: c.name, arguments: c.arguments)
                    messages.append(ProviderMessage(role: .tool, text: out, toolCallID: c.id, toolName: c.name))
                }
                if round == rounds - 1 {
                    finalText = roundText.isEmpty ? "Der Agent hat sein Schrittlimit erreicht. Die bisherigen Ergebnisse stehen oben." : roundText
                }
            }
            return AgentOutcome(text: finalText.trimmingCharacters(in: .whitespacesAndNewlines), toolSteps: box.steps,
                                imageIDs: box.imageIDs, fileIDs: box.fileIDs, log: box.log, error: nil)
        } catch is CancellationError {
            return AgentOutcome(text: finalText, toolSteps: box.steps, imageIDs: box.imageIDs, fileIDs: box.fileIDs, log: box.log, error: "Abgebrochen.")
        } catch {
            return AgentOutcome(text: finalText, toolSteps: box.steps, imageIDs: box.imageIDs, fileIDs: box.fileIDs, log: box.log, error: error.localizedDescription)
        }
    }
}
