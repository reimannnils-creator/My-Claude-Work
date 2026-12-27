import AppKit
import os

/// Malen und Schreiben auf dem Bildschirm, über allen Fenstern.
/// Klicks gehen einfach hindurch. Schrift steht auf Hellblau.
@MainActor
final class Canvas {
    enum Kind: String { case text, arrow, line, circle, box, path }
    struct Item { let kind: Kind; let points: [CGPoint]; let text: String }   // Punkte wie Quartz, von oben links

    private var panel: NSPanel?
    private(set) var items: [Item] = []
    private var shapes = 0
    private var next = 0.0      // wann die nächste Form dran ist, damit alles nacheinander entsteht
    /// Folgt dem Stift, damit der Ring mitmalt.
    var onPen: (CGPoint) -> Void = { _ in }
    var isEmpty: Bool { items.isEmpty && shapes == 0 }
    /// Steht gerade etwas auf dem Bildschirm? Auch der Tasten-Wächter fragt das, von seinem eigenen Thread.
    nonisolated static let visible = OSAllocatedUnfairLock(initialState: false)
    private var touched = 0.0
    /// Es kommt noch etwas dazu, oder eben erst.
    var isPainting: Bool { !isEmpty && max(touched, next) + 1.2 > CACurrentMediaTime() }
    /// Damit Claude seine eigene Zeichnung auf dem Bildschirmfoto sieht.
    var windowID: CGWindowID? { panel.map { CGWindowID($0.windowNumber) } }

    private func surface() -> CALayer {
        let frame = NSScreen.screens.first?.frame ?? .zero
        if let panel, panel.frame == frame { panel.orderFrontRegardless(); return panel.contentView!.layer! }
        panel?.orderOut(nil)
        let p = NSPanel(contentRect: frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        let v = NSView(frame: CGRect(origin: .zero, size: frame.size))
        v.wantsLayer = true
        p.contentView = v
        p.isOpaque = false; p.backgroundColor = .clear; p.hasShadow = false
        p.ignoresMouseEvents = true
        p.level = .statusBar
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        p.hidesOnDeactivate = false; p.isReleasedWhenClosed = false; p.animationBehavior = .none
        p.orderFrontRegardless()
        panel = p
        return v.layer!
    }

    func clear() {
        items = []; shapes = 0; next = 0; touched = 0
        Self.visible.withLock { $0 = false }
        panel?.orderOut(nil)
        panel = nil
    }

    func add(_ new: [Item]) {
        guard !new.isEmpty else { return }
        let layer = surface(), h = layer.bounds.height, scale = panel?.backingScaleFactor ?? 2
        var delay = 0.0
        note()
        for item in new {
            items.append(item)
            for l in Self.layers(item, height: h, scale: scale) {
                layer.addSublayer(l)
                Self.reveal(l, after: delay)
            }
            delay += 0.12
        }
    }

    private func note() { touched = CACurrentMediaTime(); Self.visible.withLock { $0 = true } }

    /// Malt Formen in der Reihenfolge, in der sie kommen: erst der Strich, dann die Farbe.
    func paint(_ new: [Shape]) {
        guard !new.isEmpty else { return }
        let layer = surface(), h = layer.bounds.height, scale = panel?.backingScaleFactor ?? 2, still = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        shapes += new.count
        note()
        for s in new {
            let now = CACurrentMediaTime(), begin = max(now, next)
            let (l, length) = Self.layer(s, height: h, scale: scale)
            layer.addSublayer(l)
            let time = still ? 0.1 : min(0.42, 0.1 + Double(length) / 6000)
            func grow(_ key: String, _ to: Any?, _ after: Double, _ d: Double, _ on: CALayer) {
                let a = CABasicAnimation(keyPath: key)
                a.fromValue = key == "fillColor" ? Self.clear(s.fill) : 0; a.toValue = to
                a.beginTime = begin + after; a.duration = d; a.fillMode = .backwards
                a.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
                on.add(a, forKey: key)
            }
            if let line = l as? CAShapeLayer {
                if s.stroke != nil { grow("strokeEnd", 1, 0, time, line) }
                if s.fill != nil { grow("fillColor", s.fill, s.stroke == nil ? 0 : time * 0.6, 0.16, line) }
            } else { grow("opacity", s.opacity, 0, 0.14, l) }
            next = begin + (s.stroke != nil ? time * 0.55 : 0.05)
            let box = s.path.isEmpty ? CGRect(origin: s.at, size: .zero) : s.path.boundingBox, pen = onPen
            DispatchQueue.main.asyncAfter(deadline: .now() + (begin - now)) { pen(CGPoint(x: box.midX, y: box.maxY)) }
        }
    }
    private static func clear(_ c: CGColor?) -> CGColor? { c?.copy(alpha: 0) }

    /// Punkte zählen von oben links, die Ebene von unten links.
    static func layer(_ s: Shape, height h: CGFloat, scale: CGFloat) -> (CALayer, CGFloat) {
        if !s.text.isEmpty { return (label(s.text, at: CGPoint(x: s.at.x, y: h - s.at.y), scale: scale, size: min(max(s.size, 13), 96)), 0) }
        var flip = CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: h)
        let l = CAShapeLayer()
        l.path = s.path.copy(using: &flip)
        l.fillColor = s.fill; l.strokeColor = s.stroke; l.lineWidth = s.width; l.opacity = s.opacity
        l.lineCap = .round; l.lineJoin = .round; l.contentsScale = scale
        let b = s.path.boundingBox
        return (l, b.width + b.height)
    }

    private static func reveal(_ l: CALayer, after delay: Double) {
        let still = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        let a = CABasicAnimation(keyPath: l is CAShapeLayer && !still ? "strokeEnd" : "opacity")
        a.fromValue = 0; a.toValue = 1
        a.duration = l is CAShapeLayer ? 0.32 : 0.14
        a.beginTime = CACurrentMediaTime() + delay
        a.fillMode = .backwards
        a.timingFunction = CAMediaTimingFunction(name: .easeOut)
        l.add(a, forKey: "reveal")
    }

    static func layers(_ item: Item, height h: CGFloat, scale: CGFloat) -> [CALayer] {
        let p = item.points.map { CGPoint(x: $0.x, y: h - $0.y) }
        guard let first = p.first else { return [] }
        if item.kind == .text { return [label(item.text, at: first, scale: scale)] }
        let path = CGMutablePath(), last = p.last!
        let box = CGRect(x: min(first.x, last.x), y: min(first.y, last.y), width: abs(first.x - last.x), height: abs(first.y - last.y))
        switch item.kind {
        case .circle: path.addEllipse(in: box)
        case .box: path.addRoundedRect(in: box, cornerWidth: min(6, box.width / 2), cornerHeight: min(6, box.height / 2))
        case .line, .arrow, .path:
            path.addLines(between: p)
            if item.kind == .arrow, p.count > 1 {
                let from = p[p.count - 2], a = atan2(last.y - from.y, last.x - from.x)
                for turn in [2.6, -2.6] {
                    path.move(to: last)
                    path.addLine(to: CGPoint(x: last.x + cos(a + turn) * 18, y: last.y + sin(a + turn) * 18))
                }
            }
        case .text: break
        }
        // Heller Rand unter der blauen Linie: So sieht man sie auf jedem Hintergrund.
        var out: [CALayer] = [(Paint.bubble, 9.0), (Paint.rgb(0x0A84E8), 5.0)].map { color, width in
            let s = CAShapeLayer()
            s.path = path; s.fillColor = nil; s.strokeColor = color; s.lineWidth = width
            s.lineCap = .round; s.lineJoin = .round; s.contentsScale = scale
            return s
        }
        if !item.text.isEmpty { out.append(label(item.text, at: CGPoint(x: box.midX, y: box.minY - 24), scale: scale)) }
        return out
    }

    private static func label(_ text: String, at p: CGPoint, scale: CGFloat, size points: CGFloat = 18) -> CALayer {
        let base = NSFont.systemFont(ofSize: points, weight: .semibold)
        let font = base.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: points) } ?? base
        let string = NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: NSColor(cgColor: Paint.ink)!])
        let size = string.boundingRect(with: CGSize(width: max(420, points * 16), height: 2000), options: [.usesLineFragmentOrigin, .usesFontLeading]).integral.size
        let back = CALayer()
        back.backgroundColor = Paint.rgb(0xA9DEFF)
        back.cornerRadius = 6
        back.frame = CGRect(x: p.x - size.width / 2 - 12, y: p.y - size.height / 2 - 7, width: size.width + 24, height: size.height + 14)
        back.shadowColor = Paint.rgb(0x06264A); back.shadowOpacity = 0.28; back.shadowRadius = 4; back.shadowOffset = .zero
        let t = CATextLayer()
        t.string = string; t.isWrapped = true; t.contentsScale = scale; t.alignmentMode = .center
        t.frame = CGRect(x: 12, y: 7, width: size.width, height: size.height)
        back.addSublayer(t)
        return back
    }

    var summary: String { items.map { $0.kind == .text ? "Text „\($0.text)“" : $0.kind.rawValue }.joined(separator: ", ") + (shapes > 0 ? (items.isEmpty ? "" : ", ") + "Bild aus \(shapes) Formen" : "") }
}
