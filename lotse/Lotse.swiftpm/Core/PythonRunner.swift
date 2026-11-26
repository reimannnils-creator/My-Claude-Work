// PythonRunner.swift – echtes Python (CPython 3.12 als WebAssembly, „Pyodide“) auf dem Gerät.
// Läuft in einem unsichtbaren WKWebView ohne Netzwerk. Die Laufzeit ist Teil der App (Ordner „Python“,
// wird beim Bauen eingebunden) – es wird nie Code nachgeladen. Dateien liegen in /work und werden
// mit dem Arbeitsordner (Agent) bzw. den Chat-Dateien abgeglichen.

import Foundation
import UIKit
import WebKit

struct PythonOutput: Sendable {
    var stdout: String
    var stderr: String
    var result: String
    var error: String?
    /// Textdateien in /work nach dem Lauf (Name → Inhalt)
    var files: [String: String]
    var seconds: Double

    var isError: Bool { error != nil }

    /// Zusammenfassung für das Modell.
    var report: String {
        var parts: [String] = []
        if !stdout.isEmpty { parts.append(stdout) }
        if !result.isEmpty && result != "None" { parts.append("→ " + result) }
        if !stderr.isEmpty { parts.append("stderr:\n" + stderr) }
        if let error { parts.append("Fehler:\n" + error) }
        var out = parts.joined(separator: "\n")
        if out.count > 12_000 { out = String(out.prefix(12_000)) + "\n… (Ausgabe gekürzt)" }
        if out.isEmpty { out = "(keine Ausgabe – nutze print(…), um Werte anzuzeigen)" }
        return out
    }
}

@MainActor
final class PythonRunner: NSObject {
    static let shared = PythonRunner()
    nonisolated static let scheme = "lotsepy"

    private var web: WKWebView?
    private var state: LoadState = .cold
    private var waiters: [CheckedContinuation<String?, Never>] = []
    private var jobs: [String: CheckedContinuation<PythonOutput, Never>] = [:]
    private var jobStart: [String: Date] = [:]

    enum LoadState { case cold, loading, ready, failed(String) }

    /// Ordner mit der Python-Laufzeit im App-Paket (pyodide.js, pyodide.asm.wasm, python_stdlib.zip …).
    nonisolated static let resourceDir: URL? = {
        let fm = FileManager.default
        func ok(_ u: URL) -> Bool { fm.fileExists(atPath: u.appendingPathComponent("pyodide.asm.wasm").path) }
        let main = Bundle.main.bundleURL
        let direct = main.appendingPathComponent("Python", isDirectory: true)
        if ok(direct) { return direct }
        // Swift-Paket-Ressourcen liegen in einem eigenen *.bundle im App-Paket
        if let items = try? fm.contentsOfDirectory(at: main, includingPropertiesForKeys: nil) {
            for b in items where b.pathExtension == "bundle" {
                let inner = b.appendingPathComponent("Python", isDirectory: true)
                if ok(inner) { return inner }
                if ok(b) { return b }
            }
        }
        return nil
    }()

    nonisolated static var isAvailable: Bool { resourceDir != nil }

    var statusText: String {
        switch state {
        case .cold: return PythonRunner.isAvailable ? "Bereit (startet beim ersten Lauf)" : "Nicht in diesem Build enthalten"
        case .loading: return "Startet …"
        case .ready: return "Läuft"
        case .failed(let e): return "Fehler: \(e)"
        }
    }

    // MARK: Ausführen

    /// Führt Python-Code aus. `files` werden vorher nach /work geschrieben; der Code läuft mit /work als Arbeitsordner.
    func run(_ code: String, files: [String: String] = [:], timeout: TimeInterval = 60) async -> PythonOutput {
        guard PythonRunner.isAvailable else {
            return PythonOutput(stdout: "", stderr: "", result: "", error: "Python ist in diesem Build nicht enthalten. Nutze run_code (JavaScript).", files: [:], seconds: 0)
        }
        if let err = await ensureReady() {
            return PythonOutput(stdout: "", stderr: "", result: "", error: "Python konnte nicht starten: \(err)", files: [:], seconds: 0)
        }
        guard let web else {
            return PythonOutput(stdout: "", stderr: "", result: "", error: "Python ist nicht bereit.", files: [:], seconds: 0)
        }
        let id = UUID().uuidString
        var safeFiles: [String: String] = [:]
        var total = 0
        for (k, v) in files {
            let name = PythonRunner.cleanName(k)
            guard !name.isEmpty, total + v.utf8.count < 3_000_000 else { continue }
            total += v.utf8.count
            safeFiles[name] = v
        }
        let job: [String: Any] = ["id": id, "code": code, "files": safeFiles]
        guard let data = try? JSONSerialization.data(withJSONObject: job),
              let json = String(data: data, encoding: .utf8) else {
            return PythonOutput(stdout: "", stderr: "", result: "", error: "Code konnte nicht übergeben werden.", files: [:], seconds: 0)
        }
        jobStart[id] = Date()
        let limit = max(5, min(timeout, 600))
        return await withCheckedContinuation { (cont: CheckedContinuation<PythonOutput, Never>) in
            jobs[id] = cont
            web.evaluateJavaScript("window.lotseRun(\(json)); 0", completionHandler: nil)
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(limit * 1_000_000_000))
                self?.timeoutJob(id, limit: limit)
            }
        }
    }

    /// Setzt alle Variablen zurück (neuer Interpreter beim nächsten Lauf).
    func reset() {
        tearDown(reason: "Zurückgesetzt.")
    }

    private func timeoutJob(_ id: String, limit: TimeInterval) {
        guard let cont = jobs.removeValue(forKey: id) else { return }
        jobStart[id] = nil
        cont.resume(returning: PythonOutput(stdout: "", stderr: "", result: "",
                                            error: "Abgebrochen: Der Code lief länger als \(Int(limit)) Sekunden (Endlosschleife?). Python wurde neu gestartet; Variablen aus früheren Läufen sind weg.",
                                            files: [:], seconds: limit))
        tearDown(reason: "Zeitlimit")
    }

    private func tearDown(reason: String) {
        web?.configuration.userContentController.removeScriptMessageHandler(forName: "lotse")
        web?.stopLoading()
        web?.removeFromSuperview()
        web = nil
        state = .cold
        for (_, c) in jobs {
            c.resume(returning: PythonOutput(stdout: "", stderr: "", result: "", error: "Python wurde beendet (\(reason)).", files: [:], seconds: 0))
        }
        jobs.removeAll()
        jobStart.removeAll()
        let w = waiters
        waiters.removeAll()
        for c in w { c.resume(returning: "Python wurde beendet (\(reason)).") }
    }

    nonisolated static func cleanName(_ raw: String) -> String {
        var s = raw.replacingOccurrences(of: "\\", with: "/")
        while s.hasPrefix("/") { s.removeFirst() }
        let parts = s.split(separator: "/").map(String.init).filter { !$0.isEmpty && $0 != "." && $0 != ".." }
        return parts.joined(separator: "/")
    }

    // MARK: Start

    /// nil = bereit, sonst Fehlermeldung.
    private func ensureReady() async -> String? {
        switch state {
        case .ready: return nil
        case .failed(let e):
            // beim nächsten Versuch neu starten
            state = .cold
            _ = e
        default: break
        }
        if case .cold = state { startWebView() }
        return await withCheckedContinuation { (cont: CheckedContinuation<String?, Never>) in
            if case .ready = state { cont.resume(returning: nil); return }
            waiters.append(cont)
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 90_000_000_000)
                guard let self else { return }
                if case .loading = self.state {
                    self.state = .failed("Start dauerte zu lange")
                    let w = self.waiters
                    self.waiters.removeAll()
                    for c in w { c.resume(returning: "Der Start dauerte zu lange.") }
                }
            }
        }
    }

    private func startWebView() {
        state = .loading
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(PythonSchemeHandler(), forURLScheme: PythonRunner.scheme)
        cfg.userContentController.add(WeakMessageHandler(self), name: "lotse")
        cfg.websiteDataStore = .nonPersistent()
        let w = WKWebView(frame: CGRect(x: 0, y: 0, width: 2, height: 2), configuration: cfg)
        w.alpha = 0.01
        w.isUserInteractionEnabled = false
        w.isAccessibilityElement = false
        // Im Fenster hängen, damit WebKit die Seite nicht drosselt
        if let window = UIApplication.shared.connectedScenes
            .compactMap({ $0 as? UIWindowScene })
            .flatMap({ $0.windows })
            .first(where: { $0.isKeyWindow }) ?? UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first?.windows.first {
            window.addSubview(w)
        }
        web = w
        if let url = URL(string: "\(PythonRunner.scheme)://app/index.html") {
            w.load(URLRequest(url: url))
        }
    }

    fileprivate func handle(_ body: Any) {
        guard let d = body as? [String: Any], let type = d["type"] as? String else { return }
        switch type {
        case "ready":
            state = .ready
            let w = waiters
            waiters.removeAll()
            for c in w { c.resume(returning: nil) }
        case "fail":
            let e = (d["error"] as? String) ?? "unbekannt"
            state = .failed(e)
            AppLog.shared.add("Python-Start fehlgeschlagen: \(e.prefix(300))")
            let w = waiters
            waiters.removeAll()
            for c in w { c.resume(returning: e) }
        case "result":
            guard let id = d["id"] as? String, let cont = jobs.removeValue(forKey: id) else { return }
            let started = jobStart.removeValue(forKey: id) ?? Date()
            var files: [String: String] = [:]
            if let f = d["files"] as? [String: Any] {
                for (k, v) in f { if let s = v as? String { files[k] = s } }
            }
            let err = d["error"] as? String
            cont.resume(returning: PythonOutput(stdout: (d["stdout"] as? String) ?? "",
                                                stderr: (d["stderr"] as? String) ?? "",
                                                result: (d["result"] as? String) ?? "",
                                                error: (err?.isEmpty == false) ? PythonRunner.shortTraceback(err!) : nil,
                                                files: files,
                                                seconds: Date().timeIntervalSince(started)))
        default:
            break
        }
    }

    /// Kürzt einen Python-Traceback auf die aussagekräftigen Zeilen (Pyodide-Innereien weg).
    nonisolated static func shortTraceback(_ s: String) -> String {
        let lines = s.components(separatedBy: "\n")
        let useful = lines.filter { l in
            !l.contains("/lib/python3") && !l.contains("_pyodide") && !l.contains("pyodide/") && !l.contains("    ^")
        }
        let tail = useful.suffix(14).joined(separator: "\n")
        return tail.isEmpty ? String(s.suffix(1500)) : tail
    }

    // MARK: Seite

    nonisolated static let indexHTML = """
    <!doctype html><html><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'self' lotsepy: 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: data:; connect-src lotsepy: data: blob:">
    <script src="pyodide.js"></script></head><body><script>
    const post = (m) => window.webkit.messageHandlers.lotse.postMessage(m);
    let py = null;
    (async () => {
      try {
        py = await loadPyodide({ indexURL: "lotsepy://app/", fullStdLib: false });
        py.runPython("import os, sys\\nos.makedirs('/work', exist_ok=True)\\nos.chdir('/work')");
        post({ type: "ready" });
      } catch (e) { post({ type: "fail", error: String(e && e.stack ? e.stack : e) }); }
    })();
    function listFiles(dir, prefix, out) {
      for (const n of py.FS.readdir(dir)) {
        if (n === "." || n === ".." || n === "__pycache__") continue;
        const p = dir + "/" + n;
        const st = py.FS.stat(p);
        if (py.FS.isDir(st.mode)) { listFiles(p, prefix + n + "/", out); continue; }
        if (st.size > 600000) continue;
        try { out[prefix + n] = py.FS.readFile(p, { encoding: "utf8" }); } catch (e) {}
      }
    }
    function clearDir(dir) {
      for (const n of py.FS.readdir(dir)) {
        if (n === "." || n === "..") continue;
        const p = dir + "/" + n;
        const st = py.FS.stat(p);
        if (py.FS.isDir(st.mode)) { clearDir(p); try { py.FS.rmdir(p); } catch (e) {} }
        else { try { py.FS.unlink(p); } catch (e) {} }
      }
    }
    window.lotseRun = async (job) => {
      const out = [], err = [];
      py.setStdout({ batched: (s) => out.push(s) });
      py.setStderr({ batched: (s) => err.push(s) });
      let result = "", error = "", files = {};
      try {
        try { py.FS.mkdirTree("/work"); } catch (e) {}
        clearDir("/work");
        for (const [name, text] of Object.entries(job.files || {})) {
          const p = "/work/" + name;
          const dir = p.substring(0, p.lastIndexOf("/"));
          try { py.FS.mkdirTree(dir); } catch (e) {}
          py.FS.writeFile(p, text);
        }
        py.runPython("import os\\nos.chdir('/work')");
        const r = await py.runPythonAsync(job.code);
        if (r !== undefined && r !== null) {
          result = String(r);
          if (r.destroy) { try { r.destroy(); } catch (e) {} }
        }
      } catch (e) { error = String(e && e.message ? e.message : e); }
      try { listFiles("/work", "", files); } catch (e) {}
      post({ type: "result", id: job.id, stdout: out.join("\\n"), stderr: err.join("\\n"), result: result, error: error, files: files });
    };
    </script></body></html>
    """
}

extension PythonRunner: WKScriptMessageHandler {
    nonisolated func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let body = message.body
        MainActor.assumeIsolated {
            self.handle(body)
        }
    }
}

/// Verhindert einen Haltezyklus zwischen WebView und Runner.
final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(c, didReceive: message)
    }
}

/// Liefert die Laufzeit-Dateien aus dem App-Paket an das WebView (eigenes Schema statt Netzwerk).
final class PythonSchemeHandler: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        var name = url.path
        while name.hasPrefix("/") { name.removeFirst() }
        if name.isEmpty { name = "index.html" }
        let data: Data?
        if name == "index.html" {
            data = Data(PythonRunner.indexHTML.utf8)
        } else if let dir = PythonRunner.resourceDir, !name.contains("..") {
            data = try? Data(contentsOf: dir.appendingPathComponent(name), options: .mappedIfSafe)
        } else {
            data = nil
        }
        guard let data else {
            let resp = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/plain"])!
            urlSchemeTask.didReceive(resp)
            urlSchemeTask.didReceive(Data("not found".utf8))
            urlSchemeTask.didFinish()
            return
        }
        let mime: String
        switch (name as NSString).pathExtension.lowercased() {
        case "html": mime = "text/html; charset=utf-8"
        case "js", "mjs": mime = "text/javascript; charset=utf-8"
        case "wasm": mime = "application/wasm"
        case "json": mime = "application/json"
        case "zip": mime = "application/zip"
        default: mime = "application/octet-stream"
        }
        let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                   headerFields: ["Content-Type": mime, "Content-Length": "\(data.count)", "Access-Control-Allow-Origin": "*"])!
        urlSchemeTask.didReceive(resp)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}
