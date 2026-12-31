"""Packs the Minecraft textures an episode uses.

    python3 pack_textures.py <episode-dir>

Reads  <episode-dir>/textures.list   (lines: "<name> <path relative to assets/minecraft/textures>")
Copies each texture into <episode-dir>/assets/textures/<path>   (so the episode folder is self-contained)
Writes <episode-dir>/textures.js     (window.MC_TEX = { name: "data:image/png;base64,..." })

Chromium treats file:// images as cross-origin, which would taint the canvas and make toDataURL()
fail. Embedding the PNGs as data URIs avoids that.
Textures are taken from the episode's own assets/ first, otherwise from the shared download (../assets).
"""
import base64
import json
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHARED = ROOT / "assets" / "minecraft" / "textures"

ep = pathlib.Path(sys.argv[1]).resolve()
own = ep / "assets" / "textures"
out = {}
for line in (ep / "textures.list").read_text().splitlines():
    line = line.split("#")[0].strip()
    if not line:
        continue
    name, rel = line.split()
    dst = own / rel
    if not dst.exists():
        src = SHARED / rel
        if not src.exists():
            sys.exit(f"missing texture {rel} - run pipeline/download_textures.sh first")
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
    out[name] = "data:image/png;base64," + base64.b64encode(dst.read_bytes()).decode()
(ep / "textures.js").write_text("window.MC_TEX = " + json.dumps(out) + ";\n")
print(f"packed {len(out)} textures -> {ep / 'textures.js'}  (copies in {own})")
