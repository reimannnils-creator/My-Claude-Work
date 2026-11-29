"""Plastische Formen (v5): jede Fläche in drei Stufen wie bei handgezeichneten App-Figuren:
Schattenton als Sichel unten rechts, Grundfarbe, heller Lichtfleck oben links (auf die Form geschnitten),
dazu optional eine Konturlinie in einer dunkleren Stufe derselben Farbe (nie Schwarz)."""
import math
from charlib import f, blob, ellipse_pts, rot, path, ell, circ, line, g

def off(pts, dx, dy): return [(x + dx, y + dy) for x, y in pts]

def centroid(pts):
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))

def scale_about(pts, c, k):
    return [(c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k) for x, y in pts]

def mix(c1, c2, k):
    a = [int(c1[i:i + 2], 16) for i in (1, 3, 5)]; b = [int(c2[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f"{round(a[i] + (b[i] - a[i]) * k):02x}" for i in range(3))

def tones(base, light=None, dark=None, line=None):
    """Grundfarbe → (hell, grund, dunkel, linie). Dunkel/Linie leicht in Richtung Lila-Braun statt Schwarz."""
    return dict(light=light or mix(base, '#ffffff', .30), base=base,
                dark=dark or mix(base, '#3a1f2e', .22), line=line or mix(base, '#2a1520', .42))

def vblob(cid, pts, T, sh=(8, 7), lt=(-6, -8), lk=.62, t=1.0, contour=0, gloss=True, light_shape=None):
    """Volumenform aus Punkten. sh = Verschiebung der Grundfläche (erzeugt die Schatten-Sichel),
    lt/lk = Lage/Größe des Lichtflecks, contour = Strichstärke der Konturlinie (0 = keine)."""
    d = blob(pts, t)
    c = centroid(pts)
    d_base = blob(off(pts, -sh[0], -sh[1]), t)
    lp = light_shape if light_shape is not None else off(scale_about(pts, c, lk), lt[0] + (c[0] - c[0]), lt[1])
    d_light = blob(lp, t)
    out = f'<clipPath id="{cid}"><path d="{d}"/></clipPath>' + path(d, T['dark'])
    out += f'<g clip-path="url(#{cid})">' + path(d_base, T['base']) + path(d_light, T['light'])
    if gloss:
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        w = max(xs) - min(xs); h = max(ys) - min(ys)
        gx = min(xs) + w * .3; gy = min(ys) + h * .22
        out += path(blob(ellipse_pts(gx, gy, max(2.5, w * .1), max(1.6, h * .05), 10, -30)), '#ffffff', ' opacity=".55"')
    out += '</g>'
    if contour:
        out += f'<path d="{d}" fill="none" stroke="{T["line"]}" stroke-width="{contour}" stroke-linejoin="round"/>'
    return out

def vell(cid, cx, cy, rx, ry, T, n=18, rotd=0, squish=None, **kw):
    return vblob(cid, ellipse_pts(cx, cy, rx, ry, n, rotd, squish), T, **kw)

def limb(cid, sx, sy, ex, ey, w0, w1, T, contour=2.6, paw=None, paw_r=None):
    """Arm/Bein als konische Kapsel (Schulter w0, Hand w1) mit Volumen und Kontur; paw = Farbstufen der Hand."""
    ang = math.atan2(ey - sy, ex - sx); px, py = -math.sin(ang), math.cos(ang)
    pts = []
    for k in range(7):  # runde Schulter
        a = ang + math.pi / 2 + math.pi * k / 6
        pts.append((sx + math.cos(a) * w0 / 2, sy + math.sin(a) * w0 / 2))
    for k in range(7):  # runde Hand
        a = ang - math.pi / 2 + math.pi * k / 6
        pts.append((ex + math.cos(a) * w1 / 2, ey + math.sin(a) * w1 / 2))
    out = vblob(cid, pts, T, sh=(3, 3), lt=(-2, -3), lk=.55, t=.9, contour=contour, gloss=False)
    if paw:
        r = paw_r or w1 * .62
        out += vblob(cid + 'p', ellipse_pts(ex, ey, r, r * .92, 12), paw, sh=(2.5, 2.5), lt=(-1.5, -2), lk=.5, contour=contour * .8, gloss=False)
    return out
