"""Schlanke Laufzeit: nur numpy + onnxruntime (+ espeak-ng für die Aussprache). Kein PyTorch nötig."""
import json
import os
import re
import wave

import numpy as np

from . import audio, text

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MODEL = os.path.join(os.path.dirname(HERE), "modell")


# Gemischte Stimmen: Punkt zwischen vorhandenen Stimmvektoren. "max" = männliche Erzählstimme für Videos.
MISCHUNGEN = {
    # Ziel laut Recherche: etwa 120 Hz mittlere Tonhöhe, 150-160 Wörter/min, 0,4 s Satzpause
    "max": {"name": "Max", "mix": {"Thorsten": 0.52, "Alex": 0.28, "Noah": 0.20}, "tempo": 0.75, "tempo_de": 0.95, "pause": 0.4},
}
# Marken im Text: [stimme=Noah] [tonhöhe=+2] [tempo=1.1] [emotion=traurig] [stärke=0.8] [pause=0.4] und [/] zum Zurücksetzen
_MARKE = re.compile(r"\[\s*(/|[a-zA-ZäöüÄÖÜß]+\s*=\s*[^\]]+?)\s*\]")
_SCHLUESSEL = {"stimme": "stimme", "voice": "stimme", "tonhöhe": "tonhoehe", "tonhoehe": "tonhoehe", "pitch": "tonhoehe",
               "tempo": "tempo", "emotion": "emotion", "stil": "emotion", "stärke": "staerke", "staerke": "staerke",
               "pause": "pause"}


def zerlege(txt, start):
    """Teilt Text an Marken in Stücke [(text, einstellungen)]. start = Grundeinstellungen."""
    cur, out, pos = dict(start), [], 0
    for m in _MARKE.finditer(txt):
        if txt[pos:m.start()].strip():
            out.append((txt[pos:m.start()], dict(cur)))
        pos = m.end()
        inh = m.group(1)
        if inh == "/":
            cur = dict(start)
            continue
        k, _, v = inh.partition("=")
        k = _SCHLUESSEL.get(k.strip().lower())
        if k is None:
            raise KeyError("Unbekannte Marke [%s]. Erlaubt: stimme, tonhöhe, tempo, emotion, stärke, pause, /" % inh)
        v = v.strip()
        cur[k] = v if k in ("stimme", "emotion") else float(v.replace(",", "."))
    if txt[pos:].strip():
        out.append((txt[pos:], dict(cur)))
    return out


def tonhoehe_aendern(wav, halbtoene):
    """Verschiebt die Tonhöhe durch Umtasten. Die Länge ändert sich um den Faktor 2^(-h/12);
    sprich() gleicht das über das Tempo aus. Die Klangfarbe verschiebt sich mit (sinnvoll bis etwa ±3)."""
    if not halbtoene or len(wav) < 2:
        return wav
    r = 2.0 ** (float(halbtoene) / 12.0)
    n = max(1, int(round(len(wav) / r)))
    try:
        from scipy.signal import resample_poly
        from fractions import Fraction
        f = Fraction(1.0 / r).limit_denominator(200)
        return resample_poly(wav, f.numerator, f.denominator).astype(np.float32)
    except ImportError:
        return np.interp(np.arange(n) * r, np.arange(len(wav)), wav).astype(np.float32)


class SprachKI:
    def __init__(self, model_dir=DEFAULT_MODEL, threads=0):
        import onnxruntime as ort
        if not os.path.isfile(os.path.join(model_dir, "encoder.onnx")):
            raise FileNotFoundError("Kein Modell in %s gefunden (encoder.onnx fehlt)" % model_dir)
        so = ort.SessionOptions()
        if threads:
            so.intra_op_num_threads = threads
        so.log_severity_level = 3
        ld = lambda n: ort.InferenceSession(os.path.join(model_dir, n), so, providers=["CPUExecutionProvider"])
        self.enc, self.dec, self.voc = ld("encoder.onnx"), ld("decoder.onnx"), ld("vocoder.onnx")
        self._spk_path, self._ld, self._spk = "speaker.onnx", ld, None
        self.cfg = json.load(open(os.path.join(model_dir, "config.json")))
        z = np.load(os.path.join(model_dir, "stimmen.npz"))
        self.voices = {str(n): v for n, v in zip(z["names"], z["vecs"])}
        self.emo, self.spk_w, self.spk_b = z["emo"], z["spk_w"], z["spk_b"]
        self.lang = z["lang"] if "lang" in z.files else np.zeros((1, self.emo.shape[1]), np.float32)
        self.sprachen = self.cfg.get("languages", ["de"])
        self.mean, self.std = self.cfg["cfg"]["mel_mean"], self.cfg["cfg"]["mel_std"]
        self.len_scale = float(self.cfg["cfg"].get("len_scale", 1.0))
        self.builtin = set(self.voices)
        self.user_dir = os.path.join(model_dir, "eigene_stimmen")
        if os.path.isdir(self.user_dir):
            for f in sorted(os.listdir(self.user_dir)):
                if f.endswith(".npy") and f[:-4] not in self.builtin:
                    self.voices[f[:-4]] = np.load(os.path.join(self.user_dir, f))

    # ------------------------------------------------------------ Stimmen
    def stimmen(self):
        ok = [v["name"] for v in MISCHUNGEN.values() if all(n in self.voices for n in v["mix"])]
        return list(self.voices) + [n for n in ok if n not in self.voices]

    def emotionen(self):
        return list(text.EMOTIONS)

    def klone(self, wav_path, name=None):
        """Berechnet aus einer Aufnahme (ideal 10-30 s, sauber, eine Person) einen Stimmvektor.

        Bitte nur Stimmen klonen, deren Sprecher damit einverstanden sind."""
        if name is not None:
            name = "".join(ch for ch in str(name) if ch.isalnum() or ch in " -_").strip()
            if not name:
                raise ValueError("Ungültiger Name für die Stimme (erlaubt: Buchstaben, Ziffern, Leerzeichen, - und _)")
            if name.lower() in {b.lower() for b in self.builtin} | set(MISCHUNGEN):
                raise ValueError("Der Name %r gehört zu einer eingebauten Stimme - bitte anderen Namen wählen" % name)
        if self._spk is None:
            self._spk = self._ld(self._spk_path)
        wav = audio.load_wav(wav_path)
        if len(wav) < audio.SR or np.abs(wav).max() < 1e-3:
            raise ValueError("Aufnahme zu kurz oder still (mindestens 1 Sekunde hörbare Sprache nötig)")
        wav = audio.trim_silence(wav)
        wav = wav / (np.abs(wav).max() + 1e-6) * 0.9
        seg = audio.SR * 4
        parts = [wav[s:s + seg] for s in range(0, max(1, len(wav) - seg // 2), seg)]
        parts = [p for p in parts if len(p) >= audio.SR]
        if not parts:
            raise ValueError("Aufnahme zu kurz (mindestens 1 Sekunde Sprache nötig)")
        rms = np.array([np.sqrt((p ** 2).mean()) for p in parts])
        parts = [p for p, r in zip(parts, rms) if r > 0.25 * rms.max()]  # fast stille Abschnitte auslassen
        vs = []
        for part in parts:
            mel = (audio.log_mel(part) - self.mean) / self.std
            vs.append(self._spk.run(None, {"mel": mel[None].astype(np.float32)})[0][0])
        v = np.mean(vs, 0)
        v = (v / np.linalg.norm(v)).astype(np.float32)
        if name:
            os.makedirs(self.user_dir, exist_ok=True)
            np.save(os.path.join(self.user_dir, name + ".npy"), v)
            self.voices[name] = v
        return v

    def _voice(self, stimme):
        """Name, Vektor, Voreinstellung (z. B. "Max") oder Mischung wie "Alex:0.6+Noah:0.4"."""
        if isinstance(stimme, np.ndarray):
            return stimme
        if stimme in self.voices:
            return self.voices[stimme]
        low = {k.lower(): k for k in self.voices}
        key = str(stimme).strip().lower()
        if key in low:
            return self.voices[low[key]]
        if key in MISCHUNGEN:
            return self._mix(MISCHUNGEN[key]["mix"])
        if "+" in key:
            mix = {}
            for teil in str(stimme).split("+"):
                n, _, w = teil.partition(":")
                mix[n.strip()] = float(w) if w.strip() else 1.0
            return self._mix(mix)
        raise KeyError("Unbekannte Stimme %r. Verfügbar: %s" % (stimme, ", ".join(self.stimmen())))

    def _mix(self, mix):
        tot = sum(mix.values())
        if tot <= 0:
            raise ValueError("Mischgewichte müssen zusammen größer als 0 sein")
        v = sum(self._voice(n) * (w / tot) for n, w in mix.items())
        return (v / max(1e-8, float(np.linalg.norm(v)))).astype(np.float32)

    # ------------------------------------------------------------ Synthese
    def _satz(self, satz, g, steps, temperatur, tempo, rng, lang="de"):
        ids = text.to_ids(text.phonemize(satz, lang))
        if not text.has_speech(ids):
            return np.zeros(0, np.float32)
        tok = np.array([ids], dtype=np.int64)
        mu, logw = self.enc.run(None, {"tokens": tok, "g": g})
        dur = np.clip(np.round(np.exp(logw[0]) * self.len_scale / tempo), 1, 80).astype(np.int64)
        dur[tok[0] == 0] = np.minimum(dur[tok[0] == 0], 40)
        mu_y = np.repeat(mu[0], dur, axis=0).T[None].astype(np.float32)
        x = (rng.standard_normal(mu_y.shape) * temperatur).astype(np.float32)
        for i in range(steps):
            t = np.array([i / steps], dtype=np.float32)
            x = x + self.dec.run(None, {"x": x, "mu": mu_y, "t": t, "g": g})[0] / steps
        mel = x * self.std + self.mean
        mag, c, s = self.voc.run(None, {"mel": mel.astype(np.float32)})
        return audio.istft(mag[0], c[0], s[0])

    def strom(self, txt, stimme="Thorsten", emotion="neutral", staerke=1.0, tempo=1.0, schritte=8,
              temperatur=0.5, seed=0, sprache="auto", erster=48, block=128, rand=32):
        """Echtzeit-Ausgabe: liefert die Wellenform stückweise (Generator), damit der erste Ton
        nach kurzer Zeit kommt. erster/block = Stückgröße in Rahmen (1 Rahmen = 10,7 ms)."""
        e = text.EMO_ALIASES.get(str(emotion).lower())
        if e is None:
            raise KeyError("Unbekannte Emotion %r" % (emotion,))
        emo_vec = self.emo[0] + float(staerke) * (self.emo[e] - self.emo[0])
        g0 = self._voice(stimme) @ self.spk_w.T + self.spk_b + emo_vec
        rng = np.random.default_rng(seed)
        H = audio.HOP
        txt = _MARKE.sub(" ", txt)  # Marken gelten nur in sprich()
        for satz in text.split_sentences(txt):
            lang = text.detect_lang(satz) if sprache == "auto" else sprache
            if lang not in self.sprachen:
                lang = self.sprachen[0]
            g = (g0 + self.lang[self.sprachen.index(lang)])[None].astype(np.float32)
            ids = text.to_ids(text.phonemize(satz, lang))
            if not text.has_speech(ids):
                continue
            tok = np.array([ids], dtype=np.int64)
            mu, logw = self.enc.run(None, {"tokens": tok, "g": g})
            dur = np.clip(np.round(np.exp(logw[0]) * self.len_scale / tempo), 1, 80).astype(np.int64)
            dur[tok[0] == 0] = np.minimum(dur[tok[0] == 0], 40)
            mu_y = np.repeat(mu[0], dur, axis=0).T[None].astype(np.float32)
            n = mu_y.shape[2]
            z = (rng.standard_normal(mu_y.shape) * temperatur).astype(np.float32)
            a, alt = 0, None
            while a < n:
                b = min(n, a + (erster if a == 0 else block))
                if n - b < rand:
                    b = n
                lo, hi = max(0, a - rand), min(n, b + rand)
                x, m = z[:, :, lo:hi].copy(), mu_y[:, :, lo:hi]
                for i in range(int(schritte)):
                    t = np.array([i / schritte], dtype=np.float32)
                    x = x + self.dec.run(None, {"x": x, "mu": m, "t": t, "g": g})[0] / schritte
                mag, c, s_ = self.voc.run(None, {"mel": (x * self.std + self.mean).astype(np.float32)})
                w = audio.istft(mag[0], c[0], s_[0])
                # 2 Rahmen Überlappung zum weichen Übergang
                ue = 2 * H
                st = (a - lo) * H
                en = min(len(w), (b - lo) * H + (ue if b < n else 0))
                seg = w[st:en].copy()
                if alt is not None:
                    k_ = min(ue, len(alt), len(seg))
                    f = np.linspace(0, 1, k_, dtype=np.float32)
                    seg[:k_] = alt[:k_] * (1 - f) + seg[:k_] * f
                if b < n:
                    alt = seg[-ue:]
                    seg = seg[:-ue]
                yield np.clip(seg, -1.0, 1.0)
                a = b
            yield np.zeros(int(0.25 * audio.SR), np.float32)

    def sprich(self, txt, stimme="Thorsten", emotion="neutral", staerke=1.0, tempo=1.0, schritte=16,
               temperatur=0.5, seed=0, pause=0.25, sprache="auto", tonhoehe=0.0):
        """Text -> float32-Wellenform (24 kHz). sprache: "de", "en" oder "auto" (je Satz erkannt).
        Im Text lassen sich Stimme, Tonhöhe (Halbtöne), Tempo, Emotion und Pause mitten im Satz umschalten:
        "Das ist [tonhöhe=+2]wirklich[/] wichtig. [stimme=Noah]Und jetzt spricht Noah." """
        if not tempo or tempo <= 0:
            raise ValueError("tempo muss größer als 0 sein")
        if sprache not in ("auto", "de", "en"):
            raise ValueError("sprache muss de, en oder auto sein")
        schritte = max(1, int(schritte))
        start = {"stimme": stimme, "emotion": emotion, "staerke": staerke, "tempo": tempo, "pause": pause,
                 "tonhoehe": tonhoehe}
        rng = np.random.default_rng(seed)
        parts, fade = [], int(0.008 * audio.SR)
        for stueck, e_ in zerlege(txt, start):
            e = text.EMO_ALIASES.get(str(e_["emotion"]).lower())
            if e is None:
                raise KeyError("Unbekannte Emotion %r. Verfügbar: %s" % (e_["emotion"], ", ".join(text.EMOTIONS)))
            if e_["tempo"] <= 0:
                raise ValueError("tempo muss größer als 0 sein")
            ht = float(np.clip(e_["tonhoehe"], -12, 12))
            r = 2.0 ** (ht / 12.0)
            emo_vec = self.emo[0] + float(e_["staerke"]) * (self.emo[e] - self.emo[0])
            g0 = self._voice(e_["stimme"]) @ self.spk_w.T + self.spk_b + emo_vec
            vor = MISCHUNGEN.get(str(e_["stimme"]).strip().lower(), {}) if isinstance(e_["stimme"], str) else {}
            pause_s = max(float(e_["pause"]), vor.get("pause", 0.0))
            saetze = text.split_sentences(stueck)
            endet = stueck.rstrip().endswith((".", "!", "?", "…", ":", ";"))
            for i, satz in enumerate(saetze):
                lang = text.detect_lang(satz) if sprache == "auto" else sprache
                if lang not in self.sprachen:
                    lang = self.sprachen[0]
                g = (g0 + self.lang[self.sprachen.index(lang)])[None].astype(np.float32)
                tempo_s = e_["tempo"] * vor.get("tempo_" + lang, vor.get("tempo", 1.0))
                # höhere Tonhöhe = schnelleres Abspielen, also vorher entsprechend langsamer erzeugen
                w = tonhoehe_aendern(self._satz(satz, g, schritte, temperatur, tempo_s / r, rng, lang), ht)
                if not len(w):
                    continue
                satzende = i < len(saetze) - 1 or endet
                if parts and parts[-1][1] == 0 and len(parts[-1][0]) > fade and len(w) > fade:
                    # Wechsel mitten im Satz: kurz überblenden statt Pause
                    f = np.linspace(0, 1, fade, dtype=np.float32)
                    alt = parts[-1][0]
                    w = w.copy()
                    w[:fade] = alt[-fade:] * (1 - f) + w[:fade] * f
                    parts[-1] = (alt[:-fade], 0)
                parts.append((w, pause_s if satzende else 0))
        if not parts:
            return np.zeros(0, np.float32)
        out = []
        for i, (w, p) in enumerate(parts):
            out.append(w)
            if p and i < len(parts) - 1:
                out.append(np.zeros(int(p * audio.SR), np.float32))
        return np.clip(np.concatenate(out), -1.0, 1.0)


def speichere_wav(path, wav, sr=audio.SR):
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(sr)
        f.writeframes((np.clip(wav, -1, 1) * 32767).astype("<i2").tobytes())
