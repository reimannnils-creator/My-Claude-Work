// ModelDownloads.swift – lädt GGUF-Modelle herunter (mit Fortschritt, Abbrechen, Fortsetzen),
// prüft die Datei und trägt sie als lokales Modell ein.

import Foundation
import Observation
#if canImport(UIKit)
import UIKit
#endif

@MainActor
@Observable
final class ModelDownloader {
    struct Job: Identifiable, Equatable {
        enum State: Equatable { case running, paused, verifying, failed(String), done }
        var id: String           // Katalog-ID oder URL
        var name: String
        var url: URL
        var filename: String
        var received: Int64 = 0
        var total: Int64 = 0
        var bytesPerSecond: Double = 0
        var state: State = .running
        var startedAt = Date()
        var fraction: Double { total > 0 ? Double(received) / Double(total) : 0 }
    }

    var jobs: [Job] = []
    @ObservationIgnored private var tasks: [String: URLSessionDownloadTask] = [:]
    @ObservationIgnored private var resumeData: [String: Data] = [:]
    @ObservationIgnored private var lastSample: [String: (Date, Int64)] = [:]
    @ObservationIgnored private lazy var delegate = DownloadDelegate(owner: self)
    @ObservationIgnored private lazy var session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 60
        c.timeoutIntervalForResource = 60 * 60 * 12
        c.allowsExpensiveNetworkAccess = true
        return URLSession(configuration: c, delegate: delegate, delegateQueue: nil)
    }()
    @ObservationIgnored weak var store: AppStore?

    func job(_ id: String) -> Job? { jobs.first { $0.id == id } }

    func start(id: String, name: String, url: URL, filename: String) {
        if let j = job(id), j.state == .running || j.state == .verifying { return }
        jobs.removeAll { $0.id == id }
        var job = Job(id: id, name: name, url: url, filename: filename)
        let task: URLSessionDownloadTask
        if let data = resumeData[id] {
            task = session.downloadTask(withResumeData: data)
            resumeData[id] = nil
        } else {
            var req = URLRequest(url: url)
            req.setValue("Lotse/1.0", forHTTPHeaderField: "User-Agent")
            task = session.downloadTask(with: req)
        }
        task.taskDescription = id
        tasks[id] = task
        job.state = .running
        jobs.append(job)
        setIdleTimer(true)
        task.resume()
    }

    func pause(_ id: String) {
        guard let t = tasks[id] else { return }
        t.cancel { [weak self] data in
            Task { @MainActor in
                guard let self else { return }
                if let data { self.resumeData[id] = data }
                self.update(id) { $0.state = .paused }
                self.tasks[id] = nil
                self.refreshIdle()
            }
        }
    }

    func cancel(_ id: String) {
        tasks[id]?.cancel()
        tasks[id] = nil
        resumeData[id] = nil
        jobs.removeAll { $0.id == id }
        refreshIdle()
    }

    func resume(_ id: String) {
        guard let j = job(id) else { return }
        start(id: id, name: j.name, url: j.url, filename: j.filename)
    }

    private func update(_ id: String, _ f: (inout Job) -> Void) {
        guard let i = jobs.firstIndex(where: { $0.id == id }) else { return }
        f(&jobs[i])
    }

    private func setIdleTimer(_ on: Bool) {
        #if canImport(UIKit)
        UIApplicationIdle.set(on)
        #endif
    }

    private func refreshIdle() {
        setIdleTimer(jobs.contains { $0.state == .running })
    }

    // Aufrufe vom Delegate (auf dem Hauptthread)

    fileprivate func progress(_ id: String, received: Int64, total: Int64) {
        let now = Date()
        var speed: Double?
        if let sample = lastSample[id] {
            let (t, b) = sample
            let dt = now.timeIntervalSince(t)
            if dt >= 0.8 {
                speed = Double(received - b) / dt
                lastSample[id] = (now, received)
            }
        } else {
            lastSample[id] = (now, received)
        }
        update(id) {
            $0.received = received
            if total > 0 { $0.total = total }
            if let speed { $0.bytesPerSecond = $0.bytesPerSecond == 0 ? speed : $0.bytesPerSecond * 0.7 + speed * 0.3 }
        }
    }

    fileprivate func finished(_ id: String, tempFile: URL?, error: String?) {
        tasks[id] = nil
        lastSample[id] = nil
        guard let job = job(id) else { return }
        if let error {
            update(id) { $0.state = .failed(error) }
            refreshIdle()
            return
        }
        guard let tempFile else { return }
        update(id) { $0.state = .verifying }
        let dest = AppPaths.models.appendingPathComponent(job.filename)
        do {
            try? FileManager.default.removeItem(at: dest)
            try FileManager.default.moveItem(at: tempFile, to: dest)
        } catch {
            update(id) { $0.state = .failed("Datei konnte nicht gespeichert werden: \(error.localizedDescription)") }
            refreshIdle()
            return
        }
        Task { [weak self] in
            let force = ModelCatalog.local.first(where: { $0.id == id })?.engine == "llama"
            let result = await ModelDownloader.inspect(dest, forceLlama: force)
            guard let self else { return }
            switch result {
            case .success(var entry):
                entry.displayName = job.name
                entry.sourceURL = job.url.absoluteString
                entry.catalogID = id
                self.store?.localModels.removeAll { $0.filename == entry.filename }
                self.store?.localModels.append(entry)
                self.store?.saveLocalModels()
                self.update(id) { $0.state = .done }
                self.store?.show("\(job.name) ist bereit", symbol: "arrow.down.circle.fill")
            case .failure(let e):
                try? FileManager.default.removeItem(at: dest)
                self.update(id) { $0.state = .failed(e.localizedDescription) }
            }
            self.refreshIdle()
        }
    }

    /// Prüft eine GGUF-Datei und erzeugt den Eintrag.
    nonisolated static func inspect(_ url: URL, forceLlama: Bool = false) async -> Result<LocalModelEntry, Error> {
        await withCheckedContinuation { (cont: CheckedContinuation<Result<LocalModelEntry, Error>, Never>) in
            DispatchQueue.global(qos: .userInitiated).async {
                /// 1.4: Kann die eigene Engine das Modell nicht (neue Architektur oder Quantisierung), übernimmt llama.cpp.
                func llamaEntry(_ g: GGUFFile) -> LocalModelEntry {
                    let tpl = g.string("tokenizer.chat_template") ?? ""
                    let fam = ChatFamily.detect(gguf: g)
                    var e = LocalModelEntry(displayName: g.modelName, filename: url.lastPathComponent, sizeBytes: g.file.size)
                    e.architecture = g.architecture
                    e.quantization = g.dominantQuantization
                    e.family = fam.displayName
                    e.templateFamily = fam.rawValue
                    e.contextTrain = g.metadata["\(g.architecture).context_length"]?.intValue ?? 0
                    e.supportsTools = tpl.contains("tool")
                    e.supportsThinking = tpl.contains("<think>") || tpl.contains("enable_thinking")
                    e.engine = "llama"
                    return e
                }
                if forceLlama, LlamaEngine.isAvailable, let g = try? GGUFFile(path: url.path) {
                    cont.resume(returning: .success(llamaEntry(g)))
                    return
                }
                do {
                    let g = try GGUFFile(path: url.path)
                    let c = try ModelConfig(gguf: g)
                    _ = try ModelWeights(gguf: g, config: c)
                    let tk = try Tokenizer(gguf: g)
                    let fam = ChatFamily.detect(gguf: g)
                    let tpl = g.string("tokenizer.chat_template") ?? ""
                    var e = LocalModelEntry(displayName: g.modelName, filename: url.lastPathComponent, sizeBytes: g.file.size)
                    e.architecture = c.arch
                    e.quantization = g.dominantQuantization
                    e.family = fam.displayName
                    e.contextTrain = c.contextTrain
                    e.supportsTools = tpl.contains("tool") || tk.id(ofSpecial: "<tool_call>") != nil
                    e.supportsThinking = tk.id(ofSpecial: "<think>") != nil && (c.arch == "qwen3" || tpl.contains("enable_thinking") || tpl.contains("<think>"))
                    e.templateFamily = fam.rawValue
                    cont.resume(returning: .success(e))
                } catch {
                    if LlamaEngine.isAvailable, let g = try? GGUFFile(path: url.path) {
                        cont.resume(returning: .success(llamaEntry(g)))
                    } else {
                        cont.resume(returning: .failure(error))
                    }
                }
            }
        }
    }

    /// Eine Datei aus „Dateien“ importieren (kopiert in den Modellordner).
    func importFile(_ url: URL) async {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let dest = AppPaths.models.appendingPathComponent(url.lastPathComponent)
        do {
            try? FileManager.default.removeItem(at: dest)
            try FileManager.default.copyItem(at: url, to: dest)
        } catch {
            store?.show("Import fehlgeschlagen: \(error.localizedDescription)", symbol: "xmark.octagon.fill", error: true)
            return
        }
        switch await ModelDownloader.inspect(dest) {
        case .success(let e):
            store?.localModels.removeAll { $0.filename == e.filename }
            store?.localModels.append(e)
            store?.saveLocalModels()
            store?.show("\(e.displayName) importiert", symbol: "square.and.arrow.down.fill")
        case .failure(let err):
            try? FileManager.default.removeItem(at: dest)
            store?.show(err.localizedDescription, symbol: "xmark.octagon.fill", error: true)
        }
    }
}

final class DownloadDelegate: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
    weak var owner: ModelDownloader?
    init(owner: ModelDownloader) { self.owner = owner }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64, totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        let id = downloadTask.taskDescription ?? ""
        Task { @MainActor [weak self] in self?.owner?.progress(id, received: totalBytesWritten, total: totalBytesExpectedToWrite) }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        let id = downloadTask.taskDescription ?? ""
        let code = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 200
        if !(200..<300).contains(code) {
            Task { @MainActor [weak self] in self?.owner?.finished(id, tempFile: nil, error: "Server antwortet mit Fehler \(code).") }
            return
        }
        // Die temporäre Datei verschwindet nach dieser Methode – sofort sichern.
        let keep = FileManager.default.temporaryDirectory.appendingPathComponent("dl-\(UUID().uuidString).gguf")
        do {
            try FileManager.default.moveItem(at: location, to: keep)
            Task { @MainActor [weak self] in self?.owner?.finished(id, tempFile: keep, error: nil) }
        } catch {
            Task { @MainActor [weak self] in self?.owner?.finished(id, tempFile: nil, error: error.localizedDescription) }
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let error else { return }
        let ns = error as NSError
        if ns.code == NSURLErrorCancelled { return }
        let id = task.taskDescription ?? ""
        Task { @MainActor [weak self] in self?.owner?.finished(id, tempFile: nil, error: error.localizedDescription) }
    }
}

#if canImport(UIKit)
@MainActor
enum UIApplicationIdle {
    static func set(_ disabled: Bool) { UIApplication.shared.isIdleTimerDisabled = disabled }
}
#endif
