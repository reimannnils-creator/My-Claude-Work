import SwiftUI

// ============================================================================
// Lernweg v6 – Aufbau wie im Original (gemessen an 12 Lernweg-Screenshots):
//  - weißer Grund (dunkel #131F24), Kopfleiste oben, Einheiten-Banner klebt darunter (75 pt inkl. 4 pt Lippe, Leitfaden rechts).
//  - Knoten = Münzen: Ellipse 70 × 57 pt + 7,5 pt Lippe, Pendel 0 / 45 / 70 / 45 / 0 / −45 / −70 / −45 pt, Zeilenabstand 86 pt,
//    KEIN Verbindungsweg. Erledigt = Einheitsfarbe (Test = Gold), gesperrt = #E5E5E5 mit grauem Symbol.
//  - aktueller Knoten: Ring (grau, Fortschritt in Einheitsfarbe) + hüpfende START-Blase; Antippen → Popover (Feder aus der
//    Pfeilspitze) mit großem Knopf „ANFANGEN +XP“, im Boost lila.
//  - Figuren stehen auf grauen Scheiben neben dem Weg (darunter 3 Sterne); noch nicht erreichte Einheiten zeigen sie als Statue.
//  - Knopf unten rechts springt zum aktuellen Knoten.
// ============================================================================

struct WorldStepItem: Identifiable {
    var index: Int
    var step: PathStep
    var id: String { step.id }
}

struct WorldUnitGroup: Identifiable {
    var id: String { unit.id }
    var unit: CourseUnit
    var unitIndex: Int
    var title: String
    var sectionTitle: String
    var sectionIndex: Int
    var themeIndex: Int
    var steps: [WorldStepItem]
}

@MainActor struct WorldPathView: View {
    let course: Course
    let steps: [PathStep]
    let current: Int
    var onStart: (PathStep) -> Void
    var onEdit: (PathStep) -> Void
    var onChest: (PathStep) -> Void
    var onLocked: (PathStep) -> Void
    var onAdd: () -> Void
    var onToday: () -> Void
    var tipText: () -> String

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var popStepID: String? = nil
    @State private var currentVisible = true
    @State private var currentAbove = false
    @State private var piksOverride: MascotMood? = nil
    @State private var helperTalk: String? = nil
    @State private var helperMood: [String: MascotMood] = [:]
    @State private var didScroll = false
    /// Kurzer Hinweis direkt an der Truhe (statt eines Toasts mitten im Banner).
    @State private var chestHint: (id: String, text: String)? = nil
    /// Gerade erledigter Knoten (Referenz 7512): springt hoch, bekommt einen Glanzstrich, landet wieder.
    @State private var celebrateIndex: Int? = nil
    @State private var celebrateStart = Date.distantPast
    /// Erledigter Knoten, dessen Feier noch aussteht (läuft erst, wenn kein Vollbild mehr darüber liegt).
    @State private var pendingCelebrate: (done: Int, next: Int)? = nil

    static let pattern: [CGFloat] = [0, 45, 70, 45, 0, -45, -70, -45]
    static let rowH: CGFloat = 86
    /// Zusätzlicher Platz über dem aktuellen Knoten für die START-Blase und den Ring (Knotenabstand dort ≈ 146 pt statt 86 pt).
    static let hereExtra: CGFloat = 60

    private var groups: [WorldUnitGroup] {
        let secs = store.sections(of: course)
        var secOf: [Int: (title: String, idx: Int, plain: Bool)] = [:]
        for (si, s) in secs.enumerated() { for u in s.units { secOf[u.index] = (s.title, si, s.plain) } }
        var out: [WorldUnitGroup] = []
        let n = WorldTheme.all.count
        for (i, s) in steps.enumerated() {
            if out.last?.unitIndex != s.unitIndex {
                let sec = secOf[s.unitIndex]
                let theme = (WorldTheme.forCourseColor(course.color) + s.unitIndex) % n
                out.append(WorldUnitGroup(unit: s.unit, unitIndex: s.unitIndex,
                                          title: UnitTitle.shown(s.unit.title, index: s.unitIndex, latin: course.subj == "la"),
                                          sectionTitle: sec?.title ?? "", sectionIndex: (sec?.idx ?? 0) + 1,
                                          themeIndex: theme, steps: []))
            }
            out[out.count - 1].steps.append(WorldStepItem(index: i, step: s))
        }
        return out
    }

    private var piksMood: MascotMood {
        if let o = piksOverride { return o }
        return store.learnedToday ? .happy : .idle
    }

    var body: some View {
        GeometryReader { geo in
            let width = geo.size.width
            let amp = min(1.25, max(1, width / 430))
            VStack(spacing: 0) {
                TopBar()
                ScrollViewReader { proxy in
                    ScrollView(showsIndicators: false) {
                        LazyVStack(spacing: 0, pinnedViews: [.sectionHeaders]) {
                            ForEach(groups) { grp in
                                Section {
                                    Color.clear.frame(height: 30)
                                    ForEach(grp.steps) { item in
                                        row(item.step, index: item.index, grp: grp, width: width, amp: amp)
                                            .id(item.step.id)
                                            .zIndex(popStepID == item.step.id || chestHint?.id == item.step.id ? 10 : 0)
                                    }
                                    Color.clear.frame(height: 40)
                                } header: {
                                    UnitBanner(group: grp, theme: WorldTheme.all[grp.themeIndex],
                                               done: grp.steps.allSatisfy { $0.step.done || $0.step.chest }) {
                                        if let first = grp.steps.first?.step { onEdit(first) }
                                    }
                                    .padding(.horizontal, 14)
                                    .padding(.top, 4)
                                    .padding(.bottom, 8)
                                    .background(Theme.paper)
                                    .overlay(alignment: .bottom) {
                                        // weicher Auslauf: der Weg wird unter dem Banner nicht mehr flach abgeschnitten
                                        LinearGradient(colors: [Theme.paper, Theme.paper.opacity(0)], startPoint: .top, endPoint: .bottom)
                                            .frame(height: 16).offset(y: 16).allowsHitTesting(false)
                                    }
                                }
                            }
                            addRow
                            Color.clear.frame(height: 110)
                        }
                    }
                    .coordinateSpace(name: "world")
                    .onChange(of: current) { old, new in
                        // nach einer Lektion: alter Knoten springt und glänzt, dann rollt der Weg zum neuen.
                        // Die Lektion liegt dann noch als Vollbild darüber, daher erst merken und beim Schließen abspielen.
                        guard new > old, old >= 0, !reduceMotion else { return }
                        pendingCelebrate = (old, new)
                        if router.cover == nil { playCelebration(proxy) }
                    }
                    .onChange(of: router.cover == nil) { _, free in
                        if free { playCelebration(proxy) }
                    }
                    .onAppear {
                        guard !didScroll, current >= 0, current < steps.count else { return }
                        didScroll = true
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                            proxy.scrollTo(steps[current].id, anchor: UnitPoint(x: 0.5, y: 0.5))
                        }
                    }
                    .overlay(alignment: .bottomTrailing) {
                        if !currentVisible && current >= 0 && current < steps.count {
                            Button {
                                services.feedback.play(.whoosh)
                                withAnimation(.settle) { proxy.scrollTo(steps[current].id, anchor: UnitPoint(x: 0.5, y: 0.5)) }
                            } label: {
                                ArtIcon(.raw(currentAbove ? "gl-up" : "gl-down"), size: 24, tint: Theme.blue)
                                    .frame(width: 54, height: 50)
                            }
                            .buttonStyle(ChunkyIconStyle())
                            .padding(.trailing, 18).padding(.bottom, 18)
                            .transition(.scale(scale: 0.6).combined(with: .opacity))
                            .accessibilityLabel("Zum aktuellen Schritt springen")
                        }
                    }
                }
            }
            .background(Theme.paper.ignoresSafeArea())
            .animation(.settle, value: currentVisible)
        }
    }

    // MARK: Zeile mit Knoten und Figuren

    private func xOffset(_ i: Int, amp: CGFloat) -> CGFloat { return Self.pattern[i % Self.pattern.count] * amp }

    @ViewBuilder
    private func row(_ step: PathStep, index i: Int, grp: WorldUnitGroup, width: CGFloat, amp: CGFloat) -> some View {
        let theme = WorldTheme.all[grp.themeIndex]
        let x = xOffset(i, amp: amp)
        let isHere = i == current
        ZStack {
            helper(for: step, i: i, x: x, grp: grp, width: width)
            node(step, isHere: isHere, theme: theme, celebrating: celebrateIndex == i)
                .offset(x: x)
            if isHere {
                PathFigure(kind: .piks, mood: piksMood, statue: false, stars: 0, width: 92)
                    .offset(x: x + (x >= 0 ? -1 : 1) * min(150, width * 0.3), y: -10)
                    .onTapGesture { piksTapped() }
                    .accessibilityElement()
                    .accessibilityLabel("Piks, der Igel")
                    .accessibilityAddTraits(.isButton)
                    .onAppear { currentVisible = true }
                    .onDisappear { currentVisible = false }
                    .background(GeometryReader { g in
                        Color.clear.onChange(of: g.frame(in: .named("world")).minY < 0) { _, above in currentAbove = above }
                    })
            }
            if popStepID == step.id {
                let popW = min(563, width - 28)
                let maxShift = max(0, (width - popW) / 2)
                let shift = max(-maxShift, min(maxShift, x))
                NodePopover(step: step, theme: theme, arrowX: x - shift,
                            onStart: { popStepID = nil; onStart(step) }, onEdit: { popStepID = nil; onEdit(step) })
                    .frame(width: popW)
                    .offset(x: shift, y: Self.rowH / 2 + 52)
                    .transition(.asymmetric(insertion: .scale(scale: 0.4, anchor: .top).combined(with: .opacity),
                                            removal: .scale(scale: 0.9, anchor: .top).combined(with: .opacity)))
            }
        }
        .offset(y: isHere ? Self.hereExtra / 2 : 0)
        .frame(width: width, height: isHere ? Self.rowH + Self.hereExtra : Self.rowH)
    }

    @ViewBuilder
    private func node(_ step: PathStep, isHere: Bool, theme: WorldTheme, celebrating: Bool = false) -> some View {
        if step.chest {
            let mode: ChestMode = step.open ? .open : (step.ready ? .ready : .off)
            Button {
                popStepID = nil
                if step.open { hintChest(step.id, "Diese Truhe hast du schon geöffnet."); return }
                if !step.ready { services.feedback.play(.wrong); hintChest(step.id, "Schaffe erst die Lektion davor."); return }
                onChest(step)
            } label: {
                ChestView(rarity: step.rarity, mode: mode, width: 78, glow: step.ready && !step.open)
                    .frame(width: 84, height: 76)
                    .opacity(mode == .off ? 0.5 : 1)     // gesperrte Truhe als blasse Geister-Truhe (Referenz 7384)
            }
            .buttonStyle(PressableStyle(scale: 0.92))
            .overlay(alignment: .top) {
                if chestHint?.id == step.id, let h = chestHint {
                    ChestHintBubble(text: h.text)
                        .offset(y: -62)
                        .transition(.scale(scale: 0.6, anchor: .bottom).combined(with: .opacity))
                        .allowsHitTesting(false)
                }
            }
            .accessibilityLabel("\(step.rarity.title), \(step.unit.title), \(step.open ? "geöffnet" : (step.ready ? "bereit zum Öffnen" : "noch zu"))")
        } else {
            let look: NodeCoin.Look = step.test && (step.done || isHere) ? .gold : ((step.done || isHere) ? .unit : .locked)
            ZStack {
                if isHere { CurrentRing(unit: step.unit, theme: theme) }
                Button { tap(step, isHere: isHere) } label: {
                    ArtIcon(.raw("gl-\(nodeIcon(step))"), size: 28, tint: look.glyph(theme))
                        .offset(y: -1)
                }
                .buttonStyle(NodeCoinStyle(look: look, theme: theme))
                // Gefeiert (docs/ANIMATIONEN.md): Knoten sinkt auf seine Lippe (0–0,1 s), springt hoch und landet federnd,
                // ein Ring dehnt sich aus, Funken stieben, der Glanzstreifen blitzt auf.
                .modifier(NodeCelebration(active: celebrating, start: celebrateStart))
                .accessibilityLabel((step.test ? "Test" : "Lektion \(step.k + 1)") + ", \(step.unit.title), " +
                                    (step.done ? "geschafft" : (isHere ? "du bist dran" : "gesperrt")))
                if isHere && popStepID != step.id {
                    StartBubble(theme: theme, label: step.done ? "Nochmal" : "Start").offset(y: -64)
                }
            }
            .frame(width: 110, height: 86)
        }
    }

    private func playCelebration(_ proxy: ScrollViewProxy) {
        guard let p = pendingCelebrate else { return }
        pendingCelebrate = nil
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 350_000_000)
            if p.done < steps.count {
                withAnimation(.settle) { proxy.scrollTo(steps[p.done].id, anchor: UnitPoint(x: 0.5, y: 0.5)) }
            }
            try? await Task.sleep(nanoseconds: 300_000_000)
            celebrateStart = Date()
            celebrateIndex = p.done
            services.feedback.play(.tap)
            try? await Task.sleep(nanoseconds: 900_000_000)
            celebrateIndex = nil
            try? await Task.sleep(nanoseconds: 250_000_000)
            if p.next < steps.count {
                withAnimation(.settle) { proxy.scrollTo(steps[p.next].id, anchor: UnitPoint(x: 0.5, y: 0.5)) }
            }
        }
    }

    /// Bild je Knoten: Stern, Buch, Sprechen, Blitz; Test = Pokal; erledigte Wiederholung = Pfeile.
    private func nodeIcon(_ s: PathStep) -> String {
        if s.test { return "trophy" }
        switch s.k % 4 {
        case 0: return "star"
        case 1: return "book"
        case 2: return "mic"
        default: return "dumbbell"
        }
    }

    /// Figur am Weg: in jeder Einheit steht in der zweiten Zeile ein Tier auf der freien Seite (Statue, solange gesperrt).
    @ViewBuilder
    private func helper(for step: PathStep, i: Int, x: CGFloat, grp: WorldUnitGroup, width: CGFloat) -> some View {
        let pos = grp.steps.firstIndex(where: { $0.index == i }) ?? 0
        if pos == helperPos(in: grp) && i != current && width > 330 {
            let kinds = CharacterKind.helpers(for: course.subj)
            let kind = kinds[grp.unitIndex % kinds.count]
            let side: CGFloat = x >= 0 ? -1 : 1
            let key = "\(grp.unit.id)-\(kind.rawValue)"
            let reached = grp.steps.first.map { $0.index <= current || $0.step.done } ?? false
            let unitDone = grp.steps.allSatisfy { $0.step.done || $0.step.chest }
            ZStack {
                PathFigure(kind: kind, mood: helperMood[key] ?? .idle, statue: !reached, stars: unitDone ? 3 : (reached ? 1 : 0),
                           width: 96, talking: helperTalk == key)
                if helperTalk == key {
                    Text(tipText())
                        .bvFont(15, .bold, relativeTo: .footnote).foregroundStyle(Theme.ink)
                        .multilineTextAlignment(.center)
                        .frame(width: 190)
                        .padding(12)
                        .background(SpeechBubbleShapeBG())
                        .offset(y: -104)
                        .transition(.scale(scale: 0.6, anchor: .bottom).combined(with: .opacity))
                }
            }
            .offset(x: side * min(158, width * 0.31), y: 14)
            .onTapGesture { if reached { helperTapped(key) } }
            .accessibilityElement()
            .accessibilityLabel(kind.title + (reached ? ", tippen für einen Tipp" : ", noch nicht erreicht"))
            .accessibilityAddTraits(.isButton)
        }
    }

    /// Zeile der Figur in der Einheit: die zweite; steht Piks dort oder daneben, zwei Zeilen unter Piks (kein Überlappen der Scheiben).
    private func helperPos(in grp: WorldUnitGroup) -> Int {
        guard let c = grp.steps.firstIndex(where: { $0.index == current }), abs(c - 1) <= 1 else { return 1 }
        return c + 2 < grp.steps.count ? c + 2 : -1
    }

    private var addRow: some View {
        Button { services.feedback.play(.tap); onAdd() } label: {
            VStack(spacing: 10) {
                ZStack {
                    Ellipse().strokeBorder(Theme.swan, style: StrokeStyle(lineWidth: 3, dash: [8, 6]))
                        .frame(width: 70, height: 57)
                    ArtIcon(.raw("gl-camera"), size: 28, tint: Theme.hare)
                }
                Text("Neue Einheit aus Fotos").bvFont(15, .black, relativeTo: .subheadline).foregroundStyle(Theme.hare)
                    .textCase(.uppercase).tracking(0.8)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 26)
        }
        .buttonStyle(PressableStyle(scale: 0.96))
        .accessibilityLabel("Neue Einheit aus Fotos hinzufügen")
    }

    // MARK: Aktionen

    private func tap(_ step: PathStep, isHere: Bool) {
        if !step.done && !isHere {
            onLocked(step)
            return
        }
        services.feedback.play(.select)
        withAnimation(.spring(response: 0.35, dampingFraction: 0.7)) { popStepID = popStepID == step.id ? nil : step.id }
    }

    private func hintChest(_ id: String, _ text: String) {
        services.feedback.play(.tap)
        withAnimation(.settle) { chestHint = (id, text) }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_400_000_000)
            withAnimation(.settle) { if chestHint?.id == id { chestHint = nil } }
        }
    }

    private func piksTapped() {
        services.feedback.play(.pop)
        piksOverride = .cheer
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            piksOverride = nil
        }
    }

    private func helperTapped(_ key: String) {
        services.feedback.play(.pop)
        withAnimation(.settle) { helperTalk = key; helperMood[key] = .happy }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 3_200_000_000)
            withAnimation(.settle) {
                if helperTalk == key { helperTalk = nil }
                helperMood[key] = .idle
            }
        }
    }
}

// MARK: - Münz-Knoten

/// Knoten-Münze: Ellipse 70 × 57 + Lippe 7,5 pt; beim Drücken sinkt die Fläche auf die Lippe.
struct NodeCoinStyle: ButtonStyle {
    let look: NodeCoin.Look
    let theme: WorldTheme

    func makeBody(configuration: Configuration) -> some View {
        let p = configuration.isPressed
        return ZStack(alignment: .top) {
            Ellipse().fill(look.lip(theme)).frame(width: 70, height: 57).offset(y: 7.5)
            ZStack {
                Ellipse().fill(look.face(theme))
                if look == .gold {
                    // Gold glänzt: hellerer Halbmond oben rechts (eine Stufe, flach)
                    Ellipse().fill(Color(hex: 0xFFE41E)).frame(width: 44, height: 30).offset(x: 9, y: -9)
                    Ellipse().fill(look.face(theme)).frame(width: 52, height: 40).offset(x: 2, y: 2)
                }
                configuration.label
            }
            .frame(width: 70, height: 57)
            .offset(y: p ? 7.5 : 0)
        }
        .frame(width: 70, height: 64.5, alignment: .top)
        .animation(.easeOut(duration: 0.08), value: p)
        .contentShape(Ellipse())
    }
}

enum NodeCoin {
    enum Look: Equatable {
        case unit, gold, locked
        func face(_ t: WorldTheme) -> Color {
            switch self {
            case .unit: return t.sc
            case .gold: return Theme.gold
            case .locked: return Theme.swan
            }
        }
        func lip(_ t: WorldTheme) -> Color {
            switch self {
            case .unit: return t.scD
            case .gold: return Theme.goldD
            case .locked: return Color(light: 0xB7B7B7, dark: 0x2F3D45)
            }
        }
        func glyph(_ t: WorldTheme) -> Color {
            switch self {
            case .unit: return Color.white
            case .gold: return Theme.goldStar
            case .locked: return Theme.hare
            }
        }
    }
}

/// Weißer Quadrat-Knopf mit Rand und Lippe (z. B. „zum aktuellen Schritt“, „andere Karte“).
struct ChunkyIconStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        let p = configuration.isPressed
        let shape = RoundedRectangle(cornerRadius: Theme.rM, style: .continuous)
        return configuration.label
            .background(
                ZStack {
                    shape.fill(Theme.swan).offset(y: p ? 0 : Theme.lipH)
                    shape.fill(Theme.snow)
                    shape.strokeBorder(Theme.swan, lineWidth: Theme.border)
                }
            )
            .offset(y: p ? Theme.lipH : 0)
            .padding(.bottom, Theme.lipH)
            .animation(.easeOut(duration: 0.08), value: p)
    }
}

// MARK: - Figur auf Scheibe

/// Tier am Weg: steht auf einer grauen Scheibe, darunter drei Sterne (gestaffelt, mittlerer tiefer).
@MainActor struct PathFigure: View {
    let kind: CharacterKind
    var mood: MascotMood = .idle
    var statue = false
    var stars = 0
    var width: CGFloat = 96
    var talking = false

    var body: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .bottom) {
                Ellipse().fill(Theme.swan).frame(width: width * 1.1, height: width * 0.36).offset(y: width * 0.12)
                Group {
                    if statue {
                        // noch nicht erreicht: kühles Flieder statt Grau, die Figur schläft (zzz)
                        MascotView(kind: kind, mood: .sleep, width: width)
                            .saturation(0.1)
                            .brightness(0.06)
                            .colorMultiply(Color(hex: 0xC2BCF5))
                            .opacity(0.94)
                            .overlay(alignment: .topTrailing) {
                                VStack(alignment: .leading, spacing: -4) {
                                    Text("z").bvFont(13, .black).foregroundStyle(Color(hex: 0x9A94D8)).offset(x: 6)
                                    Text("Z").bvFont(18, .black).foregroundStyle(Color(hex: 0x8A84CC))
                                }
                                .offset(x: 4, y: 4)
                            }
                    } else {
                        MascotView(kind: kind, mood: mood, width: width, talking: talking)
                    }
                }
                .offset(y: width * 0.06)
            }
            .frame(width: width * 1.2, height: width * 1.02)
            HStack(alignment: .top, spacing: 2) {
                ForEach(0..<3, id: \.self) { i in
                    StarShape().fill(i < stars ? Theme.gold : Theme.swan)
                        .frame(width: 18, height: 18)
                        .offset(y: i == 1 ? 5 : 0)
                }
            }
            .padding(.top, width * 0.16)
        }
        .accessibilityHidden(true)
    }
}

/// Fünfzack mit runden Spitzen.
struct StarShape: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let c = CGPoint(x: r.midX, y: r.midY + r.height * 0.04)
        let R = min(r.width, r.height) / 2
        var pts: [CGPoint] = []
        for i in 0..<10 {
            let a = -Double.pi / 2 + Double(i) * Double.pi / 5
            let rad = i % 2 == 0 ? R : R * 0.5
            pts.append(CGPoint(x: c.x + CGFloat(cos(a)) * rad, y: c.y + CGFloat(sin(a)) * rad))
        }
        p.move(to: CGPoint(x: (pts[9].x + pts[0].x) / 2, y: (pts[9].y + pts[0].y) / 2))
        for i in 0..<10 {
            let cur = pts[i]
            let nxt = pts[(i + 1) % 10]
            p.addQuadCurve(to: CGPoint(x: (cur.x + nxt.x) / 2, y: (cur.y + nxt.y) / 2), control: cur)
        }
        p.closeSubpath()
        return p
    }
}

/// Hintergrund einer Hinweis-Blase (weiß, Rand 2 pt #E5E5E5, Radius 12).
struct SpeechBubbleShapeBG: View {
    var body: some View {
        RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.snow)
            .overlay(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).strokeBorder(Theme.swan, lineWidth: Theme.border))
    }
}

// MARK: - Banner

/// Einheiten-Banner (klebt oben): 75 pt inkl. 4 pt Lippe, Radius 14, links Etikett + Titel, rechts Trennlinie + Leitfaden.
@MainActor struct UnitBanner: View {
    let group: WorldUnitGroup
    let theme: WorldTheme
    let done: Bool
    var onWords: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 3) {
                Text(label).bvFont(14, .black, relativeTo: .caption).foregroundStyle(.white.opacity(0.72)).tracking(0.8).lineLimit(1)
                Text(group.title).bvFont(19, .heavy, relativeTo: .title3).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
            }
            .padding(.leading, 16).padding(.vertical, 12)
            Spacer(minLength: 8)
            Rectangle().fill(theme.scD).frame(width: 2)
            Button(action: onWords) {
                ArtIcon(.raw("gl-notebook"), size: 26, tint: .white)
                    .frame(width: 54)
                    .frame(maxHeight: .infinity)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("Leitfaden: Wörter der Einheit ansehen und bearbeiten")
        }
        .frame(height: 71)
        .frame(maxWidth: Theme.columnWide)
        .background(
            ZStack {
                RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(theme.scD).offset(y: Theme.lipH)
                RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(theme.sc)
            }
        )
        .padding(.bottom, Theme.lipH)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
    }

    private var label: String {
        let base = "EINHEIT \(group.unitIndex + 1)"
        return group.sectionTitle.isEmpty ? base : "ABSCHNITT \(group.sectionIndex), " + base
    }
}

// MARK: - Ring, Start-Blase, Popover

/// Ellipse, die oben beginnt und im Uhrzeigersinn läuft. Eine gedrehte Ellipse würde hochkant statt flach (Fehler: Bogen saß neben dem grauen Ring).
struct TopEllipse: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.addArc(center: .zero, radius: 1, startAngle: .degrees(-90), endAngle: .degrees(270), clockwise: false)
        return p.applying(CGAffineTransform(scaleX: rect.width / 2, y: rect.height / 2).concatenating(CGAffineTransform(translationX: rect.midX, y: rect.midY)))
    }
}

/// Fortschrittsring um den aktuellen Knoten: grauer Ring 7 pt, Fortschritt in Einheitsfarbe.
@MainActor struct CurrentRing: View {
    let unit: CourseUnit
    let theme: WorldTheme
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let tot = max(1, store.nodeTotal(of: unit))
        let n = min(store.unitStat(unit).n, tot)
        let pr = Double(n) / Double(tot)
        ZStack {
            if tot >= 2 && tot <= 12 {
                // Ein Abschnitt je Schritt der Einheit (Referenz 7384): geschafft = Einheitsfarbe, offen = grau, kleine Lücken dazwischen
                let gap = min(0.022, 0.35 / Double(tot))
                ForEach(0..<tot, id: \.self) { k in
                    TopEllipse()
                        .trim(from: CGFloat(Double(k) / Double(tot) + gap), to: CGFloat(Double(k + 1) / Double(tot) - gap))
                        .stroke(k < n ? theme.sc : Theme.swan, style: StrokeStyle(lineWidth: 7, lineCap: .round))
                }
            } else {
                TopEllipse().stroke(Theme.swan, lineWidth: 7)
                TopEllipse().trim(from: 0, to: CGFloat(max(0.04, pr)))
                    .stroke(theme.sc, style: StrokeStyle(lineWidth: 7, lineCap: .round))
            }
        }
        .frame(width: 96, height: 84)
        .offset(y: -1)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Hüpfende „START“-Blase über dem aktuellen Knoten: weiß, Rand 2 pt, Text in Einheitsfarbe.
@MainActor struct StartBubble: View {
    let theme: WorldTheme
    let label: String
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 40.0, paused: reduceMotion)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            let bob = reduceMotion ? 0 : -6 * abs(sin(t * 2.4))
            VStack(spacing: -2) {
                Text(label.uppercased()).bvFont(15, .black, relativeTo: .subheadline).tracking(0.8).foregroundStyle(theme.sc)
                    .padding(.horizontal, 14).padding(.vertical, 9)
                    .background(SpeechBubbleShapeBG())
                ZStack(alignment: .top) {
                    Triangle().fill(Theme.swan).frame(width: 18, height: 10)
                    Triangle().fill(Theme.snow).frame(width: 13, height: 7)
                }
            }
            .offset(y: CGFloat(bob))
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Kleine Blase über einer Truhe (weiß, Rand wie die START-Blase, Spitze nach unten).
struct ChestHintBubble: View {
    let text: String
    var body: some View {
        VStack(spacing: -2) {
            Text(text)
                .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.ink)
                .multilineTextAlignment(.center)
                .frame(width: 150)
                .padding(.horizontal, 12).padding(.vertical, 9)
                .background(SpeechBubbleShapeBG())
            ZStack(alignment: .top) {
                Triangle().fill(Theme.swan).frame(width: 18, height: 10)
                Triangle().fill(Theme.snow).frame(width: 13, height: 7)
            }
        }
        .fixedSize()
        .accessibilityHidden(true)
    }
}

struct Triangle: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.minY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
        p.addQuadCurve(to: CGPoint(x: r.midX, y: r.maxY), control: CGPoint(x: r.midX + r.width * 0.12, y: r.maxY * 0.6))
        p.closeSubpath()
        return p
    }
}

/// Popover unter dem Knoten (563 × 165 pt): Einheitsfarbe (Boost: lila Verlauf), Pfeil oben zum Knoten,
/// Titel, „Lektion x von y“, breiter Knopf „ANFANGEN +XP“ (Fläche hell, Lippe 7 pt) mit wanderndem Glanz.
@MainActor struct NodePopover: View {
    let step: PathStep
    let theme: WorldTheme
    var arrowX: CGFloat = 0
    var onStart: () -> Void
    var onEdit: () -> Void
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let baseXP = step.test ? 20 : 10
        let boost = store.boostActive
        let coin = store.armedCoin
        let xp = Int((Double(baseXP) * (boost ? AppStore.boostFactor : 1) * (coin?.factor ?? 1)).rounded())
        let sub = (step.test ? "Test über die ganze Einheit" : "Lektion \(step.k + 1) von \(step.chunkCount)") + (step.done ? " · Wiederholung" : "")
        // Lichtstrahl-Karte gemessen (Referenz 7692/7666): Verlauf #8869C6 → #6D4DB2, Knopf #F5EBFD mit Lippe #D9B5F9, Schrift #9069CD
        let ink: Color = boost ? Color(hex: 0x9069CD) : theme.sc
        let btnFill: Color = boost ? Color(hex: 0xF5EBFD) : Color.white.mixed(with: theme.sc, by: 0.1)
        let btnLip: Color = boost ? Color(hex: 0xD9B5F9) : Color.white.mixed(with: theme.sc, by: 0.45)
        let top = Color(hex: 0x8869C6)
        let bottom = Color(hex: 0x6D4DB2)
        return VStack(alignment: .leading, spacing: 6) {
            Text(UnitTitle.shown(step.unit.title, index: step.unitIndex, latin: store.currentCourse?.subj == "la")).bvFont(19, .heavy, relativeTo: .title3).foregroundStyle(.white).lineLimit(2)
            Text(sub).bvFont(15, .medium, relativeTo: .subheadline).foregroundStyle(.white.opacity(0.85))
            Button(action: onStart) {
                HStack(spacing: 6) {
                    Text(step.done ? "Wiederholen" : (step.test ? "Test starten" : "Anfangen"))
                    if let c = coin { CoinView(coin: c, size: 24) } else if boost { ArtIcon(.raw("gl-bolt"), size: 16, tint: ink) } else { Text("+") }
                    Text("\(xp) XP")
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(ChunkyButtonStyle(tone: .custom(base: btnFill, lip: btnLip, text: ink), wide: true))
            .shineSweep(true, period: 2.4, opacity: 0.8)
            .padding(.top, 8)
            if store.coinTotal > 0 || coin != nil {
                CoinPicker()
                    .padding(.top, 6)
            }
            Button(action: onEdit) {
                HStack(spacing: 6) {
                    ArtIcon.ic("pencil", 15, tint: .white)
                    Text("Einheit bearbeiten").bvFont(14, .black, relativeTo: .footnote).foregroundStyle(.white.opacity(0.92))
                        .textCase(.uppercase).tracking(0.6)
                }
                .frame(maxWidth: .infinity, minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .background {
                // Zweitknopf (Referenz 7692 „KANN GERADE NICHT HÖREN“): dunklere Fläche mit feinem Rand und Lippe
                if boost {
                    ZStack {
                        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color(hex: 0x5C3E9A)).offset(y: 3)
                        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color(hex: 0x7456A8))
                        RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Color(hex: 0x5C3E9A), lineWidth: 2)
                    }
                    .padding(.bottom, 3)
                }
            }
            .padding(.top, boost ? 6 : 0)
            if boost {
                TimelineView(.periodic(from: Date(), by: 1)) { _ in
                    (Text("Noch ") + Text("\(max(1, store.boostSecondsLeft / 60)) Min.").bold() + Text(" zusätzliche XP"))
                        .bvFont(15, .medium, relativeTo: .footnote).foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 4)
                }
            }
        }
        .padding(.horizontal, 15).padding(.top, 15).padding(.bottom, 6)
        .background(
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .fill(boost ? AnyShapeStyle(LinearGradient(colors: [top, bottom], startPoint: .top, endPoint: .bottom))
                            : AnyShapeStyle(theme.sc))
        )
        .overlay(alignment: .top) {
            Triangle().fill(boost ? top : theme.sc)
                .frame(width: 26, height: 14)
                .rotationEffect(.degrees(180))
                .offset(x: arrowX, y: -13)
        }
        .accessibilityElement(children: .contain)
    }
}

/// Feier eines geschafften Pfad-Knotens auf einer Uhr: drücken, Sprung, Landung, Ring, Funken.
private struct NodeCelebration: ViewModifier {
    let active: Bool
    let start: Date
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: !active || reduceMotion)) { tl in
            let t = active && !reduceMotion ? tl.date.timeIntervalSince(start) : 9
            let press = sin(Motion.window(t, 0, 0.12) * Double.pi) * 5
            let hop = Motion.arc(Motion.window(t, 0.1, 0.46), 22)
            let land = t > 0.46 ? -0.12 * (1 - Motion.spring(t - 0.46, response: 0.3, damping: 0.4)) : 0
            let sq = Motion.squash(land)
            let ring = Motion.window(t, 0.12, 0.7)
            content
                .scaleEffect(x: CGFloat(sq.x), y: CGFloat(sq.y), anchor: .bottom)
                .offset(y: CGFloat(press - hop))
                .background {
                    if ring > 0 && ring < 1 {
                        Circle().stroke(Color(hex: 0xA2FFFE), lineWidth: 5 * CGFloat(1 - ring))
                            .frame(width: 70 + 70 * CGFloat(Motion.easeOutCubic(ring)), height: 70 + 70 * CGFloat(Motion.easeOutCubic(ring)))
                            .opacity(1 - ring)
                    }
                }
                .overlay {
                    if t > 0.12 && t < 0.9 {
                        Canvas { ctx, size in
                            let u = Motion.window(t, 0.12, 0.9)
                            var i = 0
                            while i < 7 {
                                let a = Double(i) / 7 * 2 * Double.pi - Double.pi / 2
                                let d = 30 + 46 * Motion.easeOutCubic(u)
                                let r = 7 * (1 - u)
                                let c = CGPoint(x: size.width / 2 + CGFloat(cos(a) * d), y: size.height / 2 + CGFloat(sin(a) * d))
                                ctx.fill(SparkShape().path(in: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r)),
                                         with: .color(i % 2 == 0 ? Theme.gold : Color(hex: 0xA2FFFE)))
                                i += 1
                            }
                        }
                        .frame(width: 200, height: 200)
                        .allowsHitTesting(false)
                    }
                }
        }
    }
}
