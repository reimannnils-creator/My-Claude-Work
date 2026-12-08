import SwiftUI

// ============================================================================
// Belohnungs-Haufen (Einzelbild 45): ein Haufen Pilze schwebt über einem flachen Schatten,
// funkelt der Reihe nach, platzt auf – dann springt "+N PILZE" als Aufkleber ins Bild.
// Bei „Bewegung reduzieren“ steht sofort nur der Aufkleber da.
// ============================================================================

@MainActor struct PilzBelohnung: View {
    let count: Int
    var total: Int? = nil
    /// Wie viele Pilze im Haufen liegen (nur Optik).
    var pile: Int = 4
    var size: CGFloat = 52
    /// Wartezeit in Sekunden, bevor der Haufen funkelt.
    var delay: Double = 0.6

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var burst = false
    @State private var bob = false
    @State private var glint = -1

    private struct Spot { let x: CGFloat; let y: CGFloat; let rot: Double }
    /// Nach Wichtigkeit sortiert: vorne Mitte, unten links/rechts, dann die zwei oben (hinten).
    private static let spots: [Spot] = [
        Spot(x: 0.02, y: 0.30, rot: 4),
        Spot(x: -0.55, y: 0.22, rot: -14),
        Spot(x: 0.55, y: 0.18, rot: 12),
        Spot(x: -0.27, y: -0.30, rot: 9),
        Spot(x: 0.30, y: -0.33, rot: -8),
    ]

    private var n: Int { min(max(pile, 1), Self.spots.count) }
    private var done: Bool { burst || reduceMotion }

    var body: some View {
        VStack(spacing: 4) {
            ZStack {
                // flacher Schatten unter dem schwebenden Haufen (Kapsel, kein Oval)
                Capsule().fill(Theme.swan)
                    .frame(width: size * 2.2, height: size * 0.28)
                    .scaleEffect(x: bob ? 0.8 : 1, y: 1)
                    .offset(y: size * 0.98)
                    .opacity(done ? 0 : 1)
                ForEach(Array((0..<n).reversed()), id: \.self) { i in
                    mushroom(i)
                }
                StickerText(text: "+\(count)  \(count == 1 ? "PILZ" : "PILZE")", size: 30, fill: .white, outline: Theme.red)
                    .scaleEffect(done ? 1 : 0.4)
                    .opacity(done ? 1 : 0)
                    .animation(reduceMotion ? nil : .spring(response: 0.42, dampingFraction: 0.55), value: burst)
            }
            .frame(height: size * 2.2)
            if let total {
                Text("\(total) gesamt").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(total.map { "+\(count) \(count == 1 ? "Pilz" : "Pilze"), \($0) gesamt" } ?? "+\(count) \(count == 1 ? "Pilz" : "Pilze")")
        .task { await play() }
    }

    private func mushroom(_ i: Int) -> some View {
        let s = Self.spots[i]
        let a = Double(i) / Double(n) * 2 * Double.pi - Double.pi / 2
        let lit = glint == i && !done
        return ArtIcon.il("mushroom", size)
            .overlay(alignment: .topLeading) {
                if lit {
                    SparkShape().fill(Color.white)
                        .frame(width: size * 0.34, height: size * 0.34)
                        .offset(x: size * 0.08, y: size * 0.04)
                        .transition(.scale.combined(with: .opacity))
                }
            }
            .rotationEffect(.degrees(s.rot + (done ? 40 : 0)))
            .scaleEffect(lit ? 1.1 : (done ? 0.4 : 1))
            .offset(x: done ? CGFloat(cos(a)) * size * 1.7 : s.x * size,
                    y: done ? CGFloat(sin(a)) * size * 1.3 - size * 0.3 : s.y * size + (bob ? -5 : 3))
            .opacity(done ? 0 : 1)
    }

    private func play() async {
        guard !reduceMotion else { return }
        withAnimation(.easeInOut(duration: 1.2).repeatForever(autoreverses: true)) { bob = true }
        try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
        for i in 0..<n {
            withAnimation(.easeOut(duration: 0.18)) { glint = i }
            try? await Task.sleep(nanoseconds: 240_000_000)
        }
        withAnimation(.easeOut(duration: 0.15)) { glint = -1 }
        try? await Task.sleep(nanoseconds: 120_000_000)
        withAnimation(.easeIn(duration: 0.42)) { burst = true }
    }
}
