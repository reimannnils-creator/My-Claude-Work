#!/usr/bin/env python3
"""Flamme v5: eigene, sehr runde Flamme mit Volumen. Dicker runder Bauch, drei runde Zungen (Mitte hoch,
zwei kurze an den Seiten), weicher Verlauf (oben warm-orange, unten tiefrot), Mittelflamme gelb-orange,
runder heller Kern, Glanzkante links, weicher Schatten. Ebenen: fl-s, fl-o, fl-m, fl-i, fl-g (FlameView).
Aufruf: python3 -I tools/art/flame_v5.py BetterVok/Resources/Art"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import blob, f

# Außenform 100×120: Bauch unten breit und rund, drei Zungen oben
OUTER = [(50, 112), (26, 106), (12, 88), (11, 68), (18, 52), (26, 42), (30, 50), (34, 52), (37, 38), (44, 21), (51, 10),
         (58, 17), (63, 32), (66, 48), (70, 47), (76, 38), (82, 46), (88, 62), (89, 82), (80, 102)]
MID = [(50, 108), (32, 102), (23, 88), (24, 72), (31, 61), (38, 64), (44, 50), (50, 38), (55, 47), (60, 60), (66, 64), (73, 58),
       (77, 72), (76, 90), (66, 103)]
CORE = [(50, 104), (40, 99), (36, 88), (40, 77), (46, 69), (50, 62), (54, 69), (60, 77), (64, 88), (60, 99)]

def svg(w=100, h=120, wrap=None, pre='fl5', gray=False):
    if gray:
        o1, o2, m1, m2, c1, c2 = '#d4d7d1', '#b4b9b1', '#e6e8e3', '#cfd3cc', '#ffffff', '#eef0ec'
    else:
        o1, o2, m1, m2, c1, c2 = '#ff8a3d', '#ee2f3b', '#ffd04a', '#ff8b26', '#fffbe8', '#ffe7a3'
    defs = (f'<linearGradient id="{pre}-o" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="{o1}"/><stop offset="1" stop-color="{o2}"/></linearGradient>'
            f'<linearGradient id="{pre}-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{m1}"/><stop offset="1" stop-color="{m2}"/></linearGradient>'
            f'<radialGradient id="{pre}-c" cx=".5" cy=".62" r=".62"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></radialGradient>'
            f'<clipPath id="{pre}-clip"><path d="{blob(OUTER, .9)}"/></clipPath>')
    shadow = f'<g class="fl-s"><ellipse cx="50" cy="114" rx="30" ry="5.5" fill="{"#9aa096" if gray else "#ff5f5f"}" opacity=".22"/></g>'
    d_out = blob(OUTER, .9)
    rim = '#b8bdb5' if gray else '#c81f36'
    outer = (f'<g class="fl-o"><path d="{d_out}" fill="url(#{pre}-o)"/>'
             f'<g clip-path="url(#{pre}-clip)"><ellipse cx="66" cy="104" rx="34" ry="16" fill="{rim}" opacity=".32"/>'
             f'<ellipse cx="88" cy="70" rx="10" ry="34" fill="{rim}" opacity=".22"/></g></g>')
    middle = f'<g class="fl-m"><path d="{blob(MID, .9)}" fill="url(#{pre}-m)"/></g>'
    core = f'<g class="fl-i"><path d="{blob(CORE, .95)}" fill="url(#{pre}-c)"/><ellipse cx="46" cy="84" rx="4" ry="6" fill="#ffffff" opacity=".85"/></g>'
    gloss = (f'<g class="fl-g"><path d="{blob([(17, 72), (20, 60), (25, 55), (24, 66), (21, 80), (18, 84)], .9)}" fill="#ffffff" opacity=".5"/>'
             f'<path d="{blob([(47, 26), (51, 16), (53, 22), (50, 32)], .9)}" fill="#ffffff" opacity=".42"/></g>')
    body = shadow + outer + middle + core + gloss
    if wrap: body = f'<g transform="{wrap}">{body}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><defs>{defs}</defs>{body}</svg>'

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    open(os.path.join(out, 'flame.svg'), 'w').write(svg())
    open(os.path.join(out, 'flame-off.svg'), 'w').write(svg(pre='fl5g', gray=True))
    open(os.path.join(out, 'il-flame.svg'), 'w').write(svg(32, 32, 'translate(2.6 .3) scale(.265)', 'il5'))
    print('ok')
