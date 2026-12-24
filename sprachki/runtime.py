"""Schlanke Laufzeit: nur numpy + onnxruntime (+ espeak-ng für die Aussprache). Kein PyTorch nötig."""
import json
import os
import re
import wave

import numpy as np

from . import audio, text

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MODEL = os.path.join(os.path.dirname(HERE), "modell")


TEXTUR = 0.15    # feine Körnung in den Höhen
# Eigene Einstellungen einzelner Stimmen (nach Gehör gewählt)
KORREKTUR = {"leo": {"mix": {"Leo": 0.75, "Ben": 0.25}, "textur": 0.0, "brillanz": 0.0, "temperatur": 0.5}}  # weniger kratzig
BRILLANZ = "auto"  # Höhenanhebung: "auto" gleicht die Neigung an Studioaufnahmen an, oder Zahl (log-Mel-Einheiten)

# Gemischte Stimmen: Punkt zwischen vorhandenen Stimmvektoren. "max" = männliche Erzählstimme für Videos.
MISCHUNGEN = {
    # Recherche: etwa 120 Hz, 150-160 Wörter/min, 0,4 s Satzpause; auf Wunsch etwas höher (~124 Hz) und schneller
    "max": {"name": "Max", "mix": {"Adam": 0.85, "Michael": 0.15}, "tempo": 1.05, "tempo_de": 1.1,
            "pause": 0.4, "temperatur": 0.6, "lebendig": 0.0, "ausdruck": 1.0, "stil": {}},
    # Weibliche Erzählstimme: eine klar führende Stimme statt eines Durchschnitts
    "mia": {"name": "Mia", "mix": {"Heart": 0.85, "Emma": 0.15}, "tempo": 1.05, "tempo_de": 1.1,
            "pause": 0.4, "temperatur": 0.6, "lebendig": 0.0, "ausdruck": 1.0, "stil": {}},
}
# Marken im Text: [stimme=Noah] [tonhöhe=+2] [tempo=1.1] [emotion=traurig] [stärke=0.8] [pause=0.4] und [/] zum Zurücksetzen.
# Nur diese Schlüssel gelten als Marke; andere eckige Klammern bleiben normaler Text.
_SCHLUESSEL = {"stimme": "stimme", "voice": "stimme", "tonhöhe": "tonhoehe", "tonhoehe": "tonhoehe", "pitch": "tonhoehe",
               "tempo": "tempo", "emotion": "emotion", "stil": "emotion", "stärke": "staerke", "staerke": "staerke",
               "pause": "pause"}
_MARKE = re.compile(r"\[\s*(/|(?:%s)\s*=\s*[^\]]+?)\s*\]" % "|".join(_SCHLUESSEL), re.IGNORECASE)
_SATZENDE = (".", "!", "?", "…")
_ZU = "\"')]»“’ "


def _zahl(v, was):
    try:
        w = float(str(v).strip().replace(",", "."))
    except ValueError:
        raise ValueError("%s: Zahl erwartet, bekommen %r" % (was, v))
    if not np.isfinite(w):
        raise ValueError("%s: Zahl erwartet, bekommen %r" % (was, v))
    return w


def zerlege(txt, start):
    """Teilt Text an Marken in Stücke [(text, einstellungen)]. start = Grundeinstellungen.
    [pause=X] gilt für die folgenden Satzenden; steht die Marke direkt hinter einem Satzende, auch für dieses."""
    cur, out, pos = dict(start), [], 0

    def dazu(t):
        if not t.strip():
            if out and t:
                out[-1][0] += t  # Leerraum merken, damit Wörter nicht zusammenkleben
            return
        m = re.match(r"\s*[.!?…:;,]+[\"')\]»“’]*", t)
        if m and out:  # Satzzeichen direkt nach einer Marke gehört zum Stück davor
            out[-1][0] += m.group(0)
            t = t[m.end():]
            if not t.strip():
                out[-1][0] += t
                return
        out.append([t, dict(cur)])

    for m in _MARKE.finditer(txt):
        dazu(txt[pos:m.start()])
        pos = m.end()
        inh = m.group(1)
        if inh == "/":
            cur = dict(start)
            continue
        k, _, v = inh.partition("=")
        k = _SCHLUESSEL[k.strip().lower()]
        cur[k] = v.strip() if k in ("stimme", "emotion") else _zahl(v, "Marke [%s]" % inh)
        if k == "pause" and out and out[-1][0].rstrip(_ZU).endswith(_SATZENDE):
            out[-1][1]["pause"] = cur[k]
    dazu(txt[pos:])
    return [(t, e) for t, e in out]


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
        # Führung: nur bei dafür trainierten Modellen an (cfg_drop > 0); sonst 1.0 = aus
        self.fuehrung = 1.5 if float(self.cfg["cfg"].get("cfg_drop", 0.0)) > 0 else 1.0
        self.distilliert = int(self.cfg["cfg"].get("distilliert", 0))
        if self.distilliert:  # destillierter Decoder: feste Schrittzahl, Euler, Führung ist eingebaut
            self.fuehrung = 1.0
        self.sampler, self.zeitplan = ("euler" if self.distilliert else "mittelpunkt"), "gleich"  # Mittelpunkt: bei gleicher Rechenzeit etwa doppelt so genau wie Euler
        self.builtin = set(self.voices)
        self.user_dir = os.path.join(model_dir, "eigene_stimmen")
        if os.path.isdir(self.user_dir):
            for f in sorted(os.listdir(self.user_dir)):
                if f.endswith(".npy") and f[:-4] not in self.builtin and f[:-4].lower() not in MISCHUNGEN:
                    self.voices[f[:-4]] = np.load(os.path.join(self.user_dir, f))

    # ------------------------------------------------------------ Stimmen
    def stimmen(self):
        ok = [v["name"] for v in MISCHUNGEN.values() if any(n in self.voices for n in v["mix"])]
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
        k = KORREKTUR.get(str(stimme).strip().lower())
        if k and all(n in self.voices for n in k["mix"]):
            v = sum(self.voices[n] * w for n, w in k["mix"].items())
            return (v / max(1e-8, float(np.linalg.norm(v)))).astype(np.float32)
        if stimme in self.voices:
            return self.voices[stimme]
        low = {k.lower(): k for k in self.voices}
        key = str(stimme).strip().lower()
        if key in low:
            return self.voices[low[key]]
        if key in MISCHUNGEN:  # fehlende Bestandteile (älteres Modell) werden übersprungen
            mix = {n: w for n, w in MISCHUNGEN[key]["mix"].items() if n in self.voices}
            if not mix:
                raise KeyError("Voreinstellung %r: keine ihrer Stimmen im Modell" % stimme)
            return self._mix(mix)
        if "+" in key:
            mix = {}
            for teil in str(stimme).split("+"):
                n, _, w = teil.partition(":")
                w = _zahl(w, "Mischgewicht in %r" % (stimme,)) if w.strip() else 1.0
                if w < 0:
                    raise ValueError("Mischgewicht in %r darf nicht negativ sein" % (stimme,))
                mix[n.strip()] = mix.get(n.strip(), 0.0) + w
            return self._mix(mix)
        raise KeyError("Unbekannte Stimme %r. Verfügbar: %s" % (stimme, ", ".join(self.stimmen())))

    def _vorgabe(self, stimme):
        """Tempo/Pause einer Voreinstellung wie "Max" (leer, wenn eine echte Stimme so heißt)."""
        if not isinstance(stimme, str):
            return {}
        key = stimme.strip().lower()
        return {} if key in {k.lower() for k in self.voices} else MISCHUNGEN.get(key, {})

    def _mix(self, mix):
        tot = sum(mix.values())
        if tot <= 0:
            raise ValueError("Mischgewichte müssen zusammen größer als 0 sein")
        v = sum(self._voice(n) * (w / tot) for n, w in mix.items())
        return (v / max(1e-8, float(np.linalg.norm(v)))).astype(np.float32)

    # ------------------------------------------------------------ Synthese
    def _v(self, x, mu, t, g):
        """Ein Decoderschritt; mit Führung > 1 wird die Richtung vom ungeführten Ergebnis weg verstärkt
        (schärferes Klangbild, doppelte Rechenzeit). Nur sinnvoll, wenn das Modell dafür trainiert wurde."""
        v = self.dec.run(None, {"x": x, "mu": mu, "t": t, "g": g})[0]
        w = self.fuehrung
        if w and abs(w - 1.0) > 1e-6:
            vu = self.dec.run(None, {"x": x, "mu": np.zeros_like(mu), "t": t, "g": np.zeros_like(g)})[0]
            v = vu + w * (v - vu)
        return v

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
            x = x + self._v(x, mu_y, t, g) / steps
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
        txt = _MARKE.sub(" ", txt)  # Marken gelten nur in sprich(), hier werden sie überlesen
        vor = self._vorgabe(stimme)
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
            tempo_s = tempo * vor.get("tempo_" + lang, vor.get("tempo", 1.0))
            dur = np.clip(np.round(np.exp(logw[0]) * self.len_scale / tempo_s), 1, 80).astype(np.int64)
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
                    x = x + self._v(x, m, t, g) / schritte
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
            yield np.zeros(int(vor.get("pause", 0.25) * audio.SR), np.float32)

    def _g(self, stimme, emotion, staerke, lang):
        e = text.EMO_ALIASES.get(str(emotion).lower())
        if e is None:
            raise KeyError("Unbekannte Emotion %r. Verfügbar: %s" % (emotion, ", ".join(text.EMOTIONS)))
        emo_vec = self.emo[0] + float(staerke) * (self.emo[e] - self.emo[0])
        g0 = self._voice(stimme) @ self.spk_w.T + self.spk_b + emo_vec
        return (g0 + self.lang[self.sprachen.index(lang)])[None].astype(np.float32)

    def _block(self, frag, lang, steps, temperatur, rng, textur=0.0, brillanz=0.0):
        """Ein Sprechblock in einem Durchgang. frag = [(text, tempo, halbtoene, (stimme, emotion, staerke))].
        Tempo, Tonhöhe, Emotion und Stimme wirken nur auf die Laute ihres Textstücks; die Satzmelodie bleibt
        zusammenhängend, Übergänge sind weich (Emotionen werden im Decoder Rahmen für Rahmen überblendet)."""
        leer = text.SYM2ID[" "]
        ids, tp, ht, cd, conds, cidx, zuletzt = [], [], [], [], [], {}, ""
        for t, tempo, h, c in frag:
            neu_ = text.to_ids(text.phonemize(t, lang), add_blank=False)
            if not neu_:
                continue
            key = (c[0] if isinstance(c[0], str) else id(c[0]), str(c[1]).lower(), round(float(c[2]), 4))
            if key not in cidx:
                cidx[key] = len(conds)
                conds.append(c)
            if ids and ids[-1] != leer and neu_[0] != leer and (t[:1].isspace() or zuletzt[-1:].isspace()):
                neu_ = [leer] + neu_
            ids += neu_
            tp += [tempo] * len(neu_)
            ht += [h] * len(neu_)
            cd += [cidx[key]] * len(neu_)
            zuletzt = t
        if not text.has_speech(ids):
            return np.zeros(0, np.float32)
        n = len(ids)
        tok = np.zeros((1, 2 * n + 1), np.int64)
        tok[0, 1::2] = ids
        rep = lambda v: np.repeat(np.array(v + v[-1:]), 2)[:2 * n + 1]
        tpa, hta, cdt = rep(tp).astype(np.float64), rep(ht).astype(np.float64), rep(cd)
        r = 2.0 ** (hta / 12.0)
        gs = [self._g(c[0], c[1], c[2], lang) for c in conds]
        enc = [self.enc.run(None, {"tokens": tok, "g": g}) for g in gs]
        idx = np.arange(2 * n + 1)
        mu = np.stack([enc[k][0][0][i] for i, k in zip(idx, cdt)])
        logw = np.array([enc[k][1][0][i] for i, k in zip(idx, cdt)])
        # höhere Tonhöhe = schnelleres Abspielen, also diese Laute entsprechend länger erzeugen
        dur = np.clip(np.round(np.exp(logw) * self.len_scale * r / tpa), 1, 80).astype(np.int64)
        dur[tok[0] == 0] = np.minimum(dur[tok[0] == 0], 40)
        mu_y = np.repeat(mu, dur, axis=0).T[None].astype(np.float32)
        W = None
        if len(conds) > 1:  # Gewicht je Bedingung und Rahmen, weich überblendet (ca. 90 ms)
            fc = np.repeat(cdt, dur)
            win = np.exp(-0.5 * (np.arange(-12, 13) / 4.0) ** 2)
            W = np.stack([np.convolve(np.pad((fc == k).astype(np.float64), 12), win, "valid") for k in range(len(conds))])
            W = (W / np.maximum(W.sum(0, keepdims=True), 1e-9)).astype(np.float32)
        x = (rng.standard_normal(mu_y.shape) * temperatur).astype(np.float32)

        def vf(x_, t_):
            tt = np.array([t_], dtype=np.float32)
            if W is None:
                return self._v(x_, mu_y, tt, gs[0])
            v = 0.0
            for k in range(len(conds)):
                if W[k].max() > 1e-3:
                    v = v + self._v(x_, mu_y, tt, gs[k]) * W[k][None, None, :]
            return v

        x = integriere(vf, x, steps, self.sampler, self.zeitplan)
        if brillanz:  # Höhen anheben: das Modell klingt sonst dumpf (zu steiler Abfall zu den hohen Frequenzen)
            if brillanz == "auto":  # Ziel: Neigung wie bei echten Studioaufnahmen (gemessen ca. 0,4 bis 0,55)
                m = x[0] * self.std + self.mean
                lau = m[:, m.mean(0) > np.percentile(m.mean(0), 30)]
                neig = float(lau[:20].mean() - lau[80:].mean()) if lau.shape[1] > 4 else 0.0
                brillanz = float(np.clip((neig - 0.55) / 0.87, 0.0, 0.7))
            ramp = np.clip((np.arange(x.shape[1]) - 30) / 70.0, 0, 1)[None, :, None]
            x = x + (float(brillanz) * ramp / self.std).astype(np.float32)
        if textur > 0:  # feine Körnung in den Höhen (Hinweis: wirkt wie ein sanftes Rauschen oberhalb ca. 2 kHz)
            ramp = np.clip((np.arange(x.shape[1]) - 30) / 70.0, 0, 1)[None, :, None]
            x = x + (rng.standard_normal(x.shape) * float(textur) * ramp / self.std).astype(np.float32)
        mag, c, s_ = self.voc.run(None, {"mel": (x * self.std + self.mean).astype(np.float32)})
        wav = audio.istft(mag[0], c[0], s_[0])
        if not np.any(hta):
            return wav
        # Abschnitte gleicher Tonhöhe einzeln umtasten und weich aneinanderfügen
        ende = np.cumsum(dur) * audio.HOP
        fade, out, a, i0 = int(0.006 * audio.SR), [], 0, 0
        for i in range(1, len(hta) + 1):
            if i == len(hta) or hta[i] != hta[i0]:
                b = len(wav) if i == len(hta) else int(ende[i - 1])
                seg = tonhoehe_aendern(wav[a:min(len(wav), b + fade)], hta[i0])
                if out and len(out[-1]) > fade and len(seg) > fade:
                    f = np.linspace(0, 1, fade, dtype=np.float32)
                    seg = seg.copy()
                    seg[:fade] = out[-1][-fade:] * (1 - f) + seg[:fade] * f
                    out[-1] = out[-1][:-fade]
                out.append(seg)
                a, i0 = b, i
        return np.concatenate(out)

    def sprich(self, txt, stimme="Thorsten", emotion="neutral", staerke=1.0, tempo=1.0, schritte=16,
               temperatur=None, seed=0, pause=None, sprache="auto", tonhoehe=0.0, textur=None, lebendig=None, ausdruck=None, brillanz=None):
        """Text -> float32-Wellenform (24 kHz). sprache: "de", "en" oder "auto" (je Satz erkannt).
        pause = Stille nach Sätzen in Sekunden (Vorgabe 0,25; bei Voreinstellungen wie "Max" deren Wert).
        Im Text lassen sich Tonhöhe (Halbtöne), Tempo, Stimme, Emotion und Pause mitten im Satz umschalten:
        "Das ist [tonhöhe=+2]wirklich[/] wichtig. [stimme=Noah]Und jetzt spricht Noah."
        Auch Emotion und Stimme lassen sich im selben Satz wechseln, z. B.
        "I was so happy [emotion=traurig]but then it all fell apart[/]." Alles wird in einem Durchgang erzeugt,
        die Übergänge sind weich. textur = feine Körnung gegen einen glatten, metallischen Klang (0 bis ca. 0,4)."""
        if sprache not in ("auto", "de", "en"):
            raise ValueError("sprache muss de, en oder auto sein")
        schritte = self.distilliert or max(1, int(schritte))
        v0 = self._vorgabe(stimme)
        k = KORREKTUR.get(stimme.strip().lower(), {}) if isinstance(stimme, str) else {}
        textur = k.get("textur", TEXTUR) if textur is None else float(textur)
        temperatur = k.get("temperatur") if temperatur is None else temperatur
        brillanz = k.get("brillanz") if brillanz is None and "brillanz" in k else brillanz
        brillanz = BRILLANZ if brillanz is None else (brillanz if brillanz == "auto" else float(brillanz))
        lebendig = v0.get("lebendig", 0.0) if lebendig is None else float(lebendig)
        ausdruck = v0.get("ausdruck", 1.0) if ausdruck is None else float(ausdruck)
        if lebendig > 0 and not _MARKE.search(txt):
            txt = betone(txt, lebendig, seed)
        staerke = _zahl(staerke, "staerke") * ausdruck  # Emotionen kräftiger (oder schwächer) machen
        start = {"stimme": stimme, "emotion": emotion, "staerke": staerke,
                 "tempo": _zahl(tempo, "tempo"), "pause": None if pause is None else _zahl(pause, "pause"),
                 "tonhoehe": _zahl(tonhoehe, "tonhoehe")}
        rng = np.random.default_rng(seed)
        teile = re.compile(r"(?<=[.!?…:;])\s+")
        # 1) Blöcke bilden: gleiche Stimme/Emotion, zusammen höchstens ~140 Zeichen, Trennung nur an Satzgrenzen
        bloecke = []  # [schluessel, [(text, einstellungen)], zeichen, satzende]
        for stueck, e_ in zerlege(txt, start):
            if not e_["tempo"] > 0:
                raise ValueError("tempo muss größer als 0 sein")
            if e_["pause"] is not None and e_["pause"] < 0:
                raise ValueError("pause darf nicht negativ sein")
            saetze = [x for x in teile.split(stueck) if x.strip()]
            basis = e_
            stil = self._vorgabe(basis["stimme"]).get("stil") if str(basis["emotion"]).lower() == "neutral" else None
            for j, satz in enumerate(saetze):
                e_ = basis
                if stil:  # lebendige Voreinstellung: Stimmung nach Satzart (immer von der Basis aus)
                    em, stk = stil.get(satz.rstrip(_ZU)[-1:], stil[""])
                    e_ = dict(basis, emotion=em, staerke=stk * basis["staerke"])
                # eigene Pause (Marke, Parameter oder Voreinstellung) gilt nach jedem Satz, sonst bis ~140 Zeichen bündeln
                fest = e_["pause"] is not None or "pause" in self._vorgabe(e_["stimme"])
                if not bloecke or (bloecke[-1][3] and (fest or bloecke[-1][2] + len(satz) > 140)):
                    bloecke.append([None, [], 0, False])
                bloecke[-1][1].append(((" " if j else "") + satz, e_))
                bloecke[-1][2] += len(satz) + 1
                bloecke[-1][3] = j < len(saetze) - 1 or satz.rstrip(_ZU).endswith(_SATZENDE)
        # 2) Blöcke sprechen
        parts = []  # (wav, pause danach, satzende)
        for _, frag, _, satzende in bloecke:
            vor = self._vorgabe(frag[0][1]["stimme"])
            ganz = "".join(t for t, _ in frag)
            lang = text.detect_lang(ganz) if sprache == "auto" else sprache
            if lang not in self.sprachen:
                lang = self.sprachen[0]
            fr = []
            for t, e_ in frag:
                v_ = self._vorgabe(e_["stimme"])
                fr.append((t, e_["tempo"] * v_.get("tempo_" + lang, v_.get("tempo", 1.0)),
                           float(np.clip(e_["tonhoehe"], -12, 12)), (e_["stimme"], e_["emotion"], e_["staerke"])))
            w = self._block(fr, lang, schritte, vor.get("temperatur", 0.5) if temperatur is None else float(temperatur),
                            rng, textur, brillanz)
            if not len(w):
                continue
            p = frag[-1][1]["pause"]
            vl = self._vorgabe(frag[-1][1]["stimme"])
            parts.append((w, float(vl.get("pause", 0.25) if p is None else p), satzende))
        if not parts:
            return np.zeros(0, np.float32)
        out, fade = [], int(0.02 * audio.SR)
        for i, (w, p, satzende) in enumerate(parts):
            if out and not parts[i - 1][2]:
                # Stimm-/Emotionswechsel mitten im Satz: Randstille kürzen und überblenden
                alt, w = _stille_ab(out[-1], hinten=True), _stille_ab(w, hinten=False).copy()
                if len(alt) > fade and len(w) > fade:
                    f = np.linspace(0, 1, fade, dtype=np.float32)
                    w[:fade] = alt[-fade:] * (1 - f) + w[:fade] * f
                    alt = alt[:-fade]
                out[-1] = alt
            out.append(w)
            if satzende and i < len(parts) - 1 and p > 0:
                out.append(np.zeros(int(p * audio.SR), np.float32))
        wav = np.concatenate(out)
        pk = float(np.abs(wav).max())
        if pk > 0.97:  # Führung/Körnung können Spitzen erzeugen: leiser statt abgeschnitten
            wav = wav * (0.97 / pk)
        return wav.astype(np.float32)


_STOP = set("""a an the and or but so if of to in on at by for with from as is are was were be been am it its this that these those
i you he she we they me him her us them my your his our their not no do does did have has had will would can could should
there here then than too very just also into over about up out what when where who how why which while because""".split())


def betone(txt, lebendig, seed=0):
    """Fügt automatisch kleine Betonungen ein (Tonhöhe und Tempo auf einzelnen Inhaltswörtern, Satzmelodie am Ende).
    lebendig 0 = aus, 1 = deutlich. Nur für Text ohne eigene Marken."""
    rng = np.random.default_rng(seed + 17)
    wort = re.compile(r"[A-Za-zÄÖÜäöüß']+")
    out, pos, zuletzt_bet = [], 0, -9
    saetze = re.split(r"(?<=[.!?…])\s+", txt.strip())
    for sa in saetze:
        ms = list(wort.finditer(sa))
        endzeichen = sa.rstrip()[-1:]
        inhalt = [m for m in ms if m.group(0).lower() not in _STOP and len(m.group(0)) >= 4]
        wahl = {}
        for i, m in enumerate(inhalt):
            if i - zuletzt_bet < 2 and i != 0:
                continue
            if rng.random() < 0.25 + 0.5 * lebendig:
                wahl[m.start()] = (float(rng.choice([1.0, 1.5, 2.0])) * lebendig, 1.0 - 0.1 * lebendig)
                zuletzt_bet = i
        if ms:  # letztes Wort: Frage steigt, Aussage fällt
            m = ms[-1]
            wahl[m.start()] = ((1.5 if endzeichen == "?" else -1.0) * lebendig, 1.0 - 0.08 * lebendig)
        res, p = "", 0
        for m in ms:
            if m.start() in wahl:
                h, tp = wahl[m.start()]
                res += sa[p:m.start()] + "[tonhöhe=%+.2f][tempo=%.2f]%s[/]" % (h, tp, m.group(0))
                p = m.end()
        out.append(res + sa[p:])
    return " ".join(out)


def zeitpunkte(n, zeitplan="gleich"):
    """n+1 Zeitpunkte von 0 bis 1. "sway": mehr Schritte am Anfang, wo sich die Grobstruktur bildet."""
    u = np.linspace(0.0, 1.0, n + 1)
    if zeitplan == "sway":
        u = u + (-1.0) * (np.cos(np.pi / 2 * u) - 1 + u)
    return [float(v) for v in u]


def integriere(vf, x, steps, sampler="euler", zeitplan="gleich"):
    """Löst den Fluss von t=0 (Rauschen) bis t=1 (Mel). Mit steps Auswertungen des Netzes:
    euler = steps Schritte; mittelpunkt/heun = steps/2 Schritte mit je 2 Auswertungen."""
    if sampler == "euler":
        ts = zeitpunkte(steps, zeitplan)
        for i in range(steps):
            x = (x + vf(x, ts[i]) * (ts[i + 1] - ts[i])).astype(np.float32)
        return x
    n = max(1, steps // 2)
    ts = zeitpunkte(n, zeitplan)
    for i in range(n):
        h = ts[i + 1] - ts[i]
        k1 = vf(x, ts[i])
        if sampler == "mittelpunkt":
            x = (x + vf((x + 0.5 * h * k1).astype(np.float32), ts[i] + 0.5 * h) * h).astype(np.float32)
        else:  # heun
            k2 = vf((x + h * k1).astype(np.float32), ts[i + 1])
            x = (x + 0.5 * h * (k1 + k2)).astype(np.float32)
    return x


def _stille_ab(wav, hinten, rest=0.03):
    """Kürzt Stille am Ende (hinten=True) oder Anfang auf einen kleinen Rest."""
    fl = 256
    if len(wav) < 4 * fl:
        return wav
    n = len(wav) // fl
    rms = np.sqrt((wav[:n * fl].reshape(n, fl) ** 2).mean(1) + 1e-12)
    laut = np.where(rms > max(1e-4, 0.03 * rms.max()))[0]
    if not len(laut):
        return wav
    k = int(rest * audio.SR)
    return wav[:min(len(wav), (laut[-1] + 1) * fl + k)] if hinten else wav[max(0, laut[0] * fl - k):]


def speichere_wav(path, wav, sr=audio.SR):
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(sr)
        f.writeframes((np.clip(wav, -1, 1) * 32767).astype("<i2").tobytes())
