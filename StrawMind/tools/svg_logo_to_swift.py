"""Wandelt das StrawMind-M-Logo (SVG) in SwiftUI-Code um (Canvas mit Pfaden und Verläufen).

Aufruf:
    python3 svg_logo_to_swift.py <logo.svg> <Ausgabe.swift> [<Pruef.svg>]

- Bögen (A) werden in kubische Bézierkurven umgerechnet, alles andere 1:1 übernommen.
- Optional entsteht ein Prüf-SVG aus den umgerechneten Pfaden, das man gegen das Original rendern kann.
"""
import math
import re
import sys
import xml.etree.ElementTree as ET

NS = {"s": "http://www.w3.org/2000/svg"}


def tokens(d):
    for m in re.finditer(r"[MmLlHhVvCcQqAaZz]|-?\d*\.?\d+(?:e-?\d+)?", d):
        yield m.group(0)


def arc_to_beziers(x1, y1, rx, ry, phi, fa, fs, x2, y2):
    """SVG-Bogen (Endpunkt-Form) -> Liste kubischer Kurven [(c1, c2, end)]."""
    phi = math.radians(phi)
    cp, sp = math.cos(phi), math.sin(phi)
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    x1p = cp * dx + sp * dy
    y1p = -sp * dx + cp * dy
    rx, ry = abs(rx), abs(ry)
    lam = (x1p ** 2) / (rx ** 2) + (y1p ** 2) / (ry ** 2)
    if lam > 1:
        rx *= math.sqrt(lam)
        ry *= math.sqrt(lam)
    num = rx ** 2 * ry ** 2 - rx ** 2 * y1p ** 2 - ry ** 2 * x1p ** 2
    den = rx ** 2 * y1p ** 2 + ry ** 2 * x1p ** 2
    coef = math.sqrt(max(0, num / den)) if den else 0
    if fa == fs:
        coef = -coef
    cxp = coef * rx * y1p / ry
    cyp = -coef * ry * x1p / rx
    cx = cp * cxp - sp * cyp + (x1 + x2) / 2
    cy = sp * cxp + cp * cyp + (y1 + y2) / 2

    def ang(ux, uy, vx, vy):
        a = math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
        return a

    t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
    if not fs and dt > 0:
        dt -= 2 * math.pi
    elif fs and dt < 0:
        dt += 2 * math.pi
    segs = max(1, int(math.ceil(abs(dt) / (math.pi / 2) - 1e-9)))
    delta = dt / segs
    k = 4 / 3 * math.tan(delta / 4)
    out = []
    t = t1
    for _ in range(segs):
        c1, s1 = math.cos(t), math.sin(t)
        c2, s2 = math.cos(t + delta), math.sin(t + delta)

        def pt(x, y):
            return (cp * rx * x - sp * ry * y + cx, sp * rx * x + cp * ry * y + cy)

        p1 = pt(c1 - k * s1, s1 + k * c1)
        p2 = pt(c2 + k * s2, s2 - k * c2)
        p3 = pt(c2, s2)
        out.append((p1, p2, p3))
        t += delta
    return out


def parse_path(d):
    """-> Liste von Befehlen: ('M',x,y) ('L',x,y) ('C',x1,y1,x2,y2,x,y) ('Q',x1,y1,x,y) ('Z',)"""
    toks = list(tokens(d))
    i = 0
    cmd = None
    cx = cy = sx = sy = 0.0
    out = []

    def num():
        nonlocal i
        v = float(toks[i])
        i += 1
        return v

    while i < len(toks):
        if re.match(r"[A-Za-z]", toks[i]):
            cmd = toks[i]
            i += 1
            if cmd in "Zz":
                out.append(("Z",))
                cx, cy = sx, sy
                continue
        if cmd != cmd.upper():
            raise ValueError("Nur absolute Befehle unterstützt: " + cmd)
        if cmd == "M":
            cx, cy = num(), num()
            sx, sy = cx, cy
            out.append(("M", cx, cy))
            cmd = "L"
        elif cmd == "L":
            cx, cy = num(), num()
            out.append(("L", cx, cy))
        elif cmd == "H":
            cx = num()
            out.append(("L", cx, cy))
        elif cmd == "V":
            cy = num()
            out.append(("L", cx, cy))
        elif cmd == "C":
            a = [num() for _ in range(6)]
            out.append(("C", *a))
            cx, cy = a[4], a[5]
        elif cmd == "Q":
            a = [num() for _ in range(4)]
            out.append(("Q", *a))
            cx, cy = a[2], a[3]
        elif cmd == "A":
            rx, ry, rot, fa, fs, x, y = [num() for _ in range(7)]
            for (p1, p2, p3) in arc_to_beziers(cx, cy, rx, ry, rot, int(fa), int(fs), x, y):
                out.append(("C", p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]))
            cx, cy = x, y
        else:
            raise ValueError("Unbekannter Befehl " + cmd)
    return out


def f(v):
    s = f"{v:.3f}".rstrip("0").rstrip(".")
    return s if s not in ("-0", "") else "0"


def swift_path(cmds, indent="            "):
    lines = []
    for c in cmds:
        if c[0] == "M":
            lines.append(f"p.move(to: CGPoint(x: {f(c[1])}, y: {f(c[2])}))")
        elif c[0] == "L":
            lines.append(f"p.addLine(to: CGPoint(x: {f(c[1])}, y: {f(c[2])}))")
        elif c[0] == "C":
            lines.append(f"p.addCurve(to: CGPoint(x: {f(c[5])}, y: {f(c[6])}), control1: CGPoint(x: {f(c[1])}, y: {f(c[2])}), control2: CGPoint(x: {f(c[3])}, y: {f(c[4])}))")
        elif c[0] == "Q":
            lines.append(f"p.addQuadCurve(to: CGPoint(x: {f(c[3])}, y: {f(c[4])}), control: CGPoint(x: {f(c[1])}, y: {f(c[2])}))")
        elif c[0] == "Z":
            lines.append("p.closeSubpath()")
    return "\n".join(indent + l for l in lines)


def svg_path(cmds):
    parts = []
    for c in cmds:
        if c[0] == "Z":
            parts.append("Z")
        else:
            parts.append(c[0] + " " + " ".join(f(v) for v in c[1:]))
    return " ".join(parts)


def hex_color(s, opacity):
    s = s.lstrip("#")
    v = int(s, 16)
    o = "" if opacity == 1 else f".opacity({f(opacity)})"
    return f"Color(hex: 0x{v:06X}){o}"


def parse_transform(t):
    """Nur 'translate(a b) scale(c d)' wie im Logo."""
    tx = ty = 0.0
    sx = sy = 1.0
    m = re.search(r"translate\(([-\d.]+)[ ,]+([-\d.]+)\)", t or "")
    if m:
        tx, ty = float(m.group(1)), float(m.group(2))
    m = re.search(r"scale\(([-\d.]+)(?:[ ,]+([-\d.]+))?\)", t or "")
    if m:
        sx = float(m.group(1))
        sy = float(m.group(2)) if m.group(2) else sx
    return tx, ty, sx, sy


def main():
    src, out_swift = sys.argv[1], sys.argv[2]
    check_svg = sys.argv[3] if len(sys.argv) > 3 else None
    root = ET.parse(src).getroot()
    grads = {}
    for g in root.iter():
        tag = g.tag.split("}")[-1]
        if tag not in ("linearGradient", "radialGradient"):
            continue
        stops = []
        for s in g:
            if s.tag.split("}")[-1] != "stop":
                continue
            off = float(s.get("offset", "0"))
            stops.append((off, s.get("stop-color"), float(s.get("stop-opacity", "1"))))
        grads[g.get("id")] = (tag, dict(g.attrib), stops)

    paths = []
    for p in root.iter():
        if p.tag.split("}")[-1] == "path":
            ref = re.match(r"url\(#(.+)\)", p.get("fill")).group(1)
            paths.append((parse_path(p.get("d")), ref))

    # Begrenzungsrahmen (aus allen Punkten, Kurven grob über Kontrollpunkte – reicht für Rahmen + Rand)
    xs, ys = [], []
    for cmds, _ in paths:
        for c in cmds:
            for k in range(1, len(c), 2):
                xs.append(c[k])
                ys.append(c[k + 1])
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)

    unique = []
    for cmds, _ in paths:
        if cmds not in unique:
            unique.append(cmds)

    sw = []
    sw.append("import SwiftUI\n")
    sw.append("// Automatisch erzeugt von tools/svg_logo_to_swift.py aus Logo_deutlich_duenner.svg – nicht von Hand ändern.\n")
    sw.append("/// Das StrawMind-M-Logo: exakt die Pfade und Verläufe aus der SVG-Datei, gezeichnet mit Canvas.")
    sw.append("struct BrandLogoMark: View {")
    sw.append("    /// Ausgangsrahmen im SVG-Koordinatensystem (enger Rahmen um das Logo).")
    sw.append(f"    static let bounds = CGRect(x: {f(minx)}, y: {f(miny)}, width: {f(maxx - minx)}, height: {f(maxy - miny)})")
    sw.append("    static var aspectRatio: CGFloat { bounds.width / bounds.height }\n")
    sw.append("    var body: some View {")
    sw.append("        Canvas(rendersAsynchronously: false) { context, size in")
    sw.append("            let scale = min(size.width / Self.bounds.width, size.height / Self.bounds.height)")
    sw.append("            let ox = (size.width - Self.bounds.width * scale) / 2 - Self.bounds.minX * scale")
    sw.append("            let oy = (size.height - Self.bounds.height * scale) / 2 - Self.bounds.minY * scale")
    sw.append("            context.translateBy(x: ox, y: oy)")
    sw.append("            context.scaleBy(x: scale, y: scale)")
    sw.append("            Self.draw(in: &context)")
    sw.append("        }")
    sw.append("        .aspectRatio(Self.aspectRatio, contentMode: .fit)")
    sw.append("        .accessibilityLabel(\"StrawMind\")")
    sw.append("    }\n")

    # Zeichnen
    sw.append("    static func draw(in context: inout GraphicsContext) {")
    for idx, (cmds, ref) in enumerate(paths):
        pi = unique.index(cmds)
        tag, attrs, stops = grads[ref]
        stops_sw = ", ".join(f".init(color: {hex_color(c, o)}, location: {f(off)})" for off, c, o in stops)
        if tag == "linearGradient":
            sw.append(f"        context.fill(path{pi}, with: .linearGradient(Gradient(stops: [{stops_sw}]), startPoint: CGPoint(x: {attrs['x1']}, y: {attrs['y1']}), endPoint: CGPoint(x: {attrs['x2']}, y: {attrs['y2']})))")
        else:
            tx, ty, sx, sy = parse_transform(attrs.get("gradientTransform"))
            sw.append("        context.drawLayer { layer in")
            sw.append(f"            layer.clip(to: path{pi})")
            sw.append(f"            layer.translateBy(x: {f(tx)}, y: {f(ty)})")
            sw.append(f"            layer.scaleBy(x: {f(sx)}, y: {f(sy)})")
            sw.append(f"            layer.fill(Path(CGRect(x: -2000, y: -2000, width: 6000, height: 6000)), with: .radialGradient(Gradient(stops: [{stops_sw}]), center: CGPoint(x: {attrs['cx']}, y: {attrs['cy']}), startRadius: 0, endRadius: {attrs['r']}))")
            sw.append("        }")
    sw.append("    }\n")

    for pi, cmds in enumerate(unique):
        sw.append(f"    static let path{pi}: Path = Path {{ p in")
        sw.append(swift_path(cmds))
        sw.append("    }\n")
    sw.append("}\n")
    open(out_swift, "w").write("\n".join(sw))

    if check_svg:
        defs = ET.tostring(root.find("s:defs", NS), encoding="unicode")
        body = "".join(f'<path d="{svg_path(c)}" fill="url(#{r})"/>' for c, r in paths)
        open(check_svg, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" width="1728" height="864" viewBox="0 0 1728 864">{defs}{body}</svg>')
    print("Rahmen:", f(minx), f(miny), f(maxx), f(maxy), "| Pfade:", len(paths), "eindeutig:", len(unique))


if __name__ == "__main__":
    main()
