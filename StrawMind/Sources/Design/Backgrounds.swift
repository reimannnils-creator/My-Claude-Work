import SwiftUI

/// Hintergrund je Design. Liegt hinter allen Seiten; Glas bricht darüber.
struct StyleBackground: View {
    @Environment(\.kit) private var kit
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var kids = false

    var body: some View {
        Group {
            if kids {
                MeshLayer(colors: [Color(hex: 0xFFF3C4), Color(hex: 0xFFE0F0), Color(hex: 0xDDF1FF)], base: Color(hex: 0xFFFBF0), strength: 0.9, animated: !reduceMotion)
            } else {
                switch kit.design {
                case .classic: classic
                case .glass:
                    // Kühler, iOS-typischer Verlauf, damit das Glas sichtbar bricht – Farbe kommt nur über den Akzent.
                    MeshLayer(colors: kit.theme == .strawmind ? [Color(hex: 0x60A5FA), Color(hex: 0xA78BFA), Color(hex: 0x5EEAD4)] : kit.gradientColors,
                              base: Color(uiColor: .systemBackground), strength: kit.scheme == .dark ? 0.30 : 0.24, animated: !reduceMotion)
                case .aurora:
                    MeshLayer(colors: kit.gradientColors + [Color(hex: 0x22D3EE)], base: Color(hex: 0x05040A), strength: 0.55, animated: !reduceMotion, speed: 0.06)
                        .overlay(Color.black.opacity(0.25))
                case .studio:
                    (kit.scheme == .dark ? Color(hex: 0x141210) : Color(hex: 0xF6F2EA))
                }
            }
        }
        .ignoresSafeArea()
    }

    private var classic: some View {
        let colors: [Color] = kit.scheme == .dark
            ? [Color(hex: 0x1A0A00), Color(hex: 0x1A0010), Color(hex: 0x0D001A)]
            : [Color(hex: 0xFFF7F0), Color(hex: 0xFDF0F8), Color(hex: 0xF5F0FF)]
        return LinearGradient(colors: kit.theme == .strawmind ? colors : [Color(uiColor: .systemBackground), Color(uiColor: .secondarySystemBackground)], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

/// Weicher, langsam ziehender Mesh-Verlauf.
struct MeshLayer: View {
    var colors: [Color]
    var base: Color
    var strength: Double
    var animated: Bool
    var speed: Double = 0.035

    var body: some View {
        if animated {
            TimelineView(.animation(minimumInterval: 1.0 / 20.0)) { context in
                mesh(t: context.date.timeIntervalSinceReferenceDate)
            }
        } else {
            mesh(t: 0)
        }
    }

    private func mesh(t: Double) -> some View {
        let p = speed * t
        func o(_ a: Double, _ b: Double) -> Float { Float(0.08 * sin(p * a + b)) }
        let points: [SIMD2<Float>] = [
            [0, 0], [0.5 + o(1.3, 0.2), 0], [1, 0],
            [0, 0.5 + o(1.1, 1.0)], [0.5 + o(0.9, 2.0), 0.5 + o(1.2, 0.5)], [1, 0.5 + o(1.4, 3.0)],
            [0, 1], [0.5 + o(1.0, 4.0), 1], [1, 1],
        ]
        let c = colors.isEmpty ? [Color.pink] : colors
        func pick(_ i: Int) -> Color { c[i % c.count].opacity(strength) }
        let meshColors: [Color] = [
            pick(0), .clear, pick(2),
            .clear, pick(1), .clear,
            pick(2), .clear, pick(0),
        ]
        return ZStack {
            base
            MeshGradient(width: 3, height: 3, points: points, colors: meshColors)
                .blur(radius: 30)
        }
    }
}
