#!/usr/bin/env python3
"""The viewer add-on ("you decide what goes in"): writes behavior + resource pack into addon/src/.

    python3 addon/gen.py <folder with vanilla templates>

Templates (from Mojang/bedrock-samples, fetched with the skill's fetch_vanilla.py, never stored in this repo):
blocks_leaves_spruce_opaque.png, blocks_log_spruce.png, blocks_snow.png
The cube list CUBES is the single source of truth: the Minecraft model and the video (episode 252) use the same numbers.
"""
import json
import pathlib
import sys
import uuid

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / "src"
NS = "xx"

# name, texture key, origin (px, block centre = 0/0/0), size
CUBES = [("trunk", "log", (-2, 0, -2), (4, 3, 4))]
for i, (y, r, q) in enumerate([(3, 8, 7), (8, 6, 5), (12, 5, 4), (16, 3, 2)]):
    h = 5 if i == 0 else 3
    CUBES += [(f"tier{i + 1}", "needles", (-r, y, -r), (2 * r, h, 2 * r)), (f"snow{i + 1}", "snow", (-q, y + h, -q), (2 * q, 1, 2 * q))]
CUBES += [("tip", "needles", (-1, 20, -1), (2, 2, 2)), ("tipsnow", "snow", (-1, 22, -1), (2, 1, 2))]


def put(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, str):
        path.write_text(data, encoding="utf-8")
    else:
        path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def textures(van):
    """Vanilla shapes, recoloured: deep fir green with light holes, warmer bark, snow with a blue shade."""
    out = SRC / "RP" / "textures" / "blocks"
    out.mkdir(parents=True, exist_ok=True)
    leaves = Image.open(van / "blocks_leaves_spruce_opaque.png").convert("RGBA")
    n = Image.new("RGBA", (16, 16))
    for x in range(16):
        for y in range(16):
            r, g, b, _ = leaves.getpixel((x, y))
            v = (r + g + b) / 3
            if v < 38 and (x * 7 + y * 3) % 5 == 0:
                n.putpixel((x, y), (0, 0, 0, 0))                       # small gaps between the needles
            else:
                n.putpixel((x, y), (int(v * .36), int(v * .80), int(v * .52), 255))
    n.save(out / f"{NS}_fir_needles.png")
    log = Image.open(van / "blocks_log_spruce.png").convert("RGBA")
    Image.eval(log.split()[0], lambda v: min(255, int(v * 1.12))).save(out / "_r.png")
    r, g, b, a = log.split()
    Image.merge("RGBA", (Image.open(out / "_r.png"), g, b.point(lambda v: int(v * .9)), a)).save(out / f"{NS}_fir_log.png")
    (out / "_r.png").unlink()
    snow = Image.open(van / "blocks_snow.png").convert("RGBA")
    s = Image.new("RGBA", (16, 16))
    for x in range(16):
        for y in range(16):
            r, g, b, _ = snow.getpixel((x, y))
            k = .93 if (x + y * 5) % 7 == 0 else 1
            s.putpixel((x, y), (int(r * k * .97), int(g * k * .98), int(min(255, b * 1.01)), 255))
    s.save(out / f"{NS}_fir_snow.png")


def geometry():
    bones = []
    for name, tex, (x, y, z), (w, h, d) in CUBES:
        sizes = {"north": (w, h), "south": (w, h), "east": (d, h), "west": (d, h), "up": (w, d), "down": (w, d)}
        uv = {face: {"uv": [0, 0], "uv_size": list(size), "material_instance": tex} for face, size in sizes.items()}
        bones.append({"name": name, "pivot": [0, 0, 0], "cubes": [{"origin": [x, y, z], "size": [w, h, d], "uv": uv}]})
    return {"format_version": "1.21.0", "minecraft:geometry": [{
        "description": {"identifier": f"geometry.{NS}_snowy_fir", "texture_width": 16, "texture_height": 16,
                        "visible_bounds_width": 2, "visible_bounds_height": 2.5, "visible_bounds_offset": [0, 0.75, 0]},
        "bones": bones}]}


def main():
    van = pathlib.Path(sys.argv[1])
    textures(van)
    inst = lambda key: {"texture": f"{NS}_fir_{key}", "render_method": "alpha_test"}
    put(SRC / "BP" / "blocks" / "snowy_fir.json", {"format_version": "1.21.90", "minecraft:block": {
        "description": {"identifier": f"{NS}:snowy_fir", "menu_category": {"category": "nature"}},
        "components": {
            "minecraft:geometry": f"geometry.{NS}_snowy_fir",
            "minecraft:material_instances": {"*": inst("needles"), "needles": inst("needles"), "log": inst("log"), "snow": inst("snow")},
            "minecraft:collision_box": {"origin": [-3, 0, -3], "size": [6, 16, 6]},
            "minecraft:selection_box": {"origin": [-7, 0, -7], "size": [14, 16, 14]},
            "minecraft:placement_filter": {"conditions": [{"allowed_faces": ["up"]}]},
            "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.4},
            "minecraft:light_dampening": 0}}})
    put(SRC / "BP" / "recipes" / "snowy_fir.json", {"format_version": "1.20.10", "minecraft:recipe_shapeless": {
        "description": {"identifier": f"{NS}:snowy_fir"}, "tags": ["crafting_table"],
        "ingredients": [{"item": "minecraft:spruce_sapling"}, {"item": "minecraft:snowball"}],
        "unlock": [{"item": "minecraft:spruce_sapling"}],
        "result": {"item": f"{NS}:snowy_fir", "count": 1}}})
    put(SRC / "RP" / "models" / "blocks" / "snowy_fir.geo.json", geometry())
    put(SRC / "RP" / "textures" / "terrain_texture.json", {"resource_pack_name": NS, "texture_name": "atlas.terrain", "padding": 8, "num_mip_levels": 4,
        "texture_data": {f"{NS}_fir_{k}": {"textures": f"textures/blocks/{NS}_fir_{k}"} for k in ("needles", "log", "snow")}})
    put(SRC / "RP" / "blocks.json", {"format_version": "1.19.30", f"{NS}:snowy_fir": {"sound": "grass"}})
    put(SRC / "RP" / "texts" / "languages.json", ["en_US", "de_DE"])
    put(SRC / "RP" / "texts" / "en_US.lang", f"tile.{NS}:snowy_fir.name=Snowy Little Fir\n")
    put(SRC / "RP" / "texts" / "de_DE.lang", f"tile.{NS}:snowy_fir.name=Verschneite Mini-Tanne\n")
    # manifests (release.py of the skill replaces UUIDs, version and name on every release)
    for pack, kind, other in (("BP", "data", "RP"), ("RP", "resources", "BP")):
        path = SRC / pack / "manifest.json"
        if path.exists():
            continue
        ids = {p: str(uuid.uuid4()) for p in ("BP", "RP")} if pack == "BP" else ids
        put(path, {"format_version": 2, "header": {"name": "XX Viewer Addon 0.1.0 preview", "description": "You decide what goes in. Part 1: the snowy little fir.",
                   "uuid": ids[pack], "version": [0, 1, 0], "min_engine_version": [1, 21, 90]},
                   "modules": [{"type": kind, "uuid": str(uuid.uuid4()), "version": [0, 1, 0]}],
                   "dependencies": [{"uuid": ids[other], "version": [0, 1, 0]}]})
    print(f"{len(CUBES)} cubes -> {SRC}")


if __name__ == "__main__":
    main()
