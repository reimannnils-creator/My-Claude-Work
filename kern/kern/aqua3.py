"""Aqua 2.0 mit größerem Wörterbuch (65.536 Token): Wörterbuch nachbauen und Daten umstellen.

Das Wörterbuch ist eine nach Häufigkeit auf unseren Daten gewählte, unter Vorstufen abgeschlossene Auswahl
der Byte-BPE-Merges des Spenders. Dadurch trennt es Text genau wie der Spender, soweit alle Stücke in der
Auswahl sind, und die Spenderzeilen für Ein- und Ausgabe passen unverändert. ``zuordnung`` nennt je Token die
Spenderzeile (-1: Sondertoken ohne eigene Zeile).

:class:`Umsetzer` zerlegt vorhandene Daten (mit dem alten Wörterbuch) neu: Textströme und Chat-Zeilen mit
Lernmaske. Die Maske folgt der Byte-Grenze wie in ``render_chat``: ein Token, das in den Inhalt reicht, zählt
zum Inhalt.
"""
from __future__ import annotations

import json
import unicodedata
from typing import Dict, List, Sequence, Tuple

from .donor import DonorTokenizer
from .tokenizer import PATTERN, SPECIAL_TOKENS, Tokenizer

Beispiel = Tuple[List[int], List[int]]


def baue_tokenizer(donor_json: str, zuordnung: Sequence[int]) -> Tuple[Tokenizer, DonorTokenizer]:
    """Baut das Wörterbuch aus der tokenizer.json des Spenders und der Zuordnung nach."""
    sp = DonorTokenizer(donor_json)
    with open(donor_json, encoding="utf-8") as f:
        tj = json.load(f)
    merges_sp = [tuple(m.split(" ")) if isinstance(m, str) else tuple(m) for m in tj["model"]["merges"]]
    vocab = sp.vocab
    eltern: Dict[str, Tuple[str, str]] = {}
    for a, b in merges_sp:  # Reihenfolge = Rang; der früheste Merge gewinnt
        s = a + b
        if s in vocab and a in vocab and b in vocab and s not in eltern:
            eltern[s] = (a, b)
    id_zu_s = {i: s for s, i in vocab.items()}
    neu_id = {sp.to_unicode(bytes([x])): x for x in range(256)}
    merges = []
    for k in range(len(zuordnung) - 256 - len(SPECIAL_TOKENS)):
        s = id_zu_s[int(zuordnung[256 + k])]
        a, b = eltern[s]
        merges.append((neu_id[a], neu_id[b]))  # KeyError: Auswahl nicht unter Vorstufen abgeschlossen
        neu_id[s] = 256 + k
    return Tokenizer(merges, list(SPECIAL_TOKENS), PATTERN), sp


class Umsetzer:
    """Zerlegt Token des Wörterbuchs ``alt`` neu mit ``neu``. Sondertoken werden über den Namen abgebildet."""

    def __init__(self, alt: Tokenizer, neu: Tokenizer):
        self.alt, self.neu = alt, neu
        self.spez = {i: n for n, i in alt.special_to_id.items()}
        fehlend = sorted(set(alt.special_to_id) - set(neu.special_to_id))
        if fehlend:
            raise ValueError(f"Dem neuen Wörterbuch fehlen Sondertoken: {fehlend}")
        self.s_neu = {i: neu.special_to_id[n] for i, n in self.spez.items()}
        self.im_start = alt.special_to_id["<|im_start|>"]
        self.im_end = alt.special_to_id["<|im_end|>"]

    def text(self, ids: Sequence[int]) -> List[int]:
        s = self.alt.decode_bytes(list(ids)).decode("utf-8", errors="ignore")
        return self.neu.encode(unicodedata.normalize("NFC", s))

    def strom(self, ids: Sequence[int]) -> List[int]:
        """Token-Strom mit Sondertoken (z. B. Dokumentgrenzen) neu zerlegen."""
        out: List[int] = []
        teil: List[int] = []
        for i in ids:
            i = int(i)
            if i in self.spez:
                if teil:
                    out += self.text(teil)
                    teil = []
                out.append(self.s_neu[i])
            else:
                teil.append(i)
        if teil:
            out += self.text(teil)
        return out

    def gespraeche(self, ids: Sequence[int], mask: Sequence[int]) -> List[Beispiel]:
        """Eine Chat-Zeile (ohne Auffüllung) in neu zerlegte Gespräche mit Lernmaske. Ein neues Gespräch beginnt
        bei "system" oder bei "user" nach "assistant". Das ist eine Näherung: In den gepackten Zeilen steht
        zwischen Beispielen keine Marke, ein Folgezug ohne Systemanweisung wird deshalb ebenfalls getrennt und
        verliert seinen Zusammenhang, wenn die Teile danach neu gepackt werden. Für das Training darum besser
        die Chat-Daten mit dem neuen Wörterbuch neu bauen (kaggle/jobs/sft_job.py)."""
        ids, mask = [int(x) for x in ids], [int(x) for x in mask]
        n = len(ids)
        teile = []  # (Token, Maske, Rolle oder None)
        i = 0
        while i < n:
            if ids[i] == self.im_start:
                j = i + 1
                while j < n and ids[j] not in self.spez:
                    j += 1
                seg, sm = ids[i + 1:j], mask[i + 1:j]
                neu_seg = self.text(seg)
                rolle = self.alt.decode_bytes(seg).split(b"\n", 1)[0].decode("utf-8", errors="ignore")
                if any(sm):
                    schnitt = 0  # Bytes vor dem ersten Lernziel
                    for t, z in zip(seg, sm):
                        if z:
                            break
                        schnitt += len(self.alt.token_bytes(t))
                    neu_m, ende = [], 0
                    for t in neu_seg:
                        ende += len(self.neu.token_bytes(t))
                        neu_m.append(1 if ende > schnitt else 0)
                else:
                    neu_m = [0] * len(neu_seg)
                m_ids = [self.s_neu[ids[i]]] + neu_seg
                m_mask = [mask[i]] + neu_m
                if j < n and ids[j] == self.im_end:
                    m_ids.append(self.s_neu[ids[j]])
                    m_mask.append(mask[j])
                    j += 1
                teile.append((m_ids, m_mask, rolle))
                i = j
            else:  # zwischen Nachrichten (Zeilenumbruch) oder Dokumentgrenze
                j = i + 1
                while j < n and ids[j] != self.im_start:
                    j += 1
                zw = self.strom(ids[i:j])
                zm = [mask[i]] * len(zw) if len(set(mask[i:j])) <= 1 else [0] * len(zw)
                teile.append((zw, zm, None))
                i = j
        out: List[Beispiel] = []
        g_ids: List[int] = []
        g_mask: List[int] = []
        letzte = None
        for m_ids, m_mask, rolle in teile:
            if rolle is not None and g_ids and (rolle == "system" or (rolle == "user" and letzte == "assistant")):
                out.append((g_ids, g_mask))
                g_ids, g_mask = [], []
            g_ids += m_ids
            g_mask += m_mask
            if rolle is not None:
                letzte = rolle
        if g_ids:
            out.append((g_ids, g_mask))
        return out


def pruefe_masken(tok: Tokenizer, ids: Sequence[int], mask: Sequence[int]) -> Tuple[int, int]:
    """(Antworten, davon mit falscher Maske): In jeder Antwort zählen genau die Token nach "assistant\\n"
    samt <|im_end|>."""
    im_start, im_end = tok.special_to_id["<|im_start|>"], tok.special_to_id["<|im_end|>"]
    praefix = b"assistant\n"
    antworten = falsch = 0
    i = 0
    while i < len(ids):
        if ids[i] != im_start:
            i += 1
            continue
        j = i + 1
        while j < len(ids) and ids[j] != im_end and ids[j] != im_start:
            j += 1
        seg = [int(t) for t in ids[i + 1:j]]
        if b"".join(tok.token_bytes(t) for t in seg).startswith(praefix):
            antworten += 1
            ende, soll = 0, []
            for t in seg:
                ende += len(tok.token_bytes(t))
                soll.append(1 if ende > len(praefix) else 0)
            if list(mask[i + 1:j]) != soll or (j < len(ids) and ids[j] == im_end and not mask[j]):
                falsch += 1
        i = j
    return antworten, falsch
