"""Episode 35: jingle "Animating your strange com-ments." (16:9, Minecraft style) - voice post-processing, timeline, events, sound mix.

Three spoken takes (cedar, gpt_4o_mini_tts) are pitch-shifted/EQ'd/compressed/echoed with ffmpeg:
  "Animating your" +2 semitones (higher), "strange" unchanged (normal), "comments." -5 semitones and slowed (lower, trailer-deep).
The notes follow the same idea: rising bells, a slightly detuned wobble, then a low boom and a resolving chord.

Run:  python3 build_audio.py     (or ./make.sh 35_minecraft_comments-jingle from XX_animations/)
"""
import pathlib
import subprocess
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

V = HERE / "audio" / "voice"
COMP = "acompressor=threshold=-22dB:ratio=3:attack=4:release=90:makeup=3"
CHAINS = {   # raw take -> processed take
    "j1": ("p1", "highpass=f=120,rubberband=pitch=1.1225:formant=preserved,equalizer=f=3200:t=q:w=1.1:g=3," + COMP + ",aecho=0.8:0.4:75:0.22"),
    "j2": ("p2", "highpass=f=100,rubberband=tempo=1.1,equalizer=f=2400:t=q:w=1:g=2," + COMP + ",aecho=0.8:0.4:95:0.26"),
    "j3": ("p3", "rubberband=pitch=0.75:tempo=0.6:formant=shifted,lowpass=f=6500,equalizer=f=150:t=q:w=1:g=5,equalizer=f=3000:t=q:w=1:g=-2," + COMP + ",aecho=0.8:0.55:120|240:0.36|0.2"),
}
for src, (dst, af) in CHAINS.items():
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(V / f"{src}.mp3"), "-af", af, "-ar", "44100", "-ac", "1", str(V / f"{dst}.wav")], check=True)

GAP12, GAP23, FIRST = 0.20, 0.26, 0.55
clips, cues, t_speech = [], {}, FIRST
for cid, name in (("l1", "p1"), ("l2", "p2"), ("l3", "p3")):
    x = A.decode(V / f"{name}.wav")
    s, e, _ = A.analyse_voice(x, rel_db=-28, min_pause=0.05)
    if cid == "l3":     # the dip between "com" and "ments"
        hop = int(0.01 * A.SR)
        env = np.sqrt(np.convolve(x ** 2, np.ones(hop * 3) / (hop * 3), mode="same"))
        a, b = int((s + 0.25 * (e - s)) * A.SR), int((s + 0.7 * (e - s)) * A.SR)
        dip = (a + int(np.argmin(env[a:b]))) / A.SR
    start = t_speech - s
    cues[cid] = dict(start=start, end=start + len(x) / A.SR, dur=len(x) / A.SR, speech=[start + s, start + e], pauses=[])
    if cid == "l3":
        cues[cid]["pauses"] = [[start + dip - 0.02, start + dip + 0.02]]
    clips.append((start, x, s, e))
    t_speech = start + e + (GAP12 if cid == "l1" else GAP23)

a1, b1 = cues["l1"]["speech"]; a2, b2 = cues["l2"]["speech"]; a3, b3 = cues["l3"]["speech"]
com, ments = a3, cues["l3"]["pauses"][0][1] - 0.02
total = b3 + 2.0
E = dict(l1a=a1, l1b=b1, l2a=a2, l2b=b2, l3a=a3, l3b=b3, com=com, ments=ments, finale=ments + 0.3, end=total)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips, target_rms=0.09)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


music = np.zeros(int((total + 3) * A.SR), dtype=np.float32)


def note(x, t, g=1.0):
    A._add(music, x * g, int(t * A.SR))


# intro: rising whoosh and a first chime
sfx(A.sfx_whoosh(0.5, 400, 4200, True), 0.0, 0.18)
note(A.bell(A.note_hz("C6"), 1.2), 0.30, 0.5)
# line 1 (higher): five rising bells over "A-ni-ma-ting your"
for j, n in enumerate(["C5", "E5", "G5", "C6", "E6"]):
    t = a1 + j * (b1 - a1) / 5
    note(A.bell(A.note_hz(n), 1.3), t, 0.5)
    note(A.pluck(A.note_hz(n), 0.4), t, 0.3)
# line 2 (normal): a wobbling, slightly eerie tone and a slam
sfx(A.sfx_pop(900, 350), a2 - 0.14, 0.2)
dur = (b2 - a2) + 0.5
wob = A.sine(lambda t: 392.0 * (1 + 0.012 * np.sin(2 * np.pi * 6.5 * t)), dur) * A.adsr(int(dur * A.SR), a=0.01, d=2.2)
note(wob, a2 + 0.05, 0.2)
for n in ("G3", "A#3", "C#4"):                                         # diminished colour = "strange"
    note(A.pad(A.note_hz(n), dur + 0.3), a2 - 0.05, 0.07)
# line 3 (lower): two low impacts, then a resolving chord
sfx(A.sfx_thud(0.55, 75, 34), com - 0.12, 0.3)                        # sub impacts just ahead of the syllables (low enough not to bury the words)
sfx(A.sfx_thud(0.7, 70, 30), ments - 0.12, 0.3)
note(A.pluck(A.note_hz("C2"), 1.6), ments + 0.25, 0.7)
note(A.pluck(A.note_hz("G2"), 1.4), ments + 0.25, 0.4)
for n in ("C3", "G3", "E4", "D5"):
    note(A.pad(A.note_hz(n), total - ments - 0.2), ments + 0.1, 0.1)
for j, n in enumerate(["C5", "E5", "G5", "D6", "C6"]):
    note(A.bell(A.note_hz(n), 1.6), ments + 0.35 + j * 0.07, 0.4)
sfx(A.sfx_sparkle(1568.0, 7, 0.05), ments + 0.35, 0.35)
sfx(A.sfx_xp(), ments + 0.9, 0.3)
mx.set_music(music[: int(total * A.SR)], 1.0)
DUCK_SFX = 0.7
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.5, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}: " + ", ".join(f"{k}={v:.2f}" for k, v in E.items()))
