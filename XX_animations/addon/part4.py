"""Part 4 (from the comments): the gift stack, a decoration block of three small presents (Bedrock only so far).

    python3 addon/part4.py        (after gen.py; recolours the present textures already in src/)
"""
import colorsys
import json
import pathlib

from PIL import Image

from gen import NS, SRC, geometry, put

COLOURS = {"green": .33, "blue": .61}           # hue of the two extra wrappings, red stays as it is
STACK = []                                      # (name, texture key, origin, size)
for i, (w, y, h, c) in enumerate([(12, 0, 6, "red"), (9, 6, 5, "green"), (6, 11, 4, "blue")]):
    r = w / 2
    STACK += [(f"box{i}", f"paper_{c}", (-r, y, -r), (w, h, w)),
              (f"ribbon_a{i}", "ribbon", (-1, y, -r - .1), (2, h + .1, w + .2)),
              (f"ribbon_b{i}", "ribbon", (-r - .1, y, -1), (w + .2, h + .15, 2))]
STACK += [("loop_l", "ribbon", (-2.5, 15, -.75), (2, 1, 1.5)), ("loop_r", "ribbon", (.5, 15, -.75), (2, 1, 1.5))]


def recolour(img, hue):
    out = img.convert("RGBA")
    for x in range(out.width):
        for y in range(out.height):
            r, g, b, a = out.getpixel((x, y))
            h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            if s > .35 and l < .7:              # only the coloured paper, the white flakes stay
                r, g, b = (round(v * 255) for v in colorsys.hls_to_rgb(hue, l, s * .85))
                out.putpixel((x, y), (r, g, b, a))
    return out


def main():
    tex = SRC / "RP" / "textures" / "blocks"
    paper = Image.open(tex / f"{NS}_present_paper.png")
    paper.save(tex / f"{NS}_stack_paper_red.png")
    for name, hue in COLOURS.items():
        recolour(paper, hue).save(tex / f"{NS}_stack_paper_{name}.png")
    path = SRC / "RP" / "textures" / "terrain_texture.json"
    atlas = json.loads(path.read_text(encoding="utf-8"))
    for c in ("red", *COLOURS):
        atlas["texture_data"][f"{NS}_stack_paper_{c}"] = {"textures": f"textures/blocks/{NS}_stack_paper_{c}"}
    put(path, atlas)
    inst = {f"paper_{c}": {"texture": f"{NS}_stack_paper_{c}", "render_method": "opaque"} for c in ("red", *COLOURS)}
    inst["ribbon"] = {"texture": f"{NS}_present_ribbon", "render_method": "opaque"}
    put(SRC / "BP" / "blocks" / "gift_stack.json", {"format_version": "1.21.90", "minecraft:block": {
        "description": {"identifier": f"{NS}:gift_stack", "menu_category": {"category": "items"}},
        "components": {
            "minecraft:geometry": f"geometry.{NS}_gift_stack",
            "minecraft:material_instances": {"*": inst["paper_red"], **inst},
            "minecraft:collision_box": {"origin": [-6, 0, -6], "size": [12, 15, 12]},
            "minecraft:selection_box": {"origin": [-6, 0, -6], "size": [12, 16, 12]},
            "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.6},
            "minecraft:light_dampening": 0}}})
    put(SRC / "BP" / "recipes" / "gift_stack.json", {"format_version": "1.20.10", "minecraft:recipe_shapeless": {
        "description": {"identifier": f"{NS}:gift_stack"}, "tags": ["crafting_table"],
        "ingredients": [{"item": i} for i in ("minecraft:paper", "minecraft:red_dye", "minecraft:green_dye", "minecraft:lapis_lazuli")],
        "unlock": [{"item": "minecraft:paper"}],
        "result": {"item": f"{NS}:gift_stack", "count": 1}}})
    put(SRC / "RP" / "models" / "blocks" / "gift_stack.geo.json", geometry(STACK, "gift_stack", 1.5))
    path = SRC / "RP" / "blocks.json"
    blocks = json.loads(path.read_text(encoding="utf-8"))
    blocks[f"{NS}:gift_stack"] = {"sound": "cloth"}
    put(path, blocks)
    for code, label in (("en_US", "Gift Stack"), ("de_DE", "Geschenkstapel")):
        path = SRC / "RP" / "texts" / f"{code}.lang"
        lines = [l for l in path.read_text(encoding="utf-8").splitlines() if "gift_stack" not in l]
        put(path, "\n".join(lines + [f"tile.{NS}:gift_stack.name={label}"]) + "\n")
    print(f"gift stack: {len(STACK)} cubes")


if __name__ == "__main__":
    main()
