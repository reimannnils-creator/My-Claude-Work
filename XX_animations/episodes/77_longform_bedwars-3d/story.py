"""Bedwars v2: STICKMEN vs PLAYERS - ONE script for the long video (episode 77, 16:9, ~2:14) and the Short (episode 78, 9:16).

Look: real 3D Minecraft world (world3d.js: floating islands in several depth layers, fog, sun, block shading), flat Becker-style
stickmen (RED + YELLOW, no outlines) against 3D Minecraft players with skins and armour (STEVE + ALEX), soft bloom / vignette filter.
No countdown. The cut follows the music (Kevin MacLeod "Furious Freak", 127 BPM, 8-bar phrases of 15.12 s):

  0.0  quiet intro (music low-passed): map, spawns, generator, shop, defence      14.2  first hit -> title slam
 14.2  bridges, the loot chest, stand-off (ALEX sneaks past BEHIND them)           29.35 DROP -> fight 1, STEVE into the void
 44.5  ALEX attacks YELLOW at the red bed (clutch!), RED crosses to the blue base  59.6  TNT -> BLUE BED DESTROYED
 74.7  FINAL KILL STEVE, pearl home, arrows on the bridge                          89.85 breakdown (filter): RED BED DESTROYED
 104.95 re-drop: 2 v 1 against ALEX, fireball reflect, FINAL KILL                  120.07 VICTORY -> end card, filter closes
Original choreography; textures/sounds from the vanilla game files, music CC BY 4.0 (credit in UPLOAD.md).
"""
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
from stagelib import Story, filter_music  # noqa: E402
import phonk  # noqa: E402
import realphonk  # noqa: E402
import audio_lib as A  # noqa: E402
import numpy as np  # noqa: E402

RED, YEL, BLU = "#e8332a", "#f5c518", "#2f6fe8"
TRACK = "km_furious_freak.mp3"
MS = 16.0                                 # music offset: track time = video time + MS
HIT, DROP, P3, P4, P5, BRK, REDROP, VIC = 14.2, 29.35, 44.47, 59.6, 74.72, 89.85, 104.95, 120.07
TOTAL = 134.0
MUSIC_GAIN = 0.9
LOOK = {"bloom": 0.2, "vig": 0.82, "warm": "#ffd9a0", "contrast": 1.24, "sat": 1.1}   # light vignette + a bit more contrast
START = HIT - 0.12                        # the video starts on the title (no intro before it)
DY = 1.0

RED_BED, BLUE_BED = 2, 62                 # beds occupy x..x+1
SLOTS = [("wood_sword", 1), ("b_wool_red", 32), None, None, None, None]


# ---------------------------------------------------------------------------------------------- helpers
def runto(s, a, t, x, speed=8.0, mode="run", face=None):
    x0, _ = s.pos(a, t)
    d = max(0.05, abs(x - x0) / speed)
    s.go(a, t, d, x, mode=mode, face=face)
    return t + d


def strike(s, t, att, vic, kb=2.2, crit=False, reach=1.2, hp=None, big=False, dash=True):
    """attacker dashes next to the victim (arriving just before t), hits at t; victim is knocked back; hp = RED's new health"""
    vx, _ = s.pos(vic, t)
    ax0, ay = s.pos(att, t - 0.7)
    d = 1 if vx >= ax0 else -1
    if dash:
        target = vx - d * reach
        dist = abs(target - ax0)
        dur = min(0.42, max(0.12, dist / 9.0))
        s.go(att, t - 0.06 - dur, dur, target, mode="run", face=d)
    s.hit(t, att, vic, kb=kb, crit=crit)
    s.shake(t + 0.08, 0.14, 0.05 if not big else 0.13)
    if big:
        s.flash(t + 0.08, 0.1, 0.35)
        s.snd(t + 0.1, "entity.player.attack.knockback", 0.6, prio=2)
        s.burst(t + 0.08, "spark", vx, 1.1, n=14, color="#ffffff", r=1.2)
    if hp is not None:
        s.hearts(t + 0.1, hp)


def kick(s, t, att, vic, kb=2.4, up=1.2, hp=None):
    """Becker-style flying kick: attacker jumps in, leg out, victim flies"""
    vx, _ = s.pos(vic, t)
    vy = s.ground_y(vic, t)
    ax, _ = s.pos(att, t - 0.5)
    d = 1 if vx >= ax else -1
    s.go(att, t - 0.32, 0.3, vx - d * 1.0, vy, mode="jump", arc=0.5, face=d, steps=False)
    s.act(att, t - 0.2, "kick", 0.42)
    s.act(vic, t + 0.05, "hurt", 0.4)
    s.go(vic, t + 0.05, 0.55, vx + d * kb, vy, mode="knock", arc=up, face=-d, steps=False)
    s.snd(t, "entity.player.attack.knockback", 0.65, prio=2)
    s.snd(t + 0.06, "entity.player.hurt", 0.5, prio=2)
    s.burst(t + 0.05, "spark", vx - d * 0.3, vy + 0.9, n=10, color="#ffffff")
    s.shake(t + 0.05, 0.16, 0.08)
    if hp is not None:
        s.hearts(t + 0.1, hp)


def clash(s, t, a, b, push=0.9):
    """both swing at once: swords meet, big spark, both slide back"""
    ax, _ = s.pos(a, t)
    bx, _ = s.pos(b, t)
    ay, by = s.ground_y(a, t), s.ground_y(b, t)
    d = 1 if bx >= ax else -1
    s.act(a, t - 0.06, "swing", 0.28)
    s.act(b, t - 0.06, "swing", 0.28)
    s.go(a, t + 0.05, 0.35, ax - d * push, ay, mode="knock", arc=0.25, face=d, steps=False)
    s.go(b, t + 0.05, 0.35, bx + d * push, by, mode="knock", arc=0.25, face=-d, steps=False)
    s.burst(t, "spark", (ax + bx) / 2, ay + 1.2, n=22, color="#fff6c0", r=1.4)
    s.flash(t, 0.08, 0.4)
    s.shake(t, 0.22, 0.12)
    s.snd(t, "item.shield.block", 0.7, prio=2)
    s.snd(t + 0.02, "entity.player.attack.sweep", 0.6, prio=2)


def flip_over(s, a, t, x, dur=0.7, y=None, arc=2.6):
    """somersault jump to x (stickmen and players)"""
    x0, _ = s.pos(a, t)
    y0 = s.ground_y(a, t)
    d = 1 if x >= x0 else -1
    s.go(a, t, dur, x, y0 if y is None else y, mode="jump", arc=arc, face=d, steps=False)
    s.act(a, t + 0.04, "flip", dur * 0.9)
    s.snd(t, "entity.player.attack.sweep", 0.3, pitch=1.4, prio=1)
    return t + dur


def bridge_ramp(s, a, t0, x_to, block, p0, p1, z=0):
    """sneak bridge whose tempo ramps from p0 to p1 s/block (block pop + rising pitch); z = depth lane of the bridge"""
    x0, y0 = s.pos(a, t0)
    d = 1 if x_to >= x0 else -1
    n = int(abs(x_to - x0) + 0.5)
    t = t0
    for i in range(n):
        per = p0 + (p1 - p0) * (i / max(1, n - 1))
        nx = x0 + d * (i + 1)
        s.act(a, t, "place", per * 0.9)
        s.place(t + per * 0.3, int(nx // 1), int(round(y0)) - 1, block, pitch=0.9 + 0.35 * i / max(1, n - 1), z=z, vol=0.8 if not z else 0.45)
        s.go(a, t, per, nx, y0, mode="bridge", steps=False)
        t += per
    return t


def spawn(s, a, t, x, face=1):
    s.teleport(a, t, x, 0, face=face)
    s.vis(a, t, True)
    s.burst(t, "poof", x, 0.9, n=10, r=0.9, seed=int(x * 3) + 1)
    s.snd(t, "entity.enderman.teleport", 0.35, pitch=1.3, prio=1)


def void(s, a, t, drift=0.6, name=None, by=None, final=False):
    """falls into the void (the camera stays up); feed + chat"""
    s.fall_into_void(a, t, to_y=-18, dur=1.4, x_drift=drift)
    s.syn(t, "whoosh", 0.4, prio=2, dur=1.3, lo=2500, hi=300, rising=False)
    if name:
        txt = f"{name} was knocked into the void by {by}." + (" FINAL KILL!" if final else "")
        s.feed(t + 0.4, txt, "#ffaa00" if final else "#ffffff")
        s.chat(t + 0.4, txt, "#ffaa00" if final else "#aaaaaa")


def hud(s, t, slots, sel=0):
    s.hotbar(t, slots + [None] * (9 - len(slots)), sel=sel)


def sidebar(s, t, red="BED", blue="BED", left=4):
    s.sidebar(t, "BED WARS", [("", "#fff"), (f"R Red   {red}", "#ff5555"), (f"B Blue  {blue}", "#5555ff"), ("", "#fff"), (f"Players left: {left}", "#aaaaaa")])


def check(t, limit, what):
    assert t <= limit + 1e-6, f"{what} overruns: {t:.2f} > {limit:.2f}"


# ---------------------------------------------------------------------------------------------- arena (several depth layers)
def island(s, x0, x1, seed, depth=5, gen=None):
    import random
    r = random.Random(seed)
    s.fill(x0, -1, x1, -1, lambda x, y: "iron_block" if x == gen else "grass", depth=1)
    s.fill(x0, -1, x1, -1, "grass", z=1, depth=depth - 1)
    s.fill(x0, -2, x1, -2, "dirt", depth=depth)
    s.fill(x0 + 1, -3, x1 - 1, -3, lambda x, y: "dirt" if r.random() < 0.75 else "coal_ore", depth=depth - 1)
    s.fill(x0 + 2, -4, x1 - 2, -4, lambda x, y: "stone" if r.random() < 0.85 else "iron_ore", depth=max(1, depth - 2))
    s.fill(x0 + 4, -5, x1 - 4, -5, "stone", depth=max(1, depth - 2))
    if x1 - x0 > 10:
        s.fill(x0 + 5, -6, x1 - 5, -6, "stone", depth=max(1, depth - 3))


def tree(s, x, z, y0=0, h=4):
    for y in range(y0, y0 + h):
        s.fill(x, y, x, y, "log", z=z)
    for dz in (-1, 0, 1):
        if z + dz < 1:
            continue
        s.fill(x - 2, y0 + h - 2, x + 2, y0 + h - 1, "leaves", z=z + dz)
        s.fill(x - 1, y0 + h, x + 1, y0 + h, "leaves", z=z + dz)


def floating(s, x0, x1, y, z, seed, gen=None):
    """small island in a layer behind the action plane (diamond / emerald generators, decoration)"""
    import random
    r = random.Random(seed)
    w = x1 - x0
    s.fill(x0, y, x1, y, "grass", z=z, depth=3)
    s.fill(x0, y - 1, x1, y - 1, "dirt", z=z, depth=3)
    s.fill(x0 + 1, y - 2, x1 - 1, y - 2, lambda a, b: "stone" if r.random() < 0.8 else "dirt", z=z, depth=2)
    if w > 4:
        s.fill(x0 + 2, y - 3, x1 - 2, y - 3, "stone", z=z + 1, depth=1)
    if gen:
        s.fill((x0 + x1) // 2, y + 1, (x0 + x1) // 2, y + 1, gen, z=z + 1)


def arena(s):
    s.terrain("islands", x0=-60, x1=130, z0=16, z1=60, y=-4, dy=16, n=30, seed=7)
    island(s, -2, 13, 4, gen=10)                           # RED base (iron generator in the floor)
    island(s, 53, 68, 5, gen=55)                           # BLUE base
    island(s, 29, 37, 6)                                   # middle
    floating(s, 17, 23, 2, 6, 11, gen="diamond_block")     # diamond islands in the second layer
    floating(s, 43, 49, 2, 6, 12, gen="diamond_block")
    floating(s, 28, 38, 5, 11, 13, gen="emerald_block")    # emerald island high in the back
    floating(s, -14, -6, -3, 8, 14)
    floating(s, 72, 80, -2, 8, 15)
    tree(s, -1, 3)
    tree(s, 67, 3)
    s.chest(-1, 33, 0)
    s.bed(-1, RED_BED, 0, "red")
    s.bed(-1, BLUE_BED, 0, "blue")
    s.villager(-1, 12, 0, name="ITEM SHOP", yaw=-24, z=2)     # one layer behind the action plane: nobody walks through them
    s.villager(-1, 54, 0, name="ITEM SHOP", yaw=24, z=2)
    # BLUE's defence is ready from the start: planks inside, wool outside, also one layer behind
    for (x, y) in [(61, 0), (64, 0), (61, 1), (62, 1), (63, 1), (64, 1)]:
        s.fill(x, y, x, y, "planks", depth=2)
    for (x, y) in [(60, 0), (65, 0), (60, 1), (65, 1)] + [(x, 2) for x in range(60, 66)]:
        s.fill(x, y, x, y, "wool_blue", depth=2)
    chest = [e for e in s.events if e["type"] == "chest"][0]
    beds = {e["color"]: e for e in s.events if e["type"] == "bed"}
    return dict(chest=chest, bed_red=beds["red"], bed_blue=beds["blue"])


RED_DEF_PLANKS = [(1, 0), (4, 0), (1, 1), (2, 1), (3, 1), (4, 1)]
RED_DEF_WOOL = [(0, 0), (5, 0), (0, 1), (5, 1)] + [(x, 2) for x in range(0, 6)]


# ---------------------------------------------------------------------------------------------- scenes
def intro(s, refs):
    """quiet, filtered intro: the map in layers, spawns, generator, shop, YELLOW builds the defence. No countdown."""
    s.fade(0, 1.4)
    s.cam(0, 30, 3.5, 92, wp=40)
    s.cam(3.0, 34, 2.8, 78, wp=34)
    sidebar(s, 1.0)
    s.chat(1.4, "Protect your bed and destroy the enemy beds.", "#ffff55")
    # RED base: the two stickmen spawn
    s.cam(3.0, 5.2, 1.2, 12, cut=True, wp=8)
    s.cam(5.6, 5.8, 1.2, 10.5, wp=7.5)
    spawn(s, "red", 3.25, 5.5, face=1)
    spawn(s, "yel", 3.6, 7.5, face=-1)
    s.act("red", 4.1, "taunt", 0.9)
    s.act("yel", 4.4, "point", 0.6)
    # BLUE base: the two players spawn
    s.cam(5.6, 59.5, 1.3, 12, cut=True, wp=8)
    s.cam(8.0, 59.0, 1.3, 10.5, wp=7.5)
    spawn(s, "steve", 5.85, 58.6, face=-1)
    spawn(s, "alex", 6.2, 57.0, face=-1)
    s.act("steve", 6.7, "swing", 0.35)
    s.act("steve", 7.15, "swing", 0.35)
    s.act("alex", 7.0, "point", 0.6)
    # generator + shop (RED), defence (YELLOW)
    drops = []
    for i in range(8):
        td = 0.6 + 1.0 * i
        rx = 10.5 + [-0.9, 0.6, -0.4, 0.9, -0.7, 0.3, -1.0, 0.7][i]
        drops.append((td, s.drop(td, "iron", 10.5, 0.4, rx, 0.05, fly=0.6, hop=1.4)))
    s.cam(8.0, 7.5, 1.3, 15, cut=True, wp=10)
    hud(s, 8.0, SLOTS[:1])
    s.hearts(8.0, 20)
    t = runto(s, "red", 8.1, 10.0, speed=7)
    for k, (td, did) in enumerate([d for d in drops if d[0] < t - 0.3][-5:]):
        s.pickup(t + 0.05 + k * 0.1, did, "red")
    s.burst(t + 0.2, "xp", 10.2, 1.0, n=6, seed=3)
    t = runto(s, "red", t + 0.55, 11.4, speed=4.5, mode="walk", face=1)
    s.snd(t + 0.1, "entity.villager.trade", 0.7, prio=2)
    s.act("red", t + 0.1, "point", 0.5)
    s.snd(t + 0.6, "entity.villager.yes", 0.7, prio=2)
    s.chat(t + 0.6, "You purchased Wool", "#55ff55")
    hud(s, t + 0.6, SLOTS[:2], sel=1)
    s.hold("red", t + 0.65, "b_wool_red")
    s.syn(t + 0.65, "ding", 0.2, prio=1, freq=1568, dur=0.4)
    # YELLOW: defence around the red bed, front layer and one behind, faster and faster
    s.hold("yel", 7.9, "b_wool_red")
    runto(s, "yel", 7.95, 6.6, speed=5, mode="walk", face=-1)
    tt = 8.4
    order = [(p, "planks") for p in RED_DEF_PLANKS] + [(p, "wool_red") for p in RED_DEF_WOOL]
    for i, ((x, y), b) in enumerate(order):
        gap = 0.26 - 0.13 * (i / (len(order) - 1))
        s.act("yel", tt, "place", gap * 0.95)
        s.place(tt + gap * 0.3, x, y, b, pitch=0.85 + 0.5 * i / (len(order) - 1), vol=0.7)
        s.place(tt + gap * 0.3 + 0.05, x, y, b, z=1, sound=False)
        tt += gap
    check(tt, HIT - 0.4, "defence")
    s.hold("yel", tt + 0.1, "iron_sword")
    # RED walks to the edge, looks at the middle; push-in, rising whoosh into the first hit
    t = runto(s, "red", 11.0, 13.4, speed=4.2, mode="walk", face=1)
    s.cam(10.6, 11.2, 1.3, 13, cut=True, wp=8)
    s.cam(12.2, 13.2, 1.4, 8.5, wp=5.5)
    s.act("red", 12.4, "point", 0.8)
    s.syn(HIT - 1.4, "whoosh", 0.45, prio=2, dur=1.4, lo=200, hi=3200, rising=True)


def title(s):
    s.cam(HIT, 33, 4.0, 66, cut=True, wp=30)
    s.cam(HIT + 2.2, 33, 3.0, 54, wp=26)
    s.title(HIT, "BED WARS", 2.4, sub="STICKMEN vs PLAYERS", color="#ffaa00", k=13, y=0.26)
    s.flash(HIT, 0.22, 0.6)
    s.shake(HIT, 0.45, 0.14)
    s.syn(HIT, "boom", 0.5, prio=2, dur=1.2)


def race(s, refs):
    """both bridges at once (split cuts), RED opens the loot chest; ALEX takes a third bridge in the BACK layer"""
    t0 = HIT + 0.25
    t_red = bridge_ramp(s, "red", t0, 28.4, "wool_red", 0.4, 0.24)
    s.hold("steve", HIT - 1.5, "b_wool_blue")
    runto(s, "steve", HIT - 1.4, 52.6, speed=6)
    t_st = bridge_ramp(s, "steve", t0 + 0.5, 38.6, "wool_blue", 0.42, 0.27)
    s.follow("red", HIT + 2.2, HIT + 4.4, 14, dx=2.5, dy=DY, cut=True, wp=8)
    s.follow("steve", HIT + 4.4, t_st, 14, dx=-2.5, dy=DY, cut=True, wp=8)
    s.streaks(HIT + 3.0, 0.9, dir=-1, n=14)
    s.syn(t0, "whoosh", 0.22, prio=1, dur=1.4, lo=300, hi=2400, rising=True)
    # RED: onto the middle island, loot chest
    t = runto(s, "red", t_red + 0.02, 32.0, speed=7)
    ch = refs["chest"]
    t_open = t + 0.25
    s.act("red", t_open - 0.3, "point", 0.4)
    ch["open"], ch["close"] = t_open, t_open + 2.4
    s.snd(t_open, "block.chest.open", 0.8, prio=2)
    s.snd(t_open + 2.4, "block.chest.close", 0.5, prio=1)
    s.flash(t_open, 0.1, 0.25, "#ffe9a0")
    s.burst(t_open, "spark", 33.5, 1.0, n=12, color="#ffe46a", r=1.3)
    loot = [("diamond_sword", 31.2, 1.9), ("b_tnt", 30.6, 1.5), ("apple", 31.7, 1.6), ("pearl", 30.2, 1.7)]
    ids = [s.drop(t_open + 0.05 * k, it, 33.5, 1.0, rx, 0.05, fly=0.65, hop=hp) for k, (it, rx, hp) in enumerate(loot)]
    s.syn(t_open + 0.1, "sparkle", 0.3, prio=2, base=1568.0, n=6, step=0.05)
    s.chat(t_open + 0.2, "Loot chest opened!", "#ffaa00")
    s.cam(t_red - 0.3, 31.5, 1.3, 11, cut=True, wp=7)
    tp = t_open + 0.85
    s.go("red", tp - 0.1, 0.35, 30.9, mode="walk", face=-1)
    for k, did in enumerate(ids):
        s.pickup(tp + 0.25 + k * 0.18, did, "red")
    s.burst(tp + 0.3, "xp", 30.9, 1.0, n=7, seed=8)
    s.hold("red", tp + 0.35, "diamond_sword")
    hud(s, tp + 0.35, [("diamond_sword", 1), ("b_wool_red", 17), ("b_tnt", 2), ("apple", 1), None, ("pearl", 1)], sel=0)
    s.syn(tp + 0.35, "ding", 0.3, prio=2, freq=1568, dur=0.5)
    s.chat(tp + 0.35, "You found a Diamond Sword!", "#55ffff")
    s.go("red", tp + 0.8, 0.4, 31.6, mode="walk", face=1)
    # STEVE: jumps the last gap onto the middle island
    s.hold("steve", t_st + 0.05, "iron_sword")
    s.go("steve", t_st + 0.05, 0.6, 37.3, 0, mode="jump", arc=1.6, steps=False)
    s.snd(t_st + 0.65, "block.grass.break", 0.3, prio=1)
    t_s = runto(s, "steve", t_st + 0.75, 35.4, speed=5, mode="walk", face=-1)
    check(max(tp + 1.2, t_s), 23.3, "race")
    # ALEX: buys, then bridges in the back lane (z = 3) towards the red base - she passes BEHIND the stand-off
    runto(s, "alex", 15.2, 55.2, speed=4, mode="walk")
    s.act("alex", 15.8, "point", 0.5)
    s.hold("alex", 16.3, "b_wool_blue")
    s.zmove("alex", 20.6, 3, 0.4)
    runto(s, "alex", 21.0, 52.6, speed=6)
    ta = bridge_ramp(s, "alex", 22.0, 38.6, "wool_blue", 0.42, 0.36, z=3)
    ta = runto(s, "alex", ta + 0.05, 28.6, speed=5.5, mode="sneak")
    ta = bridge_ramp(s, "alex", ta + 0.1, 13.6, "wool_blue", 0.44, 0.38, z=3)
    s.key["alex_at_red"] = ta
    return tp


def standoff(s):
    """push-ins on both, close-ups, the music drops out - and ALEX sneaks past in the back"""
    t = 23.3
    s.cam(t, 33.5, 1.3, 13, cut=True, wp=8)
    s.cam(t + 1.3, 33.5, 1.3, 11, wp=7)
    s.cam(t + 1.4, 31.9, 1.5, 5.5, cut=True, wp=4.2)              # close-up RED
    s.act("red", t + 1.55, "taunt", 1.0)
    s.cam(t + 2.7, 35.1, 1.5, 5.5, cut=True, wp=4.2)              # close-up STEVE (3D)
    s.act("steve", t + 2.9, "swing", 0.4)
    s.cam(t + 4.0, 33.5, 1.2, 12, cut=True, wp=8)                 # two-shot: ALEX crosses the middle island behind them
    s.cam(DROP - 0.1, 33.5, 1.2, 9.5, wp=6.5)
    s.act("red", DROP - 1.0, "crouch", 0.9)
    s.act("steve", DROP - 1.0, "crouch", 0.9)
    s.syn(DROP - 0.9, "whoosh", 0.4, prio=2, dur=0.9, lo=300, hi=3500, rising=True)


def fight1(s):
    """DROP: RED vs STEVE on the middle island - clash, flip, kick, combo, uppercut into the void"""
    f = DROP
    s.go("red", f - 0.25, 0.22, 32.9, mode="run", face=1)
    s.go("steve", f - 0.25, 0.22, 34.1, mode="run", face=-1)
    clash(s, f, "red", "steve")
    s.cam(f, 33.5, 1.3, 9, cut=True, wp=6)
    strike(s, f + 0.85, "steve", "red", kb=1.6, hp=16)
    sx, _ = s.pos("steve", f + 1.5)
    flip_over(s, "red", f + 1.55, sx + 1.6, dur=0.7)
    strike(s, f + 2.45, "red", "steve", kb=2.0, crit=True, dash=False)
    s.act("red", f + 3.05, "block", 0.5)
    s.act("steve", f + 3.15, "swing", 0.3)
    s.snd(f + 3.25, "item.shield.block", 0.6, prio=2)
    s.burst(f + 3.25, "spark", s.pos("red", f + 3.2)[0] - 0.4, 1.2, n=10, color="#ffffff")
    kick(s, f + 3.75, "red", "steve", kb=2.2)
    strike(s, f + 4.6, "steve", "red", kb=2.2, hp=10, big=True)
    s.streaks(f + 4.7, 0.5, dir=1, n=10)
    rx, _ = s.pos("red", f + 5.3)
    s.go("red", f + 5.35, 0.35, rx + 0.6, mode="run", face=1)
    for k, dt in enumerate((5.9, 6.35, 6.8)):
        strike(s, f + dt, "red", "steve", kb=1.0, crit=(k == 2), hp=None)
    s.act("steve", f + 7.5, "swing", 0.3)
    s.act("red", f + 7.4, "crouch", 0.45)
    s.snd(f + 7.6, "entity.player.attack.weak", 0.5, prio=1)
    t_up = f + 8.1
    strike(s, t_up, "red", "steve", kb=4.6, crit=True, big=True)
    s.title(t_up + 0.1, "", 0.1)
    void(s, "steve", t_up + 0.62, drift=0.8, name="STEVE", by="RED")
    s.follow(("red", "steve"), f + 0.4, t_up + 0.5, 11, dy=DY, tau=0.35, wp=6.5)
    s.cam(t_up + 0.55, 36.0, 0.5, 12, cut=True, wp=8)
    s.cam(t_up + 1.6, 35.6, 0.2, 13, wp=8.5)
    tr = t_up + 2.0
    s.act("red", tr, "taunt", 1.0)
    rx, _ = s.pos("red", tr)
    s.cam(tr, rx, 1.4, 7, cut=True, wp=5)
    s.cam(tr + 1.3, rx, 1.4, 6, wp=4.5)
    check(tr + 1.3, 41.0, "fight1")
    # STEVE respawns at his base (his bed is still there), buys fireballs
    spawn(s, "steve", 42.4, 58.0, face=-1)
    s.cam(41.6, 57.5, 1.3, 11, cut=True, wp=7)
    s.hold("steve", 42.5, "iron_sword")
    s.act("steve", 42.9, "point", 0.5)
    s.snd(43.0, "entity.villager.yes", 0.6, prio=1)
    s.hold("steve", 43.2, "fireball")


def yellow_vs_alex(s, refs):
    """ALEX reaches the red base in the back lane, steps forward and attacks YELLOW; uppercut onto the roof, flip kick back, she starts on the wool"""
    ta = s.key["alex_at_red"]
    check(ta, 40.3, "alex bridge")
    runto(s, "alex", ta + 0.05, 11.2, speed=3.0, mode="sneak")
    s.cam(40.3, 9.0, 1.3, 15, cut=True, wp=9)
    s.cam(43.6, 9.5, 1.3, 13, wp=8)
    s.go("yel", 40.0, 0.5, 9.0, mode="walk", face=-1)
    s.go("yel", 43.9, 0.05, 9.0, mode="stand", face=1, steps=False)
    s.act("yel", 44.0, "shock", 0.5)
    s.hold("alex", P3 - 0.4, "diamond_sword")
    s.zmove("alex", P3 - 0.35, 0, 0.35)
    s.go("alex", P3 - 0.35, 0.35, 10.4, mode="run", face=-1)
    strike(s, P3 + 0.05, "alex", "yel", kb=2.0, dash=False, big=True)
    kick(s, P3 + 0.85, "yel", "alex", kb=1.8)
    strike(s, P3 + 1.65, "alex", "yel", kb=1.4)
    strike(s, P3 + 2.45, "yel", "alex", kb=1.6)
    # uppercut: YELLOW flies onto the roof of his own bed defence (top at y = 3)
    tu = P3 + 3.5
    yx, _ = s.pos("yel", tu - 0.7)
    s.go("alex", tu - 0.45, 0.35, yx + 1.2, mode="run", face=-1)
    s.act("alex", tu - 0.05, "swing", 0.3)
    s.act("yel", tu + 0.08, "hurt", 0.4)
    s.go("yel", tu + 0.08, 0.75, 3.0, 3.0, mode="knock", arc=2.2, face=1, steps=False)
    s.snd(tu + 0.03, "entity.player.attack.crit", 0.6, prio=2)
    s.snd(tu + 0.09, "entity.player.hurt", 0.5, prio=2)
    s.burst(tu + 0.08, "spark", yx + 0.4, 1.2, n=14, color="#ffffff", r=1.2)
    s.shake(tu + 0.08, 0.2, 0.12)
    s.go("yel", tu + 0.85, 0.05, 3.0, 3.0, mode="stand", face=1, steps=False)
    s.act("yel", tu + 1.0, "crouch", 0.4)
    s.follow(("yel", "alex"), P3 - 0.2, tu + 1.0, 12, dy=1.0, tau=0.3, wp=7.5)
    s.cam(tu + 0.9, 5.5, 2.4, 11, wp=7)
    ax, _ = s.pos("alex", tu + 1.4)
    tj = tu + 1.45
    s.go("yel", tj, 0.6, ax - 1.1, 0, mode="jump", arc=1.2, face=1, steps=False)
    s.act("yel", tj + 0.03, "flip", 0.45)
    s.act("yel", tj + 0.42, "kick", 0.4)
    s.act("alex", tj + 0.62, "hurt", 0.4)
    s.go("alex", tj + 0.62, 0.55, ax + 2.4, 0, mode="knock", arc=1.3, face=-1, steps=False)
    s.snd(tj + 0.6, "entity.player.attack.knockback", 0.65, prio=2)
    s.burst(tj + 0.62, "spark", ax - 0.3, 1.0, n=12, color="#ffffff")
    s.shake(tj + 0.62, 0.2, 0.1)
    # ALEX starts to break the defence (cracks); YELLOW hits her - we leave them fighting
    tb = tj + 1.6
    s.hold("alex", tb - 0.3, "iron_axe")
    s.go("alex", tb - 0.4, 0.4, 6.3, mode="run", face=-1)
    s.act("alex", tb, "mine", 0.9, rate=3)
    s.brk(tb, 5, 1, dur=0.9)
    s.brk(tb + 0.05, 5, 1, dur=0.9, z=1, sound=False)
    strike(s, tb + 1.2, "yel", "alex", kb=0.8)
    s.cam(tj + 0.3, 8.0, 1.4, 11, cut=True, wp=7)
    return tb + 1.6


def red_crosses(s, t_from):
    """RED eats the golden apple and runs over STEVE's bridge; STEVE's fireball is reflected"""
    a = max(t_from, 51.3)
    s.hold("red", a, "apple")
    hud(s, a, [("diamond_sword", 1), ("b_wool_red", 17), ("b_tnt", 2), ("apple", 1), None, ("pearl", 1)], sel=3)
    s.act("red", a + 0.05, "eat", 1.2)
    for k in range(3):
        s.snd(a + 0.2 + 0.36 * k, "entity.generic.eat", 0.55, prio=2)
    s.hearts(a + 1.3, 20)
    s.burst(a + 1.3, "xp", s.pos("red", a)[0], 1.2, n=8, seed=21)
    s.syn(a + 1.3, "ding", 0.25, prio=2, freq=1318, dur=0.5)
    s.hold("red", a + 1.4, "diamond_sword")
    hud(s, a + 1.4, [("diamond_sword", 1), ("b_wool_red", 17), ("b_tnt", 2), None, None, ("pearl", 1)], sel=0)
    rx, _ = s.pos("red", a)
    s.cam(a - 0.1, rx, 1.4, 7.5, cut=True, wp=5)
    t = runto(s, "red", a + 1.5, 44.0, speed=9)
    s.follow("red", a + 1.5, t + 0.3, 14, dx=3.0, dy=DY, tau=0.35, cut=True, wp=8)
    s.streaks(a + 1.8, 0.9, dir=-1, n=16)
    # fireball: STEVE throws from the bridge head, RED bats it back
    runto(s, "steve", 53.0, 53.2, speed=6)
    c0 = t + 0.1
    s.act("steve", c0, "throw", 0.4)
    s.snd(c0 + 0.15, "entity.blaze.shoot", 0.6, prio=2)
    s.proj(c0 + 0.15, "fireball", 52.6, 1.3, 44.7, 1.2, 0.8, arc=0.3, spin=True, size=0.7, trail="#ffa030")
    th = c0 + 0.95
    s.act("red", th - 0.14, "swing", 0.3)
    s.snd(th, "item.shield.block", 0.6, prio=2)
    s.burst(th, "spark", 44.8, 1.2, n=12, color="#ffb347", r=1.2)
    s.proj(th, "fireball", 44.8, 1.2, 52.9, 1.0, 0.5, arc=0.2, spin=True, size=0.8, trail="#ffa030")
    s.cam(c0 - 0.1, 48.5, 1.4, 14, cut=True, wp=9)
    tb = th + 0.5
    s.explode(tb, 52.9, 1.0, size=1.8, seed=9, flash=False)
    s.act("steve", tb, "hurt", 0.5)
    s.go("steve", tb, 0.6, 55.6, 0, mode="knock", arc=1.4, face=-1, steps=False)
    s.hold("steve", tb + 0.7, "iron_sword")
    t = runto(s, "red", th + 0.3, 52.0, speed=9)
    s.follow("red", th + 0.25, P4, 13, dx=2.0, dy=DY, tau=0.35, wp=8)
    check(t, P4 - 0.2, "red crosses")


def blue_base(s, refs):
    """P4: RED storms the blue base, TNT at the wool wall, BLUE BED DESTROYED; STEVE has no bed any more"""
    f = P4
    strike(s, f + 0.3, "red", "steve", kb=1.6)
    strike(s, f + 1.05, "steve", "red", kb=1.6, hp=14)
    sx, _ = s.pos("steve", f + 1.7)
    flip_over(s, "red", f + 1.75, sx + 2.0, dur=0.7)
    s.follow(("red", "steve"), f - 0.1, f + 2.6, 12, dy=DY, tau=0.35, wp=7)
    tt = f + 2.75
    s.hold("red", tt - 0.25, "b_tnt")
    hud(s, tt - 0.25, [("diamond_sword", 1), ("b_wool_red", 17), ("b_tnt", 2), None, None, ("pearl", 1)], sel=2)
    s.go("red", tt - 0.2, 0.2, 58.4, mode="run", face=1)
    s.act("red", tt, "place", 0.3)
    te = s.tnt(tt + 0.05, 59, 0, fuse=2.4, r2=40, seed=13)
    s.cam(tt - 0.1, 60.0, 1.3, 9, cut=True, wp=6)
    s.hold("red", tt + 0.45, "diamond_sword")
    hud(s, tt + 0.45, [("diamond_sword", 1), ("b_wool_red", 17), ("b_tnt", 1), None, None, ("pearl", 1)], sel=0)
    # STEVE runs at RED - RED jumps back over him, STEVE is next to the TNT when it goes off
    s.go("steve", tt + 0.2, 0.5, 57.6, mode="run", face=1)
    sx, _ = s.pos("steve", tt + 0.8)
    flip_over(s, "red", tt + 0.75, 54.4, dur=0.75, arc=2.4)
    s.go("steve", tt + 1.0, 0.4, 58.0, mode="walk", face=-1)
    s.act("steve", tt + 1.5, "shock", 0.6)
    s.cam(tt + 0.7, 58.0, 1.6, 15, wp=9)
    refs["bed_blue"]["gone"] = te
    s.burst(te, "chips", 63.0, 0.4, block="wool_blue", n=18, seed=3)
    s.burst(te + 0.05, "chips", 62.0, 1.0, block="planks", n=16, seed=4)
    s.act("steve", te, "hurt", 0.5)
    s.go("steve", te, 0.7, 55.6, 0, mode="knock", arc=2.0, face=1, steps=False)
    s.cam(te - 0.05, 59.5, 2.2, 24, cut=True, wp=13)
    s.cam(te + 2.0, 59.5, 1.8, 20, wp=11)
    s.snd(te + 0.25, "entity.ender_dragon.growl", 0.8, prio=2)
    s.title(te + 0.3, "BED DESTROYED!", 2.6, sub="Blue team can no longer respawn!", color="#ff5555", k=11, y=0.3)
    s.chat(te + 0.3, "BED DESTRUCTION > Blue Bed was destroyed by RED!", "#ffaa00")
    sidebar(s, te + 0.3, blue="2")
    s.key["bed_blue"] = te
    # STEVE gets up, second round - fireball jump, hits
    g = te + 2.4
    s.hold("steve", g - 0.2, "iron_sword")
    strike(s, g + 0.2, "steve", "red", kb=1.4, hp=12)
    strike(s, g + 0.95, "red", "steve", kb=1.8)
    kick(s, g + 1.75, "red", "steve", kb=2.0)
    strike(s, g + 2.5, "steve", "red", kb=1.4, hp=8)
    s.follow(("red", "steve"), g - 0.2, g + 3.0, 11, dy=DY, tau=0.35, cut=True, wp=7)
    check(g + 3.0, 70.2, "blue base")


def yellow_falls(s):
    """meanwhile at the red base: ALEX breaks a gap into RED's bridge and knocks YELLOW into it"""
    t = 70.3
    s.teleport("alex", t - 0.01, 13.0, 0, face=1)
    s.teleport("yel", t - 0.01, 6.6, 0, face=1)
    s.hold("alex", t - 0.01, "iron_axe")
    s.cam(t, 12.0, 1.0, 12, cut=True, wp=7.5)
    s.chat(t, "Meanwhile at the Red base...", "#aaaaaa")
    for k, x in enumerate((14, 15, 16)):
        s.act("alex", t + 0.1 + 0.32 * k, "mine", 0.3, rate=2)
        s.brk(t + 0.1 + 0.32 * k, x, -1, dur=0.3)
    s.hold("alex", t + 1.15, "diamond_sword")
    s.go("alex", t + 1.1, 0.3, 12.2, mode="walk", face=-1)
    s.go("yel", t + 0.7, 0.5, 9.4, mode="run", face=1)
    strike(s, t + 1.5, "yel", "alex", kb=0.6)
    strike(s, t + 2.15, "alex", "yel", kb=1.2)
    ax, _ = s.pos("alex", t + 2.7)
    flip_over(s, "yel", t + 2.7, ax + 1.5, dur=0.65)                  # over her ... right next to the gap
    s.act("alex", t + 3.35, "swing", 0.3)
    s.go("alex", t + 3.2, 0.01, ax, 0, mode="stand", face=1, steps=False)
    tk = t + 3.45
    s.act("yel", tk, "hurt", 0.4)
    s.go("yel", tk, 0.45, 15.4, 0.4, mode="knock", arc=0.6, face=-1, steps=False)
    s.snd(tk - 0.05, "entity.player.attack.crit", 0.6, prio=2)
    s.snd(tk + 0.02, "entity.player.hurt", 0.5, prio=2)
    s.burst(tk, "spark", ax + 0.8, 1.1, n=12, color="#ffffff", r=1.1)
    void(s, "yel", tk + 0.45, drift=0.4, name="YELLOW", by="ALEX")
    s.follow(("yel", "alex"), t + 1.0, tk + 0.5, 11, dy=0.6, tau=0.3, wp=7)
    check(tk + 0.5, P5, "yellow falls")
    return tk + 0.45


def final_steve(s):
    """P5: FINAL KILL on STEVE, RED looks home - far away ALEX is at his bed"""
    f = P5
    s.teleport("red", f - 0.01, 55.0, 0, face=1)
    s.teleport("steve", f - 0.01, 57.0, 0, face=-1)
    s.hold("steve", f - 0.01, "iron_sword")
    strike(s, f + 0.25, "steve", "red", kb=1.4, hp=6)
    sx, _ = s.pos("steve", f + 0.9)
    flip_over(s, "red", f + 0.9, sx + 1.8, dur=0.65)
    for k, dt in enumerate((1.9, 2.35, 2.8)):
        strike(s, f + dt, "red", "steve", kb=1.1, crit=(k == 2), dash=(k == 0))
    s.go("steve", f + 3.1, 0.45, 65.6, mode="run", face=-1)
    s.go("red", f + 3.1, 0.4, 63.6, mode="run", face=1)
    kick(s, f + 3.7, "red", "steve", kb=4.4, up=1.6)
    s.grade(f + 3.8, 0.15, sat=0.6, bright=0.85, vig=0.4)
    void(s, "steve", f + 4.3, drift=1.0, name="STEVE", by="RED", final=True)
    s.grade(f + 5.2, 0.4, sat=0.0, bright=1.0, vig=0.0)
    sidebar(s, f + 4.7, blue="1", left=3)
    s.follow(("red", "steve"), f - 0.05, f + 4.4, 11, dy=DY, tau=0.32, cut=True, wp=7)
    s.cam(f + 4.4, 67.0, 0.5, 13, wp=8)
    # RED turns round; the camera pulls back over the whole map - far away ALEX is at the red bed
    s.go("red", f + 5.5, 0.01, 63.6, 0, mode="stand", face=-1, steps=False)
    s.cam(f + 5.6, 62.6, 1.5, 9, cut=True, wp=6)
    s.cam(f + 7.6, 46.0, 3.0, 80, wp=38)
    s.act("red", f + 5.8, "shock", 0.7)
    return f + 7.6


def race_home(s, refs, t_yel_dead):
    """pearl to the middle, sprint over his bridge, ALEX shoots (dodge, cut, hit), RED re-bridges her gap - and is one second too late"""
    p0 = P5 + 7.9
    s.hold("red", p0 - 0.4, "pearl")
    hud(s, p0 - 0.4, [("diamond_sword", 1), ("b_wool_red", 17), ("b_tnt", 1), None, None, ("pearl", 1)], sel=5)
    rx, _ = s.pos("red", p0)
    s.act("red", p0, "throw", 0.4)
    s.snd(p0 + 0.1, "entity.ender_pearl.throw", 0.7, prio=2)
    s.proj(p0 + 0.1, "pearl", rx - 0.5, 1.4, 36.0, 0.3, 1.3, arc=6.5, spin=True, size=0.55)
    tl = p0 + 1.4
    s.burst(tl, "poof", rx, 0.8, n=8, r=0.9, seed=31)
    s.burst(tl, "poof", 36.0, 0.8, n=8, r=0.9, seed=32)
    s.snd(tl, "entity.enderman.teleport", 0.7, prio=2)
    s.teleport("red", tl, 36.0, 0, face=-1)
    s.hold("red", tl + 0.05, "diamond_sword")
    hud(s, tl + 0.05, [("diamond_sword", 1), ("b_wool_red", 17), ("b_tnt", 1), None, None, None], sel=0)
    s.cam(p0 - 0.2, 50.0, 4.0, 34, cut=True, wp=16)
    s.cam(tl - 0.1, 40.0, 3.0, 26, lin=True, wp=14)
    # YELLOW respawns behind the bed defence
    tyr = t_yel_dead + 5.0
    spawn(s, "yel", tyr, -1.2, face=1)
    s.hold("yel", tyr + 0.05, "iron_sword")
    s.chat(tyr, "You have respawned!", "#ffff55")
    # ALEX: the first wool goes, then she takes the bow to the edge
    s.hold("alex", 79.6, "iron_axe")
    s.go("alex", 79.3, 0.4, 6.3, mode="walk", face=-1)
    s.act("alex", 79.8, "mine", 0.8, rate=3)
    s.brk(79.8, 5, 0, dur=0.8)
    s.brk(79.85, 5, 0, dur=0.8, z=1, sound=False)
    s.hold("alex", 81.5, "bow")
    runto(s, "alex", 81.4, 12.8, speed=6, mode="walk", face=1)
    # RED sprints - arrow 1 jumped, arrow 2 cut out of the air, arrow 3 hits
    t = runto(s, "red", tl + 0.15, 25.5, speed=9.5)
    s.follow("red", tl + 0.15, t, 14, dx=-3.0, dy=DY, tau=0.35, cut=True, wp=8)
    s.streaks(tl + 0.3, 1.0, dir=1, n=16)
    def shot(ts, tx, ty=1.1):
        s.act("alex", ts - 0.15, "point", 0.4)
        s.snd(ts, "entity.arrow.shoot", 0.7, prio=2)
        s.proj(ts, "arrow", 13.4, 1.3, tx, ty, 0.42, arc=0.12, size=0.8)
        return ts + 0.42
    a1 = shot(t - 0.3, 24.2)
    s.go("red", t - 0.05, 0.6, 23.6, 0, mode="jump", arc=1.9, face=-1, steps=False)
    t = runto(s, "red", t + 0.55, 21.4, speed=9.5)
    a2 = shot(t - 0.1, 21.0)
    s.stand("red", t)
    s.act("red", a2 - 0.14, "swing", 0.28)
    s.burst(a2, "spark", 20.9, 1.15, n=10, color="#ffffff")
    s.snd(a2, "item.shield.block", 0.5, prio=2)
    t = runto(s, "red", a2 + 0.1, 19.6, speed=9.5)
    a3 = shot(t - 0.25, 19.6)
    s.act("red", a3, "hurt", 0.4)
    s.snd(a3, "entity.arrow.hit_player", 0.8, prio=2)
    s.hearts(a3 + 0.05, 4)
    s.go("red", a3, 0.45, 20.9, 0, mode="knock", arc=0.7, face=-1, steps=False)
    s.grade(a3, 0.1, sat=0.6, bright=0.85, vig=0.5)
    s.grade(a3 + 0.6, 0.3, sat=0.0, bright=1.0, vig=0.0)
    s.cam(t - 0.6, 17.0, 1.3, 15, cut=True, wp=9)
    # the gap: RED bridges it again, block by block
    t = runto(s, "red", a3 + 0.6, 17.4, speed=9.5)
    s.hold("red", t - 0.1, "b_wool_red")
    hud(s, t - 0.1, [("diamond_sword", 1), ("b_wool_red", 17), ("b_tnt", 1), None, None, None], sel=1)
    t = bridge_ramp(s, "red", t, 14.4, "wool_red", 0.3, 0.26)
    s.hold("red", t, "diamond_sword")
    hud(s, t, [("diamond_sword", 1), ("b_wool_red", 14), ("b_tnt", 1), None, None, None], sel=0)
    s.cam(t - 0.95, 14.8, 1.2, 10, cut=True, wp=6.5)
    s.key["red_home"] = t
    check(t, BRK - 0.05, "race home")
    # ALEX back to the bed: YELLOW jumps the defence, she shoves him away, the planks, the bed
    s.hold("alex", 85.4, "iron_axe")
    runto(s, "alex", 85.3, 6.4, speed=7)
    s.go("yel", 85.6, 0.8, 8.0, 0, mode="jump", arc=4.2, face=1, steps=False)
    s.act("yel", 85.65, "flip", 0.7)
    strike(s, 86.8, "yel", "alex", kb=0.6)
    strike(s, 87.45, "alex", "yel", kb=2.0, big=True)
    s.act("alex", 88.0, "mine", 1.0, rate=4)
    s.brk(88.0, 4, 1, dur=0.45)
    s.brk(88.5, 4, 0, dur=0.45)
    s.brk(88.55, 4, 1, dur=0.45, z=1, sound=False)
    s.cam(87.3, 6.5, 1.3, 11, cut=True, wp=7)
    s.act("alex", 89.0, "mine", 0.97, rate=3)
    refs["bed_red"]["hit"] = 89.05
    refs["bed_red"]["gone"] = BRK + 0.12
    for k in range(3):
        s.snd(89.05 + 0.3 * k, "block.wool.hit", 0.6, prio=1)
    s.cam(88.6, 9.0, 1.3, 14, cut=True, wp=8.5)


def breakdown(s):
    """the music falls away (low-pass): RED BED DESTROYED in slow motion, the stare-down, nobody can respawn now"""
    b = BRK + 0.12
    s.burst(b, "chips", 3.0, 0.5, block="wool_red", n=26, seed=5, spread=0.6, life=2.4)
    s.burst(b, "chips", 2.5, 0.4, block="planks", n=14, seed=6, spread=0.5, life=2.4)
    s.snd(b, "block.wool.break", 0.9, pitch=0.6, prio=2)
    s.snd(b + 0.3, "entity.ender_dragon.growl", 0.7, pitch=0.7, prio=2)
    s.grade(b, 0.5, sat=0.5, bright=0.86, vig=0.45)
    s.title(b + 0.4, "BED DESTROYED!", 3.2, sub="You will no longer respawn!", color="#ff5555", k=11, y=0.3)
    s.chat(b + 0.4, "BED DESTRUCTION > Red Bed was destroyed by ALEX!", "#ffaa00")
    sidebar(s, b + 0.4, red="2", blue="1", left=3)
    s.cam(b - 0.1, 5.5, 1.3, 11, cut=True, wp=7)
    s.cam(b + 2.4, 5.8, 1.3, 9, wp=6, lin=True)
    # RED arrives - slow, too late
    s.go("red", b + 0.1, 1.6, 11.0, 0, mode="jump", arc=1.5, face=-1, steps=False)
    s.act("yel", b + 0.2, "shock", 1.4)
    s.hold("alex", b + 0.6, "diamond_sword")
    # stare-down: close-ups, slow push-ins
    t = b + 2.5
    s.go("alex", t - 0.3, 0.8, 7.4, mode="walk", face=1)
    s.go("yel", t - 0.3, 0.6, 4.6, mode="walk", face=1)
    s.cam(t, 11.0, 1.3, 7, cut=True, wp=5)                       # RED
    s.cam(t + 1.6, 11.0, 1.3, 6, wp=4.4, lin=True)
    s.act("red", t + 0.4, "shock", 0.8)
    s.cam(t + 1.7, 7.4, 1.5, 6, cut=True, wp=4.4)                # ALEX (3D close-up)
    s.cam(t + 3.4, 7.4, 1.5, 5.2, wp=3.9, lin=True)
    s.go("alex", t + 1.75, 0.01, 7.4, 0, mode="stand", face=1, steps=False)
    s.act("alex", t + 2.1, "point", 0.7)
    s.chat(t + 2.3, "<ALEX> gg ez", "#ffffff")
    s.cam(t + 3.5, 4.8, 1.3, 6.5, cut=True, wp=4.6)              # YELLOW
    s.act("yel", t + 3.6, "point", 0.9)
    s.cam(t + 5.0, 7.8, 1.6, 15, cut=True, wp=9)                 # the three of them, slow push-in
    s.cam(REDROP - 0.2, 7.8, 1.4, 10.5, wp=7, lin=True)
    s.go("yel", t + 5.2, 0.6, 5.6, mode="walk", face=1)
    s.go("red", t + 5.4, 0.9, 9.6, mode="walk", face=-1)
    s.act("red", REDROP - 2.6, "taunt", 1.0)
    s.act("red", REDROP - 1.1, "crouch", 1.0)
    s.act("yel", REDROP - 1.1, "crouch", 1.0)
    s.grade(REDROP - 1.5, 1.4, sat=0.0, bright=1.0, vig=0.0)
    s.syn(REDROP - 1.4, "whoosh", 0.5, prio=2, dur=1.4, lo=200, hi=3600, rising=True)


def final_fight(s):
    """re-drop: 2 v 1 - kick up, flip-slam, combo, ALEX pearls away, fireball reflected, double hit, FINAL KILL"""
    f = REDROP
    s.hearts(f, 4)
    kick(s, f + 0.05, "yel", "alex", kb=1.0, up=2.6)
    s.flash(f, 0.1, 0.35)
    s.shake(f, 0.35, 0.16)
    ax, _ = s.pos("alex", f + 0.55)
    flip_over(s, "red", f + 0.2, ax - 0.2, dur=0.55, arc=2.0)
    strike(s, f + 0.85, "red", "alex", kb=1.6, crit=True, big=True, dash=False)
    s.cam(f, 7.8, 1.6, 10, cut=True, wp=6.5)
    strike(s, f + 1.7, "alex", "yel", kb=1.8)
    strike(s, f + 2.45, "red", "alex", kb=1.4)
    strike(s, f + 3.2, "alex", "red", kb=1.6, hp=2, big=True)
    s.grade(f + 3.3, 0.15, sat=0.5, bright=0.85, vig=0.5)
    s.grade(f + 3.9, 0.4, sat=0.0, bright=1.0, vig=0.0)
    for k, (dt, who) in enumerate(((3.95, "yel"), (4.35, "red"), (4.75, "yel"), (5.15, "red"))):
        strike(s, f + dt, who, "alex", kb=0.9, crit=(k == 3))
    s.follow(("red", "yel", "alex"), f + 0.9, f + 5.6, 12, dy=DY, tau=0.3, wp=7.5)
    # ALEX pearls to the middle island
    p0 = f + 5.9
    s.hold("alex", p0 - 0.35, "pearl")
    ax, _ = s.pos("alex", p0)
    s.act("alex", p0, "throw", 0.4)
    s.snd(p0 + 0.1, "entity.ender_pearl.throw", 0.6, prio=2)
    s.proj(p0 + 0.1, "pearl", ax + 0.5, 1.4, 30.5, 0.3, 1.1, arc=5.0, spin=True, size=0.55)
    tl = p0 + 1.2
    s.burst(tl, "poof", ax, 0.8, n=8, r=0.9, seed=41)
    s.burst(tl, "poof", 30.5, 0.8, n=8, r=0.9, seed=42)
    s.snd(tl, "entity.enderman.teleport", 0.7, prio=2)
    s.teleport("alex", tl, 30.5, 0, face=-1)
    s.hold("alex", tl + 0.1, "fireball")
    s.cam(p0 - 0.2, 16.0, 2.6, 34, cut=True, wp=16)
    # the stickmen chase her over the bridge
    t_r = runto(s, "red", p0 + 0.5, 27.0, speed=10)
    t_y = runto(s, "yel", p0 + 0.7, 25.4, speed=10)
    s.follow(("red", "yel"), tl, t_r, 15, dx=1.5, dy=DY, tau=0.35, cut=True, wp=9)
    s.streaks(tl + 0.2, 0.9, dir=-1, n=16)
    # fireball - YELLOW reflects it
    c0 = t_r + 0.05
    s.act("alex", c0, "throw", 0.4)
    s.snd(c0 + 0.15, "entity.blaze.shoot", 0.6, prio=2)
    s.proj(c0 + 0.15, "fireball", 30.0, 1.3, 26.2, 1.2, 0.55, arc=0.25, spin=True, size=0.7, trail="#ffa030")
    th = c0 + 0.7
    s.go("yel", c0, 0.35, 26.4, mode="run", face=1)
    s.go("red", c0, 0.25, 25.2, mode="walk", face=1)
    s.act("yel", th - 0.14, "swing", 0.3)
    s.snd(th, "item.shield.block", 0.6, prio=2)
    s.burst(th, "spark", 26.8, 1.2, n=12, color="#ffb347", r=1.2)
    s.proj(th, "fireball", 26.8, 1.2, 30.4, 1.0, 0.4, arc=0.15, spin=True, size=0.8, trail="#ffa030")
    tb = th + 0.4
    s.explode(tb, 30.4, 1.0, size=1.9, seed=12, flash=False)
    s.act("alex", tb, "hurt", 0.5)
    s.go("alex", tb, 0.6, 33.2, 0, mode="knock", arc=1.6, face=-1, steps=False)
    s.hold("alex", tb + 0.7, "diamond_sword")
    s.cam(c0 - 0.1, 28.5, 1.4, 12, cut=True, wp=8)
    # last exchange on the middle island: RED ducks, YELLOW flips over him with a kick, RED's hit, pop-up kick + crit - FINAL KILL
    g = tb + 0.9
    s.go("red", g - 0.6, 0.5, 31.0, mode="run", face=1)
    s.go("yel", g - 0.5, 0.5, 30.0, mode="run", face=1)
    s.act("alex", g + 0.05, "swing", 0.3)
    s.act("red", g, "crouch", 0.45)
    s.snd(g + 0.15, "entity.player.attack.weak", 0.5, prio=1)
    ax, _ = s.pos("alex", g + 0.5)
    s.go("yel", g + 0.45, 0.5, ax - 1.0, 0, mode="jump", arc=2.0, face=1, steps=False)
    s.act("yel", g + 0.47, "flip", 0.4)
    s.act("yel", g + 0.82, "kick", 0.35)
    s.act("alex", g + 0.95, "hurt", 0.4)
    s.go("alex", g + 0.95, 0.5, ax + 1.6, 0, mode="knock", arc=1.0, face=-1, steps=False)
    s.snd(g + 0.93, "entity.player.attack.knockback", 0.6, prio=2)
    s.burst(g + 0.95, "spark", ax - 0.3, 1.0, n=12, color="#ffffff")
    strike(s, g + 1.75, "red", "alex", kb=1.0)
    tk = g + 2.5
    kick(s, tk, "yel", "alex", kb=0.5, up=1.6)
    strike(s, tk + 0.3, "red", "alex", kb=3.6, crit=True, big=True)
    s.follow(("red", "yel", "alex"), g - 0.5, tk + 0.6, 11, dy=DY, tau=0.3, wp=7)
    tv = tk + 0.3 + 0.62
    s.grade(tv, 0.2, sat=0.85, bright=0.8, vig=0.5)
    void(s, "alex", tv, drift=1.2, name="ALEX", by="RED", final=True)
    sidebar(s, tv + 0.4, red="2", blue="X", left=2)
    s.cam(tv - 0.05, 37.5, 0.0, 13, cut=True, wp=8)
    s.cam(tv + 1.3, 37.2, -0.6, 14, wp=8.5)
    check(tv + 1.3, VIC - 0.05, "final fight")
    s.key["final_kill"] = tv


def victory(s):
    t = VIC
    x = 32.6
    s.teleport("red", t - 0.02, 31.2, 0, face=1)
    s.teleport("yel", t - 0.02, 34.9, 0, face=-1)
    s.grade(t, 0.25, sat=0.0, bright=1.0, vig=0.0)
    s.title(t, "VICTORY!", 4.0, sub="Red Team wins!", color="#ffaa00", k=15, y=0.3, subColor="#ff5555")
    s.snd(t, "ui.toast.challenge_complete", 0.8, prio=2)
    s.snd(t + 0.2, "entity.player.levelup", 0.6, prio=2)
    s.flash(t, 0.25, 0.55, "#ffe9a0")
    s.act("red", t, "cheer", 4.5)
    s.act("yel", t + 0.15, "cheer", 4.3)
    s.hearts(t, 20)
    for k, (dt, dx, rise, cols) in enumerate([(0.2, -4, 3.6, ["#ff4040", "#ffd23a", "#ffffff"]), (0.7, 4, 4.6, ["#f5c518", "#ffffff", "#ff7a3a"]),
                                              (1.3, -1, 4.0, ["#ff4040", "#ffd23a", "#ff9a3a"]), (2.1, 5, 3.2, ["#ffffff", "#ffd23a"]),
                                              (2.8, -5, 4.8, ["#5fff7a", "#ffd23a", "#ffffff"]), (3.5, 1, 4.2, ["#ff4040", "#ffd23a", "#4da3ff"])]):
        s.firework(t + dt, x + dx, 2.0, rise=rise, colors=cols)
    s.burst(t + 0.4, "confetti", x, 6.0, n=120, seed=14)
    s.burst(t + 2.5, "confetti", x - 2, 7.0, n=100, seed=15)
    s.cam(t, x, 1.3, 11, cut=True, wp=7)
    s.cam(t + 4.5, x, 2.4, 16, wp=9)
    s.chat(t + 0.3, "VICTORY! Red Team won the game!", "#ffaa00")
    # end: the camera rises over the whole map, end card
    s.cam(t + 5.0, x, 2.4, 16, wp=9)
    s.cam(t + 9.5, 33, 5.0, 84, wp=40)
    e = t + 6.0
    s.title(e, "GG!", 2.4, sub="Stickmen or players - who wins next time? Comment!", color="#ffffff", k=14, y=0.3, subColor="#ffe45a")
    s.title(e + 2.6, "SUBSCRIBE", TOTAL - e - 2.6, sub="for more Minecraft animations", color="#ff5555", k=13, y=0.3, subColor="#ffffff")
    s.syn(e + 2.6, "ding", 0.3, prio=2, freq=1318, dur=0.8)
    s.fade(TOTAL - 1.4, 1.4, out=True, keep=True)


def zooms(s):
    """camera punches in on faces at the emotional beats (stickman faces are flat, the players' faces are the real skins)"""
    z, k = s.facezoom, s.key
    te = k["bed_blue"]
    z("red", HIT - 0.15, 2.1, 3.0, 2.5)               # the title slams over RED's face
    z("red", 24.75, 1.1, 3.0, 2.5)                    # stand-off
    z("steve", 26.05, 1.1, 2.8, 2.3)
    z("steve", DROP - 1.2, 1.0, 2.8, 2.3)             # last look before the drop
    z("red", DROP + 0.25, 0.7, 3.4, 2.9)              # after the first clash
    z("red", DROP + 8.1 + 2.0, 1.3, 3.0, 2.4)         # RED taunts after the void kill
    z("yel", 43.95, 0.9, 3.0, 2.5)                    # YELLOW sees ALEX
    z("alex", P3 + 0.6, 0.9, 3.0, 2.5)
    z("red", te - 2.3, 1.0, 3.0, 2.5)                 # TNT is placed
    z("steve", te + 0.4, 1.4, 3.0, 2.5)               # BED DESTROYED
    z("steve", P5 + 4.1, 0.9, 3.0, 2.5)               # kick before the final kill
    z("red", P5 + 5.7, 1.4, 3.0, 2.4)
    b = BRK + 0.12 + 2.5                              # the stare-down in the breakdown
    z("red", b + 0.15, 1.4, 3.0, 2.3)
    z("alex", b + 1.75, 1.6, 3.0, 2.3)
    z("yel", b + 3.55, 1.4, 3.0, 2.4)
    z("alex", k["final_kill"] - 0.3, 1.1, 3.0, 2.4)   # the last kill
    z("red", VIC + 0.3, 1.8, 3.0, 2.5)                # victory
    z("yel", VIC + 2.2, 1.6, 3.0, 2.5)


def build():
    s = Story(total=TOTAL, bg="sky")
    s.use_3d(LOOK)
    s.key = {}
    refs = arena(s)
    s.actor("red", 5.5, 0, RED, name="RED", hold="wood_sword", face=1, hidden=True)
    s.actor("yel", 7.5, 0, YEL, name="YELLOW", hold="wood_sword", face=-1, hidden=True)
    s.actor("steve", 58.6, 0, BLU, name="STEVE", model="player", skin="steve", armor="leather", armorColor="#3a5fd8", hold="iron_sword", face=-1, hidden=True)
    s.actor("alex", 57.0, 0, BLU, name="ALEX", model="player", skin="alex", armor="iron", hold="iron_sword", face=-1, hidden=True)
    intro(s, refs)
    title(s)
    race(s, refs)
    standoff(s)
    fight1(s)
    t = yellow_vs_alex(s, refs)
    red_crosses(s, t)
    blue_base(s, refs)
    t_yd = yellow_falls(s)
    final_steve(s)
    race_home(s, refs, t_yd)
    breakdown(s)
    final_fight(s)
    victory(s)
    zooms(s)
    s.short_map([(START, TOTAL, 1.0)])               # the long video starts on the title
    return s


def music(total, s, real=False):
    """phonk (own synthesis, pipeline/phonk.py): drops on the clash, the breakdown on RED BED DESTROYED (low-pass filtered), re-drop, outro"""
    v = lambda t: t - START                                                            # noqa: E731
    secs = [(v(HIT), v(DROP), "drive"), (v(DROP), v(P3), "full"), (v(P3), v(P4), "drive"), (v(P4), v(P5), "full"), (v(P5), v(BRK), "full"),
            (v(BRK), v(REDROP), "break"), (v(REDROP), v(VIC), "full"), (v(VIC), total + 0.5, "outro")]
    if real:                                                                           # real phonk (CC0): "Midnight Club" from a kick in its loud part
        x, kk = realphonk.cut("ap_midnight_club.mp3", 55.0, total + 0.5)
        phonk.KICKS[:] = kk
    else:
        x = phonk.track(total + 0.5, [(max(0.0, a), b, k) for a, b, k in secs])
    x = filter_music(x, [(v(BRK) + 0.1, v(REDROP) - 1.2, 0.4, 1.2), (total - 6.0, total + 1, 2.5, 0.0)], cutoff=700.0)
    fo = int(2.0 * phonk.SR)
    x[-fo:] *= np.linspace(1, 0, fo)
    return x


# ---------------------------------------------------------------------------------------------- the Short (episode 78)
def short_parts(s):
    """(story_start, story_end, speed): cold open BLUE BED DESTROYED, title, the whole game sped up between the key moments"""
    k = s.key
    tb = k["bed_blue"]
    return [
        (HIT - 0.12, HIT + 1.6, 1.0),            # title slam (the Short starts on the title)
        (HIT + 1.6, 23.3, 2.6),                  # bridges + loot chest
        (DROP - 1.0, DROP + 9.2, 1.15),          # stand-off end + fight 1 + void
        (P3 - 0.5, P3 + 6.6, 1.35),              # ALEX vs YELLOW + clutch
        (55.3, P4, 1.8),                         # fireball reflect, run to the blue base
        (P4, tb - 0.4, 1.4),                     # blue base, TNT
        (tb - 0.4, tb + 2.2, 1.0),               # explosion in full
        (P5, P5 + 5.0, 1.4),                     # FINAL KILL STEVE
        (P5 + 7.7, BRK - 0.5, 2.3),              # pearl, arrows, re-bridging
        (BRK - 0.5, BRK + 3.4, 1.0),             # RED BED DESTROYED
        (REDROP - 1.4, k["final_kill"] + 1.2, 1.25),   # final fight
        (VIC - 0.2, VIC + 4.4, 1.0),             # VICTORY
        (VIC + 8.6, VIC + 11.2, 1.0),            # SUBSCRIBE
    ]


def music_short(total, s, real=False):
    """phonk for the Short: groove from the title, the drop on the first clash, breakdown on RED BED DESTROYED, final fight, outro"""
    tsf = lambda t: s.to_short(t)[0]                                                   # noqa: E731
    tb = s.key["bed_blue"]
    b0, b1 = tsf(BRK - 0.5), tsf(BRK + 3.4)
    secs = [(0.0, tsf(DROP), "drive"), (tsf(DROP), b0, "full"), (b0, b1, "break"), (b1, tsf(VIC - 0.2), "full"), (tsf(VIC - 0.2), total + 0.5, "outro")]
    if real:
        x, kk = realphonk.cut("ap_midnight_club.mp3", 55.0, total + 0.5)
        phonk.KICKS[:] = kk
    else:
        x = phonk.track(total + 0.5, secs)
    x = filter_music(x, [(b0 + 0.1, b1 - 0.5, 0.3, 0.5), (total - 3.0, total + 1, 1.5, 0.0)], cutoff=700.0)
    fo = int(1.5 * phonk.SR)
    x[-fo:] *= np.linspace(1, 0, fo)
    return x
