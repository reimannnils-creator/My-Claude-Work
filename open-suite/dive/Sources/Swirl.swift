import AppKit
import os

/// Der Wirbel um den Zeiger: vier dünne Arme, innen und außen gerade geschnitten.
/// Gerechnet wird in den Einheiten des Entwurfs (Radius 130), `scale` macht daraus Punkte.
struct Arm {
    static let scale: CGFloat = 0.35
    static let all = (0..<4).map { Arm(start: -150 + 90 * CGFloat($0), radius: 130 * scale, width: 0.05) }

    private var mid: [CGPoint] = [], left: [CGPoint] = [], right: [CGPoint] = [], along: [CGFloat] = []

    /// `width`: halbe Breite im Verhältnis zum Radius.
    init(start: CGFloat, radius: CGFloat, width: CGFloat, inner: CGFloat = 0.56, sweep: CGFloat = 150) {
        let n = 72
        var half: [CGFloat] = []
        for i in 0...n {
            let u = CGFloat(i) / CGFloat(n), t = (start + sweep * u) * .pi / 180
            // Die Außenkante folgt einem abgerundeten Quadrat.
            let square = pow(pow(abs(cos(t)), 4.6) + pow(abs(sin(t)), 4.6), -1 / 4.6)
            let m = 1 + (square - 1) * min(1, u * 1.5)
            let h = radius * width * (0.42 + 0.58 * pow(max(0, sin(.pi * (0.22 + 0.78 * u))), 0.8))
            let r = (radius * (inner + (1 - inner) * pow(u, 0.92)) - h) * m
            mid.append(CGPoint(x: r * cos(t), y: -r * sin(t))) // AppKit zählt nach oben
            half.append(h)
        }
        var length: CGFloat = 0
        for i in 0...n {
            let a = mid[max(i - 1, 0)], b = mid[min(i + 1, n)], d = hypot(b.x - a.x, b.y - a.y)
            let nx = (b.y - a.y) / d * half[i], ny = -(b.x - a.x) / d * half[i], p = mid[i]
            left.append(CGPoint(x: p.x + nx, y: p.y + ny)); right.append(CGPoint(x: p.x - nx, y: p.y - ny))
            if i > 0 { length += hypot(p.x - mid[i - 1].x, p.y - mid[i - 1].y) }
            along.append(length)
        }
        along = along.map { $0 / length }
    }

    var tip: CGPoint { mid.last! }
    var root: CGPoint { mid.first! }

    /// Ein Stück des Arms, von `a` bis `b` (0 innen, 1 außen), mit geraden Enden.
    func add(to path: CGMutablePath, from a: CGFloat = 0, to b: CGFloat = 1) {
        let a = max(0, a), b = min(1, b)
        guard b - a > 0.001 else { return }
        func at(_ s: CGFloat) -> (CGPoint, CGPoint) {
            let i = min(max(along.firstIndex { $0 >= s } ?? along.count - 1, 1), along.count - 1)
            let f = (s - along[i - 1]) / (along[i] - along[i - 1])
            func mix(_ p: [CGPoint]) -> CGPoint { CGPoint(x: p[i - 1].x + (p[i].x - p[i - 1].x) * f, y: p[i - 1].y + (p[i].y - p[i - 1].y) * f) }
            return (mix(left), mix(right))
        }
        let first = at(a), last = at(b), inside = along.indices.filter { along[$0] > a && along[$0] < b }
        path.addLines(between: [first.0] + inside.map { left[$0] } + [last.0, last.1] + inside.reversed().map { right[$0] } + [first.1])
        path.closeSubpath()
    }
}

// Aussehen, einmal festgelegt:
// Wirkung: klar, flink, wie Wasser.
// Vier Blautöne von #B4F0FE bis #0D7FB0 (Arme), Weiß mit Rand #0B6BA6 (Zeiger),
// Tiefblau #0A3566 (Schrift), Hellblau #E2F4FF (Textblase).
// Schrift: SF Rounded, 13 pt. Eine einzige Schattenart.
enum Paint {
    static func rgb(_ hex: UInt32, _ a: CGFloat = 1) -> CGColor {
        CGColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: a)
    }
    static let ink = rgb(0x0A3566)
    static let bubble = rgb(0xE2F4FF)
    static let shade = rgb(0x06264A, 0.34)
    private static let blue: [(UInt32, UInt32)] = [(0x7AE7FF, 0x0DBBE9), (0x26DBFE, 0x139BCD), (0xB4F0FE, 0x13CAF4), (0x13CAF4, 0x0D7FB0)] // außen, innen
    private static let gray: [(UInt32, UInt32)] = [(0xE3E9EE, 0xA9B5C0), (0xCDD6DE, 0x8E9BA8), (0xEEF2F5, 0xB4BFC9), (0xB9C4CE, 0x7C8A97)]

    static func canvas(_ size: CGSize, scale: CGFloat, _ draw: (CGContext) -> Void) -> CGImage {
        let c = CGContext(data: nil, width: Int(size.width * scale), height: Int(size.height * scale), bitsPerComponent: 8, bytesPerRow: 0,
                          space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        c.scaleBy(x: scale, y: scale)
        draw(c)
        return c.makeImage()!
    }

    /// Die vier Arme. Angehalten sind sie grau.
    static func arms(paused: Bool, side: CGFloat, scale: CGFloat = 4) -> CGImage {
        canvas(CGSize(width: side, height: side), scale: scale) { c in
            c.translateBy(x: side / 2, y: side / 2)
            c.setShadow(offset: .zero, blur: 4 * scale, color: shade)
            c.beginTransparencyLayer(auxiliaryInfo: nil)
            for (arm, tone) in zip(Arm.all, paused ? gray : blue) {
                let p = CGMutablePath()
                arm.add(to: p)
                c.saveGState()
                c.addPath(p); c.clip()
                let g = CGGradient(colorsSpace: nil, colors: [rgb(tone.0), rgb(tone.1)] as CFArray, locations: [0, 1])!
                c.drawLinearGradient(g, start: arm.tip, end: arm.root, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
                c.restoreGState()
            }
            c.endTransparencyLayer()
        }
    }

    /// Vieleck mit weichen Ecken.
    static func soft(_ pts: [CGPoint], _ radii: [CGFloat]) -> CGPath {
        let p = CGMutablePath(), n = pts.count
        for i in 0..<n {
            let v = pts[i]
            func toward(_ o: CGPoint) -> CGPoint {
                let half = hypot(o.x - v.x, o.y - v.y) / 2, d = min(radii[i] * 1.3, half * 0.9) / (half * 2)
                return CGPoint(x: v.x + (o.x - v.x) * d, y: v.y + (o.y - v.y) * d)
            }
            func pull(_ q: CGPoint) -> CGPoint { CGPoint(x: q.x + (v.x - q.x) * 0.62, y: q.y + (v.y - q.y) * 0.62) }
            let a = toward(pts[(i + n - 1) % n]), b = toward(pts[(i + 1) % n])
            if i == 0 { p.move(to: a) } else { p.addLine(to: a) }
            p.addCurve(to: b, control1: pull(a), control2: pull(b))
        }
        p.closeSubpath()
        return p
    }

    /// Wo die Zeigerspitze sitzt, gemessen von der Mitte des Rings.
    static let tip = CGPoint(x: -15 * Arm.scale, y: 19 * Arm.scale)
    private static let arrow = soft([(0, 0), (52, 20), (26, 28), (18, 54)].map { (x: CGFloat, y: CGFloat) in
        CGPoint(x: tip.x + x * 1.05 * Arm.scale, y: tip.y - y * 1.05 * Arm.scale) }, [5, 7, 4, 7].map { $0 * 1.05 * Arm.scale })
    private static let play = soft([(-6, 7.4), (8, 0), (-6, -7.4)].map { CGPoint(x: $0.0, y: $0.1) }, [2, 2, 2])

    /// Weiß mit Rand, darum auf hellem und dunklem Grund zu sehen. Angehalten wird daraus ein Startzeichen.
    static func glyph(paused: Bool, side: CGFloat, scale: CGFloat = 4) -> CGImage {
        canvas(CGSize(width: side, height: side), scale: scale) { c in
            c.translateBy(x: side / 2, y: side / 2)
            c.setLineJoin(.round); c.setLineWidth(9 * Arm.scale)
            c.setStrokeColor(paused ? rgb(0x5C6B79) : rgb(0x0B6BA6)); c.setFillColor(rgb(0xFFFFFF))
            c.saveGState()
            c.setShadow(offset: .zero, blur: 4 * scale, color: shade)
            c.addPath(paused ? play : arrow); c.strokePath()
            c.restoreGState()
            c.addPath(paused ? play : arrow); c.fillPath()
        }
    }

    /// Weiches weißes Licht, in der Mitte am hellsten.
    static func glow(side: CGFloat, scale: CGFloat = 3) -> CGImage {
        canvas(CGSize(width: side, height: side), scale: scale) { c in
            let mid = CGPoint(x: side / 2, y: side / 2), stops: [(CGFloat, CGFloat)] = [(0, 0.95), (0.22, 0.82), (0.45, 0.44), (0.7, 0.14), (0.88, 0.03), (1, 0)]
            let g = CGGradient(colorsSpace: nil, colors: stops.map { rgb(0xFFFFFF, $0.1) } as CFArray, locations: stops.map(\.0))!
            c.drawRadialGradient(g, startCenter: mid, startRadius: 0, endCenter: mid, endRadius: side / 2, options: [])
        }
    }

    /// Kleines Zeichen für die Menüleiste: gedrehte Rahmen ineinander, wie das App-Icon.
    static func menu(_ c: CGContext, _ side: CGFloat) {
        c.translateBy(x: side / 2, y: side / 2); c.scaleBy(x: side / 18, y: side / 18)
        c.setStrokeColor(.black); c.setFillColor(.black)
        func frame(_ r: CGFloat, _ turn: CGFloat, _ line: CGFloat?) {
            c.saveGState(); c.rotate(by: turn)
            c.addPath(CGPath(roundedRect: CGRect(x: -r, y: -r, width: r * 2, height: r * 2), cornerWidth: r * 0.44, cornerHeight: r * 0.44, transform: nil))
            if let line { c.setLineWidth(line); c.strokePath() } else { c.fillPath() }
            c.restoreGState()
        }
        frame(6.9, 0.16, 1.5); frame(4.1, 0.55, 1.3); frame(1.7, 0.95, nil)
    }
}

/// Solange Dive die Maus führt, ist statt des Systemzeigers der eigene zu sehen.
/// Beim ersten Berühren ist deiner sofort wieder da, auch wenn die App gerade rechnet.
enum SystemPointer {
    private typealias Connection = @convention(c) () -> Int32
    private typealias SetProperty = @convention(c) (Int32, Int32, CFString, CFTypeRef) -> Int32
    private static let hidden = OSAllocatedUnfairLock(initialState: false)

    /// macOS erlaubt das Ausblenden sonst nur der vorderen App. Fehlt die Funktion, bleibt der normale Zeiger.
    private static let allowed: Bool = {
        guard let a = dlsym(dlopen(nil, RTLD_NOW), "CGSMainConnectionID"), let b = dlsym(dlopen(nil, RTLD_NOW), "CGSSetConnectionProperty") else { return false }
        let me = unsafeBitCast(a, to: Connection.self)()
        return unsafeBitCast(b, to: SetProperty.self)(me, me, "SetsCursorInBackground" as CFString, kCFBooleanTrue) == 0
    }()

    static var isHidden: Bool { hidden.withLock { $0 } }
    @discardableResult
    static func hide() -> Bool {
        guard allowed else { return false }
        return hidden.withLock { h in
            if !h { h = CGDisplayHideCursor(CGMainDisplayID()) == .success }
            return h
        }
    }
    static func show() { hidden.withLock { h in if h { CGDisplayShowCursor(CGMainDisplayID()); h = false } } }
}
