import Foundation
import MLXLLM
import MLXLMCommon

// ============================================================================
// Lokale Modelle per MLX (Swift-Paket mlx-swift-examples, Produkte MLXLLM + MLXLMCommon).
//
// ALLE Aufrufe in das Paket stehen NUR in `MLXBridge` (unten, zwei Funktionen):
//   1. MLXBridge.loadContainer   -> ModelConfiguration, LLMModelFactory.shared.loadContainer
//   2. MLXBridge.generateText    -> container.perform, UserInput, processor.prepare,
//                                   MLXLMCommon.generate, GenerateParameters, tokenizer.decode
// Wenn sich die Paket-API ändert, müssen nur diese beiden Funktionen angepasst werden.
// ============================================================================

// MARK: - Engine

struct MLXEngine: LLMEngine {
    let kind: EngineKind

    /// Gemma 3 1B und Qwen3 0,6B laufen hier als reine Text-Modelle: kein Bildverständnis (Fotos liest die Texterkennung).
    var supportsVision: Bool { false }

    init(kind: EngineKind) {
        self.kind = kind
    }

    func generate(_ messages: [ChatMessage], maxTokens: Int) async throws -> String {
        return try await MLXEngine.run(kind: kind, messages: messages, maxTokens: maxTokens, onDelta: nil)
    }

    func stream(_ messages: [ChatMessage], maxTokens: Int) -> AsyncThrowingStream<String, Error> {
        let kind = self.kind
        return AsyncThrowingStream<String, Error> { continuation in
            let task = Task {
                do {
                    _ = try await MLXEngine.run(kind: kind, messages: messages, maxTokens: maxTokens) { delta in
                        _ = continuation.yield(delta)
                    }
                    continuation.finish()
                } catch is CancellationError {
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    private static func run(kind: EngineKind,
                            messages: [ChatMessage],
                            maxTokens: Int,
                            onDelta: (@Sendable (String) -> Void)?) async throws -> String {
        guard MLXModelHub.modelID(for: kind) != nil else {
            throw EngineError.notAvailable("Dieses Modell ist kein lokales Modell.")
        }
        do {
            let container = try await MLXModelHub.shared.container(for: kind, progress: nil)
            return try await MLXBridge.generateText(container: container,
                                                    kind: kind,
                                                    messages: messages,
                                                    maxTokens: maxTokens,
                                                    onDelta: onDelta)
        } catch let error as EngineError {
            throw error
        } catch let error as CancellationError {
            throw error
        } catch {
            throw EngineError.badResponse("Lokales Modell: \(error.localizedDescription)")
        }
    }
}

// MARK: - Modell-Verwaltung (Cache, Laden, Löschen)

/// Hält höchstens EIN geladenes Modell im Speicher (spart RAM auf dem iPhone).
actor MLXModelHub {
    static let shared = MLXModelHub()

    private var cache: [EngineKind: ModelContainer] = [:]
    private var inFlight: [EngineKind: Task<ModelContainer, Error>] = [:]

    /// Hugging-Face-ID des Modells, nil für nicht-lokale Engines.
    static func modelID(for kind: EngineKind) -> String? {
        switch kind {
        case .gemma3_1b: return "mlx-community/gemma-3-1b-it-qat-4bit"
        case .qwen3_0_6b: return "mlx-community/Qwen3-0.6B-4bit"
        case .apple, .byok: return nil
        }
    }

    /// Lädt das Modell (lädt es bei Bedarf erst herunter) oder liefert den gecachten Container.
    /// `progress` bekommt 0...1 und wird von beliebigen Threads aufgerufen.
    func container(for kind: EngineKind, progress: (@Sendable (Double) -> Void)?) async throws -> ModelContainer {
        if let cached = cache[kind] { return cached }
        if let running = inFlight[kind] { return try await running.value }

        let task = Task<ModelContainer, Error> {
            try await MLXBridge.loadContainer(kind: kind, progress: progress)
        }
        inFlight[kind] = task
        do {
            let loaded = try await withTaskCancellationHandler {
                try await task.value
            } onCancel: {
                task.cancel()
            }
            inFlight[kind] = nil
            cache.removeAll()
            cache[kind] = loaded
            return loaded
        } catch {
            inFlight[kind] = nil
            throw error
        }
    }

    /// Wie `container(for:progress:)`, gibt aber nichts zurück (für den Download-Knopf der UI).
    func load(_ kind: EngineKind, progress: (@Sendable (Double) -> Void)?) async throws {
        _ = try await container(for: kind, progress: progress)
    }

    /// Wirft den geladenen Container aus dem Speicher (die Dateien bleiben).
    func evict(_ kind: EngineKind) {
        cache[kind] = nil
    }

    /// Löscht die heruntergeladenen Dateien des Modells.
    /// Standardpfad des Pakets (HubApi): Documents/huggingface/models/<org>/<name>.
    /// Zur Sicherheit werden auch Caches/ und Application Support/ geprüft, falls eine
    /// andere Paketversion woanders ablegt.
    static func deleteFiles(for kind: EngineKind) {
        guard let id = modelID(for: kind) else { return }
        let fileManager = FileManager.default
        let roots: [FileManager.SearchPathDirectory] = [.documentDirectory, .cachesDirectory, .applicationSupportDirectory]
        let subpaths = ["huggingface/models/", "models/"]
        for root in roots {
            guard let base = fileManager.urls(for: root, in: .userDomainMask).first else { continue }
            for subpath in subpaths {
                let url = base.appendingPathComponent(subpath + id, isDirectory: true)
                if fileManager.fileExists(atPath: url.path) {
                    try? fileManager.removeItem(at: url)
                }
            }
        }
    }
}

// MARK: - Einziger Kontaktpunkt zum Paket mlx-swift-examples

enum MLXBridge {
    /// Zeichenfolgen, an denen die Antwort sicherheitshalber abgeschnitten wird,
    /// falls das Paket das End-Token nicht selbst erkennt.
    private static let stopMarkers = ["<end_of_turn>", "<|im_end|>", "<|endoftext|>"]

    // ---- 1. Laden --------------------------------------------------------

    /// PAKET-AUFRUF (Signatur der Version 2.29.x aus dem Gedächtnis, nicht compiliert):
    /// `LLMModelFactory.shared.loadContainer(configuration:progressHandler:)` -> ModelContainer.
    static func loadContainer(kind: EngineKind, progress: (@Sendable (Double) -> Void)?) async throws -> ModelContainer {
        guard let id = MLXModelHub.modelID(for: kind) else {
            throw EngineError.notAvailable("Dieses Modell ist kein lokales Modell.")
        }
        let configuration = ModelConfiguration(id: id)
        return try await LLMModelFactory.shared.loadContainer(
            configuration: configuration,
            progressHandler: { p in
                if let progress = progress { progress(p.fractionCompleted) }
            }
        )
    }

    // ---- 2. Generieren ---------------------------------------------------

    /// PAKET-AUFRUFE: `container.perform { context in }`, `UserInput(messages:)`,
    /// `context.processor.prepare(input:)`, `GenerateParameters(temperature:)`,
    /// `MLXLMCommon.generate(input:parameters:context:didGenerate:)` (Callback bekommt die
    /// bisher erzeugten Token-IDs kumulativ und gibt `.more` oder `.stop` zurück),
    /// `context.tokenizer.decode(tokens:)`.
    /// Das Token-Limit wird im Callback selbst geprüft (kein maxTokens-Parameter im Paket nötig).
    /// Geprüft gegen 2.29.1: generate(input:parameters:context:didGenerate:) gibt es zweimal (Callback mit Int
    /// und mit [Int]), deshalb ist der Closure-Typ unten ausdrücklich angegeben.
    static func generateText(container: ModelContainer,
                             kind: EngineKind,
                             messages: [ChatMessage],
                             maxTokens: Int,
                             onDelta: (@Sendable (String) -> Void)?) async throws -> String {
        let prepared = preparedMessages(messages, kind: kind)
        let stripThink = (kind == .qwen3_0_6b)
        let limit = max(8, maxTokens)
        let markers = stopMarkers

        return try await container.perform { (context: ModelContext) async throws -> String in
            let input = UserInput(messages: prepared.map { $0 as [String: Any] })
            let lmInput = try await context.processor.prepare(input: input)
            let parameters = GenerateParameters(temperature: 0.6)

            var emitted = ""
            var lastText = ""

            _ = try MLXLMCommon.generate(input: lmInput, parameters: parameters, context: context) { (tokens: [Int]) -> GenerateDisposition in
                if Task.isCancelled { return .stop }
                var text = context.tokenizer.decode(tokens: tokens)
                var reachedEnd = false
                for marker in markers {
                    if let range = text.range(of: marker) {
                        text = String(text[..<range.lowerBound])
                        reachedEnd = true
                        break
                    }
                }
                lastText = text
                let visible = MLXBridge.visibleText(text, final: reachedEnd, stripThink: stripThink)
                if visible.hasPrefix(emitted) {
                    let delta = String(visible.dropFirst(emitted.count))
                    if !delta.isEmpty {
                        if let onDelta = onDelta { onDelta(delta) }
                        emitted = visible
                    }
                }
                if reachedEnd || tokens.count >= limit { return .stop }
                return .more
            }

            try Task.checkCancellation()
            let finalText = MLXBridge.visibleText(lastText, final: true, stripThink: stripThink)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if let onDelta = onDelta, finalText.hasPrefix(emitted) {
                let rest = String(finalText.dropFirst(emitted.count))
                if !rest.isEmpty { onDelta(rest) }
            }
            return finalText
        }
    }

    // ---- Hilfsfunktionen (ohne Paket-Aufrufe) -----------------------------

    /// Wandelt die Nachrichten in [["role": ..., "content": ...]]. Für Qwen3 wird
    /// "/no_think" an die letzte Nutzernachricht gehängt (kein Denkmodus).
    private static func preparedMessages(_ messages: [ChatMessage], kind: EngineKind) -> [[String: String]] {
        var list = messages
        if kind == .qwen3_0_6b, let index = list.lastIndex(where: { $0.role == .user }) {
            list[index].content += " /no_think"
        }
        return list.map { ["role": $0.role.rawValue, "content": $0.content] }
    }

    /// Bereinigt den bisherigen Gesamttext für die Anzeige:
    /// entfernt <think>…</think>-Blöcke (auch unfertige), hält unvollständige Tag-Anfänge und
    /// halbe UTF-8-Zeichen zurück (solange nicht `final`) und schneidet führende Leerzeichen ab.
    /// Das Ergebnis wächst monoton (nur hinten), damit Teilstücke als Differenz berechnet werden können.
    static func visibleText(_ text: String, final: Bool, stripThink: Bool) -> String {
        var result = text
        if stripThink {
            while let open = result.range(of: "<think>") {
                if let close = result.range(of: "</think>", range: open.upperBound..<result.endIndex) {
                    result.removeSubrange(open.lowerBound..<close.upperBound)
                } else {
                    result = String(result[..<open.lowerBound])
                    break
                }
            }
            if let close = result.range(of: "</think>") {
                result = String(result[close.upperBound...])
            }
            if !final {
                let tag = "<think>"
                var length = min(tag.count - 1, result.count)
                while length > 0 {
                    let suffix = String(result.suffix(length))
                    if tag.hasPrefix(suffix) {
                        result.removeLast(length)
                        break
                    }
                    length -= 1
                }
            }
        }
        if !final {
            while result.hasSuffix("\u{FFFD}") { result.removeLast() }
        }
        return String(result.drop(while: { $0.isWhitespace }))
    }
}
