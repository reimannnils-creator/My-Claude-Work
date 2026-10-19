"""Groß-/Kleinschreibung und Interpunktion für die STT-Ausgabe (eigenes Modell, von Grund auf trainiert).

Die STT liefert kleingeschriebene Wörter ohne Satzzeichen. Ein kleiner Wort-Sequenz-Tagger sagt je Wort voraus

* die Schreibung: ``0`` klein, ``1`` Initial groß, ``2`` ALLES GROSS (Akronyme wie „nato“), und
* das Satzzeichen danach: ``0`` keins, ``1`` Komma, ``2`` Punkt, ``3`` Fragezeichen, ``4`` Ausrufezeichen.

Modell (``PunctTagger``): Wort-ID-Embedding (häufigste 30 000 Wörter) + gehashte Zeichen-n-Gramme je Wort (Suffixe,
Präfixe, Ganzwort, Innen-3-Gramme: tragen die Substantiv-Erkennung auch für unbekannte Komposita) -> Projektion ->
Depthwise-Faltung + 3 Transformer-Encoder-Schichten (d=192) -> zwei lineare Köpfe. Kein Fremdgewicht.

Zusätzlich enthält die Datei die **Etikettierung** von Originaltext (``label_paragraph``): Absatz -> Sätze -> Wörter mit
Ziel-Schreibung/-Satzzeichen, wobei die Wörter mit ``stimme.text.stt_norm`` so normalisiert werden, wie die STT sie
ausgibt (Zahlen als Wörter, Abkürzungen ausgeschrieben).

Nutzung::

    p = Punctuator.load()                    # models/stt/punct.pt
    p.restore("das ist ein haus")            # -> "Das ist ein Haus."
"""
from __future__ import annotations

import re
import zlib
from functools import lru_cache
from pathlib import Path

import numpy as np

CASE_LOWER, CASE_TITLE, CASE_UPPER = 0, 1, 2
PUNCT_MARKS = ("", ",", ".", "?", "!")
P_NONE, P_COMMA, P_PERIOD, P_QUESTION, P_EXCL = range(5)
IGNORE = -100

N_BUCKETS = 50_000  # gehashte n-Gramm-Embeddings (Index 0 = Padding)
N_FEATS = 20  # n-Gramme je Wort
WINDOW = 64  # Wörter je Vorwärtslauf (längere Texte: überlappende Fenster)
STRIDE = 40

DEFAULT_CFG = {"n_words": 30_001, "n_buckets": N_BUCKETS, "n_feats": N_FEATS, "d_emb": 128, "d_model": 192,
               "layers": 3, "heads": 6, "ff": 576, "max_len": 96, "dropout": 0.1}


# ============================================================================================ Merkmale
@lru_cache(maxsize=400_000)
def word_features(word: str, n_buckets: int = N_BUCKETS) -> tuple[int, ...]:
    """Gehashte Zeichen-n-Gramme eines (kleingeschriebenen) Wortes -> Tupel aus <= N_FEATS Indizes in 1..n_buckets.

    Reihenfolge: Ganzwort, Suffixe (2..8 Zeichen inkl. Endmarke), Präfixe (3..5), dann gleichmäßig verteilte Innen-3-Gramme.
    Deterministisch (crc32), unabhängig von Prozess und Python-Hashseed."""
    s = "<" + word[:40] + ">"
    seen: list[str] = [s]
    for n in range(2, 9):
        if n < len(s):
            seen.append(s[-n:])
    for n in range(3, 6):
        if n < len(s):
            seen.append(s[:n])
    inner = [s[i : i + 3] for i in range(1, max(1, len(s) - 3))]
    room = N_FEATS - len(seen)
    if inner and room > 0:
        if len(inner) > room:
            inner = [inner[int(i * len(inner) / room)] for i in range(room)]
        seen.extend(inner)
    out: list[int] = []
    for g in seen:
        h = zlib.crc32(g.encode("utf-8")) % n_buckets + 1
        if h not in out:
            out.append(h)
    return tuple(out[:N_FEATS])


def feature_matrix(words: list[str], n_buckets: int = N_BUCKETS) -> np.ndarray:
    """``[len(words), N_FEATS]`` int32 (0 = Padding)."""
    m = np.zeros((len(words), N_FEATS), np.int32)
    for i, w in enumerate(words):
        f = word_features(w, n_buckets)
        m[i, : len(f)] = f
    return m


# ================================================================================================ Modell
def _torch():
    import torch

    return torch


def build_model(cfg: dict | None = None):
    """Baut den Tagger (``torch.nn.Module``). ``cfg``: siehe ``DEFAULT_CFG``."""
    import torch
    from torch import nn

    c = dict(DEFAULT_CFG)
    c.update(cfg or {})

    class PunctTagger(nn.Module):
        def __init__(self):
            super().__init__()
            self.cfg = c
            d, de = c["d_model"], c["d_emb"]
            self.wemb = nn.Embedding(c["n_words"], de)
            self.gemb = nn.Embedding(c["n_buckets"] + 1, de, padding_idx=0)
            self.proj = nn.Linear(de, d)
            self.pos = nn.Embedding(c["max_len"], d)
            self.conv = nn.Conv1d(d, d, 5, padding=2, groups=d)
            self.norm_in = nn.LayerNorm(d)
            layer = nn.TransformerEncoderLayer(d, c["heads"], c["ff"], c["dropout"], activation="gelu",
                                               batch_first=True, norm_first=True)
            self.enc = nn.TransformerEncoder(layer, c["layers"], norm=nn.LayerNorm(d), enable_nested_tensor=False)
            self.case_head = nn.Linear(d, 3)
            self.punct_head = nn.Linear(d, 5)
            nn.init.normal_(self.wemb.weight, std=0.1)
            nn.init.normal_(self.gemb.weight, std=0.1)
            with torch.no_grad():
                self.gemb.weight[0].zero_()

        def forward(self, word_ids, feats, mask=None):
            """word_ids ``[B,T]`` (0 = unbekannt), feats ``[B,T,K]``, mask ``[B,T]`` bool (True = echtes Wort)."""
            g = self.gemb(feats)  # [B,T,K,de]
            cnt = (feats > 0).sum(-1, keepdim=True).clamp_min(1).to(g.dtype)
            x = self.wemb(word_ids) + g.sum(2) / cnt.sqrt()
            x = self.proj(x)
            T = x.shape[1]
            x = x + self.pos(torch.arange(T, device=x.device))[None]
            x = x + self.conv(x.transpose(1, 2)).transpose(1, 2)
            x = self.norm_in(x)
            pad = None if mask is None else ~mask
            h = self.enc(x, src_key_padding_mask=pad)
            return self.case_head(h), self.punct_head(h)

    return PunctTagger()


# ============================================================================== Inferenz (Punctuator)
def default_path() -> Path:
    from stimme.config import MODELS

    return MODELS / "stt" / "punct.pt"


class Punctuator:
    """Geladenes Modell: ``restore(text)`` setzt Groß-/Kleinschreibung und Satzzeichen.

    Eingabe: Wörter wie von der STT (klein, ohne Satzzeichen). Das Ergebnis hat genau dieselbe Wortzahl
    (Wörter werden nur umgeschrieben/mit Satzzeichen versehen), so dass Zeitstempel gültig bleiben.
    Thread-sicher (reine Vorwärtsrechnung, Merkmals-Cache ist ein ``lru_cache``)."""

    def __init__(self, model, vocab: list[str], cfg: dict | None = None, punct_bias: list[float] | None = None):
        import torch

        self._torch = torch
        self.model = model.eval()
        self.cfg = dict(DEFAULT_CFG)
        self.cfg.update(cfg or {})
        self.vocab = list(vocab)
        self.word_id = {w: i + 1 for i, w in enumerate(self.vocab)}  # 0 = unbekannt
        self.n_buckets = int(self.cfg["n_buckets"])
        self.punct_bias = torch.tensor(punct_bias if punct_bias is not None else [0.0] * 5, dtype=torch.float32)

    # ------------------------------------------------------------------------------------- Laden
    @classmethod
    def load(cls, path: str | Path | None = None) -> "Punctuator":
        """Lädt ``punct.pt`` (Standard ``models/stt/punct.pt``). Fehlt die Datei: ``FileNotFoundError``."""
        import torch

        p = Path(path) if path is not None else default_path()
        if not p.is_file():
            raise FileNotFoundError(
                f"Kein Interpunktionsmodell: '{p}'. Training: `python scripts/train_punct.py` (docs/STT_PUNKT.md)."
            )
        ck = torch.load(p, map_location="cpu", weights_only=True)
        model = build_model(ck["config"])
        model.load_state_dict({k: v.float() for k, v in ck["state_dict"].items()})
        return cls(model, ck["vocab"], ck["config"], ck.get("meta", {}).get("punct_bias"))

    @staticmethod
    def available(path: str | Path | None = None) -> bool:
        return (Path(path) if path is not None else default_path()).is_file()

    # ---------------------------------------------------------------------------------- Vorhersage
    def _encode(self, words: list[str]):
        torch = self._torch
        ids = torch.tensor([self.word_id.get(w, 0) for w in words], dtype=torch.long)
        feats = torch.from_numpy(feature_matrix(words, self.n_buckets)).long()
        return ids, feats

    def predict_proba(self, words: list[str]) -> tuple[np.ndarray, np.ndarray]:
        """Wahrscheinlichkeiten ``(case[n,3], punct[n,5])``; lange Texte in überlappenden Fenstern (Mittel, Mitte zählt mehr)."""
        torch = self._torch
        n = len(words)
        if n == 0:
            return np.zeros((0, 3), np.float32), np.zeros((0, 5), np.float32)
        ids, feats = self._encode(words)
        starts = [0] if n <= WINDOW else sorted({*range(0, n - WINDOW, STRIDE), n - WINDOW})
        L = min(n, WINDOW)
        bi = torch.stack([ids[s : s + L] for s in starts])
        bf = torch.stack([feats[s : s + L] for s in starts])
        with torch.inference_mode():
            lc, lp = self.model(bi, bf, None)
            pc = torch.softmax(lc.float(), -1).numpy()
            pp = torch.softmax(lp.float() + self.punct_bias, -1).numpy()
        if len(starts) == 1:
            return pc[0], pp[0]
        wgt = 1.0 + np.minimum(np.arange(L), L - 1 - np.arange(L)).astype(np.float32)
        acc_c, acc_p, acc_w = np.zeros((n, 3), np.float32), np.zeros((n, 5), np.float32), np.zeros(n, np.float32)
        for k, s in enumerate(starts):
            acc_c[s : s + L] += pc[k] * wgt[:, None]
            acc_p[s : s + L] += pp[k] * wgt[:, None]
            acc_w[s : s + L] += wgt
        return acc_c / acc_w[:, None], acc_p / acc_w[:, None]

    def tag(self, words: list[str]) -> tuple[list[int], list[int]]:
        """Entscheidungen ``(case[n], punct[n])`` mit den Regeln: Wortanfang nach Satzende groß, am Ende immer ein Satzzeichen
        (Punkt/Fragezeichen/Ausrufezeichen)."""
        pc, pp = self.predict_proba(words)
        case = pc.argmax(1).tolist() if len(words) else []
        punct = pp.argmax(1).tolist() if len(words) else []
        if punct:
            punct[-1] = 2 + int(pp[-1, 2:].argmax())
        for i in range(len(words)):
            if (i == 0 or punct[i - 1] >= P_PERIOD) and case[i] == CASE_LOWER:
                case[i] = CASE_TITLE
        return case, punct

    def restore_words(self, words: list[str]) -> list[str]:
        """Wörter mit Schreibung und anhängendem Satzzeichen (gleiche Anzahl wie ``words``)."""
        case, punct = self.tag(words)
        return [apply_case(w, c) + PUNCT_MARKS[p] for w, c, p in zip(words, case, punct)]

    def restore(self, text: str) -> str:
        """Text (klein, ohne Satzzeichen) -> Text mit Groß-/Kleinschreibung und Interpunktion."""
        words = text.split()
        return " ".join(self.restore_words(words))


def apply_case(word: str, case: int) -> str:
    if case == CASE_UPPER:
        return word.upper()
    if case == CASE_TITLE and word:
        return word[0].upper() + word[1:]
    return word


# ============================================================================== Etikettierung (Training)
_QUOTES = re.compile("[„“”\"‚‘»«›‹]")
_APOS_EDGE = re.compile(r"(?<!\w)['’]|['’](?!\w)")
_PARENS = re.compile(r"\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}")
_SPACED_DASH = re.compile(r"\s[-‐‑‒]\s")
_GAP = re.compile(r"(?<=\S)[  ]{2,}(?=\S)")
_TOKEN = re.compile(r"\d+(?:[.,]\d+)+|\w+(?:[-'’/]\w+)*|[.,;:!?…]|[–—]|[^\s\w]")
_PLAIN = re.compile(r"[A-Za-zÄÖÜäöüß]+")
_ALPHA_PARTS = re.compile(r"[^\W\d_]+(?:-[^\W\d_]+)+")
_ALPHABET = frozenset("abcdefghijklmnopqrstuvwxyzäöüß")
_MONTHS = frozenset("Januar Februar März April Mai Juni Juli August September Oktober November Dezember Jänner".split())
_ORD_NOUNS = frozenset(
    "Jahrhundert Jahrhunderts Jahrtausend Platz Mal Spieltag Liga Bundesliga Auflage Weltkrieg Runde Etappe Klasse "
    "Symphonie Sinfonie Armee Division Legislaturperiode Wahlperiode Kapitel Jahrestag Geburtstag Todestag Stock "
    "Bezirk Wahlkreis Staffel Saison Gebot Dynastie Generation Ausgabe Band Teil".split()
)
_STRENGTH = {P_COMMA: 1, P_PERIOD: 2, P_QUESTION: 3, P_EXCL: 3}
_END = {".": P_PERIOD, "…": P_PERIOD, "!": P_EXCL, "?": P_QUESTION}
_MID = {",": P_COMMA, ";": P_COMMA, ":": P_COMMA, "–": P_COMMA, "—": P_COMMA}


@lru_cache(maxsize=500_000)
def _nt(text: str) -> str:
    from stimme.text.stt_norm import normalize_transcript

    return normalize_transcript(text)


@lru_cache(maxsize=500_000)
def convert_token(tok: str) -> tuple[tuple[str, int], ...] | None:
    """Wort-Token des Originaltextes -> ``((stt_wort, case), ...)`` wie die STT es ausgäbe; ``None`` = nicht abbildbar."""
    if _PLAIN.fullmatch(tok):
        if len(tok) > 1 and tok.isupper():
            out = _nt(tok).split()
            if len(out) == 1 and out[0] == tok.lower():
                return ((out[0], CASE_UPPER),)
            return tuple((w, CASE_LOWER) for w in out) or None
        return ((tok.lower(), CASE_TITLE if tok[0].isupper() else CASE_LOWER),)
    if _ALPHA_PARTS.fullmatch(tok):
        res: list[tuple[str, int]] = []
        for part in tok.split("-"):
            r = convert_token(part)
            if r is None:
                return None
            res.extend(r)
        return tuple(res)
    out = _nt(tok).split()
    if not out:
        return None
    return tuple((w[:40], CASE_LOWER) for w in out)


def _is_ordinal(next_tok: str | None) -> bool:
    return next_tok is not None and (next_tok[:1].islower() or next_tok in _MONTHS or next_tok in _ORD_NOUNS)


def label_paragraph(text: str, keep_case: bool = True) -> list[list[tuple[str, int, int]]]:
    """Absatz (Originalschreibung) -> Sätze; je Satz Liste ``(stt_wort, case, punct)``.

    ``keep_case=False``: Schreibung wird maskiert (``IGNORE``), z. B. für kleingeschriebene Quellen (Thorsten).
    Verworfen werden Sätze mit Lücken (entfernte Vorlagen), nicht abbildbaren Zeichen, Initialen („J. R.“) und Absatz-Reste
    ohne Schlusszeichen (Überschriften, Listen)."""
    text = text.replace(" ", " ").replace("­", "")
    text = _GAP.sub(" \x01 ", text)
    for _ in range(3):
        text = _PARENS.sub("", text)
    text = _SPACED_DASH.sub(" – ", _QUOTES.sub("", text))
    text = _APOS_EDGE.sub("", text)
    toks = [(m.group(), m.start(), m.end()) for m in _TOKEN.finditer(text)]
    sents: list[list[tuple[str, int, int]]] = []
    cur: list[list] = []  # [wort, case, punct]
    valid = True
    last_w: tuple[str, int, int] | None = None  # (Token, Start, Ende) des letzten Wort-Tokens (für Abkürzungen)
    last_n = 0  # Anzahl Wörter, die das letzte Token erzeugt hat

    def next_word(i: int) -> str | None:
        for t, _, _ in toks[i + 1 :]:
            return t
        return None

    for i, (t, s, e) in enumerate(toks):
        if t == "\x01":
            valid = False
            continue
        if t in _END or t in _MID:
            if not cur:
                continue
            if t == "." and last_w is not None and last_w[2] == s:
                lt = last_w[0]
                if lt.isdigit() or re.fullmatch(r"\d+(?:[.,]\d+)+", lt):
                    if _is_ordinal(next_word(i)):
                        continue
                elif len(lt) == 1 and lt.isalpha():
                    valid = False  # Initiale / Einzelbuchstabe
                    continue
                elif _PLAIN.fullmatch(lt) and _nt(lt + ".") != _nt(lt):
                    exp = _nt(lt + ".").split()
                    del cur[len(cur) - last_n :]
                    cur.extend([w, CASE_LOWER, P_NONE] for w in exp)
                    last_n = len(exp)
                    continue
            code = _END.get(t, _MID.get(t))
            if cur[-1][2] == P_NONE or _STRENGTH[code] > _STRENGTH.get(cur[-1][2], 0):
                cur[-1][2] = code
            if t in _END:
                if valid and len(cur) >= 2:
                    sents.append([(w, c if keep_case else IGNORE, p) for w, c, p in cur])
                cur, valid, last_w, last_n = [], True, None, 0
            continue
        conv = convert_token(t)
        if conv is None:
            valid = False
            continue
        cur.extend([w, c, P_NONE] for w, c in conv)
        last_w, last_n = (t, s, e), len(conv)
    return sents


def flatten_sentences(sents: list[list[tuple[str, int, int]]]) -> tuple[list[str], list[int], list[int]]:
    words, case, punct = [], [], []
    for s in sents:
        for w, c, p in s:
            words.append(w)
            case.append(c)
            punct.append(p)
    return words, case, punct


# ================================================================================================ Metriken
def prf(tp: int, fp: int, fn: int) -> tuple[float, float, float]:
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    f = 2 * p * r / (p + r) if p + r else 0.0
    return p, r, f


def punct_scores(gold: list[int], pred: list[int]) -> dict:
    """Je Klasse (Komma/Punkt/Frage/Ausruf) Präzision/Recall/F1 sowie Mikro-F1 über alle Satzzeichen."""
    g, p = np.asarray(gold), np.asarray(pred)
    res: dict = {}
    for k, name in ((P_COMMA, "komma"), (P_PERIOD, "punkt"), (P_QUESTION, "frage"), (P_EXCL, "ausruf")):
        tp, fp, fn = int(((g == k) & (p == k)).sum()), int(((g != k) & (p == k)).sum()), int(((g == k) & (p != k)).sum())
        res[name] = dict(zip(("p", "r", "f1"), prf(tp, fp, fn)), n=int((g == k).sum()))
    tp = int(((g > 0) & (g == p)).sum())
    fp = int(((p > 0) & (g != p)).sum())
    fn = int(((g > 0) & (g != p)).sum())
    res["alle"] = dict(zip(("p", "r", "f1"), prf(tp, fp, fn)), n=int((g > 0).sum()))
    return res


__all__ = [
    "Punctuator", "build_model", "label_paragraph", "flatten_sentences", "word_features", "feature_matrix", "apply_case",
    "punct_scores", "convert_token", "DEFAULT_CFG", "PUNCT_MARKS", "IGNORE",
]
