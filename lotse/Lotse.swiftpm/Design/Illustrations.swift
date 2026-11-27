// Illustrations.swift – wortlose Vektor-Illustrationen mit der Qualle für Einführung, leere Zustände und Hilfeseiten.
// Nur aus Formen gezeichnet (keine Bilddateien), skaliert von 240 bis 520 pt; dezente Bewegung nur ohne „Bewegung reduzieren“.

import SwiftUI

// MARK: - Motive

enum ArtKind: String, CaseIterable, Identifiable {
    case welcome, privacy, models, images, memory, chains, skills, gallery, localModels, providers, chats
    var id: String { rawValue }

    /// Kurzer Name für die Übersicht – die Illustrationen selbst enthalten keinen Text.
    var caption: String {
        switch self {
        case .welcome: return "Willkommen"
        case .privacy: return "Datenschutz"
        case .models: return "Modelle"
        case .images: return "Bilder"
        case .memory: return "Gedächtnis"
        case .chains: return "Abläufe"
        case .skills: return "Skills"
        case .gallery: return "Galerie"
        case .localModels: return "Lokale Modelle"
        case .providers: return "Anbieter"
        case .chats: return "Chats"
        }
    }

    /// Szenen ohne eigene Umgebungsbewegung brauchen keinen Takt (die Qualle animiert sich selbst).
    fileprivate var hasAmbientMotion: Bool { self != .privacy }
}

// MARK: - Illustration

/// Ruhige Szene mit der Qualle im Seitenverhältnis 4 : 3; füllt die angebotene Breite.
/// Für VoiceOver ausgeblendet – der umgebende Text trägt die Aussage.
struct Illustration: View {
    var kind: ArtKind
    var animated: Bool = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let live = animated && !reduceMotion
        let ticking = live && kind.hasAmbientMotion
        GeometryReader { geo in
            TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: !ticking)) { timeline in
                ArtScene(kind: kind,
                         g: ArtGrid(size: geo.size),
                         t: ticking ? timeline.date.timeIntervalSinceReferenceDate : 0,
                         live: live)
            }
        }
        .aspectRatio(4.0 / 3.0, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

// MARK: - Übersicht

/// Alle Illustrationen untereinander (Diagnose und Vorführung).
struct IllustrationShowcase: View {
    var body: some View {
        ScrollView {
            LazyVStack(spacing: Theme.s8) {
                ForEach(ArtKind.allCases) { kind in
                    item(kind)
                }
                smallest
            }
            .padding(Theme.s6)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.canvas)
    }

    private func item(_ kind: ArtKind) -> some View {
        VStack(spacing: Theme.s2) {
            Illustration(kind: kind)
                .frame(maxWidth: 520)
            Text(kind.caption)
                .font(Typo.footnoteMedium)
                .foregroundStyle(Theme.inkSecondary)
        }
    }

    private var smallest: some View {
        VStack(spacing: Theme.s2) {
            Illustration(kind: .welcome)
                .frame(width: 240)
            Text("Kleinste Größe (240 pt)")
                .font(Typo.footnoteMedium)
                .foregroundStyle(Theme.inkTertiary)
        }
    }
}

// MARK: - Raster, Bewegung, Stil

/// Entwurfsraster 400 × 300: Alle Szenen sind in diesen Einheiten beschrieben und werden auf die echte Größe skaliert.
struct ArtGrid {
    let width: CGFloat
    let height: CGFloat
    let k: CGFloat
    let ox: CGFloat
    let oy: CGFloat

    init(size: CGSize) {
        let w = max(size.width, 0)
        let h = max(size.height, 0)
        let scale = min(w / 400, h / 300)
        let kk: CGFloat = scale.isFinite ? max(scale, 0) : 0
        width = w
        height = h
        k = kk
        ox = (w - 400 * kk) / 2
        oy = (h - 300 * kk) / 2
    }

    /// Länge in Entwurfseinheiten → Punkte.
    func s(_ v: CGFloat) -> CGFloat { v * k }
    func x(_ v: CGFloat) -> CGFloat { ox + v * k }
    func y(_ v: CGFloat) -> CGFloat { oy + v * k }
    func pt(_ px: CGFloat, _ py: CGFloat) -> CGPoint { CGPoint(x: x(px), y: y(py)) }
}

enum ArtMotion {
    /// Sinus zwischen −1 und 1.
    static func wave(_ t: Double, period: Double, phase: Double = 0) -> CGFloat {
        CGFloat(sin(2 * Double.pi * t / period + phase))
    }

    /// Fortschritt 0 … 1, der sich alle `period` Sekunden wiederholt.
    static func cycle(_ t: Double, period: Double, offset: Double = 0) -> Double {
        let v = (t / period + offset).truncatingRemainder(dividingBy: 1)
        return v < 0 ? v + 1 : v
    }

    /// Weiches Ein- und Ausblenden (smoothstep).
    static func ease(_ x: Double) -> Double {
        let c = min(max(x, 0), 1)
        return c * c * (3 - 2 * c)
    }
}

enum ArtStyle {
    /// Hintergrundfläche: kaum sichtbarer Verlauf von Hauch-Navy zu hellem Navy.
    static var backdrop: LinearGradient {
        LinearGradient(colors: [Theme.accentFaint, Theme.accentSoft],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

private extension View {
    /// Mittelpunkt in Entwurfseinheiten.
    func artPlace(_ g: ArtGrid, _ x: CGFloat, _ y: CGFloat) -> some View {
        position(x: g.x(x), y: g.y(y))
    }

    /// Größe in Entwurfseinheiten.
    func artFrame(_ g: ArtGrid, _ w: CGFloat, _ h: CGFloat) -> some View {
        frame(width: g.s(w), height: g.s(h))
    }

    /// Äußerst weicher Schatten für weiße Flächen.
    func artShadow(_ g: ArtGrid) -> some View {
        shadow(color: Theme.accent.opacity(0.07), radius: g.s(9), x: 0, y: g.s(3))
    }
}

// MARK: - Szenen-Verteiler

private struct ArtScene: View {
    let kind: ArtKind
    let g: ArtGrid
    let t: Double
    let live: Bool

    var body: some View {
        ZStack { content }
            .frame(width: g.width, height: g.height)
    }

    @ViewBuilder private var content: some View {
        switch kind {
        case .welcome: ArtWelcomeScene(g: g, t: t, live: live)
        case .privacy: ArtPrivacyScene(g: g, t: t, live: live)
        case .models: ArtModelsScene(g: g, t: t, live: live)
        case .images: ArtImagesScene(g: g, t: t, live: live)
        case .memory: ArtMemoryScene(g: g, t: t, live: live)
        case .chains: ArtChainsScene(g: g, t: t, live: live)
        case .skills: ArtSkillsScene(g: g, t: t, live: live)
        case .gallery: ArtGalleryScene(g: g, t: t, live: live)
        case .localModels: ArtLocalModelsScene(g: g, t: t, live: live)
        case .providers: ArtProvidersScene(g: g, t: t, live: live)
        case .chats: ArtChatsScene(g: g, t: t, live: live)
        }
    }
}

// MARK: - Gemeinsame Bausteine

/// Weiche, leicht unregelmäßige Fläche hinter jeder Szene.
private struct ArtBackdrop: View {
    let g: ArtGrid
    var cx: CGFloat = 200
    var cy: CGFloat = 150
    var w: CGFloat = 300
    var h: CGFloat = 240
    var radii: [CGFloat] = [1.0, 0.96, 0.99, 0.94, 1.0, 0.95, 0.98, 0.93]

    var body: some View {
        ArtBlobShape(radii: radii)
            .fill(ArtStyle.backdrop)
            .artFrame(g, w, h)
            .artPlace(g, cx, cy)
    }
}

/// Maske, die Linien an beiden Enden ausblendet.
private struct ArtFade: View {
    var body: some View {
        LinearGradient(colors: [Color.black.opacity(0), Color.black, Color.black, Color.black.opacity(0)],
                       startPoint: .leading, endPoint: .trailing)
    }
}

/// Punkte, die nacheinander aufleuchten (z. B. „wird gespeichert“, „ist verbunden“).
private struct ArtTravelDots: View {
    let g: ArtGrid
    let t: Double
    let live: Bool
    let points: [CGPoint]
    var d: CGFloat = 6
    var color: Color = Theme.accentMid

    var body: some View {
        ZStack {
            ForEach(0..<points.count, id: \.self) { i in
                Circle()
                    .fill(color)
                    .artFrame(g, d, d)
                    .opacity(level(i))
                    .artPlace(g, points[i].x, points[i].y)
            }
        }
    }

    private func level(_ i: Int) -> Double {
        guard live else { return 0.35 + 0.25 * Double(i) }
        let c = ArtMotion.cycle(t, period: 2.0, offset: -0.16 * Double(i))
        return 0.25 + 0.75 * max(0, sin(c * 2 * Double.pi))
    }
}

/// Aufsteigende Luftblasen (feine Ringe), die unten erscheinen und oben verblassen.
struct BubbleRiser: View {
    struct Bubble {
        var x: CGFloat
        var d: CGFloat
        var period: Double
        var offset: Double
    }

    let g: ArtGrid
    let t: Double
    let bubbles: [Bubble]
    let fromY: CGFloat
    let toY: CGFloat
    var drift: CGFloat = 0
    var grow: Bool = false
    var color: Color = Theme.accentMid

    var body: some View {
        ZStack {
            ForEach(0..<bubbles.count, id: \.self) { i in
                bubble(bubbles[i])
            }
        }
    }

    private func bubble(_ b: Bubble) -> some View {
        let p = ArtMotion.cycle(t, period: b.period, offset: b.offset)
        let pc = CGFloat(p)
        let sway = 4 * CGFloat(sin(p * 3 * Double.pi + b.offset * 6))
        let px = b.x + drift * pc + sway
        let py = fromY + (toY - fromY) * pc
        let d = grow ? b.d * (0.55 + 0.7 * pc) : b.d
        let fade = min(1, 1.6 * sin(p * Double.pi))
        return Circle()
            .stroke(color.opacity(0.6), lineWidth: g.s(1.6))
            .artFrame(g, d, d)
            .opacity(fade)
            .artPlace(g, px, py)
    }
}

/// Geschlossenes Vorhängeschloss aus Formen (Bügel, Körper, Schlüsselloch).
struct PadlockView: View {
    var size: CGFloat
    var color: Color = Theme.accent
    var hole: Color = .white

    var body: some View {
        ZStack {
            ArtShackleShape()
                .stroke(color, style: StrokeStyle(lineWidth: size * 0.13, lineCap: .round))
                .frame(width: size * 0.5, height: size * 0.5)
                .offset(y: -size * 0.2)
            RoundedRectangle(cornerRadius: size * 0.14, style: .continuous)
                .fill(color)
                .frame(width: size * 0.8, height: size * 0.56)
                .offset(y: size * 0.18)
            keyhole
        }
        .frame(width: size, height: size)
    }

    private var keyhole: some View {
        ZStack {
            Circle()
                .fill(hole)
                .frame(width: size * 0.15, height: size * 0.15)
                .offset(y: size * 0.13)
            Capsule()
                .fill(hole)
                .frame(width: size * 0.07, height: size * 0.16)
                .offset(y: size * 0.21)
        }
    }
}

/// Prozessor-Symbol: abgerundetes Quadrat mit Anschlussbeinchen.
struct ArtChipGlyph: View {
    var size: CGFloat
    var core: Color = Theme.accent
    var pinColor: Color = Theme.accentMid
    var die: Color = Theme.accentLine
    var pinCount: Int = 3

    var body: some View {
        ZStack {
            ArtChipPinsShape(pins: pinCount, coreFraction: 0.62)
                .stroke(pinColor, style: StrokeStyle(lineWidth: size * 0.075, lineCap: .round))
            RoundedRectangle(cornerRadius: size * 0.13, style: .continuous)
                .fill(core)
                .frame(width: size * 0.62, height: size * 0.62)
            RoundedRectangle(cornerRadius: size * 0.05, style: .continuous)
                .strokeBorder(die, lineWidth: max(1, size * 0.05))
                .frame(width: size * 0.28, height: size * 0.28)
        }
        .frame(width: size, height: size)
    }
}

// MARK: - Willkommen

private struct ArtWelcomeScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    private static let bubbles: [BubbleRiser.Bubble] = [
        BubbleRiser.Bubble(x: 118, d: 10, period: 8.0, offset: 0.10),
        BubbleRiser.Bubble(x: 96, d: 6, period: 10.5, offset: 0.55),
        BubbleRiser.Bubble(x: 276, d: 12, period: 9.0, offset: 0.35),
        BubbleRiser.Bubble(x: 300, d: 7, period: 7.0, offset: 0.80),
        BubbleRiser.Bubble(x: 318, d: 5, period: 11.0, offset: 0.20)
    ]

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 200, cy: 146, w: 304, h: 244)
            waves
            BubbleRiser(g: g, t: t, bubbles: ArtWelcomeScene.bubbles, fromY: 204, toY: 46)
            Jelly(size: g.s(104), mood: .happy, animated: live)
                .artPlace(g, 200, 128)
        }
    }

    private var waves: some View {
        ZStack {
            waveLine(y: 212, width: 272, phase: 0.0, color: Theme.accentMid.opacity(0.45))
            waveLine(y: 230, width: 228, phase: 1.4, color: Theme.accentLine)
            waveLine(y: 246, width: 176, phase: 2.6, color: Theme.accentLine.opacity(0.75))
        }
    }

    private func waveLine(y: CGFloat, width: CGFloat, phase: Double, color: Color) -> some View {
        ArtWaveShape(phase: CGFloat(phase + t * 0.8), amplitude: 0.26, waves: 2.5)
            .stroke(color, style: StrokeStyle(lineWidth: g.s(2.4), lineCap: .round))
            .artFrame(g, width, 20)
            .mask { ArtFade() }
            .artPlace(g, 200, y)
    }
}

// MARK: - Datenschutz

private struct ArtPrivacyScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    var body: some View {
        ZStack {
            Circle()
                .fill(ArtStyle.backdrop)
                .artFrame(g, 264, 264)
                .artPlace(g, 200, 150)
            phone
            screenLines
            Jelly(size: g.s(70), mood: .idle, animated: live)
                .artPlace(g, 200, 142)
            lockBadge
        }
    }

    private var phone: some View {
        ZStack {
            RoundedRectangle(cornerRadius: g.s(28), style: .continuous)
                .fill(Theme.surface)
            RoundedRectangle(cornerRadius: g.s(28), style: .continuous)
                .strokeBorder(Theme.accentLine, lineWidth: g.s(2.5))
            Capsule()
                .fill(Theme.accentTile)
                .artFrame(g, 34, 9)
                .offset(y: g.s(-95))
            Capsule()
                .fill(Theme.accentLine)
                .artFrame(g, 42, 4)
                .offset(y: g.s(101))
        }
        .artFrame(g, 128, 226)
        .artShadow(g)
        .artPlace(g, 200, 152)
    }

    private var screenLines: some View {
        ZStack {
            Capsule()
                .fill(Theme.accentTile)
                .artFrame(g, 64, 7)
                .artPlace(g, 200, 200)
            Capsule()
                .fill(Theme.accentTile)
                .artFrame(g, 42, 7)
                .artPlace(g, 200, 214)
        }
    }

    private var lockBadge: some View {
        ZStack {
            Circle()
                .fill(Theme.surface)
            Circle()
                .fill(Theme.accent)
                .padding(g.s(5))
            PadlockView(size: g.s(26), color: .white, hole: Theme.accent)
        }
        .artFrame(g, 64, 64)
        .artShadow(g)
        .artPlace(g, 264, 232)
    }
}

// MARK: - Modelle

private struct ArtModelsScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    private static let rx: CGFloat = 146
    private static let ry: CGFloat = 86
    private static let cx: CGFloat = 200
    private static let cy: CGFloat = 156
    /// Startwinkel in Grad: Gerät, Chip, Cloud, kleiner Punkt.
    private static let baseAngles: [Double] = [190, 330, 75, 132]

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 200, cy: 152, w: 316, h: 250)
            orbit
            ForEach(0..<4, id: \.self) { i in
                if !isFront(i) { satellite(i) }
            }
            Jelly(size: g.s(96), mood: .idle, animated: live)
                .artPlace(g, 200, 146)
            ForEach(0..<4, id: \.self) { i in
                if isFront(i) { satellite(i) }
            }
        }
    }

    private var orbit: some View {
        Ellipse()
            .stroke(Theme.accentLine,
                    style: StrokeStyle(lineWidth: g.s(1.5), lineCap: .round, dash: [g.s(2), g.s(7)]))
            .artFrame(g, ArtModelsScene.rx * 2, ArtModelsScene.ry * 2)
            .artPlace(g, ArtModelsScene.cx, ArtModelsScene.cy)
    }

    /// Eine Umdrehung dauert 60 s.
    private func angle(_ i: Int) -> Double {
        ArtModelsScene.baseAngles[i] * Double.pi / 180 + t * 2 * Double.pi / 60
    }

    /// Untere Bahnhälfte liegt „vorn“ (vor der Qualle).
    private func isFront(_ i: Int) -> Bool { sin(angle(i)) >= 0 }

    @ViewBuilder private func satellite(_ i: Int) -> some View {
        let a = angle(i)
        let px = ArtModelsScene.cx + ArtModelsScene.rx * CGFloat(cos(a))
        let py = ArtModelsScene.cy + ArtModelsScene.ry * CGFloat(sin(a))
        let scale = 0.9 + 0.1 * CGFloat(sin(a))
        if i == 3 {
            Circle()
                .fill(Theme.accentMid)
                .artFrame(g, 10, 10)
                .scaleEffect(scale)
                .artPlace(g, px, py)
        } else {
            ArtOrbitBadge(g: g, glyph: i)
                .scaleEffect(scale)
                .artPlace(g, px, py)
        }
    }
}

/// Weißer Kreis mit Symbol: 0 = Gerät, 1 = Chip, sonst Cloud.
private struct ArtOrbitBadge: View {
    let g: ArtGrid
    let glyph: Int

    var body: some View {
        ZStack {
            Circle()
                .fill(Theme.surface)
            Circle()
                .strokeBorder(Theme.accentLine, lineWidth: g.s(1.5))
            symbol
        }
        .artFrame(g, 50, 50)
        .artShadow(g)
    }

    @ViewBuilder private var symbol: some View {
        switch glyph {
        case 0:
            ArtPhoneGlyph(g: g)
        case 1:
            ArtChipGlyph(size: g.s(30))
        default:
            CloudShape()
                .fill(Theme.accent)
                .artFrame(g, 28, 18)
        }
    }
}

private struct ArtPhoneGlyph: View {
    let g: ArtGrid

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: g.s(4.5), style: .continuous)
                .strokeBorder(Theme.accent, lineWidth: g.s(2.2))
                .artFrame(g, 16, 25)
            Capsule()
                .fill(Theme.accent)
                .artFrame(g, 6, 2.2)
                .offset(y: g.s(8))
        }
    }
}

// MARK: - Bilder

private struct ArtImagesScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 206, cy: 150, w: 318, h: 242)
            Ellipse()
                .fill(Theme.accentLine.opacity(0.45))
                .artFrame(g, 128, 10)
                .artPlace(g, 292, 266)
            easel
            canvasBoard
            // Pinsel hängt an der rechten Tentakelspitze und schwingt mit ihr
            ArtBrush(g: g)
                .rotationEffect(.degrees(40))
                .artPlace(g, brushAt.x, brushAt.y)
            Jelly(size: g.s(96), mood: .writing, animated: live)
                .artPlace(g, 118, 152)
        }
    }

    /// Mittelpunkt des Pinsels: rechte Tentakelspitze (gleiche Formel wie JellyPainter, Stimmung „schreibt“)
    /// plus halbe Pinsellänge in Pinselrichtung.
    private var brushAt: CGPoint {
        let w: Double = 96, h = w * 1.3
        let ph = live ? (t / 1.9).truncatingRemainder(dividingBy: 1) : 0
        let pulse = 0.5 - 0.5 * cos(2 * .pi * ph)
        let float = -0.03 * h * 0.9 * sin(2 * .pi * ph - 0.9)
        let bw = w * 0.90 * (1 - 0.10 * pulse)
        let bh = w * 0.50 * (1 + 0.08 * pulse)
        let yb = h * 0.07 + float + bh
        let x0 = w / 2 + bw * 0.30
        let len = h * 0.33 * (1 - 0.06 * pulse)
        let tipX = x0 + w * 0.07 * 1.1 * sin(2 * .pi * (ph - 0.85) + 3 * 1.3) + 0.30 * w * 0.12 * pulse
        let tipY = yb - w * 0.03 + len
        let gx = 118 - w / 2 + tipX, gy = 152 - h / 2 + tipY
        let a = 40.0 * .pi / 180, r = 29.0
        return CGPoint(x: gx + r * sin(a), y: gy - r * cos(a))
    }

    private var easel: some View {
        ZStack {
            ArtSegmentShape(a: g.pt(292, 70), b: g.pt(292, 258))
                .stroke(Theme.accentLine, style: StrokeStyle(lineWidth: g.s(4), lineCap: .round))
            ArtSegmentShape(a: g.pt(292, 56), b: g.pt(246, 264))
                .stroke(Theme.accentMid, style: StrokeStyle(lineWidth: g.s(5), lineCap: .round))
            ArtSegmentShape(a: g.pt(292, 56), b: g.pt(338, 264))
                .stroke(Theme.accentMid, style: StrokeStyle(lineWidth: g.s(5), lineCap: .round))
            ArtSegmentShape(a: g.pt(228, 189), b: g.pt(356, 189))
                .stroke(Theme.accent, style: StrokeStyle(lineWidth: g.s(6), lineCap: .round))
        }
    }

    private var canvasBoard: some View {
        ZStack {
            RoundedRectangle(cornerRadius: g.s(10), style: .continuous)
                .fill(Theme.surface)
            landscape
                .clipShape(RoundedRectangle(cornerRadius: g.s(10), style: .continuous))
            RoundedRectangle(cornerRadius: g.s(10), style: .continuous)
                .strokeBorder(Theme.accentLine, lineWidth: g.s(2))
        }
        .artFrame(g, 120, 94)
        .artShadow(g)
        .artPlace(g, 292, 136)
    }

    private var landscape: some View {
        ZStack {
            Circle()
                .fill(Theme.warning.opacity(0.5))
                .artFrame(g, 17, 17)
                .offset(x: g.s(28), y: g.s(-22))
            ArtHillShape(startY: 0.64, endY: 0.52, peakX: 0.66, peakY: 0.30)
                .fill(Theme.accentLine)
            ArtHillShape(startY: 0.72, endY: 0.90, peakX: 0.28, peakY: 0.56)
                .fill(Theme.accentMid.opacity(0.85))
            ArtSwooshShape()
                .trim(from: 0, to: swooshDraw)
                .stroke(Theme.accent.opacity(0.5 * swooshFade),
                        style: StrokeStyle(lineWidth: g.s(3), lineCap: .round))
                .artFrame(g, 34, 12)
                .offset(x: g.s(-26), y: g.s(-24))
        }
    }

    /// Pinselstrich: zeichnet sich in 3 s, bleibt stehen, blendet aus (6,5 s Takt).
    private var swooshPhase: Double { ArtMotion.cycle(t, period: 6.5) }

    private var swooshDraw: CGFloat {
        guard live else { return 1 }
        return CGFloat(ArtMotion.ease(swooshPhase / 0.45))
    }

    private var swooshFade: Double {
        guard live else { return 1 }
        let c = swooshPhase
        return c > 0.86 ? max(0, 1 - (c - 0.86) / 0.14) : 1
    }
}

/// Pinsel mit Spitze nach oben (wird von außen gedreht).
private struct ArtBrush: View {
    let g: ArtGrid

    var body: some View {
        ZStack {
            Capsule()
                .fill(Theme.accentMid)
                .artFrame(g, 10, 22)
                .offset(y: g.s(-22))
            Capsule()
                .fill(Theme.accent)
                .artFrame(g, 7, 44)
                .offset(y: g.s(12))
            RoundedRectangle(cornerRadius: g.s(2), style: .continuous)
                .fill(Theme.accentLine)
                .artFrame(g, 10, 8)
                .offset(y: g.s(-9))
        }
        .artFrame(g, 12, 70)
    }
}

// MARK: - Gedächtnis

private struct ArtMemoryScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    private static let dots: [CGPoint] = [CGPoint(x: 170, y: 136), CGPoint(x: 186, y: 129), CGPoint(x: 202, y: 125)]

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 208, cy: 150, w: 316, h: 240)
            noteCard(lines: Theme.accentTile, bookmark: false)
                .rotationEffect(.degrees(8))
                .artPlace(g, 292, 112)
            noteCard(lines: Theme.accentTile, bookmark: false)
                .rotationEffect(.degrees(-4))
                .artPlace(g, 282, 138)
            noteCard(lines: Theme.accentLine, bookmark: true)
                .rotationEffect(.degrees(1.5 + 1.2 * Double(ArtMotion.wave(t, period: 7))))
                .offset(y: g.s(2.5) * ArtMotion.wave(t, period: 5.5, phase: 1))
                .artPlace(g, 274, 168)
            ArtTravelDots(g: g, t: t, live: live, points: ArtMemoryScene.dots)
            Jelly(size: g.s(96), mood: .idle, animated: live)
                .artPlace(g, 114, 160)
        }
    }

    private func noteCard(lines: Color, bookmark: Bool) -> some View {
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: g.s(16), style: .continuous)
                .fill(Theme.surface)
            RoundedRectangle(cornerRadius: g.s(16), style: .continuous)
                .strokeBorder(Theme.accentLine, lineWidth: g.s(1.5))
            VStack(alignment: .leading, spacing: g.s(10)) {
                Capsule().fill(lines).artFrame(g, 72, 7)
                Capsule().fill(lines).artFrame(g, 48, 7)
            }
            .padding(.leading, g.s(18))
            .padding(.top, g.s(30))
        }
        .artFrame(g, 132, 84)
        .overlay(alignment: .topTrailing) {
            if bookmark {
                ArtBookmarkShape()
                    .fill(Theme.accent)
                    .artFrame(g, 15, 26)
                    .padding(.trailing, g.s(18))
                    .offset(y: g.s(-3))
            }
        }
        .artShadow(g)
    }
}

// MARK: - Ketten

private struct ArtChainsScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    /// Start an der Qualle, dann drei Schritte.
    private static let stops: [CGPoint] = [CGPoint(x: 110, y: 142), CGPoint(x: 170, y: 116),
                                           CGPoint(x: 252, y: 180), CGPoint(x: 334, y: 120)]

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 210, cy: 150, w: 336, h: 236)
            connector
            arrow(from: 1)
            arrow(from: 2)
            node(at: ArtChainsScene.stops[1], kind: 0)
            node(at: ArtChainsScene.stops[2], kind: 1)
            node(at: ArtChainsScene.stops[3], kind: 2)
            Jelly(size: g.s(80), mood: .idle, animated: live)
                .artPlace(g, 70, 156)
        }
    }

    /// Gestrichelte Verbindung, deren Striche langsam vorwärts wandern.
    private var connector: some View {
        let unit = g.s(5) + g.s(6)
        let flow = live ? CGFloat(ArtMotion.cycle(t, period: 1.6)) : 0
        let points = ArtChainsScene.stops.map { g.pt($0.x, $0.y) }
        return ArtChainShape(points: points)
            .stroke(Theme.accentMid.opacity(0.7),
                    style: StrokeStyle(lineWidth: g.s(2.2), lineCap: .round,
                                       dash: [g.s(5), g.s(6)], dashPhase: unit * (1 - flow)))
    }

    /// Pfeilspitze in der Mitte des Abschnitts i → i+1, in Laufrichtung gedreht.
    private func arrow(from i: Int) -> some View {
        let p = ArtChainsScene.stops[i]
        let q = ArtChainsScene.stops[i + 1]
        let dx = q.x - p.x
        let dy = q.y - p.y
        // Tangente der Kurve (waagerechte Kontrollpunkte) in der Mitte: (0,75·dx, 1,5·dy)
        let angle = atan2(Double(2 * dy), Double(dx))
        return ArtChevronShape()
            .stroke(Theme.accentMid, style: StrokeStyle(lineWidth: g.s(2.4), lineCap: .round, lineJoin: .round))
            .artFrame(g, 8, 12)
            .rotationEffect(.radians(angle))
            .artPlace(g, (p.x + q.x) / 2, (p.y + q.y) / 2)
    }

    private func node(at p: CGPoint, kind: Int) -> some View {
        ZStack {
            RoundedRectangle(cornerRadius: g.s(15), style: .continuous)
                .fill(kind == 2 ? Theme.accent : Theme.surface)
            if kind != 2 {
                RoundedRectangle(cornerRadius: g.s(15), style: .continuous)
                    .strokeBorder(Theme.accentLine, lineWidth: g.s(1.5))
            }
            nodeGlyph(kind)
        }
        .artFrame(g, 62, 50)
        .artShadow(g)
        .artPlace(g, p.x, p.y)
    }

    @ViewBuilder private func nodeGlyph(_ kind: Int) -> some View {
        switch kind {
        case 0:
            VStack(alignment: .leading, spacing: g.s(6)) {
                Capsule().fill(Theme.accentLine).artFrame(g, 30, 6)
                Capsule().fill(Theme.accentLine).artFrame(g, 20, 6)
            }
        case 1:
            ArtMountainShape()
                .fill(Theme.accentMid)
                .artFrame(g, 26, 16)
        default:
            ArtCheckShape()
                .stroke(Color.white, style: StrokeStyle(lineWidth: g.s(3.4), lineCap: .round, lineJoin: .round))
                .artFrame(g, 22, 17)
        }
    }
}

// MARK: - Skills

private struct ArtSkillsScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 206, cy: 150, w: 316, h: 244)
            Ellipse()
                .fill(Theme.accentLine.opacity(0.45))
                .artFrame(g, 176, 12)
                .artPlace(g, 284, 230)
            book
            Jelly(size: g.s(100), mood: .happy, animated: live)
                .artPlace(g, 116, 152)
        }
    }

    /// Aufgeschlagenes Buch mit Lesezeichen – wie das Buch-Symbol der Skills in der Seitenleiste.
    private var book: some View {
        ZStack {
            // Lesezeichen hängt unten aus dem Buch, wippt kaum merklich
            ArtBookmarkShape()
                .fill(Theme.accentMid)
                .artFrame(g, 14, 46)
                .rotationEffect(.degrees(live ? 2 * Double(ArtMotion.wave(t, period: 3.2)) : 0), anchor: .top)
                .artPlace(g, 302, 226)
            // Einband (navy, etwas größer als die Seiten)
            ArtBookPageShape()
                .fill(Theme.accent)
                .scaleEffect(x: -1, y: 1)
                .artFrame(g, 90, 112)
                .artPlace(g, 239, 166)
            ArtBookPageShape()
                .fill(Theme.accent)
                .artFrame(g, 90, 112)
                .artPlace(g, 329, 166)
            // Seiten
            page(mirrored: true)
                .artPlace(g, 242, 158)
            page(mirrored: false)
                .artPlace(g, 326, 158)
        }
    }

    private func page(mirrored: Bool) -> some View {
        ZStack(alignment: .topLeading) {
            ArtBookPageShape()
                .fill(Theme.surface)
                .scaleEffect(x: mirrored ? -1 : 1, y: 1)
            VStack(alignment: .leading, spacing: g.s(9)) {
                ForEach(0..<4, id: \.self) { i in
                    Capsule()
                        .fill(i == 0 ? Theme.accentMid.opacity(0.75) : Theme.accentLine)
                        .frame(width: g.s(i == 0 ? 34 : (i == 3 ? 40 : 56)), height: g.s(i == 0 ? 6 : 5))
                }
            }
            .padding(.top, g.s(26))
            .padding(.leading, g.s(mirrored ? 14 : 16))
        }
        .artFrame(g, 82, 104)
    }
}

/// Eine Buchseite (Rücken links): oben und unten zum Rücken hin leicht durchhängend.
struct ArtBookPageShape: Shape {
    func path(in rect: CGRect) -> Path {
        let w = rect.width, h = rect.height
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.minY + h * 0.09))
        p.addQuadCurve(to: CGPoint(x: rect.maxX, y: rect.minY + h * 0.02),
                       control: CGPoint(x: rect.minX + w * 0.42, y: rect.minY - h * 0.01))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - h * 0.06))
        p.addQuadCurve(to: CGPoint(x: rect.minX, y: rect.maxY),
                       control: CGPoint(x: rect.minX + w * 0.42, y: rect.maxY - h * 0.08))
        p.closeSubpath()
        return p
    }
}

// MARK: - Galerie

private struct ArtGalleryScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    private static let sleepBubbles: [BubbleRiser.Bubble] = [
        BubbleRiser.Bubble(x: 146, d: 7, period: 5.5, offset: 0.0),
        BubbleRiser.Bubble(x: 150, d: 10, period: 5.5, offset: 0.33),
        BubbleRiser.Bubble(x: 144, d: 13, period: 5.5, offset: 0.66)
    ]

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 206, cy: 150, w: 320, h: 240)
            pictureFrame(w: 120, h: 90, dashed: false)
                .artPlace(g, 232, 100)
            pictureFrame(w: 62, h: 80, dashed: false)
                .rotationEffect(.degrees(1.4 * Double(ArtMotion.wave(t, period: 6.5))), anchor: .top)
                .artPlace(g, 334, 112)
            pictureFrame(w: 100, h: 74, dashed: true)
                .artPlace(g, 282, 204)
            BubbleRiser(g: g, t: t, bubbles: ArtGalleryScene.sleepBubbles,
                        fromY: 120, toY: 52, drift: 12, grow: true)
            Jelly(size: g.s(92), mood: .sleeping, animated: live)
                .artPlace(g, 108, 176)
        }
    }

    @ViewBuilder private func pictureFrame(w: CGFloat, h: CGFloat, dashed: Bool) -> some View {
        if dashed {
            ZStack {
                RoundedRectangle(cornerRadius: g.s(12), style: .continuous)
                    .strokeBorder(Theme.accentLine,
                                  style: StrokeStyle(lineWidth: g.s(2), lineCap: .round, dash: [g.s(6), g.s(6)]))
                ArtPlusShape()
                    .stroke(Theme.accentLine, style: StrokeStyle(lineWidth: g.s(2.6), lineCap: .round))
                    .artFrame(g, 18, 18)
            }
            .artFrame(g, w, h)
        } else {
            ZStack {
                RoundedRectangle(cornerRadius: g.s(12), style: .continuous)
                    .fill(Theme.surface)
                RoundedRectangle(cornerRadius: g.s(12), style: .continuous)
                    .strokeBorder(Theme.accentLine, lineWidth: g.s(1.5))
                mat(w: w - 16, h: h - 16)
            }
            .artFrame(g, w, h)
            .artShadow(g)
        }
    }

    /// Leeres Passepartout mit Berg- und Sonnensymbol.
    private func mat(w: CGFloat, h: CGFloat) -> some View {
        ZStack {
            RoundedRectangle(cornerRadius: g.s(7), style: .continuous)
                .fill(Theme.accentFaint)
            ArtMountainShape()
                .fill(Theme.accentLine)
                .artFrame(g, w * 0.8, h * 0.46)
                .offset(y: g.s(h * 0.27))
            Circle()
                .fill(Theme.accentLine)
                .artFrame(g, 9, 9)
                .offset(x: g.s(w * 0.2), y: g.s(-h * 0.2))
        }
        .artFrame(g, w, h)
        .clipShape(RoundedRectangle(cornerRadius: g.s(7), style: .continuous))
    }
}

// MARK: - Lokale Modelle

private struct ArtLocalModelsScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 204, cy: 152, w: 316, h: 248)
            chipBadge
            downloadArrow
            Jelly(size: g.s(94), mood: .thinking, animated: live)
                .artPlace(g, 106, 162)
        }
    }

    private var chipBadge: some View {
        ZStack {
            Circle()
                .fill(Theme.surface)
                .artFrame(g, 112, 112)
                .artShadow(g)
            ProgressRing(fraction: 0.62, lineWidth: g.s(6))
                .artFrame(g, 128, 128)
            ArtChipGlyph(size: g.s(70), core: Theme.accent, pinColor: Theme.accentMid,
                         die: Color.white.opacity(0.35))
        }
        .artPlace(g, 282, 188)
    }

    /// Pfeil nach unten, der sanft wippt.
    private var downloadArrow: some View {
        let bob: CGFloat = 3 + 3 * ArtMotion.wave(t, period: 2.4)
        return ZStack {
            ArtSegmentShape(a: g.pt(282, 46), b: g.pt(282, 100))
                .stroke(Theme.accentMid, style: StrokeStyle(lineWidth: g.s(6), lineCap: .round))
            ArtPolylineShape(points: [g.pt(264, 84), g.pt(282, 102), g.pt(300, 84)])
                .stroke(Theme.accentMid, style: StrokeStyle(lineWidth: g.s(6), lineCap: .round, lineJoin: .round))
        }
        .offset(y: g.s(bob))
    }
}

// MARK: - Anbieter

private struct ArtProvidersScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    private static let dots: [CGPoint] = [CGPoint(x: 292, y: 132), CGPoint(x: 292, y: 148), CGPoint(x: 292, y: 164)]

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 204, cy: 150, w: 316, h: 240)
            cloud
            ArtTravelDots(g: g, t: t, live: live, points: ArtProvidersScene.dots)
            KeyShape()
                .fill(Theme.accent)
                .artFrame(g, 132, 52)
                .rotationEffect(.degrees(-16))
                .artShadow(g)
                .artPlace(g, 290, 204)
            Jelly(size: g.s(100), mood: .idle, animated: live)
                .artPlace(g, 116, 156)
        }
    }

    /// Kleine Wolke, die langsam hin und her treibt.
    private var cloud: some View {
        let drift = 5 * ArtMotion.wave(t, period: 9)
        return ZStack {
            CloudShape()
                .fill(Theme.surface)
            CloudShape()
                .stroke(Theme.accentLine, style: StrokeStyle(lineWidth: g.s(2), lineJoin: .round))
        }
        .artFrame(g, 96, 60)
        .artShadow(g)
        .offset(x: g.s(drift))
        .artPlace(g, 292, 84)
    }
}

// MARK: - Chats

private struct ArtChatsScene: View {
    let g: ArtGrid
    let t: Double
    let live: Bool

    var body: some View {
        ZStack {
            ArtBackdrop(g: g, cx: 206, cy: 148, w: 320, h: 240)
            userBubble
            replyBubble
            Jelly(size: g.s(92), mood: .idle, animated: live)
                .artPlace(g, 100, 200)
        }
    }

    /// Eigene Nachricht: Navy-Tönung, Schwanz rechts.
    private var userBubble: some View {
        ZStack {
            ArtSpeechBubbleShape(tailOnLeft: false)
                .fill(Theme.accentLine)
            VStack(alignment: .leading, spacing: g.s(9)) {
                Capsule().fill(Color.white.opacity(0.8)).artFrame(g, 92, 7)
                Capsule().fill(Color.white.opacity(0.8)).artFrame(g, 58, 7)
            }
            .offset(y: g.s(-6))
        }
        .artFrame(g, 150, 70)
        .artPlace(g, 266, 90)
    }

    /// Antwort der Qualle: weiß mit Haarlinie, darin Tipp-Punkte.
    private var replyBubble: some View {
        ZStack {
            ArtSpeechBubbleShape(tailOnLeft: true)
                .fill(Theme.surface)
            ArtSpeechBubbleShape(tailOnLeft: true)
                .stroke(Theme.hairline, lineWidth: g.s(1.5))
            typingDots
                .offset(y: g.s(-6))
        }
        .artFrame(g, 128, 70)
        .artShadow(g)
        .artPlace(g, 222, 182)
    }

    private var typingDots: some View {
        HStack(spacing: g.s(8)) {
            ForEach(0..<3, id: \.self) { i in
                Circle()
                    .fill(Theme.accentMid)
                    .artFrame(g, 9, 9)
                    .offset(y: -g.s(4) * hop(i))
                    .opacity(0.5 + 0.5 * Double(hop(i)))
            }
        }
    }

    private func hop(_ i: Int) -> CGFloat {
        guard live else { return 0 }
        let c = ArtMotion.cycle(t, period: 1.5, offset: -0.14 * Double(i))
        return c < 0.4 ? CGFloat(sin(c / 0.4 * Double.pi)) : 0
    }
}

// MARK: - Formen

/// Weiche, geschlossene Fläche durch Punkte auf einer Ellipse (Catmull-Rom → Bézier).
struct ArtBlobShape: Shape {
    var radii: [CGFloat] = [1.0, 0.96, 0.99, 0.94, 1.0, 0.95, 0.98, 0.93]

    func path(in rect: CGRect) -> Path {
        let n = radii.count
        guard n >= 3 else { return Path(ellipseIn: rect) }
        let c = CGPoint(x: rect.midX, y: rect.midY)
        var pts: [CGPoint] = []
        for i in 0..<n {
            let a = Double(i) / Double(n) * 2 * Double.pi - Double.pi / 2
            let r = radii[i]
            pts.append(CGPoint(x: c.x + rect.width / 2 * r * CGFloat(cos(a)),
                               y: c.y + rect.height / 2 * r * CGFloat(sin(a))))
        }
        var p = Path()
        p.move(to: pts[0])
        for i in 0..<n {
            let p0 = pts[(i + n - 1) % n]
            let p1 = pts[i]
            let p2 = pts[(i + 1) % n]
            let p3 = pts[(i + 2) % n]
            let c1 = CGPoint(x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6)
            let c2 = CGPoint(x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6)
            p.addCurve(to: p2, control1: c1, control2: c2)
        }
        p.closeSubpath()
        return p
    }
}

/// Sanfte Wellenlinie über die volle Breite.
struct ArtWaveShape: Shape {
    var phase: CGFloat
    var amplitude: CGFloat = 0.3
    var waves: CGFloat = 2.5

    func path(in rect: CGRect) -> Path {
        var p = Path()
        let steps = 60
        for i in 0...steps {
            let f = CGFloat(i) / CGFloat(steps)
            let angle = f * waves * 2 * CGFloat.pi + phase
            let px = rect.minX + rect.width * f
            let py = rect.midY + rect.height * amplitude * CGFloat(sin(Double(angle)))
            if i == 0 {
                p.move(to: CGPoint(x: px, y: py))
            } else {
                p.addLine(to: CGPoint(x: px, y: py))
            }
        }
        return p
    }
}

/// Vier-Zacken-Stern mit nach innen gewölbten Flanken.
struct ArtSparkleShape: Shape {
    var pinch: CGFloat = 0.2

    func path(in rect: CGRect) -> Path {
        let c = CGPoint(x: rect.midX, y: rect.midY)
        let rx = rect.width / 2
        let ry = rect.height / 2
        var p = Path()
        p.move(to: CGPoint(x: c.x, y: c.y - ry))
        p.addQuadCurve(to: CGPoint(x: c.x + rx, y: c.y),
                       control: CGPoint(x: c.x + rx * pinch, y: c.y - ry * pinch))
        p.addQuadCurve(to: CGPoint(x: c.x, y: c.y + ry),
                       control: CGPoint(x: c.x + rx * pinch, y: c.y + ry * pinch))
        p.addQuadCurve(to: CGPoint(x: c.x - rx, y: c.y),
                       control: CGPoint(x: c.x - rx * pinch, y: c.y + ry * pinch))
        p.addQuadCurve(to: CGPoint(x: c.x, y: c.y - ry),
                       control: CGPoint(x: c.x - rx * pinch, y: c.y - ry * pinch))
        p.closeSubpath()
        return p
    }
}

/// Bügel des Vorhängeschlosses: Halbkreis oben, zwei gerade Schenkel.
struct ArtShackleShape: Shape {
    func path(in rect: CGRect) -> Path {
        let r = rect.width / 2
        let cy = rect.minY + r
        let lift = r * 4 / 3   // kubischer Halbkreis: Kontrollpunkte 4/3 r über der Mitte
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX, y: cy))
        p.addCurve(to: CGPoint(x: rect.maxX, y: cy),
                   control1: CGPoint(x: rect.minX, y: cy - lift),
                   control2: CGPoint(x: rect.maxX, y: cy - lift))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        return p
    }
}

/// Anschlussbeinchen eines Chips (der Kern wird separat darübergelegt).
struct ArtChipPinsShape: Shape {
    var pins: Int = 3
    var coreFraction: CGFloat = 0.62

    func path(in rect: CGRect) -> Path {
        var p = Path()
        let side = min(rect.width, rect.height)
        let c = CGPoint(x: rect.midX, y: rect.midY)
        let half = side * coreFraction / 2
        let outer = side / 2 * 0.92
        let count = max(pins, 1)
        for i in 0..<count {
            let f = (CGFloat(i) + 1) / (CGFloat(count) + 1)
            let o = -half + 2 * half * f
            p.move(to: CGPoint(x: c.x + o, y: c.y - half))
            p.addLine(to: CGPoint(x: c.x + o, y: c.y - outer))
            p.move(to: CGPoint(x: c.x + o, y: c.y + half))
            p.addLine(to: CGPoint(x: c.x + o, y: c.y + outer))
            p.move(to: CGPoint(x: c.x - half, y: c.y + o))
            p.addLine(to: CGPoint(x: c.x - outer, y: c.y + o))
            p.move(to: CGPoint(x: c.x + half, y: c.y + o))
            p.addLine(to: CGPoint(x: c.x + outer, y: c.y + o))
        }
        return p
    }
}

/// Kleine Wolke aus drei Bögen mit flacher Unterkante – eine Kontur, lässt sich füllen und umranden.
struct CloudShape: Shape {
    func path(in rect: CGRect) -> Path {
        // Entwurf in 160 × 100: links kleiner, Mitte großer, rechts mittlerer Kreis
        let sx = rect.width / 160
        let sy = rect.height / 100
        let c1 = CGPoint(x: 32, y: 68)
        let r1: CGFloat = 32
        let c2 = CGPoint(x: 80, y: 46)
        let r2: CGFloat = 46
        let c3 = CGPoint(x: 122, y: 62)
        let r3: CGFloat = 38
        let i12 = CloudShape.upperIntersection(c1, r1, c2, r2)
        let i23 = CloudShape.upperIntersection(c2, r2, c3, r3)
        var pts: [CGPoint] = []
        CloudShape.appendArc(&pts, center: c1, radius: r1,
                             from: CGFloat.pi / 2, to: CloudShape.angle(of: i12, around: c1))
        CloudShape.appendArc(&pts, center: c2, radius: r2,
                             from: CloudShape.angle(of: i12, around: c2), to: CloudShape.angle(of: i23, around: c2))
        CloudShape.appendArc(&pts, center: c3, radius: r3,
                             from: CloudShape.angle(of: i23, around: c3), to: CGFloat.pi / 2)
        var p = Path()
        for (i, q) in pts.enumerated() {
            let s = CGPoint(x: rect.minX + q.x * sx, y: rect.minY + q.y * sy)
            if i == 0 {
                p.move(to: s)
            } else {
                p.addLine(to: s)
            }
        }
        p.closeSubpath()
        return p
    }

    /// Oberer Schnittpunkt zweier Kreise.
    private static func upperIntersection(_ a: CGPoint, _ ra: CGFloat, _ b: CGPoint, _ rb: CGFloat) -> CGPoint {
        let dx = b.x - a.x
        let dy = b.y - a.y
        let d = max((dx * dx + dy * dy).squareRoot(), 0.001)
        let l = (ra * ra - rb * rb + d * d) / (2 * d)
        let h = max(ra * ra - l * l, 0).squareRoot()
        let mx = a.x + l * dx / d
        let my = a.y + l * dy / d
        let p1 = CGPoint(x: mx - h * dy / d, y: my + h * dx / d)
        let p2 = CGPoint(x: mx + h * dy / d, y: my - h * dx / d)
        return p1.y < p2.y ? p1 : p2
    }

    private static func angle(of p: CGPoint, around c: CGPoint) -> CGFloat {
        CGFloat(atan2(Double(p.y - c.y), Double(p.x - c.x)))
    }

    /// Bogen mit wachsendem Winkel (auf dem Bildschirm im Uhrzeigersinn).
    private static func appendArc(_ pts: inout [CGPoint], center c: CGPoint, radius r: CGFloat,
                                  from a0: CGFloat, to a1: CGFloat) {
        var end = a1
        while end <= a0 { end += 2 * CGFloat.pi }
        let steps = 20
        for i in 0...steps {
            let a = a0 + (end - a0) * CGFloat(i) / CGFloat(steps)
            pts.append(CGPoint(x: c.x + r * CGFloat(cos(Double(a))),
                               y: c.y + r * CGFloat(sin(Double(a)))))
        }
    }
}

/// Schlüssel: Ring mit Loch, Schaft und zwei Zähnen. Das Loch entsteht über die
/// Gegenrichtung der Kontur (Non-Zero-Regel), daher genügt ein normales `fill`.
struct KeyShape: Shape {
    func path(in rect: CGRect) -> Path {
        // Entwurf in 130 × 52
        let sx = rect.width / 130
        let sy = rect.height / 52
        func q(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + x * sx, y: rect.minY + y * sy)
        }
        var p = Path()
        KeyShape.addEllipse(&p, center: q(26, 26), rx: 26 * sx, ry: 26 * sy, reversed: false)
        KeyShape.addEllipse(&p, center: q(26, 26), rx: 10 * sx, ry: 10 * sy, reversed: true)
        KeyShape.addRect(&p, q(44, 20), q(130, 32))
        KeyShape.addRect(&p, q(104, 28), q(116, 44))
        KeyShape.addRect(&p, q(86, 28), q(96, 40))
        return p
    }

    /// Rechteck im Uhrzeigersinn (auf dem Bildschirm).
    private static func addRect(_ p: inout Path, _ a: CGPoint, _ b: CGPoint) {
        p.move(to: a)
        p.addLine(to: CGPoint(x: b.x, y: a.y))
        p.addLine(to: b)
        p.addLine(to: CGPoint(x: a.x, y: b.y))
        p.closeSubpath()
    }

    /// Ellipse aus vier kubischen Bögen; `reversed` dreht die Umlaufrichtung (für Löcher).
    private static func addEllipse(_ p: inout Path, center c: CGPoint, rx: CGFloat, ry: CGFloat, reversed: Bool) {
        let kx = rx * 0.5523
        let ky = ry * 0.5523
        let right = CGPoint(x: c.x + rx, y: c.y)
        let bottom = CGPoint(x: c.x, y: c.y + ry)
        let left = CGPoint(x: c.x - rx, y: c.y)
        let top = CGPoint(x: c.x, y: c.y - ry)
        p.move(to: right)
        if reversed {
            p.addCurve(to: top, control1: CGPoint(x: right.x, y: c.y - ky), control2: CGPoint(x: c.x + kx, y: top.y))
            p.addCurve(to: left, control1: CGPoint(x: c.x - kx, y: top.y), control2: CGPoint(x: left.x, y: c.y - ky))
            p.addCurve(to: bottom, control1: CGPoint(x: left.x, y: c.y + ky), control2: CGPoint(x: c.x - kx, y: bottom.y))
            p.addCurve(to: right, control1: CGPoint(x: c.x + kx, y: bottom.y), control2: CGPoint(x: right.x, y: c.y + ky))
        } else {
            p.addCurve(to: bottom, control1: CGPoint(x: right.x, y: c.y + ky), control2: CGPoint(x: c.x + kx, y: bottom.y))
            p.addCurve(to: left, control1: CGPoint(x: c.x - kx, y: bottom.y), control2: CGPoint(x: left.x, y: c.y + ky))
            p.addCurve(to: top, control1: CGPoint(x: left.x, y: c.y - ky), control2: CGPoint(x: c.x - kx, y: top.y))
            p.addCurve(to: right, control1: CGPoint(x: c.x + kx, y: top.y), control2: CGPoint(x: right.x, y: c.y - ky))
        }
        p.closeSubpath()
    }
}

/// Sprechblase mit kleinem Schwanz unten links oder rechts (Schwanz liegt im unteren Teil des Rahmens).
struct ArtSpeechBubbleShape: Shape {
    var tailOnLeft: Bool = true
    var radius: CGFloat = 0.42   // Eckradius relativ zur Körperhöhe
    var tail: CGFloat = 0.17     // Schwanzhöhe relativ zur Gesamthöhe

    func path(in rect: CGRect) -> Path {
        let th = rect.height * tail
        let bottom = rect.maxY - th
        let r = min((rect.height - th) * radius, rect.width / 2)
        let minX = rect.minX
        let maxX = rect.maxX
        let minY = rect.minY
        let flip = !tailOnLeft
        func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            flip ? CGPoint(x: minX + maxX - x, y: y) : CGPoint(x: x, y: y)
        }
        var p = Path()
        p.move(to: pt(minX + r, minY))
        p.addLine(to: pt(maxX - r, minY))
        ArtSpeechBubbleShape.corner(&p, to: pt(maxX, minY + r), via: pt(maxX, minY), from: pt(maxX - r, minY))
        p.addLine(to: pt(maxX, bottom - r))
        ArtSpeechBubbleShape.corner(&p, to: pt(maxX - r, bottom), via: pt(maxX, bottom), from: pt(maxX, bottom - r))
        p.addLine(to: pt(minX + r + th * 0.4, bottom))
        // Schwanz: weich nach unten links zur Spitze, dann zurück an die linke Kante
        p.addQuadCurve(to: pt(minX - th * 0.2, rect.maxY),
                       control: pt(minX + r * 0.55, bottom + th * 0.15))
        p.addQuadCurve(to: pt(minX, bottom - r * 0.55),
                       control: pt(minX + th * 0.15, bottom + th * 0.05))
        p.addLine(to: pt(minX, minY + r))
        ArtSpeechBubbleShape.corner(&p, to: pt(minX + r, minY), via: pt(minX, minY), from: pt(minX, minY + r))
        p.closeSubpath()
        return p
    }

    /// Viertelkreis-Ecke als kubischer Bogen (richtungsunabhängig, auch gespiegelt korrekt).
    private static func corner(_ p: inout Path, to end: CGPoint, via v: CGPoint, from start: CGPoint) {
        let k: CGFloat = 0.5523
        let c1 = CGPoint(x: start.x + (v.x - start.x) * k, y: start.y + (v.y - start.y) * k)
        let c2 = CGPoint(x: end.x + (v.x - end.x) * k, y: end.y + (v.y - end.y) * k)
        p.addCurve(to: end, control1: c1, control2: c2)
    }
}

/// Lesezeichen-Band mit Kerbe unten.
struct ArtBookmarkShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.minY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.midX, y: rect.maxY - rect.height * 0.26))
        p.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}

/// Zwei Berggipfel (Bild-Platzhalter).
struct ArtMountainShape: Shape {
    func path(in rect: CGRect) -> Path {
        let w = rect.width
        let h = rect.height
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX + w * 0.34, y: rect.minY + h * 0.12))
        p.addLine(to: CGPoint(x: rect.minX + w * 0.56, y: rect.minY + h * 0.6))
        p.addLine(to: CGPoint(x: rect.minX + w * 0.72, y: rect.minY + h * 0.38))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}

/// Hügel: von links unten über einen weichen Bogen nach rechts (Anteile der Rahmengröße).
struct ArtHillShape: Shape {
    var startY: CGFloat
    var endY: CGFloat
    var peakX: CGFloat
    var peakY: CGFloat

    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX, y: rect.minY + rect.height * startY))
        p.addQuadCurve(to: CGPoint(x: rect.maxX, y: rect.minY + rect.height * endY),
                       control: CGPoint(x: rect.minX + rect.width * peakX, y: rect.minY + rect.height * peakY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}

/// Geschwungener Pinselstrich.
struct ArtSwooshShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.minY + rect.height * 0.75))
        p.addCurve(to: CGPoint(x: rect.maxX, y: rect.minY + rect.height * 0.3),
                   control1: CGPoint(x: rect.minX + rect.width * 0.35, y: rect.minY - rect.height * 0.1),
                   control2: CGPoint(x: rect.minX + rect.width * 0.6, y: rect.maxY + rect.height * 0.15))
        return p
    }
}

/// Pfeilspitze nach rechts (offen, zum Umranden).
struct ArtChevronShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.minY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        p.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        return p
    }
}

/// Häkchen (offen, zum Umranden).
struct ArtCheckShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.minX + rect.width * 0.08, y: rect.minY + rect.height * 0.55))
        p.addLine(to: CGPoint(x: rect.minX + rect.width * 0.38, y: rect.minY + rect.height * 0.88))
        p.addLine(to: CGPoint(x: rect.minX + rect.width * 0.92, y: rect.minY + rect.height * 0.12))
        return p
    }
}

/// Pluszeichen (offen, zum Umranden).
struct ArtPlusShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.midX, y: rect.minY))
        p.addLine(to: CGPoint(x: rect.midX, y: rect.maxY))
        p.move(to: CGPoint(x: rect.minX, y: rect.midY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        return p
    }
}

/// Gerade Linie zwischen zwei absoluten Punkten (die Form füllt die ganze Szene).
struct ArtSegmentShape: Shape {
    var a: CGPoint
    var b: CGPoint

    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: a)
        p.addLine(to: b)
        return p
    }
}

/// Offener Linienzug durch absolute Punkte.
struct ArtPolylineShape: Shape {
    var points: [CGPoint]

    func path(in rect: CGRect) -> Path {
        var p = Path()
        guard let first = points.first else { return p }
        p.move(to: first)
        for q in points.dropFirst() {
            p.addLine(to: q)
        }
        return p
    }
}

/// Weiche Verbindung durch absolute Punkte (waagerechte Tangenten an jedem Punkt).
struct ArtChainShape: Shape {
    var points: [CGPoint]

    func path(in rect: CGRect) -> Path {
        var p = Path()
        guard let first = points.first else { return p }
        p.move(to: first)
        var prev = first
        for q in points.dropFirst() {
            let dx = q.x - prev.x
            p.addCurve(to: q,
                       control1: CGPoint(x: prev.x + dx / 2, y: prev.y),
                       control2: CGPoint(x: q.x - dx / 2, y: q.y))
            prev = q
        }
        return p
    }
}
