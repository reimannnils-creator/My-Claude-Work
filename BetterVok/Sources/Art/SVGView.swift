import SwiftUI

// ============================================================================
// SwiftUI-Hüllen um den SVG-Renderer.
//  - SVGView:    eine Grafik aus Resources/Art (Name ohne .svg), füllt den vorgeschlagenen Platz (Seitenverhältnis bleibt).
//  - ArtIcon:    Icons (il-*, ic-*), Liga-Embleme (tier-*), Avatare (avatar-*) in fester Größe.
// ============================================================================

@MainActor struct SVGView: View {
    let name: String
    var tint: Color? = nil
    var parts: [String: SVGPartState] = [:]
    var only: Set<String>? = nil
    var overlays: [String: SVGOverlay] = [:]
    /// Rand (Anteil der kleineren Seite), in den Teile hineinzeichnen dürfen (Hüpfen, Drehen). Beeinflusst das Layout nicht.
    var bleed: CGFloat = 0

    var body: some View {
        if let doc = SVGLibrary.document(name) {
            GeometryReader { geo in
                let b = bleed * min(geo.size.width, geo.size.height)
                Canvas { context, size in
                    var o = SVGRenderOptions()
                    o.tint = tint ?? Color.primary
                    o.parts = parts
                    o.only = only
                    o.overlays = overlays
                    let rect = CGRect(x: b, y: b, width: max(0, size.width - 2 * b), height: max(0, size.height - 2 * b))
                    SVGRenderer.draw(doc, in: &context, rect: rect, options: o)
                }
                .frame(width: geo.size.width + 2 * b, height: geo.size.height + 2 * b)
                .offset(x: -b, y: -b)
            }
            .aspectRatio(doc.aspect, contentMode: .fit)
            .accessibilityHidden(true)
        } else {
            Color.clear.accessibilityHidden(true)
        }
    }
}

/// Seitenverhältnis einer Grafik (für Rahmen vor dem Laden).
enum ArtMetrics {
    static func aspect(_ name: String) -> CGFloat {
        return SVGLibrary.document(name)?.aspect ?? 1
    }
}

/// Icons, Embleme und Avatare in fester Größe.
@MainActor struct ArtIcon: View {
    enum Kind {
        case il(String)      // 32×32, farbig
        case ic(String)      // 24×24, Linie in Tint
        case tier(Int)       // 120×148 Liga-Pokal (Lotus bzw. Diamant auf Podest)
        case avatar(Int)     // 32×32
        case raw(String)     // beliebiger Dateiname
    }

    let kind: Kind
    var size: CGFloat = 28
    var tint: Color = Theme.wolf

    init(_ kind: Kind, size: CGFloat = 28, tint: Color = Theme.wolf) {
        self.kind = kind
        self.size = size
        self.tint = tint
    }

    static func il(_ name: String, _ size: CGFloat = 28) -> ArtIcon { return ArtIcon(.il(name), size: size) }
    static func ic(_ name: String, _ size: CGFloat = 24, tint: Color = Theme.wolf) -> ArtIcon { return ArtIcon(.ic(name), size: size, tint: tint) }
    static func tier(_ i: Int, _ size: CGFloat = 32) -> ArtIcon { return ArtIcon(.tier(i), size: size) }
    static func avatar(_ i: Int, _ size: CGFloat = 40) -> ArtIcon { return ArtIcon(.avatar(i), size: size) }

    var fileName: String {
        switch kind {
        case .il(let n): return "il-\(n)"
        case .ic(let n): return "ic-\(n)"
        case .tier(let i): return "tier-\(max(0, min(6, i)))"
        case .avatar(let i): return "avatar-\(max(0, min(10, i)))"
        case .raw(let n): return n
        }
    }

    var frameWidth: CGFloat {
        if case .tier = kind { return size * 120.0 / 148.0 }
        return size
    }

    var body: some View {
        SVGView(name: fileName, tint: tint)
            .frame(width: frameWidth, height: size)
            .accessibilityHidden(true)
    }
}

/// Liefert den Dateinamen einer Quest-/Abzeichen-Ikone aus dem Prototyp (Name wie in IL, z. B. „acorn“).
enum ArtNames {
    /// Ikonen, die es als il-*.svg gibt (für sichere Zugriffe).
    static let il: Set<String> = [
        "acorn", "bolt", "book", "calendar", "camera", "cards", "chest", "crown", "cup", "dice", "dumbbell", "fern", "flame", "flame-red", "flame-magic", "flower",
        "heart", "leaf", "lock", "mushroom", "piks", "profile", "signpost", "star", "stone", "talk", "tiles", "timer",
        "mic", "masks", "gamepad", "table", "sparkle", "scan", "target", "home", "freeze", "jar", "boost", "xp", "flask-10", "flask-15", "pilzhaufen", "coin-15", "coin-2", "coin-3", "coin-5"
    ]

    static func safeIL(_ n: String) -> String { return il.contains(n) ? n : "star" }
}
