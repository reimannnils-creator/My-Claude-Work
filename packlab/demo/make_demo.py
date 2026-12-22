"""Builds the demo add-on "Nebelwerk": original block, lamp, creature, item, structure, PBR data. Used by the tests."""
import json, random, struct, sys, uuid
from pathlib import Path
from PIL import Image

out = Path(sys.argv[1]); BP, RP = out / "Nebelwerk BP", out / "Nebelwerk RP"
rnd = random.Random(7); NS = uuid.UUID("6b1f1a52-6d0c-4f6e-9a55-0d6a3f1c2e10"); uid = lambda n: str(uuid.uuid5(NS, n))

def J(p, d): p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(d, indent=2, ensure_ascii=False), "utf-8")
def tex(name, w, h, f):
    im = Image.new("RGBA", (w, h)); [im.putpixel((x, y), tuple(f(x, y))) for y in range(h) for x in range(w)]
    p = RP / "textures" / f"{name}.png"; p.parent.mkdir(parents=True, exist_ok=True); im.save(p); return im
def jit(c, a=8): d = rnd.randint(-a, a); return [max(0, min(255, v + d)) for v in c[:3]] + [255]

HEAD = {"format_version": 2}; V = [0, 1, 0]
J(BP / "manifest.json", {**HEAD, "header": {"name": "Nebelwerk 0.1.0 preview", "description": "PackLab-Demo", "uuid": uid("bph"), "version": V, "min_engine_version": [1, 26, 60]},
  "modules": [{"type": "data", "uuid": uid("bpd"), "version": V}, {"type": "script", "language": "javascript", "entry": "scripts/main.js", "uuid": uid("bps"), "version": V}],
  "dependencies": [{"uuid": uid("rph"), "version": V}, {"module_name": "@minecraft/server", "version": "2.0.0"}]})
J(RP / "manifest.json", {**HEAD, "header": {"name": "Nebelwerk 0.1.0 preview", "description": "PackLab-Demo", "uuid": uid("rph"), "version": V, "min_engine_version": [1, 26, 60]},
  "modules": [{"type": "resources", "uuid": uid("rpr"), "version": V}], "dependencies": [{"uuid": uid("bph"), "version": V}], "capabilities": ["pbr"]})
(BP / "scripts").mkdir(parents=True, exist_ok=True)
(BP / "scripts/main.js").write_text('import { world, system } from "@minecraft/server";\n\nworld.afterEvents.worldLoad.subscribe(() => {\n  console.warn("Nebelwerk geladen");\n});\n')

# textures: brass-rimmed slate tile, lamp, creature, item
def tile(x, y):
    if x in (0, 15) or y in (0, 15): return jit([176, 132, 62], 14)
    if (x in (1, 14) or y in (1, 14)): return jit([44, 52, 66], 5)
    return jit([70, 96, 112] if (x // 4 + y // 4) % 2 else [58, 80, 98], 6)
tex("blocks/nebelplatte", 16, 16, tile)
tex("blocks/nebelplatte_mers", 16, 16, lambda x, y: [235, 0, 70, 0] if x in (0, 15) or y in (0, 15) else [0, 0, 190, 0])
tex("blocks/nebelplatte_n", 16, 16, lambda x, y: [128 + (40 if x % 4 == 0 else -40 if x % 4 == 3 else 0), 128 + (40 if y % 4 == 0 else -40 if y % 4 == 3 else 0), 235, 255] if 1 < x < 14 and 1 < y < 14 else [128, 128, 255, 255])
glow = lambda x, y: (x - 7.5) ** 2 + (y - 7.5) ** 2
tex("blocks/dunstlampe", 32, 32, lambda x, y: ([120, 235, 214, 255] if glow(x, y) < 9 else jit([74, 190, 180], 10)) if x < 16 and y < 16 else jit([150, 108, 50], 12))
tex("blocks/dunstlampe_mers", 32, 32, lambda x, y: [0, 255, 120, 0] if x < 16 and y < 16 else [220, 0, 90, 0])
def flip(x, y): f, yy = y // 16, y % 16; return [40, 120 + 18 * f, 150, 255] if (yy + f * 4) % 16 < 5 else [24, 58, 88, 255]
tex("blocks/stroemung", 16, 64, flip)
def skin(x, y):
    if y < 24: return ([240, 244, 210, 255] if (x, y) in ((44, 7), (47, 7), (44, 8), (47, 8)) else jit([96, 78, 148] if y < 10 or x % 7 else [124, 102, 178], 7))
    return jit([208, 150, 74], 10)
tex("entity/schlurf", 64, 64, skin)
tex("items/nebelkern", 16, 16, lambda x, y: ([190, 250, 236, 255] if glow(x, y) < 6 else [74, 180, 176, 255] if glow(x, y) < 26 else [34, 74, 92, 255] if glow(x, y) < 42 else [0, 0, 0, 0]))
for n in ("nebelplatte", "dunstlampe"):
    J(RP / f"textures/blocks/{n}.texture_set.json", {"format_version": "1.21.30", "minecraft:texture_set": {"color": n, "metalness_emissive_roughness_subsurface": f"{n}_mers", **({"normal": "nebelplatte_n"} if n == "nebelplatte" else {})}})
J(RP / "textures/terrain_texture.json", {"resource_pack_name": "nebelwerk", "texture_name": "atlas.terrain", "texture_data": {f"nw_{n}": {"textures": f"textures/blocks/{n}"} for n in ("nebelplatte", "dunstlampe", "stroemung")}})
J(RP / "textures/item_texture.json", {"resource_pack_name": "nebelwerk", "texture_name": "atlas.items", "texture_data": {"nw_nebelkern": {"textures": "textures/items/nebelkern"}}})
J(RP / "textures/flipbook_textures.json", [{"flipbook_texture": "textures/blocks/stroemung", "atlas_tile": "nw_stroemung", "ticks_per_frame": 4}])

# blocks
def block(i, comps, extra=None): J(BP / f"blocks/{i}.json", {"format_version": "1.21.80", "minecraft:block": {"description": {"identifier": f"nebelwerk:{i}", "menu_category": {"category": "construction"}, **(extra or {}).get("description", {})}, "components": comps, **{k: v for k, v in (extra or {}).items() if k != "description"}}})
FULL = {"minecraft:geometry": "minecraft:geometry.full_block"}
block("nebelplatte", {**FULL, "minecraft:material_instances": {"*": {"texture": "nw_nebelplatte", "render_method": "opaque"}}, "minecraft:destructible_by_mining": {"seconds_to_destroy": 1.2}})
block("stroemung", {**FULL, "minecraft:material_instances": {"*": {"texture": "nw_stroemung", "render_method": "opaque"}}})
block("dunstlampe", {"minecraft:geometry": "geometry.nw_dunstlampe", "minecraft:material_instances": {"*": {"texture": "nw_dunstlampe", "render_method": "alpha_test"}}, "minecraft:light_emission": 13, "minecraft:collision_box": {"origin": [-5, 0, -5], "size": [10, 14, 10]}, "minecraft:selection_box": {"origin": [-5, 0, -5], "size": [10, 14, 10]}},
  {"description": {"traits": {"minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"], "y_rotation_offset": 180}}}, "permutations": [{"condition": f"q.block_state('minecraft:cardinal_direction') == '{d}'", "components": {"minecraft:transformation": {"rotation": [0, r, 0]}}} for d, r in (("west", 90), ("south", 180), ("east", -90))]})
J(RP / "models/blocks/dunstlampe.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{"description": {"identifier": "geometry.nw_dunstlampe", "texture_width": 32, "texture_height": 32}, "bones": [
  {"name": "fuss", "cubes": [{"origin": [-5, 0, -5], "size": [10, 2, 10], "uv": {f: {"uv": [16, 0], "uv_size": [10, 2 if f not in ("up", "down") else 10]} for f in ("north", "south", "east", "west", "up", "down")}}]},
  {"name": "glas", "cubes": [{"origin": [-4, 2, -4], "size": [8, 9, 8], "uv": {f: {"uv": [0, 0], "uv_size": [16, 16]} for f in ("north", "south", "east", "west", "up", "down")}}]},
  {"name": "haube", "pivot": [0, 11, 0], "cubes": [{"origin": [-5, 11, -5], "size": [10, 1, 10], "uv": {f: {"uv": [16, 16], "uv_size": [10, 1 if f not in ("up", "down") else 10]} for f in ("north", "south", "east", "west", "up", "down")}}, {"origin": [-1.5, 12, -4], "size": [3, 2, 6], "pivot": [0, 12, 0], "rotation": [20, 0, 0], "uv": {f: {"uv": [0, 16], "uv_size": [3, 2]} for f in ("north", "south", "east", "west", "up", "down")}}]}]}]})

# creature "Schlurf": three hopping body segments and a tail
J(BP / "entities/schlurf.json", {"format_version": "1.21.80", "minecraft:entity": {"description": {"identifier": "nebelwerk:schlurf", "is_spawnable": True, "is_summonable": True, "properties": {"nebelwerk:laune": {"type": "int", "range": [0, 3], "default": 0, "client_sync": True}}}, "components": {"minecraft:health": {"value": 12, "max": 12}, "minecraft:collision_box": {"width": 0.8, "height": 0.9}, "minecraft:physics": {}, "minecraft:movement": {"value": 0.2}, "minecraft:movement.basic": {}, "minecraft:navigation.walk": {}, "minecraft:behavior.random_stroll": {"priority": 5, "speed_multiplier": 1}, "minecraft:type_family": {"family": ["schlurf", "mob"]}}}})
bone = lambda n, par, piv, cubes, **k: {"name": n, **({"parent": par} if par else {}), "pivot": piv, "cubes": cubes, **k}
J(RP / "models/entity/schlurf.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{"description": {"identifier": "geometry.nw_schlurf", "texture_width": 64, "texture_height": 64, "visible_bounds_width": 2, "visible_bounds_height": 2, "visible_bounds_offset": [0, 0.5, 0]}, "bones": [
  bone("root", None, [0, 0, 0], []), bone("rumpf", "root", [0, 2, 0], [{"origin": [-5, 2, -3], "size": [10, 7, 9], "uv": [0, 0]}]), bone("kopf", "rumpf", [0, 6, -3], [{"origin": [-3, 5, -8], "size": [6, 6, 5], "uv": [38, 0]}]),
  bone("fuehler_r", "kopf", [-2, 11, -6], [{"origin": [-2.5, 11, -6.5], "size": [1, 5, 1], "uv": [0, 24]}], rotation=[-15, 0, 12]), bone("fuehler_l", "kopf", [2, 11, -6], [{"origin": [1.5, 11, -6.5], "size": [1, 5, 1], "uv": [0, 24]}], rotation=[-15, 0, -12]),
  bone("schwanz", "rumpf", [0, 4, 6], [{"origin": [-2, 2.5, 6], "size": [4, 3, 7], "uv": [0, 34]}]), bone("bein_r", "root", [-3, 2, 0], [{"origin": [-4, 0, -1], "size": [2, 2, 3], "uv": [24, 26]}]), bone("bein_l", "root", [3, 2, 0], [{"origin": [2, 0, -1], "size": [2, 2, 3], "uv": [24, 26]}])]}]})
J(RP / "animations/schlurf.animation.json", {"format_version": "1.8.0", "animations": {
  "animation.nw_schlurf.ruhe": {"loop": True, "animation_length": 2, "bones": {"rumpf": {"scale": {"0.0": [1, 1, 1], "1.0": {"post": [1.04, 0.95, 1.04], "lerp_mode": "catmullrom"}, "2.0": [1, 1, 1]}}, "fuehler_r": {"rotation": ["math.sin(query.anim_time * 180) * 8", 0, 0]}, "fuehler_l": {"rotation": ["math.cos(query.anim_time * 180) * 8", 0, 0]}}},
  "animation.nw_schlurf.gehen": {"loop": True, "bones": {"rumpf": {"position": [0, "math.abs(math.sin(query.anim_time * 360)) * 2.5", 0], "rotation": ["math.sin(query.anim_time * 720) * 5", 0, 0]}, "schwanz": {"rotation": [0, "math.sin(query.anim_time * 360) * 24", 0]}, "bein_r": {"rotation": ["math.sin(query.anim_time * 360) * 45", 0, 0]}, "bein_l": {"rotation": ["-math.sin(query.anim_time * 360) * 45", 0, 0]}}}}})
J(RP / "animation_controllers/schlurf.ac.json", {"format_version": "1.10.0", "animation_controllers": {"controller.animation.nw_schlurf.bewegung": {"initial_state": "ruhe", "states": {"ruhe": {"animations": ["ruhe"], "transitions": [{"gehen": "query.modified_move_speed > 0.1"}], "blend_transition": 0.2}, "gehen": {"animations": ["gehen"], "transitions": [{"ruhe": "query.modified_move_speed < 0.1"}], "blend_transition": 0.2}}}}})
J(RP / "render_controllers/schlurf.rc.json", {"format_version": "1.10.0", "render_controllers": {"controller.render.nw_schlurf": {"geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}}})
J(RP / "entity/schlurf.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {"identifier": "nebelwerk:schlurf", "materials": {"default": "entity_alphatest"}, "textures": {"default": "textures/entity/schlurf"}, "geometry": {"default": "geometry.nw_schlurf"}, "animations": {"ruhe": "animation.nw_schlurf.ruhe", "gehen": "animation.nw_schlurf.gehen", "bewegung": "controller.animation.nw_schlurf.bewegung"}, "scripts": {"animate": ["bewegung"]}, "render_controllers": ["controller.render.nw_schlurf"], "spawn_egg": {"base_color": "#604E94", "overlay_color": "#D0964A"}}}})
J(BP / "items/nebelkern.json", {"format_version": "1.21.80", "minecraft:item": {"description": {"identifier": "nebelwerk:nebelkern", "menu_category": {"category": "items"}}, "components": {"minecraft:icon": "nw_nebelkern", "minecraft:max_stack_size": 16, "minecraft:display_name": {"value": "item.nebelwerk:nebelkern.name"}}}})

# own look for Vibrant Visuals
J(RP / "lighting/global.json", {"format_version": "1.21.80", "minecraft:lighting_settings": {"description": {"identifier": "nebelwerk:licht"}, "directional_lights": {"orbital": {"sun": {"illuminance": {"0.0": 90.0, "0.24": 40.0, "0.29": 0.0, "0.71": 0.0, "0.76": 40.0, "1.0": 90.0}, "color": {"0.0": [255, 236, 214], "0.25": [255, 150, 90], "0.75": [255, 160, 110], "1.0": [255, 236, 214]}}, "moon": {"illuminance": 0.4, "color": [150, 178, 255]}, "orbital_offset_degrees": 25.0}}, "emissive": {"desaturation": 0.1}, "ambient": {"color": "#CFE6FF", "illuminance": 0.05}, "sky": {"intensity": 1.0}}})
J(RP / "color_grading/color_grading.json", {"format_version": "1.21.90", "minecraft:color_grading_settings": {"description": {"identifier": "nebelwerk:farben"}, "color_grading": {"midtones": {"contrast": [1.1, 1.1, 1.1], "gain": [1.0, 1.0, 1.0], "gamma": [2.2, 2.2, 2.2], "offset": [0.0, 0.0, 0.0], "saturation": [1.1, 1.1, 1.1]}}, "tone_mapping": {"operator": "aces"}}})
for p, k in ((BP, "bp"), (RP, "rp")):
    im = Image.new("RGBA", (128, 128)); src = Image.open(RP / "textures/items/nebelkern.png").resize((128, 128), Image.NEAREST); im.paste((22, 30, 44, 255), (0, 0, 128, 128)); im.alpha_composite(src); im.save(p / "pack_icon.png")
    (p / "texts").mkdir(exist_ok=True); J(p / "texts/languages.json", ["en_US", "de_DE"])
    L = "pack.name=Nebelwerk 0.1.0 preview\ntile.nebelwerk:nebelplatte.name=Nebelplatte\ntile.nebelwerk:stroemung.name=Strömung\ntile.nebelwerk:dunstlampe.name=Dunstlampe\nentity.nebelwerk:schlurf.name=Schlurf\nitem.spawn_egg.entity.nebelwerk:schlurf.name=Schlurf spawnen\nitem.nebelwerk:nebelkern.name=Nebelkern\n"
    for l in ("en_US", "de_DE"): (p / f"texts/{l}.lang").write_text(L, "utf-8")

# structure "nebelwerk:pavillon" (little-endian NBT)
def tag(t, n, b): e = n.encode(); return struct.pack("<BH", t, len(e)) + e + b
S = lambda s: struct.pack("<H", len(s.encode())) + s.encode()
comp = lambda n, items: tag(10, n, b"".join(items) + b"\0"); ilist = lambda n, v: tag(9, n, struct.pack("<Bi", 3, len(v)) + struct.pack(f"<{len(v)}i", *v))
W, H, D = 7, 6, 7; pal = [("nebelwerk:nebelplatte", {}), ("nebelwerk:dunstlampe", {"minecraft:cardinal_direction": "south"}), ("nebelwerk:stroemung", {}), ("minecraft:air", {})]
def at(x, y, z):
    edge = x in (0, 6) and z in (0, 6)
    if y == 0: return 2 if 2 <= x <= 4 and 2 <= z <= 4 else 0
    if y < 4: return 0 if edge else 1 if y == 1 and (x, z) in ((3, 0), (0, 3), (6, 3)) else 3
    if y == 4: return 0 if x in (0, 6) or z in (0, 6) else 3
    return 0 if 1 <= x <= 5 and 1 <= z <= 5 else 3
idx = [at(x, y, z) for x in range(W) for y in range(H) for z in range(D)]
plist = b"".join(b"".join([tag(8, "name", S(n)), comp("states", [tag(8, k, S(v)) for k, v in st.items()]), tag(3, "version", struct.pack("<i", 18168865))]) + b"\0" for n, st in pal)
layers = struct.pack("<Bi", 9, 2) + struct.pack("<Bi", 3, len(idx)) + struct.pack(f"<{len(idx)}i", *idx) + struct.pack("<Bi", 3, len(idx)) + struct.pack(f"<{len(idx)}i", *([-1] * len(idx)))
nbt = comp("", [tag(3, "format_version", struct.pack("<i", 1)), ilist("size", [W, H, D]), comp("structure", [tag(9, "block_indices", layers), tag(9, "entities", struct.pack("<Bi", 0, 0)), comp("palette", [comp("default", [tag(9, "block_palette", struct.pack("<Bi", 10, len(pal)) + plist), comp("block_position_data", [])])])]), ilist("structure_world_origin", [0, 0, 0])])
p = BP / "structures/nebelwerk/pavillon.mcstructure"; p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(nbt)
