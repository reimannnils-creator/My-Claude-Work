"""Shared audio helpers for XX_animations.

- build_timeline(): lays voice clips and silent action beats on one timeline
  (the animation reads the same cue times, so picture and sound never drift)
- synthesized sound effects and background music (numpy only, no samples)
- Mixer: places everything on the timeline, ducks music under speech, exports wav
"""
import json
import pathlib
import subprocess
import wave

import numpy as np

SR = 44100
_rng = np.random.default_rng(7)


# ---------------------------------------------------------------- voice / timeline
def decode(path):
    """Decode any audio file to mono float32 at SR."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def analyse_voice(x, rel_db=-30.0, min_pause=0.09):
    """Return (speech_start, speech_end, pauses) in clip-local seconds."""
    hop = int(SR * 0.01)
    n = len(x) // hop
    rms = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    db = 20 * np.log10(rms)
    quiet = db < db.max() + rel_db
    loud_idx = np.flatnonzero(~quiet)
    s, e = loud_idx[0] * 0.01, (loud_idx[-1] + 1) * 0.01
    pauses, i = [], int(loud_idx[0])
    last = int(loud_idx[-1])
    while i <= last:
        if quiet[i]:
            j = i
            while j <= last and quiet[j]:
                j += 1
            if (j - i) * 0.01 >= min_pause:
                pauses.append([round(i * 0.01, 3), round(j * 0.01, 3)])
            i = j
        else:
            i += 1
    return float(s), float(e), pauses


def build_timeline(ep_dir, sequence):
    """sequence items:
        {"id", "pause": sec}                       silent action beat, advances time
        {"id", "voice": "voice/x.mp3", "gap": s}   speech, advances by its length (+gap)
        {"id", "voice": ..., "over": cue, "offset": s}   speech laid over an earlier cue
    Returns (cues, total_seconds, voice_clips[(start, samples)])."""
    t, cues, clips = 0.0, {}, []
    for item in sequence:
        cid = item["id"]
        if "voice" in item:
            x = decode(ep_dir / "audio" / item["voice"])
            dur = len(x) / SR
            s, e, pauses = analyse_voice(x)
            if "over" in item:
                start = cues[item["over"]]["start"] + item.get("offset", 0.0)
            else:
                start = t
            cues[cid] = dict(start=start, end=start + dur, dur=dur,
                             speech=[start + s, start + e],
                             pauses=[[start + a, start + b] for a, b in pauses])
            clips.append((start, x, s, e))
            if "over" not in item:
                t += dur + item.get("gap", 0.0)
        else:
            cues[cid] = dict(start=t, end=t + item["pause"], dur=item["pause"])
            t += item["pause"]
    return cues, t, clips


def write_timeline(ep_dir, cues, total, events=None, fps=30):
    out = dict(fps=fps, total=round(total, 3), cues=cues, events=events or {})
    (ep_dir / "timeline.json").write_text(json.dumps(out, indent=1))


# ---------------------------------------------------------------- DSP primitives
def t_axis(dur):
    return np.arange(int(dur * SR)) / SR


def fft_filter(x, lo=None, hi=None, slope=200.0):
    """Zero-phase band filter: keep lo..hi Hz (None = open), soft edges."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones_like(f)
    if lo:
        g *= 1 / (1 + np.exp(np.clip(-(f - lo) / (lo / slope * 10 + 1), -50, 50)))
    if hi:
        g *= 1 / (1 + np.exp(np.clip((f - hi) / (hi / slope * 10 + 1), -50, 50)))
    return np.fft.irfft(X * g, len(x)).astype(np.float32)


def noise(dur):
    return _rng.uniform(-1, 1, int(dur * SR)).astype(np.float32)


def adsr(n, a=0.003, d=None, tail=True):
    """Fast attack, exponential decay envelope of length n."""
    t = np.arange(n) / SR
    dur = n / SR
    env = np.exp(-t * (d if d else 5.0 / dur))
    att = np.minimum(1, t / max(a, 1e-4))
    out = env * att
    if tail:  # fade last 5 ms so there are no clicks
        k = min(n, int(0.005 * SR))
        out[-k:] *= np.linspace(1, 0, k)
    return out.astype(np.float32)


def sine(freq, dur, phase=0.0):
    t = t_axis(dur)
    f = freq(t) if callable(freq) else freq
    ph = np.cumsum(f) / SR * 2 * np.pi if callable(freq) else 2 * np.pi * f * t
    return np.sin(ph + phase).astype(np.float32)


def echo(x, delay=0.31, fb=0.38, taps=4, mix=0.6):
    out = np.zeros(len(x) + int(delay * SR * taps) + 1, dtype=np.float32)
    out[: len(x)] += x
    for k in range(1, taps + 1):
        d = int(delay * SR * k)
        out[d: d + len(x)] += x * (fb ** k) * mix
    return out


def note_hz(name):
    names = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
    pitch, octave = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((names[pitch] + 12 * (octave + 1) - 69) / 12)


# ---------------------------------------------------------------- instruments
def bell(freq, dur=1.6):
    """Soft glassy chime (inharmonic partials)."""
    out = np.zeros(int(dur * SR), dtype=np.float32)
    for ratio, amp, dec in [(1, 1.0, 2.6), (2.76, 0.35, 4.5), (5.4, 0.12, 7.0)]:
        out += amp * sine(freq * ratio, dur) * adsr(len(out), a=0.002, d=dec, tail=False)
    out[-int(0.01 * SR):] *= np.linspace(1, 0, int(0.01 * SR))
    return out * 0.5


def pluck(freq, dur=0.7, bright=1.0):
    """Marimba / soft piano-ish pluck."""
    out = np.zeros(int(dur * SR), dtype=np.float32)
    for k, (m, amp, dec) in enumerate([(1, 1.0, 5.0), (2, 0.45 * bright, 8.0), (3, 0.2 * bright, 12.0), (4, 0.08 * bright, 16.0)]):
        out += amp * sine(freq * m, dur) * adsr(len(out), a=0.002, d=dec, tail=False)
    out[-int(0.01 * SR):] *= np.linspace(1, 0, int(0.01 * SR))
    return out * 0.5


def pad(freq, dur, detune=0.004):
    t = t_axis(dur)
    x = (np.sin(2 * np.pi * freq * t) + np.sin(2 * np.pi * freq * (1 + detune) * t)
         + 0.4 * np.sin(2 * np.pi * freq * 2 * t)) / 2.4
    a = np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 0.8)
    return (x * a).astype(np.float32)


# ---------------------------------------------------------------- sound effects
def sfx_tick(freq=2100):
    n = int(0.025 * SR)
    return sine(freq, 0.025) * adsr(n, a=0.0005, d=160) * 0.35


def sfx_pop(f0=720, f1=240):
    d = 0.11
    return sine(lambda t: f0 + (f1 - f0) * np.minimum(1, t / d), d) * adsr(int(d * SR), a=0.001, d=30) * 0.7


def sfx_whoosh(dur=0.5, lo=300, hi=3500, rising=True):
    x = fft_filter(noise(dur), lo, hi)
    t = t_axis(dur) / dur
    shape = np.sin(np.pi * (t ** (0.7 if rising else 1.4))) ** 1.5
    return (x * shape * 0.8).astype(np.float32)


def sfx_ding(freq=1318.5, dur=1.2):
    return bell(freq, dur)


def sfx_sparkle(base=1568.0, n=6, step=0.05):
    out = np.zeros(int((n * step + 1.0) * SR), dtype=np.float32)
    scale = [1, 1.25, 1.5, 1.875, 2.0, 2.5, 3.0]
    for i in range(n):
        b = bell(base * scale[i % len(scale)], 0.8) * (0.8 ** i)
        s = int(i * step * SR)
        out[s: s + len(b)] += b
    return out * 0.7


def sfx_xp():
    out = np.zeros(int(0.4 * SR), dtype=np.float32)
    f = _rng.uniform(900, 1700)
    n = int(0.12 * SR)
    out[:n] += sine(lambda t: f * (1 + 0.5 * t / 0.12), 0.12) * adsr(n, a=0.002, d=14) * 0.5
    return out


def sfx_thud(dur=0.35, f0=130, f1=42):
    n = int(dur * SR)
    body = sine(lambda t: f1 + (f0 - f1) * np.exp(-t * 18), dur) * adsr(n, a=0.001, d=9)
    grit = fft_filter(noise(dur), None, 700) * adsr(n, a=0.001, d=28)
    return (body * 0.9 + grit * 0.5).astype(np.float32)


def sfx_hit(pitch=1.0):
    """Pickaxe hit on a block: crisp click + thump."""
    d = 0.14
    n = int(d * SR)
    click = fft_filter(noise(d), 900 * pitch, 5200) * adsr(n, a=0.0005, d=45)
    thump = sine(lambda t: 180 * pitch * np.exp(-t * 14) + 70, d) * adsr(n, a=0.001, d=22)
    return (click * 0.7 + thump * 0.8).astype(np.float32)


def sfx_break(dur=0.34):
    """Block breaking: layered crunchy noise bursts."""
    out = np.zeros(int(dur * SR), dtype=np.float32)
    for k in range(7):
        s = int(_rng.uniform(0, 0.2) * SR)
        ln = int(_rng.uniform(0.04, 0.1) * SR)
        lo = _rng.uniform(400, 1400)
        b = fft_filter(_rng.uniform(-1, 1, ln).astype(np.float32), lo, lo * 3.5) * adsr(ln, a=0.001, d=40 / (ln / SR) * 0.1)
        out[s: s + ln] += b[: len(out) - s]
    return out * 0.75


def sfx_fall(dur=0.35):
    return sfx_whoosh(dur, 200, 1800, rising=False) * 0.7


def sfx_hiss(dur=1.3):
    x = fft_filter(noise(dur), 2800, 12000)
    t = t_axis(dur) / dur
    env = (0.15 + 0.85 * t ** 1.4) * np.minimum(1, t / 0.05) * np.minimum(1, (1 - t) / 0.02)
    return (x * env * 0.9).astype(np.float32)


def sfx_boom(dur=2.0):
    n = int(dur * SR)
    t = t_axis(dur)
    low = sine(lambda t: 38 + 60 * np.exp(-t * 3), dur) * adsr(n, a=0.002, d=2.0)
    rumble = fft_filter(noise(dur), None, 500) * adsr(n, a=0.002, d=2.2)
    crack = fft_filter(noise(dur), 200, 6000) * adsr(n, a=0.001, d=9)
    sweep = fft_filter(noise(dur), None, 2600) * adsr(n, a=0.001, d=4.5)
    return np.tanh((low * 1.3 + rumble * 1.4 + crack * 0.9 + sweep * 0.8) * 1.4).astype(np.float32) * 0.95


def sfx_cricket(chirps=2):
    out = np.zeros(int((0.22 * chirps + 0.1) * SR), dtype=np.float32)
    for i in range(chirps):
        d = 0.16
        t = t_axis(d)
        am = (np.sin(2 * np.pi * 38 * t) > 0).astype(np.float32)
        c = np.sin(2 * np.pi * 4300 * t) * am * adsr(int(d * SR), a=0.003, d=6) * 0.22
        s = int(i * 0.22 * SR)
        out[s: s + len(c)] += c
    return out


def sfx_fail_horn():
    """Cartoon 'wah wah wah waaah'."""
    notes = [(196.0, 0.32), (185.0, 0.32), (174.6, 0.32), (164.8, 0.9)]
    out = np.zeros(int(2.1 * SR), dtype=np.float32)
    pos = 0.0
    for f, d in notes:
        n = int(d * SR)
        t = t_axis(d)
        vib = 1 + (0.02 * np.sin(2 * np.pi * 5.5 * t) if d > 0.5 else 0)
        wave_ = sum(np.sin(2 * np.pi * f * vib * h * t) / h for h in range(1, 12)).astype(np.float32) * 0.5
        env = np.minimum(1, t / 0.02) * np.exp(-t * 2.0) * np.minimum(1, (d - t) / 0.05)
        s = int(pos * SR)
        out[s: s + n] += (wave_ * env).astype(np.float32)[: len(out) - s]
        pos += d * 0.97
    return fft_filter(out, 120, 2200) * 0.6


def whistle(notes, gap=0.03, vibrato=0.012):
    """Relaxed whistling: sine with slow vibrato, soft attack, tiny overtone, short glides between notes.
    notes = [(freq_hz, seconds), ...]  (use freq 0 for a rest)"""
    total = sum(d for _, d in notes) + 0.2
    out = np.zeros(int(total * SR), dtype=np.float32)
    pos, phase = 0.0, 0.0
    prev_f = None
    for f, d in notes:
        n = int(d * SR)
        if f:
            t = np.arange(n) / SR
            f0 = prev_f if prev_f else f
            glide = np.minimum(1, t / 0.045)                       # slide into the note
            freq = (f0 + (f - f0) * glide) * (1 + vibrato * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.12))
            ph = phase + 2 * np.pi * np.cumsum(freq) / SR
            phase = ph[-1]
            env = np.minimum(1, t / 0.03) * np.minimum(1, (d - t) / max(gap, 0.02)) * (0.85 + 0.15 * np.sin(2 * np.pi * 3 * t))
            x = (np.sin(ph) + 0.06 * np.sin(2 * ph)) * env
            s0 = int(pos * SR)
            out[s0:s0 + n] += x[: len(out) - s0].astype(np.float32)
            prev_f = f
        else:
            prev_f = None
        pos += d
    return out * 0.35


def _add(out, x, s):
    """out[s:s+len(x)] += x, ignoring anything that starts beyond the buffer."""
    if 0 <= s < len(out):
        out[s: s + len(x)] += x[: len(out) - s]


# ---------------------------------------------------------------- music
def music_math(total, bpm=76, seed=3):
    """Calm, curious ambient: slow pad chords + sparse bell notes (C major pentatonic)."""
    rng = np.random.default_rng(seed)
    out = np.zeros(int((total + 3) * SR), dtype=np.float32)
    beat = 60.0 / bpm
    bar = 4 * beat
    chords = [["A2", "E3", "A3", "C4"], ["F2", "C3", "F3", "A3"], ["C3", "G3", "C4", "E4"], ["G2", "D3", "G3", "B3"]]
    scale = ["C5", "D5", "E5", "G5", "A5", "C6", "D6", "E6"]
    i = 0
    while i * bar < total + 1:
        for nm in chords[i % 4]:
            p = pad(note_hz(nm), bar * 1.4, 0.003) * 0.12
            s = int(i * bar * SR)
            _add(out, p, s)
        for k in range(8):
            if rng.random() < 0.55:
                b = bell(note_hz(scale[rng.integers(len(scale))]), 2.0) * 0.22
                s = int((i * bar + k * beat / 2) * SR)
                _add(out, b, s)
        i += 1
    return echo(out[: int(total * SR) + 1], 0.39, 0.4, 3, 0.55)[: int(total * SR)]


def music_minecraft(total, bpm=104, seed=5):
    """Light, quirky pluck loop in the spirit of calm sandbox piano."""
    rng = np.random.default_rng(seed)
    out = np.zeros(int((total + 3) * SR), dtype=np.float32)
    beat = 60.0 / bpm
    prog = [("C3", ["C4", "E4", "G4", "E4"]), ("A2", ["A3", "C4", "E4", "C4"]),
            ("F2", ["F3", "A3", "C4", "A3"]), ("G2", ["G3", "B3", "D4", "B3"])]
    top = ["E5", "G5", "A5", "C6", "D5", "E5", "G5", "D5"]
    bar = 4 * beat
    i = 0
    while i * bar < total + 1:
        root, arp = prog[i % 4]
        s = int(i * bar * SR)
        b = pluck(note_hz(root), 1.2, 0.5) * 0.6
        _add(out, b, s)
        for k in range(8):
            p = pluck(note_hz(arp[k % 4]), 0.55) * 0.28
            s = int((i * bar + k * beat / 2) * SR)
            _add(out, p, s)
            if rng.random() < 0.35:
                q = pluck(note_hz(top[rng.integers(len(top))]), 0.6, 1.2) * 0.2
                _add(out, q, s)
        i += 1
    return out[: int(total * SR)]


# ---------------------------------------------------------------- jingle intro (comment shorts)
JINGLE_END = 4.28   # seconds; same as episodes/35_minecraft_comments-jingle/timeline.json events.end


def add_jingle(mixer, gain=1.0):
    """Lays the pre-mixed "Animating your strange com-ments." jingle (pipeline/jingle/jingle_stem.wav) on the voice track at t=0."""
    x = decode(pathlib.Path(__file__).resolve().parent / "jingle" / "jingle_stem.wav")
    mixer._put(mixer.voice, x, 0.0, gain)


# ---------------------------------------------------------------- mixer
class Mixer:
    def __init__(self, total, tail=0.6):
        self.n = int((total + tail) * SR)
        self.voice = np.zeros(self.n, dtype=np.float32)
        self.sfx = np.zeros(self.n, dtype=np.float32)
        self.music = np.zeros(self.n, dtype=np.float32)

    @staticmethod
    def _put(buf, x, t, gain):
        s = int(t * SR)
        if s < 0:
            x, s = x[-s:], 0
        e = min(len(buf), s + len(x))
        if e > s:
            buf[s:e] += x[: e - s] * gain

    def add_voice(self, clips, target_rms=0.085):
        for start, x, s, e in clips:
            seg = x[int(s * SR): int(e * SR)]
            g = target_rms / (np.sqrt((seg ** 2).mean()) + 1e-9)
            self._put(self.voice, x, start, min(g, 6.0))

    def add_sfx(self, x, t, gain=1.0):
        self._put(self.sfx, x.astype(np.float32), t, gain)

    def set_music(self, x, gain=1.0, mutes=()):
        m = np.zeros(self.n, dtype=np.float32)
        m[: len(x)] = x[: self.n] * gain
        for a, b, fade in mutes:  # silence music between a..b (s) with fades
            env = np.ones(self.n, dtype=np.float32)
            i0, i1, f = int(a * SR), int(b * SR), int(fade * SR)
            env[i0:i1] = 0
            if f > 0:
                env[max(0, i0 - f):i0] = np.linspace(1, 0, i0 - max(0, i0 - f))
                env[i1:i1 + f] = np.linspace(0, 1, len(env[i1:i1 + f]))
            m *= env
        self.music = m

    def _speech_env(self):
        hop = int(0.02 * SR)
        k = len(self.voice) // hop
        e = np.abs(self.voice[: k * hop]).reshape(k, hop).max(1)
        e = (e > 0.02).astype(np.float32)
        e = np.convolve(e, np.hanning(25) / np.hanning(25).sum(), mode="same")
        env = np.repeat(e, hop)
        return np.clip(np.pad(env, (0, self.n - len(env)), mode="edge"), 0, 1)

    def masking_report(self, cues, duck_sfx=0.0, warn_db=-9.0):
        """Print sfx-vs-voice level inside each spoken line (dB). Above warn_db an effect starts to bury the words."""
        bad = []
        sfx = self.sfx * (1 - duck_sfx * self._speech_env())
        for cid, c in cues.items():
            if "speech" not in c:
                continue
            a, b = int(c["speech"][0] * SR), int(c["speech"][1] * SR)
            win = int(0.05 * SR)
            worst, at = -99.0, 0.0
            for i in range(a, b - win, win):
                v = np.sqrt((self.voice[i:i + win] ** 2).mean()) + 1e-9
                f = np.sqrt((sfx[i:i + win] ** 2).mean()) + 1e-9
                if v > 0.04 and 20 * np.log10(f / v) > worst:   # skip the fading tails of words
                    worst, at = 20 * np.log10(f / v), i / SR
            flag = "  <-- masks the voice" if worst > warn_db else ""
            print(f"  {cid:8s} loudest sfx vs voice: {worst:6.1f} dB at {at:6.2f}s{flag}")
            if flag:
                bad.append(cid)
        return bad

    def render(self, duck=0.6, duck_sfx=0.0):
        env = self._speech_env()   # speech envelope -> music (and optionally effect) ducking
        music = self.music * (1 - duck * env)
        sfx = self.sfx * (1 - duck_sfx * env)   # optional: effects step back while someone speaks
        self._stems = dict(voice=self.voice, sfx=sfx * 0.8, music=music)   # exactly what went into the mix
        mix = self.voice * 1.0 + sfx * 0.8 + music
        peak = np.abs(mix).max()
        return (mix / peak * 0.9 if peak > 0.95 else mix).astype(np.float32)


def export_stems(mixer, outdir):
    """Write the three stems (voice / sfx / music, as they were mixed) as mp3 for inspection."""
    outdir = pathlib.Path(outdir); outdir.mkdir(parents=True, exist_ok=True)
    for name, x in mixer._stems.items():
        tmp = outdir / f"_{name}.wav"
        write_wav(tmp, x)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(tmp), "-b:a", "128k", str(outdir / f"{name}.mp3")], check=True)
        tmp.unlink()


def write_wav(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


STEREO = "pan=stereo|c0=c0|c1=c0"   # measure and normalise the same (stereo) signal that gets delivered


def master(raw_wav, out_wav, target=-14.0, true_peak=-2.0, lra=9):
    """Two-pass loudness normalisation (measure, then apply exactly) to a Shorts-friendly level."""
    probe = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(raw_wav), "-af",
         f"{STEREO},loudnorm=I={target}:TP={true_peak}:LRA={lra}:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    ).stderr
    m = json.loads(probe[probe.rindex("{"): probe.rindex("}") + 1])
    af = (f"{STEREO},loudnorm=I={target}:TP={true_peak}:LRA={lra}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
          f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav), "-af", af, "-ar", "44100", str(out_wav)], check=True)


def music_file(path, dur, start=0.0, fade_in=1.0, fade_out=1.5):
    """Load a music file (mp3/wav) as mono float32 at SR, loop with crossfade to `dur` seconds, fade in/out."""
    import subprocess
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).copy()
    n = int(dur * SR)
    if len(x) < n:
        xf = int(1.0 * SR); out = x.copy()
        while len(out) < n:
            a = out[-xf:] * np.linspace(1, 0, xf); b = x[:xf] * np.linspace(0, 1, xf)
            out = np.concatenate([out[:-xf], a + b, x[xf:]])
        x = out
    x = x[:n]
    fi, fo = int(fade_in * SR), int(fade_out * SR)
    x[:fi] *= np.linspace(0, 1, fi); x[-fo:] *= np.linspace(1, 0, fo)
    return x.astype(np.float32)


def vanilla(event, idx=0, pitch=1.0, gain=1.0, maxdur=None):
    """Original Minecraft sound (assets/minecraft/sounds via download_sounds.py) as mono float32 at SR."""
    root = pathlib.Path(__file__).resolve().parent.parent / "assets" / "minecraft" / "sounds"
    names = json.loads((root / "manifest.json").read_text())[event]
    f = root / f"{names[idx % len(names)]}.ogg"
    af = f"asetrate={int(SR * pitch)},aresample={SR}" if pitch != 1.0 else "anull"
    cmd = ["ffmpeg", "-v", "error", "-i", str(f), "-af", af, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"]
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).copy() * gain
    return x[: int(maxdur * SR)] if maxdur else x
