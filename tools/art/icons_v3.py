#!/usr/bin/env python3
"""Illustrations-Icons v3 (32×32): rund, ohne Umriss, mit Tiefe wie Spielsteine:
jede Fläche hat eine dunklere Unterkante (2 px tiefer) und einen weichen Glanz oben links.
Aufruf: python3 -I tools/art/icons_v3.py BetterVok/Resources/Art"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import blob, f, ellipse_pts, rot

class Icon:
    def __init__(self, name): self.name = name; self.defs = ''; self.body = ''; self.n = 0
    def uid(self): self.n += 1; return f"{self.name}-{self.n}"
    def chunky(self, d, base, dark, gloss=.38, lip=2.0, light=None):
        """Fläche mit Unterkante und Glanz."""
        cid = self.uid()
        self.defs += f'<clipPath id="{cid}"><path d="{d}"/></clipPath>'
        self.body += f'<path d="{d}" fill="{dark}" transform="translate(0 {lip})"/>'
        if light:
            gid = self.uid()
            self.defs += f'<linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{light}"/><stop offset="1" stop-color="{base}"/></linearGradient>'
            self.body += f'<path d="{d}" fill="url(#{gid})"/>'
        else:
            self.body += f'<path d="{d}" fill="{base}"/>'
        if gloss:
            self.body += f'<g clip-path="url(#{cid})"><ellipse cx="9" cy="7" rx="13" ry="7" fill="#ffffff" opacity="{gloss * .5}"/></g>'
    def flat(self, d, fill, extra=''): self.body += f'<path d="{d}" fill="{fill}"{extra}/>'
    def stroke(self, d, col, w): self.body += f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
    def circle(self, cx, cy, r, fill, extra=''): self.body += f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{fill}"{extra}/>'
    def svg(self): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32"><defs>{self.defs}</defs>{self.body}</svg>'

def rr(x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    return (f"M{f(x + r)} {f(y)}H{f(x + w - r)}Q{f(x + w)} {f(y)} {f(x + w)} {f(y + r)}V{f(y + h - r)}Q{f(x + w)} {f(y + h)} {f(x + w - r)} {f(y + h)}"
            f"H{f(x + r)}Q{f(x)} {f(y + h)} {f(x)} {f(y + h - r)}V{f(y + r)}Q{f(x)} {f(y)} {f(x + r)} {f(y)}Z")
def circ_d(cx, cy, r): return blob(ellipse_pts(cx, cy, r, r, 12))

ICONS = {}
def icon(fn): ICONS[fn.__name__] = fn; return fn

@icon
def heart(i):
    d = blob([(16, 28), (5, 18), (3, 11), (6, 5), (11, 4), (16, 9), (21, 4), (26, 5), (29, 11), (27, 18)], .9)
    i.chunky(d, '#ff4b6e', '#d42f55', light='#ff7a93')

@icon
def star(i):
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5; r = 13 if k % 2 == 0 else 6.2
        pts.append((16 + r * math.cos(a), 16.5 + r * math.sin(a)))
    i.chunky(blob(pts, .45), '#ffc93c', '#e8a317', light='#ffe07a')

@icon
def bolt(i):
    d = blob([(19, 2.5), (21, 3.5), (18.5, 13), (25, 13), (26, 15), (13, 29.5), (11, 28.5), (13.5, 18), (7, 18), (6, 16)], .35)
    i.chunky(d, '#ffc93c', '#e09a12', light='#ffe680')

@icon
def mushroom(i):
    i.chunky(rr(11.5, 15, 9, 13, 4), '#fff3e3', '#e8cfb4', gloss=0)
    cap = blob([(3, 17), (5, 9), (11, 4), (16, 3), (21, 4), (27, 9), (29, 17), (16, 19)], .9)
    i.chunky(cap, '#ff5a4e', '#cf3a33', light='#ff8a7a')
    for cx, cy, r in ((10, 11, 2.4), (18, 7.5, 2), (22.5, 13, 2.6), (14.5, 14, 1.6)): i.circle(cx, cy, r, '#ffffff', ' opacity=".95"')

@icon
def acorn(i):
    i.chunky(blob([(9, 13), (23, 13), (23, 20), (16, 29), (9, 20)], .8), '#e9a25a', '#c47b36', light='#f6c180')
    i.chunky(blob([(6, 13), (10, 7), (16, 5.5), (22, 7), (26, 13), (16, 15.5)], .8), '#9a6a3e', '#76502c')
    i.stroke("M16 5.5Q16.5 3 18.5 2.5", '#76502c', 2.2)

@icon
def lock(i):
    i.stroke("M10.5 15V10.5Q10.5 5 16 5Q21.5 5 21.5 10.5V15", '#9aa3ad', 3.4)
    i.chunky(rr(6, 13, 20, 15, 5), '#ffc93c', '#e09a12', light='#ffe07a')
    i.circle(16, 19.5, 2.4, '#a86a12'); i.flat(rr(15, 20, 2, 4.5, 1), '#a86a12')

@icon
def crown(i):
    d = blob([(4, 25), (4.5, 10), (10.5, 16), (16, 6), (21.5, 16), (27.5, 10), (28, 25)], .25)
    i.chunky(d, '#ffc93c', '#e09a12', light='#ffe07a')
    for cx, col in ((10, '#ff5a7a'), (16, '#4fb6ff'), (22, '#5bd06a')): i.circle(cx, 20.5, 2.2, col)

@icon
def talk(i):
    d = blob([(4, 8), (8, 4.5), (24, 4.5), (28, 8), (28, 19), (24, 22.5), (14, 22.5), (8, 27.5), (9, 22.5), (4, 19)], .55)
    i.chunky(d, '#3aa8ff', '#1d7fd6', light='#6cc0ff')
    for cx in (11, 16, 21): i.circle(cx, 13.8, 2.1, '#ffffff')

@icon
def mic(i):
    i.stroke("M8 14.5Q8 23 16 23Q24 23 24 14.5", '#7b88a0', 2.6); i.stroke("M16 23V28M11.5 28.5H20.5", '#7b88a0', 2.6)
    i.chunky(rr(10.5, 3, 11, 17, 5.5), '#ff6b7f', '#d6475e', light='#ff9aa8')
    for y in (8, 11.5): i.stroke(f"M13 {y}H19", '#ffffff', 1.6)

@icon
def masks(i):
    d1 = blob([(3, 6), (15, 4.5), (16, 15), (10, 23), (4, 16)], .8)
    i.chunky(d1, '#ffc93c', '#e09a12', light='#ffe07a')
    i.circle(7.5, 11, 1.6, '#7a4b10'); i.circle(12.5, 10.5, 1.6, '#7a4b10'); i.stroke("M7 16Q10 19 13 15.5", '#7a4b10', 1.6)
    d2 = blob([(16, 9), (28.5, 10), (28, 20), (22, 28), (16, 21)], .8)
    i.chunky(d2, '#a77bff', '#7c52d9', light='#c4a6ff')
    i.circle(20, 15, 1.6, '#3d2470'); i.circle(25, 15.5, 1.6, '#3d2470'); i.stroke("M19.5 22.5Q22.5 19.5 25.5 22.5", '#3d2470', 1.6)

@icon
def gamepad(i):
    d = blob([(4, 13), (8, 8), (24, 8), (28, 13), (29, 22), (25, 26), (21, 23), (11, 23), (7, 26), (3, 22)], .7)
    i.chunky(d, '#7c6cff', '#5747d6', light='#a69bff')
    i.stroke("M10 13V19M7 16H13", '#ffffff', 2.4)
    i.circle(21, 13.5, 1.9, '#ffd34d'); i.circle(24.5, 17, 1.9, '#5bd06a'); i.circle(21, 20, 1.6, '#ff6b7f')

@icon
def table(i):
    i.chunky(rr(3.5, 5, 25, 22, 5), '#ffffff', '#cfd8e3', gloss=0)
    i.flat(rr(3.5, 5, 25, 6.5, 5), '#4fb6ff'); i.flat("M3.5 9H28.5V11.5H3.5Z", '#4fb6ff')
    for y in (16, 21.5): i.stroke(f"M7 {y}H25", '#c5d1de', 1.4)
    i.stroke("M14 12V25", '#c5d1de', 1.4)

@icon
def sparkle(i):
    def s(cx, cy, r):
        return (f"M{f(cx)} {f(cy - r)}Q{f(cx + r * .18)} {f(cy - r * .18)} {f(cx + r)} {f(cy)}Q{f(cx + r * .18)} {f(cy + r * .18)} {f(cx)} {f(cy + r)}"
                f"Q{f(cx - r * .18)} {f(cy + r * .18)} {f(cx - r)} {f(cy)}Q{f(cx - r * .18)} {f(cy - r * .18)} {f(cx)} {f(cy - r)}Z")
    i.chunky(s(13, 17, 11.5), '#b58cff', '#8a5cf0', light='#d7c2ff')
    i.chunky(s(24.5, 7.5, 5.5), '#ffc93c', '#e09a12', gloss=0)

@icon
def scan(i):
    i.chunky(rr(6, 4, 20, 24, 4), '#ffffff', '#cfd8e3', gloss=0)
    for y in (10, 14, 18): i.stroke(f"M10 {y}H{22 - (y == 18) * 5}", '#b8c4d2', 1.6)
    i.flat(rr(3, 15, 26, 3, 1.5), '#2fd0a0', ' opacity=".9"')
    for d in ("M3 9V6Q3 3 6 3H9", "M23 3H26Q29 3 29 6V9", "M29 23V26Q29 29 26 29H23", "M9 29H6Q3 29 3 26V23"): i.stroke(d, '#1fae86', 2.4)

@icon
def target(i):
    for r, col, dark in ((13, '#ff5a6e', '#d13a52'), (9, '#ffffff', '#e8e8e8'), (5, '#ff5a6e', '#d13a52')):
        i.chunky(circ_d(15, 16.5, r), col, dark, gloss=.3 if r == 13 else 0, lip=1.6)
    i.stroke("M15 16.5L26 5.5", '#6b4a2e', 2.2); i.flat(blob([(24, 3), (29, 3), (29, 8), (26, 6.2)], .3), '#4fb6ff')

@icon
def signpost(i):
    i.chunky(rr(14, 4, 4, 25, 2), '#a3703f', '#7d5228', gloss=0)
    i.chunky(blob([(5, 7), (23, 6.5), (28, 10.5), (23, 14.5), (5, 14)], .2), '#5bd06a', '#3aa94b', light='#86e090')
    i.chunky(blob([(27, 16), (9, 15.5), (4, 19.5), (9, 23.5), (27, 23)], .2), '#ffb340', '#e08b18', light='#ffd27a')

@icon
def chest(i):
    i.chunky(rr(4, 14, 24, 14, 3.5), '#c4824a', '#94592b', light='#d9a066')
    i.chunky(blob([(4, 15), (4, 10), (8, 5.5), (24, 5.5), (28, 10), (28, 15)], .5), '#d99556', '#a9662f', light='#ebb377')
    i.flat(rr(4, 13.2, 24, 2.6, 1), '#ffc93c'); i.flat(rr(9, 5.5, 2.6, 22.5, 1), '#ffc93c'); i.flat(rr(20.4, 5.5, 2.6, 22.5, 1), '#ffc93c')
    i.chunky(rr(13.5, 11.5, 5, 7, 2), '#ffe07a', '#e0a01a', gloss=0, lip=1.2); i.circle(16, 15, 1.1, '#8a5a12')

@icon
def profile(i):
    i.chunky(blob([(5, 29), (6, 22), (11, 18.5), (21, 18.5), (26, 22), (27, 29)], .7), '#3aa8ff', '#1d7fd6', light='#6cc0ff')
    i.chunky(circ_d(16, 11, 7.5), '#ffd2a8', '#e9ad7c', light='#ffe4c8')
    i.flat(blob([(8.5, 10), (10, 4.5), (16, 3), (22, 4.5), (23.5, 10), (19, 7.5), (13, 7.5)], .8), '#7a4a2a')

@icon
def book(i):
    i.chunky(blob([(3, 7), (15.5, 6), (15.5, 27), (3, 26)], .2), '#5bd06a', '#3aa94b', light='#86e090')
    i.chunky(blob([(16.5, 6), (29, 7), (29, 26), (16.5, 27)], .2), '#4fb6ff', '#2a8ad8', light='#86ceff')
    for y in (11, 15, 19): i.stroke(f"M6.5 {y}H12.5", '#ffffff', 1.4); i.stroke(f"M19.5 {y}H25.5", '#ffffff', 1.4)

@icon
def camera(i):
    i.chunky(rr(10, 5, 12, 6, 2.5), '#3a8fd6', '#24679f', gloss=0)
    i.chunky(rr(3, 9, 26, 18, 5), '#4fb6ff', '#2a8ad8', light='#86ceff')
    i.chunky(circ_d(16, 18, 6.2), '#ffffff', '#d7e3ef', gloss=0, lip=1.2); i.circle(16, 18, 3.6, '#1d4f80'); i.circle(14.8, 16.8, 1.2, '#ffffff')
    i.circle(24.5, 13, 1.5, '#ffd34d')

@icon
def cards(i):
    i.chunky(blob(rot([(5, 9), (19, 9), (19, 27), (5, 27)], 12, 18, -12), .2), '#a77bff', '#7c52d9', light='#c4a6ff')
    i.chunky(blob(rot([(13, 5), (27, 5), (27, 23), (13, 23)], 20, 14, 8), .2), '#4fb6ff', '#2a8ad8', light='#86ceff')
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5; r = 4.2 if k % 2 == 0 else 2
        pts.append((20 + r * math.cos(a), 14 + r * math.sin(a)))
    i.flat(blob(pts, .4), '#ffffff')

@icon
def calendar(i):
    i.chunky(rr(4, 6, 24, 22, 5), '#ffffff', '#cfd8e3', gloss=0)
    i.flat(rr(4, 6, 24, 7.5, 5), '#ff5a6e'); i.flat("M4 10H28V13.5H4Z", '#ff5a6e')
    i.stroke("M10.5 3.5V8.5M21.5 3.5V8.5", '#7a8aa0', 2.6)
    i.chunky(blob([(11, 21), (14.5, 24.5), (21.5, 16.5)], .1), '#ffffff', '#ffffff', gloss=0, lip=0)
    i.stroke("M11 20.5L14.5 24L21.5 16.5", '#5bd06a', 2.8)

@icon
def timer(i):
    i.flat(rr(13, 2, 6, 3.5, 1.5), '#7a8aa0'); i.stroke("M24 7.5L26.5 5", '#7a8aa0', 2.4)
    i.chunky(circ_d(16, 18, 11.5), '#4fb6ff', '#2a8ad8', light='#86ceff')
    i.chunky(circ_d(16, 18, 8.4), '#ffffff', '#ffffff', gloss=0, lip=0)
    i.stroke("M16 18V12.5M16 18L19.5 20", '#1d4f80', 2.2)

@icon
def cup(i):
    i.stroke("M8.5 9Q3.5 9 4 13Q4.5 17 10 17M23.5 9Q28.5 9 28 13Q27.5 17 22 17", '#e09a12', 2.6)
    i.chunky(blob([(8, 5), (24, 5), (23, 15), (16, 21), (9, 15)], .6), '#ffc93c', '#e09a12', light='#ffe07a')
    i.chunky(rr(14, 20, 4, 4, 1), '#e09a12', '#b97a0e', gloss=0, lip=1)
    i.chunky(rr(9, 24, 14, 4.5, 2), '#a3703f', '#7d5228', gloss=0, lip=1.2)

@icon
def leaf(i):
    d = blob([(5, 27), (6, 16), (12, 8), (22, 4.5), (28, 4.5), (27.5, 12), (22, 21), (13, 26)], .8)
    i.chunky(d, '#5bd06a', '#3aa94b', light='#86e090'); i.stroke("M6 27Q15 18 24 9", '#3aa94b', 1.8)

@icon
def dice(i):
    i.chunky(rr(5, 5, 22, 22, 6), '#a77bff', '#7c52d9', light='#c4a6ff')
    for cx, cy in ((11, 11), (21, 11), (16, 16), (11, 21), (21, 21)): i.circle(cx, cy, 2.2, '#ffffff')

@icon
def dumbbell(i):
    i.flat(rr(9, 14, 14, 4, 2), '#9aa3ad')
    for x in (4, 23): i.chunky(rr(x, 9.5, 5, 13, 2.5), '#4fb6ff', '#2a8ad8', light='#86ceff')
    for x in (8.5, 19.5): i.chunky(rr(x, 7, 4, 18, 2), '#3a8fd6', '#24679f', gloss=0)

@icon
def flower(i):
    for k in range(5):
        a = -math.pi / 2 + k * 2 * math.pi / 5
        i.chunky(circ_d(16 + 6.5 * math.cos(a), 14 + 6.5 * math.sin(a), 5), '#ff8fb5', '#e0608d', gloss=.25, lip=1.2)
    i.chunky(circ_d(16, 14, 4), '#ffc93c', '#e09a12', gloss=0, lip=1)
    i.stroke("M16 21V29", '#3aa94b', 2.4)

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    for name, fn in ICONS.items():
        ic = Icon(name); fn(ic); open(os.path.join(out, f"il-{name}.svg"), 'w').write(ic.svg())
    print(len(ICONS), 'Icons')
