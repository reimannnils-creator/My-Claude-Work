import SwiftUI
import Foundation

// ============================================================================
// Eigener, defensiver SVG-Parser für die Grafiken aus Resources/Art.
// Unterstützt: path (M L H V C S Q T A Z, relativ und absolut), circle, ellipse, rect (rx, ry), line, polyline, polygon,
// g mit transform (matrix, translate, scale, rotate, skewX, skewY), fill/stroke/opacity/fill-opacity/stroke-opacity/stroke-width/
// stroke-linecap/stroke-linejoin/stroke-dasharray/fill-rule, linearGradient + radialGradient (objectBoundingBox und userSpaceOnUse,
// gradientTransform), clipPath, currentColor, class-Namen (Teile) und die Export-Attribute data-css-transform / data-origin.
// Unbekannte Tags und Attribute werden ignoriert, es wird nie abgestürzt.
// ============================================================================

// MARK: - Farben und Malmittel

struct SVGColor: Equatable {
    var r: Double
    var g: Double
    var b: Double
    var a: Double
    static let black = SVGColor(r: 0, g: 0, b: 0, a: 1)

    func color(_ extra: Double = 1) -> Color {
        return Color(.sRGB, red: r, green: g, blue: b, opacity: max(0, min(1, a * extra)))
    }
}

enum SVGPaint {
    case off
    case color(SVGColor)
    case currentColor
    case gradient(String)
}

struct SVGStop {
    var offset: Double
    var color: SVGColor
}

final class SVGGradient {
    var id: String = ""
    var isRadial = false
    var userSpace = false
    var x1 = 0.0, y1 = 0.0, x2 = 1.0, y2 = 0.0
    var cx = 0.5, cy = 0.5, r = 0.5
    var stops: [SVGStop] = []
    var transform: CGAffineTransform = .identity
}

/// Zeichenstil eines Elements (erbt von der Gruppe).
struct SVGStyle {
    var fill: SVGPaint = .color(.black)
    var stroke: SVGPaint = .off
    var strokeWidth: Double = 1
    var cap: CGLineCap = .butt
    var join: CGLineJoin = .miter
    var miter: Double = 4
    var evenOdd = false
    var fillOpacity: Double = 1
    var strokeOpacity: Double = 1
    var dash: [Double] = []

    mutating func apply(_ attrs: [String: String]) {
        var a = attrs
        if let st = attrs["style"] {
            for decl in st.split(separator: ";") {
                let kv = decl.split(separator: ":", maxSplits: 1)
                if kv.count == 2 {
                    a[kv[0].trimmingCharacters(in: .whitespaces)] = kv[1].trimmingCharacters(in: .whitespaces)
                }
            }
        }
        if let v = a["fill"], let p = SVGColorParser.parse(v) { fill = p }
        if let v = a["stroke"], let p = SVGColorParser.parse(v) { stroke = p }
        if let v = a["stroke-width"], let n = SVGNum.length(v) { strokeWidth = n }
        if let v = a["stroke-linecap"] {
            switch v.trimmingCharacters(in: .whitespaces) {
            case "round": cap = .round
            case "square": cap = .square
            default: cap = .butt
            }
        }
        if let v = a["stroke-linejoin"] {
            switch v.trimmingCharacters(in: .whitespaces) {
            case "round": join = .round
            case "bevel": join = .bevel
            default: join = .miter
            }
        }
        if let v = a["stroke-miterlimit"], let n = SVGNum.length(v) { miter = n }
        if let v = a["fill-rule"] { evenOdd = v.trimmingCharacters(in: .whitespaces) == "evenodd" }
        if let v = a["fill-opacity"], let n = SVGNum.length(v) { fillOpacity = n }
        if let v = a["stroke-opacity"], let n = SVGNum.length(v) { strokeOpacity = n }
        if let v = a["stroke-dasharray"] {
            if v.trimmingCharacters(in: .whitespaces) == "none" { dash = [] }
            else {
                var sc = SVGScanner(v)
                var list: [Double] = []
                while let n = sc.readNumber() { list.append(n) }
                dash = list.contains(where: { $0 > 0 }) ? list : []
            }
        }
    }
}

// MARK: - Dokumentmodell

final class SVGElement {
    var tag = ""
    var classes: [String] = []
    var transform: CGAffineTransform = .identity
    var hasTransformAttr = false
    var cssTransform: CGAffineTransform? = nil     // aus data-css-transform (Zustand beim Export)
    var cssOrigin: CGPoint = .zero                 // aus data-origin
    var path: Path? = nil
    var style = SVGStyle()
    var opacity: Double = 1
    var clipID: String? = nil
    var children: [SVGElement] = []
    private var cachedBounds: CGRect? = nil

    var isShape: Bool { return path != nil }

    /// Umgebendes Rechteck im eigenen Koordinatensystem (vor der eigenen transform).
    func bounds() -> CGRect {
        if let b = cachedBounds { return b }
        var r = CGRect.null
        if let p = path, !p.isEmpty { r = p.tightBounds }
        for c in children {
            let cb = c.bounds()
            if cb.isNull { continue }
            r = r.union(cb.applying(c.transform))
        }
        cachedBounds = r
        return r
    }
}

final class SVGDocument {
    var viewBox = CGRect(x: 0, y: 0, width: 100, height: 100)
    var root = SVGElement()
    var gradients: [String: SVGGradient] = [:]
    var clips: [String: Path] = [:]
    var classNames: Set<String> = []
    var aspect: CGFloat { return viewBox.height > 0 ? viewBox.width / viewBox.height : 1 }
}

// MARK: - Zahlen

struct SVGScanner {
    let s: [UInt8]
    var i = 0

    init(_ str: String) { s = Array(str.utf8) }

    var atEnd: Bool { return i >= s.count }

    mutating func skipSeparators() {
        while i < s.count, s[i] == 32 || s[i] == 44 || s[i] == 9 || s[i] == 10 || s[i] == 13 { i += 1 }
    }

    /// Liest eine Zahl nach SVG-Grammatik (auch "1.5.5", "-.5", "1e-3", "10px" liest 10).
    mutating func readNumber() -> Double? {
        skipSeparators()
        guard i < s.count else { return nil }
        var j = i
        var neg = false
        if s[j] == 43 || s[j] == 45 { neg = (s[j] == 45); j += 1 }
        var mant = 0.0
        var digits = 0
        while j < s.count, s[j] >= 48, s[j] <= 57 {
            mant = mant * 10 + Double(s[j] - 48)
            j += 1
            digits += 1
        }
        if j < s.count, s[j] == 46 {
            j += 1
            var scale = 0.1
            while j < s.count, s[j] >= 48, s[j] <= 57 {
                mant += Double(s[j] - 48) * scale
                scale /= 10
                j += 1
                digits += 1
            }
        }
        if digits == 0 { return nil }
        if j < s.count, s[j] == 101 || s[j] == 69 {
            var k = j + 1
            var eneg = false
            if k < s.count, s[k] == 43 || s[k] == 45 { eneg = (s[k] == 45); k += 1 }
            var e = 0
            var ed = 0
            while k < s.count, s[k] >= 48, s[k] <= 57 {
                e = e * 10 + Int(s[k] - 48)
                k += 1
                ed += 1
            }
            if ed > 0 {
                mant *= pow(10.0, Double(eneg ? -e : e))
                j = k
            }
        }
        i = j
        return neg ? -mant : mant
    }

    /// Bogen-Flag (genau ein Zeichen 0 oder 1, darf direkt an der nächsten Zahl kleben).
    mutating func readFlag() -> Bool? {
        skipSeparators()
        guard i < s.count else { return nil }
        if s[i] == 48 { i += 1; return false }
        if s[i] == 49 { i += 1; return true }
        return nil
    }
}

enum SVGNum {
    /// "16px", "2.5", "50%" → Zahl (Prozent als Bruchteil).
    static func length(_ raw: String) -> Double? {
        let t = raw.trimmingCharacters(in: .whitespaces)
        if t.isEmpty { return nil }
        if t.hasSuffix("%") {
            if let n = Double(t.dropLast()) { return n / 100 }
            return nil
        }
        var sc = SVGScanner(t)
        return sc.readNumber()
    }
}

// MARK: - Farben

enum SVGColorParser {
    private static let named: [String: SVGColor] = [
        "white": SVGColor(r: 1, g: 1, b: 1, a: 1),
        "black": SVGColor.black,
        "red": SVGColor(r: 1, g: 0, b: 0, a: 1),
        "green": SVGColor(r: 0, g: 0.5, b: 0, a: 1),
        "blue": SVGColor(r: 0, g: 0, b: 1, a: 1),
        "yellow": SVGColor(r: 1, g: 1, b: 0, a: 1),
        "orange": SVGColor(r: 1, g: 0.647, b: 0, a: 1),
        "gray": SVGColor(r: 0.5, g: 0.5, b: 0.5, a: 1),
        "grey": SVGColor(r: 0.5, g: 0.5, b: 0.5, a: 1)
    ]

    static func parse(_ raw: String) -> SVGPaint? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.isEmpty { return nil }
        let l = s.lowercased()
        if l == "none" || l == "transparent" { return SVGPaint.off }
        if l == "currentcolor" { return SVGPaint.currentColor }
        if l.hasPrefix("url(") {
            if let a = s.firstIndex(of: "#"), let b = s.firstIndex(of: ")"), a < b {
                let id = String(s[s.index(after: a)..<b]).trimmingCharacters(in: CharacterSet(charactersIn: "'\" "))
                return SVGPaint.gradient(id)
            }
            return SVGPaint.off
        }
        if l.hasPrefix("#") {
            if let c = hex(String(l.dropFirst())) { return SVGPaint.color(c) }
            return nil
        }
        if l.hasPrefix("rgb") {
            if let c = rgbFunc(l) { return SVGPaint.color(c) }
            return nil
        }
        if let c = named[l] { return SVGPaint.color(c) }
        return nil
    }

    /// Nur Farbe (für stop-color), currentColor zählt als schwarz.
    static func parseColor(_ raw: String) -> SVGColor? {
        guard let p = parse(raw) else { return nil }
        if case .color(let c) = p { return c }
        return nil
    }

    private static func hex(_ h: String) -> SVGColor? {
        var chars = Array(h)
        if chars.count == 3 || chars.count == 4 {
            chars = chars.flatMap { [$0, $0] }
        }
        guard chars.count == 6 || chars.count == 8 else { return nil }
        func comp(_ k: Int) -> Double? {
            guard let v = Int(String(chars[k..<(k + 2)]), radix: 16) else { return nil }
            return Double(v) / 255
        }
        guard let r = comp(0), let g = comp(2), let b = comp(4) else { return nil }
        let a = chars.count == 8 ? (comp(6) ?? 1) : 1
        return SVGColor(r: r, g: g, b: b, a: a)
    }

    private static func rgbFunc(_ l: String) -> SVGColor? {
        guard let a = l.firstIndex(of: "("), let b = l.lastIndex(of: ")"), a < b else { return nil }
        let inner = String(l[l.index(after: a)..<b])
        let parts = inner.split(whereSeparator: { $0 == "," || $0 == " " || $0 == "/" }).map { String($0) }
        guard parts.count >= 3 else { return nil }
        func chan(_ s: String) -> Double? {
            if s.hasSuffix("%") { if let n = Double(s.dropLast()) { return max(0, min(1, n / 100)) }; return nil }
            if let n = Double(s) { return max(0, min(1, n / 255)) }
            return nil
        }
        guard let r = chan(parts[0]), let g = chan(parts[1]), let bl = chan(parts[2]) else { return nil }
        var alpha = 1.0
        if parts.count >= 4 {
            let p = parts[3]
            if p.hasSuffix("%") { alpha = (Double(p.dropLast()) ?? 100) / 100 } else { alpha = Double(p) ?? 1 }
        }
        return SVGColor(r: r, g: g, b: bl, a: max(0, min(1, alpha)))
    }
}

// MARK: - Transform

enum SVGTransformParser {
    static func parse(_ raw: String) -> CGAffineTransform {
        var result = CGAffineTransform.identity
        var rest = Substring(raw)
        while let open = rest.firstIndex(of: "("), let close = rest.firstIndex(of: ")"), open < close {
            let name = rest[rest.startIndex..<open].trimmingCharacters(in: CharacterSet(charactersIn: " ,\n\t"))
            let args = String(rest[rest.index(after: open)..<close])
            var sc = SVGScanner(args)
            var v: [Double] = []
            while let n = sc.readNumber() { v.append(n) }
            var t = CGAffineTransform.identity
            switch name {
            case "matrix":
                if v.count >= 6 { t = CGAffineTransform(a: CGFloat(v[0]), b: CGFloat(v[1]), c: CGFloat(v[2]), d: CGFloat(v[3]), tx: CGFloat(v[4]), ty: CGFloat(v[5])) }
            case "translate":
                if v.count >= 1 { t = CGAffineTransform(translationX: CGFloat(v[0]), y: CGFloat(v.count > 1 ? v[1] : 0)) }
            case "scale":
                if v.count >= 1 { t = CGAffineTransform(scaleX: CGFloat(v[0]), y: CGFloat(v.count > 1 ? v[1] : v[0])) }
            case "rotate":
                if v.count >= 1 {
                    let ang = CGFloat(v[0] * Double.pi / 180)
                    if v.count >= 3 {
                        let cx = CGFloat(v[1]), cy = CGFloat(v[2])
                        t = CGAffineTransform(translationX: -cx, y: -cy)
                            .concatenating(CGAffineTransform(rotationAngle: ang))
                            .concatenating(CGAffineTransform(translationX: cx, y: cy))
                    } else {
                        t = CGAffineTransform(rotationAngle: ang)
                    }
                }
            case "skewX":
                if v.count >= 1 { t = CGAffineTransform(a: 1, b: 0, c: CGFloat(tan(v[0] * Double.pi / 180)), d: 1, tx: 0, ty: 0) }
            case "skewY":
                if v.count >= 1 { t = CGAffineTransform(a: 1, b: CGFloat(tan(v[0] * Double.pi / 180)), c: 0, d: 1, tx: 0, ty: 0) }
            default:
                break
            }
            // SVG: "A B" bedeutet M = A · B, der Punkt wird erst von B bewegt.
            result = t.concatenating(result)
            rest = rest[rest.index(after: close)...]
        }
        return result
    }
}

// MARK: - Pfaddaten

enum SVGPathParser {
    static func parse(_ d: String) -> Path {
        var sc = SVGScanner(d)
        var path = Path()
        var cur = CGPoint.zero
        var start = CGPoint.zero
        var lastC2: CGPoint? = nil
        var lastQ: CGPoint? = nil
        var cmd: UInt8 = 0
        var guardCount = 0

        while true {
            sc.skipSeparators()
            if sc.atEnd { break }
            guardCount += 1
            if guardCount > 200_000 { break }
            let ch = sc.s[sc.i]
            let isLetter = (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122)
            if isLetter {
                cmd = ch
                sc.i += 1
            } else if cmd == 0 {
                break
            }
            let rel = cmd >= 97
            let up = rel ? cmd - 32 : cmd
            let ox = rel ? cur.x : 0
            let oy = rel ? cur.y : 0

            switch up {
            case 77: // M
                guard let x = sc.readNumber(), let y = sc.readNumber() else { return path }
                let p = CGPoint(x: ox + CGFloat(x), y: oy + CGFloat(y))
                path.move(to: p)
                cur = p; start = p; lastC2 = nil; lastQ = nil
                cmd = rel ? 108 : 76
            case 76: // L
                guard let x = sc.readNumber(), let y = sc.readNumber() else { return path }
                let p = CGPoint(x: ox + CGFloat(x), y: oy + CGFloat(y))
                path.addLine(to: p)
                cur = p; lastC2 = nil; lastQ = nil
            case 72: // H
                guard let x = sc.readNumber() else { return path }
                let p = CGPoint(x: ox + CGFloat(x), y: cur.y)
                path.addLine(to: p)
                cur = p; lastC2 = nil; lastQ = nil
            case 86: // V
                guard let y = sc.readNumber() else { return path }
                let p = CGPoint(x: cur.x, y: oy + CGFloat(y))
                path.addLine(to: p)
                cur = p; lastC2 = nil; lastQ = nil
            case 67: // C
                guard let x1 = sc.readNumber(), let y1 = sc.readNumber(), let x2 = sc.readNumber(), let y2 = sc.readNumber(),
                      let x = sc.readNumber(), let y = sc.readNumber() else { return path }
                let c1 = CGPoint(x: ox + CGFloat(x1), y: oy + CGFloat(y1))
                let c2 = CGPoint(x: ox + CGFloat(x2), y: oy + CGFloat(y2))
                let p = CGPoint(x: ox + CGFloat(x), y: oy + CGFloat(y))
                path.addCurve(to: p, control1: c1, control2: c2)
                cur = p; lastC2 = c2; lastQ = nil
            case 83: // S
                guard let x2 = sc.readNumber(), let y2 = sc.readNumber(), let x = sc.readNumber(), let y = sc.readNumber() else { return path }
                let c1: CGPoint
                if let l = lastC2 { c1 = CGPoint(x: 2 * cur.x - l.x, y: 2 * cur.y - l.y) } else { c1 = cur }
                let c2 = CGPoint(x: ox + CGFloat(x2), y: oy + CGFloat(y2))
                let p = CGPoint(x: ox + CGFloat(x), y: oy + CGFloat(y))
                path.addCurve(to: p, control1: c1, control2: c2)
                cur = p; lastC2 = c2; lastQ = nil
            case 81: // Q
                guard let x1 = sc.readNumber(), let y1 = sc.readNumber(), let x = sc.readNumber(), let y = sc.readNumber() else { return path }
                let c = CGPoint(x: ox + CGFloat(x1), y: oy + CGFloat(y1))
                let p = CGPoint(x: ox + CGFloat(x), y: oy + CGFloat(y))
                path.addQuadCurve(to: p, control: c)
                cur = p; lastQ = c; lastC2 = nil
            case 84: // T
                guard let x = sc.readNumber(), let y = sc.readNumber() else { return path }
                let c: CGPoint
                if let l = lastQ { c = CGPoint(x: 2 * cur.x - l.x, y: 2 * cur.y - l.y) } else { c = cur }
                let p = CGPoint(x: ox + CGFloat(x), y: oy + CGFloat(y))
                path.addQuadCurve(to: p, control: c)
                cur = p; lastQ = c; lastC2 = nil
            case 65: // A
                guard let rx = sc.readNumber(), let ry = sc.readNumber(), let rot = sc.readNumber(),
                      let large = sc.readFlag(), let sweep = sc.readFlag(),
                      let x = sc.readNumber(), let y = sc.readNumber() else { return path }
                let p = CGPoint(x: ox + CGFloat(x), y: oy + CGFloat(y))
                addArc(&path, from: cur, rx: rx, ry: ry, rotation: rot, large: large, sweep: sweep, to: p)
                cur = p; lastC2 = nil; lastQ = nil
            case 90: // Z
                path.closeSubpath()
                cur = start; lastC2 = nil; lastQ = nil
                cmd = 0
            default:
                // unbekannter Befehl: überspringen
                cmd = 0
            }
        }
        return path
    }

    /// Elliptischer Bogen (Endpunkt-Form) als kubische Kurven (W3C-Implementierungshinweise F.6.5).
    static func addArc(_ path: inout Path, from p0: CGPoint, rx rxIn: Double, ry ryIn: Double, rotation: Double,
                       large: Bool, sweep: Bool, to p1: CGPoint) {
        var rx = abs(rxIn)
        var ry = abs(ryIn)
        if p0 == p1 { return }
        if rx < 1e-9 || ry < 1e-9 {
            path.addLine(to: p1)
            return
        }
        let phi = rotation * Double.pi / 180
        let cosPhi = cos(phi), sinPhi = sin(phi)
        let dx2 = Double(p0.x - p1.x) / 2
        let dy2 = Double(p0.y - p1.y) / 2
        let x1p = cosPhi * dx2 + sinPhi * dy2
        let y1p = -sinPhi * dx2 + cosPhi * dy2
        let lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
        if lambda > 1 {
            let s = sqrt(lambda)
            rx *= s
            ry *= s
        }
        let rx2 = rx * rx, ry2 = ry * ry
        let num = rx2 * ry2 - rx2 * y1p * y1p - ry2 * x1p * x1p
        let den = rx2 * y1p * y1p + ry2 * x1p * x1p
        var coef = den == 0 ? 0 : sqrt(max(0, num / den))
        if large == sweep { coef = -coef }
        let cxp = coef * (rx * y1p / ry)
        let cyp = coef * (-(ry * x1p / rx))
        let cx = cosPhi * cxp - sinPhi * cyp + Double(p0.x + p1.x) / 2
        let cy = sinPhi * cxp + cosPhi * cyp + Double(p0.y + p1.y) / 2
        let theta1 = atan2((y1p - cyp) / ry, (x1p - cxp) / rx)
        let ux = (x1p - cxp) / rx, uy = (y1p - cyp) / ry
        let vx = (-x1p - cxp) / rx, vy = (-y1p - cyp) / ry
        var dtheta = atan2(ux * vy - uy * vx, ux * vx + uy * vy)
        if !sweep && dtheta > 0 { dtheta -= 2 * Double.pi }
        if sweep && dtheta < 0 { dtheta += 2 * Double.pi }
        let segs = max(1, Int(ceil(abs(dtheta) / (Double.pi / 2) - 1e-9)))
        let delta = dtheta / Double(segs)
        let t = 4.0 / 3.0 * tan(delta / 4)
        var th = theta1
        func map(_ x: Double, _ y: Double) -> CGPoint {
            return CGPoint(x: cx + rx * x * cosPhi - ry * y * sinPhi, y: cy + rx * x * sinPhi + ry * y * cosPhi)
        }
        for _ in 0..<segs {
            let c1 = cos(th), s1 = sin(th)
            let c2 = cos(th + delta), s2 = sin(th + delta)
            let e1 = map(c1 - t * s1, s1 + t * c1)
            let e2 = map(c2 + t * s2, s2 - t * c2)
            let e3 = map(c2, s2)
            path.addCurve(to: e3, control1: e1, control2: e2)
            th += delta
        }
    }
}

// MARK: - Exaktes Umgebungsrechteck

extension Path {
    /// Enges Umgebungsrechteck wie `getBBox()` im Browser: bei Kurven zählen die Extrempunkte der Kurve,
    /// nicht die Kontrollpunkte. (Ob `Path.boundingRect` Kontrollpunkte mitzählt, ist nicht eindeutig
    /// dokumentiert; der Drehpunkt der Zustands-Transformationen und die Verlaufsflächen hängen davon ab.)
    var tightBounds: CGRect {
        var minX = CGFloat.infinity, minY = CGFloat.infinity
        var maxX = -CGFloat.infinity, maxY = -CGFloat.infinity
        var cur = CGPoint.zero
        var seen = false

        func add(_ p: CGPoint) {
            seen = true
            if p.x < minX { minX = p.x }
            if p.x > maxX { maxX = p.x }
            if p.y < minY { minY = p.y }
            if p.y > maxY { maxY = p.y }
        }
        /// Nullstellen der Ableitung einer kubischen Bézier-Koordinate, im offenen Bereich (0, 1).
        func cubicRoots(_ p0: CGFloat, _ c1: CGFloat, _ c2: CGFloat, _ p3: CGFloat) -> [CGFloat] {
            let a = -p0 + 3 * c1 - 3 * c2 + p3
            let b = 2 * (p0 - 2 * c1 + c2)
            let c = c1 - p0
            var roots: [CGFloat] = []
            if abs(a) < 1e-12 {
                if abs(b) > 1e-12 { roots.append(-c / b) }
            } else {
                let disc = b * b - 4 * a * c
                if disc >= 0 {
                    let q = disc.squareRoot()
                    roots.append((-b + q) / (2 * a))
                    roots.append((-b - q) / (2 * a))
                }
            }
            return roots.filter { $0 > 0 && $0 < 1 }
        }
        func cubicAt(_ t: CGFloat, _ p0: CGFloat, _ c1: CGFloat, _ c2: CGFloat, _ p3: CGFloat) -> CGFloat {
            let u = 1 - t
            return u * u * u * p0 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * p3
        }

        forEach { element in
            switch element {
            case .move(let p):
                add(p); cur = p
            case .line(let p):
                add(cur); add(p); cur = p
            case .quadCurve(let p, let c):
                // Quadratische Kurve als kubische schreiben, dann wie oben behandeln.
                let c1 = CGPoint(x: cur.x + 2.0 / 3.0 * (c.x - cur.x), y: cur.y + 2.0 / 3.0 * (c.y - cur.y))
                let c2 = CGPoint(x: p.x + 2.0 / 3.0 * (c.x - p.x), y: p.y + 2.0 / 3.0 * (c.y - p.y))
                add(cur); add(p)
                for t in cubicRoots(cur.x, c1.x, c2.x, p.x) {
                    add(CGPoint(x: cubicAt(t, cur.x, c1.x, c2.x, p.x), y: cubicAt(t, cur.y, c1.y, c2.y, p.y)))
                }
                for t in cubicRoots(cur.y, c1.y, c2.y, p.y) {
                    add(CGPoint(x: cubicAt(t, cur.x, c1.x, c2.x, p.x), y: cubicAt(t, cur.y, c1.y, c2.y, p.y)))
                }
                cur = p
            case .curve(let p, let c1, let c2):
                add(cur); add(p)
                for t in cubicRoots(cur.x, c1.x, c2.x, p.x) {
                    add(CGPoint(x: cubicAt(t, cur.x, c1.x, c2.x, p.x), y: cubicAt(t, cur.y, c1.y, c2.y, p.y)))
                }
                for t in cubicRoots(cur.y, c1.y, c2.y, p.y) {
                    add(CGPoint(x: cubicAt(t, cur.x, c1.x, c2.x, p.x), y: cubicAt(t, cur.y, c1.y, c2.y, p.y)))
                }
                cur = p
            case .closeSubpath:
                break
            }
        }
        if !seen { return .zero }
        return CGRect(x: minX, y: minY, width: maxX - minX, height: maxY - minY)
    }
}
