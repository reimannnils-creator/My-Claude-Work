// LlamaEngine.swift – zweite Engine für lokale Modelle (neu in 1.4): llama.cpp als XCFramework.
// Lotses eigene Metal-Engine kann nur die gängigen Architekturen (Llama, Qwen, Gemma, Phi, Mistral) und
// Quantisierungen (Q4_K … Q8_0). llama.cpp kennt fast alle GGUF-Modelle, auch neue Architekturen wie
// Qwen3.8 mit hybrider Aufmerksamkeit und die ternären Formate von Bonsai 2.5 (PTQ1_0/PQ2_0, PrismML-Ausgabe).

import Foundation
#if canImport(llama)
import llama
#endif

/// Ergebnis eines Laufs (wie GenerationStats der eigenen Engine).
struct LlamaStats: Sendable {
    var promptTokens = 0
    var generatedTokens = 0
    var generationSeconds = 0.0
    var stoppedByLength = false
    var tokensPerSecond: Double { generationSeconds > 0 ? Double(generatedTokens) / generationSeconds : 0 }
}

enum LlamaError: LocalizedError {
    case unavailable, loadFailed(String), contextFailed, tooLong(Int, Int), decodeFailed(Int32)
    var errorDescription: String? {
        switch self {
        case .unavailable: return "llama.cpp ist in dieser Version nicht eingebaut."
        case .loadFailed(let n): return "„\(n)“ konnte nicht geladen werden. Meist reicht der Arbeitsspeicher nicht – schließe andere Apps oder nimm ein kleineres Modell."
        case .contextFailed: return "Für dieses Gespräch reicht der Arbeitsspeicher nicht. Verringere die Kontextlänge unter Einstellungen → Lokale Modelle."
        case .tooLong(let n, let max): return "Der Verlauf ist zu lang (\(n) Token, höchstens \(max)). Starte einen neuen Chat oder erhöhe die Kontextlänge."
        case .decodeFailed(let c): return "llama.cpp hat die Berechnung abgebrochen (Code \(c))."
        }
    }
}

final class LlamaEngine: @unchecked Sendable {
    static let shared = LlamaEngine()

    /// true, wenn das llama.cpp-Framework mitgebaut wurde.
    static var isAvailable: Bool {
        #if canImport(llama)
        return true
        #else
        return false
        #endif
    }

    private let queue = DispatchQueue(label: "lotse.llama", qos: .userInitiated)
    private let lock = NSLock()
    private var stopRequested = false
    private var _loadedPath: String?
    #if canImport(llama)
    private var model: OpaquePointer?
    private static var backendReady = false
    #endif

    var loadedPath: String? { lock.withLock { _loadedPath } }

    func requestStop() { lock.withLock { stopRequested = true } }
    private var shouldStop: Bool { lock.withLock { stopRequested } }

    func load(path: String, name: String, useGPU: Bool) async throws {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            queue.async {
                do { try self.loadSync(path: path, name: name, useGPU: useGPU); cont.resume() }
                catch { cont.resume(throwing: error) }
            }
        }
    }

    func unload() async {
        await withCheckedContinuation { (cont: CheckedContinuation<Void, Never>) in
            queue.async { self.unloadSync(); cont.resume() }
        }
    }

    private func unloadSync() {
        #if canImport(llama)
        if let m = model { llama_model_free(m) }
        model = nil
        #endif
        lock.withLock { _loadedPath = nil }
    }

    private func loadSync(path: String, name: String, useGPU: Bool) throws {
        #if canImport(llama)
        if loadedPath == path, model != nil { return }
        unloadSync()
        if !LlamaEngine.backendReady {
            llama_backend_init()
            LlamaEngine.backendReady = true
        }
        var mp = llama_model_default_params()
        mp.n_gpu_layers = useGPU ? 999 : 0
        mp.use_mmap = true
        guard let m = llama_model_load_from_file(path, mp) else { throw LlamaError.loadFailed(name) }
        model = m
        lock.withLock { _loadedPath = path }
        #else
        throw LlamaError.unavailable
        #endif
    }

    /// Erzeugt Text zu einem fertigen Prompt (Chat-Vorlage schon angewandt). Ein frischer Kontext je Lauf.
    func generate(pieces: [PromptPiece], contextLength: Int, params: SamplingParams, stopStrings: [String],
                  onText: @escaping @Sendable (String) -> Void) async throws -> LlamaStats {
        lock.withLock { stopRequested = false }
        return try await withCheckedThrowingContinuation { (cont: CheckedContinuation<LlamaStats, Error>) in
            queue.async {
                do { cont.resume(returning: try self.generateSync(pieces: pieces, contextLength: contextLength, params: params,
                                                                  stopStrings: stopStrings, onText: onText)) }
                catch { cont.resume(throwing: error) }
            }
        }
    }

    private func generateSync(pieces: [PromptPiece], contextLength: Int, params: SamplingParams, stopStrings: [String],
                              onText: @escaping @Sendable (String) -> Void) throws -> LlamaStats {
        #if canImport(llama)
        guard let model else { throw LlamaError.unavailable }
        let vocab = llama_model_get_vocab(model)
        // Nutzertext ohne Spezial-Token-Erkennung, Vorlagen-Marker mit (sonst könnte Text wie <|im_start|> Steuerzeichen werden)
        var tokens: [llama_token] = []
        var first = true
        for p in pieces {
            switch p {
            case .text(let s): tokens += tokenize(vocab, s, addSpecial: first, parseSpecial: false)
            case .special(let s): tokens += tokenize(vocab, s, addSpecial: first, parseSpecial: true)
            case .token(let t): tokens.append(llama_token(t))
            }
            first = false
        }
        let maxNew = max(16, params.maxTokens)
        let nCtx = max(512, contextLength)
        if tokens.count + 16 > nCtx { throw LlamaError.tooLong(tokens.count, nCtx) }

        var cp = llama_context_default_params()
        cp.n_ctx = UInt32(nCtx)
        cp.n_batch = 512
        cp.n_ubatch = 512
        let threads = Int32(max(2, min(8, ProcessInfo.processInfo.activeProcessorCount - 2)))
        cp.n_threads = threads
        cp.n_threads_batch = threads
        guard let ctx = llama_init_from_model(model, cp) else { throw LlamaError.contextFailed }
        defer { llama_free(ctx) }

        // Sampler-Kette: top-k → top-p → min-p → Temperatur → Zufall
        let sp = llama_sampler_chain_default_params()
        let chain = llama_sampler_chain_init(sp)
        defer { llama_sampler_free(chain) }
        llama_sampler_chain_add(chain, llama_sampler_init_top_k(Int32(max(1, params.topK))))
        llama_sampler_chain_add(chain, llama_sampler_init_top_p(Float(params.topP), 1))
        llama_sampler_chain_add(chain, llama_sampler_init_min_p(Float(params.minP), 1))
        llama_sampler_chain_add(chain, llama_sampler_init_temp(Float(max(0.01, params.temperature))))
        llama_sampler_chain_add(chain, llama_sampler_init_dist(UInt32(truncatingIfNeeded: params.seed ?? UInt64.random(in: 0..<UInt64(UInt32.max)))))

        var stats = LlamaStats(promptTokens: tokens.count)
        // Prompt in Blöcken einlesen
        var all = tokens
        var start = 0
        while start < all.count {
            if shouldStop { return stats }
            let end = min(all.count, start + 512)
            let rc: Int32 = all.withUnsafeMutableBufferPointer { buf in
                llama_decode(ctx, llama_batch_get_one(buf.baseAddress! + start, Int32(end - start)))
            }
            if rc != 0 { throw LlamaError.decodeFailed(rc) }
            start = end
        }
        all.removeAll()

        let t0 = Date()
        var pending: [UInt8] = []
        var produced = ""
        var cut = 0
        let longestStop = stopStrings.map(\.count).max() ?? 0
        func flush(final: Bool) {
            if let s = String(bytes: pending, encoding: .utf8) {
                produced += s
                pending.removeAll()
            } else if final || pending.count > 8 {
                produced += String(decoding: pending, as: UTF8.self)
                pending.removeAll()
            }
            // Stopp-Marker zurückhalten, bis klar ist, dass keiner entsteht
            let safe = final ? produced.count : max(cut, produced.count - longestStop)
            if safe > cut {
                let s = produced.index(produced.startIndex, offsetBy: cut)
                let e = produced.index(produced.startIndex, offsetBy: safe)
                onText(String(produced[s..<e]))
                cut = safe
            }
        }

        var n = 0
        var piece = [CChar](repeating: 0, count: 256)
        while n < maxNew {
            if shouldStop { break }
            if stats.promptTokens + n + 1 >= nCtx { stats.stoppedByLength = true; break }
            let tok = llama_sampler_sample(chain, ctx, -1)
            if llama_vocab_is_eog(vocab, tok) { break }
            let len = piece.withUnsafeMutableBufferPointer { llama_token_to_piece(vocab, tok, $0.baseAddress, 256, 0, true) }
            if len > 0 {
                pending.append(contentsOf: piece.prefix(Int(len)).map { UInt8(bitPattern: $0) })
                flush(final: false)
            }
            n += 1
            if let hit = stopStrings.first(where: { produced.hasSuffix($0) || produced.contains($0) }),
               let r = produced.range(of: hit) {
                produced = String(produced[..<r.lowerBound])
                cut = min(cut, produced.count)
                break
            }
            var next = tok
            let rc = withUnsafeMutablePointer(to: &next) { llama_decode(ctx, llama_batch_get_one($0, 1)) }
            if rc != 0 { throw LlamaError.decodeFailed(rc) }
        }
        if n >= maxNew { stats.stoppedByLength = true }
        flush(final: true)
        stats.generatedTokens = n
        stats.generationSeconds = Date().timeIntervalSince(t0)
        return stats
        #else
        throw LlamaError.unavailable
        #endif
    }

    #if canImport(llama)
    private func tokenize(_ vocab: OpaquePointer?, _ text: String, addSpecial: Bool, parseSpecial: Bool) -> [llama_token] {
        if text.isEmpty { return [] }
        let bytes = Array(text.utf8)
        var capacity = bytes.count + 16
        var out = [llama_token](repeating: 0, count: capacity)
        var n: Int32 = bytes.withUnsafeBufferPointer { b in
            b.withMemoryRebound(to: CChar.self) { c in
                out.withUnsafeMutableBufferPointer { o in
                    llama_tokenize(vocab, c.baseAddress, Int32(bytes.count), o.baseAddress, Int32(capacity), addSpecial, parseSpecial)
                }
            }
        }
        if n < 0 {
            capacity = Int(-n)
            out = [llama_token](repeating: 0, count: capacity)
            n = bytes.withUnsafeBufferPointer { b in
                b.withMemoryRebound(to: CChar.self) { c in
                    out.withUnsafeMutableBufferPointer { o in
                        llama_tokenize(vocab, c.baseAddress, Int32(bytes.count), o.baseAddress, Int32(capacity), addSpecial, parseSpecial)
                    }
                }
            }
        }
        return Array(out.prefix(Int(max(0, n))))
    }
    #endif
}

/// Chat-Backend für Modelle, die über llama.cpp laufen.
struct LlamaBackend: ChatBackend {
    let entry: LocalModelEntry
    let contextLength: Int
    let useGPU: Bool
    let thinking: Bool
    let sampling: SamplingParams
    let toolsEnabled: Bool

    func stream(_ r: ChatRequest) -> AsyncThrowingStream<StreamEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    guard LlamaEngine.isAvailable else { throw LlamaError.unavailable }
                    let path = AppPaths.models.appendingPathComponent(entry.filename).path
                    guard FileManager.default.fileExists(atPath: path) else {
                        throw ProviderError.unavailable("Die Modelldatei fehlt. Bitte unter Modelle erneut laden.")
                    }
                    if LlamaEngine.shared.loadedPath != path {
                        continuation.yield(.status("Lädt \(entry.displayName)"))
                        // nie zwei große Modelle gleichzeitig im Speicher
                        await LocalLLM.shared.unload()
                    }
                    try await LlamaEngine.shared.load(path: path, name: entry.displayName, useGPU: useGPU)
                    continuation.yield(.status("Liest deine Nachricht"))
                    var system = r.system
                    if toolsEnabled && !r.tools.isEmpty { system += "\n\n" + LocalBackend.toolBlock(r.tools) }
                    var turns: [ChatTurn] = []
                    for m in r.messages {
                        switch m.role {
                        case .user: turns.append(ChatTurn(role: .user, content: m.text))
                        case .assistant:
                            var t = m.text
                            for tc in m.toolCalls {
                                let call: JSONValue = ["name": .string(tc.name), "arguments": JSONValue.parse(tc.arguments) ?? [:]]
                                t += (t.isEmpty ? "" : "\n") + "<tool_call>\n\(call.jsonString)\n</tool_call>"
                            }
                            turns.append(ChatTurn(role: .assistant, content: t))
                        case .tool: turns.append(ChatTurn(role: .tool, content: m.text))
                        }
                    }
                    let family = ChatFamily(rawValue: entry.templateFamily ?? "") ?? .chatml
                    let thinkFlag: Bool? = (thinking || r.reasoning != .off) ? nil : false
                    let pieces = family.build(system: system, turns: turns, thinkingSupported: entry.supportsThinking, thinking: thinkFlag)
                    var params = sampling
                    params.maxTokens = r.maxTokens
                    if let t = r.temperature { params.temperature = t }
                    let parser = ParserBox()
                    let stats = try await LlamaEngine.shared.generate(pieces: pieces, contextLength: contextLength, params: params,
                                                                      stopStrings: family.stopStrings) { piece in
                        for o in parser.feed(piece) { LlamaBackend.forward(o, continuation) }
                    }
                    for o in parser.finish() { LlamaBackend.forward(o, continuation) }
                    continuation.yield(.usage(input: stats.promptTokens, output: stats.generatedTokens))
                    continuation.yield(.stats(tokensPerSecond: stats.tokensPerSecond))
                    continuation.yield(.finished(reason: stats.stoppedByLength ? "length" : "stop"))
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in
                LlamaEngine.shared.requestStop()
                task.cancel()
            }
        }
    }

    private static func forward(_ o: TagStreamParser.Output, _ c: AsyncThrowingStream<StreamEvent, Error>.Continuation) {
        switch o {
        case .text(let t): c.yield(.text(t))
        case .reasoning(let t): c.yield(.reasoning(t))
        case .toolCall(let name, let args):
            c.yield(.toolCall(ProviderToolCall(id: "llama_\(UUID().uuidString.prefix(8))", name: name, arguments: args)))
        }
    }
}
