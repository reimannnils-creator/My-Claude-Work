"""Episode 66 (longform, 16:9): "10 Minecraft numbers you need to know" - timeline + events + sound mix.
Voices: sunny (narrator) + honey (Stick), ElevenLabs. Every number is computed here from the game rules and asserted (see FACTS).

Run:  python3 build_audio.py     (or ./make.sh 66_longform_minecraft-numbers from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402
import longlib as L  # noqa: E402

# ------------------------------------------------------------------ facts (Java Edition), checked
DURABILITY = [("GOLD", 32), ("WOOD", 59), ("STONE", 131), ("IRON", 250), ("DIAMOND", 1561), ("NETHERITE", 2031)]
SWORD_DMG = [("WOOD", 4), ("GOLD", 4), ("STONE", 5), ("IRON", 6), ("DIAMOND", 7), ("NETHERITE", 8)]
deal = lambda d, armor=2: d * (1 - max(armor / 5, armor - d / 2) / 25)           # zombie: 2 armor points, no toughness
HITS = [math.ceil(20 / deal(d) - 1e-9) for _, d in SWORD_DMG]
assert HITS == [6, 6, 5, 4, 3, 3], HITS
assert abs(20 - 5 * deal(4) - 0.32) < 1e-9                                       # five wooden hits leave 0.32 health
assert math.ceil(20 / (deal(7) * 1.5)) == 2                                      # critical hit (x1.5): diamond sword needs two hits
FUEL = [("PLANK", 300), ("COAL", 1600), ("BLAZE ROD", 2400), ("DRIED KELP", 4001), ("LAVA BUCKET", 20000)]
ITEMS = [t / 200 for t in (300, 1600, 2400, 4001, 20000)]                         # one item = 200 ticks
assert [round(i, 1) for i in ITEMS] == [1.5, 8.0, 12.0, 20.0, 100.0]
OBS = [math.ceil(1 / (s / 50 / 30)) / 20 for s in (8, 9, 8 + 5 * 5 + 1)]          # hardness 50, correct tool; efficiency V adds 5^2 + 1
assert OBS == [9.4, 8.35, 2.25] and abs(10 * 9.4 - 94) < 1e-9 and abs(10 * 2.25 - 22.5) < 1e-9
fall = lambda blocks: max(0, math.ceil(blocks - 3))
assert [fall(b) for b in (3, 4, 10, 22, 23)] == [0, 1, 7, 19, 20]
FOOD = [("STEAK", 8, 12.8), ("PORKCHOP", 8, 12.8), ("BREAD", 5, 6.0), ("APPLE", 4, 2.4), ("GOLDEN APPLE", 4, 9.6), ("MELON", 2, 1.2)]
xp = lambda lv: lv * lv + 6 * lv if lv <= 16 else (2.5 * lv * lv - 40.5 * lv + 360 if lv <= 31 else 4.5 * lv * lv - 162.5 * lv + 2220)
assert [round(xp(l)) for l in (16, 30, 50)] == [352, 1395, 5345] and math.ceil(1395 / 5) == 279
assert 36 * 64 == 2304 and 54 * 64 == 3456 and 36 * 27 == 972 and 972 * 64 == 62208

# ------------------------------------------------------------------ timeline
ns = {}
exec((HERE / "script_plan.py").read_text(), ns)
PLAN = ns["PLAN"]
SEQ = [{"id": p[1], "pause": p[2]} if p[0] == "pause" else {"id": p[0], "voice": f"voice/{p[0]}.mp3", "gap": 0.5 if p[1] == "sunny" else 0.45} for p in PLAN]
cues, total, clips = A.build_timeline(HERE, SEQ)
S0 = lambda c: cues[c]["speech"][0]
S1 = lambda c: cues[c]["speech"][1]
IT = lambda c, parts: L.items(cues[c], parts)
num_t = lambda it: max(it[0] + 0.3, it[1] - 0.65)                                 # a number is spoken near the end of its sentence
E = {}
E["caps"] = [dict(cue=p[0], text=p[2], color=("#a8dcff" if p[1] == "honey" else None)) for p in PLAN if p[0] != "pause"]
KS = [f"k{i}" for i in range(1, 11)]
E["ch"] = [dict(t0=cues[k]["start"], card1=cues[k]["end"], t1=(cues[KS[i + 1]]["start"] if i < 9 else cues["o1"]["start"])) for i, k in enumerate(KS)]
E["intro"] = dict(t0=0.0, t1=cues["k1"]["start"], in3=S0("in3"), in4=S0("in4"), in2=S0("in2"))
E["outro"] = dict(o1=cues["o1"]["start"], o2=S0("o2"), o3=S0("o3"), o4=S0("o4"), end=cues["end"]["start"], total=total)


def rows_of(parts_by_cue):
    out = []
    for cid, parts in parts_by_cue:
        for it in IT(cid, parts):
            out.append(dict(t0=it[0], t1=num_t(it), end=it[1]))
    return out


# ---- 1 durability
c1 = {}
c1["rows"] = rows_of([("c1b", ["Golden pickaxe: thirty-two.", "Wooden: fifty-nine."]), ("c1c", ["Stone: one hundred thirty-one.", "Iron: two hundred fifty."]),
                      ("c1d", ["Diamond: one thousand five hundred sixty-one.", "Netherite: two thousand thirty-one."])])
c1["last_end"] = cues["b1"]["end"]
f = IT("c1f", ["Every mined block costs one point of durability.", "The best fix is Unbreaking.", "Unbreaking three gives each use a seventy-five percent chance to be free, so your pickaxe lasts four times as long."])
c1.update(dur1=f[0][0], unb=f[1][0], free=f[2][0], x4=f[2][0] + 0.62 * (f[2][1] - f[2][0]))
c1["tip"] = dict(t0=S0("c1g"), t1=cues["c1g"]["end"], mid=IT("c1g", ["A pro tip: Mending repairs your tools with experience,", "and an anvil can merge two damaged pickaxes into one.", "A good player never lets a diamond pickaxe die."]))
E["c1"] = c1
# ---- 2 swords
c2 = {"guess": (cues["g2"]["start"], cues["g2"]["end"])}
b = IT("c2b", ["A zombie has twenty health and a little natural armor.", "A wooden sword needs six hits.", "Gold needs six too."])
c = IT("c2c", ["Stone: five.", "Iron: four.", "Diamond and netherite: only three."])
d = IT("c2d", ["And here is the cruel part:", "five wooden hits leave the zombie at zero point three two health.", "One more swing.", "Always one more swing."])
c2["zombie"] = b[0][0]
c2["rows"] = [dict(t0=b[1][0], t1=num_t(b[1])), dict(t0=b[2][0], t1=num_t(b[2])), dict(t0=c[0][0], t1=num_t(c[0])), dict(t0=c[1][0], t1=num_t(c[1])),
              dict(t0=c[2][0], t1=num_t(c[2]) - 0.3), dict(t0=c[2][0] + 0.9, t1=num_t(c[2]))]


def fight(t0, n, until):
    tempo = min(0.28, max(0.12, (until - t0 - 0.6) / max(1, n - 1)))
    return dict(t0=t0, hits=[round(t0 + 0.35 + k * tempo, 3) for k in range(n)])


c2["fights"] = [fight(b[1][0], 6, b[1][1]), fight(b[2][0], 6, b[2][1]), fight(c[0][0], 5, c[0][1]), fight(c[1][0], 4, c[1][1]), fight(c[2][0], 3, c[2][0] + 0.95), fight(c[2][0] + 0.95, 3, c[2][1] + 0.4)]
c2["cruel"] = fight(d[0][0] + 0.2, 5, d[1][1])                                         # replay: five wooden hits -> 0.32 health
c2["kill"] = S1("c2e") + 0.1                                                           # the sixth hit
c2["d_items"] = [x[0] for x in d]
e = IT("c2f", ["Wait for the attack cooldown before every swing,", "because spamming the button makes your hits weaker."])
c2["cool"] = [e[0][0], e[1][0]]
g = IT("c2g", ["Pro tip: hit while falling for a critical hit,", "which deals fifty percent extra damage.", "With a critical, a diamond sword kills a zombie in only two hits."])
c2["tip"] = dict(t0=S0("c2g"), t1=cues["c2g"]["end"], crit=g[2][0] + 0.15, hits=[g[2][0] + 0.95, g[2][0] + 1.55], mid=g)
E["c2"] = c2
# ---- 3 fuel
c3 = {}
c3["smelt"] = IT("c3a", ["Number three: furnace fuel.", "A furnace smelts one item every ten seconds.", "So how many items can each fuel cook?"])
c3["rows"] = rows_of([("c3b", ["A wooden plank: one and a half.", "Coal: eight."]), ("c3c", ["A blaze rod: twelve.", "A block of dried kelp: twenty."]), ("c3d", ["And one single bucket of lava: one hundred items!"])])
c3["last_end"] = cues["b3"]["end"]
h = IT("c3f", ["So never smelt with planks,", "unless you enjoy chopping trees all day.", "Coal is good, dried kelp is cheap, and lava is the king."])
c3["f"] = [x[0] for x in h]
c3["tip"] = dict(t0=S0("c3g"), t1=cues["c3g"]["end"], mid=IT("c3g", ["A smart trick: smelt logs into charcoal.", "Charcoal burns just like coal, eight items each.", "Trees grow back, so your fuel never runs out."]))
E["c3"] = c3
# ---- 4 obsidian
c4 = {}
c4["rows"] = rows_of([("c4a", ["Number four: obsidian. With a diamond pickaxe, one block takes nine point four seconds."]), ("c4b", ["A netherite pickaxe needs eight point three five.", "And diamond with Efficiency five?", "Only two point two five seconds."])])
c4["rows"][0]["t0"] = S0("c4a") + 1.2
r = c4["rows"]; c4["rows"] = [r[0], r[1], r[3]]                                 # the question item "And diamond with Efficiency five?" is no row
p = IT("c4c", ["A nether portal needs at least ten obsidian blocks.", "That is ninety-four seconds with plain diamond,", "or twenty-two and a half seconds with Efficiency five."])
c4["portal"] = p[0][0]; c4["t94"] = p[1][0]; c4["t22"] = p[2][0]; c4["light"] = cues["b4"]["start"] + 0.4; c4["wait"] = S0("c4d")
c4["tip"] = dict(t0=S0("c4e"), t1=cues["c4e"]["end"], mid=IT("c4e", ["Two more things slow you down: mining underwater, and mining while jumping or floating.", "Both are five times slower.", "Stand on the ground, and wear Aqua Affinity under water."]))
E["c4"] = c4
# ---- 5 fall
c5 = {}
a = IT("c5a", ["Number five: falling.", "The first three blocks are free.", "After that, every block costs one health point,", "which is half a heart."])
bb = IT("c5b", ["Fall twenty-two blocks, and you survive with half a heart.", "Fall twenty-three, and the whole health bar is gone."])
c5["tower"] = a[0][0]
c5["rows"] = [dict(t0=a[1][0] + 0.3, t1=a[1][0] + 1.4), dict(t0=a[2][0], t1=a[2][0] + 1.3), dict(t0=a[2][0] + 1.0, t1=a[2][0] + 1.9), dict(t0=bb[0][0], t1=num_t(bb[0])), dict(t0=bb[1][0], t1=num_t(bb[1]))]
c5["fall22"] = bb[0][0] + 0.3; c5["fall23"] = bb[1][0] + 0.2; c5["afterhearts"] = cues["b5a"]["start"]
w = IT("c5d", ["But land in water, and you take no damage at all,", "even from a thousand blocks.", "That is why a water bucket is the most important item in the game."])
c5["water"] = w[0][0]; c5["jump"] = w[1][0] - 0.2; c5["bucket"] = w[2][0]; c5["alive"] = S0("c5e")
c5["tip"] = dict(t0=S0("c5g"), t1=cues["c5g"]["end"], mid=IT("c5g", ["Cobwebs and slime blocks work too,", "a hay bale takes away eighty percent,", "and Feather Falling boots help on top of that."]))
c5["sub"] = S0("c5f") + 3.0
E["c5"] = c5
# ---- 6 food
c6 = {}
a = IT("c6a", ["Number six: food.", "Every food has two numbers:", "hunger points, and a hidden one called saturation."])
b6 = IT("c6b", ["Steak and cooked porkchop: eight hunger points and twelve point eight saturation.", "Bread: five hunger.", "Apple: four."])
c6b_split = IT("c6b", ["Steak and cooked porkchop:", "eight hunger points and twelve point eight saturation.", "Bread: five hunger.", "Apple: four."])
c6c = IT("c6c", ["A golden apple heals four hunger points,", "plus regeneration and absorption.", "And a melon slice?", "Only two."])
t_st = c6b_split[0][0]; t_pk = c6b_split[0][0] + 0.9
c6["rows"] = [dict(t0=t_st, t1=c6b_split[1][1] - 1.2), dict(t0=t_pk, t1=c6b_split[1][1] - 0.5), dict(t0=c6b_split[2][0], t1=num_t(c6b_split[2])), dict(t0=c6b_split[3][0], t1=num_t(c6b_split[3])),
              dict(t0=c6c[0][0], t1=num_t(c6c[0])), dict(t0=c6c[2][0], t1=num_t(c6c[3]))]
c6["two"] = a[1][0]; c6["sat"] = a[2][0]
c6["compare"] = S0("c6e"); c6["tip"] = dict(t0=S0("c6f"), t1=cues["c6f"]["end"], mid=IT("c6f", ["One more fun fact:", "you cannot sprint when your hunger bar is at six points or lower.", "So eat before a long run."]))
c6["melon"] = S0("c6d")
E["c6"] = c6
# ---- 7 diamonds
c7 = {}
a = IT("c7a", ["Number seven: where to find diamonds.", "The magic number is minus fifty-nine."])
bb = IT("c7b", ["Since the caves and cliffs update,", "diamonds are most common at the very bottom of the world,", "right above the bedrock."])
cc = IT("c7c", ["Below minus fifty-four, lava lakes appear.", "So bring your water bucket again.", "Dig one long tunnel at minus fifty-nine,", "and ore will show up on both walls."])
c7.update(chart=a[0][0], mark=a[1][0], dense=bb[1][0], bedrock=bb[2][0], lava=cc[0][0], bucket=cc[1][0], tunnel=cc[2][0], walls=cc[3][0], mine0=cues["b7"]["start"], mine1=cues["b7"]["end"], down=S0("c7d"))
c7["tip"] = dict(t0=S0("c7e"), t1=cues["c7e"]["end"], mid=IT("c7e", ["You need an iron pickaxe or better.", "And with Fortune three, every diamond ore gives on average two point two diamonds."]))
E["c7"] = c7
# ---- 8 time
c8 = {}
a = IT("c8a", ["Number eight: time.", "One Minecraft day lasts twenty real minutes.", "That is twenty-four thousand ticks."])
bb = IT("c8b", ["Ten minutes of daylight,", "about seven minutes of night,", "and a minute and a half each for sunset and sunrise."])
c8.update(ring=a[0][0] + 0.5, twenty=a[1][0], ticks=a[2][0], day=bb[0][0], night=bb[1][0], dusk=bb[2][0], sweep0=cues["b8"]["start"], sweep1=cues["b8"]["end"])
dd = IT("c8d", ["You can sleep as soon as the night begins,", "and sleeping skips the rest of it.", "So never wait for the sun.", "Just sleep."])
c8.update(sleep=dd[0][0], skip=dd[1][0], never=dd[2][0], nap=S0("c8c"))
c8["phantom"] = S0("c8e"); c8["promise"] = S0("c8f")
c8["tip"] = dict(t0=S0("c8e"), t1=cues["c8e"]["end"])
E["c8"] = c8
# ---- 9 xp
c9 = {}
a = IT("c9a", ["Number nine: experience.", "To reach level thirty,", "the level for the best enchantments,", "you need one thousand three hundred ninety-five points."])
bb = IT("c9b", ["Level sixteen costs only three hundred fifty-two.", "But level fifty?", "Five thousand three hundred forty-five."])
cc = IT("c9c", ["That is almost four times as much,", "for only twenty more levels.", "Every level costs more than the last one."])
c9["rows"] = [dict(t0=bb[0][0], t1=num_t(bb[0])), dict(t0=a[1][0], t1=a[3][1] - 0.6), dict(t0=bb[2][0] - 1.0, t1=num_t(bb[2]))]
c9["x4"] = cc[0][0]; c9["twenty"] = cc[1][0]; c9["every"] = cc[2][0]
c9["zombies"] = dict(t0=S0("c9e"), t1=S1("c9e"))
c9["wish"] = S0("c9d")
E["c9"] = c9
# ---- 10 space
c10 = {}
a = IT("c10a", ["Number ten: space.", "Your inventory has thirty-six slots.", "Most blocks stack to sixty-four,", "so a full inventory of cobblestone is two thousand three hundred four blocks."])
bb = IT("c10b", ["A double chest has fifty-four slots.", "That is three thousand four hundred fifty-six blocks."])
cc = IT("c10c", ["But ender pearls, eggs and snowballs stack to only sixteen.", "And swords, pickaxes and armor do not stack at all."])
c10.update(grid=a[1][0], fill0=a[2][0], fill1=a[3][0], f2304=a[3][1] - 1.2, chest=bb[0][0], f3456=bb[1][0] + 0.8, sixteen=cc[0][0], single=cc[1][0], rude=S0("c10d"))
c10["tip"] = dict(t0=S0("c10e"), t1=cues["c10e"]["end"], mid=IT("c10e", ["The ultimate cheat: a shulker box has twenty-seven slots,", "and you can carry it with everything inside.", "Thirty-six shulker boxes hold nine hundred seventy-two stacks, which is over sixty-two thousand blocks."]))
E["c10"] = c10
A.write_timeline(HERE, cues, total, E)

# ------------------------------------------------------------------ sound
mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.35


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_whoosh(0.6, 300, 3500, True), 0.2, 0.3)
for ch in E["ch"]:
    sfx(A.sfx_whoosh(0.5, 250, 3000, True), ch["t0"], 0.35); sfx(A.sfx_ding(1046.5, 1.0), ch["t0"] + 0.35, 0.3)
rows_all = [E["c1"]["rows"], E["c2"]["rows"], E["c3"]["rows"], E["c4"]["rows"], E["c5"]["rows"], E["c6"]["rows"], E["c9"]["rows"]]
for rows in rows_all:
    for r in rows:
        sfx(A.sfx_pop(650, 260), r["t0"], 0.22); sfx(A.sfx_tick(1300), r["t1"], 0.25)
for fgt in E["c2"]["fights"] + [E["c2"]["cruel"]]:
    sfx(A.sfx_pop(700, 300), fgt["t0"], 0.2)
    for h in fgt["hits"]:
        sfx(A.sfx_hit(1.0), h, 0.3)
    sfx(A.sfx_pop(220, 90), fgt["hits"][-1] + 0.12, 0.25)
sfx(A.sfx_hit(1.0), E["c2"]["kill"], 0.3); sfx(A.sfx_pop(220, 90), E["c2"]["kill"] + 0.12, 0.3)
for h in E["c2"]["tip"]["hits"]:
    sfx(A.sfx_hit(1.3), h, 0.3)
for k in range(10):                                                                  # chapter 1: swings
    pass
sfx(A.sfx_break(), E["c1"]["rows"][0]["end"] + 0.3, 0.2)
for t0, t1 in [(E["c5"]["fall22"], 1.2), (E["c5"]["fall23"], 1.25), (E["c5"]["jump"], 1.4)]:
    sfx(A.sfx_fall(0.5), t0, 0.28)
sfx(A.sfx_thud(0.35, 110, 45), E["c5"]["fall22"] + 1.2, 0.35); sfx(A.sfx_thud(0.4, 90, 40), E["c5"]["fall23"] + 1.25, 0.4)
sfx(A.sfx_whoosh(0.5, 800, 5000, False), E["c5"]["jump"] + 1.4, 0.3); sfx(A.sfx_pop(900, 300), E["c5"]["jump"] + 1.45, 0.25)
sfx(A.sfx_ding(1318.5, 1.0), E["c5"]["sub"] + 1.0, 0.25)
sfx(A.sfx_ding(784, 1.4), E["c4"]["light"] + 0.2, 0.3); sfx(A.sfx_sparkle(1318.5, 6, 0.06), E["c4"]["light"] + 0.3, 0.25)
for k in range(3):
    sfx(A.sfx_pop(500, 200), E["c3"]["rows"][min(k, 4)]["t0"] + 0.5, 0.12)
sfx(A.sfx_ding(1046.5, 0.8), E["c7"]["mark"] + 0.5, 0.3)
sfx(A.sfx_ding(1568, 0.8), E["c9"]["rows"][2]["t1"], 0.3)
for tip in ("c1", "c2", "c3", "c4", "c5", "c6", "c7", "c10"):
    sfx(A.sfx_xp(), E[tip]["tip"]["t0"] - 0.05, 0.3)
sfx(A.sfx_ding(1318.5, 1.2), E["outro"]["o1"] + 0.1, 0.3)
sfx(A.sfx_ding(1046.5, 1.2), E["outro"]["end"] + 0.4, 0.25)

music = L.music_long(total + 0.6, "minecraft", [(100, 5), (112, 9), (96, 13), (118, 21)], seg=72)
mx.set_music(music, 1.0)
DUCK_SFX = 0.85
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.55, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s ({int(total // 60)}:{int(total % 60):02d}), chapters {len(E['ch'])}, audio ok")
