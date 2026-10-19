"""CTC-Dekodierung: Greedy und Prefix-Beam-Search über BPE-Token mit Wort-LM-Fusion.

Konventionen (ARCHITEKTUR.md §5b): Blank = ID 0; Wortanfang = Token-Text beginnt mit ``▁`` (U+2581);
``logp`` = ``[T, V]`` natürliche Log-Wahrscheinlichkeiten (log_softmax) pro Encoder-Frame (80 ms).

``CTCBeamSearch`` fasst Pfade mit gleichem Token-Präfix zusammen (CTC-Prefix-Beam-Search). Das Wort-LM wird
angewendet, sobald ein Wort abgeschlossen ist (nächstes Token mit Wortanfangsmarker bzw. Äusserungsende):

    Score(Präfix) = ln P_CTC(Präfix) + lm_weight * Σ ln p(wort | verlauf) + word_bonus * n_wörter [+ oov_penalty je OOV-Wort]

Wörter ausserhalb des LM-Vokabulars werden mit ``p(<unk>|verlauf)`` plus ``oov_penalty`` zugelassen. Am Ende kommt
``lm_weight * ln p(</s>|verlauf)`` hinzu. Reine Python-Referenzimplementierung (math, kein numpy in der inneren Schleife);
bei 80-ms-Frames und Top-k-Pruning ist sie auf einem Kern um ein Vielfaches schneller als Echtzeit (siehe docs/LM_DECODER.md).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Sequence

import numpy as np

WORD_MARK = "▁"
BLANK_ID = 0
_NEG = float("-inf")
_log1p, _exp = math.log1p, math.exp


@dataclass
class DecodeResult:
    text: str
    tokens: list[int]
    frames: list[int]  # Encoder-Frame des ersten Emissions-Frames je Token (gleiche Länge wie tokens)
    score: float = 0.0  # Gesamtscore (ln; akustisch + LM-Anteile)
    am_score: float = 0.0  # nur CTC-Anteil (ln P(Präfix))
    lm_score: float = 0.0  # gewichteter LM-Anteil inkl. Wortbonus/OOV-Strafe
    words: list[str] = field(default_factory=list)


def token_strings(tokenizer) -> list[str]:
    """Token-Texte je ID (unterstützt ``id_to_token`` als Liste oder Methode, ``n_vocab`` als Attribut oder Methode)."""
    n = tokenizer.n_vocab
    n = n() if callable(n) else n
    its = tokenizer.id_to_token
    if callable(its):
        return [its(i) for i in range(n)]
    return list(its)[:n]


def _text_of(tokenizer, tokens: list[int], pieces: list[str]) -> str:
    try:
        return tokenizer.decode(tokens)
    except Exception:  # Tokenizer ohne passendes decode: aus den Stücken zusammensetzen
        return "".join(pieces[t] for t in tokens).replace(WORD_MARK, " ").strip()


def greedy_decode(logp: np.ndarray, tokenizer) -> DecodeResult:
    """Argmax je Frame, Wiederholungen zusammenfassen, Blanks entfernen; ``frames`` = erster Frame jedes Tokens."""
    logp = np.asarray(logp)
    if logp.ndim != 2:
        raise ValueError("logp muss [T, V] sein")
    t_len = logp.shape[0]
    if t_len == 0:
        return DecodeResult("", [], [], 0.0)
    best = logp.argmax(axis=1)
    first = np.ones(t_len, bool)
    first[1:] = best[1:] != best[:-1]
    keep = first & (best != BLANK_ID)
    frames = np.flatnonzero(keep)
    tokens = best[frames].tolist()
    score = float(logp[np.arange(t_len), best].sum())
    pieces = token_strings(tokenizer)
    text = _text_of(tokenizer, tokens, pieces)
    return DecodeResult(text, tokens, frames.tolist(), score, score, 0.0, text.split())


def _lse(a: float, b: float) -> float:
    if a < b:
        a, b = b, a
    if b == _NEG:
        return a
    return a + _log1p(_exp(b - a))


class _Node:
    """Token-Präfix (Trie-Knoten) samt Wortzustand für die LM-Fusion."""

    __slots__ = ("parent", "tok", "cur", "hist", "lm", "nw", "comp", "children", "words", "paid")

    def __init__(self, parent, tok, cur, hist, lm, nw, words, paid=False):
        self.parent, self.tok, self.cur, self.hist, self.lm, self.nw, self.words = parent, tok, cur, hist, lm, nw, words
        self.paid = paid  # OOV-Strafe für das offene Wort schon verbucht (Wort hat das Lexikon verlassen)
        self.comp = None  # (delta, neue_hist) beim Abschluss des offenen Wortes, träge berechnet
        self.children: dict[int, _Node] = {}


class CTCBeamSearch:
    """CTC-Prefix-Beam-Search mit optionaler Wort-n-Gramm-Fusion (``lm.score(history, word) -> ln p``).

    beam_size: Anzahl behaltener Präfixe je Frame. token_prune: Tokens mit ln p <= Schwelle werden nicht expandiert.
    top_k: höchstens so viele Tokens je Frame expandieren (die wahrscheinlichsten). lm_weight/word_bonus/oov_penalty: siehe Modul.
    use_bos/use_eos: ``<s>`` als Kontext des ersten Wortes bzw. ``</s>`` am Ende bewerten.
    early_oov: verlässt das offene Wort den Präfixbaum des LM-Vokabulars, wird ``oov_penalty`` sofort (nicht erst beim Wortende)
    verbucht, ``oov_char_penalty`` je weiteres Zeichen. Das hält Verwechslungs-/Verschmelzungs-Hypothesen aus dem Beam.
    """

    def __init__(
        self,
        tokenizer,
        lm=None,
        beam_size: int = 24,
        lm_weight: float = 0.5,
        word_bonus: float = 1.0,
        token_prune: float = -10.0,
        top_k: int = 20,
        oov_penalty: float = -5.0,
        use_bos: bool = True,
        use_eos: bool = True,
        early_oov: bool = True,
        oov_char_penalty: float = 0.0,
    ):
        self.tokenizer = tokenizer
        self.lm = lm
        self.beam_size = int(beam_size)
        self.lm_weight = float(lm_weight)
        self.word_bonus = float(word_bonus)
        self.token_prune = float(token_prune)
        self.top_k = int(top_k)
        self.oov_penalty = float(oov_penalty)
        self.use_bos, self.use_eos = use_bos, use_eos
        self.early_oov = early_oov
        self.oov_char_penalty = float(oov_char_penalty)
        self.pieces = token_strings(tokenizer)
        # je Token: Teile zwischen Wortmarkern; Teil 0 setzt das aktuelle Wort fort, jeder weitere beginnt ein neues
        self._parts = [p.split(WORD_MARK) for p in self.pieces]
        order = getattr(lm, "order", 3) if lm is not None else 3
        self._ctx_len = max(int(order) - 1, 0)
        self._has_word = getattr(lm, "has_word", None) if lm is not None else None
        self._has_prefix = getattr(lm, "has_prefix", None) if (lm is not None and early_oov) else None

    # ---------------------------------------------------------------- LM-Anteile ----
    def _word_delta(self, hist: tuple, word: str, paid: bool = False) -> float:
        """lm_weight * ln p(wort | hist) + word_bonus (+ oov_penalty, falls nicht schon früh verbucht)."""
        lm = self.lm
        if lm is None:
            return self.word_bonus
        if self._has_word is not None and not self._has_word(word):
            return self.lm_weight * lm.score(hist, "<unk>") + (0.0 if paid else self.oov_penalty) + self.word_bonus
        return self.lm_weight * lm.score(hist, word) + self.word_bonus

    def _push(self, hist: tuple, word: str) -> tuple:
        if self._ctx_len == 0:
            return ()
        return (hist + (word,))[-self._ctx_len:]

    def _complete(self, node: _Node) -> tuple[float, tuple]:
        """Abschluss des offenen Wortes von ``node``: (Delta, neuer Verlauf); gecacht je Knoten."""
        c = node.comp
        if c is None:
            c = (self._word_delta(node.hist, node.cur, node.paid), self._push(node.hist, node.cur))
            node.comp = c
        return c

    def _eos_delta(self, hist: tuple) -> float:
        if self.lm is None or not self.use_eos:
            return 0.0
        return self.lm_weight * self.lm.score(hist, "</s>")

    def _child(self, node: _Node, tok: int) -> _Node:
        ch = node.children.get(tok)
        if ch is not None:
            return ch
        parts = self._parts[tok]
        hist, lm_acc, nw, words, paid = node.hist, node.lm, node.nw, node.words, node.paid
        cur = node.cur + parts[0]
        for i in range(1, len(parts)):  # jeder Wortmarker schliesst das offene Wort ab
            if cur:
                if i == 1 and not parts[0]:
                    delta, hist2 = self._complete(node)  # gecacht: gleiches Wort wie node.cur
                else:
                    delta, hist2 = self._word_delta(hist, cur, paid), self._push(hist, cur)
                lm_acc += delta
                words = words + (cur,)
                hist, nw = hist2, nw + 1
            cur = parts[i]
            paid = False
        if self._has_prefix is not None and cur:
            if not paid:
                if not self._has_prefix(cur):
                    lm_acc += self.oov_penalty  # Wort hat das Lexikon verlassen: Strafe sofort, damit die Beam-Auswahl sie sieht
                    paid = True
            elif len(parts) == 1:
                lm_acc += self.oov_char_penalty * len(parts[0])  # weitere Zeichen ausserhalb des Lexikons (gegen Wort-Verschmelzung)
        ch = _Node(node, tok, cur, hist, lm_acc, nw, words, paid)
        node.children[tok] = ch
        return ch

    # ----------------------------------------------------------------- Dekodieren ----
    def stream(self) -> "BeamStream":
        """Inkrementeller Dekoder (für Streaming): ``feed(logp_chunk)``, ``partial()``, ``finalize()``."""
        return BeamStream(self)

    def decode(self, logp: np.ndarray) -> DecodeResult:
        """Vollständige Äusserung ``logp[T, V]`` -> bestes Ergebnis (mit Wortabschluss und ``</s>``)."""
        logp = np.asarray(logp, dtype=np.float64)
        if logp.ndim != 2:
            raise ValueError("logp muss [T, V] sein")
        if logp.shape[1] != len(self.pieces):
            raise ValueError(f"logp hat {logp.shape[1]} Klassen, Tokenizer {len(self.pieces)}")
        s = BeamStream(self)
        s.feed(logp)
        return s.finalize()


class BeamStream:
    """Zustand einer laufenden Beam-Search; ``feed`` darf beliebig oft mit aufeinanderfolgenden Frames aufgerufen werden."""

    def __init__(self, dec: CTCBeamSearch):
        self.d = dec
        hist = ("<s>",) if (dec.use_bos and dec.lm is not None and dec._ctx_len > 0) else ()
        self.root = _Node(None, BLANK_ID, "", hist, 0.0, 0, ())
        # Präfix-Knoten -> [pb, pnb, Frame-Kette, bester Beitrag]
        self.beam: dict[_Node, list] = {self.root: [0.0, _NEG, None, 0.0]}
        self.t = 0

    def feed(self, logp: np.ndarray) -> None:
        d = self.d
        logp = np.asarray(logp, dtype=np.float64)
        prune, top_k, beam_size = d.token_prune, d.top_k, d.beam_size
        for row in logp:
            t = self.t
            self.t += 1
            lp0 = float(row[BLANK_ID])
            cand_idx = np.flatnonzero(row > prune)
            cand_idx = cand_idx[cand_idx != BLANK_ID]
            if len(cand_idx) > top_k:
                sel = np.argpartition(-row[cand_idx], top_k - 1)[:top_k]
                cand_idx = np.sort(cand_idx[sel])
            cvals = row[cand_idx].tolist()
            cands = list(zip(cand_idx.tolist(), cvals))
            cmap = dict(cands)
            new: dict[_Node, list] = {}
            for node, (pb, pnb, chain, _) in self.beam.items():
                ptot = _lse(pb, pnb)
                # (1) Blank: Präfix bleibt
                v = ptot + lp0
                e = new.get(node)
                if e is None:
                    new[node] = [v, _NEG, chain, v]
                else:
                    e[0] = _lse(e[0], v)
                    if v > e[3]:
                        e[3], e[2] = v, chain
                # (2) gleiches Token wie zuletzt ohne Blank dazwischen: gleiches Präfix
                last = node.tok
                if last != BLANK_ID and pnb > _NEG:
                    lpl = cmap.get(last)
                    if lpl is not None:
                        v = pnb + lpl
                        e = new[node]
                        e[1] = _lse(e[1], v)
                        if v > e[3]:
                            e[3], e[2] = v, chain
                # (3) Erweiterung um ein Token
                for c, lpc in cands:
                    if c == last:
                        if pb == _NEG:
                            continue
                        v = pb + lpc
                    else:
                        v = ptot + lpc
                    child = self._child_cached(node, c)
                    e = new.get(child)
                    if e is None:
                        new[child] = [_NEG, v, (t, chain), v]
                    else:
                        e[1] = _lse(e[1], v)
                        if v > e[3]:
                            e[3], e[2] = v, (t, chain)
            if len(new) > beam_size:
                ranked = sorted(new.items(), key=lambda kv: -(_lse(kv[1][0], kv[1][1]) + kv[0].lm))
                new = dict(ranked[:beam_size])
            self.beam = new

    def _child_cached(self, node: _Node, tok: int) -> _Node:
        ch = node.children.get(tok)
        if ch is None:
            ch = self.d._child(node, tok)
        return ch

    # ------------------------------------------------------------------ Ergebnisse ----
    def _result(self, node: _Node, e: list, final: bool) -> DecodeResult:
        d = self.d
        am = _lse(e[0], e[1])
        lm_part = node.lm
        words = node.words
        if final:
            if node.cur:
                delta, hist = d._complete(node)
                lm_part += delta
                words = words + (node.cur,)
            else:
                hist = node.hist
            lm_part += d._eos_delta(hist)
        else:
            words = words + ((node.cur,) if node.cur else ())
        toks: list[int] = []
        n = node
        while n.parent is not None:
            toks.append(n.tok)
            n = n.parent
        toks.reverse()
        frames: list[int] = []
        ch = e[2]
        while ch is not None:
            frames.append(ch[0])
            ch = ch[1]
        frames.reverse()
        text = _text_of(d.tokenizer, toks, d.pieces)
        return DecodeResult(text, toks, frames, am + lm_part, am, lm_part, list(words))

    def partial(self) -> DecodeResult:
        """Bestes Präfix bisher (ohne Abschluss des offenen Wortes, ohne ``</s>``)."""
        node, e = max(self.beam.items(), key=lambda kv: _lse(kv[1][0], kv[1][1]) + kv[0].lm)
        return self._result(node, e, final=False)

    def finalize(self) -> DecodeResult:
        """Bestes Ergebnis mit Wortabschluss und ``</s>``-Bewertung."""
        d = self.d

        def final_score(item):
            node, e = item
            s = _lse(e[0], e[1]) + node.lm
            if node.cur:
                delta, hist = d._complete(node)
                s += delta
            else:
                hist = node.hist
            return s + d._eos_delta(hist)

        node, e = max(self.beam.items(), key=final_score)
        return self._result(node, e, final=True)
