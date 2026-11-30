"""chars_v7.py – alle 10 Tiere neu nach dem Skill „duolingo-character-style“, am Aufbau des Duolingo-Vogels orientiert
(eigene Figuren, keine Kopie von Duo).

Regeln aus dem Skill, hier umgesetzt:
  * nur abgerundete Rechtecke, Kreise, abgerundete Dreiecke; keine Umrisse, keine Verläufe, höchstens eine Schattenstufe
  * wenige große Formen: Körper (Kopf und Rumpf ein Stück wie beim Vogel), heller Bauch, Augen, Nase/Schnabel, 2 Ohren,
    Arme als dicke Kapseln (Hand = runde Kapselspitze), Füße als Pillen, ein Zubehör höchstens
  * Augen: weiße stehende Pillen, Pupille als dunkle Pille im oberen Teil mit Glanzpunkt; Gefühle nur über Lid-/Wangenschnitte
    und Pupillengröße, keine Augenbrauen; geschlossene Augen als Strich im dunklen Fell-/Hautton
  * Figur steht auf y = 212, Mitte x = 120 (viewBox 240)
Teile-Vertrag der App (MascotView): tail/shell · arm-r (hinten) · feet · spikes · body · head{ear/ear-l/ear-r/crest, face, eyes,
  pupils, eyes-closed (opacity 0), mo, mo-talk (opacity 0), Zubehör} · arm-l (vorn) · prop · fx.
Aufruf: python3 -I tools/art/chars_v7.py OUTDIR   → 80 Stimmungen + rig_v6.json
"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo6 import f, P, circle, rrect, pill, rpoly, capsule, bent, star4, blob, tri

W = '#FFFFFF'
PUPIL = '#3C3C3C'
MOUTH = '#B03A3A'
TONGUE = '#F15A5A'
TEAR = '#84D8FF'
GOLD = '#FFC800'
FXBLUE = '#84D8FF'
ZAP = '#1CB0F6'
CX = 120
GROUND = 212
MOODS = ['idle', 'blink', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap']


def F(d, c):
    return f'<path d="{d}" fill="{c}"/>'


def S(d, c, w):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"/>'


def tomb(x, y, w, h, rt, rb):
    """Grabstein-Form: oben Radius rt, unten rb (Körper wie beim Vogel)."""
    return (f'M{P(x + rt, y)}H{f(x + w - rt)}A{f(rt)} {f(rt)} 0 0 1 {P(x + w, y + rt)}'
            f'V{f(y + h - rb)}A{f(rb)} {f(rb)} 0 0 1 {P(x + w - rb, y + h)}'
            f'H{f(x + rb)}A{f(rb)} {f(rb)} 0 0 1 {P(x, y + h - rb)}V{f(y + rt)}A{f(rt)} {f(rt)} 0 0 1 {P(x + rt, y)}Z')


def arc_line(p0, c, p1):
    return f'M{P(*p0)}Q{P(*c)} {P(*p1)}'


class Fig:
    def __init__(self):
        self.layers = []
        self.pivots = {}

    def add(self, cls, items, pivot=None, hidden=False):
        if items is None:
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
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">'
                + ''.join(self.layers) + '</svg>')


# ---------------------------------------------------------------------------------------------- Augen und Münder

def eyes_for(mood, eyes, around, feature, look=(4, 0)):
    """eyes: [(cx, cy, w, h)]; around = Farbe um die Augen (Lid/Wange); feature = dunkler Ton für geschlossene Augen.
    Rückgabe: (eyes, pupils, closed)."""
    ge, gp, gc = [], [], []
    for i, (x, y, w, h) in enumerate(eyes):
        out = -1 if x < CX else 1          # Außenseite
        gc.append(S(arc_line((x - w * 0.42, y + 4), (x, y + 10), (x + w * 0.42, y + 4)), feature, 5))
        if mood in ('blink', 'sleep'):
            # ruhig: Linie, äußeres Ende hängt
            if out < 0:
                ge.append(S(arc_line((x - w * 0.45, y + 8), (x - 2, y + 2), (x + w * 0.45, y + 2)), feature, 5))
            else:
                ge.append(S(arc_line((x - w * 0.45, y + 2), (x + 2, y + 2), (x + w * 0.45, y + 8)), feature, 5))
            continue
        if mood == 'cheer':
            # zugekniffen: > <
            k = 1 if out < 0 else -1
            ge.append(S(f'M{P(x - k * w * 0.36, y - 9)}L{P(x + k * w * 0.32, y + 1)}L{P(x - k * w * 0.36, y + 10)}', feature, 6))
            continue
        ge.append(F(pill(x, y, w, h), W))
        pw, ph = w * 0.46, h * 0.5
        lx, ly = look
        if mood == 'zap':
            pw, ph = w * 0.3, h * 0.32
            lx, ly = 0, 0
        if mood == 'sad':
            lx, ly = 0, 7
        if mood == 'think':
            lx, ly = 6, -5
        px = x + lx
        py = y - h * 0.14 + ly
        gp.append(F(pill(px, py, pw, ph), PUPIL))
        gp.append(F(circle(px - pw * 0.18, py - ph * 0.22, max(2.2, pw * 0.2)), W))
        if mood == 'happy':
            # Wangenschnitt von unten
            ge.append(F(rpoly([(x - w * 0.56, y + h * 0.56), (x - w * 0.56, y + h * 0.22), (x, y + h * 0.04),
                               (x + w * 0.56, y + h * 0.22), (x + w * 0.56, y + h * 0.56)], [2, 6, 14, 6, 2]), around))
        if mood == 'sad':
            # Lid fällt nach außen ab
            hi, lo = y - h * 0.55, y - h * 0.02
            a, b = (hi, lo) if out < 0 else (lo, hi)
            pts = [(x - w * 0.54, y - h * 0.56), (x + w * 0.54, y - h * 0.56), (x + w * 0.54, b if out > 0 else a),
                   (x - w * 0.54, a if out > 0 else b)]
            ge.append(F(rpoly(pts, 3), around))
    # Pupillen gehören optisch über die Schnitte: Schnitte liegen in „eyes“, Pupillen darüber → Wangenschnitt nach Pupille
    if mood in ('happy', 'sad'):
        # Schnitte müssen über den Pupillen liegen: in die Pupillen-Gruppe hinten anhängen
        cuts = [e for e in ge if 'fill="#FFFFFF"' not in e]
        ge = [e for e in ge if 'fill="#FFFFFF"' in e]
        gp = gp + cuts
    return ge, gp, gc


def mouth_for(mood, mx, my, feature, w=22):
    """Mund im Gesicht; mx/my = Mitte der Mundlinie."""
    if mood in ('idle', 'blink'):
        return [S(arc_line((mx - w / 2, my), (mx, my + 7), (mx + w / 2, my)), feature, 4.5)]
    if mood == 'sleep':
        return [S(arc_line((mx - w * 0.22, my + 2), (mx, my + 5), (mx + w * 0.22, my + 2)), feature, 4.5)]
    if mood == 'think':
        return [S(f'M{P(mx - w * 0.2, my + 3)}L{P(mx + w * 0.45, my)}', feature, 4.5)]
    if mood == 'sad':
        return [S(arc_line((mx - w * 0.38, my + 6), (mx, my - 2), (mx + w * 0.38, my + 6)), feature, 4.5)]
    if mood == 'zap':
        return [F(pill(mx, my + 4, 13, 16), MOUTH)]
    # happy / cheer: offener Mund mit Zunge
    big = 1.25 if mood == 'cheer' else 1.0
    ww, hh = w * 1.15 * big, 16 * big
    mouth = rpoly([(mx - ww / 2, my - 2), (mx + ww / 2, my - 2), (mx + ww * 0.18, my + hh), (mx - ww * 0.18, my + hh)], [4, 4, 8, 8])
    tongue = pill(mx, my + hh * 0.72, ww * 0.42, hh * 0.5)
    return [F(mouth, MOUTH), F(tongue, TONGUE)]


def talk_mouth(mx, my, w=22):
    return [F(rpoly([(mx - w * 0.5, my), (mx + w * 0.5, my), (mx + w * 0.2, my + 14), (mx - w * 0.2, my + 14)], [4, 4, 7, 7]), MOUTH),
            F(pill(mx, my + 10, w * 0.4, 7), TONGUE)]


def fx_for(mood, anchor, eye):
    x, y = anchor
    if mood == 'cheer':
        return [F(star4(x, y, 13), GOLD), F(star4(x - 150, y + 14, 10), GOLD), F(star4(x + 4, y + 52, 7), GOLD)]
    if mood == 'sad':
        ex, ey = eye
        return [F(tri((ex, ey), (ex - 6, ey + 14), (ex + 6, ey + 14), 2), TEAR), F(circle(ex, ey + 16, 6.5), TEAR)]
    if mood == 'think':
        return [F(circle(x - 4, y + 14, 4.5), FXBLUE), F(circle(x + 8, y, 6.5), FXBLUE), F(circle(x + 22, y - 18, 9), FXBLUE)]
    if mood == 'sleep':
        z = lambda zx, zy, s: S(f'M{P(zx, zy)}H{f(zx + s)}L{P(zx, zy + s)}H{f(zx + s)}', FXBLUE, 4.5)
        return [z(x - 6, y + 6, 14), z(x + 14, y - 16, 10)]
    if mood == 'zap':
        def bolt(bx, by, s, rot):
            pts = [(0, -1), (-0.45, 0.12), (-0.05, 0.12), (-0.2, 1), (0.45, -0.18), (0.05, -0.18)]
            a = math.radians(rot)
            q = [(bx + s * (px * math.cos(a) - py * math.sin(a)), by + s * (px * math.sin(a) + py * math.cos(a))) for px, py in pts]
            return F(rpoly(q, 1.5), ZAP)
        return [bolt(x, y, 16, 15), bolt(x - 150, y + 10, 13, -20), bolt(x + 8, y + 50, 11, 30)]
    return []


# ---------------------------------------------------------------------------------------------- Arme (Posen)

def arm_pose(mood, side, sh):
    """Gibt (Pfad-Liste für Kapsel/Knickarm) zurück. side = -1 links (vorn, arm-l), +1 rechts (hinten, arm-r)."""
    sx, sy = sh
    L = 52

    def at(deg, l=L, frm=None):
        fx, fy = frm or (sx, sy)
        a = math.radians(deg)
        return (fx + l * math.cos(a), fy + l * math.sin(a))
    if side < 0:
        ang = {'idle': 112, 'blink': 112, 'sleep': 104, 'sad': 100, 'happy': -128, 'cheer': -118, 'think': None, 'zap': 196}[mood]
    else:
        ang = {'idle': 68, 'blink': 68, 'sleep': 76, 'sad': 80, 'happy': 64, 'cheer': -62, 'think': 70, 'zap': -16}[mood]
    if ang is None:
        # Denken: Knickarm, Hand ans Kinn
        elbow = (sx - 18, sy + 42)
        hand = (CX - 26, sy - 2)
        return [bent((sx, sy), elbow, hand, 38)]
    return [capsule((sx, sy), at(ang), 38)]


# ---------------------------------------------------------------------------------------------- Vorderansicht (alle außer Piks)

def front(name, mood, c, ears=None, tail=None, behind=None, extra_head=None, nose=None, muzzle=None, eye_band=None,
          cheeks=None, mouth_y=138, eye_y=94, eye_w=40, eye_h=50, eye_gap=24, around=None, feature=None, prop=None,
          body_w=152, belly=True):
    F_ = Fig()
    x0 = CX - body_w / 2
    top, bottom = 48, 204
    sh_l, sh_r = (x0 + 26, 142), (x0 + body_w - 26, 142)
    if behind:
        F_.add(behind[0], behind[1], pivot=behind[2])
    if tail:
        F_.add('tail', tail[0], pivot=tail[1])
    F_.add('arm-r', [F(d, c['shade']) for d in arm_pose(mood, 1, sh_r)], pivot=sh_r)
    F_.add('feet', [F(pill(CX - 26, GROUND - 7, 34, 14), c['feet']), F(pill(CX + 26, GROUND - 7, 34, 14), c['feet'])],
           pivot=(CX, GROUND - 4))
    body = [F(tomb(x0, top, body_w, bottom - top, body_w * 0.5, body_w * 0.34), c['fur'])]
    if belly:
        body.append(F(tomb(CX - 44, 142, 88, 58, 44, 30), c['light']))
    if 'scarf' in c:
        body.append(F(rrect(x0 + 8, 136, body_w - 16, 18, 9), c['scarf']))
    F_.add('body', body, pivot=(CX, bottom))
    # Kopf (ein Stück mit dem Körper: nur Gesichtsteile)
    face = []
    if cheeks:
        face += cheeks
    if eye_band:
        face += eye_band
    if muzzle:
        face += muzzle
    if nose:
        face += nose
    ar = around or c['fur']
    feat = feature or c['feature']
    eyes = [(CX - eye_gap, eye_y, eye_w, eye_h), (CX + eye_gap, eye_y, eye_w, eye_h)]
    ge, gp, gc = eyes_for(mood, eyes, ar, feat)
    kids = []
    if ears:
        for cls, items in ears:
            kids.append((cls, items, False))
    kids += [('face', face, False), ('eyes', ge, False), ('pupils', gp, False),
             ('eyes-closed', gc if mood not in ('blink', 'sleep', 'cheer') else [], True),
             ('mo', mouth_for(mood, CX, mouth_y, feat), False), ('mo-talk', talk_mouth(CX, mouth_y - 1), True)]
    if extra_head:
        kids.append(extra_head)
    F_.nest('head', kids, pivot=(CX, 150))
    F_.add('arm-l', [F(d, c['fur']) for d in arm_pose(mood, -1, sh_l)], pivot=sh_l)
    if prop:
        F_.add('prop', prop)
    F_.add('fx', fx_for(mood, (196, 50), (CX - eye_gap - 10, eye_y + 22)), pivot=(190, 60))
    if ears:
        for cls, items in ears:
            F_.pivots.setdefault(cls, (CX + (-46 if cls == 'ear-l' else 46), 52))
    F_.pivots['pupils'] = (CX, eye_y)
    return F_


def round_ears(c, y=50, dx=52, r=22):
    return [('ear-l', [F(circle(CX - dx, y, r), c['fur']), F(circle(CX - dx, y + 2, r * 0.52), c['light'])]),
            ('ear-r', [F(circle(CX + dx, y, r), c['fur']), F(circle(CX + dx, y + 2, r * 0.52), c['light'])])]


def pointy_ears(c, inner=None, h=46, dx=46, tip_dx=6, w=46, y=62):
    out = []
    for cls, s in (('ear-l', -1), ('ear-r', 1)):
        bx = CX + s * dx
        pts = [(bx - w / 2, y), (bx + w / 2, y), (bx + s * tip_dx, y - h)]
        items = [F(tri(*pts, 9), c['fur'])]
        if inner:
            ip = [(bx - w * 0.2, y - 10), (bx + w * 0.2, y - 10), (bx + s * tip_dx * 0.8, y - h * 0.6)]
            items.append(F(tri(*ip, 4), inner))
        out.append((cls, items))
    return out


def snout(c, y=130, w=44, h=30, nose_c=None, nose_w=18, nose_h=12):
    return ([F(pill(CX, y, w, h), c['light'])], [F(pill(CX, y - h * 0.28, nose_w, nose_h), nose_c or c['feature'])])


# ---------------------------------------------------------------------------------------------- die Tiere

def baer(m):
    c = dict(fur='#A56644', shade='#8E5536', light='#E5A259', feet='#8E5536', feature='#4A2410')
    muz, nose = snout(c, y=132, w=52, h=32)
    cap = ('cap', [F(tomb(CX - 52, 34, 104, 34, 30, 6), '#2B70C9'), F(rrect(CX - 58, 58, 116, 13, 6.5), '#1453A3'),
                   F(circle(CX, 46, 7), GOLD)], False)
    return front('baer', m, c, ears=round_ears(c, y=52, dx=54), muzzle=muz, nose=nose, extra_head=cap, mouth_y=138)


def fuchs(m):
    c = dict(fur='#FF9600', shade='#E08300', light='#FFFFFF', feet='#A56644', feature='#A85800')
    tail = ([F(blob([(176, 196), (214, 178), (230, 140), (222, 112), (204, 122), (196, 156), (170, 176)], 1.0), '#FF9600'),
             F(blob([(214, 128), (222, 112), (230, 132), (224, 146), (214, 142)], 1.0), W)], (182, 186))
    muz = [F(blob([(CX - 40, 124), (CX, 116), (CX + 40, 124), (CX + 28, 146), (CX, 152), (CX - 28, 146)], 1.0), W)]
    nose = [F(pill(CX, 126, 18, 12), '#4B4B4B')]
    glasses = ('glasses', [S(circle(CX - 24, 94, 27), '#4B4B4B', 5), S(circle(CX + 24, 94, 27), '#4B4B4B', 5)], False)
    return front('fuchs', m, c, ears=pointy_ears(c, inner='#FFCE8E', h=50, dx=46), tail=tail, muzzle=muz, nose=nose,
                 extra_head=glasses, mouth_y=138, feature='#A85800')


def nuss(m):
    c = dict(fur='#CD7900', shade='#A56644', light='#FFCE8E', feet='#A56644', feature='#7A4300')
    tail = ([F(blob([(170, 190), (214, 170), (232, 120), (220, 70), (192, 60), (182, 92), (204, 108), (196, 150), (168, 168)], 1.0), '#E5A259')],
            (176, 180))
    muz, nose = snout(c, y=130, w=42, h=28)
    return front('nuss', m, c, ears=pointy_ears(c, inner='#FFCE8E', h=40, dx=46, tip_dx=4, w=34), tail=tail, muzzle=muz,
                 nose=nose, mouth_y=138)


def bruno(m):
    c = dict(fur='#A56644', shade='#7A4A30', light='#E5A259', feet='#7A4A30', feature='#5A3018')
    tail = ([F(rrect(166, 150, 62, 44, 20), '#6B4430')], (178, 176))
    muz, nose = snout(c, y=130, w=46, h=30)
    teeth = [F(rrect(CX - 9, 140, 18, 13, 4), W)]
    helmet = ('helmet', [F(tomb(CX - 56, 28, 112, 40, 40, 4), GOLD), F(rrect(CX - 64, 60, 128, 12, 6), '#E7A601')], False)
    return front('bruno', m, c, ears=round_ears(c, y=56, dx=56, r=17), tail=tail, muzzle=muz + teeth, nose=nose,
                 extra_head=helmet, mouth_y=156)


def otti(m):
    c = dict(fur='#8E5536', shade='#6B3A1E', light='#E5A259', feet='#6B3A1E', feature='#4A2410', scarf='#FF4B4B')
    tail = ([F(capsule((166, 196), (220, 160), 30), '#6B3A1E')], (170, 192))
    muz, nose = snout(c, y=130, w=58, h=32)
    return front('otti', m, c, ears=round_ears(c, y=58, dx=58, r=14), tail=tail, muzzle=muz, nose=nose, mouth_y=138)


def rocco(m):
    c = dict(fur='#8FA4C4', shade='#6F84A6', light='#E1E8F5', feet='#4A5A7A', feature='#4A5A7A')
    tail = ([F(capsule((168, 192), (218, 138), 30), '#8FA4C4'), F(capsule((182, 174), (192, 160), 30), '#4A5A7A'),
             F(capsule((203, 146), (210, 136), 30), '#4A5A7A')], (172, 186))
    band = [F(rrect(CX - 62, 72, 124, 42, 21), '#4A5A7A')]
    muz, nose = snout(c, y=134, w=44, h=24, nose_c='#3C3C3C')
    phones = ('phones', [S(f'M{P(CX - 60, 76)}Q{P(CX, 6)} {P(CX + 60, 76)}', '#CE82FF', 8),
                         F(rrect(CX - 70, 62, 18, 34, 9), '#9069CD'), F(rrect(CX + 52, 62, 18, 34, 9), '#9069CD')], False)
    return front('rocco', m, c, ears=pointy_ears(c, inner='#E1E8F5', h=38, dx=48, w=36, y=56), tail=tail, eye_band=band,
                 muzzle=muz, nose=nose, extra_head=phones, around='#4A5A7A', feature='#E1E8F5', mouth_y=142)


def tilda(m):
    c = dict(fur='#89E219', shade='#58A700', light='#D7FFB8', feet='#58A700', feature='#3F7A00')
    shell = ('shell', [F(tomb(CX - 100, 66, 200, 136, 100, 44), '#58A700'), F(tomb(CX - 86, 80, 172, 116, 86, 36), '#46A302')],
             (CX, 196))
    nose = [F(pill(CX - 8, 126, 6, 5), c['feature']), F(pill(CX + 8, 126, 6, 5), c['feature'])]
    return front('tilda', m, c, behind=shell, nose=nose, mouth_y=136, body_w=136)


def hoppel(m):
    c = dict(fur='#F2D4B0', shade='#DDB68C', light='#FFFFFF', feet='#DDB68C', feature='#A0703C')
    ears = [('ear-l', [F(capsule((CX - 28, 60), (CX - 40, 16), 32), c['fur']), F(capsule((CX - 29, 54), (CX - 38, 22), 14), '#FFB2B2')]),
            ('ear-r', [F(capsule((CX + 28, 60), (CX + 40, 16), 32), c['fur']), F(capsule((CX + 29, 54), (CX + 38, 22), 14), '#FFB2B2')])]
    muz = [F(pill(CX, 132, 48, 30), W)]
    nose = [F(pill(CX, 123, 16, 11), '#FF7878')]
    teeth = [F(rrect(CX - 7, 142, 14, 12, 4), W)]
    F_ = front('hoppel', m, c, ears=ears, muzzle=muz + teeth, nose=nose, mouth_y=134)
    F_.pivots['ear-l'] = (CX - 30, 56)
    F_.pivots['ear-r'] = (CX + 30, 56)
    return F_


def flitz(m):
    c = dict(fur='#1CB0F6', shade='#1899D6', light='#FFC800', feet='#1899D6', feature='#1453A3')
    F_ = Fig()
    x0, bw = CX - 68, 136
    sh_l, sh_r = (x0 + 22, 132), (x0 + bw - 22, 132)
    F_.add('tail', [F(tri((CX + 30, 186), (CX + 70, 186), (CX + 86, 214), 8), '#1453A3')], pivot=(CX + 46, 188))
    F_.add('wing-r', [F(d, c['shade']) for d in arm_pose(m, 1, sh_r)], pivot=sh_r)
    F_.add('feet', [F(pill(CX - 24, GROUND - 7, 30, 14), '#1899D6'), F(pill(CX + 24, GROUND - 7, 30, 14), '#1899D6')], pivot=(CX, GROUND - 4))
    F_.add('body', [F(tomb(x0, 44, bw, 160, 64, 46), c['fur']), F(tomb(CX - 48, 132, 96, 70, 48, 34), '#FFC800')], pivot=(CX, 204))
    crest = [F(tri((CX - 16, 52), (CX + 6, 50), (CX - 14, 24), 6), '#1899D6'), F(tri((CX - 2, 50), (CX + 20, 52), (CX + 12, 28), 6), '#1899D6')]
    cheeks = [F(tomb(CX - 58, 62, 116, 80, 46, 36), '#BBF2FF')]
    eyes = [(CX - 23, 96, 38, 48), (CX + 23, 96, 38, 48)]
    ge, gp, gc = eyes_for(m, eyes, '#BBF2FF', '#1453A3')
    beak = [F(tri((CX - 12, 122), (CX + 12, 122), (CX, 138), 4), '#FF9600')]
    if m in ('happy', 'cheer', 'zap'):
        beak = [F(pill(CX, 134, 18, 14), MOUTH), F(tri((CX - 13, 120), (CX + 13, 120), (CX, 132), 4), '#FF9600'),
                F(tri((CX - 9, 140), (CX + 9, 140), (CX, 147), 3), '#E08300')]
    talk = [F(pill(CX, 134, 18, 14), MOUTH), F(tri((CX - 13, 120), (CX + 13, 120), (CX, 132), 4), '#FF9600'),
            F(tri((CX - 9, 140), (CX + 9, 140), (CX, 147), 3), '#E08300')]
    F_.nest('head', [('crest', crest, False), ('face', cheeks, False), ('eyes', ge, False), ('pupils', gp, False),
                     ('eyes-closed', gc if m not in ('blink', 'sleep', 'cheer') else [], True), ('mo', beak, False),
                     ('mo-talk', talk, True)], pivot=(CX, 150))
    F_.add('wing-l', [F(d, c['fur']) for d in arm_pose(m, -1, sh_l)], pivot=sh_l)
    F_.add('fx', fx_for(m, (196, 50), (CX - 34, 120)), pivot=(190, 60))
    F_.pivots['crest'] = (CX, 50)
    F_.pivots['pupils'] = (CX, 96)
    return F_


def piks(m):
    """Piks von der Seite (schaut nach rechts): Bohnen-Körper, Stacheln als eine große Form mit 5 runden Spitzen,
    helles Gesicht mit Schnauze und Knopfnase, ein großes Auge, kleines Ohr, Arme als Kapseln, Pillen-Füße."""
    skin, shade, feat = '#FFCBA3', '#F5B585', '#E99B5F'
    spike, spikeD = '#A56644', '#8E5536'
    F_ = Fig()
    F_.add('arm-r', [F(d, shade) for d in arm_side(m, far=True)], pivot=(150, 160))
    F_.add('feet', [F(pill(96, GROUND - 7, 34, 14), feat), F(pill(146, GROUND - 7, 34, 14), feat)], pivot=(120, GROUND - 4))
    bristle = 1.08 if m == 'zap' else (0.96 if m == 'sad' else 1.0)
    cx, cy = 116, 140
    raw = [(70, 200), (40, 178, 't'), (58, 156), (28, 134, 't'), (56, 118), (40, 92, 't'), (74, 92), (72, 60, 't'), (104, 74),
           (114, 44, 't'), (136, 70), (156, 50, 't'), (166, 80), (184, 100), (172, 150), (120, 196)]
    pts, radii = [], []
    for q in raw:
        x, y = q[0], q[1]
        if len(q) == 3:
            x, y = cx + (x - cx) * bristle, cy + (y - cy) * bristle
        pts.append((x, y))
        radii.append(9 if len(q) == 3 else 4)
    F_.add('spikes', [F(rpoly(pts, radii), spike)], pivot=(cx, cy))
    body = [F(blob([(92, 206), (96, 172), (124, 148), (160, 150), (184, 178), (172, 206)], 1.0), skin)]
    F_.add('body', body, pivot=(130, 206))
    face = [F(blob([(128, 150), (132, 116), (152, 96), (182, 98), (206, 112), (228, 126), (226, 140), (200, 150), (176, 164), (146, 168)], 1.0), skin),
            F(circle(226, 128, 9), '#4B4B4B')]
    ear = [F(circle(150, 98, 13), skin), F(circle(150, 99, 6.5), feat)]
    eyes = [(178, 118, 30, 40)]
    ge, gp, gc = eyes_for(m, eyes, skin, feat, look=(5, 0))
    mo = mouth_side(m)
    talk = [F(rpoly([(192, 140), (214, 138), (208, 152), (196, 152)], [3, 3, 5, 5]), MOUTH)]
    F_.nest('head', [('ear', ear, False), ('face', face, False), ('eyes', ge, False), ('pupils', gp, False),
                     ('eyes-closed', gc if m not in ('blink', 'sleep', 'cheer') else [], True), ('mo', mo, False),
                     ('mo-talk', talk, True)], pivot=(150, 168))
    F_.add('arm-l', [F(d, skin) for d in arm_side(m, far=False)], pivot=(140, 168))
    F_.add('fx', fx_for(m, (206, 58), (166, 140)), pivot=(200, 70))
    F_.pivots.update({'ear': (150, 106), 'pupils': (178, 118)})
    return F_


def mouth_side(m):
    if m in ('happy', 'cheer'):
        return [F(rpoly([(190, 138), (216, 136), (208, 154), (196, 154)], [3, 3, 6, 6]), MOUTH), F(pill(203, 150, 10, 6), TONGUE)]
    if m == 'zap':
        return [F(pill(204, 146, 11, 13), MOUTH)]
    if m == 'sad':
        return [S(arc_line((194, 148), (202, 142), (210, 148)), '#E99B5F', 4.5)]
    if m in ('think', 'sleep'):
        return [S(f'M{P(196, 146)}L{P(210, 144)}', '#E99B5F', 4.5)]
    return [S(arc_line((192, 142), (202, 149), (212, 141)), '#E99B5F', 4.5)]


def arm_side(m, far):
    """Seitenansicht: Schulter vorn am Bauch, Arm als Kapsel."""
    sh = (160, 168) if far else (150, 172)
    L = 34
    if far:
        ang = {'cheer': -60, 'zap': -20, 'happy': 40}.get(m, 70)
    else:
        ang = {'happy': -70, 'cheer': -100, 'zap': 200, 'sad': 100, 'think': None}.get(m, 80)
    if ang is None:
        return [bent(sh, (158, 196), (186, 162), 30)]
    a = math.radians(ang)
    return [capsule(sh, (sh[0] + L * math.cos(a), sh[1] + L * math.sin(a)), 30)]


FIGS = {'piks': piks, 'flitz': flitz, 'baer': baer, 'fuchs': fuchs, 'nuss': nuss, 'bruno': bruno, 'otti': otti,
        'rocco': rocco, 'tilda': tilda, 'hoppel': hoppel}


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    rig = {}
    for n, fn in FIGS.items():
        for m in MOODS:
            F_ = fn(m)
            prefix = n if n in ('piks', 'flitz') else f'char-{n}'
            open(os.path.join(out, f'{prefix}-{m}.svg'), 'w').write(F_.svg())
            if m == 'idle':
                rig[n] = {k: [round(v[0], 1), round(v[1], 1)] for k, v in F_.pivots.items()}
    json.dump(rig, open(os.path.join(out, 'rig_v6.json'), 'w'), indent=1)
    print('ok', len(FIGS) * len(MOODS))


if __name__ == '__main__':
    main()
