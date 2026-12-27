import AppKit
import os

/// Der Ring aus vier Armen mit dem Zeiger in der Mitte. Dreht langsam beim Zuhören, schnell
/// beim Arbeiten, wird weiter, je lauter du sprichst, und blitzt bei jedem Klick weiß auf.
final class RingView: NSView {
    static let side: CGFloat = 164
    var onClick: () -> Void = {}
    var onDrag: (CGSize) -> Void = { _ in }
    var onDragEnd: () -> Void = {}

    private let spin = CALayer(), arms = CALayer(), glyph = CALayer(), glow = CALayer()
    private let light = CAShapeLayer()
    private static let blue = Paint.arms(paused: false, side: side), gray = Paint.arms(paused: true, side: side)
    private static let halo = Paint.glow(side: 104)
    private static let pointer = Paint.glyph(paused: false, side: 48), play = Paint.glyph(paused: true, side: 48)

    var phase: Phase = .listening { didSet { if phase != oldValue { restyle() } } }
    /// Unterwegs mit der Maus.
    var travelling = false { didSet { if travelling != oldValue { restyle() } } }
    /// Ließ sich der Systemzeiger nicht ausblenden, ist unterwegs er die Mitte.
    var ownPointer = true { didSet { if ownPointer != oldValue { restyle() } } }
    var level: CGFloat = 0
    private var angle: CGFloat = 0, speed: CGFloat = 0, size: CGFloat = 0.4
    private var flashed: CGFloat = 9            // Sekunden seit dem letzten Klick
    static let flashTime: CGFloat = 0.52
    private var dragStart: NSPoint?, dragged = false

    override init(frame: NSRect) {
        super.init(frame: NSRect(x: 0, y: 0, width: Self.side, height: Self.side))
        wantsLayer = true
        let mid = CGPoint(x: Self.side / 2, y: Self.side / 2)
        spin.position = mid
        layer?.addSublayer(spin)
        arms.bounds = CGRect(x: 0, y: 0, width: Self.side, height: Self.side)
        arms.minificationFilter = .trilinear
        spin.addSublayer(arms)
        light.fillColor = Paint.rgb(0xFFFFFF)
        light.contentsScale = 3
        spin.addSublayer(light)
        // Weißer Schein hinter dem Zeiger, damit er auf jedem Grund auffällt.
        glow.bounds = CGRect(x: 0, y: 0, width: 104, height: 104)
        glow.position = mid
        glow.contents = Self.halo
        layer?.addSublayer(glow)
        glyph.bounds = CGRect(x: 0, y: 0, width: 48, height: 48)
        glyph.position = mid
        glyph.minificationFilter = .trilinear
        layer?.addSublayer(glyph)
        restyle()
    }
    required init?(coder: NSCoder) { fatalError() }

    private func restyle() {
        CATransaction.begin(); CATransaction.setAnimationDuration(0.18)
        arms.contents = phase == .paused ? Self.gray : Self.blue
        glyph.contents = phase == .paused ? Self.play : Self.pointer
        glyph.opacity = travelling && !ownPointer ? 0 : 1
        CATransaction.commit()
    }

    /// Ein Klick: weißes Licht läuft von innen nach außen durch alle Arme.
    func flash() { flashed = 0 }

    /// Ein Bild weiter. `dt` in Sekunden.
    func advance(_ dt: CGFloat, calm: Bool) {
        let (goalSpeed, goalSize): (CGFloat, CGFloat) = switch phase {
        case .closed: (0, 0.3)
        case .listening: (0.9, 1 + level * 0.2)
        case .thinking: (3.1, 0.97 + level * 0.14) // hört auch beim Arbeiten zu, und man sieht es
        case .acting: (4.4, 1 + level * 0.14)
        case .paused: (0, 0.94)
        }
        func ease(_ v: inout CGFloat, _ to: CGFloat, _ k: CGFloat) { v += (to - v) * (1 - exp(-dt * k)) }
        ease(&speed, calm ? min(goalSpeed, 0.42) : goalSpeed, 7)
        ease(&size, goalSize, 13)
        angle = (angle - speed * dt).truncatingRemainder(dividingBy: .pi * 2)
        flashed = min(flashed + dt, 9)
        place(calm: calm)
    }

    func jump(angle: CGFloat, size: CGFloat, flashed: CGFloat = 9) { self.angle = angle; self.size = size; self.flashed = flashed; place(calm: false) }

    private func place(calm: Bool) {
        CATransaction.begin(); CATransaction.setDisableActions(true)
        spin.setAffineTransform(CGAffineTransform(scaleX: size, y: size).rotated(by: angle))
        light.path = calm ? nil : Self.beam(flashed / Self.flashTime)
        let press = min(1, flashed / 0.24), back = 1 - pow(1 - press, 3)
        glyph.setAffineTransform(CGAffineTransform(scaleX: 0.78 + 0.22 * back, y: 0.78 + 0.22 * back))
        CATransaction.commit()
    }

    /// Das Licht zum Zeitpunkt `t` (0 bis 1): zwei Drittel eines Arms lang, vorn und hinten gerade.
    static func beam(_ t: CGFloat) -> CGPath? {
        guard t < 1 else { return nil }
        let head = -0.02 + 1.86 * glide(t), p = CGMutablePath()
        for a in Arm.all { a.add(to: p, from: head - 0.66, to: head) }
        return p
    }
    /// Sanft an, sanft aus: Bézier (0,3 | 0,1 | 0,6 | 1).
    private static func glide(_ t: CGFloat) -> CGFloat {
        func curve(_ s: CGFloat, _ a: CGFloat, _ b: CGFloat) -> CGFloat { 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s }
        var lo: CGFloat = 0, hi: CGFloat = 1
        for _ in 0..<14 { let m = (lo + hi) / 2; if curve(m, 0.3, 0.6) < t { lo = m } else { hi = m } }
        return curve((lo + hi) / 2, 0.1, 1)
    }

    // MARK: Klicken und Verschieben

    override func hitTest(_ point: NSPoint) -> NSView? {
        let p = convert(point, from: superview)
        return hypot(p.x - Self.side / 2, p.y - Self.side / 2) < 54 ? self : nil
    }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with e: NSEvent) { dragStart = NSEvent.mouseLocation; dragged = false }
    override func mouseDragged(with e: NSEvent) {
        guard let s = dragStart else { return }
        let n = NSEvent.mouseLocation
        if !dragged, hypot(n.x - s.x, n.y - s.y) < 4 { return }
        dragged = true
        onDrag(CGSize(width: n.x - s.x, height: n.y - s.y))
        dragStart = n
    }
    override func mouseUp(with e: NSEvent) { if dragged { onDragEnd() } else { onClick() }; dragStart = nil }

    override func isAccessibilityElement() -> Bool { true }
    override func accessibilityRole() -> NSAccessibility.Role? { .button }
    override func accessibilityLabel() -> String? { phase == .paused ? "Dive, angehalten. Klicken zum Weitermachen" : "Dive" }
    override func accessibilityPerformPress() -> Bool { onClick(); return true }
}

/// Kleine Karte oben rechts. Nur für Antworten, Rückfragen und Störungen, nie beim Zeiger.
final class BubbleView: NSView {
    private let label = NSTextField(wrappingLabelWithString: "")
    static let maxWidth: CGFloat = 360

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layer?.backgroundColor = Paint.bubble
        layer?.cornerRadius = 14
        layer?.cornerCurve = .continuous
        let base = NSFont.systemFont(ofSize: 13, weight: .medium)
        label.font = base.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: 13) } ?? base
        label.alignment = .center
        label.maximumNumberOfLines = 3
        label.lineBreakMode = .byTruncatingTail
        label.cell?.truncatesLastVisibleLine = true
        label.isSelectable = false
        addSubview(label)
    }
    required init?(coder: NSCoder) { fatalError() }

    func fit(_ text: String) -> CGSize {
        label.stringValue = text
        label.textColor = NSColor(cgColor: Paint.ink)
        let inner = label.sizeThatFits(NSSize(width: Self.maxWidth - 28, height: 56))
        let w = min(Self.maxWidth, ceil(inner.width) + 28), h = min(68, ceil(inner.height) + 14)
        label.frame = NSRect(x: 14, y: 7, width: w - 28, height: h - 14)
        return CGSize(width: w, height: h)
    }
}

@MainActor
final class Ring: NSObject {
    var onClick: () -> Void = {} { didSet { view.onClick = onClick } }

    private let view = RingView(frame: .zero)
    private let bubble = BubbleView(frame: .zero)
    private let ringPanel: NSPanel, textPanel: NSPanel
    private var link: CADisplayLink?
    private var last: CFTimeInterval = 0
    private var center = CGPoint.zero
    private let follow = OSAllocatedUnfairLock<CGPoint?>(initialState: nil)
    private let loudness = OSAllocatedUnfairLock<Float>(initialState: 0)
    private let clicked = OSAllocatedUnfairLock(initialState: false)
    private var home = CGPoint.zero
    /// Wo die Spitze des wartenden Zeigers gerade zu sehen ist (Quartz).
    private let seat = OSAllocatedUnfairLock(initialState: CGPoint.zero)
    private var rest: CFTimeInterval = 0
    private var trip: (from: CGPoint, begun: CFTimeInterval, time: Double)? // der Weg zurück an seinen Platz
    private var reset: Task<Void, Never>?
    private var phase: Phase = .closed

    override init() {
        func panel(_ v: NSView) -> NSPanel {
            let p = NSPanel(contentRect: v.frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
            p.contentView = v
            p.isOpaque = false
            p.backgroundColor = .clear
            p.hasShadow = false
            p.level = .screenSaver
            p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
            p.hidesOnDeactivate = false
            p.isReleasedWhenClosed = false
            p.animationBehavior = .none
            return p
        }
        ringPanel = panel(view)
        textPanel = panel(bubble)
        textPanel.hasShadow = true
        textPanel.ignoresMouseEvents = true
        super.init()
        view.onDrag = { [weak self] d in
            guard let self else { return }
            home.x += d.width; home.y += d.height
            center = home; trip = nil
            place()
        }
        view.onDragEnd = { [weak self] in self.map { Prefs.home = $0.home } }
    }

    private func defaultHome() -> CGPoint {
        let v = NSScreen.main?.visibleFrame ?? .zero
        if let p = Prefs.home, NSScreen.screens.contains(where: { $0.frame.insetBy(dx: 30, dy: 30).contains(p) }) { return p }
        return CGPoint(x: v.midX, y: v.maxY - 62)
    }

    func show() {
        home = defaultHome()
        center = home
        follow.withLock { $0 = nil }
        view.jump(angle: 0, size: 0.3)
        view.travelling = false
        place()
        ringPanel.orderFrontRegardless()
        last = 0
        link?.invalidate()
        link = view.displayLink(target: self, selector: #selector(tick(_:)))
        link?.add(to: .main, forMode: .common)
    }

    func hide() {
        SystemPointer.show()
        reset?.cancel()
        link?.invalidate(); link = nil
        ringPanel.orderOut(nil)
        textPanel.orderOut(nil)
    }

    func set(_ p: Phase) {
        phase = p
        view.phase = p
        let working = p == .thinking || p == .acting
        if !working { SystemPointer.show(); follow.withLock { $0 = nil }; view.travelling = false }
        // Bis er wieder an seinem Platz ist, gehen deine Klicks durch ihn hindurch.
        ringPanel.ignoresMouseEvents = working || hypot(home.x - center.x, home.y - center.y) > 0.5
        // Gerade fertig: kurz bleiben, vielleicht geht es gleich weiter. Angehalten: sofort zurück.
        rest = p == .listening ? CACurrentMediaTime() + 0.7 : 0
    }

    nonisolated func level(_ v: Float) { loudness.withLock { $0 = v } }
    /// Neue Zeigerposition (Quartz). Der Ring fliegt mit.
    nonisolated func move(_ p: CGPoint) { follow.withLock { $0 = p } }
    /// Bei jedem Klick, den Dive macht.
    nonisolated func flash() { clicked.withLock { $0 = true } }

    /// Wo du Dives Zeiger siehst, solange er noch nicht unterwegs ist. Von dort fährt er los.
    nonisolated func start() -> CGPoint? { follow.withLock { $0 } != nil ? nil : seat.withLock { $0 } }

    #if PRUEFEN
    /// Wo der Zeiger im letzten Bild stand.
    nonisolated func shown() -> CGPoint { seat.withLock { $0 } }
    #endif

    /// Eine Antwort, Rückfrage oder Störung. Steht kurz oben rechts und verschwindet von selbst.
    func tell(_ text: String) {
        reset?.cancel()
        guard phase != .closed, !text.isEmpty else { textPanel.orderOut(nil); return }
        let size = bubble.fit(text), v = NSScreen.main?.visibleFrame ?? .zero
        textPanel.setContentSize(size)
        bubble.frame = CGRect(origin: .zero, size: size)
        textPanel.setFrameOrigin(NSPoint(x: v.maxX - size.width - 14, y: v.maxY - size.height - 14))
        textPanel.orderFrontRegardless()
        textPanel.invalidateShadow()
        let seconds = 3 + Double(text.count) * 0.06
        reset = Task { [weak self] in
            try? await Task.sleep(for: .seconds(seconds))
            if !Task.isCancelled { self?.textPanel.orderOut(nil) }
        }
    }

    private func place() {
        ringPanel.setFrameOrigin(NSPoint(x: center.x - RingView.side / 2, y: center.y - RingView.side / 2))
        let c = center
        seat.withLock { $0 = flip(CGPoint(x: c.x + Paint.tip.x, y: c.y + Paint.tip.y)) }
    }

    private(set) var frames = 0

    @objc private func tick(_ l: CADisplayLink) {
        frames += 1
        let dt = last == 0 ? 1 / 60 : min(l.timestamp - last, 0.05)
        last = l.timestamp
        let loud = CGFloat(loudness.withLock { $0 })
        view.level += (loud - view.level) * (1 - exp(-dt * (loud > view.level ? 24 : 7)))
        if let p = follow.withLock({ $0 }), phase == .thinking || phase == .acting {
            // Die Spitze des Zeigers zeigt genau auf die Stelle, der Ring liegt mittig darum.
            var goal = flip(p); goal.x -= Paint.tip.x; goal.y -= Paint.tip.y
            trip = nil
            if !view.travelling { view.ownPointer = SystemPointer.hide(); view.travelling = true }
            if hypot(goal.x - center.x, goal.y - center.y) > 0.3 {
                center.x += (goal.x - center.x) * (1 - exp(-dt * 90))
                center.y += (goal.y - center.y) * (1 - exp(-dt * 90))
                place()
            }
        } else {
            follow.withLock { $0 = nil }
            let far = hypot(home.x - center.x, home.y - center.y)
            if trip == nil, far > 0.5, phase != .thinking, phase != .acting, CACurrentMediaTime() > rest { let part: Double = min(Double(far), 1800) / 1800; trip = (center, last, 0.16 + 0.34 * part.squareRoot()) }
            if let t = trip { // ruhig zurück an seinen Platz
                let u = min(1, (last - t.begun) / t.time), e = u * u * u * (u * (u * 6 - 15) + 10)
                center = CGPoint(x: t.from.x + (home.x - t.from.x) * e, y: t.from.y + (home.y - t.from.y) * e)
                if u >= 1 { trip = nil; ringPanel.ignoresMouseEvents = phase == .thinking || phase == .acting }
                place()
            }
        }
        if clicked.withLock({ c in defer { c = false }; return c }) { view.flash() }
        view.advance(dt, calm: NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
    }
}
