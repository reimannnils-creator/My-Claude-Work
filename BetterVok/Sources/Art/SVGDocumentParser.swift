import SwiftUI
import Foundation

// ============================================================================
// SVG-Dokument bauen: XML einlesen (XMLParser), Elemente/Verläufe/Klassen in das Dokumentmodell überführen,
// Bibliothek mit Cache (Resources/Art/*.svg). Teil 2 von 2, Teil 1: SVGParser.swift (Modell, Zahlen, Farben, Transform, Pfade).
// ============================================================================

// MARK: - XML einlesen

final class SVGXMLNode {
    var tag: String
    var attrs: [String: String]
    var children: [SVGXMLNode] = []
    init(tag: String, attrs: [String: String]) {
        self.tag = tag
        self.attrs = attrs
    }
}

final class SVGXMLBuilder: NSObject, XMLParserDelegate {
    var root: SVGXMLNode? = nil
    private var stack: [SVGXMLNode] = []

    func parser(_ parser: XMLParser, didStartElement elementName: String, namespaceURI: String?, qualifiedName qName: String?, attributes attributeDict: [String: String] = [:]) {
        let node = SVGXMLNode(tag: elementName, attrs: attributeDict)
        if let top = stack.last { top.children.append(node) } else if root == nil { root = node }
        stack.append(node)
    }

    func parser(_ parser: XMLParser, didEndElement elementName: String, namespaceURI: String?, qualifiedName qName: String?) {
        if !stack.isEmpty { stack.removeLast() }
    }
}

// MARK: - Dokument bauen

enum SVGDocumentParser {
    static func parse(data: Data) -> SVGDocument? {
        let builder = SVGXMLBuilder()
        let xml = XMLParser(data: data)
        xml.delegate = builder
        _ = xml.parse()
        guard let rootNode = builder.root, rootNode.tag == "svg" else { return nil }
        let doc = SVGDocument()

        // viewBox
        if let vb = rootNode.attrs["viewBox"] {
            var sc = SVGScanner(vb)
            var v: [Double] = []
            while let n = sc.readNumber() { v.append(n) }
            if v.count == 4, v[2] > 0, v[3] > 0 {
                doc.viewBox = CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
            }
        } else if let w = rootNode.attrs["width"].flatMap({ SVGNum.length($0) }), let h = rootNode.attrs["height"].flatMap({ SVGNum.length($0) }), w > 0, h > 0 {
            doc.viewBox = CGRect(x: 0, y: 0, width: w, height: h)
        }

        collectDefs(rootNode, into: doc)

        var baseStyle = SVGStyle()
        baseStyle.apply(rootNode.attrs)
        let rootEl = SVGElement()
        rootEl.tag = "svg"
        for c in rootNode.children {
            if let e = build(c, inherited: baseStyle, doc: doc) { rootEl.children.append(e) }
        }
        doc.root = rootEl
        return doc
    }

    // Gradients und Clips einsammeln (egal, wo sie stehen)
    private static func collectDefs(_ node: SVGXMLNode, into doc: SVGDocument) {
        for c in node.children {
            switch c.tag {
            case "linearGradient", "radialGradient":
                if let g = gradient(c), !g.id.isEmpty { doc.gradients[g.id] = g }
            case "clipPath":
                if let id = c.attrs["id"] {
                    var p = Path()
                    for sub in c.children {
                        if let e = build(sub, inherited: SVGStyle(), doc: doc, allowInDefs: true), let sp = e.path {
                            p.addPath(sp, transform: e.transform)
                        }
                    }
                    doc.clips[id] = p
                }
            default:
                break
            }
            collectDefs(c, into: doc)
        }
    }

    private static func gradient(_ n: SVGXMLNode) -> SVGGradient? {
        let g = SVGGradient()
        g.id = n.attrs["id"] ?? ""
        g.isRadial = (n.tag == "radialGradient")
        g.userSpace = (n.attrs["gradientUnits"] == "userSpaceOnUse")
        func val(_ key: String, _ def: Double) -> Double {
            if let s = n.attrs[key], let v = SVGNum.length(s) { return v }
            return def
        }
        if g.isRadial {
            g.cx = val("cx", 0.5); g.cy = val("cy", 0.5); g.r = val("r", 0.5)
        } else {
            g.x1 = val("x1", 0); g.y1 = val("y1", 0); g.x2 = val("x2", 1); g.y2 = val("y2", 0)
        }
        if let t = n.attrs["gradientTransform"] { g.transform = SVGTransformParser.parse(t) }
        for st in n.children where st.tag == "stop" {
            var a = st.attrs
            if let style = a["style"] {
                for decl in style.split(separator: ";") {
                    let kv = decl.split(separator: ":", maxSplits: 1)
                    if kv.count == 2 { a[kv[0].trimmingCharacters(in: .whitespaces)] = kv[1].trimmingCharacters(in: .whitespaces) }
                }
            }
            let off = a["offset"].flatMap { SVGNum.length($0) } ?? 0
            var col = a["stop-color"].flatMap { SVGColorParser.parseColor($0) } ?? SVGColor.black
            if let so = a["stop-opacity"].flatMap({ SVGNum.length($0) }) { col.a *= so }
            g.stops.append(SVGStop(offset: max(0, min(1, off)), color: col))
        }
        // Offsets müssen aufsteigend sein
        var last = 0.0
        for k in 0..<g.stops.count {
            if g.stops[k].offset < last { g.stops[k].offset = last }
            last = g.stops[k].offset
        }
        return g
    }

    private static func build(_ n: SVGXMLNode, inherited: SVGStyle, doc: SVGDocument, allowInDefs: Bool = false) -> SVGElement? {
        let skip: Set<String> = ["defs", "clipPath", "linearGradient", "radialGradient", "stop", "title", "desc", "style", "metadata", "mask", "filter", "symbol", "text", "image", "use"]
        if skip.contains(n.tag) && !allowInDefs { return nil }
        let a = n.attrs
        let el = SVGElement()
        el.tag = n.tag
        if let c = a["class"] {
            el.classes = c.split(whereSeparator: { $0 == " " || $0 == "\n" || $0 == "\t" }).map { String($0) }
            for k in el.classes { doc.classNames.insert(k) }
        }
        var st = inherited
        st.apply(a)
        el.style = st
        if let o = a["opacity"], let v = SVGNum.length(o) { el.opacity = max(0, min(1, v)) }
        if let t = a["transform"] {
            el.transform = SVGTransformParser.parse(t)
            el.hasTransformAttr = true
        }
        if let c = a["clip-path"], case .gradient(let id)? = SVGColorParser.parse(c) { el.clipID = id }
        if let ct = a["data-css-transform"], ct != "none" {
            let m = SVGTransformParser.parse(ct)
            if m != .identity { el.cssTransform = m }
            if let o = a["data-origin"] {
                // Werte stehen mit Einheit da ("53.4px 186.15px"); der Zahlenleser würde nach "px" abbrechen.
                let parts = o.split(whereSeparator: { $0 == " " || $0 == "," || $0 == "\t" || $0 == "\n" }).map { String($0) }
                let ox = parts.count > 0 ? (SVGNum.length(parts[0]) ?? 0) : 0
                let oy = parts.count > 1 ? (SVGNum.length(parts[1]) ?? 0) : 0
                el.cssOrigin = CGPoint(x: ox, y: oy)
            }
        }

        switch n.tag {
        case "g", "svg", "a":
            for c in n.children {
                if let e = build(c, inherited: st, doc: doc) { el.children.append(e) }
            }
        case "path":
            guard let d = a["d"] else { return nil }
            el.path = SVGPathParser.parse(d)
        case "circle":
            let cx = a["cx"].flatMap { SVGNum.length($0) } ?? 0
            let cy = a["cy"].flatMap { SVGNum.length($0) } ?? 0
            let r = a["r"].flatMap { SVGNum.length($0) } ?? 0
            guard r > 0 else { return nil }
            el.path = Path(ellipseIn: CGRect(x: cx - r, y: cy - r, width: 2 * r, height: 2 * r))
        case "ellipse":
            let cx = a["cx"].flatMap { SVGNum.length($0) } ?? 0
            let cy = a["cy"].flatMap { SVGNum.length($0) } ?? 0
            let rx = a["rx"].flatMap { SVGNum.length($0) } ?? 0
            let ry = a["ry"].flatMap { SVGNum.length($0) } ?? 0
            guard rx > 0, ry > 0 else { return nil }
            el.path = Path(ellipseIn: CGRect(x: cx - rx, y: cy - ry, width: 2 * rx, height: 2 * ry))
        case "rect":
            let x = a["x"].flatMap { SVGNum.length($0) } ?? 0
            let y = a["y"].flatMap { SVGNum.length($0) } ?? 0
            let w = a["width"].flatMap { SVGNum.length($0) } ?? 0
            let h = a["height"].flatMap { SVGNum.length($0) } ?? 0
            guard w > 0, h > 0 else { return nil }
            var rx = a["rx"].flatMap { SVGNum.length($0) }
            var ry = a["ry"].flatMap { SVGNum.length($0) }
            if rx == nil { rx = ry }
            if ry == nil { ry = rx }
            let r = CGRect(x: x, y: y, width: w, height: h)
            if let rxv = rx, let ryv = ry, rxv > 0, ryv > 0 {
                el.path = Path(roundedRect: r, cornerSize: CGSize(width: min(rxv, w / 2), height: min(ryv, h / 2)))
            } else {
                el.path = Path(r)
            }
        case "line":
            let x1 = a["x1"].flatMap { SVGNum.length($0) } ?? 0
            let y1 = a["y1"].flatMap { SVGNum.length($0) } ?? 0
            let x2 = a["x2"].flatMap { SVGNum.length($0) } ?? 0
            let y2 = a["y2"].flatMap { SVGNum.length($0) } ?? 0
            var p = Path()
            p.move(to: CGPoint(x: x1, y: y1))
            p.addLine(to: CGPoint(x: x2, y: y2))
            el.path = p
        case "polyline", "polygon":
            guard let pts = a["points"] else { return nil }
            var sc = SVGScanner(pts)
            var v: [Double] = []
            while let nn = sc.readNumber() { v.append(nn) }
            guard v.count >= 4 else { return nil }
            var p = Path()
            var k = 0
            while k + 1 < v.count {
                let pt = CGPoint(x: v[k], y: v[k + 1])
                if k == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
                k += 2
            }
            if n.tag == "polygon" { p.closeSubpath() }
            el.path = p
        default:
            return nil
        }
        return el
    }
}

// MARK: - Bibliothek (Laden aus dem Bundle, Cache)

enum SVGLibrary {
    private static var cache: [String: SVGDocument] = [:]
    private static var missing: Set<String> = []
    private static let lock = NSLock()

    /// Lädt Resources/Art/<name>.svg (Bundle-Wurzel, Unterordner „Art“ oder „Resources/Art“) und cached das Ergebnis.
    static func document(_ name: String) -> SVGDocument? {
        lock.lock()
        if let d = cache[name] { lock.unlock(); return d }
        if missing.contains(name) { lock.unlock(); return nil }
        lock.unlock()

        var url = Bundle.main.url(forResource: name, withExtension: "svg")
        if url == nil { url = Bundle.main.url(forResource: name, withExtension: "svg", subdirectory: "Art") }
        if url == nil { url = Bundle.main.url(forResource: name, withExtension: "svg", subdirectory: "Resources/Art") }
        var doc: SVGDocument? = nil
        if let u = url, let data = try? Data(contentsOf: u) { doc = SVGDocumentParser.parse(data: data) }

        lock.lock()
        if let d = doc { cache[name] = d } else { missing.insert(name) }
        lock.unlock()
        return doc
    }

    /// Namen, die nicht geladen werden konnten (für Diagnose im Einstellungs-Bildschirm).
    static var missingNames: [String] {
        lock.lock(); defer { lock.unlock() }
        return missing.sorted()
    }

    static func exists(_ name: String) -> Bool { return document(name) != nil }
}
