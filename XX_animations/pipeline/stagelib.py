"""stagelib.py - authoring library for the "stage" videos: 2D coloured stickmen acting over a Minecraft block world
(block-place pop, crack-and-chip breaking, chests, spinning drops, particles, hotbar/hearts/timer/kill-feed HUD),
with vanilla Minecraft sounds + licensed music.  ONE story script renders as a long 16:9 video and as a 9:16 Short
(the Short replays the same script through a piecewise-linear time map, with a narrower portrait camera).

    from stagelib import Story
    s = Story(total=78, bg='sky')
    s.fill(0, 0, 8, 3, 'stone'); a = s.actor('red', 3, 3, '#e8332a', name='RED', hold='iron_sword')
    s.go('red', 1.0, 2.0, 9)                    # walk to x=9 in 2 s (footsteps are added automatically)
    s.place(3.0, 10, 2, 'wool_red')             # block-place pop + vanilla place sound
    s.write(ep_dir); s.build_audio(ep_dir, music=...)

The JS side is pipeline/stagekit.js (reads timeline.json["events"]).  Sounds: pipeline/download_sounds.py; music: download_music.sh.
"""
import json
import math
import pathlib
import random
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import audio_lib as A  # noqa: E402

ROOT = HERE.parent
SOUNDS = ROOT / "assets" / "minecraft" / "sounds"
MUSIC = ROOT / "assets" / "music"
TEXTURES = ROOT / "assets" / "minecraft" / "textures"

# ------------------------------------------------------------------ definitions shared with the JS kit
WOOLS = dict(red="#e8332a", blue="#2f6fe8", white="#f2f2f2", green="#3fae45", yellow="#f2cf2e", orange="#f08a1f", lime="#7fd62e",
             light_blue="#4fc3f0", purple="#9a49d6")


def _b(side, mat="stone", **kw):
    return dict(side=side, mat=mat, **kw)


BLOCKS = {
    "grass": _b("block_grass_block_side", "grass", overlay="block_grass_block_side_overlay", tint="#79c05a", top="block_grass_block_top", topTint="#79c05a", bottom="block_dirt"),
    "dirt": _b("block_dirt", "gravel"), "stone": _b("block_stone"), "cobble": _b("block_cobblestone"), "deepslate": _b("block_deepslate"),
    "planks": _b("block_oak_planks", "wood"), "log": _b("block_oak_log", "wood", top="block_oak_log_top"), "leaves": _b("block_oak_leaves", "grass", tint="#5da13d", cutout=True),
    "spruce": _b("block_spruce_planks", "wood"),
    "sand": _b("block_sand", "sand"), "sandstone": _b("block_sandstone", top="block_sandstone_top"), "gravel": _b("block_gravel", "gravel"),
    "glass": _b("block_glass", "glass", alpha=0.9, cutout=True), "obsidian": _b("block_obsidian"), "end_stone": _b("block_end_stone"),
    "iron_block": _b("block_iron_block"), "gold_block": _b("block_gold_block"), "diamond_block": _b("block_diamond_block"), "emerald_block": _b("block_emerald_block"),
    "tnt": _b("block_tnt_side", "grass", top="block_tnt_top", bottom="block_tnt_bottom"), "netherrack": _b("block_netherrack", "netherrack"), "soul_sand": _b("block_soul_sand", "sand"),
    "nether_bricks": _b("block_nether_bricks"), "blackstone": _b("block_blackstone"), "glowstone": _b("block_glowstone", "glass"), "magma": _b("block_magma"),
    "bedrock": _b("block_bedrock"), "ice": _b("block_ice", "glass"), "snow": _b("block_snow", "grass"), "bricks": _b("block_stone_bricks"),
    "coal_ore": _b("block_coal_ore"), "iron_ore": _b("block_iron_ore"), "gold_ore": _b("block_gold_ore"), "diamond_ore": _b("block_diamond_ore"),
    "ancient_debris": _b("block_ancient_debris_side"), "crafting": _b("block_crafting_table_front", "wood", top="block_crafting_table_top"), "furnace": _b("block_furnace_front", top="block_furnace_top"),
    "frame": _b("block_end_portal_frame_side", top="block_end_portal_frame_top"),
    "furnace_on": _b("block_furnace_front_on", top="block_furnace_top"), "stone_bricks": _b("block_stone_bricks"), "log_top": _b("block_oak_log_top", "wood"),
    "lava": _b("block_lava_still", "stone", anim=True, fps=6), "water": _b("block_water_still", "stone", anim=True, fps=6, tint="#3f76e4", alpha=0.8),
    "portal": _b("block_nether_portal", "glass", anim=True, fps=10, alpha=0.82), "web": _b("block_cobweb", "wool", cutout=True),
}
for _n in WOOLS:
    BLOCKS["wool_" + _n] = _b(f"block_{_n}_wool", "wool")

_T = lambda tex, size=1.0, **kw: dict(tex=tex, size=size, kind="tool", **kw)   # noqa: E731
_F = lambda tex, size=0.62, **kw: dict(tex=tex, size=size, kind="flat", dropSize=0.5, **kw)   # noqa: E731
ITEMS = {
    "wood_sword": _T("item_wooden_sword"), "stone_sword": _T("item_stone_sword"), "iron_sword": _T("item_iron_sword"),
    "gold_sword": _T("item_golden_sword"), "diamond_sword": _T("item_diamond_sword"),
    "wood_pickaxe": _T("item_wooden_pickaxe"), "stone_pickaxe": _T("item_stone_pickaxe"), "iron_pickaxe": _T("item_iron_pickaxe"), "diamond_pickaxe": _T("item_diamond_pickaxe"),
    "wood_axe": _T("item_wooden_axe"), "stone_axe": _T("item_stone_axe"), "iron_axe": _T("item_iron_axe"), "diamond_axe": _T("item_diamond_axe"),
    "shears": _T("item_shears", 0.9), "flint_steel": _T("item_flint_and_steel", 0.9), "bow": _T("item_bow", 1.0),
    "iron": _F("item_iron_ingot"), "gold": _F("item_gold_ingot"), "diamond": _F("item_diamond"), "emerald": _F("item_emerald"),
    "pearl": _F("item_ender_pearl"), "eye": _F("item_ender_eye"), "apple": _F("item_golden_apple"), "beef": _F("item_cooked_beef"),
    "bucket_lava": _F("item_lava_bucket", 0.7), "bucket_water": _F("item_water_bucket", 0.7), "bucket": _F("item_bucket", 0.7), "fireball": _F("item_fire_charge"),
    "blaze_rod": _F("item_blaze_rod", 0.8), "stick": _F("item_stick"), "coal": _F("item_coal"), "flint": _F("item_flint"), "arrow": _F("item_arrow"),
    "raw_iron": _F("item_raw_iron"), "iron_helmet": _F("item_iron_helmet"), "iron_boots": _F("item_iron_boots"),
}
for _n, _d in BLOCKS.items():
    ITEMS["b_" + _n] = dict(block=_n, size=0.62, dropSize=0.42, kind="block")
ITEMS["bed"] = dict(block="wool_red", size=0.62, dropSize=0.42, kind="block")

# material -> vanilla sound events (place / break / step); files come from assets/minecraft/sounds/manifest.json
MATS = {
    "stone": dict(place="block.stone.place", brk="block.stone.break", step="block.stone.step"),
    "wood": dict(place="block.wood.place", brk="block.wood.break", step="block.wood.step"),
    "grass": dict(place="block.grass.place", brk="block.grass.break", step="block.grass.step"),
    "wool": dict(place="block.wool.place", brk="block.wool.break", step="block.wool.step"),
    "gravel": dict(place="block.gravel.break", brk="block.gravel.break", step="block.gravel.break"),
    "sand": dict(place="block.sand.break", brk="block.sand.break", step="block.sand.break"),
    "glass": dict(place="block.glass.break", brk="block.glass.break", step="block.stone.step"),
    "netherrack": dict(place="block.netherrack.break", brk="block.netherrack.break", step="block.netherrack.break"),
}
# default mix gain per sound family (every vanilla sample is peak-normalised first)
GAIN = dict(place=0.42, brk=0.55, hit=0.30, step=0.13, chest=0.7, pop=0.5, explode=1.0, hurt=0.55)

# texture keys that are not simply "<folder>_<name>"
TEX_PATHS = {
    "font": "font/ascii.png", "environment_clouds": "environment/clouds.png", "environment_celestial_sun": "environment/celestial/sun.png",
    "gui_sprites_hud_hotbar": "gui/sprites/hud/hotbar.png", "gui_sprites_hud_hotbar_selection": "gui/sprites/hud/hotbar_selection.png",
    "gui_sprites_hud_heart_container": "gui/sprites/hud/heart/container.png", "gui_sprites_hud_heart_full": "gui/sprites/hud/heart/full.png",
    "gui_sprites_hud_heart_half": "gui/sprites/hud/heart/half.png",
    "entity_chest_normal": "entity/chest/normal.png", "entity_chest_ender": "entity/chest/ender.png", "entity_villager_villager": "entity/villager/villager.png",
    "entity_enderman_enderman": "entity/enderman/enderman.png", "entity_enderman_enderman_eyes": "entity/enderman/enderman_eyes.png", "entity_blaze": "entity/blaze.png",
    "entity_end_crystal_end_crystal": "entity/end_crystal/end_crystal.png", "entity_enderdragon_dragon": "entity/enderdragon/dragon.png",
    "entity_enderdragon_dragon_eyes": "entity/enderdragon/dragon_eyes.png",
}


def tex_path_any(key):
    if key in TEX_PATHS:
        return TEX_PATHS[key]
    for pre, folder in (("entity_player_wide_", "entity/player/wide/"), ("entity_equipment_humanoid_leggings_", "entity/equipment/humanoid_leggings/"),
                        ("entity_equipment_humanoid_", "entity/equipment/humanoid/")):
        if key.startswith(pre):
            return folder + key[len(pre):] + ".png"
    return None
MOB_TEXTURES = ["entity_enderman_enderman", "entity_enderman_enderman_eyes", "entity_blaze", "entity_end_crystal_end_crystal", "entity_enderdragon_dragon", "entity_enderdragon_dragon_eyes"]
PLAYER_TEXTURES = [f"entity_player_wide_{n}" for n in ("steve", "alex", "ari", "kai", "noor", "zuri", "sunny", "efe", "makena")] + \
    [f"entity_equipment_humanoid_{m}" for m in ("iron", "diamond", "leather")] + [f"entity_equipment_humanoid_leggings_{m}" for m in ("iron", "diamond", "leather")]


def tex_path(key):
    p = tex_path_any(key)
    if p:
        return p
    folder, rest = key.split("_", 1)
    return f"{folder}/{rest}.png"


STAGE_TEXTURES = (
    ["font", "environment_clouds", "environment_celestial_sun", "gui_sprites_hud_hotbar", "gui_sprites_hud_hotbar_selection", "gui_sprites_hud_heart_container",
     "gui_sprites_hud_heart_full", "gui_sprites_hud_heart_half", "entity_chest_normal", "entity_chest_ender", "entity_villager_villager", "block_oak_planks"]
    + [f"block_destroy_stage_{i}" for i in range(10)] + [f"particle_explosion_{i}" for i in range(16)] + [f"particle_big_smoke_{i}" for i in range(12)]
    + [f"particle_generic_{i}" for i in range(8)]
)


def texture_keys(extra=()):
    keys = list(STAGE_TEXTURES)
    for d in BLOCKS.values():
        keys += [d["side"]] + ([d["overlay"]] if "overlay" in d else []) + [d[k] for k in ("top", "bottom") if k in d]
    for d in ITEMS.values():
        if "tex" in d:
            keys.append(d["tex"])
    keys += [f"block_{n}_wool" for n in WOOLS] + MOB_TEXTURES + PLAYER_TEXTURES + list(extra)   # 3D players / mobs always available
    seen, out = set(), []
    for k in keys:
        if k not in seen:
            seen.add(k)
            out.append(k)
    return out


def write_textures_list(ep_dir, extra=()):
    lines, missing = [], []
    for k in texture_keys(extra):
        p = tex_path(k)
        lines.append(f"{k} {p}")
        if not (TEXTURES / p).exists():
            missing.append(p)
    (pathlib.Path(ep_dir) / "textures.list").write_text("# name  path (relative to assets/minecraft/textures) - generated by stagelib.py textures\n" + "\n".join(lines) + "\n")
    return missing


# ------------------------------------------------------------------ sound library (vanilla)
_manifest = None
_cache = {}


def _events():
    global _manifest
    if _manifest is None:
        _manifest = json.loads((SOUNDS / "manifest.json").read_text())
    return _manifest


def load_sample(stem):
    if stem not in _cache:
        x = A.decode(SOUNDS / f"{stem}.ogg")
        pk = np.abs(x).max() + 1e-9
        _cache[stem] = (x / pk).astype(np.float32)
    return _cache[stem]


def pitched(x, pitch):
    if abs(pitch - 1.0) < 1e-3:
        return x
    n = int(len(x) / pitch)
    return np.interp(np.arange(n) * pitch, np.arange(len(x)), x).astype(np.float32)


def vanilla(event, rnd, pitch=None):
    names = _events().get(event)
    if not names:
        raise KeyError(f"no vanilla sound for event {event!r} (add it to pipeline/download_sounds.py)")
    stem = names[rnd.randrange(len(names))]
    p = pitch if pitch else rnd.uniform(0.92, 1.1)
    return pitched(load_sample(stem), p)


# ------------------------------------------------------------------ the story
def lerp(a, b, k):
    return a + (b - a) * k


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


class Story:
    def __init__(self, total, bg="sky", fps=30, seed=1, sky=None):
        self.total, self.bg, self.fps = float(total), bg, fps
        self.events, self.actors, self.sounds, self.cams = [], {}, [], []
        self.timer = []
        self.extra = {}                      # more keys for the JS side (timerFrozen, timerHide, ...)
        self.segs = {}                       # actor -> movement segments (python copy, for camera follow / footsteps)
        self.cells = {}                      # (x, y) -> [[t0, t1, block]]
        self.blocks = {k: {kk: vv for kk, vv in v.items() if kk != "mat"} for k, v in BLOCKS.items()}
        self.items = dict(ITEMS)
        self.rnd = random.Random(seed)
        self.sky = sky or {}
        self.tmap = None                     # short: [(ts0, ts1, tl0, tl1)]
        self._uid = 0

    # ---------------------------------------------------------------- low level
    def ev(self, type, t, **kw):
        e = dict(type=type, t=round(float(t), 4), **kw)
        self.events.append(e)
        return e

    def only(self, which, e):
        """mark an event (dict returned by ev / events[-1]) as belonging to the 'long' or the 'short' version only"""
        e["only"] = which
        return e

    def snd(self, t, event, gain=1.0, pitch=None, prio=1, file=None):
        """vanilla sound at story time t. prio 2 = always kept in the Short, 1 = dropped while the Short runs fast, 0 = only in 1x parts."""
        self.sounds.append(dict(t=float(t), event=event, gain=gain, pitch=pitch, prio=prio, file=file))

    def syn(self, t, name, gain=1.0, prio=1, **kw):
        """synthesised effect (audio_lib): ding / whoosh / boom / thud / sparkle / pop / tick / hit / fail_horn ..."""
        self.sounds.append(dict(t=float(t), event="synth:" + name, gain=gain, pitch=None, prio=prio, file=None, kw=kw))

    def mat(self, block):
        return BLOCKS.get(block, {}).get("mat", "stone")

    def uid(self, p="i"):
        self._uid += 1
        return f"{p}{self._uid}"

    # ---------------------------------------------------------------- world blocks
    def fill(self, x0, y0, x1, y1, block, only=None, z=0, depth=1):
        """instantly present cells (inclusive ranges, y0 <= y1), no sound; z = layer (0 action plane, >0 behind), depth = layers z..z+depth-1"""
        for x in range(int(x0), int(x1) + 1):
            for y in range(int(y0), int(y1) + 1):
                if only and not only(x, y):
                    continue
                b = block(x, y) if callable(block) else block
                if b:
                    for zz in range(z, z + depth):
                        if zz:
                            self.ev("place", -1, x=x, y=y, z=zz, block=b, dur=0)
                        else:
                            self.ev("place", -1, x=x, y=y, block=b, dur=0)
                    for zz in range(z, z + depth):
                        self.cells.setdefault((x, y) if not zz else (x, y, zz), []).append([-1, math.inf, b])

    def terrain(self, kind, **kw):
        """procedural background layers for the 3D world (world3d.js): hills, islands, wall, slab, pillars"""
        self.ev("terrain", -1, kind=kind, **kw)

    def use_3d(self, look=None):
        """render the world with world3d.js (three.js) - blocks, props, mobs and 3D players; optional look filter {bloom, vig, warm}"""
        self.extra["world3d"] = True
        self.extra["look"] = look or {"bloom": 0.18, "vig": 0.3}

    def place(self, t, x, y, block, dur=0.22, sound=True, vol=1.0, pitch=None, z=0):
        e = self.ev("place", t, x=x, y=y, block=block, dur=dur)
        if z:
            e["z"] = z
        self.cells.setdefault((x, y) if not z else (x, y, z), []).append([t, math.inf, block])
        if sound:
            self.snd(t, MATS[self.mat(block)]["place"], GAIN["place"] * vol, pitch=pitch, prio=1)

    def brk(self, t, x, y, dur=0.5, sound=True, drop=None, vol=1.0, z=0):
        c = self.cell_at(x, y, t, z)
        if c is None:
            raise ValueError(f"nothing to break at {x},{y} @ {t}")
        c[1] = t + dur
        m = MATS[self.mat(c[2])]
        e = self.ev("brk", t, x=x, y=y, dur=dur)
        if z:
            e["z"] = z
        if sound:
            n = max(1, int(dur / 0.22))
            for i in range(n):
                self.snd(t + i * dur / n, m["step"], GAIN["hit"] * vol, pitch=self.rnd.uniform(0.85, 1.0), prio=0)
            self.snd(t + dur, m["brk"], GAIN["brk"] * vol, prio=1)
        if drop:
            self.drop(t + dur, drop, x + 0.5, y + 0.5, x + 0.5 + self.rnd.uniform(-0.5, 0.5), y + 0.12)
        return t + dur

    def pop(self, t, x, y, chips=False, z=0):
        c = self.cell_at(x, y, t, z)
        if c is None:
            return
        c[1] = t
        e = self.ev("pop", t, x=x, y=y)
        if z:
            e["z"] = z
        if chips:
            self.burst(t, "chips", x + 0.5, y + 0.5, block=c[2], n=10, seed=int(x * 7 + y * 3))

    def cell_at(self, x, y, t, z=0):
        for c in reversed(self.cells.get((x, y) if not z else (x, y, z), [])):
            if c[0] <= t + 1e-6 and t < c[1]:
                return c
        return None

    def block_at(self, x, y, t):
        c = self.cell_at(x, y, t)
        return c[2] if c else None

    def blink(self, t, x, y, dur):
        self.ev("blink", t, x=x, y=y, dur=dur)

    # ---------------------------------------------------------------- actors
    def actor(self, id, x, y, color, name=None, hold=None, h=1.8, face=1, nameColor=None, fill=None, hidden=False, model=None, skin="steve", armor=None,
              armorColor=None, style=None, lw=None):
        """stickman (2D, Becker style) or model="player" (3D Minecraft player with skin / armour, posed from the same moves and acts)"""
        self.actors[id] = dict(id=id, x=x, y=y, color=color, name=name, hold=hold, h=h, face=face, nameColor=nameColor or color, fill=fill, hidden0=hidden)
        for k, v in (("model", model), ("skin", skin if model else None), ("armor", armor), ("armorColor", armorColor), ("style", style), ("lw", lw)):
            if v is not None:
                self.actors[id][k] = v
        self.segs[id] = []
        return id

    def pos(self, a, t):
        """actor position at story time t (same formula as stagekit.js actorPos)"""
        ac, s = self.actors[a], None
        for q in self.segs[a]:
            if t >= q["t"]:
                s = q
        if s is None:
            return ac["x"], ac["y"]
        k = clamp((t - s["t"]) / s["dur"])
        x = lerp(s["x0"], s["x1"], k)
        y = lerp(s["y0"], s["y1"], k * k if s["mode"] == "fall" else k) + (4 * s["arc"] * k * (1 - k) if s.get("arc") else 0)
        return x, y

    def go(self, a, t, dur, x, y=None, mode="walk", arc=0.0, face=None, end="stand", steps=True, sound_vol=1.0):
        x0, y0 = self.pos(a, t)
        y1 = self.ground_y(a, t) if y is None else y          # not the arc height of a jump that is still running
        seg = dict(type="move", t=round(t, 4), dur=dur, actor=a, x0=x0, y0=y0, x1=x, y1=y1, mode=mode, arc=arc, end=end)
        if face is not None:
            seg["face"] = face
        self.events.append(seg)
        self.segs[a].append(seg)
        self.segs[a].sort(key=lambda q: q["t"])
        if steps and mode in ("walk", "run", "bridge", "sneak") and abs(x - x0) > 0.05:
            stride = {"walk": 0.5, "run": 0.3, "bridge": 0.42, "sneak": 0.6}[mode]
            tt = t + stride / 2
            while tt < t + dur - 0.05:
                px, py = self.pos(a, tt)
                b = self.block_at(math.floor(px), round(py) - 1, tt)
                m = MATS[self.mat(b)] if b else MATS["stone"]
                self.snd(tt, m["step"], GAIN["step"] * sound_vol, prio=0)
                tt += stride
        return t + dur

    def ground_y(self, a, t):
        """height the actor's current movement ends on (pos() includes the arc of a jump / knock-back, this does not)"""
        s = None
        for q in self.segs[a]:
            if t >= q["t"]:
                s = q
        return self.actors[a]["y"] if s is None else s["y1"]

    def teleport(self, a, t, x, y, face=None):
        seg = dict(type="move", t=round(t, 4), dur=0.001, actor=a, x0=x, y0=y, x1=x, y1=y, mode="stand", arc=0, end="stand")
        if face is not None:
            seg["face"] = face
        self.events.append(seg)
        self.segs[a].append(seg)
        self.segs[a].sort(key=lambda q: q["t"])

    def stand(self, a, t):
        """freeze the actor where it is (ends a previous movement without changing the position)"""
        x, y = self.pos(a, t)
        return self.go(a, t, 0.01, x, y, mode="stand", steps=False)

    def act(self, a, t, kind, dur=0.3, **kw):
        self.ev("act", t, actor=a, kind=kind, dur=dur, **kw)
        return t + dur

    def facezoom(self, a, t, dur=1.2, w=3.4, w1=None, dy=1.55, dx=0.0):
        """camera punches in on the actor's face for dur s (w = visible width in blocks, w1 = end width for a slow push), then eases back to the scene camera"""
        self.ev("zoom", t, actor=a, dur=dur, w=w, w1=w1 if w1 is not None else w * 0.85, dy=dy, dx=dx)

    def zmove(self, a, t, z, dur=0.35):
        """3D player steps to another depth lane (0 = action plane, >0 = behind); blocks for that lane: place(..., z=)"""
        self.ev("zmove", t, actor=a, z=z, dur=dur)

    def hold(self, a, t, item):
        self.ev("hold", t, actor=a, item=item)

    def vis(self, a, t, on):
        self.ev("vis", t, actor=a, on=bool(on))

    # ---------------------------------------------------------------- objects
    def chest(self, t, x, y, open=None, close=None, ender=False, gone=None, yaw=None):
        e = dict(x=x, y=y, ender=ender)
        if open is not None:
            e["open"] = open
            self.snd(open, "block.chest.open", GAIN["chest"], prio=2)
        if close is not None:
            e["close"] = close
            self.snd(close, "block.chest.close", GAIN["chest"], prio=1)
        if gone is not None:
            e["gone"] = gone
        if yaw is not None:
            e["yaw"] = yaw
        self.ev("chest", t, **e)

    def bed(self, t, x, y, color="red", hit=None, gone=None):
        e = dict(x=x, y=y, color=color)
        if hit is not None:
            e["hit"] = hit
        if gone is not None:
            e["gone"] = gone
        self.ev("bed", t, **e)

    # ---- mobs and big effects (stagekit_mobs.js): blaze, enderman, crystal, dragon
    def mob(self, id, kind, t, x, y, face=1, size=None, gone=None):
        e = dict(id=id, kind=kind, x=x, y=y, face=face)
        if size:
            e["size"] = size
        if gone is not None:
            e["gone"] = gone
        self.ev("mob", t, **e)
        self._mpts = getattr(self, "_mpts", {})
        self._mpts[id] = [[t, x, y, face]]
        return self.events[-1]

    def mpath(self, id, pts):
        """movement of a mob: pts = [[t, x, y, face(optional), smooth(optional), arc(optional)], ...] - equal times = teleport"""
        self._mpts[id] = [list(p) for p in pts]
        self.ev("mpath", pts[0][0], id=id, pts=[list(p) for p in pts])

    def mob_pos(self, id, t):
        p = self._mpts[id]
        i = 0
        while i < len(p) - 1 and t >= p[i + 1][0]:
            i += 1
        a, b = p[i], p[min(i + 1, len(p) - 1)]
        k = clamp((t - a[0]) / (b[0] - a[0])) if b[0] - a[0] > 1e-4 else 1.0
        return lerp(a[1], b[1], k), lerp(a[2], b[2], k)

    def mact(self, id, t, kind, dur=0.5):
        self.ev("mact", t, id=id, kind=kind, dur=dur)

    def mpose(self, id, t, to, dur=0.8):
        self.ev("mpose", t, id=id, to=to, dur=dur)

    def sprite(self, t, item, x, y, size=0.6, t1=None, bob=True, spin=False, glow=None):
        e = dict(item=item, x=x, y=y, size=size, bob=bob, spin=spin)
        if t1 is not None:
            e["t1"] = t1
        if glow:
            e["glow"] = glow
        self.ev("sprite", t, **e)

    def endportal(self, t, x0, y0, x1, y1, t1=None):
        e = dict(x0=x0, y0=y0, x1=x1, y1=y1)
        if t1 is not None:
            e["t1"] = t1
        self.ev("endportal", t, **e)

    def beam(self, t, dur, x0, y0, x1, y1, color="#ff7bff", w=0.22):
        self.ev("beam", t, dur=dur, x0=x0, y0=y0, x1=x1, y1=y1, color=color, w=w)

    def beam_mobs(self, t, dur, frm, to, color="#ff7bff", w=0.22):
        """beam between two mobs that follows them (end crystal heals the dragon)"""
        self.ev("beam", t, dur=dur, x0=0, y0=0, x1=0, y1=0, color=color, w=w, **{"from": frm, "to": to})

    def rays(self, t, dur, x, y, n=9, seed=3):
        self.ev("rays", t, dur=dur, x=x, y=y, n=n, seed=seed)

    def villager(self, t, x, y, name=None, yaw=-18, nameColor=None, z=0):
        e = self.ev("mob", t, kind="villager", x=x, y=y, name=name, yaw=yaw, nameColor=nameColor)
        if z:
            e["z"] = z

    def drop(self, t, item, x, y, rx, ry, count=1, id=None, fly=0.55, hop=1.1, sound=False):
        id = id or self.uid("d")
        self.ev("drop", t, id=id, item=item, x=x, y=y, rx=rx, ry=ry, count=count, fly=fly, hop=hop)
        return id

    def pickup(self, t, item_id, actor, sound=True, vol=1.0):
        self.ev("pickup", t, item=item_id, actor=actor)
        if sound:
            self.snd(t, "entity.item.pickup", GAIN["pop"] * vol, pitch=self.rnd.uniform(0.9, 1.5), prio=1)

    # ---------------------------------------------------------------- effects / HUD
    def burst(self, t, kind, x, y, sound=None, **kw):
        self.ev("burst", t, kind=kind, x=x, y=y, **kw)

    def explode(self, t, x, y, size=3.0, big=False, seed=3, shake=True, radius=0.0, flash=True, sound=True):
        self.burst(t, "explode", x, y, size=size, big=big, seed=seed)
        if shake:
            self.shake(t, 0.55 if big else 0.35, 0.18 * (1.4 if big else 1.0))
        if flash:
            self.flash(t, 0.14, 0.55 if big else 0.35)
        if sound:
            self.snd(t, "entity.generic.explode", GAIN["explode"] * (1.0 if big else 0.8), pitch=self.rnd.uniform(0.9, 1.0) if big else None, prio=2)

    def shake(self, t, dur=0.35, amp=0.18):
        self.ev("shake", t, dur=dur, amp=amp)

    def flash(self, t, dur=0.12, a=0.85, color="#ffffff"):
        self.ev("flash", t, dur=dur, a=a, color=color)

    def grade(self, t, dur, sat=0.0, bright=1.0, vig=0.0):
        self.ev("grade", t, dur=dur, sat=sat, bright=bright, vig=vig)

    def title(self, t, text, dur=2.0, sub=None, color="#ff5555", k=9, y=None, subColor="#ffffff"):
        self.ev("title", t, text=text, dur=dur, sub=sub, color=color, k=k, y=y, subColor=subColor)

    def feed(self, t, text, color="#ffffff"):
        self.ev("feed", t, text=text, color=color)

    def chat(self, t, text, color="#ffffff", dur=5.5):
        self.ev("chat", t, text=text, color=color, dur=dur)

    def sidebar(self, t, title, lines, hide=False, titleColor="#ffaa00"):
        self.ev("sidebar", t, title=title, lines=lines, hide=hide, titleColor=titleColor)

    def hotbar(self, t, slots, sel=0, hide=False):
        self.ev("hotbar", t, slots=slots, sel=sel, hide=hide)

    def hearts(self, t, hp, hide=False):
        self.ev("hearts", t, hp=hp, hide=hide)

    def set_bg(self, t, name):
        """switch the background (sky, cave, nether, end) at time t"""
        self.ev("bg", t, name=name)

    def toast(self, t, text, item=None, title="Advancement Made!", dur=4.0):
        """vanilla-style advancement toast (top right)"""
        self.ev("toast", t, text=text, item=item, title=title, dur=dur)
        self.snd(t, "ui.toast.challenge_complete", 0.5, prio=1)

    def fade(self, t, dur, out=False, hold=0.0, rgb="0,0,0", keep=False):
        self.ev("fade", t, dur=dur, out=out, hold=hold, rgb=rgb, keep=keep)

    def set_timer(self, points, frozen=None, hide=None):
        """timer points [(story_time, seconds_shown), ...] (linear in between)"""
        self.timer = [[round(a, 3), round(b, 3)] for a, b in points]
        if frozen is not None:
            self.extra["timerFrozen"] = frozen
        if hide is not None:
            self.extra["timerHide"] = list(hide)

    # ---------------------------------------------------------------- camera
    def cam(self, t, x, y, w, wp=None, cut=False, lin=False, xp=None):
        """camera keyframe: centre (x, y) in blocks, visible width w (landscape) / wp (portrait, default 0.62 w); cut=True jumps (no blend from the previous)"""
        c = dict(type="cam", t=round(t, 4), x=x, y=y, w=w)
        if wp is not None:
            c["wp"] = wp
        if xp is not None:
            c["xp"] = xp                     # centre x in portrait only (the narrow frame needs another centre)
        if cut:
            c["cut"] = True
        if lin:
            c["lin"] = True
        self.events.append(c)

    def _mid(self, a, t):
        names = (a,) if isinstance(a, str) else tuple(a)
        ps = [self.pos(n, t) for n in names]
        return sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps)

    def follow(self, a, t0, t1, w, dx=0.0, dy=1.1, tau=0.35, wp=None, dt=1 / 15, lead=0.0, w1=None, cut=False):
        """smoothed camera following an actor (or the midpoint of several: pass a tuple) between t0 and t1 (dense linear keyframes);
        w1 = optional end width (zoom while following); cut=True jumps to the start position"""
        x0, y0 = self._mid(a, t0)
        cx, cy = x0 + dx, y0 + dy
        t = t0
        first = True
        while t <= t1 + 1e-6:
            px, py = self._mid(a, t + lead)
            k = 1 - math.exp(-dt / tau)
            if not first:
                cx += (px + dx - cx) * k
                cy += (py + dy - cy) * k
            ww = w if w1 is None else lerp(w, w1, (t - t0) / max(1e-6, t1 - t0))
            self.cam(t, cx, cy, ww, wp=(wp if w1 is None or wp is None else lerp(wp, wp * w1 / w, (t - t0) / max(1e-6, t1 - t0))), lin=not first, cut=(cut and first))
            first = False
            t += dt

    # ---------------------------------------------------------------- composite actions
    def bridge(self, a, t0, x_to, block, per=0.34, y=None, sound_vol=1.0, front=0.0):
        """sneak-bridge: the actor walks from its position to x_to (feet height y), one block placed every `per` seconds right under/in front of the feet.
        Returns the end time.  (direction from the current position)"""
        x0, y0 = self.pos(a, t0)
        yy = y0 if y is None else y
        d = 1 if x_to >= x0 else -1
        n = int(abs(x_to - x0) / 1.0 + 0.5)
        t = t0
        cur = x0
        for i in range(n):
            nx = x0 + d * (i + 1)
            cell = math.floor(nx) if d > 0 else math.floor(nx)
            self.act(a, t, "place", per * 0.9)
            self.place(t + per * 0.35, cell, int(round(yy)) - 1, block, vol=sound_vol)
            self.go(a, t, per, nx, yy, mode="bridge", steps=False)
            t += per
            cur = nx
        return t

    def hit(self, t, attacker, victim, dmg_hp=None, kb=2.5, kb_up=1.0, sound=True, spark=True, crit=False, dur=0.5):
        """sword hit: attacker swings, victim is knocked back (arc) and flashes red"""
        ax, _ = self.pos(attacker, t)
        vx, _ = self.pos(victim, t)
        ay, vy = self.ground_y(attacker, t), self.ground_y(victim, t)
        d = 1 if vx >= ax else -1
        self.act(attacker, t - 0.05, "swing", 0.28)
        self.go(attacker, t - 0.05, 0.01, ax, ay, mode="stand", steps=False, face=d)
        self.act(victim, t + 0.08, "hurt", 0.4)
        self.go(victim, t + 0.08, dur, vx + d * kb, vy, mode="knock", arc=kb_up, end="stand", steps=False, face=-d)
        if spark:
            self.burst(t + 0.08, "spark", (ax + vx) / 2 + d * 0.2, vy + 1.1, n=8, color="#fff0a0")
        if sound:
            self.snd(t + 0.03, "entity.player.attack.crit" if crit else "entity.player.attack.strong", 0.55, prio=2)
            self.snd(t + 0.09, "entity.player.hurt", GAIN["hurt"], prio=2)
        return t + dur

    def fall_into_void(self, a, t, to_y=-14, dur=1.1, x_drift=0.0, hide_after=True):
        x, y = self.pos(a, t)
        self.go(a, t, dur, x + x_drift, to_y, mode="fall", steps=False)
        if hide_after:
            self.vis(a, t + dur, False)

    def tnt(self, t, x, y, fuse=1.5, r2=10, min_y=0, resist=("bedrock", "obsidian", "glass", "end_stone"), seed=3, zdepth=3):
        """places a TNT block that blinks and blows up after the fuse; every cell with dx^2+dy^2 <= r2 and y >= min_y is removed (ground stays).
        returns the explosion time"""
        self.place(t, x, y, "tnt", dur=0.15)
        self.blink(t + 0.2, x, y, fuse - 0.2)
        self.snd(t + 0.2, "entity.tnt.primed", 0.7, prio=2)
        te = t + fuse
        self.pop(te, x, y)
        n = int(math.isqrt(int(r2))) + 1
        for dx in range(-n, n + 1):
            for dy in range(-n, n + 1):
                if dx * dx + dy * dy <= r2 and (dx or dy) and y + dy >= min_y:
                    b = self.block_at(x + dx, y + dy, te)
                    if b and b not in resist:
                        self.pop(te, x + dx, y + dy, chips=((dx * 7 + dy * 3) % 2 == 0))
                    for zz in range(1, zdepth):                    # the layers behind the action plane go too
                        c = self.cell_at(x + dx, y + dy, te, zz)
                        if c and c[2] not in resist and dx * dx + dy * dy + zz * zz <= r2:
                            self.pop(te, x + dx, y + dy, z=zz)
        self.explode(te, x + 0.5, y + 0.5, size=2.8, big=True, seed=seed)
        return te

    def proj(self, t, item, x0, y0, x1, y1, dur, arc=0.0, spin=False, size=0.75, trail=None, linger=0.0):
        """flying item sprite (arrow / pearl / fireball) on a parabola; the arrow turns along its path"""
        self.ev("proj", t, item=item, x0=x0, y0=y0, x1=x1, y1=y1, dur=dur, arc=arc, spin=spin, size=size, trail=trail, linger=linger)

    def streaks(self, t, dur=0.8, dir=-1, n=16, color="#ffffff", seed=7):
        """white speed lines across the screen (dir -1 = camera moves right, lines streak left)"""
        self.ev("streaks", t, dur=dur, dir=dir, n=n, color=color, seed=seed)

    def firework(self, t, x, y, colors=None, n=70, rise=7.0, seed=None):
        self.burst(t, "rocket", x, y, dur=0.9, rise=rise)
        self.snd(t, "entity.firework_rocket.launch", 0.5, prio=1)
        self.burst(t + 0.9, "firework", x, y + rise, colors=colors, n=n, seed=seed or self.rnd.randrange(1, 999))
        self.snd(t + 0.9, "entity.firework_rocket.blast", 0.7, prio=1)
        self.snd(t + 1.15, "entity.firework_rocket.twinkle", 0.4, prio=0)

    # ---------------------------------------------------------------- short (time map)
    def short_map(self, parts):
        """parts = [(long_start, long_end, speed), ...] in playing order -> self.tmap; returns the Short's duration"""
        tmap, ts = [], 0.0
        for a, b, sp in parts:
            d = (b - a) / sp
            tmap.append((round(ts, 4), round(ts + d, 4), round(a, 4), round(b, 4)))
            ts += d
        self.tmap = tmap
        return ts

    def speed_map(self, slow):
        """long video with slow-motion: slow = [(t0, t1, speed), ...] (speed < 1 = slower); everything else plays 1:1. Returns the new duration."""
        parts, t = [], 0.0
        for a, b, sp in sorted(slow):
            if a > t:
                parts.append((t, a, 1.0))
            parts.append((a, b, sp))
            t = b
        if t < self.total:
            parts.append((t, self.total, 1.0))
        return self.short_map(parts)

    def to_short(self, tl):
        """story time -> (short time, speed) or None if that moment is cut out"""
        for ts0, ts1, a, b in self.tmap:
            if a - 1e-6 <= tl <= b + 1e-6:
                return ts0 + (tl - a) * (ts1 - ts0) / (b - a), (b - a) / (ts1 - ts0)
        return None

    # ---------------------------------------------------------------- output
    def timeline(self, total=None):
        want = "short" if self.tmap else "long"
        evs = [{k: v for k, v in e.items() if k != "only"} for e in self.events if e.get("only", want) == want]
        data = dict(
            defs=dict(blocks=self.blocks, items=self.items), actors=list(self.actors.values()), events=evs, bg=self.bg,
            timer=self.timer, tmap=[list(m) for m in self.tmap] if self.tmap else None, **self.sky, **self.extra)
        return data

    def write(self, ep_dir):
        ep = pathlib.Path(ep_dir)
        total = self.tmap[-1][1] if self.tmap else self.total
        A.write_timeline(ep, {}, total, self.timeline(), fps=self.fps)
        return total

    # ---------------------------------------------------------------- audio
    def audio_events(self):
        """sound list mapped to the output timeline: [(t_out, sound dict)] - a moment that is played twice in the Short (teaser) sounds twice"""
        out = []
        for s in sorted(self.sounds, key=lambda q: q["t"]):
            if self.tmap is None:
                out.append((s["t"], s))
                continue
            for ts0, ts1, a, b in self.tmap:
                if not (a - 1e-6 <= s["t"] <= b + 1e-6):
                    continue
                speed = (b - a) / (ts1 - ts0)
                if speed > 1.3 and s["prio"] < 2:
                    continue
                if speed > 2.2 and s["prio"] < 3 and s["event"] not in ("entity.generic.explode",):
                    continue
                out.append((ts0 + (s["t"] - a) / speed, s))
        return out

    def render_sfx(self, total, extra_sfx=()):
        mx = A.Mixer(total)
        rnd = random.Random(11)
        for t, s in self.audio_events():
            if s["event"].startswith("synth:"):
                x = getattr(A, "sfx_" + s["event"][6:])(**s.get("kw", {}))
                x = x / (np.abs(x).max() + 1e-9)
            elif s.get("file"):
                x = A.decode(SOUNDS / f"{s['file']}.ogg")
                x = x / (np.abs(x).max() + 1e-9)
            else:
                x = vanilla(s["event"], rnd, s["pitch"])
            mx.add_sfx(x, t, s["gain"])
        for t, x, g in extra_sfx:
            mx.add_sfx(x, t, g)
        return mx.sfx[: int((total + 0.6) * A.SR)]

    def build_audio(self, ep_dir, music=None, music_gain=0.5, duck=0.55, extra_sfx=(), stems=True):
        """mix vanilla sfx + music (np.array, already cut/faded, mono 44.1 kHz) -> audio/mix.wav (-14 LUFS)"""
        ep = pathlib.Path(ep_dir)
        total = self.tmap[-1][1] if self.tmap else self.total
        sfx = self.render_sfx(total, extra_sfx)
        n = len(sfx)
        m = np.zeros(n, dtype=np.float32)
        if music is not None:
            m[: min(n, len(music))] = music[:n] * music_gain
        hop = int(0.01 * A.SR)
        k = n // hop
        env = np.abs(sfx[: k * hop]).reshape(k, hop).max(1)
        env = env / (np.percentile(env, 99.5) + 1e-9)
        sm = np.zeros(k, dtype=np.float32)
        for i in range(k):                                   # fast attack, ~250 ms release
            sm[i] = max(env[i], sm[i - 1] * 0.96) if i else env[i]
        sm = np.clip(sm, 0, 1)
        sm = np.repeat(sm, hop)
        sm = np.pad(sm, (0, n - len(sm)), mode="edge")
        mixed = sfx * 0.9 + m * (1 - duck * sm)
        peak = np.abs(mixed).max()
        if peak > 0.95:
            mixed = mixed / peak * 0.9
        (ep / "audio").mkdir(exist_ok=True)
        if stems:
            (ep / "work" / "stems").mkdir(parents=True, exist_ok=True)
            for name, x in (("sfx", sfx), ("music", m)):
                A.write_wav(ep / "work" / "stems" / f"_{name}.wav", x)
                import subprocess
                subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(ep / "work" / "stems" / f"_{name}.wav"), "-b:a", "128k", str(ep / "work" / "stems" / f"{name}.mp3")], check=True)
                (ep / "work" / "stems" / f"_{name}.wav").unlink()
        import subprocess
        A.write_wav(ep / "audio" / "mix_raw.wav", mixed.astype(np.float32))
        # explosions are very peaky: a soft limiter first, then loudness normalisation with headroom for the AAC overshoot (+2.5 dB seen on this material)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(ep / "audio" / "mix_raw.wav"), "-af", "alimiter=limit=0.5:attack=3:release=50:level=disabled",
                        str(ep / "audio" / "mix_lim.wav")], check=True)
        A.master(ep / "audio" / "mix_lim.wav", ep / "audio" / "mix.wav", true_peak=-4.8)
        (ep / "audio" / "mix_raw.wav").unlink()
        (ep / "audio" / "mix_lim.wav").unlink()
        return total


# ------------------------------------------------------------------ music helpers
def music_segment(name, start, length, fade_in=1.0, fade_out=1.5, gain=1.0, target_rms=0.12, tail_free=False):
    """cut a licensed track (assets/music/<name>), normalise its loudness and fade; returns mono float32 (SR)"""
    x = A.decode(MUSIC / name)
    seg = x[int(start * A.SR): int((start + length) * A.SR)].copy()
    seg *= target_rms / (np.sqrt((seg ** 2).mean()) + 1e-9) * gain
    fi, fo = int(fade_in * A.SR), int(fade_out * A.SR)
    if fi:
        seg[:fi] *= np.linspace(0, 1, fi) ** 1.5
    if fo:
        seg[-fo:] *= np.linspace(1, 0, fo) ** 1.5
    return seg.astype(np.float32)


def lowpass(x, cutoff=700.0, room=True):
    """muffled copy of a signal (ffmpeg lowpass, a little room echo) - the "filter" used in edits for intros, breaks and slow motion"""
    import subprocess
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        a, b = pathlib.Path(d) / "a.wav", pathlib.Path(d) / "b.wav"
        A.write_wav(a, np.clip(x, -1, 1))
        af = f"lowpass=f={cutoff}:p=2,lowpass=f={cutoff * 1.4}" + (",aecho=0.8:0.5:45|90:0.18|0.1" if room else "")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(a), "-af", af, str(b)], check=True)
        y = A.decode(b)
    n = min(len(x), len(y))
    out = x.copy()
    out[:n] = y[:n] * 1.35
    return out


def filter_music(x, spans, cutoff=700.0):
    """spans = [(t0, t1, ramp_in, ramp_out), ...]: inside a span the music is muffled (low-pass), ramps sweep in/out"""
    y = lowpass(x, cutoff)
    w = np.zeros(len(x), dtype=np.float32)
    for t0, t1, r0, r1 in spans:
        i0, i1 = int(t0 * A.SR), int(t1 * A.SR)
        w[max(0, i0):max(0, i1)] = 1.0
        if r0 > 0:
            k = int(r0 * A.SR)
            w[max(0, i0 - k):max(0, i0)] = np.linspace(0, 1, max(0, i0) - max(0, i0 - k))
        if r1 > 0:
            k = int(r1 * A.SR)
            seg = w[max(0, i1):max(0, i1) + k]
            w[max(0, i1):max(0, i1) + len(seg)] = np.maximum(seg, np.linspace(1, 0, len(seg)))
    return (x * (1 - w) + y * w).astype(np.float32)


def gain_spans(x, spans):
    """spans = [(t0, t1, gain_db, ramp), ...]: lift quiet passages of a track (intro / breakdown) so they do not fall silent under the mix"""
    g = np.ones(len(x), dtype=np.float32)
    for t0, t1, db, ramp in spans:
        k = 10 ** (db / 20.0)
        i0, i1, r = int(t0 * A.SR), int(t1 * A.SR), max(1, int(ramp * A.SR))
        env = np.ones(max(0, i1 - i0), dtype=np.float32) * k
        if len(env) > 2 * r:
            env[:r] = np.linspace(1, k, r)
            env[-r:] = np.linspace(k, 1, r)
        seg = g[max(0, i0):max(0, i1)]
        g[max(0, i0):max(0, i0) + len(seg)] = env[:len(seg)]
    return (x * g).astype(np.float32)


def beat_grid(name, start, length, bpm, phase):
    """beat times (s, relative to the segment start) for a track whose tempo/phase were measured (see TOOLS_AND_MUSIC.md)"""
    period = 60.0 / bpm
    t = phase - math.floor((phase - start) / period) * period if False else phase
    while t < start:
        t += period
    out = []
    while t < start + length:
        out.append(t - start)
        t += period
    return out


def snap(t, beats, sub=1):
    """snap t to the nearest beat (sub = 1 beat, 2 half-beats...)"""
    if not beats:
        return t
    period = beats[1] - beats[0]
    best = min(beats, key=lambda b: abs(b - t))
    if sub > 1:
        cand = [best + i * period / sub for i in range(-sub, sub + 1)]
        return min(cand, key=lambda c: abs(c - t))
    return best


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "textures":
        miss = write_textures_list(sys.argv[2], sys.argv[3:])
        print("textures.list written;", "missing downloads:" if miss else "all textures present", *miss)
        sys.exit(1 if miss else 0)
