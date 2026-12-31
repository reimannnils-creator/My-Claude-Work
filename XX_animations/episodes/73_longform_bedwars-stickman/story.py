"""Bedwars stickman animation (RED vs BLUE) - ONE script for the long video (episode 73, 16:9, ~78 s) and the Short (episode 74, 9:16).

Story: team intro + countdown -> RED builds his bed defence -> generator, item shop -> both teams bridge to the middle island -> RED opens the loot
chest (diamond sword, TNT, golden apple, ender pearl) -> first fight, BLUE is knocked into the void -> RED bridges the gap and breaks BLUE's two
walls with an axe -> TNT -> BED DESTROYED -> final duel (arrows, reflected fireball, pearl, block clutch, flank) -> FINAL KILL -> VICTORY.
Original choreography; all art and sounds come from the vanilla game files, music is licensed (see UPLOAD.md).
"""
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
from stagelib import Story, music_segment  # noqa: E402
import audio_lib as A  # noqa: E402
import numpy as np  # noqa: E402

RED, BLUE = "#e8332a", "#2f6fe8"
AX = 66                                   # mirror axis: x' = AX - x
TOTAL = 78.0
MUSIC_GAIN = 0.95
T_GO = 6.1
DY = 1.0                                  # camera height above the feet in follow shots
DROP, CHORD = 31.3, 97.0                  # hunted.mp3: big hit at 31.3 s (-> title slam), last chord at 97.0 s (-> VICTORY)
PLANKS = [(1, 0), (4, 0), (1, 1), (2, 1), (3, 1), (4, 1)]
WOOL = [(5, 0), (5, 1), (5, 2), (1, 2), (2, 2), (3, 2), (4, 2)]


def mir(x):
    return AX - x


def runto(s, a, t, x, speed=8.0, mode="run", face=None):
    x0, _ = s.pos(a, t)
    d = max(0.05, abs(x - x0) / speed)
    s.go(a, t, d, x, mode=mode, face=face)
    return t + d


def strike(s, t, att, vic, kb=2.2, crit=False, reach=1.25, hp=None, big=False):
    """attacker dashes next to the victim (arriving just before t), hits at t; victim is knocked back; hp = RED's new health"""
    vx, _ = s.pos(vic, t)
    ax0, _ = s.pos(att, t - 0.7)
    d = 1 if vx >= ax0 else -1
    target = vx - d * reach
    dist = abs(target - ax0)
    dur = min(0.45, max(0.14, dist / 9.0))
    s.go(att, t - 0.06 - dur, dur, target, mode="run", face=d)
    s.hit(t, att, vic, kb=kb, crit=crit)
    s.shake(t + 0.08, 0.14, 0.05 if not big else 0.12)
    if big:
        s.flash(t + 0.08, 0.1, 0.4)
        s.snd(t + 0.1, "entity.player.attack.knockback", 0.6, prio=2)
    if hp is not None:
        s.hearts(t + 0.1, hp)


def bridge_ramp(s, a, t0, x_to, block, p0, p1):
    """sneak bridge whose tempo ramps from p0 s/block to p1 s/block (block-place pop + rising pitch); returns the end time"""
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


def wall(s, a, t, x, block="wool_blue", cells=(0, 1, 2), gap=0.25):
    """actor places a column of blocks (arm pops + rising pitch); returns the end time"""
    for i, y in enumerate(cells):
        s.act(a, t + i * gap, "place", gap * 0.95)
        s.place(t + i * gap + 0.1, x, y, block, pitch=0.9 + 0.2 * i)
    return t + len(cells) * gap


# ---------------------------------------------------------------------------------------------- arena
def island(s, x0, x1, seed):
    import random
    r = random.Random(seed)
    s.fill(x0, -1, x1, -1, "grass")
    s.fill(x0, -2, x1, -2, "dirt")
    s.fill(x0 + 1, -3, x1 - 1, -3, lambda x, y: "dirt" if r.random() < 0.8 else "coal_ore")
    s.fill(x0 + 2, -4, x1 - 2, -4, lambda x, y: "stone" if r.random() < 0.85 else "iron_ore")
    s.fill(x0 + 4, -5, x1 - 4, -5, "stone")
    s.fill(x0 + 5, -6, x1 - 5, -6, "stone")


def arena(s):
    island(s, 0, 13, 4)
    island(s, 53, 66, 5)
    island(s, 29, 37, 6)
    s.fill(10, 0, 10, 0, "iron_block")                           # generators: iron on the team islands, diamonds in the middle
    s.fill(mir(10), 0, mir(10), 0, "iron_block")
    s.fill(33, 0, 33, 0, "diamond_block")
    s.chest(-1, 32, 0)                                           # loot chest (opens later)
    s.bed(-1, 2, 0, "red")
    s.bed(-1, mir(3), 0, "blue")                                 # BLUE bed occupies cells 63, 64 (mirror of 2, 3)
    for (x, y) in PLANKS:                                        # BLUE's defence is complete from the start
        s.fill(mir(x), y, mir(x), y, "planks")
    for (x, y) in WOOL:
        s.fill(mir(x), y, mir(x), y, "wool_blue")
    s.villager(-1, 12, 0, name="ITEM SHOP", yaw=-24)
    chest = [e for e in s.events if e["type"] == "chest"][0]
    bed_blue = [e for e in s.events if e["type"] == "bed" and e["color"] == "blue"][0]
    return dict(chest=chest, bed_blue=bed_blue)


def hud(s, t, slots, sel=0):
    s.hotbar(t, slots + [None] * (9 - len(slots)), sel=sel)


def sidebar(s, t, red="BED", blue="BED", left=2):
    s.sidebar(t, "BED WARS", [("", "#fff"), (f"R Red   {red}", "#ff5555"), (f"B Blue  {blue}", "#5555ff"), ("", "#fff"), (f"Players left: {left}", "#aaaaaa")])


SLOTS_FULL = [("diamond_sword", 1), ("b_wool_red", 16), ("iron_axe", 1), ("b_tnt", 4), None, ("pearl", 1)]


# ---------------------------------------------------------------------------------------------- scenes
def intro(s, t_title):
    """title slam on the big hit of the music, team intro close-ups under the countdown, wide shot again for GO"""
    s.cam(0, 33, 3.2, 74, wp=34)
    s.cam(3.0, 33, 3.2, 68, wp=30)
    sidebar(s, 0.2)
    s.title(t_title, "BED WARS", 2.6, sub="STICKMAN EDITION", color="#ffaa00", k=13, y=0.26)
    s.flash(t_title, 0.2, 0.6, "#ffffff")
    s.shake(t_title, 0.4, 0.12)
    s.syn(t_title, "boom", 0.5, prio=2, dur=1.2)
    s.chat(t_title + 0.6, "The game starts in 5 seconds!", "#ffff55")
    for i, n in enumerate("54321"):
        tt = 1.3 + i * 0.95
        s.title(tt, n, 0.9, color=["#55ff55", "#ffff55", "#ffaa00", "#ff5555", "#ff2222"][i], k=18, y=0.58)
        s.syn(tt, "ding", 0.3, prio=2, freq=[880, 988, 1109, 1319, 1760][i], dur=0.5)
    # team intro: RED flexes, BLUE waves (close-ups cut in under "3" and "2")
    s.cam(3.2, 7.4, 1.3, 8.5, cut=True)
    s.act("red", 3.25, "cheer", 0.85)
    s.chat(3.25, "RED team: ready!", "#ff5555")
    s.cam(4.15, 58.6, 1.3, 8.5, cut=True)
    s.act("blue", 4.2, "wave", 0.85)
    s.chat(4.2, "BLUE team: ready!", "#5555ff")
    s.cam(5.1, 33, 3.2, 66, cut=True, wp=34)
    s.syn(T_GO - 0.8, "whoosh", 0.5, prio=2, dur=0.8, lo=200, hi=3000, rising=True)


def defense(s):
    """GO! -> RED builds planks + wool around his bed, place pops speed up"""
    t0 = T_GO
    s.flash(t0, 0.18, 0.7)
    s.title(t0, "GO!", 1.1, color="#55ff55", k=16, y=0.4)
    s.syn(t0, "boom", 0.35, prio=2, dur=1.0)
    s.chat(t0, "The game has started!", "#55ff55")
    s.cam(t0, 7.5, 1.6, 26, cut=True)
    s.cam(t0 + 0.6, 7.5, 1.3, 19)
    sidebar(s, t0)
    hud(s, t0, [("wood_sword", 1)])
    s.hearts(t0, 20)
    s.teleport("red", t0, 7.9, 0, face=-1)
    t = t0 + 0.65
    order = PLANKS + WOOL
    for i, (x, y) in enumerate(order):
        gap = 0.2 - 0.09 * (i / (len(order) - 1))
        s.act("red", t, "place", gap * 0.95)
        s.place(t + gap * 0.3, x, y, "planks" if (x, y) in PLANKS else "wool_red", pitch=0.85 + 0.5 * i / (len(order) - 1))
        t += gap
    return t


def shop(s, t):
    """iron generator + item shop villager: RED picks up iron, buys wool and an axe"""
    drops = []
    for i in range(10):
        td = 1.0 + 1.35 * i
        rx = 10.5 + [-0.9, 0.6, -0.4, 0.9, -0.7, 0.3, -1.0, 0.7, -0.3, 0.5][i]
        drops.append((td, s.drop(td, "iron", 10.5, 1.4, rx, 0.05, fly=0.6, hop=1.4)))
        s.snd(td, "entity.item.pickup", 0.12, pitch=0.7, prio=0)
    s.follow("red", t + 0.2, t + 5.6, 19, dy=DY, tau=0.4)
    t = runto(s, "red", t + 0.2, 9.9, speed=7)
    for k, (td, did) in enumerate([d for d in drops if d[0] < t - 0.3][-5:]):
        s.pickup(t + 0.05 + k * 0.13, did, "red")
    s.burst(t + 0.2, "xp", 10.2, 1.0, n=6, seed=3)
    t = runto(s, "red", t + 0.7, 11.3, speed=4.5, mode="walk", face=1)
    s.snd(t + 0.1, "entity.villager.trade", 0.8, prio=2)
    s.act("red", t + 0.1, "point", 0.6)
    s.snd(t + 0.75, "entity.villager.yes", 0.8, prio=2)
    s.burst(t + 0.75, "poof", 12.5, 1.2, n=5, r=0.6, seed=11)
    hud(s, t + 0.75, [("wood_sword", 1), ("b_wool_red", 16), ("iron_axe", 1)], sel=1)
    s.hold("red", t + 0.8, "b_wool_red")
    s.chat(t + 0.75, "You purchased Wool", "#55ff55")
    s.chat(t + 1.05, "You purchased Iron Axe", "#55ff55")
    s.syn(t + 0.8, "ding", 0.25, prio=1, freq=1568, dur=0.4)
    t = runto(s, "red", t + 1.5, 13.4, speed=5, mode="walk", face=1)
    return t


def race(s, t, refs):
    """both teams bridge towards the middle island with accelerating tempo; BLUE's bridge stays 3 blocks short, he has to jump"""
    s.hold("blue", t - 0.8, "b_wool_blue")
    runto(s, "blue", t - 1.0, 53.6, speed=9)
    t_red = bridge_ramp(s, "red", t + 0.1, 28.4, "wool_red", 0.44, 0.26)
    t_blue = bridge_ramp(s, "blue", t + 0.4, 40.6, "wool_blue", 0.46, 0.29)
    s.follow("red", t, t + 2.5, 15, dx=2.6, dy=DY, cut=True)
    s.follow("blue", t + 2.5, t_blue, 15, dx=-2.6, dy=DY, cut=True)
    s.syn(t + 0.1, "whoosh", 0.25, prio=1, dur=1.4, lo=300, hi=2400, rising=True)
    s.streaks(t + 3.4, 1.0, dir=-1, n=14)
    # BLUE jumps the missing three blocks, RED walks up to the chest
    s.hold("blue", t_blue + 0.05, "wood_sword")
    s.go("blue", t_blue + 0.05, 0.6, 37.4, 0, mode="jump", arc=1.7, steps=False)
    s.snd(t_blue + 0.65, "block.grass.break", 0.35, prio=1)
    runto(s, "blue", t_blue + 0.7, 34.4, speed=7)
    s.go("red", t_red + 0.05, 0.6, 31.2, mode="run")
    s.follow("red", t_blue, t_blue + 1.6, 15, dx=2.0, dy=DY, cut=True)
    return max(t_red, t_blue) + 0.7


def chest(s, t, refs):
    """loot chest: lid opens, glow, 4 items hop out and RED picks them up; then a short stand-off"""
    t_open = t + 0.6
    s.act("red", t_open - 0.4, "point", 0.5)
    ch = refs["chest"]
    ch["open"], ch["close"] = t_open, t_open + 2.3
    s.snd(t_open, "block.chest.open", 0.8, prio=2)
    s.snd(t_open + 2.3, "block.chest.close", 0.6, prio=1)
    s.flash(t_open, 0.1, 0.3, "#ffe9a0")
    s.burst(t_open, "spark", 32.5, 1.0, n=12, color="#ffe46a", r=1.3)
    d_sw = s.drop(t_open + 0.05, "diamond_sword", 32.5, 1.0, 30.5, 0.05, fly=0.65, hop=1.8)
    d_tnt = s.drop(t_open + 0.1, "b_tnt", 32.5, 1.0, 29.9, 0.05, count=4, fly=0.65, hop=1.5)
    d_ap = s.drop(t_open + 0.15, "apple", 32.5, 1.0, 30.9, 0.05, fly=0.65, hop=1.6)
    d_pe = s.drop(t_open + 0.2, "pearl", 32.5, 1.0, 29.4, 0.05, fly=0.65, hop=1.7)
    s.syn(t_open + 0.1, "sparkle", 0.35, prio=2, base=1568.0, n=6, step=0.05)
    s.chat(t_open + 0.2, "Loot chest opened!", "#ffaa00")
    tp = t_open + 0.85
    s.go("red", tp - 0.1, 0.35, 30.4, mode="walk")
    for k, did in enumerate([d_sw, d_tnt, d_ap, d_pe]):
        s.pickup(tp + 0.25 + k * 0.2, did, "red")
    s.burst(tp + 0.3, "xp", 30.4, 1.0, n=7, seed=8)
    s.hold("red", tp + 0.3, "diamond_sword")
    hud(s, tp + 0.3, SLOTS_FULL, sel=0)
    s.syn(tp + 0.3, "ding", 0.3, prio=2, freq=1568, dur=0.5)
    s.chat(tp + 0.3, "You got a Diamond Sword!", "#55ffff")
    s.go("red", tp + 1.2, 0.01, 30.4, 0, mode="stand", face=1, steps=False)
    s.follow(("red", "blue"), t, tp + 1.3, 13, dy=DY, tau=0.5)
    # stand-off: slow push-in on both, BLUE gulps, RED points the sword
    ts = tp + 1.3
    s.act("blue", ts, "shock", 0.8)
    s.act("red", ts + 0.2, "point", 0.7)
    s.cam(ts, 32.4, 1.4, 13)
    s.cam(ts + 1.8, 32.4, 1.4, 8.5)
    s.syn(ts, "whoosh", 0.3, prio=1, dur=1.6, lo=400, hi=1800, rising=True)
    return ts + 2.0


def fight1(s, f):
    """first fight on the middle island: hits against RED, he fights back, last hit sends BLUE flying into the void gap (x 38..40)"""
    plan = [(0.6, "blue", "red", 1.5, False, 14), (1.5, "red", "blue", 2.2, True, None), (2.4, "blue", "red", 1.5, False, 8),
            (3.2, "red", "blue", 2.0, False, None), (3.9, "red", "blue", 2.0, False, None), (4.7, "blue", "red", 1.2, False, 4),
            (5.5, "red", "blue", 2.0, False, None), (6.3, "blue", "red", 1.0, False, 2), (7.1, "red", "blue", 2.0, False, None)]
    s.cam(f, 32.4, 1.4, 8.5)
    s.cam(f + 0.5, 32.4, 1.3, 13)
    for dt, a, v, kb, crit, hp in plan:
        strike(s, f + dt, a, v, kb=kb, crit=crit, hp=hp)
    tf = f + 7.9
    strike(s, tf, "red", "blue", kb=4.2, crit=True, big=True)
    t_land = tf + 0.08 + 0.5
    s.fall_into_void("blue", t_land, to_y=-16, dur=1.3, x_drift=0.5)
    s.syn(t_land, "whoosh", 0.4, prio=2, dur=1.3, lo=2500, hi=300, rising=False)
    s.feed(t_land + 0.3, "BLUE was knocked into the void by RED", "#ffffff")
    s.chat(t_land + 0.3, "BLUE was knocked into the void by RED.", "#aaaaaa")
    s.follow(("red", "blue"), f + 0.5, tf + 0.8, 13, dy=DY, tau=0.4)
    return t_land + 1.3


def approach(s, a):
    """RED eats the golden apple, bridges the void gap and sprints over BLUE's bridge; BLUE respawns and walls the bridge TWICE, RED chops through with the axe"""
    # --- apple
    s.hold("red", a, "apple")
    s.act("red", a + 0.05, "eat", 1.3)
    for k in range(3):
        s.snd(a + 0.25 + 0.38 * k, "entity.generic.eat", 0.6, prio=2)
    s.hearts(a + 1.4, 20)
    s.burst(a + 1.4, "xp", 31.0, 1.2, n=8, seed=21)
    s.syn(a + 1.4, "ding", 0.3, prio=2, freq=1318, dur=0.6)
    s.hold("red", a + 1.5, "b_wool_red")
    hud(s, a + 1.5, [("diamond_sword", 1), ("b_wool_red", 16), ("iron_axe", 1), ("b_tnt", 4), None, ("pearl", 1)], sel=1)
    s.follow("red", a - 0.2, a + 1.7, 10, dy=1.2, tau=0.4)
    # --- BLUE respawns on his island and builds wall #1 on his bridge
    tr = a + 0.6
    s.teleport("blue", tr, 57.0, 0, face=-1)
    s.vis("blue", tr + 0.02, True)
    s.burst(tr + 0.02, "poof", 57.5, 0.9, n=8, r=0.9, seed=5)
    s.snd(tr + 0.02, "entity.enderman.teleport", 0.5, prio=1)
    s.hold("blue", tr + 0.05, "b_wool_blue")
    t = runto(s, "blue", tr + 0.3, 48.7, speed=9)
    t_wall1 = wall(s, "blue", t, 47)
    s.go("blue", t_wall1, 0.01, 48.7, 0, mode="stand", face=-1, steps=False)
    s.act("blue", t_wall1, "point", 0.6)
    # --- RED: gap bridge + sprint to wall #1
    t = runto(s, "red", a + 1.7, 37.4, speed=8)
    t = bridge_ramp(s, "red", t + 0.05, 40.4, "wool_red", 0.26, 0.2)
    s.streaks(t, 1.1, dir=-1, n=18)
    t = runto(s, "red", t + 0.05, 45.9, speed=9.5)
    s.follow("red", a + 1.7, t + 0.2, 15, dx=3.0, dy=DY, tau=0.35)
    t1 = t
    # --- axe: break wall #1 (cracks + chips + wool sounds)
    s.hold("red", t1 + 0.1, "iron_axe")
    hud(s, t1 + 0.1, [("diamond_sword", 1), ("b_wool_red", 16), ("iron_axe", 1), ("b_tnt", 4), None, ("pearl", 1)], sel=2)
    s.act("red", t1 + 0.3, "mine", 0.5, rate=3)
    s.brk(t1 + 0.3, 47, 0, dur=0.5)
    s.act("red", t1 + 0.8, "mine", 0.5, rate=3)
    s.brk(t1 + 0.8, 47, 1, dur=0.5)
    s.cam(t1 + 0.05, 46.6, 1.4, 9, cut=True)
    # --- BLUE retreats and builds wall #2 while RED goes through wall #1
    s.hold("blue", t1 + 0.4, "b_wool_blue")
    tb = runto(s, "blue", t1 + 0.5, 52.6, speed=7)
    wall(s, "blue", tb, 51, gap=0.22)
    t_clear = t1 + 1.4
    t = runto(s, "red", t_clear, 49.6, speed=9.5)
    s.streaks(t_clear, 0.5, dir=-1, n=10)
    # --- wall #2: RED chops again, faster
    s.act("red", t + 0.15, "mine", 0.4, rate=3)
    s.brk(t + 0.15, 51, 0, dur=0.4)
    s.act("red", t + 0.55, "mine", 0.4, rate=3)
    s.brk(t + 0.55, 51, 1, dur=0.4)
    s.cam(t_clear + 0.1, 50.4, 1.4, 9, cut=True)
    runto(s, "blue", t + 0.5, 57.0, speed=8)
    s.hold("blue", t + 0.9, "stone_sword")
    t_c2 = t + 1.0
    s.hold("red", t_c2, "diamond_sword")
    hud(s, t_c2, SLOTS_FULL, sel=0)
    t_end = runto(s, "red", t_c2, 54.0, speed=9.5)
    s.streaks(t_c2, 0.7, dir=-1, n=14)
    s.follow("red", t_c2, t_end + 0.2, 14, dx=2.5, dy=DY, cut=True)
    return t_end


def island_fight(s, i, refs):
    """RED beats BLUE back at the west end of his island, places TNT next to the wool wall and runs; boom - the shell and the bed are gone"""
    strike(s, i + 0.5, "blue", "red", kb=1.5, hp=14)
    strike(s, i + 1.3, "red", "blue", kb=2.0)
    strike(s, i + 2.1, "blue", "red", kb=1.3, hp=12)
    strike(s, i + 2.9, "red", "blue", kb=2.0)
    strike(s, i + 3.6, "red", "blue", kb=1.8, crit=True)
    s.follow(("red", "blue"), i - 0.2, i + 4.2, 12, dy=DY, tau=0.4)
    tt = i + 4.3
    s.hold("red", tt - 0.2, "b_tnt")
    hud(s, tt - 0.2, SLOTS_FULL, sel=3)
    s.go("red", tt - 0.2, 0.25, 57.3, mode="run")
    s.act("red", tt, "place", 0.3)
    te = s.tnt(tt + 0.1, 60, 0, fuse=2.3, r2=30, seed=13)
    s.cam(tt, 58.5, 1.4, 10, cut=True)
    s.act("blue", tt + 0.4, "shock", 1.0)
    runto(s, "red", tt + 0.5, 54.2, speed=7)
    s.hold("red", tt + 0.6, "diamond_sword")
    hud(s, tt + 0.6, [("diamond_sword", 1), ("b_wool_red", 16), ("iron_axe", 1), ("b_tnt", 3), None, ("pearl", 1)], sel=0)
    s.cam(tt + 1.6, 57.0, 1.6, 17)
    # explosion: the shell around the bed and the bed vanish; BLUE is blasted west
    refs["bed_blue"]["gone"] = te
    s.burst(te, "chips", 63.5, 0.4, block="wool_blue", n=18, seed=3)
    s.burst(te + 0.05, "chips", 62.0, 1.0, block="planks", n=16, seed=4)
    s.shake(te, 0.9, 0.3)
    s.act("blue", te, "hurt", 0.5)
    s.go("blue", te, 0.7, 56.4, 0, mode="knock", arc=2.2, face=1, steps=False)
    s.cam(te - 0.05, 58.0, 2.0, 22, cut=True)
    s.snd(te + 0.25, "entity.ender_dragon.growl", 0.9, prio=2)
    s.title(te + 0.3, "BED DESTROYED!", 2.6, sub="You will no longer respawn!", color="#ff5555", k=11, y=0.3)
    s.chat(te + 0.3, "BED DESTRUCTION > Blue Bed was destroyed by RED!", "#ffaa00")
    sidebar(s, te + 0.3, blue="1", left=2)
    s.grade(te + 0.05, 0.1, sat=0.0, bright=0.85)
    s.grade(te + 0.45, 0.4, sat=0.0, bright=1.0)
    return te + 2.2


def final_duel(s, a0, refs):
    """swords, arrows (RED jumps two, the third hits), BLUE's fireball reflected by RED, ender pearl, block clutch, flank over BLUE, last hit"""
    s.hold("blue", a0 - 0.5, "stone_sword")
    s.follow(("red", "blue"), a0 - 0.4, a0 + 3.6, 14, dy=DY, tau=0.4, cut=True)
    # --- A: sword trade
    strike(s, a0 + 0.2, "blue", "red", kb=1.8, hp=14)
    strike(s, a0 + 1.1, "red", "blue", kb=2.0)
    strike(s, a0 + 1.9, "red", "blue", kb=2.0, crit=True)
    strike(s, a0 + 2.7, "blue", "red", kb=1.6, hp=8)
    # --- B: BLUE runs east, draws the bow and shoots three arrows; RED dodges the first two
    b0 = a0 + 3.6
    s.hold("blue", b0, "bow")
    runto(s, "blue", b0, 63.0, speed=10)
    s.follow(("red", "blue"), b0, b0 + 4.2, 20, dy=DY, tau=0.6)
    rx, _ = s.pos("red", b0 + 0.1)
    for k, ts in enumerate((b0 + 0.9, b0 + 1.8, b0 + 2.7)):
        bx, _ = s.pos("blue", ts)
        s.act("blue", ts - 0.15, "point", 0.4)
        s.snd(ts, "entity.arrow.shoot", 0.7, prio=2)
        flight = 0.42
        s.proj(ts, "arrow", bx - 0.6, 1.15, rx, 1.1, flight, arc=0.12, size=0.8)
        if k < 2:
            s.go("red", ts + flight - 0.3, 0.6, rx, 0, mode="jump", arc=1.9, face=1, steps=False)
        else:
            s.act("red", ts + flight, "hurt", 0.4)
            s.hearts(ts + flight + 0.05, 4)
            s.snd(ts + flight, "entity.arrow.hit", 0.8, prio=2)
            s.snd(ts + flight + 0.05, "entity.player.hurt", 0.55, prio=2)
            s.burst(ts + flight, "spark", rx, 1.3, n=6, color="#ffffff")
    # --- B2: fireball - RED reflects it with a sword swing
    c0 = b0 + 4.0
    s.hold("blue", c0, "fireball")
    bx, _ = s.pos("blue", c0)
    s.act("blue", c0 + 0.1, "throw", 0.4)
    s.snd(c0 + 0.25, "entity.blaze.shoot", 0.7, prio=2)
    s.proj(c0 + 0.25, "fireball", bx - 0.6, 1.3, rx + 0.4, 1.2, 0.85, arc=0.35, spin=True, size=0.7, trail="#ffa030")
    t_hit = c0 + 0.25 + 0.85
    s.act("red", t_hit - 0.15, "swing", 0.3)
    s.snd(t_hit, "item.shield.block", 0.6, prio=2)
    s.burst(t_hit, "spark", rx + 0.5, 1.2, n=10, color="#ffb347", r=1.2)
    s.proj(t_hit, "fireball", rx + 0.4, 1.2, bx - 0.3, 1.0, 0.55, arc=0.2, spin=True, size=0.8, trail="#ffa030")
    t_boom = t_hit + 0.55
    s.explode(t_boom, bx - 0.3, 1.0, size=1.8, big=False, seed=9, flash=False)
    s.act("blue", t_boom, "hurt", 0.5)
    s.go("blue", t_boom, 0.6, min(65.2, bx + 2.2), 0, mode="knock", arc=1.6, face=-1, steps=False)
    s.hold("blue", t_boom + 0.7, "stone_sword")
    # --- C: RED throws the pearl behind BLUE and teleports
    p0 = t_boom + 1.0
    s.hold("red", p0 - 0.4, "pearl")
    hud(s, p0 - 0.4, [("diamond_sword", 1), ("b_wool_red", 16), ("iron_axe", 1), ("b_tnt", 3), None, ("pearl", 1)], sel=5)
    rxp, _ = s.pos("red", p0)
    s.act("red", p0, "throw", 0.4)
    s.snd(p0 + 0.1, "entity.arrow.shoot", 0.5, pitch=0.7, prio=2)
    s.proj(p0 + 0.1, "pearl", rxp + 0.6, 1.3, 66.4, 0.2, 0.75, arc=3.2, spin=True, size=0.55)
    s.follow(("red", "blue"), p0 - 0.2, p0 + 1.0, 18, dy=1.4, tau=0.4)
    tl = p0 + 0.85
    s.burst(tl, "poof", rxp, 0.8, n=8, r=0.9, seed=31)
    s.burst(tl, "poof", 66.4, 0.8, n=8, r=0.9, seed=32)
    s.snd(tl, "entity.enderman.teleport", 0.7, prio=2)
    s.teleport("red", tl, 66.4, 0, face=-1)
    s.hold("red", tl + 0.05, "diamond_sword")
    hud(s, tl + 0.05, [("diamond_sword", 1), ("b_wool_red", 16), ("iron_axe", 1), ("b_tnt", 3), None, None], sel=0)
    # --- D: BLUE hits him east off the island, RED places a block under his feet (clutch), flies over BLUE and knocks him into the void
    d0 = tl + 0.7
    strike(s, d0, "blue", "red", kb=2.9, big=True)
    t_land = d0 + 0.08 + 0.5
    rxn, _ = s.pos("red", t_land)
    s.go("red", t_land, 0.3, rxn, -1.0, mode="fall", steps=False)
    s.place(t_land + 0.1, int(rxn // 1), -2, "wool_red", pitch=1.2)
    s.grade(t_land, 0.12, sat=0.9, bright=0.72, vig=0.7)             # near-death look until he lands on the block
    s.grade(t_land + 0.7, 0.3, sat=0.0, bright=1.0, vig=0.0)
    s.follow(("red", "blue"), d0 + 0.3, t_land + 1.2, 11, dx=-0.5, dy=0.5, tau=0.3)
    s.act("red", t_land + 0.3, "shock", 0.6)
    s.hearts(t_land + 0.3, 2)
    bxc, _ = s.pos("blue", t_land + 1.2)
    tj = t_land + 1.3
    s.go("red", tj, 0.85, bxc - 2.4, 0, mode="jump", arc=3.3, face=-1, steps=False)
    s.follow(("red", "blue"), t_land + 1.5, tj + 1.5, 13, dy=1.2, tau=0.35)
    tf = tj + 0.85 + 0.55
    strike(s, tf, "red", "blue", kb=4.8, crit=True, big=True)
    tvoid = tf + 0.08 + 0.5
    s.fall_into_void("blue", tvoid, to_y=-16, dur=1.3, x_drift=0.6)
    s.syn(tvoid, "whoosh", 0.4, prio=2, dur=1.3, lo=2500, hi=300, rising=False)
    s.grade(tvoid, 0.2, sat=0.85, bright=0.8, vig=0.5)                # last fall in grey, VICTORY brings the colour back
    s.feed(tvoid + 0.1, "BLUE was knocked into the void by RED. FINAL KILL!", "#ffaa00")
    s.chat(tvoid + 0.1, "BLUE was knocked into the void by RED. FINAL KILL!", "#ffaa00")
    sidebar(s, tvoid + 0.1, blue="X", left=1)
    return tvoid + 1.3


def victory(s, t):
    """VICTORY title (colour comes back with a flash), fireworks and confetti, RED cheers"""
    x, _ = s.pos("red", t)
    s.grade(t, 0.25, sat=0.0, bright=1.0, vig=0.0)
    s.title(t, "VICTORY!", 3.6, sub="Red Team wins!", color="#ffaa00", k=15, y=0.3, subColor="#ff5555")
    s.snd(t, "ui.toast.challenge_complete", 0.8, prio=2)
    s.snd(t + 0.2, "entity.player.levelup", 0.6, prio=2)
    s.flash(t, 0.25, 0.55, "#ffe9a0")
    s.act("red", t, "cheer", 4.0)
    s.hearts(t, 20)
    s.firework(t + 0.2, x - 3.5, 2.0, rise=3.4, colors=["#ff4040", "#ffd23a", "#ffffff"])
    s.firework(t + 0.7, x + 3, 2.0, rise=4.6, colors=["#4da3ff", "#ffffff", "#5fff7a"])
    s.firework(t + 1.3, x - 1, 2.0, rise=4.0, colors=["#ff4040", "#ffd23a", "#ff9a3a"])
    s.firework(t + 2.1, x + 4, 2.0, rise=3.2, colors=["#ffffff", "#ffd23a"])
    s.firework(t + 2.8, x - 3, 2.0, rise=4.8, colors=["#5fff7a", "#4da3ff", "#ffffff"])
    s.firework(t + 3.5, x + 1, 2.0, rise=4.2, colors=["#ff4040", "#ffd23a", "#4da3ff", "#5fff7a"])
    s.burst(t + 0.4, "confetti", x, 6.0, n=120, seed=14)
    s.burst(t + 2.5, "confetti", x - 2, 7.0, n=100, seed=15)
    s.cam(t - 0.9, x, 1.0, 12)
    s.cam(t + 0.4, x, 2.2, 14)
    s.cam(t + 5.0, x, 2.6, 18)
    s.chat(t + 0.3, "VICTORY! Red Team won the game!", "#ffaa00")
    return t + 3.2


def outro(s, t):
    s.title(t, "GG!", 2.2, sub="Which Minecraft game next? Comment it!", color="#ffffff", k=14, y=0.3, subColor="#ffe45a")
    s.title(t + 2.3, "SUBSCRIBE", TOTAL - t - 2.3, sub="for more stickman animations", color="#ff5555", k=13, y=0.3, subColor="#ffffff")
    s.syn(t + 2.3, "ding", 0.3, prio=2, freq=1318, dur=0.8)
    s.fade(TOTAL - 0.8, 0.8, out=True, keep=True)


def _build(t_title):
    s = Story(total=TOTAL, bg="sky")
    refs = arena(s)
    s.actor("red", 7.0, 0, RED, name="RED", hold="wood_sword", face=1)
    s.actor("blue", 59.0, 0, BLUE, name="BLUE", hold="wood_sword", face=-1)
    s.key = {"go": T_GO}
    intro(s, t_title)
    t = defense(s)
    s.key["defense_end"] = t
    t = shop(s, t + 0.3)
    s.key["shop_end"] = t
    t = race(s, t, refs)
    s.key["chest"] = t
    t = chest(s, t, refs)
    s.key["fight1"] = t
    t = fight1(s, t)
    s.key["fight1_end"] = t
    t = approach(s, t + 0.2)
    s.key["approach_end"] = t
    t = island_fight(s, t + 0.2, refs)
    s.key["bed_destroyed"] = t - 2.2
    t = final_duel(s, t, refs)
    s.key["final_kill"] = t - 1.3
    t = victory(s, t + 0.3)
    s.key["victory"] = t - 3.2
    outro(s, t + 4.0)
    s.key["outro"] = t + 4.0
    return s


def build():
    s0 = _build(0.3)
    start = CHORD - s0.key["victory"]                 # music offset so that the last chord lands on VICTORY
    t_title = min(1.2, max(0.0, DROP - start))        # ... and the big hit lands on the title slam
    s = _build(t_title)
    s.key["music_start"] = start
    s.key["t_title"] = t_title
    return s


def music(total, s):
    """hunted.mp3 from the chosen offset until just after the last chord, then a soft synthesised outro (the channel's own music) under the end card"""
    start = s.key["music_start"]
    t_end = s.key["victory"] + 1.0                     # where the track has died away
    main = music_segment("hunted.mp3", start, t_end + 0.4, fade_in=0.6, fade_out=0.5)
    n = int((total + 2.0) * A.SR)
    out = np.zeros(n, dtype=np.float32)
    out[: len(main)] = main
    outro_x = A.music_minecraft(total - (t_end - 0.8) + 0.6, bpm=84, seed=73)
    outro_x *= 0.05 / (np.sqrt((outro_x ** 2).mean()) + 1e-9)
    k = int(0.8 * A.SR)
    outro_x[:k] *= np.linspace(0, 1, k)
    i0 = int((t_end - 0.8) * A.SR)
    out[i0: i0 + len(outro_x)] += outro_x[: n - i0]
    return out


# ---------------------------------------------------------------------------------------------- the Short (episode 74)
def short_parts(s):
    """(story_start, story_end, speed) in playing order: cold open with the TNT blast, title slam, then the whole game sped up between the key moments"""
    k = s.key
    te, ti = k["bed_destroyed"], k["t_title"]
    return [
        (te - 0.7, te + 1.3, 1.0),                      # cold open: TNT fuse -> boom -> BED DESTROYED
        (ti - 0.1, ti + 1.3, 1.0),                      # title slam
        (k["go"] - 0.3, k["defense_end"] + 0.3, 2.2),   # GO + bed defence (place pops)
        (k["defense_end"] + 0.3, k["shop_end"], 3.4),   # generator + shop
        (k["shop_end"], k["chest"], 3.0),               # bridge race
        (k["chest"], k["fight1"], 1.6),                 # chest opening + stand-off
        (k["fight1"], k["fight1_end"], 2.0),            # first fight
        (k["fight1_end"], k["approach_end"], 2.4),      # apple, gap, walls
        (k["approach_end"], te - 0.7, 2.0),             # island fight + TNT fuse
        (te - 0.7, te + 2.2, 1.0),                      # the explosion again, in full
        (te + 2.2, k["victory"] - 0.9, 2.1),            # final duel
        (k["victory"] - 0.9, k["victory"] + 3.6, 1.0),  # VICTORY
        (k["outro"], k["outro"] + 2.6, 1.0),            # GG / subscribe
    ]


def music_short(total, s):
    """hunted.mp3 so that the last chord lands on VICTORY of the Short"""
    ts_v = s.to_short(s.key["victory"])[0]
    start = max(0.0, CHORD - ts_v)
    n = int((total + 2.0) * A.SR)
    seg = music_segment("hunted.mp3", start, min(total + 1.0, ts_v + 1.4), fade_in=0.3, fade_out=0.5)
    out = np.zeros(n, dtype=np.float32)
    out[: len(seg)] = seg
    outro_x = A.music_minecraft(max(1.0, total - ts_v - 0.6), bpm=84, seed=74)
    outro_x *= 0.05 / (np.sqrt((outro_x ** 2).mean()) + 1e-9)
    k = int(0.5 * A.SR)
    outro_x[:k] *= np.linspace(0, 1, k)
    i0 = int((ts_v + 0.6) * A.SR)
    out[i0: i0 + len(outro_x)] += outro_x[: max(0, n - i0)]
    return out
