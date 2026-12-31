#!/usr/bin/env python3
"""Setzt aus addon/ und texturen/ das .mcaddon zusammen (nur eigene Dateien, nichts von Mojang).

Aufruf:  python3 tools/build_addon.py [--neue-uuids]
"""
import json
import shutil
import sys
import uuid
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC, TEX, DIST = ROOT / "addon", ROOT / "texturen", ROOT / "dist"
VERSION = [0, 0, 3]
NAME = "Schriftrolle 0.0.3 preview"
ENGINE = [1, 26, 30]


def uuids():
    f = SRC / "uuids.json"
    if "--neue-uuids" in sys.argv or not f.exists():
        f.write_text(json.dumps({k: str(uuid.uuid4()) for k in ("bp", "bp_daten", "bp_skript", "rp", "rp_res")}, indent=2) + "\n")
    return json.loads(f.read_text())


def manifest(u, kind):
    head = {"name": NAME, "description": "Schriftrolle zum Beschreiben, mit optionalen Inventarfächern.",
            "uuid": u[kind], "version": VERSION, "min_engine_version": ENGINE}
    if kind == "bp":
        return {"format_version": 2, "header": head, "modules": [
            {"type": "data", "uuid": u["bp_daten"], "version": VERSION},
            {"type": "script", "language": "javascript", "entry": "scripts/main.js", "uuid": u["bp_skript"], "version": VERSION}],
            "dependencies": [{"uuid": u["rp"], "version": VERSION},
                             {"module_name": "@minecraft/server", "version": "2.8.0"},
                             {"module_name": "@minecraft/server-ui", "version": "2.1.0"}]}
    return {"format_version": 2, "header": head, "modules": [{"type": "resources", "uuid": u["rp_res"], "version": VERSION}],
            "dependencies": [{"uuid": u["bp"], "version": VERSION}]}


def build():
    u = uuids()
    stage = DIST / "stage"
    shutil.rmtree(stage, ignore_errors=True)
    for kind in ("BP", "RP"):
        shutil.copytree(SRC / kind, stage / kind)
        (stage / kind / "manifest.json").write_text(json.dumps(manifest(u, kind.lower()), indent=2, ensure_ascii=False) + "\n", "utf-8")
        shutil.copy(TEX / "item/pack_icon.png", stage / kind / "pack_icon.png")
    rp = stage / "RP/textures"
    (rp / "items").mkdir(parents=True)
    (rp / "entity").mkdir()
    ui = rp / "ui/schriftrolle"
    ui.mkdir(parents=True)
    shutil.copy(TEX / "item/schriftrolle.png", rp / "items/schriftrolle.png")
    shutil.copy(TEX / "entity/rollenfach.png", rp / "entity/rollenfach.png")
    shutil.copy(TEX / "item/sperre.png", rp / "items/schriftrolle_sperre.png")
    for f in sorted((TEX / "ui").iterdir()):
        shutil.copy(f, ui / f.name)
    for n in ("rolle_oben", "rolle_mitte", "rolle_unten"):
        shutil.copy(TEX / f"rolle/{n}.png", ui / f"{n}.png")
    (rp / "item_texture.json").write_text(json.dumps({"resource_pack_name": "schriftrolle", "texture_name": "atlas.items",
        "texture_data": {"schriftrolle_item": {"textures": "textures/items/schriftrolle"},
                         "schriftrolle_sperre": {"textures": "textures/items/schriftrolle_sperre"}}}, indent=2) + "\n")
    out = DIST / f"{NAME}.mcaddon"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(stage.rglob("*")):
            if f.is_file():
                rel = f.relative_to(stage)
                z.write(f, Path(f"{NAME} {rel.parts[0]}").joinpath(*rel.parts[1:]))
    print("gebaut:", out)
    return stage


if __name__ == "__main__":
    build()
