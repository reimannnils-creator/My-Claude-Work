"""Schlanke Laufzeit: nur numpy + onnxruntime (+ espeak-ng für die Aussprache). Kein PyTorch nötig."""
import json
import os
import wave

import numpy as np

from . import audio, text

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MODEL = os.path.join(os.path.dirname(HERE), "modell")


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
        return list(self.voices)

    def emotionen(self):
        return list(text.EMOTIONS)

    def klone(self, wav_path, name=None):
        """Berechnet aus einer Aufnahme (ideal 10-30 s, sauber, eine Person) einen Stimmvektor.

        Bitte nur Stimmen klonen, deren Sprecher damit einverstanden sind."""
        if name is not None:
            name = "".join(ch for ch in str(name) if ch.isalnum() or ch in " -_").strip()
            if not name:
                raise ValueError("Ungültiger Name für die Stimme (erlaubt: Buchstaben, Ziffern, Leerzeichen, - und _)")
            if name.lower() in {b.lower() for b in self.builtin}:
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
        if isinstance(stimme, np.ndarray):
            return stimme
        if stimme in self.voices:
            return self.voices[stimme]
        low = {k.lower(): k for k in self.voices}
        if str(stimme).lower() in low:
            return self.voices[low[str(stimme).lower()]]
        raise KeyError("Unbekannte Stimme %r. Verfügbar: %s" % (stimme, ", ".join(self.voices)))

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
               temperatur=0.5, seed=0, pause=0.25, sprache="auto"):
        """Text -> float32-Wellenform (24 kHz). sprache: "de", "en" oder "auto" (je Satz erkannt)."""
        if not tempo or tempo <= 0:
            raise ValueError("tempo muss größer als 0 sein")
        schritte = max(1, int(schritte))
        e = text.EMO_ALIASES.get(str(emotion).lower())
        if e is None:
            raise KeyError("Unbekannte Emotion %r. Verfügbar: %s" % (emotion, ", ".join(text.EMOTIONS)))
        emo_vec = self.emo[0] + float(staerke) * (self.emo[e] - self.emo[0])
        g0 = self._voice(stimme) @ self.spk_w.T + self.spk_b + emo_vec
        if sprache not in ("auto", "de", "en"):
            raise ValueError("sprache muss de, en oder auto sein")
        rng = np.random.default_rng(seed)
        parts = []
        for satz in text.split_sentences(txt):
            lang = text.detect_lang(satz) if sprache == "auto" else sprache
            if lang not in self.sprachen:
                lang = self.sprachen[0]
            g = (g0 + self.lang[self.sprachen.index(lang)])[None].astype(np.float32)
            w = self._satz(satz, g, int(schritte), temperatur, tempo, rng, lang)
            if len(w):
                parts += [w, np.zeros(int(pause * audio.SR), np.float32)]
        if not parts:
            return np.zeros(0, np.float32)
        wav = np.concatenate(parts[:-1])
        return np.clip(wav, -1.0, 1.0)


def speichere_wav(path, wav, sr=audio.SR):
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(sr)
        f.writeframes((np.clip(wav, -1, 1) * 32767).astype("<i2").tobytes())
