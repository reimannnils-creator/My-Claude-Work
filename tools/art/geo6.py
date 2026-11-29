"""geo6.py – Formen für die v6-Grafiken (Duolingo-Stil: nur runde Formen, keine Umrisse, flache Farben).

Alle Funktionen liefern SVG-Pfad-Strings (d=...). Zahlen auf 2 Nachkommastellen.
  rpoly(points, r)        Vieleck mit runden Ecken (r je Ecke oder für alle) – Hauptwerkzeug für Körper, Ohren, Stacheln
  blob(points, k)         geschlossene weiche Kurve durch Punkte (Catmull-Rom → Bézier), für Schwänze, Wolken, Fell
  ellipse/circle/rrect/pill/capsule/tri
  arc_stroke              Kreisbogen als offene Linie (für Lider, Lachen, Flügel-Linien)
"""
import math

def f(n):
    v = round(n, 2)
    if v == int(v):
        return str(int(v))
    return ('%.2f' % v).rstrip('0').rstrip('.')

def P(x, y):
    return f'{f(x)} {f(y)}'

def circle(cx, cy, r):
    return ellipse(cx, cy, r, r)

def ellipse(cx, cy, rx, ry, rot=0):
    if rot == 0:
        return (f'M{P(cx - rx, cy)}A{f(rx)} {f(ry)} 0 1 0 {P(cx + rx, cy)}'
                f'A{f(rx)} {f(ry)} 0 1 0 {P(cx - rx, cy)}Z')
    a = math.radians(rot)
    x1, y1 = cx - rx * math.cos(a), cy - rx * math.sin(a)
    x2, y2 = cx + rx * math.cos(a), cy + rx * math.sin(a)
    return (f'M{P(x1, y1)}A{f(rx)} {f(ry)} {f(rot)} 1 0 {P(x2, y2)}'
            f'A{f(rx)} {f(ry)} {f(rot)} 1 0 {P(x1, y1)}Z')

def rrect(x, y, w, h, r):
    q = min(r, w / 2, h / 2)
    return (f'M{P(x + q, y)}H{f(x + w - q)}A{f(q)} {f(q)} 0 0 1 {P(x + w, y + q)}'
            f'V{f(y + h - q)}A{f(q)} {f(q)} 0 0 1 {P(x + w - q, y + h)}'
            f'H{f(x + q)}A{f(q)} {f(q)} 0 0 1 {P(x, y + h - q)}V{f(y + q)}A{f(q)} {f(q)} 0 0 1 {P(x + q, y)}Z')

def pill(cx, cy, w, h):
    return rrect(cx - w / 2, cy - h / 2, w, h, min(w, h) / 2)

def _unit(dx, dy):
    l = math.hypot(dx, dy) or 1
    return dx / l, dy / l

def rpoly(points, r):
    """Vieleck mit Kreisbogen-Rundung an jeder Ecke (Tangenten-Abrundung). r: Zahl oder Liste je Ecke."""
    n = len(points)
    rs = r if isinstance(r, (list, tuple)) else [r] * n
    d = ''
    for i in range(n):
        p = points[i]
        a = points[i - 1]
        b = points[(i + 1) % n]
        ua = _unit(a[0] - p[0], a[1] - p[1])
        ub = _unit(b[0] - p[0], b[1] - p[1])
        cosang = max(-1, min(1, ua[0] * ub[0] + ua[1] * ub[1]))
        ang = math.acos(cosang)
        rr = rs[i]
        if rr <= 0 or ang < 1e-3 or abs(ang - math.pi) < 1e-3:
            s = e = p
            d += ('M' if i == 0 else 'L') + P(*p)
            continue
        t = rr / math.tan(ang / 2)
        la = math.hypot(a[0] - p[0], a[1] - p[1])
        lb = math.hypot(b[0] - p[0], b[1] - p[1])
        t = min(t, la * 0.5, lb * 0.5)
        rr = t * math.tan(ang / 2)
        s = (p[0] + ua[0] * t, p[1] + ua[1] * t)
        e = (p[0] + ub[0] * t, p[1] + ub[1] * t)
        cross = ua[0] * ub[1] - ua[1] * ub[0]
        sweep = 0 if cross > 0 else 1
        d += ('M' if i == 0 else 'L') + P(*s) + f'A{f(rr)} {f(rr)} 0 0 {sweep} {P(*e)}'
    return d + 'Z'

def blob(points, k=1.0, closed=True):
    """Weiche Kurve durch alle Punkte (Catmull-Rom, Spannung k)."""
    n = len(points)
    if n < 3:
        return ''
    d = 'M' + P(*points[0])
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0 = points[(i - 1) % n] if (closed or i > 0) else points[i]
        p1 = points[i]
        p2 = points[(i + 1) % n]
        p3 = points[(i + 2) % n] if (closed or i + 2 < n) else p2
        c1 = (p1[0] + (p2[0] - p0[0]) * k / 6, p1[1] + (p2[1] - p0[1]) * k / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) * k / 6, p2[1] - (p3[1] - p1[1]) * k / 6)
        d += f'C{P(*c1)} {P(*c2)} {P(*p2)}'
    return d + ('Z' if closed else '')

def line(points):
    return 'M' + 'L'.join(P(*p) for p in points)

def curve(p0, c, p1):
    """Quadratische Kurve als offene Linie."""
    return f'M{P(*p0)}Q{P(*c)} {P(*p1)}'

def arc_pts(cx, cy, rx, ry, a0, a1, n=12, rot=0):
    pts = []
    ra = math.radians(rot)
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        x, y = rx * math.cos(a), ry * math.sin(a)
        pts.append((cx + x * math.cos(ra) - y * math.sin(ra), cy + x * math.sin(ra) + y * math.cos(ra)))
    return pts

def tri(a, b, c, r):
    return rpoly([a, b, c], r)

def rot_pt(p, c, deg):
    a = math.radians(deg)
    x, y = p[0] - c[0], p[1] - c[1]
    return (c[0] + x * math.cos(a) - y * math.sin(a), c[1] + x * math.sin(a) + y * math.cos(a))

def capsule(p0, p1, w):
    """Gefüllte Kapsel von p0 nach p1 mit Breite w (für Arme/Beine, transformierbar wie jede Fläche)."""
    ux, uy = _unit(p1[0] - p0[0], p1[1] - p0[1])
    nx, ny = -uy * w / 2, ux * w / 2
    r = w / 2
    a = (p0[0] + nx, p0[1] + ny)
    b = (p1[0] + nx, p1[1] + ny)
    c = (p1[0] - nx, p1[1] - ny)
    d = (p0[0] - nx, p0[1] - ny)
    return (f'M{P(*a)}L{P(*b)}A{f(r)} {f(r)} 0 0 0 {P(*c)}L{P(*d)}A{f(r)} {f(r)} 0 0 0 {P(*a)}Z')

def bent(p0, p1, p2, w):
    """Arm mit einem Knick: zwei Kapseln mit gemeinsamem runden Ellbogen (als eine Fläche: Vereinigung über evenodd vermeiden → zwei Pfade)."""
    return capsule(p0, p1, w) + capsule(p1, p2, w)

def star4(cx, cy, r, k=0.38, rot=0):
    """Vier-Zack-Funkeln mit runden Spitzen (wie in den Feier-Bildschirmen)."""
    pts = []
    for i in range(8):
        a = math.radians(rot - 90 + i * 45)
        rr = r if i % 2 == 0 else r * k
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return rpoly(pts, [r * 0.12 if i % 2 == 0 else r * 0.3 for i in range(8)])

def star5(cx, cy, r, k=0.5, rot=0, rr=None):
    pts = []
    for i in range(10):
        a = math.radians(rot - 90 + i * 36)
        rad = r if i % 2 == 0 else r * k
        pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    rr = rr if rr is not None else r * 0.16
    return rpoly(pts, [rr if i % 2 == 0 else rr * 0.6 for i in range(10)])
