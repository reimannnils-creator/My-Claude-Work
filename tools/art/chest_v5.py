#!/usr/bin/env python3
"""Truhen v5: eigene 3D-Truhe in 3/4-Ansicht (Vorderseite, rechte Seite, gewölbter Deckel), runde Ecken,
Metallbänder mit Nieten, rundes Schloss mit Schlüsselloch, Bretter-Fugen, drei Farbstufen je Fläche, Glanz.
Ebenen wie bisher (ChestView): ch-sh (Schatten), ch-base (Kasten), ch-lid (Deckel, dreht um 98/52), ch-lock, ch-seam, ch-tw.
viewBox 0 0 120 112. Die Öffnung (für das Innenlicht in ChestView) liegt bei y 49–56.
Aufruf: python3 -I tools/art/chest_v5.py BetterVok/Resources/Art"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import f, blob, ellipse_pts
from vol import mix

PAL = {
    'wald':   dict(body='#c98a4b', bodyL='#dfa66a', bodyD='#9c6430', side='#a46a34', plank='#a8703a', band='#b9c6d3', bandL='#e3eaf1', bandD='#8796a6', lock='#d7e0e8', lockD='#97a6b5', key='#3d2a1a', gem=None, sh='#5a3a1a'),
    'selten': dict(body='#3f95f0', bodyL='#6cb3fa', bodyD='#256fcc', side='#2a73cf', plank='#2f7edb', band='#ffc93c', bandL='#ffe38a', bandD='#e09a12', lock='#ffd760', lockD='#d99812', key='#1d3f7a', gem=None, sh='#123d7a'),
    'episch': dict(body='#9b5ae6', bodyL='#b985f5', bodyD='#7238c4', side='#7a42cc', plank='#8549d6', band='#ffc93c', bandL='#ffe38a', bandD='#e09a12', lock='#ffd760', lockD='#d99812', key='#3a1d6e', gem='#ff6fb3', sh='#3a1d6e'),
    'mega':   dict(body='#ff5a45', bodyL='#ff8a6e', bodyD='#d63a2c', side='#d9402f', plank='#e5483a', band='#ffc93c', bandL='#ffe38a', bandD='#e09a12', lock='#ffd760', lockD='#d99812', key='#7a1520', gem='#43d18b', sh='#7a1520'),
}

def P(d, fill, extra=''): return f'<path d="{d}" fill="{fill}"{extra}/>'

def chest_svg(r, w=120, h=112, wrap=None, pre=None):
    c = PAL[r]; k = pre or f'c5{r[0]}'
    line_col = mix(c['bodyD'], '#2a1520', .35)
    band_line = mix(c['bandD'], '#3a1a00', .3)
    # ---------- Kasten (Vorderseite 12..86 × 56..98, rechte Seite bis 106)
    front = "M12 56H86V90Q86 98 78 98H20Q12 98 12 90Z"
    side = "M86 56L106 48V84Q106 90 100 92.5L86 98Z"
    base = f'<clipPath id="{k}-fc"><path d="{front}"/></clipPath>'
    base += P(front, c['bodyD']) + f'<g clip-path="url(#{k}-fc)">' + P("M8 52H82V90Q82 94 78 94H8Z", c['body'])
    base += P(blob(ellipse_pts(34, 66, 26, 9, 12)), c['bodyL'], ' opacity=".7"')
    for y in (70, 84):  # Bretter-Fugen
        base += f'<path d="M12 {y}H86" stroke="{c["plank"]}" stroke-width="2.4" opacity=".9"/>'
    base += '</g>'
    base += P(side, c['side']) + f'<path d="M86 68L106 60M86 82L106 74" stroke="{mix(c["side"], "#000000", .18)}" stroke-width="2.2" opacity=".8"/>'
    # Metallbänder auf dem Kasten (zwei senkrechte, an der Seite eine Kante)
    for x in (20, 68):
        base += P(f"M{x} 56H{x + 10}V95Q{x + 10} 98 {x + 7} 98H{x + 3}Q{x} 98 {x} 95Z", c['bandD'])
        base += P(f"M{x} 56H{x + 8}V93Q{x + 8} 95 {x + 6} 95H{x + 2}Q{x} 95 {x} 93Z", c['band'])
        base += P(f"M{x + 1.5} 58H{x + 3.5}V92H{x + 1.5}Z", c['bandL'], ' opacity=".8"')
        for y in (64, 78, 90):
            base += f'<circle cx="{x + 5}" cy="{y}" r="1.8" fill="{c["bandL"]}"/><circle cx="{x + 5.4}" cy="{y + .5}" r="1.1" fill="{c["bandD"]}"/>'
    base += P("M86 56L106 48V52L86 60Z", c['bandD'], ' opacity=".9"')
    # Konturen
    base += f'<path d="{front}" fill="none" stroke="{line_col}" stroke-width="2.6" stroke-linejoin="round"/>'
    base += f'<path d="{side}" fill="none" stroke="{line_col}" stroke-width="2.6" stroke-linejoin="round"/>'
    # ---------- Deckel (gewölbt), ruht auf 56/48
    lid_front = "M10 58V42Q10 24 30 23H68Q88 24 88 42V58Z"
    lid_side = "M88 58L108 50V36Q108 22 94 20L68 23Q88 24 88 42Z"
    lid = f'<clipPath id="{k}-lc"><path d="{lid_front}"/></clipPath>'
    lid += P(lid_side, mix(c['side'], '#ffffff', .06))
    lid += P(lid_front, c['bodyD']) + f'<g clip-path="url(#{k}-lc)">' + P("M6 54V40Q6 20 28 19H66Q84 20 84 40V54Z", c['body'])
    lid += P(blob(ellipse_pts(36, 31, 24, 6, 12, -4)), c['bodyL'], ' opacity=".85"') + '</g>'
    # Deckel-Bänder (über die Wölbung) und Randleiste unten
    for x in (20, 68):
        lid += P(f"M{x} 58V31Q{x} 24 {x + 5} 23.5Q{x + 10} 24 {x + 10} 31V58Z", c['bandD'])
        lid += P(f"M{x} 57V31Q{x} 25 {x + 4.5} 24.5Q{x + 8.5} 25 {x + 8.5} 31V57Z", c['band'])
        lid += P(f"M{x + 1.6} 55V31Q{x + 1.6} 27 {x + 3.5} 26.5V55Z", c['bandL'], ' opacity=".8"')
        lid += f'<circle cx="{x + 4.6}" cy="40" r="1.8" fill="{c["bandL"]}"/><circle cx="{x + 5}" cy="40.5" r="1.1" fill="{c["bandD"]}"/>'
    lid += P("M10 52H88V58H10Z", c['bandD']) + P("M10 52H88V55.5H10Z", c['band']) + P("M12 52.6H86V53.8H12Z", c['bandL'], ' opacity=".9"')
    lid += P("M88 52L108 44V50L88 58Z", c['bandD'])
    lid += f'<path d="{lid_front}" fill="none" stroke="{line_col}" stroke-width="2.6" stroke-linejoin="round"/>'
    lid += f'<path d="{lid_side}" fill="none" stroke="{line_col}" stroke-width="2.6" stroke-linejoin="round"/>'
    lid += P("M16 40Q17 29 30 27.5", 'none', f' stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity=".55"')
    # ---------- Schloss: runde Platte mit Schlüsselloch (oder Edelstein)
    lock = f'<circle cx="49" cy="60" r="11" fill="{band_line}"/><circle cx="49" cy="59" r="10" fill="{c["lockD"]}"/><circle cx="48.4" cy="58" r="8.6" fill="{c["lock"]}"/>'
    lock += f'<circle cx="46" cy="55" r="2.4" fill="#ffffff" opacity=".7"/>'
    if c['gem']:
        gem = [(49, 52.5), (54, 56.5), (52.5, 62.5), (45.5, 62.5), (44, 56.5)]
        lock += P(blob(gem, .3), c['gem']) + P(blob([(49, 53.5), (52, 56), (49, 57.5), (46, 56)], .3), '#ffffff', ' opacity=".55"')
    else:
        lock += f'<circle cx="49" cy="57.5" r="2.6" fill="{c["key"]}"/>' + P("M47.6 58.5H50.4L51.2 64H46.8Z", c['key'])
    # Naht (blitzt beim Aufbrechen), Funkeln, Schatten
    seam = f'<path d="M14 56.5H84" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity=".0"/>'
    tw = (f'<path d="M78 14Q79.2 19.8 85 21Q79.2 22.2 78 28Q76.8 22.2 71 21Q76.8 19.8 78 14Z" fill="#ffffff"/>')
    sh = f'<ellipse cx="60" cy="101.5" rx="50" ry="6.5" fill="{c["sh"]}" opacity=".18"/>'
    body = (f'<g class="ch-sh">{sh}</g><g class="ch-base">{base}</g><g class="ch-lid">{lid}</g>'
            f'<g class="ch-lock">{lock}</g><g class="ch-seam">{seam}</g><g class="ch-tw">{tw}</g>')
    if wrap: body = f'<g transform="{wrap}">{body}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" class="chest ch-{r}" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{body}</svg>'

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    for r in PAL:
        open(os.path.join(out, f'chest-{r}.svg'), 'w').write(chest_svg(r))
    open(os.path.join(out, 'il-chest.svg'), 'w').write(chest_svg('wald', 32, 32, 'translate(.6 1.8) scale(.255)', 'ic5'))
    print('ok', len(PAL), 'Truhen')
