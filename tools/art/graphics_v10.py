"""graphics_v10.py – Grafiken nach den Ausschnitten 7665–7706 (eigene Zeichnung, Vermessung aus den Bildern, Farben im Wald-Schema).
Jede Funktion schreibt eine SVG mit demselben Dateinamen wie bisher (Ersatz 1:1):
  flask-10 / flask-15  -> il-flask-10.svg, il-flask-15.svg   (Reagenzglas, Rundkolben mit Kork)
  trophies             -> tier-0..6.svg                       (Lotus-Pokale + Diamant-Pokal auf Podest)
  chests               -> chest-{wald,selten,episch,mega}.svg
  target / coin / medal / gems -> il-target.svg, coin-node-*.svg, il-medal.svg, il-gems.svg
Aufruf: python3 -I tools/art/graphics_v10.py OUTDIR [flask trophies chests target coin medal gems]
"""
import sys, os, math

def P(d, fill, extra=''):
    return f'<path d="{d}" fill="{fill}"{extra}/>'

def rr(x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    return (f'M{x+r:.2f} {y:.2f}H{x+w-r:.2f}A{r:.2f} {r:.2f} 0 0 1 {x+w:.2f} {y+r:.2f}V{y+h-r:.2f}A{r:.2f} {r:.2f} 0 0 1 {x+w-r:.2f} {y+h:.2f}'
            f'H{x+r:.2f}A{r:.2f} {r:.2f} 0 0 1 {x:.2f} {y+h-r:.2f}V{y+r:.2f}A{r:.2f} {r:.2f} 0 0 1 {x+r:.2f} {y:.2f}Z')

def circ(cx, cy, r):
    return f'M{cx-r:.2f} {cy:.2f}A{r:.2f} {r:.2f} 0 1 0 {cx+r:.2f} {cy:.2f}A{r:.2f} {r:.2f} 0 1 0 {cx-r:.2f} {cy:.2f}Z'

def star4(cx, cy, r, k=0.3):
    pts = []
    for i in range(8):
        a = math.pi / 4 * i - math.pi / 2
        rad = r if i % 2 == 0 else r * k
        pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    return 'M' + 'L'.join(f'{x:.2f} {y:.2f}' for x, y in pts) + 'Z'

def svg(vb, body, defs=''):
    w, h = vb[2], vb[3]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb[0]} {vb[1]} {w} {h}" width="{w}" height="{h}">'
            + (f'<defs>{defs}</defs>' if defs else '') + body + '</svg>')

def grad(id_, x1, y1, x2, y2, stops):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{id_}" gradientUnits="userSpaceOnUse" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{s}</linearGradient>'

# =============================================================================================== Kolben & Reagenzglas (7706, 7691)
def flask15():
    """Rundkolben: Maße aus Ausschnitt 7706 (Zoom 800x980): Kork, Kappe (Pille mit Schlitz), Kugel mit Glaswand, welliger Trank, Blasen, Bohnen-Glanz."""
    d = grad('fl', 0, 400, 0, 820, [(0, '#CF7AFF'), (1, '#A04FD8')])
    clip_outer = f'<clipPath id="fo"><path d="{circ(385, 562, 303)}"/></clipPath>'
    clip_liq = f'<clipPath id="fq"><path d="{circ(385, 562, 258)}"/></clipPath>'
    wave = 'M100 420C180 430 215 392 285 392C350 392 380 425 430 445C480 465 545 470 600 452C625 446 640 458 650 480L650 900L100 900Z'
    body = ''.join([
        P(rr(278, 82, 214, 110, 30), '#B5714F'),
        P(circ(385, 562, 303), '#F1DDFF'),
        f'<g clip-path="url(#fo)">' + P(circ(385, 562, 303), '#E8C5FD') + P(circ(410, 584, 286), '#F1DDFF') + '</g>',
        P('M330 296H410V326C398 330 372 332 340 336Z', '#E8C5FD'),
        f'<g clip-path="url(#fq)">' + P(wave, 'url(#fl)') + '</g>',
        P(circ(262, 542, 61), '#A558DA'), P(circ(347, 670, 38), '#8E3FC3'), P(circ(470, 388, 38), '#A24FD6'),
        P('M548 525C580 520 602 545 598 585C594 640 560 690 522 712C497 718 481 692 492 672C514 642 520 612 512 572C510 546 525 528 548 525Z', '#FFFFFF'),
        P(rr(222, 160, 328, 136, 46), '#F1DDFF'), P(rr(387, 192, 130, 44, 22), '#FFFFFF'),
    ])
    s = 0.115
    g = f'<g transform="translate({50 - 385 * s:.2f} {5 - 82 * s:.2f}) scale({s})">' + body + '</g>'
    return svg((0, 0, 100, 100), g, d + clip_outer + clip_liq)

def tube10():
    """Reagenzglas: Maße aus Ausschnitt 7691 (Zoom 675x930)."""
    d = grad('tl', 0, 470, 0, 700, [(0, '#CF84FF'), (1, '#AB57DF')])
    clip_t = f'<clipPath id="tc"><path d="{rr(265, 300, 140, 418, 70)}"/></clipPath>'
    clip_l = f'<clipPath id="tq"><path d="{rr(285, 450, 100, 250, 50)}"/></clipPath>'
    wave = 'M285 470C300 462 315 478 335 480C355 482 368 470 385 476L385 720L285 720Z'
    body = ''.join([
        P(rr(265, 330, 140, 388, 70), '#ECD0FF'),
        P(rr(265, 330, 140, 60, 0), '#E0B8FA', ' clip-path="url(#tc)"'),
        P(rr(285, 450, 100, 250, 50), 'url(#tl)', ' clip-path="url(#tq)"') if False else '',
        f'<g clip-path="url(#tq)">' + P(wave, 'url(#tl)') + '</g>',
        P(circ(346, 541, 19), '#B467E4'), P(circ(320, 588, 13), '#9A42CF'), P(circ(350, 450, 17), '#A855DB'),
        P(rr(240, 268, 190, 78, 30), '#EDD0FF'), P(rr(335, 285, 77, 26, 13), '#FFFFFF'),
    ])
    s = 0.2
    g = f'<g transform="translate({50 - 335 * s:.2f} {5 - 268 * s:.2f}) scale({s})">' + body + '</g>'
    return svg((0, 0, 100, 100), g, d + clip_t + clip_l)

def flask():
    return {'il-flask-15': flask15(), 'il-flask-10': tube10()}

# =============================================================================================== Liga-Pokale (7667)
# Aufbau aus der Vermessung des Ausschnitts (6-fach vergrößert, Achse x = 420): Silhouette aus 26 Stützpunkten (links gemessen, rechts gespiegelt) und
# weich durch Catmull-Rom-Kurven gelegt; Facetten als Vielecke mit gerundeten Ecken; Öffnung weiß; Hals, Schale, zwei Podest-Platten.
def smooth(pts, k=1.0):
    n = len(pts)
    d = f'M{pts[0][0]:.1f} {pts[0][1]:.1f}'
    for i in range(n):
        p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6 * k, p1[1] + (p2[1] - p0[1]) / 6 * k)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6 * k, p2[1] - (p3[1] - p1[1]) / 6 * k)
        d += f'C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return d + 'Z'

def rpoly(pts, r=14):
    """Vieleck mit gerundeten Ecken (Radius r, an kurzen Kanten kleiner)."""
    n = len(pts)
    segs = []
    for i in range(n):
        p0, p1, p2 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n]
        v1 = (p0[0] - p1[0], p0[1] - p1[1]); v2 = (p2[0] - p1[0], p2[1] - p1[1])
        l1 = math.hypot(*v1); l2 = math.hypot(*v2)
        rr_ = min(r, l1 / 2.2, l2 / 2.2)
        a = (p1[0] + v1[0] / l1 * rr_, p1[1] + v1[1] / l1 * rr_)
        b = (p1[0] + v2[0] / l2 * rr_, p1[1] + v2[1] / l2 * rr_)
        segs.append((a, p1, b))
    d = f'M{segs[0][2][0]:.1f} {segs[0][2][1]:.1f}'
    for i in range(1, n + 1):
        a, p1, b = segs[i % n]
        d += f'L{a[0]:.1f} {a[1]:.1f}Q{p1[0]:.1f} {p1[1]:.1f} {b[0]:.1f} {b[1]:.1f}'
    return d + 'Z'

def mir(pts, xc=420):
    return [(2 * xc - x, y) for x, y in pts]

LOTUS_LEFT = [(420, 75), (323, 44), (262, 45), (212, 78), (188, 127), (142, 127), (114, 153), (102, 188), (101, 266), (80, 278), (57, 316), (57, 388),
              (99, 466), (161, 523), (165, 584), (186, 614), (225, 633), (262, 639), (366, 633), (392, 644), (420, 648)]

def lotus_sil():
    left = LOTUS_LEFT
    full = left + mir(left[1:-1])[::-1]
    return smooth(full, 0.95)

TROPHY = [  # rim (Körper), rimL (Oberkante), foot (Hals/Fuß), L/M/M2 Facetten, hi (Fuß-Glanz)
    dict(rim='#8E5C3A', rimL='#B37A4F', foot='#78492B', L='#F7DFC2', M='#EDBE88', M2='#DC9A56', hi='#F2C799'),    # 0 Bronze (Rinde)
    dict(rim='#6B8CAD', rimL='#8FB0CF', foot='#587898', L='#F3F8FD', M='#DCE9F5', M2='#C3D6EA', hi='#EAF3FB'),    # 1 Silber (Frost)
    dict(rim='#C98B0C', rimL='#E8AE2E', foot='#AE7007', L='#FFF3BE', M='#FFDF62', M2='#FDC22C', hi='#FFEB92'),    # 2 Gold (Honig)
    dict(rim='#4BA68A', rimL='#6FC8AC', foot='#3A8570', L='#CDF7EA', M='#92E6CC', M2='#68D3B3', hi='#B9F2E0'),    # 3 Smaragd (Moos)
    dict(rim='#5860B0', rimL='#7882CC', foot='#434A92', L='#DCDFFF', M='#AAAFF7', M2='#8A90EA', hi='#C6CAFB'),    # 4 Saphir (Himmel)
    dict(rim='#5A5A66', rimL='#787885', foot='#3C3C46', L='#BDBBC4', M='#98969F', M2='#7C7A86', hi='#AAA8B2'),    # 5 Obsidian (Nacht)
]
PODC = dict(top='#C1DBEB', low='#A7C9DD', slot='#D6EAF5')

def lotus_podium():
    return ''.join([
        P(rr(195, 745, 455, 182, 28), PODC['top']), P('M195 880H650V899A28 28 0 0 1 622 927H223A28 28 0 0 1 195 899Z', PODC['low']),
        P(rr(240, 683, 365, 152, 20), PODC['top']), P('M240 800H605V815A20 20 0 0 1 585 835H260A20 20 0 0 1 240 815Z', PODC['low']),
        P(rr(375, 826, 95, 26, 13), PODC['slot']),
    ])

def lotus_cup(c):
    o = []
    sil = lotus_sil()
    o.append(f'<clipPath id="ls"><path d="{sil}"/></clipPath>')
    # Hals und Fuß
    o.append(P('M392 626H454V672C454 684 470 690 520 702C570 716 584 742 556 764C530 784 480 794 424 794C366 794 318 784 290 764C262 744 280 716 326 704C374 692 392 684 392 672Z', c['foot']))
    o.append(P(f'M300 740C300 716 346 706 372 706C384 706 392 700 392 690L454 690C454 700 462 706 478 706C512 710 548 722 548 744C536 726 500 722 424 722C354 722 316 726 300 740Z', c['rimL'], ' opacity=".55"'))
    o.append(P(rr(400, 738, 52, 26, 13), c['hi']))
    # Schale: helle Kante oben (Rückwand), Körper darunter
    o.append(P(sil, c['rimL']))
    o.append(f'<g clip-path="url(#ls)">' + P(sil, c['rim'], ' transform="translate(0 46)"') + '</g>')
    # Öffnung
    o.append(P('M236 250V196C234 156 256 128 300 124C350 120 380 158 430 158C480 158 510 120 560 122C600 124 611 152 609 196V246L510 280H330Z', '#FFFFFF'))
    # Facetten (vorn)
    o.append(P(rpoly([(150, 214), (334, 276), (298, 346), (172, 346), (150, 262)], 16), c['L']))               # oben links
    o.append(P(rpoly([(690, 214), (506, 276), (542, 346), (668, 346), (690, 262)], 16), c['M']))               # oben rechts
    o.append(P(rpoly([(332, 275), (508, 275), (552, 346), (538, 440), (420, 494), (302, 440), (288, 346)], 14), c['M']))   # Mitte
    o.append(P(rpoly([(110, 346), (290, 346), (302, 442), (230, 514), (150, 470), (96, 392), (94, 362)], 16), c['M']))     # Mitte links
    o.append(P(rpoly([(730, 346), (550, 346), (538, 442), (610, 514), (690, 470), (744, 392), (746, 362)], 16), c['M2']))  # Mitte rechts
    o.append(P(rpoly([(230, 514), (302, 442), (420, 494), (420, 568), (330, 600), (252, 604), (202, 584), (198, 556)], 18), c['M2']))   # unten links
    o.append(P(rpoly([(610, 514), (538, 442), (420, 494), (420, 568), (510, 600), (588, 604), (638, 584), (642, 556)], 18), c['M2']))  # unten rechts
    return ''.join(o)

def trophy_lotus(i):
    c = TROPHY[i]
    s = 144 / 886
    return svg((0, 0, 120, 148), f'<g transform="translate({-56 * s + (120 - 728 * s) / 2:.3f} {-41 * s + 2:.3f}) scale({s:.5f})">' + lotus_podium() + lotus_cup(c) + '</g>')

# Diamant-Pokal (aus dem großen Pokal rechts, 4-fach vergrößert, Achse x = 410)
DIA_LEFT = [(409, 79), (360, 60), (287, 40), (230, 41), (186, 65), (161, 98), (152, 122), (149, 175), (89, 169), (70, 177), (49, 202), (44, 263),
            (49, 329), (60, 365), (82, 403), (122, 446), (180, 480), (253, 557), (330, 628), (385, 668), (409, 672)]

def trophy_diamond():
    rimD, rimM, rimL = '#459BC6', '#55ABD0', '#59BFE5'
    full = DIA_LEFT + mir(DIA_LEFT[1:-1], 410)[::-1]
    sil = smooth(full, 0.95)
    o = [f'<clipPath id="ds"><path d="{sil}"/></clipPath>']
    # Podest (zwei achteckige Platten)
    o.append(P('M165 818L218 790L612 790L660 818L660 846L560 905L270 905L165 846Z', '#B0D4E7'))
    o.append(P('M165 818L270 878L560 878L660 818L660 846L560 920L270 920L165 846Z', '#8EBCD5'))
    o.append(P('M218 742L262 696L335 666L500 666L568 696L612 742L612 780L560 818L270 818L218 780Z', '#B0D4E7'))
    o.append(P('M218 742L270 784L560 784L612 742L612 780L560 818L270 818L218 780Z', '#8EBCD5'))
    o.append(P(rr(368, 822, 92, 26, 13), '#D6EAF5'))
    # Schale
    o.append(P('M368 640H450V690H368Z', rimD))
    o.append(P('M264 726C264 690 330 668 410 668C490 668 556 690 556 726C556 760 490 782 410 782C330 782 264 760 264 726Z', rimD))
    o.append(P('M282 716C300 690 340 680 410 680C480 680 520 690 538 716C516 702 480 696 410 696C340 696 304 702 282 716Z', '#438DB4'))
    o.append(P(rr(386, 732, 56, 24, 12), '#6AE4F8'))
    o.append(P(sil, rimL))
    o.append(f'<g clip-path="url(#ds)">' + P(sil, rimD, ' transform="translate(0 52)"') + '</g>')
    # Öffnung
    o.append(P('M222 250V160C222 138 242 124 276 128C326 136 362 164 410 164C458 164 494 136 544 128C578 124 600 138 600 160V250L520 275H300Z', '#FFFFFF'))
    # Facetten
    o.append(P(rpoly([(186, 140), (300, 274), (190, 274)], 6), '#71EFFC'))
    o.append(P(rpoly([(634, 140), (520, 274), (630, 274)], 6), '#71EFFC'))
    o.append(P(rpoly([(78, 256), (192, 274), (288, 348), (92, 348), (76, 290)], 14), '#71EFFC'))
    o.append(P(rpoly([(742, 256), (628, 274), (532, 348), (728, 348), (744, 290)], 14), '#71EFFC'))
    o.append(P(rpoly([(92, 348), (288, 348), (196, 442), (150, 420), (100, 372)], 12), '#6AE4F8'))
    o.append(P(rpoly([(728, 348), (532, 348), (624, 442), (670, 420), (720, 372)], 12), '#65DAF4'))
    o.append(P('M192 274H300L288 348Z', '#A6F9FC')); o.append(P('M628 274H520L532 348Z', '#A6F9FC'))
    o.append(P(rpoly([(300, 274), (520, 274), (532, 348), (410, 464), (288, 348)], 10), '#D6FCFD'))
    o.append(P(rpoly([(196, 442), (288, 348), (410, 464), (410, 648), (384, 640)], 8), '#71EFFC'))
    o.append(P(rpoly([(624, 442), (532, 348), (410, 464), (410, 648), (436, 640)], 8), '#65DAF4'))
    s = 144 / 890
    return svg((0, 0, 120, 148), f'<g transform="translate({-44 * s + (120 - 733 * s) / 2:.3f} {-37 * s + 2:.3f}) scale({s:.5f})">' + ''.join(o) + '</g>')

def trophies():
    out = {f'tier-{i}': trophy_lotus(i) for i in range(6)}
    out['tier-6'] = trophy_diamond()
    return out

# =============================================================================================== Truhen (7675)
# Vorderansicht wie im Ausschnitt: Deckel in Farbe mit drei goldenen Gurten, goldener Gürtel mit Schloss-Platte (zwei Schlüssellöcher), Korpus mit
# goldenen Pfosten und farbiger Mitteltafel. Teile für ChestView: ch-sh, ch-base, ch-seam, ch-lid (Deckel + Gürtel + Schloss), ch-tw.
# Zeichenraum = Zoom des Ausschnitts (x 70..490, y 65..380), per Gruppen-Transform in die viewBox 120×112 gelegt.
GOLD, GOLD_L, GOLD_D, GOLD_PALE = '#F6C845', '#F7E57B', '#E2A52B', '#FBF3B2'
CHEST_PAL = {
    'wald':   dict(lid='#7ACB4A', lidL='#97DB66', lidD='#5DAE31', hole='#3B7F1C'),     # Moos
    'selten': dict(lid='#4C9BE6', lidL='#6DB2F0', lidD='#3A83CE', hole='#2A5F92'),     # Himmel
    'episch': dict(lid='#9259E9', lidL='#A37DE7', lidD='#7B45D2', hole='#5A2DA6'),     # Beere
    'mega':   dict(lid='#EA6B43', lidL='#F58A63', lidD='#D2522B', hole='#A23A18'),     # Glut
}

def chest(r):
    c = CHEST_PAL[r]
    S, TX, TY = 0.25, 7.5 - 70 * 0.25, 16 - 65 * 0.25
    T = f'transform="translate({TX:.2f} {TY:.2f}) scale({S})"'
    sh = f'<g class="ch-sh">' + P(rr(14, 97, 92, 10, 5), '#E5E5E5') + '</g>'
    # Korpus
    base = [P(rr(72, 231, 418, 150, 18), GOLD),
            P(rr(172, 231, 216, 134, 8), c['lid']),
            P(rr(172, 231, 216, 40, 0), c['lidD']),
            P(rr(172, 330, 216, 16, 0), c['lidD'], ' opacity=".8"'),
            P(rr(72, 345, 98, 36, 14), GOLD), P(rr(390, 345, 98, 36, 14), GOLD),
            P(rr(72, 345, 98, 8, 4), GOLD_D, ' opacity=".5"'), P(rr(390, 345, 98, 8, 4), GOLD_D, ' opacity=".5"'),
            P(rr(72, 360, 418, 22, 11), GOLD), P(rr(176, 360, 208, 8, 4), GOLD_D, ' opacity=".55"'),
            # Pfosten links und rechts (etwas heller)
            P(rr(86, 232, 82, 148, 14), '#F9D45C'), P(rr(392, 232, 82, 148, 14), '#F9D45C')]
    base_g = f'<g class="ch-base"><g {T}>' + ''.join(base) + '</g></g>'
    seam = f'<g class="ch-seam"><g {T}>' + P(rr(72, 244, 418, 12, 6), GOLD_D) + '</g></g>'
    lid = [  # Deckel (Farbe), drei Gurte, Gürtel, Schloss
        P('M168 258V120C168 96 186 86 214 86H346C374 86 392 96 392 120V258Z', c['lid']),
        P('M168 106C170 94 186 86 214 86H346C374 86 390 94 392 106V140H168Z', c['lidL']),
        P(rr(168, 142, 224, 18, 0), c['lidD']), P(rr(168, 196, 224, 14, 0), c['lidD'], ' opacity=".8"'),
        P(rr(84, 65, 84, 196, 24), GOLD), P(rr(84, 65, 84, 118, 24), GOLD_L), P('M84 148L168 112V86L100 70Z', GOLD_PALE, ' opacity=".7"'),
        P(rr(238, 65, 84, 140, 24), GOLD), P(rr(238, 65, 84, 112, 24), GOLD_L), P('M238 138L322 104V86L254 70Z', GOLD_PALE, ' opacity=".7"'),
        P(rr(392, 65, 84, 196, 24), GOLD), P(rr(392, 65, 84, 118, 24), GOLD_L), P('M392 148L476 112V86L408 70Z', GOLD_PALE, ' opacity=".7"'),
        P(rr(70, 176, 420, 84, 16), GOLD), P(rr(70, 176, 420, 20, 10), GOLD_L), P(rr(70, 246, 420, 14, 7), GOLD_D, ' opacity=".5"'),
        P(rr(194, 204, 172, 124, 62), GOLD_L), P(rr(200, 210, 160, 112, 56), GOLD),
        P(rr(214, 230, 132, 80, 40), c['lid']), P(rr(214, 230, 132, 26, 13), c['lidL'], ' opacity=".55"'),
        P(circ(256, 266, 12), c['hole']), P(rr(251, 266, 10, 22, 4), c['hole']),
        P(circ(304, 266, 12), c['hole']), P(rr(299, 266, 10, 22, 4), c['hole']),
    ]
    lid_g = f'<g class="ch-lid"><g {T}>' + ''.join(lid) + '</g></g>'
    tw = f'<g class="ch-tw">' + P(star4(40, 22, 7, 0.32), '#FFFFFF') + '</g>'
    return svg((0, 0, 120, 112), sh + base_g + seam + lid_g + tw)

def chests():
    return {f'chest-{r}': chest(r) for r in CHEST_PAL}

# =============================================================================================== Ziel (7670)
def target():
    """Eis-Ziel mit Pfeil und Funken (Ausschnitt 7670, Zoom 2x; Zeichnung in Zoom-Koordinaten, per Transform in 100x100)."""
    o = []
    ice = [(505, 137), (572, 124), (622, 150), (646, 214), (640, 282), (606, 336), (556, 346), (500, 322), (458, 266), (452, 216), (474, 166)]
    o.append(P(smooth(ice, 0.8), '#82EBFC'))
    o.append(P(smooth([(x * 0.93 + 545 * 0.07, y * 0.93 + 235 * 0.07) for x, y in ice], 0.8), '#BDFAFD'))
    # Zielscheibe (leicht gekippt, Ringe), Dicke links
    o.append(f'<g transform="rotate(-8 548 236)">' + P('M470 236C470 168 500 132 540 132C580 132 622 172 622 240C622 312 582 346 544 346C502 346 470 304 470 236Z', '#4A94D0')
             + P('M476 232C476 168 504 134 544 134C584 134 616 174 616 238C616 306 584 336 548 336C508 336 476 296 476 232Z', '#55B6F5')
             + P('M500 232C500 186 520 160 546 160C574 160 594 190 594 238C594 286 572 312 548 312C522 312 500 282 500 232Z', '#4FA8EE')
             + P('M526 236C526 206 536 190 550 190C564 190 572 208 572 236C572 266 562 282 550 282C536 282 526 264 526 236Z', '#66A8D8') + '</g>')
    o.append(P(circ(573, 208, 7), '#FFFFFF'))
    # Eisrisse
    o.append('<path d="M520 150L534 188L520 214L540 236L528 262L548 300" fill="none" stroke="#DDFDFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
    # Pfeil: Schaft, Spitze, Federn
    o.append(P('M432 186L536 224L530 240L424 206Z', '#A3DBFB'))
    o.append(P('M432 186L536 224L532 230L428 193Z', '#C9EBFD'))
    o.append(P('M526 222L548 232L532 244Z', '#FFFFFF'))
    o.append(P(rpoly([(362, 166), (382, 134), (436, 152), (446, 188), (414, 204), (380, 194)], 10), '#4D9FE0'))
    o.append(P(rpoly([(382, 134), (436, 152), (428, 164), (384, 150)], 6), '#6AB5F0'))
    o.append('<path d="M396 168L420 176" stroke="#3B84C6" stroke-width="5" stroke-linecap="round"/>')
    # Funken
    for cx, cy, r in [(598, 95, 12), (642, 120, 15), (432, 342, 18)]:
        o.append(P(star4(cx, cy, r, 0.3), '#A8F3FD'))
    s = 0.3
    return svg((0, 0, 100, 100), f'<g transform="translate({50 - 505 * s:.2f} {50 - 215 * s:.2f}) scale({s})">' + ''.join(o) + '</g>')

# =============================================================================================== Münzknoten (7665)
def coin(glyph, top='#54ACED', side='#418BC1', sheen='#73C1F4', shade='#4489BC'):
    """3D-Münzknoten von schräg oben: Oberseite (Ellipse), Dicke unten, Glanzstreifen und Kappe oben links, weißes Zeichen mit Schatten."""
    o = []
    cx, cy, rx, ry, th = 70, 56, 66, 50, 14
    o.append(P(f'M{cx-rx} {cy}A{rx} {ry} 0 0 0 {cx+rx} {cy}V{cy+th}A{rx} {ry} 0 0 1 {cx-rx} {cy+th}Z', side))
    o.append(P(f'M{cx-rx} {cy}A{rx} {ry} 0 1 1 {cx+rx} {cy}A{rx} {ry} 0 1 1 {cx-rx} {cy}Z', top))
    clip = f'<clipPath id="cn"><path d="M{cx-rx} {cy}A{rx} {ry} 0 1 1 {cx+rx} {cy}A{rx} {ry} 0 1 1 {cx-rx} {cy}Z"/></clipPath>'
    o.append(f'<g clip-path="url(#cn)">' + P(f'M{cx-rx+8} {cy-18}A{rx-8} {ry-6} 0 0 1 {cx+6} {cy-ry+6}C{cx-30} {cy-ry+10} {cx-rx+14} {cy-30} {cx-rx+8} {cy-18}Z', sheen, ' opacity=".8"')
             + P(f'M{cx+14} {cy-ry} L{cx+38} {cy-ry+4} L{cx-12} {cy+ry} L{cx-36} {cy+ry-4}Z', sheen, ' opacity=".65"') + '</g>')
    o.append(glyph)
    return svg((0, 0, 140, 124), ''.join(o), clip)

def star_glyph():
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        r = 25 if i % 2 == 0 else 12
        pts.append((70 + r * math.cos(a), 52 + r * math.sin(a)))
    return P(rpoly(pts, 5), '#FFFFFF')

def book_glyph():
    sh = P('M44 38H66V82L55 74L44 80Z', '#4489BC') + P('M96 38H74V82L85 74L96 80Z', '#4489BC')
    pg = P(rpoly([(47, 33), (67, 33), (67, 68), (47, 68)], 3), '#FFFFFF') + P(rpoly([(93, 33), (73, 33), (73, 68), (93, 68)], 3), '#FFFFFF')
    return f'<g transform="translate(0 4)">' + sh + pg + P(rr(67, 33, 6, 36, 2), '#A9D3F0') + '</g>'

def coins():
    out = {'coin-node-star': coin(star_glyph()), 'coin-node-book': coin(book_glyph())}
    out['coin-node-off'] = coin(star_glyph().replace('#FFFFFF', '#F4F4F4'), top='#E5E5E5', side='#CFCFCF', sheen='#F1F1F1')
    return out

# =============================================================================================== Medaillen (7671)
def medal(n, disc='#F8D848', discL='#FAE979', ring='#F3C531', text='#B27A2E', rib=('#EA5953', '#F19A38')):
    o = []
    o.append(P('M32 4H88C92 4 96 8 96 12V62H24V12C24 8 28 4 32 4Z', rib[0]))
    o.append(P('M44 4H76V62H44Z', rib[1]))
    o.append(P(circ(60, 80, 38), disc))
    o.append(f'<clipPath id="md"><path d="{circ(60, 80, 38)}"/></clipPath>')
    o.append(f'<g clip-path="url(#md)">' + P('M16 70L94 112L16 112Z' if False else 'M10 62L110 102L10 126Z', discL, ' opacity="0"') + '</g>')
    o.append(P(circ(60, 80, 31), ring))
    o.append(P(circ(60, 80, 27), disc))
    o.append(f'<clipPath id="mi"><path d="{circ(60, 80, 27)}"/></clipPath>')
    o.append(f'<g clip-path="url(#mi)">' + P('M30 52L98 52L98 76L30 108Z' if False else 'M30 58L92 96L92 118L30 118Z', discL) + '</g>')
    o.append(f'<text x="60" y="92" text-anchor="middle" font-family="Nunito, Arial Rounded MT Bold, sans-serif" font-weight="900" font-size="34" fill="{text}">{n}</text>')
    for cx, cy, r in [(104, 52, 7), (112, 70, 6), (12, 100, 9)]:
        o.append(P(star4(cx, cy, r, 0.3), '#EBE5A6'))
    return svg((0, 0, 124, 122), ''.join(o))

def medals():
    return {'medal-1': medal('1'), 'medal-2': medal('2', '#D9E0E8', '#EEF2F6', '#C3CCD6', '#7C8794', ('#5B7C99', '#7FA0BE')),
            'medal-3': medal('3', '#E6A86A', '#F2C49A', '#D58F4F', '#8A4F22', ('#8A5A3B', '#B57A4F'))}

# =============================================================================================== Pilz-Haufen (7620, statt Gem-Haufen)
def gems():
    """Haufen aus roten Pilzen (die Währung der App) auf Moos-Steinen. Gleiche Dreiecks-Silhouette wie der Kristall-Haufen im Ausschnitt."""
    import random
    rnd = random.Random(7620)
    o = []
    # Steine hinten (Spitzen links/rechts/unten)
    o.append(P('M10 128L30 106L58 116L46 132L24 140Z', '#5E6E66')); o.append(P('M190 128L170 106L142 116L154 132L176 140Z', '#5E6E66'))
    o.append(P('M22 130L48 118L56 134L42 142Z', '#46564F')); o.append(P('M178 130L152 118L144 134L158 142Z', '#46564F'))
    o.append(P('M88 134L100 148L112 134Z', '#46564F'))
    rows = [(18, 5), (34, 4), (50, 4), (64, 3), (78, 3), (92, 3), (106, 3), (118, 4), (126, 5)]
    # Reihen von oben nach unten (hinten -> vorn); Breite wächst nach unten
    layout = [(30, 1, 0), (42, 2, 9), (56, 3, 20), (70, 4, 30), (84, 5, 40), (98, 6, 50), (112, 6, 58)]
    caps = ['#FF4B4B', '#EA2B2B', '#FF6A5E', '#F03C3C']
    for y, n, spread in layout:
        for i in range(n):
            x = 100 + (i - (n - 1) / 2) * (spread * 2 / max(1, n - 1) if n > 1 else 0) + rnd.uniform(-4, 4)
            yy = y + rnd.uniform(-3, 3)
            sc = rnd.uniform(0.92, 1.1) * (0.8 + y / 700)
            rot = rnd.uniform(-26, 26)
            cap = rnd.choice(caps)
            g = f'<g transform="translate({x:.1f} {yy:.1f}) rotate({rot:.1f}) scale({sc:.2f})">'
            g += P(rr(-6, 2, 12, 20, 6), '#FFE3B8') + P(rr(-6, 14, 12, 8, 4), '#F5C98A')
            g += P('M-24 4C-24 -16 -10 -24 0 -24C10 -24 24 -16 24 4C24 8 20 10 16 10H-16C-20 10 -24 8 -24 4Z', cap)
            g += P('M-24 4C-24 8 -20 10 -16 10H16C20 10 24 8 24 4C24 6 14 6 0 6C-14 6 -24 6 -24 4Z', '#C71F1F')
            g += P(circ(-9, -10, 4.2), '#FFFFFF') + P(circ(8, -13, 3.4), '#FFFFFF') + P(circ(12, -2, 3), '#FFFFFF') + P(circ(-14, 0, 2.6), '#FFFFFF')
            g += '</g>'
            o.append(g)
    return svg((0, 0, 200, 150), ''.join(o))

# =============================================================================================== Hauptprogramm
ALL = dict(flask=flask, trophies=trophies, chests=chests, target=lambda: {'il-target': target()}, coin=coins, medal=medals, gems=lambda: {'il-pilzhaufen': gems()})

def main():
    out = sys.argv[1]
    which = sys.argv[2:] or list(ALL)
    os.makedirs(out, exist_ok=True)
    n = 0
    for k in which:
        for name, s in ALL[k]().items():
            open(os.path.join(out, name + '.svg'), 'w').write(s)
            n += 1
    print('ok', n, 'Dateien')

if __name__ == '__main__':
    main()
