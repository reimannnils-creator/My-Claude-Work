#!/usr/bin/env python3
"""The viewer add-on ("you decide what goes in"): writes the Bedrock packs into addon/src/ and the
assets + data of the Java (Fabric) mod into addon/java/src/. Shapes, chances and names live only here.

    python3 addon/gen.py <folder with vanilla templates>

Templates (from Mojang/bedrock-samples, fetched with the skill's fetch_vanilla.py, never stored in this repo):
blocks_leaves_spruce_opaque.png, blocks_log_spruce.png, blocks_snow.png, blocks_wool_colored_red.png, blocks_gold_block.png,
entity_villager2_villager.png, items_egg_villager.png
The cube list CUBES is the single source of truth: the Minecraft model and the video (episode 252) use the same numbers.
"""
import json
import pathlib
import sys
import uuid

import part3
import javagen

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


# part 2 (from the comments): "An explosive present" + "Presents" = a present that is either a gift or a bang
PRESENT = [("box", "paper", (-6, 0, -6), (12, 9, 12)), ("lid", "lid", (-6.5, 9, -6.5), (13, 3, 13)),
           ("ribbon_a", "ribbon", (-1.5, 0, -6.1), (3, 9, 12.2)), ("ribbon_b", "ribbon", (-6.1, 0, -1.5), (12.2, 9, 3)),
           ("ribbon_c", "ribbon", (-1.5, 9, -6.6), (3, 3.1, 13.2)), ("ribbon_d", "ribbon", (-6.6, 9, -1.5), (13.2, 3.15, 3)),
           ("loop_l", "ribbon", (-4.5, 12, -1), (3.5, 2, 2)), ("loop_r", "ribbon", (1, 12, -1), (3.5, 2, 2)), ("knot", "ribbon", (-1, 12, -1.5), (2, 2.5, 3))]
# (item, amount, percent); what is left of 100 percent is the bang
GIFTS = [("minecraft:emerald", 3, 15), ("minecraft:gold_ingot", 4, 15), ("minecraft:cookie", 8, 20), ("minecraft:diamond", 2, 10), ("minecraft:cake", 1, 10)]
BOOM = 100 - sum(g[2] for g in GIFTS)
FUSE_TICKS, POWER = 30, 2.5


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
    wool = Image.open(van / "blocks_wool_colored_red.png").convert("RGBA")
    flakes = {(3, 3), (11, 2), (7, 8), (13, 11), (2, 12)}
    for name, k in (("paper", 1.0), ("lid", .76)):
        im = Image.new("RGBA", (16, 16))
        for x in range(16):
            for y in range(16):
                r, g, b, _ = wool.getpixel((x, y))
                v = r / 160                                             # the wool's weave as shading
                c = (min(255, int(196 * v * k)), int(34 * v * k), int(44 * v * k), 255)
                if (x, y) in flakes:
                    c = (int(255 * k), int(255 * k), int(255 * k), 255)
                elif any(abs(x - a) + abs(y - b2) == 1 for a, b2 in flakes):
                    c = (int(232 * k), int(150 * k), int(155 * k), 255)
                im.putpixel((x, y), c)
        im.save(out / f"{NS}_present_{name}.png")
    gold = Image.open(van / "blocks_gold_block.png").convert("RGBA")
    Image.eval(gold, lambda v: v).save(out / f"{NS}_present_ribbon.png")


def geometry(cubes=CUBES, ident="snowy_fir", height=2.5):
    bones = []
    for name, tex, (x, y, z), (w, h, d) in cubes:
        sizes = {"north": (w, h), "south": (w, h), "east": (d, h), "west": (d, h), "up": (w, d), "down": (w, d)}
        uv = {face: {"uv": [0, 0], "uv_size": list(size), "material_instance": tex} for face, size in sizes.items()}
        bones.append({"name": name, "pivot": [0, 0, 0], "cubes": [{"origin": [x, y, z], "size": [w, h, d], "uv": uv}]})
    return {"format_version": "1.21.0", "minecraft:geometry": [{
        "description": {"identifier": f"geometry.{NS}_{ident}", "texture_width": 16, "texture_height": 16,
                        "visible_bounds_width": 2, "visible_bounds_height": height, "visible_bounds_offset": [0, 0.75, 0]},
        "bones": bones}]}


def script():
    gifts = "\n".join(f'  ["{i}", {n}, {p}],' for i, n, p in GIFTS)
    return f'''// XX Viewer Addon. The mystery present. Tap it: {100 - BOOM}% a gift, {BOOM}% a bang (hurts, breaks no blocks).
import {{ system, world, ItemStack }} from "@minecraft/server";

// [item, amount, percent]
const GIFTS = [
{gifts}
];

system.beforeEvents.startup.subscribe((event) => {{
  event.blockComponentRegistry.registerCustomComponent("{NS}:open_present", {{
    onPlayerInteract({{ block }}) {{
      const dimension = block.dimension;
      const at = block.center();
      block.setType("minecraft:air");
      let roll = Math.random() * 100;
      for (const [item, amount, percent] of GIFTS) {{
        roll -= percent;
        if (roll < 0) {{
          dimension.playSound("random.levelup", at);
          dimension.spawnItem(new ItemStack(item, amount), at);
          return;
        }}
      }}
      dimension.playSound("random.fuse", at);
      dimension.spawnParticle("minecraft:basic_smoke_particle", at);
      system.runTimeout(() => {{
        dimension.createExplosion(at, {POWER}, {{ breaksBlocks: false, causesFire: false }});
      }}, {FUSE_TICKS});
    }},
  }});
}});
''' + part3.script()


def present():
    inst = lambda key: {"texture": f"{NS}_present_{key}", "render_method": "opaque"}
    put(SRC / "BP" / "blocks" / "mystery_present.json", {"format_version": "1.21.90", "minecraft:block": {
        "description": {"identifier": f"{NS}:mystery_present", "menu_category": {"category": "items"}},
        "components": {
            "minecraft:geometry": f"geometry.{NS}_mystery_present",
            "minecraft:material_instances": {"*": inst("paper"), "paper": inst("paper"), "lid": inst("lid"), "ribbon": inst("ribbon")},
            "minecraft:collision_box": {"origin": [-6, 0, -6], "size": [12, 12, 12]},
            "minecraft:selection_box": {"origin": [-7, 0, -7], "size": [14, 15, 14]},
            "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.6},
            "minecraft:light_dampening": 0,
            f"{NS}:open_present": {}}}})
    put(SRC / "BP" / "recipes" / "mystery_present.json", {"format_version": "1.20.10", "minecraft:recipe_shapeless": {
        "description": {"identifier": f"{NS}:mystery_present"}, "tags": ["crafting_table"],
        "ingredients": [{"item": "minecraft:paper"}, {"item": "minecraft:red_dye"}, {"item": "minecraft:tnt"}],
        "unlock": [{"item": "minecraft:paper"}],
        "result": {"item": f"{NS}:mystery_present", "count": 1}}})
    put(SRC / "RP" / "models" / "blocks" / "mystery_present.geo.json", geometry(PRESENT, "mystery_present", 1.5))
    put(SRC / "BP" / "scripts" / "main.js", script())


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
        "texture_data": {f"{NS}_{k}": {"textures": f"textures/blocks/{NS}_{k}"} for k in
                         ("fir_needles", "fir_log", "fir_snow", "present_paper", "present_lid", "present_ribbon")}})
    put(SRC / "RP" / "blocks.json", {"format_version": "1.19.30", f"{NS}:snowy_fir": {"sound": "grass"}, f"{NS}:mystery_present": {"sound": "cloth"}})
    present()
    part3.bedrock(van, SRC)
    put(SRC / "RP" / "texts" / "languages.json", ["en_US", "de_DE"])
    put(SRC / "RP" / "texts" / "en_US.lang", f"tile.{NS}:snowy_fir.name=Snowy Little Fir\ntile.{NS}:mystery_present.name=Mystery Present\n" + part3.lang("en"))
    put(SRC / "RP" / "texts" / "de_DE.lang", f"tile.{NS}:snowy_fir.name=Verschneite Mini-Tanne\ntile.{NS}:mystery_present.name=Überraschungsgeschenk\n" + part3.lang("de"))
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
    # script module (part 2): added to the existing behaviour pack manifest
    path = SRC / "BP" / "manifest.json"
    man = json.loads(path.read_text(encoding="utf-8"))
    man["header"]["description"] = "You decide what goes in. Little fir, mystery present, Santa villager and Santa hat."
    if not any(m["type"] == "script" for m in man["modules"]):
        man["modules"].append({"type": "script", "language": "javascript", "uuid": str(uuid.uuid4()), "entry": "scripts/main.js", "version": man["header"]["version"]})
        man["dependencies"].append({"module_name": "@minecraft/server", "version": "2.0.0"})
        put(path, man)
    javagen.write(van, SRC, HERE / "java", CUBES, PRESENT, GIFTS, FUSE_TICKS, POWER)
    print(f"{len(CUBES)} + {len(PRESENT)} cubes, gift {100 - BOOM}% / boom {BOOM}% -> {SRC}")


if __name__ == "__main__":
    main()
