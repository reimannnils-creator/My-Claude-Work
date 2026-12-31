"""Packs generated photo cut-outs (transparent PNGs) for one episode.

    python3 pack_photos.py <episode-dir> name=assets_custom/cut/file.png:maxpx [...]

Copies each image (downscaled so its longer side is <= maxpx) into <episode-dir>/assets/photos/ and writes
<episode-dir>/images.js (window.PHOTOS = { name: "data:image/png;base64,..." }); data URIs keep the canvas untainted.
The source images were generated with Claude Hub (gpt_image_2) and cut out with assets_custom/cutout.py - the rights belong to the channel owner.
"""
import base64
import io
import json
import pathlib
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
ep = pathlib.Path(sys.argv[1]).resolve()
own = ep / "assets" / "photos"; own.mkdir(parents=True, exist_ok=True)
out = {}
for spec in sys.argv[2:]:
    name, rest = spec.split("=", 1); path, mx = rest.rsplit(":", 1)
    im = Image.open(ROOT / path).convert("RGBA"); im.thumbnail((int(mx), int(mx)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, "PNG", optimize=True); (own / f"{name}.png").write_bytes(buf.getvalue())
    out[name] = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
(ep / "images.js").write_text("window.PHOTOS = " + json.dumps(out) + ";\n")
print(f"packed {len(out)} photos -> {ep / 'images.js'}")
