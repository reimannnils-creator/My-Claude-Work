"""Episode 67 (longform, 16:9): "10 math paradoxes that melt your brain" - timeline + events + sound mix.
Voices: river (narrator, speed 0.97) + honey (Stick), ElevenLabs. Every number shown in the video is computed here and asserted (see FACTS).

Run:  python3 build_audio.py     (or ./make.sh 67_longform_math-paradoxes from XX_animations/)
"""
import math
import pathlib
import random
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402
import longlib as L  # noqa: E402

# ------------------------------------------------------------------ facts, checked
AB, AS = math.pi * 9 ** 2, 2 * math.pi * 6 ** 2                                  # pizza: one 18-inch vs two 12-inch
assert round(AB) == 254 and round(AS) == 226 and abs((AB / AS - 1) * 100 - 12.5) < 0.05
assert abs(math.pi * 6 ** 2 / (math.pi * 3 ** 2) - 4) < 1e-9 and round(math.pi * 9) == 28 and round(math.pi * 36) == 113     # 6-inch -> 12-inch: width x2, area x4
assert (100 * 0.99) == 99 and abs(1 / 0.02 - 50) < 1e-9 and 50 * 0.98 == 49 and 50 - 49 == 1       # watermelons: 99 kg water + 1 kg dry; dry = 2 % of 50 kg
assert 2 + 1 == 3 and 3 + 1 == 4                                                  # socks (pigeonhole): colors + 1
def p_shared(n):
    q = 1.0
    for k in range(n):
        q *= (365 - k) / 365
    return 1 - q
assert 23 * 22 // 2 == 253 and abs(p_shared(23) - 0.5073) < 5e-4 and p_shared(22) < 0.5 < p_shared(23) and p_shared(70) > 0.999     # birthday
CURVE = [round(p_shared(n), 5) for n in range(0, 81)]
assert abs(1 / (2 * math.pi) * 100 - 15.915) < 0.001                              # rope: 1 m / 2 pi = 15.9 cm, for ANY circle
assert 2 ** 63 == 9223372036854775808 and 2 ** 64 - 1 == 18446744073709551615 and 2 ** 31 == 2147483648     # chessboard rice
assert abs(math.sqrt(2) - 1.41421) < 1e-5                                         # manhole: diagonal of a unit square
# Monty Hall: a fixed, reproducible run of 1000 games (host always opens a goat door): staying wins iff the first pick was right, switching wins otherwise
def monty(seed, n=1000):
    r = random.Random(seed); stay = []
    for _ in range(n):
        car, pick = r.randrange(3), r.randrange(3)
        stay.append(1 if car == pick else 0)
    return stay
SEED = next(s for s in range(1, 500) if 328 <= sum(monty(s)) <= 338)
STAY = monty(SEED); SWITCH = [1 - x for x in STAY]
assert 300 <= sum(STAY) <= 366 and sum(STAY) + sum(SWITCH) == 1000

# ------------------------------------------------------------------ timeline
ns = {}
exec((HERE / "script_plan.py").read_text(), ns)
PLAN = ns["PLAN"]
SEQ = [{"id": p[1], "pause": p[2]} if p[0] == "pause" else {"id": p[0], "voice": f"voice/{p[0]}.mp3", "gap": 0.5 if p[1] == "river" else 0.45} for p in PLAN]
cues, total, clips = A.build_timeline(HERE, SEQ)
S0 = lambda c: cues[c]["speech"][0]
S1 = lambda c: cues[c]["speech"][1]
IT = lambda c, parts: L.items(cues[c], parts)
num_t = lambda it: max(it[0] + 0.3, it[1] - 0.65)                                 # a number is spoken near the end of its sentence
E = {}
E["caps"] = [dict(cue=p[0], text=p[2], color=("#a8dcff" if p[1] == "honey" else None)) for p in PLAN if p[0] != "pause"]
KS = [f"k{i}" for i in range(1, 11)]
E["ch"] = [dict(t0=cues[k]["start"], card1=cues[k]["end"], t1=(cues[KS[i + 1]]["start"] if i < 9 else cues["o1"]["start"])) for i, k in enumerate(KS)]
E["guess"] = [[cues[f"g{i}"]["start"], cues[f"g{i}"]["end"]] for i in range(1, 11)]
E["intro"] = dict(in1=S0("in1"), in2=IT("in2", ["I will ask a question.", "You get three seconds to guess.", "Then I will melt your brain."]), in3=S0("in3"), in4=S0("in4"), t1=cues["k1"]["start"])
E["intro"]["ten"] = IT("in1", ["Ten math puzzles.", "Every one has an answer that feels completely wrong,", "and every one is true."])
E["outro"] = dict(o1=cues["o1"]["start"], o2=S0("o2"), o3=S0("o3"), o4=S0("o4"), end=cues["end"]["start"], total=total)
E["outro"]["o3i"] = IT("o3", ["Which paradox melted your brain the most?", "Write its number, one to ten, in the comments.", "And subscribe,", "because there are plenty more puzzles where these came from."])

# ---- 1 pizza
a = IT("p1a", ["Paradox number one.", "You can have one big eighteen-inch pizza,", "or two smaller twelve-inch pizzas.", "Which one is more pizza?"])
b = IT("p1b", ["The big one!", "Pizza is measured by area, not by width."])
c = IT("p1c", ["The big pizza has about two hundred fifty-four square inches.", "The two small ones add up to only two hundred twenty-six."])
d = IT("p1d", ["That is twelve and a half percent more,", "because area grows with the square of the width."])
f = IT("p1f", ["Remember: double the width, and you get four times the pizza.", "So the biggest pizza is almost always the best deal."])
E["p1"] = dict(big=a[1][0], small=a[2][0], q=a[3][0], one=b[0][0], area=b[1][0], n_big=num_t(c[0]), n_small=num_t(c[1]), more=d[0][0], sq=d[1][0], lied=S0("p1e"), dbl=f[0][0], n4=f[0][0] + 2.3, best=f[1][0])
# ---- 2 watermelons
a = IT("p2a", ["Paradox number two.", "A farmer has a hundred kilos of watermelons.", "Ninety-nine percent of the weight is water.", "He lets them dry in the sun, until they are only ninety-eight percent water.", "How much do they weigh now?"])
b = IT("p2b", ["Only fifty kilos!", "Half of the weight is gone."])
c = IT("p2c", ["The dry part is one kilo, and it never leaves.", "One kilo has to be two percent of the new total,", "so the total is fifty kilos."])
e = IT("p2e", ["So the water drops from ninety-nine kilos to forty-nine,", "and the dry part stays at one kilo."])
E["p2"] = dict(farm=a[1][0], pct99=a[2][0], dry=a[3][0], q=a[4][0], ans=b[0][0], half=b[1][0], dryone=c[0][0], two=c[1][0], tot=c[2][0], water=e[0][0], stays=e[1][0], brain=S0("p2d"))
# ---- 3 socks
a = IT("p3a", ["Paradox number three.", "It is dark, and your drawer holds red socks and blue socks.", "How many socks must you grab to be sure you have a matching pair?"])
b = IT("p3b", ["Just three!", "Two socks might be one red and one blue.", "But the third sock must match one of them."])
c = IT("p3c", ["Mathematicians call this the pigeonhole principle:", "if you have more pigeons than holes,", "at least one hole holds two pigeons."])
e = IT("p3e", ["With three colors, you need four socks.", "The rule is always: number of colors, plus one."])
E["p3"] = dict(dark=a[1][0], q=a[2][0], three=b[0][0], two=b[1][0], third=b[2][0], pig=c[0][0], holes=c[1][0], two_p=c[2][0], three_c=e[0][0], rule=e[1][0], wash=S0("p3d"))
# ---- 4 Monty Hall
a = IT("p4a", ["Paradox number four: the Monty Hall problem.", "There are three doors.", "Behind one is a car, behind the other two are goats.", "You pick door one."])
b = IT("p4b", ["The host knows where the car is.", "He opens door three, and there is a goat.", "Now he asks: do you want to switch to door two?"])
c = IT("p4c", ["Yes, switch!", "If you stay, you win one time in three.", "If you switch, you win two times in three."])
d = IT("p4d", ["Your first pick was a one-in-three guess.", "The host never opens the car door,", "so he gives away the answer for the other two doors."])
f = IT("p4f", ["Do not trust me?", "Let's play it a thousand times.", "Staying wins about a third of the games.", "Switching wins about two thirds."])
E["p4"] = dict(doors=a[1][0], car=a[2][0], pick=a[3][0], host=b[0][0], open3=b[1][0], sw=b[2][0], yes=c[0][0], stay=c[1][0], switch=c[2][0], first=d[0][0], never=d[1][0], gives=d[2][0],
               sim0=f[1][0], simstay=f[2][0], simsw=f[3][0], sim1=S1("p4f"), goat=S0("p4e"), stay_wins=STAY, switch_wins=SWITCH)
# ---- 5 birthday
a = IT("p5a", ["Paradox number five: the birthday paradox.", "How many people must be in a room,", "so that two of them share a birthday with a fifty percent chance?"])
b = IT("p5b", ["Only twenty-three!", "With twenty-three people there are two hundred fifty-three pairs,", "and every pair is a chance for a match.", "The probability is fifty point seven percent."])
e = IT("p5e", ["It feels wrong because we think about matching our own birthday.", "But here, any two people in the room can match."])
c = IT("p5c", ["With seventy people,", "it is more than ninety-nine point nine percent."])
E["p5"] = dict(room=a[1][0], q=a[2][0], n23=b[0][0], pairs=b[1][0], chance=b[2][0], prob=b[3][0], own=e[0][0], any=e[1][0], seventy=c[0][0], p999=c[1][0], awk=S0("p5d"), curve=CURVE)
E["half"] = dict(t0=cues["h1"]["start"], t1=cues["h2"]["end"], h1=S0("h1"), h2=S0("h2"), h1i=IT("h1", ["Halftime!", "Count how many of the first five you guessed right,", "and write your score in the comments."]))
# ---- 6 0.999...
a = IT("p6a", ["Paradox number six.", "Is zero point nine nine nine, repeating forever,", "smaller than one,", "or exactly equal to one?"])
b = IT("p6b", ["It is exactly one.", "One third is zero point three three three, repeating.", "Multiply both sides by three:", "three thirds is zero point nine nine nine, repeating."])
c = IT("p6c", ["And three thirds is one.", "There is no number between them,", "so they must be the same number."])
e = IT("p6e", ["Here is another way to see it:", "the difference would have to be zero point zero zero zero,", "with a one at the very end.", "But the nines never end,", "so the one never arrives."])
E["p6"] = dict(q=a[1][0], smaller=a[2][0], equal=a[3][0], exact=b[0][0], third=b[1][0], times=b[2][0], thirds=b[3][0], one=c[0][0], between=c[1][0], same=c[2][0], way=e[0][0], diff=e[1][0], end1=e[2][0], never=e[3][0], arrives=e[4][0], cheat=S0("p6d"))
# ---- 7 rope
a = IT("p7a", ["Paradox number seven.", "A rope is tied tightly around the whole Earth, along the equator.", "Now you make the rope exactly one meter longer, and lift it evenly all around.", "How high does it float?", "The width of a hair?", "A finger?"])
b = IT("p7b", ["Almost sixteen centimeters, all the way around!", "The circumference grows by one meter,", "so the radius grows by one meter divided by two pi:", "fifteen point nine centimeters."])
c = IT("p7c", ["And that is true for every circle.", "A rope around a basketball gets exactly the same gap."])
E["p7"] = dict(rope=a[1][0], longer=a[2][0], how=a[3][0], hair=a[4][0], finger=a[5][0], sixteen=b[0][0], circ=b[1][0], radius=b[2][0], cm=num_t(b[3]) - 0.3, every=c[0][0], ball=c[1][0], earth=S0("p7d"))
# ---- 8 Hilbert's hotel
a = IT("p8a", ["Paradox number eight: Hilbert's hotel.", "A hotel with infinitely many rooms is completely full.", "A new guest arrives.", "Is there a room for him?"])
b = IT("p8b", ["Yes!", "The manager asks every guest to move to the next room:", "room one to room two, room two to room three, and so on.", "Room one is free."])
c = IT("p8c", ["Even infinitely many new guests fit:", "everybody moves to double their room number,", "and all the odd rooms are free."])
E["p8"] = dict(full=a[1][0], arrive=a[2][0], q=a[3][0], yes=b[0][0], move=b[1][0], next=b[2][0], free=b[3][0], inf=c[0][0], double=c[1][0], odd=c[2][0], life=S0("p8d"))
# ---- 9 chessboard
a = IT("p9a", ["Paradox number nine.", "Put one grain of rice on the first square of a chessboard,", "two on the second, four on the third, and keep doubling.", "How many grains are on the last square?"])
b = IT("p9b", ["More than nine quintillion!", "The whole board holds about eighteen quintillion grains.", "That is hundreds of years of the world's entire rice harvest."])
e = IT("p9e", ["On square thirty-two,", "that single square already holds more than two billion grains.", "And that is only the middle of the board."])
c = IT("p9c", ["Doubling is stronger than your intuition.", "Sixty-three doublings turn one grain into a mountain."])
E["p9"] = dict(first=a[1][0], second=a[2][0], dbl=a[2][0] + 0.55 * (a[2][1] - a[2][0]), keep=a[2][0] + 0.8 * (a[2][1] - a[2][0]), q=a[3][0], nine=b[0][0], whole=b[1][0], years=b[2][0], sq32=e[0][0], two_b=e[1][0], middle=e[2][0], int_=c[0][0], mountain=c[1][0], farmer=S0("p9d"))
# ---- 10 manholes
a = IT("p10a", ["Paradox number ten.", "Why are manhole covers round?"])
b = IT("p10b", ["Because a square cover can fall into its own hole.", "The diagonal of a square is longer than its sides,", "so you can tilt it and drop it through.", "A circle has the same width in every direction,", "so it can never fall in."])
E["p10"] = dict(q=a[1][0], because=b[0][0], diag=b[1][0], tilt=b[2][0], circle=b[3][0], never=b[4][0], hole=S0("p10c"))
E["melt"] = [E["p1"]["one"], E["p2"]["ans"], E["p3"]["three"], E["p4"]["yes"], E["p5"]["n23"], E["p6"]["exact"], E["p7"]["sixteen"], E["p8"]["yes"], E["p9"]["nine"], E["p10"]["because"]]
A.write_timeline(HERE, cues, total, E)

# ------------------------------------------------------------------ sound
mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.35


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_whoosh(0.6, 300, 3500, True), 0.2, 0.3)
for ch in E["ch"]:                                                                  # chapter cards
    sfx(A.sfx_whoosh(0.5, 250, 3000, True), ch["t0"], 0.35); sfx(A.sfx_ding(1046.5, 1.0), ch["t0"] + 0.35, 0.3)
for g0, g1 in E["guess"]:                                                           # guess countdown: three ticks, a soft "time" gong at the end
    for k in range(3):
        sfx(A.sfx_tick(1500 if k < 2 else 1900), g0 + k * (g1 - g0) / 3, 0.3)
for i, t0 in enumerate(E["melt"]):                                                  # the answer: sparkle, ding and a brain "squelch"
    sfx(A.sfx_ding(1318.5, 1.2), t0 - 0.05, 0.3); sfx(A.sfx_sparkle(1568, 5, 0.05), t0 + 0.05, 0.2); sfx(A.sfx_pop(320, 90), t0 + 0.25, 0.22)
sfx(A.sfx_ding(784, 1.0), E["intro"]["in3"] - 0.2, 0.2)
# chapter 1
for t0 in (E["p1"]["big"], E["p1"]["small"]):
    sfx(A.sfx_pop(650, 260), t0, 0.25)
sfx(A.sfx_tick(1300), E["p1"]["n_big"], 0.25); sfx(A.sfx_tick(1300), E["p1"]["n_small"], 0.25); sfx(A.sfx_pop(500, 200), E["p1"]["more"] + 0.1, 0.25); sfx(A.sfx_pop(700, 260), E["p1"]["dbl"], 0.25); sfx(A.sfx_ding(1568, 0.9), E["p1"]["n4"], 0.25)
# chapter 2
for t0 in (E["p2"]["farm"], E["p2"]["pct99"], E["p2"]["dry"]):
    sfx(A.sfx_pop(650, 260), t0, 0.25)
sfx(A.sfx_whoosh(0.5, 400, 2500, False), E["p2"]["ans"] + 0.2, 0.28); sfx(A.sfx_pop(500, 200), E["p2"]["dryone"], 0.25); sfx(A.sfx_ding(1568, 0.9), E["p2"]["tot"], 0.25); sfx(A.sfx_whoosh(0.5, 300, 2200, True), E["p2"]["water"], 0.25)
# chapter 3
for t0 in (E["p3"]["dark"], E["p3"]["two"], E["p3"]["two"] + 0.9, E["p3"]["third"] + 0.4):
    sfx(A.sfx_pop(650, 260), t0, 0.25)
sfx(A.sfx_tick(800), E["p3"]["two"] + 1.9, 0.3); sfx(A.sfx_ding(1318.5, 0.9), E["p3"]["third"] + 1.3, 0.3)
for t0 in (E["p3"]["holes"], E["p3"]["two_p"], E["p3"]["three_c"]):
    sfx(A.sfx_pop(560, 220), t0, 0.25)
# chapter 4
sfx(A.sfx_thud(0.3, 140, 60), E["p4"]["pick"] + 0.5, 0.3); sfx(A.sfx_whoosh(0.7, 200, 900, False), E["p4"]["open3"] + 0.3, 0.3); sfx(A.sfx_pop(380, 160), E["p4"]["open3"] + 0.9, 0.25)
sfx(A.sfx_whoosh(0.6, 250, 2500, True), E["p4"]["sim0"] + 0.3, 0.2); sfx(A.sfx_ding(1318.5, 0.9), E["p4"]["simstay"] + 0.5, 0.2); sfx(A.sfx_ding(1568, 0.9), E["p4"]["simsw"] + 0.5, 0.25)
# chapter 5: the pairs are drawn one after another
for k in range(14):
    sfx(A.sfx_tick(900 + 70 * k), E["p5"]["pairs"] + 0.3 + k * 0.22, 0.2)
sfx(A.sfx_ding(1318.5, 1.0), E["p5"]["prob"] + 0.3, 0.25)
for t0 in (E["p5"]["own"], E["p5"]["any"], E["p5"]["seventy"]):
    sfx(A.sfx_pop(650, 260), t0, 0.25)
sfx(A.sfx_whoosh(0.6, 300, 3000, True), E["half"]["t0"], 0.3); sfx(A.sfx_ding(1046.5, 1.0), E["half"]["t0"] + 0.3, 0.3)
# chapter 6
for t0 in (E["p6"]["third"], E["p6"]["thirds"], E["p6"]["one"], E["p6"]["diff"]):
    sfx(A.sfx_pop(650, 260), t0, 0.25)
sfx(A.sfx_ding(1568, 1.0), E["p6"]["one"] + 0.4, 0.28); sfx(A.sfx_fall(0.35), E["p6"]["arrives"] - 0.1, 0.18)
# chapter 7
sfx(A.sfx_whoosh(0.8, 200, 1800, True), E["p7"]["longer"] + 1.0, 0.25); sfx(A.sfx_pop(650, 260), E["p7"]["hair"], 0.2); sfx(A.sfx_pop(650, 260), E["p7"]["finger"], 0.2)
sfx(A.sfx_whoosh(0.5, 300, 2400, True), E["p7"]["circ"], 0.2); sfx(A.sfx_ding(1318.5, 1.0), E["p7"]["cm"], 0.3); sfx(A.sfx_pop(650, 260), E["p7"]["ball"], 0.25)
# chapter 8
for t0 in (E["p8"]["full"], E["p8"]["arrive"]):
    sfx(A.sfx_pop(650, 260), t0, 0.25)
sfx(A.sfx_whoosh(0.7, 250, 2200, True), E["p8"]["move"] + 0.6, 0.25); sfx(A.sfx_pop(650, 260), E["p8"]["free"], 0.25)
sfx(A.sfx_whoosh(0.7, 250, 2200, True), E["p8"]["double"] + 0.6, 0.25); sfx(A.sfx_sparkle(1318.5, 5, 0.06), E["p8"]["odd"] + 0.2, 0.25)
# chapter 9: the doubling "runs" and ends with a big boom of a number
sfx(A.sfx_whoosh(2.4, 200, 4000, True), E["p9"]["dbl"], 0.22); sfx(A.sfx_thud(0.5, 110, 40), E["p9"]["nine"] + 0.4, 0.4); sfx(A.sfx_pop(650, 260), E["p9"]["sq32"], 0.25); sfx(A.sfx_whoosh(1.2, 200, 3000, True), E["p9"]["mountain"], 0.22)
# chapter 10
sfx(A.sfx_whoosh(0.5, 300, 2000, False), E["p10"]["tilt"] + 0.9, 0.3); sfx(A.sfx_thud(0.35, 180, 60), E["p10"]["tilt"] + 1.6, 0.35); sfx(A.sfx_ding(520, 0.6), E["p10"]["tilt"] + 1.62, 0.22); sfx(A.sfx_pop(650, 260), E["p10"]["circle"], 0.25)
sfx(A.sfx_fall(0.5), E["p10"]["hole"] - 0.1, 0.3); sfx(A.sfx_thud(0.35, 120, 45), E["p10"]["hole"] + 0.45, 0.35)
# outro
sfx(A.sfx_ding(1318.5, 1.2), E["outro"]["o1"] + 0.1, 0.3); sfx(A.sfx_ding(1046.5, 1.2), E["outro"]["end"] + 0.4, 0.25)
for k in range(10):
    sfx(A.sfx_pop(650, 260), E["outro"]["o1"] + 0.3 + k * 0.28, 0.18)

music = L.music_long(total + 0.6, "math", [(76, 3), (84, 7), (72, 11), (90, 17)], seg=72)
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
print(f"total {total:.2f}s ({int(total // 60)}:{int(total % 60):02d}), chapters {len(E['ch'])}, audio ok, monty seed {SEED}: stay wins {sum(STAY)}, switch wins {sum(SWITCH)}")
