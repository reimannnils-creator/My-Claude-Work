"""chars_v6.py – Figuren v6 im Duolingo-App-Stil (eigene Figuren, keine Duolingo-Figuren).

Regeln (aus 54 Screenshots + Skill duolingo-character-style):
  * nur runde Formen, KEINE Umrisse, flache Farben; je Material Grundton + Lichtton (Maske/Bauch) + dunkler Ton nur für Detail-Linien
  * große Gesichtsmaske im Lichtton, große weiße Augen mit großer Pupille oben (#4B4B4B) und weißem Glanzpunkt
  * Dreiviertelansicht nach rechts (zur Sprechblase), ferne Gliedmaßen eine Stufe dunkler und dahinter
  * Füße als kleine Kapseln; kein Bodenschatten in der Datei (zeichnet die App in Theme.swan)
Teile-Vertrag (MascotView): tail · arm-l (fern) · feet · body · spikes · head{ear/ear-l/ear-r · face · eyes · pupils · eyes-closed · brows · mo · mo-talk}
  · arm-r (nah) · prop/paper/glasses/phones/helmet · fx. Drehpunkte → rig_v6.json → make_rig_swift.py → MascotRig.swift.
Aufruf: python3 -I tools/art/chars_v6.py OUTDIR [figur …]
"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo6 import *

INK = '#4B4B4B'
WHITE = '#FFFFFF'
MOUTH = '#B03A3A'
TONGUE = '#F15A5A'
TEAR = '#84D8FF'
FX_GOLD = '#FFC800'
FX_CYAN = '#3CFEFE'
GROUND = 210

def path_bbox(items):
    """Grobe Hülle aller Koordinaten in den d-Attributen (für Drehpunkte)."""
    import re
    xs, ys = [], []
    for it in items:
        mm = re.search(r' d="([^"]+)"', it)
        if not mm:
            continue
        nums = [float(v) for v in re.findall(r'-?\d+(?:\.\d+)?', re.sub(r'A[^A-Za-z]*?(?=[ML]|Z|$)', ' ', mm.group(1)))]
        xs += nums[0::2]
        ys += nums[1::2]
    if not xs:
        return None
    return min(xs), min(ys), max(xs), max(ys)

def fill(d, c, op=None):
    o = f' opacity="{op}"' if op is not None else ''
    return f'<path d="{d}" fill="{c}"{o}/>'

def stroke(d, c, w, op=None):
    o = f' opacity="{op}"' if op is not None else ''
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"{o}/>'

class Fig:
    def __init__(self, name):
        self.name = name
        self.layers = []          # (cls, [inner], attrs)
        self.pivots = {}

    def add(self, cls, items, pivot=None, hidden=False):
        if not items:
            return
        attrs = ' opacity="0"' if hidden else ''
        self.layers.append((cls, items, attrs))
        if pivot:
            self.pivots[cls] = pivot

    def nest(self, cls, children, pivot=None):
        """Gruppe mit Untergruppen: children = [(cls, items, hidden)]."""
        inner = []
        for c, it, hid in children:
            if not it:
                continue
            a = ' opacity="0"' if hid else ''
            inner.append(f'<g class="{c}"{a}>' + ''.join(it) + '</g>')
        self.layers.append((cls, inner, ''))
        if pivot:
            self.pivots[cls] = pivot

    def svg(self):
        body = ''.join(f'<g class="{c}"{a}>' + ''.join(it) + '</g>' for c, it, a in self.layers)
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">{body}</svg>'

# ---------------------------------------------------------------- Augen und Münder (gemeinsam)

def eye_open(cx, cy, w, h, look, mask, lid=None, cheek=None, pupil=(0.5, 0.6), small=False, shine=True):
    """Weißes Auge (runde Pille), Pupille oben in Blickrichtung. lid=(außen, innen) schneidet oben ab (Maskenfarbe),
    cheek=(außen, innen) schneidet unten ab. Rückgabe: (augen-weiß+schnitte, pupille)."""
    white = [fill(rrect(cx - w / 2, cy - h / 2, w, h, min(w, h) * 0.47), WHITE)]
    pw, ph = w * pupil[0], h * pupil[1]
    if small:
        pw, ph = pw * 0.7, ph * 0.7
    lx, ly = look
    px = cx + lx * w * 0.16
    py = cy - h / 2 + ph / 2 + h * 0.12 + ly * h * 0.1
    px = max(cx - w / 2 + pw / 2 + 1, min(cx + w / 2 - pw / 2 - 1, px))
    pup = [fill(rrect(px - pw / 2, py - ph / 2, pw, ph, min(pw, ph) * 0.49), INK)]
    if shine:
        pup.append(fill(circle(px - pw * 0.18, py - ph * 0.22, max(1.6, pw * 0.2)), WHITE))
    cuts = []
    x0, x1 = cx - w / 2 - 1, cx + w / 2 + 1
    if lid:
        o, i = lid   # o = linke Kante, i = rechte Kante (relativ zur Augenmitte)
        cuts.append(fill(line([(x0, cy - h / 2 - 2), (x1, cy - h / 2 - 2), (x1, cy + i), (x0, cy + o)]) + 'Z', mask))
    if cheek:
        o, i = cheek
        cuts.append(fill(line([(x0, cy + o), (x1, cy + i), (x1, cy + h / 2 + 2), (x0, cy + h / 2 + 2)]) + 'Z', mask))
    return white, pup, cuts

def eye_closed(cx, cy, w, kind, color, sw):
    if kind == 'happy':
        return stroke(curve((cx - w * 0.45, cy + 3), (cx, cy - w * 0.55), (cx + w * 0.45, cy + 3)), color, sw)
    if kind == 'squeeze':
        return stroke(line([(cx - w * 0.42, cy - w * 0.36), (cx + w * 0.3, cy), (cx - w * 0.42, cy + w * 0.36)]), color, sw)
    if kind == 'squeeze-r':
        return stroke(line([(cx + w * 0.42, cy - w * 0.36), (cx - w * 0.3, cy), (cx + w * 0.42, cy + w * 0.36)]), color, sw)
    # ruhig: nach unten hängender Bogen
    return stroke(curve((cx - w * 0.45, cy), (cx, cy + w * 0.42), (cx + w * 0.45, cy)), color, sw)

# ---------------------------------------------------------------- Stimmungen

MOODS = {
    'idle':  dict(eyes='open', look=(0.9, 0), mouth='smile', arms='rest'),
    'blink': dict(eyes='closed', look=(0.9, 0), mouth='smile', arms='rest'),
    'happy': dict(eyes='happy', look=(0.9, -0.2), mouth='grin', arms='half'),
    'cheer': dict(eyes='squeeze', look=(0, 0), mouth='laugh', arms='up', fx='sparkle', bristle=1),
    'sad':   dict(eyes='sad', look=(0.4, 1.4), mouth='frown', arms='low', fx='tear'),
    'think': dict(eyes='think', look=(1.0, -1.0), mouth='hmm', arms='chin', fx='dots'),
    'sleep': dict(eyes='calm', look=(0, 0), mouth='small', arms='rest', fx='zzz', slump=1),
    'zap':   dict(eyes='wide', look=(0.3, 0), mouth='o', arms='spread', fx='bolts', bristle=2),
}

def eyes_for(m, specs, mask, feature, sw):
    """specs = [(cx, cy, w, h), …] (nah, fern). Gibt eyes, pupils, closed, brows zurück."""
    eyes, pupils, closed, brows = [], [], [], []
    kind = m['eyes']
    for i, (cx, cy, w, h) in enumerate(specs):
        closed.append(eye_closed(cx, cy + h * 0.1, w * 1.05, 'calm', feature, sw))
        if kind in ('closed', 'calm'):
            eyes.append(eye_closed(cx, cy + h * 0.1, w * 1.05, 'calm', feature, sw))
            continue
        if kind == 'squeeze':
            eyes.append(eye_closed(cx, cy, w, 'squeeze' if i == 0 else 'squeeze-r', feature, sw))
            continue
        lid = cheek = None
        small = False
        if kind == 'happy':
            cheek = (h * 0.18, h * 0.12)
        elif kind == 'sad':
            lid = (-h * 0.05, -h * 0.42) if i == 0 else (-h * 0.42, -h * 0.05)
        elif kind == 'think':
            lid = (-h * 0.3, -h * 0.3)
        elif kind == 'wide':
            small = True
        wt, pp, cuts = eye_open(cx, cy, w, h, m['look'], mask, lid=lid, cheek=cheek, small=small)
        eyes += wt
        pupils += pp
        brows += cuts
    return eyes, pupils, closed, brows

def fx_for(m, anchor, color_main, eye=None):
    """Effekte: Funkeln, Träne, Punkte, Zzz, Blitze. anchor = (x, y) neben dem Kopf."""
    x, y = anchor
    k = m.get('fx')
    out = []
    if k == 'sparkle':
        out += [fill(star4(x + 6, y - 10, 13), FX_GOLD), fill(star4(x - 150, y + 6, 10), FX_GOLD), fill(star4(x - 6, y + 46, 7), FX_GOLD)]
    elif k == 'tear':
        ex, ey = eye if eye else (x - 60, y + 40)
        out += [fill(tri((ex, ey), (ex - 6.5, ey + 16), (ex + 6.5, ey + 16), 2), TEAR), fill(circle(ex, ey + 18, 7), TEAR)]
    elif k == 'dots':
        out += [fill(circle(x - 2, y - 2, 4.5), '#AFAFAF'), fill(circle(x + 10, y - 14, 6), '#AFAFAF'), fill(circle(x + 24, y - 30, 8), '#AFAFAF')]
    elif k == 'zzz':
        out += [stroke(line([(x - 6, y - 8), (x + 6, y - 8), (x - 6, y + 4), (x + 6, y + 4)]), '#84D8FF', 4),
                stroke(line([(x + 12, y - 30), (x + 26, y - 30), (x + 12, y - 16), (x + 26, y - 16)]), '#84D8FF', 4.6)]
    elif k == 'bolts':
        out += [fill(rpoly([(x - 2, y - 30), (x + 14, y - 30), (x + 6, y - 14), (x + 18, y - 14), (x - 6, y + 12), (x + 2, y - 6), (x - 10, y - 6)], 2), FX_CYAN),
                fill(rpoly([(x - 160, y - 12), (x - 148, y - 12), (x - 154, y), (x - 145, y), (x - 163, y + 20), (x - 157, y + 6), (x - 166, y + 6)], 1.6), FX_CYAN)]
    return out

# ---------------------------------------------------------------- Piks (Igel)

PIKS = dict(spike='#A56644', spikeBack='#8E5536', spikeLine='#86502F', face='#FFCBA3', shade='#F5B585',
            feature='#E99B5F', nose=INK, paw='#F5B585', pawFar='#E99B5F', ear='#F5B585', earIn='#E99B5F')

def zigzag(cx, cy, rx, ry, a0, a1, n, out, sweep, inner=4, rt=7, rv=4):
    """Stachel-Kranz entlang eines Ellipsenbogens von a0 nach a1 (Grad, SVG-Winkel), n Spitzen, Länge out,
    Spitzen um sweep Grad nach hinten gekämmt. Liefert die Punkte (Spitze, Tal abwechselnd) für rpoly."""
    pts, rad = [], []
    step = (a1 - a0) / n
    for i in range(n):
        tip_a = a0 + step * (i + 0.5)
        val_a = a0 + step * (i + 1)
        ta = math.radians(tip_a + sweep)
        pts.append((cx + (rx + out) * math.cos(ta), cy + (ry + out) * math.sin(ta)))
        rad.append(rt)
        if i < n - 1:
            va = math.radians(val_a)
            pts.append((cx + (rx - inner) * math.cos(va), cy + (ry - inner) * math.sin(va)))
            rad.append(rv)
    return pts, rad

def piks(mood):
    m = MOODS[mood]
    c = PIKS
    F = Fig('piks')
    br = m.get('bristle', 0)
    arms = m['arms']
    CX, CY, RX, RY = 112, 138, 76, 64
    # ferner Arm (hinter dem Körper, rechts)
    far = {'rest': ((168, 170), (176, 184)), 'half': ((172, 162), (196, 160)), 'up': ((172, 160), (198, 122)),
           'low': ((166, 172), (172, 186)), 'chin': ((168, 170), (176, 184)), 'spread': ((172, 164), (198, 184))}[arms]
    F.add('arm-r', [fill(capsule(far[0], far[1], 17), c['pawFar'])], pivot=far[0])
    # Stacheln: große runde Dreiecke entlang des Rückens, dahinter eine dunklere Reihe (Tiefe)
    def spike_row(cx, cy, angles, half, length, sweep, color, rt=9):
        out = []
        for a in angles:
            a0, a1 = math.radians(a - half), math.radians(a + half)
            b0 = (cx + RX * math.cos(a0), cy + RY * math.sin(a0))
            b1 = (cx + RX * math.cos(a1), cy + RY * math.sin(a1))
            am = math.radians(a + sweep)
            tip = (cx + (RX + length) * math.cos(am), cy + (RY + length) * math.sin(am))
            inner = (cx + (RX - 18) * math.cos(math.radians(a)), cy + (RY - 18) * math.sin(math.radians(a)))
            out.append(fill(rpoly([b0, tip, b1, inner], [4, rt, 4, 2]), color))
        return out
    L = 29 + br * 8
    sw = -18 + br * 10
    back_angles = [-64, -94, -124, -154, -184, -212]
    front_angles = [-48, -78, -108, -138, -168, -198, -226]
    spikes = spike_row(CX - 2, CY - 6, back_angles, 15, L + 3, sw - 2, c['spikeBack'], rt=10)
    spikes += spike_row(CX, CY, front_angles, 16, L, sw, c['spike'], rt=10)
    F.add('spikes', spikes, pivot=(CX, CY + 20))
    # Füße
    F.add('feet', [fill(rpoly([(98, 194), (124, 194), (126, 210), (96, 210)], 7), c['pawFar']),
                   fill(rpoly([(140, 194), (168, 194), (171, 211), (138, 211)], 8), c['paw'])], pivot=(134, 210))
    # Körper: Mantel unten + Bauch
    body = [fill(rpoly([(52, 150), (96, 116), (160, 118), (184, 156), (176, 198), (126, 206), (72, 200)], 30), c['spike'])]
    body.append(fill(blob([(124, 146), (160, 140), (186, 152), (192, 176), (180, 198), (150, 206), (124, 200), (114, 176)], 1.0), c['face']))
    body.append(stroke(curve((134, 172), (142, 178), (150, 171)), c['shade'], 4.4))
    body.append(stroke(curve((150, 188), (158, 194), (166, 187)), c['shade'], 4.4))
    F.add('body', body, pivot=(124, 206))
    # Kopf
    hood = [fill(ellipse(CX, CY, RX + 2, RY + 2), c['spike'])]
    hood.append(stroke(curve((70, 108), (80, 118), (72, 130)), c['spikeLine'], 4.4))
    hood.append(stroke(curve((94, 86), (102, 96), (96, 108)), c['spikeLine'], 4.4))
    hood.append(stroke(curve((64, 148), (74, 156), (68, 168)), c['spikeLine'], 4.4))
    head = []
    ear = [fill(circle(122, 80, 13), c['ear']), fill(circle(124, 82, 6.5), c['earIn'])]
    face = blob([(106, 98), (122, 80), (146, 70), (172, 73), (194, 86), (212, 100), (224, 114), (223, 130), (214, 146),
                 (198, 162), (170, 168), (140, 164), (116, 150), (103, 126)], 1.0)
    head.append(fill(face, c['face']))
    nose = [fill(ellipse(214, 118, 11, 9, -14), c['nose']), fill(circle(210, 114, 3), WHITE)]
    specs = [(146, 114, 30, 38), (180, 110, 24, 35)]
    eyes, pupils, closed, brows = eyes_for(m, specs, c['face'], c['feature'], 4.6)
    mo, mo_talk = mouth_snout(m['mouth'], c)
    F.nest('head', [('hood', hood, False), ('ear', ear, False), ('face', head + nose, False), ('eyes', eyes, False),
                    ('pupils', pupils, False), ('eyes-closed', closed, True), ('brows', brows, False), ('mo', mo, False),
                    ('mo-talk', mo_talk, True)], pivot=(140, 164))
    F.pivots['ear'] = (122, 90)
    F.pivots['pupils'] = (162, 106)
    # naher Arm (vorn, auf dem Bauch)
    near = {'rest': [(132, 164), (124, 186)], 'half': [(130, 164), (106, 166), (98, 146)], 'up': [(128, 164), (96, 156), (80, 102)],
            'low': [(132, 166), (130, 192)], 'chin': [(146, 174), (170, 176), (180, 160)], 'spread': [(130, 166), (102, 178), (88, 158)]}[arms]
    segs = [fill(capsule(near[i], near[i + 1], 18), c['paw']) for i in range(len(near) - 1)]
    segs.append(fill(circle(near[-1][0], near[-1][1], 11.5), c['paw']))
    F.add('arm-l', segs, pivot=near[0])
    F.add('fx', fx_for(m, (214, 62), c['spike'], eye=(132, 128)), pivot=(200, 70))
    return F

def mouth_snout(kind, c):
    """Mund unter der Schnauze (Dreiviertelansicht nach rechts)."""
    fe = c['feature']
    talk = [fill(blob([(188, 140), (212, 134), (206, 152), (194, 155)], 0.8), MOUTH), fill(circle(200, 149, 4), TONGUE)]
    if kind == 'smile':
        mo = [stroke(curve((186, 142), (196, 151), (209, 139)), fe, 4.2)]
    elif kind == 'grin':
        mo = [fill(blob([(184, 139), (214, 132), (207, 152), (192, 156)], 0.8), MOUTH), fill(circle(199, 150, 5), TONGUE),
              fill(rpoly([(185, 139), (213, 133), (212, 139), (187, 144)], 1.5), WHITE)]
    elif kind == 'laugh':
        mo = [fill(blob([(182, 137), (216, 129), (204, 157), (187, 159)], 0.8), MOUTH), fill(circle(195, 153, 6), TONGUE),
              fill(rpoly([(183, 137), (215, 130), (214, 136), (185, 142)], 1.5), WHITE)]
    elif kind == 'frown':
        mo = [stroke(curve((189, 149), (198, 141), (208, 147)), fe, 4.2)]
    elif kind == 'hmm':
        mo = [stroke(line([(191, 146), (206, 143)]), fe, 4.2)]
    elif kind == 'small':
        mo = [stroke(curve((192, 144), (199, 148), (206, 143)), fe, 3.8)]
    else:  # 'o'
        mo = [fill(ellipse(199, 148, 6.5, 8), MOUTH)]
    return mo, talk

# ---------------------------------------------------------------- gemeinsame Bausteine für die Tiere (Dreiviertel nach rechts)

def mouth_front(kind, x, y, w, c):
    """Mund unter der Nase bei (x, y), Breite w. c braucht 'feature'."""
    fe = c['feature']
    h = w * 0.55
    talk = [fill(blob([(x - w * 0.42, y), (x + w * 0.42, y - 1), (x + w * 0.2, y + h), (x - w * 0.22, y + h)], 0.8), MOUTH),
            fill(circle(x, y + h * 0.62, w * 0.18), TONGUE)]
    if kind == 'smile':
        mo = [stroke(curve((x - w * 0.45, y + 1), (x, y + h * 0.55), (x + w * 0.45, y - 1)), fe, 4.2)]
    elif kind in ('grin', 'laugh'):
        k = 1.0 if kind == 'grin' else 1.3
        mo = [fill(blob([(x - w * 0.5 * k, y - 1), (x + w * 0.5 * k, y - 3), (x + w * 0.24 * k, y + h * k), (x - w * 0.26 * k, y + h * k)], 0.8), MOUTH),
              fill(circle(x, y + h * k * 0.66, w * 0.2 * k), TONGUE),
              fill(rpoly([(x - w * 0.46 * k, y - 1), (x + w * 0.46 * k, y - 3), (x + w * 0.44 * k, y + 3), (x - w * 0.44 * k, y + 4)], 1.5), WHITE)]
    elif kind == 'frown':
        mo = [stroke(curve((x - w * 0.36, y + h * 0.5), (x, y - 2), (x + w * 0.36, y + h * 0.45)), fe, 4.2)]
    elif kind == 'hmm':
        mo = [stroke(line([(x - w * 0.3, y + 3), (x + w * 0.32, y + 1)]), fe, 4.2)]
    elif kind == 'small':
        mo = [stroke(curve((x - w * 0.25, y + 1), (x, y + h * 0.35), (x + w * 0.25, y)), fe, 3.8)]
    else:
        mo = [fill(ellipse(x, y + h * 0.4, w * 0.2, w * 0.26), MOUTH)]
    return mo, talk

ARM_POSES = {
    # (Schulter-Versatz, Ellbogen, Pfote) relativ zur Schulter; nah = links (vorn), fern = rechts (hinten)
    'near': {'rest': [(0, 0), (-6, 24)], 'half': [(0, 0), (-20, 8), (-26, -14)], 'up': [(0, 0), (-22, -6), (-30, -40)],
             'low': [(0, 0), (-2, 26)], 'chin': [(0, 0), (16, 6), (40, -14)], 'spread': [(0, 0), (-24, 10), (-34, -4)]},
    'far':  {'rest': [(0, 0), (6, 24)], 'half': [(0, 0), (20, 8), (26, -14)], 'up': [(0, 0), (22, -6), (30, -40)],
             'low': [(0, 0), (2, 26)], 'chin': [(0, 0), (6, 24)], 'spread': [(0, 0), (24, 10), (34, -4)]},
}

def limb(shoulder, side, pose, w, color, paw=None, paw_r=None):
    rel = ARM_POSES[side][pose]
    pts = [(shoulder[0] + dx, shoulder[1] + dy) for dx, dy in rel]
    out = [fill(capsule(pts[i], pts[i + 1], w), color) for i in range(len(pts) - 1)]
    out.append(fill(circle(pts[-1][0], pts[-1][1], paw_r or w * 0.62), paw or color))
    return out

def foot_pair(xl, xr, y, w, near, far):
    return [fill(rpoly([(xr - w / 2, y - 14), (xr + w / 2, y - 14), (xr + w / 2 + 2, y + 1), (xr - w / 2 - 2, y + 1)], 7), far),
            fill(rpoly([(xl - w / 2, y - 14), (xl + w / 2, y - 14), (xl + w / 2 + 2, y + 2), (xl - w / 2 - 2, y + 2)], 8), near)]

# ---------------------------------------------------------------- Flitz (Blaumeise)

FLITZ = dict(cap='#1CB0F6', back='#1899D6', wing='#2B9CE0', wingFar='#1689C4', cheek='#FFFFFF', stripe='#1453A3',
             belly='#FFC800', bellyL='#FBE56D', beak='#4B4B4B', feet='#84A3C9', feature='#1453A3')

def flitz(mood):
    m = MOODS[mood]
    c = FLITZ
    F = Fig('flitz')
    arms = m['arms']
    # Schwanz hinten links
    F.add('tail', [fill(rpoly([(70, 168), (30, 150), (28, 164), (66, 186)], [6, 8, 8, 6]), c['back']),
                   fill(rpoly([(68, 172), (36, 172), (40, 186), (70, 186)], [6, 8, 8, 6]), c['wingFar'])], pivot=(70, 176))
    # ferner Flügel
    wf = {'rest': [(160, 150), (176, 176)], 'half': [(160, 146), (186, 132)], 'up': [(158, 140), (184, 92)],
          'low': [(158, 154), (170, 184)], 'chin': [(160, 150), (176, 176)], 'spread': [(160, 146), (198, 148)]}[arms]
    F.add('wing-r', [fill(blob([(wf[0][0] - 8, wf[0][1] - 8), (wf[1][0] + 4, wf[1][1] - 6), (wf[1][0] + 6, wf[1][1] + 6),
                                (wf[0][0] + 6, wf[0][1] + 12)], 1.0), c['wingFar'])], pivot=wf[0])
    F.add('feet', foot_pair(112, 140, 210, 16, c['feet'], '#6F8DB3'), pivot=(126, 210))
    # Körper = Kopf-Rumpf-Tropfen; Bauch gelb
    body = [fill(blob([(64, 150), (84, 110), (128, 98), (170, 116), (182, 158), (164, 196), (120, 206), (80, 194)], 1.0), c['back'])]
    body.append(fill(blob([(96, 150), (136, 132), (172, 146), (176, 176), (156, 200), (118, 204), (98, 184)], 1.0), c['belly']))
    body.append(stroke(curve((122, 172), (130, 178), (138, 171)), c['bellyL'], 4.4))
    body.append(stroke(curve((138, 188), (146, 194), (154, 187)), c['bellyL'], 4.4))
    F.add('body', body, pivot=(122, 206))
    # Kopf
    crest = [fill(tri((104, 40), (114, 16), (128, 38), 6), c['cap']), fill(tri((116, 38), (134, 18), (140, 42), 6), c['cap'])]
    F.add('crest', crest, pivot=(122, 42))
    head = [fill(blob([(62, 100), (78, 58), (124, 34), (172, 48), (194, 84), (190, 124), (160, 146), (108, 150), (70, 134)], 1.0), c['back'])]
    head.append(fill(blob([(70, 80), (100, 46), (146, 40), (182, 62), (186, 80), (140, 70), (100, 74)], 0.9), c['cap']))
    # weiße Wangenmaske mit dunklem Augenstreif
    mask = blob([(76, 100), (98, 76), (140, 72), (178, 80), (196, 104), (186, 130), (150, 142), (104, 140), (78, 124)], 1.0)
    head.append(fill(mask, c['cheek']))
    # dunkler Augenstreif hinter den Augen (Augen stehen weiß darauf), läuft zum Nacken aus
    head.append(fill(blob([(64, 104), (84, 80), (118, 76), (160, 78), (186, 84), (192, 98), (180, 116), (150, 124), (112, 124), (84, 120)], 1.0), c['stripe']))
    beak = [fill(tri((180, 116), (208, 122), (182, 132), 4), c['beak'])]
    specs = [(118, 100, 30, 38), (158, 98, 25, 35)]
    eyes, pupils, closed, brows = eyes_for(m, specs, c['stripe'], '#FFFFFF', 4.6)
    mo, mo_talk = beak_mouth(m['mouth'], c)
    F.nest('head', [('face', head, False), ('eyes', eyes, False), ('pupils', pupils, False), ('eyes-closed', closed, True),
                    ('brows', brows, False), ('mo', beak + mo, False), ('mo-talk', mo_talk, True)], pivot=(124, 150))
    F.pivots['pupils'] = (138, 96)
    # naher Flügel
    wn = {'rest': [(84, 146), (74, 186)], 'half': [(84, 144), (50, 136)], 'up': [(86, 140), (58, 92)],
          'low': [(86, 150), (82, 190)], 'chin': [(92, 148), (150, 150)], 'spread': [(84, 144), (40, 156)]}[arms]
    (sx, sy), (tx, ty) = wn
    ang = math.atan2(ty - sy, tx - sx)
    nx, ny = -math.sin(ang), math.cos(ang)
    wing = blob([(sx + nx * 14, sy + ny * 14), (sx + (tx - sx) * 0.55 + nx * 15, sy + (ty - sy) * 0.55 + ny * 15), (tx, ty),
                 (sx + (tx - sx) * 0.55 - nx * 13, sy + (ty - sy) * 0.55 - ny * 13), (sx - nx * 13, sy - ny * 13)], 1.0)
    F.add('wing-l', [fill(wing, c['wing'])], pivot=wn[0])
    F.add('fx', fx_for(m, (200, 50), c['cap'], eye=(104, 116)), pivot=(190, 60))
    return F

def beak_mouth(kind, c):
    """Schnabel offen (für fröhlich/lachen/sprechen) als dunkler Spalt mit Zunge."""
    talk = [fill(tri((180, 122), (206, 124), (184, 136), 3), MOUTH)]
    if kind in ('grin', 'laugh'):
        return [fill(blob([(178, 122), (208, 120), (198, 136), (182, 140)], 0.7), MOUTH), fill(circle(188, 133, 3.8), TONGUE)], talk
    if kind == 'o':
        return [fill(ellipse(190, 130, 5, 6), MOUTH)], talk
    return [], talk

# ---------------------------------------------------------------- Säugetier-Grundbau (Kopf groß, Körper klein, Dreiviertel nach rechts)

HEAD_PTS = [(58, 104), (68, 62), (108, 38), (160, 42), (192, 70), (198, 108), (182, 140), (134, 154), (84, 146)]
BODY_PTS = [(78, 172), (92, 138), (152, 136), (172, 162), (166, 198), (122, 208), (82, 200)]
BELLY_PTS = [(104, 172), (136, 150), (160, 168), (152, 198), (118, 204), (100, 190)]
MUZZLE_PTS = [(124, 120), (148, 104), (182, 106), (200, 122), (190, 144), (154, 152), (128, 142)]
EYES_STD = [(112, 94, 30, 38), (154, 90, 25, 35)]
NOSE_STD = (172, 112)
MOUTH_STD = (168, 130)

def mammal(name, mood, c, ears=None, muzzle=True, head_pts=None, body_pts=None, belly_pts=None, muzzle_pts=None,
           eyes=None, nose=None, mouth=None, tail=None, extras_back=None, extras_head=None, extras_front=None,
           nose_shape=None, eye_mask=None, face_marks=None, teeth=False, mouth_w=24, near_sh=(92, 156), far_sh=(156, 154),
           arm_w=17):
    m = MOODS[mood]
    F = Fig(name)
    arms = m['arms']
    if tail:
        F.add('tail', tail, pivot=c.get('tailPivot', (76, 180)))
    if extras_back:
        for cls, items, pv in extras_back(m):
            F.add(cls, items, pivot=pv)
    far_pose = arms if arms != 'chin' else 'rest'
    F.add('arm-r', limb(far_sh, 'far', far_pose, arm_w, c['furFar'], paw=c.get('pawFar', c['furFar'])), pivot=far_sh)
    F.add('feet', foot_pair(104, 142, 210, 20, c.get('foot', c['fur']), c.get('footFar', c['furFar'])), pivot=(122, 210))
    body = [fill(blob(body_pts or BODY_PTS, 1.0), c['fur'])]
    body.append(fill(blob(belly_pts or BELLY_PTS, 1.0), c['light']))
    if c.get('bellyMarks', True):
        body.append(stroke(curve((118, 176), (126, 182), (134, 175)), c['lightShade'], 4.2))
        body.append(stroke(curve((128, 191), (136, 197), (144, 190)), c['lightShade'], 4.2))
    F.add('body', body, pivot=(122, 208))
    hp = head_pts or HEAD_PTS
    face = [fill(blob(hp, 1.0), c['fur'])]
    if face_marks:
        face += face_marks
    if eye_mask:
        face += eye_mask
    if muzzle:
        face.append(fill(blob(muzzle_pts or MUZZLE_PTS, 1.0), c['light']))
    nx, ny = nose or NOSE_STD
    if nose_shape is None:
        face += [fill(rpoly([(nx - 12, ny - 6), (nx + 12, ny - 7), (nx + 1, ny + 8)], [6, 6, 6]), INK), fill(circle(nx - 4, ny - 3, 2.6), WHITE)]
    else:
        face += nose_shape
    specs = eyes or EYES_STD
    mask_col = c.get('eyeMaskCol', c['fur'])
    e, pu, cl, brw = eyes_for(m, specs, mask_col, c.get('closedCol', c['feature']), 4.6)
    mx, my = mouth or MOUTH_STD
    mo, mo_talk = mouth_front(m['mouth'], mx, my, mouth_w, c)
    if teeth and m['mouth'] in ('smile', 'small', 'hmm', 'frown'):
        mo.append(fill(rrect(mx - 7, my - 1, 14, 11, 3), WHITE))
    ear_items = ears(m) if ears else []
    kids = []
    if ear_items:
        if isinstance(ear_items, dict):
            for k, v in ear_items.items():
                kids.append((k, v, False))
                if hasattr(ears, 'pivots'):
                    F.pivots[k] = ears.pivots[k]
                else:
                    bb = path_bbox(v)
                    if bb:
                        F.pivots[k] = ((bb[0] + bb[2]) / 2, bb[3] - 6)
        else:
            kids.append(('ear', ear_items, False))
    kids += [('face', face, False), ('eyes', e, False), ('pupils', pu, False), ('eyes-closed', cl, True), ('brows', brw, False),
             ('mo', mo, False), ('mo-talk', mo_talk, True)]
    if extras_head:
        for cls, items in extras_head(m):
            kids.append((cls, items, False))
    F.nest('head', kids, pivot=(124, 150))
    F.pivots['pupils'] = (134, 90)
    F.add('arm-l', limb(near_sh, 'near', arms, arm_w, c['fur'], paw=c.get('paw', c['fur'])), pivot=near_sh)
    if extras_front:
        for cls, items, pv in extras_front(m):
            F.add(cls, items, pivot=pv)
    F.add('fx', fx_for(m, (200, 52), c['fur'], eye=(98, 112)), pivot=(190, 60))
    return F

def round_ears(c, l=(76, 50), r=(158, 40), rad=20, inner=0.55):
    def f_(m):
        return {'ear-l': [fill(circle(l[0], l[1], rad), c['fur']), fill(circle(l[0] + 2, l[1] + 2, rad * inner), c['earIn'])],
                'ear-r': [fill(circle(r[0], r[1], rad * 0.9), c['furFar']), fill(circle(r[0] + 1, r[1] + 2, rad * 0.9 * inner), c['earIn'])]}
    f_.pivots = {'ear-l': (l[0] + rad * 0.3, l[1] + rad * 0.7), 'ear-r': (r[0] - rad * 0.3, r[1] + rad * 0.7)}
    return f_

# ---------------------------------------------------------------- Bär Waldpost

BAER = dict(fur='#B26E3E', furFar='#995A30', light='#F2C48F', lightShade='#E5A259', feature='#7A4528', earIn='#E5A259',
            paw='#B26E3E', foot='#8C5230', footFar='#7A4528', cap='#2B70C9', capD='#1453A3', badge='#FFC800', bag='#CE7C04', bagD='#A56644')

def baer(mood):
    c = BAER
    def hat(m):
        return [('helmet', [fill(blob([(70, 66), (92, 34), (140, 26), (184, 42), (194, 66), (150, 58), (100, 62)], 0.9), c['cap']),
                            fill(blob([(150, 62), (196, 58), (222, 70), (196, 78), (152, 74)], 0.9), c['capD']),
                            fill(circle(132, 44, 9), c['badge']), fill(rpoly([(126, 40), (138, 40), (138, 48), (126, 48)], 1.5), c['capD'])])]
    def bag(m):
        return [('paper', [fill(rpoly([(132, 166), (176, 160), (180, 196), (136, 202)], 6), c['bag']),
                           fill(rpoly([(134, 166), (176, 160), (177, 172), (135, 178)], 4), c['bagD']),
                           fill(rpoly([(146, 150), (170, 146), (172, 162), (148, 166)], 3), WHITE),
                           stroke(line([(150, 154), (166, 152)]), '#AFAFAF', 2.4)], (150, 180))]
    return mammal('baer', mood, c, ears=round_ears(c, (72, 56), (150, 40), 21), extras_head=hat, extras_front=bag)

# ---------------------------------------------------------------- Prof. Fuchs

FUCHS = dict(fur='#FF9600', furFar='#E08300', light='#FFF5E6', lightShade='#FFE0B2', feature='#B35A00', earIn='#FFE0B2',
             earTip='#4B4B4B', paw='#4B4B4B', pawFar='#3A3A3A', foot='#4B4B4B', footFar='#3A3A3A', frame='#4B4B4B', tie='#9069CD', tieD='#6F4EA1',
             tailTip='#FFF5E6')

def fuchs(mood):
    c = FUCHS
    def ears(m):
        return {'ear-l': [fill(rpoly([(64, 74), (70, 18), (110, 46)], [6, 9, 6]), c['fur']), fill(rpoly([(74, 64), (76, 30), (100, 50)], [4, 6, 4]), c['earIn']),
                          fill(rpoly([(68, 40), (70, 18), (84, 32)], [3, 6, 3]), c['earTip'])],
                'ear-r': [fill(rpoly([(138, 44), (176, 14), (186, 64)], [6, 9, 6]), c['furFar']), fill(rpoly([(148, 44), (172, 26), (178, 56)], [4, 6, 4]), c['earIn'])]}
    tail = [fill(blob([(80, 186), (44, 170), (24, 132), (34, 104), (54, 118), (66, 152), (92, 170)], 1.0), c['fur']),
            fill(blob([(30, 128), (28, 104), (40, 96), (52, 112), (44, 128)], 1.0), c['tailTip'])]
    cheeks = [fill(blob([(60, 110), (84, 112), (100, 132), (82, 146), (62, 132)], 1.0), c['light'])]
    def glasses(m):
        g = [stroke(ellipse(112, 94, 21, 22), c['frame'], 5), stroke(ellipse(156, 90, 17, 20), c['frame'], 5),
             stroke(curve((133, 92), (136, 86), (139, 90)), c['frame'], 5)]
        return [('glasses', g)]
    def tie(m):
        return [('prop', [fill(tri((122, 148), (100, 138), (102, 160), 4), c['tie']), fill(tri((122, 148), (144, 136), (142, 158), 4), c['tie']),
                          fill(circle(122, 148, 6), c['tieD'])], (122, 150))]
    return mammal('fuchs', mood, c, ears=ears, tail=tail, face_marks=cheeks, extras_head=glasses, extras_front=tie,
                  muzzle_pts=[(120, 118), (146, 102), (184, 104), (206, 122), (192, 142), (156, 150), (126, 140)], nose=(186, 112))

# ---------------------------------------------------------------- Nuss (Eichhörnchen)

NUSS = dict(fur='#CD7900', furFar='#B36A00', light='#FFE3B8', lightShade='#F5C98A', feature='#8A4F00', earIn='#F5C98A',
            tuft='#B36A00', tail='#CD7900', tailIn='#E5A259', paw='#CD7900', nut='#A56644', nutCap='#7A4529', nutL='#C98A5E')

def nuss(mood):
    c = NUSS
    def ears(m):
        return {'ear-l': [fill(rpoly([(66, 72), (66, 30), (100, 52)], [6, 8, 6]), c['fur']), fill(rpoly([(74, 64), (73, 40), (92, 54)], [3, 5, 3]), c['earIn']),
                          fill(rpoly([(62, 40), (60, 14), (78, 30)], [3, 6, 3]), c['tuft'])],
                'ear-r': [fill(rpoly([(140, 46), (168, 18), (180, 58)], [6, 8, 6]), c['furFar']), fill(rpoly([(150, 46), (166, 30), (172, 52)], [3, 5, 3]), c['earIn'])]}
    tail = [fill(blob([(90, 196), (44, 196), (16, 160), (12, 112), (28, 70), (62, 48), (96, 58), (104, 86), (86, 104), (62, 112), (66, 146), (96, 170)], 1.0), c['tail']),
            stroke(curve((40, 82), (24, 122), (38, 164)), c['tailIn'], 7), stroke(curve((58, 62), (78, 60), (90, 74)), c['tailIn'], 7)]
    def nut(m):
        return [('prop', [fill(ellipse(140, 174, 15, 17), c['nut']), fill(blob([(124, 170), (130, 158), (150, 156), (157, 166), (140, 166)], 0.9), c['nutCap']),
                          fill(ellipse(135, 179, 4, 6, -20), c['nutL']), fill(rrect(138, 148, 5, 10, 2.5), c['nutCap'])], (140, 174))]
    return mammal('nuss', mood, c, ears=ears, tail=tail, extras_front=nut if mood in ('idle', 'blink', 'think', 'sleep', 'sad') else None,
                  muzzle_pts=[(124, 120), (148, 104), (180, 106), (198, 122), (188, 142), (154, 150), (128, 140)], teeth=True)

# ---------------------------------------------------------------- Bruno Biber

BRUNO = dict(fur='#8E5B3A', furFar='#774A2E', light='#E5A259', lightShade='#CF8A45', feature='#5E3A22', earIn='#5E3A22',
             tail='#5A4A44', tailLine='#463936', helmet='#FFC800', helmetD='#E7A601', lens='#DDF4FF', lensRim='#4B4B4B', paw='#8E5B3A')

def bruno(mood):
    c = BRUNO
    tail = [fill(rpoly([(70, 190), (20, 200), (16, 176), (64, 166)], [10, 14, 14, 10]), c['tail']),
            stroke(line([(30, 178), (36, 196)]), c['tailLine'], 3.6), stroke(line([(44, 174), (48, 194)]), c['tailLine'], 3.6),
            stroke(line([(24, 186), (62, 178)]), c['tailLine'], 3.6)]
    def helmet(m):
        return [('helmet', [fill(blob([(62, 72), (80, 34), (128, 20), (176, 32), (194, 64), (128, 58)], 0.9), c['helmet']),
                            fill(rpoly([(54, 74), (200, 62), (204, 72), (56, 84)], 5), c['helmetD']),
                            fill(rpoly([(122, 22), (136, 22), (138, 58), (120, 58)], 6), c['helmetD'])])]
    def magnifier(m):
        if m['arms'] != 'chin':
            return []
        return [('prop', [stroke(line([(140, 150), (128, 168)]), '#A56644', 8), fill(circle(150, 132, 18), c['lensRim']), fill(circle(150, 132, 13), c['lens']),
                          fill(circle(145, 127, 4), WHITE)], (150, 132))]
    ears = round_ears(c, (76, 60), (152, 50), 13, 0.5)
    return mammal('bruno', mood, c, ears=ears, tail=tail, extras_head=helmet, extras_front=magnifier, teeth=True,
                  muzzle_pts=[(118, 118), (146, 102), (186, 106), (202, 124), (190, 148), (152, 154), (122, 142)])

# ---------------------------------------------------------------- Otti Otter

OTTI = dict(fur='#9B6A4A', furFar='#84593D', light='#F6DEC3', lightShade='#E8C39C', feature='#5E3A22', earIn='#6E4A33',
            whisker='#F6DEC3', cup='#FFFFFF', cupBand='#1CB0F6', tea='#CD7900', paw='#84593D', scarf='#FF4B4B', scarfD='#EA2B2B')

def otti(mood):
    c = OTTI
    tail = None
    ears = round_ears(c, (70, 70), (156, 54), 12, 0.55)
    def whiskers(m):
        return [('brows', [stroke(line([(196, 128), (222, 122)]), c['feature'], 2.6), stroke(line([(196, 136), (222, 138)]), c['feature'], 2.6)])] if False else []
    def scarf(m):
        return [('prop', [fill(blob([(80, 146), (122, 154), (166, 144), (170, 158), (124, 170), (78, 160)], 0.9), c['scarf']),
                          fill(rpoly([(146, 156), (164, 152), (160, 188), (144, 190)], 5), c['scarfD'])], (124, 156))]
    def cup(m):
        if m['arms'] not in ('rest', 'low'):
            return []
        return [('paper', [stroke(ellipse(130, 178, 6, 7), '#1899D6', 4.5), fill(rpoly([(96, 162), (126, 162), (122, 192), (100, 192)], [4, 4, 9, 9]), '#1CB0F6'),
                           fill(rpoly([(97, 171), (125, 171), (124, 178), (98, 178)], 1), WHITE),
                           fill(ellipse(111, 162, 15, 3.5), c['tea'])], (111, 178))]
    return mammal('otti', mood, c, ears=ears, tail=tail, extras_front=lambda m: scarf(m) + cup(m), near_sh=(94, 156),
                  head_pts=[(58, 108), (66, 66), (106, 44), (158, 46), (190, 72), (196, 110), (180, 140), (132, 152), (82, 144)],
                  muzzle_pts=[(116, 116), (146, 100), (186, 104), (204, 122), (192, 146), (152, 154), (120, 142)])

# ---------------------------------------------------------------- Rocco (Waschbär)

ROCCO = dict(fur='#8E9EB5', furFar='#7A8AA2', light='#EEF2F8', lightShade='#D3DCE8', feature='#3E4A63', earIn='#3E4A63',
             eyeMaskCol='#3E4A63', closedCol='#EEF2F8',
             mask='#3E4A63', ring='#4F5D78', phones='#CE82FF', phonesD='#9069CD', paw='#4F5D78', pawFar='#3E4A63', foot='#4F5D78', footFar='#3E4A63')

def rocco(mood):
    c = ROCCO
    tail = [fill(blob([(84, 186), (46, 182), (22, 150), (34, 124), (60, 146), (90, 168)], 1.0), c['fur']),
            fill(rpoly([(26, 140), (42, 128), (52, 140), (34, 154)], 6), c['ring']), fill(rpoly([(46, 168), (58, 150), (70, 160), (60, 178)], 6), c['ring'])]
    def ears(m):
        return {'ear-l': [fill(rpoly([(62, 78), (64, 34), (104, 54)], [8, 10, 8]), c['fur']), fill(rpoly([(72, 70), (72, 46), (94, 58)], [4, 6, 4]), c['earIn'])],
                'ear-r': [fill(rpoly([(138, 48), (170, 22), (184, 64)], [8, 10, 8]), c['furFar']), fill(rpoly([(148, 48), (166, 34), (174, 58)], [4, 6, 4]), c['earIn'])]}
    mask = [fill(blob([(70, 96), (86, 74), (120, 72), (136, 84), (150, 74), (178, 74), (190, 90), (176, 112), (146, 108), (134, 116), (110, 118), (80, 114)], 1.0), c['mask'])]
    forehead = [fill(blob([(114, 70), (134, 52), (150, 70), (134, 82)], 0.9), c['light'])]
    def phones(m):
        return [('phones', [stroke(curve((62, 90), (112, 6), (190, 70)), c['phonesD'], 9), fill(rpoly([(50, 86), (70, 80), (74, 118), (54, 122)], 8), c['phones']),
                            fill(rpoly([(184, 70), (198, 74), (196, 104), (182, 104)], 7), c['phonesD'])])]
    return mammal('rocco', mood, c, ears=ears, tail=tail, eye_mask=mask, face_marks=forehead, extras_head=phones,
                  muzzle_pts=[(122, 118), (148, 106), (182, 108), (198, 124), (186, 144), (152, 150), (126, 140)], ) 

# ---------------------------------------------------------------- Tilda (Schildkröte)

TILDA = dict(fur='#8EE05A', furFar='#76C847', light='#D7FFB8', lightShade='#B6EE8F', feature='#3F8A12', earIn='#76C847',
             shell='#00A37D', shellL='#00CD9C', shellRim='#E5A259', plastron='#FFE3A8', glass='#4B4B4B')

def tilda(mood):
    c = TILDA
    def shell_front(m):
        dome = blob([(60, 196), (48, 160), (62, 128), (98, 112), (140, 116), (166, 140), (172, 176), (156, 204), (108, 210)], 1.0)
        return [('paper', [fill(dome, c['shell']),
                           fill(blob([(110, 150), (150, 138), (170, 160), (168, 192), (142, 206), (112, 194)], 1.0), c['plastron']),
                           stroke(curve((116, 172), (140, 170), (166, 174)), '#F5C98A', 4), stroke(curve((118, 188), (140, 188), (160, 190)), '#F5C98A', 4),
                           fill(rpoly([(64, 152), (84, 130), (106, 138), (100, 164), (76, 170)], 10), c['shellL']),
                           fill(rpoly([(74, 178), (98, 172), (104, 196), (82, 204)], 9), c['shellL']),
                           fill(rpoly([(96, 120), (122, 120), (118, 136), (100, 140)], 7), c['shellL'])], (110, 170))]
    def glasses(m):
        return [('glasses', [stroke(rrect(92, 74, 40, 38, 12), c['glass'], 4.5), stroke(rrect(140, 72, 32, 36, 11), c['glass'], 4.5),
                             stroke(line([(132, 90), (140, 90)]), c['glass'], 4.5)])]
    return mammal('tilda', mood, c, muzzle=False, extras_head=glasses, extras_front=shell_front,
                  head_pts=[(74, 100), (82, 64), (116, 42), (162, 46), (190, 74), (194, 106), (178, 130), (134, 140), (92, 132)],
                  body_pts=[(96, 170), (110, 140), (150, 138), (170, 162), (164, 198), (126, 208), (98, 198)],
                  belly_pts=[(112, 172), (138, 150), (160, 168), (152, 198), (124, 204), (110, 190)], near_sh=(160, 160), far_sh=(176, 160))

# ---------------------------------------------------------------- Hoppel (Hase)

HOPPEL = dict(fur='#E8C9A6', furFar='#D6B38C', light='#FFFFFF', lightShade='#EDE4DA', feature='#9C6B4E', earIn='#FFB2B2',
              nose='#F5A4A4', paw='#E8C9A6')

def hoppel(mood):
    c = HOPPEL
    def ears(m):
        lift = 0 if m['eyes'] not in ('sad',) else 18
        return {'ear-l': [fill(rpoly([(78, 66), (60, 4 + lift), (82, -6 + lift), (104, 58)], [10, 14, 14, 10]), c['fur']),
                          fill(rpoly([(82, 56), (70, 12 + lift), (82, 6 + lift), (96, 52)], [6, 8, 8, 6]), c['earIn'])],
                'ear-r': [fill(rpoly([(132, 50), (142, -6 + lift), (166, -2 + lift), (156, 56)], [10, 14, 14, 10]), c['furFar']),
                          fill(rpoly([(138, 46), (146, 4 + lift), (158, 6 + lift), (150, 48)], [6, 8, 8, 6]), c['earIn'])]}
    tail = [fill(circle(74, 184, 15), c['light'])]
    nose = [fill(rpoly([(160, 110), (176, 108), (168, 120)], 5), c['nose'])]
    return mammal('hoppel', mood, c, ears=ears, tail=tail, nose_shape=nose, teeth=True, mouth=(167, 128), mouth_w=22,
                  muzzle_pts=[(126, 118), (150, 104), (184, 108), (196, 124), (184, 144), (152, 150), (128, 140)])

# ---------------------------------------------------------------- Varianten: Sticker (Feier-Band) und Statue (gesperrt)

def sticker_svg(svg, color='#C7FFFE', width=22):
    """Dicker heller Sticker-Rand um die Figur (wie in den Perfekt-Bildschirmen): alle sichtbaren Flächen
    werden dahinter breit nachgezogen; ausgeblendete Gruppen und fx bleiben außen vor."""
    import re
    body = svg[svg.index('>') + 1: svg.rindex('</svg>')]
    # ausgeblendete Gruppen und fx entfernen
    vis = re.sub(r'<g class="[^"]*" opacity="0">.*?</g>', '', body)
    vis = re.sub(r'<g class="fx">.*?</g>', '', vis)
    vis = re.sub(r'<g clip-path="[^"]*">.*?</g>', '', vis, flags=re.S)   # beschnittene Flächen ragen sonst über die Figur
    vis = re.sub(r'<defs>.*?</defs>', '', vis, flags=re.S)
    ds = re.findall(r'<path d="([^"]+)" fill="(?!none)', vis)
    outline = ''.join(f'<path d="{d}" fill="{color}" stroke="{color}" stroke-width="{width}" stroke-linejoin="round"/>' for d in ds)
    head = svg[:svg.index('>') + 1]
    return head + f'<g class="sticker">{outline}</g>' + body + '</svg>'

STATUE_GRAYS = [(0.86, '#E7E7E7'), (0.70, '#DBDBDB'), (0.52, '#D1D1D1'), (0.30, '#BFBFBF'), (-1, '#AAAAAA')]

def statue_svg(svg):
    """Gesperrte Figur als Statue: jede Farbe nach Helligkeit auf 5 Grautöne (gemessen in den Lernweg-Screenshots)."""
    import re
    def gray(m):
        h = m.group(2)
        r, g, b = int(h[1:3], 16) / 255, int(h[3:5], 16) / 255, int(h[5:7], 16) / 255
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        for t, col in STATUE_GRAYS:
            if lum > t:
                return m.group(1) + col
        return m.group(1) + '#AAAAAA'
    out = re.sub(r'((?:fill|stroke)=")(#[0-9A-Fa-f]{6})', gray, svg)
    return re.sub(r'<g class="fx">.*?</g>', '<g class="fx"></g>', out)

# ---------------------------------------------------------------- Piks-Gesicht von vorn (Startbildschirm, Profil, App-Symbol)

def piks_face():
    c = PIKS
    out = []
    cx, cy, rx, ry = 120, 128, 80, 72
    # Stacheln rund um Stirn und Seiten (hinten dunkler, vorn hell)
    for row, (col, L, off) in enumerate([(c['spikeBack'], 34, 9), (c['spike'], 30, 0)]):
        for i in range(9):
            a = -200 + i * 27.5 + off
            a0, a1 = math.radians(a - 13), math.radians(a + 13)
            b0 = (cx + rx * math.cos(a0), cy + ry * math.sin(a0))
            b1 = (cx + rx * math.cos(a1), cy + ry * math.sin(a1))
            am = math.radians(a)
            tip = (cx + (rx + L) * math.cos(am), cy + (ry + L) * math.sin(am))
            inner = (cx + (rx - 20) * math.cos(am), cy + (ry - 20) * math.sin(am))
            out.append(fill(rpoly([b0, tip, b1, inner], [4, 9, 4, 2]), col))
    out.append(fill(ellipse(cx, cy, rx, ry), c['spike']))
    # Ohren
    for ex, ey in ((58, 92), (182, 92)):
        out.append(fill(circle(ex, ey, 17), c['ear']))
        out.append(fill(circle(ex, ey + 1, 9), c['earIn']))
    # Gesicht mit Stirn-Spitze
    out.append(fill(blob([(54, 140), (62, 108), (90, 92), (120, 104), (150, 92), (178, 108), (186, 140), (170, 178), (120, 196), (70, 178)], 1.0), c['face']))
    # Augen
    for ex, w in ((92, 36), (148, 36)):
        white, pup, _ = eye_open(ex, 132, w, 46, (0, 0), c['face'])
        out += white + pup
    # Schnauze, Nase, Mund
    out.append(fill(ellipse(120, 166, 26, 18), c['shade']))
    out.append(fill(ellipse(120, 158, 13, 10), c['nose']))
    out.append(fill(circle(116, 154, 3.2), WHITE))
    out.append(stroke(curve((108, 174), (120, 182), (132, 174)), c['feature'], 4.4))
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">' + ''.join(out) + '</svg>'

FIGS = {'piks': piks, 'flitz': flitz, 'baer': baer, 'fuchs': fuchs, 'nuss': nuss, 'bruno': bruno, 'otti': otti, 'rocco': rocco, 'tilda': tilda, 'hoppel': hoppel}

def main():
    out = sys.argv[1]
    names = sys.argv[2:] or list(FIGS)
    os.makedirs(out, exist_ok=True)
    rig = {}
    for n in names:
        for mood in MOODS:
            F = FIGS[n](mood)
            prefix = n if n in ('piks', 'flitz') else f'char-{n}'
            open(os.path.join(out, f'{prefix}-{mood}.svg'), 'w').write(F.svg())
            r = rig.setdefault(n, {})
            for k, v in F.pivots.items():
                r.setdefault(k, [round(v[0], 1), round(v[1], 1)])
    # Varianten: Sticker (Jubel) und Statue (Ruhe, für gesperrte Lernweg-Figuren)
    for n in names:
        prefix = n if n in ('piks', 'flitz') else f'char-{n}'
        cheer = open(os.path.join(out, f'{prefix}-cheer.svg')).read()
        open(os.path.join(out, f'{prefix}-sticker.svg'), 'w').write(sticker_svg(cheer))
        idle = open(os.path.join(out, f'{prefix}-idle.svg')).read()
        open(os.path.join(out, f'{prefix}-statue.svg'), 'w').write(statue_svg(idle))
    if 'piks' in names:
        open(os.path.join(out, 'piks-face.svg'), 'w').write(piks_face())
    json.dump(rig, open(os.path.join(out, 'rig_v6.json'), 'w'), indent=1)
    print('ok', len(names), 'Figuren')

if __name__ == '__main__':
    main()
