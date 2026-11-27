import SwiftUI

// ============================================================================
// Zeichnet ein SVGDocument in einen SwiftUI-Canvas (GraphicsContext).
// Teile (class-Namen) lassen sich ausblenden, verschieben, drehen, skalieren und mit Zusatzzeichnungen ergänzen.
// ============================================================================

/// Ursprung einer Teil-Transformation.
enum SVGOrigin {
    /// Anteil der Elementbox (0...1), wie CSS „transform-box: fill-box“.
    case box(Double, Double)
    /// Punkt in Koordinaten des umgebenden Elements (viewBox-Einheiten), wie „transform-box: view-box“.
    case point(CGPoint)
}

/// Zustand eines benannten Teils (Animation, Ausblenden).
struct SVGPartState {
    var hidden = false
    var opacity: Double = 1
    /// Ersetzt die exportierte Deckkraft (z. B. Funkeln und Naht der Truhe, die im Export auf 0 stehen).
    var opacityOverride: Double? = nil
    var dx: Double = 0
    var dy: Double = 0
    var rotate: Double = 0         // Grad
    var scaleX: Double = 1
    var scaleY: Double = 1
    var skewX: Double = 0          // Grad
    var origin: SVGOrigin = .box(0.5, 0.5)

    init(dx: Double = 0, dy: Double = 0, rotate: Double = 0, scaleX: Double = 1, scaleY: Double = 1, skewX: Double = 0,
         origin: SVGOrigin = .box(0.5, 0.5), opacity: Double = 1, hidden: Bool = false, opacityOverride: Double? = nil) {
        self.opacityOverride = opacityOverride
        self.dx = dx; self.dy = dy; self.rotate = rotate; self.scaleX = scaleX; self.scaleY = scaleY
        self.skewX = skewX; self.origin = origin; self.opacity = opacity; self.hidden = hidden
    }

    static let hiddenPart = SVGPartState(hidden: true)

    /// Matrix um den Ursprung (CSS-Reihenfolge: erst skalieren, neigen, drehen, dann verschieben).
    func matrix(bounds: CGRect) -> CGAffineTransform {
        var ox: CGFloat = 0
        var oy: CGFloat = 0
        switch origin {
        case .box(let fx, let fy):
            if !bounds.isNull {
                ox = bounds.minX + bounds.width * CGFloat(fx)
                oy = bounds.minY + bounds.height * CGFloat(fy)
            }
        case .point(let p):
            ox = p.x
            oy = p.y
        }
        var m = CGAffineTransform(translationX: -ox, y: -oy)
        if scaleX != 1 || scaleY != 1 { m = m.concatenating(CGAffineTransform(scaleX: CGFloat(scaleX), y: CGFloat(scaleY))) }
        if skewX != 0 { m = m.concatenating(CGAffineTransform(a: 1, b: 0, c: CGFloat(tan(skewX * Double.pi / 180)), d: 1, tx: 0, ty: 0)) }
        if rotate != 0 { m = m.concatenating(CGAffineTransform(rotationAngle: CGFloat(rotate * Double.pi / 180))) }
        m = m.concatenating(CGAffineTransform(translationX: ox + CGFloat(dx), y: oy + CGFloat(dy)))
        return m
    }
}

typealias SVGOverlay = (inout GraphicsContext) -> Void

struct SVGRenderOptions {
    var tint: Color = .primary
    var parts: [String: SVGPartState] = [:]
    /// Wenn gesetzt, werden nur Elemente mit diesen Klassen (samt Kindern) gezeichnet.
    var only: Set<String>? = nil
    /// Wird direkt NACH dem Zeichnen eines Elements mit dieser Klasse ausgeführt (im Koordinatensystem des Elternteils).
    var overlays: [String: SVGOverlay] = [:]
    init() {}
}

enum SVGRenderer {
    /// Zeichnet das Dokument so, dass die viewBox in `rect` passt (Seitenverhältnis bleibt erhalten, zentriert).
    static func draw(_ doc: SVGDocument, in context: inout GraphicsContext, rect: CGRect, options: SVGRenderOptions) {
        let vb = doc.viewBox
        guard vb.width > 0, vb.height > 0, rect.width > 0, rect.height > 0 else { return }
        let scale = min(rect.width / vb.width, rect.height / vb.height)
        let w = vb.width * scale
        let h = vb.height * scale
        var g = context
        g.translateBy(x: rect.minX + (rect.width - w) / 2, y: rect.minY + (rect.height - h) / 2)
        g.scaleBy(x: scale, y: scale)
        g.translateBy(x: -vb.minX, y: -vb.minY)
        for c in doc.root.children {
            drawElement(c, in: &g, doc: doc, options: options, forced: options.only == nil)
        }
    }

    // MARK: Elemente

    private static func partState(for el: SVGElement, _ o: SVGRenderOptions) -> SVGPartState? {
        if o.parts.isEmpty || el.classes.isEmpty { return nil }
        for c in el.classes {
            if let s = o.parts[c] { return s }
        }
        return nil
    }

    private static func matches(_ el: SVGElement, _ only: Set<String>?) -> Bool {
        guard let only = only else { return true }
        for c in el.classes where only.contains(c) { return true }
        return false
    }

    private static func drawElement(_ el: SVGElement, in ctx: inout GraphicsContext, doc: SVGDocument, options o: SVGRenderOptions, forced: Bool) {
        let state = partState(for: el, o)
        if state?.hidden == true { return }
        let isForced = forced || matches(el, o.only)

        var g = ctx
        // 1) Teil-Animation (vor der eigenen Transformation, wie CSS-Animation auf dem Element)
        if let s = state {
            if case .point = s.origin {
                g.concatenate(s.matrix(bounds: .null))
                g.concatenate(el.transform)
            } else {
                g.concatenate(el.transform)
                g.concatenate(s.matrix(bounds: el.bounds()))
            }
        } else {
            g.concatenate(el.transform)
            // 2) Zustand beim Export (z. B. Augen größer im Blitz-Zustand), nur ohne eigenes transform-Attribut
            if !el.hasTransformAttr, let css = el.cssTransform {
                var origin = el.cssOrigin
                let b = el.bounds()
                if !viewBoxOriginClasses.isDisjoint(with: el.classes) {
                    // Ursprung ist absolut (view-box)
                } else if !b.isNull {
                    origin = CGPoint(x: b.minX + origin.x, y: b.minY + origin.y)
                }
                let m = CGAffineTransform(translationX: -origin.x, y: -origin.y)
                    .concatenating(css)
                    .concatenating(CGAffineTransform(translationX: origin.x, y: origin.y))
                g.concatenate(m)
            }
        }

        // Klammer (clip-path) im Koordinatensystem des Elements
        if let cid = el.clipID, let clip = doc.clips[cid] {
            g.clip(to: clip)
        }

        var layerOpacity = el.opacity
        if let s = state {
            if let ov = s.opacityOverride { layerOpacity = ov } else { layerOpacity *= s.opacity }
        }

        if let path = el.path {
            if isForced {
                drawShape(el, path: path, in: &g, doc: doc, tint: o.tint, opacity: layerOpacity)
            }
        } else {
            if layerOpacity < 0.999 && isForced {
                var layered = g
                layered.opacity = g.opacity * layerOpacity
                layered.drawLayer { inner in
                    for c in el.children {
                        drawElement(c, in: &inner, doc: doc, options: o, forced: isForced)
                    }
                }
            } else {
                for c in el.children {
                    drawElement(c, in: &g, doc: doc, options: o, forced: isForced)
                }
            }
        }
        // Zusatzzeichnung im Koordinatensystem des Elternteils
        if !o.overlays.isEmpty {
            for c in el.classes {
                if let ov = o.overlays[c] {
                    var og = ctx
                    ov(&og)
                }
            }
        }
    }

    /// Klassen, deren data-origin absolut (viewBox) gemeint ist.
    private static let viewBoxOriginClasses: Set<String> = ["fz-crest", "fz-tail", "fz-wl", "fz-wr", "fz-wing"]

    // MARK: Formen

    private static func drawShape(_ el: SVGElement, path: Path, in g: inout GraphicsContext, doc: SVGDocument, tint: Color, opacity: Double) {
        let st = el.style
        let bounds = path.boundingRect
        let fill = shading(st.fill, opacity: st.fillOpacity, bounds: bounds, doc: doc, tint: tint)
        var stroke: GraphicsContext.Shading? = nil
        if st.strokeWidth > 0 {
            stroke = shading(st.stroke, opacity: st.strokeOpacity, bounds: bounds, doc: doc, tint: tint)
        }
        if fill == nil && stroke == nil { return }

        let strokeStyle = StrokeStyle(lineWidth: CGFloat(st.strokeWidth), lineCap: st.cap, lineJoin: st.join,
                                      miterLimit: CGFloat(st.miter), dash: st.dash.map { CGFloat($0) })
        let fillStyle = FillStyle(eoFill: st.evenOdd, antialiased: true)

        if opacity < 0.999 {
            if fill != nil && stroke != nil {
                var layered = g
                layered.opacity = g.opacity * opacity
                layered.drawLayer { inner in
                    if let f = fill { inner.fill(path, with: f, style: fillStyle) }
                    if let s = stroke { inner.stroke(path, with: s, style: strokeStyle) }
                }
            } else {
                var one = g
                one.opacity = g.opacity * opacity
                if let f = fill { one.fill(path, with: f, style: fillStyle) }
                if let s = stroke { one.stroke(path, with: s, style: strokeStyle) }
            }
        } else {
            if let f = fill { g.fill(path, with: f, style: fillStyle) }
            if let s = stroke { g.stroke(path, with: s, style: strokeStyle) }
        }
    }

    private static func shading(_ paint: SVGPaint, opacity: Double, bounds: CGRect, doc: SVGDocument, tint: Color) -> GraphicsContext.Shading? {
        switch paint {
        case .off:
            return nil
        case .currentColor:
            return GraphicsContext.Shading.color(tint.opacity(opacity))
        case .color(let c):
            if c.a * opacity <= 0.001 { return nil }
            return GraphicsContext.Shading.color(c.color(opacity))
        case .gradient(let id):
            guard let gr = doc.gradients[id], !gr.stops.isEmpty else { return nil }
            if gr.stops.count == 1 { return GraphicsContext.Shading.color(gr.stops[0].color.color(opacity)) }
            let stops = gr.stops.map { Gradient.Stop(color: $0.color.color(opacity), location: CGFloat($0.offset)) }
            let gradient = Gradient(stops: stops)
            let bw = max(bounds.width, 0.0001)
            let bh = max(bounds.height, 0.0001)
            func pt(_ x: Double, _ y: Double) -> CGPoint {
                var p: CGPoint
                if gr.userSpace {
                    p = CGPoint(x: x, y: y)
                } else {
                    p = CGPoint(x: bounds.minX + CGFloat(x) * bw, y: bounds.minY + CGFloat(y) * bh)
                }
                if gr.transform != .identity {
                    // gradientTransform wirkt im Gradientenraum
                    p = p.applying(gr.transform)
                }
                return p
            }
            if gr.isRadial {
                let center = pt(gr.cx, gr.cy)
                let rr = gr.userSpace ? CGFloat(gr.r) : CGFloat(gr.r) * (bw + bh) / 2
                return GraphicsContext.Shading.radialGradient(gradient, center: center, startRadius: 0, endRadius: max(rr, 0.01))
            }
            return GraphicsContext.Shading.linearGradient(gradient, startPoint: pt(gr.x1, gr.y1), endPoint: pt(gr.x2, gr.y2))
        }
    }
}
