// Tokenizer.swift – Byte-Level-BPE (GPT-2/Llama-3/Qwen) und SentencePiece (Gemma)
// direkt aus den GGUF-Metadaten.

import Foundation

enum TokenType: Int {
    case undefined = 0, normal = 1, unknown = 2, control = 3, userDefined = 4, unused = 5, byte = 6
}

/// Ein Stück eines Prompts: normaler Text oder ein Spezial-Token (per Name).
enum PromptPiece: Equatable {
    case text(String)
    case special(String)
    case token(Int32)
}

final class Tokenizer {
    enum Kind { case bpe, spm }

    let kind: Kind
    let tokens: [String]
    let types: [TokenType]
    let scores: [Float]
    private(set) var tokenToID: [String: Int32] = [:]
    private var mergeRanks: [String: Int] = [:]
    private var preRegexes: [NSRegularExpression] = []
    private let ignoreMerges: Bool
    let addBOS: Bool
    let addSpacePrefix: Bool
    let bosID: Int32?
    let eosID: Int32?
    let eotID: Int32?
    let eomID: Int32?
    let padID: Int32?
    let preType: String
    private var byteToUnicode: [Character] = []
    private var unicodeToByte: [Character: UInt8] = [:]
    private var byteTokenIDs: [Int32] = []
    private var cache: [String: [Int32]] = [:]
    /// Benutzerdefinierte Token (z. B. Leerzeichenfolgen bei Gemma, <think> bei Qwen3),
    /// nach erstem Zeichen gruppiert und nach Länge absteigend sortiert.
    private var userTokens: [Character: [(String, Int32)]] = [:]
    private let cacheLock = NSLock()

    var vocabSize: Int { tokens.count }

    init(gguf: GGUFFile) throws {
        guard let toks = gguf.metadata["tokenizer.ggml.tokens"]?.stringArray else {
            throw GGUFError.missingKey("tokenizer.ggml.tokens")
        }
        tokens = toks
        let model = gguf.string("tokenizer.ggml.model") ?? "gpt2"
        switch model {
        case "gpt2", "gemma4": kind = .bpe
        case "llama": kind = .spm
        default: throw GGUFError.invalid("Tokenizer „\(model)“ wird nicht unterstützt.")
        }
        if let t = gguf.metadata["tokenizer.ggml.token_type"]?.intArray, t.count == toks.count {
            types = t.map { TokenType(rawValue: $0) ?? .normal }
        } else {
            types = Array(repeating: .normal, count: toks.count)
        }
        scores = gguf.metadata["tokenizer.ggml.scores"]?.floatArray ?? []
        preType = gguf.string("tokenizer.ggml.pre") ?? "default"
        func id(_ k: String) -> Int32? {
            guard let v = gguf.int(k), v >= 0, v < toks.count else { return nil }
            return Int32(v)
        }
        bosID = id("tokenizer.ggml.bos_token_id")
        eosID = id("tokenizer.ggml.eos_token_id")
        eotID = id("tokenizer.ggml.eot_token_id")
        eomID = id("tokenizer.ggml.eom_token_id")
        padID = id("tokenizer.ggml.padding_token_id")

        var map: [String: Int32] = [:]
        map.reserveCapacity(toks.count)
        for (i, t) in toks.enumerated() where map[t] == nil { map[t] = Int32(i) }
        tokenToID = map

        var ut: [Character: [(String, Int32)]] = [:]
        for (i, t) in toks.enumerated() where types[i] == .userDefined && !t.isEmpty {
            ut[t.first!, default: []].append((t, Int32(i)))
        }
        for k in ut.keys { ut[k]!.sort { $0.0.count > $1.0.count } }
        userTokens = ut

        let llama3Like = ["llama3", "llama-v3", "llama-bpe", "falcon3", "lfm2"].contains(preType)
        ignoreMerges = llama3Like
        if let b = gguf.metadata["tokenizer.ggml.add_bos_token"]?.boolValue {
            addBOS = b
        } else {
            addBOS = kind == .spm || llama3Like
        }
        addSpacePrefix = gguf.metadata["tokenizer.ggml.add_space_prefix"]?.boolValue ?? (kind == .spm)

        if kind == .bpe {
            guard let merges = gguf.metadata["tokenizer.ggml.merges"]?.stringArray else {
                throw GGUFError.missingKey("tokenizer.ggml.merges")
            }
            var ranks: [String: Int] = [:]
            ranks.reserveCapacity(merges.count)
            for (i, m) in merges.enumerated() where ranks[m] == nil { ranks[m] = i }
            mergeRanks = ranks
            buildByteMaps()
            preRegexes = try Tokenizer.regexes(for: preType).map { try NSRegularExpression(pattern: $0, options: []) }
        } else {
            byteTokenIDs = (0..<256).map { b in
                map[String(format: "<0x%02X>", b)] ?? 0
            }
        }
    }

    private static func regexes(for pre: String) -> [String] {
        let gpt2 = "'s|'t|'re|'ve|'m|'ll|'d| ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+(?!\\S)|\\s+"
        switch pre {
        case "llama3", "llama-v3", "llama-bpe", "falcon3", "lfm2", "smaug-bpe", "dbrx":
            return ["(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1,3}| ?[^\\s\\p{L}\\p{N}]+[\\r\\n]*|\\s*[\\r\\n]+|\\s+(?!\\S)|\\s+"]
        case "qwen2", "stablelm2", "hunyuan", "deepseek-r1-qwen":
            return ["(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}| ?[^\\s\\p{L}\\p{N}]+[\\r\\n]*|\\s*[\\r\\n]+|\\s+(?!\\S)|\\s+"]
        case "qwen35":
            return ["(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\\r\\n\\p{L}\\p{N}]?[\\p{L}\\p{M}]+|\\p{N}| ?[^\\s\\p{L}\\p{M}\\p{N}]+[\\r\\n]*|\\s*[\\r\\n]+|\\s+(?!\\S)|\\s+"]
        case "smollm", "codeshell", "exaone":
            return ["\\p{N}", "'s|'t|'re|'ve|'m|'ll|'d| ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+(?!\\S)"]
        default:
            return [gpt2]
        }
    }

    private func buildByteMaps() {
        var bs: [Int] = Array(33...126) + Array(161...172) + Array(174...255)
        var cs = bs
        var n = 0
        for b in 0..<256 where !bs.contains(b) {
            bs.append(b)
            cs.append(256 + n)
            n += 1
        }
        var enc = [Character](repeating: " ", count: 256)
        var dec: [Character: UInt8] = [:]
        for (b, c) in zip(bs, cs) {
            let ch = Character(Unicode.Scalar(UInt32(c))!)
            enc[b] = ch
            dec[ch] = UInt8(b)
        }
        byteToUnicode = enc
        unicodeToByte = dec
    }

    // MARK: Kodieren

    func id(ofSpecial name: String) -> Int32? { tokenToID[name] }

    func encode(pieces: [PromptPiece], addBOS: Bool? = nil) -> [Int32] {
        var out: [Int32] = []
        if addBOS ?? self.addBOS, let b = bosID { out.append(b) }
        for p in pieces {
            switch p {
            case .text(let s): out.append(contentsOf: encode(s))
            case .special(let name):
                if let id = tokenToID[name] { out.append(id) } else { out.append(contentsOf: encode(name)) }
            case .token(let t): out.append(t)
            }
        }
        return out
    }

    /// Kodiert reinen Text. Steuer-Token werden nicht erkannt (Schutz vor
    /// Prompt-Injection), benutzerdefinierte Token wie beim Original-Tokenizer schon.
    func encode(_ text: String) -> [Int32] {
        if text.isEmpty { return [] }
        if userTokens.isEmpty { return encodeRaw(text) }
        var out: [Int32] = []
        var buffer = ""
        var i = text.startIndex
        while i < text.endIndex {
            let ch = text[i]
            var matched = false
            if let cands = userTokens[ch] {
                for (tok, id) in cands where text[i...].hasPrefix(tok) {
                    if !buffer.isEmpty { out.append(contentsOf: encodeRaw(buffer)); buffer = "" }
                    out.append(id)
                    i = text.index(i, offsetBy: tok.count)
                    matched = true
                    break
                }
            }
            if !matched {
                buffer.append(ch)
                i = text.index(after: i)
            }
        }
        if !buffer.isEmpty { out.append(contentsOf: encodeRaw(buffer)) }
        return out
    }

    private func encodeRaw(_ text: String) -> [Int32] {
        switch kind {
        case .bpe: return encodeBPE(text)
        case .spm: return encodeSPM(text)
        }
    }

    func count(_ text: String) -> Int { encode(text).count }

    private func splitFragments(_ text: String) -> [String] {
        var frags: [String] = [text]
        for re in preRegexes {
            var next: [String] = []
            for f in frags {
                let ns = f as NSString
                var last = 0
                for m in re.matches(in: f, options: [], range: NSRange(location: 0, length: ns.length)) {
                    if m.range.length == 0 { continue }
                    if m.range.location > last {
                        next.append(ns.substring(with: NSRange(location: last, length: m.range.location - last)))
                    }
                    next.append(ns.substring(with: m.range))
                    last = m.range.location + m.range.length
                }
                if last < ns.length { next.append(ns.substring(from: last)) }
            }
            frags = next
        }
        return frags
    }

    private var normalizeNFC: Bool { ["qwen2", "qwen35", "deepseek-r1-qwen"].contains(preType) }

    private func encodeBPE(_ text: String) -> [Int32] {
        var out: [Int32] = []
        let source = normalizeNFC ? text.precomposedStringWithCanonicalMapping : text
        for frag in splitFragments(source) {
            cacheLock.lock()
            let cached = cache[frag]
            cacheLock.unlock()
            if let cached { out.append(contentsOf: cached); continue }
            var mapped = ""
            mapped.reserveCapacity(frag.utf8.count)
            for b in frag.utf8 { mapped.append(byteToUnicode[Int(b)]) }
            let ids = bpeWord(mapped)
            cacheLock.lock()
            if cache.count > 20_000 { cache.removeAll(keepingCapacity: true) }
            cache[frag] = ids
            cacheLock.unlock()
            out.append(contentsOf: ids)
        }
        return out
    }

    private func bpeWord(_ word: String) -> [Int32] {
        if ignoreMerges, let id = tokenToID[word] { return [id] }
        var symbols: [String] = word.map { String($0) }
        if symbols.count > 1 {
            while true {
                var bestRank = Int.max
                var bestIdx = -1
                for i in 0..<(symbols.count - 1) {
                    if let r = mergeRanks[symbols[i] + " " + symbols[i + 1]], r < bestRank {
                        bestRank = r
                        bestIdx = i
                    }
                }
                if bestIdx < 0 { break }
                let a = symbols[bestIdx], b = symbols[bestIdx + 1]
                var merged: [String] = []
                merged.reserveCapacity(symbols.count)
                var i = 0
                while i < symbols.count {
                    if i < symbols.count - 1 && symbols[i] == a && symbols[i + 1] == b {
                        merged.append(a + b)
                        i += 2
                    } else {
                        merged.append(symbols[i])
                        i += 1
                    }
                }
                symbols = merged
                if symbols.count == 1 { break }
            }
        }
        var ids: [Int32] = []
        ids.reserveCapacity(symbols.count)
        for s in symbols {
            if let id = tokenToID[s] {
                ids.append(id)
            } else {
                for ch in s { if let id = tokenToID[String(ch)] { ids.append(id) } }
            }
        }
        return ids
    }

    // SentencePiece mit Byte-Fallback (Gemma)
    private struct Sym { var start: Int; var len: Int; var prev: Int; var next: Int }
    private struct Bigram { var left: Int; var right: Int; var score: Float; var size: Int }

    private func encodeSPM(_ text: String) -> [Int32] {
        var t = text.replacingOccurrences(of: " ", with: "\u{2581}")
        if addSpacePrefix { t = "\u{2581}" + t }
        let bytes = Array(t.utf8)
        if bytes.isEmpty { return [] }
        var syms: [Sym] = []
        var off = 0
        while off < bytes.count {
            let b = bytes[off]
            let len = b < 0x80 ? 1 : (b >> 5 == 0x6 ? 2 : (b >> 4 == 0xE ? 3 : (b >> 3 == 0x1E ? 4 : 1)))
            let l = min(len, bytes.count - off)
            syms.append(Sym(start: off, len: l, prev: syms.count - 1, next: off + l >= bytes.count ? -1 : syms.count + 1))
            off += l
        }
        func str(_ s: Int, _ n: Int) -> String { String(decoding: bytes[s..<(s + n)], as: UTF8.self) }
        var heap: [Bigram] = []
        var revMerge: [String: (Int, Int)] = [:]
        func better(_ a: Bigram, _ b: Bigram) -> Bool {
            a.score > b.score || (a.score == b.score && a.left < b.left)
        }
        func push(_ g: Bigram) {
            heap.append(g)
            var i = heap.count - 1
            while i > 0 {
                let p = (i - 1) / 2
                if better(heap[i], heap[p]) { heap.swapAt(i, p); i = p } else { break }
            }
        }
        func pop() -> Bigram {
            let top = heap[0]
            let last = heap.removeLast()
            if !heap.isEmpty {
                heap[0] = last
                var i = 0
                while true {
                    let l = 2 * i + 1, r = l + 1
                    var m = i
                    if l < heap.count && better(heap[l], heap[m]) { m = l }
                    if r < heap.count && better(heap[r], heap[m]) { m = r }
                    if m == i { break }
                    heap.swapAt(i, m); i = m
                }
            }
            return top
        }
        func tryAdd(_ left: Int, _ right: Int) {
            if left < 0 || right < 0 { return }
            let s = str(syms[left].start, syms[left].len + syms[right].len)
            guard let id = tokenToID[s] else { return }
            let sc = Int(id) < scores.count ? scores[Int(id)] : 0
            push(Bigram(left: left, right: right, score: sc, size: syms[left].len + syms[right].len))
            revMerge[s] = (left, right)
        }
        for i in 1..<syms.count { tryAdd(i - 1, i) }
        while !heap.isEmpty {
            let g = pop()
            if syms[g.left].len == 0 || syms[g.right].len == 0 || syms[g.left].len + syms[g.right].len != g.size { continue }
            syms[g.left].len += syms[g.right].len
            syms[g.right].len = 0
            syms[g.left].next = syms[g.right].next
            if syms[g.right].next >= 0 { syms[syms[g.right].next].prev = g.left }
            tryAdd(syms[g.left].prev, g.left)
            tryAdd(g.left, syms[g.left].next)
        }
        var out: [Int32] = []
        var i = 0
        while i != -1 {
            var todo: [(Int, Int)] = [(syms[i].start, syms[i].len)]
            while let cur = todo.popLast() {
                let s = str(cur.0, cur.1)
                if let id = tokenToID[s] { out.append(id); continue }
                if let rm = revMerge[s] {
                    todo.append((syms[rm.1].start, s.utf8.count - (syms[rm.1].start - cur.0)))
                    todo.append((cur.0, syms[rm.1].start - cur.0))
                    continue
                }
                for k in 0..<cur.1 { out.append(byteTokenIDs[Int(bytes[cur.0 + k])]) }
            }
            i = syms[i].next
        }
        return out
    }

    // MARK: Dekodieren

    func isControl(_ id: Int32) -> Bool {
        let i = Int(id)
        guard i >= 0 && i < types.count else { return false }
        return types[i] == .control
    }

    /// Bytes eines Tokens (Steuer-Token liefern nichts, außer `includeControl`).
    func bytes(for id: Int32, includeControl: Bool = false) -> [UInt8] {
        let i = Int(id)
        guard i >= 0 && i < tokens.count else { return [] }
        let text = tokens[i]
        switch types[i] {
        case .control, .unknown, .unused:
            return includeControl ? Array(text.utf8) : []
        case .userDefined:
            return Array(text.utf8)
        case .byte:
            if text.hasPrefix("<0x"), text.count == 6, let v = UInt8(text.dropFirst(3).prefix(2), radix: 16) { return [v] }
            return Array(text.utf8)
        default:
            switch kind {
            case .bpe:
                var out: [UInt8] = []
                out.reserveCapacity(text.utf8.count)
                for ch in text {
                    if let b = unicodeToByte[ch] { out.append(b) } else { out.append(contentsOf: Array(String(ch).utf8)) }
                }
                return out
            case .spm:
                return Array(text.replacingOccurrences(of: "\u{2581}", with: " ").utf8)
            }
        }
    }

    func decode(_ ids: [Int32], includeControl: Bool = false) -> String {
        var b: [UInt8] = []
        for id in ids { b.append(contentsOf: bytes(for: id, includeControl: includeControl)) }
        return String(decoding: b, as: UTF8.self)
    }

    func text(of id: Int32) -> String {
        let i = Int(id)
        guard i >= 0 && i < tokens.count else { return "" }
        return tokens[i]
    }
}

/// Setzt Token-Bytes zu gültigem UTF-8 zusammen (Mehrbyte-Zeichen über Token-Grenzen).
struct UTF8Stream {
    private var pending: [UInt8] = []

    mutating func push(_ bytes: [UInt8]) -> String {
        pending.append(contentsOf: bytes)
        // längsten gültigen Präfix finden
        var end = pending.count
        var cut = end
        // höchstens 3 Bytes am Ende können zu einem unvollständigen Zeichen gehören
        var back = 0
        while back < 4 && back < end {
            let i = end - 1 - back
            let b = pending[i]
            if b & 0xC0 == 0x80 { back += 1; continue }
            let need: Int
            if b < 0x80 { need = 1 } else if b >> 5 == 0x6 { need = 2 } else if b >> 4 == 0xE { need = 3 } else if b >> 3 == 0x1E { need = 4 } else { need = 1 }
            if back + 1 < need { cut = i }
            break
        }
        end = cut
        if end == 0 { return "" }
        let s = String(decoding: pending[0..<end], as: UTF8.self)
        pending.removeFirst(end)
        return s
    }

    mutating func flush() -> String {
        let s = String(decoding: pending, as: UTF8.self)
        pending.removeAll()
        return s
    }
}
