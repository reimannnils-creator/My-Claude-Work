"""Thumbnail for the longform (1280x720): the sword clash on the fortress bridge (RED vs KAI, sparks), rendered without HUD, with the key words of the title.

Run:  python3 make_thumbnail.py      (needs timeline.json + textures.js, i.e. one build before; writes out/thumbnail.png)
"""
import pathlib
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import story  # noqa: E402

T = story.build().key["duel"] + 0.04
out = HERE / "work" / "thumb_frame.png"
out.parent.mkdir(exist_ok=True)
subprocess.run(["node", str(HERE.parent.parent / "pipeline" / "thumb.js"), str(HERE), f"{T:.2f}", str(out)], check=True)
img = Image.open(out).convert("RGB").resize((1280, 720), Image.LANCZOS)
d = ImageDraw.Draw(img)
bold = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def text(xy, s, size, fill, stroke=10, anchor="la"):
    d.text(xy, s, font=ImageFont.truetype(bold, size), fill=fill, stroke_width=stroke, stroke_fill=(0, 0, 0), anchor=anchor)


text((640, 20), "SPEEDRUN RACE", 118, (85, 255, 85), 12, "ma")
text((40, 560), "STICKMAN", 92, (232, 51, 42), 10)
text((1240, 560), "PLAYER", 92, (85, 200, 255), 10, "ra")
text((640, 600), "vs", 70, (255, 255, 255), 8, "ma")
(HERE / "out").mkdir(exist_ok=True)
img.save(HERE / "out" / "thumbnail.png")
print("thumbnail ->", HERE / "out" / "thumbnail.png", img.size)
