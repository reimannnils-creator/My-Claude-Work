import SwiftUI

// ============================================================================
// Kleine Momente in der Lektion (v5):
//  - PeekInView: Piks schaut schräg vom linken Rand herein und sagt etwas (vor der Fehler-Wiederholung).
//  - CheerWordOverlay: großes Lobwort mit zuckenden Blitzen und hüpfender Fach-Figur (nach 3 richtigen in Folge).
// Alles mit Feder-Bewegung, Überschwingen und Nachwippen statt bloßem Einblenden.
// ============================================================================

@MainActor struct PeekInView: View {
    let text: String
    @State private var tilt: Double = -28
    @State private var bubble = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            HStack(alignment: .center, spacing: 0) {
                MascotView(kind: .piks, mood: .think, width: 150, talking: bubble)
                    .rotationEffect(.degrees(tilt), anchor: .bottomLeading)
                    .offset(x: -42)
                SpeechBubble(tail: .left) {
                    Text(text).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: 340, alignment: .leading)
                .scaleEffect(bubble ? 1 : 0.4, anchor: .leading)
                .opacity(bubble ? 1 : 0)
                Spacer(minLength: 0)
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .leading)
            .offset(y: -geo.size.height * 0.12)
        }
        .onAppear {
            if reduceMotion { tilt = 18; bubble = true; return }
            withAnimation(.spring(response: 0.55, dampingFraction: 0.55)) { tilt = 18 }
            withAnimation(.spring(response: 0.45, dampingFraction: 0.6).delay(0.25)) { bubble = true }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Piks: \(text)")
    }
}

@MainActor struct CheerWordOverlay: View {
    let word: String
    @State private var stamp = false
    @State private var t0 = Date()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Color.white.opacity(0.55).ignoresSafeArea()
            VStack(spacing: 6) {
                ZStack {
                    if !reduceMotion {
                        TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { tl in
                            let t = tl.date.timeIntervalSince(t0)
                            ZStack {
                                ForEach(0..<6, id: \.self) { i in
                                    let a = Double(i) / 6 * 360 + 30
                                    BoltView(height: 46)
                                        .rotationEffect(.degrees(a + 90 + (Int(t / 0.09) % 2 == 0 ? 8 : -8)))
                                        .offset(x: CGFloat(cos(a * Double.pi / 180)) * 150, y: CGFloat(sin(a * Double.pi / 180)) * 70)
                                        .opacity(Int(t / 0.09 + Double(i)) % 3 == 0 ? 0.3 : 0.95)
                                }
                            }
                        }
                    }
                    Text(word)
                        .bvDisplay(46, relativeTo: .largeTitle)
                        .foregroundStyle(Theme.blue)
                        .shadow(color: .white, radius: 0, x: 0, y: 3)
                        .shadow(color: Theme.blueD.opacity(0.35), radius: 0, x: 0, y: 6)
                        .scaleEffect(stamp ? 1 : 2.2)
                        .rotationEffect(.degrees(stamp ? -4 : 8))
                        .opacity(stamp ? 1 : 0)
                }
                MascotView(kind: .piks, mood: .zap, width: 150)
                    .scaleEffect(stamp ? 1 : 0.4, anchor: .bottom)
            }
        }
        .onAppear {
            t0 = Date()
            if reduceMotion { stamp = true; return }
            withAnimation(.spring(response: 0.32, dampingFraction: 0.48)) { stamp = true }
        }
        .accessibilityElement()
        .accessibilityLabel(word)
    }
}

/// „Fehlerfrei!“: ein breites türkises Band schießt schräg durchs Bild, Piks fliegt als Sticker (weißer Rand) darauf
/// von links unten nach rechts oben, das Wort springt hinterher. Danach blendet der Abschluss-Bildschirm ein.
@MainActor struct PerfectSwooshView: View {
    @State private var t0 = Date()

    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation) { tl in
                let t = tl.date.timeIntervalSince(t0)
                let w = geo.size.width, h = geo.size.height
                let band = Motion.clamp01(t / 0.35)                      // Band schießt rein
                let fly = Motion.clamp01((t - 0.15) / 0.9)                // Piks fliegt
                let word = Motion.clamp01((t - 0.55) / 0.4)
                ZStack {
                    Theme.paper.ignoresSafeArea()
                    // Band (zwei Streifen, hinten heller)
                    ZStack {
                        Rectangle().fill(Color(hex: 0xC9F6FF)).frame(width: w * 2.2, height: h * 0.34)
                        Rectangle().fill(Color(hex: 0x38E1FF)).frame(width: w * 2.2, height: h * 0.22)
                        ForEach(0..<4, id: \.self) { i in
                            Capsule().fill(Color.white.opacity(0.7))
                                .frame(width: 90 + CGFloat(i) * 30, height: 7)
                                .offset(x: CGFloat(i * 130) - w * 0.4 + CGFloat(Motion.ease(Motion.clamp01(t / 1.4))) * w * 0.6,
                                        y: CGFloat(i % 2 == 0 ? -1 : 1) * h * 0.06)
                        }
                    }
                    .rotationEffect(.degrees(-18))
                    .offset(x: CGFloat(1 - Motion.ease(band)) * -w * 1.4)
                    // Piks als Sticker
                    ZStack {
                        // weißer Sticker-Rand: vier helle Kopien, leicht versetzt
                        ForEach(0..<4, id: \.self) { i in
                            MascotView(kind: .piks, mood: .cheer, width: 250, animated: false, autoBlink: false)
                                .brightness(1)
                                .offset(x: [5, -5, 0, 0][i], y: [0, 0, 5, -5][i])
                        }
                        MascotView(kind: .piks, mood: .cheer, width: 250)
                    }
                    .rotationEffect(.degrees(-14 + 10 * Motion.pop(fly)))
                    .scaleEffect(0.6 + 0.4 * CGFloat(Motion.pop(fly)))
                    .offset(x: CGFloat(-0.8 + 0.8 * Motion.ease(fly)) * w, y: CGFloat(0.5 - 0.5 * Motion.ease(fly)) * h - h * 0.06)
                    Text("Fehlerfrei!")
                        .bvDisplay(48, relativeTo: .largeTitle)
                        .foregroundStyle(Theme.blue)
                        .shadow(color: .white, radius: 0, x: 0, y: 3)
                        .scaleEffect(CGFloat(0.4 + 0.6 * Motion.pop(word)))
                        .opacity(word)
                        .offset(y: h * 0.3)
                }
            }
        }
        .onAppear { t0 = Date() }
        .accessibilityElement()
        .accessibilityLabel("Fehlerfrei!")
    }
}
