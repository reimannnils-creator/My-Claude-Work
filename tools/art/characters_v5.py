#!/usr/bin/env python3
"""better/vok Figuren v5: plastisch-rund wie gezeichnete App-Figuren.
Jede Form hat drei Farbstufen (Schatten-Sichel, Grund, Lichtfleck) und Konturlinien in einer dunkleren Stufe
derselben Farbe. Formen sind organisch (Bohnen, Tropfen, konische Glieder), Gesichter leicht zur Seite gedreht.

Piks bleibt in der Seitenansicht (wie das Original), alle anderen Tiere in leichter 3/4-Ansicht.
Stimmungen: idle happy cheer sad think sleep zap blink. Ausgabe 240×240.
Ebenen wie v4 (MascotView): shadow · tail · feet · body · arm-l · arm-r · head · ear(-l/-r) · eyes · pupils
eyes-closed (versteckt) · brows · mo · mo-talk (versteckt) · fx, dazu spikes (Piks), wing-l/-r, crest (Flitz),
paper (Bär), glasses (Fuchs), prop, helmet, phones.
Aufruf: python3 -I tools/art/characters_v5.py BetterVok/Resources/Art [figur …]"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import f, blob, ellipse_pts, rot, path, ell, circ, line, g, mouth, sparkle, zzz, bolt_small, tear, teardrop
from vol import off, centroid, scale_about, mix, tones, vblob, vell, limb

MOODS = ['idle', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'blink']
W = H = 240
GROUND = 222
INK = '#33283a'
BLUSH = '#ff8fa8'
RIG = {}
CUR = ''

def R(part, x, y): RIG.setdefault(CUR, {})[part] = [round(x), round(y)]

def shadow(cx=120, rx=66):
    return g('shadow', ell(cx, GROUND + 2, rx, 9, '#3a2a40', ' opacity=".12"'))

# ---------------------------------------------------------------- Gesicht

def eye_open(cx, cy, rx, ry, pr, look, mood, white='#ffffff', squint=0.0):
    """Großes Auge: Weiß mit zarter Unterkante, große dunkle Pupille, Stern-Glanz + kleiner Punkt."""
    sc = 1.12 if mood == 'zap' else 1.0
    rx *= sc; ry *= sc
    w = path(blob(ellipse_pts(cx, cy, rx, ry, 16)), white)
    w += path(blob(ellipse_pts(cx + rx * .1, cy + ry * .55, rx * .78, ry * .28, 12)), '#e9e4f0', ' opacity=".7"')
    p = pr * (0.62 if mood == 'zap' else 1.0)
    px, py = cx + look[0], cy + look[1]
    pup = path(blob(ellipse_pts(px, py, p * .9, p * 1.05, 14)), INK)
    # Stern-Glanz (vier runde Zacken)
    s = p * .42; gx, gy = px - p * .3, py - p * .38
    star = [(gx, gy - s), (gx + s * .22, gy - s * .22), (gx + s, gy), (gx + s * .22, gy + s * .22), (gx, gy + s), (gx - s * .22, gy + s * .22), (gx - s, gy), (gx - s * .22, gy - s * .22)]
    pup += path(blob(star, .5), '#ffffff') + circ(px + p * .4, py + p * .42, p * .16, '#ffffff', ' opacity=".9"')
    return w, pup

def eye_set(mood, eyes_def, look=(2, 1), lid_col=None, bead=False):
    """eyes_def = [(cx, cy, rx, ry, pr), …] → (sichtbar, versteckt geschlossen)."""
    def arcs(up):
        out = ''
        for cx, cy, rx, ry, pr in eyes_def:
            sw = max(4.2, rx * .36)
            if up: d = f"M{f(cx - rx)} {f(cy + ry * .3)}Q{f(cx)} {f(cy - ry * .95)} {f(cx + rx)} {f(cy + ry * .3)}"
            else: d = f"M{f(cx - rx)} {f(cy - ry * .05)}Q{f(cx)} {f(cy + ry * .62)} {f(cx + rx)} {f(cy - ry * .05)}"
            out += line(d, INK, sw)
        return out
    closed = g('eyes-closed', arcs(False), ' opacity="0"')
    if mood in ('happy', 'cheer'): return g('eyes', arcs(True)), ''
    if mood in ('sleep', 'blink'): return g('eyes', arcs(False)), ''
    lk = {'idle': look, 'think': (-3, -5), 'sad': (0, 4), 'zap': (0, 0)}[mood]
    whites, pups, lids = '', '', ''
    for cx, cy, rx, ry, pr in eyes_def:
        if bead:
            pr2 = pr * (0.8 if mood == 'zap' else 1)
            pups += path(blob(ellipse_pts(cx + lk[0] * .5, cy + lk[1] * .5, pr2 * .9, pr2 * 1.1, 14)), INK)
            pups += circ(cx + lk[0] * .5 - pr2 * .3, cy + lk[1] * .5 - pr2 * .42, pr2 * .34, '#ffffff') + circ(cx + lk[0] * .5 + pr2 * .32, cy + lk[1] * .5 + pr2 * .4, pr2 * .14, '#ffffff')
        else:
            w, p = eye_open(cx, cy, rx, ry, pr, lk, mood)
            whites += w; pups += p
        if mood == 'sad' and lid_col and not bead:
            lids += path(f"M{f(cx - rx - 1.5)} {f(cy - ry * .15)}Q{f(cx)} {f(cy - ry * 1.55)} {f(cx + rx + 1.5)} {f(cy - ry * .15)}Q{f(cx)} {f(cy - ry * .5)} {f(cx - rx - 1.5)} {f(cy - ry * .15)}Z", lid_col)
    return g('eyes', whites + g('pupils', pups) + lids), closed

def brow_set(mood, spots, w, col, sw=4.8):
    def b(x, y, a1, a2, bend=-4): return line(f"M{f(x - w)} {f(y + a1)}Q{f(x)} {f(y + bend)} {f(x + w)} {f(y + a2)}", col, sw)
    out = ''
    for i, (x, y) in enumerate(spots):
        side = -1 if i == 0 else 1
        if mood == 'sad': out += line(f"M{f(x - w)} {f(y + (4 if side < 0 else -4))}L{f(x + w)} {f(y + (-4 if side < 0 else 4))}", col, sw)
        elif mood == 'think': out += b(x, y - (7 if side > 0 else -2), 0, 0)
        elif mood == 'zap': out += b(x, y - 8, 0, 0)
        elif mood in ('happy', 'cheer'): out += b(x, y - 3, 1, 1)
        else: out += b(x, y, 1, 1)
    return g('brows', out)

def mouth_for(mood, cx, cy, w):
    kind = {'idle': 'smile', 'blink': 'smile', 'happy': 'grin', 'cheer': 'grin', 'sad': 'sad', 'think': 'o', 'sleep': 'flat', 'zap': 'zap'}[mood]
    if kind == 'o': return g('mo', mouth('o', cx + 3, cy, w * .95, INK))
    return g('mo', mouth(kind, cx, cy, w * (1.15 if mood == 'cheer' else 1), INK, tongue='#ff7f90', inside='#6e1f2a', sw=4.2))

def talk_mouth(cx, cy, w):
    return g('mo-talk', mouth('talk', cx, cy, w, INK, tongue='#ff7f90', inside='#6e1f2a'), ' opacity="0"')

def blush(spots, r, show=True):
    if not show: return ''
    return g('cheeks', ''.join(ell(x, y, r * 1.25, r * .78, BLUSH, ' opacity=".5"') for x, y in spots))

def mood_fx(mood, x, y, s=1.0):
    if mood == 'cheer':
        return g('fx', sparkle(x - 84 * s, y - 4 * s, 11 * s) + sparkle(x + 82 * s, y - 26 * s, 14 * s) + sparkle(x + 68 * s, y + 24 * s, 7 * s, '#ffe98a') + sparkle(x - 66 * s, y - 42 * s, 7 * s, '#ffe98a'))
    if mood == 'sleep': return g('fx', zzz(x + 50 * s, y - 30 * s, 13 * s))
    if mood == 'zap': return g('fx', bolt_small(x - 80 * s, y - 14 * s, 15 * s) + bolt_small(x + 82 * s, y - 26 * s, 12 * s) + bolt_small(x + 72 * s, y + 24 * s, 9 * s))
    if mood == 'think': return g('fx', circ(x + 62 * s, y - 36 * s, 4.5 * s, '#d5e4f3') + circ(x + 75 * s, y - 50 * s, 7 * s, '#d5e4f3') + circ(x + 91 * s, y - 68 * s, 10 * s, '#d5e4f3'))
    return ''

# ---------------------------------------------------------------- Piks (Igel, Seitenansicht nach rechts)

PIKS = dict(spike=tones('#6e4b35', light='#93684a', dark='#4e3324', line='#3b2519'),
            spike2=tones('#86603f', light='#a87d55', dark='#644430', line='#3b2519'),
            fur=tones('#f2cf9b', light='#fde6c2', dark='#d9ab70', line='#a77a4a'),
            face=tones('#f6d9aa', light='#fff0d6', dark='#dfb47c', line='#a77a4a'),
            paw=tones('#c98f5a', light='#dba574', dark='#a8723f', line='#7d5129'),
            nose=tones('#3a2a26', light='#5a453d', dark='#251a17', line='#1a1110'),
            inner='#ffb2b8')

def piks(mood):
    c = PIKS
    out = shadow(124, 82)
    hop = {'sad': 3, 'sleep': 5}.get(mood, 0)
    # Hinterer Arm (hinter dem Körper)
    arm_back = {'cheer': (156, 168, 150, 132), 'zap': (154, 172, 134, 156)}.get(mood, (154, 176, 152, 198))
    out += g('arm-l', limb('pk-al', arm_back[0], arm_back[1], arm_back[2], arm_back[3], 17, 14, c['paw'], contour=2.4, paw=c['paw'], paw_r=10))
    R('arm-l', arm_back[0], arm_back[1])
    # Füße
    feet = vell('pk-fb', 98, GROUND - 8, 17, 10, c['paw'], sh=(3, 3), lt=(-2, -2), lk=.5, contour=2.6, gloss=False)
    feet += vell('pk-ff', 166, GROUND - 8, 18, 10, c['paw'], sh=(3, 3), lt=(-2, -2), lk=.5, contour=2.6, gloss=False)
    out += g('feet', feet); R('feet', 132, GROUND - 6)
    # Körper (Bauch, liegt unter den Stacheln)
    bp = [(56, 176), (70, 146), (104, 128), (148, 128), (184, 146), (198, 176), (190, 204), (160, 216), (106, 218), (70, 206)]
    out += g('body', vblob('pk-b', bp, c['fur'], sh=(9, 7), lt=(-8, -6), lk=.62, contour=3))
    R('body', 128, 216)
    # Stacheln: eine Masse mit runden Spitzen, nach hinten gekämmt, plus einzelne Stachel-Linien
    C = (112, 148)
    puff = 1.1 if mood == 'zap' else (0.95 if mood == 'sad' else 1.0)
    n = 9; th0, th1 = 28, 214
    step = (th1 - th0) / (n - 1)
    pts = []
    for i in range(n):
        th = th0 + i * step
        rt = math.radians(th + 7)               # Spitze leicht nach hinten geneigt
        pts.append((C[0] + math.cos(rt) * 84 * puff, C[1] - math.sin(rt) * 74 * puff))
        if i < n - 1:
            rv = math.radians(th + step / 2)
            pts.append((C[0] + math.cos(rv) * 69 * puff, C[1] - math.sin(rv) * 61 * puff))
    for th in (236, 262, 292, 322, 350):          # Unterseite (liegt im Körper)
        r = math.radians(th)
        pts.append((C[0] + math.cos(r) * 58, C[1] - math.sin(r) * 34))
    sp = vblob('pk-sm', pts, c['spike'], sh=(10, 8), lt=(-10, -12), lk=.66, t=.95, contour=3.2, gloss=False)
    # einzelne Stacheln als helle und dunkle Striche (nur oben und hinten, damit es nicht unruhig wird)
    for i in range(1, n - 1, 2):
        th = th0 + i * step
        rt = math.radians(th + 7); rb = math.radians(th + 2)
        x1, y1 = C[0] + math.cos(rb) * 34, C[1] - math.sin(rb) * 28
        x2, y2 = C[0] + math.cos(rt) * 72 * puff, C[1] - math.sin(rt) * 63 * puff
        sp += line(f"M{f(x1)} {f(y1)}Q{f((x1 + x2) / 2 + 4)} {f((y1 + y2) / 2 - 4)} {f(x2)} {f(y2)}", c['spike']['light'], 4, ' opacity=".75"')
    for i in range(2, n - 1, 2):
        th = th0 + i * step
        rt = math.radians(th + 7); rb = math.radians(th + 2)
        x1, y1 = C[0] + math.cos(rb) * 40, C[1] - math.sin(rb) * 32
        x2, y2 = C[0] + math.cos(rt) * 70 * puff, C[1] - math.sin(rt) * 61 * puff
        sp += line(f"M{f(x1)} {f(y1)}Q{f((x1 + x2) / 2 + 3)} {f((y1 + y2) / 2 - 3)} {f(x2)} {f(y2)}", c['spike']['dark'], 3.4, ' opacity=".7"')
    out += g('spikes', sp); R('spikes', 118, 196)
    # Vorderer Arm
    arm_front = {'cheer': (180, 176, 206, 94), 'happy': (180, 176, 216, 104), 'think': (174, 186, 198, 172),
                 'zap': (174, 186, 214, 186), 'sad': (172, 188, 170, 206), 'sleep': (172, 188, 166, 206)}.get(mood, (174, 188, 182, 206))
    arm = limb('pk-ar', arm_front[0], arm_front[1], arm_front[2], arm_front[3], 19, 15, c['paw'], contour=2.6, paw=c['paw'], paw_r=11)
    arm_behind = mood in ('cheer', 'happy')   # erhobener Arm kommt hinter dem Kopf hervor
    if arm_behind:
        out += g('arm-r', arm)
    # Kopf: Gesicht als Tropfen zur Schnauze, Ohr dahinter, Stirn-Büschel darüber
    head = ''
    droop = 14 if mood == 'sad' else 0
    ear = vell('pk-ear', 150, 98 + droop * .4, 13, 15, c['face'], rotd=-20 - droop, sh=(3, 3), lt=(-2, -2), lk=.5, contour=2.6, gloss=False)
    ear += path(blob(ellipse_pts(151, 100 + droop * .4, 6.5, 8.5, 10, -20 - droop)), c['inner'])
    head += g('ear', ear); R('ear', 152, 110)
    fp = [(130, 116), (146, 96), (172, 90), (198, 100), (214, 116), (226, 133), (229, 147), (219, 158), (196, 166), (168, 176), (140, 170), (126, 146)]
    head += vblob('pk-f', fp, c['face'], sh=(8, 7), lt=(-7, -8), lk=.6, contour=3)
    # Augen (Seitenansicht: ein großes Auge, das hintere ahnt man als Rand)
    ex, ey_ = eye_set(mood, [(178, 123, 14, 16.5, 10.5)], look=(3, 1), lid_col=c['face']['base'])
    head += ex + ey_
    head += brow_set(mood, [(180, 99)], 9, c['spike']['dark'])
    head += blush([(192, 150)], 8, mood not in ('sad', 'zap'))
    # Nase (Kugel an der Schnauzenspitze)
    head += vell('pk-n', 226, 141, 9.5, 8.5, c['nose'], sh=(2.5, 2.5), lt=(-2, -2), lk=.45, contour=0, gloss=True)
    head += mouth_for(mood, 205, 159, 9) + talk_mouth(205, 159, 8.5)
    out += g('head', head)
    if not arm_behind:
        out += g('arm-r', arm)
    R('arm-r', arm_front[0], arm_front[1])
    R('head', 160, 176); R('pupils', 178, 123)
    if mood == 'sad': out += g('fx', tear(190, 140, 6.5), ' opacity=".95"')
    out += mood_fx(mood, 150, 84, .95)
    return out

# ---------------------------------------------------------------- die anderen Tiere
# Aufbau und Posen kommen aus characters_v4 (Formen, Requisiten, Stimmungen); die Zeichen-Bausteine werden hier durch
# die plastischen Versionen ersetzt: jede Fläche dreistufig mit Kontur, konische Glieder mit Pfoten, große Augen mit Stern-Glanz.
import characters_v4 as v4

def _sblob(cid, pts, base, shade, o=(-8, -7), t=1.0):
    T = tones(base, dark=shade)
    big = max(p[0] for p in pts) - min(p[0] for p in pts) > 40
    return vblob(cid, pts, T, sh=(-o[0], -o[1]), lt=(-6, -8), lk=.6, t=t, contour=3 if big else 2.4, gloss=big)

def _sell(cid, cx, cy, rx, ry, base, shade, o=(-7, -6), n=16, rotd=0):
    return _sblob(cid, ellipse_pts(cx, cy, rx, ry, n, rotd), base, shade, o)

def _scirc(cid, cx, cy, r, base, shade, o=(-7, -6)):
    return _sblob(cid, ellipse_pts(cx, cy, r, r, 18), base, shade, o)

def _shade_shape(cid, d_base, d_lit, base, shade):
    T = tones(base, dark=shade)
    return (f'<clipPath id="{cid}"><path d="{d_base}"/></clipPath>' + path(d_base, T['dark']) + f'<g clip-path="url(#{cid})">' + path(d_lit, T['base']) + '</g>'
            + f'<path d="{d_base}" fill="none" stroke="{T["line"]}" stroke-width="2.6" stroke-linejoin="round"/>')

def _eyes(mood, L, R, rx, ry, pr, look=(2, 1), bead=False, lid_col=None):
    k = 1.0 if bead else 1.08
    return eye_set(mood, [(L[0], L[1], rx * k, ry * k, pr * k), (R[0], R[1], rx * k, ry * k, pr * k)], look=look, lid_col=lid_col, bead=bead)

def _arm(cls, sx, sy, length, width, outward, side, col, paw_col, extra='', paw_r=None):
    a = math.radians(outward)
    ex = sx + side * length * math.sin(a); ey = sy + length * math.cos(a)
    T = tones(col); P = tones(paw_col)
    inner = limb(f'{v4.CUR}-{cls}', sx, sy, ex, ey, width * 1.05, width * .8, T, contour=2.6, paw=P, paw_r=paw_r or width * .6) + extra
    v4.RIG.setdefault(v4.CUR, {})[cls] = [round(sx), round(sy)]
    return g(cls, inner), (ex, ey)

v4.sblob = _sblob; v4.sell = _sell; v4.scirc = _scirc; v4.shade_shape = _shade_shape
v4.eyes = _eyes; v4.arm = _arm; v4.INK = INK

def from_v4(key):
    def fn(mood):
        v4.CUR = key
        v4.RIG.setdefault(key, {})
        body = getattr(v4, key)(mood)
        RIG.setdefault(key, {}).update(v4.RIG.get(key, {}))
        return body
    return fn

CAST = {'piks': ('piks', piks)}
for _k, _prefix in [('flitz', 'flitz'), ('baer', 'char-baer'), ('fuchs', 'char-fuchs'), ('nuss', 'char-nuss'), ('bruno', 'char-bruno'),
                    ('otti', 'char-otti'), ('rocco', 'char-rocco'), ('tilda', 'char-tilda'), ('hoppel', 'char-hoppel')]:
    CAST[_k] = (_prefix, from_v4(_k))

def save(out, name, mood, body):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{body}</svg>'
    open(os.path.join(out, f'{name}-{mood}.svg'), 'w').write(s)

def main():
    global CUR
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    only = sys.argv[2:] or list(CAST)
    for key in only:
        prefix, fn = CAST[key]
        for m in MOODS:
            CUR = key
            RIG.setdefault(key, {})
            save(out, prefix, m, fn(m))
    here = os.path.dirname(os.path.abspath(__file__))
    p = os.path.join(here, 'rig_v5.json')
    old = json.load(open(p)) if os.path.exists(p) else {}
    old.update(RIG)
    json.dump(old, open(p, 'w'), indent=1)
    print('ok', len(only), 'Figuren')

if __name__ == '__main__':
    main()
