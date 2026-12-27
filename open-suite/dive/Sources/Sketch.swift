import AppKit

/// Eine gemalte Form: Umriss, Füllung, Strich.
struct Shape {
    var path: CGPath
    var fill: CGColor?, stroke: CGColor?
    var width: CGFloat = 1, opacity: Float = 1
    var text = "", at = CGPoint.zero, size: CGFloat = 0     // nur bei Schrift

    func scaled(_ f: CGFloat) -> Shape {
        var s = self, t = CGAffineTransform(scaleX: f, y: f)
        s.path = path.copy(using: &t) ?? path
        s.width *= f; s.size *= f
        s.at = CGPoint(x: at.x * f, y: at.y * f)
        return s
    }
}

/// Liest SVG Stück für Stück, während Claude es noch schreibt. Jede fertige Form kommt sofort heraus.
struct SVGReader {
    private var used = 0            // so viele Zeichen sind schon gelesen
    private var stack: [Style] = []
    private var base: CGAffineTransform?
    private var colors: [String: CGColor] = [:]     // Verläufe: ihre Mischfarbe
    private var gradient: (id: String, stops: [CGColor])?
    private(set) var count = 0

    private struct Style {
        var fill: CGColor? = CGColor(srgbRed: 0, green: 0, blue: 0, alpha: 1), stroke: CGColor?
        var width: CGFloat = 1, opacity: CGFloat = 1, fillOpacity: CGFloat = 1, strokeOpacity: CGFloat = 1, font: CGFloat = 16
        var transform = CGAffineTransform.identity
        var hidden = false
    }

    /// `whole`: Mehr kommt nicht. `box`: dorthin auf dem Bildschirmfoto. Ohne box gilt: große viewBox
    /// ist der ganze Bildschirm, eine kleine kommt in die Mitte.
    mutating func take(_ svg: String, whole: Bool, into box: CGRect?, screen: CGSize) -> [Shape] {
        let u = Array(svg.utf8)
        var out: [Shape] = []
        while used < u.count {
            guard let open = u[used...].firstIndex(of: 60) else { break }
            if u[open...].starts(with: Array("<!--".utf8)) {
                guard let end = Self.find("-->", u, open) else { break }
                used = end; continue
            }
            // Das Ende der Marke, aber kein > in Anführungszeichen
            var i = open + 1, quote: UInt8 = 0
            while i < u.count, quote != 0 || u[i] != 62 {
                if quote != 0 { if u[i] == quote { quote = 0 } } else if u[i] == 34 || u[i] == 39 { quote = u[i] }
                i += 1
            }
            guard i < u.count else { break }
            let tag = String(decoding: u[(open + 1)..<i], as: UTF8.self)
            if tag.hasPrefix("?") || tag.hasPrefix("!") { used = i + 1; continue }
            if tag.hasPrefix("/") {
                let name = tag.dropFirst().trimmingCharacters(in: .whitespaces)
                if ["g", "svg", "defs", "clipPath", "mask", "symbol", "pattern"].contains(name), !stack.isEmpty { stack.removeLast() }
                if name.hasSuffix("Gradient"), let g = gradient { colors[g.id] = Self.mix(g.stops); gradient = nil }
                used = i + 1; continue
            }
            let closed = tag.hasSuffix("/"), name = String(tag.prefix { !$0.isWhitespace && $0 != "/" })
            let a = Self.attributes(tag)
            var style = stack.last ?? Style()
            read(a, &style)
            var after = i + 1
            switch name {
            case "svg":
                if base == nil { base = Self.place(a, box, screen); style.transform = base! }
                if !closed { stack.append(style) }
            case "g": if !closed { stack.append(style) }
            case "defs", "clipPath", "mask", "symbol", "pattern": style.hidden = true; if !closed { stack.append(style) }
            case "linearGradient", "radialGradient": if !closed { gradient = (a["id"] ?? "", []) }
            case "stop": if let c = Self.color(a["stop-color"]) { gradient?.stops.append(c) }
            case "text":
                guard closed || Self.find("</text>", u, after) != nil else { if whole { used = u.count }; return finish(out) }
                if !closed {
                    after = Self.find("</text>", u, after)!
                    let words = String(decoding: u[(i + 1)..<(after - 7)], as: UTF8.self).replacingOccurrences(of: "<[^>]*>", with: " ", options: .regularExpression)
                    if let s = text(Self.plain(words), a, style) { out.append(s) }
                }
            case "title", "desc", "style", "script":
                if !closed { guard let end = Self.find("</\(name)>", u, after) else { return finish(out) }; after = end }
            default: if let s = shape(name, a, style) { out.append(s) }
            }
            used = after
        }
        return finish(out)
    }
    private mutating func finish(_ s: [Shape]) -> [Shape] { count += s.count; return s }

    private static func find(_ what: String, _ u: [UInt8], _ from: Int) -> Int? {
        let w = Array(what.utf8)
        guard from <= u.count - w.count else { return nil }
        for i in from...(u.count - w.count) where u[i] == w[0] && u[i..<(i + w.count)].elementsEqual(w) { return i + w.count }
        return nil
    }
    private static func plain(_ s: String) -> String {
        [("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\""), ("&#39;", "'"), ("&apos;", "'"), ("&amp;", "&")].reduce(s) { $0.replacingOccurrences(of: $1.0, with: $1.1) }
            .split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }

    private static func place(_ a: [String: String], _ box: CGRect?, _ screen: CGSize) -> CGAffineTransform {
        let v = Self.numbers(a["viewBox"] ?? "")
        var from = v.count == 4 && v[2] > 0 && v[3] > 0 ? CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
            : CGRect(x: 0, y: 0, width: numbers(a["width"] ?? "").first ?? screen.width, height: numbers(a["height"] ?? "").first ?? screen.height)
        if from.width <= 0 || from.height <= 0 { from = CGRect(origin: .zero, size: screen) }
        var to = box ?? CGRect(origin: .zero, size: screen)
        if box == nil {
            if from.width > screen.width * 0.7 || from.height > screen.height * 0.7 {
                if abs(from.width - screen.width) < 8 { return .identity } // schon in Bildpixeln
            } else {
                let h = screen.height * 0.62; to = CGRect(x: 0, y: (screen.height - h) / 2, width: screen.width, height: h)
            }
        }
        let f = min(to.width / from.width, to.height / from.height)
        return CGAffineTransform(translationX: to.midX, y: to.midY).scaledBy(x: f, y: f).translatedBy(x: -from.midX, y: -from.midY)
    }

    // MARK: Formen

    private func shape(_ name: String, _ a: [String: String], _ s: Style) -> Shape? {
        func n(_ k: String) -> CGFloat { Self.numbers(a[k] ?? "").first ?? 0 }
        let p = CGMutablePath()
        switch name {
        case "path": Self.path(a["d"] ?? "", p)
        case "circle": p.addEllipse(in: CGRect(x: n("cx") - n("r"), y: n("cy") - n("r"), width: n("r") * 2, height: n("r") * 2))
        case "ellipse": p.addEllipse(in: CGRect(x: n("cx") - n("rx"), y: n("cy") - n("ry"), width: n("rx") * 2, height: n("ry") * 2))
        case "rect":
            let r = CGRect(x: n("x"), y: n("y"), width: max(0, n("width")), height: max(0, n("height"))), c = max(n("rx"), n("ry"))
            c > 0 ? p.addRoundedRect(in: r, cornerWidth: min(c, r.width / 2), cornerHeight: min(c, r.height / 2)) : p.addRect(r)
        case "line": p.move(to: CGPoint(x: n("x1"), y: n("y1"))); p.addLine(to: CGPoint(x: n("x2"), y: n("y2")))
        case "polyline", "polygon":
            let v = Self.numbers(a["points"] ?? "")
            let pts = stride(from: 0, to: v.count - 1, by: 2).map { CGPoint(x: v[$0], y: v[$0 + 1]) }
            guard pts.count > 1 else { return nil }
            p.addLines(between: pts)
            if name == "polygon" { p.closeSubpath() }
        default: return nil
        }
        guard !s.hidden, !p.isEmpty else { return nil }
        let box = p.boundingBox
        guard box.width.isFinite, box.height.isFinite, box.width + box.height > 0 else { return nil }
        var t = s.transform
        guard let q = p.copy(using: &t) else { return nil }
        func faded(_ c: CGColor?, _ o: CGFloat) -> CGColor? { c.flatMap { $0.copy(alpha: $0.alpha * o) } }
        let fill = name == "line" ? nil : faded(s.fill, s.fillOpacity), stroke = faded(s.stroke, s.strokeOpacity)
        guard fill != nil || stroke != nil else { return nil }
        return Shape(path: q, fill: fill, stroke: stroke, width: max(0.5, s.width * sqrt(abs(t.a * t.d - t.b * t.c))), opacity: Float(s.opacity))
    }

    private func text(_ words: String, _ a: [String: String], _ s: Style) -> Shape? {
        guard !words.isEmpty, !s.hidden else { return nil }
        let size = s.font * sqrt(abs(s.transform.a * s.transform.d - s.transform.b * s.transform.c))
        var p = CGPoint(x: Self.numbers(a["x"] ?? "").first ?? 0, y: Self.numbers(a["y"] ?? "").first ?? 0).applying(s.transform)
        p.y -= size * 0.35 // y ist bei SVG die Grundlinie
        let wide = CGFloat(words.count) * size * 0.28
        switch a["text-anchor"] ?? "" { case "middle": break; case "end": p.x -= wide; default: p.x += wide }
        return Shape(path: CGMutablePath(), text: words, at: p, size: size)
    }

    // MARK: Angaben

    private static func attributes(_ tag: String) -> [String: String] {
        var out: [String: String] = [:]
        for m in tag.matches(of: /([A-Za-z_:][-\w:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/) { out[String(m.1)] = String(m.2 ?? m.3 ?? "") }
        for part in (out["style"] ?? "").split(separator: ";") {
            let kv = part.split(separator: ":", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
            if kv.count == 2 { out[kv[0]] = kv[1] }
        }
        return out
    }

    private func read(_ a: [String: String], _ s: inout Style) {
        func paint(_ v: String, _ old: CGColor?) -> CGColor? {
            if v == "none" || v == "transparent" { return nil }
            if v.hasPrefix("url(") { return colors[v.dropFirst(4).trimmingCharacters(in: CharacterSet(charactersIn: "#)'\" "))] ?? old ?? CGColor(srgbRed: 0.5, green: 0.6, blue: 0.7, alpha: 1) }
            return Self.color(v) ?? old
        }
        if let v = a["fill"] { s.fill = paint(v, s.fill) }
        if let v = a["stroke"] { s.stroke = paint(v, s.stroke) }
        func n(_ k: String) -> CGFloat? { a[k].flatMap { Self.numbers($0).first } }
        if let v = n("stroke-width") { s.width = v }
        if let v = n("opacity") { s.opacity *= v }
        if let v = n("fill-opacity") { s.fillOpacity = v }
        if let v = n("stroke-opacity") { s.strokeOpacity = v }
        if let v = n("font-size") { s.font = v }
        if let t = a["transform"] { s.transform = Self.transform(t).concatenating(s.transform) }
    }

    private static func transform(_ text: String) -> CGAffineTransform {
        var out = CGAffineTransform.identity
        for m in text.matches(of: /(\w+)\s*\(([^)]*)\)/) {
            let v = numbers(String(m.2))
            guard let f = v.first else { continue }
            let one: CGAffineTransform = switch m.1 {
            case "translate": .init(translationX: f, y: v.count > 1 ? v[1] : 0)
            case "scale": .init(scaleX: f, y: v.count > 1 ? v[1] : f)
            case "rotate": v.count > 2 ? CGAffineTransform(translationX: v[1], y: v[2]).rotated(by: f * .pi / 180).translatedBy(x: -v[1], y: -v[2]) : .init(rotationAngle: f * .pi / 180)
            case "skewX": .init(a: 1, b: 0, c: tan(f * .pi / 180), d: 1, tx: 0, ty: 0)
            case "skewY": .init(a: 1, b: tan(f * .pi / 180), c: 0, d: 1, tx: 0, ty: 0)
            case "matrix" where v.count == 6: .init(a: v[0], b: v[1], c: v[2], d: v[3], tx: v[4], ty: v[5])
            default: .identity
            }
            out = one.concatenating(out)
        }
        return out
    }

    private static let names: [String: UInt32] = ["black": 0x000000, "white": 0xFFFFFF, "red": 0xE53935, "green": 0x2E9E4F, "blue": 0x1E78E6, "yellow": 0xFFD23F, "orange": 0xFF9130, "purple": 0x8E5BD9, "pink": 0xFF7FB0, "brown": 0x8B5A2B,
        "gray": 0x808080, "grey": 0x808080, "lightgray": 0xD3D3D3, "lightgrey": 0xD3D3D3, "darkgray": 0x5A5A5A, "silver": 0xC0C0C0, "gold": 0xFFC933, "cyan": 0x26C6DA, "lightblue": 0xA9DEFF, "skyblue": 0x87CEEB, "darkblue": 0x123A7A, "navy": 0x12295A,
        "darkgreen": 0x1B5E33, "lightgreen": 0x90EE90, "lime": 0x7ED957, "teal": 0x178A8A, "turquoise": 0x40E0D0, "violet": 0xB07CE8, "magenta": 0xE040C0, "beige": 0xF5EBD7, "tan": 0xD2B48C, "maroon": 0x7B1E2B, "crimson": 0xDC143C, "salmon": 0xFA8072, "coral": 0xFF7F50, "ivory": 0xFFFFF0, "indigo": 0x4B3BA8, "olive": 0x7A7A2A, "tomato": 0xFF6347, "peachpuff": 0xFFDAB9, "saddlebrown": 0x8B4513, "sienna": 0xA0522D, "chocolate": 0xD2691E, "forestgreen": 0x228B22, "khaki": 0xF0E68C, "lavender": 0xE6E6FA, "steelblue": 0x4682B4, "dodgerblue": 0x1E90FF, "deepskyblue": 0x00BFFF, "hotpink": 0xFF69B4]

    static func color(_ text: String?) -> CGColor? {
        guard let t = text?.trimmingCharacters(in: .whitespaces).lowercased(), !t.isEmpty else { return nil }
        if t.hasPrefix("#") {
            var h = String(t.dropFirst())
            if h.count == 3 || h.count == 4 { h = h.map { "\($0)\($0)" }.joined() }
            guard h.count == 6 || h.count == 8, let v = UInt64(h, radix: 16) else { return nil }
            let c = h.count == 8 ? v >> 8 : v, a = h.count == 8 ? CGFloat(v & 255) / 255 : 1
            return CGColor(srgbRed: CGFloat(c >> 16 & 255) / 255, green: CGFloat(c >> 8 & 255) / 255, blue: CGFloat(c & 255) / 255, alpha: a)
        }
        if t.hasPrefix("rgb") {
            let v = numbers(String(t.drop { $0 != "(" }))
            guard v.count >= 3 else { return nil }
            return CGColor(srgbRed: v[0] / 255, green: v[1] / 255, blue: v[2] / 255, alpha: v.count > 3 ? v[3] : 1)
        }
        return names[t].map { Paint.rgb($0) }
    }

    private static func mix(_ c: [CGColor]) -> CGColor? {
        let v = c.compactMap(\.components).filter { $0.count >= 3 }
        guard !v.isEmpty else { return nil }
        func m(_ i: Int) -> CGFloat { v.reduce(0) { $0 + $1[i] } / CGFloat(v.count) }
        return CGColor(srgbRed: m(0), green: m(1), blue: m(2), alpha: 1)
    }

    static func numbers(_ s: String) -> [CGFloat] {
        s.matches(of: /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/).compactMap { Double($0.0).map { CGFloat($0) } }.filter(\.isFinite)
    }

    // MARK: Der Pfad „M10 20 C…“

    static func path(_ d: String, _ p: CGMutablePath) {
        let u = Array(d.utf8)
        var i = 0
        func gap() { while i < u.count, u[i] == 32 || u[i] == 44 || (u[i] >= 9 && u[i] <= 13) { i += 1 } }
        func more() -> Bool { gap(); return i < u.count && (u[i] == 43 || u[i] == 45 || u[i] == 46 || (u[i] >= 48 && u[i] <= 57)) }
        func num() -> CGFloat {
            gap()
            let from = i
            if i < u.count, u[i] == 43 || u[i] == 45 { i += 1 }
            var dot = false
            while i < u.count {
                if u[i] == 46, !dot { dot = true } else if u[i] == 101 || u[i] == 69 { if i + 1 < u.count, u[i + 1] == 45 || u[i + 1] == 43 { i += 1 } } else if u[i] < 48 || u[i] > 57 { break }
                i += 1
            }
            if i == from { i += 1 } // Unsinn überspringen statt hängen bleiben
            return CGFloat(Double(String(decoding: u[from..<min(i, u.count)], as: UTF8.self)) ?? 0)
        }
        func flag() -> Bool { gap(); defer { i += 1 }; return i < u.count && u[i] == 49 }
        var cur = CGPoint.zero, start = CGPoint.zero, ctrl: CGPoint?, quad: CGPoint?, cmd: UInt8 = 0
        while true {
            gap()
            guard i < u.count else { break }
            let isLetter = (u[i] >= 65 && u[i] <= 90) || (u[i] >= 97 && u[i] <= 122)
            if isLetter { cmd = u[i]; i += 1 } else if cmd == 0 || cmd | 32 == 122 { i += 1; continue }
            let rel = cmd >= 97, kind = Character(UnicodeScalar(cmd | 32))
            if kind != "z", !more() { if !isLetter { i += 1 }; continue }
            func pt() -> CGPoint { let x = num(), y = num(); return rel ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y) }
            if p.isEmpty, kind != "m" { p.move(to: cur) }
            var c2: CGPoint?, q2: CGPoint?
            switch kind {
            case "m": cur = pt(); start = cur; p.move(to: cur); cmd = rel ? 108 : 76 // danach sind es Linien
            case "l": cur = pt(); p.addLine(to: cur)
            case "h": let x = num(); cur.x = rel ? cur.x + x : x; p.addLine(to: cur)
            case "v": let y = num(); cur.y = rel ? cur.y + y : y; p.addLine(to: cur)
            case "c": let a = pt(), b = pt(), e = pt(); p.addCurve(to: e, control1: a, control2: b); cur = e; c2 = b
            case "s":
                let a = ctrl.map { CGPoint(x: 2 * cur.x - $0.x, y: 2 * cur.y - $0.y) } ?? cur, b = pt(), e = pt()
                p.addCurve(to: e, control1: a, control2: b); cur = e; c2 = b
            case "q": let a = pt(), e = pt(); p.addQuadCurve(to: e, control: a); cur = e; q2 = a
            case "t": let a = quad.map { CGPoint(x: 2 * cur.x - $0.x, y: 2 * cur.y - $0.y) } ?? cur, e = pt(); p.addQuadCurve(to: e, control: a); cur = e; q2 = a
            case "a":
                let rx = abs(num()), ry = abs(num()), turn = num() * .pi / 180, large = flag(), sweep = flag(), e = pt()
                arc(p, cur, e, rx, ry, turn, large, sweep); cur = e
            case "z": p.closeSubpath(); cur = start
            default: return
            }
            ctrl = c2; quad = q2
        }
    }

    /// Ellipsenbogen aus Anfang, Ende und Radien (SVG-Norm, Anhang F.6).
    private static func arc(_ p: CGMutablePath, _ a: CGPoint, _ b: CGPoint, _ rx0: CGFloat, _ ry0: CGFloat, _ turn: CGFloat, _ large: Bool, _ sweep: Bool) {
        guard rx0 > 0, ry0 > 0, a != b else { p.addLine(to: b); return }
        var rx = rx0, ry = ry0
        let co = cos(turn), si = sin(turn), dx = (a.x - b.x) / 2, dy = (a.y - b.y) / 2
        let x = co * dx + si * dy, y = -si * dx + co * dy
        let grow = x * x / (rx * rx) + y * y / (ry * ry)
        if grow > 1 { rx *= sqrt(grow); ry *= sqrt(grow) }
        let top = max(0, rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x), low = rx * rx * y * y + ry * ry * x * x
        let k = (large == sweep ? -1 : 1) * sqrt(low > 0 ? top / low : 0)
        let cx = k * rx * y / ry, cy = -k * ry * x / rx
        let from = atan2((y - cy) / ry, (x - cx) / rx), to = atan2((-y - cy) / ry, (-x - cx) / rx)
        let t = CGAffineTransform(translationX: co * cx - si * cy + (a.x + b.x) / 2, y: si * cx + co * cy + (a.y + b.y) / 2).rotated(by: turn).scaledBy(x: rx, y: ry)
        p.addArc(center: .zero, radius: 1, startAngle: from, endAngle: to, clockwise: !sweep, transform: t)
    }
}

/// Einfache Bilder kann Dive selbst, ganz ohne Internet. Alle passen in ein Feld von 100 × 100.
enum Motif {
    /// @ ist die Hauptfarbe.
    private static let list: [String: (color: String, svg: String)] = [
        "herz": ("#E5334B", ##"<path d="M50 88C20 66 8 50 8 32C8 17 19 8 31 8C40 8 47 13 50 21C53 13 60 8 69 8C81 8 92 17 92 32C92 50 80 66 50 88Z" fill="@"/><path d="M20 30C20 23 25 18 31 18" fill="none" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="5"/>"##),
        "stern": ("#FFC933", ##"<polygon points="50,5 63,36 96,39 71,61 79,94 50,76 21,94 29,61 4,39 37,36" fill="@" stroke="#00000022" stroke-width="2"/>"##),
        "kreis": ("#1E90FF", ##"<circle cx="50" cy="50" r="42" fill="none" stroke="@" stroke-width="7"/>"##),
        "punkt": ("#1E90FF", ##"<circle cx="50" cy="50" r="30" fill="@"/>"##),
        "quadrat": ("#1E90FF", ##"<rect x="10" y="10" width="80" height="80" rx="3" fill="none" stroke="@" stroke-width="7"/>"##),
        "rechteck": ("#1E90FF", ##"<rect x="4" y="24" width="92" height="52" rx="3" fill="none" stroke="@" stroke-width="7"/>"##),
        "dreieck": ("#1E90FF", ##"<polygon points="50,10 92,86 8,86" fill="none" stroke="@" stroke-width="7"/>"##),
        "pfeil": ("#1E90FF", ##"<path d="M6 50H88M62 22L90 50L62 78" fill="none" stroke="@" stroke-width="10"/>"##),
        "kreuz": ("#E5334B", ##"<path d="M16 16L84 84M84 16L16 84" fill="none" stroke="@" stroke-width="13"/>"##),
        "haken": ("#2E9E4F", ##"<path d="M12 54L40 82L90 18" fill="none" stroke="@" stroke-width="13"/>"##),
        "haus": ("#E8B27A", ##"<rect x="18" y="44" width="64" height="48" fill="@"/><polygon points="50,8 92,46 8,46" fill="#C8443A"/><rect x="42" y="62" width="17" height="30" fill="#7A4A2A"/><rect x="24" y="54" width="13" height="13" fill="#BFE8FF" stroke="#FFFFFF" stroke-width="2"/><rect x="64" y="54" width="13" height="13" fill="#BFE8FF" stroke="#FFFFFF" stroke-width="2"/><circle cx="55" cy="78" r="1.6" fill="#FFD23F"/>"##),
        "smiley": ("#FFD23F", ##"<circle cx="50" cy="50" r="44" fill="@"/><ellipse cx="35" cy="40" rx="5.5" ry="8" fill="#3B2A14"/><ellipse cx="65" cy="40" rx="5.5" ry="8" fill="#3B2A14"/><path d="M26 58C32 78 68 78 74 58" fill="none" stroke="#3B2A14" stroke-width="6"/>"##),
        "sonne": ("#FFC933", ##"<path d="M50 3V17M50 83V97M3 50H17M83 50H97M17 17L27 27M73 73L83 83M83 17L73 27M27 73L17 83" fill="none" stroke="@" stroke-width="7"/><circle cx="50" cy="50" r="24" fill="@"/>"##),
        "mond": ("#FFE28A", ##"<path d="M66 8A44 44 0 1 0 92 70A36 36 0 0 1 66 8Z" fill="@"/>"##),
        "wolke": ("#FFFFFF", ##"<path d="M26 78A19 19 0 0 1 24 40A25 25 0 0 1 71 34A22 22 0 0 1 76 78Z" fill="@" stroke="#9CC9E8" stroke-width="3"/>"##),
        "blitz": ("#FFC933", ##"<polygon points="58,4 20,56 46,56 38,96 80,40 53,40" fill="@"/>"##),
        "blume": ("#FF7FB0", ##"<path d="M50 48V96M50 78C40 78 33 72 31 63C42 63 49 69 50 78M50 86C60 86 67 80 69 71C58 71 51 77 50 86" fill="#4CAF50" stroke="#3B8E45" stroke-width="4"/><circle cx="50" cy="16" r="12" fill="@"/><circle cx="66" cy="28" r="12" fill="@"/><circle cx="60" cy="46" r="12" fill="@"/><circle cx="40" cy="46" r="12" fill="@"/><circle cx="34" cy="28" r="12" fill="@"/><circle cx="50" cy="33" r="10" fill="#FFD23F"/>"##),
        "baum": ("#3FA34D", ##"<rect x="43" y="56" width="14" height="40" fill="#8B5A2B"/><circle cx="32" cy="46" r="21" fill="@"/><circle cx="68" cy="46" r="21" fill="@"/><circle cx="50" cy="28" r="24" fill="@"/>"##),
        "tannenbaum": ("#2E8B47", ##"<rect x="43" y="82" width="14" height="15" fill="#8B5A2B"/><polygon points="50,40 88,84 12,84" fill="@"/><polygon points="50,24 80,60 20,60" fill="@"/><polygon points="50,8 71,38 29,38" fill="@"/><circle cx="38" cy="72" r="4" fill="#E5334B"/><circle cx="62" cy="68" r="4" fill="#FFC933"/><circle cx="48" cy="50" r="4" fill="#1E90FF"/><circle cx="58" cy="34" r="3.5" fill="#E5334B"/><polygon points="50,0 53,7 60,8 55,13 56,20 50,16 44,20 45,13 40,8 47,7" fill="#FFD23F"/>"##),
        "schneemann": ("#FFFFFF", ##"<circle cx="50" cy="74" r="23" fill="@" stroke="#B9D7EA" stroke-width="2"/><circle cx="50" cy="42" r="16" fill="@" stroke="#B9D7EA" stroke-width="2"/><rect x="34" y="22" width="32" height="5" fill="#26313C"/><rect x="40" y="4" width="20" height="19" fill="#26313C"/><circle cx="44" cy="39" r="2" fill="#26313C"/><circle cx="56" cy="39" r="2" fill="#26313C"/><polygon points="50,43 66,46 50,48" fill="#FF9130"/><circle cx="50" cy="68" r="2.4" fill="#26313C"/><circle cx="50" cy="78" r="2.4" fill="#26313C"/>"##),
        "geschenk": ("#E5334B", ##"<rect x="12" y="40" width="76" height="54" rx="3" fill="@"/><rect x="7" y="28" width="86" height="16" rx="3" fill="@" stroke="#00000022" stroke-width="2"/><rect x="43" y="28" width="14" height="66" fill="#FFD23F"/><path d="M50 27C36 27 26 20 30 11C35 2 47 12 50 27C53 12 65 2 70 11C74 20 64 27 50 27Z" fill="none" stroke="#FFD23F" stroke-width="6"/>"##),
        "regenbogen": ("#E5334B", ##"<path d="M6 82A44 44 0 0 1 94 82" fill="none" stroke="@" stroke-width="7"/><path d="M13 82A37 37 0 0 1 87 82" fill="none" stroke="#FF9130" stroke-width="7"/><path d="M20 82A30 30 0 0 1 80 82" fill="none" stroke="#FFD23F" stroke-width="7"/><path d="M27 82A23 23 0 0 1 73 82" fill="none" stroke="#3FA34D" stroke-width="7"/><path d="M34 82A16 16 0 0 1 66 82" fill="none" stroke="#1E78E6" stroke-width="7"/>"##),
    ]
    private static let other: [String: String] = ["herzen": "herz", "herzchen": "herz", "sterne": "stern", "sternchen": "stern", "kreise": "kreis", "punkte": "punkt", "quadrate": "quadrat", "rechtecke": "rechteck", "viereck": "rechteck", "dreiecke": "dreieck",
        "pfeile": "pfeil", "x": "kreuz", "kreuze": "kreuz", "häkchen": "haken", "häuser": "haus", "häuschen": "haus", "smileys": "smiley", "smilie": "smiley", "gesicht": "smiley", "sonnen": "sonne", "wolken": "wolke", "blitze": "blitz", "blumen": "blume",
        "blümchen": "blume", "bäume": "baum", "weihnachtsbaum": "tannenbaum", "christbaum": "tannenbaum", "tanne": "tannenbaum", "geschenke": "geschenk", "weihnachtsgeschenk": "geschenk"]
    private static let colors: [String: String] = ["rot": "#E5334B", "blau": "#1E78E6", "grün": "#2E9E4F", "gelb": "#FFD23F", "orange": "#FF9130", "lila": "#8E5BD9", "violett": "#8E5BD9", "pink": "#FF5FA2", "rosa": "#FF9EC4", "schwarz": "#20262E", "weiß": "#FFFFFF",
        "braun": "#8B5A2B", "grau": "#8A949E", "gold": "#FFC933", "golden": "#FFC933", "silber": "#C3CCD6", "silbern": "#C3CCD6", "türkis": "#2CC6C0", "hellblau": "#8FD0FF", "dunkelblau": "#123A7A", "hellgrün": "#8EDB7A", "dunkelgrün": "#1B5E33"]
    private static let numbers: [String: Int] = ["ein": 1, "eine": 1, "einen": 1, "zwei": 2, "drei": 3, "vier": 4, "fünf": 5, "sechs": 6, "sieben": 7, "acht": 8, "neun": 9, "zehn": 10]

    static func knows(_ w: String) -> Bool { list[w] != nil || other[w] != nil }

    /// Aus „ein großes rotes Herz oben links“ wird ein fertiges Bild. nil: Das kann nur Claude.
    static func picture(_ words: [String]) -> Drawing? {
        var what: String?, color: String?, size = 0.44, many = 1, x = 0.5, y = 0.5
        func base(_ w: String) -> [String] { [w] + ["es", "en", "er", "em", "e", "s", "n"].compactMap { w.hasSuffix($0) ? String(w.dropLast($0.count)) : nil } }
        for w in words {
            if let n = numbers[w] ?? Int(w), n > 0, n <= 10, what == nil { many = n; continue }
            if ["mir", "uns", "bitte", "mal", "jetzt", "schnell", "kurz", "auf", "den", "dem", "der", "die", "das", "bildschirm", "in", "ins", "bild", "hin", "schön", "schönes", "schönen", "schöne", "ganz", "hier", "mitte", "drauf", "noch"].contains(w) { continue }
            if let c = base(w).lazy.compactMap({ colors[$0] }).first { color = c; continue }
            if ["groß", "riesig", "riesengroß"].contains(where: base(w).contains) { size = base(w).contains("groß") ? 0.62 : 0.84; continue }
            if ["klein", "winzig"].contains(where: base(w).contains) { size = 0.2; continue }
            if w == "oben" { y = 0.24; continue }; if w == "unten" { y = 0.76; continue }; if w == "links" { x = 0.2; continue }; if w == "rechts" { x = 0.8; continue }
            guard what == nil, let m = list[w] != nil ? w : other[w] else { return nil }
            what = m
        }
        guard let what, let m = list[what] else { return nil }
        if many > 1 { size = min(size, 1.45 / Double(many)) }
        if x != 0.5 || y != 0.5 { size = min(size, 0.36) }
        let inner = m.svg.replacingOccurrences(of: "@", with: color ?? m.color)
        let row = (0..<many).map { #"<g transform="translate(\#($0 * 112) 0)">\#(inner)</g>"# }.joined()
        return Drawing(svg: #"<svg viewBox="0 0 \#(many * 112 - 12) 100">\#(row)</svg>"#, x: x, y: y, height: size, name: what.capitalized)
    }
}

/// Ein kleines Bild und wo es hin soll, in Anteilen des Bildschirms.
struct Drawing: Equatable {
    let svg: String, x: Double, y: Double, height: Double, name: String
}

extension Quick {
    /// Für die Tests: Ist das ein Bild von …?
    func isDrawing(_ name: String) -> Bool { if case .draw(let d) = self { d.name == name } else { false } }
}
