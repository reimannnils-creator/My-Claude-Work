// GPUBackend.swift – Vorwärtsdurchlauf auf der GPU.
// Die Orchestrierung ist von Metal entkoppelt (Protokoll GPUDevice), damit derselbe
// Code auch mit einem Emulator getestet werden kann.

import Foundation

protocol GPUBuf: AnyObject {
    var contents: UnsafeMutableRawPointer { get }
    var length: Int { get }
}

enum GPUKernel: Int, CaseIterable {
    case matmul = 0, rmsNorm, rope, storeHalf, attention, siluMul, geluMul, addInplace, matmulMM

    /// Kernel der Hauptbibliothek (ohne optionalen Matrix-Kernel).
    static var core: [GPUKernel] { allCases.filter { $0 != .matmulMM } }

    var functionName: String {
        switch self {
        case .matmul: return "matmul"
        case .rmsNorm: return "rms_norm"
        case .rope: return "rope"
        case .storeHalf: return "store_half"
        case .attention: return "attention"
        case .siluMul: return "silu_mul"
        case .geluMul: return "gelu_mul"
        case .addInplace: return "add_inplace"
        case .matmulMM: return "matmul_mm"
        }
    }
}

struct GPUBinding {
    let buffer: GPUBuf
    let offset: Int
    init(_ buffer: GPUBuf, _ offset: Int = 0) { self.buffer = buffer; self.offset = offset }
}

/// 16 UInt32 + 8 Float, exakt wie `KParams` im Shader.
struct KParams {
    var words = [UInt32](repeating: 0, count: 24)
    subscript(u i: Int) -> UInt32 {
        get { words[i] }
        set { words[i] = newValue }
    }
    subscript(f i: Int) -> Float {
        get { Float(bitPattern: words[16 + i]) }
        set { words[16 + i] = newValue.bitPattern }
    }
}

protocol GPUDevice: AnyObject {
    var deviceName: String { get }
    var maxBufferLength: Int { get }
    var recommendedWorkingSet: Int { get }
    /// Schneller Prefill-Kernel (Simdgruppen-Matrizen) verfügbar?
    var supportsMatrixKernel: Bool { get }
    func makeBuffer(length: Int) throws -> GPUBuf
    /// Bindet vorhandenen Speicher ohne Kopie ein (seitenausgerichtet). nil = nicht möglich.
    func wrap(pointer: UnsafeMutableRawPointer, length: Int) -> GPUBuf?
    func begin() throws
    func dispatch(_ k: GPUKernel, _ b: [GPUBinding], _ p: KParams, groups: (Int, Int, Int), threads: (Int, Int, Int))
    func commit() throws
}

enum GPUError: Error, LocalizedError {
    case noDevice
    case compile(String)
    case allocation(Int)
    case execution(String)

    var errorDescription: String? {
        switch self {
        case .noDevice: return "Keine Metal-GPU verfügbar."
        case .compile(let s): return "Metal-Shader konnten nicht kompiliert werden: \(s)"
        case .allocation(let n): return "GPU-Speicher (\(n / 1_048_576) MB) konnte nicht reserviert werden."
        case .execution(let s): return "GPU-Fehler: \(s)"
        }
    }
}

final class GPUBackend: InferenceBackend {
    let name: String
    let config: ModelConfig
    let weights: ModelWeights
    let contextLength: Int
    let microBatch = 32

    private let dev: GPUDevice
    private let gguf: GGUFFile
    /// Wird abgeschaltet, falls der Matrix-Kernel beim Selbsttest abweicht.
    private(set) var useMatrixKernel = false
    private(set) var matrixCheck = ""
    private var chunks: [(start: Int, length: Int, buf: GPUBuf)] = []
    private var ownedCopies: [GPUBuf] = []
    private let consts: GPUBuf
    private var constOffsets: [String: Int] = [:]
    private let dummy: GPUBuf

    private let bX, bH, bQ, bK, bV, bAtt, bO, bG, bU, bScores, bLogits, bRopeG, bRopeL: GPUBuf
    private let bKC, bVC: GPUBuf

    init(device: GPUDevice, gguf: GGUFFile, config: ModelConfig, weights: ModelWeights, contextLength: Int) throws {
        dev = device
        self.gguf = gguf
        self.config = config
        self.weights = weights
        self.contextLength = contextLength
        name = "GPU (\(device.deviceName))"
        let c = config
        let mb = microBatch
        func buf(_ bytes: Int) throws -> GPUBuf { try device.makeBuffer(length: max(bytes, 16)) }
        bX = try buf(mb * c.nEmbd * 4)
        bH = try buf(mb * c.nEmbd * 4)
        bQ = try buf(mb * c.qDim * 4)
        bK = try buf(mb * c.kvDim * 4)
        bV = try buf(mb * c.vDim * 4)
        bAtt = try buf(mb * c.nHead * c.headDimV * 4)
        bO = try buf(mb * c.nEmbd * 4)
        bG = try buf(mb * c.nFF * 4)
        bU = try buf(mb * c.nFF * 4)
        bScores = try buf(mb * c.nHead * contextLength * 4)
        bLogits = try buf(weights.output.nOut * 4)
        bRopeG = try buf(mb * c.ropeDim * 4)
        bRopeL = try buf(mb * c.ropeDim * 4)
        bKC = try buf(c.nLayer * contextLength * c.kvDim * 2)
        bVC = try buf(c.nLayer * contextLength * c.vDim * 2)
        dummy = try buf(64)

        // Float-Vektoren (Normen, Biases) in einen Puffer packen
        var vectors: [(String, [Float])] = [("output_norm", weights.outputNorm)]
        for (i, l) in weights.layers.enumerated() {
            vectors.append(("\(i).attn_norm", l.attnNorm))
            vectors.append(("\(i).ffn_norm", l.ffnNorm))
            if let v = l.bq { vectors.append(("\(i).bq", v)) }
            if let v = l.bk { vectors.append(("\(i).bk", v)) }
            if let v = l.bv { vectors.append(("\(i).bv", v)) }
            if let v = l.bo { vectors.append(("\(i).bo", v)) }
            if let v = l.qNorm { vectors.append(("\(i).q_norm", v)) }
            if let v = l.kNorm { vectors.append(("\(i).k_norm", v)) }
            if let v = l.attnPostNorm { vectors.append(("\(i).attn_post", v)) }
            if let v = l.ffnPostNorm { vectors.append(("\(i).ffn_post", v)) }
        }
        var total = 0
        var offs: [String: Int] = [:]
        for (k, v) in vectors {
            offs[k] = total
            total += (v.count * 4 + 15) / 16 * 16
        }
        consts = try device.makeBuffer(length: max(total, 16))
        for (k, v) in vectors {
            let o = offs[k]!
            v.withUnsafeBytes { src in (consts.contents + o).copyMemory(from: src.baseAddress!, byteCount: src.count) }
        }
        constOffsets = offs

        try mapWeights()
        if device.supportsMatrixKernel { try verifyMatrixKernel() }
    }

    /// Vergleicht den schnellen Matrix-Kernel einmalig mit dem einfachen Kernel.
    private func verifyMatrixKernel() throws {
        let w = weights.layers[0].wq
        let nTok = 12
        let rows = min(w.nOut, 64)
        let probe = w.rows(0, rows)
        let x = try dev.makeBuffer(length: nTok * w.nIn * 4)
        let xp = x.contents.assumingMemoryBound(to: Float.self)
        var seed: UInt64 = 0x9E37_79B9
        for i in 0..<(nTok * w.nIn) {
            seed = seed &* 6364136223846793005 &+ 1442695040888963407
            xp[i] = Float(Int64(seed >> 40) - (1 << 23)) / Float(1 << 23)
        }
        let y1 = try dev.makeBuffer(length: nTok * rows * 4)
        let y2 = try dev.makeBuffer(length: nTok * rows * 4)
        var p = KParams()
        p[u: 0] = UInt32(probe.nIn); p[u: 1] = UInt32(rows); p[u: 2] = UInt32(nTok); p[u: 3] = probe.type.kernelID
        p[u: 4] = UInt32(probe.rowBytes); p[u: 5] = UInt32(rows); p[u: 6] = 0; p[u: 7] = UInt32(probe.nIn)
        try dev.begin()
        dev.dispatch(.matmul, pad([bind(probe), GPUBinding(x), GPUBinding(y1), GPUBinding(dummy)]), p, groups: ((rows + 3) / 4, (nTok + 7) / 8, 1), threads: (128, 1, 1))
        dev.dispatch(.matmulMM, pad([bind(probe), GPUBinding(x), GPUBinding(y2), GPUBinding(dummy)]), p, groups: ((rows + 31) / 32, (nTok + 31) / 32, 1), threads: (128, 1, 1))
        try dev.commit()
        let a = y1.contents.assumingMemoryBound(to: Float.self)
        let b = y2.contents.assumingMemoryBound(to: Float.self)
        var maxDiff: Float = 0
        var scale: Float = 1e-6
        for i in 0..<(nTok * rows) {
            maxDiff = max(maxDiff, abs(a[i] - b[i]))
            scale = max(scale, abs(a[i]))
        }
        let ok = maxDiff / scale < 1e-3 && !maxDiff.isNaN
        useMatrixKernel = ok
        matrixCheck = ok ? "Matrix-Kernel geprüft" : "Matrix-Kernel abweichend (\(maxDiff)) – deaktiviert"
    }

    // MARK: Gewichte einbinden

    private func mapWeights() throws {
        let page = 16384
        let fileSize = gguf.file.size
        let total = (fileSize + page - 1) / page * page
        let base = UnsafeMutableRawPointer(mutating: gguf.base)
        var maxTensor = 0
        for t in gguf.tensors.values where t.type != .unsupported { maxTensor = max(maxTensor, t.byteCount) }
        maxTensor = (maxTensor + page - 1) / page * page
        let maxLen = dev.maxBufferLength / page * page
        var ranges: [(Int, Int)] = []
        if total <= maxLen {
            ranges = [(0, total)]
        } else {
            let step = (maxLen - maxTensor) / page * page
            if step <= 0 { throw GPUError.allocation(maxTensor) }
            var start = 0
            while start < total {
                let len = min(maxLen, total - start)
                ranges.append((start, len))
                if start + len >= total { break }
                start += step
            }
        }
        for (start, len) in ranges {
            if let b = dev.wrap(pointer: base + start, length: len) {
                chunks.append((start, len, b))
            } else {
                // Fallback: kopieren
                let copyLen = min(len, fileSize - start)
                let b = try dev.makeBuffer(length: len)
                b.contents.copyMemory(from: gguf.base + start, byteCount: copyLen)
                chunks.append((start, len, b))
                ownedCopies.append(b)
            }
        }
    }

    private func bind(_ w: WeightRef) -> GPUBinding {
        for ch in chunks where w.fileOffset >= ch.start && w.fileOffset + w.byteCount <= ch.start + ch.length {
            return GPUBinding(ch.buf, w.fileOffset - ch.start)
        }
        return GPUBinding(chunks[0].buf, 0) // sollte nie passieren (geprüft beim Laden)
    }

    private func constBinding(_ key: String) -> GPUBinding? {
        guard let o = constOffsets[key] else { return nil }
        return GPUBinding(consts, o)
    }

    func truncateCache(to position: Int) {}

    // MARK: Kernel-Helfer

    private func pad(_ b: [GPUBinding]) -> [GPUBinding] {
        var out = b
        while out.count < 5 { out.append(GPUBinding(dummy)) }
        return out
    }

    private func matmul(_ w: WeightRef, x: GPUBinding, xStride: Int, y: GPUBinding, yStride: Int, nTok: Int, bias: GPUBinding? = nil) {
        var p = KParams()
        p[u: 0] = UInt32(w.nIn)
        p[u: 1] = UInt32(w.nOut)
        p[u: 2] = UInt32(nTok)
        p[u: 3] = w.type.kernelID
        p[u: 4] = UInt32(w.rowBytes)
        p[u: 5] = UInt32(yStride)
        p[u: 6] = bias == nil ? 0 : 1
        p[u: 7] = UInt32(xStride)
        if nTok >= 8 && useMatrixKernel && w.nIn % 32 == 0 {
            dev.dispatch(.matmulMM, pad([bind(w), x, y, bias ?? GPUBinding(dummy)]), p,
                         groups: ((w.nOut + 31) / 32, (nTok + 31) / 32, 1), threads: (128, 1, 1))
        } else {
            dev.dispatch(.matmul, pad([bind(w), x, y, bias ?? GPUBinding(dummy)]), p,
                         groups: ((w.nOut + 3) / 4, (nTok + 7) / 8, 1), threads: (128, 1, 1))
        }
    }

    private func rmsNorm(_ x: GPUBinding, weight: GPUBinding, out: GPUBinding, n: Int, rows: Int) {
        var p = KParams()
        p[u: 0] = UInt32(n)
        p[f: 0] = config.eps
        dev.dispatch(.rmsNorm, pad([x, weight, out]), p, groups: (rows, 1, 1), threads: (256, 1, 1))
    }

    private func rope(_ data: GPUBinding, heads: Int, table: GPUBuf, nTok: Int) {
        var p = KParams()
        p[u: 0] = UInt32(heads)
        p[u: 1] = UInt32(config.headDim)
        p[u: 2] = UInt32(config.ropeDim)
        p[u: 3] = config.rope == .neox ? 1 : 0
        dev.dispatch(.rope, pad([data, GPUBinding(table)]), p, groups: (1, heads, nTok), threads: (config.ropeDim / 2, 1, 1))
    }

    private func elementwise(_ k: GPUKernel, _ a: GPUBinding, _ b: GPUBinding, n: Int) {
        var p = KParams()
        p[u: 0] = UInt32(n)
        dev.dispatch(k, pad([a, b]), p, groups: ((n + 255) / 256, 1, 1), threads: (256, 1, 1))
    }

    private func fillRopeTable(_ buf: GPUBuf, startPos: Int, nTok: Int, base: Float, freqScale: Float) {
        let half = config.ropeDim / 2
        let ptr = buf.contents.assumingMemoryBound(to: Float.self)
        for i in 0..<half {
            var invFreq = pow(Double(base), -2.0 * Double(i) / Double(config.ropeDim)) * Double(freqScale)
            if let ff = weights.ropeFreqs, i < ff.count, ff[i] != 0 { invFreq /= Double(ff[i]) }
            for t in 0..<nTok {
                let theta = Double(startPos + t) * invFreq
                ptr[(t * half + i) * 2] = Float(cos(theta))
                ptr[(t * half + i) * 2 + 1] = Float(sin(theta))
            }
        }
    }

    // MARK: Vorwärtsdurchlauf

    func forward(tokens: [Int32], startPos: Int, wantLogits: Bool) throws -> [Float] {
        if startPos + tokens.count > contextLength { throw GGUFError.invalid("Kontext voll.") }
        var done = 0
        var logits: [Float] = []
        while done < tokens.count {
            let n = min(microBatch, tokens.count - done)
            let last = done + n == tokens.count
            try run(Array(tokens[done..<(done + n)]), startPos: startPos + done, logits: wantLogits && last)
            done += n
        }
        if wantLogits {
            let cnt = weights.output.nOut
            let p = bLogits.contents.assumingMemoryBound(to: Float.self)
            logits = Array(UnsafeBufferPointer(start: p, count: cnt))
            let cap = config.finalSoftcap
            if cap > 0 { for i in 0..<cnt { logits[i] = tanh(logits[i] / cap) * cap } }
        }
        return logits
    }

    private func run(_ toks: [Int32], startPos: Int, logits: Bool) throws {
        let c = config
        let n = toks.count
        // Einbettungen auf der CPU (nur n Zeilen)
        let xp = bX.contents.assumingMemoryBound(to: Float.self)
        for (t, tok) in toks.enumerated() {
            let id = max(0, min(Int(tok), weights.tokenEmbd.nOut - 1))
            let row = weights.tokenEmbd.pointer + id * weights.tokenEmbd.rowBytes
            Dequant.row(weights.tokenEmbd.type, row, xp + t * c.nEmbd, c.nEmbd)
            if c.embedScale != 1 { for i in 0..<c.nEmbd { xp[t * c.nEmbd + i] *= c.embedScale } }
        }
        fillRopeTable(bRopeG, startPos: startPos, nTok: n, base: c.ropeBase, freqScale: c.ropeFreqScale)
        if c.swaLayers.contains(true) {
            fillRopeTable(bRopeL, startPos: startPos, nTok: n, base: c.ropeBaseSWA, freqScale: 1)
        }

        try dev.begin()
        let X = GPUBinding(bX), H = GPUBinding(bH), Q = GPUBinding(bQ), K = GPUBinding(bK), V = GPUBinding(bV)
        let ATT = GPUBinding(bAtt), O = GPUBinding(bO), G = GPUBinding(bG), U = GPUBinding(bU)
        for l in 0..<c.nLayer {
            let L = weights.layers[l]
            rmsNorm(X, weight: constBinding("\(l).attn_norm")!, out: H, n: c.nEmbd, rows: n)
            matmul(L.wq, x: H, xStride: c.nEmbd, y: Q, yStride: c.qDim, nTok: n, bias: constBinding("\(l).bq"))
            matmul(L.wk, x: H, xStride: c.nEmbd, y: K, yStride: c.kvDim, nTok: n, bias: constBinding("\(l).bk"))
            matmul(L.wv, x: H, xStride: c.nEmbd, y: V, yStride: c.vDim, nTok: n, bias: constBinding("\(l).bv"))
            if let qn = constBinding("\(l).q_norm"), let kn = constBinding("\(l).k_norm") {
                rmsNorm(Q, weight: qn, out: Q, n: c.headDim, rows: n * c.nHead)
                rmsNorm(K, weight: kn, out: K, n: c.headDim, rows: n * c.nHeadKV)
            }
            if !c.noRopeLayers[l] {
                let tab = c.swaLayers[l] ? bRopeL : bRopeG
                rope(Q, heads: c.nHead, table: tab, nTok: n)
                rope(K, heads: c.nHeadKV, table: tab, nTok: n)
            }
            let kcOff = (l * contextLength + startPos) * c.kvDim * 2
            let vcOff = (l * contextLength + startPos) * c.vDim * 2
            elementwise(.storeHalf, K, GPUBinding(bKC, kcOff), n: n * c.kvDim)
            elementwise(.storeHalf, V, GPUBinding(bVC, vcOff), n: n * c.vDim)
            var p = KParams()
            p[u: 0] = UInt32(c.nHead)
            p[u: 1] = UInt32(c.nHeadKV)
            p[u: 2] = UInt32(c.headDim)
            p[u: 3] = UInt32(c.headDimV)
            p[u: 4] = UInt32(startPos)
            p[u: 5] = UInt32(n)
            p[u: 6] = UInt32(c.swaLayers[l] ? c.slidingWindow : 0)
            p[u: 7] = UInt32(contextLength)
            p[f: 0] = c.attnScale
            p[f: 1] = c.attnSoftcap
            dev.dispatch(.attention, pad([Q, GPUBinding(bKC, l * contextLength * c.kvDim * 2), GPUBinding(bVC, l * contextLength * c.vDim * 2), ATT, GPUBinding(bScores)]), p,
                         groups: (c.nHead, n, 1), threads: (256, 1, 1))
            matmul(L.wo, x: ATT, xStride: c.nHead * c.headDimV, y: O, yStride: c.nEmbd, nTok: n, bias: constBinding("\(l).bo"))
            if let pn = constBinding("\(l).attn_post") { rmsNorm(O, weight: pn, out: O, n: c.nEmbd, rows: n) }
            elementwise(.addInplace, X, O, n: n * c.nEmbd)
            rmsNorm(X, weight: constBinding("\(l).ffn_norm")!, out: H, n: c.nEmbd, rows: n)
            matmul(L.wGate, x: H, xStride: c.nEmbd, y: G, yStride: c.nFF, nTok: n)
            matmul(L.wUp, x: H, xStride: c.nEmbd, y: U, yStride: c.nFF, nTok: n)
            elementwise(c.activation == .silu ? .siluMul : .geluMul, G, U, n: n * c.nFF)
            matmul(L.wDown, x: G, xStride: c.nFF, y: O, yStride: c.nEmbd, nTok: n)
            if let pn = constBinding("\(l).ffn_post") { rmsNorm(O, weight: pn, out: O, n: c.nEmbd, rows: n) }
            elementwise(.addInplace, X, O, n: n * c.nEmbd)
        }
        if logits {
            rmsNorm(GPUBinding(bX, (n - 1) * c.nEmbd * 4), weight: constBinding("output_norm")!, out: H, n: c.nEmbd, rows: 1)
            matmul(weights.output, x: H, xStride: c.nEmbd, y: GPUBinding(bLogits), yStride: weights.output.nOut, nTok: 1)
        }
        try dev.commit()
    }
}
