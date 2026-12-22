"""Bedrock names -> names of the Java edition, so that Java shader packs recognise blocks, mobs and items."""
import re

BLOCKS = {
    "web": "cobweb", "waterlily": "lily_pad", "reeds": "sugar_cane", "deadbush": "dead_bush", "yellow_flower": "dandelion", "red_flower": "poppy", "tallgrass": "short_grass", "snow": "snow_block", "snow_layer": "snow", "grass": "grass_block", "grass_path": "dirt_path",
    "dirt_with_roots": "rooted_dirt", "brick_block": "bricks", "nether_brick": "nether_bricks", "red_nether_brick": "red_nether_bricks", "end_bricks": "end_stone_bricks", "end_brick_stairs": "end_stone_brick_stairs", "prismarine_bricks_stairs": "prismarine_brick_stairs", "normal_stone_stairs": "stone_stairs", "stone_stairs": "cobblestone_stairs",
    "normal_stone_slab": "stone_slab", "seaLantern": "sea_lantern", "lit_pumpkin": "jack_o_lantern", "melon_block": "melon", "magma": "magma_block", "slime": "slime_block", "noteblock": "note_block", "mob_spawner": "spawner", "portal": "nether_portal", "quartz_ore": "nether_quartz_ore", "hardened_clay": "terracotta", "golden_rail": "powered_rail",
    "frog_spawn": "frogspawn", "small_dripleaf_block": "small_dripleaf", "stonecutter_block": "stonecutter", "trip_wire": "tripwire", "tripWire": "tripwire", "chain": "iron_chain", "beetroot": "beetroots", "wooden_door": "oak_door", "trapdoor": "oak_trapdoor", "fence_gate": "oak_fence_gate", "wooden_button": "oak_button", "wooden_pressure_plate": "oak_pressure_plate",
    "standing_sign": "oak_sign", "wall_sign": "oak_wall_sign", "darkoak_standing_sign": "dark_oak_sign", "darkoak_wall_sign": "dark_oak_wall_sign", "standing_banner": "white_banner", "wall_banner": "white_wall_banner", "undyed_shulker_box": "shulker_box", "silver_glazed_terracotta": "light_gray_glazed_terracotta", "azalea_leaves_flowered": "flowering_azalea_leaves",
    "waxed_copper": "waxed_copper_block", "flowing_water": "water", "flowing_lava": "lava", "bubble_column": "water", "deepslate_redstone_ore": "deepslate_redstone_ore", "frame": "item_frame", "glow_frame": "glow_item_frame", "sapling": "oak_sapling", "bed": "white_bed", "glowingobsidian": "crying_obsidian", "daylight_detector_inverted": "daylight_detector",
    "piston_arm_collision": "piston_head", "sticky_piston_arm_collision": "piston_head", "unlit_redstone_torch": "redstone_torch", "unpowered_repeater": "repeater", "powered_repeater": "repeater", "unpowered_comparator": "comparator", "powered_comparator": "comparator", "kelp": "kelp_plant", "concretePowder": "concrete_powder", "icicle": "pointed_dripstone",
}
MOBS = {"zombie_pigman": "zombified_piglin", "evocation_illager": "evoker", "villager_v2": "villager", "zombie_villager_v2": "zombie_villager", "ender_crystal": "end_crystal", "xp_orb": "experience_orb", "thrown_trident": "trident", "wither_skull_dangerous": "wither_skull", "snow_golem": "snow_golem", "fireworks_rocket": "firework_rocket", "eye_of_ender_signal": "eye_of_ender", "tripod_camera": "camera"}
ITEMS = {"fish": "cod", "clownfish": "tropical_fish", "netherbrick": "nether_brick", "reeds": "sugar_cane", "muttonraw": "mutton", "muttoncooked": "cooked_mutton", "turtle_shell_piece": "turtle_scute", "record_cat": "music_disc_cat"}
LIT = {"lit_furnace": "furnace", "lit_blast_furnace": "blast_furnace", "lit_smoker": "smoker", "lit_redstone_lamp": "redstone_lamp", "lit_redstone_ore": "redstone_ore", "lit_deepslate_redstone_ore": "deepslate_redstone_ore"}
BIG = {"tall_grass", "large_fern", "rose_bush", "lilac", "peony", "sunflower", "pitcher_plant", "small_dripleaf"}


def block(id_, states, wet=0, snowy=False):
    """(name, states) of a block in Java terms."""
    if not id_.startswith("minecraft:"):
        return id_, {}
    n, s = id_[10:], states or {}
    out = {"waterlogged": bool(wet), "snowy": snowy}
    if n in LIT:
        n, out["lit"] = LIT[n], True
    elif re.search(r"furnace$|^smoker$|redstone_lamp$|redstone_ore$", n):
        out["lit"] = False
    if n == "double_plant":
        n = {"sunflower": "sunflower", "syringa": "lilac", "grass": "tall_grass", "fern": "large_fern", "rose": "rose_bush", "paeonia": "peony"}.get(s.get("double_plant_type"), "tall_grass")
    if n.startswith("cave_vines"):
        out["berries"] = "berries" in n
        n = "cave_vines" if "head" in n else "cave_vines_plant"
    if "torch" in n and s.get("torch_facing_direction", "top") not in ("top", "unknown"):
        n = {"torch": "wall_torch", "soul_torch": "soul_wall_torch", "redstone_torch": "redstone_wall_torch", "unlit_redstone_torch": "redstone_wall_torch", "copper_torch": "copper_wall_torch"}.get(n, n)
    if n in ("redstone_torch", "unlit_redstone_torch"):
        out["lit"] = n == "redstone_torch"
    if m := re.match(r"(un)?powered_(repeater|comparator)$", n):
        out["powered"] = not m[1]
    n = BLOCKS.get(n, n)
    n = re.sub(r"_standing_sign$", "_sign", n)
    if n.endswith("_double_slab") or "double_cut_copper" in n:
        n = n.replace("double_slab", "slab").replace("double_cut", "cut")
        out["type"] = "double"
    elif n.endswith("_slab"):
        out["type"] = "top" if s.get("minecraft:vertical_half") == "top" or s.get("top_slot_bit") else "bottom"
    if "upper_block_bit" in s:
        out["half"] = "upper" if s["upper_block_bit"] else "lower"
    if "campfire" in n:
        out["lit"] = not s.get("extinguished")
    for a, b in (("lit", "lit"), ("redstone_signal", "power"), ("moisturized_amount", "moisture"), ("height", "layers"), ("respawn_anchor_charge", "charges"), ("end_portal_eye_bit", "eye"), ("age", "age"), ("age_bit", "age"), ("vault_state", "vault_state"), ("ominous", "ominous"), ("minecraft:creaking_heart_state", "creaking_heart_state"), ("creaking_heart_state", "creaking_heart_state"), ("output_subtract_bit", "mode"), ("powered_bit", "powered"), ("output_lit_bit", "powered")):
        if a in s:
            v = s[a]
            out[b] = v + 1 if a == "height" else ("subtract" if v else "compare") if b == "mode" else bool(v) if b in ("eye", "lit", "powered", "ominous") else v
    if "trial_spawner_state" in s:
        out["trial_spawner_state"] = ["inactive", "waiting_for_players", "active", "waiting_for_reward_ejection", "ejecting_reward", "cooldown"][int(s["trial_spawner_state"]) % 6]
    if "sculk_sensor_phase" in s:
        out["sculk_sensor_phase"] = ["inactive", "active", "cooldown"][int(s["sculk_sensor_phase"]) % 3]
    if n in ("piston", "sticky_piston"):
        out["extended"] = bool(s.get("extended"))
    if n == "frosted_ice" or n == "snow" and "layers" not in out:
        out.setdefault("layers", 1)
    return "minecraft:" + n, out


def find(ids, id_, states=None):
    """Number a shader pack gives a name; the first entry whose states all fit wins. -1 = unknown to the pack."""
    for want, number in ids.get(id_, ()):
        if all(str((states or {}).get(k, "false" if v in ("true", "false") else "")).lower() == v for k, v in want.items()):
            return number
    return -1


def mob(id_):
    n = id_.replace("minecraft:", "")
    return "minecraft:" + MOBS.get(n, n) if id_.startswith("minecraft:") else id_


def item(id_):
    n = id_.replace("minecraft:", "")
    return "minecraft:" + ITEMS.get(n, BLOCKS.get(n, n)) if id_.startswith("minecraft:") else id_
