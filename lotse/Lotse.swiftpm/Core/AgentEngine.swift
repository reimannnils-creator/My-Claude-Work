// AgentEngine.swift – der Agent-Modus: ein Agent arbeitet über viele Runden (bis zu Hunderte) an einem Ziel.
// Jede Runde schreibt er selbst den Auftrag für die nächste (next_step), hält Plan und Dateien im Arbeitsordner,
// verdichtet sein Protokoll und kann Rückfragen stellen. Offline-Modelle laufen automatisch weiter,
// Cloud-Modelle fragen nach einer einstellbaren Rundenzahl nach (Kosten).

import Foundation
import Observation
import SwiftUI
import UIKit
import BackgroundTasks

/// Live-Zustand der laufenden Runde (für die Anzeige).
@MainActor
@Observable
final class AgentLive {
    var round: Int
    var text = ""
    var reasoning = ""
    var toolCalls: [ToolCallRecord] = []
    var status: String?
    var startedAt = Date()
    init(round: Int) { self.round = round }
}

/// JSON-Schema-Helfer für Werkzeug-Parameter (kürzer und schneller zu übersetzen als große Literale).
enum Schema {
    static func string(_ d: String) -> JSONValue { .object(["type": .string("string"), "description": .string(d)]) }
    static func integer(_ d: String) -> JSONValue { .object(["type": .string("integer"), "description": .string(d)]) }
    static func number(_ d: String) -> JSONValue { .object(["type": .string("number"), "description": .string(d)]) }
    static func boolean(_ d: String) -> JSONValue { .object(["type": .string("boolean"), "description": .string(d)]) }
    static func array(_ items: JSONValue, _ d: String) -> JSONValue { .object(["type": .string("array"), "items": items, "description": .string(d)]) }
    static func object(_ props: [String: JSONValue], required: [String] = []) -> JSONValue {
        .object(["type": .string("object"), "properties": .object(props), "required": .array(required.map { JSONValue.string($0) })])
    }
}

@MainActor
@Observable
final class AgentCenter {
    var projects: [AgentProject] = []
    var selectedID: String?
    var live: [String: AgentLive] = [:]

    @ObservationIgnored let store: AppStore
    @ObservationIgnored private var tasks: [String: Task<Void, Never>] = [:]
    @ObservationIgnored private var runTokens: [String: UUID] = [:]
    @ObservationIgnored private var resumeOnActive: Set<String> = []
    @ObservationIgnored private var demo = false
    /// 1.4: laufende Hintergrund-Aufgaben (BGContinuedProcessingTask) je Agent
    @ObservationIgnored private var bgTasks: [String: BGTask] = [:]
    @ObservationIgnored private var bgRegistered = false
    static let bgPrefix = (Bundle.main.bundleIdentifier ?? "com.nilsreimann.lotse") + ".agent"

    static let controlTools: Set<String> = ["next_step", "finish", "ask_user"]
    static let maxStoredRounds = 400
    static let backgroundNote = "Pausiert, weil Lotse im Hintergrund ist – geht beim Öffnen weiter."

    init(store: AppStore) {
        self.store = store
        if DemoMode.isActive { demo = true; return }
        load()
    }

    // MARK: Laden & Speichern

    private func load() {
        let fm = FileManager.default
        var out: [AgentProject] = []
        if let files = try? fm.contentsOfDirectory(at: AgentWorkspace.root, includingPropertiesForKeys: nil) {
            for f in files where f.pathExtension == "json" {
                var p = JSONStore.loadLenient(AgentProject.self, from: f, defaults: AgentProject(title: "", goal: ""))
                guard !p.goal.isEmpty else { continue }
                // Im Hintergrund pausiert und danach von iOS beendet: wie „lief noch“ behandeln
                let pausedInBackground = p.status == .paused && (p.statusNote ?? "").hasPrefix(AgentCenter.backgroundNote)
                if p.status == .running || pausedInBackground {
                    p.status = .paused
                    p.statusNote = "Unterbrochen, weil Lotse beendet wurde."
                    if store.settings.agent.autoResumeOffline, let m = p.model, isAutomatic(m) {
                        resumeOnActive.insert(p.id)
                        p.statusNote = "Wird beim Öffnen fortgesetzt …"
                    }
                    persist(p)
                }
                out.append(p)
            }
        }
        projects = out.sorted { ($0.pinned ? 1 : 0, $0.updatedAt) > ($1.pinned ? 1 : 0, $1.updatedAt) }
    }

    func project(_ id: String?) -> AgentProject? {
        guard let id else { return nil }
        return projects.first { $0.id == id }
    }

    func save(_ p: AgentProject) {
        var p = p
        p.updatedAt = Date()
        if p.rounds.count > AgentCenter.maxStoredRounds { p.rounds.removeFirst(p.rounds.count - AgentCenter.maxStoredRounds) }
        if let i = projects.firstIndex(where: { $0.id == p.id }) { projects[i] = p } else { projects.insert(p, at: 0) }
        persist(p)
    }

    private func persist(_ p: AgentProject) {
        if demo { return }
        JSONStore.save(p, to: AgentWorkspace.projectFile(p.id))
    }

    // MARK: Projekte

    /// Modell für neue Agenten: Standardmodell (außer Apple), sonst erstes lokales, sonst erster Cloud-Anbieter.
    var defaultAgentModel: ModelRef? {
        if let m = store.settings.defaultModel, !m.isApple, store.isUsable(m) { return m }
        if let l = store.localModels.first { return ModelRef(providerID: ModelRef.localProvider, modelID: l.id) }
        for p in store.providers where p.enabled && (!p.kind.needsKey || store.apiKey(for: p) != nil) {
            if let m = p.favoriteModels.first ?? p.models.first { return ModelRef(providerID: p.id, modelID: m) }
        }
        return nil
    }

    @discardableResult
    func create(goal: String, title: String, model: ModelRef?, templateID: String?, thinking: Bool, maxRounds: Int, approvalEvery: Int) -> AgentProject {
        let g = goal.trimmingCharacters(in: .whitespacesAndNewlines)
        var p = AgentProject(title: title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? ChatSession.heuristicTitle(g) : title, goal: g)
        p.model = model
        p.templateID = templateID
        p.thinking = thinking
        p.maxRounds = max(1, min(maxRounds, 2000))
        p.approvalEvery = max(1, approvalEvery)
        p.nextPrompt = "Erste Runde: Verschaffe dir einen Überblick über Ziel und Arbeitsordner, lege mit update_plan einen konkreten Plan an und beginne mit dem ersten Punkt."
        _ = AgentWorkspace.dir(p.id)
        save(p)
        selectedID = p.id
        return p
    }

    func delete(_ id: String) {
        stopTask(id)
        // erzeugte Diagramme/Dateien des Agenten mit entfernen
        let owned = store.files.filter { $0.conversationID == "agent-\(id)" }.map(\.id)
        for f in owned { store.deleteFile(f) }
        AgentWorkspace.removeAll(id)
        projects.removeAll { $0.id == id }
        live[id] = nil
        if selectedID == id { selectedID = nil }
        updateIdleTimer()
    }

    func rename(_ id: String, to title: String) {
        guard var p = project(id) else { return }
        let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if !t.isEmpty { p.title = t; save(p) }
    }

    func togglePin(_ id: String) {
        guard var p = project(id) else { return }
        p.pinned.toggle()
        save(p)
        projects.sort { ($0.pinned ? 1 : 0, $0.updatedAt) > ($1.pinned ? 1 : 0, $1.updatedAt) }
    }

    func setModel(_ id: String, _ m: ModelRef) {
        guard var p = project(id), p.status != .running else { return }
        p.model = m
        save(p)
    }

    func update(_ id: String, _ change: (inout AgentProject) -> Void) {
        guard var p = project(id) else { return }
        change(&p)
        save(p)
    }

    /// Läuft ohne Nachfrage weiter: lokale Modelle, Apple, eigene Server im WLAN.
    func isAutomatic(_ m: ModelRef) -> Bool {
        if m.isLocal || m.isApple { return true }
        return store.provider(m.providerID)?.kind.isSelfHosted ?? false
    }

    var anyRunning: Bool { projects.contains { $0.status == .running } }

    // MARK: Steuerung

    func start(_ id: String) {
        guard var p = project(id) else { return }
        guard let model = p.model ?? defaultAgentModel else {
            store.show("Kein Modell eingerichtet. Lade ein lokales Modell oder verbinde einen Anbieter.", symbol: "exclamationmark.triangle.fill", error: true)
            return
        }
        if model.isApple {
            store.show("Apple Intelligence ist für lange Agent-Läufe zu klein. Wähle ein lokales oder Cloud-Modell.", symbol: "exclamationmark.triangle.fill", error: true)
            return
        }
        guard store.isUsable(model) else {
            store.show("Das Modell ist nicht verfügbar.", symbol: "exclamationmark.triangle.fill", error: true)
            return
        }
        if p.model == nil { p.model = model }
        if p.roundCount >= p.maxRounds { p.maxRounds = p.roundCount + max(10, p.approvalEvery) }
        if !isAutomatic(model) && p.approvedUntil <= p.roundCount {
            p.approvedUntil = p.roundCount + max(1, p.approvalEvery)
        }
        if p.status == .done {
            p.finalReport = nil
            if p.nextPrompt.isEmpty { p.nextPrompt = "Prüfe das Ergebnis noch einmal kritisch und verbessere es." }
        }
        p.status = .running
        p.statusNote = nil
        p.idleRounds = 0
        save(p)
        launch(id)
    }

    func pause(_ id: String, note: String? = "Von dir pausiert.") {
        stopTask(id)
        guard var p = project(id) else { return }
        if p.status == .running || p.status == .waitingApproval {
            p.status = .paused
            p.statusNote = note
            save(p)
        }
        updateIdleTimer()
    }

    /// Freigabe für weitere Runden (Cloud-Modelle).
    func approve(_ id: String, rounds: Int) {
        guard var p = project(id) else { return }
        p.approvedUntil = p.roundCount + max(1, rounds)
        if p.roundCount >= p.maxRounds { p.maxRounds = p.roundCount + rounds }
        p.status = .running
        p.statusNote = nil
        save(p)
        launch(id)
    }

    func answer(_ id: String, _ text: String) {
        let a = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard var p = project(id), !a.isEmpty else { return }
        let q = p.question ?? ""
        p.notes.append(q.isEmpty ? "Antwort des Nutzers: \(a)" : "Antwort des Nutzers auf deine Frage „\(q)“: \(a)")
        p.userMessages.append(AgentUserMessage(text: a, afterRound: p.roundCount))
        p.question = nil
        if p.status == .waitingUser { p.status = .paused }
        save(p)
        start(id)
    }

    /// Hinweis des Nutzers – wird in der nächsten Runde gelesen.
    func addNote(_ id: String, _ text: String) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard var p = project(id), !t.isEmpty else { return }
        p.notes.append(t)
        p.userMessages.append(AgentUserMessage(text: t, afterRound: p.roundCount))
        save(p)
        store.show(p.status == .running ? "Hinweis wird in der nächsten Runde gelesen" : "Hinweis gespeichert", symbol: "text.bubble")
    }

    /// Neuer Auftrag nach „Fertig“ oder in einer Pause.
    func continueWith(_ id: String, instruction: String) {
        let t = instruction.trimmingCharacters(in: .whitespacesAndNewlines)
        guard var p = project(id), !t.isEmpty else { return }
        p.notes.append("Neuer Auftrag des Nutzers: \(t)")
        p.userMessages.append(AgentUserMessage(text: t, afterRound: p.roundCount))
        p.nextPrompt = t
        p.finalReport = nil
        if p.status == .done || p.status == .failed { p.status = .paused }
        save(p)
        start(id)
    }

    func restore(_ id: String, checkpoint: AgentCheckpoint) {
        if project(id)?.status == .running { pause(id, note: "Pausiert für die Wiederherstellung.") }
        guard AgentWorkspace.restore(id, round: checkpoint.round), var p = project(id) else {
            store.show("Wiederherstellen fehlgeschlagen", symbol: "exclamationmark.triangle.fill", error: true)
            return
        }
        p.notes.append("Der Nutzer hat den Arbeitsordner auf den Stand nach Runde \(checkpoint.round) zurückgesetzt. Prüfe den Stand mit ws_list, bevor du weitermachst.")
        save(p)
        store.show("Stand nach Runde \(checkpoint.round) wiederhergestellt", symbol: "clock.arrow.circlepath")
    }

    private func launch(_ id: String) {
        stopTask(id)
        let token = UUID()
        runTokens[id] = token
        tasks[id] = Task { [weak self] in
            await self?.loop(id, token: token)
        }
        updateIdleTimer()
        if store.settings.agent.notify { Task { await Notifier.requestIfUndetermined() } }
        requestBackground(id)
    }

    private func stopTask(_ id: String) {
        finishBackground(id)
        runTokens[id] = nil
        if let t = tasks[id] {
            t.cancel()
            if let m = project(id)?.model, m.isLocal { LocalLLM.shared.requestStop(); LlamaEngine.shared.requestStop() }
        }
        tasks[id] = nil
        live[id] = nil
    }

    // MARK: App-Zustand

    // MARK: Hintergrund (1.4)

    /// Läuft der Agent mit einem Cloud-Modell, darf er mit „Im Hintergrund weiterarbeiten“ weitermachen,
    /// während Lotse geschlossen ist: iOS 26 zeigt dafür einen Fortschritt im System an.
    /// Lokale Modelle brauchen die Grafikeinheit, die im Hintergrund nicht erlaubt ist – sie pausieren wie bisher.
    func canWorkInBackground(_ id: String) -> Bool {
        guard let p = project(id), let m = p.model ?? defaultAgentModel else { return false }
        return store.settings.agent.backgroundWork && !m.isLocal && !m.isApple
    }

    var anyInBackground: Bool { !bgTasks.isEmpty }

    private func registerBackgroundIfNeeded() {
        guard !bgRegistered, !demo else { return }
        bgRegistered = true
        _ = BGTaskScheduler.shared.register(forTaskWithIdentifier: AgentCenter.bgPrefix + ".*", using: nil) { [weak self] task in
            Task { @MainActor in self?.attachBackground(task) }
        }
    }

    private func requestBackground(_ id: String) {
        guard canWorkInBackground(id), bgTasks[id] == nil, appIsActive, let p = project(id) else { return }
        registerBackgroundIfNeeded()
        let req = BGContinuedProcessingTaskRequest(identifier: AgentCenter.bgPrefix + "." + id,
                                                   title: "Agent: \(p.title)", subtitle: "Arbeitet weiter, auch wenn Lotse geschlossen ist")
        req.strategy = .fail
        do {
            try BGTaskScheduler.shared.submit(req)
        } catch {
            AppLog.shared.add("Hintergrund-Aufgabe nicht möglich: \(error.localizedDescription)")
        }
    }

    private func attachBackground(_ task: BGTask) {
        let id = String(task.identifier.dropFirst(AgentCenter.bgPrefix.count + 1))
        guard let p = project(id), p.status == .running else {
            task.setTaskCompleted(success: true)
            return
        }
        bgTasks[id] = task
        task.expirationHandler = { [weak self] in
            Task { @MainActor in self?.backgroundExpired(id) }
        }
        updateBackground(id)
    }

    private func updateBackground(_ id: String) {
        guard let t = bgTasks[id] as? BGContinuedProcessingTask, let p = project(id) else { return }
        t.progress.totalUnitCount = Int64(max(1, p.maxRounds))
        t.progress.completedUnitCount = Int64(min(p.roundCount, p.maxRounds))
        t.updateTitle("Agent: \(p.title)", subtitle: "Runde \(p.roundCount) von höchstens \(p.maxRounds)")
    }

    private func finishBackground(_ id: String) {
        guard let t = bgTasks.removeValue(forKey: id) else { return }
        t.setTaskCompleted(success: project(id)?.status == .done)
    }

    private func backgroundExpired(_ id: String) {
        bgTasks.removeValue(forKey: id)?.setTaskCompleted(success: false)
        guard project(id)?.status == .running else { return }
        resumeOnActive.insert(id)
        pause(id, note: AgentCenter.backgroundNote)
    }

    func sceneChanged(active: Bool, background: Bool) {
        if background {
            // mit Hintergrund-Aufgabe weiterlaufen lassen, sonst pausieren
            for p in projects where p.status == .running && bgTasks[p.id] == nil {
                resumeOnActive.insert(p.id)
                pause(p.id, note: AgentCenter.backgroundNote)
            }
        } else if active {
            let ids = resumeOnActive
            resumeOnActive.removeAll()
            for id in ids {
                if let p = project(id), p.status == .paused { start(id) }
            }
        }
        updateIdleTimer()
    }

    func updateIdleTimer() {
        UIApplication.shared.isIdleTimerDisabled = store.settings.agent.keepAwake && anyRunning
    }

    private var appIsActive: Bool { UIApplication.shared.applicationState == .active }

    private func notify(_ p: AgentProject, _ text: String) {
        if appIsActive {
            store.show("\(p.title): \(text)", symbol: "bolt.horizontal.circle")
        } else if store.settings.agent.notify {
            Task { await Notifier.notifyDone(title: "Agent · \(p.title)", body: text) }
        }
    }

    // MARK: Schleife

    private enum RoundOutcome { case ok, cancelled, failed(String) }

    private struct RoundState {
        var summary: String?
        var nextPrompt: String?
        var finishReport: String?
        var question: String?
        var plan: [AgentTask]?
        var ended = false
    }

    private func loop(_ id: String, token: UUID) async {
        var attempt = 0
        roundLoop: while !Task.isCancelled {
            guard runTokens[id] == token, let p = project(id), p.status == .running else { break roundLoop }
            guard let model = p.model ?? defaultAgentModel, store.isUsable(model), !model.isApple else {
                setState(id, .failed, note: "Kein nutzbares Modell. Wähle ein lokales oder Cloud-Modell.")
                break roundLoop
            }
            if p.roundCount >= p.maxRounds {
                setState(id, .paused, note: "Rundenlimit (\(p.maxRounds)) erreicht. Erhöhe das Limit oder tippe auf Weiter.")
                notify(p, "Rundenlimit erreicht")
                break roundLoop
            }
            if !isAutomatic(model) && p.roundCount >= p.approvedUntil {
                setState(id, .waitingApproval, note: "\(p.roundCount) Runden erledigt. Weitermachen kostet Guthaben beim Anbieter.")
                notify(p, "Wartet auf deine Freigabe für weitere Runden")
                break roundLoop
            }
            let outcome = await runRound(id: id, project: p, model: model, token: token)
            guard runTokens[id] == token else { return }
            switch outcome {
            case .ok:
                attempt = 0
                updateBackground(id)
            case .cancelled:
                return
            case .failed(let msg):
                attempt += 1
                if attempt >= 3 {
                    setState(id, .paused, note: "Fehler: \(msg) – nach drei Versuchen pausiert. Tippe auf Weiter für einen neuen Versuch.")
                    if let pp = project(id) { notify(pp, "Pausiert wegen eines Fehlers") }
                    break roundLoop
                }
                let wait = attempt == 1 ? 5 : 20
                live[id] = AgentLive(round: p.roundCount + 1)
                live[id]?.status = "Fehler – neuer Versuch in \(wait) s"
                try? await Task.sleep(nanoseconds: UInt64(wait) * 1_000_000_000)
            }
        }
        if runTokens[id] == token {
            tasks[id] = nil
            runTokens[id] = nil
            live[id] = nil
            finishBackground(id)
        }
        updateIdleTimer()
    }

    private func setState(_ id: String, _ status: AgentStatus, note: String?) {
        guard var p = project(id) else { return }
        p.status = status
        p.statusNote = note
        save(p)
        updateIdleTimer()
    }

    private func runRound(id: String, project p0: AgentProject, model: ModelRef, token: UUID) async -> RoundOutcome {
        let index = p0.roundCount + 1
        let lv = AgentLive(round: index)
        live[id] = lv
        let cls = Backends.modelClass(model, store: store)
        let small: Bool = { if case .cloud = cls { return false }; return true }()
        let settings = store.settings
        let consumedNotes = p0.notes.count
        let toolbox = ToolBox(store: store)
        let ctx = ToolContext(conversationID: "agent-\(id)", currentModel: model, attachments: [], depth: 0, incognito: true)
        let specs = agentSpecs(model: model, small: small, toolbox: toolbox, ctx: ctx)
        let system = systemPrompt(p0, model: model, tools: specs.map(\.name))
        let userText = roundInput(p0, small: small)
        var round = AgentRound(index: index, prompt: p0.nextPrompt)
        var state = RoundState()
        var messages: [ProviderMessage] = [ProviderMessage(role: .user, text: userText)]
        let maxCalls = small ? min(8, settings.agent.toolCallsPerRound) : max(4, settings.agent.toolCallsPerRound)
        let contextChars = small ? max(settings.localContext, settings.agent.localContext) * 2 : 600_000
        var callsDone = 0

        do {
            let backend = try makeBackend(model, project: p0)
            let maxTokens = small ? min(2048, max(512, max(settings.localContext, settings.agent.localContext) / 3))
                                  : min(max(settings.maxOutputTokens, 8192), 16384)
            var iterations = 0
            turnLoop: while iterations < maxCalls + 2 {
                iterations += 1
                try Task.checkCancellation()
                AgentCenter.trim(&messages, budget: contextChars)
                let req = ChatRequest(model: model.modelID, system: system, messages: messages, tools: specs,
                                      temperature: 0.4, maxTokens: maxTokens, reasoning: p0.thinking ? .medium : .off)
                var text = ""
                var calls: [ProviderToolCall] = []
                var thinking: [ThinkingBlock] = []
                var buffer = ""
                var lastFlush = Date()
                for try await ev in backend.stream(req) {
                    switch ev {
                    case .text(let t):
                        text += t
                        buffer += t
                        if Date().timeIntervalSince(lastFlush) > 0.08 || buffer.count > 500 {
                            lv.text += buffer
                            buffer = ""
                            lastFlush = Date()
                        }
                    case .reasoning(let r):
                        if lv.reasoning.count < 60_000 { lv.reasoning += r }
                    case .toolCall(let c):
                        calls.append(c)
                    case .thinkingBlock(let b):
                        thinking.append(b)
                    case .usage(let i, let o):
                        round.inputTokens += i ?? 0
                        round.outputTokens += o ?? 0
                    case .status(let s):
                        lv.status = s
                    default:
                        break
                    }
                }
                if !buffer.isEmpty { lv.text += buffer }
                let clean = AgentCenter.stripThink(text)
                if !clean.isEmpty { round.text += (round.text.isEmpty ? "" : "\n\n") + clean }
                if calls.isEmpty { break turnLoop }
                messages.append(ProviderMessage(role: .assistant, text: text, toolCalls: calls, thinking: thinking))
                for c in calls {
                    try Task.checkCancellation()
                    callsDone += 1
                    let out: String
                    if callsDone > maxCalls && !AgentCenter.controlTools.contains(c.name) && c.name != "update_plan" {
                        out = "Werkzeuglimit dieser Runde erreicht. Rufe jetzt next_step auf: summary (was erledigt ist) und next_prompt (was als Nächstes kommt)."
                    } else {
                        out = await execute(c, projectID: id, goal: p0.goal, model: model, lv: lv, round: &round, state: &state,
                                            toolbox: toolbox, ctx: ctx, small: small)
                    }
                    messages.append(ProviderMessage(role: .tool, text: out, toolCallID: c.id, toolName: c.name))
                }
                if state.ended { break turnLoop }
                if !lv.text.isEmpty && !lv.text.hasSuffix("\n\n") { lv.text += "\n\n" }
            }
        } catch {
            let cancelled = error is CancellationError || Task.isCancelled
            round.error = cancelled ? "Abgebrochen." : error.localizedDescription
            round.toolCalls = lv.toolCalls
            round.finishedAt = Date()
            if runTokens[id] == token || cancelled, var p = project(id), !round.toolCalls.isEmpty || !round.text.isEmpty {
                // Teilergebnis sichern, damit nichts verloren geht (zählt nicht als Runde)
                round.summary = cancelled ? "Runde abgebrochen." : "Runde mit Fehler beendet."
                p.rounds.append(round)
                p.memory += "\n- R\(index) (unvollständig): " + (round.changes.isEmpty ? "keine Dateiänderung" : "geändert: " + round.changes.map(\.path).joined(separator: ", "))
                save(p)
            }
            return cancelled ? .cancelled : .failed(error.localizedDescription)
        }

        round.toolCalls = lv.toolCalls
        round.reasoning = lv.reasoning.isEmpty ? nil : String(lv.reasoning.suffix(20_000))
        round.finishedAt = Date()
        guard runTokens[id] == token, var p = project(id) else { return .cancelled }
        p.roundCount = index
        p.notes.removeFirst(min(consumedNotes, p.notes.count))
        p.totalInputTokens += round.inputTokens
        p.totalOutputTokens += round.outputTokens
        if let plan = state.plan { p.plan = plan }
        p.idleRounds = round.toolCalls.isEmpty ? p.idleRounds + 1 : 0

        if let report = state.finishReport {
            round.summary = "Abgeschlossen. " + String(report.prefix(300))
            p.finalReport = report
            p.status = .done
            p.statusNote = nil
            p.nextPrompt = ""
            notify(p, "Fertig nach \(index) Runden")
        } else if let q = state.question {
            round.summary = state.summary ?? "Frage an dich: \(q)"
            p.question = q
            p.status = .waitingUser
            p.statusNote = nil
            notify(p, "Frage: \(q.prefix(120))")
        } else {
            round.summary = (state.summary?.isEmpty == false ? state.summary! : AgentCenter.autoSummary(round))
            p.nextPrompt = (state.nextPrompt?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false)
                ? state.nextPrompt!
                : AgentCenter.autoNextPrompt(round)
            if p.idleRounds >= 3 {
                p.status = .paused
                p.statusNote = "Drei Runden ohne Werkzeug – vermutlich fertig oder festgefahren. Prüfe das Ergebnis oder gib einen Hinweis."
                notify(p, "Pausiert: keine Fortschritte")
            }
        }
        p.memory += "\n- R\(index): " + String(round.summary.prefix(small ? 220 : 500))
        p.rounds.append(round)

        // Checkpoint des Arbeitsordners
        let every = settings.agent.checkpointEvery
        if every > 0 && index % every == 0 && AgentWorkspace.snapshot(id, round: index) {
            p.checkpoints.append(AgentCheckpoint(round: index, label: "Nach Runde \(index)"))
            while p.checkpoints.count > 8 {
                let old = p.checkpoints.removeFirst()
                AgentWorkspace.removeCheckpoint(id, round: old.round)
            }
        }
        save(p)
        live[id] = nil

        // Protokoll verdichten, wenn es zu lang wird
        let limit = small ? 2_400 : 9_000
        if p.memory.count > limit {
            await compactMemory(id: id, model: model, small: small, token: token)
        }
        return .ok
    }

    // MARK: Prompt

    private func systemPrompt(_ p: AgentProject, model: ModelRef, tools: [String]) -> String {
        let s = store.settings
        let df = DateFormatter()
        df.locale = Locale(identifier: "de_DE")
        df.dateFormat = "EEEE, d. MMMM yyyy"
        var t = Prompts.agentLoop
            .replacingOccurrences(of: "{{assistant_name}}", with: s.assistantName.isEmpty ? "Lotse" : s.assistantName)
            .replacingOccurrences(of: "{{date}}", with: df.string(from: Date()))
            .replacingOccurrences(of: "{{model_name}}", with: store.displayName(model))
            .replacingOccurrences(of: "{{tools}}", with: tools.joined(separator: ", "))
        if let tpl = AgentTemplate.find(p.templateID), !tpl.instructions.isEmpty {
            t += "\n\n# Arbeitsstil\n" + tpl.instructions
        }
        if !s.aboutMe.isEmpty { t += "\n\n# Über den Nutzer\n" + s.aboutMe }
        t += "\n\nAntworte in der Sprache des Ziels."
        return t
    }

    private func roundInput(_ p: AgentProject, small: Bool) -> String {
        var s = "# Ziel\n\(p.goal)\n"
        if p.plan.isEmpty {
            s += "\n# Plan\n(noch keiner – lege ihn mit update_plan an)\n"
        } else {
            let open = p.plan.filter { !$0.done }.count
            s += "\n# Plan (\(p.plan.count - open) von \(p.plan.count) erledigt)\n"
            s += p.plan.prefix(small ? 14 : 50).map { "- [\($0.done ? "x" : " ")] \($0.title)" }.joined(separator: "\n") + "\n"
        }
        if !p.memory.isEmpty {
            let mem = String(p.memory.suffix(small ? 1_800 : 9_000))
            s += "\n# Bisherige Arbeit (verdichtetes Protokoll)\n\(mem)\n"
        }
        let recent = p.rounds.suffix(small ? 2 : 5)
        if !recent.isEmpty {
            s += "\n# Letzte Runden im Detail\n"
            for r in recent {
                var line = "Runde \(r.index): \(r.summary.prefix(small ? 260 : 700))"
                let tools = Dictionary(grouping: r.toolCalls, by: \.name).map { "\($0.key)\($0.value.count > 1 ? " ×\($0.value.count)" : "")" }.sorted()
                if !tools.isEmpty { line += " [Werkzeuge: \(tools.joined(separator: ", "))]" }
                if !r.changes.isEmpty { line += " [Dateien: \(r.changes.map(\.path).joined(separator: ", "))]" }
                if let e = r.error { line += " [Fehler: \(e.prefix(200))]" }
                let failed = r.toolCalls.filter { $0.status == .failed }
                if let f = failed.last { line += " [Letzter Werkzeugfehler (\(f.name)): \(f.result.prefix(200))]" }
                s += line + "\n"
            }
        }
        s += "\n# Arbeitsordner\n" + AgentWorkspace.overview(p.id, max: small ? 25 : 120) + "\n"
        if !p.notes.isEmpty {
            s += "\n# Neue Hinweise des Nutzers (haben Vorrang)\n" + p.notes.map { "- \($0)" }.joined(separator: "\n") + "\n"
        }
        s += "\n# Auftrag für diese Runde (Runde \(p.roundCount + 1) von höchstens \(p.maxRounds))\n"
        s += p.nextPrompt.isEmpty ? "Mach mit dem nächsten offenen Punkt des Plans weiter." : p.nextPrompt
        s += "\n\nBeende die Runde mit next_step, ask_user oder finish."
        return s
    }

    static func autoSummary(_ r: AgentRound) -> String {
        if !r.changes.isEmpty { return "Dateien geändert: " + r.changes.map(\.path).joined(separator: ", ") }
        let t = r.text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !t.isEmpty { return String(t.prefix(300)) }
        return r.toolCalls.isEmpty ? "Runde ohne Ergebnis." : "Werkzeuge genutzt: " + r.toolCalls.map(\.name).joined(separator: ", ")
    }

    static func autoNextPrompt(_ r: AgentRound) -> String {
        var s = "Setze die Arbeit fort: Prüfe den Plan, erledige den nächsten offenen Punkt und beende die Runde mit next_step (oder finish, wenn alles fertig und geprüft ist)."
        let t = r.text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !t.isEmpty { s += "\nDeine letzte Notiz: " + String(t.suffix(600)) }
        return s
    }

    static func stripThink(_ s: String) -> String {
        var t = s
        while let a = t.range(of: "<think>"), let b = t.range(of: "</think>", range: a.upperBound..<t.endIndex) {
            t.removeSubrange(a.lowerBound..<b.upperBound)
        }
        if let b = t.range(of: "</think>") { t = String(t[b.upperBound...]) }
        return t.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Kürzt ältere Werkzeug-Ergebnisse, wenn der Verlauf einer Runde zu lang wird.
    static func trim(_ messages: inout [ProviderMessage], budget: Int) {
        func total() -> Int { messages.reduce(0) { $0 + $1.text.count + $1.toolCalls.reduce(0) { $0 + $1.arguments.count } } }
        var guardCount = 0
        while total() > budget && guardCount < 200 {
            guardCount += 1
            // älteste lange Werkzeug-Antwort (außer den letzten zwei Nachrichten) kürzen
            guard let i = messages.indices.dropLast(2).first(where: { messages[$0].role == .tool && messages[$0].text.count > 300 }) else {
                // sonst lange Werkzeug-Argumente (z. B. geschriebene Dateien) kürzen
                if let j = messages.indices.dropLast(2).first(where: { idx in
                    messages[idx].role == .assistant && messages[idx].toolCalls.contains { $0.arguments.count > 600 }
                }) {
                    for k in messages[j].toolCalls.indices where messages[j].toolCalls[k].arguments.count > 600 {
                        messages[j].toolCalls[k].arguments = "{\"gekürzt\": true}"
                    }
                    continue
                }
                break
            }
            messages[i].text = String(messages[i].text.prefix(200)) + " … (gekürzt)"
        }
    }

    private func makeBackend(_ model: ModelRef, project: AgentProject) throws -> ChatBackend {
        if model.isLocal {
            guard let e = store.localModels.first(where: { $0.id == model.modelID }) else {
                throw ProviderError.unavailable("Lokales Modell nicht gefunden.")
            }
            let s = store.settings
            if e.usesLlama {
                return LlamaBackend(entry: e, contextLength: max(s.localContext, s.agent.localContext), useGPU: s.localUseGPU,
                                    thinking: project.thinking && e.supportsThinking, sampling: s.localSampling, toolsEnabled: true)
            }
            return LocalBackend(entry: e, contextLength: max(s.localContext, s.agent.localContext), useGPU: s.localUseGPU,
                                thinking: project.thinking && e.supportsThinking, sampling: s.localSampling, toolsEnabled: true)
        }
        return try Backends.make(for: model, store: store) { _, _ in "Dieses Werkzeug ist hier nicht verfügbar." }
    }

    private func compactMemory(id: String, model: ModelRef, small: Bool, token: UUID) async {
        guard let p = project(id) else { return }
        var summary = ""
        do {
            let backend = try makeBackend(model, project: p)
            let req = ChatRequest(model: model.modelID, system: Prompts.agentCompact,
                                  messages: [ProviderMessage(role: .user, text: "Ziel: \(p.goal)\n\nProtokoll:\n\(p.memory.suffix(small ? 6_000 : 40_000))")],
                                  tools: [], temperature: 0.2, maxTokens: small ? 700 : 1500, reasoning: .off)
            for try await ev in backend.stream(req) {
                if case .text(let t) = ev { summary += t }
            }
        } catch {
            AppLog.shared.add("Agent-Protokoll verdichten fehlgeschlagen: \(error.localizedDescription)")
        }
        summary = AgentCenter.stripThink(summary)
        guard runTokens[id] == token || runTokens[id] == nil, var q = project(id) else { return }
        if summary.count > 80 {
            q.memory = "(verdichtet nach Runde \(q.roundCount))\n" + summary
        } else {
            q.memory = "(ältere Einträge gekürzt)\n" + String(q.memory.suffix(small ? 1_500 : 6_000))
        }
        save(q)
    }

    // MARK: Werkzeuge

    private func agentSpecs(model: ModelRef, small: Bool, toolbox: ToolBox, ctx: ToolContext) -> [ToolSpec] {
        var out: [ToolSpec] = []
        let planItem = Schema.object(["title": Schema.string("Kurzer Punkt"), "done": Schema.boolean("erledigt?")], required: ["title"])
        out.append(ToolSpec(name: "next_step",
            description: "Beendet die Runde. summary: was du in dieser Runde konkret erreicht hast. next_prompt: vollständiger, eigenständiger Auftrag für die nächste Runde (nächster Schritt, Dateien, offene Probleme). Optional plan: der aktualisierte Plan.",
            parameters: Schema.object(["summary": Schema.string("Ergebnis dieser Runde (1–4 Sätze, mit Dateinamen)"),
                                       "next_prompt": Schema.string("Auftrag für die nächste Runde"),
                                       "plan": Schema.array(planItem, "Optional: kompletter, aktualisierter Plan")],
                                      required: ["summary", "next_prompt"])))
        out.append(ToolSpec(name: "finish",
            description: "Beendet die gesamte Arbeit, wenn das Ziel vollständig erreicht und geprüft ist.",
            parameters: Schema.object(["report": Schema.string("Abschlussbericht: Ergebnis, wichtigste Dateien, Bedienung, Grenzen")], required: ["report"])))
        out.append(ToolSpec(name: "ask_user",
            description: "Stellt dem Nutzer eine Rückfrage und pausiert, bis er antwortet. Nur wenn eine Entscheidung oder Information wirklich fehlt.",
            parameters: Schema.object(["question": Schema.string("Präzise Frage, gern mit Vorschlag")], required: ["question"])))
        out.append(ToolSpec(name: "update_plan",
            description: "Legt den Plan an oder ersetzt ihn (alle Punkte, erledigte mit done=true).",
            parameters: Schema.object(["tasks": Schema.array(planItem, "Alle Planpunkte in Reihenfolge")], required: ["tasks"])))
        out.append(ToolSpec(name: "ws_write",
            description: "Schreibt eine ganze Datei in den Arbeitsordner (legt Unterordner an, überschreibt). Immer vollständiger Inhalt, keine Platzhalter.",
            parameters: Schema.object(["path": Schema.string("Pfad, z. B. app/index.html"), "content": Schema.string("Vollständiger Inhalt")], required: ["path", "content"])))
        out.append(ToolSpec(name: "ws_edit",
            description: "Ersetzt eine exakte Textstelle in einer Datei. 'find' muss genau einmal vorkommen (sonst all=true).",
            parameters: Schema.object(["path": Schema.string("Pfad"), "find": Schema.string("Exakter alter Text"),
                                       "replace": Schema.string("Neuer Text"), "all": Schema.boolean("alle Vorkommen ersetzen")],
                                      required: ["path", "find", "replace"])))
        out.append(ToolSpec(name: "ws_read",
            description: "Liest eine Datei aus dem Arbeitsordner (mit Zeilennummern). Optional nur einen Zeilenbereich.",
            parameters: Schema.object(["path": Schema.string("Pfad"), "from_line": Schema.integer("erste Zeile (ab 1)"), "to_line": Schema.integer("letzte Zeile")], required: ["path"])))
        out.append(ToolSpec(name: "ws_list",
            description: "Listet alle Dateien im Arbeitsordner mit Größe.",
            parameters: Schema.object([:])))
        if !small {
            out.append(ToolSpec(name: "ws_delete",
                description: "Löscht eine Datei aus dem Arbeitsordner.",
                parameters: Schema.object(["path": Schema.string("Pfad")], required: ["path"])))
            out.append(ToolSpec(name: "ws_search",
                description: "Sucht Text in allen Dateien des Arbeitsordners (ohne Groß-/Kleinschreibung) und liefert Datei:Zeile.",
                parameters: Schema.object(["query": Schema.string("Suchtext")], required: ["query"])))
        }
        if store.settings.pythonEnabled && PythonRunner.isAvailable {
            out.append(ToolSpec(name: "run_python",
                description: "Führt Python 3 (Standardbibliothek, ohne Internet) auf dem Gerät aus. Die Dateien des Arbeitsordners liegen im aktuellen Verzeichnis; neue und geänderte Textdateien werden übernommen. Ausgaben mit print().",
                parameters: Schema.object(["code": Schema.string("Python-Code"), "timeout": Schema.integer("Sekunden, Standard 60, höchstens 300")], required: ["code"])))
        }
        if !small {
            let task = Schema.object(["title": Schema.string("Kurzer Titel"), "task": Schema.string("Vollständige, eigenständige Aufgabe mit allem Kontext")], required: ["task"])
            out.append(ToolSpec(name: "spawn_subagents",
                description: "Gibt bis zu fünf unabhängige Teilaufgaben an Hilfs-Agenten (mit Werkzeugen) und liefert ihre Ergebnisse. Sie sehen den Arbeitsordner nicht – gib ihnen alles Nötige mit.",
                parameters: Schema.object(["tasks": Schema.array(task, "Teilaufgaben"),
                                           "model": Schema.string("same (Standard), fast, smart oder local")], required: ["tasks"])))
        }
        let allowed: Set<String> = small
            ? ["calculate", "run_code"]
            : ["calculate", "run_code", "create_svg", "create_chart", "generate_image", "web_search", "fetch_url", "current_datetime", "use_skill", "ask_model"]
        out += toolbox.specs(for: model, context: ctx, compact: false).filter { allowed.contains($0.name) }
        return out
    }

    private static func parsePlan(_ v: JSONValue?) -> [AgentTask]? {
        guard let arr = v?.array, !arr.isEmpty else { return nil }
        var out: [AgentTask] = []
        for item in arr.prefix(80) {
            if let s = item.string, !s.isEmpty {
                out.append(AgentTask(title: s))
            } else if let t = item["title"]?.string, !t.isEmpty {
                out.append(AgentTask(title: t, done: item["done"]?.bool ?? false))
            }
        }
        return out.isEmpty ? nil : out
    }

    private func execute(_ c: ProviderToolCall, projectID id: String, goal: String, model: ModelRef, lv: AgentLive,
                         round: inout AgentRound, state: inout RoundState, toolbox: ToolBox, ctx: ToolContext, small: Bool) async -> String {
        let args = JSONValue.parse(c.arguments) ?? [:]
        var rec = ToolCallRecord(name: c.name, arguments: String(c.arguments.prefix(4_000)))
        lv.toolCalls.append(rec)
        lv.status = ToolLabels.running(c.name)
        var result = ""
        var isError = false
        func fail(_ s: String) { result = s; isError = true }

        switch c.name {
        case "next_step":
            state.summary = args["summary"]?.string
            state.nextPrompt = args["next_prompt"]?.string ?? args["prompt"]?.string
            if let plan = AgentCenter.parsePlan(args["plan"]) { state.plan = plan }
            state.ended = true
            result = "Runde abgeschlossen."
        case "finish":
            state.finishReport = args["report"]?.string ?? args["summary"]?.string ?? "Fertig."
            state.ended = true
            result = "Ziel als erledigt markiert."
        case "ask_user":
            let q = (args["question"]?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if q.isEmpty { fail("Fehler: 'question' fehlt.") } else {
                state.question = q
                state.ended = true
                result = "Frage gestellt. Die Antwort kommt in einer späteren Runde."
            }
        case "update_plan":
            if let plan = AgentCenter.parsePlan(args["tasks"] ?? args["plan"]) {
                state.plan = plan
                result = "Plan gespeichert: \(plan.count) Punkte, \(plan.filter(\.done).count) erledigt."
            } else { fail("Fehler: 'tasks' muss eine Liste von Punkten sein.") }
        case "ws_write":
            let path = args["path"]?.string ?? args["name"]?.string ?? ""
            let content = args["content"]?.string ?? ""
            do {
                let diff = try AgentWorkspace.write(id, path, content)
                let clean = PythonRunner.cleanName(path)
                round.changes.append(AgentFileChange(path: clean, added: diff.added, removed: diff.removed, preview: String(diff.preview.prefix(3_000))))
                result = "Gespeichert: \(clean) (\(Fmt.bytes(content.utf8.count)), +\(diff.added) −\(diff.removed) Zeilen)."
            } catch { fail("Fehler beim Schreiben: \(error.localizedDescription)") }
        case "ws_edit":
            let path = args["path"]?.string ?? ""
            let find = args["find"]?.string ?? ""
            let replace = args["replace"]?.string ?? ""
            guard let old = AgentWorkspace.read(id, path) else { fail("Datei „\(path)“ nicht gefunden. Nutze ws_list."); break }
            guard !find.isEmpty else { fail("Fehler: 'find' ist leer."); break }
            let count = old.components(separatedBy: find).count - 1
            if count == 0 {
                fail("Textstelle nicht gefunden. Lies die Datei mit ws_read und kopiere die Stelle exakt (inklusive Einrückung).")
            } else if count > 1 && args["all"]?.bool != true {
                fail("Die Textstelle kommt \(count)-mal vor. Gib mehr umgebenden Text an oder setze all=true.")
            } else {
                let new: String
                if args["all"]?.bool == true {
                    new = old.replacingOccurrences(of: find, with: replace)
                } else if let r = old.range(of: find) {
                    new = old.replacingCharacters(in: r, with: replace)
                } else {
                    new = old
                }
                do {
                    let diff = try AgentWorkspace.write(id, path, new)
                    round.changes.append(AgentFileChange(path: PythonRunner.cleanName(path), added: diff.added, removed: diff.removed, preview: String(diff.preview.prefix(3_000))))
                    result = "Geändert: \(path) (\(count > 1 ? "\(count) Stellen" : "1 Stelle"), +\(diff.added) −\(diff.removed) Zeilen)."
                } catch { fail("Fehler beim Schreiben: \(error.localizedDescription)") }
            }
        case "ws_read":
            let path = args["path"]?.string ?? ""
            guard let text = AgentWorkspace.read(id, path) else { fail("Datei „\(path)“ nicht gefunden. Nutze ws_list."); break }
            let lines = text.components(separatedBy: "\n")
            let from = max(1, args["from_line"]?.int ?? 1)
            let to = min(lines.count, args["to_line"]?.int ?? lines.count)
            if from > to { result = "Die Datei hat \(lines.count) Zeilen."; break }
            var body = ""
            for i in (from - 1)..<to { body += "\(i + 1)\t\(lines[i])\n" }
            let cap = small ? 5_000 : 40_000
            if body.count > cap { body = String(body.prefix(cap)) + "\n… (gekürzt – lies mit from_line/to_line weiter)" }
            result = "\(path) (\(lines.count) Zeilen):\n" + body
        case "ws_list":
            result = AgentWorkspace.overview(id, max: 500)
        case "ws_delete":
            let path = args["path"]?.string ?? ""
            if AgentWorkspace.delete(id, path) {
                round.changes.append(AgentFileChange(path: PythonRunner.cleanName(path), added: 0, removed: 0, preview: "(gelöscht)"))
                result = "Gelöscht: \(path)"
            } else { fail("Datei „\(path)“ nicht gefunden.") }
        case "ws_search":
            let q = (args["query"]?.string ?? "").lowercased()
            guard !q.isEmpty else { fail("Fehler: 'query' fehlt."); break }
            var hits: [String] = []
            for e in AgentWorkspace.list(id) where e.size < 2_000_000 {
                guard let t = AgentWorkspace.read(id, e.path) else { continue }
                for (n, line) in t.components(separatedBy: "\n").enumerated() where line.lowercased().contains(q) {
                    hits.append("\(e.path):\(n + 1): \(line.trimmingCharacters(in: .whitespaces).prefix(160))")
                    if hits.count >= 60 { break }
                }
                if hits.count >= 60 { break }
            }
            result = hits.isEmpty ? "Keine Treffer für „\(q)“." : hits.joined(separator: "\n")
        case "run_python":
            let code = args["code"]?.string ?? ""
            guard !code.isEmpty else { fail("Fehler: 'code' fehlt."); break }
            guard store.settings.pythonEnabled else { fail("Python ist in den Einstellungen ausgeschaltet."); break }
            let before = AgentWorkspace.textFiles(id)
            let timeout = Double(min(max(args["timeout"]?.int ?? 60, 5), 300))
            let o = await PythonRunner.shared.run(code, files: before, timeout: timeout)
            var changed: [String] = []
            for (name, content) in o.files.sorted(by: { $0.key < $1.key }) where before[name] != content {
                if let diff = try? AgentWorkspace.write(id, name, content) {
                    round.changes.append(AgentFileChange(path: name, added: diff.added, removed: diff.removed, preview: String(diff.preview.prefix(2_000))))
                    changed.append(name)
                }
                if changed.count >= 20 { break }
            }
            result = o.report + (changed.isEmpty ? "" : "\nGeänderte/neue Dateien übernommen: " + changed.joined(separator: ", "))
            isError = o.isError
        case "spawn_subagents":
            let items = (args["tasks"]?.array ?? []).prefix(5)
            guard !items.isEmpty else { fail("Fehler: 'tasks' fehlt."); break }
            let hint = ChainStep.ModelHint(rawValue: args["model"]?.string ?? "current") ?? .current
            let subModel = (args["model"]?.string == "same" ? nil : Backends.resolve(hint: hint, current: model, store: store)) ?? model
            let runner = AgentRunner(store: store)
            var parts: [String] = []
            for (i, item) in items.enumerated() {
                try? Task.checkCancellation()
                if Task.isCancelled { break }
                let title = item["title"]?.string ?? "Teilaufgabe \(i + 1)"
                let task = item["task"]?.string ?? item.string ?? ""
                guard !task.isEmpty else { continue }
                lv.status = "Hilfs-Agent \(i + 1)/\(items.count): \(title)"
                let o = await runner.run(goal: task + "\n\n(Übergeordnetes Ziel, nur zur Orientierung: \(goal.prefix(600)))",
                                         model: subModel, conversationID: "agent-\(id)", attachments: [], maxRounds: 8)
                round.imageIDs += o.imageIDs
                round.fileIDs += o.fileIDs
                parts.append("## \(title)\n" + (o.text.isEmpty ? "(kein Ergebnis)" : o.text) + (o.error.map { "\n(Hinweis: \($0))" } ?? ""))
            }
            result = parts.isEmpty ? "Keine Teilaufgabe ausgeführt." : parts.joined(separator: "\n\n")
        default:
            let r = await toolbox.execute(name: c.name, arguments: c.arguments, context: ctx, session: nil)
            result = r.text
            isError = r.isError
            round.imageIDs += r.imageIDs
            round.fileIDs += r.fileIDs
        }

        let cap = small ? 2_200 : 16_000
        if result.count > cap { result = String(result.prefix(cap)) + "\n… (gekürzt)" }
        rec.result = String(result.prefix(3_000))
        rec.status = isError ? .failed : .done
        rec.finishedAt = Date()
        if let i = lv.toolCalls.firstIndex(where: { $0.id == rec.id }) { lv.toolCalls[i] = rec }
        lv.status = nil
        return result
    }
}
