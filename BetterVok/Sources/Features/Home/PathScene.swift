import SwiftUI

// ============================================================================
// Eine Seite des Lernpfads (learn.js viewLearn): bis zu 6 Plätze auf einem Weg, Piks steht am nächsten Schritt,
// Flitz sitzt auf einem Baumstamm, Truhen-Knoten, Seitenpfeile und Wischen.
// ============================================================================

@MainActor struct PathScene: View {
    let slice: [PathStep]
    let hereIndex: Int
    let themeIndex: Int
    let page: Int
    let pages: Int
    let homePage: Int
    let showAdd: Bool
    @Binding var popStepID: String?
    var flitzTip: () -> String
    var onStart: (PathStep) -> Void
    var onEdit: (PathStep) -> Void
    var onChest: (PathStep) -> Void
    var onLocked: (PathStep) -> Void
    var onAdd: () -> Void
    var onPage: (Int) -> Void

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var piksOverride: MascotMood? = nil
    @State private var flitzMood: MascotMood = .idle
    @State private var tip: String? = nil
    @State private var tipTask: Task<Void, Never>? = nil

    private var theme: WorldTheme { return WorldTheme.all[max(0, min(3, themeIndex))] }

    /// Piks' Gesicht folgt der Serie: froh (heute gelernt), besorgt (gestern gelernt, heute noch nicht), schlafend (Winterschlaf wacht),
    /// traurig (Serie gerissen). Ein Tippen schaltet kurz auf Jubel.
    private var piksMood: MascotMood {
        if let o = piksOverride { return o }
        switch store.streakMood {
        case .safe: return .happy
        case .atRisk: return .think
        case .sleeping: return .sleep
        case .lost: return .sad
        case .none: return .idle
        }
    }

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let nd = min(84, max(58, h * 0.15))
            let total = slice.count + (showAdd ? 1 : 0)
            let pts: [CGPoint] = (0..<max(total, 0)).map { CGPoint(x: PathModel.wx[min($0, 5)], y: PathModel.wy[min($0, 5)]) }
            let doneTo = doneIndex(total: total)
            let flitzAt: (Double, Double) = (hereIndex >= 0 && hereIndex <= 2) ? (79, 64) : (21, 30)

            ZStack(alignment: .topLeading) {
                theme.bg

                HillShape().fill(theme.sc.opacity(0.13)).frame(width: w, height: h * 0.21).position(x: w / 2, y: h - h * 0.105)
                HillShape(second: true).fill(theme.sc.opacity(0.2)).frame(width: w, height: h * 0.21).position(x: w / 2, y: h - h * 0.105)

                Circle().fill(theme.sun).opacity(0.95).frame(width: 44, height: 44)
                    .position(x: w * 0.91 - 22, y: h * 0.085 + 22)

                // Weg
                WindingPath(points: pts, upTo: max(0, total - 1))
                    .stroke(theme.path, style: StrokeStyle(lineWidth: 30, lineCap: .round, lineJoin: .round))
                if doneTo > 0 {
                    WindingPath(points: pts, upTo: doneTo)
                        .stroke(theme.sc.opacity(0.85), style: StrokeStyle(lineWidth: 7, lineCap: .round, lineJoin: .round))
                }

                decoration(w: w, h: h, flitzAt: flitzAt)
                header

                // Knoten
                ForEach(Array(slice.enumerated()), id: \.element.id) { k, step in
                    nodeView(step: step, k: k, nd: nd)
                        .position(x: w * CGFloat(PathModel.wx[k] / 100), y: h * CGFloat(PathModel.wy[k] / 100))
                }
                if showAdd {
                    let k = slice.count
                    Button { onAdd() } label: {
                        ZStack {
                            Circle().fill(Theme.snow.opacity(0.7))
                            Circle().strokeBorder(theme.sc.opacity(0.6), style: StrokeStyle(lineWidth: 3, dash: [6, 5]))
                            ArtIcon.ic("plus", nd * 0.42, tint: theme.sc)
                        }
                        .frame(width: nd, height: nd)
                    }
                    .buttonStyle(PressableStyle(scale: 0.94))
                    .accessibilityLabel("Einheit aus Fotos hinzufügen")
                    .position(x: w * CGFloat(PathModel.wx[k] / 100), y: h * CGFloat(PathModel.wy[k] / 100))
                }

                flitzPerch(w: w, h: h, at: flitzAt)

                if let id = popStepID, let idx = slice.firstIndex(where: { $0.id == id }) {
                    popCard(step: slice[idx], k: idx, w: w, h: h, nd: nd)
                }

                pageArrows(w: w, h: h)
            }
            .frame(width: w, height: h)
            .clipShape(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous))
            .contentShape(Rectangle())
            .onTapGesture { if popStepID != nil { popStepID = nil } }
            .gesture(
                DragGesture(minimumDistance: 30).onEnded { g in
                    let dx = g.translation.width
                    let dy = g.translation.height
                    if abs(dx) > 56 && abs(dx) > abs(dy) * 1.5 { onPage(dx < 0 ? 1 : -1) }
                }
            )
        }
    }

    // MARK: Teile

    private func doneIndex(total: Int) -> Int {
        if hereIndex >= 0 { return hereIndex }
        if slice.allSatisfy({ $0.done || $0.chest }) { return max(0, total - 1) }
        return 0
    }

    private var header: some View {
        HStack {
            Text("Weiter lernen").bvDisplay(24, relativeTo: .title2).foregroundStyle(theme.ink)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            if pages > 1 {
                if pages <= 9 {
                    HStack(spacing: 6) {
                        ForEach(0..<pages, id: \.self) { i in
                            Capsule().fill(theme.sc)
                                .opacity(i == page ? 1 : (i < homePage ? 0.55 : 0.26))
                                .frame(width: i == page ? 24 : 8, height: 8)
                        }
                    }
                    .accessibilityElement()
                    .accessibilityLabel("Seite \(page + 1) von \(pages)")
                } else {
                    Text("\(page + 1)/\(pages)").bvFont(15, .heavy).foregroundStyle(theme.ink)
                }
            }
        }
        .padding(.horizontal, 22)
        .padding(.top, 20)
    }

    private func pageArrows(w: CGFloat, h: CGFloat) -> some View {
        ZStack {
            if page > 0 {
                arrow(left: true).position(x: 26, y: h * 0.5)
            }
            if page < pages - 1 {
                arrow(left: false).position(x: w - 26, y: h * 0.5)
            }
        }
    }

    private func arrow(left: Bool) -> some View {
        Button { onPage(left ? -1 : 1) } label: {
            ArtIcon.ic("caret", 20, tint: theme.ink)
                .rotationEffect(.degrees(left ? 90 : -90))
                .frame(width: 44, height: 44)
                .background(Circle().fill(Theme.snow.opacity(0.7)))
        }
        .buttonStyle(PressableStyle(scale: 0.9))
        .accessibilityLabel(left ? "Frühere Schritte" : "Spätere Schritte")
    }

    @ViewBuilder
    private func decoration(w: CGFloat, h: CGFloat, flitzAt: (Double, Double)) -> some View {
        let decoNames = ["mushroom", "fern", "flower", "leaf"]
        ForEach(Array(slice.enumerated()), id: \.element.id) { k, x in
            let left = PathModel.wx[k] >= 48
            let free: (Double, Double) -> Bool = { px, py in abs(px - flitzAt.0) > 15 || abs(py - flitzAt.1) > 14 }
            if k % 2 == 1 && k != hereIndex {
                let dx = left ? PathModel.wx[k] - 23 : PathModel.wx[k] + 23
                if free(dx, PathModel.wy[k]) {
                    ArtIcon.il(decoNames[(x.unitIndex + k) % 4], 30)
                        .opacity(0.9)
                        .position(x: w * CGFloat(dx / 100), y: h * CGFloat(PathModel.wy[k] / 100))
                }
            }
            if k % 2 == 0 {
                let tx = left ? Double(6 + (k * 5) % 9) : Double(82 - (k * 3) % 8)
                let ty = PathModel.wy[k] + 7
                if free(tx, ty) {
                    let gi = page * PathModel.perPage + k
                    let scale = 0.9 + Double((gi * 7) % 5) / 10
                    TreeShape(bush: (gi + x.unitIndex) % 3 == 0)
                        .fill(k % 4 != 0 ? theme.sc.opacity(0.3) : theme.scD.opacity(0.2))
                        .frame(width: 30 * scale, height: 46 * scale)
                        .position(x: w * CGFloat(tx / 100), y: h * CGFloat(ty / 100))
                }
            }
        }
    }

    private func flitzPerch(w: CGFloat, h: CGFloat, at: (Double, Double)) -> some View {
        ZStack(alignment: .bottom) {
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(LinearGradient(colors: [Color(hex: 0xB37A42), Color(hex: 0x7E4F27)], startPoint: .top, endPoint: .bottom))
                .overlay(alignment: .top) { RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color(hex: 0x7BC243)).frame(height: 5) }
                .frame(width: 74, height: 17)
                .offset(y: 7)
            MascotView(kind: .flitz, mood: flitzMood, width: 74)
        }
        .frame(width: 86, height: 100)
        .overlay(alignment: .top) {
            if let t = tip {
                Text(t)
                    .bvFont(14, .heavy, relativeTo: .footnote)
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 12).padding(.vertical, 9)
                    .frame(width: 180, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.snow))
                    .liftSmall()
                    .offset(x: at.0 > 50 ? -50 : 50, y: -64)
                    .transition(.opacity)
                    .accessibilityAddTraits(.updatesFrequently)
            }
        }
        .contentShape(Rectangle())
        .onTapGesture { flitzTapped() }
        .accessibilityElement()
        .accessibilityLabel("Flitz, der blaue Vogel")
        .accessibilityHint("Tippen für einen Tipp")
        .accessibilityAddTraits(.isButton)
        .position(x: w * CGFloat(at.0 / 100), y: h * CGFloat(at.1 / 100) - 6)
    }

    private func flitzTapped() {
        services.feedback.play(.tap)
        flitzMood = .cheer
        withAnimation(.easeOut(duration: 0.2)) { tip = flitzTip() }
        tipTask?.cancel()
        tipTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            flitzMood = .idle
            try? await Task.sleep(nanoseconds: 1_700_000_000)
            if !Task.isCancelled { withAnimation(.easeOut(duration: 0.3)) { tip = nil } }
        }
    }

    // MARK: Knoten

    @ViewBuilder
    private func nodeView(step: PathStep, k: Int, nd: CGFloat) -> some View {
        if step.chest {
            let mode: ChestMode = step.open ? .open : (step.ready ? .ready : .off)
            Button { onChest(step) } label: {
                ChestView(rarity: step.rarity, mode: mode, width: nd * 1.25, glow: step.ready && !step.open)
                    .frame(width: nd * 1.3, height: nd * 1.2)
            }
            .buttonStyle(PressableStyle(scale: 0.92))
            .accessibilityLabel("\(step.rarity.title), \(step.unit.title), \(step.open ? "geöffnet" : (step.ready ? "bereit zum Öffnen" : "noch zu"))")
        } else {
            let isHere = k == hereIndex
            let state: NodeState = step.done ? .done : (isHere ? .cur : .lock)
            let left = PathModel.wx[k] >= 48
            let label = (step.test ? "Test" : "Lektion \(step.k + 1)") + ", \(step.unit.title), " + (state == .done ? "geschafft" : (state == .cur ? "du bist dran" : "gesperrt"))
            ZStack {
                if isHere {
                    progressRing(step: step, nd: nd)
                }
                Button { onNodeTap(step, isHere: isHere) } label: {
                    PathNodeFace(state: state, test: step.test, theme: theme, size: nd)
                }
                .buttonStyle(NodePressStyle())
                .accessibilityLabel(label)
                if isHere {
                    Text("Start").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(theme.ink)
                        .padding(.horizontal, 10).padding(.vertical, 3)
                        .background(Capsule().fill(Theme.snow))
                        .liftSmall()
                        .offset(y: -nd * 0.72)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                    MascotView(kind: .piks, mood: piksMood, width: 108)
                        .offset(x: left ? -(nd / 2 + 52) : (nd / 2 + 52), y: nd * 0.1)
                        .onTapGesture { piksTapped() }
                        .accessibilityElement()
                        .accessibilityLabel("Piks, der Igel")
                        .accessibilityAddTraits(.isButton)
                }
            }
            .frame(width: nd, height: nd)
        }
    }

    private func onNodeTap(_ step: PathStep, isHere: Bool) {
        if !step.done && !isHere {
            onLocked(step)
        } else {
            services.feedback.play(.tap)
            withAnimation(.settle) {
                popStepID = popStepID == step.id ? nil : step.id
            }
        }
    }

    private func piksTapped() {
        services.feedback.play(.tap)
        piksOverride = .cheer
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 1_300_000_000)
            piksOverride = nil
        }
    }

    private func progressRing(step: PathStep, nd: CGFloat) -> some View {
        let tot = max(1, store.nodeTotal(of: step.unit))
        let pr = Double(min(store.unitStat(step.unit).n, tot)) / Double(tot)
        return ZStack {
            Circle().stroke(Theme.swan, lineWidth: 7)
            Circle().trim(from: 0, to: CGFloat(pr)).stroke(Theme.gold, style: StrokeStyle(lineWidth: 7, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
        .frame(width: nd + 30, height: nd + 30)
        .offset(y: -3.5)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    // MARK: Popup

    private func popCard(step: PathStep, k: Int, w: CGFloat, h: CGFloat, nd: CGFloat) -> some View {
        let chunks = store.chunks(of: step.unit)
        let cards: [Card] = step.test ? step.unit.cards : (step.k < chunks.count ? chunks[step.k] : [])
        let baseXP = step.test ? 20 : 10
        let xp = store.boostActive ? Int((Double(baseXP) * AppStore.boostFactor).rounded()) : baseXP
        let pw = min(320, w - 24)
        let cx = w * CGFloat(PathModel.wx[k] / 100)
        let cy = h * CGFloat(PathModel.wy[k] / 100)
        let left = max(12, min(w - pw - 12, cx - pw / 2))
        let below = cy < h * 0.52
        let arrowX = max(24, min(pw - 24, cx - left))
        let sub = (step.test ? "Test über die ganze Einheit" : "Lektion \(step.k + 1) von \(step.chunkCount)") + (step.done ? " · Wiederholung" : "")
        return VStack(alignment: .leading, spacing: 9) {
            Text(step.unit.title).bvDisplay(21, relativeTo: .title3).foregroundStyle(.white)
            Text(sub).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(.white.opacity(0.92))
            if store.boostActive {
                TimelineView(.periodic(from: Date(), by: 1)) { _ in
                    HStack(spacing: 6) {
                        ArtIcon.il("bolt", 20)
                        Text(store.boostActive ? "Lichtstrahl ×1,5 · noch \(Fmt.time(seconds: store.boostSecondsLeft))" : "Lichtstrahl ist vorbei")
                            .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Color(hex: 0x3F2A03))
                            .monospacedDigit()
                    }
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(Capsule().fill(Theme.gold))
                }
                .accessibilityElement(children: .combine)
            }
            FlowLayout(spacing: 6, lineSpacing: 6) {
                ForEach(Array(cards.prefix(3)), id: \.id) { c in
                    Text(c.a).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(.white)
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(Capsule().fill(Color.white.opacity(0.13)))
                }
                if cards.count > 3 {
                    Text("+\(cards.count - 3)").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(.white.opacity(0.8))
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(Capsule().fill(Color.white.opacity(0.13)))
                }
            }
            Button { onStart(step) } label: {
                Text("\(step.done ? "Wiederholen" : (step.test ? "Test starten" : "Los geht’s")) · +\(xp) XP")
                    .bvFont(18, .heavy).foregroundStyle(theme.scD)
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .background(Capsule().fill(Color.white))
                    .overlay(alignment: .topLeading) {
                        SparkShape().fill(Theme.gold).frame(width: 14, height: 14).padding(.leading, 14).padding(.top, 5)
                    }
            }
            .buttonStyle(PressableStyle(scale: 0.97))
            Button { onEdit(step) } label: {
                HStack(spacing: 6) {
                    ArtIcon.ic("pencil", 16, tint: .white)
                    Text("Einheit bearbeiten").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(.white)
                }
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 16).padding(.top, 16).padding(.bottom, 6)
        .frame(width: pw, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 24, style: .continuous).fill(theme.scD))
        .overlay(alignment: below ? .topLeading : .bottomLeading) {
            RoundedRectangle(cornerRadius: 4, style: .continuous).fill(theme.scD)
                .frame(width: 18, height: 18)
                .rotationEffect(.degrees(45))
                .offset(x: arrowX - 9, y: below ? -8 : 8)
        }
        .shadow(color: theme.scD.opacity(0.5), radius: 16, x: 0, y: 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: below ? .topLeading : .bottomLeading)
        .padding(.leading, left)
        .padding(.top, below ? cy + nd / 2 + 16 : 0)
        .padding(.bottom, below ? 0 : h - (cy - nd / 2 - 16))
        .transition(.scale(scale: 0.6).combined(with: .opacity))
        .zIndex(5)
        .accessibilityElement(children: .contain)
    }
}

// MARK: - Knoten

enum NodeState { case lock, done, cur }

struct NodePressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .offset(y: configuration.isPressed ? 5 : 0)
            .animation(.easeOut(duration: 0.1), value: configuration.isPressed)
    }
}

@MainActor struct PathNodeFace: View {
    let state: NodeState
    let test: Bool
    let theme: WorldTheme
    let size: CGFloat

    private var face: Color {
        switch state {
        case .lock: return Theme.swan
        case .done: return test ? Theme.gold : theme.sc
        case .cur: return test ? Theme.gold : theme.sc
        }
    }
    private var lip: Color {
        switch state {
        case .lock: return Color(light: 0xCDC4AD, dark: 0x1D221C)
        case .done, .cur: return test ? Color(hex: 0xC78A0C) : theme.scD
        }
    }

    var body: some View {
        ZStack {
            Circle().fill(lip).offset(y: 7)
            Circle().fill(face)
            Circle().fill(RadialGradient(colors: [Color.white.opacity(0.5), Color.white.opacity(0)], center: UnitPoint(x: 0.34, y: 0.26), startRadius: 0, endRadius: size * 0.34))
            glyph
        }
        .frame(width: size, height: size + 7, alignment: .top)
        .shadow(color: lip.opacity(0.35), radius: 8, x: 0, y: 10)
    }

    @ViewBuilder private var glyph: some View {
        switch state {
        case .lock: ArtIcon.il("lock", size * 0.46)
        case .done: ArtIcon.ic("check", size * 0.46, tint: .white)
        case .cur: test ? ArtIcon.il("cup", size * 0.5) : ArtIcon.il("acorn", size * 0.5)
        }
    }
}
