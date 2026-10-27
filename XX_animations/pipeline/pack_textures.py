"""Packs downloaded Minecraft textures into one JS file of data URIs.

Chromium treats file:// images as cross-origin, which would taint the canvas and make
toDataURL() fail. Embedding the PNGs as data URIs avoids that.

    python3 pack_textures.py <episode-dir>

Reads <episode-dir>/textures.list  (lines: "<name> <path relative to assets/minecraft/textures>")
Writes <episode-dir>/textures.js   (window.MC_TEX = { name: "data:image/png;base64,..." })
"""
import base64
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEX = ROOT / "assets" / "minecraft" / "textures"

ep = pathlib.Path(sys.argv[1]).resolve()
out = {}
for line in (ep / "textures.list").read_text().splitlines():
    line = line.split("#")[0].strip()
    if not line:
        continue
    name, rel = line.split()
    f = TEX / rel
    if not f.exists():
        sys.exit(f"missing texture {rel} - run pipeline/download_textures.sh first")
    out[name] = "data:image/png;base64," + base64.b64encode(f.read_bytes()).decode()
(ep / "textures.js").write_text("window.MC_TEX = " + json.dumps(out) + ";\n")
print(f"packed {len(out)} textures -> {ep / 'textures.js'}")
