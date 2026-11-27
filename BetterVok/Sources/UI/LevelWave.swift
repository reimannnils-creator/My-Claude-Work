import SwiftUI

// ============================================================================
// Pegelwelle für Diktat und Sprachmodus: Balken, die mit dem Mikrofonpegel (0...1) ausschlagen.
// ============================================================================

@MainActor struct LevelWaveView: View {
    var level: Double
    var active: Bool = true
    var tint: Color = Theme.blueT
    var bars = 21
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: !active || reduceMotion)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            HStack(spacing: 4) {
                ForEach(0..<bars, id: \.self) { i in
                    let mid = Double(bars - 1) / 2
                    let dist = abs(Double(i) - mid) / mid
                    let env = 1 - dist * 0.65
                    let wob = reduceMotion ? 0.5 : 0.5 + 0.5 * sin(t * 7 + Double(i) * 0.7)
                    let h = active ? 6 + CGFloat(Motion.clamp01(level) * env * (0.45 + 0.55 * wob)) * 54 : 6
                    Capsule()
                        .fill(tint.opacity(active ? 1 : 0.35))
                        .frame(width: 5, height: h)
                }
            }
            .frame(height: 64)
        }
        .accessibilityHidden(true)
    }
}
