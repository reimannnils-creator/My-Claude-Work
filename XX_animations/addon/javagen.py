"""Java (Fabric) side of gen.py: assets, data and two generated source files from the same numbers as Bedrock."""
import json
import shutil

from PIL import Image

import part3

NS = "xx"
DE = {"snowy_fir": "Verschneite Mini-Tanne", "mystery_present": "Überraschungsgeschenk"}
EN = {"snowy_fir": "Snowy Little Fir", "mystery_present": "Mystery Present"}


def put(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, str):
        path.write_text(data, encoding="utf-8")
    else:
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def num(v):
    v = round(float(v), 3)
    return int(v) if v == int(v) else v


def element(origin, size, texture, offset=(8, 0, 8)):
    """A Bedrock cube (block centre = 0/0/0) as a Java model element."""
    (x, y, z), (w, h, d) = origin, size
    start = (x + offset[0], y + offset[1], z + offset[2])
    dims = {"north": (w, h), "south": (w, h), "east": (d, h), "west": (d, h), "up": (w, d), "down": (w, d)}
    return {"from": [num(v) for v in start], "to": [num(v + s) for v, s in zip(start, size)],
            "faces": {f: {"uv": [0, 0, num(min(16, a)), num(min(16, b))], "texture": f"#{texture}"} for f, (a, b) in dims.items()}}


def block_model(cubes, textures, particle, gui_scale, gui_shift):
    return {"parent": "minecraft:block/block", "ambientocclusion": False,
            "textures": {**textures, "particle": textures[particle]},
            "elements": [element(o, s, key) for _, key, o, s in cubes],
            "display": {"gui": {"rotation": [30, 225, 0], "translation": [0, gui_shift, 0], "scale": [gui_scale] * 3}}}


def worn_hat():
    """The hat as an item model for the head slot. Vanilla draws it at 0.625 around the head centre (4 px above the neck)."""
    elements = []
    for _, colour, (x, y, z), (w, h, d), inflate in part3.HAT:
        lo = (x - inflate, y - inflate, z - inflate)
        size = (w + 2 * inflate, h + 2 * inflate, d + 2 * inflate)
        start = (8 + lo[0] / .625, 8 + (lo[1] - 28) / .625, 8 + lo[2] / .625)
        elements.append(element(start, tuple(s / .625 for s in size), colour, offset=(0, 0, 0)))
    return {"textures": {"red": f"{NS}:item/santa_red", "fur": f"{NS}:item/santa_fur", "particle": f"{NS}:item/santa_red"}, "elements": elements}


def swatch(colour):
    img = Image.new("RGBA", (16, 16))
    for x in range(16):
        for y in range(16):
            img.putpixel((x, y), (*part3.shade(colour, x, y), 255))
    return img


def recipe(name, ingredients, result):
    data = {"type": "minecraft:crafting_shapeless", "category": "misc", "ingredients": ingredients, "result": {"count": 1, "id": result}}
    unlock = {"parent": "minecraft:recipes/root",
              "criteria": {"has_it": {"trigger": "minecraft:inventory_changed", "conditions": {"items": [{"items": ingredients[0]}]}},
                           "has_the_recipe": {"trigger": "minecraft:recipe_unlocked", "conditions": {"recipes": f"{NS}:{name}"}}},
              "requirements": [["has_the_recipe", "has_it"]], "rewards": {"recipes": [f"{NS}:{name}"]}}
    return data, unlock


def write(van, bedrock_src, java, cubes, present, gifts, fuse_ticks, power):
    res = java / "src" / "main" / "resources"
    assets, data = res / "assets" / NS, res / "data" / NS
    for folder in (assets, data):
        if folder.exists():
            shutil.rmtree(folder)
    tex = assets / "textures"
    for sub in ("block", "item", "entity"):
        (tex / sub).mkdir(parents=True, exist_ok=True)

    # textures: the block textures are the Bedrock ones
    for png in (bedrock_src / "RP" / "textures" / "blocks").glob("*.png"):
        shutil.copy(png, tex / "block" / png.name)
    part3.santa_texture(van, 20).save(tex / "entity" / "santa_villager.png")
    part3.hat_icon().save(tex / "item" / "santa_hat.png")
    part3.egg_icon(van).save(tex / "item" / "santa_villager_spawn_egg.png")
    swatch("red").save(tex / "item" / "santa_red.png")
    swatch("fur").save(tex / "item" / "santa_fur.png")
    shutil.copy(java.parent / "icon.png", assets / "icon.png")

    # blocks
    block = lambda key: f"{NS}:block/{NS}_{key}"
    models = {
        "snowy_fir": block_model(cubes, {"needles": block("fir_needles"), "log": block("fir_log"), "snow": block("fir_snow")}, "needles", 0.5, -2),
        "mystery_present": block_model(present, {"paper": block("present_paper"), "lid": block("present_lid"), "ribbon": block("present_ribbon")}, "paper", 0.625, -1),
    }
    for name, model in models.items():
        put(assets / "models" / "block" / f"{name}.json", model)
        put(assets / "blockstates" / f"{name}.json", {"variants": {"": {"model": f"{NS}:block/{name}"}}})
        put(assets / "items" / f"{name}.json", {"model": {"type": "minecraft:model", "model": f"{NS}:block/{name}"}})
        put(data / "loot_table" / "blocks" / f"{name}.json", {"type": "minecraft:block", "pools": [{
            "rolls": 1, "condition": {"type": "minecraft:survives_explosion"}, "entries": [{"type": "minecraft:item", "name": f"{NS}:{name}"}]}],
            "random_sequence": f"{NS}:blocks/{name}"})

    # items
    for name in ("santa_hat", "santa_villager_spawn_egg"):
        put(assets / "models" / "item" / f"{name}.json", {"parent": "minecraft:item/generated", "textures": {"layer0": f"{NS}:item/{name}"}})
    put(assets / "models" / "item" / "santa_hat_worn.json", worn_hat())
    put(assets / "items" / "santa_villager_spawn_egg.json", {"model": {"type": "minecraft:model", "model": f"{NS}:item/santa_villager_spawn_egg"}})
    put(assets / "items" / "santa_hat.json", {"model": {
        "type": "minecraft:select", "property": "minecraft:display_context",
        "cases": [{"when": "head", "model": {"type": "minecraft:model", "model": f"{NS}:item/santa_hat_worn"}}],
        "fallback": {"type": "minecraft:model", "model": f"{NS}:item/santa_hat"}}})

    # recipes
    wool, snow = "minecraft:red_wool", "minecraft:snowball"
    recipes = {
        "snowy_fir": (["minecraft:spruce_sapling", snow], f"{NS}:snowy_fir"),
        "mystery_present": (["minecraft:paper", "minecraft:red_dye", "minecraft:tnt"], f"{NS}:mystery_present"),
        "santa_hat": ([wool, wool, wool, snow], f"{NS}:santa_hat"),
        "santa_villager_spawn_egg": (["minecraft:cookie", "minecraft:emerald", wool], f"{NS}:santa_villager_spawn_egg"),
    }
    for name, (ingredients, result) in recipes.items():
        made, unlock = recipe(name, ingredients, result)
        put(data / "recipe" / f"{name}.json", made)
        put(data / "advancement" / "recipes" / f"{name}.json", unlock)

    # names
    for code, names in (("en", EN), ("de", DE)):
        t = part3.LANG[code]
        put(assets / "lang" / f"{code}_{'us' if code == 'en' else 'de'}.json", {
            f"block.{NS}.snowy_fir": names["snowy_fir"], f"block.{NS}.mystery_present": names["mystery_present"],
            f"item.{NS}.santa_hat": t["santa_hat"], f"item.{NS}.santa_villager_spawn_egg": t["egg"], f"entity.{NS}.santa_villager": t["santa"],
            f"{NS}.santa.good": t["good"], f"{NS}.santa.naughty": t["naughty"], f"{NS}.santa.wait": t["wait"]})

    sources(java, gifts, fuse_ticks, power)


def sources(java, gifts, fuse_ticks, power):
    table = ",\n".join(f"\t\tnew Gift(Items.{i.split(':')[1].upper()}, {n}, {p})" for i, n, p in gifts)
    put(java / "src" / "main" / "java" / "de" / "xx" / "addon" / "Values.java", f"""package de.xx.addon;

import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;

/** Generated by addon/gen.py: do not edit. */
public final class Values {{
	public record Gift(Item item, int count, int percent) {{
	}}

	/** What is left of 100 percent is the bang. */
	public static final Gift[] GIFTS = {{
{table}
	}};
	public static final int FUSE_TICKS = {fuse_ticks};
	public static final float POWER = {power}F;

	private Values() {{
	}}
}}
""")
    lines = []
    for parts, uvs, dy in ((part3.HAT, part3.HAT_UV, part3.VILLAGER_DY), (part3.BEARD, part3.BEARD_UV, 0)):
        for name, _, (x, y, z), (w, h, d), inflate in parts:
            u, v = uvs[name]
            box = f"{num(-(x + w))}F, {num(24 - (y + dy + h))}F, {num(z)}F, {w}.0F, {h}.0F, {d}.0F"
            deform = f", new CubeDeformation({num(inflate)}F)" if inflate else ""
            lines.append(f'\t\thead.addOrReplaceChild("{name}", CubeListBuilder.create().texOffs({part3.EXTRA_U + u}, {v}).addBox({box}{deform}), PartPose.ZERO);')
    body = "\n".join(lines)
    put(java / "src" / "client" / "java" / "de" / "xx" / "addon" / "client" / "SantaShapes.java", f"""package de.xx.addon.client;

import net.minecraft.client.model.geom.PartPose;
import net.minecraft.client.model.geom.builders.CubeDeformation;
import net.minecraft.client.model.geom.builders.CubeListBuilder;
import net.minecraft.client.model.geom.builders.PartDefinition;

/** Generated by addon/gen.py: hat and beard of the Santa villager. */
final class SantaShapes {{
	static void add(PartDefinition head) {{
{body}
	}}

	private SantaShapes() {{
	}}
}}
""")
