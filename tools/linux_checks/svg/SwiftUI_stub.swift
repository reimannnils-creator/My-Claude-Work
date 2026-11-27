import Foundation
public enum CGLineCap: Int32 { case butt = 0, round, square }
public enum CGLineJoin: Int32 { case miter = 0, round, bevel }
public struct Color: Equatable {
    public enum RGBColorSpace { case sRGB, sRGBLinear, displayP3 }
    public var red: Double, green: Double, blue: Double, opacity: Double
    public init(_ cs: RGBColorSpace, red: Double, green: Double, blue: Double, opacity: Double = 1) { self.red = red; self.green = green; self.blue = blue; self.opacity = opacity }
    public static let black = Color(.sRGB, red: 0, green: 0, blue: 0)
}
public struct Path {
    public enum Element { case move(to: CGPoint), line(to: CGPoint), quadCurve(to: CGPoint, control: CGPoint), curve(to: CGPoint, control1: CGPoint, control2: CGPoint), closeSubpath }
    public private(set) var elements: [Element] = []
    public init() {}
    public init(_ rect: CGRect) { move(to: CGPoint(x: rect.minX, y: rect.minY)); addLine(to: CGPoint(x: rect.maxX, y: rect.minY)); addLine(to: CGPoint(x: rect.maxX, y: rect.maxY)); addLine(to: CGPoint(x: rect.minX, y: rect.maxY)); closeSubpath() }
    public init(ellipseIn r: CGRect) {
        let k = 0.5522847498, cx = r.midX, cy = r.midY, rx = r.width / 2, ry = r.height / 2
        move(to: CGPoint(x: cx + rx, y: cy))
        addCurve(to: CGPoint(x: cx, y: cy + ry), control1: CGPoint(x: cx + rx, y: cy + k * ry), control2: CGPoint(x: cx + k * rx, y: cy + ry))
        addCurve(to: CGPoint(x: cx - rx, y: cy), control1: CGPoint(x: cx - k * rx, y: cy + ry), control2: CGPoint(x: cx - rx, y: cy + k * ry))
        addCurve(to: CGPoint(x: cx, y: cy - ry), control1: CGPoint(x: cx - rx, y: cy - k * ry), control2: CGPoint(x: cx - k * rx, y: cy - ry))
        addCurve(to: CGPoint(x: cx + rx, y: cy), control1: CGPoint(x: cx + k * rx, y: cy - ry), control2: CGPoint(x: cx + rx, y: cy - k * ry))
        closeSubpath()
    }
    public init(roundedRect r: CGRect, cornerSize s: CGSize) {
        let k = 0.5522847498, rx = s.width, ry = s.height
        move(to: CGPoint(x: r.minX + rx, y: r.minY))
        addLine(to: CGPoint(x: r.maxX - rx, y: r.minY))
        addCurve(to: CGPoint(x: r.maxX, y: r.minY + ry), control1: CGPoint(x: r.maxX - rx + k * rx, y: r.minY), control2: CGPoint(x: r.maxX, y: r.minY + ry - k * ry))
        addLine(to: CGPoint(x: r.maxX, y: r.maxY - ry))
        addCurve(to: CGPoint(x: r.maxX - rx, y: r.maxY), control1: CGPoint(x: r.maxX, y: r.maxY - ry + k * ry), control2: CGPoint(x: r.maxX - rx + k * rx, y: r.maxY))
        addLine(to: CGPoint(x: r.minX + rx, y: r.maxY))
        addCurve(to: CGPoint(x: r.minX, y: r.maxY - ry), control1: CGPoint(x: r.minX + rx - k * rx, y: r.maxY), control2: CGPoint(x: r.minX, y: r.maxY - ry + k * ry))
        addLine(to: CGPoint(x: r.minX, y: r.minY + ry))
        addCurve(to: CGPoint(x: r.minX + rx, y: r.minY), control1: CGPoint(x: r.minX, y: r.minY + ry - k * ry), control2: CGPoint(x: r.minX + rx - k * rx, y: r.minY))
        closeSubpath()
    }
    public var isEmpty: Bool { elements.isEmpty }
    public func forEach(_ body: (Element) -> Void) { for e in elements { body(e) } }
    public var boundingRect: CGRect {
        var pts: [CGPoint] = []
        for e in elements { switch e { case .move(let p), .line(let p): pts.append(p); case .quadCurve(let p, let c): pts += [p, c]; case .curve(let p, let a, let b): pts += [p, a, b]; case .closeSubpath: break } }
        guard let f = pts.first else { return .zero }
        var minX = f.x, maxX = f.x, minY = f.y, maxY = f.y
        for p in pts { minX = min(minX, p.x); maxX = max(maxX, p.x); minY = min(minY, p.y); maxY = max(maxY, p.y) }
        return CGRect(x: minX, y: minY, width: maxX - minX, height: maxY - minY)
    }
    public mutating func move(to p: CGPoint) { elements.append(.move(to: p)) }
    public mutating func addLine(to p: CGPoint) { elements.append(.line(to: p)) }
    public mutating func addQuadCurve(to p: CGPoint, control c: CGPoint) { elements.append(.quadCurve(to: p, control: c)) }
    public mutating func addCurve(to p: CGPoint, control1 a: CGPoint, control2 b: CGPoint) { elements.append(.curve(to: p, control1: a, control2: b)) }
    public mutating func closeSubpath() { elements.append(.closeSubpath) }
    public mutating func addPath(_ p: Path, transform t: CGAffineTransform = .identity) { elements += p.applying(t).elements }
    public func applying(_ t: CGAffineTransform) -> Path {
        var o = Path()
        for e in elements { switch e {
            case .move(let p): o.move(to: p.applying(t)); case .line(let p): o.addLine(to: p.applying(t))
            case .quadCurve(let p, let c): o.addQuadCurve(to: p.applying(t), control: c.applying(t))
            case .curve(let p, let a, let b): o.addCurve(to: p.applying(t), control1: a.applying(t), control2: b.applying(t))
            case .closeSubpath: o.closeSubpath() } }
        return o
    }
}

// --- CoreGraphics-Teile, die Linux-Foundation nicht hat (Semantik wie Apple: concatenating = zuerst self, dann t2)
public struct CGAffineTransform: Equatable {
    public var a: CGFloat, b: CGFloat, c: CGFloat, d: CGFloat, tx: CGFloat, ty: CGFloat
    public init(a: CGFloat, b: CGFloat, c: CGFloat, d: CGFloat, tx: CGFloat, ty: CGFloat) { self.a = a; self.b = b; self.c = c; self.d = d; self.tx = tx; self.ty = ty }
    public init(translationX x: CGFloat, y: CGFloat) { self.init(a: 1, b: 0, c: 0, d: 1, tx: x, ty: y) }
    public init(scaleX x: CGFloat, y: CGFloat) { self.init(a: x, b: 0, c: 0, d: y, tx: 0, ty: 0) }
    public init(rotationAngle t: CGFloat) { self.init(a: cos(t), b: sin(t), c: -sin(t), d: cos(t), tx: 0, ty: 0) }
    public static let identity = CGAffineTransform(a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0)
    public func concatenating(_ t2: CGAffineTransform) -> CGAffineTransform {
        CGAffineTransform(a: a * t2.a + b * t2.c, b: a * t2.b + b * t2.d, c: c * t2.a + d * t2.c, d: c * t2.b + d * t2.d,
                          tx: tx * t2.a + ty * t2.c + t2.tx, ty: tx * t2.b + ty * t2.d + t2.ty)
    }
}
public extension CGPoint { func applying(_ t: CGAffineTransform) -> CGPoint { CGPoint(x: t.a * x + t.c * y + t.tx, y: t.b * x + t.d * y + t.ty) } }
public extension CGRect {
    func applying(_ t: CGAffineTransform) -> CGRect {
        if isNull { return self }
        let ps = [CGPoint(x: minX, y: minY), CGPoint(x: maxX, y: minY), CGPoint(x: maxX, y: maxY), CGPoint(x: minX, y: maxY)].map { $0.applying(t) }
        let xs = ps.map { $0.x }, ys = ps.map { $0.y }
        return CGRect(x: xs.min()!, y: ys.min()!, width: xs.max()! - xs.min()!, height: ys.max()! - ys.min()!)
    }
}
