// Prüft die Metal-Engine auf echter Apple-GPU: gleiche Logits wie die CPU-Referenz + Geschwindigkeit.
import Foundation
import Metal

func cmp(_ a: [Float], _ b: [Float]) -> (Float, Float, Bool) {
    var maxd: Float = 0, dot: Float = 0, na: Float = 0, nb: Float = 0
    var ia = 0, ib = 0
    for i in 0..<min(a.count, b.count) {
        maxd = max(maxd, abs(a[i] - b[i])); dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]
        if a[i] > a[ia] { ia = i }
        if b[i] > b[ib] { ib = i }
    }
    return (maxd, dot / (na.squareRoot() * nb.squareRoot()), ia == ib)
}

let args = CommandLine.arguments
let path = args[1]
let mode = args.count > 2 ? args[2] : "check"
var failures = 0
do {
    let g = try GGUFFile(path: path)
    let c = try ModelConfig(gguf: g)
    let w = try ModelWeights(gguf: g, config: c)
    let dev = try MetalDevice()
    print("GPU: \(dev.deviceName), Shader-Kompilierung \(String(format: "%.2f", dev.compileSeconds)) s, maxBuffer \(dev.maxBufferLength / 1_048_576) MB, Matrix-Kernel: \(dev.supportsMatrixKernel ? "ja" : "nein (\(dev.matrixNote ?? "-"))")")
    let ctx = 1024
    let gpu = try GPUBackend(device: dev, gguf: g, config: c, weights: w, contextLength: ctx)
    let ids: [Int32] = (0..<41).map { Int32(($0 * 37 + 11) % max(c.nVocab - 1, 1)) }
    if mode == "check" || mode == "both" {
        let cpu = CPUBackend(config: c, weights: w, contextLength: ctx)
        var la = try cpu.forward(tokens: ids, startPos: 0, wantLogits: true)
        var lb = try gpu.forward(tokens: ids, startPos: 0, wantLogits: true)
        var r = cmp(la, lb)
        print("prefill \(ids.count): maxdiff \(r.0) cos \(r.1) argmax-gleich \(r.2)")
        if r.1 < 0.999 { failures += 1 }
        var pos = ids.count
        for step in 0..<4 {
            let tok = Int32((step * 7 + 3) % c.nVocab)
            la = try cpu.forward(tokens: [tok], startPos: pos, wantLogits: true)
            lb = try gpu.forward(tokens: [tok], startPos: pos, wantLogits: true)
            r = cmp(la, lb)
            print("decode @\(pos): maxdiff \(r.0) cos \(r.1) argmax-gleich \(r.2)")
            if r.1 < 0.999 { failures += 1 }
            pos += 1
        }
    }
    if mode == "speed" || mode == "both" {
        let prompt: [Int32] = (0..<256).map { Int32(($0 * 13 + 5) % max(c.nVocab - 1, 1)) }
        let t0 = Date()
        _ = try gpu.forward(tokens: prompt, startPos: 0, wantLogits: true)
        let pre = Date().timeIntervalSince(t0)
        var pos = prompt.count
        let t1 = Date()
        for i in 0..<48 {
            _ = try gpu.forward(tokens: [Int32(i + 100)], startPos: pos, wantLogits: true)
            pos += 1
        }
        let dec = Date().timeIntervalSince(t1)
        print(String(format: "Prefill: %.1f Token/s · Erzeugen: %.1f Token/s", Double(prompt.count) / pre, 48 / dec))
    }
} catch {
    print("FEHLER: \(error)")
    failures += 1
}
print(failures == 0 ? "METAL OK" : "METAL FEHLER: \(failures)")
exit(failures == 0 ? 0 : 1)
