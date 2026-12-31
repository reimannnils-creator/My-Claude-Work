"""Thumbnail for the longform (1280x720): the TNT explosion frame (te + 0.17 s: white flash over, fire still burning, in-game title not yet there), cropped without the HUD, with the key words of the title.

Run:  python3 make_thumbnail.py      (needs timeline.json + textures.js, i.e. one build before; writes out/thumbnail.png)
"""
import pathlib
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import story  # noqa: E402

te = story.build().key["bed_destroyed"]
tmp = HERE / "work" / "thumb_still"
for old in tmp.glob("t*.png"):
    old.unlink()
subprocess.run(["node", str(HERE.parent.parent / "pipeline" / "render.js"), str(HERE), "--stills", f"{te + 0.17:.2f}", "--out", str(tmp)], check=True)
frame = Image.open(next(tmp.glob("t*.png"))).convert("RGB")
img = frame.crop((300, 170, 1580, 890))                       # 1280 x 720, no hotbar / sidebar / chat
d = ImageDraw.Draw(img)
bold = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def text(xy, s, size, fill, stroke=12):
    d.text(xy, s, font=ImageFont.truetype(bold, size), fill=fill, stroke_width=stroke, stroke_fill=(0, 0, 0))


text((36, 14), "BEDWARS", 168, (255, 204, 0), 14)
x = 44
for word, col in (("RED", (232, 51, 42)), ("vs", (255, 255, 255)), ("BLUE", (47, 111, 232))):
    text((x, 196), word, 96, col, 10)
    x += int(d.textlength(word, font=ImageFont.truetype(bold, 96))) + 34
(HERE / "out").mkdir(exist_ok=True)
img.save(HERE / "out" / "thumbnail.png")
print("thumbnail ->", HERE / "out" / "thumbnail.png", img.size)
