"""Melody (pitch shapes per bar), rhythm of the syllables and chord helpers. Key: A minor, 4/4, 8 slots per bar."""
import numpy as np

from lyrics import BPM, SONG

SLOT = 60.0 / BPM / 2  # one eighth note in seconds
BAR = SLOT * 8

# name: (root pitch class, intervals)
CHORDS = {"Am": (9, (0, 3, 7)), "F": (5, (0, 4, 7)), "C": (0, (0, 4, 7)), "G": (7, (0, 4, 7)), "Dm": (2, (0, 3, 7))}
# close voicings around the middle of the keyboard (MIDI)
VOICING = {"Am": [57, 60, 64], "F": [57, 60, 65], "C": [55, 60, 64], "G": [55, 59, 62], "Dm": [57, 62, 65]}

# per line: (pitches for slots 0..6, pitch of the last syllable). Slots 0 and 4 are chord tones.
SHAPES = {
    "intro": [([57, 57, 60, 60, 60, 64, 64], 64), ([60, 60, 62, 62, 60, 60, 60], 57),
              ([64, 64, 64, 67, 67, 65, 64], 64), ([62, 62, 62, 59, 59, 59, 59], 57)],
    "verse": [([64, 64, 62, 60, 60, 62, 64], 60), ([65, 64, 64, 62, 60, 60, 62], 65),
              ([67, 67, 65, 64, 64, 62, 64], 64), ([62, 62, 64, 62, 59, 60, 59], 57),
              ([64, 64, 64, 62, 60, 62, 64], 64), ([65, 65, 64, 64, 60, 62, 64], 65),
              ([67, 67, 65, 64, 64, 65, 67], 64), ([62, 62, 64, 62, 59, 60, 62], 62)],
    "pre": [([60, 60, 62, 62, 65, 65, 64], 65), ([62, 62, 64, 64, 67, 67, 65], 67),
            ([64, 64, 65, 65, 69, 69, 67], 69), ([67, 67, 69, 69, 67, 69, 67], 67)],
    "chorus": [([64, 64, 67, 67, 69, 69, 69], 69), ([65, 67, 69, 67, 65, 64, 62], 60),
               ([64, 64, 67, 67, 67, 69, 67], 64), ([62, 62, 64, 67, 67, 69, 67], 67),
               ([69, 69, 67, 67, 64, 64, 67], 69), ([69, 67, 65, 65, 69, 67, 65], 65),
               ([67, 67, 69, 67, 64, 64, 64], 67), ([62, 64, 67, 67, 67, 67, 67], 67)],
    "bridge": [([62, 62, 65, 65, 69, 69, 65], 62), ([60, 60, 64, 64, 69, 67, 64], 64),
               ([65, 65, 67, 69, 69, 67, 65], 65), ([62, 62, 64, 67, 67, 65, 64], 67),
               ([62, 65, 65, 69, 69, 67, 65], 69), ([64, 64, 67, 67, 69, 69, 67], 64),
               ([65, 65, 69, 69, 69, 65, 64], 65), ([67, 67, 64, 64, 62, 62, 59], 62)],
    "breakdown": [([57] * 7, f) for f in (57, 60, 57, 59, 60, 65, 64, 62)],
}
SHAPES["outro"] = SHAPES["verse"]
SECTION_KEY = {"intro": "intro", "verse1": "verse", "verse2": "verse", "verse3": "verse", "pre1": "pre", "pre2": "pre",
               "chorus1": "chorus", "chorus2": "chorus", "chorus3": "chorus", "bridge": "bridge",
               "breakdown": "breakdown", "outro": "outro"}
SCALE = [0, 2, 3, 5, 7, 8, 10]  # natural minor


def chord_pcs(name, shift=0):
    root, iv = CHORDS[name]
    return {(root + i + shift) % 12 for i in iv}


def chord_notes(name, shift=0):
    return [n + shift for n in VOICING[name]]


def chord_root_midi(name, shift=0, lo=33):
    pc = (CHORDS[name][0] + shift) % 12
    return lo + (pc - lo) % 12


def third_above(midi, key_root_pc=9):
    rel = (midi - key_root_pc) % 12
    deg = max(i for i, s in enumerate(SCALE) if s <= rel)
    oct_, d2 = divmod(deg + 2, 7)
    return midi + (SCALE[d2] + 12 * oct_) - SCALE[deg]


def rhythm(stress):
    """Start slot and length in slots for each syllable so that the line fills one bar of eight slots."""
    n = len(stress)
    dur = [1.0] * n
    if n > 8:
        order = [i for i in range(n - 1) if stress[i] < 1] + [i for i in range(n - 1) if stress[i] >= 1]
        for i in order[:int(np.ceil((n - 8) / 0.5))]:
            dur[i] = 0.5
    else:
        extra = 8 - n
        give = min(extra, 4 if n < 5 else 3)
        dur[-1] += give
        extra -= give
        stressed = [i for i in range(n - 1) if stress[i] >= 1]
        for _ in range(2):
            for i in stressed:
                if extra > 0:
                    dur[i] += 1
                    extra -= 1
        dur[-1] += extra
    starts = [0.0] + list(np.cumsum(dur)[:-1])
    return starts, dur


def plan_line(section, k, stress, shift=0):
    shape, final = SHAPES[SECTION_KEY[section]][k]
    starts, durs = rhythm(stress)
    plan = []
    for i, (s, d) in enumerate(zip(starts, durs)):
        midi = final if i == len(starts) - 1 else shape[min(int(s), 6)]
        plan.append(dict(t_on=s * SLOT, dur=d * SLOT, midi=midi + shift))
    return plan


def timeline():
    """One entry per bar of the song: section, chord, key shift and the lyric line id (or None)."""
    bars, bar = [], 0
    for section, lines, n_bars, chords, shift in SONG:
        for k in range(n_bars):
            bars.append(dict(bar=bar, section=section, k=k, n=n_bars, chord=chords[k % len(chords)], shift=shift,
                             line=lines[k] if k < len(lines) else None))
            bar += 1
    return bars


def check_chord_tones():
    """Warn when slot 0 or 4 of a shape is not a chord tone of the bar it is sung over."""
    bad = []
    for b in timeline():
        if b["line"] is None or b["section"] == "breakdown":
            continue
        shape, final = SHAPES[SECTION_KEY[b["section"]]][b["k"]]
        pcs = chord_pcs(b["chord"])
        for slot in (0, 4):
            if shape[slot] % 12 not in pcs:
                bad.append((b["section"], b["k"], b["chord"], slot, shape[slot]))
    return bad
