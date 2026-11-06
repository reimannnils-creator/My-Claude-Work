// ModelConfig.swift – Hyperparameter und Gewichts-Zuordnung für die unterstützten
// Architekturen (llama, qwen2, qwen3, gemma3, smollm3).

import Foundation

enum RopeStyle { case norm, neox }
enum Activation { case silu, geluTanh }

struct ModelConfig {
    var arch: String
    var nLayer: Int
    var nEmbd: Int
    var nHead: Int
    var nHeadKV: Int
    var headDim: Int
    var headDimV: Int
    var nFF: Int
    var nVocab: Int
    var contextTrain: Int
    var ropeBase: Float
    var ropeBaseSWA: Float
    var ropeFreqScale: Float
    var ropeDim: Int
    var rope: RopeStyle
    var eps: Float
    var activation: Activation
    var embedScale: Float
    var attnScale: Float
    var slidingWindow: Int
    var swaLayers: [Bool]
    var noRopeLayers: [Bool]
    var postNorms: Bool
    var finalSoftcap: Float
    var attnSoftcap: Float

    var qDim: Int { nHead * headDim }
    var kvDim: Int { nHeadKV * headDim }
    var vDim: Int { nHeadKV * headDimV }

    static let supportedArchitectures: Set<String> = ["llama", "qwen2", "qwen3", "gemma3", "smollm3"]

    init(gguf g: GGUFFile) throws {
        arch = g.architecture
        guard ModelConfig.supportedArchitectures.contains(arch) else { throw GGUFError.unsupportedArchitecture(arch) }
        func req(_ k: String) throws -> Int {
            guard let v = g.archInt(k) else { throw GGUFError.missingKey("\(g.architecture).\(k)") }
            return v
        }
        nLayer = try req("block_count")
        nEmbd = try req("embedding_length")
        nHead = try req("attention.head_count")
        nHeadKV = g.archInt("attention.head_count_kv") ?? nHead
        headDim = g.archInt("attention.key_length") ?? (nEmbd / nHead)
        headDimV = g.archInt("attention.value_length") ?? headDim
        nFF = try req("feed_forward_length")
        let tok = try g.tensor("token_embd.weight")
        nVocab = tok.dims.count > 1 ? tok.dims[1] : (g.archInt("vocab_size") ?? 0)
        contextTrain = g.archInt("context_length") ?? 4096
        ropeBase = Float(g.archDouble("rope.freq_base") ?? 10000)
        ropeBaseSWA = Float(g.archDouble("rope.freq_base_swa") ?? 10000)
        let scaleType = g.string("\(arch).rope.scaling.type") ?? "linear"
        let factor = Float(g.archDouble("rope.scaling.factor") ?? g.archDouble("rope.scale_linear") ?? 0)
        ropeFreqScale = (scaleType == "linear" && factor > 0) ? 1 / factor : 1
        ropeDim = g.archInt("rope.dimension_count") ?? headDim
        eps = Float(g.archDouble("attention.layer_norm_rms_epsilon") ?? 1e-6)
        rope = ["qwen2", "qwen3", "gemma3"].contains(arch) ? .neox : .norm
        activation = arch == "gemma3" ? .geluTanh : .silu
        embedScale = arch == "gemma3" ? Float(nEmbd).squareRoot() : 1
        attnScale = 1 / Float(headDim).squareRoot()
        finalSoftcap = Float(g.archDouble("final_logit_softcapping") ?? 0)
        attnSoftcap = Float(g.archDouble("attn_logit_softcapping") ?? 0)
        postNorms = arch == "gemma3"
        slidingWindow = 0
        swaLayers = Array(repeating: false, count: nLayer)
        noRopeLayers = Array(repeating: false, count: nLayer)
        if arch == "gemma3", let w = g.archInt("attention.sliding_window"), w > 0 {
            slidingWindow = w
            if let pat = g.archValue("attention.sliding_window_pattern")?.boolArray, pat.count >= nLayer {
                swaLayers = Array(pat.prefix(nLayer))
            } else {
                let n = g.archInt("attention.sliding_window_pattern") ?? 6
                for i in 0..<nLayer { swaLayers[i] = n == 0 || (i % n < n - 1) }
            }
        }
        if arch == "smollm3" {
            // SmolLM3: jede vierte Schicht ohne RoPE (NoPE)
            for i in 0..<nLayer { noRopeLayers[i] = (i + 1) % 4 == 0 }
        }
        if nHead <= 0 || nHeadKV <= 0 || nHead % nHeadKV != 0 { throw GGUFError.invalid("Ungültige Kopfanzahl.") }
        if headDim > 512 { throw GGUFError.invalid("Kopf-Dimension \(headDim) zu groß.") }
    }
}

/// Verweis auf eine Gewichtsmatrix im eingeblendeten Modell.
struct WeightRef {
    let pointer: UnsafeRawPointer
    let fileOffset: Int
    let type: GGMLType
    let nIn: Int      // Zeilenlänge (Eingangsdimension)
    let nOut: Int     // Zeilenanzahl (Ausgangsdimension)
    var rowBytes: Int { type.rowBytes(nIn) }
    var byteCount: Int { rowBytes * nOut }

    func rows(_ start: Int, _ count: Int) -> WeightRef {
        WeightRef(pointer: pointer + start * rowBytes, fileOffset: fileOffset + start * rowBytes, type: type, nIn: nIn, nOut: count)
    }
}

/// Float-Vektor-Gewichte (Normen, Biases) – immer als Float kopiert.
struct LayerWeights {
    var attnNorm: [Float]
    var wq: WeightRef
    var wk: WeightRef
    var wv: WeightRef
    var wo: WeightRef
    var bq: [Float]?
    var bk: [Float]?
    var bv: [Float]?
    var bo: [Float]?
    var qNorm: [Float]?
    var kNorm: [Float]?
    var attnPostNorm: [Float]?
    var ffnNorm: [Float]
    var ffnPostNorm: [Float]?
    var wGate: WeightRef
    var wUp: WeightRef
    var wDown: WeightRef
}

struct ModelWeights {
    var tokenEmbd: WeightRef
    var outputNorm: [Float]
    var output: WeightRef
    var ropeFreqs: [Float]?
    var layers: [LayerWeights]

    init(gguf g: GGUFFile, config c: ModelConfig) throws {
        func mat(_ name: String) throws -> WeightRef {
            let t = try g.tensor(name)
            return WeightRef(pointer: g.pointer(t), fileOffset: t.offset, type: t.type, nIn: t.rowLength, nOut: t.rowCount)
        }
        func vec(_ name: String) throws -> [Float] {
            let t = try g.tensor(name)
            var out = [Float](repeating: 0, count: t.elementCount)
            out.withUnsafeMutableBufferPointer { Dequant.row(t.type, g.pointer(t), $0.baseAddress!, t.elementCount) }
            return out
        }
        func optVec(_ name: String) throws -> [Float]? {
            guard g.tensors[name] != nil else { return nil }
            return try vec(name)
        }
        tokenEmbd = try mat("token_embd.weight")
        outputNorm = try vec("output_norm.weight")
        output = g.tensors["output.weight"] != nil ? try mat("output.weight") : tokenEmbd
        ropeFreqs = try optVec("rope_freqs.weight")
        var ls: [LayerWeights] = []
        for i in 0..<c.nLayer {
            let p = "blk.\(i)."
            var wq: WeightRef, wk: WeightRef, wv: WeightRef
            var bq: [Float]? = nil, bk: [Float]? = nil, bv: [Float]? = nil
            if g.tensors[p + "attn_qkv.weight"] != nil {
                let qkv = try mat(p + "attn_qkv.weight")
                wq = qkv.rows(0, c.qDim)
                wk = qkv.rows(c.qDim, c.kvDim)
                wv = qkv.rows(c.qDim + c.kvDim, c.vDim)
                if let b = try optVec(p + "attn_qkv.bias") {
                    bq = Array(b[0..<c.qDim]); bk = Array(b[c.qDim..<(c.qDim + c.kvDim)]); bv = Array(b[(c.qDim + c.kvDim)...])
                }
            } else {
                wq = try mat(p + "attn_q.weight")
                wk = try mat(p + "attn_k.weight")
                wv = try mat(p + "attn_v.weight")
                bq = try optVec(p + "attn_q.bias")
                bk = try optVec(p + "attn_k.bias")
                bv = try optVec(p + "attn_v.bias")
            }
            let attnNorm = try vec(p + "attn_norm.weight")
            let ffnNorm = try vec(p + "ffn_norm.weight")
            let ffnPost = try optVec(p + "post_ffw_norm.weight") ?? optVec(p + "ffn_post_norm.weight")
            let attnPost = try optVec(p + "post_attention_norm.weight") ?? optVec(p + "attn_post_norm.weight")
            let layer = LayerWeights(
                attnNorm: attnNorm,
                wq: wq, wk: wk, wv: wv,
                wo: try mat(p + "attn_output.weight"),
                bq: bq, bk: bk, bv: bv,
                bo: try optVec(p + "attn_output.bias"),
                qNorm: try optVec(p + "attn_q_norm.weight"),
                kNorm: try optVec(p + "attn_k_norm.weight"),
                attnPostNorm: attnPost,
                ffnNorm: ffnNorm,
                ffnPostNorm: ffnPost,
                wGate: try mat(p + "ffn_gate.weight"),
                wUp: try mat(p + "ffn_up.weight"),
                wDown: try mat(p + "ffn_down.weight"))
            // Plausibilitätsprüfung der Dimensionen
            if layer.wq.nIn != c.nEmbd || layer.wq.nOut != c.qDim || layer.wk.nOut != c.kvDim || layer.wv.nOut != c.vDim {
                throw GGUFError.invalid("Unerwartete Attention-Dimensionen in Schicht \(i).")
            }
            if layer.wGate.nOut != c.nFF || layer.wDown.nIn != c.nFF {
                throw GGUFError.invalid("Unerwartete FFN-Dimensionen in Schicht \(i).")
            }
            ls.append(layer)
        }
        layers = ls
    }

    /// Alle Matrix-Typen (für die Prüfung, ob der GPU-Pfad sie kann).
    var matrixTypes: Set<GGMLType> {
        var s: Set<GGMLType> = [tokenEmbd.type, output.type]
        for l in layers { for w in [l.wq, l.wk, l.wv, l.wo, l.wGate, l.wUp, l.wDown] { s.insert(w.type) } }
        return s
    }
}
