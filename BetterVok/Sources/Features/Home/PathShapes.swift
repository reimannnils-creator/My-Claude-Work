import SwiftUI

// ============================================================================
// Formen der Pfad-Landschaft: Hügel, Weg, Bäume.
// ============================================================================

/// Hügel (hm-art, viewBox 400×150, „none“-Streckung).
struct HillShape: Shape {
    var second = false
    func path(in rect: CGRect) -> Path {
        func p(_ x: Double, _ y: Double) -> CGPoint { return CGPoint(x: rect.minX + CGFloat(x / 400) * rect.width, y: rect.minY + CGFloat(y / 150) * rect.height) }
        var path = Path()
        if !second {
            path.move(to: p(0, 150))
            path.addLine(to: p(0, 92))
            path.addCurve(to: p(200, 96), control1: p(70, 60), control2: p(130, 78))
            path.addCurve(to: p(400, 70), control1: p(270, 114), control2: p(330, 104))
            path.addLine(to: p(400, 150))
        } else {
            path.move(to: p(0, 150))
            path.addLine(to: p(0, 120))
            path.addCurve(to: p(230, 124), control1: p(80, 100), control2: p(150, 116))
            path.addCurve(to: p(400, 104), control1: p(310, 132), control2: p(340, 118))
            path.addLine(to: p(400, 150))
        }
        path.closeSubpath()
        return path
    }
}

/// Weg durch die Knoten (pathD aus learn.js): weiche Kurven mit senkrechten Tangenten. Punkte in Prozent.
struct WindingPath: Shape {
    var points: [CGPoint]       // 0...100
    var upTo: Int

    func path(in rect: CGRect) -> Path {
        var path = Path()
        guard points.count >= 2, upTo >= 1 else { return path }
        func map(_ p: CGPoint) -> CGPoint { return CGPoint(x: rect.minX + p.x / 100 * rect.width, y: rect.minY + p.y / 100 * rect.height) }
        path.move(to: map(points[0]))
        var k = 1
        let last = min(upTo, points.count - 1)
        while k <= last {
            let a = points[k - 1]
            let b = points[k]
            let c = (a.y + b.y) / 2
            path.addCurve(to: map(b), control1: map(CGPoint(x: a.x, y: c)), control2: map(CGPoint(x: b.x, y: c)))
            k += 1
        }
        return path
    }
}

/// Kiefer oder Busch (viewBox −15 −44 30 46).
struct TreeShape: Shape {
    var bush: Bool
    func path(in rect: CGRect) -> Path {
        func p(_ x: Double, _ y: Double) -> CGPoint {
            return CGPoint(x: rect.minX + CGFloat((x + 15) / 30) * rect.width, y: rect.minY + CGFloat((y + 44) / 46) * rect.height)
        }
        func r(_ v: Double) -> CGFloat { return CGFloat(v / 30) * rect.width }
        var path = Path()
        if bush {
            path.addRoundedRect(in: CGRect(x: p(-2.5, -14).x, y: p(-2.5, -14).y, width: r(5), height: r(14)), cornerSize: CGSize(width: r(2), height: r(2)))
            for c in [(-8.0, -22.0, 9.0), (8.0, -22.0, 9.0), (0.0, -31.0, 11.0)] {
                let o = p(c.0, c.1)
                path.addEllipse(in: CGRect(x: o.x - r(c.2), y: o.y - r(c.2), width: r(c.2) * 2, height: r(c.2) * 2))
            }
        } else {
            let pts: [(Double, Double)] = [(0, -40), (10, -22), (5, -22), (13, -8), (3, -8), (3, 0), (-3, 0), (-3, -8), (-13, -8), (-5, -22), (-10, -22)]
            path.move(to: p(pts[0].0, pts[0].1))
            for q in pts.dropFirst() { path.addLine(to: p(q.0, q.1)) }
            path.closeSubpath()
        }
        return path
    }
}
