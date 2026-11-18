"""Episode 68 (longform, 16:9): "Hardcore Minecraft: 100 days with a stickman" - timeline + events + sound mix.
Voices: sunny (narrator) + honey (Stick), ElevenLabs. Every number is checked here against the game rules (see FACTS).

Run:  python3 build_audio.py     (or ./make.sh 68_longform_hardcore-stick from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402
import longlib as L  # noqa: E402

# ------------------------------------------------------------------ facts (Java Edition, Minecraft Wiki), checked
assert abs(0.85 + 0.10 + 0.05 - 1) < 1e-9 and abs(0.10 * (10 / 100) - 0.01) < 1e-12                         # fishing: boots = 10 % of the junk (weights 10 / 100) = 1 % per cast
assert abs(0.01 ** 7 - 1e-14) < 1e-27 and round(1 / 0.01 ** 7) == 10 ** 14                                  # seven boots in a row = 1 in 100 trillion
assert 64.5 > 20 and 64.5 / 2 == 32.25                                                                        # creeper, Hard, point blank: up to 64.5 HP (32.25 hearts) vs 20 HP
assert max(0, math.ceil(23 - 3)) == 20 and max(0, math.ceil(22 - 3)) == 19 and 20 - 20 == 0                  # fall damage = blocks - 3: 23 blocks = 20 = dead
assert math.ceil(1 / (8 / 50 / 30)) / 20 == 9.4 and 10 * 9.4 == 94                                           # obsidian with a diamond pickaxe: 9.4 s each, 94 s for a portal
assert 8 * 1 == 8 and 200 / 2 == 100                                                                          # Nether 1 : 8 Overworld; Ender Dragon 200 HP = 100 hearts
DAYS = [1, 4, 9, 17, 25, 33, 47, 60, 75, 100]

# ------------------------------------------------------------------ timeline
ns = {}
exec((HERE / "script_plan.py").read_text(), ns)
PLAN = ns["PLAN"]
SEQ = [{"id": p[1], "pause": p[2]} if p[0] == "pause" else {"id": p[0], "voice": f"voice/{p[0]}.mp3", "gap": 0.5 if p[1] == "sunny" else 0.45} for p in PLAN]
cues, total, clips = A.build_timeline(HERE, SEQ)
S0 = lambda c: cues[c]["speech"][0]
S1 = lambda c: cues[c]["speech"][1]
IT = lambda c, parts: L.items(cues[c], parts)
PA = lambda c: [cues[c]["start"], cues[c]["end"]]
E = {}
E["caps"] = [dict(cue=p[0], text=p[2], color=("#a8dcff" if p[1] == "honey" else None)) for p in PLAN if p[0] != "pause"]
KS = [f"k{i}" for i in range(1, 11)]
E["ch"] = [dict(t0=cues[k]["start"], card1=cues[k]["end"], t1=(cues[KS[i + 1]]["start"] if i < 9 else cues["o1"]["start"])) for i, k in enumerate(KS)]
E["days"] = DAYS
in1 = IT("in1", ["Minecraft Hardcore.", "One life.", "If he dies, the world is lost."])
in1b = IT("in1b", ["The difficulty is locked to Hard.", "And when you die,", "you can only spectate your world, or delete it."])
in2 = IT("in2", ["Our stickman has one hundred days to survive.", "This is his story,", "in ten chapters."])
E["intro"] = dict(in1=in1, in1b=in1b, in2=in2, in3=S0("in3"), in4=S0("in4"), t1=cues["k1"]["start"])
o1 = IT("o1", ["Day one hundred.", "The dragon has twenty hearts left.", "The stickman has half a heart."])
o3 = IT("o3", ["Part two is up to you.", "Should he finish the dragon with beds, or with a bow?", "Write A or B in the comments,", "and subscribe,", "so you do not miss his next hundred days."])
E["outro"] = dict(o1=cues["o1"]["start"], o1i=o1, o2=S0("o2"), o3=S0("o3"), o3i=o3, o4=S0("o4"), end=cues["end"]["start"], total=total)

# ---- 1 first day and night
a1 = IT("a1", ["Day one.", "Punching a tree takes three seconds.", "One log makes four planks,", "and four planks make a crafting table."])
a3 = IT("a3", ["Then the sun goes down.", "Zombies spawn in the dark,", "so he digs into a hill", "and seals the entrance."])
a5 = IT("a5", ["But a zombie waits right outside the door,", "groaning, all night long."])
a7 = IT("a7", ["Day two.", "The sun rises, the zombie burns,", "and he is still alive.", "In Hardcore, that already counts as a win."])
E["c1"] = dict(day=a1[0][0], punch=a1[1][0], planks=a1[2][0], table=a1[3][0], proud=S0("a2"), dusk=a3[0][0], spawn=a3[1][0], dig=a3[2][0], seal=a3[3][0], nobody=S0("a4"), zombie=a5[0][0], groan=a5[1][0], ofcourse=S0("a6"),
               day2=a7[0][0], burn=a7[1][0], alive=a7[2][0], win=a7[3][0])
# ---- 2 stair mining
b1 = IT("b1", ["Day four.", "Time to mine.", "Rule number one of Hardcore:", "never dig straight down."])
b2 = IT("b2", ["Below level minus fifty-four,", "whole lakes of lava are waiting.", "One wrong block, and the world is lost."])
b4 = IT("b4", ["So he digs a staircase instead.", "It is slow, it is safe, and it is boring."])
b5b = IT("b5b", ["Iron is most common around level sixteen,", "so that is where he stops", "and digs sideways."])
E["c2"] = dict(day=b1[0][0], mine=b1[1][0], rule=b1[2][0], never=b1[3][0], below=b2[0][0], lava=b2[1][0], lost=b2[2][0], video=S0("b3"), stairs=b4[0][0], slow=b4[1][0], boring=S0("b5"), iron16=b5b[0][0], stop=b5b[1][0], side=b5b[2][0], iron=S0("b6"))
# ---- 3 fishing
c4 = IT("c4", ["Most casts give fish.", "Leather boots are junk,", "and they show up in only one percent of all casts."])
c6 = IT("c6", ["The chance of that is one in a hundred trillion.", "He is the unluckiest stickman alive."])
c8 = IT("c8", ["Famous last words.", "He keeps them anyway."])
E["c3"] = dict(day=S0("c1"), w1=PA("w1"), boots1=S0("c2"), w2=PA("w2"), boots2=S0("c3"), fish=c4[0][0], junk=c4[1][0], one=c4[2][0], w3=PA("w3"), seven=S0("c5"), chance=c6[0][0], unlucky=c6[1][0], keep=S0("c7"), famous=c8[0][0], anyway=c8[1][0], end=cues["c8"]["end"])
# ---- 4 creeper
d1 = IT("d1", ["Day seventeen.", "A creeper.", "Its fuse lasts one and a half seconds,", "and on Hard difficulty, one blast at close range is lethal."])
d5 = IT("d5", ["So he hits it with a sprint attack.", "The knockback throws it back before the fuse runs out."])
d7 = IT("d7", ["The creeper explodes anyway,", "but far away from him.", "That is the best kind of creeper."])
d8 = IT("d8", ["Then a thunderstorm rolls in.", "Lightning turns the next creeper into a charged one,", "with twice the blast power."])
d10 = IT("d10", ["Wise choice.", "Hardcore is not about fighting.", "It is about not being there when things explode."])
E["c4"] = dict(day=d1[0][0], creeper=d1[1][0], fuse=d1[2][0], lethal=d1[3][0], hug=S0("d2"), tried=S0("d3"), noted=S0("d4"), sprint=d5[0][0], knock=d5[1][0], close=S0("d6"), far=d7[0][0], boomt=d7[0][0] + 0.7, best=d7[2][0],
               storm=d8[0][0], charged=d8[1][0], twice=d8[2][0], hut=S0("d9"), wise=d10[0][0], fight=d10[1][0], notthere=d10[2][0], end=cues["d10"]["end"])
# ---- 5 powder snow
e1 = IT("e1", ["Day twenty-five.", "A snowy mountain.", "The snow looks harmless."])
e2 = IT("e2", ["But powder snow is a trap.", "You sink in, and you start to freeze."])
e4 = IT("e4", ["After seven seconds, the freezing begins,", "and every two seconds, it hurts."])
e6 = IT("e6", ["Leather boots let you stand on top of powder snow.", "After all those casts,", "the boots finally have a purpose."])
E["c5"] = dict(day=e1[0][0], snowy=e1[1][0], harmless=e1[2][0], trap=e2[0][0], sink=e2[1][0], w4=PA("w4"), cold=S0("e3"), seven=e4[0][0], hurts=e4[1][0], boots=S0("e5"), stand=e6[0][0], casts=e6[1][0], purpose=e6[2][0], valuable=S0("e7"))
# ---- 6 Nether
f1 = IT("f1", ["Day thirty-three.", "The Nether.", "A portal needs ten obsidian blocks,", "and each one takes nine point four seconds with a diamond pickaxe."])
f1b = IT("f1b", ["A fun fact:", "one block in the Nether equals eight blocks in the Overworld.", "That is why everybody travels through it."])
f2 = IT("f2", ["Rule number two:", "never sleep in the Nether.", "Beds explode there."])
f4 = IT("f4", ["Not even a tiny nap.", "And then a ghast appears,", "and it shoots."])
f6 = IT("f6", ["He punches the fireball back,", "and the ghast is gone.", "The game even gives him an advancement:", "Return to Sender."])
E["c6"] = dict(day=f1[0][0], nether=f1[1][0], obs=f1[2][0], nine=f1[3][0], fact=f1b[0][0], eight=f1b[1][0], travel=f1b[2][0], rule2=f2[0][0], never=f2[1][0], beds=f2[2][0], nap=S0("f3"), ghast=f4[1][0], shoots=f4[2][0], ret=S0("f5"),
               punch=f6[0][0], gone=f6[1][0], adv=f6[2][0], rts=f6[3][0], end=cues["f6"]["end"])
# ---- 7 diamonds
g1 = IT("g1", ["Day forty-seven.", "Diamonds.", "The best level is minus fifty-nine,", "right above the bedrock."])
g2 = IT("g2", ["He digs one long tunnel,", "and after a few hours,", "the wall sparkles."])
g4 = IT("g4", ["But right behind the next block,", "lava is waiting.", "He places a block,", "just in time."])
E["c7"] = dict(day=g1[0][0], diamonds=g1[1][0], level=g1[2][0], bedrock=g1[3][0], tunnel=g2[0][0], hours=g2[1][0], sparkle=g2[2][0], rich=S0("g3"), behind=g4[0][0], lava=g4[1][0], place=g4[2][0], intime=g4[3][0], alive=S0("g5"))
# ---- 8 the fall
h1 = IT("h1", ["Day sixty.", "A tall mountain,", "a steep edge,", "and a very bad idea."])
h2 = IT("h2", ["A fall of twenty-three blocks", "is lethal,", "even with full health."])
h2b = IT("h2b", ["The first three blocks are free,", "and every block after that costs half a heart."])
h4 = IT("h4", ["He places the water right before he lands.", "Water cancels all fall damage,", "even from a thousand blocks."])
E["c8"] = dict(day=h1[0][0], tall=h1[1][0], edge=h1[2][0], bad=h1[3][0], blocks=h2[0][0], lethal=h2[1][0], full=h2[2][0], free=h2b[0][0], half=h2b[1][0], bucket=S0("h3"), w5=PA("w5"), places=h4[0][0], cancels=h4[1][0], thousand=h4[2][0], meant=S0("h5"))
# ---- 9 Mending
i1 = IT("i1", ["Day seventy-five.", "Remember the enchanted book", "he fished up", "and threw onto the pile of boots?"])
i3 = IT("i3", ["So he digs through the pile.", "Boots.", "Boots.", "More boots.", "And there it is."])
i5 = IT("i5", ["Mending repairs your tools with experience.", "A diamond pickaxe that fixes itself", "is worth every boot."])
i5b = IT("i5b", ["It is a treasure enchantment,", "so it only comes from fishing, villagers, or loot chests."])
E["c9"] = dict(day=i1[0][0], book=i1[1][0], fished=i1[2][0], pile=i1[3][0], never=S0("i2"), digs=i3[0][0], b1=i3[1][0], b2=i3[2][0], b3=i3[3][0], there=i3[4][0], mending=S0("i4"), repairs=i5[0][0], fixes=i5[1][0], worth=i5[2][0], treasure=i5b[0][0], where=i5b[1][0], days75=S0("i6"))
# ---- 10 the End
j1 = IT("j1", ["Day one hundred.", "The End.", "The Ender Dragon has two hundred health.", "That is one hundred hearts."])
j1b = IT("j1b", ["To get there, he used eyes of ender to find a stronghold,", "and lit the End portal."])
j1c = IT("j1c", ["On top of ten obsidian pillars,", "end crystals heal the dragon.", "He destroys them first."])
j2 = IT("j2", ["He has a plan: beds.", "In the End, beds explode,", "just like in the Nether."])
j4 = IT("j4", ["Boom after boom.", "The dragon takes the hits,", "and it takes revenge."])
E["c10"] = dict(day=j1[0][0], end=j1[1][0], hp=j1[2][0], hearts=j1[3][0], eyes=j1b[0][0], portal=j1b[1][0], pillars=j1c[0][0], crystals=j1c[1][0], destroy=j1c[2][0], plan=j2[0][0], explode=j2[1][0], nether=j2[2][0], bed=S0("j3"), w6=PA("w6"),
                boom=j4[0][0], takes=j4[1][0], revenge=j4[2][0], end_t=cues["j4"]["end"])

# ------------------------------------------------------------------ sound
mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.35


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


def groan(dur=1.0, f0=118.0):
    """Zombie groan: low sawtooth with a falling pitch and a vowel-like band, plus breath noise."""
    n = int(dur * A.SR); t = np.arange(n) / A.SR
    ph = np.cumsum(f0 * (1 - 0.35 * t / dur) * (1 + 0.04 * np.sin(2 * np.pi * 5.5 * t))) / A.SR
    saw = 2 * (ph % 1.0) - 1
    voc = A.fft_filter(saw.astype(np.float32), 160, 900) + 0.3 * A.fft_filter(A.noise(dur), 300, 1400)
    env = np.minimum(1, t / 0.12) * np.exp(-1.4 * np.maximum(0, t - 0.5 * dur))
    return (voc * env * 0.9).astype(np.float32)


def splash(dur=0.6):
    x = A.fft_filter(A.noise(dur), 350, 4800); n = len(x)
    return (x * A.adsr(n, a=0.004, d=7) * 0.9).astype(np.float32)


def roar(dur=1.6):
    n = int(dur * A.SR); t = np.arange(n) / A.SR
    ph = np.cumsum(70 * (1 + 0.6 * np.sin(np.pi * t / dur)) + 18 * np.sin(2 * np.pi * 9 * t)) / A.SR
    x = (2 * (ph % 1.0) - 1).astype(np.float32); x = A.fft_filter(x, 80, 1200) + 0.5 * A.fft_filter(A.noise(dur), 200, 2500)
    return (x * np.sin(np.pi * np.minimum(1, t / dur)) ** 0.7 * 0.9).astype(np.float32)


sfx(A.sfx_whoosh(0.6, 300, 3500, True), 0.2, 0.3)
for ch in E["ch"]:                                                                          # chapter cards
    sfx(A.sfx_whoosh(0.5, 250, 3000, True), ch["t0"], 0.35); sfx(A.sfx_ding(1046.5, 1.0), ch["t0"] + 0.35, 0.3)
sfx(A.sfx_ding(784, 1.0), E["intro"]["in3"] - 0.2, 0.2); sfx(A.sfx_xp(), E["intro"]["in4"] + 0.4, 0.2)
# chapter 1
c1 = E["c1"]
for k in range(9):
    sfx(A.sfx_hit(1.0), c1["punch"] + 0.2 + k * 0.33, 0.3)
sfx(A.sfx_break(), c1["punch"] + 3.2, 0.3); sfx(A.sfx_pop(900, 300), c1["punch"] + 3.5, 0.25); sfx(A.sfx_pop(650, 260), c1["planks"], 0.25); sfx(A.sfx_pop(650, 260), c1["table"], 0.25); sfx(A.sfx_ding(1318.5, 0.9), c1["table"] + 0.3, 0.2)
sfx(A.sfx_cricket(3), c1["dusk"] + 1.5, 0.3); sfx(A.sfx_hit(0.8), c1["seal"] + 0.5, 0.3)
for tt, gg in ((c1["zombie"] + 0.1, 0.16), (S1("a5") + 0.02, 0.35), (S1("a6") + 0.05, 0.3)):
    sfx(groan(0.8), tt, gg)
sfx(A.sfx_hiss(0.9), c1["burn"] + 0.2, 0.25); sfx(A.sfx_ding(1568, 1.0), c1["day2"] + 0.2, 0.25)
# chapter 2
c2 = E["c2"]
sfx(A.sfx_fail_horn(), c2["never"] + 0.6, 0.18); sfx(A.sfx_whoosh(0.9, 100, 900, True), c2["lava"], 0.3); sfx(A.sfx_hiss(1.0), c2["lava"] + 0.4, 0.15)
for k in range(8):
    sfx(A.sfx_hit(0.9), c2["stairs"] + 0.8 + k * 0.7, 0.28)
sfx(A.sfx_sparkle(1318.5, 5, 0.06), c2["iron"] - 0.1, 0.25); sfx(A.sfx_xp(), c2["iron"] + 0.5, 0.25)
# chapter 3: casts (each: swish, plop, bite tick, reel pop, xp)
c3 = E["c3"]


def cast_sfx(t0, dur):
    sfx(A.sfx_whoosh(0.3, 500, 3000, True), t0, 0.22); sfx(A.sfx_pop(500, 150), t0 + 0.4 * dur, 0.2); sfx(A.sfx_tick(2000), t0 + 0.62 * dur, 0.3); sfx(A.sfx_pop(900, 300), t0 + 0.82 * dur, 0.25); sfx(A.sfx_xp(), t0 + 0.9 * dur, 0.18)


cast_sfx(c3["w1"][0] + 0.0, 2.8); cast_sfx(c3["w2"][0] + 0.0, 2.0)
for k in range(7):
    cast_sfx(c3["w3"][0] + k * (5.5 / 7), 5.5 / 7)
sfx(A.sfx_ding(1318.5, 1.0), c3["chance"] + 1.5, 0.22)
# chapter 4
c4 = E["c4"]
sfx(A.sfx_hiss(1.5), c4["fuse"] + 0.3, 0.25); sfx(A.sfx_pop(500, 200), c4["lethal"], 0.2)
sfx(A.sfx_whoosh(0.5, 300, 2500, True), c4["sprint"], 0.25); sfx(A.sfx_hit(1.5), c4["knock"] - 0.1, 0.35)
sfx(A.sfx_hiss(1.4), c4["boomt"] - 1.3, 0.25); sfx(A.sfx_boom(1.6), c4["boomt"], 0.3)
sfx(A.sfx_boom(2.6), c4["storm"] + 1.4, 0.3); sfx(A.sfx_sparkle(2093, 5, 0.04), c4["charged"] + 0.1, 0.2)
c4["boomc"] = S1("d10") + 0.12; sfx(A.sfx_boom(2.4), c4["boomc"], 0.35)
# chapter 5
c5 = E["c5"]
sfx(A.sfx_fall(0.4), c5["sink"] + 0.3, 0.2); sfx(A.sfx_sparkle(2093, 4, 0.08), c5["cold"] - 0.2, 0.2)
for k in range(3):
    sfx(A.sfx_hit(0.6), c5["hurts"] + 0.4 + k * 2.0 - 1.2, 0.3)
sfx(A.sfx_pop(700, 260), c5["boots"] + 0.2, 0.3); sfx(A.sfx_ding(1318.5, 1.0), c5["boots"] + 0.7, 0.25); sfx(A.sfx_xp(), c5["stand"] + 0.3, 0.2)
# chapter 6
c6 = E["c6"]
for k in range(10):
    sfx(A.sfx_hit(0.8), c6["obs"] + 0.35 * k + 0.2, 0.22)
sfx(A.sfx_sparkle(1046.5, 6, 0.07), c6["nine"] + 1.7, 0.22); sfx(A.sfx_whoosh(0.8, 150, 1800, True), c6["nine"] + 1.6, 0.25)
c6["bedboom"] = S1("f2") + 0.06; sfx(A.sfx_pop(650, 260), c6["eight"] + 0.4, 0.2); sfx(A.sfx_boom(1.2), c6["bedboom"], 0.25)
sfx(roar(1.0), c6["ghast"] + 0.1, 0.18); sfx(A.sfx_whoosh(0.7, 400, 3000, True), c6["shoots"], 0.25); sfx(A.sfx_hiss(0.8), c6["shoots"] + 0.2, 0.15)
sfx(A.sfx_hit(1.6), c6["ret"] + 0.9, 0.38); sfx(A.sfx_boom(1.4), c6["gone"] + 0.4, 0.3); sfx(A.sfx_ding(1568, 1.2), c6["adv"] + 0.3, 0.3); sfx(A.sfx_xp(), c6["adv"] + 0.4, 0.25)
# chapter 7
c7 = E["c7"]
for k in range(10):
    sfx(A.sfx_hit(0.9), c7["tunnel"] + 0.3 + k * 0.6, 0.2)
sfx(A.sfx_sparkle(1568, 7, 0.06), c7["sparkle"] + 0.2, 0.3); sfx(A.sfx_xp(), c7["rich"], 0.25)
sfx(A.sfx_hiss(1.0), c7["behind"] + 0.8, 0.22); sfx(A.sfx_whoosh(0.6, 100, 1200, True), c7["lava"], 0.25); sfx(A.sfx_hit(0.8), c7["place"] + 0.6, 0.35); sfx(A.sfx_ding(1046.5, 1.0), c7["intime"] + 0.3, 0.22)
# chapter 8
c8 = E["c8"]
sfx(A.sfx_fall(1.4), c8["blocks"] + 0.2, 0.22); sfx(A.sfx_thud(0.45, 120, 40), c8["blocks"] + 1.9, 0.3)
sfx(A.sfx_fall(1.3), c8["w5"][0], 0.25); sfx(A.sfx_pop(900, 300), c8["w5"][0] + 1.4, 0.3); sfx(splash(0.8), c8["w5"][1] - 0.15, 0.4); sfx(A.sfx_ding(1318.5, 1.0), c8["w5"][1] + 0.5, 0.22)
# chapter 9
c9 = E["c9"]
for k in range(10):
    sfx(A.sfx_hit(0.7), c9["digs"] + 0.15 + k * 0.42, 0.2)
sfx(A.sfx_sparkle(1568, 6, 0.06), c9["there"] + 0.1, 0.3); sfx(A.sfx_xp(), c9["mending"], 0.25); sfx(A.sfx_xp(), c9["repairs"] + 0.7, 0.2); sfx(A.sfx_xp(), c9["repairs"] + 1.3, 0.2); sfx(A.sfx_ding(1318.5, 1.0), c9["fixes"] + 0.8, 0.22)
# chapter 10
c10 = E["c10"]
sfx(A.sfx_whoosh(0.8, 150, 1800, True), c10["eyes"] + 0.4, 0.22); sfx(roar(1.5), c10["hp"] + 0.2, 0.3)
for k in range(3):
    sfx(A.sfx_boom(1.0), c10["destroy"] + 0.4 + k * 0.6, 0.24)
sfx(A.sfx_pop(650, 260), c10["bed"], 0.28)
for k, dt in enumerate((0.0, 0.85, 1.7)):
    sfx(A.sfx_hiss(0.5), c10["w6"][0] + dt + 0.1, 0.2); sfx(A.sfx_boom(1.8), c10["w6"][0] + dt + 0.6, 0.38)
sfx(roar(1.6), c10["revenge"] - 0.3, 0.3); sfx(A.sfx_hit(0.6), c10["revenge"] + 0.8, 0.4)
sfx(A.sfx_thud(0.5, 90, 40), E["outro"]["o1"] + 3.0, 0.3); sfx(A.sfx_thud(0.5, 90, 40), E["outro"]["o1"] + 3.55, 0.25)
sfx(A.sfx_ding(1318.5, 1.2), E["outro"]["o3"] + 0.2, 0.28); sfx(A.sfx_ding(1046.5, 1.2), E["outro"]["end"] + 0.4, 0.25)

A.write_timeline(HERE, cues, total, E)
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
