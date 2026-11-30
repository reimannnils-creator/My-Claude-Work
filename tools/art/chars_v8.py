"""chars_v8.py – Figuren und Truhen nach Nils' Vorlagen (tools/art/vorlagen_nils/*.svg).

Die Vorlagen werden 1:1 übernommen (alle Pfade, Farben, Formen; nur auf 240er-Raster skaliert, Bodenschatten entfernt) und
in den Teile-Vertrag der App einsortiert. Für die 8 Stimmungen ändern sich nur Augen, Mund, Armhaltung und Effekte:
  idle   = Vorlage
  blink  = geschlossene Augen (Bogen)          happy = Wangenschnitt, offener Mund, ein Arm winkt
  cheer  = zugekniffen > <, lachen, beide Arme hoch, Funkeln
  sad    = Lid fällt nach außen, Blick nach unten, Träne, Mund nach unten
  think  = Blick nach oben rechts, Mund schief, Hand ans Kinn, Denkpunkte
  sleep  = ruhige Bögen, kleiner Mund, Zzz
  zap    = kleine Pupillen, Mund „o“, Arme seitlich weg, Blitze
Aufruf: python3 -I tools/art/chars_v8.py OUT_FIGUREN OUT_TRUHEN   (→ 80 Stimmungen + rig_v6.json, 4 Truhen)
"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svgflat import load, segs, to_d, mat_mul, parse_tf
from geo6 import f, P, circle, pill, rpoly, tri, star4
from chars_v7 import mouth_for, talk_mouth, fx_for, MOUTH, TONGUE

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vorlagen_nils')
MOODS = ['idle', 'blink', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap']
NAVY = '#132532'

# Einsortierung der Vorlagen-Pfade (Index nach dem Abflachen, 0 = Bodenschatten wird weggelassen)
SPEC = {
    'piks': dict(file='01_piks', feet=[1, 2, 9, 10], body=[3, 4, 5, 6, 7, 8], face=[11, 12, 13, 22, 23], ear=[14, 15],
                 eyes=[(16, 17, 18), (19, 20, 21)], mouth=[24, 25], around='#FFD9A8', feat='#5A3524', mouth_c=None),
    'flitz': dict(file='02_flitz', tail=[1], feet=[2, 3], wings=[([4, 5], -1), ([6, 7], 1)], body=[8, 9, 10, 11, 12, 13, 14, 15],
                  crest=[16, 17, 18], face=[19], eyes=[(20, 21, 22), (23, 24, 25)], beak=[26, 27], around='#EAF8FF', feat='#1453A3'),
    'baer': dict(file='03_bear_waldpost', feet=[1, 2], arms=[([3, 5], -1), ([4, 6], 1)], body=[7, 8],
                 ears=[[9, 11], [10, 12]], face=[13, 14, 21], eyes=[(15, 16, 17), (18, 19, 20)], mouth=[22],
                 around='#8E5E43', feat='#5A2E1B'),
    'fuchs': dict(file='04_prof_fuchs', tail=[1, 2], feet=[3, 4], arms=[([5, 7], -1), ([6, 8], 1)], body=[9, 10],
                  ears=[[11, 13], [12, 14]], face=[15, 16, 23], eyes=[(17, 18, 19), (20, 21, 22)], mouth=[24],
                  around='#FFFFFF', feat='#C9692B'),
    'nuss': dict(file='05_nuss', tail=[1, 2], feet=[3, 4], body=[9, 20, 21, 22], ears=[[5, 7], [6, 8]], face=[10, 17],
                 eyes=[(11, 12, 13), (14, 15, 16)], mouth=[18, 19], teeth=[18, 19], around='#F7DDB8', feat='#5A2E1B'),
    'bruno': dict(file='06_bruno_biber', tail=[1], feet=[2, 3], arms=[([4, 5], -1), ([6, 7], 1)], body=[8, 9],
                  ears=[[10], [11]], face=[12, 13, 20, 21], eyes=[(14, 15, 16), (17, 18, 19)], mouth=[22, 23], teeth=[22, 23],
                  around='#C98A4B', feat='#5A3A22'),
    'otti': dict(file='07_otti_otter', tail=[1], feet=[2, 3], arms=[([4, 5], -1), ([6, 7], 1)], body=[8, 9],
                 ears=[[10], [11]], face=[12, 13, 20], eyes=[(14, 15, 16), (17, 18, 19)], mouth=[21, 22],
                 around='#9B6A4F', feat='#5A2E1B'),
    'rocco': dict(file='08_rocco', tail=[1, 2, 3, 4, 5], feet=[6, 7], arms=[([8, 10], -1), ([9, 11], 1)], body=[12, 13],
                  ears=[[14, 16], [15, 17]], face=[18, 19, 20, 27], eyes=[(21, 22, 23), (24, 25, 26)], mouth=[28],
                  around='#4D4A73', feat='#4D4A73', closed='#EEEBFB'),
    'tilda': dict(file='09_tilda', shell=[3, 4, 5, 6, 7], feet=[1, 2], arms=[([8, 10], -1), ([9, 11], 1)], body=[12, 25, 26],
                  face=[13, 22, 23], eyes=[(14, 15, 16), (18, 19, 20)], lids=[17, 21], mouth=[24], around='#EEFAC0', feat='#7FA33A'),
    'hoppel': dict(file='10_hoppel', feet=[1, 2], ears=[[3, 4], [5, 6]], arms=[([7, 9], -1), ([8, 10], 1)], body=[11, 23, 24, 25],
                   face=[12, 19], eyes=[(13, 14, 15), (16, 17, 18)], mouth=[20, 21, 22], teeth=[22], around='#FFEFDA', feat='#A0703C'),
}

# Armwinkel je Stimmung (Grad, Bildschirm: 90 = nach unten); links = Arm auf der linken Bildseite
ARM_L = {'idle': None, 'blink': None, 'sleep': 100, 'sad': 96, 'happy': -122, 'cheer': -118, 'think': -38, 'zap': 188}
ARM_R = {'idle': None, 'blink': None, 'sleep': 80, 'sad': 84, 'happy': None, 'cheer': -62, 'think': 80, 'zap': -8}


def P2(x, y):
    return f'{f(x)} {f(y)}'


def el(it, d=None):
    if it['stroke'] and it['stroke'] != 'none':
        return (f'<path d="{d or it["d"]}" fill="none" stroke="{it["stroke"]}" stroke-width="{f(it["sw"])}" '
                f'stroke-linecap="round" stroke-linejoin="round"/>')
    return f'<path d="{d or it["d"]}" fill="{it["fill"]}"/>'


class Doc:
    def __init__(self):
        self.defs = []
        self.layers = []
        self.pivots = {}
        self.n = 0

    def clip(self, d):
        self.n += 1
        cid = f'cl{self.n}'
        self.defs.append(f'<clipPath id="{cid}"><path d="{d}"/></clipPath>')
        return cid

    def g(self, cls, items, pivot=None, hidden=False):
        if not items:
            return
        a = ' opacity="0"' if hidden else ''
        self.layers.append(f'<g class="{cls}"{a}>' + ''.join(items) + '</g>')
        if pivot:
            self.pivots[cls] = pivot

    def nest(self, cls, kids, pivot=None):
        inner = ''.join(f'<g class="{c}"{" opacity=\"0\"" if h else ""}>' + ''.join(it) + '</g>' for c, it, h in kids if it)
        self.layers.append(f'<g class="{cls}">{inner}</g>')
        if pivot:
            self.pivots[cls] = pivot

    def svg(self):
        defs = '<defs>' + ''.join(self.defs) + '</defs>' if self.defs else ''
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">' + defs + ''.join(self.layers) + '</svg>'


def items_with_clip(doc, it):
    if it['clip']:
        cid = doc.clip(it['clip'])
        return f'<g clip-path="url(#{cid})">{el(it)}</g>'
    return el(it)


def rotate_d(d, cx, cy, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    m = mat_mul(mat_mul((1, 0, 0, 1, cx, cy), (c, s, -s, c, 0, 0)), (1, 0, 0, 1, -cx, -cy))
    return to_d(segs(d), m)


def center(b):
    return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)


def arm_geom(items, idxs):
    """Schulter und Grundwinkel eines Arms: Hand = zweiter Pfad (Kreis), Schulter = fernstes Armende, eine halbe Armbreite nach innen."""
    arm, hand = items[idxs[0]], items[idxs[-1]]
    hc = center(hand['bbox'])
    pts = [tuple(map(float, p.split())) for p in __import__('re').findall(r'-?\d+(?:\.\d+)?\s-?\d+(?:\.\d+)?', arm['d'])]
    far = max(pts, key=lambda p: (p[0] - hc[0]) ** 2 + (p[1] - hc[1]) ** 2)
    dx, dy = hc[0] - far[0], hc[1] - far[1]
    L = math.hypot(dx, dy) or 1
    b = arm['bbox']
    half = min(b[2] - b[0], b[3] - b[1]) * 0.32
    sh = (far[0] + dx / L * half, far[1] + dy / L * half)
    return sh, math.degrees(math.atan2(hc[1] - sh[1], hc[0] - sh[0]))


def eye_set(doc, mood, items, eyes, around, feat, closed_col, lids=None):
    ge, gp, gc = [], [], []
    for k, (wi, pi, si) in enumerate(eyes):
        w = items[wi]
        x0, y0, x1, y1 = w['bbox']
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        ew, eh = x1 - x0, y1 - y0
        left = cx < 120 if len(eyes) > 1 else (k == 0)
        arc = lambda a, b, c: f'M{P2(*a)}Q{P2(*b)} {P2(*c)}'
        gc.append(f'<path d="{arc((cx - ew * 0.42, cy + 2), (cx, cy + 9), (cx + ew * 0.42, cy + 2))}" fill="none" stroke="{closed_col}" stroke-width="4.5" stroke-linecap="round"/>')
        if mood in ('blink', 'sleep'):
            if left:
                d = arc((cx - ew * 0.45, cy + 7), (cx - 2, cy + 1), (cx + ew * 0.45, cy + 1))
            else:
                d = arc((cx - ew * 0.45, cy + 1), (cx + 2, cy + 1), (cx + ew * 0.45, cy + 7))
            ge.append(f'<path d="{d}" fill="none" stroke="{closed_col}" stroke-width="4.5" stroke-linecap="round"/>')
            continue
        if mood == 'cheer':
            kk = 1 if left else -1
            d = f'M{P2(cx - kk * ew * 0.34, cy - 8)}L{P2(cx + kk * ew * 0.3, cy + 1)}L{P2(cx - kk * ew * 0.34, cy + 9)}'
            ge.append(f'<path d="{d}" fill="none" stroke="{closed_col}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
            continue
        ge.append(el(w))
        pb = items[pi]['bbox']
        pw, ph = pb[2] - pb[0], pb[3] - pb[1]
        pcx, pcy = center(pb)
        lx, ly = 0, 0
        if mood == 'zap':
            pw, ph = pw * 0.62, ph * 0.62
            pcx, pcy = cx, cy - 1
        elif mood == 'sad':
            ly = 5
        elif mood == 'think':
            lx, ly = 3, -4
        cid = doc.clip(w['d'])
        pup = [f'<path d="{pill(pcx + lx, pcy + ly, pw, ph)}" fill="{NAVY}"/>',
               f'<path d="{circle(pcx + lx - pw * 0.15, pcy + ly - ph * 0.24, max(1.8, pw * 0.22))}" fill="#FFFFFF"/>']
        if mood == 'happy':
            cut = rpoly([(cx - ew, cy + eh), (cx - ew, cy + eh * 0.22), (cx, cy + eh * 0.02), (cx + ew, cy + eh * 0.22), (cx + ew, cy + eh)], [1, 6, 12, 6, 1])
            pup.append(f'<path d="{cut}" fill="{around}"/>')
        if mood == 'sad':
            hi, lo = cy - eh * 0.55, cy - eh * 0.05
            a, b = (lo, hi) if left else (hi, lo)
            lid = rpoly([(cx - ew, cy - eh), (cx + ew, cy - eh), (cx + ew, b), (cx - ew, a)], 2)
            pup.append(f'<path d="{lid}" fill="{around}"/>')
        if lids and mood in ('idle', 'think'):
            pup.append(el(items[lids[k]]).replace('<path', '<path'))
        gp.append(f'<g clip-path="url(#{cid})">' + ''.join(pup) + '</g>')
    return ge, gp, gc


def figure(name, mood):
    sp = SPEC[name]
    items = load(os.path.join(SRC, sp['file'] + '.svg'), 0.6)
    doc = Doc()
    pick = lambda idxs: [items_with_clip(doc, items[i]) for i in idxs]
    bb = lambda idxs: (min(items[i]['bbox'][0] for i in idxs), min(items[i]['bbox'][1] for i in idxs),
                       max(items[i]['bbox'][2] for i in idxs), max(items[i]['bbox'][3] for i in idxs))
    if 'shell' in sp:
        doc.g('shell', pick(sp['shell']), pivot=(120, 190))
    if 'tail' in sp:
        b = bb(sp['tail'])
        doc.g('tail', pick(sp['tail']), pivot=(b[0] + 8, b[3] - 8))
    # Arme / Flügel (hinter dem Körper wie in der Vorlage)
    for key in ('arms', 'wings'):
        for idxs, side in sp.get(key, []):
            cls = ('arm-l' if side < 0 else 'arm-r') if key == 'arms' else ('wing-l' if side < 0 else 'wing-r')
            if key == 'wings':
                b = bb(idxs)
                sh = ((b[2] - 6) if side < 0 else (b[0] + 6), b[1] + 10)
                ang = {'happy': -50, 'cheer': -70, 'zap': -40}.get(mood, 0) * (1 if side < 0 else -1)
                doc.g(cls, [el(items[i], rotate_d(items[i]['d'], sh[0], sh[1], ang) if ang else None) for i in idxs], pivot=sh)
                continue
            sh, base = arm_geom(items, idxs)
            tgt = (ARM_L if side < 0 else ARM_R)[mood]
            rot = 0 if tgt is None else (tgt - base)
            rot = (rot + 180) % 360 - 180
            doc.g(cls, [el(items[i], rotate_d(items[i]['d'], sh[0], sh[1], rot) if rot else None) for i in idxs], pivot=sh)
    fb = bb(sp['feet'])
    doc.g('feet', pick(sp['feet']), pivot=(120, fb[3] - 4))
    body_b = bb(sp['body'])
    doc.g('body', pick(sp['body']), pivot=(120, body_b[3]))
    # Kopf
    face_b = bb(sp['face'])
    kids = []
    if 'ear' in sp:
        kids.append(('ear', pick(sp['ear']), False))
    for k, e in enumerate(sp.get('ears', [])):
        kids.append(('ear-l' if k == 0 else 'ear-r', pick(e), False))
        b = bb(e)
        doc.pivots['ear-l' if k == 0 else 'ear-r'] = (center(b)[0], b[3] - 4)
    if 'crest' in sp:
        kids.append(('crest', pick(sp['crest']), False))
        b = bb(sp['crest'])
        doc.pivots['crest'] = (center(b)[0], b[3])
    kids.append(('face', pick(sp['face']), False))
    closed = sp.get('closed', sp['feat'])
    ge, gp, gc = eye_set(doc, mood, items, sp['eyes'], sp['around'], sp['feat'], closed, sp.get('lids'))
    kids += [('eyes', ge, False), ('pupils', gp, False), ('eyes-closed', gc if mood not in ('blink', 'sleep', 'cheer') else [], True)]
    # Mund
    if 'beak' in sp:
        bk = bb(sp['beak'])
        mx, my = center(bk)
        if mood in ('happy', 'cheer', 'zap'):
            mo = [f'<path d="{pill(mx, my + 8, 14, 12)}" fill="{MOUTH}"/>'] + pick(sp['beak'])
        else:
            mo = pick(sp['beak'])
        talk = [f'<path d="{pill(mx, my + 8, 14, 12)}" fill="{MOUTH}"/>'] + pick(sp['beak'])
    else:
        mb = bb(sp['mouth'])
        mx, my = center(mb)
        my = mb[1] + 2
        teeth = pick(sp['teeth']) if 'teeth' in sp else []
        if mood == 'idle':
            mo = pick(sp['mouth'])
        else:
            mo = mouth_for(mood, mx, my, sp['feat'], w=20 if name != 'piks' else 16)
            if teeth and mood in ('happy', 'cheer', 'zap'):
                mo = mo + teeth
            elif teeth:
                mo = teeth + [m for m in mo if 'stroke' in m and mood not in ('blink',)][:0]
                mo = teeth
        talk = talk_mouth(mx, my, 20 if name != 'piks' else 16) + teeth
    kids += [('mo', mo, False), ('mo-talk', talk, True)]
    eye_c = center(bb([e[0] for e in sp['eyes']]))
    doc.nest('head', kids, pivot=(center(face_b)[0], face_b[3] - 6))
    doc.pivots['pupils'] = eye_c
    lx = items[sp['eyes'][0][0]]['bbox']
    doc.g('fx', fx_for(mood, (min(206, face_b[2] + 6), max(40, face_b[1] + 4)), (center(lx)[0] - 6, lx[3] + 2)), pivot=(190, 60))
    return doc


def chest(src, out):
    items = load(src, 0.3)
    doc = Doc()
    pick = lambda idxs: [items_with_clip(doc, items[i]) for i in idxs]
    doc.g('ch-sh', pick([0]))
    doc.g('ch-base', pick(list(range(1, 9))))
    doc.g('ch-lid', pick(list(range(9, 20))))
    doc.g('ch-lock', pick(list(range(20, 25))))
    svg = doc.svg().replace('viewBox="0 0 240 240" width="240" height="240"', 'viewBox="0 0 120 112" width="120" height="112"')
    open(out, 'w').write(svg)


def main():
    out, out_chest = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    rig = {}
    for n in SPEC:
        for m in MOODS:
            d = figure(n, m)
            prefix = n if n in ('piks', 'flitz') else f'char-{n}'
            open(os.path.join(out, f'{prefix}-{m}.svg'), 'w').write(d.svg())
            if m == 'idle':
                rig[n] = {k: [round(v[0], 1), round(v[1], 1)] for k, v in d.pivots.items()}
    json.dump(rig, open(os.path.join(out, 'rig_v6.json'), 'w'), indent=1)
    for src, dst in (('truhe_1_wald', 'chest-wald'), ('truhe_2_selten', 'chest-selten'), ('truhe_3_episch', 'chest-episch'), ('truhe_4_mega', 'chest-mega')):
        chest(os.path.join(SRC, src + '.svg'), os.path.join(out_chest, dst + '.svg'))
    print('ok', len(SPEC) * len(MOODS), 'Stimmungen, 4 Truhen')


if __name__ == '__main__':
    main()
