#!/usr/bin/env python3
"""Flamme v3: eigene runde Umrissform (aus der HTML-Version), neues Material:
roter Rand, warmer Verlauf innen (gelb-orange oben, rosa-rot unten), dunkleres Band unten, Glanzstreifen, weiß glühender runder Kern,
weicher rosa Schatten. Ebenen: fl-s (Schatten), fl-o (Rand), fl-m (Innenflamme), fl-i (Kern), fl-g (Glanz).
Aufruf: python3 -I tools/art/flame_v3.py BetterVok/Resources/Art"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import blob, f

OUTER = [(50, 114), (22, 106), (11, 80), (17, 58), (30, 40), (37, 44), (44, 50), (47, 34), (56, 18), (64, 12), (70, 20), (75, 38), (86, 56), (90, 78), (80, 104)]

def scale(pts, k, cx=50, cy=104, dy=0):
    return [(cx + (x - cx) * k, cy + (y - cy) * k + dy) for x, y in pts]

def flame_svg(w=100, h=120, wrap=None):
    inner = scale(OUTER, .74, dy=-2)
    d_out, d_in = blob(OUTER, .95), blob(inner, .95)
    defs = ('<linearGradient id="fl3-o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2504a"/><stop offset="1" stop-color="#d8323f"/></linearGradient>'
            '<linearGradient id="fl3-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc04a"/><stop offset=".45" stop-color="#fb8a46"/><stop offset=".8" stop-color="#ec5a5f"/><stop offset="1" stop-color="#e14a68"/></linearGradient>'
            '<radialGradient id="fl3-c" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".75" stop-color="#fff3e6" stop-opacity=".45"/><stop offset="1" stop-color="#ffe6d6" stop-opacity="0"/></radialGradient>'
            f'<clipPath id="fl3-clip"><path d="{d_in}"/></clipPath>')
    shadow = '<g class="fl-s"><ellipse cx="50" cy="115" rx="30" ry="5" fill="#ee8f9a" opacity=".45"/></g>'
    outer = f'<g class="fl-o"><path d="{d_out}" fill="url(#fl3-o)"/><path d="{blob([(70, 20), (75, 38), (86, 56), (90, 78), (80, 104), (66, 110), (78, 86), (76, 58), (70, 38)], .9)}" fill="#b8243a" opacity=".22"/></g>'
    band = f'<g clip-path="url(#fl3-clip)"><ellipse cx="50" cy="104" rx="34" ry="11" fill="#b9304f" opacity=".75"/></g>'
    middle = f'<g class="fl-m"><path d="{d_in}" fill="url(#fl3-m)"/>{band}</g>'
    core = ('<g class="fl-i"><circle cx="50" cy="84" r="17" fill="url(#fl3-c)"/>'
            f'<path d="{blob([(50, 74), (58, 77), (61, 86), (56, 94), (44, 94), (39, 86), (42, 77)], 1.0)}" fill="#ffffff"/></g>')
    gloss = (f'<g class="fl-g"><path d="{blob([(33, 52), (38, 48), (42, 56), (36, 74), (30, 78), (28, 66)], .9)}" fill="#ffffff" opacity=".45"/>'
             f'<path d="{blob([(56, 32), (60, 28), (62, 34), (58, 44), (55, 42)], .9)}" fill="#ffffff" opacity=".35"/></g>')
    body = shadow + outer + middle + core + gloss
    if wrap: body = f'<g transform="{wrap}">{body}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><defs>{defs}</defs>{body}</svg>'

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    open(os.path.join(out, 'flame.svg'), 'w').write(flame_svg())
    open(os.path.join(out, 'il-flame.svg'), 'w').write(flame_svg(32, 32, 'translate(2.6 .3) scale(.265)'))
    print('ok')
