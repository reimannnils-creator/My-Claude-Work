"""Helpers for the longform (16:9, 8-10 minute) episodes: item timing inside a voice chunk, long music with variation, sound-effect placement.

    import longlib as L
    L.items(cue, ["Golden pickaxe: thirty-two.", "Wooden: fifty-nine."])  -> [(t0, t1), (t0, t1)]   start/end of every sentence inside one spoken chunk
    L.music_long(total, "minecraft", [(100, 5), (112, 9), ...], seg=70)  -> music that changes tempo / pattern every `seg` seconds (crossfaded)
"""
import numpy as np

import audio_lib as A


def items(cue, parts, snap=0.4):
    """Split one spoken chunk into its sentences/items. Boundaries are placed proportionally to the number of letters, then snapped to the nearest
    real pause (<= snap seconds away) found in the voice clip - the same idea as the karaoke captions. Returns [(start, end), ...]."""
    s0, s1 = cue["speech"]
    w = [len("".join(ch for ch in p if ch.isalnum())) + 2 for p in parts]
    tot = float(sum(w)); acc = 0.0; bounds = [s0]
    for i in range(len(parts) - 1):
        acc += w[i]
        b = s0 + (s1 - s0) * acc / tot
        best = None
        for pa, pb in cue.get("pauses", []):
            mid = (pa + pb) / 2
            if abs(mid - b) < snap and (best is None or abs(mid - b) < abs(best - b)):
                best = mid
        bounds.append(max(best if best is not None else b, bounds[-1] + 0.15))
    bounds.append(s1)
    return [(bounds[i], bounds[i + 1]) for i in range(len(parts))]


def music_long(total, kind, plan, seg=70.0, fade=2.5):
    """Concatenate generated music segments (plan = [(bpm, seed), ...], cycled) with crossfades, so a 9-minute video does not loop one bar."""
    gen = A.music_minecraft if kind == "minecraft" else A.music_math
    out = np.zeros(int(total * A.SR) + 1, dtype=np.float32)
    n = int(np.ceil(total / seg)); f = int(fade * A.SR)
    for i in range(n):
        bpm, seed = plan[i % len(plan)]
        x = gen(seg + fade + 0.5, bpm=bpm, seed=seed + i)
        x = x * (0.02 / (np.sqrt((x ** 2).mean()) + 1e-9))
        s = int(i * seg * A.SR)
        env = np.ones(len(x), dtype=np.float32)
        if i > 0:
            env[:f] = np.linspace(0, 1, f)
        env[-f:] = np.linspace(1, 0, f) if i < n - 1 else env[-f:]
        e = min(len(out), s + len(x))
        out[s:e] += (x * env)[: e - s]
    return out[: int(total * A.SR)]


def no_voice_overlap(cues, t, pad=0.12):
    """True if time t (an effect start) does not fall inside any spoken line (+/- pad)."""
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)
