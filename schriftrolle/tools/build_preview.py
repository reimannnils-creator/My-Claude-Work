#!/usr/bin/env python3
"""Baut preview/index.html: alle Bilder und die eigene Pixelschrift eingebettet, keine Links.

Aufruf:  python3 tools/build_preview.py   (vorher gen_textures.py)
"""
import base64
import io
import json
import tempfile
from pathlib import Path

from PIL import Image

import gen_textures as g
import pixelfont

ROOT = Path(__file__).resolve().parent.parent

# Eigene Demo-Gegenstände für die Vorschau (keine Mojang-Texturen).
PAL = {"k": "2a1a08", "w": "fff7dc", "R": "bb3626", "r": "7a1c12", "o": "e0604a", "G": "4f8a2c", "g": "2f5a18",
       "C": "7fe3d4", "c": "2fa596", "d": "17665c", "Y": "ffe58a", "y": "ecc046", "z": "a8761a",
       "B": "c98a3c", "b": "94581f", "n": "5e3510", "S": "cfd6da", "s": "8b949c", "I": "3b4a9a", "i": "232c60"}
DINGE = {
    "edelstein": ["....kkkkkkk.....", "...kCCwCCcck....", "..kCwCCCCcccc...", ".kCwCCCCccccdk..", ".kccccccccdddk..",
                  "..kCCccccddkk...", "...kCccccddk....", "....kccddk......", ".....kcdk.......", "......kk........"],
    "apfel": [".......n........", "......n.GG......", ".....n.GGg......", "...rrrnrrr......", "..rowRRRRRr.....", ".roRRRRRRRRr....",
              ".rRRRRRRRRRr....", ".rRRRRRRRRRr....", "..rRRRRRRRr.....", "...rrr.rrr......"],
    "brot": ["................", ".....nnnn.......", "...nnBBBBnn.....", "..nBwBBBBBBn....", ".nBBBbBBbBBBn...",
             ".nBBbBBbBBbBn...", ".nbBBBBBBBBbn...", "..nbbbbbbbbn....", "...nnnnnnnn....."],
    "muenze": [".....zzzz.......", "...zzYYYYzz.....", "..zYYyyyyyyz....", "..zYyyzzyyyz....", ".zYyyzYyyyyyz...", ".zYyyzYyyyyyz...",
               "..zYyyzzyyyz....", "..zyyyyyyyyz....", "...zzyyyyzz.....", ".....zzzz......."],
    "feder": ["............kk..", "..........kkwSk.", ".........kwwSsk.", ".......kkwwSsk..", "......kwwwSsk...", ".....kwwSSsk....",
              "....kwSSssk.....", "....kSSsskk.....", "...kkssk........", "..kn.kk.........", ".kn.............", "kn.............."],
    "tinte": ["......nnnn......", "......nBBn......", "......kkkk......", ".....kSwSsk.....", "....kSwIIIsk....", "...kSwIIIIIsk...",
              "...kSIIIIIisk...", "...kSIIIIiisk...", "....kIIIiiik....", ".....kkkkkk....."],
    "schluessel": ["..........zzz...", ".........zYyyz..", "........zY..yz..", "........zy..yz..", "........zyyyyz..", ".......zyzzzz...",
                   "......zyz.......", ".....zyz........", "....zyz.........", "..zzyz..........", ".zyzz...........", "..zz............"],
}


def data_png(im):
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def ding(rows):
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    y0 = (16 - len(rows)) // 2
    used = max(len(r.rstrip(".")) for r in rows)
    x0 = (16 - used) // 2
    for y, row in enumerate(rows):
        for x, ch in enumerate(row[:used]):
            if ch != ".":
                im.putpixel((x + x0, y + y0), g.rgb(PAL[ch]))
    return im


def build():
    html = (ROOT / "preview/vorlage.html").read_text("utf-8")
    with tempfile.TemporaryDirectory() as tmp:
        ttf = Path(tmp) / "rolle.ttf"
        pixelfont.build_ttf(ttf)
        font = base64.b64encode(ttf.read_bytes()).decode()
    html = html.replace("/*FONT*/", font)
    for name in ("knopf", "knopf_hover", "knopf_gedrueckt", "zeile", "zierlinie", "schliessen", "schliessen_hover",
                 "schliessen_gedrueckt", "fach", "fach_hover", "fach_gewaehlt"):
        html = html.replace(f"/*{name}*/", data_png(Image.open(ROOT / f"texturen/ui/{name}.png")))
    strip = Image.open(ROOT / "texturen/animation/ausrollen_flipbook.png")
    daten = {"bilder": strip.width // g.W, "streifen": data_png(strip), "dinge": {k: data_png(ding(v)) for k, v in DINGE.items()}}
    html = html.replace("/*DATEN*/", json.dumps(daten))
    assert "/*" not in html.split("<script>")[0].replace("/* Trefferfläche für Finger größer als das Bild */", ""), "Platzhalter übrig"
    (ROOT / "preview/index.html").write_text(html, "utf-8")
    print("gebaut: preview/index.html", len(html) // 1024, "KB")


if __name__ == "__main__":
    build()
