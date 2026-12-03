import SwiftUI

// Automatisch erzeugt von tools/svg_logo_to_swift.py aus Logo_deutlich_duenner.svg – nicht von Hand ändern.

/// Das StrawMind-M-Logo: exakt die Pfade und Verläufe aus der SVG-Datei, gezeichnet mit Canvas.
struct BrandLogoMark: View {
    /// Ausgangsrahmen im SVG-Koordinatensystem (enger Rahmen um das Logo).
    static let bounds = CGRect(x: 158.5, y: 280, width: 1411, height: 299)
    static var aspectRatio: CGFloat { bounds.width / bounds.height }

    var body: some View {
        Canvas(rendersAsynchronously: false) { context, size in
            let scale = min(size.width / Self.bounds.width, size.height / Self.bounds.height)
            let ox = (size.width - Self.bounds.width * scale) / 2 - Self.bounds.minX * scale
            let oy = (size.height - Self.bounds.height * scale) / 2 - Self.bounds.minY * scale
            context.translateBy(x: ox, y: oy)
            context.scaleBy(x: scale, y: scale)
            Self.draw(in: &context)
        }
        .aspectRatio(Self.aspectRatio, contentMode: .fit)
        .accessibilityLabel("StrawMind")
    }

    static func draw(in context: inout GraphicsContext) {
        context.fill(path0, with: .linearGradient(Gradient(stops: [.init(color: Color(hex: 0xFFF54A), location: 0), .init(color: Color(hex: 0xFFFDD5), location: 0.17), .init(color: Color(hex: 0xFFC3E7), location: 0.32), .init(color: Color(hex: 0xFF69C5), location: 0.5), .init(color: Color(hex: 0xFF7DCE), location: 0.65), .init(color: Color(hex: 0xFF54BF), location: 0.8), .init(color: Color(hex: 0xFF009E), location: 1)]), startPoint: CGPoint(x: 500, y: 390), endPoint: CGPoint(x: 1240, y: 430)))
        context.fill(path1, with: .linearGradient(Gradient(stops: [.init(color: Color(hex: 0xFFEB00), location: 0), .init(color: Color(hex: 0xFFED17), location: 0.35), .init(color: Color(hex: 0xFFF54A), location: 0.64), .init(color: Color(hex: 0xFFFFA2), location: 1)]), startPoint: CGPoint(x: 160, y: 540), endPoint: CGPoint(x: 710, y: 460)))
        context.drawLayer { layer in
            layer.clip(to: path1)
            layer.translateBy(x: 0, y: 300)
            layer.scaleBy(x: 1, y: 0.45)
            layer.fill(Path(CGRect(x: -2000, y: -2000, width: 6000, height: 6000)), with: .radialGradient(Gradient(stops: [.init(color: Color(hex: 0xFFFFA2).opacity(0.32), location: 0), .init(color: Color(hex: 0xFFFFA2).opacity(0), location: 1)]), center: CGPoint(x: 408, y: 544), startRadius: 0, endRadius: 160))
        }
        context.fill(path2, with: .linearGradient(Gradient(stops: [.init(color: Color(hex: 0xE5007F), location: 0), .init(color: Color(hex: 0xFF30B9), location: 0.38), .init(color: Color(hex: 0xFF16A6), location: 0.67), .init(color: Color(hex: 0xFA0090), location: 1)]), startPoint: CGPoint(x: 1030, y: 440), endPoint: CGPoint(x: 1570, y: 550)))
        context.fill(path3, with: .linearGradient(Gradient(stops: [.init(color: Color(hex: 0xFFF54A), location: 0), .init(color: Color(hex: 0xFFFDD5), location: 0.17), .init(color: Color(hex: 0xFFC3E7), location: 0.32), .init(color: Color(hex: 0xFF69C5), location: 0.5), .init(color: Color(hex: 0xFF7DCE), location: 0.65), .init(color: Color(hex: 0xFF54BF), location: 0.8), .init(color: Color(hex: 0xFF009E), location: 1)]), startPoint: CGPoint(x: 500, y: 390), endPoint: CGPoint(x: 1240, y: 430)))
        context.drawLayer { layer in
            layer.clip(to: path3)
            layer.translateBy(x: 0, y: 182)
            layer.scaleBy(x: 1, y: 0.55)
            layer.fill(Path(CGRect(x: -2000, y: -2000, width: 6000, height: 6000)), with: .radialGradient(Gradient(stops: [.init(color: Color(hex: 0xFFFDD5).opacity(0.55), location: 0), .init(color: Color(hex: 0xFFFDD5).opacity(0), location: 1)]), center: CGPoint(x: 623, y: 405), startRadius: 0, endRadius: 145))
        }
        context.drawLayer { layer in
            layer.clip(to: path3)
            layer.translateBy(x: 0, y: 157)
            layer.scaleBy(x: 1, y: 0.6)
            layer.fill(Path(CGRect(x: -2000, y: -2000, width: 6000, height: 6000)), with: .radialGradient(Gradient(stops: [.init(color: Color(hex: 0xFFC3E7).opacity(0.42), location: 0), .init(color: Color(hex: 0xFFC3E7).opacity(0), location: 1)]), center: CGPoint(x: 1003, y: 392), startRadius: 0, endRadius: 143))
        }
        context.drawLayer { layer in
            layer.clip(to: path3)
            layer.translateBy(x: 0, y: 241)
            layer.scaleBy(x: 1, y: 0.6)
            layer.fill(Path(CGRect(x: -2000, y: -2000, width: 6000, height: 6000)), with: .radialGradient(Gradient(stops: [.init(color: Color(hex: 0xFFB2EE).opacity(0.36), location: 0), .init(color: Color(hex: 0xFFB2EE).opacity(0), location: 1)]), center: CGPoint(x: 855, y: 603), startRadius: 0, endRadius: 110))
        }
    }

    static let path0: Path = Path { p in
            p.move(to: CGPoint(x: 191, y: 512))
            p.addLine(to: CGPoint(x: 470, y: 512))
            p.addCurve(to: CGPoint(x: 546, y: 460), control1: CGPoint(x: 502, y: 512), control2: CGPoint(x: 528, y: 491))
            p.addLine(to: CGPoint(x: 625, y: 322))
            p.addCurve(to: CGPoint(x: 691, y: 280), control1: CGPoint(x: 641, y: 294), control2: CGPoint(x: 664, y: 280))
            p.addCurve(to: CGPoint(x: 758, y: 323), control1: CGPoint(x: 718, y: 280), control2: CGPoint(x: 741, y: 295))
            p.addLine(to: CGPoint(x: 852, y: 477))
            p.addQuadCurve(to: CGPoint(x: 876, y: 477), control: CGPoint(x: 864, y: 497))
            p.addLine(to: CGPoint(x: 970, y: 323))
            p.addCurve(to: CGPoint(x: 1037, y: 280), control1: CGPoint(x: 987, y: 295), control2: CGPoint(x: 1010, y: 280))
            p.addCurve(to: CGPoint(x: 1103, y: 322), control1: CGPoint(x: 1064, y: 280), control2: CGPoint(x: 1087, y: 294))
            p.addLine(to: CGPoint(x: 1182, y: 460))
            p.addCurve(to: CGPoint(x: 1258, y: 512), control1: CGPoint(x: 1200, y: 491), control2: CGPoint(x: 1226, y: 512))
            p.addLine(to: CGPoint(x: 1537, y: 512))
            p.addCurve(to: CGPoint(x: 1569.5, y: 544.5), control1: CGPoint(x: 1554.949, y: 512), control2: CGPoint(x: 1569.5, y: 526.551))
            p.addCurve(to: CGPoint(x: 1537, y: 577), control1: CGPoint(x: 1569.5, y: 562.449), control2: CGPoint(x: 1554.949, y: 577))
            p.addLine(to: CGPoint(x: 1176, y: 577))
            p.addCurve(to: CGPoint(x: 1121, y: 550), control1: CGPoint(x: 1150, y: 577), control2: CGPoint(x: 1132, y: 568))
            p.addLine(to: CGPoint(x: 1019, y: 389))
            p.addLine(to: CGPoint(x: 911, y: 551))
            p.addCurve(to: CGPoint(x: 864, y: 579), control1: CGPoint(x: 900, y: 569), control2: CGPoint(x: 883, y: 579))
            p.addCurve(to: CGPoint(x: 817, y: 551), control1: CGPoint(x: 845, y: 579), control2: CGPoint(x: 828, y: 569))
            p.addLine(to: CGPoint(x: 709, y: 389))
            p.addLine(to: CGPoint(x: 607, y: 550))
            p.addCurve(to: CGPoint(x: 552, y: 577), control1: CGPoint(x: 596, y: 568), control2: CGPoint(x: 578, y: 577))
            p.addLine(to: CGPoint(x: 191, y: 577))
            p.addCurve(to: CGPoint(x: 158.5, y: 544.5), control1: CGPoint(x: 173.051, y: 577), control2: CGPoint(x: 158.5, y: 562.449))
            p.addCurve(to: CGPoint(x: 191, y: 512), control1: CGPoint(x: 158.5, y: 526.551), control2: CGPoint(x: 173.051, y: 512))
            p.closeSubpath()
    }

    static let path1: Path = Path { p in
            p.move(to: CGPoint(x: 191, y: 512))
            p.addLine(to: CGPoint(x: 470, y: 512))
            p.addCurve(to: CGPoint(x: 682, y: 369), control1: CGPoint(x: 550, y: 512), control2: CGPoint(x: 622, y: 369))
            p.addCurve(to: CGPoint(x: 709, y: 389), control1: CGPoint(x: 695, y: 369), control2: CGPoint(x: 702, y: 376))
            p.addLine(to: CGPoint(x: 607, y: 550))
            p.addCurve(to: CGPoint(x: 552, y: 577), control1: CGPoint(x: 596, y: 568), control2: CGPoint(x: 578, y: 577))
            p.addLine(to: CGPoint(x: 191, y: 577))
            p.addCurve(to: CGPoint(x: 158.5, y: 544.5), control1: CGPoint(x: 173.051, y: 577), control2: CGPoint(x: 158.5, y: 562.449))
            p.addCurve(to: CGPoint(x: 191, y: 512), control1: CGPoint(x: 158.5, y: 526.551), control2: CGPoint(x: 173.051, y: 512))
            p.closeSubpath()
    }

    static let path2: Path = Path { p in
            p.move(to: CGPoint(x: 1019, y: 389))
            p.addCurve(to: CGPoint(x: 1046, y: 369), control1: CGPoint(x: 1026, y: 376), control2: CGPoint(x: 1033, y: 369))
            p.addCurve(to: CGPoint(x: 1258, y: 512), control1: CGPoint(x: 1106, y: 369), control2: CGPoint(x: 1178, y: 512))
            p.addLine(to: CGPoint(x: 1537, y: 512))
            p.addCurve(to: CGPoint(x: 1569.5, y: 544.5), control1: CGPoint(x: 1554.949, y: 512), control2: CGPoint(x: 1569.5, y: 526.551))
            p.addCurve(to: CGPoint(x: 1537, y: 577), control1: CGPoint(x: 1569.5, y: 562.449), control2: CGPoint(x: 1554.949, y: 577))
            p.addLine(to: CGPoint(x: 1176, y: 577))
            p.addCurve(to: CGPoint(x: 1121, y: 550), control1: CGPoint(x: 1150, y: 577), control2: CGPoint(x: 1132, y: 568))
            p.closeSubpath()
    }

    static let path3: Path = Path { p in
            p.move(to: CGPoint(x: 470, y: 512))
            p.addCurve(to: CGPoint(x: 546, y: 460), control1: CGPoint(x: 502, y: 512), control2: CGPoint(x: 528, y: 491))
            p.addLine(to: CGPoint(x: 625, y: 322))
            p.addCurve(to: CGPoint(x: 691, y: 280), control1: CGPoint(x: 641, y: 294), control2: CGPoint(x: 664, y: 280))
            p.addCurve(to: CGPoint(x: 758, y: 323), control1: CGPoint(x: 718, y: 280), control2: CGPoint(x: 741, y: 295))
            p.addLine(to: CGPoint(x: 852, y: 477))
            p.addQuadCurve(to: CGPoint(x: 876, y: 477), control: CGPoint(x: 864, y: 497))
            p.addLine(to: CGPoint(x: 970, y: 323))
            p.addCurve(to: CGPoint(x: 1037, y: 280), control1: CGPoint(x: 987, y: 295), control2: CGPoint(x: 1010, y: 280))
            p.addCurve(to: CGPoint(x: 1103, y: 322), control1: CGPoint(x: 1064, y: 280), control2: CGPoint(x: 1087, y: 294))
            p.addLine(to: CGPoint(x: 1182, y: 460))
            p.addCurve(to: CGPoint(x: 1258, y: 512), control1: CGPoint(x: 1200, y: 491), control2: CGPoint(x: 1226, y: 512))
            p.addCurve(to: CGPoint(x: 1046, y: 369), control1: CGPoint(x: 1178, y: 512), control2: CGPoint(x: 1106, y: 369))
            p.addCurve(to: CGPoint(x: 1019, y: 389), control1: CGPoint(x: 1033, y: 369), control2: CGPoint(x: 1026, y: 376))
            p.addLine(to: CGPoint(x: 911, y: 551))
            p.addCurve(to: CGPoint(x: 864, y: 579), control1: CGPoint(x: 900, y: 569), control2: CGPoint(x: 883, y: 579))
            p.addCurve(to: CGPoint(x: 817, y: 551), control1: CGPoint(x: 845, y: 579), control2: CGPoint(x: 828, y: 569))
            p.addLine(to: CGPoint(x: 709, y: 389))
            p.addCurve(to: CGPoint(x: 682, y: 369), control1: CGPoint(x: 702, y: 376), control2: CGPoint(x: 695, y: 369))
            p.addCurve(to: CGPoint(x: 470, y: 512), control1: CGPoint(x: 622, y: 369), control2: CGPoint(x: 550, y: 512))
            p.closeSubpath()
    }

}
