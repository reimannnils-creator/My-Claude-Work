import AppKit
import Network
import os

/// Die Leitung zu OpenHarness, zu dem Dive gehört. Sie läuft über eine Datei im Benutzerordner und verlässt den Mac nie.
/// OpenHarness öffnet und schließt darüber den Kreis. Dive gibt darüber Aufgaben ab, für die OpenHarness die Werkzeuge hat:
/// eigener Browser, Projektordner, Befehle, Gedächtnis. Was dort eine Freigabe braucht, bestätigst nur du.
final class Harness: @unchecked Sendable {
    static let bundleID = "app.open.harness"
    /// Zeile für Zeile JSON. Reine Rechnung, damit sie sich prüfen lässt.
    struct Lines {
        private var rest = Data()
        mutating func take(_ d: Data) -> [[String: Any]] {
            rest.append(d)
            var out: [[String: Any]] = []
            while let end = rest.firstIndex(of: 10) {
                if let o = try? JSONSerialization.jsonObject(with: Data(rest[rest.startIndex..<end])) as? [String: Any] { out.append(o) }
                rest = Data(rest[(end + 1)...])
            }
            if rest.count > 4_000_000 { rest = Data() }
            return out
        }
    }

    static var path: String { ProcessInfo.processInfo.environment["DIVE_LEITUNG"] ?? NSHomeDirectory() + "/Library/Application Support/OpenHarness/dive.sock" }

    private struct State {
        var line: NWConnection?, ready = false, next = 0, status: [String: Any] = [:]
        var open: [Int: (Result<String, HandError>) -> Void] = [:]
    }
    private let state = OSAllocatedUnfairLock(uncheckedState: State())
    private let q = DispatchQueue(label: "wirbel.openharness", qos: .userInitiated)
    private var lines = Lines()
    private var timer: DispatchSourceTimer?
    var isConnected: Bool { state.withLock { $0.ready } }
    /// OpenHarness möchte etwas: open, close, settings, speaks.
    var onOrder: @Sendable (String, Bool) -> Void = { _, _ in }

    func start() {
        let t = DispatchSource.makeTimerSource(queue: q)
        t.schedule(deadline: .now(), repeating: 2)
        t.setEventHandler { [weak self] in self?.connect() }
        t.resume(); timer = t
    }

    /// Läuft auf `q`.
    private func connect() {
        guard state.withLock({ $0.line == nil }), FileManager.default.fileExists(atPath: Self.path) else { return }
        let c = NWConnection(to: .unix(path: Self.path), using: .tcp)
        state.withLock { $0.line = c }
        lines = Lines()
        c.stateUpdateHandler = { [weak self, weak c] s in
            guard let self, let c else { return }
            switch s {
            case .ready:
                state.withLock { if $0.line === c { $0.ready = true } }
                let status = state.withLock { $0.status }
                write(["do": "hello", "version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""].merging(status) { a, _ in a })
                receive(c)
            case .failed, .cancelled, .waiting: lost(c)
            default: break
            }
        }
        c.start(queue: q)
    }

    private func lost(_ c: NWConnection) {
        let left = state.withLock { s -> [(Result<String, HandError>) -> Void]? in
            guard s.line === c else { return nil }
            defer { s.line = nil; s.ready = false; s.open = [:] }
            return Array(s.open.values)
        }
        guard let left else { return }
        c.cancel()
        left.forEach { $0(.failure(.failed("OpenHarness ist nicht mehr offen"))) }
    }

    private func receive(_ c: NWConnection) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { [weak self] d, _, done, error in
            guard let self else { return }
            if let d { for o in lines.take(d) { answer(o) } }
            if done || error != nil { lost(c) } else { receive(c) }
        }
    }

    private func answer(_ o: [String: Any]) {
        if let id = (o["id"] as? NSNumber)?.intValue {
            guard let f = state.withLock({ $0.open.removeValue(forKey: id) }) else { return }
            if let e = o["error"] as? String { f(.failure(.failed(e))) } else { f(.success(o["text"] as? String ?? "")) }
        } else if let what = o["do"] as? String { onOrder(what, o["on"] as? Bool ?? true) }
    }

    private func write(_ o: [String: Any]) {
        guard let c = state.withLock({ $0.ready ? $0.line : nil }), var d = try? JSONSerialization.data(withJSONObject: o) else { return }
        d.append(10)
        c.send(content: d, completion: .contentProcessed { _ in })
    }

    /// Damit OpenHarness anzeigen kann, was Dive gerade macht. Nur der Zustand, nie, was gesagt wurde.
    func tell(phase: Phase, watching: String?, speaks: Bool, ready: Bool) {
        let name = switch phase { case .closed: "zu"; case .listening: "hört"; case .thinking: "denkt"; case .acting: "arbeitet"; case .paused: "angehalten" }
        let s: [String: Any] = ["phase": name, "watching": watching ?? "", "speaks": speaks, "ready": ready]
        state.withLock { $0.status = s }
        write(s.merging(["do": "state"]) { a, _ in a })
    }

    /// Gibt eine Aufgabe ab und wartet auf die Antwort. Touchpad oder „Stopp“ halten sie auch dort an.
    func ask(_ text: String, halt: Halt) async throws -> String {
        let until = Date().addingTimeInterval(12)
        while !isConnected { // vielleicht ist es gerade erst gestartet
            try halt.check()
            let runs = !NSRunningApplication.runningApplications(withBundleIdentifier: Self.bundleID).isEmpty
            guard runs, Date() < until else { throw HandError.failed(runs ? "OpenHarness antwortet nicht" : "OpenHarness ist nicht offen. Zuerst open_app OpenHarness, dann noch einmal") }
            try await Task.sleep(for: .milliseconds(150))
        }
        let done = OSAllocatedUnfairLock<Result<String, HandError>?>(initialState: nil)
        let id = state.withLock { s in s.next += 1; s.open[s.next] = { r in done.withLock { $0 = r } }; return s.next }
        write(["do": "task", "id": id, "text": text])
        while true {
            if let r = done.withLock({ $0 }) { return try r.get() }
            do { try halt.check(); try await Task.sleep(for: .milliseconds(40)) } catch {
                state.withLock { $0.open[id] = nil }
                write(["do": "stop", "id": id])
                throw error
            }
        }
    }
}
