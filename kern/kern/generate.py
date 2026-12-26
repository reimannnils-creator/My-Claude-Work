"""Text-Generierung mit KV-Cache (PyTorch): Temperatur, Top-k, Top-p, Min-p,
Wiederholungsstrafe, Stopp-Token, Streaming per Callback."""
from __future__ import annotations

from contextlib import nullcontext
from typing import Callable, Iterable, Iterator, List, Optional, Set

import torch

from .model_torch import KernModel


def _forward(model: KernModel, tokens, caches, pos):
    # Klassenmethode direkt aufrufen: beim DDP-Training ist model.forward überschrieben.
    return KernModel.forward(model, tokens, caches, pos, last_only=True)


def sample_next(logits: torch.Tensor, history: List[int], temperature: float = 0.7, top_k: int = 0,
                top_p: float = 0.9, min_p: float = 0.0, repetition_penalty: float = 1.0,
                generator: Optional[torch.Generator] = None) -> int:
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
def generate_stream(model: KernModel, prompt_ids: List[int], max_new_tokens: int = 256, temperature: float = 0.7,
                    top_k: int = 0, top_p: float = 0.9, min_p: float = 0.0, repetition_penalty: float = 1.05,
                    stop_ids: Optional[Set[int]] = None, device=None, amp_dtype=None, seed: Optional[int] = None,
                    should_stop: Optional[Callable[[], bool]] = None) -> Iterator[int]:
    """Liefert neue Token-IDs einzeln (Generator)."""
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
    with actx:
        x = torch.tensor([ids], device=device)
        logits, cache = _forward(model, x, cache, 0)
        pos = len(ids)
        history = list(ids)
        for i in range(max_new_tokens):
            nxt = sample_next(logits[0, -1], history, temperature, top_k, top_p, min_p, repetition_penalty, gen)
            if nxt in stop_ids:
                return
            yield nxt
            history.append(nxt)
            if i == max_new_tokens - 1 or (should_stop is not None and should_stop()):
                return  # kein überflüssiger Vorwärtsdurchlauf nach dem letzten Token
            logits, cache = _forward(model, torch.tensor([[nxt]], device=device), cache, pos)
            pos += 1


def generate(model: KernModel, prompt_ids: List[int], **kw) -> List[int]:
    return list(generate_stream(model, prompt_ids, **kw))
