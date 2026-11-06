import Emu
import Foundation

func fail(_ s: String) -> Never { FileHandle.standardError.write((s + "\n").data(using: .utf8)!); exit(1) }

let args = CommandLine.arguments
if args.count >= 2 && args[1] == "unit" {
    var bad = 0
    func check(_ cond: Bool, _ msg: String) { if !cond { bad += 1; print("FAIL: \(msg)") } }
    let cases: [(String, Double)] = [("1+2*3", 7), ("(1+2)*3", 9), ("-2^2", -4), ("2^-1", 0.5), ("2^3^2", 512), ("sqrt(16)+abs(-3)", 7),
        ("3,5*2", 7), ("max(1, 5, 3)", 5), ("10 % 3", 1), ("5!", 120), ("2pi", 2 * Double.pi), ("2(3+4)", 14), ("1e3+1", 1001),
        ("log(100)", 2), ("ln(e)", 1), ("round(3.14159, 2)", 3.14), ("12 × 3 ÷ 4", 9), ("1.5e-2*100", 1.5)]
    for (e, v) in cases {
        do { let r = try Calculator.evaluate(e); check(abs(r - v) < 1e-9, "\(e) = \(r), erwartet \(v)") } catch { check(false, "\(e): \(error)") }
    }
    for e in ["1/0", "sqrt(-1)", "foo(2)", "(1+2", "2+", "", "3!!!!!!!!"] {
        do { let r = try Calculator.evaluate(e); check(e == "3!!!!!!!!" && r > 0, "\(e) sollte Fehler werfen, ergab \(r)") } catch {}
    }
    check(Calculator.format(3.0) == "3" && Calculator.format(0.1 + 0.2) == "0.3", "format")
    // Tag-Parser: in kleinen Stücken füttern
    let stream = "<think>Ich überlege.</think>\n\nHallo! <tool_call>\n{\"name\": \"generate_image\", \"arguments\": {\"prompt\": \"Katze\"}}\n</tool_call> Fertig <thi"
    var p = TagStreamParser()
    var outs: [TagStreamParser.Output] = []
    var idx = stream.startIndex
    while idx < stream.endIndex {
        let end = stream.index(idx, offsetBy: 3, limitedBy: stream.endIndex) ?? stream.endIndex
        outs += p.feed(String(stream[idx..<end]))
        idx = end
    }
    outs += p.finish()
    var text = "", reason = "", calls: [String] = []
    for o in outs {
        switch o {
        case .text(let t): text += t
        case .reasoning(let r): reason += r
        case .toolCall(let n, let a): calls.append(n + " " + a)
        }
    }
    check(reason == "Ich überlege.", "reasoning: \(reason.debugDescription)")
    check(text == "Hallo!  Fertig <thi", "text: \(text.debugDescription)")
    check(calls == ["generate_image {\"prompt\":\"Katze\"}"], "calls: \(calls)")
    let j = JSONValue.parse("{\"a\":[1,2.5,\"x\",true,null],\"b\":{\"c\":\"ü\"}}")
    check(j?["a"]?[1]?.double == 2.5 && j?["b"]?["c"]?.string == "ü", "json parse")
    check(j?.jsonString == "{\"a\":[1,2.5,\"x\",true,null],\"b\":{\"c\":\"ü\"}}", "json roundtrip \(j?.jsonString ?? "")")
    // Markdown
    let md = """
    # Titel
    Ein **fetter** Absatz
    über zwei Zeilen.

    - Punkt eins
    - Punkt zwei
      - Unterpunkt
    - [x] erledigt

    1. Erstens
    2. Zweitens

    ```swift
    let x = 1
    ```

    | Name | Wert |
    |:-----|-----:|
    | a | 1 |
    | b \\| c | 2 |

    > Zitat
    > zweite Zeile

    ---
    $$E = mc^2$$
    Ende ```unvollständig
    ```python
    print("offen")
    """
    let blocks = Markdown.parse(md)
    let kinds = blocks.map { b -> String in
        switch b {
        case .heading: return "h"
        case .paragraph: return "p"
        case .code(_, _, let closed): return closed ? "c" : "c?"
        case .list(let o, _, let items): return (o ? "ol" : "ul") + "\(items.count)"
        case .quote: return "q"
        case .table(_, _, let rows): return "t\(rows.count)"
        case .rule: return "hr"
        case .math: return "m"
        }
    }
    check(kinds == ["h", "p", "ul3", "ol2", "c", "t2", "q", "hr", "m", "p", "c?"], "md kinds \(kinds)")
    if case .list(_, _, let items) = blocks[2] {
        check(items[1].children.count == 1 && items[2].checked == true, "nested/checkbox \(items)")
    }
    if case .table(let h, let al, let rows) = blocks[5] {
        check(h == ["Name", "Wert"] && al == [.leading, .trailing] && rows[1][0] == "b | c", "table \(h) \(al) \(rows)")
    }
    for (id, want) in [("claude-sonnet-4-5-20250929", "Claude Sonnet 4.5"), ("gpt-4o-mini", "GPT-4o Mini"), ("gemini-2.5-flash", "Gemini 2.5 Flash"),
                       ("claude-opus-5-5", "Claude Opus 5.5"), ("claude-3-7-sonnet-latest", "Claude 3.7 Sonnet Latest"), ("gpt-5.1", "GPT-5.1"),
                       ("meta-llama/llama-3.3-70b-instruct", "Llama 3.3 70b Instruct"), ("grok-4", "Grok 4"), ("o4-mini", "o4 Mini"), ("qwen3:8b", "Qwen3 8b")] {
        let got = ModelCatalog.prettyName(id)
        check(got == want, "prettyName(\(id)) = \(got), erwartet \(want)")
    }
    print(bad == 0 ? "UNIT OK" : "UNIT FAILURES: \(bad)")
    exit(bad == 0 ? 0 : 1)
}
guard args.count >= 3 else { fail("usage: EngineTest <cmd> <gguf> ...") }
let cmd = args[1]
let g: GGUFFile
do { g = try GGUFFile(path: args[2]) } catch { fail("load: \(error)") }

switch cmd {
case "info":
    do {
        let c = try ModelConfig(gguf: g)
        print("arch=\(c.arch) layers=\(c.nLayer) embd=\(c.nEmbd) heads=\(c.nHead)/\(c.nHeadKV) hd=\(c.headDim) ff=\(c.nFF) vocab=\(c.nVocab) ropeBase=\(c.ropeBase) ropeDim=\(c.ropeDim) eps=\(c.eps) rope=\(c.rope) quant=\(g.dominantQuantization)")
        var types: [String: Int] = [:]
        for t in g.tensors.values { types[t.type.name, default: 0] += 1 }
        print(types)
    } catch { fail("config: \(error)") }
case "dequant":
    let name = args[3]
    let rows = Int(args[4])!
    let out = args[5]
    guard let t = g.tensors[name] else { fail("no tensor") }
    let n = t.rowLength * min(rows, t.rowCount)
    var buf = [Float](repeating: 0, count: n)
    buf.withUnsafeMutableBufferPointer { Dequant.row(t.type, g.pointer(t), $0.baseAddress!, n) }
    let data = buf.withUnsafeBufferPointer { Data(buffer: $0) }
    try! data.write(to: URL(fileURLWithPath: out))
    print("ok \(t.type.name) \(n)")
case "tokenize":
    let tk = try! Tokenizer(gguf: g)
    let data = try! Data(contentsOf: URL(fileURLWithPath: args[3]))
    let texts = try! JSONSerialization.jsonObject(with: data) as! [String]
    var res: [[Int]] = []
    let t0 = Date()
    for s in texts { res.append(tk.encode(s).map { Int($0) }) }
    FileHandle.standardError.write("tokenize time \(Date().timeIntervalSince(t0))s\n".data(using: .utf8)!)
    // Dekodier-Rundreise prüfen
    var roundtrip: [Bool] = []
    for (s, ids) in zip(texts, res) { roundtrip.append(tk.decode(ids.map { Int32($0) }) == s) }
    let out = try! JSONSerialization.data(withJSONObject: ["ids": res, "roundtrip": roundtrip])
    FileHandle.standardOutput.write(out)
case "logits":
    let ids = args[3].split(separator: ",").map { Int32($0)! }
    let out = args[4]
    let nGen = args.count > 5 ? Int(args[5])! : 0
    do {
        let c = try ModelConfig(gguf: g)
        let w = try ModelWeights(gguf: g, config: c)
        let be = CPUBackend(config: c, weights: w, contextLength: 512)
        let t0 = Date()
        let logits = try be.forward(tokens: ids, startPos: 0, wantLogits: true)
        let dt = Date().timeIntervalSince(t0)
        let data = logits.withUnsafeBufferPointer { Data(buffer: $0) }
        try data.write(to: URL(fileURLWithPath: out))
        var gen: [Int32] = []
        var last = logits
        var pos = ids.count
        for _ in 0..<nGen {
            var best = 0
            for i in 1..<last.count where last[i] > last[best] { best = i }
            gen.append(Int32(best))
            last = try be.forward(tokens: [Int32(best)], startPos: pos, wantLogits: true)
            pos += 1
        }
        print("prefill \(ids.count) tok in \(String(format: "%.2f", dt))s; gen=\(gen.map { String($0) }.joined(separator: ","))")
        if nGen > 0 {
            let tk = try Tokenizer(gguf: g)
            print("text: " + tk.decode(gen))
        }
    } catch { fail("logits: \(error)") }
case "gpucheck":
    // CPU-Referenz gegen emulierte GPU: gleiche Logits für Prefill + Einzelschritte
    let ids = args[3].split(separator: ",").map { Int32($0)! }
    let maxBuf = args.count > 4 ? Int(args[4])! : (1 << 40)
    do {
        let c = try ModelConfig(gguf: g)
        let w = try ModelWeights(gguf: g, config: c)
        let cpu = CPUBackend(config: c, weights: w, contextLength: 128)
        let emu = EmuDevice(maxBufferLength: maxBuf)
        let gpu = try GPUBackend(device: emu, gguf: g, config: c, weights: w, contextLength: 128)
        func cmp(_ a: [Float], _ b: [Float]) -> (Float, Float) {
            var maxd: Float = 0, dot: Float = 0, na: Float = 0, nb: Float = 0
            for i in 0..<a.count { maxd = max(maxd, abs(a[i] - b[i])); dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
            return (maxd, dot / (na.squareRoot() * nb.squareRoot()))
        }
        var la = try cpu.forward(tokens: ids, startPos: 0, wantLogits: true)
        var lb = try gpu.forward(tokens: ids, startPos: 0, wantLogits: true)
        var scale: Float = 0
        for v in la { scale = max(scale, abs(v)) }
        var r = cmp(la, lb)
        print("prefill \(ids.count): maxdiff \(r.0) (scale \(scale)) cos \(r.1)")
        var pos = ids.count
        for step in 0..<3 {
            let tok = Int32((step * 7 + 3) % c.nVocab)
            la = try cpu.forward(tokens: [tok], startPos: pos, wantLogits: true)
            lb = try gpu.forward(tokens: [tok], startPos: pos, wantLogits: true)
            r = cmp(la, lb)
            print("decode @\(pos): maxdiff \(r.0) cos \(r.1)")
            pos += 1
        }
        print("dispatches \(emu.dispatches), emulated threads \(emu_thread_runs()), \(gpu.matrixCheck)")
    } catch { fail("gpucheck: \(error)") }
case "chat":
    // Kompletter Pfad über LocalLLM (CPU), zwei Runden mit Präfix-Cache
    let path = args[2]
    let useEmu = args.count > 3 && args[3] == "emu"
    let sema = DispatchSemaphore(value: 0)
    Task {
        do {
            let llm = LocalLLM.shared
            let info = try await llm.load(path: path, contextLength: 1024, preferGPU: false)
            print("loaded \(info.name) arch=\(info.architecture) family=\(info.family) quant=\(info.quantization) thinking=\(info.thinkingSupported) backend=\(info.backend)")
            var p = SamplingParams(); p.temperature = 0; p.maxTokens = 40
            let sys = "Du bist ein hilfreicher Assistent. Antworte kurz auf Deutsch."
            var turns = [ChatTurn(role: .user, content: "Nenne drei Farben.")]
            let collector = TextCollector()
            let st = try await llm.generate(system: sys, turns: turns, thinking: false, params: p) { collector.add($0) }
            print("A1: \(collector.text.debugDescription)\n   prompt=\(st.promptTokens) reused=\(st.reusedTokens) gen=\(st.generatedTokens) \(String(format: "%.1f", st.tokensPerSecond)) tok/s")
            turns.append(ChatTurn(role: .assistant, content: collector.text))
            turns.append(ChatTurn(role: .user, content: "Und welche davon ist die Farbe des Himmels?"))
            let c2 = TextCollector()
            let st2 = try await llm.generate(system: sys, turns: turns, thinking: false, params: p) { c2.add($0) }
            print("A2: \(c2.text.debugDescription)\n   prompt=\(st2.promptTokens) reused=\(st2.reusedTokens) gen=\(st2.generatedTokens)")
        } catch { print("chat error: \(error)") }
        sema.signal()
    }
    sema.wait()
default:
    fail("unknown cmd")
}

final class TextCollector: @unchecked Sendable {
    private let lock = NSLock()
    private var parts: [String] = []
    func add(_ s: String) { lock.lock(); parts.append(s); lock.unlock() }
    var text: String { lock.lock(); defer { lock.unlock() }; return parts.joined() }
}
