"""Thumbnail for the longform (1280x720): clean frame (no HUD) of the dragon swooping down on RED, with the key words of the title ("SPEEDRUN", "ANY% 11:47").

Run:  python3 make_thumbnail.py      (needs timeline.json + textures.js, i.e. one build before; writes out/thumbnail.png)
"""
import pathlib
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import story  # noqa: E402

t = story.build().key["perch"] - 0.4
tmp = HERE / "work" / "thumb_still" / "frame.png"
subprocess.run(["node", str(HERE.parent.parent / "pipeline" / "thumb.js"), str(HERE), f"{t:.2f}", str(tmp)], check=True)
img = Image.open(tmp).convert("RGB").crop((0, 0, 1706, 960)).resize((1280, 720), Image.LANCZOS)
d = ImageDraw.Draw(img)
bold = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def text(xy, s, size, fill, stroke=12):
    d.text(xy, s, font=ImageFont.truetype(bold, size), fill=fill, stroke_width=stroke, stroke_fill=(0, 0, 0))


text((36, 12), "SPEEDRUN", 172, (255, 255, 255), 14)
x = 44
for word, col in (("ANY%", (85, 255, 85)), ("11:47", (255, 214, 10))):
    text((x, 200), word, 100, col, 10)
    x += int(d.textlength(word, font=ImageFont.truetype(bold, 100))) + 36
(HERE / "out").mkdir(exist_ok=True)
img.save(HERE / "out" / "thumbnail.png")
print("thumbnail ->", HERE / "out" / "thumbnail.png", img.size)
