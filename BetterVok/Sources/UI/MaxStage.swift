import SwiftUI

// ============================================================================
// Max und Super im dunklen Aufbau (nach den Vorlagen von Duolingo Max und Super):
//   Max    Schwarz. Piks als glänzende 3D-Figur mit Spiegelung auf dem Boden, ein Glow, der dem Finger folgt (im Leerlauf kreist er),
//          Schriftzug „MAX“ in Grün zu Cyan mit dickem Rand.
//   Super  Dunkelblau. Piks als Komet, Karten in dunklem Blau, pinke Knöpfe.
// Die 3D-Bilder (Asset-Ordner MaxPiks, 13 Drehbilder von -36° bis +36°) stammen aus tools/art/max3d.py, einem eigenen Raymarcher.
// Es sind keine KI-Bilder. Die Spiegelung und der Glow sind SwiftUI.
// ============================================================================

enum MaxPalette {
    static let black = Color(hex: 0x050508)
    static let ink = Color(hex: 0x0B0C14)
    static let panel = Color(hex: 0x14161F)
    static let edge = Color(hex: 0x2B2F44)
    static let sub = Color(hex: 0xA7AEC5)
    static let cyan = Color(hex: 0x38DDF2)
    static let green = Color(hex: 0x8DE832)
    static let violet = Color(hex: 0x7B4DFF)
    static let magenta = Color(hex: 0xE05CFF)
    static let outline = Color(hex: 0x0B3B4A)
    static let lip = Color(hex: 0x062631)

    static var wordFill: LinearGradient {
        return LinearGradient(colors: [green, Color(hex: 0x4FE0B8), cyan], startPoint: .leading, endPoint: .trailing)
    }
}

enum SuperPalette {
    static let navyTop = Color(hex: 0x0A1230)
    static let navyMid = Color(hex: 0x0E1B45)
    static let navyBottom = Color(hex: 0x16225A)
    static let panel = Color(hex: 0x14224D)
    static let edge = Color(hex: 0x2A3C75)
    static let sub = Color(hex: 0xA9B7E3)
    static let magenta = Color(hex: 0xFF4FB8)
    static let button = Color(hex: 0xE8368F)
    static let buttonLip = Color(hex: 0xA21F68)
    static let blue = Color(hex: 0x4D7CFF)
    static let cyan = Color(hex: 0x5AE6FF)
}

/// Farben und Knopf einer Stufe im dunklen Aufbau.
struct PlanSkin {
    let plan: Plan
    let background: [Color]
    let panel: Color
    let edge: Color
    let text: Color
    let sub: Color
    let accent: Color
    let button: ChunkyTone

    static func of(_ p: Plan) -> PlanSkin {
        switch p {
        case .maxVok:
            return PlanSkin(plan: .maxVok, background: [MaxPalette.black, Color(hex: 0x0A0B14), Color(hex: 0x130F24)],
                            panel: MaxPalette.panel, edge: MaxPalette.edge, text: Color.white, sub: MaxPalette.sub, accent: MaxPalette.cyan,
                            button: .custom(base: MaxPalette.cyan, lip: Color(hex: 0x1B9FB3), text: Color(hex: 0x03242A)))
        case .superVok, .free:
            return PlanSkin(plan: .superVok, background: [SuperPalette.navyTop, SuperPalette.navyMid, SuperPalette.navyBottom],
                            panel: SuperPalette.panel, edge: SuperPalette.edge, text: Color.white, sub: SuperPalette.sub, accent: SuperPalette.magenta,
                            button: .custom(base: SuperPalette.button, lip: SuperPalette.buttonLip, text: Color.white))
        }
    }

    var gradient: LinearGradient {
        return LinearGradient(colors: background, startPoint: .top, endPoint: .bottom)
    }
}

extension View {
    /// Dunkle Karte für Max und Super (Rand statt Schatten).
    func darkPanel(_ skin: PlanSkin, padding: CGFloat = 16, radius: CGFloat = Theme.rL) -> some View {
        self
            .padding(padding)
            .background(
                RoundedRectangle(cornerRadius: radius, style: .continuous).fill(skin.panel)
            )
            .overlay(
                RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(skin.edge, lineWidth: 1.5)
            )
    }
}

// MARK: - 3D-Piks

enum MaxPiksFrames {
    static let count = 13

    /// yaw von -1 (links) bis +1 (rechts) → Name des Drehbilds.
    static func name(forYaw yaw: Double) -> String {
        let clamped = max(-1.0, min(1.0, yaw))
        let k = Int((((clamped + 1.0) / 2.0) * Double(count - 1)).rounded())
        return String(format: "max-piks-%02d", k)
    }
}

/// Ein Drehbild des 3D-Piks.
@MainActor struct MaxPiksImage: View {
    let yaw: Double
    let width: CGFloat

    var body: some View {
        Image(MaxPiksFrames.name(forYaw: yaw))
            .resizable()
            .interpolation(.high)
            .scaledToFit()
            .frame(width: width, height: width)
    }
}

/// Bühne für den 3D-Piks: Glow, Figur und Spiegelung auf dem Boden.
/// Wischen dreht die Figur (±36°) und der Glow geht mit dem Finger mit. Ohne Berührung schwenkt Piks langsam und der Glow kreist.
/// Mit „Bewegung reduzieren“ steht alles still.
@MainActor struct MaxHero: View {
    var piksWidth: CGFloat = 230
    var glowSize: CGFloat = 340
    var reflection: Bool = true

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var touch: CGPoint? = nil
    @State private var dragX: CGFloat = 0
    @State private var releaseAt: Date = Date.distantPast
    @State private var releaseYaw: Double = 0
    @State private var releaseGlow: CGPoint = CGPoint(x: 0.5, y: 0.48)

    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion && touch == nil)) { tl in
                let s = state(at: tl.date)
                ZStack(alignment: .top) {
                    glowLayer(at: s.glow, in: geo.size)
                    floorGlow(in: geo.size)
                    VStack(spacing: -piksWidth * 0.02) {
                        MaxPiksImage(yaw: s.yaw, width: piksWidth)
                        if reflection {
                            reflected(yaw: s.yaw)
                        }
                    }
                    .frame(width: geo.size.width)
                }
                .frame(width: geo.size.width, height: geo.size.height, alignment: .top)
            }
            .contentShape(Rectangle())
            .simultaneousGesture(
                DragGesture(minimumDistance: 2)
                    .onChanged { v in
                        let w = max(1, geo.size.width), h = max(1, geo.size.height)
                        touch = CGPoint(x: min(1.2, max(-0.2, v.location.x / w)), y: min(1.2, max(-0.2, v.location.y / h)))
                        dragX = v.translation.width
                    }
                    .onEnded { _ in
                        releaseYaw = max(-1.0, min(1.0, Double(dragX / 120.0)))
                        releaseGlow = touch ?? releaseGlow
                        releaseAt = Date()
                        touch = nil
                        dragX = 0
                    }
            )
        }
        .accessibilityHidden(true)
    }

    /// Drehung und Glow-Ort zu einem Zeitpunkt (Wischen > Ausklingen > Leerlauf).
    private func state(at date: Date) -> (yaw: Double, glow: CGPoint) {
        let t = date.timeIntervalSinceReferenceDate
        let idleYaw = reduceMotion ? 0.0 : sin(t * 0.8) * 0.6
        let idleGlow = reduceMotion
            ? CGPoint(x: 0.5, y: 0.48)
            : CGPoint(x: 0.5 + 0.26 * cos(t * 0.9), y: 0.48 + 0.10 * sin(t * 1.4))
        if let p = touch {
            return (max(-1.0, min(1.0, Double(dragX / 120.0))), p)
        }
        let k = min(1.0, max(0.0, date.timeIntervalSince(releaseAt) / 0.9))
        let e = 1.0 - pow(1.0 - k, 3.0)
        let yaw = releaseYaw + (idleYaw - releaseYaw) * e
        let gx = releaseGlow.x + (idleGlow.x - releaseGlow.x) * CGFloat(e)
        let gy = releaseGlow.y + (idleGlow.y - releaseGlow.y) * CGFloat(e)
        return (yaw, CGPoint(x: gx, y: gy))
    }

    /// Glow, der mit dem Finger geht. Gezeichnet mit Versatz statt Position, damit er über den Rand der Bühne hinaus leuchten darf.
    private func glowLayer(at p: CGPoint, in size: CGSize) -> some View {
        let cx = p.x * size.width
        let cy = p.y * size.height
        return ZStack(alignment: .topLeading) {
            Circle()
                .fill(RadialGradient(colors: [MaxPalette.cyan.opacity(0.55), MaxPalette.cyan.opacity(0.0)], center: .center, startRadius: 0, endRadius: glowSize * 0.5))
                .frame(width: glowSize, height: glowSize)
                .offset(x: cx - glowSize * 0.5, y: cy - glowSize * 0.5)
                .blendMode(.plusLighter)
            Circle()
                .fill(RadialGradient(colors: [MaxPalette.violet.opacity(0.50), MaxPalette.violet.opacity(0.0)], center: .center, startRadius: 0, endRadius: glowSize * 0.4))
                .frame(width: glowSize * 0.8, height: glowSize * 0.8)
                .offset(x: cx - glowSize * 0.4 - glowSize * 0.16, y: cy - glowSize * 0.4 + glowSize * 0.08)
                .blendMode(.plusLighter)
        }
        .frame(width: size.width, height: size.height, alignment: .topLeading)
    }

    /// Weicher Lichtfleck auf dem Boden unter den Füßen: runder Verlauf, flach gedrückt, damit er keine harte Kante hat.
    private func floorGlow(in size: CGSize) -> some View {
        let d = piksWidth * 0.96
        return Circle()
            .fill(RadialGradient(colors: [MaxPalette.cyan.opacity(0.30), MaxPalette.cyan.opacity(0.0)], center: .center, startRadius: 0, endRadius: d * 0.5))
            .frame(width: d, height: d)
            .scaleEffect(x: 1, y: 0.18)
            .offset(y: piksWidth * 0.90 - d * 0.5)
            .blendMode(.plusLighter)
    }

    /// Gespiegelte Figur, nach unten ausgeblendet.
    private func reflected(yaw: Double) -> some View {
        MaxPiksImage(yaw: yaw, width: piksWidth)
            .scaleEffect(x: 1, y: -1)
            .frame(width: piksWidth, height: piksWidth * 0.5, alignment: .top)
            .clipped()
            .mask(LinearGradient(colors: [Color.white.opacity(0.42), Color.white.opacity(0.0)], startPoint: .top, endPoint: .bottom))
            .blur(radius: 1.4)
    }
}

// MARK: - Schriftzüge

/// Dicke Schrift mit Rand und Lippe (für „MAX“ und „SUPER“).
@MainActor struct OutlinedWord: View {
    let text: String
    let size: CGFloat
    let fill: LinearGradient
    let outline: Color
    let lip: Color

    private var word: some View {
        Text(text).bvFont(size, .black, relativeTo: .largeTitle).tracking(size * 0.02).fixedSize()
    }

    var body: some View {
        let r = max(2.0, size * 0.085)
        ZStack {
            ring(lip, radius: r, dy: r * 1.5)
            ring(outline, radius: r, dy: 0)
            word.foregroundStyle(fill)
            word.foregroundStyle(
                LinearGradient(colors: [Color.white.opacity(0.35), Color.white.opacity(0.0)], startPoint: .top, endPoint: .center)
            )
        }
        .padding(.bottom, r * 1.5)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text)
    }

    private func ring(_ color: Color, radius: CGFloat, dy: CGFloat) -> some View {
        ZStack {
            ForEach(0..<12, id: \.self) { i in
                let a = Double(i) / 12.0 * 2.0 * Double.pi
                word.foregroundStyle(color).offset(x: CGFloat(cos(a)) * radius, y: CGFloat(sin(a)) * radius + dy)
            }
        }
    }
}

/// „better/vok“ klein, darunter „MAX“ groß (grün zu cyan).
@MainActor struct MaxWordmark: View {
    var size: CGFloat = 64

    var body: some View {
        VStack(spacing: -size * 0.04) {
            Text("better/vok").bvFont(size * 0.34, .black, relativeTo: .title2).foregroundStyle(Color.white)
            OutlinedWord(text: "MAX", size: size, fill: MaxPalette.wordFill, outline: MaxPalette.outline, lip: MaxPalette.lip)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("better vok Max")
    }
}

/// „SUPER“ in Weiß zu Rosa mit dunkelblauem Rand, daneben der App-Name.
@MainActor struct SuperWordmark: View {
    var size: CGFloat = 46

    var body: some View {
        HStack(alignment: .lastTextBaseline, spacing: size * 0.22) {
            OutlinedWord(text: "SUPER", size: size,
                         fill: LinearGradient(colors: [Color.white, Color(hex: 0xFFB8E4), SuperPalette.magenta], startPoint: .top, endPoint: .bottom),
                         outline: Color(hex: 0x1A2C6E), lip: Color(hex: 0x0B1440))
            Text("better/vok").bvFont(size * 0.5, .black, relativeTo: .title2).foregroundStyle(Color.white)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Super better vok")
    }
}

// MARK: - Super: Piks als Komet

@MainActor struct SuperHero: View {
    var size: CGFloat = 220

    var body: some View {
        ZStack {
            Circle()
                .fill(RadialGradient(colors: [SuperPalette.magenta.opacity(0.42), SuperPalette.magenta.opacity(0.0)], center: .center, startRadius: 0, endRadius: size * 0.5))
                .frame(width: size, height: size)
            tail
            MascotView(kind: .piks, mood: .cheer, style: .normal, width: size * 0.64)
            ArtIcon.il("sparkle", size * 0.16).offset(x: size * 0.40, y: -size * 0.36)
            ArtIcon.il("sparkle", size * 0.10).offset(x: -size * 0.42, y: -size * 0.18)
            ArtIcon.il("sparkle", size * 0.12).offset(x: size * 0.36, y: size * 0.30)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    /// Drei Schweifstreifen, die hinter Piks nach rechts oben auslaufen.
    private var tail: some View {
        ZStack {
            ForEach(0..<3, id: \.self) { i in
                let w = size * (0.80 - 0.16 * CGFloat(i))
                let h = size * (0.20 - 0.05 * CGFloat(i))
                Capsule()
                    .fill(LinearGradient(colors: [SuperPalette.magenta, SuperPalette.blue.opacity(0.8), Color.clear], startPoint: .leading, endPoint: .trailing))
                    .frame(width: w, height: h)
                    .offset(x: w * 0.38, y: (CGFloat(i) - 1.0) * h * 0.95)
            }
        }
        .rotationEffect(.degrees(-34))
        .blur(radius: 1.2)
    }
}

// MARK: - Werbekarte (3D bei Max, Komet bei Super)

/// Karte für Profil und Üben: wirbt für Supervok (aus Gratis) oder Maxvok (aus Supervok) und lässt sich schließen.
@MainActor struct PlanAdCard: View {
    let target: Plan
    var onOpen: () -> Void
    var onClose: (() -> Void)? = nil

    var body: some View {
        let skin = PlanSkin.of(target)
        let isMax = target == .maxVok
        ZStack(alignment: .topTrailing) {
            HStack(alignment: .center, spacing: 6) {
                VStack(alignment: .leading, spacing: 8) {
                    if isMax {
                        MaxWordmark(size: 34)
                    } else {
                        SuperWordmark(size: 26)
                    }
                    Text(isMax ? "KI-Guthaben von uns, Claude-Skill für große Kurse und ZIP-Kurse." : "Unbegrenzte Herzen, dreifach Pilze und eigenes App-Symbol.")
                        .bvFont(14, .bold, relativeTo: .footnote)
                        .foregroundStyle(skin.sub)
                        .fixedSize(horizontal: false, vertical: true)
                    ChunkyButton(tone: skin.button, small: true, action: onOpen, label: { Text(isMax ? "Maxvok ansehen" : "Supervok ansehen") })
                }
                Spacer(minLength: 0)
                if isMax {
                    MaxHero(piksWidth: 118, glowSize: 190, reflection: true)
                        .frame(width: 128, height: 168)
                } else {
                    SuperHero(size: 128)
                }
            }
            .darkPanel(skin, padding: 14)
            .clipShape(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous))
            if let close = onClose {
                Button(action: close) {
                    ArtIcon.ic("x", 16, tint: skin.sub).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(scale: 0.9))
                .accessibilityLabel("Werbung schließen")
            }
        }
        .accessibilityElement(children: .contain)
    }
}

// MARK: - Max-Startbild

/// Startbild für Maxvok: schwarz, 3D-Piks mit Spiegelung, Schriftzug „MAX“.
@MainActor struct MaxSplashView: View {
    @State private var shown = false

    var body: some View {
        GeometryReader { geo in
            let w = min(320.0, geo.size.width * 0.78)
            ZStack {
                MaxPalette.black.ignoresSafeArea()
                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    MaxHero(piksWidth: w, glowSize: w * 1.3, reflection: true)
                        .frame(width: geo.size.width, height: w * 1.45)
                    MaxWordmark(size: 68)
                        .padding(.top, 4)
                    Spacer(minLength: 0)
                    Spacer(minLength: 0)
                }
                .opacity(shown ? 1 : 0)
                .scaleEffect(shown ? 1 : 0.94)
            }
        }
        .onAppear { withAnimation(.easeOut(duration: 0.5)) { shown = true } }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("better vok Max")
    }
}
