#!/usr/bin/env python3
"""better/vok Figuren v3: Piks (Igel), Flitz (Vogel), Bär Waldpost, Prof. Fuchs.
Rund, ohne Umrisse, gleiche Ebenen-Namen für die Animation in MascotView:
  shadow · body · head · eye-l · eye-r · pupils · eyes-closed (versteckt, fürs Blinzeln) · brows · mo · mo-talk (versteckt)
  arm-l · arm-r · feet · cheeks · fx   und je Figur: spikes, ear, wing-l, wing-r, crest, tail, paper, glasses, ear-l, ear-r
Stimmungen: idle happy cheer sad think sleep zap blink. Ausgabe 240×240.
Aufruf: python3 -I tools/art/characters_v3.py BetterVok/Resources/Art"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

MOODS = ['idle', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'blink']
W = H = 240
RIG = {}            # Drehpunkte je Figur und Teil (viewBox-Koordinaten) → MascotRig.swift

def eye_block(mood, L, R, rx, ry, pr, ink, look_idle=(2, 1), sl=1.0, sr=1.0, iris=None, closed_w=None):
    """Augen je Stimmung. Gibt (sichtbare Augen, versteckte geschlossene Augen) zurück."""
    cw = closed_w or rx * .95
    closed = g('eyes-closed', closed_eyes(L, R, cw, ry * .5, ink, max(3, rx * .3), up=False, sl=sl, sr=sr), ' opacity="0"')
    if mood in ('happy', 'cheer'):
        return g('eyes', closed_eyes(L, R, cw, ry * .75, ink, max(3.2, rx * .32), up=True, sl=sl, sr=sr)), ''
    if mood in ('sleep', 'blink'):
        return g('eyes', closed_eyes(L, R, cw, ry * .5, ink, max(3, rx * .3), up=False, sl=sl, sr=sr)), ''
    look = {'idle': look_idle, 'think': (-rx * .28, -ry * .34), 'sad': (0, ry * .3), 'zap': (0, 0)}[mood]
    scale = 1.12 if mood == 'zap' else 1.0
    p = pr * (0.72 if mood == 'zap' else 1.0)
    return g('eyes', eyes_open(L, R, rx * scale, ry * scale, p, look, ink, sl, sr, iris=iris)), closed

def mood_fx(mood, anchor, s=1.0):
    x, y = anchor
    if mood == 'cheer':
        return g('fx', sparkle(x - 78 * s, y - 20 * s, 9 * s) + sparkle(x + 74 * s, y - 34 * s, 12 * s) + sparkle(x + 60 * s, y + 6 * s, 6 * s, '#ffe98a'))
    if mood == 'sleep':
        return g('fx', zzz(x + 44 * s, y - 34 * s, 13 * s))
    if mood == 'zap':
        return g('fx', bolt_small(x - 72 * s, y - 22 * s, 15 * s) + bolt_small(x + 76 * s, y - 30 * s, 12 * s) + bolt_small(x + 64 * s, y + 18 * s, 9 * s))
    if mood == 'sad':
        return g('fx', tear(x + 2, y + 2, 6 * s), ' opacity=".9"')
    if mood == 'think':
        return g('fx', circ(x + 62 * s, y - 40 * s, 4.5 * s, '#c9d8e8') + circ(x + 74 * s, y - 54 * s, 7 * s, '#c9d8e8') + circ(x + 90 * s, y - 72 * s, 10 * s, '#c9d8e8'))
    return ''

# =============================================================== PIKS (Igel, 3/4 nach rechts)
def piks(mood):
    ink = '#3a2618'
    defs = (lg('pk-sp1', [(0, '#7a5233'), (1, '#4e321e')]) + lg('pk-sp2', [(0, '#a8774a'), (1, '#6d4729')]) +
            lg('pk-bd', [(0, '#f6cf9c'), (1, '#e0a066')]) + lg('pk-face', [(0, '#fff1da'), (1, '#f6d6aa')]) +
            lg('pk-nose', [(0, '#5a3a26'), (1, '#2e1c11')]) + lg('pk-ft', [(0, '#d99b63'), (1, '#b97a45')]))
    cx, cy = 112, 148
    # Stacheln: zwei Reihen weicher Kegel auf einem Bogen über dem Rücken
    def spikes(r0, r1, a0, a1, n, sweep, width, fill):
        out = ''
        for i in range(n):
            a = math.radians(a0 + (a1 - a0) * i / (n - 1))
            at = a + math.radians(sweep)
            wdt = math.radians(width)
            b1 = (cx + r0 * math.cos(a - wdt), cy - r0 * math.sin(a - wdt))
            b2 = (cx + r0 * math.cos(a + wdt), cy - r0 * math.sin(a + wdt))
            tip = (cx + r1 * math.cos(at), cy - r1 * math.sin(at))
            mid1 = (cx + (r0 + r1) * .55 * math.cos(at - wdt * .45), cy - (r0 + r1) * .55 * math.sin(at - wdt * .45))
            mid2 = (cx + (r0 + r1) * .55 * math.cos(at + wdt * .45), cy - (r0 + r1) * .55 * math.sin(at + wdt * .45))
            out += path(blob([b1, mid1, tip, mid2, b2, (cx, cy)], .85), fill)
        return out
    sp = (spikes(58, 100, 34, 214, 10, 16, 14, 'url(#pk-sp1)') + spikes(54, 90, 44, 206, 9, 14, 13, 'url(#pk-sp2)'))
    spk = g('spikes', sp)
    # Körper: Ei, vorne heller (Bauch und Gesicht)
    body_pts = ellipse_pts(cx + 6, cy + 8, 74, 70, 14, squish=lambda a: 1 + .06 * math.sin(a))
    body = path(blob(body_pts), 'url(#pk-bd)')
    belly = path(blob([(150, 120), (182, 138), (190, 170), (176, 204), (142, 214), (124, 196), (128, 160)]), 'url(#pk-face)')
    hl = ell(92, 120, 18, 10, '#ffffff', ' opacity=".18"')
    feet_y = 214 + (2 if mood == 'sad' else 0)
    feet = g('feet', ell(92, feet_y, 22, 10, 'url(#pk-ft)') + ell(154, feet_y + 1, 24, 11, 'url(#pk-ft)'))
    # Kopf-Gruppe: Gesicht, Schnauze, Nase, Ohr, Augen, Mund
    face = path(blob([(132, 92), (176, 96), (204, 122), (208, 150), (190, 170), (150, 172), (126, 150), (122, 116)]), 'url(#pk-face)')
    snout = path(blob([(176, 116), (206, 124), (224, 136), (222, 150), (204, 156), (178, 152)]), 'url(#pk-face)')
    nose = circ(222, 140, 9, 'url(#pk-nose)') + circ(219, 136, 3, '#ffffff', ' opacity=".7"')
    ear = g('ear', path(blob([(136, 96), (142, 74), (156, 72), (160, 92)]), '#e6a974') + path(blob([(141, 92), (145, 79), (153, 78), (155, 91)]), '#f6b8a6'))
    L, R = (150, 118), (184, 120)
    eyes, closed = eye_block(mood, L, R, 12.5, 15, 8.6, ink, look_idle=(3, 1), sl=.86, sr=1.0)
    cheeks = g('cheeks', ell(194, 152, 10, 6, '#ff9b8a', ' opacity=".55"') + ell(140, 146, 7, 4.5, '#ff9b8a', ' opacity=".45"'))
    mk = {'idle': 'smile', 'happy': 'grin', 'cheer': 'grin', 'sad': 'sad', 'think': 'flat', 'sleep': 'flat', 'zap': 'zap', 'blink': 'smile'}[mood]
    mo = g('mo', mouth(mk, 198, 164, 11, ink))
    mtalk = g('mo-talk', mouth('talk', 198, 164, 11, ink), ' opacity="0"')
    bw = brows((150, 101), (184, 102), 8, '#6b4429', 3.4, {'sad': 'sad', 'think': 'think', 'zap': 'zap'}.get(mood, ''))
    head = g('head', ear + face + snout + nose + cheeks + g('brows', bw) + eyes + closed + mo + mtalk)
    # Arme
    arm_pose = {'happy': (-45, 32), 'cheer': (-130, 102), 'zap': (-100, 84), 'think': (0, 136), 'sad': (-8, -8)}.get(mood, (0, 0))
    arm_l = limb('arm-l', 96, 172, 26, 15, -arm_pose[0] - 10, '#cf8b55', paw='#c98250')
    arm_r = limb('arm-r', 178, 168, 28, 16, arm_pose[1] + 14, '#efb57d', paw='#f3c18f')
    RIG['piks'] = {'arm-l': (96, 172), 'arm-r': (178, 168), 'head': (160, 172), 'ear': (148, 92), 'spikes': (112, 190),
                   'body': (120, 220), 'pupils': (167, 119), 'tail': (0, 0), 'feet': (124, 214)}
    shadow = g('shadow', ell(122, 224, 80, 9, '#3a2a14', ' opacity=".16"'))
    fx = mood_fx(mood, (150, 100), .9)
    bodyg = g('body', spk + arm_l + body + belly + hl + head + arm_r)
    return svg(W, H, defs, shadow + feet + bodyg + fx)

# =============================================================== FLITZ (blauer Vogel, von vorn)
def flitz(mood):
    ink = '#1d2544'
    defs = (lg('fz-bd', [(0, '#6cc0ff'), (.55, '#3a95f0'), (1, '#2369d6')]) + lg('fz-wg', [(0, '#4aa3f7'), (1, '#1f5fc4')]) +
            lg('fz-bl', [(0, '#ffe08a'), (1, '#ffb347')]) + lg('fz-bk', [(0, '#ffc03a'), (1, '#f08a1c')]) +
            lg('fz-cr', [(0, '#8fd3ff'), (1, '#3a95f0')]))
    cx, cy = 120, 140
    shadow = g('shadow', ell(120, 225, 64, 8, '#16305a', ' opacity=".16"'))
    feet = g('feet', ''.join(line(f"M{x} 214L{x + dx} 227", '#f39a2a', 6) for x in (104, 136) for dx in (-6, 0, 6)))
    tail = g('tail', path(blob(teardrop(158, 196, 46, 22, -35)), 'url(#fz-wg)') + path(blob(teardrop(150, 200, 40, 18, -60)), '#2a74de'))
    body = path(blob(ellipse_pts(cx, cy + 6, 76, 76, 16, squish=lambda a: 1 + .07 * math.sin(a) - .03 * math.cos(2 * a))), 'url(#fz-bd)')
    belly = path(blob(ellipse_pts(cx, cy + 36, 50, 44, 12, squish=lambda a: 1 + .05 * math.sin(a))), 'url(#fz-bl)')
    hl = ell(92, 92, 22, 12, '#ffffff', ' opacity=".22"', ) 
    crest = g('crest', ''.join(path(blob(teardrop(120 + dx, 74, ln, 16, ang)), 'url(#fz-cr)') for dx, ln, ang in ((-8, 36, 112), (0, 44, 90), (9, 34, 68))))
    wp = {'happy': (40, 40), 'cheer': (95, 95), 'zap': (80, 80), 'think': (0, 70), 'sad': (-12, -12)}.get(mood, (0, 0))
    wing_l = g('wing-l', path(blob(teardrop(50, 138, 60, 34, -105 - wp[0])), 'url(#fz-wg)') + path(blob(teardrop(46, 150, 30, 14, -110 - wp[0])), '#6cc0ff', ' opacity=".5"'))
    wing_r = g('wing-r', path(blob(teardrop(190, 138, 60, 34, -75 + wp[1])), 'url(#fz-wg)') + path(blob(teardrop(194, 150, 30, 14, -70 + wp[1])), '#6cc0ff', ' opacity=".5"'))
    RIG['flitz'] = {'wing-l': (50, 138), 'wing-r': (190, 138), 'crest': (120, 74), 'tail': (150, 196), 'head': (120, 150),
                    'body': (120, 218), 'pupils': (120, 110), 'arm-l': (50, 138), 'arm-r': (190, 138), 'feet': (120, 214), 'ear': (120, 74)}
    L, R = (96, 110), (144, 110)
    eyes, closed = eye_block(mood, L, R, 19, 22, 12, ink, look_idle=(1, 2))
    cheeks = g('cheeks', ell(72, 138, 11, 6.5, '#ff8fa3', ' opacity=".55"') + ell(168, 138, 11, 6.5, '#ff8fa3', ' opacity=".55"'))
    bw = brows((96, 82), (144, 82), 10, '#1f4f9c', 4, {'sad': 'sad', 'think': 'think', 'zap': 'zap'}.get(mood, ''))
    # Schnabel: oben und unten getrennt (unten bewegt sich beim Sprechen)
    up = path(blob([(106, 134), (120, 128), (134, 134), (124, 146), (116, 146)], .9), 'url(#fz-bk)')
    open_amt = {'happy': 7, 'cheer': 9, 'zap': 10, 'sad': 0, 'think': 0}.get(mood, 2)
    lo = path(blob([(110, 143 + open_amt * .3), (130, 143 + open_amt * .3), (124, 152 + open_amt), (116, 152 + open_amt)], .9), '#e8781a')
    inside = ell(120, 146 + open_amt * .5, 7, open_amt * .6 + .1, '#9a2f2a') if open_amt > 3 else ''
    mo = g('mo', inside + lo)
    mtalk = g('mo-talk', ell(120, 150, 7, 5, '#9a2f2a') + path(blob([(110, 146), (130, 146), (124, 160), (116, 160)], .9), '#e8781a'), ' opacity="0"')
    head = g('head', cheeks + g('brows', bw) + eyes + closed + mo + mtalk + up)
    fx = mood_fx(mood, (120, 92), .95)
    return svg(W, H, defs, shadow + tail + g('body', crest + wing_l + wing_r + body + belly + hl + head) + feet + fx)

# =============================================================== BÄR (Waldpost, mit Zeitung)
def baer(mood):
    ink = '#2e1d12'
    defs = (lg('br-bd', [(0, '#c48c58'), (1, '#93603a')]) + lg('br-hd', [(0, '#d39a63'), (1, '#a56d42')]) +
            lg('br-mz', [(0, '#fae6c9'), (1, '#efcfa4')]) + lg('br-pp', [(0, '#fffaf0'), (1, '#efe6d2')]) + lg('br-ns', [(0, '#5a3a26'), (1, '#2b1a10')]))
    shadow = g('shadow', ell(120, 226, 76, 9, '#3a2412', ' opacity=".16"'))
    feet = g('feet', ell(88, 214, 24, 13, '#93603a') + ell(152, 214, 24, 13, '#93603a') + ell(88, 216, 12, 7, '#e9c49a') + ell(152, 216, 12, 7, '#e9c49a'))
    body = path(blob(ellipse_pts(120, 168, 74, 58, 14, squish=lambda a: 1 + .05 * math.sin(a))), 'url(#br-bd)')
    belly = ell(120, 182, 44, 32, '#e3b886')
    ears = g('ear-l', circ(78, 52, 19, 'url(#br-hd)') + circ(79, 54, 10, '#f0c9a0')) + g('ear-r', circ(162, 52, 19, 'url(#br-hd)') + circ(161, 54, 10, '#f0c9a0'))
    head_base = path(blob(ellipse_pts(120, 92, 56, 50, 14, squish=lambda a: 1 + .05 * math.sin(a) ** 2)), 'url(#br-hd)')
    hl = ell(98, 62, 20, 9, '#ffffff', ' opacity=".18"')
    muzzle = path(blob(ellipse_pts(120, 112, 27, 20, 10)), 'url(#br-mz)')
    nose = path(blob([(110, 101), (130, 101), (126, 110), (114, 110)], .9), 'url(#br-ns)') + ell(116, 102.5, 3.5, 1.8, '#ffffff', ' opacity=".6"')
    L, R = (98, 86), (142, 86)
    eyes, closed = eye_block(mood, L, R, 10.5, 12.5, 7.2, ink, look_idle=(1, 1.5))
    cheeks = g('cheeks', ell(84, 108, 9, 5.5, '#ff8f7e', ' opacity=".45"') + ell(156, 108, 9, 5.5, '#ff8f7e', ' opacity=".45"'))
    mk = {'idle': 'smile', 'happy': 'grin', 'cheer': 'grin', 'sad': 'sad', 'think': 'flat', 'sleep': 'flat', 'zap': 'zap', 'blink': 'smile'}[mood]
    mo = g('mo', mouth(mk, 120, 118, 9, ink))
    mtalk = g('mo-talk', mouth('talk', 120, 118, 9, ink), ' opacity="0"')
    bw = brows((98, 70), (142, 70), 8, '#6b4024', 3.6, {'sad': 'sad', 'think': 'think', 'zap': 'zap'}.get(mood, ''))
    head = g('head', ears + head_base + hl + muzzle + cheeks + g('brows', bw) + eyes + closed + mo + mtalk + nose)
    # Zeitung „Die Waldpost“: zwei Seiten, Kopfleiste, Zeilen, ein Bild
    up = {'cheer': -18, 'happy': -8, 'zap': -14, 'sad': 8, 'sleep': 10}.get(mood, 0)
    py = 146 + up
    pl = path(blob([(62, py), (118, py + 4), (118, py + 62), (66, py + 58)], .35), 'url(#br-pp)')
    pr_ = path(blob([(122, py + 4), (178, py), (174, py + 58), (122, py + 62)], .35), 'url(#br-pp)')
    lines = ''.join(line(f"M{x0} {py + 22 + k * 8}L{x0 + 38} {py + 23 + k * 8}", '#cdbfa2', 3) for x0 in (72, 130) for k in range(4) if not (x0 == 130 and k < 2))
    head_bar = path(blob([(70, py + 7), (110, py + 9), (110, py + 15), (70, py + 14)], .3), '#7a5536')
    pic = path(blob([(132, py + 9), (166, py + 7), (165, py + 24), (132, py + 25)], .3), '#a9d0f0') + path(blob([(133, py + 25), (146, py + 16), (165, py + 22), (165, py + 25)], .5), '#7cc46a')
    paws = g('arm-l', circ(64, py + 30, 14, 'url(#br-bd)') + circ(66, py + 30, 7, '#e9c49a')) + g('arm-r', circ(176, py + 30, 14, 'url(#br-bd)') + circ(174, py + 30, 7, '#e9c49a'))
    paper = g('paper', pl + pr_ + line(f"M120 {py + 4}L120 {py + 62}", '#e0d3b8', 2) + head_bar + lines + pic)
    RIG['baer'] = {'head': (120, 140), 'ear-l': (78, 60), 'ear-r': (162, 60), 'paper': (120, py + 60), 'arm-l': (64, py + 30), 'arm-r': (176, py + 30),
                   'body': (120, 222), 'pupils': (120, 86), 'feet': (120, 214), 'tail': (0, 0), 'ear': (78, 60)}
    fx = mood_fx(mood, (120, 70), .95)
    return svg(W, H, defs, shadow + feet + g('body', body + belly + head + paper + paws) + fx)

# =============================================================== FUCHS (Prof. Fuchs, mit Brille)
def fuchs(mood):
    ink = '#2b1a12'
    defs = (lg('fx-bd', [(0, '#ffa54a'), (1, '#e46f1c')]) + lg('fx-hd', [(0, '#ffb35c'), (1, '#ef7f26')]) +
            lg('fx-tl', [(0, '#ff9a3c'), (1, '#d9621a')]) + lg('fx-wh', [(0, '#fffaf2'), (1, '#f6e4cf')]) + lg('fx-dk', [(0, '#6a3a22'), (1, '#3d2014')]))
    shadow = g('shadow', ell(118, 226, 70, 9, '#3a1e0c', ' opacity=".16"'))
    wag = {'happy': 8, 'cheer': 14, 'sad': -16}.get(mood, 0)
    tail_pts = rot([(150, 206), (184, 196), (210, 166), (214, 128), (200, 112), (190, 140), (176, 170), (150, 186)], 150, 200, -wag)
    tip_pts = rot([(200, 112), (214, 128), (212, 146), (196, 138), (192, 122)], 150, 200, -wag)
    tail = g('tail', path(blob(tail_pts), 'url(#fx-tl)') + path(blob(tip_pts), '#fff6ea'))
    feet = g('feet', ell(98, 216, 17, 10, 'url(#fx-dk)') + ell(138, 216, 17, 10, 'url(#fx-dk)'))
    body = path(blob([(84, 140), (120, 132), (156, 140), (168, 180), (158, 212), (120, 220), (82, 212), (72, 180)]), 'url(#fx-bd)')
    bib = path(blob([(104, 146), (120, 140), (136, 146), (140, 178), (120, 206), (100, 178)]), 'url(#fx-wh)')
    ears = (g('ear-l', path(blob([(72, 78), (66, 34), (74, 26), (108, 60)], .8), 'url(#fx-hd)') + path(blob([(76, 70), (73, 42), (78, 38), (98, 60)], .8), '#5a2e1a')) +
            g('ear-r', path(blob([(168, 78), (174, 34), (166, 26), (132, 60)], .8), 'url(#fx-hd)') + path(blob([(164, 70), (167, 42), (162, 38), (142, 60)], .8), '#5a2e1a')))
    head_base = path(blob([(66, 98), (76, 66), (120, 52), (164, 66), (174, 98), (178, 118), (150, 132), (120, 138), (90, 132), (62, 118)], .95), 'url(#fx-hd)')
    cheeks_w = path(blob([(64, 112), (92, 104), (120, 116), (148, 104), (176, 112), (156, 134), (120, 142), (84, 134)], .95), 'url(#fx-wh)')
    hl = ell(100, 66, 18, 7, '#ffffff', ' opacity=".2"')
    nose = ell(120, 116, 8, 5.5, 'url(#fx-dk)') + ell(117.5, 114.5, 2.6, 1.5, '#ffffff', ' opacity=".7"')
    L, R = (100, 94), (140, 94)
    eyes, closed = eye_block(mood, L, R, 11, 12.5, 7.2, ink, look_idle=(1, 1.5), iris='#7b4a1f')
    glasses = g('glasses', f'<circle cx="100" cy="94" r="17" fill="#ffffff" fill-opacity=".14" stroke="#3b2a20" stroke-width="4"/>'
                           f'<circle cx="140" cy="94" r="17" fill="#ffffff" fill-opacity=".14" stroke="#3b2a20" stroke-width="4"/>'
                + line("M117 92Q120 88 123 92", '#3b2a20', 4) + line("M83 90L70 86", '#3b2a20', 3.5) + line("M157 90L170 86", '#3b2a20', 3.5)
                + path(blob([(90, 84), (98, 81), (94, 90)], .8), '#ffffff', ' opacity=".55"') + path(blob([(130, 84), (138, 81), (134, 90)], .8), '#ffffff', ' opacity=".55"'))
    cheeks = g('cheeks', ell(80, 116, 8, 5, '#ff8f7e', ' opacity=".4"') + ell(160, 116, 8, 5, '#ff8f7e', ' opacity=".4"'))
    mk = {'idle': 'smile', 'happy': 'grin', 'cheer': 'grin', 'sad': 'sad', 'think': 'flat', 'sleep': 'flat', 'zap': 'zap', 'blink': 'smile'}[mood]
    mo = g('mo', mouth(mk, 120, 125, 9, ink))
    mtalk = g('mo-talk', mouth('talk', 120, 125, 9, ink), ' opacity="0"')
    bw = brows((100, 72), (140, 72), 8, '#7a3d18', 3.6, {'sad': 'sad', 'think': 'think', 'zap': 'zap'}.get(mood, ''))
    head = g('head', ears + head_base + hl + cheeks_w + cheeks + eyes + closed + glasses + g('brows', bw) + nose + mo + mtalk)
    ap = {'happy': (70, 70), 'cheer': (150, 150), 'zap': (115, 115), 'think': (0, 155), 'sad': (-6, -6)}.get(mood, (0, 0))
    arm_l = limb('arm-l', 92, 156, 30, 16, -ap[0] - 8, '#e8761f', paw='#4a2616', paw_r=8.5)
    arm_r = limb('arm-r', 148, 156, 30, 16, ap[1] + 8, '#e8761f', paw='#4a2616', paw_r=8.5)
    RIG['fuchs'] = {'head': (120, 140), 'ear-l': (90, 64), 'ear-r': (150, 64), 'tail': (150, 200), 'arm-l': (92, 156), 'arm-r': (148, 156),
                    'body': (120, 222), 'pupils': (120, 94), 'feet': (118, 216), 'glasses': (120, 94), 'ear': (90, 64)}
    fx = mood_fx(mood, (120, 74), .95)
    return svg(W, H, defs, shadow + tail + feet + g('body', body + bib + arm_l + arm_r + head) + fx)

CHARS = {'piks': (piks, 'piks'), 'flitz': (flitz, 'flitz'), 'baer': (baer, 'char-baer'), 'fuchs': (fuchs, 'char-fuchs')}

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Resources', 'Art')
    only = sys.argv[2:] or list(CHARS)
    os.makedirs(out, exist_ok=True)
    for key in only:
        fn, prefix = CHARS[key]
        for m in MOODS:
            open(os.path.join(out, f"{prefix}-{m}.svg"), 'w').write(fn(m))
    json.dump(RIG, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rig.json'), 'w'), indent=1)
    print('ok', only)
