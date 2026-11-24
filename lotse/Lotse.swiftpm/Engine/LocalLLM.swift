// LocalLLM.swift – lädt ein GGUF-Modell und erzeugt Text (Streaming, Präfix-Cache, Sampling).

import Foundation
#if canImport(Darwin)
import Darwin
#endif

struct SamplingParams: Codable, Equatable, Sendable {
    var temperature: Double = 0.7
    var topK: Int = 40
    var topP: Double = 0.95
    var minP: Double = 0.05
    var repeatPenalty: Double = 1.1
    var repeatLastN: Int = 64
    var maxTokens: Int = 1024
    var seed: UInt64? = nil
}

struct LocalModelInfo: Sendable, Equatable {
    var name: String
    var architecture: String
    var quantization: String
    var family: String
    var parameterCount: Int
    var layers: Int
    var contextTrain: Int
    var contextUsed: Int
    var backend: String
    var fileSize: Int
    var thinkingSupported: Bool
    var gpuNote: String?
}

struct GenerationStats: Sendable {
    var promptTokens = 0
    var reusedTokens = 0
    var promptSeconds = 0.0
    var generatedTokens = 0
    var generationSeconds = 0.0
    var stoppedByLength = false
    var tokensPerSecond: Double { generationSeconds > 0 ? Double(generatedTokens) / generationSeconds : 0 }
    var promptTokensPerSecond: Double { promptSeconds > 0 ? Double(promptTokens - reusedTokens) / promptSeconds : 0 }
}

/// Deterministischer Zufallsgenerator (SplitMix64) für reproduzierbares Sampling.
struct SplitMix64: RandomNumberGenerator {
    var state: UInt64
    init(seed: UInt64) { state = seed }
    mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
}

enum Sampler {
    static func sample<R: RandomNumberGenerator>(_ logits: inout [Float], params: SamplingParams, recent: ArraySlice<Int32>, rng: inout R) -> Int32 {
        let n = logits.count
        if params.repeatPenalty != 1 {
            let pen = Float(params.repeatPenalty)
            var seen = Set<Int32>()
            for t in recent where !seen.contains(t) && Int(t) < n {
                seen.insert(t)
                let i = Int(t)
                logits[i] = logits[i] > 0 ? logits[i] / pen : logits[i] * pen
            }
        }
        if params.temperature <= 0.0001 {
            var best = 0
            var bv = -Float.infinity
            logits.withUnsafeBufferPointer { p in
                for i in 0..<n where p[i] > bv { bv = p[i]; best = i }
            }
            return Int32(best)
        }
        // Top-K auswählen (kleines sortiertes Feld)
        let k = max(1, min(params.topK > 0 ? params.topK : 100, 200, n))
        var topIdx = [Int](repeating: 0, count: k)
        var topVal = [Float](repeating: -Float.infinity, count: k)
        var filled = 0
        logits.withUnsafeBufferPointer { p in
            for i in 0..<n {
                let v = p[i]
                if filled == k && v <= topVal[k - 1] { continue }
                var j = filled < k ? filled : k - 1
                if filled < k { filled += 1 }
                while j > 0 && topVal[j - 1] < v {
                    topVal[j] = topVal[j - 1]
                    topIdx[j] = topIdx[j - 1]
                    j -= 1
                }
                topVal[j] = v
                topIdx[j] = i
            }
        }
        let temp = Float(params.temperature)
        let maxV = topVal[0]
        var probs = [Float](repeating: 0, count: filled)
        var sum: Float = 0
        for i in 0..<filled {
            let e = exp((topVal[i] - maxV) / temp)
            probs[i] = e
            sum += e
        }
        for i in 0..<filled { probs[i] /= sum }
        // Min-P
        var count = filled
        if params.minP > 0 {
            let thr = probs[0] * Float(params.minP)
            while count > 1 && probs[count - 1] < thr { count -= 1 }
        }
        // Top-P
        if params.topP < 1 {
            var acc: Float = 0
            var cut = count
            for i in 0..<count {
                acc += probs[i]
                if acc >= Float(params.topP) { cut = i + 1; break }
            }
            count = max(1, cut)
        }
        var total: Float = 0
        for i in 0..<count { total += probs[i] }
        let r = Float(Double(rng.next() >> 11) / Double(1 << 53)) * total
        var acc: Float = 0
        for i in 0..<count {
            acc += probs[i]
            if r < acc { return Int32(topIdx[i]) }
        }
        return Int32(topIdx[count - 1])
    }
}

enum MemoryInfo {
    /// Für die App verfügbarer Speicher in Bytes (iOS), sonst physischer Speicher.
    static func available() -> Int {
        #if os(iOS) || os(visionOS)
        let v = os_proc_available_memory()
        if v > 0 { return Int(v) }
        #endif
        return Int(ProcessInfo.processInfo.physicalMemory)
    }
    static var physical: Int { Int(ProcessInfo.processInfo.physicalMemory) }
}

/// Lokales Sprachmodell. Alle schweren Arbeiten laufen auf einer eigenen seriellen Queue.
final class LocalLLM: @unchecked Sendable {
    static let shared = LocalLLM()

    private let queue = DispatchQueue(label: "lotse.localllm", qos: .userInitiated)
    private var gguf: GGUFFile?
    private var config: ModelConfig?
    private var tokenizer: Tokenizer?
    private var backend: InferenceBackend?
    private var family: ChatFamily = .chatml
    private var cached: [Int32] = []
    private(set) var loadedPath: String?
    private(set) var info: LocalModelInfo?
    private let stopLock = NSLock()
    private var stopRequested = false

    func requestStop() {
        stopLock.withLock { stopRequested = true }
    }
    private var shouldStop: Bool {
        stopLock.withLock { stopRequested }
    }

    /// Schätzt den Speicherbedarf (Gewichte + KV-Cache) für eine Datei.
    static func estimateMemory(path: String, context: Int) -> (weights: Int, kv: Int)? {
        guard let g = try? GGUFFile(path: path), let c = try? ModelConfig(gguf: g) else { return nil }
        let kv = c.nLayer * context * (c.kvDim + c.vDim) * 2
        return (g.file.size, kv)
    }

    func load(path: String, contextLength: Int, preferGPU: Bool) async throws -> LocalModelInfo {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<LocalModelInfo, Error>) in
            queue.async {
                do { cont.resume(returning: try self.loadSync(path: path, contextLength: contextLength, preferGPU: preferGPU)) }
                catch { cont.resume(throwing: error) }
            }
        }
    }

    private func loadSync(path: String, contextLength: Int, preferGPU: Bool) throws -> LocalModelInfo {
        if loadedPath == path, let info, info.contextUsed == contextLength, backend != nil { return info }
        // Offensichtlich zu große Modelle gar nicht erst laden (sonst beendet iOS die App).
        if let attrs = try? FileManager.default.attributesOfItem(atPath: path), let n = attrs[.size] as? NSNumber,
           n.intValue > Int(Double(MemoryInfo.physical) * 1.25) {
            throw GGUFError.invalid("Das Modell (\(n.intValue / 1_000_000_000) GB) ist für den Arbeitsspeicher dieses Geräts viel zu groß. Bitte ein kleineres Modell wählen.")
        }
        unloadSync()
        let g = try GGUFFile(path: path)
        let c = try ModelConfig(gguf: g)
        let w = try ModelWeights(gguf: g, config: c)
        let tk = try Tokenizer(gguf: g)
        let ctx = max(256, min(contextLength, c.contextTrain))
        var be: InferenceBackend?
        var gpuNote: String?
        #if canImport(Metal)
        if preferGPU {
            do {
                let dev = try MetalDevice()
                let gb = try GPUBackend(device: dev, gguf: g, config: c, weights: w, contextLength: ctx)
                be = gb
                if !gb.matrixCheck.isEmpty { gpuNote = gb.matrixCheck }
                else if let n = dev.matrixNote { gpuNote = "Ohne Matrix-Kernel: \(n)" }
            } catch {
                gpuNote = error.localizedDescription
                be = nil
            }
        }
        #endif
        if be == nil { be = CPUBackend(config: c, weights: w, contextLength: ctx) }
        gguf = g
        config = c
        tokenizer = tk
        backend = be
        family = ChatFamily.detect(gguf: g)
        cached = []
        loadedPath = path
        var params = 0
        for t in g.tensors.values { params += t.elementCount }
        let thinking = (g.string("tokenizer.chat_template") ?? "").contains("enable_thinking") || tk.id(ofSpecial: "<think>") != nil && c.arch == "qwen3"
        let i = LocalModelInfo(name: g.modelName, architecture: c.arch, quantization: g.dominantQuantization,
                               family: family.displayName, parameterCount: params, layers: c.nLayer,
                               contextTrain: c.contextTrain, contextUsed: ctx, backend: be!.name,
                               fileSize: g.file.size, thinkingSupported: thinking, gpuNote: gpuNote)
        info = i
        return i
    }

    func unload() async {
        await withCheckedContinuation { (cont: CheckedContinuation<Void, Never>) in
            queue.async { self.unloadSync(); cont.resume() }
        }
    }

    private func unloadSync() {
        backend = nil
        tokenizer = nil
        config = nil
        gguf = nil
        cached = []
        loadedPath = nil
        info = nil
    }

    func countTokens(_ text: String) async -> Int {
        await withCheckedContinuation { (cont: CheckedContinuation<Int, Never>) in
            queue.async { cont.resume(returning: self.tokenizer?.count(text) ?? text.count / 4) }
        }
    }

    /// Erzeugt eine Antwort. `onText` erhält Textstücke (auf der Engine-Queue).
    func generate(system: String?, turns: [ChatTurn], thinking: Bool?, params: SamplingParams,
                  onText: @escaping @Sendable (String) -> Void) async throws -> GenerationStats {
        stopLock.withLock { stopRequested = false }
        return try await withCheckedThrowingContinuation { (cont: CheckedContinuation<GenerationStats, Error>) in
            queue.async {
                do { cont.resume(returning: try self.generateSync(system: system, turns: turns, thinking: thinking, params: params, onText: onText)) }
                catch { cont.resume(throwing: error) }
            }
        }
    }

    private func generateSync(system: String?, turns: [ChatTurn], thinking: Bool?, params: SamplingParams,
                              onText: @escaping @Sendable (String) -> Void) throws -> GenerationStats {
        guard let tk = tokenizer, let be = backend, let info else {
            throw GGUFError.invalid("Kein lokales Modell geladen.")
        }
        var stats = GenerationStats()
        let ctx = be.contextLength
        let reserve = min(params.maxTokens, ctx / 2)
        var history = turns
        var tokens = tk.encode(pieces: family.build(system: system, turns: history, thinkingSupported: info.thinkingSupported, thinking: thinking))
        // Älteste Nachrichten entfernen, bis Prompt + Antwort in den Kontext passen
        while tokens.count + reserve > ctx && history.count > 1 {
            history.removeFirst()
            tokens = tk.encode(pieces: family.build(system: system, turns: history, thinkingSupported: info.thinkingSupported, thinking: thinking))
        }
        if tokens.count + 16 > ctx {
            throw GGUFError.invalid("Die Nachricht ist zu lang für den Kontext des Modells (\(tokens.count) von \(ctx) Token).")
        }
        stats.promptTokens = tokens.count
        // Präfix-Cache: gemeinsamer Anfang mit dem letzten Lauf wird nicht neu berechnet
        var common = 0
        while common < cached.count && common < tokens.count && cached[common] == tokens[common] { common += 1 }
        if common >= tokens.count { common = tokens.count - 1 }
        stats.reusedTokens = common
        let t0 = Date()
        var logits = try be.forward(tokens: Array(tokens[common...]), startPos: common, wantLogits: true)
        stats.promptSeconds = Date().timeIntervalSince(t0)
        cached = tokens
        var kvCount = tokens.count
        defer { if cached.count > kvCount { cached.removeLast(cached.count - kvCount) } }

        var rng: SplitMix64 = SplitMix64(seed: params.seed ?? UInt64.random(in: 1...UInt64.max))
        var stream = UTF8Stream()
        var stopIDs = Set<Int32>()
        for id in [tk.eosID, tk.eotID, tk.eomID] { if let id { stopIDs.insert(id) } }
        for s in family.stopStrings { if let id = tk.id(ofSpecial: s) { stopIDs.insert(id) } }
        let maxNew = min(params.maxTokens, ctx - tokens.count - 1)
        var pending = ""
        let t1 = Date()
        var generated: [Int32] = []
        while generated.count < maxNew {
            if shouldStop { break }
            let recentStart = max(0, cached.count - params.repeatLastN)
            let next = Sampler.sample(&logits, params: params, recent: cached[recentStart...], rng: &rng)
            if stopIDs.contains(next) || tk.isControl(next) { break }
            generated.append(next)
            cached.append(next)
            let piece = stream.push(tk.bytes(for: next))
            if !piece.isEmpty {
                pending += piece
                // Text-Stoppmarker (falls als normaler Text erzeugt)
                var hit = false
                for s in family.stopStrings {
                    if let r = pending.range(of: s) {
                        pending = String(pending[..<r.lowerBound])
                        hit = true
                    }
                }
                // Nur ausgeben, was sicher nicht Anfang eines Stoppmarkers ist
                var keep = 0
                for s in family.stopStrings {
                    for len in stride(from: min(s.count - 1, pending.count), to: 0, by: -1) where pending.hasSuffix(String(s.prefix(len))) {
                        keep = max(keep, len)
                        break
                    }
                }
                if hit { keep = 0 }
                let emitEnd = pending.index(pending.endIndex, offsetBy: -keep)
                let out = String(pending[..<emitEnd])
                if !out.isEmpty { onText(out) }
                pending = String(pending[emitEnd...])
                if hit { pending = ""; break }
            }
            if cached.count >= ctx { stats.stoppedByLength = true; break }
            logits = try be.forward(tokens: [next], startPos: cached.count - 1, wantLogits: true)
            kvCount = cached.count
        }
        if generated.count >= maxNew { stats.stoppedByLength = true }
        let tail = pending + stream.flush()
        if !tail.isEmpty { onText(tail) }
        stats.generatedTokens = generated.count
        stats.generationSeconds = Date().timeIntervalSince(t1)
        return stats
    }
}
