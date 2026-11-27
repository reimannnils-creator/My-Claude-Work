// LocalImageEngine.swift – lokale Bildmodelle: Stable Diffusion als Core ML (Modelle von Apple auf Hugging Face),
// Katalog, Download (mehrere Dateien mit Fortschritt, fortsetzbar) und Erzeugung über Apples Paket „ml-stable-diffusion“.

import Foundation
import CoreML
import Observation
import SwiftUI
import StableDiffusion
#if canImport(UIKit)
import UIKit
#endif

// MARK: - Katalog

struct LocalImageModel: Identifiable, Equatable, Sendable {
    enum Kind: String, Sendable { case sd, sdxl }
    var id: String
    var name: String
    var summary: String
    var repo: String
    /// Ordner im Repository mit den fertig kompilierten Core-ML-Modellen
    var folder: String
    var kind: Kind
    /// Größe aller geladenen Dateien
    var sizeBytes: Int64
    var resolution: Int
    var license: String
    /// Dateien, die nicht geladen werden (z. B. Bild-Encoder, nur für Bild-zu-Bild nötig)
    var skip: [String]
    var hasSafetyChecker: Bool
    var stepCount: Int
    /// Wie stark sich das Bild an den Prompt hält (CFG). Zu niedrig: blass und beliebig.
    var guidance: Float
    /// VAE-Faktor: SD 1.x/2.x 0.18215, SDXL 0.13025.
    var latentScale: Float
    /// Arbeitsspeicher, ab dem das Modell empfohlen wird
    var recommendedRAM: UInt64
}

enum LocalImageCatalog {
    static let all: [LocalImageModel] = [
        LocalImageModel(id: "sdxl", name: "Stable Diffusion XL", summary: "Die beste Bildqualität auf dem Gerät: kräftige Farben, viele Details, 768 Pixel. Braucht viel Arbeitsspeicher (ab 6 GB, z. B. iPad mit M-Chip oder iPhone Pro) und etwa 1–3 Minuten pro Bild.",
                        repo: "apple/coreml-stable-diffusion-xl-base-ios", folder: "coreml-stable-diffusion-xl-base-ios_split_einsum_compiled", kind: .sdxl,
                        sizeBytes: 3_052_951_670, resolution: 768, license: "OpenRAIL++",
                        skip: [], hasSafetyChecker: false, stepCount: 25, guidance: 7.0, latentScale: 0.13025, recommendedRAM: 6_000_000_000),
        LocalImageModel(id: "sd15", name: "Stable Diffusion 1.5", summary: "Schnell und vielseitig, mit eingebautem Inhaltsfilter. 512 Pixel – gut für Geräte mit weniger Arbeitsspeicher.",
                        repo: "apple/coreml-stable-diffusion-v1-5-palettized", folder: "split_einsum_v2/compiled", kind: .sd,
                        sizeBytes: 1_497_226_809, resolution: 512, license: "CreativeML OpenRAIL-M",
                        skip: ["VAEEncoder.mlmodelc"], hasSafetyChecker: true, stepCount: 30, guidance: 7.5, latentScale: 0.18215, recommendedRAM: 0),
        LocalImageModel(id: "sd21", name: "Stable Diffusion 2.1 Base", summary: "Der kleinste Download, 512 Pixel. Hält sich gut an längere Beschreibungen, wirkt aber nüchterner als die anderen.",
                        repo: "apple/coreml-stable-diffusion-2-1-base-palettized", folder: "split_einsum_v2/compiled", kind: .sd,
                        sizeBytes: 1_072_887_285, resolution: 512, license: "CreativeML OpenRAIL++-M",
                        skip: ["VAEEncoder.mlmodelc"], hasSafetyChecker: false, stepCount: 30, guidance: 8.0, latentScale: 0.18215, recommendedRAM: 0)
    ]

    static func model(_ id: String) -> LocalImageModel? { all.first { $0.id == id } }

    /// Empfohlenes Modell für dieses Gerät: SDXL ab 6 GB Arbeitsspeicher, sonst SD 1.5.
    static var recommendedID: String {
        ProcessInfo.processInfo.physicalMemory >= 6_000_000_000 ? "sdxl" : "sd15"
    }

    static func directory(_ m: LocalImageModel) -> URL {
        AppPaths.imageModels.appendingPathComponent(m.id, isDirectory: true)
    }

    static func isInstalled(_ m: LocalImageModel) -> Bool {
        FileManager.default.fileExists(atPath: directory(m).appendingPathComponent(".complete").path)
    }

    static func installed() -> [LocalImageModel] { all.filter { isInstalled($0) } }

    struct RemoteFile {
        var relative: String
        var size: Int64
        var url: URL
    }

    /// Dateiliste des Modellordners direkt von Hugging Face.
    static func listFiles(_ m: LocalImageModel) async throws -> [RemoteFile] {
        guard var comps = URLComponents(string: "https://huggingface.co/api/models/\(m.repo)/tree/main/\(m.folder)") else {
            throw ProviderError.invalidURL(m.repo)
        }
        comps.queryItems = [URLQueryItem(name: "recursive", value: "true")]
        guard let url = comps.url else { throw ProviderError.invalidURL(m.repo) }
        var req = URLRequest(url: url)
        req.setValue("Lotse/1.1", forHTTPHeaderField: "User-Agent")
        let j = try await HTTP.json(req)
        var out: [RemoteFile] = []
        let prefix = m.folder + "/"
        for item in j.array ?? [] {
            guard item["type"]?.string == "file", let path = item["path"]?.string, path.hasPrefix(prefix) else { continue }
            let relative = String(path.dropFirst(prefix.count))
            if m.skip.contains(where: { relative.hasPrefix($0) }) { continue }
            let size = Int64(item["lfs"]?["size"]?.double ?? item["size"]?.double ?? 0)
            guard let encoded = path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed),
                  let dl = URL(string: "https://huggingface.co/\(m.repo)/resolve/main/\(encoded)") else { continue }
            out.append(RemoteFile(relative: relative, size: size, url: dl))
        }
        if out.isEmpty { throw ProviderError.unavailable("Die Dateiliste des Modells ist leer. Bitte später erneut versuchen.") }
        return out
    }
}

// MARK: - Download

enum ImageDownloadError: LocalizedError {
    case http(Int)
    var errorDescription: String? {
        switch self {
        case .http(let c): return "Der Server antwortet mit Fehler \(c)."
        }
    }
}

final class FileDownloadSession: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
    private let lock = NSLock()
    private var waiting: [Int: CheckedContinuation<URL, Error>] = [:]
    private var progress: [Int: @Sendable (Int64) -> Void] = [:]
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 60
        c.timeoutIntervalForResource = 60 * 60 * 12
        c.allowsExpensiveNetworkAccess = true
        return URLSession(configuration: c, delegate: self, delegateQueue: nil)
    }()

    func download(_ url: URL, to dest: URL, progress handler: @escaping @Sendable (Int64) -> Void) async throws {
        let tmp: URL = try await withCheckedThrowingContinuation { (cont: CheckedContinuation<URL, Error>) in
            var req = URLRequest(url: url)
            req.setValue("Lotse/1.1", forHTTPHeaderField: "User-Agent")
            let task = session.downloadTask(with: req)
            lock.withLock {
                waiting[task.taskIdentifier] = cont
                progress[task.taskIdentifier] = handler
            }
            task.resume()
        }
        try? FileManager.default.removeItem(at: dest)
        try FileManager.default.moveItem(at: tmp, to: dest)
    }

    func cancelAll() {
        session.getAllTasks { tasks in tasks.forEach { $0.cancel() } }
    }

    private func take(_ id: Int) -> CheckedContinuation<URL, Error>? {
        lock.withLock {
            progress[id] = nil
            return waiting.removeValue(forKey: id)
        }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64, totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        let h = lock.withLock { progress[downloadTask.taskIdentifier] }
        h?(totalBytesWritten)
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        let code = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 200
        guard let cont = take(downloadTask.taskIdentifier) else { return }
        if !(200..<300).contains(code) {
            cont.resume(throwing: ImageDownloadError.http(code))
            return
        }
        let keep = FileManager.default.temporaryDirectory.appendingPathComponent("imgdl-\(UUID().uuidString)")
        do {
            try FileManager.default.moveItem(at: location, to: keep)
            cont.resume(returning: keep)
        } catch {
            cont.resume(throwing: error)
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let error else { return }
        guard let cont = take(task.taskIdentifier) else { return }
        if (error as NSError).code == NSURLErrorCancelled { cont.resume(throwing: CancellationError()) }
        else { cont.resume(throwing: error) }
    }
}

@MainActor
@Observable
final class LocalImageManager {
    struct Job: Equatable {
        enum State: Equatable { case listing, running, failed(String) }
        var received: Int64 = 0
        var total: Int64
        var state: State = .running
        var fraction: Double { total > 0 ? min(1, Double(received) / Double(total)) : 0 }
    }

    var jobs: [String: Job] = [:]
    /// Wird bei jeder Änderung des Installationsstands erhöht, damit Ansichten neu zeichnen.
    var installedTick = 0
    @ObservationIgnored weak var store: AppStore?
    @ObservationIgnored private var tasks: [String: Task<Void, Never>] = [:]
    @ObservationIgnored private let downloader = FileDownloadSession()

    func start(_ m: LocalImageModel) {
        if let existing = jobs[m.id] {
            if case .failed = existing.state { /* erneut versuchen */ } else { return }
        }
        jobs[m.id] = Job(total: m.sizeBytes, state: .listing)
        tasks[m.id] = Task { [weak self] in await self?.run(m) }
        UIApplicationIdle.set(true)
    }

    func cancel(_ id: String) {
        tasks[id]?.cancel()
        tasks[id] = nil
        downloader.cancelAll()
        jobs[id] = nil
        refreshIdle()
    }

    func delete(_ m: LocalImageModel) {
        cancel(m.id)
        try? FileManager.default.removeItem(at: LocalImageCatalog.directory(m))
        installedTick += 1
    }

    private func refreshIdle() {
        UIApplicationIdle.set(jobs.values.contains { $0.state == .running || $0.state == .listing })
    }

    private func run(_ m: LocalImageModel) async {
        let dir = LocalImageCatalog.directory(m)
        do {
            let files = try await LocalImageCatalog.listFiles(m)
            let total = files.reduce(Int64(0)) { $0 + $1.size }
            jobs[m.id] = Job(total: total, state: .running)
            var done: Int64 = 0
            for f in files {
                try Task.checkCancellation()
                let dest = dir.appendingPathComponent(f.relative)
                if let attrs = try? FileManager.default.attributesOfItem(atPath: dest.path),
                   (attrs[.size] as? NSNumber)?.int64Value == f.size, f.size > 0 {
                    done += f.size
                    jobs[m.id]?.received = done
                    continue
                }
                try FileManager.default.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
                let base = done
                let id = m.id
                try await downloader.download(f.url, to: dest) { [weak self] written in
                    Task { @MainActor in self?.jobs[id]?.received = base + written }
                }
                done += f.size
                jobs[m.id]?.received = done
            }
            FileManager.default.createFile(atPath: dir.appendingPathComponent(".complete").path, contents: Data("ok".utf8))
            jobs[m.id] = nil
            tasks[m.id] = nil
            installedTick += 1
            store?.show("\(m.name) ist bereit", symbol: "arrow.down.circle.fill")
            if let store {
                // gewähltes Modell fehlt noch → das eben geladene nehmen; ohne anderes Bildmodell gleich lokal erzeugen
                if !LocalImageCatalog.installed().contains(where: { $0.id == store.settings.localImageModel }) { store.settings.localImageModel = m.id }
                if !store.imageEngineReady(store.settings.imageEngine) { store.settings.imageEngine = .local }
            }
        } catch is CancellationError {
            jobs[m.id] = nil
            tasks[m.id] = nil
        } catch {
            jobs[m.id]?.state = .failed(error.localizedDescription)
            tasks[m.id] = nil
        }
        refreshIdle()
    }
}

// MARK: - Jugendschutz für Prompts

enum PromptSafety {
    private static let blocked = ["nude", "naked", "nackt", "porn", "pornograph", "nsfw", "erotic", "erotik", "hentai", "sexual", "genital", "kinderporno", "underage", "topless", "fetish", "gore", "beheading", "enthaupt"]

    static func check(_ prompt: String) throws {
        let p = prompt.lowercased()
        if blocked.contains(where: { p.contains($0) }) {
            throw ProviderError.unavailable("Dieser Bildwunsch wird von den lokalen Bildmodellen nicht umgesetzt (Jugendschutz). Formuliere ihn anders.")
        }
    }
}

// MARK: - Erzeugen

enum LocalImageEngine {
    private static let queue = DispatchQueue(label: "lotse.imagegen", qos: .userInitiated)
    private static let flag = NSLock()
    private static var cancelRequested = false

    private final class Cached {
        let id: String
        let sd: StableDiffusionPipeline?
        let xl: StableDiffusionXLPipeline?
        init(id: String, sd: StableDiffusionPipeline?, xl: StableDiffusionXLPipeline?) {
            self.id = id
            self.sd = sd
            self.xl = xl
        }
    }
    private static var cached: Cached?

    private static var isCancelled: Bool { flag.withLock { cancelRequested } }
    private static func setCancelled(_ v: Bool) { flag.withLock { cancelRequested = v } }

    static func generate(modelID: String, prompt: String, style: String? = nil) async throws -> ImageResult {
        let installed = LocalImageCatalog.installed()
        guard let m = installed.first(where: { $0.id == modelID }) ?? installed.first else {
            throw ProviderError.unavailable("Kein lokales Bildmodell geladen. Lade eines unter Einstellungen → Bilder → Lokale Bildmodelle.")
        }
        try PromptSafety.check(prompt)
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (cont: CheckedContinuation<ImageResult, Error>) in
                queue.async {
                    setCancelled(false)
                    do { cont.resume(returning: try run(m, prompt: prompt, style: style)) }
                    catch { cont.resume(throwing: error) }
                }
            }
        } onCancel: {
            setCancelled(true)
        }
    }

    private static func run(_ m: LocalImageModel, prompt: String, style: String?) throws -> ImageResult {
        let dir = LocalImageCatalog.directory(m)
        if cached?.id != m.id {
            cached = nil
            let mlc = MLModelConfiguration()
            mlc.computeUnits = .cpuAndNeuralEngine
            switch m.kind {
            case .sd:
                let p = try StableDiffusionPipeline(resourcesAt: dir, controlNet: [], configuration: mlc, disableSafety: !m.hasSafetyChecker, reduceMemory: true)
                try p.loadResources()
                cached = Cached(id: m.id, sd: p, xl: nil)
            case .sdxl:
                let p = try StableDiffusionXLPipeline(resourcesAt: dir, configuration: mlc, reduceMemory: true)
                try p.loadResources()
                cached = Cached(id: m.id, sd: nil, xl: p)
            }
        }
        // Motiv zuerst, dann Stil, Farbe und Qualität (CLIP liest nur ~75 Token)
        var conf = PipelineConfiguration(prompt: ImagePrompting.forStableDiffusion(prompt, style: style))
        conf.negativePrompt = ImagePrompting.negative(for: prompt + " " + (style ?? ""))
        conf.stepCount = m.stepCount
        conf.guidanceScale = m.guidance
        conf.seed = UInt32.random(in: 0..<UInt32.max)
        conf.schedulerType = .dpmSolverMultistepScheduler
        // Bugfix „farblos“: SDXL braucht den VAE-Faktor 0.13025 (wie Apples eigenes Kommandozeilen-Werkzeug).
        // Mit dem voreingestellten Wert 0.18215 kamen die Latents um gut 28 % zu schwach im Decoder an –
        // das Ergebnis waren flaue, graue Bilder mit wenig Kontrast.
        conf.encoderScaleFactor = m.latentScale
        conf.decoderScaleFactor = m.latentScale
        if m.kind == .sdxl {
            conf.originalSize = Float32(m.resolution)
            conf.targetSize = Float32(m.resolution)
        }
        let images: [CGImage?]
        if let sd = cached?.sd {
            images = try sd.generateImages(configuration: conf) { _ in !isCancelled }
        } else if let xl = cached?.xl {
            images = try xl.generateImages(configuration: conf) { _ in !isCancelled }
        } else {
            throw ProviderError.unavailable("Das Bildmodell konnte nicht geladen werden.")
        }
        if isCancelled { throw CancellationError() }
        guard let first = images.first, let cg = first else {
            throw ProviderError.unavailable("Der Inhaltsfilter des Bildmodells hat dieses Bild blockiert. Formuliere den Wunsch anders.")
        }
        #if canImport(UIKit)
        guard let png = UIImage(cgImage: cg).pngData() else { throw ProviderError.unavailable("Das Bild konnte nicht gespeichert werden.") }
        return ImageResult(data: png, mime: "image/png", note: "Lokal erzeugt mit \(m.name) (\(m.resolution)×\(m.resolution) Pixel, quadratisch).")
        #else
        throw ProviderError.unavailable("Nicht verfügbar.")
        #endif
    }
}

// MARK: - Oberfläche

struct LocalImageModelsView: View {
    @Environment(AppStore.self) private var store
    @Environment(LocalImageManager.self) private var manager
    @State private var confirmDelete: LocalImageModel?

    private var freeSpace: Int64 {
        let v = try? URL(fileURLWithPath: NSHomeDirectory()).resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
        return v?.volumeAvailableCapacityForImportantUsage ?? 0
    }

    var body: some View {
        let _ = manager.installedTick
        List {
            Section {
                ForEach(LocalImageCatalog.all) { m in
                    row(m)
                }
            } header: {
                Text("Modelle")
            } footer: {
                Text("Die Bildmodelle laufen ganz auf diesem Gerät, ohne Internet und ohne Konto. Das Erzeugen dauert je nach Gerät einige Sekunden bis mehrere Minuten; der erste Start ist am langsamsten. Die Bilder sind quadratisch. Noch \(Fmt.bytes(freeSpace)) frei.")
            }
            Section {
                Text("Lizenzen: Stable Diffusion 1.5 steht unter CreativeML OpenRAIL-M, 2.1 unter CreativeML OpenRAIL++-M, XL unter OpenRAIL++. Sie verbieten unter anderem Bilder, die Menschen schaden, täuschen oder Minderjährige gefährden. Lotse lehnt solche Wünsche ab.")
                    .font(Typo.footnote)
                    .foregroundStyle(Theme.inkSecondary)
            } header: { Text("Hinweis") }
        }
        .paperList()
        .navigationTitle("Lokale Bildmodelle")
        .confirmationDialog("Bildmodell löschen?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Löschen", role: .destructive) {
                if let m = confirmDelete { manager.delete(m) }
                confirmDelete = nil
            }
        } message: {
            if let m = confirmDelete { Text("\(m.name) (\(Fmt.bytes(m.sizeBytes))) wird vom Gerät entfernt.") }
        }
    }

    @ViewBuilder
    private func row(_ m: LocalImageModel) -> some View {
        let installed = LocalImageCatalog.isInstalled(m)
        let active = store.settings.localImageModel == m.id && store.settings.imageEngine == .local
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text(m.name).font(Typo.body.weight(.medium)).foregroundStyle(Theme.ink)
                        if m.id == LocalImageCatalog.recommendedID {
                            Text("Empfohlen")
                                .font(Typo.caption.weight(.semibold))
                                .foregroundStyle(Theme.accent)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(Theme.accentSoft, in: Capsule())
                        }
                    }
                    Text("\(Fmt.bytes(m.sizeBytes)) · \(m.resolution) × \(m.resolution) Pixel")
                        .font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
                }
                Spacer(minLength: 8)
                action(m, installed: installed, active: active)
            }
            Text(m.summary).font(Typo.footnote).foregroundStyle(Theme.inkSecondary)
            if let j = manager.jobs[m.id] {
                switch j.state {
                case .listing:
                    HStack(spacing: 8) { ProgressView().controlSize(.small); Text("Bereite Download vor …").font(Typo.caption).foregroundStyle(Theme.inkTertiary) }
                case .running:
                    ProgressView(value: j.fraction).tint(Theme.accent)
                    Text("\(Fmt.bytes(j.received)) von \(Fmt.bytes(j.total))").font(Typo.caption).foregroundStyle(Theme.inkTertiary).monospacedDigit()
                case .failed(let e):
                    Text(e).font(Typo.caption).foregroundStyle(Theme.danger).lineLimit(3)
                }
            }
        }
        .padding(.vertical, 4)
        .swipeActions {
            if installed {
                Button(role: .destructive) { confirmDelete = m } label: { Label("Löschen", systemImage: "trash") }
            }
        }
    }

    @ViewBuilder
    private func action(_ m: LocalImageModel, installed: Bool, active: Bool) -> some View {
        if let j = manager.jobs[m.id] {
            if case .failed = j.state {
                Button { manager.start(m) } label: { pill("Erneut", filled: true) }.buttonStyle(.plain)
            } else {
                Button { manager.cancel(m.id) } label: { pill("Abbrechen", filled: false) }.buttonStyle(.plain)
            }
        } else if installed {
            if active {
                Label("In Benutzung", systemImage: "checkmark").font(Typo.footnoteMedium).foregroundStyle(Theme.success)
            } else {
                Button {
                    store.settings.localImageModel = m.id
                    store.settings.imageEngine = .local
                    store.show("\(m.name) wird für Bilder genutzt", symbol: "photo")
                } label: { pill("Nutzen", filled: true) }.buttonStyle(.plain)
            }
        } else {
            Button { manager.start(m) } label: { pill("Laden", filled: true) }.buttonStyle(.plain)
                .accessibilityLabel("\(m.name) laden")
        }
    }

    private func pill(_ text: String, filled: Bool) -> some View {
        Text(text).font(Typo.footnoteMedium.weight(.semibold))
            .foregroundStyle(filled ? Theme.accent : Theme.inkSecondary)
            .padding(.horizontal, 14)
            .frame(height: 30)
            .background(filled ? Theme.accentSoft : Theme.sunken, in: Capsule())
    }
}
