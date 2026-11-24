import SwiftUI

// MARK: - SVG-Pfad (nur absolute M, L, Q, C, Z)

/// Kleiner Parser für die Pfade des Igel-Entwurfs (Koordinaten wie in der SVG-Vorlage).
enum SVGPath {
    static func make(_ d: String, map: (CGFloat, CGFloat) -> CGPoint) -> Path {
        let tokens = tokenize(d)
        var path = Path()
        var i = 0
        var cmd: Character = "M"

        func number() -> CGFloat {
            guard i < tokens.count else { return 0 }
            let value = Double(tokens[i]) ?? 0
            i += 1
            return CGFloat(value)
        }

        while i < tokens.count {
            if let first = tokens[i].first, first.isLetter {
                cmd = first
                i += 1
                if cmd == "Z" { path.closeSubpath() }
                continue
            }
            switch cmd {
            case "M":
                let x = number(); let y = number()
                path.move(to: map(x, y))
                cmd = "L"
            case "L":
                let x = number(); let y = number()
                path.addLine(to: map(x, y))
            case "Q":
                let cx = number(); let cy = number()
                let x = number(); let y = number()
                path.addQuadCurve(to: map(x, y), control: map(cx, cy))
            case "C":
                let c1x = number(); let c1y = number()
                let c2x = number(); let c2y = number()
                let x = number(); let y = number()
                path.addCurve(to: map(x, y), control1: map(c1x, c1y), control2: map(c2x, c2y))
            default:
                i += 1
            }
        }
        return path
    }

    private static func tokenize(_ d: String) -> [String] {
        var out: [String] = []
        var cur = ""
        func flush() {
            if !cur.isEmpty { out.append(cur); cur = "" }
        }
        for ch in d {
            if ch.isLetter {
                flush()
                out.append(String(ch))
            } else if ch == " " || ch == "," || ch == "\n" {
                flush()
            } else if ch == "-" {
                flush()
                cur = "-"
            } else {
                cur.append(ch)
            }
        }
        flush()
        return out
    }
}

// MARK: - Piks, der Igel

private enum PiksPart {
    case foot, body, spines, ear, earInner, eye, eyeHappy, eyeShine, nose, cheek
}

/// Koordinaten des Entwurfs (x 10...510, y 100...416) auf ein Rechteck abbilden.
private struct PiksFrame {
    let s: CGFloat
    let ox: CGFloat
    let oy: CGFloat

    init(_ rect: CGRect) {
        let scale = min(rect.width / 500, rect.height / 316)
        s = scale
        ox = rect.minX + (rect.width - 500 * scale) / 2 - 10 * scale
        oy = rect.minY + (rect.height - 316 * scale) / 2 - 100 * scale
    }

    func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
        CGPoint(x: ox + x * s, y: oy + y * s)
    }

    func ellipse(cx: CGFloat, cy: CGFloat, rx: CGFloat, ry: CGFloat, degrees: CGFloat) -> Path {
        let base = Path(ellipseIn: CGRect(x: -rx * s, y: -ry * s, width: 2 * rx * s, height: 2 * ry * s))
        let center = pt(cx, cy)
        let rotate = CGAffineTransform(rotationAngle: degrees * CGFloat.pi / 180)
        let move = CGAffineTransform(translationX: center.x, y: center.y)
        return base.applying(rotate.concatenating(move))
    }
}

private struct PiksPartShape: Shape {
    let part: PiksPart

    func path(in rect: CGRect) -> Path {
        let f = PiksFrame(rect)
        let map: (CGFloat, CGFloat) -> CGPoint = { x, y in f.pt(x, y) }
        switch part {
        case .foot:
            return SVGPath.make("M112 380 L112 391 Q112 406 130 406 L196 406 Q216 406 216 391 L216 380Z", map: map)
        case .body:
            return SVGPath.make(
                "M372 194 L397 207 C421 211 438 238 458 261 C474 278 490 282 500 289 C508 295 508 308 500 314 "
                + "C487 326 452 336 414 334 C388 333 366 334 346 341 C336 345 328 350 326 358 L326 362 L372 362 "
                + "Q398 362 398 388 Q398 413 372 413 L292 413 Q272 413 272 394 L272 372 C256 380 230 381 204 377 "
                + "C180 374 164 366 150 350 L150 300 L340 210Z", map: map)
        case .spines:
            return SVGPath.make(
                "M397 207 L384 190 Q346.4 163.2 322 124 L337 186 Q295.9 134.1 238 102 L252 172 "
                + "Q209.6 134.4 156 116 L172 188 Q132.8 160.4 86 150 L110 216 Q71.8 204.2 32 208 L74 256 "
                + "Q40.8 260.8 12 278 L66 312 Q53.5 336.6 34 356 C58 384 126 386 186 374 C236 364 272 340 292 306 "
                + "C286 282 298 252 334 238 C352 226 374 210 397 207Z", map: map)
        case .ear:
            return f.ellipse(cx: 316, cy: 266, rx: 30, ry: 35, degrees: -14)
        case .earInner:
            return f.ellipse(cx: 318, cy: 268, rx: 14, ry: 19, degrees: -14)
        case .eye:
            return f.ellipse(cx: 396, cy: 279, rx: 10.5, ry: 14.5, degrees: 0)
        case .eyeShine:
            return f.ellipse(cx: 399.8, cy: 272.6, rx: 3.8, ry: 3.8, degrees: 0)
        case .eyeHappy:
            // Lachendes, geschlossenes Auge als Sichel
            return SVGPath.make("M385 285 Q396 266 407 285 Q396 276 385 285Z", map: map)
        case .nose:
            return SVGPath.make("M481 289 C493 285 508 290 508 300 C508 310 497 313 489 309 C480 305 477 293 481 289Z", map: map)
        case .cheek:
            return f.ellipse(cx: 372, cy: 304, rx: 13, ry: 8, degrees: 0)
        }
    }
}

enum PiksMood {
    case calm
    case happy
}

/// Piks der Igel, nach rechts blickend. Reine SwiftUI-Formen, keine Umrandung.
struct PiksView: View {
    var mood: PiksMood
    var bounce: Bool

    @State private var hop = false

    init(mood: PiksMood = .calm, bounce: Bool = false) {
        self.mood = mood
        self.bounce = bounce
    }

    private var tanGradient: LinearGradient {
        LinearGradient(colors: [Color(bvHex: 0xF6DBA5), Color(bvHex: 0xD3A769)], startPoint: .top, endPoint: .bottom)
    }

    private var spineGradient: LinearGradient {
        LinearGradient(colors: [Color(bvHex: 0xA37B4B), Color(bvHex: 0x5A4330)], startPoint: .topTrailing, endPoint: .bottomLeading)
    }

    var body: some View {
        ZStack {
            PiksPartShape(part: .foot).fill(Color(bvHex: 0xC49A5E))
            PiksPartShape(part: .body).fill(tanGradient)
            PiksPartShape(part: .spines).fill(spineGradient)
            PiksPartShape(part: .ear).fill(Color(bvHex: 0xEBC88F))
            PiksPartShape(part: .earInner).fill(Color(bvHex: 0xEFA897))
            if mood == .happy {
                PiksPartShape(part: .cheek).fill(Color(bvHex: 0xF2A28F).opacity(0.55))
                PiksPartShape(part: .eyeHappy).fill(Color(bvHex: 0x2E2117))
            } else {
                PiksPartShape(part: .eye).fill(Color(bvHex: 0x2E2117))
                PiksPartShape(part: .eyeShine).fill(Color.white)
            }
            PiksPartShape(part: .nose).fill(Color(bvHex: 0x3A2C20))
        }
        .aspectRatio(500.0 / 316.0, contentMode: .fit)
        .shadow(color: Color.black.opacity(0.14), radius: 6, x: 0, y: 6)
        .offset(y: hop ? -12 : 0)
        .onAppear {
            guard bounce else { return }
            withAnimation(.easeInOut(duration: 0.45).repeatForever(autoreverses: true)) {
                hop = true
            }
        }
        .accessibilityLabel("Piks, der Igel")
    }
}
