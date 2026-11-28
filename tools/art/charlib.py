"""Bausteine für die Figuren v3: runde Formen (Catmull-Rom-Kurven), Verläufe, Augen, Münder.
Keine Umrisse, keine Filter (der App-Renderer kennt Pfade, Verläufe, Klammern, Deckkraft)."""
import math

def f(v): return f"{v:.1f}".rstrip('0').rstrip('.') if abs(v - round(v)) > 1e-6 else str(int(round(v)))

def blob(pts, tension=1.0, closed=True):
    """Glatte Kurve durch alle Punkte (Catmull-Rom → kubische Bézier)."""
    n = len(pts)
    d = f"M{f(pts[0][0])} {f(pts[0][1])}"
    segs = n if closed else n - 1
    for i in range(segs):
        p0 = pts[(i - 1) % n] if (closed or i > 0) else pts[i]
        p1 = pts[i % n]; p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if (closed or i + 2 < n) else p2
        c1 = (p1[0] + (p2[0] - p0[0]) / 6 * tension, p1[1] + (p2[1] - p0[1]) / 6 * tension)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6 * tension, p2[1] - (p3[1] - p1[1]) / 6 * tension)
        d += f"C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}"
    return d + ("Z" if closed else "")

def ellipse_pts(cx, cy, rx, ry, n=12, rot=0, squish=None):
    """Punkte auf einer Ellipse; squish(a) → Faktor je Winkel für Ei-/Birnenformen."""
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n
        k = squish(a) if squish else 1
        x, y = rx * k * math.cos(a), ry * k * math.sin(a)
        r = math.radians(rot)
        out.append((cx + x * math.cos(r) - y * math.sin(r), cy + x * math.sin(r) + y * math.cos(r)))
    return out

def rot(pts, cx, cy, deg):
    r = math.radians(deg); c, s = math.cos(r), math.sin(r)
    return [(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c) for x, y in pts]

def teardrop(cx, cy, length, width, angle_deg, n=10):
    """Tropfen/Feder: runde Basis bei (cx,cy), Spitze in Richtung angle (0 = rechts, 90 = oben)."""
    pts = []
    for i in range(n):
        t = i / n * 2 * math.pi
        # Basis-Kreis, nach vorne zur Spitze gezogen
        x = math.cos(t); y = math.sin(t)
        stretch = 1 + (length / width - 1) * max(0, x) ** 1.6
        pts.append((x * width * stretch * 0.5, y * width * 0.5 * (1 - 0.35 * max(0, x) ** 2)))
    a = math.radians(-angle_deg)
    return [(cx + px * math.cos(a) - py * math.sin(a), cy + px * math.sin(a) + py * math.cos(a)) for px, py in pts]

def lg(gid, stops, x1=0, y1=0, x2=0, y2=1):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{gid}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{s}</linearGradient>'

def rg(gid, stops, cx=.5, cy=.5, r=.5, fx=None, fy=None):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    extra = (f' fx="{fx}" fy="{fy}"' if fx is not None else '')
    return f'<radialGradient id="{gid}" cx="{cx}" cy="{cy}" r="{r}"{extra}>{s}</radialGradient>'

def path(d, fill, extra=''): return f'<path d="{d}" fill="{fill}"{extra}/>'
def ell(cx, cy, rx, ry, fill, extra=''): return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" fill="{fill}"{extra}/>'
def circ(cx, cy, r, fill, extra=''): return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{fill}"{extra}/>'
def line(d, col, w, extra=''): return f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{extra}/>'
def g(cls, inner, extra=''): return f'<g class="{cls}"{extra}>{inner}</g>'

# ---------------------------------------------------------------- Augen
def eye_open(cx, cy, rx, ry, pr, look=(0, 0), ink='#2a1d14', scale=1.0, white='#ffffff', iris=None):
    """Offenes Auge: Weiß, Pupille (in eigener Gruppe 'pupils' für Blickrichtung), zwei Glanzpunkte."""
    rx *= scale; ry *= scale; pr *= scale
    px, py = cx + look[0], cy + look[1]
    w = ell(cx, cy, rx, ry, white)
    p = ''
    if iris: p += circ(px, py, pr * 1.28, iris)
    p += circ(px, py, pr, ink)
    p += circ(px - pr * .38, py - pr * .42, pr * .42, '#ffffff')
    p += circ(px + pr * .42, py + pr * .38, pr * .18, '#ffffff', ' opacity=".85"')
    return w, p

def eyes_open(l, r, rx, ry, pr, look=(0, 0), ink='#2a1d14', scale_l=1.0, scale_r=1.0, iris=None):
    wl, pl = eye_open(l[0], l[1], rx, ry, pr, look, ink, scale_l, iris=iris)
    wr, pr_ = eye_open(r[0], r[1], rx, ry, pr, look, ink, scale_r, iris=iris)
    return g('eye-l', wl) + g('eye-r', wr) + g('pupils', pl + pr_)

def arc_eye(cx, cy, w, h, ink, sw, up=True):
    """Geschlossenes Auge: Bogen nach oben (fröhlich ^) oder unten (Schlaf/Blinzeln ‿)."""
    if up: d = f"M{f(cx - w)} {f(cy + h * .35)}Q{f(cx)} {f(cy - h)} {f(cx + w)} {f(cy + h * .35)}"
    else: d = f"M{f(cx - w)} {f(cy - h * .2)}Q{f(cx)} {f(cy + h)} {f(cx + w)} {f(cy - h * .2)}"
    return line(d, ink, sw)

def closed_eyes(l, r, w, h, ink, sw, up=False, sl=1.0, sr=1.0):
    return arc_eye(l[0], l[1], w * sl, h * sl, ink, sw, up) + arc_eye(r[0], r[1], w * sr, h * sr, ink, sw, up)

# ---------------------------------------------------------------- Münder
def mouth(kind, cx, cy, w, ink, tongue='#ff8f8f', inside='#7a2a22', sw=3.6):
    """smile, grin (offen lachend), sad, o, flat, talk, zap (offen überrascht)."""
    if kind == 'smile':
        return line(f"M{f(cx - w)} {f(cy - w * .18)}Q{f(cx)} {f(cy + w * .55)} {f(cx + w)} {f(cy - w * .18)}", ink, sw)
    if kind == 'flat':
        return line(f"M{f(cx - w * .7)} {f(cy)}Q{f(cx)} {f(cy + w * .12)} {f(cx + w * .7)} {f(cy)}", ink, sw)
    if kind == 'sad':
        return line(f"M{f(cx - w * .8)} {f(cy + w * .3)}Q{f(cx)} {f(cy - w * .3)} {f(cx + w * .8)} {f(cy + w * .3)}", ink, sw)
    if kind in ('grin', 'talk', 'zap', 'o'):
        if kind == 'grin':
            d = f"M{f(cx - w)} {f(cy - w * .2)}Q{f(cx)} {f(cy - w * .05)} {f(cx + w)} {f(cy - w * .2)}Q{f(cx + w * .8)} {f(cy + w * .95)} {f(cx)} {f(cy + w * .95)}Q{f(cx - w * .8)} {f(cy + w * .95)} {f(cx - w)} {f(cy - w * .2)}Z"
            tg = ell(cx, cy + w * .62, w * .5, w * .3, tongue)
        elif kind == 'talk':
            d = blob([(cx - w * .62, cy), (cx, cy - w * .18), (cx + w * .62, cy), (cx + w * .3, cy + w * .62), (cx - w * .3, cy + w * .62)])
            tg = ell(cx, cy + w * .42, w * .32, w * .18, tongue)
        elif kind == 'o':
            d = blob(ellipse_pts(cx, cy + w * .2, w * .32, w * .38, 8))
            tg = ''
        else:  # zap
            d = blob(ellipse_pts(cx, cy + w * .3, w * .55, w * .62, 10))
            tg = ell(cx, cy + w * .62, w * .32, w * .2, tongue)
        clip_id = f"mc-{kind}-{int(cx)}-{int(cy)}"
        return (f'<clipPath id="{clip_id}"><path d="{d}"/></clipPath>' + path(d, inside) +
                (f'<g clip-path="url(#{clip_id})">{tg}</g>' if tg else ''))
    return ''

def brows(l, r, w, ink, sw, kind):
    if kind == 'sad':
        return line(f"M{f(l[0] - w)} {f(l[1] + 3)}L{f(l[0] + w)} {f(l[1] - 4)}", ink, sw) + line(f"M{f(r[0] + w)} {f(r[1] + 3)}L{f(r[0] - w)} {f(r[1] - 4)}", ink, sw)
    if kind == 'think':
        return line(f"M{f(l[0] - w)} {f(l[1])}Q{f(l[0])} {f(l[1] - 3)} {f(l[0] + w)} {f(l[1])}", ink, sw) + line(f"M{f(r[0] - w)} {f(r[1] - 7)}Q{f(r[0])} {f(r[1] - 13)} {f(r[0] + w)} {f(r[1] - 7)}", ink, sw)
    if kind == 'zap':
        return line(f"M{f(l[0] - w)} {f(l[1] - 6)}Q{f(l[0])} {f(l[1] - 12)} {f(l[0] + w)} {f(l[1] - 6)}", ink, sw) + line(f"M{f(r[0] - w)} {f(r[1] - 6)}Q{f(r[0])} {f(r[1] - 12)} {f(r[0] + w)} {f(r[1] - 6)}", ink, sw)
    if kind == 'happy':
        return line(f"M{f(l[0] - w)} {f(l[1])}Q{f(l[0])} {f(l[1] - 6)} {f(l[0] + w)} {f(l[1])}", ink, sw) + line(f"M{f(r[0] - w)} {f(r[1])}Q{f(r[0])} {f(r[1] - 6)} {f(r[0] + w)} {f(r[1])}", ink, sw)
    return ''

# ---------------------------------------------------------------- Effekte je Stimmung
def sparkle(cx, cy, s, col='#ffd54a'):
    d = (f"M{f(cx)} {f(cy - s)}Q{f(cx + s * .18)} {f(cy - s * .18)} {f(cx + s)} {f(cy)}Q{f(cx + s * .18)} {f(cy + s * .18)} {f(cx)} {f(cy + s)}"
         f"Q{f(cx - s * .18)} {f(cy + s * .18)} {f(cx - s)} {f(cy)}Q{f(cx - s * .18)} {f(cy - s * .18)} {f(cx)} {f(cy - s)}Z")
    return path(d, col)

def zzz(x, y, s, col='#7aa7d9'):
    def z(x, y, s): return line(f"M{f(x)} {f(y)}L{f(x + s)} {f(y)}L{f(x)} {f(y + s)}L{f(x + s)} {f(y + s)}", col, s * .22)
    return z(x, y, s) + z(x + s * 1.1, y - s * 1.3, s * .75) + z(x + s * 2, y - s * 2.4, s * .55)

def bolt_small(cx, cy, s, col='#ffd23f'):
    pts = [(cx - .1 * s, cy - s), (cx + .45 * s, cy - s), (cx + .1 * s, cy - .15 * s), (cx + .5 * s, cy - .15 * s), (cx - .25 * s, cy + s), (cx - .02 * s, cy + .1 * s), (cx - .42 * s, cy + .1 * s)]
    return path(blob(pts, .25), col)

def tear(cx, cy, s, col='#8fd0ff'):
    return path(blob([(cx, cy - s), (cx + s * .55, cy + s * .25), (cx, cy + s * .8), (cx - s * .55, cy + s * .25)], .9), col)

def svg(w, h, defs, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><defs>{defs}</defs>{body}</svg>'

def limb(cls, sx, sy, length, width, ang_deg, col, paw=None, paw_r=None):
    """Arm als runde Kapsel: Schulter (sx,sy), Winkel 0 = nach unten, positiv = nach außen/oben im Uhrzeigersinn-Sinn des Aufrufers.
    paw = Farbe der runden Hand am Ende."""
    a = math.radians(ang_deg)
    ex, ey = sx + length * math.sin(a), sy + length * math.cos(a)
    inner = line(f"M{f(sx)} {f(sy)}L{f(ex)} {f(ey)}", col, width)
    if paw: inner += circ(ex, ey, paw_r or width * .58, paw)
    return g(cls, inner)
