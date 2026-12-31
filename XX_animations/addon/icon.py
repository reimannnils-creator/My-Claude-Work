#!/usr/bin/env python3
"""Pack icon (256x256): the fir from the model itself. Usage: python3 addon/icon.py <skill folder>"""
import pathlib
import random
import sys

from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(pathlib.Path(sys.argv[1]) / "scripts" / "addon"))
import geo_render as G  # noqa: E402

RP = HERE / "src" / "RP"
geo = next(iter(G.load_geometries([RP / "models" / "blocks" / "snowy_fir.geo.json"]).values()))
tex = {k: G.load_texture_array(RP / "textures" / "blocks" / f"xx_fir_{k}.png") for k in ("needles", "log", "snow")}
tex["default"] = tex["needles"]
tree = G.render(G.geometry_faces(geo, per_face_key=True), tex, (232, 232), 38, 24, margin=6)
bg = Image.new("RGBA", (256, 256))
d = ImageDraw.Draw(bg)
for y in range(256):
    k = y / 255
    d.line([(0, y), (255, y)], fill=(int(24 + 70 * k), int(34 + 88 * k), int(86 + 110 * k), 255))
rnd = random.Random(7)
for _ in range(90):
    x, y, s = rnd.randrange(256), rnd.randrange(256), rnd.choice((2, 2, 3, 4))
    d.rectangle([x, y, x + s, y + s], fill=(255, 255, 255, rnd.randrange(120, 240)))
tree.save(HERE / "fir_item.png")               # the tree alone (used in the video)
bg.alpha_composite(tree, (12, 14))
bg.save(HERE / "icon.png")
print("icon ->", HERE / "icon.png")

# part 2: the mystery present alone (recipe slot and hands in the video)
pgeo = next(iter(G.load_geometries([RP / "models" / "blocks" / "mystery_present.geo.json"]).values()))
ptex = {k: G.load_texture_array(RP / "textures" / "blocks" / f"xx_present_{k}.png") for k in ("paper", "lid", "ribbon")}
ptex["default"] = ptex["paper"]
G.render(G.geometry_faces(pgeo, per_face_key=True), ptex, (232, 232), 38, 24, margin=6).save(HERE / "present_item.png")
