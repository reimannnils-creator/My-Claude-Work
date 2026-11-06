// CPUBackend.swift – vollständiger Vorwärtsdurchlauf auf der CPU.
// Dient als Referenz (Tests) und als Ausweichpfad, falls Metal nicht verfügbar ist.

import Foundation

protocol InferenceBackend: AnyObject {
    var name: String { get }
    var contextLength: Int { get }
    /// Verarbeitet `tokens` ab Position `startPos` und liefert die Logits des letzten Tokens.
    func forward(tokens: [Int32], startPos: Int, wantLogits: Bool) throws -> [Float]
    /// Verwirft den Cache ab `position` (für Präfix-Wiederverwendung reicht das Kürzen).
    func truncateCache(to position: Int)
}

@inline(__always) func rmsNorm(_ x: UnsafeMutablePointer<Float>, _ w: UnsafePointer<Float>, _ n: Int, _ eps: Float, out: UnsafeMutablePointer<Float>) {
    var ss: Float = 0
    for i in 0..<n { ss += x[i] * x[i] }
    let scale = 1 / (ss / Float(n) + eps).squareRoot()
    for i in 0..<n { out[i] = x[i] * scale * w[i] }
}

@inline(__always) func geluTanh(_ x: Float) -> Float {
    0.5 * x * (1 + tanh(0.7978845608 * (x + 0.044715 * x * x * x)))
}

final class CPUBackend: InferenceBackend {
    let name = "CPU"
    let config: ModelConfig
    let weights: ModelWeights
    let contextLength: Int
    private var kCache: [[Float]]
    private var vCache: [[Float]]
    private let threads: Int

    init(config: ModelConfig, weights: ModelWeights, contextLength: Int) {
        self.config = config
        self.weights = weights
        self.contextLength = contextLength
        kCache = (0..<config.nLayer).map { _ in [Float](repeating: 0, count: contextLength * config.kvDim) }
        vCache = (0..<config.nLayer).map { _ in [Float](repeating: 0, count: contextLength * config.vDim) }
        threads = max(1, ProcessInfo.processInfo.activeProcessorCount)
    }

    func truncateCache(to position: Int) {}

    /// y = W·x (+ b), parallel über Zeilenblöcke.
    func matvec(_ w: WeightRef, _ x: UnsafePointer<Float>, _ y: UnsafeMutablePointer<Float>, bias: [Float]? = nil) {
        let nOut = w.nOut
        let chunks = min(threads * 4, max(1, nOut / 64))
        let per = (nOut + chunks - 1) / chunks
        let bs = max(w.type.blockSize, 1)
        DispatchQueue.concurrentPerform(iterations: chunks) { c in
            let start = c * per
            let end = min(nOut, start + per)
            if start >= end { return }
            let scratch = UnsafeMutablePointer<Float>.allocate(capacity: max(bs, 256))
            defer { scratch.deallocate() }
            for r in start..<end {
                y[r] = Dequant.dot(w.type, w.pointer + r * w.rowBytes, x, w.nIn, scratch: scratch)
            }
        }
        if let bias {
            for r in 0..<nOut { y[r] += bias[r] }
        }
    }

    private func applyRope(_ v: UnsafeMutablePointer<Float>, heads: Int, pos: Int, base: Float, freqScale: Float) {
        let c = config
        let nRot = c.ropeDim
        let half = nRot / 2
        for i in 0..<half {
            var theta = Float(pos) * pow(base, -2 * Float(i) / Float(nRot)) * freqScale
            if let ff = weights.ropeFreqs, i < ff.count { theta /= ff[i] }
            let cs = cos(theta), sn = sin(theta)
            for h in 0..<heads {
                let p = v + h * c.headDim
                let i0 = c.rope == .neox ? i : 2 * i
                let i1 = c.rope == .neox ? i + half : 2 * i + 1
                let x0 = p[i0], x1 = p[i1]
                p[i0] = x0 * cs - x1 * sn
                p[i1] = x0 * sn + x1 * cs
            }
        }
    }

    func forward(tokens: [Int32], startPos: Int, wantLogits: Bool) throws -> [Float] {
        let c = config
        if startPos + tokens.count > contextLength { throw GGUFError.invalid("Kontext voll.") }
        var x = [Float](repeating: 0, count: c.nEmbd)
        var h = [Float](repeating: 0, count: c.nEmbd)
        var q = [Float](repeating: 0, count: c.qDim)
        var k = [Float](repeating: 0, count: c.kvDim)
        var v = [Float](repeating: 0, count: c.vDim)
        var att = [Float](repeating: 0, count: c.nHead * c.headDimV)
        var o = [Float](repeating: 0, count: c.nEmbd)
        var g = [Float](repeating: 0, count: c.nFF)
        var u = [Float](repeating: 0, count: c.nFF)
        var scores = [Float](repeating: 0, count: contextLength)
        var logits: [Float] = []
        let group = c.nHead / c.nHeadKV

        for (ti, tok) in tokens.enumerated() {
            let pos = startPos + ti
            x.withUnsafeMutableBufferPointer { xb in
                let row = weights.tokenEmbd.pointer + Int(tok) * weights.tokenEmbd.rowBytes
                Dequant.row(weights.tokenEmbd.type, row, xb.baseAddress!, c.nEmbd)
                if c.embedScale != 1 { for i in 0..<c.nEmbd { xb[i] *= c.embedScale } }
            }
            for l in 0..<c.nLayer {
                let L = weights.layers[l]
                x.withUnsafeMutableBufferPointer { xb in
                    h.withUnsafeMutableBufferPointer { hb in
                        L.attnNorm.withUnsafeBufferPointer { wb in
                            rmsNorm(xb.baseAddress!, wb.baseAddress!, c.nEmbd, c.eps, out: hb.baseAddress!)
                        }
                    }
                }
                h.withUnsafeBufferPointer { hb in
                    q.withUnsafeMutableBufferPointer { matvec(L.wq, hb.baseAddress!, $0.baseAddress!, bias: L.bq) }
                    k.withUnsafeMutableBufferPointer { matvec(L.wk, hb.baseAddress!, $0.baseAddress!, bias: L.bk) }
                    v.withUnsafeMutableBufferPointer { matvec(L.wv, hb.baseAddress!, $0.baseAddress!, bias: L.bv) }
                }
                if let qn = L.qNorm, let kn = L.kNorm {
                    q.withUnsafeMutableBufferPointer { qb in
                        qn.withUnsafeBufferPointer { wb in
                            for hh in 0..<c.nHead { let p = qb.baseAddress! + hh * c.headDim; rmsNorm(p, wb.baseAddress!, c.headDim, c.eps, out: p) }
                        }
                    }
                    k.withUnsafeMutableBufferPointer { kb in
                        kn.withUnsafeBufferPointer { wb in
                            for hh in 0..<c.nHeadKV { let p = kb.baseAddress! + hh * c.headDim; rmsNorm(p, wb.baseAddress!, c.headDim, c.eps, out: p) }
                        }
                    }
                }
                if !c.noRopeLayers[l] {
                    let base = c.swaLayers[l] ? c.ropeBaseSWA : c.ropeBase
                    let fs: Float = c.swaLayers[l] ? 1 : c.ropeFreqScale
                    q.withUnsafeMutableBufferPointer { applyRope($0.baseAddress!, heads: c.nHead, pos: pos, base: base, freqScale: fs) }
                    k.withUnsafeMutableBufferPointer { applyRope($0.baseAddress!, heads: c.nHeadKV, pos: pos, base: base, freqScale: fs) }
                }
                // KV-Cache schreiben
                for i in 0..<c.kvDim { kCache[l][pos * c.kvDim + i] = k[i] }
                for i in 0..<c.vDim { vCache[l][pos * c.vDim + i] = v[i] }
                // Attention
                let window = c.swaLayers[l] ? c.slidingWindow : 0
                let first = window > 0 ? max(0, pos - window + 1) : 0
                for hh in 0..<c.nHead {
                    let kvh = hh / group
                    var maxS = -Float.infinity
                    for j in first...pos {
                        var s: Float = 0
                        let kb = j * c.kvDim + kvh * c.headDim
                        for d in 0..<c.headDim { s += q[hh * c.headDim + d] * kCache[l][kb + d] }
                        s *= c.attnScale
                        if c.attnSoftcap > 0 { s = tanh(s / c.attnSoftcap) * c.attnSoftcap }
                        scores[j] = s
                        if s > maxS { maxS = s }
                    }
                    var sum: Float = 0
                    for j in first...pos { let e = exp(scores[j] - maxS); scores[j] = e; sum += e }
                    for d in 0..<c.headDimV {
                        var acc: Float = 0
                        for j in first...pos { acc += scores[j] * vCache[l][j * c.vDim + kvh * c.headDimV + d] }
                        att[hh * c.headDimV + d] = acc / sum
                    }
                }
                att.withUnsafeBufferPointer { ab in
                    o.withUnsafeMutableBufferPointer { matvec(L.wo, ab.baseAddress!, $0.baseAddress!, bias: L.bo) }
                }
                if let pn = L.attnPostNorm {
                    o.withUnsafeMutableBufferPointer { ob in pn.withUnsafeBufferPointer { rmsNorm(ob.baseAddress!, $0.baseAddress!, c.nEmbd, c.eps, out: ob.baseAddress!) } }
                }
                for i in 0..<c.nEmbd { x[i] += o[i] }
                // FFN
                x.withUnsafeMutableBufferPointer { xb in
                    h.withUnsafeMutableBufferPointer { hb in
                        L.ffnNorm.withUnsafeBufferPointer { rmsNorm(xb.baseAddress!, $0.baseAddress!, c.nEmbd, c.eps, out: hb.baseAddress!) }
                    }
                }
                h.withUnsafeBufferPointer { hb in
                    g.withUnsafeMutableBufferPointer { matvec(L.wGate, hb.baseAddress!, $0.baseAddress!) }
                    u.withUnsafeMutableBufferPointer { matvec(L.wUp, hb.baseAddress!, $0.baseAddress!) }
                }
                switch c.activation {
                case .silu:
                    for i in 0..<c.nFF { let gg = g[i]; g[i] = gg / (1 + exp(-gg)) * u[i] }
                case .geluTanh:
                    for i in 0..<c.nFF { g[i] = geluTanh(g[i]) * u[i] }
                }
                g.withUnsafeBufferPointer { gb in
                    o.withUnsafeMutableBufferPointer { matvec(L.wDown, gb.baseAddress!, $0.baseAddress!) }
                }
                if let pn = L.ffnPostNorm {
                    o.withUnsafeMutableBufferPointer { ob in pn.withUnsafeBufferPointer { rmsNorm(ob.baseAddress!, $0.baseAddress!, c.nEmbd, c.eps, out: ob.baseAddress!) } }
                }
                for i in 0..<c.nEmbd { x[i] += o[i] }
            }
            if wantLogits && ti == tokens.count - 1 {
                x.withUnsafeMutableBufferPointer { xb in
                    h.withUnsafeMutableBufferPointer { hb in
                        weights.outputNorm.withUnsafeBufferPointer { rmsNorm(xb.baseAddress!, $0.baseAddress!, c.nEmbd, c.eps, out: hb.baseAddress!) }
                    }
                }
                logits = [Float](repeating: 0, count: weights.output.nOut)
                h.withUnsafeBufferPointer { hb in
                    logits.withUnsafeMutableBufferPointer { matvec(weights.output, hb.baseAddress!, $0.baseAddress!) }
                }
                if c.finalSoftcap > 0 {
                    for i in 0..<logits.count { logits[i] = tanh(logits[i] / c.finalSoftcap) * c.finalSoftcap }
                }
            }
        }
        return logits
    }
}
