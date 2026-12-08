import SwiftUI

// ============================================================================
// Rang-Medaille 1 / 2 / 3 (Gold, Silber, Bronze) nach dem Vorbild der Ausschnitte A11 / Einzelbild 26, aber mit eigenen Maßen und
// Waldfarben im Band: Dreistreifen-Band hinter der Scheibe, Scheibe mit Rand, Ring-Band und einer DIAGONALEN Zweiton-Innenscheibe,
// dunkle Ziffer mit Rundenden, drei Glitzersterne (nur ab Größe 56), auf Wunsch pendelt die Medaille leicht am Band.
// Flach: keine Kontur, keine Verläufe, kein Schatten.
// ============================================================================

struct RankMedal: View {
    let place: Int
    /// Höhe der ganzen Medaille inkl. Band.
    var size: CGFloat = 44
    var swing = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private struct Palette {
        var rim: Color, ring: Color, hi: Color, lo: Color, ink: Color, spark: Color
    }

    private var pal: Palette {
        switch place {
        case 1: return Palette(rim: Color(hex: 0xF9D54C), ring: Color(hex: 0xF5C73A), hi: Color(hex: 0xF7D63F), lo: Color(hex: 0xF9E873),
                               ink: Color(hex: 0xB9831C), spark: Color(hex: 0xE6E2A0))
        case 2: return Palette(rim: Color(hex: 0xD5DEE6), ring: Color(hex: 0xB9C7D3), hi: Color(hex: 0xC4D0DA), lo: Color(hex: 0xE9F0F5),
                               ink: Color(hex: 0x6F8798), spark: Color(hex: 0xDCE6EE))
        default: return Palette(rim: Color(hex: 0xEDB27E), ring: Color(hex: 0xD9955B), hi: Color(hex: 0xE0A068), lo: Color(hex: 0xF5CBA1),
                                ink: Color(hex: 0x9A5A2A), spark: Color(hex: 0xF0D2B5))
        }
    }

    /// Band in Waldfarben: außen dunkles Grün, Mitte warmes Gelb.
    private let ribbonOuter = Color(hex: 0x3E9B5A)
    private let ribbonMid = Color(hex: 0xF2B33D)

    /// Diagonale Hälfte (oben rechts) der Innenscheibe.
    private struct UpperRightHalf: Shape {
        func path(in r: CGRect) -> Path {
            var p = Path()
            p.move(to: CGPoint(x: r.minX, y: r.minY))
            p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
            p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
            p.closeSubpath()
            return p
        }
    }

    var body: some View {
        let p = pal
        let h = size
        let d = h * 0.74                     // Durchmesser der Scheibe
        let ribW = d * 0.62
        let inner = d * 0.66
        let w = h >= 56 ? d * 1.6 : d      // Breite: mit Glitzersternen mehr Platz
        return TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: !swing || reduceMotion)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            let angle = swing && !reduceMotion ? 5 * sin(t * 1.7) : 0
            ZStack(alignment: .bottom) {
                // Band: oben abgerundet, drei senkrechte Streifen, läuft hinter der Scheibe durch
                HStack(spacing: 0) {
                    Rectangle().fill(ribbonOuter).frame(width: ribW * 0.26)
                    Rectangle().fill(ribbonMid).frame(width: ribW * 0.48)
                    Rectangle().fill(ribbonOuter).frame(width: ribW * 0.26)
                }
                .frame(width: ribW, height: h * 0.62)
                .clipShape(UnevenRoundedRectangle(topLeadingRadius: ribW * 0.2, bottomLeadingRadius: 0, bottomTrailingRadius: 0, topTrailingRadius: ribW * 0.2, style: .continuous))
                .frame(maxHeight: .infinity, alignment: .top)

                // Scheibe
                ZStack {
                    Circle().fill(p.rim)
                    Circle().inset(by: d * 0.07).stroke(p.ring, lineWidth: d * 0.06)
                    ZStack {
                        Circle().fill(p.lo)
                        Circle().fill(p.hi).mask(UpperRightHalf())
                    }
                    .frame(width: inner, height: inner)
                    Text("\(place)")
                        .font(BVFonts.font(BVFonts.text(.black), size: inner * 0.66, fallback: .black))
                        .foregroundStyle(p.ink)
                        .offset(x: -inner * 0.02, y: inner * 0.02)
                }
                .frame(width: d, height: d)

                // Glitzersterne nur bei großer Darstellung
                if h >= 56 {
                    SparkShape().fill(p.spark).frame(width: d * 0.24, height: d * 0.24).offset(x: -d * 0.62, y: -d * 0.02)
                    SparkShape().fill(p.spark).frame(width: d * 0.16, height: d * 0.16).offset(x: d * 0.62, y: -d * 0.62)
                    SparkShape().fill(p.spark).frame(width: d * 0.12, height: d * 0.12).offset(x: d * 0.72, y: -d * 0.44)
                }
            }
            .frame(width: w, height: h)
            .rotationEffect(.degrees(angle), anchor: .top)
        }
        .frame(width: w, height: h)
        .accessibilityLabel("Platz \(place)")
    }
}
