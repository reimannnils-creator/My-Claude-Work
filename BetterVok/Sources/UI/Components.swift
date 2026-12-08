import SwiftUI

// ============================================================================
// Gemeinsame Bausteine: Fließ-Layout, Fortschrittsbalken, Sprechblase, Eingabefeld, Sheet-Kopf, Leerzustand, Hintergrund.
// ============================================================================

/// Elemente laufen von links nach rechts und brechen um (wie .chips im Prototyp).
struct FlowLayout: Layout {
    var spacing: CGFloat = 10
    var lineSpacing: CGFloat = 10
    var alignment: HorizontalAlignment = .leading

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxW = proposal.width ?? CGFloat.infinity
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowH: CGFloat = 0
        var widest: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x > 0 && x + sz.width > maxW {
                x = 0
                y += rowH + lineSpacing
                rowH = 0
            }
            x += sz.width + spacing
            rowH = max(rowH, sz.height)
            widest = max(widest, x - spacing)
        }
        return CGSize(width: proposal.width ?? widest, height: y + rowH)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        // Zeilen bilden
        var rows: [[Int]] = [[]]
        var widths: [CGFloat] = [0]
        var x: CGFloat = 0
        for (i, s) in subviews.enumerated() {
            let sz = s.sizeThatFits(.unspecified)
            if x > 0 && x + sz.width > bounds.width {
                rows.append([])
                widths.append(0)
                x = 0
            }
            rows[rows.count - 1].append(i)
            x += sz.width + spacing
            widths[widths.count - 1] = x - spacing
        }
        var y = bounds.minY
        for (r, row) in rows.enumerated() {
            var rowH: CGFloat = 0
            for i in row { rowH = max(rowH, subviews[i].sizeThatFits(.unspecified).height) }
            var px = bounds.minX
            if alignment == .center { px += (bounds.width - widths[r]) / 2 }
            for i in row {
                let sz = subviews[i].sizeThatFits(.unspecified)
                subviews[i].place(at: CGPoint(x: px, y: y), anchor: .topLeading, proposal: ProposedViewSize(sz))
                px += sz.width + spacing
            }
            y += rowH + lineSpacing
        }
    }
}

/// Fortschrittsbalken (gemessen): Lektion 17 pt, Missionen 24 pt, Score 12 pt; Spur #E5E5E5; in der Füllung ein
/// Lichtstreifen (Weiß 20 %, ≈ 0,19 × Höhe, 4 pt unter der Oberkante, 0,42 × Höhe eingerückt).
/// Schräge, langsam wandernde Lichtstreifen (Füllung einer „heißen“ Leiste).
@MainActor struct MovingStripes: View {
    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { tl in
            Canvas { ctx, size in
                let gap: CGFloat = 22
                let shift = CGFloat(tl.date.timeIntervalSinceReferenceDate * 28).truncatingRemainder(dividingBy: gap)
                var x = -size.height - gap + shift
                while x < size.width + gap {
                    var p = Path()
                    p.move(to: CGPoint(x: x, y: size.height))
                    p.addLine(to: CGPoint(x: x + 9, y: size.height))
                    p.addLine(to: CGPoint(x: x + 9 + size.height, y: 0))
                    p.addLine(to: CGPoint(x: x + size.height, y: 0))
                    p.closeSubpath()
                    ctx.fill(p, with: .color(Color.white.opacity(0.16)))
                    x += gap
                }
            }
        }
        .allowsHitTesting(false)
    }
}

@MainActor struct BVProgressBar: View {
    var value: Double
    var tint: Color = Theme.green
    var height: CGFloat = 17
    var track: Color = Theme.barTrack
    /// Text mitten im Balken, z. B. „3 / 5“ (nur bei Balken ab 16 pt).
    var label: String? = nil
    /// Zweite Farbe: Füllung läuft als Verlauf von `tint` nach `tint2` (z. B. Combo: türkis → blau).
    var tint2: Color? = nil
    /// Funken an der Spitze, wenn der Wert steigt.
    var sparkOnGrow = true
    /// „Heiß“ (Combo, Lichtstrahl): wandernde Schrägstreifen in der Füllung, farbiges Leuchten, pulsierender Lichtpunkt an der Spitze.
    var hot = false
    /// Weiches Lichtband, das alle paar Sekunden von links nach rechts über die Füllung läuft (Referenz 7369: Goldbalken).
    var shimmer = false

    @State private var sparkID = 0
    @State private var lastValue: Double = -1
    @State private var flash: Double = 0          // Aufglühen der Füllung bei Zuwachs
    @State private var bump: CGFloat = 1          // Füllung wird bei Zuwachs kurz dicker und federt zurück
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            let w = max(height, geo.size.width * CGFloat(Motion.clamp01(value)))
            ZStack(alignment: .leading) {
                Capsule().fill(track)
                ZStack(alignment: .top) {
                    if let t2 = tint2 {
                        Capsule().fill(LinearGradient(colors: [tint, t2], startPoint: .leading, endPoint: .trailing))
                    } else {
                        Capsule().fill(tint)
                    }
                    Capsule().fill(Color.white.opacity(0.2))
                        .frame(height: max(2.5, height * 0.19))
                        .padding(.horizontal, height * 0.42)
                        .padding(.top, height >= 16 ? 4 : height * 0.22)
                }
                .overlay {
                    if hot && !reduceMotion { MovingStripes().clipShape(Capsule()) }
                }
                .overlay {
                    if shimmer && !hot && !reduceMotion && value > 0.02 { ShimmerBand().clipShape(Capsule()) }
                }
                .overlay(Capsule().fill(Color.white.opacity(flash)))
                .frame(width: w)
                .scaleEffect(x: 1, y: bump, anchor: .center)
                .shadow(color: (tint2 ?? tint).opacity(hot ? 0.55 : 0), radius: hot ? 6 : 0)
                .opacity(value <= 0 ? 0 : 1)
                // Lichtpunkt an der Spitze (heiß): pulsiert weich
                if hot && !reduceMotion && value > 0 {
                    TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { tl in
                        let k = 0.5 + 0.5 * sin(tl.date.timeIntervalSinceReferenceDate * 5)
                        Circle()
                            .fill(RadialGradient(colors: [Color.white.opacity(0.95), Color.white.opacity(0)], center: .center, startRadius: 0, endRadius: height * 0.9))
                            .frame(width: height * 1.8, height: height * 1.8)
                            .scaleEffect(0.8 + 0.3 * k)
                            .position(x: w - height * 0.45, y: height / 2)
                    }
                    .allowsHitTesting(false)
                }
                // Funken an der Spitze (bei jedem Zuwachs neu)
                if sparkOnGrow && !reduceMotion && sparkID > 0 {
                    TipSpark(color: tint2 ?? tint)
                        .id(sparkID)
                        .frame(width: height * 3.2, height: height * 3.2)
                        .position(x: w - height * 0.4, y: height / 2)
                }
            }
            .overlay {
                if let l = label {
                    // Zähler wie im Original: weiß über der Füllung, grau über der Spur (Farbwechsel genau an der Kante)
                    let text = Text(l).bvFont(min(13, height * 0.62), .black, relativeTo: .caption).monospacedDigit().lineLimit(1)
                    ZStack {
                        text.foregroundStyle(Theme.label).frame(maxWidth: .infinity)
                        text.foregroundStyle(Color.white).frame(maxWidth: .infinity)
                            .mask(alignment: .leading) { Rectangle().frame(width: value <= 0 ? 0 : w) }
                    }
                }
            }
        }
        .frame(height: height)
        // Füllung schießt vor und überschwingt minimal (docs/ANIMATIONEN.md), glüht kurz auf, Funken an der Spitze
        .animation(.spring(response: 0.5, dampingFraction: 0.6), value: value)
        .onAppear { lastValue = value }
        .onChange(of: value) { old, new in
            if new > old + 0.0001 && lastValue >= 0 && !reduceMotion {
                flash = 0.35
                withAnimation(.easeOut(duration: 0.45).delay(0.12)) { flash = 0 }
                bump = 1.22
                withAnimation(.spring(response: 0.34, dampingFraction: 0.42).delay(0.1)) { bump = 1 }
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 320_000_000)
                    sparkID += 1
                }
            }
            lastValue = new
        }
        .accessibilityElement()
        .accessibilityValue("\(Int(Motion.clamp01(value) * 100)) Prozent")
    }
}

/// Lichtband mit weichen Kanten: läuft in 1,1 s über die Füllung, dann 2,6 s Pause.
@MainActor private struct ShimmerBand: View {
    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { tl in
                let period = 3.7
                let t = tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: period)
                let u = Motion.easeInOutCubic(Motion.clamp01(t / 1.1))
                let bw = max(24, geo.size.width * 0.26)
                let x = -bw + (geo.size.width + 2 * bw) * CGFloat(u)
                LinearGradient(colors: [Color.white.opacity(0), Color.white.opacity(0.46), Color.white.opacity(0)],
                               startPoint: .leading, endPoint: .trailing)
                    .frame(width: bw, height: geo.size.height * 1.5)
                    .rotationEffect(.degrees(16))
                    .position(x: x + bw / 2, y: geo.size.height / 2)
                    .opacity(t < 1.1 ? 1 : 0)
            }
        }
        .allowsHitTesting(false)
    }
}

/// Kleiner Funkenkranz an der Balkenspitze: Ring dehnt sich aus, vier Funken fliegen weg.
@MainActor struct TipSpark: View {
    var color: Color
    @State private var go = false

    var body: some View {
        ZStack {
            Circle().strokeBorder(color.opacity(0.7), lineWidth: 3)
                .scaleEffect(go ? 1 : 0.2)
                .opacity(go ? 0 : 1)
            ForEach(0..<5, id: \.self) { i in
                let a = Double(i) / 5 * 2 * Double.pi - Double.pi / 2
                SparkShape().fill(i % 2 == 0 ? Color.white : color)
                    .frame(width: 9, height: 9)
                    .offset(x: go ? CGFloat(cos(a)) * 26 : 0, y: go ? CGFloat(sin(a)) * 26 : 0)
                    .scaleEffect(go ? 0.3 : 1)
                    .opacity(go ? 0 : 1)
            }
        }
        .allowsHitTesting(false)
        .onAppear { withAnimation(.easeOut(duration: 0.55)) { go = true } }
    }
}

/// Sprechblase mit Spitze (links oder unten).
@MainActor struct SpeechBubble<Content: View>: View {
    enum Tail { case left, right, bottom, none }
    var tail: Tail = .left
    var fill: Color = Theme.snow
    @ViewBuilder var content: () -> Content

    var body: some View {
        content()
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(
                ZStack(alignment: tail == .bottom ? .bottom : (tail == .right ? .trailing : .leading)) {
                    // Spitze zuerst als Rand, dann die Blase mit 2 pt Rand, dann die Spitze als Füllung darüber
                    if tail == .left {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(Theme.swan)
                            .frame(width: 19, height: 19)
                            .rotationEffect(.degrees(45))
                            .offset(x: -8, y: 0)
                    } else if tail == .right {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(Theme.swan)
                            .frame(width: 19, height: 19)
                            .rotationEffect(.degrees(45))
                            .offset(x: 8, y: 0)
                    } else if tail == .bottom {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(Theme.swan)
                            .frame(width: 19, height: 19)
                            .rotationEffect(.degrees(45))
                            .offset(y: 9)
                    }
                    RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(fill)
                    RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(Theme.swan, lineWidth: Theme.border)
                    if tail == .left {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(fill)
                            .frame(width: 15, height: 15)
                            .rotationEffect(.degrees(45))
                            .offset(x: -5.5, y: 0)
                    } else if tail == .right {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(fill)
                            .frame(width: 15, height: 15)
                            .rotationEffect(.degrees(45))
                            .offset(x: 5.5, y: 0)
                    } else if tail == .bottom {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(fill)
                            .frame(width: 15, height: 15)
                            .rotationEffect(.degrees(45))
                            .offset(y: 6.5)
                    }
                }
            )
    }
}

extension SpeechBubble where Content == Text {
    init(_ text: String, tail: Tail = .left, fill: Color = Theme.snow) {
        self.tail = tail
        self.fill = fill
        self.content = { Text(text) }
    }
}

/// Eingabefeld (.inp): 52 pt hoch, 2 pt Rand, bei Fokus blauer Rand.
@MainActor struct BVField: View {
    let placeholder: String
    @Binding var text: String
    var keyboard: UIKeyboardType = .default
    var capitalization: TextInputAutocapitalization = .sentences
    var secure = false
    var autocorrect = true
    var autoFocus = false
    var submit: (() -> Void)? = nil
    @FocusState private var focused: Bool

    var body: some View {
        Group {
            if secure {
                SecureField(placeholder, text: $text)
            } else {
                TextField(placeholder, text: $text)
            }
        }
        .focused($focused)
        .keyboardType(keyboard)
        .textInputAutocapitalization(capitalization)
        .autocorrectionDisabled(secure || keyboard == .URL || !autocorrect)
        .submitLabel(.done)
        .onSubmit { submit?() }
        .onAppear { if autoFocus { focused = true } }
        .bvFont(17, .heavy)
        .foregroundStyle(Theme.eel)
        .padding(.horizontal, 14)
        .frame(minHeight: 52)
        .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(focused ? Theme.snow : Theme.polar))
        .overlay(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).strokeBorder(focused ? Theme.blueB : Theme.swan, lineWidth: 2))
    }
}

/// Mehrzeiliges Textfeld im gleichen Stil.
@MainActor struct BVTextArea: View {
    let placeholder: String
    @Binding var text: String
    var minHeight: CGFloat = 130
    @FocusState private var focused: Bool

    var body: some View {
        ZStack(alignment: .topLeading) {
            TextEditor(text: $text)
                .focused($focused)
                .scrollContentBackground(.hidden)
                .bvFont(16, .bold)
                .foregroundStyle(Theme.eel)
                .padding(.horizontal, 10)
                .padding(.vertical, 8)
                .frame(minHeight: minHeight)
            if text.isEmpty {
                Text(placeholder)
                    .bvFont(16, .bold)
                    .foregroundStyle(Theme.hare)
                    .padding(.horizontal, 15)
                    .padding(.vertical, 16)
                    .allowsHitTesting(false)
            }
        }
        .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(focused ? Theme.snow : Theme.polar))
        .overlay(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).strokeBorder(focused ? Theme.blueB : Theme.swan, lineWidth: 2))
    }
}

/// Kopf eines Sheets oder Vollbilds: Titel und Schließen-Knopf (44 pt).
@MainActor struct SheetHeader: View {
    let title: String
    var subtitle: String? = nil
    var onClose: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            VStack(alignment: .leading, spacing: 3) {
                Text(title).bvDisplay(24, relativeTo: .title2).foregroundStyle(Theme.ink)
                    .accessibilityAddTraits(.isHeader)
                if let s = subtitle {
                    Text(s).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                }
            }
            Spacer(minLength: 8)
            Button {
                if let c = onClose { c() } else { dismiss() }
            } label: {
                ArtIcon.ic("x", 22, tint: Theme.wolf)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("Schließen")
        }
    }
}

extension View {
    /// Sheet im Prototyp-Stil: runde obere Ecken, weißer Grund, Griff.
    func bvSheetStyle(_ detents: Set<PresentationDetent> = [.medium, .large]) -> some View {
        self
            .presentationDetents(detents)
            .presentationDragIndicator(.visible)
            .presentationCornerRadius(Theme.rL)
            .presentationBackground(Theme.snow)
    }

    /// Papier-Hintergrund bis in die Ränder.
    func bvScreen() -> some View {
        self.background(Theme.paper.ignoresSafeArea())
    }
}

/// Überschrift über einer Gruppe (z. B. „Dein Pfad“).
@MainActor struct SectionLabel: View {
    let text: String
    var body: some View {
        // gemessen (Referenz 7351): Großbuchstaben 15 pt fett, gesperrt 0,8, #9D9D9D
        Text(text)
            .bvFont(15, .black, relativeTo: .footnote)
            .foregroundStyle(Theme.label)
            .textCase(.uppercase)
            .tracking(0.8)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Leerzustand mit Figur, Titel, Text und optionalem Knopf.
@MainActor struct EmptyStateView: View {
    var kind: CharacterKind = .piks
    var mood: MascotMood = .idle
    let title: String
    let message: String
    var buttonTitle: String? = nil
    var action: (() -> Void)? = nil

    var body: some View {
        VStack(spacing: 14) {
            MascotView(kind: kind, mood: mood, width: 150)
            Text(title).bvDisplay(24, relativeTo: .title2).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
            Text(message).bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
            if let b = buttonTitle, let a = action {
                ChunkyButton(b, wide: false, action: a)
            }
        }
        .padding(24)
        .frame(maxWidth: 420)
        .frame(maxWidth: .infinity)
    }
}

/// Zahl mit Symbol (Serie, XP, Herzen).
@MainActor struct StatBadge: View {
    let icon: String
    let value: String
    var color: Color = Theme.ink
    var gray = false

    var body: some View {
        // v6 wie im Original: Symbol 26 pt, Zahl 16 pt ExtraBold in der Farbe des Werts, inaktiv grau (#AFAFAF).
        HStack(spacing: 6) {
            ArtIcon.il(icon, 26)
                .saturation(gray ? 0 : 1)
                .opacity(gray ? 0.45 : 1)
            Text(value).bvFont(16, .black).monospacedDigit().foregroundStyle(gray ? Theme.hare : color)
                .lineLimit(1)
                .fixedSize()   // Zahl nie umbrechen ("35" stand sonst in zwei Zeilen)
        }
        .frame(minHeight: 44)
        .padding(.horizontal, 6)
    }
}

/// Kleine Pille (Fach-Kürzel, Hinweise).
@MainActor struct Pill: View {
    let text: String
    var fg: Color = Theme.snow
    var bg: Color = Theme.green

    var body: some View {
        Text(text)
            .bvFont(13, .heavy, relativeTo: .footnote)
            .foregroundStyle(fg)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(Capsule().fill(bg))
    }
}

/// Dünne Trennlinie in Warmgrau.
@MainActor struct SoftDivider: View {
    var body: some View { Rectangle().fill(Theme.swan).frame(height: 2).clipShape(Capsule()) }
}

/// Hinweis-Karte (Info, Warnung, Fehler) mit ehrlicher Textzeile.
@MainActor struct NoticeCard: View {
    enum Style { case info, warn, error, good }
    var style: Style = .info
    let text: String
    var detail: String? = nil

    private var colors: (bg: Color, fg: Color, icon: String) {
        switch style {
        case .info: return (Theme.blueL, Theme.blueInk, "info")
        case .warn: return (Theme.goldL, Theme.goldInk, "info")
        case .error: return (Theme.redL, Theme.redInk, "info")
        case .good: return (Theme.greenL, Theme.greenInk, "check")
        }
    }

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            ArtIcon.ic(colors.icon, 20, tint: colors.fg)
                .padding(.top, 1)
            VStack(alignment: .leading, spacing: 3) {
                Text(text).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(colors.fg)
                if let d = detail { Text(d).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(colors.fg.opacity(0.85)) }
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(colors.bg))
        .accessibilityElement(children: .combine)
    }
}

/// Reihe von Tieren, die nacheinander kurz hüpfen (Begrüßung, Leerzustände).
@MainActor struct CastLineup: View {
    var kinds: [CharacterKind] = [.flitz, .baer, .fuchs, .nuss, .otti]
    var size: CGFloat = 64
    @State private var hop: Int = -1
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        HStack(spacing: -size * 0.12) {
            ForEach(Array(kinds.enumerated()), id: \.offset) { i, k in
                MascotView(kind: k, mood: hop == i ? .happy : .idle, width: size)
                    .offset(y: hop == i ? -size * 0.12 : 0)
                    .animation(.spring(response: 0.3, dampingFraction: 0.55), value: hop)
                    .zIndex(Double(kinds.count - abs(i - kinds.count / 2)))
            }
        }
        .accessibilityHidden(true)
        .task {
            guard !reduceMotion else { return }
            var i = 0
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 1_400_000_000)
                hop = i % max(1, kinds.count)
                try? await Task.sleep(nanoseconds: 700_000_000)
                hop = -1
                i += 1
            }
        }
    }
}

/// Sticker-Schrift (Referenz 7383 „+4 GEMS“, 7366 „Unglaublich!“): runde, fette, leicht schräge Schrift,
/// weiß gefüllt mit dickem farbigem Umriss. Der Umriss entsteht aus 16 versetzten Kopien (ohne Unschärfe).
@MainActor struct StickerText: View {
    let text: String
    var size: CGFloat = 40
    var fill: Color = .white
    var outline: Color = Theme.blue
    /// Umrissbreite; Standard ≈ 12 % der Schriftgröße.
    var stroke: CGFloat? = nil
    /// Schräge wie kursiv (0 = gerade).
    var slant: CGFloat = 0.14

    var body: some View {
        let w = stroke ?? max(2.5, size * 0.12)
        ZStack {
            ForEach(0..<16, id: \.self) { i in
                let a = Double(i) / 16 * 2 * Double.pi
                Text(text).bvSticker(size).foregroundStyle(outline)
                    .offset(x: CGFloat(cos(a)) * w, y: CGFloat(sin(a)) * w)
            }
            // kleiner Versatz nach unten = Dicke des Stickers
            Text(text).bvSticker(size).foregroundStyle(outline).offset(y: w * 1.25)
            Text(text).bvSticker(size).foregroundStyle(fill)
        }
        .lineLimit(1)
        .fixedSize()
        .padding(w * 1.3)
        .transformEffect(CGAffineTransform(a: 1, b: 0, c: -slant, d: 1, tx: size * slant * 0.5, ty: 0))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text)
    }
}

/// Gelbe Glanzkarte (Referenz 7380, erledigte Mission): Fläche #FFF0BE, Radius 20, zwei schräge helle Bänder (#FFF6D2) wandern durch.
@MainActor struct GoldShimmerCard: View {
    var radius: CGFloat = 20
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            // ein schräges Glanzlicht läuft in 0,9 s durch, dann 2,6 s Ruhe (wie Licht, das über Gold streicht)
            let u = reduceMotion ? 0.4 : Motion.easeInOutCubic(min(1, t.truncatingRemainder(dividingBy: 3.5) / 0.9))
            Canvas { ctx, size in
                let w = size.width
                let h = size.height
                ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Theme.goldL))
                let x0 = -0.5 * w + CGFloat(u) * 1.9 * w
                let bands: [(CGFloat, CGFloat)] = [(0, 0.14), (0.2, 0.06)]
                for (dx, bw) in bands {
                    let x = x0 + dx * w
                    var p = Path()
                    p.move(to: CGPoint(x: x, y: h))
                    p.addLine(to: CGPoint(x: x + bw * w, y: h))
                    p.addLine(to: CGPoint(x: x + bw * w + h * 0.7, y: 0))
                    p.addLine(to: CGPoint(x: x + h * 0.7, y: 0))
                    p.closeSubpath()
                    ctx.fill(p, with: .color(Theme.honeyL))
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
        .accessibilityHidden(true)
    }
}

/// Missions-Leiste (Referenz 7380): 24 pt hoch, Pink mit Lichtstreifen, Zähler „1 / 2“ mittig,
/// die Truhe steht rechts daneben (nicht überlappt).
@MainActor struct MissionBar<Trailing: View>: View {
    var value: Double
    var label: String
    @ViewBuilder var trailing: () -> Trailing

    var body: some View {
        HStack(spacing: 0) {
            BVProgressBar(value: value, tint: Theme.pink, height: 24, label: label)
            trailing()
                .padding(.leading, 10)
        }
    }
}

/// XP-Münze zum Einsetzen: echte Münze (lila Rand, Kante, Blitz in der Mitte), Innenfarbe nach Seltenheit;
/// der Wert („×2“) steht als kleines Etikett unten auf der Münzkante.
@MainActor struct CoinView: View {
    let coin: XPCoin
    var size: CGFloat = 44

    private var tag: Color {
        switch coin {
        case .x15: return Theme.purple
        case .x2: return Theme.blueD
        case .x3: return Theme.goldD
        case .x5: return Theme.redD
        }
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            ArtIcon.il("coin-" + String(coin.rawValue.dropFirst()), size)
                .frame(width: size, height: size)
                .frame(maxHeight: .infinity, alignment: .top)
            Text(coin.label)
                .font(BVFonts.font(BVFonts.text(.black), size: max(9, size * 0.24), fallback: .black))
                .foregroundStyle(.white)
                .lineLimit(1)
                .fixedSize()
                .padding(.horizontal, size * 0.1).padding(.vertical, size * 0.02)
                .background(Capsule().fill(tag))
                .overlay(Capsule().strokeBorder(Color.white, lineWidth: max(1.5, size * 0.04)))
        }
        .frame(width: size, height: size * 1.12)
        .accessibilityElement()
        .accessibilityLabel("XP-Münze \(coin.label), \(coin.rarityName)")
    }
}

/// Münzen vor der Lektion einsetzen: alle Münzen aus dem Vorrat mit Anzahl; Antippen setzt ein (weißer Ring + Haken),
/// nochmal antippen nimmt zurück. Gilt für genau die nächste Lektion.
/// Münzwahl. Einsetzen = Münze wird geworfen (docs/ANIMATIONEN.md): steigt, dreht sich einmal um die senkrechte Achse,
/// landet mit Stauchen. Abwählen: sinkt mit Feder zurück.
@MainActor struct CoinPicker: View {
    @EnvironmentObject private var store: AppStore
    var onDark = true
    @State private var tossed: XPCoin? = nil
    @State private var tossStart = Date.distantPast
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let armed = store.armedCoin
        VStack(alignment: .leading, spacing: 8) {
            Text(armed == nil ? "XP-Münze einsetzen" : "Münze \(armed!.label) gilt für diese Lektion")
                .bvFont(14, .black, relativeTo: .footnote).textCase(.uppercase).tracking(0.6)
                .foregroundStyle(onDark ? Color.white.opacity(0.92) : Theme.label)
            HStack(spacing: 10) {
                ForEach(XPCoin.allCases) { c in
                    let n = store.coinCount(c) + (armed == c ? 1 : 0)
                    if n > 0 {
                        Button {
                            if armed != c { tossed = c; tossStart = Date() }
                            withAnimation(.spring(response: 0.3, dampingFraction: 0.55)) { store.toggleCoin(c) }
                        } label: {
                            TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: reduceMotion || tossed != c)) { tl in
                                let t = tl.date.timeIntervalSince(tossStart)
                                let air = Motion.window(t, 0, 0.42)
                                let k = t >= 0.42 ? -0.2 * (1 - Motion.spring(t - 0.42, response: 0.28, damping: 0.4)) : 0
                                let sq = Motion.squash(tossed == c && !reduceMotion ? k : 0)
                                CoinView(coin: c, size: 46)
                                    .rotation3DEffect(.degrees(tossed == c && !reduceMotion ? 360 * Motion.easeOutCubic(air) : 0), axis: (x: 0, y: 1, z: 0))
                                    .scaleEffect(x: CGFloat(sq.x), y: CGFloat(sq.y), anchor: .bottom)
                                    .offset(y: tossed == c && !reduceMotion ? -CGFloat(Motion.arc(air, 22)) : 0)
                            }
                                .padding(3)
                                .overlay(Circle().strokeBorder(armed == c ? (onDark ? Color.white : Theme.blueT) : Color.clear, lineWidth: 3))
                                .overlay(alignment: .topTrailing) {
                                    Text(armed == c ? "✓" : "\(n)")
                                        .bvFont(12, .black).foregroundStyle(.white)
                                        .frame(minWidth: 20, minHeight: 20)
                                        .background(Circle().fill(armed == c ? Theme.green : Theme.eel))
                                        .offset(x: 4, y: -4)
                                }
                                .scaleEffect(armed == c ? 1.08 : 1)
                        }
                        .buttonStyle(PressableStyle(scale: 0.92))
                        .accessibilityLabel("\(c.label)-Münze, \(n) im Vorrat\(armed == c ? ", eingesetzt" : "")")
                    }
                }
                Spacer(minLength: 0)
            }
        }
    }
}
