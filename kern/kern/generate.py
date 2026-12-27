"""Text-Generierung mit KV-Cache (PyTorch): Temperatur, Top-k, Top-p, Min-p,
Wiederholungsstrafe, Schleifenschutz, Stopp-Token, Streaming per Callback."""
from __future__ import annotations

from contextlib import nullcontext
from typing import Callable, Iterator, List, Optional, Set

import torch

from .model_torch import KernModel

# Schleifenschutz (siehe LoopGuard): längste geprüfte Periode, Mindestzahl der Wiederholungen und
# Mindestlänge der ganzen Wiederholung in Token. Bewusst großzügig: Mit 4 Wiederholungen ab 96 Token brachen
# zulässige Antworten ab (gleiche HTML-Karten, leere Tabellenzeilen, Null-Matrizen). Lieber läuft eine echte
# Schleife etwas länger (höchstens bis zur Antwortlänge), als dass fertiger Code abgeschnitten wird.
LOOP_MAX_PERIOD = 64
LOOP_MIN_REPS = 12
LOOP_MIN_TOKENS = 256


def _forward(model: KernModel, tokens, caches, pos):
    # Klassenmethode direkt aufrufen: beim DDP-Training ist model.forward überschrieben.
    return KernModel.forward(model, tokens, caches, pos, last_only=True)


class LoopGuard:
    """Erkennt Endlosschleifen: Die erzeugten Token enden in einer exakt wiederholten Folge mit Periode
    1 bis ``max_period``, mindestens ``min_reps`` Wiederholungen und mindestens ``min_tokens`` Token
    Gesamtlänge (bei Periode 1 also mindestens ``min_tokens`` gleiche Token hintereinander).

    Exakt heißt: Schon ein abweichendes Token (z. B. eine andere Zahl in der nächsten SVG-Zeile) setzt
    die Zählung zurück. Ähnliche Zeilen, Tabellen und Einrückungen lösen deshalb nichts aus."""

    def __init__(self, max_period: int = LOOP_MAX_PERIOD, min_reps: int = LOOP_MIN_REPS,
                 min_tokens: int = LOOP_MIN_TOKENS):
        self.max_period = max_period
        self.need = [0] + [max(min_reps * p, min_tokens) for p in range(1, max_period + 1)]
        self.run = [0] * (max_period + 1)  # run[p]: so viele Token am Ende gleichen dem p Stellen davor
        self.tail: List[int] = []

    def push(self, token: int) -> int:
        """Nimmt das nächste erzeugte Token auf. Liefert die Periode, wenn jetzt eine Schleife vorliegt, sonst 0."""
        found = 0
        for p in range(1, len(self.tail) + 1):
            if self.tail[-p] == token:
                self.run[p] += 1
                if not found and self.run[p] + p >= self.need[p]:
                    found = p
            else:
                self.run[p] = 0
        self.tail.append(token)
        if len(self.tail) > self.max_period:
            del self.tail[0]
        return found


def sample_next(logits: torch.Tensor, history: List[int], temperature: float = 0.7, top_k: int = 0,
                top_p: float = 0.9, min_p: float = 0.0, repetition_penalty: float = 1.0,
                generator: Optional[torch.Generator] = None) -> int:
    """Wählt das nächste Token. Die Wiederholungsstrafe trifft die letzten 256 Token aus ``history``."""
    logits = logits.float().clone()
    if repetition_penalty != 1.0 and history:
        idx = torch.tensor(sorted(set(history[-256:])), device=logits.device)
        vals = logits[idx]
        logits[idx] = torch.where(vals > 0, vals / repetition_penalty, vals * repetition_penalty)
    if temperature <= 0:
        return int(torch.argmax(logits))
    logits = logits / temperature
    probs = torch.softmax(logits, dim=-1)
    if min_p > 0:
        probs = torch.where(probs < min_p * probs.max(), torch.zeros_like(probs), probs)
    if top_k > 0:
        kth = torch.topk(probs, min(top_k, probs.numel())).values[-1]
        probs = torch.where(probs < kth, torch.zeros_like(probs), probs)
    if 0 < top_p < 1:
        sp, si = torch.sort(probs, descending=True)
        cum = torch.cumsum(sp, dim=-1)
        cut = cum - sp > top_p
        sp[cut] = 0
        probs = torch.zeros_like(probs).scatter(0, si, sp)
    probs = probs / probs.sum()
    return int(torch.multinomial(probs, 1, generator=generator))


@torch.no_grad()
def generate_stream(model: KernModel, prompt_ids: List[int], max_new_tokens: int = 1024, temperature: float = 0.7,
                    top_k: int = 0, top_p: float = 0.9, min_p: float = 0.0, repetition_penalty: float = 1.0,
                    stop_ids: Optional[Set[int]] = None, device=None, amp_dtype=None, seed: Optional[int] = None,
                    should_stop: Optional[Callable[[], bool]] = None, loop_guard: bool = True,
                    on_loop: Optional[Callable[[int], None]] = None) -> Iterator[int]:
    """Liefert neue Token-IDs einzeln (Generator), höchstens so viele, wie noch in den Kontext passen.

    ``repetition_penalty`` > 1 wirkt nur auf schon erzeugte Token, nie auf die der Eingabe: Beim
    Korrigieren, bei Code-Reparaturen und in SVG/HTML müssen Teile der Frage wörtlich wiederkehren.

    ``loop_guard``: Endet die Ausgabe in einer exakt wiederholten Folge (siehe ``LoopGuard``), hört der
    Generator auf und ruft vorher ``on_loop(periode)`` auf."""
    cfg = model.cfg
    device = device or next(model.parameters()).device
    stop_ids = stop_ids or set()
    ctx_len = cfg.max_seq_len
    ids = list(prompt_ids)[-(ctx_len - 1):]
    if not ids:
        return
    max_new_tokens = max(0, min(max_new_tokens, ctx_len - len(ids)))
    dtype = next(model.parameters()).dtype
    cache = model.new_cache(1, len(ids) + max_new_tokens + 1, device, dtype)
    gen = None
    if seed is not None:
        gen = torch.Generator(device=device).manual_seed(seed)
    actx = torch.autocast(device.type if hasattr(device, "type") else str(device), dtype=amp_dtype) \
        if amp_dtype is not None else nullcontext()
    guard = LoopGuard() if loop_guard else None
    with actx:
        x = torch.tensor([ids], device=device)
        logits, cache = _forward(model, x, cache, 0)
        pos = len(ids)
        generated: List[int] = []  # nur erzeugte Token: nur sie trifft die Wiederholungsstrafe
        for i in range(max_new_tokens):
            nxt = sample_next(logits[0, -1], generated, temperature, top_k, top_p, min_p, repetition_penalty, gen)
            if nxt in stop_ids:
                return
            yield nxt
            generated.append(nxt)
            period = guard.push(nxt) if guard is not None else 0
            if period:
                if on_loop is not None:
                    on_loop(period)
                return
            if i == max_new_tokens - 1 or (should_stop is not None and should_stop()):
                return  # kein überflüssiger Vorwärtsdurchlauf nach dem letzten Token
            logits, cache = _forward(model, torch.tensor([[nxt]], device=device), cache, pos)
            pos += 1


def generate(model: KernModel, prompt_ids: List[int], **kw) -> List[int]:
    return list(generate_stream(model, prompt_ids, **kw))
