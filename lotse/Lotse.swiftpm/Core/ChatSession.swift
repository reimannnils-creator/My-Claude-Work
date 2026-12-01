// ChatSession.swift – ein offener Chat: Senden, Streamen, Werkzeugschleife (Agent), Titel,
// Folgevorschläge und automatische Erinnerung.

import Foundation
import Observation
import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

@MainActor
@Observable
final class StreamState {
    var messageID: String
    var text = ""
    var reasoning = ""
    var toolCalls: [ToolCallRecord] = []
    var imageIDs: [String] = []
    var fileIDs: [String] = []
    var status: String?
    var startedAt = Date()
    var firstTokenAt: Date?
    var chainRun: ChainRun?

    init(messageID: String) { self.messageID = messageID }

    var isThinking: Bool { text.isEmpty && imageIDs.isEmpty && fileIDs.isEmpty && chainRun == nil }
}

@MainActor
@Observable
final class ChatSession: Identifiable {
    let id: String
    var conversation: Conversation
    var streaming: StreamState?
    var draft = ""
    var draftAttachments: [Attachment] = []
    var followUps: [String] = []
    var reasoning: ReasoningLevel = .off
    /// 1.4: Nächste Nachricht startet einen Agenten, der selbstständig über viele Runden weiterarbeitet
    var agentMode = false
    var lastError: String?
    var generationCount = 0
    private var task: Task<Void, Never>?
    @ObservationIgnored private let store: AppStore
    @ObservationIgnored private lazy var tools = ToolBox(store: store)

    var isGenerating: Bool { streaming != nil }

    init(conversation: Conversation, store: AppStore) {
        self.id = conversation.id
        self.conversation = conversation
        self.store = store
        self.reasoning = store.settings.reasoningDefault ? .medium : .off
    }

    var model: ModelRef? { conversation.model ?? store.effectiveDefaultModel }

    var isEmpty: Bool { conversation.messages.isEmpty }

    func setModel(_ m: ModelRef) {
        conversation.model = m
        if !conversation.messages.isEmpty { persist() }
    }

    func persist() {
        conversation.updatedAt = Date()
        store.save(conversation)
    }

    // MARK: Senden

    func send(_ textOverride: String? = nil) {
        let text = (textOverride ?? draft).trimmingCharacters(in: .whitespacesAndNewlines)
        guard !isGenerating, !text.isEmpty || !draftAttachments.isEmpty else { return }
        // Schrägstrich-Befehl für Ketten: "/kette Name: Eingabe" wird im Composer aufgelöst
        if conversation.model == nil { conversation.model = store.effectiveDefaultModel }
        let user = Message(role: .user, text: text, attachments: draftAttachments)
        withAnimation(Theme.spring) { conversation.messages.append(user) }
        draft = ""
        draftAttachments = []
        followUps = []
        persist()
        Haptics.tap(store)
        generate()
    }

    func stop() {
        // Bugfix: nur die lokale Engine anhalten, wenn dieser Chat sie nutzt – sonst stoppte „Stopp“ auch einen lokalen Agenten.
        if model?.isLocal == true { LocalLLM.shared.requestStop(); LlamaEngine.shared.requestStop() }
        task?.cancel()
    }

    func regenerate(_ messageID: String, using other: ModelRef? = nil) {
        guard !isGenerating, let idx = conversation.messages.firstIndex(where: { $0.id == messageID }) else { return }
        let old = conversation.messages[idx]
        conversation.messages.removeSubrange(idx...)
        var alts = old.alternatives
        if !old.text.isEmpty { alts.append(old.text) }
        followUps = []
        generate(alternatives: alts, modelOverride: other)
    }

    func edit(_ messageID: String, newText: String) {
        guard !isGenerating, let idx = conversation.messages.firstIndex(where: { $0.id == messageID }) else { return }
        conversation.messages[idx].text = newText
        conversation.messages.removeSubrange((idx + 1)...)
        followUps = []
        persist()
        generate()
    }

    func delete(_ messageID: String) {
        guard !isGenerating else { return }
        conversation.messages.removeAll { $0.id == messageID }
        persist()
    }

    func setFeedback(_ messageID: String, _ value: Int) {
        guard let i = conversation.messages.firstIndex(where: { $0.id == messageID }) else { return }
        conversation.messages[i].feedback = conversation.messages[i].feedback == value ? 0 : value
        persist()
    }

    /// Kette direkt aus dem Chat starten.
    func runChain(_ chain: Chain, input: String) {
        guard !isGenerating else { return }
        if conversation.model == nil { conversation.model = store.effectiveDefaultModel }
        conversation.messages.append(Message(role: .user, text: "\(chain.name): \(input)"))
        persist()
        let assistant = Message(role: .assistant, text: "", modelLabel: "Ablauf · \(chain.name)")
        conversation.messages.append(assistant)
        let st = StreamState(messageID: assistant.id)
        streaming = st
        let current = model
        task = Task { [weak self] in
            guard let self else { return }
            let runner = ChainRunner(store: self.store)
            let outcome = await runner.run(chain, input: input, conversationID: self.conversation.id, currentModel: current) { run in
                st.chainRun = run
            }
            st.chainRun = outcome.run
            st.imageIDs = outcome.imageIDs
            st.fileIDs = outcome.fileIDs
            st.text = outcome.finalText
            self.finish(st, stats: nil, error: outcome.run.steps.contains { $0.status == .failed } ? "Ein Schritt des Ablaufs ist fehlgeschlagen." : nil, alternatives: [])
        }
    }

    // MARK: Agent-Schleife

    private func generate(alternatives: [String] = [], modelOverride: ModelRef? = nil) {
        guard let model = modelOverride ?? self.model else {
            lastError = "Kein Modell eingerichtet. Lege in den Einstellungen einen Anbieter an oder lade ein lokales Modell."
            store.show(lastError!, symbol: "exclamationmark.triangle.fill", error: true)
            return
        }
        lastError = nil
        let useChain = store.settings.autoChain.enabled
        let chainModels = autoChainModels(chat: model)
        let shownModel = useChain ? chainModels.answerer : model
        let label = useChain ? "Mit Plan · \(store.displayName(chainModels.answerer))" : store.displayName(model)
        let assistant = Message(role: .assistant, text: "", modelLabel: label, modelRef: shownModel)
        conversation.messages.append(assistant)
        let st = StreamState(messageID: assistant.id)
        streaming = st
        generationCount += 1
        // Cloud-Antworten dürfen kurz im Hintergrund weiterlaufen; lokale Modelle nutzen die GPU und pausieren dann.
        if case .cloud = Backends.modelClass(shownModel, store: store) { beginBackgroundWork() }
        if store.settings.notifyWhenDone { Task { await Notifier.requestIfUndetermined() } }
        task = Task { [weak self] in
            if useChain {
                await self?.runAutoChain(planner: chainModels.planner, answerer: chainModels.answerer, stream: st, alternatives: alternatives)
            } else {
                await self?.runAgent(model: model, stream: st, alternatives: alternatives)
            }
        }
    }

    // MARK: Modellkette (immer an)

    /// Modelle der beiden Stufen: Einstellung, sonst schnelles Modell (Stufe 1) bzw. Chat-Modell (Stufe 2).
    func autoChainModels(chat: ModelRef) -> (planner: ModelRef, answerer: ModelRef) {
        let cfg = store.settings.autoChain
        let answerer = cfg.answerer.flatMap { store.isUsable($0) ? $0 : nil } ?? chat
        let planner = cfg.planner.flatMap { store.isUsable($0) ? $0 : nil }
            ?? Backends.resolve(hint: .fast, current: answerer, store: store) ?? answerer
        return (planner, answerer)
    }

    /// Stufe 1 plant (Arbeitsanweisung + Dateien), Stufe 2 antwortet mit diesem Material über die normale Agent-Schleife.
    private func runAutoChain(planner: ModelRef, answerer: ModelRef, stream st: StreamState, alternatives: [String]) async {
        let cfg = store.settings.autoChain
        let question = conversation.messages.last { $0.role == .user && $0.id != st.messageID }
        var run = ChainRun(chainID: ChatSession.autoChainID, chainName: "Plan", input: question?.text ?? "",
                           steps: [ChainRun.StepResult(stepID: "plan", title: "Stufe 1 · Planen", modelLabel: store.displayName(planner), status: .running),
                                   ChainRun.StepResult(stepID: "answer", title: "Stufe 2 · Antworten", modelLabel: store.displayName(answerer), status: .pending)])
        st.chainRun = run
        st.status = "Plant"

        // Eingabe für Stufe 1: kurzer Verlauf, Nachricht, Anhänge
        var input = ""
        let history = conversation.messages.filter { m in
            m.id != st.messageID && m.id != question?.id && (m.role == .user || m.role == .assistant) && !m.text.isEmpty
        }.suffix(4)
        if !history.isEmpty {
            input += "Bisheriger Verlauf (Auszug):\n"
            input += history.map { ($0.role == .user ? "Nutzer: " : "Assistent: ") + String($0.text.prefix(800)) }.joined(separator: "\n")
            input += "\n\n"
        }
        input += "Nachricht des Nutzers:\n" + (question?.text ?? "")
        for a in question?.attachments ?? [] {
            if a.kind == .image {
                input += "\n\n[Bild „\(a.filename)“]"
                if let info = a.imageInfo, !info.isEmpty { input += " Inhalt laut Bilderkennung: \(info)" }
                if let t = a.extractedText, !t.isEmpty { input += "\nErkannter Text:\n" + String(t.prefix(4000)) }
            } else {
                input += AttachmentText.block(a, budget: 12_000)
            }
        }
        var system = Prompts.planner
        if !cfg.plannerFiles { system += "\nLege keine Dateien an: \"files\" bleibt eine leere Liste." }

        var plannerText = ""
        let start = Date()
        do {
            let backend = try Backends.make(for: planner, store: store) { _, _ in "Werkzeuge sind in Stufe 1 nicht verfügbar." }
            let req = ChatRequest(model: planner.modelID, system: system, messages: [ProviderMessage(role: .user, text: input)],
                                  tools: [], temperature: 0.3, maxTokens: 3000,
                                  reasoning: cfg.plannerThinking ? .medium : .off)
            var header = false
            for try await ev in backend.stream(req) {
                try Task.checkCancellation()
                switch ev {
                case .text(let t): plannerText += t
                case .reasoning(let r):
                    if !header { st.reasoning += "Stufe 1 · Planen\n"; header = true }
                    st.reasoning += r
                case .status(let s): st.status = s
                default: break
                }
            }
        } catch is CancellationError {
            run.steps[0].status = .failed
            run.steps[0].output = "Abgebrochen."
            st.chainRun = run
            finish(st, stats: nil, error: nil, alternatives: alternatives)
            return
        } catch {
            if Task.isCancelled {
                run.steps[0].status = .failed
                st.chainRun = run
                finish(st, stats: nil, error: nil, alternatives: alternatives)
                return
            }
            run.steps[0].status = .failed
            run.steps[0].output = error.localizedDescription
            st.chainRun = run
            finish(st, stats: MessageStats(seconds: Date().timeIntervalSince(start)),
                   error: "Stufe 1 (Planen) ist fehlgeschlagen: \(error.localizedDescription)", alternatives: alternatives)
            return
        }

        // Ergebnis von Stufe 1 auswerten und Material-Dateien anlegen
        let plan = AutoChainPlan.parse(plannerText, fallback: question?.text ?? "")
        var names: [String] = []
        var brief = "Arbeitsanweisung (vorbereitet im Planungsschritt):\n" + plan.prompt
        for f in plan.files.prefix(cfg.plannerFiles ? 3 : 0) {
            let format = FileFormat.normalize(nil, name: f.name)
            if let saved = try? store.saveFile(name: f.name, format: format, content: f.content, conversationID: conversation.id) {
                st.fileIDs.append(saved.id)
                names.append(saved.name)
            }
            brief += "\n\n<datei name=\"\(f.name)\">\n\(String(f.content.prefix(20_000)))\n</datei>"
        }
        run.steps[0].output = plan.prompt + (names.isEmpty ? "" : "\n\nDateien für Stufe 2: " + names.joined(separator: ", "))
        run.steps[0].status = .done
        run.steps[1].status = .running
        st.chainRun = run
        st.status = nil
        if !st.reasoning.isEmpty && !st.reasoning.hasSuffix("\n\n") { st.reasoning += "\n\n" }

        // Stufe 2: normale Agent-Schleife mit dem Material aus Stufe 1
        let answerReasoning: ReasoningLevel = cfg.answererThinking ? (reasoning == .off ? .medium : reasoning) : reasoning
        await runAgent(model: answerer, stream: st, alternatives: alternatives,
                       brief: brief, reasoningOverride: answerReasoning, reasoningHeader: "Stufe 2 · Antworten\n")
    }

    #if canImport(UIKit)
    @ObservationIgnored private var backgroundID: UIBackgroundTaskIdentifier = .invalid
    #endif

    private func beginBackgroundWork() {
        #if canImport(UIKit)
        endBackgroundWork()
        backgroundID = UIApplication.shared.beginBackgroundTask(withName: "lotse.answer") { [weak self] in
            Task { @MainActor in self?.endBackgroundWork() }
        }
        #endif
    }

    private func endBackgroundWork() {
        #if canImport(UIKit)
        if backgroundID != .invalid {
            UIApplication.shared.endBackgroundTask(backgroundID)
            backgroundID = .invalid
        }
        #endif
    }

    private var appIsActive: Bool {
        #if canImport(UIKit)
        return UIApplication.shared.applicationState == .active
        #else
        return true
        #endif
    }

    private func runAgent(model: ModelRef, stream st: StreamState, alternatives: [String],
                          brief: String? = nil, reasoningOverride: ReasoningLevel? = nil, reasoningHeader: String? = nil) async {
        let cls = Backends.modelClass(model, store: store)
        let allAttachments = conversation.messages.flatMap(\.attachments)
        let ctx = ToolContext(conversationID: conversation.id, currentModel: model, attachments: allAttachments, incognito: conversation.isIncognito)
        var specs = tools.specs(for: model, context: ctx, compact: cls.compact)
        if case .local = cls {
            let large = (store.localModels.first(where: { $0.id == model.modelID })?.sizeBytes ?? 0) > 1_800_000_000
            if store.settings.autoToolSelection {
                // Werkzeuge passend zur Nachricht wählen: kurzer Prompt für kleine Modelle, trotzdem alles erreichbar.
                let lastUser = conversation.messages.last { $0.role == .user && $0.id != st.messageID }
                specs = ToolRouter.select(specs, message: lastUser?.text ?? "", hasAttachments: !(lastUser?.attachments.isEmpty ?? true),
                                          cls: cls, largeLocal: large)
            } else {
                // Kleine Modelle: nur wenige, wichtige Werkzeuge (kürzerer Prompt, weniger Fehlaufrufe)
                var keep: Set<String> = ["generate_image", "calculate", "remember", "ask_model"]
                if large { keep.formUnion(["create_file", "create_svg", "run_code", "read_attachment", "set_reminder"]) }
                specs = specs.filter { keep.contains($0.name) }
            }
        }
        // Lange Chats für kleine Modelle verdichten, statt alte Nachrichten einfach abzuschneiden
        if !cls.isCloud && store.settings.compactLongChats && !conversation.isIncognito {
            await compactIfNeeded(model: model, excluding: st.messageID, status: st)
        }
        var system = Backends.systemPrompt(for: model, conversation: conversation, store: store, toolNames: specs.map(\.name))
        if let summary = conversation.contextSummary, !summary.isEmpty, (conversation.contextSummaryCount ?? 0) > 0 {
            system += "\n\n# Zusammenfassung des früheren Gesprächs\n" + summary
        }
        var messages = buildMessages(model: model, cls: cls, excluding: st.messageID)
        // Modellkette: Arbeitsanweisung und Dateien aus Stufe 1 vor die letzte Nutzernachricht setzen
        if let brief, let idx = messages.lastIndex(where: { $0.role == .user }) {
            messages[idx].text = brief + "\n\n---\nUrsprüngliche Nachricht des Nutzers:\n" + messages[idx].text
        }
        let effectiveReasoning = reasoningOverride ?? reasoning
        var headerShown = false
        var stats = MessageStats()
        let start = Date()
        let executor: ToolExecutorFn = { [weak self] name, args in
            guard let self else { return "" }
            return await self.runTool(name: name, arguments: args, context: ctx, stream: st)
        }
        do {
            let backend = try Backends.make(for: model, store: store, executor: executor)
            var maxTokens = store.settings.maxOutputTokens
            if case .local = cls { maxTokens = min(maxTokens, max(256, store.settings.localContext / 2)) }
            if case .apple = cls { maxTokens = min(maxTokens, 1500) }
            let usesFrameworkTools: Bool = { if case .apple = cls { return true }; return false }()
            let maxRounds = 12
            for round in 0..<maxRounds {
                try Task.checkCancellation()
                let req = ChatRequest(model: model.modelID, system: system, messages: messages,
                                      tools: usesFrameworkTools ? [] : specs,
                                      temperature: store.settings.temperature, maxTokens: maxTokens, reasoning: effectiveReasoning)
                var roundText = ""
                var calls: [ProviderToolCall] = []
                var thinking: [ThinkingBlock] = []
                var buffer = ""
                var lastFlush = Date()
                if round > 0 && !st.text.isEmpty && !st.text.hasSuffix("\n") { st.text += "\n\n" }
                for try await ev in backend.stream(req) {
                    switch ev {
                    case .text(let t):
                        if st.firstTokenAt == nil {
                            st.firstTokenAt = Date()
                            st.status = nil
                        }
                        roundText += t
                        buffer += t
                        if Date().timeIntervalSince(lastFlush) > 0.045 || buffer.count > 400 {
                            st.text += buffer
                            buffer = ""
                            lastFlush = Date()
                        }
                    case .reasoning(let r):
                        if let h = reasoningHeader, !headerShown { st.reasoning += h; headerShown = true }
                        st.reasoning += r
                    case .toolCall(let c):
                        calls.append(c)
                    case .thinkingBlock(let b):
                        thinking.append(b)
                    case .usage(let i, let o):
                        if let i { stats.inputTokens = (stats.inputTokens ?? 0) + i }
                        if let o { stats.outputTokens = (stats.outputTokens ?? 0) + o }
                    case .stats(let tps):
                        stats.tokensPerSecond = tps
                    case .status(let text):
                        if st.firstTokenAt == nil { st.status = text }
                    case .finished:
                        break
                    }
                }
                if !buffer.isEmpty { st.text += buffer }
                if calls.isEmpty { break }
                // Bugfix: In der letzten Runde wurden Werkzeuge noch ausgeführt, das Modell bekam aber keine
                // Gelegenheit mehr zu antworten – die Antwort fehlte. Jetzt endet die Schleife mit einer Antwort.
                if round == maxRounds - 1 {
                    if st.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        st.text = "Ich habe sehr viele Arbeitsschritte gebraucht und hier angehalten. Schreib „weiter“, dann mache ich an dieser Stelle weiter."
                    }
                    break
                }
                messages.append(ProviderMessage(role: .assistant, text: roundText, toolCalls: calls, thinking: thinking))
                for c in calls {
                    try Task.checkCancellation()
                    var out = await runTool(name: c.name, arguments: c.arguments, context: ctx, stream: st)
                    if round >= maxRounds - 3 && c.id == calls.last?.id {
                        out += "\n\n(Hinweis von Lotse: Das Werkzeuglimit ist fast erreicht. Antworte jetzt abschließend mit dem, was du hast.)"
                    }
                    messages.append(ProviderMessage(role: .tool, text: out, toolCallID: c.id, toolName: c.name))
                }
            }
            stats.seconds = Date().timeIntervalSince(start)
            finish(st, stats: stats, error: nil, alternatives: alternatives)
        } catch is CancellationError {
            stats.seconds = Date().timeIntervalSince(start)
            finish(st, stats: stats, error: nil, alternatives: alternatives)
        } catch {
            stats.seconds = Date().timeIntervalSince(start)
            if Task.isCancelled {
                finish(st, stats: stats, error: nil, alternatives: alternatives)
            } else {
                finish(st, stats: stats, error: error.localizedDescription, alternatives: alternatives)
            }
        }
    }

    /// Führt ein Werkzeug aus und zeigt den Fortschritt im Chat.
    private func runTool(name: String, arguments: String, context: ToolContext, stream st: StreamState) async -> String {
        var rec = ToolCallRecord(name: name, arguments: arguments)
        st.toolCalls.append(rec)
        st.status = ToolLabels.running(name)
        let result = await tools.execute(name: name, arguments: arguments, context: context, session: self)
        rec.result = result.text
        rec.status = result.isError ? .failed : .done
        rec.finishedAt = Date()
        if let i = st.toolCalls.firstIndex(where: { $0.id == rec.id }) { st.toolCalls[i] = rec }
        if !result.imageIDs.isEmpty {
            withAnimation(.smooth) { st.imageIDs += result.imageIDs }
            Haptics.success(store)
        }
        if !result.fileIDs.isEmpty {
            withAnimation(.smooth) { st.fileIDs += result.fileIDs }
            Haptics.success(store)
        }
        st.status = nil
        return result.text
    }

    private func finish(_ st: StreamState, stats: MessageStats?, error: String?, alternatives: [String]) {
        endBackgroundWork()
        guard let i = conversation.messages.firstIndex(where: { $0.id == st.messageID }) else {
            streaming = nil
            task = nil
            return
        }
        // Modellkette: laufende Stufe abschließen
        if var run = st.chainRun, run.chainID == ChatSession.autoChainID {
            for k in run.steps.indices where run.steps[k].status == .running || run.steps[k].status == .pending {
                run.steps[k].status = (error == nil && !Task.isCancelled && run.steps[k].status == .running) ? .done : .failed
            }
            st.chainRun = run
        }
        var m = conversation.messages[i]
        m.text = st.text.trimmingCharacters(in: .whitespacesAndNewlines)
        m.reasoning = st.reasoning.isEmpty ? nil : st.reasoning
        m.toolCalls = st.toolCalls
        m.imageIDs = st.imageIDs
        m.fileIDs = st.fileIDs.isEmpty ? nil : st.fileIDs
        m.chainRun = st.chainRun
        m.stats = stats
        m.error = error
        m.alternatives = alternatives
        if !st.reasoning.isEmpty {
            m.thoughtSeconds = max(1, (st.firstTokenAt ?? Date()).timeIntervalSince(st.startedAt))
        }
        if let tps = stats?.tokensPerSecond, tps > 0 { m.stats?.tokensPerSecond = tps }
        else if let s = stats, let out = s.outputTokens, let secs = s.seconds, secs > 0 { m.stats?.tokensPerSecond = Double(out) / secs }
        if m.text.isEmpty && m.imageIDs.isEmpty && (m.fileIDs ?? []).isEmpty && error == nil && m.chainRun == nil {
            m.text = "_(keine Antwort)_"
        }
        conversation.messages[i] = m
        streaming = nil
        task = nil
        persist()
        // Haptik nur bei Fehlern – eine normale Antwort braucht keine Rückmeldung.
        if error != nil {
            Haptics.error(store)
        } else {
            Task { await afterReply() }
        }
        // Mitteilung, wenn die Antwort fertig wurde, während Lotse nicht im Vordergrund war.
        if store.settings.notifyWhenDone, !appIsActive, !conversation.isIncognito {
            let title = conversation.title == "Neuer Chat" ? "Antwort ist fertig" : conversation.title
            let body = error ?? (m.text.isEmpty ? "Dein Ergebnis liegt bereit." : String(m.text.prefix(140)))
            Task { await Notifier.notifyDone(title: title, body: body) }
        }
    }

    // MARK: Nachbearbeitung (Titel, Vorschläge, Erinnerung)

    private func afterReply() async {
        let s = store.settings
        let userCount = conversation.messages.filter { $0.role == .user }.count
        if !conversation.titleGenerated && s.titleAuto && userCount >= 1 {
            await generateTitle()
        }
        if s.suggestFollowUps, let fast = Backends.resolve(hint: .fast, current: model, store: store), !fast.isLocal {
            await generateFollowUps(with: fast)
        }
        if s.autoMemory && s.memoryEnabled && !conversation.isIncognito, let fast = Backends.resolve(hint: .fast, current: model, store: store), !fast.isLocal {
            await extractMemories(with: fast)
        }
    }

    private func excerpt(maxChars: Int) -> String {
        var lines: [String] = []
        for m in conversation.messages.suffix(6) where m.role == .user || m.role == .assistant {
            lines.append((m.role == .user ? "Nutzer: " : "Assistent: ") + String(m.text.prefix(1200)))
        }
        return String(lines.joined(separator: "\n").suffix(maxChars))
    }

    private func generateTitle() async {
        let firstUser = conversation.messages.first { $0.role == .user }?.text ?? ""
        var title = ""
        if let m = Backends.resolve(hint: .fast, current: model, store: store), !m.isLocal {
            title = (try? await Backends.complete(model: m, system: Prompts.title, user: excerpt(maxChars: 2500), store: store, maxTokens: 30, temperature: 0.3)) ?? ""
        }
        title = title.replacingOccurrences(of: "\"", with: "").replacingOccurrences(of: "„", with: "").replacingOccurrences(of: "“", with: "")
            .replacingOccurrences(of: "*", with: "").replacingOccurrences(of: "#", with: "")
            .trimmingCharacters(in: .whitespacesAndNewlines.union(.punctuationCharacters))
        if let nl = title.firstIndex(of: "\n") { title = String(title[..<nl]) }
        if title.isEmpty || title.count > 60 {
            title = ChatSession.heuristicTitle(firstUser)
        }
        conversation.title = title
        conversation.titleGenerated = true
        persist()
    }

    static func heuristicTitle(_ text: String) -> String {
        let words = text.replacingOccurrences(of: "\n", with: " ").split(separator: " ").prefix(6)
        var t = words.joined(separator: " ")
        if t.count > 42 { t = String(t.prefix(40)) + "…" }
        return t.isEmpty ? "Neuer Chat" : t
    }

    private func generateFollowUps(with m: ModelRef) async {
        guard let raw = try? await Backends.complete(model: m, system: Prompts.followUps, user: excerpt(maxChars: 3000), store: store, maxTokens: 200, temperature: 0.6) else { return }
        guard let start = raw.firstIndex(of: "["), let end = raw.lastIndex(of: "]"),
              let arr = JSONValue.parse(String(raw[start...end]))?.array else { return }
        let items = arr.compactMap { $0.string?.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty && $0.count < 90 }
        if !isGenerating { withAnimation(.smooth) { followUps = Array(items.prefix(3)) } }
    }

    private func extractMemories(with m: ModelRef) async {
        let existing = store.memories.prefix(60).map { "[\($0.id)] \($0.text)" }.joined(separator: "\n")
        let lastExchange = conversation.messages.suffix(2).map { ($0.role == .user ? "Nutzer: " : "Assistent: ") + String($0.text.prefix(2000)) }.joined(separator: "\n")
        let input = "Bestehende Erinnerungen:\n\(existing.isEmpty ? "(keine)" : existing)\n\nLetzter Austausch:\n\(lastExchange)"
        guard let raw = try? await Backends.complete(model: m, system: Prompts.memoryExtraction, user: input, store: store, maxTokens: 400, temperature: 0.1),
              let start = raw.firstIndex(of: "{"), let end = raw.lastIndex(of: "}"),
              let j = JSONValue.parse(String(raw[start...end])) else { return }
        var changed = 0
        for a in j["add"]?.array ?? [] {
            if let t = a.string ?? a["text"]?.string, store.addMemory(t, source: .automatic) != nil { changed += 1 }
        }
        for u in j["update"]?.array ?? [] {
            if let id = u["id"]?.string, let t = u["text"]?.string, var mem = store.memories.first(where: { $0.id == id }) {
                mem.text = t
                store.updateMemory(mem)
                changed += 1
            }
        }
        for r in j["remove"]?.array ?? [] {
            if let id = r.string ?? r["id"]?.string, store.memories.contains(where: { $0.id == id }) {
                store.deleteMemory(id)
                changed += 1
            }
        }
        if changed > 0 { store.show("Gedächtnis aktualisiert", symbol: "bookmark") }
    }

    // MARK: Kontext-Verdichtung (kleine Modelle)

    /// Fasst ältere Nachrichten zusammen, wenn ein lokales/Apple-Modell sonst Verlauf verlieren würde.
    private func compactIfNeeded(model: ModelRef, excluding: String, status st: StreamState) async {
        // gleicher Filter wie in buildMessages, damit die übersprungene Anzahl genau passt
        let msgs = conversation.messages.filter { $0.id != excluding && ($0.role == .user || $0.role == .assistant) }
        let done = conversation.contextSummaryCount ?? 0
        let keepRecent = 8
        // erst verdichten, wenn deutlich mehr als die letzten Nachrichten ungefasst sind
        guard msgs.count - done > keepRecent + 8 else { return }
        let upTo = msgs.count - keepRecent
        guard upTo > done else { return }
        let chunk = msgs[done..<upTo].filter { !$0.text.isEmpty }
            .map { ($0.role == .user ? "Nutzer: " : "Assistent: ") + String($0.text.prefix(1_500)) }.joined(separator: "\n")
        var input = ""
        if let old = conversation.contextSummary, !old.isEmpty { input += "Bisherige Zusammenfassung:\n\(old)\n\n" }
        input += "Neue Nachrichten:\n" + String(chunk.suffix(12_000))
        st.status = "Fasst den Verlauf zusammen"
        // schnelles Modell bevorzugen (Cloud, wenn eingerichtet), sonst das Chat-Modell selbst
        let helper = Backends.resolve(hint: .fast, current: model, store: store) ?? model
        let summary = (try? await Backends.complete(model: helper, system: Prompts.summarize, user: input, store: store, maxTokens: 600, temperature: 0.2)) ?? ""
        st.status = nil
        let clean = AgentCenter.stripThink(summary)
        guard clean.count > 40 else { return }
        conversation.contextSummary = String(clean.prefix(3_000))
        conversation.contextSummaryCount = upTo
        persist()
    }

    // MARK: Nachrichten für den Anbieter

    private func buildMessages(model: ModelRef, cls: ModelClass, excluding: String) -> [ProviderMessage] {
        let vision = Backends.supportsVision(model, store: store)
        let pdfNative = Backends.supportsPDF(model, store: store)
        let budget: Int
        switch cls {
        case .cloud: budget = 60_000
        case .apple: budget = 1_500
        case .local: budget = max(1_500, store.settings.localContext * 2)
        }
        var msgs = conversation.messages.filter { $0.id != excluding && ($0.role == .user || $0.role == .assistant) }
        if case .cloud = cls {
            msgs = Array(msgs.suffix(80))
        } else {
            // bereits zusammengefasste Nachrichten weglassen (stehen als Zusammenfassung im System-Prompt)
            let skip = min(conversation.contextSummaryCount ?? 0, max(0, msgs.count - 2))
            if skip > 0 && conversation.contextSummary?.isEmpty == false { msgs = Array(msgs.dropFirst(skip)) }
            msgs = Array(msgs.suffix(20))
        }
        // Bilder nur für die letzten drei Nutzernachrichten mit Bildern mitsenden
        let imageMessageIDs = Set(msgs.filter { m in m.role == .user && m.attachments.contains { $0.kind == .image } }.suffix(3).map(\.id))
        var out: [ProviderMessage] = []
        for m in msgs {
            if m.role == .assistant {
                var t = m.text
                if t.isEmpty && !m.imageIDs.isEmpty { t = "[Bild erzeugt]" }
                let madeFiles = (m.fileIDs ?? []).compactMap { store.file($0)?.name }
                if !madeFiles.isEmpty {
                    t += (t.isEmpty ? "" : "\n") + madeFiles.map { "[Datei erstellt: \($0)]" }.joined(separator: "\n")
                }
                if m.error != nil && t.isEmpty { continue }
                if !m.imageIDs.isEmpty {
                    let prompts = m.imageIDs.compactMap { store.image($0)?.prompt }.map { "[Erzeugtes Bild: \($0.prefix(200))]" }
                    t += (t.isEmpty ? "" : "\n") + prompts.joined(separator: "\n")
                }
                out.append(ProviderMessage(role: .assistant, text: t))
                continue
            }
            var text = m.text
            var images: [BinaryPayload] = []
            var docs: [BinaryPayload] = []
            for a in m.attachments {
                let url = AppPaths.attachments.appendingPathComponent(a.storedName)
                switch a.kind {
                case .image:
                    if vision && imageMessageIDs.contains(m.id), let d = try? Data(contentsOf: url) {
                        images.append(BinaryPayload(data: d, mime: a.mime, name: a.filename))
                    } else if (a.extractedText ?? "").isEmpty == false || (a.imageInfo ?? "").isEmpty == false {
                        text += "\n\n[Bild „\(a.filename)“ – das Modell sieht das Bild nicht, hier die automatische Analyse]"
                        if let info = a.imageInfo, !info.isEmpty { text += "\nInhalt (Bilderkennung): " + info }
                        if let t = a.extractedText, !t.isEmpty { text += "\nErkannter Text:\n" + String(t.prefix(budget)) }
                    } else {
                        text += "\n\n[Bild „\(a.filename)“ angehängt – dieses Modell kann keine Bilder sehen]"
                    }
                case .pdf:
                    if pdfNative, a.byteSize < 25_000_000, let d = try? Data(contentsOf: url) {
                        docs.append(BinaryPayload(data: d, mime: "application/pdf", name: a.filename))
                    } else {
                        text += AttachmentText.block(a, budget: budget)
                    }
                case .text, .file:
                    text += AttachmentText.block(a, budget: budget)
                }
            }
            out.append(ProviderMessage(role: .user, text: text, images: images, documents: docs))
        }
        return out
    }
}

enum AttachmentText {
    static func block(_ a: Attachment, budget: Int) -> String {
        guard let t = a.extractedText, !t.isEmpty else {
            return "\n\n[Datei „\(a.filename)“ angehängt – kein lesbarer Text]"
        }
        let pages = a.pageCount.map { ", \($0) Seiten" } ?? ""
        if t.count <= budget {
            return "\n\n<anhang name=\"\(a.filename)\"\(pages)>\n\(t)\n</anhang>"
        }
        return "\n\n<anhang name=\"\(a.filename)\"\(pages), gekürzt auf \(budget) von \(t.count) Zeichen – Rest mit read_attachment lesen>\n\(t.prefix(budget))\n</anhang>"
    }
}

enum ToolLabels {
    static func running(_ name: String) -> String {
        switch name {
        case "generate_image": return "Erzeugt Bild"
        case "remember": return "Merkt sich etwas"
        case "forget": return "Vergisst etwas"
        case "search_memory": return "Durchsucht Gedächtnis"
        case "use_skill": return "Lädt Skill"
        case "ask_model": return "Fragt ein anderes Modell"
        case "run_chain": return "Führt Ablauf aus"
        case "read_attachment": return "Liest Anhang"
        case "calculate": return "Rechnet"
        case "current_datetime": return "Prüft Datum"
        case "fetch_url": return "Lädt Webseite"
        case "create_file": return "Erstellt Datei"
        case "create_svg": return "Zeichnet Grafik"
        case "run_code": return "Führt Code aus"
        case "set_reminder": return "Plant Erinnerung"
        case "run_agent": return "Agent arbeitet"
        case "create_chart": return "Zeichnet Diagramm"
        case "use_toolkit": return "Nutzt Werkzeugkasten"
        case "run_python": return "Führt Python aus"
        case "run_script": return "Führt Skript aus"
        case "save_script": return "Speichert Skript"
        case "run_subagents", "spawn_subagents": return "Hilfs-Agenten arbeiten"
        case "web_search": return "Sucht im Netz"
        case "next_step": return "Plant nächste Runde"
        case "finish": return "Schließt ab"
        case "ask_user": return "Stellt eine Frage"
        case "update_plan": return "Aktualisiert Plan"
        case "ws_write": return "Schreibt Datei"
        case "ws_edit": return "Ändert Datei"
        case "ws_read": return "Liest Datei"
        case "ws_list": return "Sieht Dateien durch"
        case "ws_delete": return "Löscht Datei"
        case "ws_search": return "Durchsucht Dateien"
        default: return "Arbeitet"
        }
    }
    static func done(_ name: String) -> String {
        switch name {
        case "generate_image": return "Bild erzeugt"
        case "remember": return "Gemerkt"
        case "forget": return "Vergessen"
        case "search_memory": return "Gedächtnis durchsucht"
        case "use_skill": return "Skill geladen"
        case "ask_model": return "Anderes Modell befragt"
        case "run_chain": return "Ablauf ausgeführt"
        case "read_attachment": return "Anhang gelesen"
        case "calculate": return "Gerechnet"
        case "current_datetime": return "Datum geprüft"
        case "fetch_url": return "Webseite gelesen"
        case "create_file": return "Datei erstellt"
        case "create_svg": return "Grafik erstellt"
        case "run_code": return "Code ausgeführt"
        case "set_reminder": return "Erinnerung geplant"
        case "run_agent": return "Agent fertig"
        case "create_chart": return "Diagramm gezeichnet"
        case "use_toolkit": return "Werkzeug benutzt"
        case "run_python": return "Python ausgeführt"
        case "run_script": return "Skript ausgeführt"
        case "save_script": return "Skript gespeichert"
        case "run_subagents", "spawn_subagents": return "Hilfs-Agenten fertig"
        case "web_search": return "Im Netz gesucht"
        case "next_step": return "Nächste Runde geplant"
        case "finish": return "Abgeschlossen"
        case "ask_user": return "Frage gestellt"
        case "update_plan": return "Plan aktualisiert"
        case "ws_write": return "Datei geschrieben"
        case "ws_edit": return "Datei geändert"
        case "ws_read": return "Datei gelesen"
        case "ws_list": return "Dateien gelistet"
        case "ws_delete": return "Datei gelöscht"
        case "ws_search": return "Dateien durchsucht"
        default: return name
        }
    }
    static func symbol(_ name: String) -> String {
        switch name {
        case "generate_image": return "photo.badge.plus"
        case "remember": return "bookmark"
        case "forget": return "bookmark.slash"
        case "search_memory": return "magnifyingglass"
        case "use_skill": return "book.closed"
        case "ask_model": return "arrow.triangle.branch"
        case "run_chain": return "link"
        case "read_attachment": return "doc.text.magnifyingglass"
        case "calculate": return "function"
        case "current_datetime": return "calendar"
        case "fetch_url": return "globe"
        case "create_file": return "doc.badge.plus"
        case "create_svg": return "photo.artframe"
        case "run_code": return "curlybraces"
        case "set_reminder": return "bell"
        case "run_agent": return "bolt.horizontal.circle"
        case "create_chart": return "chart.bar.xaxis"
        case "use_toolkit": return "wrench.and.screwdriver"
        case "run_python": return "chevron.left.forwardslash.chevron.right"
        case "run_script", "save_script": return "scroll"
        case "run_subagents", "spawn_subagents": return "person.3"
        case "web_search": return "magnifyingglass.circle"
        case "next_step": return "arrow.right.circle"
        case "finish": return "checkmark.seal"
        case "ask_user": return "questionmark.bubble"
        case "update_plan": return "checklist"
        case "ws_write": return "square.and.pencil"
        case "ws_edit": return "pencil.line"
        case "ws_read": return "doc.text"
        case "ws_list": return "folder"
        case "ws_delete": return "trash"
        case "ws_search": return "text.magnifyingglass"
        default: return "gearshape"
        }
    }
}

/// Verwaltet geöffnete Chats, damit Antworten im Hintergrund weiterlaufen.
@MainActor
@Observable
final class SessionManager {
    @ObservationIgnored private var sessions: [String: ChatSession] = [:]
    @ObservationIgnored private let store: AppStore
    var current: ChatSession

    init(store: AppStore) {
        self.store = store
        let c = Conversation(model: store.effectiveDefaultModel)
        let s = ChatSession(conversation: c, store: store)
        current = s
        sessions[c.id] = s
    }

    func open(_ id: String) {
        if let s = sessions[id] {
            if !s.isGenerating, let c = store.conversation(id) { s.conversation = c }
            current = s
        } else if let c = store.conversation(id) {
            let s = ChatSession(conversation: c, store: store)
            sessions[id] = s
            current = s
        }
        store.selectedID = id
    }

    func newChat(model: ModelRef? = nil, incognito: Bool = false) {
        if current.isEmpty && !current.isGenerating && current.conversation.isIncognito == incognito {
            if let model { current.conversation.model = model }
            return
        }
        var c = Conversation(model: model ?? current.conversation.model ?? store.effectiveDefaultModel)
        if incognito { c.incognito = true }
        let s = ChatSession(conversation: c, store: store)
        sessions[c.id] = s
        current = s
        store.selectedID = nil
    }

    func closeDeleted(_ id: String) {
        sessions[id] = nil
        if current.id == id { newChat() }
    }
}
