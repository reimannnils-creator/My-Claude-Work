"""Minecraft speedrun stickman animation (any% in a nutshell) - ONE script for the long video (episode 75, 16:9) and the Short (episode 76, 9:16).

Story: title + 3-2-1-GO (run timer starts) -> punch a tree, crafting table, wooden pickaxe -> dig down a staircase, iron ore, furnace, bucket, iron pickaxe ->
lava cast with the water bucket (10 obsidian) -> build the nether portal, flint and steel -> Nether: bridge over lava, blaze (fireball reflected), enderman pearls,
eyes of ender -> throw the eyes, dig down into the stronghold, fill the portal frames -> The End: shoot the crystals, bed bombs on the dragon, dragon dies, timer stops.
The run timer ramps through the montage (story time -> run time, see TIMER).  Original choreography; art and sounds come from the vanilla files, music is licensed.
"""
import pathlib
import random
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
from stagelib import Story, music_segment  # noqa: E402
import audio_lib as A  # noqa: E402
import numpy as np  # noqa: E402

RED = "#e8332a"
TOTAL = 92.0
MUSIC_GAIN = 0.95
T_GO = 4.8
DY = 1.0
CHORD = 176.4                     # legionnaire.mp3: last big chord -> the moment the dragon dies / the timer stops
FINAL_TIME = 707.32               # 11:47.32 shown at the end


def runto(s, a, t, x, speed=8.0, mode="run", face=None):
    x0, _ = s.pos(a, t)
    d = max(0.05, abs(x - x0) / speed)
    s.go(a, t, d, x, mode=mode, face=face)
    return t + d


def bridge_ramp(s, a, t0, x_to, block, p0, p1):
    x0, y0 = s.pos(a, t0)
    d = 1 if x_to >= x0 else -1
    n = int(abs(x_to - x0) + 0.5)
    t = t0
    for i in range(n):
        per = p0 + (p1 - p0) * (i / max(1, n - 1))
        nx = x0 + d * (i + 1)
        s.act(a, t, "place", per * 0.9)
        s.place(t + per * 0.3, int(nx // 1), int(round(y0)) - 1, block, pitch=0.9 + 0.35 * i / max(1, n - 1))
        s.go(a, t, per, nx, y0, mode="bridge", steps=False)
        t += per
    return t


def hud(s, t, slots, sel=0):
    s.hotbar(t, slots + [None] * (9 - len(slots)), sel=sel)


def splits(s, t, rows):
    s.sidebar(t, "SPLITS", [(f"{n:<11}{v}", c) for n, v, c in rows], titleColor="#55ff55")


def mine(s, a, t, x, y, dur=0.3, drop=None, rate=3, vol=1.0, pick=None):
    """actor swings the tool at cell (x, y) for `dur` s (cracks + chips); an optional item drops and is picked up by the actor"""
    s.act(a, t, "mine", dur, rate=rate)
    s.brk(t, x, y, dur=dur, vol=vol)
    if drop:
        did = s.drop(t + dur, drop, x + 0.5, y + 0.5, x + 0.5 + random.uniform(-0.4, 0.4), y + 0.05, fly=0.4, hop=0.9)
        if pick:
            s.pickup(t + dur + 0.38, did, a)
    return t + dur


def craft(s, a, t, table_xy, ingredients, result, count=1, gain=0.9):
    """ingredient sprites fly into the crafting spot, flash, the result hops out and the actor picks it up; returns the end time"""
    tx, ty = table_xy
    ax, ay = s.pos(a, t)
    for i, it in enumerate(ingredients):
        s.proj(t + i * 0.12, it, ax + 0.4, ay + 1.2, tx + 0.5, ty + 0.6, 0.32, arc=1.2, size=0.5)
    tr = t + 0.4 + 0.12 * len(ingredients)
    s.snd(tr, "ui.button.click", 0.5 * gain, prio=1)
    s.burst(tr, "spark", tx + 0.5, ty + 0.9, n=8, color="#ffe46a", r=0.8)
    s.syn(tr, "ding", 0.25 * gain, prio=1, freq=1175, dur=0.4)
    did = s.drop(tr + 0.05, result, tx + 0.5, ty + 0.9, ax + 0.6, ay + 0.05, count=count, fly=0.5, hop=1.4)
    s.pickup(tr + 0.55, did, a)
    return tr + 0.6


# ---------------------------------------------------------------------------------------------- world
def world(s):
    r = random.Random(7)
    X0, X1 = -10, 50
    special = {(24, -9): "iron_ore", (25, -9): "iron_ore", (26, -9): "iron_ore", (24, -10): "iron_ore", (30, -12): "diamond_ore", (30, -13): "diamond_ore",
               (29, -10): "water", (30, -10): "water"}
    for x in range(33, 38):
        for y in (-9, -8):
            special[(x, y)] = "lava"

    def ground(x, y):
        if (x, y) in special:
            return special[(x, y)]
        if 27 <= x <= 46 and -9 <= y <= -4:
            return None                                          # cave room for furnace, lava slab and portal
        if y == -1:
            return "grass"
        if y >= -4:
            return "dirt"
        if y == -17:
            return "bedrock"
        return "iron_ore" if r.random() < 0.025 else "coal_ore" if r.random() < 0.05 else "stone"
    s.fill(X0, -17, X1, -1, ground)
    for y in range(0, 4):                                        # tree
        s.fill(12, y, 12, y, "log")
    for (x, y) in [(10, 4), (11, 4), (12, 4), (13, 4), (14, 4), (10, 5), (11, 5), (12, 5), (13, 5), (14, 5), (11, 6), (12, 6), (13, 6)]:
        s.fill(x, y, x, y, "leaves")
    # --- nether (x 100..160): netherrack, lava gap x 118..125, small fortress, the arrival portal
    for x in range(100, 161):
        if 118 <= x <= 125:
            continue
        s.fill(x, -8, x, -1, "netherrack")
    s.fill(118, -4, 125, -2, "lava")
    for x, h in ((131, 4), (141, 4), (136, 3)):
        s.fill(x, 0, x, h, "nether_bricks")
    s.fill(131, 5, 141, 5, "nether_bricks")
    s.fill(132, 0, 140, 0, "nether_bricks")
    for (x, y) in [(103, 0), (104, 0), (102, 1), (102, 2), (102, 3), (105, 1), (105, 2), (105, 3), (103, 4), (104, 4)]:
        s.fill(x, y, x, y, "obsidian")
    for (x, y) in [(103, 1), (104, 1), (103, 2), (104, 2), (103, 3), (104, 3)]:
        s.fill(x, y, x, y, "portal")
    # --- overworld plain for the eyes (x 170..210) with the stronghold underneath (room x 184..198, y -10..-6, bricks around it)
    def plain(x, y):
        room = 183 <= x <= 199
        if y == -1:
            return "grass"
        if y >= -4:
            return "dirt"
        if room and (x in (183, 199) or y in (-5, -11)):
            return "stone_bricks"
        if room and -10 <= y <= -6:
            return None
        return "stone"
    s.fill(170, -13, 210, -1, plain)
    # --- the End (x 300..360)
    for (x0, x1, y) in ((300, 360, -1), (302, 358, -2), (306, 354, -3), (312, 348, -4), (320, 340, -5)):
        s.fill(x0, y, x1, y, "end_stone")
    s.fill(324, 0, 328, 0, "bedrock")                              # the exit portal fountain
    for x, h in ((312, 7), (330, 9), (346, 6)):
        s.fill(x, 0, x, h, "obsidian")


# ---------------------------------------------------------------------------------------------- scenes
def intro(s):
    s.set_bg(0, "sky")
    s.cam(0, 6, 2.4, 34, wp=18)
    s.cam(T_GO - 0.3, 3.4, 1.5, 11, wp=9)
    s.title(0.3, "MINECRAFT SPEEDRUN", 3.0, sub="STICKMAN EDITION", color="#55ff55", k=11, y=0.24)
    s.flash(0.3, 0.2, 0.6)
    s.shake(0.3, 0.4, 0.12)
    s.syn(0.3, "boom", 0.5, prio=2, dur=1.2)
    for i, n in enumerate("321"):
        tt = 1.9 + i * 0.95
        s.title(tt, n, 0.9, color=["#ffff55", "#ffaa00", "#ff5555"][i], k=18, y=0.5)
        s.syn(tt, "ding", 0.3, prio=2, freq=[880, 1109, 1480][i], dur=0.5)
    s.syn(T_GO - 0.8, "whoosh", 0.45, prio=2, dur=0.8, lo=200, hi=3000, rising=True)
    s.chat(0.8, "Any% Random Seed Glitchless - Stickman Edition", "#aaaaaa")
    s.chat(1.1, "Run timer starts on GO!", "#ffff55")
    splits(s, 0.4, [("Overworld", "--:--", "#aaaaaa"), ("Nether", "--:--", "#aaaaaa"), ("Stronghold", "--:--", "#aaaaaa"), ("The End", "--:--", "#aaaaaa")])


def wood(s, t0):
    """GO: sprint to the tree, punch four logs, craft table + wooden pickaxe"""
    s.flash(t0, 0.15, 0.6)
    s.title(t0, "GO!", 1.0, color="#55ff55", k=16, y=0.4)
    s.syn(t0, "boom", 0.35, prio=2, dur=0.9)
    hud(s, t0, [])
    s.hearts(t0, 20)
    s.cam(t0, 8, 1.6, 20, wp=12, cut=True)
    s.go("red", t0, 0.01, 2.0, 0, mode="stand", face=1, steps=False)
    t = runto(s, "red", t0 + 0.1, 10.9, speed=8.5)
    s.streaks(t0 + 0.1, 0.9, dir=-1, n=14)
    s.follow("red", t0 + 0.1, t + 3.0, 16, dy=DY, tau=0.4)
    drops = []
    for i, y in enumerate((0, 1, 2, 3)):
        s.act("red", t, "mine", 0.38, rate=3)
        s.brk(t, 12, y, dur=0.38)
        did = s.drop(t + 0.38, "b_log", 12.5, y + 0.5, 11.6 + 0.25 * i, 0.05, fly=0.4, hop=0.8)
        drops.append(did)
        s.pickup(t + 0.38 + 0.4, did, "red")
        t += 0.4
    hud(s, t + 0.4, [("b_log", 4)])
    s.chat(t + 0.4, "Collected: Oak Log x4", "#ffffff")
    t = runto(s, "red", t + 0.5, 8.2, speed=7)
    s.act("red", t + 0.05, "place", 0.3)
    s.place(t + 0.15, 9, 0, "crafting", dur=0.2)
    s.chat(t + 0.2, "Crafted: Planks, Sticks, Crafting Table", "#ffffff")
    te = craft(s, "red", t + 0.5, (9, 0), ["b_log", "b_planks", "stick"], "wood_pickaxe", gain=1.0)
    s.hold("red", te, "wood_pickaxe")
    hud(s, te, [("wood_pickaxe", 1), ("b_planks", 5), ("stick", 2)])
    s.chat(te, "Crafted: Wooden Pickaxe", "#ffffff")
    return te + 0.3


def dig(s, t0):
    """staircase down to the iron vein (9 steps, accelerating), mine three iron ores, smelt, craft bucket + iron pickaxe"""
    s.cam(t0, 15, 0.5, 14, wp=9, cut=True)
    s.teleport("red", t0, 14.0, 0, face=1)
    t = t0 + 0.2
    s.set_bg(t0, "sky")
    for i in range(9):
        per = 0.62 - 0.035 * i
        d1 = per * 0.32
        for (cx, cy) in ((15 + i, -1 - i), (15 + i, -i)):
            if s.cell_at(cx, cy, t) is not None:
                s.act("red", t, "mine", d1, rate=2.5)
                s.brk(t, cx, cy, dur=d1, vol=0.7)
                t += d1
        s.go("red", t, per * 0.36, 15 + i + 0.5, -1 - i, mode="walk", steps=False)
        t += per * 0.36
        if i == 1:
            s.set_bg(t, "cave")
        if i == 4:
            s.hold("red", t, "stone_pickaxe")
            hud(s, t, [("stone_pickaxe", 1), ("b_cobble", 12), ("stick", 2)])
            s.chat(t, "Crafted: Stone Pickaxe", "#ffffff")
    # iron ore x3
    t += 0.1
    for i, x in enumerate((24, 25, 26)):
        s.act("red", t, "mine", 0.3, rate=3)
        s.brk(t, x, -9, dur=0.3)
        did = s.drop(t + 0.3, "raw_iron", x + 0.5, -8.5, x + 0.2, -8.95, fly=0.35, hop=0.8)
        s.pickup(t + 0.7, did, "red")
        t += 0.32
        s.go("red", t, 0.22, x + 0.5, -9, mode="walk", steps=False)
        t += 0.2
    s.burst(t, "xp", 26.5, -8, n=6, seed=17)
    s.chat(t, "Collected: Raw Iron x3", "#ffffff")
    s.follow("red", t0, t, 13, dy=0.6, tau=0.3, cut=True)
    # furnace + smelting
    s.cam(t, 28.5, -7.6, 12, wp=9)
    t = runto(s, "red", t, 27.3, speed=6, mode="walk")
    s.act("red", t, "place", 0.3)
    s.place(t + 0.1, 28, -9, "furnace", dur=0.2)
    for k in range(3):
        s.proj(t + 0.5 + 0.1 * k, "raw_iron", 27.6, -7.8, 28.5, -8.4, 0.3, arc=0.8, size=0.45)
    ts = t + 0.9
    s.pop(ts, 28, -9)
    s.place(ts, 28, -9, "furnace_on", dur=0)
    s.snd(ts, "block.furnace.fire_crackle", 0.6, prio=1)
    s.snd(ts + 0.6, "block.furnace.fire_crackle", 0.5, prio=1)
    s.burst(ts + 0.2, "poof", 28.5, -7.9, n=5, r=0.5, seed=3)
    s.chat(ts, "Smelting: Iron Ingot x3", "#ffffff")
    ids = []
    for k in range(3):
        td = ts + 0.9 + 0.22 * k
        did = s.drop(td, "iron", 28.5, -8.4, 27.4 + 0.3 * k, -8.95, fly=0.4, hop=1.2)
        s.pickup(td + 0.5, did, "red")
        ids.append(did)
    tc = ts + 2.0
    s.syn(tc, "ding", 0.25, prio=1, freq=1318, dur=0.5)
    tc = craft(s, "red", tc, (28, -9), ["iron", "iron", "iron"], "bucket", gain=0.9)
    s.chat(tc, "Crafted: Bucket, Iron Pickaxe, Flint and Steel", "#ffffff")
    s.hold("red", tc, "bucket")
    hud(s, tc, [("iron_pickaxe", 1), ("bucket", 1), ("flint_steel", 1), ("b_cobble", 12)], sel=1)
    s.toast(tc + 0.1, "Acquire Hardware", item="iron", dur=3.0)
    return tc + 0.5


def lava(s, t0):
    """water bucket on the lava slab -> obsidian column by column, mine all 10 blocks with the diamond pickaxe"""
    s.cam(t0, 33.5, -7.4, 15, wp=10, cut=True)
    t = runto(s, "red", t0, 29.2, speed=8)
    s.act("red", t, "place", 0.3)
    s.snd(t + 0.1, "item.bucket.fill", 0.6, prio=1)
    s.hold("red", t + 0.4, "bucket_water")
    hud(s, t + 0.4, [("iron_pickaxe", 1), ("bucket_water", 1), ("flint_steel", 1), ("b_cobble", 12)], sel=1)
    t = runto(s, "red", t + 0.5, 32.4, speed=7)
    s.chat(t, "Lava cast: water on lava makes obsidian", "#aaaaaa")
    for i, x in enumerate(range(33, 38)):
        tp = t + 0.25 * i
        s.act("red", tp, "place", 0.25)
        s.place(tp + 0.1, x, -7, "water", dur=0.12, sound=False)
        s.snd(tp + 0.1, "item.bucket.empty", 0.35, prio=1)
        for y in (-9, -8):
            s.pop(tp + 0.3, x, y)
            s.place(tp + 0.3, x, y, "obsidian", dur=0.1, sound=False)
        s.pop(tp + 0.32, x, -7)
        s.snd(tp + 0.3, "block.lava.extinguish", 0.5, prio=1, pitch=0.8 + 0.05 * i)
        s.burst(tp + 0.3, "poof", x + 0.5, -8, n=6, r=0.7, seed=5 + i)
    t = t + 0.25 * 5 + 0.5
    s.hold("red", t, "diamond_pickaxe")
    hud(s, t, [("diamond_pickaxe", 1), ("bucket", 1), ("flint_steel", 1), ("b_cobble", 12)], sel=0)
    s.chat(t, "Crafted: Diamond Pickaxe (3 diamonds)", "#55ffff")
    for i, x in enumerate(range(33, 38)):
        for y in (-9, -8):
            s.act("red", t, "mine", 0.2, rate=4)
            s.brk(t, x, y, dur=0.2, vol=0.8)
            did = s.drop(t + 0.2, "b_obsidian", x + 0.5, y + 0.5, x + 0.3, -8.95, fly=0.3, hop=0.6)
            s.pickup(t + 0.55, did, "red")
            t += 0.2
        if i < 4:
            t = runto(s, "red", t, 33.6 + i, speed=7, mode="walk")
    hud(s, t, [("diamond_pickaxe", 1), ("bucket", 1), ("flint_steel", 1), ("b_obsidian", 10)], sel=0)
    s.chat(t, "Collected: Obsidian x10", "#ffffff")
    s.follow("red", t0 + 0.6, t, 15, dx=2.0, dy=0.5, tau=0.4)
    return t + 0.3


def portal(s, t0):
    """10 obsidian blocks form the frame (accelerating pops), flint and steel, the portal fills, RED steps in front of it"""
    s.cam(t0, 40.5, -6.8, 14, wp=9, cut=True)
    s.go("red", t0, 0.01, 38.4, -9, mode="stand", face=1, steps=False)
    s.hold("red", t0, "b_obsidian")
    order = [(41, -9), (42, -9), (40, -8), (40, -7), (40, -6), (43, -8), (43, -7), (43, -6), (41, -5), (42, -5)]
    t = t0 + 0.2
    for i, (x, y) in enumerate(order):
        gap = 0.26 - 0.17 * (i / 9)
        s.act("red", t, "place", gap * 0.9)
        s.place(t + gap * 0.3, x, y, "obsidian", pitch=0.85 + 0.55 * i / 9)
        if y >= -6:
            s.go("red", t, gap, s.pos("red", t)[0], -9, mode="jump", arc=0.9, steps=False)
        t += gap
    s.follow("red", t0, t + 2.2, 14, dx=1.5, dy=1.5, tau=0.5)
    s.chat(t, "Nether portal frame: 10 obsidian", "#aaaaaa")
    t += 0.3
    s.hold("red", t, "flint_steel")
    hud(s, t, [("diamond_pickaxe", 1), ("bucket", 1), ("flint_steel", 1), None], sel=2)
    s.act("red", t, "place", 0.4)
    s.snd(t + 0.15, "item.flintandsteel.use", 0.7, prio=2)
    s.burst(t + 0.2, "spark", 41.6, -8.8, n=10, color="#ffb347", r=1.0)
    for k, (x, y) in enumerate([(41, -8), (42, -8), (41, -7), (42, -7), (41, -6), (42, -6)]):
        s.place(t + 0.45 + 0.1 * k, x, y, "portal", dur=0.25, sound=False)
    s.snd(t + 0.45, "block.portal.trigger", 0.8, prio=2)
    s.flash(t + 0.45, 0.15, 0.35, "#c58cff")
    s.burst(t + 0.9, "spark", 41.6, -7.5, n=14, color="#b266ff", r=1.3)
    t += 1.3
    t = runto(s, "red", t, 41.5, speed=4, mode="walk")
    s.fade(t - 0.1, 0.5, out=True, hold=0.2, rgb="120,40,200")
    s.snd(t, "block.portal.travel", 0.7, prio=2)
    splits(s, t, [("Overworld", "03:35", "#55ff55"), ("Nether", "--:--", "#aaaaaa"), ("Stronghold", "--:--", "#aaaaaa"), ("The End", "--:--", "#aaaaaa")])
    s.toast(t, "We Need to Go Deeper", item="b_obsidian", dur=3.0)
    return t + 0.7


def nether(s, t0):
    """arrive, bridge over the lava gap with cobblestone, blaze: dodge two fireballs and hit the third back, enderman pearls, craft 12 eyes"""
    s.set_bg(t0, "nether")
    s.fade(t0, 0.4, out=False, rgb="120,40,200")
    s.teleport("red", t0, 106.0, 0, face=1)
    s.hold("red", t0, "diamond_sword")
    hud(s, t0, [("diamond_sword", 1), ("b_cobble", 32), ("bucket", 1), ("flint_steel", 1)], sel=0)
    s.cam(t0, 108, 1.4, 16, wp=10, cut=True)
    s.snd(t0, "block.portal.ambient", 0.4, prio=0)
    t = runto(s, "red", t0 + 0.3, 117.4, speed=9)
    s.streaks(t0 + 0.4, 0.9, dir=-1, n=14)
    s.hold("red", t, "b_cobble")
    t = bridge_ramp(s, "red", t, 125.4, "cobble", 0.3, 0.18)
    s.chat(t, "Bridged the lava gap", "#aaaaaa")
    s.hold("red", t, "diamond_sword")
    t = runto(s, "red", t + 0.1, 130.2, speed=9)
    s.follow("red", t0 + 0.3, t, 15, dx=2.5, dy=DY, tau=0.4)
    # --- blaze
    s.mob("blaze", "blaze", t - 0.2, 137, 2.6, face=-1)
    s.mpath("blaze", [[t - 0.2, 137, 2.6, -1], [t + 12, 137, 2.6, -1]])
    s.cam(t, 133.5, 1.8, 14, wp=10)
    rx, _ = s.pos("red", t)
    for k, ts in enumerate((t + 0.6, t + 1.9, t + 3.2)):
        s.mact("blaze", ts - 0.1, "shoot", 0.5)
        s.snd(ts, "entity.blaze.shoot", 0.7, prio=2)
        s.proj(ts, "fireball", 136.2, 2.9, rx, 1.2, 0.85, arc=0.3, spin=True, size=0.7, trail="#ffa030")
        if k < 2:
            s.go("red", ts + 0.85 - 0.3, 0.6, rx, 0, mode="jump", arc=1.9, face=1, steps=False)
        else:
            th = ts + 0.85
            s.act("red", th - 0.15, "swing", 0.3)
            s.snd(th, "item.shield.block", 0.6, prio=2)
            s.burst(th, "spark", rx + 0.5, 1.3, n=10, color="#ffb347", r=1.2)
            s.proj(th, "fireball", rx + 0.4, 1.3, 136.4, 2.8, 0.45, arc=0.1, spin=True, size=0.8, trail="#ffa030")
            tb = th + 0.45
            s.explode(tb, 136.6, 2.8, size=1.6, big=False, seed=9, flash=False)
            s.mact("blaze", tb, "hurt", 0.4)
            s.snd(tb + 0.05, "entity.blaze.hurt", 0.7, prio=2)
            td = tb + 0.9
            s.mact("blaze", td, "hurt", 0.4)
            s.go("red", td - 0.55, 0.55, 134.4, 0, mode="jump", arc=2.6, steps=False)
            s.act("red", td - 0.15, "swing", 0.3)
            s.snd(td, "entity.player.attack.strong", 0.6, prio=2)
            s.snd(td + 0.05, "entity.blaze.death", 0.8, prio=2)
            s.burst(td + 0.1, "poof", 137.5, 2.8, n=10, r=1.4, seed=21)
            s.burst(td + 0.1, "explode", 137.5, 2.8, size=1.4, big=False, seed=22)
            mobs = [e for e in s.events if e["type"] == "mob" and e["id"] == "blaze"][0]
            mobs["gone"] = td + 0.15
            rods = [s.drop(td + 0.15, "blaze_rod", 137.5, 2.8, 135.6 + 0.8 * i, 0.05, fly=0.7, hop=1.5) for i in range(2)]
            for i, did in enumerate(rods):
                s.pickup(td + 1.1 + 0.2 * i, did, "red")
            s.chat(td + 1.1, "Collected: Blaze Rod x2", "#ffffff")
            t = td + 1.3
    t = runto(s, "red", t, 143.0, speed=9)
    s.cam(t, 147, 1.6, 12, wp=8, cut=True)
    # --- enderman: hit it three times, it teleports twice, then it drops the pearls
    t1 = t + 0.5
    tp1 = t1 + 1.2
    t2 = tp1 + 0.8
    tp2 = t2 + 0.9
    t3 = tp2 + 0.8
    s.mob("ender", "enderman", t - 0.3, 149, 0, face=-1)
    s.mpath("ender", [[t - 0.3, 149, 0, -1], [tp1, 149, 0, -1], [tp1, 153.5, 0, -1], [tp2, 153.5, 0, -1], [tp2, 146.5, 0, 1], [t3 + 12, 146.5, 0, 1]])
    s.go("red", t1 - 0.3, 0.3, 147.6, 0, mode="run", face=1)
    s.act("red", t1 - 0.1, "swing", 0.3)
    s.mact("ender", t1, "hurt", 0.4)
    s.snd(t1, "entity.player.attack.strong", 0.6, prio=2)
    s.snd(t1 + 0.05, "entity.enderman.hurt", 0.7, prio=2)
    s.mact("ender", t1 + 0.4, "scream", 0.7)
    s.snd(t1 + 0.45, "entity.enderman.scream", 0.5, prio=1)
    s.burst(tp1, "poof", 149.4, 1.4, n=10, r=1.0, seed=31)
    s.burst(tp1, "poof", 153.9, 1.4, n=10, r=1.0, seed=32)
    s.snd(tp1, "entity.enderman.teleport", 0.8, prio=2)
    s.go("red", tp1 + 0.1, 0.6, 152.1, 0, mode="run", face=1)
    s.act("red", t2 - 0.1, "swing", 0.3)
    s.mact("ender", t2, "hurt", 0.4)
    s.snd(t2, "entity.player.attack.crit", 0.6, prio=2)
    s.snd(t2 + 0.05, "entity.enderman.hurt", 0.7, prio=2)
    s.burst(tp2, "poof", 153.9, 1.4, n=10, r=1.0, seed=33)
    s.burst(tp2, "poof", 146.9, 1.4, n=10, r=1.0, seed=34)
    s.snd(tp2, "entity.enderman.teleport", 0.8, prio=2)
    s.go("red", tp2 + 0.1, 0.6, 147.9, 0, mode="run", face=-1)
    s.act("red", t3 - 0.1, "swing", 0.3)
    s.mact("ender", t3, "die", 0.5)
    s.snd(t3, "entity.player.attack.strong", 0.6, prio=2)
    s.snd(t3 + 0.1, "entity.enderman.death", 0.8, prio=2)
    s.burst(t3 + 0.4, "poof", 146.9, 1.4, n=12, r=1.2, seed=35)
    em = [e for e in s.events if e["type"] == "mob" and e["id"] == "ender"][0]
    em["gone"] = t3 + 0.45
    pearls = [s.drop(t3 + 0.45, "pearl", 146.9, 1.0, 146.4 + 0.9 * i, 0.05, fly=0.6, hop=1.4) for i in range(2)]
    for i, did in enumerate(pearls):
        s.pickup(t3 + 1.3 + 0.2 * i, did, "red")
    s.chat(t3 + 1.3, "Collected: Ender Pearl x2", "#ffffff")
    t = t3 + 1.9
    # --- craft 12 eyes of ender (blaze powder + pearl)
    s.cam(t, 147.2, 1.4, 11, wp=8)
    s.act("red", t, "place", 0.3)
    for k in range(4):
        s.proj(t + 0.1 * k, "blaze_rod" if k % 2 else "pearl", 147.6, 1.2, 148.0, 1.8, 0.3, arc=0.8, size=0.5)
    s.snd(t + 0.7, "ui.button.click", 0.5, prio=1)
    s.flash(t + 0.75, 0.12, 0.4, "#9dffb0")
    s.syn(t + 0.75, "ding", 0.3, prio=2, freq=1568, dur=0.6)
    s.hold("red", t + 0.8, "eye")
    hud(s, t + 0.8, [("diamond_sword", 1), ("b_cobble", 20), ("eye", 12), ("bucket", 1)], sel=2)
    s.chat(t + 0.8, "Crafted: Eye of Ender x12", "#55ff55")
    s.toast(t + 0.9, "Eye Spy", item="eye", dur=3.0)
    splits(s, t + 0.9, [("Overworld", "03:35", "#55ff55"), ("Nether", "08:20", "#55ff55"), ("Stronghold", "--:--", "#aaaaaa"), ("The End", "--:--", "#aaaaaa")])
    s.fade(t + 1.7, 0.4, out=True, hold=0.2, rgb="120,40,200")
    s.snd(t + 1.7, "block.portal.travel", 0.6, prio=2)
    return t + 2.4


def stronghold(s, t0):
    """throw two eyes over the plain, one dives into the ground, dig down, fill five portal frames with eyes, the End portal ignites"""
    s.set_bg(t0, "sky")
    s.fade(t0, 0.4, out=False, rgb="120,40,200")
    s.teleport("red", t0, 172.0, 0, face=1)
    s.hold("red", t0, "eye")
    s.cam(t0, 176, 2.2, 20, wp=12, cut=True)
    t = t0 + 0.3
    s.act("red", t, "throw", 0.4)
    s.snd(t + 0.1, "entity.ender_eye.launch", 0.7, prio=2)
    s.proj(t + 0.1, "eye", 172.8, 1.6, 181.0, 5.5, 1.1, arc=5.0, size=0.55, spin=True)
    s.snd(t + 1.2, "entity.ender_eye.death", 0.6, prio=1)
    s.burst(t + 1.2, "poof", 181.0, 5.5, n=6, r=0.6, seed=41)
    t = runto(s, "red", t + 0.6, 180.2, speed=8)
    s.follow("red", t0 + 0.3, t, 20, dx=3.0, dy=DY, tau=0.5)
    s.act("red", t + 0.1, "throw", 0.4)
    s.snd(t + 0.2, "entity.ender_eye.launch", 0.7, prio=2)
    s.proj(t + 0.2, "eye", 180.9, 1.6, 190.0, -1.8, 1.0, arc=3.5, size=0.55, spin=True)
    s.snd(t + 1.2, "entity.ender_eye.death", 0.6, prio=1)
    s.burst(t + 1.2, "poof", 190.0, -1.0, n=6, r=0.6, seed=42)
    s.chat(t + 1.2, "The eye dives into the ground - the stronghold is right below", "#aaaaaa")
    t = runto(s, "red", t + 0.5, 189.4, speed=8)
    t_shaft = t
    # dig the shaft x=190, y -1 .. -6 (the last cell is the stronghold ceiling)
    s.hold("red", t, "iron_pickaxe")
    t += 0.3
    s.go("red", t, 0.3, 190.5, 0, mode="walk", steps=False)
    t += 0.3
    s.set_bg(t, "cave")
    for i, y in enumerate((-1, -2, -3, -4, -5)):
        s.act("red", t, "mine", 0.22, rate=3)
        s.brk(t, 190, y, dur=0.22, vol=0.8)
        t += 0.22
        s.go("red", t, 0.16, 190.5, y, mode="fall", steps=False)
        t += 0.16
    s.go("red", t, 0.5, 190.5, -10, mode="fall", steps=False)
    s.follow("red", t_shaft - 0.4, t + 0.5, 14, dx=1.0, dy=0.3, tau=0.35)
    s.snd(t + 0.5, "entity.player.small_fall", 0.5, prio=1)
    s.burst(t + 0.5, "poof", 190.5, -10, n=8, r=0.8, seed=43)
    t += 0.7
    s.cam(t, 193, -8.0, 14, wp=9, cut=True)
    s.chat(t, "Found: Stronghold - End Portal room", "#55ff55")
    s.toast(t, "The End?", item="eye", dur=3.0)
    s.hold("red", t, "eye")
    # frames
    for x in range(192, 197):
        s.fill(x, -10, x, -10, "frame")
    s.go("red", t, 0.3, 191.2, -10, mode="walk", steps=False)
    t += 0.5
    for i, x in enumerate(range(192, 197)):
        gap = 0.4 - 0.06 * i
        s.act("red", t, "place", gap * 0.9)
        s.sprite(t + 0.1, "eye", x + 0.5, -8.62, size=0.62, bob=True, glow="rgba(60,255,120,.45)")
        s.snd(t + 0.1, "block.end_portal_frame.fill", 0.7, prio=2, pitch=0.9 + 0.07 * i)
        s.burst(t + 0.1, "spark", x + 0.5, -8.62, n=6, color="#7dff9a", r=0.6)
        t += gap
        if i < 4:
            s.go("red", t - 0.05, 0.08, 191.2 + 0.5 * (i + 1), -10, mode="walk", steps=False)
    hud(s, t, [("iron_pickaxe", 1), ("b_cobble", 20), ("eye", 7), ("bucket", 1)], sel=2)
    t += 0.2
    s.endportal(t, 192, -9, 197, -6.2)
    s.snd(t, "block.end_portal.spawn", 0.9, prio=2)
    s.flash(t, 0.25, 0.7, "#c9fff0")
    s.shake(t, 0.6, 0.12)
    s.rays(t, 1.8, 194.5, -9.5, n=7, seed=9)
    s.chat(t, "The End portal is active!", "#55ff55")
    splits(s, t, [("Overworld", "03:35", "#55ff55"), ("Nether", "08:20", "#55ff55"), ("Stronghold", "09:50", "#55ff55"), ("The End", "--:--", "#aaaaaa")])
    s.hold("red", t + 0.3, "bow")
    hud(s, t + 0.3, [("bow", 1), ("b_cobble", 20), ("bed", 4), ("arrow", 32)], sel=0)
    t += 0.8
    t = runto(s, "red", t, 193.4, speed=4, mode="walk")
    s.go("red", t, 0.6, 194.5, -9.0, mode="jump", arc=1.6, steps=False)
    s.fade(t + 0.3, 0.5, out=True, hold=0.2, rgb="255,255,255")
    return t + 1.0


def the_end(s, t0, key):
    """land on the island, shoot two crystals, the dragon swoops down, three bed bombs, the dragon dies, the timer stops"""
    s.set_bg(t0, "end")
    s.fade(t0, 0.5, out=False, rgb="255,255,255")
    s.teleport("red", t0, 320.0, 9.0, face=-1)
    s.go("red", t0, 0.8, 320.0, 0, mode="fall", steps=False)
    s.snd(t0 + 0.8, "entity.player.small_fall", 0.5, prio=1)
    s.hold("red", t0, "bow")
    s.cam(t0, 322, 3.5, 36, wp=22, cut=True)
    s.mob("c1", "crystal", t0, 312.5, 8.0)
    s.mob("c2", "crystal", t0, 330.5, 10.0)
    s.mob("c3", "crystal", t0, 346.5, 7.0)
    s.mob("dragon", "dragon", t0, 285, 13, face=1)
    s.snd(t0 + 0.6, "entity.ender_dragon.growl", 0.8, prio=2)
    for k in range(5):
        s.snd(t0 + 0.8 + 0.9 * k, "entity.ender_dragon.flap", 0.35, prio=0)
    s.chat(t0 + 0.3, "The Ender Dragon is circling above...", "#ff55ff")
    s.toast(t0 + 0.5, "The End", item="eye", dur=3.0)
    # shoot crystals 1 and 2 (arrow arcs, crystal explodes)
    t = t0 + 1.3
    kills = {}
    for (tx, ty, cid, mx) in ((312.5, 8.0, "c1", 316.0), (330.5, 10.0, "c2", 326.0)):
        t = runto(s, "red", t, mx, speed=8)
        s.act("red", t + 0.05, "throw", 0.45)
        s.snd(t + 0.25, "entity.arrow.shoot", 0.7, prio=2)
        s.proj(t + 0.25, "arrow", mx + 0.6 * (1 if tx > mx else -1), 1.4, tx, ty + 0.9, 0.7, arc=3.0, size=0.8)
        tb = t + 0.95
        s.explode(tb, tx, ty + 0.9, size=3.0, big=True, seed=int(tx), flash=True)
        c = [e for e in s.events if e["type"] == "mob" and e["id"] == cid][0]
        c["gone"] = tb
        kills[cid] = tb
        s.burst(tb, "chips", tx, ty + 0.9, block="obsidian", n=12, seed=int(tx))
        s.chat(tb, "End Crystal destroyed", "#ff55ff")
        t = tb + 0.4
    s.follow("red", t0 + 1.0, t, 30, dx=-1, dy=2.2, tau=0.6)
    # the dragon swoops down and perches
    perch = t + 1.4
    key["end_start"] = t0
    key["perch"] = perch
    s.mpath("dragon", [[t0, 285, 13, 1], [t0 + 4.4, 358, 11, 1], [t0 + 4.9, 361, 10, -1], [t - 0.4, 340, 12, -1], [perch, 329.5, 3.0, -1, 1]])
    s.mpose("dragon", t, 1, 1.4)
    s.snd(perch - 1.0, "entity.ender_dragon.growl", 0.9, prio=2)
    for k in range(3):
        s.snd(perch - 1.2 + 0.4 * k, "entity.ender_dragon.flap", 0.5, prio=1)
    s.cam(t, 324, 2.6, 30, wp=17)
    t = runto(s, "red", t, 318.0, speed=8, face=1)
    s.hold("red", t, "bed")
    hud(s, t, [("bow", 1), ("b_cobble", 20), ("bed", 4), ("arrow", 30)], sel=2)
    tb0 = perch + 0.5
    s.follow("red", t, tb0 + 4.5, 22, dx=6.0, dy=1.5, tau=0.5, wp=15)
    # bed bombs
    for k in range(3):
        tk = tb0 + 1.25 * k
        s.act("red", tk, "place", 0.35)
        s.bed(tk + 0.15, 322, 0, "red", gone=tk + 0.75)
        s.snd(tk + 0.15, "block.wool.place", 0.5, prio=1)
        s.chat(tk + 0.15, "Bed bomb!", "#ffaa00")
        te = tk + 0.8
        s.explode(te, 324.0, 0.9, size=2.6, big=True, seed=50 + k)
        s.mact("dragon", te, "hurt", 0.5)
        s.snd(te + 0.1, "entity.ender_dragon.hurt", 0.9, prio=2)
        s.shake(te, 0.6, 0.22)
    td = tb0 + 1.25 * 3 + 0.3
    key["bombs"] = tb0
    # death: white glow, shaking, light rays, xp, final explosion; the timer stops
    s.mact("dragon", td, "die", 3.4)
    s.snd(td, "entity.ender_dragon.death", 1.0, prio=3)
    s.rays(td, 3.6, 329.5, 3.0, n=10, seed=4)
    s.shake(td, 3.0, 0.1)
    for k in range(8):
        s.burst(td + 0.3 * k, "xp", 329.5 + (k % 3 - 1) * 1.2, 3.0 + k * 0.4, n=10, seed=60 + k)
        s.snd(td + 0.3 * k, "entity.experience_orb.pickup", 0.4, pitch=0.8 + 0.05 * k, prio=1)
    dm = [e for e in s.events if e["type"] == "mob" and e["id"] == "dragon"][0]
    dm["gone"] = td + 3.4
    s.explode(td + 3.4, 329.5, 3.0, size=5.5, big=True, seed=77, shake=True, flash=True)
    s.chat(td + 3.4, "The Ender Dragon has been slain!", "#ff55ff")
    s.cam(td, 326, 3.0, 26, wp=18, xp=324)
    s.cam(td + 3.4, 326, 3.0, 20, wp=14, xp=322)
    # healing beams: crystals -> dragon (until they are shot / the dragon dies)
    s.beam_mobs(t0, kills["c1"] - t0, "c1", "dragon", w=0.2)
    s.beam_mobs(t0, kills["c2"] - t0, "c2", "dragon", w=0.2)
    s.beam_mobs(t0, td - t0, "c3", "dragon", w=0.2)
    key["stop"] = td + 3.4
    return td + 3.4


def finish(s, t0):
    """advancement toast, the final time, confetti, RED cheers, end card"""
    s.hold("red", t0, None)
    hud(s, t0, [("bow", 1), ("b_cobble", 20), ("bed", 1), ("arrow", 30)], sel=0)
    s.toast(t0 + 0.4, "Free the End", item="diamond", dur=3.5)
    s.snd(t0 + 0.4, "entity.player.levelup", 0.6, prio=2)
    s.act("red", t0 + 0.2, "cheer", 3.6)
    s.title(t0 + 0.6, "SPEEDRUN COMPLETE!", 3.6, sub=f"{int(FINAL_TIME // 60):02d}:{FINAL_TIME % 60:05.2f}", color="#55ff55", k=11, y=0.26, subColor="#ffffff")
    s.burst(t0 + 0.8, "confetti", 322, 6.0, n=120, seed=14)
    s.burst(t0 + 2.4, "confetti", 326, 7.0, n=100, seed=15)
    x, _ = s.pos("red", t0)
    s.firework(t0 + 0.9, x - 2, 2.0, rise=3.4, colors=["#55ff55", "#ffffff", "#ffd23a"])
    s.firework(t0 + 1.7, x + 4, 2.0, rise=4.4, colors=["#ff55ff", "#ffffff", "#5fd1ff"])
    s.firework(t0 + 2.6, x - 4, 2.0, rise=4.0, colors=["#ffd23a", "#ff4040", "#ffffff"])
    s.cam(t0, 322, 1.6, 14, wp=8)
    s.cam(t0 + 4.0, 322, 2.4, 18, wp=11)
    splits(s, t0 + 0.4, [("Overworld", "03:35", "#55ff55"), ("Nether", "08:20", "#55ff55"), ("Stronghold", "09:50", "#55ff55"), ("The End", "11:47", "#55ff55")])
    return t0 + 4.4


def outro(s, t):
    s.title(t, "CAN YOU BEAT IT?", 2.6, sub="Comment your time!", color="#ffffff", k=12, y=0.3, subColor="#ffe45a")
    s.title(t + 2.7, "SUBSCRIBE", TOTAL - t - 2.7, sub="for more stickman speedruns", color="#ff5555", k=13, y=0.3, subColor="#ffffff")
    s.syn(t + 2.7, "ding", 0.3, prio=2, freq=1318, dur=0.8)
    s.fade(TOTAL - 0.8, 0.8, out=True, keep=True)


def _build():
    s = Story(total=TOTAL, bg="sky")
    world(s)
    s.actor("red", 2.0, 0, RED, name="RED", hold=None, face=1)
    key = {}
    s.key = key
    intro(s)
    t = wood(s, T_GO)
    key["wood_end"] = t
    t = dig(s, t + 0.3)
    key["dig_end"] = t
    t = lava(s, t + 0.2)
    key["lava_end"] = t
    t = portal(s, t + 0.2)
    key["portal_end"] = t
    t = nether(s, t + 0.2)
    key["nether_end"] = t
    t = stronghold(s, t + 0.2)
    key["stronghold_end"] = t
    t = the_end(s, t + 0.2, key)
    key["dragon_dead"] = t
    t = finish(s, t + 0.2)
    key["finish_end"] = t
    outro(s, t + 0.3)
    key["outro"] = t + 0.3
    # run timer: story time -> run seconds (rate changes between the scenes = tempo ramps)
    pts = [(0.4, 0.0), (T_GO, 0.0), (key["wood_end"], 38.0), (key["dig_end"], 150.0), (key["lava_end"], 195.0), (key["portal_end"], 215.0), (key["nether_end"], 500.0),
           (key["stronghold_end"], 590.0), (key["dragon_dead"], FINAL_TIME)]
    s.set_timer(pts, frozen=key["dragon_dead"])
    s.extra["timerHide"] = [key["finish_end"] + 0.2, TOTAL]
    return s


def build():
    s = _build()
    s.key["music_start"] = max(0.0, CHORD - s.key["dragon_dead"])
    return s


def music(total, s):
    """legionnaire.mp3 so that its last big chord lands on the dragon's death, then a soft synthesised outro under the end card"""
    start = s.key["music_start"]
    t_end = s.key["dragon_dead"] + 1.0
    main = music_segment("legionnaire.mp3", start, t_end + 0.4, fade_in=0.8, fade_out=0.5)
    n = int((total + 2.0) * A.SR)
    out = np.zeros(n, dtype=np.float32)
    out[: len(main)] = main
    outro_x = A.music_minecraft(max(1.0, total - (t_end - 0.8) + 0.6), bpm=90, seed=75)
    outro_x *= 0.05 / (np.sqrt((outro_x ** 2).mean()) + 1e-9)
    k = int(0.8 * A.SR)
    outro_x[:k] *= np.linspace(0, 1, k)
    i0 = int((t_end - 0.8) * A.SR)
    out[i0: i0 + len(outro_x)] += outro_x[: n - i0]
    return out


# ---------------------------------------------------------------------------------------------- the Short (episode 76)
def short_parts(s):
    """(story_start, story_end, speed): dragon teaser, title slam, then the whole run fast-forwarded - the timer ramps through the montage"""
    k = s.key
    return [
        (k["perch"] - 1.7, k["perch"] + 0.9, 1.0),                    # cold open: the dragon swoops down and growls
        (0.2, 1.6, 1.0),                                              # title slam
        (T_GO - 0.3, k["wood_end"], 1.7),                             # GO, tree, crafting table
        (k["wood_end"], k["dig_end"], 2.9),                           # staircase, iron, furnace, bucket
        (k["dig_end"], k["lava_end"], 2.0),                           # lava cast + obsidian
        (k["lava_end"], k["portal_end"], 1.7),                        # portal frame, flint and steel
        (k["portal_end"], k["nether_end"], 2.8),                      # nether: bridge, blaze, enderman, eyes
        (k["nether_end"], k["stronghold_end"], 2.1),                  # eyes, shaft, frames
        (k["stronghold_end"], k["bombs"] - 0.6, 2.0),                 # the End: crystals, dragon swoops
        (k["bombs"] - 0.6, k["dragon_dead"] + 1.2, 1.0),              # bed bombs, dragon dies, timer stops
        (k["dragon_dead"] + 1.2, k["outro"] + 2.4, 1.0),              # SPEEDRUN COMPLETE, end card
    ]


def music_short(total, s):
    """legionnaire.mp3 so that its last big chord lands on the dragon's death of the Short"""
    ts_v = s.to_short(s.key["dragon_dead"])[0]
    start = max(0.0, CHORD - ts_v)
    n = int((total + 2.0) * A.SR)
    seg = music_segment("legionnaire.mp3", start, min(total + 1.0, ts_v + 1.4), fade_in=0.3, fade_out=0.5)
    out = np.zeros(n, dtype=np.float32)
    out[: len(seg)] = seg
    outro_x = A.music_minecraft(max(1.0, total - ts_v - 0.6), bpm=90, seed=76)
    outro_x *= 0.05 / (np.sqrt((outro_x ** 2).mean()) + 1e-9)
    kk = int(0.5 * A.SR)
    outro_x[:kk] *= np.linspace(0, 1, kk)
    i0 = int((ts_v + 0.6) * A.SR)
    out[i0: i0 + len(outro_x)] += outro_x[: max(0, n - i0)]
    return out
