#!/usr/bin/env python3
"""Flamme v4: eigene Form in der flachen Formsprache der Figuren (runde Zungen, flache Farbschichten,
dunklere Sichel rechts, Glanz links, runder heller Kern, weicher Schatten).
Ebenen wie bisher: fl-s (Schatten), fl-o (Außenflamme), fl-m (Mittelflamme), fl-i (Kern), fl-g (Glanz).
Aufruf: python3 -I tools/art/flame_v4.py BetterVok/Resources/Art"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import blob, f

# Außenform: breiter runder Fuß, Hauptzunge leicht nach rechts geneigt, kleine Zunge links
OUTER = [(50, 112), (27, 106), (14, 88), (13, 68), (20, 52), (27, 44), (30, 52), (34, 58), (38, 44), (46, 28),
         (56, 14), (62, 8), (64, 18), (66, 30), (74, 42), (84, 56), (88, 74), (85, 94), (72, 108)]
MID = [(50, 108), (35, 103), (27, 90), (27, 74), (33, 62), (38, 68), (42, 58), (48, 44), (55, 32), (58, 42), (64, 52), (72, 64), (74, 80), (70, 96), (62, 105)]
INNER = [(50, 106), (41, 102), (36, 92), (38, 80), (44, 70), (50, 60), (55, 68), (61, 78), (63, 90), (59, 101)]

def shift(pts, dx, dy): return [(x + dx, y + dy) for x, y in pts]

def layer(cid, pts, base, shade, o, t=.95):
    d = blob(pts, t); d2 = blob(shift(pts, *o), t)
    return f'<clipPath id="{cid}"><path d="{d}"/></clipPath><path d="{d}" fill="{shade}"/><g clip-path="url(#{cid})"><path d="{d2}" fill="{base}"/></g>'

def flame_svg(w=100, h=120, wrap=None, pre='fl4'):
    shadow = '<g class="fl-s"><ellipse cx="50" cy="113" rx="31" ry="5.5" fill="#ff8a5c" opacity=".28"/></g>'
    outer = '<g class="fl-o">' + layer(pre + '-o', OUTER, '#ff5a3c', '#e3412e', (-7, -2)) + '</g>'
    middle = '<g class="fl-m">' + layer(pre + '-m', MID, '#ff9a24', '#f27d12', (-5, -2)) + '</g>'
    core = ('<g class="fl-i">' + layer(pre + '-i', INNER, '#ffd447', '#ffbf2e', (-3, -1)) +
            f'<path d="{blob([(50, 104), (44, 100), (43, 92), (47, 86), (50, 82), (54, 87), (57, 93), (56, 100)], 1.0)}" fill="#fff4cf"/></g>')
    gloss = (f'<g class="fl-g"><path d="{blob([(22, 66), (26, 58), (30, 62), (27, 78), (22, 84), (19, 76)], .9)}" fill="#ffffff" opacity=".42"/>'
             f'<path d="{blob([(52, 30), (57, 22), (59, 26), (55, 36), (52, 37)], .9)}" fill="#ffffff" opacity=".38"/></g>')
    body = shadow + outer + middle + core + gloss
    if wrap: body = f'<g transform="{wrap}">{body}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{body}</svg>'

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    open(os.path.join(out, 'flame.svg'), 'w').write(flame_svg())
    open(os.path.join(out, 'il-flame.svg'), 'w').write(flame_svg(32, 32, 'translate(2.6 .3) scale(.265)', 'il4'))
    print('ok')
