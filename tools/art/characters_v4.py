#!/usr/bin/env python3
"""better/vok Figuren v4: flache, runde Tierfiguren (Formsprache: runde Rechtecke, Kreise, runde Dreiecke;
flache Farben, ein dunklerer Schattenton als Sichel unten rechts, kleiner Glanz oben links, keine Umrisse).
Piks (Igel) ist NICHT hier: er bleibt die Original-Zeichnung aus der HTML-Version.

Figuren: flitz (Blaumeise), baer (Bär Waldpost), fuchs (Prof. Fuchs), nuss (Eichhörnchen), bruno (Biber),
otti (Otter), rocco (Waschbär), tilda (Schildkröte), hoppel (Hase).
Stimmungen: idle happy cheer sad think sleep zap blink. Ausgabe 240×240.

Ebenen (Klassen) für MascotView:
  shadow · tail · feet · body · arm-l · arm-r · head · ear-l · ear-r · eyes · pupils · eyes-closed (versteckt)
  brows · mo · mo-talk (versteckt) · fx   und je Figur: wing-l, wing-r, crest (Flitz), paper (Bär), glasses (Fuchs),
  prop (Eichel, Tasse, Würfel), helmet (Bruno), phones (Hoppel)
Aufruf: python3 -I tools/art/characters_v4.py BetterVok/Resources/Art"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import f, blob, ellipse_pts, rot, lg, rg, path, ell, circ, line, g, mouth, sparkle, zzz, bolt_small, tear

MOODS = ['idle', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'blink']
W = H = 240
GROUND = 222
INK = '#2a2236'
BLUSH = '#ff9fb2'
RIG = {}

# ---------------------------------------------------------------- Formen

def off(pts, dx, dy): return [(x + dx, y + dy) for x, y in pts]

def scale_pts(pts, cx, cy, k):
    return [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in pts]

def rrect_d(x, y, w, h, r):
    r = min(r, w / 2, h / 2); k = .5523 * r
    return (f"M{f(x + r)} {f(y)}L{f(x + w - r)} {f(y)}C{f(x + w - r + k)} {f(y)} {f(x + w)} {f(y + r - k)} {f(x + w)} {f(y + r)}"
            f"L{f(x + w)} {f(y + h - r)}C{f(x + w)} {f(y + h - r + k)} {f(x + w - r + k)} {f(y + h)} {f(x + w - r)} {f(y + h)}"
            f"L{f(x + r)} {f(y + h)}C{f(x + r - k)} {f(y + h)} {f(x)} {f(y + h - r + k)} {f(x)} {f(y + h - r)}"
            f"L{f(x)} {f(y + r)}C{f(x)} {f(y + r - k)} {f(x + r - k)} {f(y)} {f(x + r)} {f(y)}Z")

def rtri_d(a, b, c, r):
    """Rundes Dreieck: Ecken a, b, c, Rundung r (Abstand von der Ecke)."""
    pts = [a, b, c]; d = ''
    for i in range(3):
        p0, p1, p2 = pts[i - 1], pts[i], pts[(i + 1) % 3]
        def toward(p, q, dist):
            dx, dy = q[0] - p[0], q[1] - p[1]; L = math.hypot(dx, dy) or 1
            return (p[0] + dx / L * dist, p[1] + dy / L * dist)
        s = toward(p1, p0, r); e = toward(p1, p2, r)
        d += (f"M{f(s[0])} {f(s[1])}" if i == 0 else f"L{f(s[0])} {f(s[1])}") + f"Q{f(p1[0])} {f(p1[1])} {f(e[0])} {f(e[1])}"
    return d + 'Z'

def shade_shape(cid, d_base, d_lit, base, shade):
    """Schattenton + beleuchtete Fläche (gleiche Form, nach oben links verschoben, auf die Form geschnitten)."""
    return f'<clipPath id="{cid}"><path d="{d_base}"/></clipPath>' + path(d_base, shade) + f'<g clip-path="url(#{cid})">' + path(d_lit, base) + '</g>'

def sblob(cid, pts, base, shade, o=(-8, -7), t=1.0):
    return shade_shape(cid, blob(pts, t), blob(off(pts, *o), t), base, shade)

def scirc(cid, cx, cy, r, base, shade, o=(-7, -6)):
    d = blob(ellipse_pts(cx, cy, r, r, 16)); d2 = blob(ellipse_pts(cx + o[0], cy + o[1], r, r, 16))
    return shade_shape(cid, d, d2, base, shade)

def sell(cid, cx, cy, rx, ry, base, shade, o=(-7, -6), n=16, rotd=0):
    d = blob(ellipse_pts(cx, cy, rx, ry, n, rotd)); d2 = blob(ellipse_pts(cx + o[0], cy + o[1], rx, ry, n, rotd))
    return shade_shape(cid, d, d2, base, shade)

def gloss(cx, cy, rx, ry, rotd=-30, op=.35):
    return path(blob(ellipse_pts(cx, cy, rx, ry, 10, rotd)), '#ffffff', f' opacity="{op}"')

def capsule(x1, y1, x2, y2, w, col):
    return line(f"M{f(x1)} {f(y1)}L{f(x2)} {f(y2)}", col, w)

def mix(c1, c2, k):
    a = [int(c1[i:i + 2], 16) for i in (1, 3, 5)]; b = [int(c2[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f"{round(a[i] + (b[i] - a[i]) * k):02x}" for i in range(3))

# ---------------------------------------------------------------- Gesicht

def eyes(mood, L, R, rx, ry, pr, look=(2, 1), bead=False, lid_col=None):
    """Augen je Stimmung → (sichtbar, versteckt geschlossen). bead = dunkle Knopfaugen (Vogel)."""
    sw = max(3.6, rx * .34)
    def arcs(up, k=1.0):
        out = ''
        for cx, cy in (L, R):
            w = rx * 1.0 * k
            if up: d = f"M{f(cx - w)} {f(cy + ry * .28)}Q{f(cx)} {f(cy - ry * .85)} {f(cx + w)} {f(cy + ry * .28)}"
            else: d = f"M{f(cx - w)} {f(cy - ry * .05)}Q{f(cx)} {f(cy + ry * .6)} {f(cx + w)} {f(cy - ry * .05)}"
            out += line(d, INK, sw)
        return out
    closed = g('eyes-closed', arcs(False), ' opacity="0"')
    if mood in ('happy', 'cheer'):
        return g('eyes', arcs(True)), ''
    if mood in ('sleep', 'blink'):
        return g('eyes', arcs(False)), ''
    lk = {'idle': look, 'think': (-rx * .3, -ry * .38), 'sad': (0, ry * .28), 'zap': (0, 0)}[mood]
    sc = 1.14 if mood == 'zap' else 1.0
    whites, pup = '', ''
    for cx, cy in (L, R):
        if bead:
            prr = pr * (0.8 if mood == 'zap' else 1.0) * sc
            pup += ell(cx + lk[0] * .5, cy + lk[1] * .5, prr * .9, prr * 1.08, INK)
            pup += circ(cx + lk[0] * .5 - prr * .32, cy + lk[1] * .5 - prr * .42, prr * .36, '#ffffff')
            pup += circ(cx + lk[0] * .5 + prr * .3, cy + lk[1] * .5 + prr * .4, prr * .14, '#ffffff', ' opacity=".8"')
        else:
            whites += ell(cx, cy, rx * sc, ry * sc, '#ffffff')
            p = pr * (0.66 if mood == 'zap' else 1.0)
            px, py = cx + lk[0], cy + lk[1]
            pup += ell(px, py, p * .92, p * 1.06, INK)
            pup += circ(px - p * .34, py - p * .4, p * .38, '#ffffff')
            pup += circ(px + p * .36, py + p * .42, p * .15, '#ffffff', ' opacity=".85"')
    lids = ''
    if mood == 'sad' and lid_col and not bead:
        # obere Lider leicht gesenkt (traurig)
        for cx, cy in (L, R):
            lids += path(f"M{f(cx - rx - 1)} {f(cy - ry * .2)}Q{f(cx)} {f(cy - ry * 1.5)} {f(cx + rx + 1)} {f(cy - ry * .2)}Q{f(cx)} {f(cy - ry * .55)} {f(cx - rx - 1)} {f(cy - ry * .2)}Z", lid_col)
    return g('eyes', whites + g('pupils', pup) + lids), closed

def brows(mood, L, R, w, col, lift=0):
    sw = 4.6
    def b(x, y, a1, a2): return line(f"M{f(x - w)} {f(y + a1)}Q{f(x)} {f(y - 4)} {f(x + w)} {f(y + a2)}", col, sw)
    if mood == 'sad':
        return g('brows', line(f"M{f(L[0] - w)} {f(L[1] + 4)}L{f(L[0] + w)} {f(L[1] - 4)}", col, sw) + line(f"M{f(R[0] + w)} {f(R[1] + 4)}L{f(R[0] - w)} {f(R[1] - 4)}", col, sw))
    if mood == 'think':
        return g('brows', b(L[0], L[1] + 2, 0, 0) + b(R[0], R[1] - 7, 0, -2))
    if mood == 'zap':
        return g('brows', b(L[0], L[1] - 7, 0, 0) + b(R[0], R[1] - 7, 0, 0))
    if mood in ('happy', 'cheer'):
        return g('brows', b(L[0], L[1] - 3, 1, 1) + b(R[0], R[1] - 3, 1, 1))
    return g('brows', b(L[0], L[1] + lift, 1, 1) + b(R[0], R[1] + lift, 1, 1))

def mouth_for(mood, cx, cy, w):
    kind = {'idle': 'smile', 'blink': 'smile', 'happy': 'grin', 'cheer': 'grin', 'sad': 'sad', 'think': 'o', 'sleep': 'flat', 'zap': 'zap'}[mood]
    ww = w * (1.15 if kind == 'grin' and mood == 'cheer' else 1)
    if kind == 'o': return g('mo', mouth('o', cx + 4, cy, w * .9, INK))
    return g('mo', mouth(kind, cx, cy, ww, INK, sw=4))

def talk_mouth(cx, cy, w):
    return g('mo-talk', mouth('talk', cx, cy, w, INK), ' opacity="0"')

def blush(L, R, dy, r, show=True, op=.55):
    return g('cheeks', ell(L[0] - 6, L[1] + dy, r * 1.3, r * .8, BLUSH, f' opacity="{op}"') + ell(R[0] + 6, R[1] + dy, r * 1.3, r * .8, BLUSH, f' opacity="{op}"')) if show else ''

def nose(cx, cy, w, h, col=INK):
    return path(rtri_d((cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx, cy + h / 2), min(w, h) * .38), col) + ell(cx - w * .16, cy - h * .25, w * .16, h * .12, '#ffffff', ' opacity=".55"')

def mood_fx(mood, x, y, s=1.0):
    if mood == 'cheer':
        return g('fx', sparkle(x - 82 * s, y - 6 * s, 10 * s) + sparkle(x + 80 * s, y - 26 * s, 13 * s) + sparkle(x + 66 * s, y + 22 * s, 7 * s, '#ffe98a') + sparkle(x - 66 * s, y - 40 * s, 6 * s, '#ffe98a'))
    if mood == 'sleep':
        return g('fx', zzz(x + 48 * s, y - 30 * s, 13 * s))
    if mood == 'zap':
        return g('fx', bolt_small(x - 78 * s, y - 14 * s, 15 * s) + bolt_small(x + 80 * s, y - 26 * s, 12 * s) + bolt_small(x + 70 * s, y + 24 * s, 9 * s))
    if mood == 'think':
        return g('fx', circ(x + 62 * s, y - 36 * s, 4.5 * s, '#cfe0f2') + circ(x + 75 * s, y - 50 * s, 7 * s, '#cfe0f2') + circ(x + 91 * s, y - 68 * s, 10 * s, '#cfe0f2'))
    return ''

def sad_tear(x, y):
    return g('fx', tear(x, y, 6.5), ' opacity=".95"')

def shadow():
    return g('shadow', ell(120, GROUND + 2, 62, 8.5, '#3a2a40', ' opacity=".13"'))

# ---------------------------------------------------------------- Arme

def arm_angles(mood, prop_hold=False):
    """Winkel (0 = nach unten, positiv = nach außen) für links/rechts."""
    if mood == 'cheer': return (150, 150)
    if mood == 'happy': return (18, 138)
    if mood == 'zap': return (95, 95)
    if mood == 'think': return (16, -150)
    if mood == 'sad': return (-14, -14)
    if mood == 'sleep': return (-18, -18)
    return (2, 2)

def arm(cls, sx, sy, length, width, outward, side, col, paw_col, extra='', paw_r=None):
    """side = -1 (links) / +1 (rechts); outward-Winkel 0 = hängt, 90 = waagerecht nach außen, 150 = hoch."""
    a = math.radians(outward)
    ex = sx + side * length * math.sin(a); ey = sy + length * math.cos(a)
    inner = capsule(sx, sy, ex, ey, width, col) + circ(ex, ey, paw_r or width * .56, paw_col) + extra
    RIG.setdefault(CUR, {})[cls] = [round(sx), round(sy)]
    return g(cls, inner), (ex, ey)

# ---------------------------------------------------------------- Figuren

CUR = ''

def save(out, name, mood, body):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{body}</svg>'
    open(os.path.join(out, f'{name}-{mood}.svg'), 'w').write(s)

def mammal(mood, c, P):
    """Gemeinsamer Aufbau für Säugetiere (vorne): Kopf groß und rund, Körper birnenförmig, Füße, Arme.
    c = Farben, P = Parameter/Teile je Figur (Funktionen für Ohren, Schnauze, Extras)."""
    k = CUR
    hx, hy, hr = P.get('head', (120, 92, 60))
    by0, by1, bw = P.get('body', (124, 214, 54))
    out = shadow()
    # Schwanz hinten
    if 'tail' in P: out += g('tail', P['tail'](mood, c))
    # Füße
    fw = P.get('feet_w', 19)
    out += g('feet', sell(k + '-fl', 97, GROUND - 6, fw, 10.5, c['paw'], c['paw_d'], (-4, -4)) + sell(k + '-fr', 143, GROUND - 6, fw, 10.5, c['paw'], c['paw_d'], (-4, -4)))
    # Körper (Birne)
    bpts = []
    for i in range(16):
        a = 2 * math.pi * i / 16
        yy = (by0 + by1) / 2 + (by1 - by0) / 2 * math.sin(a)
        widen = 0.78 + 0.22 * (1 + math.sin(a)) / 2
        xx = 120 + bw * widen * math.cos(a)
        bpts.append((xx, yy))
    body = sblob(k + '-b', bpts, c['base'], c['shade'], (-10, -6))
    if c.get('belly'):
        bel = ellipse_pts(120, by1 - (by1 - by0) * .40, bw * .62, (by1 - by0) * .42, 14)
        body += f'<clipPath id="{k}-bc"><path d="{blob(bpts)}"/></clipPath><g clip-path="url(#{k}-bc)">' + sblob(k + '-bel', bel, c['belly'], c['belly_d'], (-6, -5)) + '</g>'
    if 'body_extra' in P: body += P['body_extra'](mood, c)
    out += g('body', body)
    RIG.setdefault(k, {})['body'] = [120, by1]
    # Arme + Requisite
    la, ra = arm_angles(mood)
    if 'arm_override' in P: la, ra = P['arm_override'](mood, la, ra)
    al, pl = arm('arm-l', 120 - bw * .78, by0 + 22, P.get('arm_len', 36), P.get('arm_w', 21), la, -1, c['base'], c['paw'])
    ar, pr_ = arm('arm-r', 120 + bw * .78, by0 + 22, P.get('arm_len', 36), P.get('arm_w', 21), ra, 1, c['base'], c['paw'])
    if 'front' in P:   # Requisite vor dem Körper (Zeitung, Würfel …), Arme davor
        front, arms_after = P['front'](mood, c, pl, pr_)
        if arms_after: out += front + al + ar
        else: out += al + ar + front
    else:
        out += al + ar
    # Kopf
    head = ''
    if 'ears' in P: head += P['ears'](mood, c)
    head += scirc(k + '-h', hx, hy, hr, c['base'], c['shade'], (-9, -8))
    head += gloss(hx - hr * .48, hy - hr * .55, hr * .2, hr * .1, -35, .28)
    if 'face' in P: head += P['face'](mood, c)
    L, R = P['eyes_at']
    es = P.get('eye_scale', 1.12)
    ex, ey_ = eyes(mood, L, R, P.get('eye_rx', 13.5) * es, P.get('eye_ry', 15.5) * es, P.get('pupil', 9.5) * es, lid_col=c['base'])
    head += P.get('mask', lambda m, c: '')(mood, c)
    head += ex + ey_
    head += brows(mood, (L[0], L[1] - 24), (R[0], R[1] - 24), 8.5, c.get('brow', c['shade_d']))
    head += blush(L, R, 20, 7.5, mood not in ('sad', 'zap'))
    mx, my = P['mouth_at']
    if 'snout' in P: head += P['snout'](mood, c)
    head += mouth_for(mood, mx, my, P.get('mouth_w', 10)) + talk_mouth(mx, my, P.get('mouth_w', 10) * .95)
    if 'head_extra' in P: head += P['head_extra'](mood, c)
    out += g('head', head)
    RIG[k]['head'] = [hx, hy + hr * .9]
    RIG[k]['pupils'] = [round((L[0] + R[0]) / 2), round(L[1])]
    # Effekte
    if mood == 'sad': out += sad_tear(R[0] + 10, R[1] + 16)
    out += mood_fx(mood, hx, hy - 10)
    if 'after' in P: out += P['after'](mood, c)
    return out

def round_ears(c, hx, hy, hr, ang=42, r=20, inner=None, droop=0, cls=('ear-l', 'ear-r')):
    k = CUR; out = ''
    for side, cl in ((-1, cls[0]), (1, cls[1])):
        a = math.radians(ang + droop)
        cx = hx + side * hr * math.sin(a) * 1.0; cy = hy - hr * math.cos(a) * 1.0
        e = scirc(f'{k}-{cl}', cx, cy, r, c['base'], c['shade'], (-5, -5))
        if inner: e += circ(cx + side * 1, cy + 2, r * .55, inner)
        out += g(cl, e)
        RIG[k][cl] = [round(hx + side * hr * math.sin(a) * .72), round(hy - hr * math.cos(a) * .72)]
    return out

def tri_ears(c, hx, hy, hr, ang=36, h=46, w=34, inner=None, tip=None, droop=0, cls=('ear-l', 'ear-r'), tilt=10):
    k = CUR; out = ''
    for side, cl in ((-1, cls[0]), (1, cls[1])):
        a = math.radians(ang + droop)
        bx = hx + side * hr * math.sin(a) * .78; by = hy - hr * math.cos(a) * .78
        t = math.radians(side * (ang + tilt + droop))
        ux, uy = math.sin(t), -math.cos(t)          # Richtung zur Spitze
        px, py = -uy, ux                             # quer
        tipp = (bx + ux * h, by + uy * h)
        b1 = (bx - px * w / 2, by - py * w / 2); b2 = (bx + px * w / 2, by + py * w / 2)
        d = rtri_d(b1, tipp, b2, 9); d2 = rtri_d(off([b1], -4, -4)[0], (tipp[0] - 4, tipp[1] - 4), (b2[0] - 4, b2[1] - 4), 9)
        e = shade_shape(f'{k}-{cl}', d, d2, c['base'], c['shade'])
        if tip:
            e += f'<clipPath id="{k}-{cl}-tc"><path d="{d}"/></clipPath><g clip-path="url(#{k}-{cl}-tc)">' + circ(tipp[0], tipp[1], h * .36, tip) + '</g>'
        if inner:
            ib1 = (bx - px * w * .26 + ux * 6, by - py * w * .26 + uy * 6); ib2 = (bx + px * w * .26 + ux * 6, by + py * w * .26 + uy * 6)
            it = (bx + ux * h * .72, by + uy * h * .72)
            e += path(rtri_d(ib1, it, ib2, 6), inner)
        out += g(cl, e)
        RIG[k][cl] = [round(bx), round(by)]
    return out

# ---------------------------------------------------------------- 1 Flitz (Blaumeise)

def flitz(mood):
    k = CUR
    blue, blue_d = '#2f8cff', '#1f6fd6'
    yel, yel_d = '#ffd43b', '#f2b318'
    wht, wht_d = '#ffffff', '#e2ebf7'
    navy = '#22397a'
    out = shadow()
    # Schwanz
    tp = [(146, 194), (176, 204), (188, 220), (172, 226), (144, 214)]
    out += g('tail', sblob(k + '-t', tp, blue, blue_d, (-4, -3), .9))
    RIG[k]['tail'] = [148, 200]
    # Flügel hinter dem Körper (nur der äußere Teil ist sichtbar, beim Jubeln hoch)
    wl_ang = {'cheer': 120, 'happy': 18, 'zap': 76, 'sad': -6, 'think': 6, 'sleep': -4}.get(mood, 6)
    wr_ang = {'cheer': 120, 'happy': 104, 'zap': 76, 'sad': -6, 'think': 6, 'sleep': -4}.get(mood, 6)
    for cls, side, ang in (('wing-l', -1, wl_ang), ('wing-r', 1, wr_ang)):
        sx, sy = 120 + side * 54, 128
        wing = [(-10, -10), (8, -12), (20, 8), (22, 34), (14, 52), (2, 50), (-8, 26)]
        wing = [(x * side, y) for x, y in wing]
        wing = rot([(sx + x, sy + y) for x, y in wing], sx, sy, -side * ang)
        tipf = rot([(sx + side * x, sy + y) for x, y in [(6, 30), (20, 30), (16, 50), (4, 48)]], sx, sy, -side * ang)
        out += g(cls, sblob(f'{k}-{cls}', wing, blue, blue_d, (-4, -4), .9) + path(blob(tipf, .9), navy, ' opacity=".55"'))
        RIG[k][cls] = [sx, sy]
    # Füße
    feet = ''
    for x in (104, 136):
        feet += capsule(x, 206, x, 219, 7, '#5f73a3') + capsule(x - 8, 220, x + 8, 220, 6.5, '#5f73a3')
    out += g('feet', feet)
    # Körper: ein rundes Ei, Kopf und Körper in einem
    bp = ellipse_pts(120, 134, 68, 80, 18, 0, lambda a: 1 + .07 * math.sin(a))
    body = sblob(k + '-b', bp, yel, yel_d, (-10, -6))
    clip = f'<clipPath id="{k}-bc"><path d="{blob(bp)}"/></clipPath>'
    cap = ellipse_pts(120, 70, 96, 58, 16)
    face = ellipse_pts(120, 112, 56, 34, 16)
    collar = [(56, 134), (90, 142), (120, 145), (150, 142), (184, 134), (184, 144), (150, 152), (120, 155), (90, 152), (56, 144)]
    inner = sblob(k + '-cap', cap, blue, blue_d, (-8, -6)) + path(blob(collar, .9), navy) + sblob(k + '-fc', face, wht, wht_d, (-5, -5))
    body += clip + f'<g clip-path="url(#{k}-bc)">{inner}</g>' + gloss(86, 80, 15, 7, -35, .32)
    out += g('body', body)
    RIG[k]['body'] = [120, 214]
    # Schopf
    crest = sblob(k + '-cr', [(106, 60), (108, 40), (118, 26), (124, 38), (134, 28), (138, 44), (134, 62)], blue, blue_d, (-3, -3), .9)
    out += g('crest', crest)
    RIG[k]['crest'] = [120, 60]
    # Gesicht
    L, R = (98, 106), (142, 106)
    ex, ey_ = eyes(mood, L, R, 11.5, 12.5, 12, look=(1, 1), bead=True)
    head = ex + ey_
    head += brows(mood, (L[0], L[1] - 22), (R[0], R[1] - 22), 8, navy)
    head += blush(L, R, 17, 7.5, mood not in ('sad', 'zap'))
    beak_col, beak_d = '#ff9a1f', '#e47b0c'
    if mood in ('happy', 'cheer', 'zap'):
        up = rtri_d((107, 116), (133, 116), (120, 126), 4.5)
        low = rtri_d((110, 128), (130, 128), (120, 140), 4.5)
        mo = path(ell_d(120, 128, 10, 6.5), '#7a2a22') + path(low, beak_d) + path(up, beak_col)
    elif mood == 'sad':
        mo = path(rtri_d((109, 120), (131, 120), (120, 132), 4.5), beak_col)
    else:
        mo = path(rtri_d((107, 116), (133, 116), (120, 132), 4.5), beak_col) + line("M110 122Q120 126 130 122", beak_d, 2)
    head += g('mo', mo)
    head += g('mo-talk', path(ell_d(120, 128, 9, 6), '#7a2a22') + path(rtri_d((110, 130), (130, 130), (120, 141), 4.5), beak_d) + path(rtri_d((107, 114), (133, 114), (120, 124), 4.5), beak_col), ' opacity="0"')
    out += g('head', head)
    RIG[k]['head'] = [120, 150]
    RIG[k]['pupils'] = [120, 106]
    if mood == 'sad': out += sad_tear(154, 120)
    out += mood_fx(mood, 120, 82)
    return out

def ell_d(cx, cy, rx, ry): return blob(ellipse_pts(cx, cy, rx, ry, 12))

# ---------------------------------------------------------------- 2 Bär Waldpost

def baer(mood):
    c = dict(base='#c8844a', shade='#a96a35', shade_d='#7a4a24', belly='#f2cf9f', belly_d='#e2b980', paw='#a96a35', paw_d='#8a5427')
    hx, hy, hr = 120, 90, 60
    two_hand = mood in ('idle', 'blink', 'think', 'sad', 'sleep')
    def paper(m, c, pl, pr_):
        if two_hand:
            top = 150 if m != 'sleep' else 160
            x0, x1 = 74, 166
            tilt = -3 if m != 'sad' else 4
            pts = [(x0, top + 2), (120, top + 6), (x1, top), (x1 + 2, top + 54), (120, top + 60), (x0 - 2, top + 56)]
            pg = path(blob(pts, .25), '#e9e1cc') + path(blob(off(pts, 0, -4), .25), '#fbf6e8')
            # Kopfzeile + Linien + Bild
            lines_ = ''.join(line(f"M{f(x0 + 10)} {f(top + 18 + i * 8)}L{f(x0 + 40)} {f(top + 18 + i * 8)}", '#c9c0a8', 3) for i in range(4))
            lines_ += ''.join(line(f"M{f(126)} {f(top + 34 + i * 8)}L{f(x1 - 10)} {f(top + 34 + i * 8)}", '#c9c0a8', 3) for i in range(2))
            pic = path(rrect_d(126, top + 12, 30, 16, 4), '#9fd6ff') + path(blob([(126, top + 28), (136, top + 18), (146, top + 26), (156, top + 20), (156, top + 28)], .6), '#79c45a')
            head_ = path(rrect_d(x0 + 8, top + 6, 36, 6, 3), '#5b4636')
            fold = line(f"M120 {f(top + 6)}L120 {f(top + 58)}", '#d6cdb5', 2.5)
            inner = pg + head_ + lines_ + pic + fold
            RIG[CUR]['paper'] = [120, top + 40]
            return g('paper', f'<g transform="rotate({tilt} 120 {top + 30})">{inner}</g>'), True
        return '', False
    def arm_o(m, la, ra):
        if two_hand: return (-28, -28) if m != 'think' else (-28, -150)
        return la, ra
    def ears(m, c): return round_ears(c, hx, hy, hr, 44, 19, '#e8a982', droop=8 if m == 'sad' else 0)
    def snout(m, c):
        return sell(CUR + '-mz', 120, 118, 27, 20, '#f2cf9f', '#e2b980', (-4, -4)) + nose(120, 109, 17, 11)
    def head_extra(m, c):
        # kleine Mütze? Nein: Zeitungsbote mit Schirmmütze
        k = CUR
        crown = [(70, 66), (74, 44), (96, 30), (120, 27), (146, 30), (168, 44), (172, 66), (120, 60)]
        cap = sblob(k + '-cap', crown, '#3f6fd8', '#2d55b0', (-6, -4), .9)
        cap += path(blob([(76, 62), (120, 56), (164, 62), (162, 72), (120, 76), (78, 72)], .9), '#2d55b0')
        cap += circ(120, 28, 6, '#2d55b0') + path(rrect_d(100, 44, 40, 9, 4.5), '#ffd43b')
        return g('hat', cap)
    P = dict(head=(hx, hy, hr), body=(126, 214, 56), eyes_at=((99, 92), (141, 92)), mouth_at=(120, 124), mouth_w=10,
             ears=ears, snout=snout, front=paper, arm_override=arm_o, head_extra=head_extra, arm_len=38, arm_w=22)
    return mammal(mood, c, P)

# ---------------------------------------------------------------- 3 Prof. Fuchs

def fuchs(mood):
    c = dict(base='#ff8a1f', shade='#e56f0a', shade_d='#9a4a10', belly='#fff3e2', belly_d='#f3dcc0', paw='#5a3a2e', paw_d='#3f281f', brow='#9a4a10')
    hx, hy, hr = 120, 92, 58
    def tail(m, c):
        k = CUR
        wag = {'happy': -12, 'cheer': -18, 'sad': 14}.get(m, 0)
        tp = [(150, 200), (176, 168), (204, 140), (218, 150), (214, 186), (192, 210), (164, 216)]
        tp = rot(tp, 150, 204, wag)
        t = sblob(k + '-t', tp, c['base'], c['shade'], (-6, -5), .95)
        tip = rot([(204, 140), (218, 150), (214, 166), (198, 160), (196, 146)], 150, 204, wag)
        t += f'<clipPath id="{k}-tc"><path d="{blob(tp, .95)}"/></clipPath><g clip-path="url(#{k}-tc)">' + path(blob(off(tip, 0, -2), .9), '#fff3e2') + path(blob(ellipse_pts(*rot([(214, 142)], 150, 204, wag)[0], 22, 22, 10)), '#fff3e2') + '</g>'
        RIG[k]['tail'] = [152, 204]
        return t
    def ears(m, c): return tri_ears(c, hx, hy, hr, 40, 44, 36, inner='#5a3a2e', droop=10 if m == 'sad' else 0)
    def face(m, c):
        # weiße Wangen (runde Dreiecke nach unten)
        k = CUR
        cheeks = path(blob([(66, 98), (96, 104), (120, 118), (144, 104), (174, 98), (168, 124), (146, 146), (120, 152), (94, 146), (72, 124)], .9), c['belly'])
        return f'<clipPath id="{k}-fc"><path d="{blob(ellipse_pts(hx, hy, hr, hr, 16))}"/></clipPath><g clip-path="url(#{k}-fc)">{cheeks}</g>'
    def snout(m, c): return nose(120, 115, 15, 10)
    def head_extra(m, c):
        # runde Brille
        L, R = (100, 96), (140, 96)
        gl = ''
        for x, y in (L, R):
            gl += circ(x, y, 17, '#ffffff', ' opacity=".18"') + f'<circle cx="{x}" cy="{y}" r="17" fill="none" stroke="#3b2c4d" stroke-width="4.5"/>'
        gl += line("M117 95Q120 91 123 95", '#3b2c4d', 4) + line("M83 92L68 88", '#3b2c4d', 4) + line("M157 92L172 88", '#3b2c4d', 4)
        RIG[CUR]['glasses'] = [120, 96]
        return g('glasses', gl)
    def body_extra(m, c):
        # Fliege
        bt = path(rtri_d((120, 134), (100, 124), (100, 146), 5), '#2f5bd3') + path(rtri_d((120, 134), (140, 124), (140, 146), 5), '#2f5bd3') + circ(120, 135, 6, '#2449ad')
        return bt
    P = dict(head=(hx, hy, hr), body=(126, 214, 50), eyes_at=((100, 96), (140, 96)), mouth_at=(120, 126), mouth_w=9,
             ears=ears, face=face, snout=snout, head_extra=head_extra, tail=tail, body_extra=body_extra, eye_rx=12, eye_ry=14, pupil=8.5)
    return mammal(mood, c, P)

# ---------------------------------------------------------------- 4 Nuss (Eichhörnchen)

def acorn(x, y, s=1.0, rotd=0):
    nut = rot(ellipse_pts(x, y + 5 * s, 10 * s, 12 * s, 12), x, y, rotd)
    capp = rot([(x - 13 * s, y - 1 * s), (x, y - 10 * s), (x + 13 * s, y - 1 * s), (x + 11 * s, y + 3 * s), (x - 11 * s, y + 3 * s)], x, y, rotd)
    stem = rot([(x - 1.5 * s, y - 10 * s), (x + 1.5 * s, y - 10 * s), (x + 3 * s, y - 16 * s), (x, y - 16 * s)], x, y, rotd)
    return path(blob(nut), '#d98b3a') + path(blob(off(nut, -2, -2)), '#eba04f') + path(blob(capp, .7), '#8a5a33') + path(blob(stem, .5), '#6b4426')

def nuss(mood):
    c = dict(base='#d9622b', shade='#b84d1d', shade_d='#7a3412', belly='#ffe3c2', belly_d='#f3cfa4', paw='#b84d1d', paw_d='#963f18')
    hx, hy, hr = 120, 94, 56
    def tail(m, c):
        k = CUR
        wag = {'happy': -6, 'cheer': -10, 'sad': 10}.get(m, 0)
        tp = [(146, 210), (178, 200), (204, 168), (210, 122), (196, 84), (170, 70), (150, 84), (160, 104), (180, 112), (184, 146), (170, 180), (150, 190)]
        tp = rot(tp, 150, 206, wag)
        t = sblob(k + '-t', tp, c['base'], c['shade'], (-8, -6), 1.0)
        t += path(blob(rot([(176, 88), (192, 96), (196, 118), (186, 108), (172, 98)], 150, 206, wag), .9), '#f08a52', ' opacity=".7"')
        RIG[k]['tail'] = [150, 206]
        return t
    def ears(m, c):
        e = tri_ears(c, hx, hy, hr, 34, 38, 28, inner='#ffb59a', droop=10 if m == 'sad' else 0, tilt=6)
        return e
    def snout(m, c):
        s = sell(CUR + '-mz', 120, 120, 22, 15, '#ffe3c2', '#f3cfa4', (-3, -3)) + nose(120, 112, 13, 9, '#5a2a1a')
        if m in ('idle', 'blink', 'think', 'sleep'):
            s += path(rrect_d(115, 129, 10, 9, 3), '#ffffff')
        return s
    def front(m, c, pl, pr_):
        if m in ('idle', 'blink', 'sad', 'sleep'):
            RIG[CUR]['prop'] = [120, 168]
            return g('prop', acorn(120, 166, 1.25)), False
        if m == 'think':
            return g('prop', acorn(pl[0] + 4, pl[1] - 8, 1.1, -10)), False
        if m in ('happy', 'cheer', 'zap'):
            x, y = pr_
            return g('prop', acorn(x, y - 14, 1.1, 15)), False
        return '', False
    def arm_o(m, la, ra):
        if m in ('idle', 'blink', 'sad', 'sleep'): return (-34, -34)
        return la, ra
    P = dict(head=(hx, hy, hr), body=(126, 214, 46), eyes_at=((100, 96), (140, 96)), mouth_at=(120, 127), mouth_w=8,
             ears=ears, snout=snout, tail=tail, front=front, arm_override=arm_o, arm_len=32, arm_w=18, feet_w=17)
    return mammal(mood, c, P)

# ---------------------------------------------------------------- 5 Bruno (Biber, Forscher mit Helm)

def bruno(mood):
    c = dict(base='#8f5a3b', shade='#74462d', shade_d='#4f2e1b', belly='#d9ab83', belly_d='#c4946b', paw='#5c3a26', paw_d='#46291a')
    hx, hy, hr = 120, 92, 58
    def tail(m, c):
        k = CUR
        d = rrect_d(138, 182, 70, 34, 16)
        t = path(d, '#5b4a6b') + f'<clipPath id="{k}-tc"><path d="{d}"/></clipPath><g clip-path="url(#{k}-tc)">'
        for i in range(5):
            t += line(f"M{146 + i * 13} 182L{140 + i * 13} 216", '#7a688c', 3)
        t += line("M138 196L208 192", '#7a688c', 3) + '</g>'
        RIG[k]['tail'] = [146, 200]
        return t
    def ears(m, c): return round_ears(c, hx, hy, hr, 58, 13, '#c4946b', droop=8 if m == 'sad' else 0)
    def snout(m, c):
        s = sell(CUR + '-mz', 120, 118, 28, 18, '#d9ab83', '#c4946b', (-4, -4)) + nose(120, 108, 18, 11)
        # Zähne (orange, groß)
        if m not in ('zap',):
            s += path(rrect_d(110, 128, 9.5, 14, 3), '#ffb347') + path(rrect_d(120.5, 128, 9.5, 14, 3), '#ffb347') + line("M115 130L115 140", '#ffffff', 2, ' opacity=".6"')
        return s
    def head_extra(m, c):
        hel = path(blob([(64, 74), (72, 46), (96, 30), (144, 30), (168, 46), (176, 74), (164, 70), (120, 64), (76, 70)], .9), '#ffc93c')
        hel += path(blob([(72, 66), (120, 58), (168, 66), (178, 76), (120, 70), (62, 76)], .9), '#f2a81d')
        hel += path(rrect_d(114, 28, 12, 34, 6), '#f2a81d') + gloss(90, 44, 10, 5, -30, .45)
        return g('helmet', hel)
    def front(m, c, pl, pr_):
        if m in ('idle', 'blink', 'think', 'sad', 'sleep'):
            # Bauplan-Rolle in der linken Hand
            x, y = pl
            lupe = capsule(x, y, x - 6, y + 16, 7, '#5b4a6b') + circ(x + 6, y - 14, 15, '#5b4a6b') + circ(x + 6, y - 14, 10.5, '#bfe8ff') + gloss(x + 2, y - 18, 4, 2.5, -35, .8)
            return g('prop', lupe), False
        return '', False
    P = dict(head=(hx, hy, hr), body=(126, 214, 54), eyes_at=((99, 94), (141, 94)), mouth_at=(120, 125), mouth_w=9,
             ears=ears, snout=snout, tail=tail, head_extra=head_extra, front=front, eye_rx=12.5, eye_ry=14.5, pupil=9)
    return mammal(mood, c, P)

# ---------------------------------------------------------------- 6 Otti (Otter, Englisch, Teetasse)

def teacup(x, y, s=1.0):
    cup = path(blob([(x - 15 * s, y - 10 * s), (x + 15 * s, y - 10 * s), (x + 12 * s, y + 8 * s), (x + 6 * s, y + 12 * s), (x - 6 * s, y + 12 * s), (x - 12 * s, y + 8 * s)], .6), '#ffffff')
    cup += path(rrect_d(x - 14 * s, y - 4 * s, 28 * s, 5 * s, 2 * s), '#2f6ee6')
    cup += f'<circle cx="{f(x + 16 * s)}" cy="{f(y - 1 * s)}" r="{f(6 * s)}" fill="none" stroke="#ffffff" stroke-width="{f(3.5 * s)}"/>'
    cup += ell(x, y - 10 * s, 14 * s, 3.5 * s, '#b5763d') + ell(x, y + 13 * s, 21 * s, 4 * s, '#e8eef6')
    steam = line(f"M{f(x - 4 * s)} {f(y - 18 * s)}Q{f(x - 9 * s)} {f(y - 24 * s)} {f(x - 4 * s)} {f(y - 30 * s)}", '#ffffff', 3, ' opacity=".8"')
    return cup + steam

def otti(mood):
    c = dict(base='#8b6a55', shade='#715442', shade_d='#4d372a', belly='#f2e2cf', belly_d='#e2ccb3', paw='#5e4536', paw_d='#46332a')
    hx, hy, hr = 120, 94, 56
    def tail(m, c):
        k = CUR
        tp = [(144, 206), (176, 204), (204, 190), (212, 196), (194, 214), (160, 222), (140, 218)]
        RIG[k]['tail'] = [146, 210]
        return sblob(k + '-t', tp, c['base'], c['shade'], (-4, -4), .9)
    def ears(m, c): return round_ears(c, hx, hy, hr, 66, 12, '#c9a68c', droop=8 if m == 'sad' else 0)
    def mask(m, c):
        k = CUR
        face = path(blob([(70, 104), (96, 92), (120, 98), (144, 92), (170, 104), (166, 132), (146, 150), (120, 154), (94, 150), (74, 132)], .95), '#f2e2cf')
        return f'<clipPath id="{k}-fc"><path d="{blob(ellipse_pts(hx, hy, hr, hr, 16))}"/></clipPath><g clip-path="url(#{k}-fc)">{face}</g>'
    def snout(m, c):
        s = sell(CUR + '-mz', 120, 120, 24, 15, '#fff6ea', '#eadac6', (-3, -3)) + nose(120, 112, 18, 11)
        for side in (-1, 1):
            for dy in (-2, 4):
                s += line(f"M{f(120 + side * 25)} {f(121 + dy)}L{f(120 + side * 37)} {f(119 + dy * 1.6)}", '#d9c4ae', 1.8)
        return s
    def front(m, c, pl, pr_):
        if m in ('idle', 'blink', 'sad', 'sleep'):
            RIG[CUR]['prop'] = [120, 170]
            return g('prop', teacup(120, 170, 1.05)), False
        if m in ('think',):
            return g('prop', teacup(pl[0] + 6, pl[1] - 6, .85)), False
        if m in ('happy', 'cheer', 'zap'):
            return g('prop', teacup(pr_[0], pr_[1] - 14, .85)), False
        return '', False
    def arm_o(m, la, ra):
        if m in ('idle', 'blink', 'sad', 'sleep'): return (-36, -36)
        return la, ra
    P = dict(head=(hx, hy, hr), body=(124, 214, 48), eyes_at=((100, 98), (140, 98)), mouth_at=(120, 128), mouth_w=8.5,
             ears=ears, mask=mask, snout=snout, tail=tail, front=front, arm_override=arm_o, eye_rx=12, eye_ry=13.5, pupil=9, arm_len=32, arm_w=18)
    return mammal(mood, c, P)

# ---------------------------------------------------------------- 7 Rocco (Waschbär, Spiele)

def die(x, y, s=1.0, rotd=0):
    d = rrect_d(x - 14 * s, y - 14 * s, 28 * s, 28 * s, 7 * s)
    out = f'<g transform="rotate({rotd} {f(x)} {f(y)})">' + path(d, '#e8434b') + path(rrect_d(x - 14 * s, y - 14 * s, 25 * s, 25 * s, 7 * s), '#ff5a62')
    for px, py in ((-7, -7), (0, 0), (7, 7)):
        out += circ(x + px * s - 1.5 * s, y + py * s - 1.5 * s, 2.8 * s, '#ffffff')
    return out + '</g>'

def rocco(mood):
    c = dict(base='#8d98b4', shade='#717d9b', shade_d='#3e4559', belly='#e9edf6', belly_d='#d4dbea', paw='#3e4559', paw_d='#2c3242', brow='#3e4559')
    hx, hy, hr = 120, 92, 58
    def tail(m, c):
        k = CUR
        wag = {'happy': -10, 'cheer': -16, 'sad': 12}.get(m, 0)
        tp = rot([(146, 206), (170, 196), (194, 170), (206, 140), (216, 150), (208, 186), (184, 212), (156, 218)], 148, 210, wag)
        t = sblob(k + '-t', tp, c['base'], c['shade'], (-5, -4), .95)
        t += f'<clipPath id="{k}-tc"><path d="{blob(tp, .95)}"/></clipPath><g clip-path="url(#{k}-tc)">'
        for i, (a, b) in enumerate([((168, 180), (200, 196)), ((182, 158), (214, 172)), ((150, 196), (178, 214))]):
            pa, pb = rot([a, b], 148, 210, wag)
            t += capsule(pa[0], pa[1], pb[0], pb[1], 10, '#3e4559')
        t += '</g>'
        RIG[k]['tail'] = [148, 210]
        return t
    def ears(m, c): return tri_ears(c, hx, hy, hr, 44, 32, 30, inner='#3e4559', droop=10 if m == 'sad' else 0, tilt=4)
    def mask(m, c):
        k = CUR
        light = path(blob([(64, 84), (120, 70), (176, 84), (170, 128), (120, 152), (70, 128)], .95), '#e9edf6')
        band = path(blob([(66, 100), (96, 82), (120, 96), (144, 82), (174, 100), (166, 116), (144, 112), (120, 108), (96, 112), (74, 116)], .9), '#3e4559')
        stripe = path(rrect_d(115, 40, 10, 50, 5), '#717d9b')
        return f'<clipPath id="{k}-fc"><path d="{blob(ellipse_pts(hx, hy, hr, hr, 16))}"/></clipPath><g clip-path="url(#{k}-fc)">{light}{stripe}{band}</g>'
    def snout(m, c): return sell(CUR + '-mz', 120, 122, 20, 13, '#ffffff', '#e2e7f2', (-3, -3)) + nose(120, 116, 15, 10)
    def front(m, c, pl, pr_):
        if m in ('idle', 'blink', 'sad', 'sleep', 'think'):
            x, y = pl
            return g('prop', die(x + 4, y - 8, .95, -12)), False
        x, y = pr_
        return g('prop', die(x, y - 16, .9, 20)), False
    P = dict(head=(hx, hy, hr), body=(126, 214, 50), eyes_at=((99, 98), (141, 98)), mouth_at=(120, 130), mouth_w=8.5,
             ears=ears, mask=mask, snout=snout, tail=tail, front=front, eye_rx=11.5, eye_ry=13, pupil=8.5)
    return mammal(mood, c, P)

# ---------------------------------------------------------------- 8 Tilda (Schildkröte, Wiederholen)

def tilda(mood):
    c = dict(base='#7fd18b', shade='#5fb86d', shade_d='#3b7d47', belly='#fbe7a8', belly_d='#efd486', paw='#5fb86d', paw_d='#4a9a57', brow='#3b7d47')
    hx, hy, hr = 120, 88, 54
    def tail(m, c):
        # Panzer hinter dem Körper (sichtbar als großer runder Rand links/rechts)
        k = CUR
        sp = ellipse_pts(120, 168, 74, 56, 18)
        t = sblob(k + '-sh', sp, '#e8963c', '#c97a22', (-8, -6))
        t += f'<clipPath id="{k}-shc"><path d="{blob(sp)}"/></clipPath><g clip-path="url(#{k}-shc)">'
        for cx, cy in ((64, 146), (176, 146), (60, 186), (180, 186), (120, 120)):
            t += path(blob(ellipse_pts(cx, cy, 16, 14, 6)), '#f4b65e')
        t += '</g>'
        RIG[k]['tail'] = [120, 210]
        return t
    def body_extra(m, c):
        k = CUR
        # Bauchpanzer-Linien
        return line("M96 176L144 176", '#efd486', 3) + line("M100 194L140 194", '#efd486', 3)
    def head_extra(m, c):
        # Schal
        sc = path(blob([(80, 134), (120, 144), (160, 134), (162, 148), (120, 158), (78, 148)], .9), '#ff5d73')
        sc += path(rrect_d(138, 146, 16, 30, 7), '#e8475f')
        return g('scarf', sc)
    P = dict(head=(hx, hy, hr), body=(128, 214, 46), eyes_at=((100, 90), (140, 90)), mouth_at=(120, 117), mouth_w=11,
             tail=tail, body_extra=body_extra, head_extra=head_extra, eye_rx=12.5, eye_ry=14, pupil=9, arm_len=32, arm_w=20, feet_w=18)
    return mammal(mood, c, P)

# ---------------------------------------------------------------- 9 Hoppel (Hase, Hören, Kopfhörer)

def hoppel(mood):
    c = dict(base='#f3d9b8', shade='#e0bf98', shade_d='#a37b52', belly='#ffffff', belly_d='#f1e9df', paw='#e0bf98', paw_d='#c9a57c', brow='#a37b52')
    hx, hy, hr = 120, 110, 52
    def ears(m, c):
        k = CUR; out = ''
        droop = 34 if m == 'sad' else (8 if m == 'sleep' else 0)
        perk = -6 if m in ('zap', 'cheer') else 0
        for side, cl in ((-1, 'ear-l'), (1, 'ear-r')):
            bx, by = hx + side * 22, hy - 44
            ang = side * (10 + droop + perk) if not (m == 'think' and side == 1) else 48
            pts = rot([(bx - 13, by + 6), (bx - 15, by - 34), (bx - 8, by - 60), (bx, by - 66), (bx + 8, by - 60), (bx + 15, by - 34), (bx + 13, by + 6)], bx, by, ang)
            inner = rot([(bx - 6, by - 6), (bx - 8, by - 34), (bx - 3, by - 54), (bx + 3, by - 54), (bx + 8, by - 34), (bx + 6, by - 6)], bx, by, ang)
            out += g(cl, sblob(f'{k}-{cl}', pts, c['base'], c['shade'], (-4, -3), .95) + path(blob(inner, .95), '#ffb7c5'))
            RIG[k][cl] = [bx, by]
        return out
    def snout(m, c):
        s = sell(CUR + '-mz', 120, 136, 20, 13, '#ffffff', '#efe6dc', (-3, -3))
        s += path(rtri_d((112, 127), (128, 127), (120, 135), 4), '#ff8fa6')
        return s
    def head_extra(m, c):
        k = CUR
        band = f'<path d="M72 104Q72 52 120 50Q168 52 168 104" fill="none" stroke="#2f7cf6" stroke-width="9" stroke-linecap="round"/>'
        cups = path(rrect_d(60, 94, 20, 34, 10), '#2f7cf6') + path(rrect_d(160, 94, 20, 34, 10), '#2f7cf6') + path(rrect_d(64, 100, 9, 22, 4.5), '#8cc2ff') + path(rrect_d(167, 100, 9, 22, 4.5), '#8cc2ff')
        return g('phones', band + cups)
    P = dict(head=(hx, hy, hr), body=(140, 214, 44), eyes_at=((101, 112), (139, 112)), mouth_at=(120, 143), mouth_w=8,
             ears=ears, snout=snout, head_extra=head_extra, eye_rx=12, eye_ry=14, pupil=9, arm_len=30, arm_w=17, feet_w=21)
    return mammal(mood, c, P)

CAST = {
    'flitz': ('flitz', flitz), 'baer': ('char-baer', baer), 'fuchs': ('char-fuchs', fuchs), 'nuss': ('char-nuss', nuss),
    'bruno': ('char-bruno', bruno), 'otti': ('char-otti', otti), 'rocco': ('char-rocco', rocco), 'tilda': ('char-tilda', tilda),
    'hoppel': ('char-hoppel', hoppel),
}

def main():
    global CUR
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    only = sys.argv[2:] or list(CAST)
    for key in only:
        prefix, fn = CAST[key]
        for m in MOODS:
            CUR = key
            RIG.setdefault(key, {})
            body = fn(m)
            save(out, prefix, m, body)
    here = os.path.dirname(os.path.abspath(__file__))
    old = json.load(open(os.path.join(here, 'rig_v4.json'))) if os.path.exists(os.path.join(here, 'rig_v4.json')) else {}
    old.update(RIG)
    json.dump(old, open(os.path.join(here, 'rig_v4.json'), 'w'), indent=1)
    print('ok', len(only), 'Figuren')

if __name__ == '__main__':
    main()
