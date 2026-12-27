import Foundation

/// Ein Würfel für Blockbench, so wie Claude ihn beschreibt.
struct Cube: Equatable {
    var name = "", position: [Double], size: [Double]

    static let example = #"{"name": "kopf", "position": [-4, 24, -4], "size": [8, 8, 8]}"#

    /// Braucht es ein neues Modell? Der zweite Würfel eines Auftrags gehört zum ersten (more), auch wenn „neues Modell“ dabeisteht.
    static func needsModel(asked: Bool, more: Bool, parts: Int?) -> Bool {
        guard !more else { return false }
        return parts.map { $0 > 0 && asked } ?? true
    }

    /// Liest auch Schreibweisen, die nicht genau zum Muster passen: Zahlen als Text, x/y/z einzeln, from und to.
    init?(_ any: Any?) {
        var any = any
        if let s = any as? String { any = try? JSONSerialization.jsonObject(with: Data(s.utf8)) }
        guard let raw = any as? [String: Any] else { return nil }
        let d = Dictionary(raw.map { ($0.key.lowercased().filter(\.isLetter), $0.value) }) { a, _ in a }
        func three(_ keys: [String]) -> [Double]? { for k in keys { if let v = d[k], let n = Self.numbers(v) { return n } }; return nil }
        func single(_ keys: [[String]]) -> [Double]? {
            let v = keys.map { k in k.lazy.compactMap { d[$0].flatMap(Self.number) }.first }
            return v.contains { $0 == nil } ? nil : v.map { $0! }
        }
        guard let p = three(["position", "pos", "from", "origin", "start", "corner", "ecke", "at", "min"]) ?? single([["x", "posx", "positionx"], ["y", "posy", "positiony"], ["z", "posz", "positionz"]]) else { return nil }
        let end = three(["to", "end", "max"])
        guard let s = three(["size", "dimensions", "dimension", "dim", "groesse", "größe", "scale"])
            ?? single([["width", "w", "sizex", "breite"], ["height", "h", "sizey", "höhe"], ["depth", "d", "length", "sizez", "tiefe"]])
            ?? end.map({ e in zip(e, p).map { $0 - $1 } }) else { return nil }
        // Rückwärts angegebene Maße: dieselbe Kiste, von der kleinen Ecke aus.
        position = zip(p, s).map { $1 < 0 ? $0 + $1 : $0 }; size = s.map(abs)
        guard (position + size).allSatisfy({ abs($0) < 10_000 }) else { return nil }
        name = (d["name"] ?? d["id"] ?? d["part"]) as? String ?? ""
    }

    private static func number(_ any: Any) -> Double? {
        if let n = any as? NSNumber { return n.doubleValue }
        return (any as? String).flatMap { Double($0.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")) }
    }
    private static func numbers(_ any: Any) -> [Double]? {
        var list: [Double?] = []
        if let a = any as? [Any] { list = a.map(number) }
        else if let d = any as? [String: Any] {
            for k in [["x", "width", "w"], ["y", "height", "h"], ["z", "depth", "d", "length"]] { list.append(k.lazy.compactMap { d[$0].flatMap(number) }.first) }
        } else if let s = any as? String { list = s.matches(of: /-?\d+(?:\.\d+)?/).map { Double(String($0.output)) } }
        let out = list.compactMap { $0 }
        return out.count == 3 && list.count == 3 ? out : nil
    }

    /// Alle Würfel eines Aufrufs. Auch als Text oder als „name: Maße“ geschickt.
    static func list(_ any: Any?) -> [Any] {
        if let a = any as? [Any] { return a }
        if let s = any as? String, let v = try? JSONSerialization.jsonObject(with: Data(s.utf8)) { return list(v) }
        if let d = any as? [String: Any] {
            if Cube(d) != nil { return [d] }
            return d.sorted { $0.key < $1.key }.map { k, v in
                guard var c = v as? [String: Any] else { return v }
                if c["name"] == nil { c["name"] = k }
                return c
            }
        }
        return []
    }

    /// Die Würfel, die in einer noch unfertigen Antwort schon ganz dastehen.
    static func ready(in raw: String) -> (fresh: Bool, cubes: [[String: Any]])? {
        guard let start = raw.range(of: #""cubes"\s*:\s*\["#, options: .regularExpression),
              let flag = raw[..<start.lowerBound].firstMatch(of: /"new_model"\s*:\s*(true|false)/) else { return nil }
        var out: [[String: Any]] = [], depth = 0, quoted = false, escaped = false, from: String.Index?
        var i = start.upperBound
        while i < raw.endIndex {
            let c = raw[i]
            if escaped { escaped = false } else if quoted { if c == "\\" { escaped = true } else if c == "\"" { quoted = false } }
            else if c == "\"" { quoted = true }
            else if c == "{" { if depth == 0 { from = i }; depth += 1 }
            else if c == "}" {
                depth -= 1
                if depth == 0, let f = from, let v = try? JSONSerialization.jsonObject(with: Data(raw[f...i].utf8)) as? [String: Any] { out.append(v) }
            } else if c == "]", depth == 0 { break }
            i = raw.index(after: i)
        }
        return (flag.output.1 == "true", out)
    }
}
