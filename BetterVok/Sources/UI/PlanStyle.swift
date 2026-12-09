import SwiftUI

// ============================================================================
// Farben der Stufen. Supervok = „Lichtung“ (Grün über Türkis zu Himmelblau), Maxvok = „Dämmerung“ (Violett über Beere zu Glut, Gold).
// Dieselben Farben wie die App-Symbole IconSuper und IconMax (tools/art/icons_v11.py) und die Widgets.
// ============================================================================

struct PlanStyle {
    let top: Color
    let mid: Color
    let bottom: Color
    /// Schrift und Rand auf weißem Grund
    let ink: Color
    /// Lippe des weißen Knopfes
    let lip: Color
    /// Funkeln und Gold-Akzente
    let spark: Color

    var gradient: LinearGradient {
        return LinearGradient(colors: [top, mid, bottom], startPoint: .topLeading, endPoint: .bottomTrailing)
    }

    static func of(_ p: Plan) -> PlanStyle {
        switch p {
        case .maxVok:
            return PlanStyle(top: Color(hex: 0x6A45CE), mid: Color(hex: 0xB44DC6), bottom: Color(hex: 0xFF7B55),
                             ink: Color(hex: 0x7A3FC8), lip: Color(hex: 0xE2C5F2), spark: Color(hex: 0xFFE27A))
        case .superVok, .free:
            return PlanStyle(top: Color(hex: 0x46DB7E), mid: Color(hex: 0x1BB98F), bottom: Color(hex: 0x1989CB),
                             ink: Color(hex: 0x14799F), lip: Color(hex: 0xBFEBDD), spark: Color(hex: 0xFFF3B0))
        }
    }
}

/// Kleines Abzeichen „SUPER“ / „MAX“ (Profil, Kopfzeile, Widgets).
@MainActor struct PlanBadge: View {
    let plan: Plan
    var size: CGFloat = 12

    var body: some View {
        let st = PlanStyle.of(plan)
        Text(plan.tag)
            .bvFont(size, .black, relativeTo: .caption)
            .tracking(0.6)
            .foregroundStyle(Color.white)
            .padding(.horizontal, size * 0.6)
            .padding(.vertical, size * 0.25)
            .background(Capsule().fill(LinearGradient(colors: [st.top, st.bottom], startPoint: .leading, endPoint: .trailing)))
            .accessibilityLabel(plan.title)
    }
}
