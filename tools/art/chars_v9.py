"""chars_v9.py – die 10 better/vok-Figuren als 3D-Modelle im Aufbau von Duolingos Figuren (eigene Tiere, keine Kopie):
ein großer Kopf-Rumpf aus weichen Formen, hochstehende weiße Pillen-Augen dicht beieinander, Pupille oben mit Glanzpunkt,
kleine Nase/Schnabel mit Glanz, helle Gesichtsmaske, kurze dicke Arme, flache Füße, ein Schatten-Ton je Farbe, keine Umrisse.
Farben und Merkmale stammen aus Nils' Vorlagen (tools/art/vorlagen_nils). Technik: puppet3d.py.

Aufruf:
  python3 -I tools/art/chars_v9.py moods OUTDIR [figur …]     App-Dateien (Vorderansicht, alle Stimmungen) + rig_v9.json
  python3 -I tools/art/chars_v9.py turn OUTDIR [figur …]      Drehansichten 0…180° in 15°-Schritten (+ oben/unten)
"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from puppet3d import *

INK = '#132532'          # Pupille, Nase (dunkel)
WHITE = '#FFFFFF'
MOUTH, TONGUE = '#B03A3A', '#F15A5A'

# ---------------------------------------------------------------------------------------------- Stimmungen
# eyes: open | closed (Bogen nach unten, schlafend) | joy (Bogen nach oben) | squeeze (> <)
# (Kopfneigung der 8 alten Stimmungen macht die App selbst – MascotView –, deshalb hier ohne tilt.)
# cut:  Lid-/Wangenschnitt über dem Augenweiß: happy | sad | tired | smug | angry | None
# pupil: Größe (1 = normal), look: (dx, dy) Blickrichtung in Einheiten
# mouth: smile | open | grin | o | frown | flat | tongue
# arms: (links, rechts) je (rz, rx) – rz = Winkel in der Bildebene (0 = hängt, 90 = waagerecht nach außen, 180 = hoch), rx = nach vorn
MOODS = {
    'idle':  dict(eyes='open', mouth='smile', arms=((14, 0), (14, 0))),
    'blink': dict(eyes='closed', mouth='smile', arms=((14, 0), (14, 0))),
    'happy': dict(eyes='open', cut='happy', mouth='open', arms=((14, 0), (128, 14))),
    'cheer': dict(eyes='joy', mouth='grin', arms=((136, 10), (136, 10))),
    'sad':   dict(eyes='open', cut='sad', look=(0, -3), mouth='frown', arms=((6, 0), (6, 0)), droop=1),
    'think': dict(eyes='open', look=(5, 5), mouth='flat', arms=((14, 0), (-22, 122))),
    'sleep': dict(eyes='closed', mouth='o', arms=((8, 0), (8, 0)), droop=1),
    'zap':   dict(eyes='open', pupil=0.55, mouth='open', arms=((95, 0), (95, 0))),
    # neue Ausdrücke
    'proud': dict(eyes='open', cut='smug', mouth='smile', arms=((112, 0), (112, 0)), tilt=-3),
    'love':  dict(eyes='joy', mouth='open', arms=((-28, 100), (-28, 100)), tilt=6),
    'laugh': dict(eyes='squeeze', mouth='grin', arms=((-22, 72), (124, 10)), tilt=-7),
    'wow':   dict(eyes='open', pupil=0.75, look=(0, 3), mouth='o', arms=((70, 0), (70, 0))),
    'angry': dict(eyes='open', cut='angry', mouth='frown', arms=((30, -12), (30, -12))),
    'wink':  dict(eyes='wink', mouth='grin', arms=((14, 0), (126, 16)), tilt=-5),
    'shy':   dict(eyes='open', cut='happy', look=(-5, -3), mouth='smile', arms=((-26, 62), (-26, 62)), tilt=7),
    'wave':  dict(eyes='open', mouth='open', arms=((14, 0), (140, 12)), tilt=-3),
    # v10 (Ausschnitte 7664–7702): kecker Blick, Staunen mit Händen an den Wangen, Schaumfinger-Jubel, Gold-Figur mit weit offenen Armen
    'smug':  dict(eyes='open', cut='smug', look=(6, 1), mouth='smirk', arms=((58, 0), (98, 0)), tilt=-9),
    'awe':   dict(eyes='open', pupil=1.1, look=(0, 3), mouth='owide', arms=((-10, 120), (-10, 120))),
    'foam':  dict(eyes='open', look=(7, -5), mouth='open', arms=((26, 0), (154, 6)), tilt=-7, tuck=1, prop='foam'),
    'glow':  dict(eyes='open', pupil=0.8, look=(0, 2), mouth='o', arms=((62, 0), (62, 0)), sparkle=1),
}
# Posen für Standbilder aus anderen Winkeln: lean = Drehung der ganzen Figur (rx, ry, rz), feet = Füße angezogen
POSES = {
    'jump':  dict(eyes='open', cut='happy', mouth='grin', arms=((150, 20), (150, 20)), lean=(-8, 0, -6), tuck=1),
    'fly':   dict(eyes='open', mouth='open', arms=((100, -20), (100, -20)), lean=(34, 0, 8), tuck=1, look=(0, 4)),
    'run':   dict(eyes='open', mouth='grin', arms=((40, 60), (40, -50)), lean=(14, 0, 0), stride=1),
    'peek':  dict(eyes='open', look=(6, 0), mouth='smile', arms=((14, 0), (14, 0)), lean=(0, 0, -14), tilt=-10),
}
MOODS.update(POSES)


def lighter(hexc, k=0.16):
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    return '#%02X%02X%02X' % tuple(int(v + (255 - v) * k) for v in (r, g, b))


def darker(hexc, k=0.84):
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    return '#%02X%02X%02X' % (int(r * k), int(g * k), int(b * k))


# ---------------------------------------------------------------------------------------------- gemeinsame Bauteile

def eye_decals(S, m, around, front=face):
    lid_c, cheek_c = S.get('lid_color', around), S.get('cheek_color', around)
    """Augen auf dem Kopf: Weiß, Pupille mit Glanz, Lidschnitt, geschlossene Bögen. around = Farbe um das Auge (für Lider)."""
    ex, ey, hw, hh = S.get('eye', (21.5, 56, 15.5, 20))
    look = m.get('look', (0, 0))
    ps = m.get('pupil', 1.0)
    pw, ph = S.get('pupil', (7.6, 11.4))
    pin = S.get('pupil_in', 3.4)          # Pupille sitzt etwas zur Mitte hin
    pup = 2.5                              # und etwas nach oben
    feat = S.get('closed_color', S['feature'])
    white = mirror(pill(ex, ey, hw, hh))
    eyes_mode = m.get('eyes', 'open')
    D = []

    def pupil_shape(sgn):
        cx = sgn * (ex - pin) + look[0]
        cy = ey + pup + look[1]
        return pill(cx, cy, pw * ps, ph * ps), circle(cx - 3.0 * ps, cy + 5.2 * ps, 3.9 * ps)

    sides = [-1, 1]
    open_sides = [s for s in sides if not (eyes_mode == 'wink' and s == 1)]
    if eyes_mode in ('open', 'wink'):
        wshape = U(*[pill(s * ex, ey, hw, hh) for s in open_sides])
        D.append(Decal('eyes', WHITE, front(wshape)))
        pups = [pupil_shape(s) for s in open_sides]
        D.append(Decal('pupils', INK, front(I(U(*[p[0] for p in pups]), wshape))))
        D.append(Decal('pupils', WHITE, front(I(U(*[p[1] for p in pups]), wshape))))
        cut = m.get('cut')
        if cut:
            lids, cheeks = [], []
            for s in open_sides:
                e = pill(s * ex, ey, hw + 0.6, hh + 0.6)
                if cut in ('happy', 'smug'):      # Wange schiebt von unten
                    cheeks.append(I(e, circle(s * ex, ey - hh * 2.05, hh * (1.45 if cut == 'happy' else 1.3))))
                if cut == 'sad':        # Lid fällt nach außen ab
                    lids.append(I(e, half(s * 0.42, 0.9, 0.9 * (ey + hh * 0.32) + 0.42 * ex)))
                elif cut == 'tired':    # flaches Lid
                    lids.append(I(e, half(0, 1, ey + hh * 0.36)))
                elif cut == 'smug':     # halbes Lid
                    lids.append(I(e, half(0, 1, ey + hh * 0.12)))
                elif cut == 'angry':    # Lid fällt nach innen ab
                    lids.append(I(e, half(-s * 0.5, 0.86, 0.86 * (ey + hh * 0.18) - 0.5 * ex)))
            if lids:
                D.append(Decal('eyes', lid_c, front(U(*lids))))
            if cheeks:
                D.append(Decal('eyes', cheek_c, front(U(*cheeks))))
    t = 4.6
    closed = {
        'closed': lambda s: arc(s * ex, ey + hh * 0.55, hh * 0.85, 232, 308, t),
        'joy': lambda s: arc(s * ex, ey - hh * 0.75, hh * 0.9, 50, 130, t),
        'squeeze': lambda s: U(seg(s * (ex + hw * 0.7), ey + hh * 0.35, s * (ex - hw * 0.55), ey, t), seg(s * (ex - hw * 0.55), ey, s * (ex + hw * 0.7), ey - hh * 0.35, t)),
    }
    if eyes_mode in closed:
        D.append(Decal('eyes-closed', feat, front(U(closed[eyes_mode](-1), closed[eyes_mode](1)))))
    else:
        # für das Blinzeln in der App: geschlossene Augen liegen unsichtbar bereit
        D.append(Decal('eyes-closed', feat, front(U(closed['closed'](-1), closed['closed'](1)))))
        if eyes_mode == 'wink':
            D.append(Decal('eyes', feat, front(closed['joy'](1))))
    return D


def mouth_decals(S, m, cx, cy, w, color_line, talk=True, front=front):
    """Mund als Aufkleber (auf Schnauze oder Kopf) um (cx, cy), Breite w."""
    kind = m.get('mouth', 'smile')
    t = S.get('mouth_t', 3.4)
    D = []
    op = lambda: [Decal('mo', MOUTH, front(I(ellipse(cx, cy - w * 0.10, w * 0.50, w * 0.50), half(0, -1, -(cy + w * 0.12))))),
                  Decal('mo', TONGUE, front(I(ellipse(cx, cy - w * 0.52, w * 0.34, w * 0.26), ellipse(cx, cy - w * 0.10, w * 0.50, w * 0.50), half(0, -1, -(cy + w * 0.12)))))]
    if kind == 'smile':
        D.append(Decal('mo', color_line, front(arc(cx, cy + w * 0.55, w * 0.78, 232, 308, t))))
    elif kind == 'smirk':          # schiefes Grinsen: Bogen nach rechts gekippt, kleine Zungenspitze am Ende
        D.append(Decal('mo', color_line, front(arc(cx + w * 0.12, cy + w * 0.5, w * 0.78, 246, 330, t))))
        D.append(Decal('mo', TONGUE, front(ellipse(cx + w * 0.44, cy - w * 0.06, w * 0.17, w * 0.12, -30))))
    elif kind == 'owide':          # weit offener Mund (Staunen): hoher Oval mit Zunge
        D.append(Decal('mo', MOUTH, front(ellipse(cx, cy - w * 0.12, w * 0.34, w * 0.44))))
        D.append(Decal('mo', TONGUE, front(I(ellipse(cx, cy - w * 0.42, w * 0.24, w * 0.2), ellipse(cx, cy - w * 0.12, w * 0.34, w * 0.44)))))
    elif kind == 'frown':
        D.append(Decal('mo', color_line, front(arc(cx, cy - w * 0.95, w * 0.78, 58, 122, t))))
    elif kind == 'flat':
        D.append(Decal('mo', color_line, front(seg(cx - w * 0.3, cy - w * 0.12, cx + w * 0.3, cy - w * 0.08, t))))
    elif kind == 'o':
        D.append(Decal('mo', MOUTH, front(ellipse(cx, cy - w * 0.2, w * 0.2, w * 0.24))))
    elif kind in ('open', 'tongue'):
        D += op()
    elif kind == 'grin':
        D.append(Decal('mo', MOUTH, front(I(ellipse(cx, cy + w * 0.02, w * 0.62, w * 0.56), half(0, -1, -(cy + w * 0.14))))))
        D.append(Decal('mo', TONGUE, front(I(ellipse(cx, cy - w * 0.50, w * 0.40, w * 0.26), ellipse(cx, cy + w * 0.02, w * 0.62, w * 0.56), half(0, -1, -(cy + w * 0.14))))))
    if talk and kind in ('smile', 'frown', 'flat', 'smirk'):
        for d in op():
            d.cls = 'mo-talk'
            D.append(d)
    return D


# ---------------------------------------------------------------------------------------------- Figuren

def critter(S, mood='idle'):
    """Grundbau aus einer Beschreibung S (Farben, Ohren, Schnauze, Schwanz …) und einer Stimmung."""
    m = dict(MOODS[mood]) if isinstance(mood, str) else dict(mood)
    if S.get('lid') and m.get('eyes', 'open') == 'open' and not m.get('cut'):
        m['cut'] = S['lid']                                     # Tildas schläfrige Lider
    fur, fur_d = S['fur'], S.get('fur_d') or darker(S['fur'])
    sthr = S.get('shade', -0.18)
    L = []
    bh, bw, bd = S.get('body', (80, 92, 74))
    body = Blob('body', S.get('body_color', fur), egg(bh, bw, bd, y0=3, peak=S.get('body_peak', 0.42), pt=2.3, pb=2.3), n=2.2, nu=56, nv=34,
                pos=(0, m.get('hop', 0), 0), R=rot(*m.get('lean', (0, 0, 0))), shade=S.get('body_d', fur_d), shade_thr=sthr, anim=False)
    if S.get('belly'):
        bx, by = S.get('belly_size', (27, 30))
        body.decals.append(Decal('body', S['belly'], front(ellipse(0, S.get('belly_y', 36), bx, by))))
    for d in S.get('body_decals', []):
        body.decals.append(Decal('body', d[0], d[1]))
    L.append(body)
    # Kopf
    hh_, hw_, hd_ = S.get('head', (98, 114, 98))
    head = Blob('head', S.get('head_color', fur), egg(hh_, hw_, hd_, y0=-4, peak=S.get('head_peak', 0.47), pt=S.get('head_pt', 2.7), pb=2.3), n=2.35, nu=72, nv=44,
                parent=body, pos=(0, S.get('neck', bh - 20), 6), R=rot(m.get('droop', 0) * 6, 0, m.get('tilt', 0)), occluders=['body'], cls='face', group='head',
                shade=S.get('head_d', fur_d), shade_thr=sthr - 0.12, rig_mode='over')
    if S.get('glow', True):
        hc = S.get('head_color', fur)
        head.decals.append(Decal('face', lighter(hc), where(lambda c: (c['lit'] - 0.90) * 100)))
    around = S.get('head_color', fur)
    for d in S.get('head_decals', []):
        head.decals.append(Decal('face', d[0], d[1]))
    if S.get('mask'):
        head.decals.append(Decal('face', S['mask'], face(S['mask_shape'])))
        around = S['mask']
    if S.get('band'):
        head.decals.append(Decal('face', S['band'], face(S['band_shape'])))
        around = S['band']
    head.decals += eye_decals(S, m, around)
    if S.get('mouth_on_head'):
        my, mw = S['mouth_on_head']
        head.decals += mouth_decals(S, m, 0, my, mw, S['feature'], front=face)
    for d in S.get('face_marks', []):
        head.decals.append(Decal('face', d[0], face(d[1])))
    head.r0 = hd_ / 2 * 0.97
    L.append(head)
    # Ohren
    e = S.get('ear')
    if e:
        for side in (-1, 1):
            name = 'ear-' + ('l' if side < 0 else 'r')
            prof = e['prof'] if not (side > 0 and e.get('prof_r')) else e['prof_r']
            x, y, z = e['pos']
            perk = -3 * m.get('droop', 0)
            ear = Blob(name, e.get('color', fur), prof, nu=30, nv=22, parent=head, pos=(side * x, y, z),
                       R=rot(e.get('back', 0), 0, -side * (e.get('tilt', 20) - perk)) @ rot(0, side * e.get('turn', 0), 0), occluders=['head', 'body'], group='head',
                       shade=darker(e.get('color', fur)), shade_thr=-0.35)
            if e.get('inner'):
                ear.decals.append(Decal(name, e['inner'][0], front(e['inner'][1])))
            L.append(ear)
    # Schnauze + Nase + Mund + Zähne
    sn = S.get('snout')
    if sn:
        sw, sh, sd, sy, sz = sn
        snout = Blob('snout', S['snout_color'], egg(sh, sw, sd, y0=-sh / 2, peak=0.5, pt=2.3, pb=2.2), n=2.2, nu=44, nv=26, parent=head,
                     pos=(0, sy, sz), R=rot(S.get('snout_pitch', 10), 0, 0), occluders=['head', 'body'], cls='face', group='head', anim=False, face=True)
        if not S.get('mouth_on_head'):
            snout.decals += mouth_decals(S, m, 0, S.get('mouth_y', -sh * 0.10), S.get('mouth_w', sw * 0.42), S['feature'])
        L.append(snout)
        nw, nh = S.get('nose', (15, 10))
        nose = Blob('nose', S.get('nose_color', INK), egg(nh, nw, nh * 0.9, y0=-nh / 2, peak=0.58, pt=2.4, pb=2.0), nu=28, nv=16, parent=snout,
                    pos=(0, S.get('nose_y', sh * 0.27), sd / 2 - nh * 0.12), occluders=['snout', 'head', 'body'], cls='face', group='head', anim=False, order=3, face=True)
        nose.decals.append(Decal('face', '#FFFFFF', front(ellipse(-nw * 0.18, nh * 0.2, nw * 0.2, nh * 0.13, 20)), opacity=0.35))
        L.append(nose)
        if S.get('teeth'):
            tw, th = S['teeth']
            teeth = Blob('teeth', WHITE, egg(th, tw, 5, y0=-th, peak=0.6, pt=4, pb=3.2), n=3, nu=24, nv=12, parent=snout,
                         pos=(0, S.get('teeth_y', -sh * 0.2), S.get('teeth_z', sd / 2 - 4.5)), occluders=['snout', 'head', 'body'], cls='face', group='head', anim=False, order=5, face=True)
            teeth.decals.append(Decal('face', '#E2E2E2', front(pill(0, -th / 2, 0.5, th))))
            L.append(teeth)
    # Arme (oder Flügel)
    al, ar = m.get('arms', ((14, 0), (14, 0)))
    ax, ay, az = S.get('shoulder', (41, bh - 23, 8))
    alen, ar0, ar1 = S.get('arm', (40, 13.5, 12.5))
    an = S.get('arm_name', 'arm')
    acol = S.get('arm_color', fur)
    for side, (rz, rx) in ((-1, al), (1, ar)):
        nm = f'{an}-' + ('l' if side < 0 else 'r')
        prof = S['arm_prof'] if S.get('arm_prof') else limb(alen, ar0, ar1, flat=0.86)
        arm = Blob(nm, acol, prof, nu=28, nv=20, parent=body, pos=(side * ax, ay, az), R=rot(-rx, 0, 0) @ rot(0, 0, 180 + side * rz),
                   occluders=['body', 'head'], shade=S.get('arm_d', darker(acol)), shade_thr=-0.3, order=700)
        if S.get('paw'):
            arm.decals.append(Decal(nm, S['paw'], band(S.get('paw_at', 0.74), 1.01)))
        L.append(arm)
    # Füße
    fw, fh, fd = S.get('foot', (30, 15, 40))
    for side in (-1, 1):
        tuck = m.get('tuck', 0)
        st = m.get('stride', 0) * side
        L.append(Blob('foot' + ('L' if side < 0 else 'R'), S.get('foot_color', fur_d), egg(fh, fw, fd, y0=0, peak=0.4, pt=2.2, pb=3.0), nu=28, nv=14, parent=body,
                      pos=(side * S.get('foot_x', 23), 6 * tuck + 5 * abs(st) * (st > 0), S.get('foot_z', 14) - 8 * tuck + 14 * st), R=rot(-30 * tuck - 24 * st, 0, 0),
                      occluders=['body'], cls='feet', anim=False, rig_mode='over', order=-200))
    # Schwanz
    t = S.get('tail')
    if t:
        wag = 0
        tail = Blob('tail', t.get('color', fur), t['prof'], nu=t.get('nu', 36), nv=t.get('nv', 30), n=t.get('n', 2.0), parent=body, pos=t['pos'], R=t['R'],
                    occluders=['body', 'head'], shade=t.get('shade', darker(t.get('color', fur))), shade_thr=t.get('thr', -0.25), order=-300)
        for d in t.get('decals', []):
            tail.decals.append(Decal('tail', d[0], d[1]))
        L.append(tail)
    if S.get('_extra'):
        S['_extra'](L, body, head, m, S)
    sc, dx = S.get('_fit', (1.12, 0.0))
    return Model(L, scale=sc, cx=120.0 + dx)


# ---- Ohr-Profile
def round_ear(w=36, h=34, d=18):
    return egg(h, w, d, y0=-10, peak=0.55)


def point_ear(w=36, h=46, d=16):
    return shape([(-10, 0, 0), (-4, w * 0.40, d * 0.4), (6, w * 0.5, d * 0.5), (h * 0.55, w * 0.30, d * 0.36), (h * 0.88, w * 0.10, d * 0.18), (h, 0, 0)])


# ---- Bär Waldpost: rund, kräftig, runde Ohren, große helle Schnauze
BEAR = dict(fur='#8E5E43', fur_d='#774D36', feature='#6F4A33', belly='#F2D2A9', snout=(50, 38, 30, 21, 37), snout_color='#F2D2A9',
            nose=(16, 11), nose_color='#3C3C3C', paw='#774D36', foot_color='#774D36',
            ear=dict(prof=round_ear(), pos=(39, 80, -2), tilt=24, inner=('#F2D2A9', ellipse(0, 9, 9.5, 9.5))))

# ---- Prof. Fuchs: spitze Ohren, weiße Wangen, schmale Schnauze, buschiger Schwanz mit weißer Spitze
FOX = dict(fur='#FF9600', fur_d='#E58300', feature='#C9692B', lid_color='#FF9600', cheek_color='#FF9600', belly='#FFFFFF', belly_size=(22, 27), body=(78, 84, 68),
           head=(94, 116, 94), head_peak=0.40,
           mask='#FFFFFF', mask_shape=U(mirror(ellipse(31, 17, 34, 19, 20)), ellipse(0, 12, 30, 20)),
           snout=(34, 28, 34, 17, 38), snout_color='#FFFFFF', nose=(13, 9), nose_color='#3C3C3C', nose_y=9,
           paw='#6B3A1E', foot_color='#6B3A1E', arm=(40, 12.5, 11.5),
           ear=dict(prof=point_ear(40, 50, 18), pos=(36, 78, -2), tilt=16, inner=('#FFE3B8', poly([(-9, 2), (9, 2), (0, 30)], 3.5))),
           tail=dict(prof=shape([(-6, 0, 0), (6, 12, 11), (40, 26, 22), (66, 24, 20), (88, 0, 0)], line=[(-6, 0, 0), (40, 4, -4), (88, 16, 4)]),
                     pos=(22, 16, -26), R=rot(-38, 0, -52), decals=[('#FFFFFF', band(0.70, 1.01))]))

# ---- Nuss, das Eichhörnchen: helles Gesicht, Pinselohren, Nagezähne, großer geschwungener Schwanz
SQUIRREL = dict(fur='#C4622D', fur_d='#A94F22', feature='#A94F22', belly='#F7DDB8', belly_size=(23, 26), body=(76, 84, 68),
                head=(96, 112, 96),
                mask='#F7DDB8', mask_shape=pill(0, 40, 41, 36, 30),
                snout=(30, 18, 16, 27, 42), snout_color='#F7DDB8', nose=(11, 8), nose_color='#5A2E1B', nose_y=4, mouth_on_head=(15, 15),
                teeth=(9, 8), teeth_y=-7,
                ear=dict(prof=point_ear(30, 46, 16), pos=(35, 80, -2), tilt=12, inner=('#F4B9A0', poly([(-6, 3), (6, 3), (0, 24)], 2))),
                tail=dict(prof=shape([(-6, 0, 0), (8, 14, 13), (60, 30, 24), (112, 34, 26), (150, 22, 18), (166, 0, 0)],
                                     line=[(-6, 0, 0), (50, 2, -10), (110, 8, -6), (166, 26, 26)]),
                          pos=(20, 10, -30), R=rot(-10, 0, -14), nv=40, decals=[('#E89A5C', front(ellipse(6, 96, 15, 46, -6)))]))

# ---- Bruno Biber: breite Wangen, große Nase, große Zähne, flacher Paddelschwanz
BEAVER = dict(fur='#C98A4B', fur_d='#B0733A', feature='#8B6347', belly='#F5DDB8', belly_size=(26, 28), body=(78, 94, 76),
              head=(92, 116, 96), head_peak=0.42,
              snout=(52, 36, 28, 20, 37), snout_color='#F5DDB8', nose=(19, 12), nose_color='#6F4325', nose_y=10,
              teeth=(15, 13), teeth_y=-4, mouth_y=-4, mouth_w=12,
              paw='#B0733A', foot_color='#6F4325',
              ear=dict(prof=round_ear(26, 26, 16), pos=(42, 76, -2), tilt=30),
              tail=dict(prof=egg(74, 46, 12, y0=-6, peak=0.6, pt=2.6, pb=2.0), n=2.6, pos=(14, 9, -22), R=rot(-84, -58, 0), color='#6F4325',
                        shade='#5A3A22', thr=0.2))

# ---- Otti Otter: langer Kopf, helles Untergesicht, offener Mund, langer Schwanz
OTTER = dict(fur='#9B6A4F', fur_d='#83563E', feature='#83563E', belly='#F1D8BC', belly_size=(24, 27), body=(80, 88, 70),
             head=(92, 114, 94), head_peak=0.45,
             mask='#F1D8BC', mask_shape=ellipse(0, 19, 43, 23), lid_color='#9B6A4F', cheek_color='#9B6A4F',
             snout=(40, 26, 22, 20, 40), snout_color='#F1D8BC', nose=(14, 9), nose_color='#3C3C3C', nose_y=7, mouth_w=13,
             paw='#83563E', foot_color='#83563E',
             ear=dict(prof=round_ear(22, 22, 14), pos=(44, 72, -2), tilt=36),
             tail=dict(prof=limb(96, 15, 5, flat=0.8, bend=(0, 26), curl=2.0), pos=(16, 12, -24), R=rot(-82, -62, 0)))

# ---- Rocco, der Waschbär: dunkle Augenmaske, spitze Ohren, Ringelschwanz
RACCOON = dict(fur='#A8A4D6', fur_d='#8F8BC4', feature='#4D4A73', closed_color='#EEEBFB', belly='#EEEBFB', belly_size=(23, 27), body=(78, 86, 70),
               head=(92, 118, 94), head_peak=0.42,
               mask='#EEEBFB', mask_shape=U(ellipse(0, 20, 34, 22), mirror(ellipse(20, 78, 13, 9, -20))),
               band='#4D4A73', band_shape=U(mirror(ellipse(25, 55, 27, 20, 14)), pill(0, 52, 12, 9)),
               snout=(38, 28, 26, 19, 39), snout_color='#EEEBFB', nose=(13, 9), nose_color='#3C3C3C', nose_y=8,
               paw='#4D4A73', foot_color='#4D4A73',
               ear=dict(prof=point_ear(34, 38, 16), pos=(40, 76, -2), tilt=22, inner=('#4D4A73', poly([(-7, 3), (7, 3), (0, 22)], 2))),
               tail=dict(prof=shape([(-6, 0, 0), (8, 13, 12), (50, 20, 18), (84, 17, 15), (100, 0, 0)], line=[(-6, 0, 0), (50, 4, 0), (100, 14, 6)]),
                         pos=(24, 14, -24), R=rot(-30, 0, -58),
                         decals=[('#4D4A73', where(lambda c: np.sin((c['v'] - 0.16) * 2 * np.pi * 3.2) * 40 - 6))]))

# ---- Hoppel, der Hase: lange Ohren (eines geknickt), helles Gesicht, rosa Nase, Nagezähne
RABBIT = dict(fur='#F0CBA2', fur_d='#DCAF82', feature='#C99A6C', belly='#FFEFDA', belly_size=(23, 26), body=(76, 84, 68),
              head=(94, 112, 96),
              mask='#FFEFDA', mask_shape=pill(0, 42, 40, 34, 28),
              snout=(28, 17, 16, 28, 43), snout_color='#FFEFDA', nose=(10, 7), nose_color='#FF8FA3', nose_y=4, mouth_on_head=(16, 15),
              teeth=(9, 8), teeth_y=-7,
              foot=(32, 15, 46),
              ear=dict(prof=limb(74, 13, 10, flat=0.55), prof_r=limb(74, 13, 10, flat=0.55, bend=(22, 0), curl=3.0), pos=(24, 84, -4), tilt=10,
                       inner=('#FFB2B2', pill(0, 34, 5.5, 27))),
              tail=dict(prof=egg(22, 22, 22, y0=-11), pos=(0, 20, -36), R=rot(0, 0, 0), color='#FFEFDA'))


# ---- Tilda, die Schildkröte: Panzer als Kuppel hinter dem Körper, glatter Kopf ohne Ohren, schläfrige Lider
def turtle_extra(L, body, head, m, S):
    shell = Blob('shell', '#2FAE8A', egg(112, 132, 84, y0=-2, peak=0.44, pt=2.5, pb=3.2), n=2.3, nu=64, nv=40, parent=body, pos=(0, 6, -22),
                 occluders=['body', 'head'], cls='shell', shade='#238A6D', shade_thr=-0.12, anim=False, order=-400, rig_mode='under')
    spots = [(0, 62, 15), (-34, 74, 12), (34, 74, 12), (-40, 40, 13), (40, 40, 13), (0, 96, 11), (0, 28, 12)]
    hexa = lambda cx, cy, r: poly([(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))) for a in range(30, 390, 60)], 2.0)
    shell.decals.append(Decal('shell', '#7CE3B8', back(U(*[hexa(*s) for s in spots]))))
    shell.decals.append(Decal('shell', '#7CE3B8', front(U(*[hexa(*s) for s in [(-46, 92, 10), (46, 92, 10), (0, 104, 11)]]))))
    L.append(shell)
    stub = Blob('tailstub', S['fur'], limb(16, 7, 3), nu=16, nv=10, parent=body, pos=(0, 8, -52), R=rot(-100, 0, 0), occluders=['shell', 'body'], cls='shell',
                anim=False, order=-350)
    L.append(stub)


TURTLE = dict(fur='#B9DB6E', fur_d='#9CC455', feature='#7FA33A', belly='#EEFAC0', belly_size=(25, 28), body=(76, 84, 64),
              head=(88, 104, 92), head_peak=0.5, head_pt=2.5, neck=58,
              mask='#EEFAC0', mask_shape=pill(0, 50, 40, 31, 26), lid='tired', lid_color='#B9DB6E',
              mouth_on_head=(22, 16),
              face_marks=[('#7FA33A', mirror(ellipse(4.5, 30, 1.8, 2.6)))],
              foot_color='#B9DB6E', arm=(38, 14, 13), _extra=turtle_extra)


# ---- Piks, der Igel: Stachelkleid in Reihen über Rücken und Kopf, helles Gesicht, spitze Schnauze
def hedgehog_extra(L, body, head, m, S):
    face_only = S.get('_face')
    base = Blob('spikes0', '#8A5236', egg(104, 130, 84, y0=58, peak=0.5, pt=2.4, pb=2.4) if face_only else egg(150, 132, 84, y0=0, peak=0.5, pt=2.4, pb=2.6),
                n=2.2, nu=56, nv=36, parent=body, pos=(0, 0, -26),
                occluders=['body', 'head'], cls='spikes', anim=False, order=-600, rig_mode='under', shade='#7A4630', shade_thr=-0.2)
    L.append(base)
    tones = ['#A56644', '#8A5236', '#B5764F']
    ry_, rx_, rz_ = 75.0, 66.0, 42.0          # Halbachsen der Stachelhülle (y, x, z)
    cy = 75.0
    rows = [(8, 1), (30, 7), (52, 11), (74, 14), (96, 15), (116, 15)]       # Winkel vom hinteren Pol, Anzahl
    for k, (theta, cnt) in enumerate(rows):
        parts = []
        for j in range(cnt):
            phi = 2 * math.pi * (j + 0.5 * (k % 2)) / cnt + math.pi / 2
            st, ct = math.sin(math.radians(theta)), math.cos(math.radians(theta))
            d = np.array([st * math.cos(phi), st * math.sin(phi), -ct])       # Richtung auf der Einheitskugel (hinten = −z)
            if d[1] < -0.55 or (theta > 100 and d[1] < 0.15):                 # unten und vorn unten keine Stacheln
                continue
            p = np.array([d[0] * rx_, cy + d[1] * ry_, d[2] * rz_])
            if face_only and p[1] < 104:
                continue
            nrm = np.array([d[0] / rx_, d[1] / ry_, d[2] / rz_])
            nrm = nrm / np.linalg.norm(nrm) + np.array([0, 0.25, -0.1])
            nrm /= np.linalg.norm(nrm)
            # Drehung, die +y auf nrm legt
            a = np.array([0, 1.0, 0])
            v = np.cross(a, nrm)
            c = float(a @ nrm)
            if np.linalg.norm(v) < 1e-9:
                Rm = np.eye(3) if c > 0 else rot(180, 0, 0)
            else:
                vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
                Rm = np.eye(3) + vx + vx @ vx / (1 + c)
            ln = 30 if theta < 100 else 24
            parts.append(Blob(f'sp{k}_{j}', '#000', limb(ln, 13, 2.2), nu=12, nv=8, pos=p - nrm * 8, R=Rm))
        if parts:
            L.append(Multi(f'spikes{k + 1}', tones[k % 3], parts, parent=body, pos=(0, 0, -26), occluders=['body', 'head'], cls='spikes', anim=False,
                           order=-500 + k, rig_mode='under'))


HEDGEHOG = dict(fur='#F2BE86', fur_d='#E4A66C', feature='#C98F62', belly='#FFEBCB', belly_size=(25, 28), body=(76, 86, 70),
                head=(92, 108, 96), head_color='#FFD9A8', head_d='#F2BE86',
                snout=(34, 26, 46, 20, 36), snout_color='#FFD9A8', snout_pitch=2, nose=(15, 12), nose_color='#5A3524', nose_y=6, mouth_y=-7, mouth_w=12,
                foot_color='#E4A66C', arm_color='#F2BE86',
                ear=dict(prof=round_ear(24, 24, 14), pos=(40, 70, 6), tilt=34, color='#E4A66C', inner=('#C98F62', ellipse(0, 6, 6, 6))),
                _extra=hedgehog_extra)


# ---- Flitz, die Blaumeise: runde Vogelform, weißes Gesicht, gelber Bauch, kleiner dunkler Schnabel, Flügel, Federschopf
def bird_extra(L, body, head, m, S):
    mouth = m.get('mouth', 'smile')
    is_open = mouth in ('open', 'grin', 'o', 'tongue')
    beak_c, beak_d = '#1453A3', '#0F3F7D'
    # Schnabel: oben fest, unten klappt auf; mo = zu, mo-talk = offen (für die App), je nach Stimmung vertauscht
    for cls, ang in (('mo', 40 if is_open else 4), ('mo-talk', 4 if is_open else 40)):
        inside = Blob(cls + '-in', MOUTH, egg(11, 13, 10, y0=-5.5), nu=16, nv=10, parent=head, pos=(0, 29, 49), occluders=['head'], cls=cls, group='head', anim=False, order=1, face=True)
        lower = Blob(cls + '-low', beak_d, limb(14, 8.5, 2.0, flat=0.7), nu=20, nv=12, parent=head, pos=(0, 31, 45), R=rot(90 + 30 + ang, 0, 0), occluders=['head'],
                     cls=cls, group='head', anim=False, order=2, face=True)
        if ang > 20:
            L.append(inside)
        L.append(lower)
    upper = Blob('beak', beak_c, limb(19, 11, 2.4, flat=0.7), nu=28, nv=16, parent=head, pos=(0, 36, 44), R=rot(90 + 24, 0, 0), occluders=['head'],
                 cls='face', group='head', anim=False, order=6, face=True)
    upper.decals.append(Decal('face', '#FFFFFF', where(lambda c: 2.2 - np.hypot(c['x'] + 3.5, c['y'] - 5.5) + np.minimum(-c['nz'] * 30, 0)), opacity=0.4))
    L.append(upper)
    # Federschopf
    for i, (x, ang, ln) in enumerate([(-9, 16, 20), (0, 0, 26), (9, -16, 20)]):
        L.append(Blob(f'crest{i}', '#5CC8FF', limb(ln, 6.5, 4.5, flat=0.7, bend=(0, -6)), nu=16, nv=12, parent=head, pos=(x, 88, -4), R=rot(-14, 0, ang),
                      occluders=['head'], cls='crest', group='head', anim=False))
    # Schwanzfedern
    L.append(Blob('tail', '#1899D6', limb(34, 12, 8, flat=0.35), nu=20, nv=14, parent=body, pos=(0, 20, -30), R=rot(-118, 0, 0), occluders=['body', 'head'],
                  order=-300, shade='#1453A3', shade_thr=-0.2))


BIRD = dict(fur='#1CB0F6', fur_d='#1899D6', feature='#1899D6', glow=False, body=(80, 94, 78), belly='#FFD238', belly_size=(31, 30), belly_y=33,
            body_decals=[('#FFE98A', front(ellipse(0, 46, 17, 13)))],
            head=(96, 114, 98), head_decals=[('#5CC8FF', where(lambda c: (c['v'] - 0.80) * 100))],
            mask='#E3F5FF', mask_shape=pill(0, 50, 43, 31, 27),
            arm_name='wing', arm_prof=shape([(-12, 0, 0), (-4, 13, 6), (14, 17, 7), (36, 11, 5), (48, 0, 0)]), shoulder=(44, 60, 2),
            arm_d='#1899D6', foot_color='#FF9600', foot=(24, 12, 34), foot_x=20, _extra=bird_extra)

CAST = {'piks': (critter, HEDGEHOG), 'flitz': (critter, BIRD), 'baer': (critter, BEAR), 'fuchs': (critter, FOX), 'nuss': (critter, SQUIRREL),
        'bruno': (critter, BEAVER), 'otti': (critter, OTTER), 'rocco': (critter, RACCOON), 'tilda': (critter, TURTLE), 'hoppel': (critter, RABBIT)}


FIT = {'piks': (1.2, 0.0), 'flitz': (1.197, 0.0), 'baer': (1.2, 0.0), 'fuchs': (1.143, -13.6), 'nuss': (1.164, -9.3), 'bruno': (1.2, 0.0),
       'otti': (1.2, -9.9), 'rocco': (1.104, -20.4), 'tilda': (1.2, 0.0), 'hoppel': (0.995, 0.0)}


def build(name, mood='idle', fit=True, center=False):
    """fit: Maßstab aus FIT (füllt das 240er-Feld); center: Drehachse in der Bildmitte (für Drehansichten)."""
    fn, S = CAST[name]
    S = dict(S)
    if fit and name in FIT:
        S['_fit'] = (FIT[name][0], 0.0 if center else FIT[name][1])
    return fn(S, mood)


def file_key(n):
    return n if n in ('piks', 'flitz') else f'char-{n}'


APP_MOODS = [m for m in MOODS if m not in POSES]
GOLD, TEAR, FXBLUE, ZAPC, PINK = '#FFC800', '#84D8FF', '#84D8FF', '#1CB0F6', '#FF86D0'


def _star(x, y, r):
    k = r * 0.32
    return (f'M{x:.1f} {y - r:.1f}Q{x + k:.1f} {y - k:.1f} {x + r:.1f} {y:.1f}Q{x + k:.1f} {y + k:.1f} {x:.1f} {y + r:.1f}'
            f'Q{x - k:.1f} {y + k:.1f} {x - r:.1f} {y:.1f}Q{x - k:.1f} {y - k:.1f} {x:.1f} {y - r:.1f}Z')


def _heart(x, y, r):
    return (f'M{x:.1f} {y + r * 0.9:.1f}C{x - r * 1.5:.1f} {y - r * 0.1:.1f} {x - r * 0.8:.1f} {y - r * 1.1:.1f} {x:.1f} {y - r * 0.35:.1f}'
            f'C{x + r * 0.8:.1f} {y - r * 1.1:.1f} {x + r * 1.5:.1f} {y - r * 0.1:.1f} {x:.1f} {y + r * 0.9:.1f}Z')


def _bolt(x, y, sz, ang):
    pts = [(0, -1), (-0.45, 0.12), (-0.05, 0.12), (-0.2, 1), (0.45, -0.18), (0.05, -0.18)]
    a = math.radians(ang)
    q = [(x + sz * (px * math.cos(a) - py * math.sin(a)), y + sz * (px * math.sin(a) + py * math.cos(a))) for px, py in pts]
    return 'M' + 'L'.join(f'{u:.1f} {v:.1f}' for u, v in q) + 'Z'


def fx_svg(mood, M, S):
    """Effekte als eigene Gruppe fx (die App bewegt sie): Sterne, Träne, Denkblasen, Zzz, Blitze, Herzen."""
    F = lambda d, c: f'<path d="{d}" fill="{c}"/>'
    head = M.by['head']
    R, t = head.world()
    hh_, hw_, hd_ = S.get('head', (98, 114, 98))
    ex, ey = S.get('eye', (21.5, 56, 15.5, 20))[:2]
    P = lambda x, y, z=0.0: M.to_screen((R @ np.array([x, y, z]) + t)[None, :], np.eye(3))[0][0]
    ax, ay = P(hw_ / 2 + 14, hh_ * 0.86)                 # rechts oben neben dem Kopf
    bx, by = P(-hw_ / 2 - 14, hh_ * 0.72)                # links oben
    out = []
    if mood == 'cheer':
        out = [F(_star(ax, ay, 12), GOLD), F(_star(bx, by, 9), GOLD), F(_star(ax + 4, ay + 46, 6.5), GOLD)]
    elif mood == 'proud':
        out = [F(_star(ax, ay + 4, 10), GOLD), F(_star(ax - 14, ay - 12, 5.5), GOLD)]
    elif mood == 'sad':
        tx, ty = P(ex + 9, ey - 26, hd_ / 2)
        out = [F(f'M{tx:.1f} {ty - 9:.1f}C{tx + 7:.1f} {ty:.1f} {tx + 6:.1f} {ty + 7:.1f} {tx:.1f} {ty + 7:.1f}C{tx - 6:.1f} {ty + 7:.1f} {tx - 7:.1f} {ty:.1f} {tx:.1f} {ty - 9:.1f}Z', TEAR)]
    elif mood == 'think':
        c = lambda x, y, r: f'M{x - r:.1f} {y:.1f}a{r} {r} 0 1 0 {2 * r} 0a{r} {r} 0 1 0 {-2 * r} 0Z'
        out = [F(c(ax - 10, ay + 16, 4), FXBLUE), F(c(ax, ay + 2, 6), FXBLUE), F(c(ax + 13, ay - 15, 8.5), FXBLUE)]
    elif mood == 'sleep':
        z = lambda x, y, k: (f'<path d="M{x:.1f} {y:.1f}H{x + k:.1f}L{x:.1f} {y + k:.1f}H{x + k:.1f}" fill="none" stroke="{FXBLUE}" stroke-width="4.2" '
                             f'stroke-linecap="round" stroke-linejoin="round"/>')
        out = [z(ax - 12, ay + 8, 13), z(ax + 6, ay - 12, 9)]
    elif mood == 'zap':
        out = [F(_bolt(ax, ay + 4, 15, 15), ZAPC), F(_bolt(bx, by + 6, 12, -20), ZAPC), F(_bolt(ax + 8, ay + 52, 10, 30), ZAPC)]
    elif mood == 'love':
        out = [F(_heart(ax, ay + 4, 9), PINK), F(_heart(bx + 2, by - 2, 6.5), PINK), F(_heart(ax + 8, ay + 40, 5), PINK)]
    elif mood == 'wow':
        out = [F(_star(ax, ay + 6, 8), FXBLUE), F(_star(bx, by + 8, 6), FXBLUE)]
    elif mood == 'glow':
        out = [F(_star(ax + 4, ay - 4, 11), '#FFFFFE'), F(_star(bx - 4, by + 40, 12), '#FFFFFE'), F(_star(ax + 8, ay + 88, 9), '#FFFFFE')]
    return '<g class="fx">' + ''.join(out) + '</g>' if out else ''


def render_svg(name, mood='idle', yaw=0, pitch=0, rig=False, vb=(0, 0, 240, 240), center=False, fx=True):
    M = build(name, mood, center=center)
    layers = M.render(yaw, pitch, rig=rig)
    m = MOODS[mood]
    hidden = ['mo-talk']
    if m.get('eyes', 'open') in ('open', 'wink'):
        hidden.append('eyes-closed')
    extra = fx_svg(mood, M, CAST[name][1]) if (fx and yaw == 0 and pitch == 0) else ''
    return layers_to_svg(layers, vb=vb, hidden=hidden, extra=extra), M


def face_svg(name='piks', vb=(0, 0, 240, 240), size=None):
    """Nur der Kopf von vorn, formatfüllend (Startbild, Profilbild, Symbol)."""
    fn, S = CAST[name]
    S = dict(S)
    S['_face'] = True
    M = fn(S, 'idle')
    layers = [l for l in M.render(0, 0, rig=True) if l.group[0] == 'head' or l.cls == 'spikes']
    b = bbox(layers)
    k = min(228 / (b[2] - b[0]), 228 / (b[3] - b[1]))
    transform_layers(layers, k, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 120, 120)
    return layers_to_svg(layers, vb=vb, hidden=['mo-talk', 'eyes-closed'], size=size)


def rig_of(name):
    """Drehpunkte der beweglichen Teile (Vorderansicht, Ruhe-Stimmung) für MascotRig.swift."""
    M = build(name, 'idle')
    r = {'body': [round(M.cx, 1), M.floor], 'feet': [round(M.cx, 1), M.floor], 'spikes': [round(M.cx, 1), round(M.floor - 78 * M.scale, 1)]}
    for part in ('head', 'arm-l', 'arm-r', 'wing-l', 'wing-r', 'ear-l', 'ear-r', 'tail'):
        if part in M.by:
            r[part] = M.pivot(part)
    if 'crest1' in M.by:
        r['crest'] = M.pivot('crest1')
    return r


# ---- Aufträge für die parallele Erzeugung
TURN_VB = (0, 0, 320, 240)
POSE_VIEWS = {'jump': (-24, 4), 'fly': (38, 8), 'run': (58, 0), 'peek': (-28, 0)}


def job(a):
    kind, name, out = a[0], a[1], a[2]
    k = file_key(name)
    if kind == 'mood':
        svg, _ = render_svg(name, a[3], rig=True)
        open(os.path.join(out, f'{k}-{a[3]}.svg'), 'w').write(svg)
    elif kind == 'turn':
        i, pitch, suffix = a[3], a[4], a[5]
        M = build(name, 'idle', center=True)
        M.cx = 160.0
        layers = M.render(i * 15, pitch)
        open(os.path.join(out, f'{k}-turn-{i:02d}{suffix}.svg'), 'w').write(layers_to_svg(layers, vb=TURN_VB, hidden=['mo-talk', 'eyes-closed']))
    elif kind == 'pose':
        yaw, pitch = POSE_VIEWS[a[3]]
        M = build(name, a[3], center=True)
        M.cx = 160.0
        M.scale *= 0.9
        M.floor -= 16
        layers = M.render(yaw, pitch)
        open(os.path.join(out, f'{k}-pose-{a[3]}.svg'), 'w').write(layers_to_svg(layers, vb=TURN_VB, hidden=['mo-talk', 'eyes-closed']))
    return a[:2] + (a[3],)


if __name__ == '__main__':
    from multiprocessing import Pool
    cmd, out = sys.argv[1], sys.argv[2]
    args = [q for q in sys.argv[3:] if not q.startswith('--')]
    flags = [q for q in sys.argv[3:] if q.startswith('--')]
    names = args or list(CAST)
    os.makedirs(out, exist_ok=True)
    jobs = []
    if cmd in ('moods', 'all'):
        jobs += [('mood', n, out, m) for n in names for m in APP_MOODS]
        json.dump({n: rig_of(n) for n in CAST}, open(os.path.join(out, 'rig_v9.json'), 'w'), indent=1)
    if cmd in ('turn', 'all'):
        for n in names:
            jobs += [('turn', n, out, i, 0, '') for i in range(24)]
            if '--pitch' in flags:
                jobs += [('turn', n, out, i, 24, '-u') for i in range(24)] + [('turn', n, out, i, -18, '-d') for i in range(24)]
    if cmd in ('poses', 'all'):
        jobs += [('pose', n, out, p) for n in names for p in POSES]
    if cmd in ('moods', 'all') and 'piks' in names:
        open(os.path.join(out, 'piks-face.svg'), 'w').write(face_svg('piks'))
        open(os.path.join(out, 'il-piks.svg'), 'w').write(face_svg('piks', vb=(0, 0, 240, 240), size=(100, 100)))
    if jobs:
        import time
        t0 = time.time()
        with Pool(2) as pool:
            for i, r in enumerate(pool.imap_unordered(job, jobs, chunksize=2)):
                if i % 40 == 0:
                    print(f'{i}/{len(jobs)} {time.time() - t0:.0f}s', flush=True)
        print('fertig', len(jobs), f'{time.time() - t0:.0f}s')
    if cmd == 'fit':
        # Maßstab und seitliche Verschiebung je Figur, damit alle Stimmungen ins 240er-Feld passen (Ergebnis nach FIT kopieren)
        res = {}
        for n in names:
            b = None
            for mood in ('idle', 'cheer', 'zap', 'happy', 'wave'):
                M = build(n, mood, fit=False)
                q = bbox(M.render(0, 0, rig=True))
                b = q if b is None else [min(b[0], q[0]), min(b[1], q[1]), max(b[2], q[2]), max(b[3], q[3])]
            sc = M.scale
            hw, ht, mid = (b[2] - b[0]) / 2 / sc, (M.floor - b[1]) / sc, ((b[0] + b[2]) / 2 - 120) / sc
            k = round(min(110 / hw, 214 / ht, 1.2), 3)
            res[n] = (k, round(-mid * k, 1))
        print('FIT =', res)
    if cmd == 'fitturn':
        res = {}
        for n in names:
            hw = ht = 0
            for yaw in range(0, 360, 45):
                M = build(n, 'idle', center=True)
                b = bbox(M.render(yaw, 0))
                hw, ht = max(hw, 120 - b[0], b[2] - 120), max(ht, M.floor - b[1])
            res[n] = round(min(152 / hw, 220 / ht, 1.0), 3)
        print('TURN_SCALE =', res)
    if cmd == 'moodtest':
        for n in names:
            for mood in MOODS:
                svg, _ = render_svg(n, mood, rig=True)
                open(os.path.join(out, f'{n}-{mood}.svg'), 'w').write(svg)
            print(n)
    if cmd in ('test', 'front'):
        import time
        TESTS = [('idle', 0, 0)] if cmd == 'front' else [('idle', 30, 0), ('idle', 60, 0), ('idle', 90, 0), ('idle', 120, 0)]
        for n in names:
            for mood, yaw, pitch in TESTS:
                t = time.time()
                svg, _ = render_svg(n, mood, yaw, pitch, vb=(-40, 0, 320, 240))
                open(os.path.join(out, f'{n}-{mood}-{yaw}-{pitch}.svg'), 'w').write(svg)
                print(n, mood, yaw, pitch, f'{time.time() - t:.1f}s', len(svg))
