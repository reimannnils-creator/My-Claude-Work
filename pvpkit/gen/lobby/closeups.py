"""Einzelne Figuren nah rendern: python3 closeups.py <lobby> name:winkel:radius:hoehe ..."""
import sys, math, importlib
sys.path.insert(0, ".")
from common import C, FY, polar
from render import render
from PIL import Image

name = sys.argv[1]
v, info = importlib.import_module(name).build()
v.hollow()
tiles = []
for spec in sys.argv[2:]:
    # ex,ey,ez,tx,ty,tz,fov  relativ zu (C, FY, C)
    ex, ey, ez, tx, ty, tz, fov = map(float, spec.split(","))
    out = f"/home/claude/pvpkit/out/c{len(tiles)}.png"
    render(v, (C + ex, FY + ey, C + ez), (C + tx, FY + ty, C + tz), out, fov=fov, size=(800, 800), ss=2,
           fog=((214, 205, 240), 300, 900, 0.4))
    tiles.append(Image.open(out))
cols = 2
sheet = Image.new("RGB", (800 * cols, 800 * math.ceil(len(tiles) / cols)))
for i, t in enumerate(tiles):
    sheet.paste(t, (800 * (i % cols), 800 * (i // cols)))
sheet.save(f"/home/claude/pvpkit/out/{name}_figuren.png")
