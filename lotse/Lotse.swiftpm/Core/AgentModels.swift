// AgentModels.swift – Datenmodell des Agent-Modus: Projekte, Runden, Plan, Checkpoints und der Arbeitsordner.

import Foundation

enum AgentStatus: String, Codable, Sendable {
    case idle, running, paused, waitingUser, waitingApproval, done, failed

    var label: String {
        switch self {
        case .idle: return "Bereit"
        case .running: return "Arbeitet"
        case .paused: return "Pausiert"
        case .waitingUser: return "Hat eine Frage"
        case .waitingApproval: return "Wartet auf Freigabe"
        case .done: return "Fertig"
        case .failed: return "Gestoppt"
        }
    }

    var symbol: String {
        switch self {
        case .idle: return "circle.dashed"
        case .running: return "bolt.fill"
        case .paused: return "pause.circle"
        case .waitingUser: return "questionmark.bubble"
        case .waitingApproval: return "hand.raised"
        case .done: return "checkmark.seal"
        case .failed: return "exclamationmark.triangle"
        }
    }
}

struct AgentTask: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var title: String
    var done: Bool = false
}

struct AgentFileChange: Codable, Equatable, Sendable {
    var path: String
    var added: Int
    var removed: Int
    var preview: String
}

struct AgentRound: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var index: Int
    var prompt: String
    var text: String = ""
    var reasoning: String? = nil
    var toolCalls: [ToolCallRecord] = []
    var summary: String = ""
    var changes: [AgentFileChange] = []
    var imageIDs: [String] = []
    var fileIDs: [String] = []
    var startedAt: Date = Date()
    var finishedAt: Date? = nil
    var inputTokens: Int = 0
    var outputTokens: Int = 0
    var error: String? = nil
}

struct AgentUserMessage: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var text: String
    /// Anzahl abgeschlossener Runden, als die Nachricht kam
    var afterRound: Int
    var date: Date = Date()
}

struct AgentCheckpoint: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var round: Int
    var createdAt: Date = Date()
    var label: String
}

struct AgentProject: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var title: String
    var goal: String
    var templateID: String? = nil
    var createdAt: Date = Date()
    var updatedAt: Date = Date()
    var model: ModelRef? = nil
    var thinking: Bool = false
    var status: AgentStatus = .idle
    var statusNote: String? = nil
    /// Auftrag, den der Agent sich selbst für die nächste Runde geschrieben hat.
    var nextPrompt: String = ""
    /// Verdichtete Zusammenfassung aller bisherigen Runden.
    var memory: String = ""
    var plan: [AgentTask] = []
    var rounds: [AgentRound] = []
    var roundCount: Int = 0
    var maxRounds: Int = 300
    var approvalEvery: Int = 10
    /// Cloud-Modelle dürfen bis zu dieser Rundenzahl ohne Nachfrage arbeiten.
    var approvedUntil: Int = 0
    var question: String? = nil
    /// Hinweise und Antworten des Nutzers, die in der nächsten Runde gelesen werden.
    var notes: [String] = []
    var checkpoints: [AgentCheckpoint] = []
    var finalReport: String? = nil
    var totalInputTokens: Int = 0
    var totalOutputTokens: Int = 0
    /// Runden hintereinander ohne Werkzeug-Aufruf (Schutz vor Leerlauf).
    var idleRounds: Int = 0
    var pinned: Bool = false
    /// 1.4: Nachrichten des Nutzers im Agent-Chat (Antworten, Hinweise, neue Aufträge) mit der Runde, nach der sie kamen
    var userMessages: [AgentUserMessage] = []
}

// MARK: - Vorlagen

struct AgentTemplate: Identifiable, Equatable {
    var id: String
    var title: String
    var symbol: String
    var summary: String
    var goalHint: String
    var instructions: String

    static let all: [AgentTemplate] = [
        AgentTemplate(id: "code", title: "Programmieren", symbol: "chevron.left.forwardslash.chevron.right",
                      summary: "Baut ein Programm, eine Web-App oder ein Skript im Arbeitsordner und testet es.",
                      goalHint: "z. B. „Baue ein Kopfrechen-Spiel als einzelne HTML-Datei mit Highscore und Touch-Bedienung.“",
                      instructions: "Arbeite wie ein sorgfältiger Software-Entwickler: Lege zuerst einen Plan an, schreibe den Code in kleinen, testbaren Schritten in den Arbeitsordner, teste Logik mit run_python oder run_code, behebe Fehler sofort und halte eine README.md mit Anleitung aktuell. Web-Apps als eigenständige HTML-Datei ohne externe Bibliotheken."),
        AgentTemplate(id: "research", title: "Recherche", symbol: "magnifyingglass",
                      summary: "Sammelt Informationen, prüft Quellen und schreibt einen Bericht mit Belegen.",
                      goalHint: "z. B. „Vergleiche die drei wichtigsten Wärmepumpen-Arten für ein Einfamilienhaus.“",
                      instructions: "Arbeite wie ein gründlicher Rechercheur: Sammle Fakten mit web_search und fetch_url (falls erlaubt), notiere jede Quelle mit Adresse in quellen.md, trenne Fakten von Einschätzungen und schreibe am Ende bericht.md mit Zusammenfassung, Vergleichstabelle und Quellenliste."),
        AgentTemplate(id: "data", title: "Datenanalyse", symbol: "chart.xyaxis.line",
                      summary: "Wertet Tabellen mit Python aus und erstellt Diagramme und einen Bericht.",
                      goalHint: "z. B. „Analysiere ausgaben.csv: Monatssummen, größte Posten, Trend und Spartipps.“",
                      instructions: "Arbeite wie ein Datenanalyst: Lies die Daten mit run_python (csv, statistics, json), prüfe Qualität und Ausreißer, rechne exakt, erstelle passende Diagramme mit create_chart und schreibe analyse.md mit Ergebnissen, Methoden und Grenzen."),
        AgentTemplate(id: "write", title: "Schreiben", symbol: "text.book.closed",
                      summary: "Plant, schreibt und überarbeitet längere Texte Kapitel für Kapitel.",
                      goalHint: "z. B. „Schreibe ein Kinderbuch mit 8 Kapiteln über eine Qualle, die Lotsin wird.“",
                      instructions: "Arbeite wie ein Autor mit Lektorat: Lege Gliederung und Stilregeln in plan.md an, schreibe jedes Kapitel in eine eigene Datei, lies es danach kritisch und überarbeite es, achte auf Konsistenz von Figuren und Fakten und fasse am Ende alles in einer Gesamtdatei zusammen."),
        AgentTemplate(id: "learn", title: "Lernplan", symbol: "graduationcap",
                      summary: "Erstellt Lernplan, Erklärungen, Übungen und Lösungen zu einem Thema.",
                      goalHint: "z. B. „Bereite mich in 4 Wochen auf die Mathe-Abiturprüfung Analysis vor.“",
                      instructions: "Arbeite wie ein guter Lehrer: Erstelle einen Lernplan nach Wochen, schreibe zu jedem Thema eine verständliche Erklärung mit Beispielen, Übungsaufgaben in steigender Schwierigkeit und getrennte, mit run_python geprüfte Lösungen."),
        AgentTemplate(id: "free", title: "Frei", symbol: "square.and.pencil",
                      summary: "Beliebiges Ziel – der Agent plant selbst.",
                      goalHint: "Beschreibe dein Ziel so genau wie möglich.",
                      instructions: "")
    ]

    static func find(_ id: String?) -> AgentTemplate? { all.first { $0.id == id } }
}

// MARK: - Arbeitsordner

enum AgentWorkspace {
    static var root: URL { AppPaths.dir("Agenten") }

    static func projectFile(_ id: String) -> URL { root.appendingPathComponent("\(id).json") }

    static func dir(_ id: String) -> URL { AppPaths.dir("Agenten/\(id)/Arbeitsordner") }

    static func checkpointsDir(_ id: String) -> URL { AppPaths.dir("Agenten/\(id)/Checkpoints") }

    /// Sicherer Pfad innerhalb des Arbeitsordners (kein „..“, keine absoluten Pfade).
    static func url(_ id: String, _ rel: String) -> URL? {
        let clean = PythonRunner.cleanName(rel)
        guard !clean.isEmpty, clean.count < 240 else { return nil }
        return dir(id).appendingPathComponent(clean)
    }

    struct Entry: Identifiable, Hashable {
        var path: String
        var size: Int
        var modified: Date
        var id: String { path }
    }

    static func list(_ id: String) -> [Entry] {
        let base = dir(id)
        let fm = FileManager.default
        guard let en = fm.enumerator(at: base, includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey, .contentModificationDateKey]) else { return [] }
        var out: [Entry] = []
        let basePath = base.standardizedFileURL.path
        for case let u as URL in en {
            let v = try? u.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey, .contentModificationDateKey])
            guard v?.isRegularFile == true else { continue }
            var rel = u.standardizedFileURL.path
            if rel.hasPrefix(basePath) { rel = String(rel.dropFirst(basePath.count)) }
            while rel.hasPrefix("/") { rel.removeFirst() }
            if rel.hasPrefix(".") { continue }
            out.append(Entry(path: rel, size: v?.fileSize ?? 0, modified: v?.contentModificationDate ?? Date()))
            if out.count > 2000 { break }
        }
        return out.sorted { $0.path.localizedStandardCompare($1.path) == .orderedAscending }
    }

    static func read(_ id: String, _ rel: String) -> String? {
        guard let u = url(id, rel), let d = try? Data(contentsOf: u) else { return nil }
        return String(data: d, encoding: .utf8) ?? String(decoding: d, as: UTF8.self)
    }

    @discardableResult
    static func write(_ id: String, _ rel: String, _ content: String) throws -> LineDiff.Result {
        guard let u = url(id, rel) else { throw FileToolError.writeFailed("Ungültiger Pfad „\(rel)“.") }
        guard content.utf8.count <= 2_000_000 else { throw FileToolError.tooLarge }
        let old = read(id, rel) ?? ""
        try FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(content.utf8).write(to: u, options: .atomic)
        return LineDiff.compare(old, content)
    }

    static func delete(_ id: String, _ rel: String) -> Bool {
        guard let u = url(id, rel) else { return false }
        return (try? FileManager.default.removeItem(at: u)) != nil
    }

    /// Alle Textdateien (für Python), höchstens `limit` Bytes insgesamt.
    static func textFiles(_ id: String, limit: Int = 3_000_000) -> [String: String] {
        var out: [String: String] = [:]
        var total = 0
        for e in list(id) where e.size < 600_000 {
            guard total + e.size < limit, let t = read(id, e.path), !t.contains("\u{0}") else { continue }
            total += e.size
            out[e.path] = t
        }
        return out
    }

    /// Kopiert eine Datei (z. B. aus „Dateien“) in den Arbeitsordner.
    static func importFile(_ id: String, from src: URL) -> String? {
        let name = PythonRunner.cleanName(src.lastPathComponent)
        guard let dst = url(id, name) else { return nil }
        let fm = FileManager.default
        try? fm.removeItem(at: dst)
        do {
            try fm.copyItem(at: src, to: dst)
            return name
        } catch {
            return nil
        }
    }

    // MARK: Checkpoints

    static func snapshot(_ id: String, round: Int) -> Bool {
        let fm = FileManager.default
        let dst = checkpointsDir(id).appendingPathComponent("runde-\(round)", isDirectory: true)
        try? fm.removeItem(at: dst)
        return (try? fm.copyItem(at: dir(id), to: dst)) != nil
    }

    static func restore(_ id: String, round: Int) -> Bool {
        let fm = FileManager.default
        let src = checkpointsDir(id).appendingPathComponent("runde-\(round)", isDirectory: true)
        guard fm.fileExists(atPath: src.path) else { return false }
        let work = dir(id)
        try? fm.removeItem(at: work)
        return (try? fm.copyItem(at: src, to: work)) != nil
    }

    static func removeCheckpoint(_ id: String, round: Int) {
        try? FileManager.default.removeItem(at: checkpointsDir(id).appendingPathComponent("runde-\(round)", isDirectory: true))
    }

    static func removeAll(_ id: String) {
        let fm = FileManager.default
        try? fm.removeItem(at: root.appendingPathComponent(id, isDirectory: true))
        try? fm.removeItem(at: projectFile(id))
    }

    /// Kurzliste für den Prompt.
    static func overview(_ id: String, max: Int) -> String {
        let items = list(id)
        if items.isEmpty { return "(leer)" }
        var lines = items.prefix(max).map { "- \($0.path) (\(Fmt.bytes($0.size)))" }
        if items.count > max { lines.append("- … und \(items.count - max) weitere Dateien (ws_list zeigt alle)") }
        return lines.joined(separator: "\n")
    }
}
