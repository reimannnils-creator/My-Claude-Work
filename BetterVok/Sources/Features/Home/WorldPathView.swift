import SwiftUI

// ============================================================================
// Lernwelt v3 im Vollbild: ein durchgehender Weg zum Scrollen statt Seiten.
//  - Einheiten-Banner bleibt oben kleben (Abschnitt, Einheit, Titel, Wörter-Knopf).
//  - Knoten pendeln links/rechts (0, 44, 70, 44, 0, −44, −70, −44 pt), verbunden durch einen weichen Weg mit Mittellinie.
//  - Geschafftes ist eingefärbt, der aktuelle Knoten hat Fortschrittsring, hüpfende „Start“-Blase und Piks daneben.
//  - Am Rand wächst der Wald (Farne, Pilze, Blumen, Steine), die Tiere (Fach-Figur zuerst) sitzen am Weg und geben Tipps.
//  - Unten rechts springt ein Knopf zurück zum aktuellen Knoten, wenn er aus dem Bild ist.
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
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var popStepID: String? = nil
    @State private var currentVisible = true
    @State private var currentAbove = false
    @State private var piksOverride: MascotMood? = nil
    @State private var helperTalk: String? = nil
    @State private var helperMood: [String: MascotMood] = [:]
    @State private var didScroll = false

    static let pattern: [CGFloat] = [0, 44, 70, 44, 0, -44, -70, -44]
    static let rowH: CGFloat = 112
    static let headerSpace: CGFloat = 132

    private var groups: [WorldUnitGroup] {
        let secs = store.sections(of: course)
        var secOf: [Int: (title: String, idx: Int, plain: Bool)] = [:]
        for (si, s) in secs.enumerated() { for u in s.units { secOf[u.index] = (s.title, si, s.plain) } }
        var out: [WorldUnitGroup] = []
        for (i, s) in steps.enumerated() {
            if out.last?.unitIndex != s.unitIndex {
                let sec = secOf[s.unitIndex]
                let theme = (sec != nil && sec?.plain == false) ? ((sec?.idx ?? 0) % 4) : (WorldTheme.forCourseColor(course.color) + s.unitIndex) % 4
                out.append(WorldUnitGroup(unit: s.unit, unitIndex: s.unitIndex, sectionTitle: sec?.title ?? "", sectionIndex: (sec?.idx ?? 0) + 1,
                                          themeIndex: theme, steps: []))
            }
            out[out.count - 1].steps.append(WorldStepItem(index: i, step: s))
        }
        return out
    }

    /// Piks' Gesicht folgt der Serie; ein Tippen schaltet kurz auf Jubel.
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
            let amp = min(1.5, max(1, geo.size.width / 420))
            let firstTheme = WorldTheme.all[groups.first?.themeIndex ?? 0]
            ZStack(alignment: .top) {
                firstTheme.bg.ignoresSafeArea()
                ScrollViewReader { proxy in
                    ScrollView(showsIndicators: false) {
                        LazyVStack(spacing: 0, pinnedViews: [.sectionHeaders]) {
                            Color.clear.frame(height: Self.headerSpace)
                            ForEach(groups) { grp in
                                Section {
                                    ForEach(grp.steps) { item in
                                        row(item.step, index: item.index, grp: grp, width: geo.size.width, amp: amp)
                                            .id(item.step.id)
                                            .zIndex(popStepID == item.step.id ? 10 : 0)
                                    }
                                    Color.clear.frame(height: 26).background(WorldTheme.all[grp.themeIndex].bg)
                                } header: {
                                    UnitBanner(group: grp, theme: WorldTheme.all[grp.themeIndex], done: grp.steps.allSatisfy { $0.step.done || $0.step.chest }) {
                                        if let first = grp.steps.first?.step { onEdit(first) }
                                    }
                                    .padding(.horizontal, 14)
                                    .padding(.top, 6)
                                    .padding(.bottom, 10)
                                }
                            }
                            addRow(theme: WorldTheme.all[groups.last?.themeIndex ?? 0])
                            Color.clear.frame(height: 120).background(WorldTheme.all[groups.last?.themeIndex ?? 0].bg)
                        }
                    }
                    .coordinateSpace(name: "world")
                    .onAppear {
                        guard !didScroll, current >= 0, current < steps.count else { return }
                        didScroll = true
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                            proxy.scrollTo(steps[current].id, anchor: UnitPoint(x: 0.5, y: 0.55))
                        }
                    }
                    .overlay(alignment: .bottomTrailing) {
                        if !currentVisible && current >= 0 && current < steps.count {
                            Button {
                                services.feedback.play(.whoosh)
                                withAnimation(.settle) { proxy.scrollTo(steps[current].id, anchor: UnitPoint(x: 0.5, y: 0.5)) }
                            } label: {
                                ZStack {
                                    Circle().fill(Theme.swan).offset(y: 4)
                                    Circle().fill(Theme.snow)
                                    ArtIcon.ic(currentAbove ? "up" : "down", 24, tint: Theme.ink)
                                }
                                .frame(width: 58, height: 58)
                            }
                            .buttonStyle(NodePressStyle())
                            .padding(.trailing, 18).padding(.bottom, 18)
                            .transition(.scale.combined(with: .opacity))
                            .accessibilityLabel("Zum aktuellen Schritt springen")
                        }
                    }
                }
                // schwebende Kopfzeile: Kurs, Serie, XP, Herzen und die Heute-Zeile
                VStack(spacing: 8) {
                    TopBar(floating: true)
                    TodayBar(onTap: onToday)
                        .frame(maxWidth: Theme.columnWide)
                        .padding(.horizontal, 14)
                }
                .padding(.bottom, 8)
                .background(
                    LinearGradient(colors: [firstTheme.bg, firstTheme.bg.opacity(0.92), firstTheme.bg.opacity(0)], startPoint: .top, endPoint: .bottom)
                        .ignoresSafeArea(edges: .top)
                        .allowsHitTesting(false)
                )
            }
            .animation(.settle, value: currentVisible)
        }
    }

    // MARK: Zeile mit Knoten, Weg, Wald und Figuren

    private func xOffset(_ i: Int, amp: CGFloat) -> CGFloat { return Self.pattern[i % Self.pattern.count] * amp }

    @ViewBuilder
    private func row(_ step: PathStep, index i: Int, grp: WorldUnitGroup, width: CGFloat, amp: CGFloat) -> some View {
        let theme = WorldTheme.all[grp.themeIndex]
        let x = xOffset(i, amp: amp)
        let nextX = xOffset(i + 1, amp: amp)
        let isHere = i == current
        let isLastInGroup = grp.steps.last?.index == i
        let done = step.done || (step.chest && step.open)
        ZStack {
            // Weg zum nächsten Knoten (zeichnet in die nächste Zeile hinein, der nächste Knoten liegt darüber)
            if !isLastInGroup {
                PathSegment(from: x, to: nextX, height: Self.rowH, travelled: done, theme: theme)
                    .frame(width: width, height: Self.rowH)
                    .offset(y: Self.rowH / 2)
                    .allowsHitTesting(false)
            }
            ForestDecor(seed: step.id, side: x >= 0 ? -1 : 1, width: width, theme: theme)
                .frame(width: width, height: Self.rowH)
                .allowsHitTesting(false)
            helper(for: step, i: i, x: x, grp: grp, width: width)
            node(step, isHere: isHere, theme: theme)
                .offset(x: x)
            if isHere {
                MascotView(kind: .piks, mood: piksMood, width: 104)
                    .offset(x: x + (x >= 0 ? -1 : 1) * 104, y: -4)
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
                NodePopover(step: step, theme: theme, onStart: { popStepID = nil; onStart(step) }, onEdit: { popStepID = nil; onEdit(step) })
                    .frame(maxWidth: min(340, width - 28))
                    .offset(x: max(-(width / 2 - 180), min(width / 2 - 180, x)), y: Self.rowH * 0.5 + 72)
                    .transition(.scale(scale: 0.15, anchor: .top).combined(with: .opacity))
            }
        }
        .frame(width: width, height: Self.rowH)
        .background(theme.bg)
    }

    @ViewBuilder
    private func node(_ step: PathStep, isHere: Bool, theme: WorldTheme) -> some View {
        if step.chest {
            let mode: ChestMode = step.open ? .open : (step.ready ? .ready : .off)
            Button { popStepID = nil; onChest(step) } label: {
                ChestView(rarity: step.rarity, mode: mode, width: 92, glow: step.ready && !step.open)
                    .frame(width: 96, height: 90)
            }
            .buttonStyle(PressableStyle(scale: 0.92))
            .accessibilityLabel("\(step.rarity.title), \(step.unit.title), \(step.open ? "geöffnet" : (step.ready ? "bereit zum Öffnen" : "noch zu"))")
        } else {
            let state: NodeState = step.done ? .done : (isHere ? .cur : .lock)
            ZStack {
                if isHere { CurrentRing(unit: step.unit, theme: theme) }
                Button { tap(step, isHere: isHere) } label: {
                    WorldNodeFace(state: state, test: step.test, kindIcon: nodeIcon(step), theme: theme, size: 78)
                }
                .buttonStyle(NodePressStyle())
                .accessibilityLabel((step.test ? "Test" : "Lektion \(step.k + 1)") + ", \(step.unit.title), " +
                                    (state == .done ? "geschafft" : (state == .cur ? "du bist dran" : "gesperrt")))
                if isHere { StartBubble(theme: theme, label: step.done ? "Nochmal" : "Start").offset(y: -70) }
            }
            .frame(width: 96, height: 96)
        }
    }

    /// Verschiedene Bilder je Knoten: Stern, Buch, Hören, Sprechen; Test = Pokal.
    private func nodeIcon(_ s: PathStep) -> String {
        if s.test { return "cup" }
        switch s.k % 4 {
        case 0: return "star"
        case 1: return "book"
        case 2: return "talk"
        default: return "bolt"
        }
    }

    /// Helfer am Weg: in jeder Einheit sitzt in der zweiten Zeile eine Figur auf der freien Seite.
    @ViewBuilder
    private func helper(for step: PathStep, i: Int, x: CGFloat, grp: WorldUnitGroup, width: CGFloat) -> some View {
        let pos = grp.steps.firstIndex(where: { $0.index == i }) ?? 0
        if pos == 1 && i != current && width > 330 {
            let kinds = CharacterKind.helpers(for: course.subj)
            let kind = kinds[grp.unitIndex % kinds.count]
            let side: CGFloat = x >= 0 ? -1 : 1
            let key = "\(grp.unit.id)-\(kind.rawValue)"
            ZStack {
                MascotView(kind: kind, mood: helperMood[key] ?? .idle, width: 92, talking: helperTalk == key)
                if helperTalk == key {
                    Text(tipText())
                        .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.ink)
                        .multilineTextAlignment(.center)
                        .padding(10)
                        .frame(width: 190)
                        .bvTile(radius: Theme.rS)
                        .offset(y: -86)
                        .transition(.scale(scale: 0.6, anchor: .bottom).combined(with: .opacity))
                }
            }
            .offset(x: side * min(150, width * 0.3), y: 6)
            .onTapGesture { helperTapped(key) }
            .accessibilityElement()
            .accessibilityLabel(kind.title + ", tippen für einen Tipp")
            .accessibilityAddTraits(.isButton)
        }
    }

    private func addRow(theme: WorldTheme) -> some View {
        Button { services.feedback.play(.tap); onAdd() } label: {
            VStack(spacing: 8) {
                ZStack {
                    Circle().strokeBorder(theme.sc.opacity(0.55), style: StrokeStyle(lineWidth: 4, dash: [9, 7]))
                    ArtIcon.il("camera", 34)
                }
                .frame(width: 80, height: 80)
                Text("Neue Einheit aus Fotos").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(theme.ink)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 24)
            .background(theme.bg)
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
        withAnimation(.settle) { popStepID = popStepID == step.id ? nil : step.id }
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

// MARK: - Teile der Welt

/// Einheiten-Banner (bleibt oben kleben).
@MainActor struct UnitBanner: View {
    let group: WorldUnitGroup
    let theme: WorldTheme
    let done: Bool
    var onWords: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 2) {
                Text(label).bvFont(13, .black, relativeTo: .caption).foregroundStyle(.white.opacity(0.85)).tracking(0.8)
                Text(group.unit.title).bvDisplay(22, relativeTo: .title3).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
            }
            .padding(.leading, 18).padding(.vertical, 12)
            Spacer(minLength: 8)
            Rectangle().fill(theme.scD).frame(width: 2)
            Button(action: onWords) {
                VStack(spacing: 2) {
                    ArtIcon.il(done ? "crown" : "book", 28)
                    Text("Wörter").bvFont(11, .black, relativeTo: .caption2).foregroundStyle(.white.opacity(0.92)).textCase(.uppercase)
                }
                .frame(width: 58, height: 50)
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).strokeBorder(Color.white.opacity(0.45), lineWidth: Theme.border))
                .padding(.horizontal, 8)
                .frame(maxHeight: .infinity)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.94))
            .accessibilityLabel("Wörter der Einheit ansehen und bearbeiten")
        }
        .frame(minHeight: 70)
        .frame(maxWidth: Theme.columnWide)
        .background(
            ZStack {
                RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(theme.scD).offset(y: Theme.lipH)
                RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(theme.sc)
            }
        )
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
    }

    private var label: String {
        let base = "EINHEIT \(group.unitIndex + 1)"
        return group.sectionTitle.isEmpty ? base : "ABSCHNITT \(group.sectionIndex) · " + base
    }
}

/// Weicher Weg zwischen zwei Knoten: breites helles Band, gestrichelte Mittellinie; geschafft = eingefärbt.
struct PathSegment: View {
    let from: CGFloat
    let to: CGFloat
    let height: CGFloat
    let travelled: Bool
    let theme: WorldTheme

    var body: some View {
        Canvas { ctx, size in
            let cx = size.width / 2
            var p = Path()
            p.move(to: CGPoint(x: cx + from, y: 0))
            p.addCurve(to: CGPoint(x: cx + to, y: height),
                       control1: CGPoint(x: cx + from, y: height * 0.55),
                       control2: CGPoint(x: cx + to, y: height * 0.45))
            ctx.stroke(p, with: .color(theme.scD.opacity(0.10)), style: StrokeStyle(lineWidth: 34, lineCap: .round))
            ctx.stroke(p, with: .color(theme.path), style: StrokeStyle(lineWidth: 26, lineCap: .round))
            if travelled {
                ctx.stroke(p, with: .color(theme.sc.opacity(0.32)), style: StrokeStyle(lineWidth: 26, lineCap: .round))
            }
            ctx.stroke(p, with: .color(travelled ? theme.sc.opacity(0.75) : theme.scD.opacity(0.2)),
                       style: StrokeStyle(lineWidth: 3.5, lineCap: .round, dash: [2, 11]))
        }
    }
}

/// Wald am Wegrand: feste Auswahl je Knoten (gleich bei jedem Öffnen), leichtes Wiegen.
struct ForestDecor: View {
    let seed: String
    let side: CGFloat
    let width: CGFloat
    let theme: WorldTheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var items: [(name: String, x: CGFloat, y: CGFloat, size: CGFloat, phase: Double)] {
        var h: UInt64 = 1469598103934665603
        for b in seed.utf8 { h = (h ^ UInt64(b)) &* 1099511628211 }
        var rng = SeededRandom(seed: h)
        let names = ["fern", "flower", "mushroom", "stone", "leaf", "fern", "flower"]
        var out: [(name: String, x: CGFloat, y: CGFloat, size: CGFloat, phase: Double)] = []
        let n = rng.next() < 0.55 ? 2 : 1
        for _ in 0..<n {
            let name = names[Int(rng.next() * Double(names.count)) % names.count]
            let dist = CGFloat(rng.range(0.30, 0.44)) * width
            out.append((name: name, x: side * dist, y: CGFloat(rng.range(-30, 30)), size: CGFloat(rng.range(30, 50)), phase: rng.range(0, 6)))
        }
        return out
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 20.0, paused: reduceMotion)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            ZStack {
                ForEach(Array(items.enumerated()), id: \.offset) { _, it in
                    ArtIcon.il(it.name, it.size)
                        .rotationEffect(.degrees(reduceMotion ? 0 : 3 * sin(t * 1.1 + it.phase)), anchor: .bottom)
                        .opacity(0.92)
                        .offset(x: it.x, y: it.y)
                }
            }
        }
    }
}

/// Knoten-Gesicht v3: runder Spielstein mit Unterkante, Glanz und Bild.
@MainActor struct WorldNodeFace: View {
    let state: NodeState
    let test: Bool
    let kindIcon: String
    let theme: WorldTheme
    let size: CGFloat

    private var face: Color {
        switch state {
        case .lock: return Theme.swan
        case .done, .cur: return test ? Theme.gold : theme.sc
        }
    }
    private var lip: Color {
        switch state {
        case .lock: return Color(light: 0xC9CDC4, dark: 0x1D221C)
        case .done, .cur: return test ? Theme.goldD : theme.scD
        }
    }

    var body: some View {
        ZStack {
            Ellipse().fill(lip).frame(width: size, height: size * 0.92).offset(y: 8)
            Ellipse().fill(face).frame(width: size, height: size * 0.92)
            // flacher Glanzfleck oben links (keine Verläufe, keine weichen Schatten)
            Ellipse().fill(Color.white.opacity(state == .lock ? 0.35 : 0.28))
                .frame(width: size * 0.26, height: size * 0.14)
                .rotationEffect(.degrees(-28))
                .offset(x: -size * 0.2, y: -size * 0.24)
            glyph.offset(y: -1)
        }
        .frame(width: size, height: size + 8)
    }

    @ViewBuilder private var glyph: some View {
        switch state {
        case .lock: ArtIcon.il("lock", size * 0.42).saturation(0).opacity(0.75)
        case .done: ArtIcon.ic("check", size * 0.44, tint: .white)
        case .cur: ArtIcon.il(kindIcon, size * 0.48)
        }
    }
}

/// Fortschrittsring um den aktuellen Knoten.
@MainActor struct CurrentRing: View {
    let unit: CourseUnit
    let theme: WorldTheme
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let tot = max(1, store.nodeTotal(of: unit))
        let pr = Double(min(store.unitStat(unit).n, tot)) / Double(tot)
        ZStack {
            Ellipse().stroke(Theme.swan.opacity(0.8), lineWidth: 8)
            Ellipse().trim(from: 0, to: CGFloat(max(0.02, pr))).stroke(theme.sc, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
        .frame(width: 104, height: 98)
        .offset(y: 0)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Hüpfende Blase über dem aktuellen Knoten.
@MainActor struct StartBubble: View {
    let theme: WorldTheme
    let label: String
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 40.0, paused: reduceMotion)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            let bob = reduceMotion ? 0 : -5 * abs(sin(t * 2.6))
            VStack(spacing: 0) {
                Text(label.uppercased()).bvFont(15, .black, relativeTo: .subheadline).foregroundStyle(theme.sc)
                    .padding(.horizontal, 16).padding(.vertical, 9)
                    .background(
                        ZStack {
                            RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.swan).offset(y: 3)
                            RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.snow)
                        }
                    )
                Triangle().fill(Theme.snow).frame(width: 16, height: 9)
            }
            .offset(y: CGFloat(bob))
        }
        .allowsHitTesting(false)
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

/// Karte unter dem angetippten Knoten: Titel, Wörter, Start-Knopf, Bearbeiten.
@MainActor struct NodePopover: View {
    let step: PathStep
    let theme: WorldTheme
    var onStart: () -> Void
    var onEdit: () -> Void
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let chunks = store.chunks(of: step.unit)
        let cards: [Card] = step.test ? step.unit.cards : (step.k < chunks.count ? chunks[step.k] : [])
        let baseXP = step.test ? 20 : 10
        let xp = store.boostActive ? Int((Double(baseXP) * AppStore.boostFactor).rounded()) : baseXP
        let sub = (step.test ? "Test über die ganze Einheit" : "Lektion \(step.k + 1) von \(step.chunkCount)") + (step.done ? " · Wiederholung" : "")
        return VStack(alignment: .leading, spacing: 10) {
            Text(step.unit.title).bvDisplay(20, relativeTo: .title3).foregroundStyle(.white)
            Text(sub).bvFont(14, .heavy, relativeTo: .subheadline).foregroundStyle(.white.opacity(0.9))
            if store.boostActive {
                TimelineView(.periodic(from: Date(), by: 1)) { _ in
                    HStack(spacing: 6) {
                        ArtIcon.il("bolt", 20)
                        Text("Lichtstrahl ×1,5 · noch \(Fmt.time(seconds: store.boostSecondsLeft))")
                            .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Color(hex: 0x3F2A03)).monospacedDigit()
                    }
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(Capsule().fill(Theme.gold))
                }
            }
            FlowLayout(spacing: 6, lineSpacing: 6) {
                ForEach(Array(cards.prefix(4)), id: \.id) { c in
                    Text(c.a).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(.white)
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(Capsule().fill(Color.white.opacity(0.16)))
                }
                if cards.count > 4 {
                    Text("+\(cards.count - 4)").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(.white.opacity(0.85))
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(Capsule().fill(Color.white.opacity(0.16)))
                }
            }
            Button(action: onStart) {
                HStack(spacing: 6) {
                    Text(step.done ? "Wiederholen" : (step.test ? "Test starten" : "Anfangen"))
                    ArtIcon.il("bolt", 20)
                    Text("\(xp) XP")
                }
                .bvFont(17, .black).textCase(.uppercase).tracking(0.8)
                .foregroundStyle(store.boostActive ? Theme.purpleInk : theme.ink)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(
                    ZStack {
                        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white.opacity(0.55)).offset(y: 4)
                        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white)
                            .shineSweep(true, period: 2.4, opacity: 0.9)
                    }
                )
            }
            .buttonStyle(NodePressStyle())
            Button(action: onEdit) {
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
        .background(
            ZStack {
                RoundedRectangle(cornerRadius: 20, style: .continuous).fill(store.boostActive ? Theme.purpleD : theme.scD).offset(y: Theme.lipH)
                RoundedRectangle(cornerRadius: 20, style: .continuous).fill(store.boostActive ? Theme.purple : theme.sc)
            }
        )
        .overlay(alignment: .top) {
            RoundedRectangle(cornerRadius: 4, style: .continuous).fill(store.boostActive ? Theme.purple : theme.sc)
                .frame(width: 18, height: 18).rotationEffect(.degrees(45)).offset(y: -8)
        }
        .accessibilityElement(children: .contain)
    }
}
