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

/// Fortschrittsbalken: dick, rund, mit hellem Glanzstreifen oben in der Füllung.
@MainActor struct BVProgressBar: View {
    var value: Double
    var tint: Color = Theme.greenB
    var height: CGFloat = 16
    var track: Color = Theme.barTrack
    /// Text mitten im Balken, z. B. „3 / 5“ (nur bei Balken ab 16 pt).
    var label: String? = nil
    /// Zweite Farbe: Füllung läuft als Verlauf von `tint` nach `tint2` (z. B. Combo: türkis → blau).
    var tint2: Color? = nil
    /// Funken an der Spitze, wenn der Wert steigt.
    var sparkOnGrow = true

    @State private var sparkID = 0
    @State private var lastValue: Double = -1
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
                    Capsule().fill(Color.white.opacity(0.32))
                        .frame(height: max(3, height * 0.26))
                        .padding(.horizontal, height * 0.45)
                        .padding(.top, height * 0.2)
                }
                .frame(width: w)
                .opacity(value <= 0 ? 0 : 1)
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
                    Text(l)
                        .bvFont(min(13, height * 0.72), .black, relativeTo: .caption)
                        .monospacedDigit()
                        .foregroundStyle(Theme.eel.opacity(0.8))
                        .lineLimit(1)
                }
            }
        }
        .frame(height: height)
        .animation(.spring(response: 0.55, dampingFraction: 0.72), value: value)
        .onAppear { lastValue = value }
        .onChange(of: value) { old, new in
            if new > old + 0.0001 && lastValue >= 0 {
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
    enum Tail { case left, bottom, none }
    var tail: Tail = .left
    var fill: Color = Theme.snow
    @ViewBuilder var content: () -> Content

    var body: some View {
        content()
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(
                ZStack(alignment: tail == .bottom ? .bottom : .leading) {
                    // Spitze zuerst als Rand, dann die Blase mit 2 pt Rand, dann die Spitze als Füllung darüber
                    if tail == .left {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(Theme.swan)
                            .frame(width: 19, height: 19)
                            .rotationEffect(.degrees(45))
                            .offset(x: -8, y: 0)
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
        Text(text)
            .bvFont(14, .heavy, relativeTo: .footnote)
            .foregroundStyle(Theme.wolf)
            .textCase(.uppercase)
            .tracking(0.6)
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
        HStack(spacing: 5) {
            ArtIcon.il(icon, 26)
                .saturation(gray ? 0 : 1)
                .opacity(gray ? 0.55 : 1)
            Text(value).bvFont(18, .heavy).monospacedDigit().foregroundStyle(gray ? Theme.wolf : color)
                .lineLimit(1)
                .fixedSize()   // Zahl nie umbrechen ("35" stand sonst in zwei Zeilen)
        }
        .frame(minHeight: 46)
        .padding(.horizontal, 8)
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
