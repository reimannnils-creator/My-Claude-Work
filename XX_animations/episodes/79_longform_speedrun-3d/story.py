"""Speedrun v2: SPEEDRUN RACE - STICKMAN vs PLAYER. ONE script for the long video (episode 79, 16:9, ~2:48) and the Short (episode 80, 9:16).

RED (flat Becker-style stickman) races KAI (3D Minecraft player) from spawn to the Ender Dragon, in the 3D world (world3d.js: ground with depth,
hills behind, cave back walls, nether lava sea with a fortress bridge, End island with pillars), bloom / vignette look. No countdown: the run
timer starts on the first beat. The cut follows Kevin MacLeod "Shiny Tech" (138 BPM):

   0.0  quiet intro: spawn, the challenge                         7.0  beat -> title, timer starts, both sprint (KAI in the lane behind)
   7-64 wood, staircase, iron, (KAI finds a ruined portal and is first in the Nether), lava cast, portal
  68.0  breakdown (music filtered): the Nether, bridging over lava 83.5  beat back: blaze, DUEL on the fortress bridge, KAI falls into lava
 100    enderman pearls, eyes, back through KAI's portal          112   stronghold - KAI crashes through the ceiling, both jump in
 124.0  peak: the End - crystals, dragon, KAI is flung away, bed bombs   139.2 breakdown: the dragon dies, timer stops, GG
 153.0  groove: celebration, end card, the filter closes
Original choreography; textures/sounds from the vanilla game files, music CC BY 4.0 (credit in UPLOAD.md).
"""
import pathlib
import random
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
from stagelib import Story, filter_music  # noqa: E402
import phonk  # noqa: E402
import realphonk  # noqa: E402
import audio_lib as A  # noqa: E402
import numpy as np  # noqa: E402

RED, KAIC = "#e8332a", "#55c8ff"
TRACK = "km_shiny_tech.mp3"
MS = 22.6                          # music offset (track time = video time + MS): a bar downbeat of the groove lands on BEAT
BEAT = 7.0
BRK1, BACK1, PEAK, BRK2, GROOVE = 68.0 - MS, 83.5 - MS, 124.0 - MS, 139.2 - MS, 153.0 - MS
TOTAL = round(GROOVE + 15.6, 1)
STOP = BRK2 + 3.4
START = BEAT - 0.12                # the video starts on the title (no intro before it)
SX = 40                            # the stronghold region is moved this far east (away from the Nether's background)                  # the dragon explodes, the run timer stops
MUSIC_GAIN = 0.9
LOOK = {"bloom": 0.2, "vig": 0.82, "warm": "#ffd9a0", "contrast": 1.24, "sat": 1.1}   # light vignette + a bit more contrast
DY = 1.0
FINAL_TIME = 731.4                 # 12:11.40
TIMER = [(BEAT, 0), (BRK1, 268), (BACK1, 330), (BACK1 + 16.2, 452), (BACK1 + 24.0, 575), (PEAK, 655), (STOP, FINAL_TIME)]


def fmt(sec):
    return f"{int(sec // 60):02d}:{int(sec % 60):02d}"


def run_time(t):
    for (a, ra), (b, rb) in zip(TIMER, TIMER[1:]):
        if a <= t <= b:
            return ra + (rb - ra) * (t - a) / (b - a)
    return FINAL_TIME


# ---------------------------------------------------------------------------------------------- helpers
def runto(s, a, t, x, speed=8.0, mode="run", face=None):
    x0, _ = s.pos(a, t)
    d = max(0.05, abs(x - x0) / speed)
    s.go(a, t, d, x, mode=mode, face=face)
    return t + d


def bridge_ramp(s, a, t0, x_to, block, p0, p1, vol=1.0):
    x0, y0 = s.pos(a, t0)
    d = 1 if x_to >= x0 else -1
    n = int(abs(x_to - x0) + 0.5)
    t = t0
    for i in range(n):
        per = p0 + (p1 - p0) * (i / max(1, n - 1))
        nx = x0 + d * (i + 1)
        s.act(a, t, "place", per * 0.9)
        s.place(t + per * 0.3, int(nx // 1), int(round(y0)) - 1, block, pitch=0.9 + 0.35 * i / max(1, n - 1), vol=vol)
        s.go(a, t, per, nx, y0, mode="bridge", steps=False)
        t += per
    return t


def strike(s, t, att, vic, kb=2.0, crit=False, reach=1.2, hp=None, big=False, dash=True):
    vx, _ = s.pos(vic, t)
    ax0, _ = s.pos(att, t - 0.7)
    d = 1 if vx >= ax0 else -1
    if dash:
        target = vx - d * reach
        dur = min(0.42, max(0.12, abs(target - ax0) / 9.0))
        s.go(att, t - 0.06 - dur, dur, target, mode="run", face=d)
    s.hit(t, att, vic, kb=kb, crit=crit)
    s.shake(t + 0.08, 0.14, 0.05 if not big else 0.13)
    if big:
        s.flash(t + 0.08, 0.1, 0.35)
        s.snd(t + 0.1, "entity.player.attack.knockback", 0.6, prio=2)
        s.burst(t + 0.08, "spark", vx, s.ground_y(vic, t) + 1.1, n=14, color="#ffffff", r=1.2)
    if hp is not None:
        s.hearts(t + 0.1, hp)


def kick(s, t, att, vic, kb=2.4, up=1.2, hp=None):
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
    x0, _ = s.pos(a, t)
    y0 = s.ground_y(a, t)
    d = 1 if x >= x0 else -1
    s.go(a, t, dur, x, y0 if y is None else y, mode="jump", arc=arc, face=d, steps=False)
    s.act(a, t + 0.04, "flip", dur * 0.9)
    s.snd(t, "entity.player.attack.sweep", 0.3, pitch=1.4, prio=1)
    return t + dur


def spawn(s, a, t, x, y=0, face=1):
    s.teleport(a, t, x, y, face=face)
    s.vis(a, t, True)
    s.burst(t, "poof", x, y + 0.9, n=10, r=0.9, seed=int(x * 3) % 97 + 1)
    s.snd(t, "entity.enderman.teleport", 0.35, pitch=1.3, prio=1)


def hud(s, t, slots, sel=0):
    s.hotbar(t, slots + [None] * (9 - len(slots)), sel=sel)


def splits(s, t, rows, kai):
    s.sidebar(t, "RACE", [(f"{n:<11}{v}", c) for n, v, c in rows] + [("", "#fff"), (f"KAI: {kai}", "#55c8ff")], titleColor="#55ff55")


SPL = ["Overworld", "Nether", "Stronghold", "The End"]


def split_rows(done):
    """done = {name: time}"""
    return [(n, done[n] if n in done else "--:--", "#55ff55" if n in done else "#aaaaaa") for n in SPL]


def mine(s, a, t, x, y, dur=0.3, drop=None, rate=3, vol=1.0, pick=None, z=0):
    s.act(a, t, "mine", dur, rate=rate)
    s.brk(t, x, y, dur=dur, vol=vol, z=z)
    if drop:
        did = s.drop(t + dur, drop, x + 0.5, y + 0.5, x + 0.5 + random.uniform(-0.4, 0.4), y + 0.05, fly=0.4, hop=0.9)
        if pick:
            s.pickup(t + dur + 0.38, did, a)
    return t + dur


def craft(s, a, t, table_xy, ingredients, result, count=1, gain=0.9):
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


def check(t, limit, what):
    assert t <= limit + 1e-6, f"{what} overruns: {t:.2f} > {limit:.2f}"


def tree(s, x, z, y0=0, h=4):
    for y in range(y0, y0 + h):
        s.fill(x, y, x, y, "log", z=z)
    for dz in (-1, 0, 1):
        if z + dz < 0 or (z + dz == 0 and z != 0):
            continue
        s.fill(x - 2, y0 + h - 2, x + 2, y0 + h - 1, lambda a, b: None if (a == x and z + dz == z and b < y0 + h) else "leaves", z=z + dz)
        s.fill(x - 1, y0 + h, x + 1, y0 + h, "leaves", z=z + dz)


# ---------------------------------------------------------------------------------------------- world (several depth layers)
def world(s):
    r = random.Random(7)
    X0, X1 = -14, 92
    special = {(24, -9): "iron_ore", (25, -9): "iron_ore", (26, -9): "iron_ore", (24, -10): "iron_ore", (26, -8): "diamond_ore", (26, -7): "diamond_ore",
               (29, -10): "water", (30, -10): "water"}
    for x in range(33, 38):
        for y in (-9, -8):
            special[(x, y)] = "lava"

    def front(x, y):                                             # the action plane: staircase / cave room are cut out of it
        if (x, y) in special:
            return special[(x, y)]
        if 27 <= x <= 46 and -9 <= y <= -4:
            return None
        if 74 <= x <= 77 and y == -1:
            return "lava"                                        # KAI's lava pool next to the ruined portal
        return layer(x, y)

    def layer(x, y):
        if y == -1:
            return "grass"
        if y >= -4:
            return "dirt"
        if y == -17:
            return "bedrock"
        v = r.random()
        return "iron_ore" if v < 0.02 else "coal_ore" if v < 0.06 else "stone"
    s.fill(X0, -17, X1, -1, front)
    s.fill(X0, -17, X1, -1, layer, z=1, depth=1)                 # back wall of tunnels and caves
    s.fill(X0, -6, X1, -1, layer, z=2, depth=3)
    s.terrain("hills", x0=X0 - 40, x1=80, z0=5, z1=46, y=0, rise=0.3, trees=0.05, seed=5)
    s.terrain("hills", x0=SX + 150, x1=SX + 236, z0=5, z1=34, y=0, rise=0.3, trees=0.05, seed=8)       # around the stronghold plain
    tree(s, 12, 0)                                               # RED's tree (action plane)
    tree(s, 17, 2)                                               # KAI's tree (two layers behind)
    tree(s, -6, 3)
    tree(s, 52, 3, h=5)
    # ruined portal (KAI) x 68..71: frame with two gaps, a loot chest
    for (x, y) in [(68, 0), (69, 0), (70, 0), (71, 0), (68, 1), (68, 2), (68, 3), (71, 1), (71, 2), (69, 4)]:
        s.fill(x, y, x, y, "obsidian", z=1)
    for x in (66, 67, 72):
        s.fill(x, -1, x, -1, "netherrack", z=1)
    # --- nether (x 100..170): netherrack, lava gap 118..125, fortress bridge 126..147 over the lava sea, netherrack again, KAI's portal at 156
    def neth(x, y):
        return "netherrack" if r.random() > 0.05 else "magma"
    for x0, x1 in ((96, 117), (152, 174)):
        s.fill(x0, -8, x1, -1, neth, depth=4)
    s.fill(148, -6, 151, -5, "lava", depth=4)
    s.fill(148, -8, 151, -7, "netherrack", depth=4)
    s.fill(148, -1, 151, -1, "cobble", z=1)                                   # KAI's bridge (one layer back)
    s.fill(118, -6, 125, -5, "lava", depth=4)
    s.fill(126, -6, 147, -5, "lava", depth=6)
    s.fill(118, -8, 147, -7, "netherrack", depth=6)
    s.fill(126, -1, 147, -1, "nether_bricks", depth=2)                       # the fortress bridge (two wide)
    for x in range(127, 147, 5):
        s.fill(x, -4, x, -2, "nether_bricks", z=1)                            # its pillars
        s.fill(x, 0, x, 3, "nether_bricks", z=3)                              # arches in the back layer
    s.fill(126, 4, 147, 4, "nether_bricks", z=3)
    s.terrain("wall", x0=88, x1=180, y0=-12, y1=26, z0=14, z1=14, id="netherrack", ores=["glowstone", "magma", "glowstone"], seed=3)
    for (x, y) in [(103, 0), (104, 0), (102, 1), (102, 2), (102, 3), (105, 1), (105, 2), (105, 3), (103, 4), (104, 4)]:
        s.fill(x, y, x, y, "obsidian", z=1)
    for (x, y) in [(103, 1), (104, 1), (103, 2), (104, 2), (103, 3), (104, 3)]:
        s.fill(x, y, x, y, "portal", z=1)
    for (x, y) in [(156, 0), (157, 0), (155, 1), (155, 2), (155, 3), (158, 1), (158, 2), (158, 3), (156, 4), (157, 4)]:
        s.fill(x, y, x, y, "obsidian", z=1)
    for (x, y) in [(156, 1), (157, 1), (156, 2), (157, 2), (156, 3), (157, 3)]:
        s.fill(x, y, x, y, "portal", z=1)
    # --- overworld plain for the eyes (x 176..216) with the stronghold underneath (room x 189..205, y -10..-6)
    def plain(x, y):
        room = SX + 189 <= x <= SX + 205
        if y == -1:
            return "grass"
        if y >= -4:
            return "dirt"
        if room and (x in (SX + 189, SX + 205) or y in (-5, -11)):
            return "stone_bricks"
        if room and -10 <= y <= -6:
            return None
        return "stone"
    s.fill(SX + 176, -13, SX + 216, -1, plain)
    s.fill(SX + 176, -13, SX + 216, -1, lambda x, y: "stone_bricks" if (SX + 189 <= x <= SX + 205 and -11 <= y <= -5) else ("grass" if y == -1 else "dirt" if y >= -4 else "stone"), z=1, depth=2)
    # --- the End (x 296..364)
    for (x0, x1, y, dp) in ((300, 360, -1, 6), (302, 358, -2, 6), (306, 354, -3, 5), (312, 348, -4, 4), (320, 340, -5, 3), (326, 334, -6, 2)):
        s.fill(x0, y, x1, y, "end_stone", depth=dp)
    for x, h in ((310, 7), (338, 9), (350, 6)):
        s.fill(x, 0, x, h, "obsidian", z=2)
    s.terrain("pillars", y=-1, id="obsidian", list=[[300, 12, 14, 2], [322, 18, 18, 2], [344, 10, 12, 2], [362, 20, 16, 3], [286, 22, 20, 2], [334, 30, 22, 3]])


# ---------------------------------------------------------------------------------------------- scenes
def intro(s):
    """quiet: the world in layers, RED and KAI spawn, the challenge; the beat starts the run (no countdown)"""
    s.set_bg(0, "sky")
    s.fade(0, 1.4)
    s.cam(0, 18, 4.0, 60, wp=26)
    s.cam(2.4, 6, 2.0, 30, wp=16)
    spawn(s, "red", 1.4, 2.0, face=1)
    spawn(s, "kai", 1.8, 4.0, face=-1)
    s.cam(2.6, 3.0, 1.3, 8, cut=True, wp=5.5)
    s.cam(BEAT - 0.1, 3.0, 1.3, 6.5, wp=4.6, lin=True)
    s.act("kai", 3.1, "point", 0.7)
    s.chat(3.2, "<KAI> race you to the dragon. loser deletes the world", "#ffffff")
    s.act("red", 4.4, "taunt", 1.0)
    s.chat(4.9, "<RED> ...", "#ff5555")
    s.act("red", 6.0, "crouch", 0.9)
    s.act("kai", 6.0, "crouch", 0.9)
    s.syn(BEAT - 1.2, "whoosh", 0.45, prio=2, dur=1.2, lo=200, hi=3200, rising=True)
    splits(s, 0.6, split_rows({}), "Overworld")


def wood(s):
    """BEAT: title, timer, both sprint - RED to his tree, KAI in the lane behind; parkour over the stream, logs, table, pickaxe"""
    t0 = BEAT
    s.title(t0, "SPEEDRUN RACE", 2.6, sub="STICKMAN vs PLAYER", color="#55ff55", k=12, y=0.24)
    s.flash(t0, 0.18, 0.55)
    s.shake(t0, 0.4, 0.12)
    s.syn(t0, "boom", 0.45, prio=2, dur=1.0)
    hud(s, t0, [])
    s.hearts(t0, 20)
    s.cam(t0, 9, 2.0, 24, cut=True, wp=13)
    s.zmove("kai", t0 + 0.1, 2, 0.4)
    tk = runto(s, "kai", t0 + 0.05, 15.7, speed=6.2)
    t = runto(s, "red", t0 + 0.05, 10.9, speed=6.5)
    s.streaks(t0 + 0.1, 0.9, dir=-1, n=14)
    s.follow(("red", "kai"), t0 + 0.6, t + 4.6, 16, dy=DY, tau=0.45, wp=10)
    for i, y in enumerate((0, 1, 2, 3)):
        s.act("red", t, "mine", 0.38, rate=3)
        s.brk(t, 12, y, dur=0.38)
        did = s.drop(t + 0.38, "b_log", 12.5, y + 0.5, 11.6 + 0.25 * i, 0.05, fly=0.4, hop=0.8)
        s.pickup(t + 0.78, did, "red")
        t += 0.42
    for i, y in enumerate((0, 1, 2)):                                     # KAI punches his own tree in the back layer
        s.act("kai", tk + 0.1 + 0.5 * i, "mine", 0.45, rate=3)
        s.brk(tk + 0.1 + 0.5 * i, 17, y, dur=0.45, z=2, vol=0.5)
    hud(s, t + 0.4, [("b_log", 4)])
    s.chat(t + 0.4, "Collected: Oak Log x4", "#ffffff")
    t = runto(s, "red", t + 0.5, 8.2, speed=7)
    s.act("red", t + 0.05, "place", 0.3)
    s.place(t + 0.15, 9, 0, "crafting", dur=0.2)
    s.cam(t, 9.5, 1.3, 9, cut=True, wp=6)
    te = craft(s, "red", t + 0.5, (9, 0), ["b_log", "b_planks", "stick"], "wood_pickaxe", gain=1.0)
    s.hold("red", te, "wood_pickaxe")
    hud(s, te, [("wood_pickaxe", 1), ("b_planks", 5), ("stick", 2)])
    s.chat(te, "Crafted: Wooden Pickaxe", "#ffffff")
    s.facezoom("red", te + 0.1, 1.0, 3.0, 2.5)
    s.hold("kai", tk + 1.8, "wood_pickaxe")
    runto(s, "kai", te - 0.6, 40.0, speed=6.5)                              # KAI runs off east - behind RED
    s.act("red", te + 0.2, "shock", 0.6)
    s.cam(te - 0.7, 12.0, 1.4, 13, cut=True, wp=8)
    s.key["wood_end"] = te + 0.8
    return te + 0.8


def dig(s, t0):
    """staircase down (cave back wall behind him), stone pickaxe, iron x3, two diamonds, furnace, bucket + iron pickaxe"""
    s.cam(t0, 15, 0.5, 14, wp=9, cut=True)
    s.teleport("red", t0, 14.0, 0, face=1)
    s.hold("red", t0, "wood_pickaxe")
    t = t0 + 0.2
    for i in range(9):
        per = 0.6 - 0.032 * i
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
    s.follow("red", t0, t, 13, dy=0.6, tau=0.3, cut=True, wp=8)
    # furnace + smelting
    s.cam(t, 28.5, -7.6, 12, wp=8)
    t = runto(s, "red", t, 27.3, speed=6, mode="walk")
    s.act("red", t, "place", 0.3)
    s.place(t + 0.1, 28, -9, "furnace", dur=0.2)
    for k in range(3):
        s.proj(t + 0.5 + 0.1 * k, "raw_iron", 27.6, -7.8, 28.5, -8.4, 0.3, arc=0.8, size=0.45)
    ts = t + 0.9
    s.pop(ts, 28, -9)
    s.place(ts, 28, -9, "furnace_on", dur=0)
    s.snd(ts, "block.furnace.fire_crackle", 0.6, prio=1)
    s.burst(ts + 0.2, "poof", 28.5, -7.9, n=5, r=0.5, seed=3)
    s.chat(ts, "Smelting: Iron Ingot x3", "#ffffff")
    for k in range(3):
        td = ts + 0.9 + 0.22 * k
        did = s.drop(td, "iron", 28.5, -8.4, 27.4 + 0.3 * k, -8.95, fly=0.4, hop=1.2)
        s.pickup(td + 0.5, did, "red")
    tc = ts + 2.0
    tc = craft(s, "red", tc, (28, -9), ["iron", "iron", "iron"], "bucket", gain=0.9)
    s.chat(tc, "Crafted: Bucket, Iron Pickaxe, Flint and Steel", "#ffffff")
    s.hold("red", tc, "iron_pickaxe")
    hud(s, tc, [("iron_pickaxe", 1), ("bucket", 1), ("flint_steel", 1), ("b_cobble", 12)])
    s.toast(tc + 0.1, "Acquire Hardware", item="iron", dur=3.0)
    # two diamonds in the wall of the cave room
    t = runto(s, "red", tc + 0.3, 27.2, speed=6, mode="walk", face=-1)
    s.cam(t - 0.3, 27.5, -7.6, 9, cut=True, wp=6)
    s.go("red", t, 0.01, 27.2, -9, mode="stand", face=-1, steps=False)
    for x, y in ((26, -8), (26, -7)):
        s.act("red", t, "mine", 0.35, rate=3)
        s.brk(t, x, y, dur=0.35)
        did = s.drop(t + 0.35, "diamond", x + 0.5, y + 0.5, 27.0, -8.95, fly=0.4, hop=1.2)
        s.pickup(t + 0.9, did, "red")
        t += 0.4
    s.facezoom("red", t + 0.2, 1.1, 3.0, 2.5)
    s.syn(t + 0.4, "sparkle", 0.3, prio=2, base=1568.0, n=6, step=0.05)
    s.toast(t + 0.4, "Diamonds!", item="diamond", dur=3.0)
    s.key["dig_end"] = t + 1.0
    return t + 1.0


def kai_portal(s, t0):
    """cut to KAI on the surface: ruined portal, loot chest, two obsidian, lava pool - he is first in the Nether"""
    s.set_bg(t0, "sky")
    s.teleport("kai", t0, 63.0, 0, face=1)
    s.zmove("kai", t0, 0, 0.01)
    s.cam(t0, 69.0, 2.0, 16, cut=True, wp=10)
    s.cam(t0 + 3.0, 69.5, 1.8, 13, wp=8.5)
    s.chest(t0 - 1, 66, 0, open=t0 + 1.1, close=t0 + 2.6)
    t = runto(s, "kai", t0 + 0.1, 65.4, speed=5, mode="walk")
    s.act("kai", t0 + 0.9, "point", 0.4)
    ob = [s.drop(t0 + 1.2 + 0.08 * k, it, 66.5, 1.0, 65.0 + 0.4 * k, 0.05, fly=0.5, hop=1.3) for k, it in enumerate(["b_obsidian", "b_obsidian", "flint_steel"])]
    for k, d in enumerate(ob):
        s.pickup(t0 + 1.9 + 0.15 * k, d, "kai")
    s.chat(t0 + 2.0, "KAI found a ruined portal...", "#55c8ff")
    s.hold("kai", t0 + 2.2, "b_obsidian")
    t = runto(s, "kai", t0 + 2.4, 70.2, speed=5, mode="walk")
    s.act("kai", t, "place", 0.3)
    s.place(t + 0.1, 71, 3, "obsidian", z=1)
    s.act("kai", t + 0.4, "place", 0.3)
    s.place(t + 0.5, 70, 4, "obsidian", z=1)
    s.hold("kai", t + 0.9, "flint_steel")
    s.act("kai", t + 1.0, "place", 0.4)
    s.snd(t + 1.15, "item.flintandsteel.use", 0.7, prio=2)
    s.facezoom("kai", t + 1.0, 1.3, 3.0, 2.5)
    for k, (x, y) in enumerate([(69, 1), (70, 1), (69, 2), (70, 2), (69, 3), (70, 3)]):
        s.place(t + 1.4 + 0.08 * k, x, y, "portal", dur=0.25, sound=False, z=1)
    s.snd(t + 1.4, "block.portal.trigger", 0.7, prio=2)
    s.flash(t + 1.4, 0.15, 0.3, "#c58cff")
    s.zmove("kai", t + 2.2, 1, 0.35)
    s.go("kai", t + 2.2, 0.4, 69.9, mode="walk")
    s.fade(t + 2.8, 0.4, out=True, hold=0.15, rgb="120,40,200")
    s.vis("kai", t + 3.1, False)
    s.chat(t + 3.0, "KAI has entered the Nether!", "#55c8ff")
    splits(s, t + 3.0, split_rows({}), "Nether  (ahead!)")
    return t + 3.4


def lava(s, t0):
    """back to RED: lava cast with the water bucket, 10 obsidian with the diamond pickaxe"""
    s.set_bg(t0, "cave")
    s.fade(t0, 0.3)
    s.cam(t0, 33.5, -7.4, 15, wp=10, cut=True)
    s.teleport("red", t0, 30.6, -9, face=1)
    t = t0 + 0.2
    s.hold("red", t, "bucket")
    s.act("red", t, "place", 0.3)
    s.snd(t + 0.1, "item.bucket.fill", 0.6, prio=1)
    s.hold("red", t + 0.4, "bucket_water")
    hud(s, t + 0.4, [("iron_pickaxe", 1), ("bucket_water", 1), ("flint_steel", 1), ("b_cobble", 12)], sel=1)
    t = runto(s, "red", t + 0.5, 32.4, speed=7)
    s.chat(t, "Lava cast: water + lava = obsidian", "#aaaaaa")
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
    s.chat(t, "Crafted: Diamond Pickaxe", "#55ffff")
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
    s.follow("red", t0 + 0.6, t, 15, dx=2.0, dy=0.5, tau=0.4, wp=9)
    return t + 0.3


def portal(s, t0):
    """frame (accelerating pops), flint and steel, the portal fills; camera push into the purple - the Nether on the breakdown"""
    s.cam(t0, 40.5, -6.8, 14, wp=9, cut=True)
    s.go("red", t0, 0.01, 38.4, -9, mode="stand", face=1, steps=False)
    s.hold("red", t0, "b_obsidian")
    order = [(41, -9), (42, -9), (40, -8), (40, -7), (40, -6), (43, -8), (43, -7), (43, -6), (41, -5), (42, -5)]
    t = t0 + 0.2
    for i, (x, y) in enumerate(order):
        gap = 0.3 - 0.18 * (i / 9)
        s.act("red", t, "place", gap * 0.9)
        s.place(t + gap * 0.3, x, y, "obsidian", pitch=0.85 + 0.55 * i / 9)
        if y >= -6:
            s.go("red", t, gap, s.pos("red", t)[0], -9, mode="jump", arc=0.9, steps=False)
        t += gap
    s.follow("red", t0, t + 1.5, 14, dx=1.5, dy=1.5, tau=0.5, wp=9)
    t += 0.4
    s.hold("red", t, "flint_steel")
    hud(s, t, [("diamond_pickaxe", 1), ("bucket", 1), ("flint_steel", 1), None], sel=2)
    s.act("red", t, "place", 0.4)
    s.snd(t + 0.15, "item.flintandsteel.use", 0.7, prio=2)
    s.facezoom("red", t + 0.3, 1.3, 3.0, 2.5)
    s.burst(t + 0.2, "spark", 41.6, -8.8, n=10, color="#ffb347", r=1.0)
    for k, (x, y) in enumerate([(41, -8), (42, -8), (41, -7), (42, -7), (41, -6), (42, -6)]):
        s.place(t + 0.45 + 0.1 * k, x, y, "portal", dur=0.25, sound=False)
    s.snd(t + 0.45, "block.portal.trigger", 0.8, prio=2)
    s.flash(t + 0.45, 0.15, 0.35, "#c58cff")
    s.burst(t + 0.9, "spark", 41.6, -7.5, n=14, color="#b266ff", r=1.3)
    t += 1.4
    s.cam(t, 41.5, -7.2, 10, cut=True, wp=7)
    t = runto(s, "red", t, 41.5, speed=3, mode="walk")
    s.cam(BRK1 - 0.6, 42.0, -7.2, 4, wp=3, lin=True)
    s.fade(BRK1 - 0.6, 0.6, out=True, hold=0.25, rgb="120,40,200")
    s.snd(BRK1 - 0.9, "block.portal.travel", 0.7, prio=2)
    s.vis("red", BRK1 - 0.2, False)
    check(t, BRK1 - 0.7, "portal")


def nether_arrival(s):
    """breakdown: arrival, slow reveal of the lava sea and the fortress, careful bridging over the lava gap"""
    t0 = BRK1
    s.set_bg(t0, "nether")
    s.fade(t0 + 0.25, 0.9, out=False, rgb="120,40,200")
    spawn(s, "red", t0 + 0.3, 103.9, 0, face=1)
    s.hold("red", t0, "diamond_sword")
    hud(s, t0, [("diamond_sword", 1), ("b_cobble", 32), ("bucket", 1), ("flint_steel", 1)], sel=0)
    splits(s, t0, split_rows({"Overworld": fmt(268)}), "Nether  +0:41")
    s.snd(t0, "block.portal.ambient", 0.4, prio=0)
    s.cam(t0, 104.5, 1.2, 8, cut=True, wp=5.5)
    s.cam(t0 + 2.5, 108.0, 1.6, 12, wp=8)
    s.act("red", t0 + 1.3, "shock", 0.8)
    s.facezoom("red", t0 + 0.6, 1.7, 3.0, 2.4)
    s.cam(t0 + 3.6, 125.0, 1.0, 46, cut=True, wp=22)                         # the reveal
    s.cam(t0 + 7.0, 121.0, 1.0, 40, wp=19, lin=True)
    s.chat(t0 + 3.8, "KAI is 0:41 ahead", "#55c8ff")
    t = runto(s, "red", t0 + 3.4, 117.4, speed=4.5, mode="walk")
    s.hold("red", t, "b_cobble")
    hud(s, t, [("diamond_sword", 1), ("b_cobble", 32), ("bucket", 1), ("flint_steel", 1)], sel=1)
    s.cam(t0 + 7.1, 118.5, 0.0, 12, cut=True, wp=8)
    t = bridge_ramp(s, "red", max(t, t0 + 7.3), 125.4, "cobble", 0.62, 0.5, vol=0.8)
    s.follow("red", t0 + 7.3, t, 12, dx=1.5, dy=0.6, tau=0.5, wp=8)
    s.hold("red", t, "diamond_sword")
    hud(s, t, [("diamond_sword", 1), ("b_cobble", 24), ("bucket", 1), ("flint_steel", 1)], sel=0)
    t = runto(s, "red", t + 0.1, 129.0, speed=4.5, mode="walk")
    s.cam(t - 0.4, 131.0, 1.2, 13, cut=True, wp=8.5)
    s.syn(BACK1 - 1.3, "whoosh", 0.45, prio=2, dur=1.3, lo=200, hi=3400, rising=True)
    s.act("red", BACK1 - 2.6, "point", 0.7)
    s.act("red", BACK1 - 1.2, "crouch", 1.1)
    check(t, BACK1 - 0.4, "nether arrival")


def fortress(s):
    """beat back: blaze (two fireballs dodged, the third batted back), KAI arrives and grabs a rod - duel on the bridge, KAI into the lava"""
    t = BACK1
    s.mob("blaze", "blaze", t - 0.6, 136, 2.6, face=-1)
    s.mpath("blaze", [[t - 0.6, 136, 2.6, -1], [t + 14, 136, 2.6, -1]])
    s.cam(t, 133.0, 1.8, 14, wp=9, cut=True)
    s.flash(t, 0.1, 0.3, "#ffb347")
    rx, _ = s.pos("red", t)
    for k, ts in enumerate((t + 0.4, t + 1.5, t + 2.6)):
        s.mact("blaze", ts - 0.1, "shoot", 0.5)
        s.snd(ts, "entity.blaze.shoot", 0.7, prio=2)
        s.proj(ts, "fireball", 135.3, 2.9, rx + 0.3, 1.2, 0.8, arc=0.3, spin=True, size=0.7, trail="#ffa030")
        if k < 2:
            s.go("red", ts + 0.8 - 0.3, 0.6, rx, 0, mode="jump", arc=1.9, face=1, steps=False)
            if k == 1:
                s.act("red", ts + 0.55, "flip", 0.55)
        else:
            th = ts + 0.8
            s.act("red", th - 0.15, "swing", 0.3)
            s.snd(th, "item.shield.block", 0.6, prio=2)
            s.burst(th, "spark", rx + 0.5, 1.3, n=10, color="#ffb347", r=1.2)
            s.proj(th, "fireball", rx + 0.4, 1.3, 135.6, 2.8, 0.45, arc=0.1, spin=True, size=0.8, trail="#ffa030")
            tb = th + 0.45
            s.explode(tb, 136.0, 2.8, size=1.6, seed=9, flash=False)
            s.mact("blaze", tb, "hurt", 0.4)
            s.snd(tb + 0.05, "entity.blaze.hurt", 0.7, prio=2)
            td = tb + 0.8
            s.go("red", td - 0.55, 0.55, 134.6, 0, mode="jump", arc=2.6, steps=False)
            s.act("red", td - 0.15, "swing", 0.3)
            s.mact("blaze", td, "hurt", 0.4)
            s.snd(td, "entity.player.attack.strong", 0.6, prio=2)
            s.snd(td + 0.05, "entity.blaze.death", 0.8, prio=2)
            s.burst(td + 0.1, "poof", 136.5, 2.8, n=10, r=1.4, seed=21)
            s.burst(td + 0.1, "explode", 136.5, 2.8, size=1.4, seed=22)
            [e for e in s.events if e["type"] == "mob" and e["id"] == "blaze"][0]["gone"] = td + 0.15
            r1 = s.drop(td + 0.15, "blaze_rod", 136.5, 2.8, 135.4, 0.05, fly=0.7, hop=1.5)
            r2 = s.drop(td + 0.18, "blaze_rod", 136.5, 2.8, 137.6, 0.05, fly=0.7, hop=1.6)
            s.pickup(td + 1.0, r1, "red")
            t_end = td
    # KAI comes running from the east and grabs the second rod
    s.teleport("kai", t_end - 2.0, 153.0, 0, face=-1)
    s.vis("kai", t_end - 2.0, True)
    s.zmove("kai", t_end - 2.0, 1, 0.01)
    runto(s, "kai", t_end - 2.0, 146.5, speed=8)
    s.zmove("kai", t_end - 1.25, 0, 0.3)
    s.hold("kai", t_end - 1.0, "iron_sword")
    tk = runto(s, "kai", t_end - 0.2, 138.0, speed=8)
    s.pickup(tk + 0.05, r2, "kai")
    s.cam(t_end + 0.3, 137.0, 1.4, 12, cut=True, wp=8)
    s.act("red", tk + 0.3, "shock", 0.5)
    s.facezoom("kai", tk + 0.4, 1.0, 3.0, 2.5)
    s.chat(tk + 0.3, "<KAI> thanks for the rod :)", "#ffffff")
    s.act("kai", tk + 0.5, "point", 0.5)
    s.hold("red", t_end + 0.4, "diamond_sword")
    # duel on the fortress bridge (x 126..147, the lava sea below)
    f = tk + 1.3
    s.go("red", f - 0.3, 0.25, 136.4, mode="run", face=1)
    s.go("kai", f - 0.3, 0.25, 137.6, mode="run", face=-1)
    clash(s, f, "red", "kai")
    s.key["duel"] = f
    s.follow(("red", "kai"), f - 0.4, f + 7.2, 11, dy=DY, tau=0.32, wp=7)
    strike(s, f + 0.8, "kai", "red", kb=1.6, hp=14)
    kx, _ = s.pos("kai", f + 1.45)
    flip_over(s, "red", f + 1.5, kx + 1.6, dur=0.65)
    strike(s, f + 2.35, "red", "kai", kb=1.8, crit=True, dash=False)
    strike(s, f + 3.1, "kai", "red", kb=1.4, hp=10)
    kick(s, f + 3.9, "red", "kai", kb=1.6)
    strike(s, f + 4.7, "kai", "red", kb=2.4, hp=6, big=True)
    s.act("red", f + 5.4, "crouch", 0.4)
    s.act("kai", f + 5.45, "swing", 0.3)
    s.snd(f + 5.55, "entity.player.attack.weak", 0.5, prio=1)
    # the last kick sends KAI over the edge of the bridge - into the lava sea
    kx, _ = s.pos("kai", f + 5.9)
    s.go("kai", f + 5.8, 0.4, 146.2, mode="run", face=-1)
    s.go("red", f + 5.8, 0.4, 144.6, mode="run", face=1)
    tk2 = f + 6.6
    kick(s, tk2, "red", "kai", kb=3.0, up=1.4)
    tl = tk2 + 0.6
    s.go("kai", tl, 0.55, 149.6, -4.6, mode="fall", steps=False)
    s.burst(tl + 0.55, "spark", 149.5, -4.2, n=18, color="#ffa030", r=1.2)
    s.burst(tl + 0.6, "poof", 149.5, -3.8, n=10, r=0.9, seed=51)
    s.snd(tl + 0.55, "block.lava.pop", 0.9, prio=2)
    s.snd(tl + 0.6, "entity.player.hurt", 0.6, prio=2)
    s.snd(tl + 0.8, "block.fire.ambient", 0.6, prio=1)
    s.act("kai", tl + 0.55, "hurt", 0.9)
    s.act("kai", tl + 0.9, "die", 0.6)
    s.vis("kai", tl + 1.6, False)
    s.feed(tl + 0.9, "KAI tried to swim in lava", "#ffffff")
    s.chat(tl + 0.9, "KAI tried to swim in lava", "#aaaaaa")
    s.cam(tl - 0.1, 147.5, -1.6, 12, cut=True, wp=8)
    s.cam(tl + 1.6, 147.0, -1.0, 13, wp=8.5)
    s.act("red", tl + 1.2, "taunt", 1.0)
    splits(s, tl + 1.2, split_rows({"Overworld": fmt(268)}), "respawning...")
    s.key["kai_lava"] = tl + 0.55
    s.facezoom("kai", tl + 0.3, 1.1, 3.0, 2.5)
    s.facezoom("red", tl + 1.6, 1.3, 3.0, 2.4)
    s.key["fortress_end"] = tl + 2.2
    return tl + 2.2


def ender_eyes(s, t):
    """enderman (hit, teleports twice, pearls), craft the eyes, back through KAI's portal"""
    s.teleport("red", t, 158.0, 0, face=1)
    s.cam(t, 161, 1.6, 12, wp=8, cut=True)
    t1, tp1 = t + 0.5, t + 1.6
    t2, tp2 = tp1 + 0.7, tp1 + 1.5
    t3 = tp2 + 0.7
    s.mob("ender", "enderman", t - 0.3, 160, 0, face=-1)
    s.mpath("ender", [[t - 0.3, 160, 0, -1], [tp1, 160, 0, -1], [tp1, 168.5, 0, -1], [tp2, 168.5, 0, -1], [tp2, 160.5, 0, 1], [t3 + 12, 160.5, 0, 1]])
    s.go("red", t1 - 0.3, 0.3, 158.6, 0, mode="run", face=1)
    s.act("red", t1 - 0.1, "swing", 0.3)
    s.mact("ender", t1, "hurt", 0.4)
    s.snd(t1, "entity.player.attack.strong", 0.6, prio=2)
    s.snd(t1 + 0.05, "entity.enderman.hurt", 0.7, prio=2)
    s.mact("ender", t1 + 0.4, "scream", 0.7)
    s.snd(t1 + 0.45, "entity.enderman.scream", 0.5, prio=1)
    s.burst(tp1, "poof", 160.4, 1.4, n=10, r=1.0, seed=31)
    s.burst(tp1, "poof", 168.9, 1.4, n=10, r=1.0, seed=32)
    s.snd(tp1, "entity.enderman.teleport", 0.8, prio=2)
    flip_over(s, "red", tp1 + 0.05, 167.2, dur=0.6, arc=2.2)
    s.act("red", t2 - 0.1, "swing", 0.3)
    s.mact("ender", t2, "hurt", 0.4)
    s.snd(t2, "entity.player.attack.crit", 0.6, prio=2)
    s.burst(tp2, "poof", 168.9, 1.4, n=10, r=1.0, seed=33)
    s.burst(tp2, "poof", 160.9, 1.4, n=10, r=1.0, seed=34)
    s.snd(tp2, "entity.enderman.teleport", 0.8, prio=2)
    s.go("red", tp2 + 0.05, 0.6, 161.9, 0, mode="run", face=-1)
    s.act("red", t3 - 0.1, "swing", 0.3)
    s.mact("ender", t3, "die", 0.5)
    s.snd(t3, "entity.player.attack.strong", 0.6, prio=2)
    s.snd(t3 + 0.1, "entity.enderman.death", 0.8, prio=2)
    s.burst(t3 + 0.4, "poof", 160.9, 1.4, n=12, r=1.2, seed=35)
    [e for e in s.events if e["type"] == "mob" and e["id"] == "ender"][0]["gone"] = t3 + 0.45
    s.cam(tp1, 164.5, 1.6, 15, wp=9)
    pearls = [s.drop(t3 + 0.45, "pearl", 160.9, 1.0, 160.4 + 0.9 * i, 0.05, fly=0.6, hop=1.4) for i in range(2)]
    for i, did in enumerate(pearls):
        s.pickup(t3 + 1.2 + 0.2 * i, did, "red")
    t = t3 + 1.6
    s.cam(t, 161.6, 1.4, 10, wp=7, cut=True)
    s.act("red", t, "place", 0.3)
    for k in range(4):
        s.proj(t + 0.1 * k, "blaze_rod" if k % 2 else "pearl", 162.0, 1.2, 162.4, 1.8, 0.3, arc=0.8, size=0.5)
    s.snd(t + 0.7, "ui.button.click", 0.5, prio=1)
    s.flash(t + 0.75, 0.12, 0.4, "#9dffb0")
    s.syn(t + 0.75, "ding", 0.3, prio=2, freq=1568, dur=0.6)
    s.facezoom("red", t + 0.7, 1.2, 3.0, 2.5)
    s.hold("red", t + 0.8, "eye")
    hud(s, t + 0.8, [("diamond_sword", 1), ("b_cobble", 20), ("eye", 12), ("bucket", 1)], sel=2)
    s.chat(t + 0.8, "Crafted: Eye of Ender x12", "#55ff55")
    s.toast(t + 0.9, "Eye Spy", item="eye", dur=3.0)
    splits(s, t + 0.9, split_rows({"Overworld": fmt(268), "Nether": fmt(575)}), "respawned, Overworld")
    # through KAI's portal
    t = runto(s, "red", t + 1.2, 156.9, speed=6, mode="walk")
    s.cam(t - 0.6, 156.5, 1.6, 10, cut=True, wp=7)
    s.chat(t - 0.4, "<RED> borrowing your portal", "#ff5555")
    s.fade(t + 0.1, 0.4, out=True, hold=0.2, rgb="120,40,200", keep=True)
    s.snd(t + 0.1, "block.portal.travel", 0.6, prio=2)
    return t + 0.6


def stronghold(s, t0):
    """eyes over the plain, dig down, fill the frames - KAI crashes through the ceiling, both jump into the portal"""
    s.set_bg(t0, "sky")
    s.fade(t0, 0.35, out=False, rgb="120,40,200")
    s.teleport("red", t0, SX + 178.0, 0, face=1)
    s.hold("red", t0, "eye")
    s.cam(t0, SX + 182, 2.2, 20, wp=12, cut=True)
    t = t0 + 0.25
    s.act("red", t, "throw", 0.4)
    s.snd(t + 0.1, "entity.ender_eye.launch", 0.7, prio=2)
    s.proj(t + 0.1, "eye", SX + 178.8, 1.6, SX + 186.0, 5.5, 0.9, arc=4.0, size=0.55, spin=True)
    s.burst(t + 1.0, "poof", SX + 186.0, 5.5, n=6, r=0.6, seed=41)
    t = runto(s, "red", t + 0.4, SX + 195.4, speed=9.5)
    s.follow("red", t0 + 0.3, t, 18, dx=2.0, dy=DY, tau=0.4, wp=11)
    s.streaks(t0 + 0.6, 0.9, dir=-1, n=14)
    s.hold("red", t, "diamond_pickaxe")
    s.go("red", t, 0.2, SX + 196.5, 0, mode="walk", steps=False)
    t += 0.2
    for y in (-1, -2, -3, -4, -5):
        s.act("red", t, "mine", 0.18, rate=3)
        s.brk(t, SX + 196, y, dur=0.18, vol=0.8)
        t += 0.18
        s.go("red", t, 0.12, SX + 196.5, y, mode="fall", steps=False)
        t += 0.12
        if y == -2:
            s.set_bg(t, "cave")
    s.go("red", t, 0.45, SX + 196.5, -10, mode="fall", steps=False)
    s.burst(t + 0.45, "poof", SX + 196.5, -10, n=8, r=0.8, seed=43)
    s.cam(t - 1.4, SX + 196.5, -4.0, 12, cut=True, wp=8)
    t += 0.6
    s.cam(t, SX + 199.0, -8.0, 14, wp=9, cut=True)
    s.toast(t, "The End?", item="eye", dur=2.6)
    s.hold("red", t, "eye")
    for x in range(SX + 198, SX + 203):
        s.fill(x, -10, x, -10, "frame")
    s.go("red", t, 0.3, SX + 197.3, -10, mode="walk", steps=False)
    t += 0.4
    for i, x in enumerate(range(SX + 198, SX + 203)):
        gap = 0.34 - 0.05 * i
        s.act("red", t, "place", gap * 0.9)
        s.sprite(t + 0.1, "eye", x + 0.5, -8.62, size=0.62, bob=True, glow="rgba(60,255,120,.45)")
        s.snd(t + 0.1, "block.end_portal_frame.fill", 0.7, prio=2, pitch=0.9 + 0.07 * i)
        s.burst(t + 0.1, "spark", x + 0.5, -8.62, n=6, color="#7dff9a", r=0.6)
        t += gap
    t += 0.1
    s.endportal(t, SX + 198, -9, SX + 203, -6.2)
    s.snd(t, "block.end_portal.spawn", 0.9, prio=2)
    s.flash(t, 0.25, 0.6, "#c9fff0")
    s.shake(t, 0.5, 0.12)
    s.rays(t, 1.6, SX + 200.5, -9.5, n=7, seed=9)
    splits(s, t, split_rows({"Overworld": fmt(268), "Nether": fmt(575), "Stronghold": fmt(run_time(t))}), "???")
    # KAI crashes through the ceiling
    tk = t + 0.7
    for y in (-5, -4):
        s.pop(tk, SX + 192, y, chips=True)
    s.teleport("kai", tk - 0.05, SX + 192.5, -3.0, face=1)
    s.vis("kai", tk - 0.05, True)
    s.hold("kai", tk - 0.05, "diamond_sword")
    s.go("kai", tk, 0.45, SX + 192.5, -10, mode="fall", steps=False)
    s.burst(tk + 0.45, "poof", SX + 192.5, -10, n=10, r=1.0, seed=44)
    s.snd(tk, "block.glass.break", 0.4, pitch=0.6, prio=2)
    s.shake(tk + 0.45, 0.3, 0.12)
    s.cam(tk - 0.1, SX + 196.0, -7.6, 15, cut=True, wp=9.5)
    s.act("red", tk + 0.5, "shock", 0.6)
    s.facezoom("kai", tk + 0.55, 1.0, 3.0, 2.5)
    s.chat(tk + 0.6, "<KAI> not so fast", "#ffffff")
    # short duel in the portal room, then both into the portal - RED one step ahead
    d = tk + 1.0
    s.hold("red", d - 0.3, "diamond_sword")
    s.go("kai", d, 0.35, SX + 194.6, mode="run", face=1)
    s.go("red", d, 0.3, SX + 196.0, mode="run", face=-1)
    clash(s, d + 0.4, "kai", "red", push=0.7)
    strike(s, d + 1.2, "kai", "red", kb=1.0, hp=12)
    kx, _ = s.pos("kai", d + 1.85)
    flip_over(s, "red", d + 1.9, kx - 1.5, dur=0.6)
    kick(s, d + 2.85, "red", "kai", kb=2.0)
    strike(s, d + 3.6, "kai", "red", kb=1.4, hp=8)
    strike(s, d + 4.35, "red", "kai", kb=1.8, crit=True)
    s.follow(("red", "kai"), d, d + 4.8, 10, dy=0.9, tau=0.3, wp=6.5)
    tj = d + 5.0
    s.hold("red", tj - 0.2, "bow")
    hud(s, tj - 0.2, [("bow", 1), ("b_cobble", 20), ("bed", 4), ("arrow", 32)], sel=0)
    s.go("red", tj, 0.7, SX + 200.5, -9.0, mode="jump", arc=1.8, steps=False)
    s.act("red", tj + 0.05, "flip", 0.6)
    runto(s, "kai", tj + 0.2, SX + 197.0, speed=9)
    s.go("kai", tj + 0.65, 0.55, SX + 199.8, -9.0, mode="jump", arc=1.4, steps=False)
    s.cam(tj - 0.2, SX + 197.5, -7.6, 12, cut=True, wp=8)
    s.fade(max(tj + 0.8, PEAK - 0.75), 0.45, out=True, hold=0.25, rgb="255,255,255", keep=True)
    s.snd(tj + 0.7, "block.portal.travel", 0.5, pitch=1.4, prio=2)
    check(tj + 1.3, PEAK - 0.3, "stronghold")
    check(tk + 2.3, PEAK, "stronghold")


def the_end(s):
    """PEAK: land on the End island, crystals (one each), the dragon dives, KAI attacks it and is flung away, three bed bombs"""
    t0 = PEAK
    s.set_bg(t0, "end")
    s.fade(t0, 0.5, out=False, rgb="255,255,255")
    s.teleport("red", t0, 318.0, 8.0, face=1)
    s.go("red", t0, 0.7, 318.0, 0, mode="fall", steps=False)
    s.teleport("kai", t0, 321.5, 9.0, face=-1)
    s.go("kai", t0 + 0.1, 0.7, 321.5, 0, mode="fall", steps=False)
    s.hold("kai", t0, "bow")
    s.cam(t0, 324, 4.0, 40, wp=22, cut=True)
    s.mob("c1", "crystal", t0, 310.5, 8.0)
    s.mob("c2", "crystal", t0, 338.5, 10.0)
    s.mob("c3", "crystal", t0, 350.5, 7.0)
    for cid in ("c1", "c2", "c3"):
        s.events[[i for i, e in enumerate(s.events) if e["type"] == "mob" and e["id"] == cid][0]]["z3"] = -2.5
    s.mob("dragon", "dragon", t0, 285, 14, face=1)
    s.snd(t0 + 0.5, "entity.ender_dragon.growl", 0.8, prio=2)
    for k in range(6):
        s.snd(t0 + 0.8 + 0.9 * k, "entity.ender_dragon.flap", 0.35, prio=0)
    s.toast(t0 + 0.5, "The End", item="eye", dur=2.6)
    # crystals: RED shoots c1, KAI shoots c2
    t = t0 + 1.2
    kills = {}
    s.act("red", t, "throw", 0.45)
    s.snd(t + 0.2, "entity.arrow.shoot", 0.7, prio=2)
    s.proj(t + 0.2, "arrow", 317.4, 1.4, 310.5, 8.9, 0.7, arc=3.0, size=0.8)
    kills["c1"] = t + 0.9
    s.act("kai", t + 0.6, "point", 0.45)
    s.snd(t + 0.8, "entity.arrow.shoot", 0.7, prio=2)
    s.proj(t + 0.8, "arrow", 322.1, 1.4, 338.5, 10.9, 0.8, arc=3.0, size=0.8)
    kills["c2"] = t + 1.6
    for cid, tb, x, y in (("c1", kills["c1"], 310.5, 8.9), ("c2", kills["c2"], 338.5, 10.9)):
        s.explode(tb, x, y, size=3.0, big=True, seed=int(x), flash=True)
        [e for e in s.events if e["type"] == "mob" and e["id"] == cid][0]["gone"] = tb
        s.chat(tb, "End Crystal destroyed", "#ff55ff")
    s.cam(t + 0.4, 324, 3.6, 36, wp=20)
    # the dragon dives and perches by the fountain
    perch = t0 + 7.0
    s.mpath("dragon", [[t0, 285, 14, 1], [t0 + 2.7, 317, 4.6, 1, 1], [t0 + 4.4, 352, 12, 1], [t0 + 5.0, 356, 11, -1], [perch, 331.0, 3.0, -1, 1]])
    s.snd(t0 + 2.5, "entity.ender_dragon.growl", 0.9, prio=2)
    flip_over(s, "red", t0 + 2.35, 314.6, dur=0.7, arc=0.8)
    s.syn(t0 + 2.3, "whoosh", 0.4, prio=2, dur=0.9, lo=300, hi=2600, rising=False)
    s.shake(t0 + 2.7, 0.3, 0.12)
    ta = t0 + 3.4                                                         # RED fires after it, then runs to the fountain
    s.act("red", ta, "throw", 0.4)
    s.snd(ta + 0.15, "entity.arrow.shoot", 0.6, prio=1)
    s.proj(ta + 0.15, "arrow", 315.2, 1.4, 340.0, 9.5, 0.75, arc=1.5, size=0.8)
    s.mact("dragon", ta + 0.9, "hurt", 0.35)
    s.snd(ta + 0.95, "entity.ender_dragon.hurt", 0.6, prio=1)
    runto(s, "red", ta + 1.4, 320.5, speed=7)
    s.mpose("dragon", perch - 1.4, 1, 1.4)
    s.snd(perch - 1.0, "entity.ender_dragon.growl", 0.9, prio=2)
    for k in range(3):
        s.snd(perch - 1.2 + 0.4 * k, "entity.ender_dragon.flap", 0.5, prio=1)
    s.cam(perch - 2.0, 326, 2.6, 28, wp=16)
    # KAI charges the dragon with his sword - the head swipes, he is flung far
    s.hold("kai", perch - 1.2, "diamond_sword")
    tk = runto(s, "kai", perch - 0.6, 328.6, speed=8)
    s.act("kai", tk, "swing", 0.3)
    s.mact("dragon", tk + 0.1, "hurt", 0.4)
    s.snd(tk + 0.1, "entity.ender_dragon.hurt", 0.8, prio=2)
    tf = tk + 0.6
    s.act("kai", tf, "hurt", 0.5)
    s.go("kai", tf, 1.4, 306.0, 0, mode="knock", arc=7.0, face=1, steps=False)
    s.snd(tf, "entity.ender_dragon.growl", 0.9, pitch=1.2, prio=2)
    s.snd(tf + 0.05, "entity.player.attack.knockback", 0.8, prio=2)
    s.burst(tf, "spark", 329.0, 1.5, n=18, color="#ffffff", r=1.4)
    s.shake(tf, 0.35, 0.18)
    s.feed(tf + 0.3, "KAI was flung by the Ender Dragon", "#ffffff")
    s.facezoom("kai", tf - 0.05, 0.9, 3.2, 2.7)
    s.cam(tk - 0.4, 328.0, 2.0, 14, cut=True, wp=9)
    s.cam(tf + 0.1, 318.0, 4.0, 34, wp=20)
    # RED: bed bombs; the third explosion lands exactly on the breakdown
    s.hold("red", perch, "bed")
    hud(s, perch, [("bow", 1), ("b_cobble", 20), ("bed", 4), ("arrow", 31)], sel=2)
    t = runto(s, "red", perch + 0.2, 325.2, speed=8, face=1)
    s.act("red", tf + 0.3, "shock", 0.7)
    s.act("red", tf + 1.4, "point", 0.6)
    tes = [BRK2 - 4.2, BRK2 - 2.8, BRK2 - 1.4, BRK2]
    for k, te in enumerate(tes):
        tk = te - 0.8
        s.act("red", tk, "place", 0.35)
        s.bed(tk + 0.15, 327, 0, "red", gone=te - 0.05)
        s.snd(tk + 0.15, "block.wool.place", 0.5, prio=1)
        s.explode(te, 328.4, 0.9, size=2.4 + 0.35 * k, big=True, seed=50 + k)
        s.mact("dragon", te, "hurt", 0.5)
        s.snd(te + 0.1, "entity.ender_dragon.hurt", 0.9, prio=2)
        s.go("red", te - 0.45, 0.45, 323.4, mode="run", face=1)
        s.go("red", te + 0.25, 0.4, 325.2, mode="run", face=1)
        s.chat(tk + 0.15, "Bed bomb!", "#ffaa00")
    s.cam(tes[0] - 1.2, 327.5, 1.8, 15, cut=True, wp=10)
    s.cam(BRK2 - 0.2, 327.5, 1.8, 12, wp=8)
    s.beam_mobs(t0, kills["c1"] - t0, "c1", "dragon", w=0.2)
    s.beam_mobs(t0, kills["c2"] - t0, "c2", "dragon", w=0.2)
    s.beam_mobs(t0, BRK2 - t0, "c3", "dragon", w=0.2)
    s.key["bombs"] = tes[0] - 0.8


def dragon_dies(s):
    """breakdown: the dragon dies (glow, rays, xp), the timer stops, SPEEDRUN COMPLETE, KAI walks up - GG"""
    td = BRK2
    s.mact("dragon", td, "die", 3.4)
    s.act("red", td + 0.5, "shock", 1.0)
    s.facezoom("red", td + 0.3, 1.8, 3.0, 2.4)
    s.act("red", td + 1.8, "block", 1.2)
    s.snd(td, "entity.ender_dragon.death", 1.0, prio=3)
    s.rays(td, 3.6, 331.0, 3.0, n=10, seed=4)
    s.shake(td, 3.0, 0.08)
    for k in range(8):
        s.burst(td + 0.3 * k, "xp", 331.0 + (k % 3 - 1) * 1.2, 3.0 + k * 0.4, n=10, seed=60 + k)
        s.snd(td + 0.3 * k, "entity.experience_orb.pickup", 0.4, pitch=0.8 + 0.05 * k, prio=1)
    [e for e in s.events if e["type"] == "mob" and e["id"] == "dragon"][0]["gone"] = td + 3.4
    s.explode(td + 3.4, 331.0, 3.0, size=5.5, big=True, seed=77)
    s.chat(td + 3.4, "The Ender Dragon has been slain!", "#ff55ff")
    s.cam(td, 328, 3.0, 26, wp=16, xp=328)
    s.cam(td + 3.4, 327, 2.4, 20, wp=12, xp=326)
    tc = td + 3.4
    s.key["stop"] = tc
    s.hold("red", tc, None)
    s.toast(tc + 0.4, "Free the End", item="diamond", dur=3.5)
    s.snd(tc + 0.4, "entity.player.levelup", 0.6, prio=2)
    s.facezoom("red", tc + 0.9, 1.5, 3.0, 2.5)
    s.title(tc + 0.6, "SPEEDRUN COMPLETE!", 4.0, sub=f"{int(FINAL_TIME // 60):02d}:{FINAL_TIME % 60:05.2f}  -  RED WINS", color="#55ff55", k=11, y=0.26, subColor="#ffffff")
    splits(s, tc + 0.4, split_rows({"Overworld": fmt(268), "Nether": fmt(575), "Stronghold": fmt(655), "The End": fmt(FINAL_TIME)}), "DNF")
    s.act("red", tc + 0.6, "cheer", 2.0)
    # KAI walks up: GG
    s.teleport("kai", tc + 4.0, 316.0, 0, face=1)
    t = runto(s, "kai", tc + 4.1, 322.4, speed=3.5, mode="walk")
    s.go("red", tc + 4.0, 0.01, 325.2, 0, mode="stand", face=-1, steps=False)
    s.cam(tc + 4.0, 323.8, 1.4, 9, cut=True, wp=6)
    s.cam(GROOVE - 0.2, 323.8, 1.4, 7.5, wp=5, lin=True)
    s.facezoom("kai", t + 0.15, 1.3, 3.0, 2.5)
    s.facezoom("red", t + 1.55, 1.2, 3.0, 2.5)
    s.chat(t + 0.2, "<KAI> gg. rematch?", "#ffffff")
    s.act("kai", t + 0.4, "point", 0.6)
    s.act("red", t + 1.6, "taunt", 1.0)
    s.chat(t + 2.2, "<RED> gg", "#ff5555")
    s.syn(GROOVE - 1.0, "whoosh", 0.4, prio=2, dur=1.0, lo=200, hi=3200, rising=True)
    check(t + 2.6, GROOVE, "gg")


def celebration(s):
    t = GROOVE
    x = 324.0
    s.flash(t, 0.2, 0.45, "#ffe9a0")
    s.act("red", t, "cheer", 4.0)
    s.act("kai", t + 0.2, "cheer", 3.6)
    s.burst(t + 0.2, "confetti", x, 6.0, n=120, seed=14)
    s.burst(t + 2.4, "confetti", x + 2, 7.0, n=100, seed=15)
    for dt, dx, rise, cols in ((0.3, -3, 3.4, ["#55ff55", "#ffffff", "#ffd23a"]), (1.0, 4, 4.4, ["#ff55ff", "#ffffff", "#5fd1ff"]),
                               (1.8, -5, 4.0, ["#ffd23a", "#ff4040", "#ffffff"]), (2.7, 2, 4.6, ["#5fd1ff", "#55ff55"])):
        s.firework(t + dt, x + dx, 2.0, rise=rise, colors=cols)
    s.cam(t, x, 1.8, 14, cut=True, wp=9)
    s.cam(t + 4.0, x, 3.0, 24, wp=14)
    s.cam(TOTAL - 0.5, 330, 8.0, 80, wp=40)
    e = t + 4.2
    s.title(e, "CAN YOU BEAT 12:11?", 2.8, sub="Comment your best time!", color="#ffffff", k=12, y=0.3, subColor="#ffe45a")
    s.title(e + 3.0, "SUBSCRIBE", TOTAL - e - 3.0, sub="for the rematch", color="#ff5555", k=13, y=0.3, subColor="#ffffff")
    s.syn(e + 3.0, "ding", 0.3, prio=2, freq=1318, dur=0.8)
    s.fade(TOTAL - 1.4, 1.4, out=True, keep=True)


def build():
    random.seed(75)
    s = Story(total=TOTAL, bg="sky")
    s.use_3d(LOOK)
    s.key = {}
    world(s)
    s.actor("red", 2.0, 0, RED, name="RED", hold=None, face=1, hidden=True)
    s.actor("kai", 4.0, 0, KAIC, name="KAI", model="player", skin="kai", armor=None, hold=None, face=-1, hidden=True)
    s.set_timer([(a, b) for a, b in TIMER], frozen=STOP)
    intro(s)
    s.facezoom("red", BEAT - 0.15, 2.2, 3.0, 2.6)       # the title slams over RED's face while both start to sprint
    t = wood(s)
    t = dig(s, t)
    t = kai_portal(s, t + 0.2)
    s.key["kai_portal_end"] = t
    t = lava(s, t)
    s.key["lava_end"] = t
    portal(s, t)
    nether_arrival(s)
    t = fortress(s)
    t = ender_eyes(s, t)
    s.key["eyes_end"] = t
    stronghold(s, t)
    the_end(s)
    dragon_dies(s)
    celebration(s)
    s.short_map([(START, TOTAL, 1.0)])                   # the long video starts on the title
    return s


def music(total, s, real=False):
    """phonk (own synthesis): groove from the title, breakdowns on the Nether arrival and the dragon's death (low-pass filtered), peak in the End"""
    v = lambda t: t - START                                                            # noqa: E731
    secs = [(v(BEAT), v(BEAT) + 19.2, "drive"), (v(BEAT) + 19.2, v(BRK1), "full"), (v(BRK1), v(BACK1), "break"), (v(BACK1), v(BACK1) + 20.2, "drive"),
            (v(BACK1) + 20.2, v(PEAK), "full"), (v(PEAK), v(BRK2), "full"), (v(BRK2), v(GROOVE), "break"), (v(GROOVE), v(GROOVE) + 8.0, "full"),
            (v(GROOVE) + 8.0, total + 0.5, "outro")]
    if real:                                                                           # real phonk (CC0): "Burnin' Rubber"
        x, kk = realphonk.cut("ap_burnin_rubber.mp3", 40.0, total + 0.5)
        phonk.KICKS[:] = kk
    else:
        x = phonk.track(total + 0.5, [(max(0.0, a), b, k) for a, b, k in secs])
    x = filter_music(x, [(v(BRK1) + 0.1, v(BACK1) - 1.2, 0.4, 1.2), (v(BRK2) + 0.2, v(GROOVE) - 1.0, 0.4, 1.0), (total - 5.5, total + 1, 2.5, 0.0)], cutoff=700.0)
    fo = int(2.0 * phonk.SR)
    x[-fo:] *= np.linspace(1, 0, fo)
    return x


# ---------------------------------------------------------------------------------------------- the Short (episode 80)
def short_parts(s):
    k = s.key
    return [
        (BEAT - 0.12, BEAT + 1.8, 1.0),                # title + start (the Short starts on the title)
        (BEAT + 1.8, k["wood_end"], 2.6),              # wood
        (k["wood_end"], k["dig_end"], 3.6),            # staircase, iron, diamonds
        (k["dig_end"] + 0.2, k["kai_portal_end"], 2.6),  # KAI's ruined portal
        (k["kai_portal_end"], BRK1 + 0.4, 3.4),        # lava cast + portal
        (BRK1 + 0.4, BACK1, 3.6),                      # nether arrival + bridging
        (BACK1, k["kai_lava"] + 1.6, 1.45),            # blaze + duel + lava
        (k["fortress_end"], k["eyes_end"], 2.8),       # enderman, eyes
        (k["eyes_end"], PEAK, 2.5),                    # stronghold
        (PEAK, BRK2 - 0.3, 1.75),                      # the End
        (BRK2 - 0.3, BRK2 + 4.6, 1.0),                 # dragon dies + timer stops
        (GROOVE, GROOVE + 3.0, 1.0),                   # celebration
        (GROOVE + 7.2, GROOVE + 9.6, 1.0),             # subscribe
    ]


def music_short(total, s, real=False):
    """phonk for the Short: groove from the title, breakdown on the Nether arrival and on the dragon's death, peak in the End, outro"""
    tsf = lambda t: s.to_short(t)[0]                                                   # noqa: E731
    a, b, c, d, e = tsf(BRK1 + 0.4), tsf(BACK1), tsf(PEAK), tsf(BRK2 - 0.3), tsf(GROOVE)
    mid = a * 0.5
    secs = [(0.0, mid, "drive"), (mid, a, "full"), (a, b, "break"), (b, c, "drive"), (c, d, "full"), (d, e, "break"), (e, total + 0.5, "outro")]
    if real:
        x, kk = realphonk.cut("ap_burnin_rubber.mp3", 40.0, total + 0.5)
        phonk.KICKS[:] = kk
    else:
        x = phonk.track(total + 0.5, secs)
    x = filter_music(x, [(a + 0.1, b - 0.4, 0.3, 0.4), (d + 0.2, e - 0.3, 0.3, 0.4), (total - 3.0, total + 1, 1.5, 0.0)], cutoff=700.0)
    fo = int(1.5 * phonk.SR)
    x[-fo:] *= np.linspace(1, 0, fo)
    return x
