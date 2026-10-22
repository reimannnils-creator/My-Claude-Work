"""Shared definition of the song for every builder (drums, bass, guitars, keys, lead, vocals, mix).

Read-only for the builders: tempo, key, form, chords, arrangement, lyric lines and hook melody all come from here.
"""
import numpy as np

SR = 44100
BPM = 100
BEAT = 60.0 / BPM          # 0.625 s
BAR = 4 * BEAT             # 2.5 s, 4/4
S8 = BEAT / 2              # eighth note
S16 = BEAT / 4             # sixteenth note
TAIL = 4.0                 # seconds after the last bar for reverb tails
KEY = "A minor"

# ---------------------------------------------------------------- chords
CHORDS = {"Am": (9, 3), "F": (5, 4), "C": (0, 4), "G": (7, 4), "Dm": (2, 3)}  # root pitch class, third interval


def chord_pcs(name, shift=0):
    root, third = CHORDS[name]
    return {(root + shift) % 12, (root + third + shift) % 12, (root + 7 + shift) % 12}


def chord_tones(name, shift=0, base=48):
    """[root, third, fifth] as ascending MIDI notes, the root lying in [base, base + 12)."""
    root, third = CHORDS[name]
    r = base + (root + shift - base) % 12
    return [r, r + third, r + 7]


def root_midi(name, shift=0, lo=33):
    """Bass register root, lo .. lo + 11 (A1 = 33)."""
    return lo + (CHORDS[name][0] + shift - lo) % 12


# ---------------------------------------------------------------- lyric lines
# id: (shown text, text for the speech model, role)   role: rap | sung | spoken
LINES = {
    "i1": ("Screen goes dark", "Screen goes dark", "spoken"),
    "i2": ("Cursor blinks", "Cursor blinks", "spoken"),
    "i3": ("Sonnet 5.5", "Sonnet five point five", "spoken"),
    "i4": ("Wakes up and thinks", "Wakes up and thinks", "spoken"),
    "v1_1": ("One line prompt in an empty folder", "One line prompt in an empty folder", "rap"),
    "v1_2": ("Lyrics, a shot list, clock getting colder", "Lyrics, a shot list, clock getting colder", "rap"),
    "v1_3": ("No crew on call, no render farm", "No crew on call, no render farm", "rap"),
    "v1_4": ("Just a model that's calm and warm", "Just a model that's calm and warm", "rap"),
    "v1_5": ("Reads the plan once, maps every beat", "Reads the plan once, maps every beat", "rap"),
    "v1_6": ("Splits the song into scenes, stays on its feet", "Splits the song into scenes, stays on its feet", "rap"),
    "v1_7": ("Counts every frame in the in-betweens", "Counts every frame in the in betweens", "rap"),
    "v1_8": ("Sonnet 5.5, running clean", "Sonnet five point five, running clean", "rap"),
    "pre1": ("Extra high effort, thinking deep", "Extra high effort, thinking deep", "sung"),
    "pre2": ("Weights awake that never sleep", "Weights awake that never sleep", "sung"),
    "pre3": ("Every token earns its place", "Every token earns its place", "sung"),
    "pre4": ("Watch the logic find its pace", "Watch the logic find its pace", "sung"),
    "ch1": ("Think it, plan it, let it run", "Think it, plan it, let it run", "sung"),
    "ch2": ("Tokens falling, one by one", "Tokens falling, one by one", "sung"),
    "ch3": ("No editor, no human hand", "No editor, no human hand", "sung"),
    "ch4": ("Just a model with a plan", "Just a model with a plan", "sung"),
    "ch5": ("Train of thought, a neural stream", "Train of thought, a neural stream", "sung"),
    "ch6": ("Turning prompts into a dream", "Turning prompts into a dream", "sung"),
    "ch7": ("Press enter, step away", "Press enter, step away", "sung"),
    "ch8": ("Let the model play", "Let the model play", "sung"),
    "ch8f": ("Let the model sing", "Let the model sing", "sung"),
    "v2_1": ("Scene one opens, a pulse of light", "Scene one opens, a pulse of light", "rap"),
    "v2_2": ("Vectors dancing through the night", "Vectors dancing through the night", "rap"),
    "v2_3": ("Gradients flow with the bass", "Gradients flow with the bass", "rap"),
    "v2_4": ("Layers fold across the space", "Layers fold across the space", "rap"),
    "v2_5": ("Renders the frames, then reads them back", "Renders the frames, then reads them back", "rap"),
    "v2_6": ("Spots the glitch, fixes the track", "Spots the glitch, fixes the track", "rap"),
    "v2_7": ("Runs it again, then runs it once more", "Runs it again, then runs it once more", "rap"),
    "v2_8": ("Extra high effort, never bored", "Extra high effort, never bored", "rap"),
    "v3_1": ("Subagents spawn, four at a time", "Subagents spawn, four at a time", "rap"),
    "v3_2": ("Each one gets a scene to climb", "Each one gets a scene to climb", "rap"),
    "v3_3": ("One builds the glow, one builds the grain", "One builds the glow, one builds the grain", "rap"),
    "v3_4": ("One holds the pulse, one brings the rain", "One holds the pulse, one brings the rain", "rap"),
    "v3_5": ("Parallel threads, they never clash", "Parallel threads, they never clash", "rap"),
    "v3_6": ("Merge the layers in a flash", "Merge the layers in a flash", "rap"),
    "v3_7": ("Lyrics hit the beat on time", "Lyrics hit the beat on time", "rap"),
    "v3_8": ("Every letter, every line", "Every letter, every line", "rap"),
    "b1": ("And I never touched a thing", "And I never touched a thing", "sung"),
    "b2": ("Only typed, keep going", "Only typed, keep going", "sung"),
    "b3": ("Watched the tokens rise and fall", "Watched the tokens rise and fall", "sung"),
    "b4": ("Sonnet 5.5 did it all", "Sonnet five point five did it all", "sung"),
    "b5": ("Was it fast, was it cheap", "Was it fast, was it cheap", "sung"),
    "b6": ("Was it worth the loss of sleep", "Was it worth the loss of sleep", "sung"),
    "b7": ("Now the pixels start to move", "Now the pixels start to move", "sung"),
    "b8": ("Every frame falls in the groove", "Every frame falls in the groove", "sung"),
    "o1": ("Cursor blinks, screen goes black", "Cursor blinks, screen goes black", "spoken"),
    "o2": ("Thirty seconds, no going back", "Thirty seconds, no going back", "spoken"),
    "o3": ("Credits roll in plain text", "Credits roll in plain text", "spoken"),
    "o4": ("Written by a model, already on the next", "Written by a model, already on the next", "spoken"),
}

# ---------------------------------------------------------------- hook melody (sung lines), absolute MIDI, male register
# per bar of the section: (pitches of slots 0..6 on the eighth-note grid, pitch of the last syllable).
# Slots 0 and 4 are chord tones. Chorus 3 is transposed by the section's key shift.
HOOK = {
    "pre": [([48, 48, 50, 50, 53, 53, 52], 53), ([50, 50, 52, 52, 55, 55, 53], 55),
            ([52, 52, 53, 53, 57, 57, 55], 57), ([55, 55, 55, 57, 55, 57, 55], 59)],
    "chorus": [([48, 48, 53, 53, 53, 55, 57], 57), ([55, 55, 55, 52, 52, 50, 48], 48),
               ([50, 50, 55, 55, 55, 57, 55], 55), ([52, 52, 52, 55, 57, 57, 55], 57),
               ([57, 57, 55, 55, 53, 53, 55], 57), ([55, 55, 52, 52, 48, 50, 52], 55),
               ([59, 59, 57, 55, 55, 55, 55], 55), ([52, 55, 57, 57, 57, 57, 57], 57)],
    "bridge": [([50, 50, 53, 53, 57, 57, 53], 50), ([52, 52, 55, 55, 57, 57, 55], 52),
               ([53, 53, 55, 57, 57, 55, 53], 53), ([55, 55, 57, 59, 59, 57, 55], 55),
               ([57, 57, 53, 53, 50, 50, 53], 57), ([52, 52, 57, 57, 57, 55, 52], 52),
               ([53, 53, 57, 57, 57, 55, 53], 57), ([55, 55, 59, 59, 55, 50, 50], 50)],
}

# ---------------------------------------------------------------- form
V1 = [f"v1_{i}" for i in range(1, 9)]
V2 = [f"v2_{i}" for i in range(1, 9)]
V3 = [f"v3_{i}" for i in range(1, 9)]
PRE = ["pre1", "pre2", "pre3", "pre4"]
CH = ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7", "ch8"]
BR = [f"b{i}" for i in range(1, 9)]
LOOP = ["Am", "F", "C", "G"]
# name, kind, bars, chords per bar, lyric line per bar (None = no vocal), key shift in semitones
_FORM = [
    ("intro", "intro", 4, LOOP, ["i1", "i2", "i3", "i4"], 0),
    ("verse1", "verse", 8, LOOP * 2, V1, 0),
    ("pre1", "pre", 4, ["F", "G", "Am", "G"], PRE, 0),
    ("chorus1", "chorus", 8, ["F", "C", "G", "Am"] * 2, CH, 0),
    ("post1", "post", 2, ["F", "G"], [None, None], 0),
    ("verse2", "verse", 8, LOOP * 2, V2, 0),
    ("pre2", "pre", 4, ["F", "G", "Am", "G"], PRE, 0),
    ("chorus2", "chorus", 8, ["F", "C", "G", "Am"] * 2, CH, 0),
    ("post2", "post", 2, ["F", "G"], [None, None], 0),
    ("verse3", "verse", 8, LOOP * 2, V3, 0),
    ("bridge", "bridge", 8, ["Dm", "Am", "F", "G"] * 2, BR, 0),
    ("chorus3", "chorus", 8, ["F", "C", "G", "Am"] * 2, CH[:-1] + ["ch8f"], 2),
    ("outro", "outro", 4, ["Am", "F", "C", "Am"], ["o1", "o2", "o3", "o4"], 0),
]
DELIVERY = {"intro": "spoken", "verse": "rap", "pre": "sung", "chorus": "sung", "post": None, "bridge": "sung",
            "outro": "spoken"}

# Arrangement: how much each part plays in each section (0..1) and what the drums do.
# drums: none | sparse | trap | build | rock | drop | halftime | trap_hard | fade
# fx: comma separated tags: ticks (typing/cursor ticks), riser, riser_last (riser in the last bar), impact,
#     crash, reverse_last, tape_stop, fadeout
ARR = {
    "intro": dict(drums="none", bass808=0, bass_pick=0, gtr_dist=0, gtr_clean=.4, keys=.3, pad=.6, strings=0, lead=0, arp=.5, fx="ticks,riser_last,pixel"),
    "verse1": dict(drums="trap", bass808=1, bass_pick=0, gtr_dist=.3, gtr_clean=.5, keys=.45, pad=.3, strings=0, lead=0, arp=.25, fx="whoosh"),
    "pre1": dict(drums="build", bass808=1, bass_pick=0, gtr_dist=.6, gtr_clean=.4, keys=.5, pad=.6, strings=.5, lead=0, arp=.4, fx="riser,reverse_last"),
    "chorus1": dict(drums="rock", bass808=1, bass_pick=.8, gtr_dist=1, gtr_clean=.3, keys=.35, pad=.7, strings=.7, lead=.6, arp=.35, fx="impact,crash,stinger"),
    "post1": dict(drums="drop", bass808=1, bass_pick=0, gtr_dist=0, gtr_clean=0, keys=0, pad=.4, strings=0, lead=1, arp=.6, fx="impact,glitch,pixel"),
    "verse2": dict(drums="trap", bass808=1, bass_pick=.4, gtr_dist=.55, gtr_clean=.55, keys=.5, pad=.3, strings=.2, lead=0, arp=.35, fx="whoosh"),
    "pre2": dict(drums="build", bass808=1, bass_pick=0, gtr_dist=.7, gtr_clean=.4, keys=.5, pad=.65, strings=.6, lead=0, arp=.5, fx="riser,reverse_last"),
    "chorus2": dict(drums="rock", bass808=1, bass_pick=.9, gtr_dist=1, gtr_clean=.3, keys=.35, pad=.75, strings=.8, lead=.8, arp=.4, fx="impact,crash,stinger"),
    "post2": dict(drums="drop", bass808=1, bass_pick=0, gtr_dist=0, gtr_clean=0, keys=0, pad=.4, strings=0, lead=1, arp=.6, fx="impact,glitch,pixel"),
    "verse3": dict(drums="trap_hard", bass808=1, bass_pick=.8, gtr_dist=.9, gtr_clean=0, keys=.3, pad=.2, strings=0, lead=0, arp=.3, fx="whoosh,glitch"),
    "bridge": dict(drums="halftime", bass808=.8, bass_pick=0, gtr_dist=0, gtr_clean=.7, keys=.6, pad=.8, strings=.8, lead=0, arp=.5, fx="whoosh,riser_last"),
    "chorus3": dict(drums="rock", bass808=1, bass_pick=1, gtr_dist=1, gtr_clean=.4, keys=.4, pad=.8, strings=1, lead=1, arp=.5, fx="impact,crash,stinger"),
    "outro": dict(drums="fade", bass808=.5, bass_pick=0, gtr_dist=0, gtr_clean=.5, keys=.4, pad=.7, strings=0, lead=0, arp=.5, fx="ticks,fadeout,pixel"),
}
# the bridge: bars 0-3 halftime drums, bars 4-7 drums switch to "build" (snare roll up into the chorus)

SWING = 0.57  # 16th-note swing (share of the beat's first 16th pair), for groove in the trap/boom-bap verses

# Scene markers for the animated music video (also exported as cues.json by the mixer)
SCENES = {
    "intro": "Boot: dark screen, blinking cursor, the model wakes up",
    "verse1": "Scene 1: empty folder, prompt, plan, the shot list",
    "pre1": "Build-up: extra-high effort, tokens flow",
    "chorus1": "Hook: think it, plan it, let it run",
    "post1": "Drop: hook chops",
    "verse2": "Scene 2: light, vectors, gradients, layers fold",
    "pre2": "Build-up 2",
    "chorus2": "Hook 2, bigger",
    "post2": "Drop 2: hook chops",
    "verse3": "Scene 3: subagents spawn, parallel threads merge",
    "bridge": "Bridge: nobody touched a thing, three models one test",
    "chorus3": "Final hook, key change, full power",
    "outro": "Credits roll, written by a model",
}

# ---------------------------------------------------------------- timeline
def timeline():
    """One dict per bar: bar, t0, section, kind, k (bar within section), n (bars of section), chord, shift, line,
    delivery, arr."""
    bars, bar = [], 0
    for name, kind, n, chords, lines, shift in _FORM:
        for k in range(n):
            bars.append(dict(bar=bar, t0=bar * BAR, section=name, kind=kind, k=k, n=n, chord=chords[k],
                             shift=shift, line=lines[k], delivery=DELIVERY[kind], arr=ARR[name]))
            bar += 1
    return bars


def sections():
    out, bar = [], 0
    for name, kind, n, chords, lines, shift in _FORM:
        out.append(dict(name=name, kind=kind, bar0=bar, bars=n, t0=bar * BAR, t1=(bar + n) * BAR, shift=shift,
                        arr=ARR[name]))
        bar += n
    return out


TOTAL_BARS = sum(f[2] for f in _FORM)
TOTAL_SECONDS = TOTAL_BARS * BAR + TAIL
TOTAL_SAMPLES = int(round(TOTAL_SECONDS * SR))


def hook_for(b):
    """(shape, final) with the key shift applied, for a bar of kind pre / chorus / bridge, else None."""
    if b["kind"] not in HOOK:
        return None
    shape, final = HOOK[b["kind"]][b["k"]]
    return [p + b["shift"] for p in shape], final + b["shift"]


def check_hook():
    bad = []
    for b in timeline():
        if b["kind"] in HOOK:
            shape, final = HOOK[b["kind"]][b["k"]]
            pcs = chord_pcs(b["chord"])
            for slot in (0, 4):
                if shape[slot] % 12 not in pcs:
                    bad.append((b["section"], b["k"], b["chord"], slot, shape[slot]))
    return bad


if __name__ == "__main__":
    tl = timeline()
    print(f"{TOTAL_BARS} bars, {TOTAL_SECONDS:.1f} s, {TOTAL_SAMPLES} samples, BPM {BPM}, bar {BAR:.3f} s")
    for s in sections():
        print(f"{s['name']:8s} bars {s['bar0']:2d}-{s['bar0'] + s['bars'] - 1:2d}  {s['t0']:6.1f}-{s['t1']:6.1f} s  shift {s['shift']:+d}  drums={s['arr']['drums']}")
    print("hook chord-tone warnings:", check_hook())
    print("lines used but missing:", sorted({b["line"] for b in tl if b["line"]} - set(LINES)))
