"""Villager-Talk sounds, spoken by the villager voice (fine-tuned on the Villager-News lines).

    python minecraft/villager_talk/make_sounds.py

Writes the .ogg files into the resource pack (sounds/villager_talk/<style>/) plus
sound_definitions.json and lines.js (the small-talk lines for the behavior pack script).
Three styles like the TTS voices: villager, tief, hoch.
"""
import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", ".."))
from villagertts import VillagerTTS  # noqa: E402

RP = os.path.join(HERE, "src", "villager_talk_rp")
BP = os.path.join(HERE, "src", "villager_talk_bp")
STYLES = ("villager", "tief", "hoch")
REACT = {"hm": "Hm?", "think": "Hmmm...", "bye": "Goodbye!"}
LINES = [
    ("Hello there, traveler!", "Hallo, Reisender!"),
    ("Hmm. Nice weather today.", "Hmm. Schönes Wetter heute."),
    ("Do you want to trade?", "Willst du handeln?"),
    ("I have green, fresh emeralds for you!", "Ich habe grüne, frische Smaragde für dich!"),
    ("Do you know where is villager number nine?", "Weißt du, wo Villager Nummer neun ist?"),
    ("Please don't hit me.", "Bitte schlag mich nicht."),
    ("My crops are growing well this year.", "Meine Ernte wächst dieses Jahr gut."),
    ("Hmm... I'm busy.", "Hmm... ich bin beschäftigt."),
    ("Watch out for zombies at night!", "Pass nachts auf Zombies auf!"),
    ("Bring me bread, and I will be happy.", "Bring mir Brot, dann bin ich glücklich."),
    ("The iron golem keeps us safe.", "Der Eisengolem beschützt uns."),
    ("What a beautiful day!", "Was für ein schöner Tag!"),
    ("Hmm? Oh, it's you.", "Hm? Ach, du bist es."),
    ("I love emeralds. Do you have some?", "Ich liebe Smaragde. Hast du welche?"),
    ("Sleep well tonight.", "Schlaf gut heute Nacht."),
    ("Is it normal for my nose to be this big?", "Ist es normal, dass meine Nase so groß ist?"),
]


def ogg(y, sr, path):
    import numpy as np
    from scipy.io import wavfile
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as t:
        wavfile.write(t.name, sr, (np.clip(y, -1, 1) * 32767).astype("int16"))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", t.name, "-ac", "1", "-ar", "22050",
                        "-c:a", "libvorbis", "-q:a", "4", path], check=True)
    os.unlink(t.name)


def _words(t):
    import re
    return re.findall(r"[a-z']+", t.lower())


def _wer(ref, hyp):
    a, b = _words(ref), _words(hyp)
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        nd = [i] + [0] * len(b)
        for j, y in enumerate(b, 1):
            nd[j] = min(d[j] + 1, nd[j - 1] + 1, d[j - 1] + (x != y))
        d = nd
    return d[-1] / max(1, len(a))


_ASR = None


def _transcribe(y, sr):
    """Whisper transcript (if faster-whisper is installed) to pick the clearest of several takes."""
    global _ASR
    try:
        from faster_whisper import WhisperModel
        from scipy.signal import resample_poly
    except ImportError:
        return None
    if _ASR is None:
        _ASR = WhisperModel("small", device="cpu", compute_type="int8")
    seg, _ = _ASR.transcribe(resample_poly(y, 16000, sr).astype("float32"), language="en", beam_size=5)
    return " ".join(x.text.strip() for x in seg)


def best_take(tts, text, tries=6):
    """The voice varies a little from take to take: keep the take Whisper understands best."""
    best = None
    for _ in range(tries):
        sp = tts.synthesize(text)
        y = sp.samples.astype("float64")
        hyp = _transcribe(y, sp.sr)
        if hyp is None:
            return sp
        if text.lower().startswith("hm"):          # a hum: prefer takes heard as "hm..."
            score = 0.0 if "hm" in hyp.lower() or "mm" in hyp.lower() else 1.0
        else:
            score = _wer(text, hyp)
        if best is None or score < best[0]:
            best = (score, sp)
        if score == 0.0:
            break
    return best[1]


def main():
    defs = {}
    durations = {}
    for style in STYLES:
        tts = VillagerTTS(lang="en", mode="speech", voice=style)
        out = os.path.join(RP, "sounds", "villager_talk", style)
        os.makedirs(out, exist_ok=True)
        items = list(REACT.items()) + [(f"line_{i:02d}", en) for i, (en, _) in enumerate(LINES)]
        for key, text in items:
            sp = best_take(tts, text)
            y = sp.samples.astype("float64")
            y = y / (abs(y).max() + 1e-9) * 0.9
            ogg(y, sp.sr, os.path.join(out, key + ".ogg"))
            defs[f"villager_talk.{style}.{key}"] = {
                "category": "neutral", "min_distance": 2.0, "max_distance": 24.0,
                "sounds": [{"name": f"sounds/villager_talk/{style}/{key}", "volume": 1.0, "load_on_low_memory": True}]}
            durations.setdefault(style, {})[key] = round(len(y) / sp.sr, 2)
            print(style, key, round(len(y) / sp.sr, 2), "s")
    json.dump({"format_version": "1.20.20", "sound_definitions": defs},
              open(os.path.join(RP, "sounds", "sound_definitions.json"), "w"), indent=1)
    os.makedirs(os.path.join(BP, "scripts"), exist_ok=True)
    with open(os.path.join(BP, "scripts", "lines.js"), "w", encoding="utf-8") as fh:
        fh.write("// generated by minecraft/villager_talk/make_sounds.py - small talk lines (sound key, English, German)\n")
        fh.write("export const LINES = " + json.dumps([[f"line_{i:02d}", en, de] for i, (en, de) in enumerate(LINES)],
                                                    ensure_ascii=False, indent=1) + ";\n")
        fh.write("export const REACT = " + json.dumps(list(REACT)) + ";\n")
        fh.write("// seconds per sound and style\nexport const DURATIONS = " + json.dumps(durations) + ";\n")


if __name__ == "__main__":
    main()
