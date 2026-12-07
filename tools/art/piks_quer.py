"""piks_quer.py – Piks als echter Igel: quer auf vier Füßen, von der Seite. Gleiches 3D-Verfahren wie chars_v9.py (puppet3d.py),
gleiche Farben wie Piks. Kopf steckt im Stachelmantel (Stirn-Stacheln), Gesicht aus Fell, Fellbüschel am Mantelrand. Jede Ebene wird genau EIN <path> (keine Kreise, Ellipsen oder Rechtecke), jede Ebene hat eine ID.

Aufruf: python3 -I tools/art/piks_quer.py OUTDIR      → piks-quer-rechts.svg, piks-quer-links.svg, piks-quer-schraeg.svg, piks-quer-laufen.svg
"""
import sys, os, re, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from puppet3d import (Blob, Multi, Decal, Model, egg, limb, rot, ellipse, circle, seg, arc, side, front, where,
                      layers_to_svg, bbox, transform_layers)

HEAD, FUR, FEET, FEATURE = '#FFD9A8', '#F2BE86', '#E4A66C', '#C98F62'
FACE, FACE_D, CHEEK, MASK, FUR_D = '#C98F62', '#A9734C', '#E4A66C', '#7A4630', '#E4A66C'
SPIKE_BASE, TONES = '#8A5236', ['#A56644', '#8A5236', '#B5764F']
INK, NOSE = '#132433', '#5A3524'


def align_y(n):
    """Drehung, die +y auf den Einheitsvektor n legt."""
    a = np.array([0, 1.0, 0])
    v = np.cross(a, n)
    c = float(a @ n)
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3) if c > 0 else rot(180, 0, 0)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx / (1 + c)


def model(step=0.0, blink=False):
    """step: Laufphase (0 = stehen, sonst Beine im Kreuzgang)."""
    L = []
    # Körper liegt längs (vorn = +z), Unterseite hell
    body = Blob('body', FUR, egg(170, 104, 84, y0=-85, peak=0.5, pt=2.2, pb=2.2), n=2.2, nu=56, nv=34, pos=(0, 60, 0), R=rot(90, 0, 0),
                shade=FEET, shade_thr=-0.25)
    L.append(body)
    # Stachelmantel: großer brauner Rücken, unten bleibt ein heller Streifen Bauchfell
    mx, my, mz, mc = 64.0, 48.0, 98.0, np.array([0, 76.0, -8.0])
    mantle = Blob('mantel', SPIKE_BASE, egg(2 * mz, 2 * mx, 2 * my, y0=-mz, peak=0.52, pt=2.3, pb=2.4), n=2.2, nu=60, nv=40,
                  pos=tuple(mc), R=rot(90, 0, 0), occluders=['body'], mode='over', shade='#7A4630', shade_thr=-0.25, cls='spikes')
    L.append(mantle)
    # Stacheln: Kegel auf dem Mantel, nach hinten gekämmt, drei Brauntöne in Reihen
    n = 200
    groups = {0: [], 1: [], 2: []}
    for i in range(n):
        yv = 1 - 2 * (i + 0.5) / n
        r = math.sqrt(1 - yv * yv)
        ph = math.pi * (3 - math.sqrt(5)) * i
        d = np.array([r * math.cos(ph), yv, r * math.sin(ph)])
        if d[1] < -0.32 or d[2] > 0.82 or (d[2] > 0.5 and d[1] < 0.42):
            continue
        p = mc + d * np.array([mx, my, mz])
        nrm = np.array([d[0] / mx, d[1] / my, d[2] / mz])
        nrm /= np.linalg.norm(nrm)
        nrm = nrm + np.array([0, 0.12, -0.85])
        nrm /= np.linalg.norm(nrm)
        ln = 40 - 12 * max(0.0, d[2])
        groups[int((yv + 1) * 7) % 3].append(Blob(f'st{i}', '#000', limb(ln, 9, 1.6, flat=0.6), nu=12, nv=8, pos=tuple(p - nrm * 9), R=align_y(nrm)))
    for k, parts in groups.items():
        L.append(Multi(f'stacheln{k + 1}', TONES[k], parts, occluders=['mantel', 'body'], mode='over', order=10 + k, cls='spikes'))
    # Kopf: steckt mit Hinterkopf und Stirn im Stachelmantel (wird dort echt verdeckt), nur Gesicht und Schnauze schauen heraus.
    # Fell statt Haut: brauner Fellton, dunklere Augenmaske, helle Wangen; kurze Fellbüschel am Rand zum Mantel.
    head = Blob('head', FACE, egg(60, 64, 66, y0=-30, peak=0.5, pt=2.3, pb=2.2), n=2.25, nu=60, nv=40, pos=(0, 58, 80), R=rot(14, 0, 0),
                occluders=['mantel'], order=40, shade=FACE_D, shade_thr=-0.25, cls='face', group='head')
    head.decals.append(Decal('face', CHEEK, where(lambda c: np.minimum(-4 - c['y'] + 0.25 * c['z'], 40 + c['z']))))
    ez, ey = 12.0, 10.0
    head.decals.append(Decal('face', MASK, side(ellipse(ez + 1, ey - 1, 17, 15, -20))))
    if blink:
        head.decals.append(Decal('eyes', INK, side(arc(ez, ey + 2, 9, 200, 340, 3.2))))
    else:
        head.decals.append(Decal('eyes', '#FFFFFF', side(ellipse(ez, ey, 11, 14))))
        head.decals.append(Decal('pupils', INK, side(ellipse(ez + 4, ey + 2, 5.6, 8.4))))
        head.decals.append(Decal('pupils', '#FFFFFF', side(circle(ez + 5.8, ey + 5.6, 2.3))))
    L.append(head)
    # Stirn-Stacheln: eine Reihe kurzer Stacheln auf dem Kopf, nach hinten gekämmt, gehen in den Mantel über
    fr = []
    for i in range(9):
        ang = -60 + 15 * i
        x = 26 * math.sin(math.radians(ang))
        p = np.array([x, 26 - 4 * abs(math.sin(math.radians(ang))), 6.0])
        nrm = np.array([x / 60, 0.55, -1.0]); nrm /= np.linalg.norm(nrm)
        fr.append(Blob(f'fs{i}', '#000', limb(24, 8, 1.6, flat=0.6), nu=12, nv=8, pos=tuple(p), R=align_y(nrm)))
    L.append(Multi('stirn-stacheln', TONES[0], fr, parent=head, occluders=['head'], mode='over', order=20, cls='spikes', group='head'))
    # Ohr: klein, rund, sitzt unter dem Mantelrand
    for sx in (-1, 1):
        ear = Blob(f'ear-{"l" if sx < 0 else "r"}', FACE, egg(14, 15, 7, y0=0, peak=0.5), nu=24, nv=16, parent=head, pos=(sx * 24, 16, -6),
                   R=rot(-10, sx * 70, 0), occluders=['head', 'mantel'], group='head', shade=FACE_D, shade_thr=-0.35)
        ear.decals.append(Decal('ear', MASK, front(ellipse(0, 7, 4, 4.5))))
        L.append(ear)
    # Fellbüschel am Mantelrand (Wange und Flanke), damit nirgends nackte Haut sichtbar ist
    tufts = []
    rng = np.random.default_rng(7)
    for i in range(22):
        t = i / 21
        z = 60 - 150 * t
        y = 44 + 9 * math.sin(math.pi * t)
        for sx in (-1, 1):
            nrm = np.array([sx * 0.5, -0.8, -0.35]) + rng.normal(0, 0.15, 3); nrm /= np.linalg.norm(nrm)
            ln = 9 + 5 * rng.random()
            tufts.append(Blob(f'ft{i}{sx}', '#000', limb(ln, 5, 1.2, flat=0.7), nu=10, nv=6, pos=(sx * 44, y + rng.normal(0, 1.5), z + rng.normal(0, 2)), R=align_y(nrm)))
    L.append(Multi('fell', FACE, tufts, occluders=['mantel'], mode='under', order=-5, cls='body'))
    # Schnauze: spitz nach vorn-unten, Fell, dunkle Nase, Mund als Bogen an der Seite
    snout = Blob('snout', CHEEK, limb(26, 12, 6.5, flat=0.95), nu=36, nv=22, parent=head, pos=(0, -14, 24), R=rot(100, 0, 0),
                 occluders=['head'], mode='over', order=2, cls='face', group='head', shade=FACE_D, shade_thr=-0.35)
    snout.decals.append(Decal('mo', MASK, where(lambda c: np.minimum(seg(9.5, 5, 7, 16, 1.7)(c['z'], c['y']), np.abs(c['nx']) * 40))))
    L.append(snout)
    nose = Blob('nose', NOSE, egg(12, 13, 11, y0=-6, peak=0.55), nu=24, nv=14, parent=snout, pos=(0, 29, 0.5), R=rot(-90, 0, 0),
                occluders=['snout', 'head'], mode='over', order=5, cls='face', group='head')
    nose.decals.append(Decal('face', '#FFFFFF', where(lambda c: np.minimum(circle(-2, 2.5, 2.0)(c['z'], c['y']), c['ny'] * 40)), opacity=0.4))
    L.append(nose)
    # Beine: kurze Stummel mit Pfoten; Kreuzgang beim Laufen
    for nm, sx, z, ph in (('bein-vl', -1, 52, 0), ('bein-vr', 1, 52, 1), ('bein-hl', -1, -50, 1), ('bein-hr', 1, -50, 0)):
        sw = math.sin(step * 2 * math.pi + ph * math.pi) * 18 if step else 0.0
        lift = max(0.0, math.sin(step * 2 * math.pi + ph * math.pi)) * 5 if step else 0.0
        leg = Blob(nm, FEET, limb(30, 12, 11, flat=1.0), nu=20, nv=12, pos=(sx * 30, 34 + lift, z), R=rot(180 + sw, 0, 0),
                   occluders=['body', 'mantel'], mode='under', shade=FEATURE, shade_thr=-0.2, cls='feet')
        L.append(leg)
        paw = Blob(nm + '-pfote', FEET, egg(11, 22, 28, y0=-5.5, peak=0.5), nu=24, nv=12, parent=leg, pos=(0, 30, -5), R=rot(180, 0, 0),
                   occluders=['body', 'mantel'], mode='under', order=1, shade=FEATURE, shade_thr=-0.2, cls='feet')
        L.append(paw)
    # Schwänzchen hinten
    L.append(Blob('tail', FEET, limb(12, 7, 4), nu=14, nv=8, pos=(0, 52, -86), R=rot(-120, 0, 0), occluders=['body', 'mantel'], mode='under', cls='tail'))
    return Model(L, scale=1.0, floor=250.0, cx=200.0)


def export(M, yaw, pitch, path, box=(0, 0, 420, 300), pad=14):
    L = M.render(yaw, pitch, rig=False)
    b = bbox(L)
    k = min((box[2] - 2 * pad) / (b[2] - b[0]), (box[3] - 2 * pad) / (b[3] - b[1]))
    transform_layers(L, k, (b[0] + b[2]) / 2, b[3], box[2] / 2, box[3] - pad)     # auf den Boden stellen, waagrecht mittig
    svg = layers_to_svg(L, vb=box, ids=True)
    open(path, 'w').write(svg)
    el = re.findall(r'<([a-z]+)', svg)
    print(os.path.basename(path), {e: el.count(e) for e in sorted(set(el))}, f'{len(svg) // 1024} KB')


if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    export(model(), 90, 0, os.path.join(out, 'piks-quer-rechts.svg'))
    export(model(), -90, 0, os.path.join(out, 'piks-quer-links.svg'))
    export(model(), 60, 8, os.path.join(out, 'piks-quer-schraeg.svg'))
    export(model(step=0.25), 90, 0, os.path.join(out, 'piks-quer-laufen.svg'))
