import SwiftUI
import Observation

/// Liste aller Agenten-Aufgaben.
@MainActor
@Observable
final class AgentListModel {
    var tasks: [AgentTask] = []
    var loading = false
    var error: String?

    var active: [AgentTask] { tasks.filter { $0.state.isActive } }
    var finished: [AgentTask] { tasks.filter { !$0.state.isActive } }

    func load(demo: Bool) async {
        if demo { tasks = DemoData.tasks; return }
        loading = true
        defer { loading = false }
        do {
            tasks = try await API.shared.get("agent/list", key: "items")
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    func create(goal: String, kind: String = "general", model: String?, demo: Bool) async throws -> AgentTask {
        if demo { return DemoData.tasks[0] }
        var body: [String: Any] = ["goal": goal, "kind": kind]
        if let model, !model.isEmpty { body["model"] = model }
        let t: AgentTask = try await API.shared.get("agent/create", body, key: "task")
        tasks.insert(t, at: 0)
        return t
    }
}

/// Eine Aufgabe live verfolgen: Verlauf, Plan, Dateien, Nachrichten, Steuerung.
@MainActor
@Observable
final class AgentDetailModel {
    let taskId: String
    var task: AgentTask?
    var events: [AgentEvent] = []
    var files: [AgentFile] = []
    var error: String?
    var busy = false
    var liveRunning = false
    private var lastSeq: Double = 0
    private var lastChange = Date()
    let demo: Bool

    init(taskId: String, demo: Bool) {
        self.taskId = taskId
        self.demo = demo
        if demo {
            task = DemoData.tasks.first { $0.id == taskId } ?? DemoData.tasks[0]
            events = DemoData.events
            files = DemoData.files
        }
    }

    func refresh() async {
        guard !demo else { return }
        do {
            let r = try await API.shared.call("agent/get", ["id": taskId, "since_seq": lastSeq])
            if let t = r["task"].decode(AgentTask.self) {
                if t != task { lastChange = Date() }
                task = t
            }
            let new = r["events"].array.compactMap { $0.decode(AgentEvent.self) }
            if !new.isEmpty {
                lastChange = Date()
                merge(new)
            }
            files = r["files"].array.compactMap { $0.decode(AgentFile.self) }
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func merge(_ new: [AgentEvent]) {
        let known = Set(events.map(\.id))
        let fresh = new.filter { !known.contains($0.id) }
        events.append(contentsOf: fresh)
        events.sort { ($0.seq ?? 0) < ($1.seq ?? 0) }
        lastSeq = max(lastSeq, events.last?.seq ?? 0)
    }

    /// Solange die Ansicht offen ist: regelmäßig nachladen. Steht eine Aufgabe zu lange in der
    /// Warteschlange, stößt die App den nächsten Abschnitt selbst an (live per Stream).
    func watch() async {
        guard !demo else { return }
        await refresh()
        while !Task.isCancelled {
            let working = task?.state.isWorking == true
            try? await Task.sleep(for: .seconds(working ? 3 : 10))
            if Task.isCancelled { break }
            await refresh()
            if task?.state == .queued, Date().timeIntervalSince(lastChange) > 12, !liveRunning {
                await runLive()
            }
        }
    }

    func runLive() async {
        guard !demo, !liveRunning else { return }
        liveRunning = true
        defer { liveRunning = false }
        do {
            for try await ev in API.shared.stream("agent/run", ["id": taskId, "budget_ms": 90000]) {
                if ev.event == "event", let e = ev.data.decode(AgentEvent.self), e.kind != "file" {
                    lastChange = Date()
                    merge([e])
                } else if ev.event == "done" {
                    if let t = ev.data["task"].decode(AgentTask.self) { task = t }
                }
            }
        } catch {
            // Läuft schon im Hintergrund (gesperrt) oder Verbindung weg: Abfragen übernehmen.
        }
        await refresh()
    }

    func send(_ text: String) async {
        let t = text.trimmed
        guard !t.isEmpty else { return }
        if demo {
            events.append(AgentEvent(id: UUID().uuidString, seq: (events.last?.seq ?? 0) + 1, kind: "user", title: "Deine Nachricht", detail: t, tool: nil, data: nil, created_date: ISO.string()))
            return
        }
        busy = true
        defer { busy = false }
        do {
            let r = try await API.shared.call("agent/message", ["id": taskId, "text": t])
            if let task = r["task"].decode(AgentTask.self) { self.task = task }
            if let e = r["event"].decode(AgentEvent.self) { merge([e]) }
            lastChange = Date()
        } catch {
            self.error = error.localizedDescription
        }
    }

    func control(_ action: String, extraSteps: Int = 0) async {
        guard !demo else { return }
        busy = true
        defer { busy = false }
        do {
            let r = try await API.shared.call("agent/\(action)", ["id": taskId, "extra_steps": extraSteps])
            if let t = r["task"].decode(AgentTask.self) { task = t }
            await refresh()
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// Modell mitten in der Aufgabe wechseln (gilt ab dem nächsten Schritt).
    func setModel(_ id: String) async {
        if demo { task?.model = id; return }
        do {
            let r = try await API.shared.call("agent/set_model", ["id": taskId, "model": id])
            if let t = r["task"].decode(AgentTask.self) { task = t }
            await refresh()
        } catch {
            self.error = error.localizedDescription
        }
    }

    func loadFile(_ path: String) async -> AgentFile? {
        if demo {
            if FileKind.isHTML(path) { return AgentFile(id: "x", path: path, size: 2400, mime: "text/html", version: 1, url: nil, content: DemoData.html, updated_date: nil) }
            return AgentFile(id: "x", path: path, size: 120, mime: "text/markdown", version: 1, url: nil, content: "# \(path)\n\nBeispielinhalt aus dem Arbeitsordner des Agenten.", updated_date: nil)
        }
        return try? await API.shared.get("agent/file", ["task_id": taskId, "path": path], key: "file")
    }
}

/// Ein Modell, das der Agent nutzen kann.
struct AgentModelOption: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var label: String
    var group: String?
    var pro: Bool?
    var allowed: Bool?
    /// Einheiten pro Agenten-Schritt.
    var units: Int?

    var isPro: Bool { pro == true }
    var isAllowed: Bool { allowed != false }
    /// Kurzer Name für die Leiste oben („Sonnet 5“ statt „Claude Sonnet 5“).
    var shortLabel: String { label.replacingOccurrences(of: "Claude ", with: "") }
}

/// Modellauswahl des Agenten: alle Modelle außer Astra und Fable; jeder Schritt kostet Einheiten je nach Modell.
@MainActor
@Observable
final class AgentModelCatalog {
    var models: [AgentModelOption] = []
    var defaultId = "gpt_6_luna"
    var dayUsed = 0
    var dayLimit: Int?
    var selected: String = UserDefaults.standard.string(forKey: "agent.model") ?? "" {
        didSet { UserDefaults.standard.set(selected, forKey: "agent.model") }
    }

    var currentId: String { selected.isEmpty ? defaultId : selected }
    var current: AgentModelOption? { models.first { $0.id == currentId } }

    func option(_ id: String?) -> AgentModelOption? { models.first { $0.id == (id ?? defaultId) } }

    /// Modelle nach Anbieter gruppiert, Reihenfolge wie vom Backend.
    var groups: [(String, [AgentModelOption])] {
        var order: [String] = []
        var map: [String: [AgentModelOption]] = [:]
        for m in models {
            let g = m.group ?? "Weitere"
            if map[g] == nil { order.append(g) }
            map[g, default: []].append(m)
        }
        return order.map { ($0, map[$0] ?? []) }
    }

    /// Text zum Verbrauch, z. B. „Heute 138 von 240 Einheiten“.
    var proInfo: String {
        guard let dayLimit else { return "Einheiten: ohne Limit" }
        return "Heute \(dayUsed) von \(dayLimit) Einheiten · Kosten pro Schritt"
    }

    func load(demo: Bool) async {
        if demo {
            models = DemoData.agentModels
            dayUsed = 138
            dayLimit = 240
            return
        }
        guard let r = try? await API.shared.call("agent/models") else { return }
        models = r["models"].array.compactMap { $0.decode(AgentModelOption.self) }
        if let d = r["default"].string { defaultId = d }
        dayUsed = r["units"]["day"]["used"].int ?? 0
        dayLimit = r["units"]["day"]["limit"].isNull ? nil : (r["units"]["day"]["limit"].int ?? 0)
        if !selected.isEmpty, !models.contains(where: { $0.id == selected && $0.isAllowed }) { selected = "" }
    }
}
