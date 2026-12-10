import SwiftUI

// Rahmen der Rangliste (Diamant, Saphir, Smaragd, Gold) um Profilbild und App-Symbol.
// Ein Ring mit Farbverlauf und einem feinen Glanz; ohne Rahmen bleibt alles unverändert.

extension View {
    /// Rahmen um ein rundes Bild (Profilbild, Rangliste).
    func rankFrame(_ f: RankFrame?, size: CGFloat, width: CGFloat? = nil) -> some View {
        modifier(RankFrameRing(frame: f, size: size, width: width ?? max(2.5, size * 0.07), rounded: false))
    }

    /// Rahmen um ein App-Symbol (abgerundetes Quadrat).
    func rankFrameIcon(_ f: RankFrame?, size: CGFloat, width: CGFloat? = nil) -> some View {
        modifier(RankFrameRing(frame: f, size: size, width: width ?? max(2.5, size * 0.06), rounded: true))
    }
}

private struct RankFrameRing: ViewModifier {
    let frame: RankFrame?
    let size: CGFloat
    let width: CGFloat
    let rounded: Bool

    func body(content: Content) -> some View {
        content
            .padding(frame == nil ? 0 : width + 1.5)
            .overlay {
                if let f = frame {
                    let c = f.colors
                    let grad = AngularGradient(colors: [Color(hex: c.light), Color(hex: c.main), Color(hex: c.light), Color(hex: c.main), Color(hex: c.light)], center: .center)
                    if rounded {
                        RoundedRectangle(cornerRadius: size * 0.2237 + width, style: .continuous).strokeBorder(grad, lineWidth: width)
                    } else {
                        Circle().strokeBorder(grad, lineWidth: width)
                    }
                }
            }
            .shadow(color: frame.map { Color(hex: $0.colors.main).opacity(0.35) } ?? .clear, radius: frame == nil ? 0 : 4, y: 1)
            .accessibilityValue(frame.map { "Rahmen \($0.title)" } ?? "")
    }
}

/// Kleine Plakette „Diamant“ usw. mit der Farbe des Rahmens.
struct RankFrameBadge: View {
    let frame: RankFrame
    var body: some View {
        let c = frame.colors
        Text(frame.title)
            .bvFont(12, .black, relativeTo: .caption)
            .foregroundStyle(Color(hex: 0x1F1F1F))
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(Capsule().fill(LinearGradient(colors: [Color(hex: c.light), Color(hex: c.main)], startPoint: .top, endPoint: .bottom)))
    }
}
