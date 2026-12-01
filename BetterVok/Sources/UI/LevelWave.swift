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

/// Großer Sprech-Knopf (Referenz 7352/7353): 187 × 87 pt inkl. Lippe 6,5 pt, Fläche #1CB0F6, Lippe #189EDF, Radius 16.
/// In Ruhe 9 weiße Punkte, beim Sprechen 9 weiße Kapseln (6 pt breit, 13 pt Mitte zu Mitte, 15–30 pt hoch, Mitte länger),
/// die der Mikrofon-Pegel bewegt.
@MainActor struct SpeakButton: View {
    var listening: Bool
    var level: Double
    var action: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isEnabled) private var isEnabled
    /// Geglättete Lautstärke: schneller Anstieg (0,06 s), langsames Abklingen (0,35 s) – wie ein echter Pegel.
    @State private var smooth: Double = 0

    var body: some View {
        Button(action: action) {
            TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: !listening || reduceMotion)) { tl in
                let t = tl.date.timeIntervalSinceReferenceDate
                HStack(spacing: 7) {
                    ForEach(0..<9, id: \.self) { i in
                        let dist = abs(Double(i) - 4) / 4
                        let env = 1 - dist * 0.5
                        // jeder Balken eigenes Rauschen (keine gleichmäßige Welle), Mitte höher (Hüllkurve)
                        let wob = reduceMotion ? 0.6 : 0.55 + 0.45 * Motion.noise(t * 4.7, Double(i) * 1.37)
                        let h: CGFloat = listening ? 15 + CGFloat(Motion.clamp01(max(0.22, smooth)) * env * wob) * 15 + CGFloat(env) * 4 : 6
                        Capsule().fill(Color.white).frame(width: 6, height: h)
                    }
                }
                .frame(width: 187, height: 80.5)
            }
        }
        .buttonStyle(SpeakButtonStyle(enabled: isEnabled))
        .onChange(of: level) { old, new in
            withAnimation(.easeOut(duration: new > smooth ? 0.06 : 0.35)) { smooth = new }
        }
        .animation(.spring(response: 0.35, dampingFraction: 0.6), value: listening)
        .accessibilityLabel(listening ? "Aufnahme beenden" : "Tippen und sprechen")
    }
}

private struct SpeakButtonStyle: ButtonStyle {
    var enabled: Bool
    func makeBody(configuration: Configuration) -> some View {
        let pressed = configuration.isPressed
        let face = enabled ? Theme.blue : Theme.swan
        let lip = enabled ? Color(hex: 0x189EDF) : Theme.hare
        return configuration.label
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(face))
            .offset(y: pressed ? 6.5 : 0)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(lip).offset(y: 6.5))
            .padding(.bottom, 6.5)
            .animation(.easeOut(duration: 0.08), value: pressed)
    }
}
