import Foundation
import SwiftUI

func f(_ v: CGFloat) -> String { let s = String(format: "%.5f", Double(v)); return s }
func fd(_ v: Double) -> String { String(format: "%.5f", v) }
func dStr(_ p: Path) -> String {
    var o: [String] = []
    for e in p.elements { switch e {
        case .move(let a): o.append("M\(f(a.x)) \(f(a.y))")
        case .line(let a): o.append("L\(f(a.x)) \(f(a.y))")
        case .quadCurve(let a, let c): o.append("Q\(f(c.x)) \(f(c.y)) \(f(a.x)) \(f(a.y))")
        case .curve(let a, let c1, let c2): o.append("C\(f(c1.x)) \(f(c1.y)) \(f(c2.x)) \(f(c2.y)) \(f(a.x)) \(f(a.y))")
        case .closeSubpath: o.append("Z") } }
    return o.joined(separator: " ")
}
func mStr(_ t: CGAffineTransform) -> String { "matrix(\(f(t.a)) \(f(t.b)) \(f(t.c)) \(f(t.d)) \(f(t.tx)) \(f(t.ty)))" }
func rgb(_ c: SVGColor) -> String { "rgb(\(fd(c.r * 255)),\(fd(c.g * 255)),\(fd(c.b * 255)))" }
let viewBoxOriginClasses: Set<String> = ["fz-crest", "fz-tail", "fz-wl", "fz-wr", "fz-wing"]

func paintAttr(_ name: String, _ paint: SVGPaint, opacity: Double) -> String {
    switch paint {
    case .off: return " \(name)=\"none\""
    case .currentColor: return " \(name)=\"currentColor\" \(name)-opacity=\"\(fd(opacity))\""
    case .color(let c): return " \(name)=\"\(rgb(c))\" \(name)-opacity=\"\(fd(c.a * opacity))\""
    case .gradient(let id): return " \(name)=\"url(#\(id))\" \(name)-opacity=\"\(fd(opacity))\""
    }
}

func emit(_ el: SVGElement, doc: SVGDocument, into out: inout String) {
    var attrs = ""
    var m = el.transform
    if !el.hasTransformAttr, let css = el.cssTransform {
        var origin = el.cssOrigin
        let b = el.bounds()
        if !viewBoxOriginClasses.isDisjoint(with: el.classes) { }
        else if !b.isNull { origin = CGPoint(x: b.minX + origin.x, y: b.minY + origin.y) }
        let mm = CGAffineTransform(translationX: -origin.x, y: -origin.y).concatenating(css).concatenating(CGAffineTransform(translationX: origin.x, y: origin.y))
        m = mm.concatenating(el.transform)
    }
    if m != .identity { attrs += " transform=\"\(mStr(m))\"" }
    if el.opacity < 1 { attrs += " opacity=\"\(fd(el.opacity))\"" }
    if let cid = el.clipID, doc.clips[cid] != nil { attrs += " clip-path=\"url(#clip-\(cid))\"" }
    if let p = el.path {
        let st = el.style
        var s = paintAttr("fill", st.fill, opacity: st.fillOpacity)
        if st.strokeWidth > 0 { s += paintAttr("stroke", st.stroke, opacity: st.strokeOpacity) + " stroke-width=\"\(fd(st.strokeWidth))\"" }
        else { s += " stroke=\"none\"" }
        s += " stroke-linecap=\"\(st.cap == .round ? "round" : st.cap == .square ? "square" : "butt")\""
        s += " stroke-linejoin=\"\(st.join == .round ? "round" : st.join == .bevel ? "bevel" : "miter")\" stroke-miterlimit=\"\(fd(st.miter))\""
        if !st.dash.isEmpty { s += " stroke-dasharray=\"\(st.dash.map { fd($0) }.joined(separator: ","))\"" }
        s += " fill-rule=\"\(st.evenOdd ? "evenodd" : "nonzero")\""
        out += "<path d=\"\(dStr(p))\"\(s)\(attrs)/>\n"
    } else {
        out += "<g\(attrs)>\n"
        for c in el.children { emit(c, doc: doc, into: &out) }
        out += "</g>\n"
    }
}

let args = CommandLine.arguments
let inDir = args[1], outDir = args[2]
let files = try FileManager.default.contentsOfDirectory(atPath: inDir).filter { $0.hasSuffix(".svg") }.sorted()
var failed = 0
for name in files {
    guard let data = FileManager.default.contents(atPath: inDir + "/" + name), let doc = SVGDocumentParser.parse(data: data) else {
        print("PARSE-FEHLER \(name)"); failed += 1; continue }
    var svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"\(fd(doc.viewBox.minX)) \(fd(doc.viewBox.minY)) \(fd(doc.viewBox.width)) \(fd(doc.viewBox.height))\">\n<defs>\n"
    for (id, g) in doc.gradients.sorted(by: { $0.key < $1.key }) {
        let units = g.userSpace ? "userSpaceOnUse" : "objectBoundingBox"
        let tf = g.transform == .identity ? "" : " gradientTransform=\"\(mStr(g.transform))\""
        if g.isRadial { svg += "<radialGradient id=\"\(id)\" gradientUnits=\"\(units)\" cx=\"\(fd(g.cx))\" cy=\"\(fd(g.cy))\" r=\"\(fd(g.r))\"\(tf)>\n" }
        else { svg += "<linearGradient id=\"\(id)\" gradientUnits=\"\(units)\" x1=\"\(fd(g.x1))\" y1=\"\(fd(g.y1))\" x2=\"\(fd(g.x2))\" y2=\"\(fd(g.y2))\"\(tf)>\n" }
        for s in g.stops { svg += "<stop offset=\"\(fd(s.offset))\" stop-color=\"\(rgb(s.color))\" stop-opacity=\"\(fd(s.color.a))\"/>\n" }
        svg += g.isRadial ? "</radialGradient>\n" : "</linearGradient>\n"
    }
    for (id, p) in doc.clips.sorted(by: { $0.key < $1.key }) { svg += "<clipPath id=\"clip-\(id)\"><path d=\"\(dStr(p))\"/></clipPath>\n" }
    svg += "</defs>\n"
    emit(doc.root, doc: doc, into: &svg)
    svg += "</svg>\n"
    try svg.write(toFile: outDir + "/" + name, atomically: true, encoding: .utf8)
}
print("fertig: \(files.count - failed) von \(files.count) Dateien")
