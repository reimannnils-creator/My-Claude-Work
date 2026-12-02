import SwiftUI

/// Hintergrund aller Seiten: reines Weiß. Mit `glow` kommt der animierte Pink-Gelb-Schein von oben dazu.
struct StyleBackground: View {
    var kids = false
    var glow = false

    var body: some View {
        ZStack(alignment: .top) {
            Color.white
            if glow || kids {
                TopGlow(intensity: kids ? 1.1 : 1)
            }
        }
        .ignoresSafeArea()
    }
}

/// Weicher, langsam fließender Schein in Pink und Gelb am oberen Rand
/// (wie der Schein am unteren Rand der Gemini-App, nur von oben).
struct TopGlow: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var intensity: Double = 1
    var height: CGFloat = 300

    var body: some View {
        Group {
            if reduceMotion {
                GlowBlobs(t: 0, intensity: intensity)
            } else {
                TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { ctx in
                    GlowBlobs(t: ctx.date.timeIntervalSinceReferenceDate, intensity: intensity)
                }
            }
        }
        .frame(height: height)
        .frame(maxWidth: .infinity)
        .mask(LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.35), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

private struct GlowBlobs: View {
    var t: Double
    var intensity: Double

    private struct Blob {
        var color: Color
        var x: Double      // Mitte (0…1)
        var speed: Double
        var phase: Double
        var width: Double  // Anteil der Breite
        var opacity: Double
    }

    private let blobs: [Blob] = [
        Blob(color: Brand.rose, x: 0.12, speed: 0.31, phase: 0.0, width: 0.75, opacity: 0.55),
        Blob(color: Brand.yellow, x: 0.42, speed: 0.23, phase: 1.7, width: 0.70, opacity: 0.60),
        Blob(color: Brand.hotPink, x: 0.80, speed: 0.27, phase: 3.1, width: 0.80, opacity: 0.50),
        Blob(color: Brand.gold, x: 0.95, speed: 0.19, phase: 4.4, width: 0.55, opacity: 0.45),
        Blob(color: Brand.candy, x: 0.55, speed: 0.35, phase: 5.2, width: 0.55, opacity: 0.35),
    ]

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            ZStack {
                ForEach(Array(blobs.enumerated()), id: \.offset) { _, b in
                    let dx = sin(t * b.speed + b.phase) * 0.12
                    let breathe = 0.85 + 0.15 * sin(t * b.speed * 1.6 + b.phase * 2)
                    Ellipse()
                        .fill(b.color.opacity(min(1, b.opacity * intensity * breathe)))
                        .frame(width: w * b.width, height: h * 0.62)
                        .position(x: w * (b.x + dx), y: h * 0.08)
                }
            }
            .blur(radius: 46)
        }
    }
}
