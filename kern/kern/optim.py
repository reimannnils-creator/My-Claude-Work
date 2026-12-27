"""Optimierer für Kern: AdamW oder eigenes Muon (+ AdamW für Embeddings/Normen).

Lernratenplan: Warmup -> konstant -> linearer Abfall am Ende (WSD,
"warmup-stable-decay"). Vorteil: Das Ende des Trainings kann noch
verschoben werden, solange der Abfall nicht begonnen hat.

Parametergruppen (jede mit eigenem WSD-Plan):

* AdamW: ``block`` (Matrizen der Schichten, Lernrate ``tc.lr``, einzige Gruppe mit
  Gewichtsverfall), ``norm`` (alle Normen, ``extra["norm_lr_adamw"]``, Standard ``tc.lr``)
  und ``embed`` (``embed`` + ``lm_head``, ``extra["embed_lr_adamw"]``, Standard ``tc.lr``).
* Muon: ``muon`` (Matrizen der Schichten), ``embed``, ``head``, ``norm`` (AdamW).

Einfrierphase für das "Heilen" eines aus Spendergewichten zusammengesetzten Modells:
``extra["freeze_backbone_steps"] = N`` -> in den Schritten 0..N-1 ist die Lernrate der
Schicht-Matrizen (und der Normen, außer ``extra["freeze_train_norms"]``) exakt 0; ihr
Aufwärmen beginnt erst bei Schritt N. ``embed``/``lm_head`` lernen von Anfang an.

Fortsetzen ohne Optimiererzustand (``extra["ckpt_params_only"]``): ``step_offset`` verschiebt
den internen Zähler des frisch erzeugten Optimierers auf den echten Trainingsschritt, und
``rewarm_from``/``extra["rewarm_steps"]`` legen ein lineares Wiederaufwärmen über alle
Gruppen (Multiplikator 0..1 ab dem Fortsetzungsschritt); der Plan bleibt sonst gleich.
"""
from __future__ import annotations

from typing import Any, Callable, Dict, NamedTuple, Optional

import jax
import jax.numpy as jnp
import optax

from .config import TrainConfig


def wsd_schedule(peak: float, warmup: int, total: int, decay_frac: float, min_frac: float = 0.0,
                 start: int = 0) -> Callable:
    """WSD-Plan. Mit ``start > 0`` ist die Lernrate vor ``start`` exakt 0 und das Aufwärmen
    beginnt erst bei ``start`` (Einfrierphase); der Abfall bleibt am absoluten Ende."""
    decay_start = int(total * (1.0 - decay_frac))
    decay_len = max(1, total - decay_start)

    def f(step):
        step = jnp.asarray(step, jnp.float32)
        warm = peak * jnp.clip((step - start + 1.0) / max(1, warmup), 0.0, 1.0)
        frac = jnp.clip((step - decay_start) / decay_len, 0.0, 1.0)
        dec = peak * (1.0 - frac * (1.0 - min_frac))
        lr = jnp.where(step < decay_start, warm, jnp.minimum(warm, dec))
        if start > 0:
            lr = jnp.where(step < start, 0.0, lr)
        return lr

    return f


def with_offset_and_rewarm(sched: Callable, step_offset: int = 0, rewarm_from: Optional[int] = None,
                           rewarm_steps: int = 0) -> Callable:
    """Plan über den Optimierer-Zähler: Schritt = Zähler + step_offset; optional lineares
    Wiederaufwärmen (Faktor (Schritt - rewarm_from + 1) / rewarm_steps, gedeckelt bei 1)."""

    def f(count):
        step = jnp.asarray(count, jnp.float32) + float(step_offset)
        lr = sched(step)
        if rewarm_from is not None and rewarm_steps > 0:
            lr = lr * jnp.clip((step - float(rewarm_from) + 1.0) / float(rewarm_steps), 0.0, 1.0)
        return lr

    return f


def _is_hidden_matrix(path) -> bool:
    name = "/".join(str(getattr(k, "key", k)) for k in path)
    return name.startswith("layers/") and name.split("/")[-1] in (
        "wq", "wk", "wv", "wo", "w_gate", "w_up", "w_down")


def _is_norm(path) -> bool:
    name = "/".join(str(getattr(k, "key", k)) for k in path)
    return name.endswith("norm")


# ---------------------------------------------------------------------------- Muon (eigene Implementierung)
NS_COEFFS = (3.4445, -4.7750, 2.0315)


def newton_schulz(G: jax.Array, steps: int = 5, eps: float = 1e-7) -> jax.Array:
    """Näherungsweise Orthogonalisierung (U V^T aus der SVD) für [..., m, n]."""
    a, b, c = NS_COEFFS
    X = G.astype(jnp.bfloat16)
    m, n = X.shape[-2], X.shape[-1]
    transposed = m > n
    if transposed:
        X = jnp.swapaxes(X, -1, -2)
    norm = jnp.sqrt(jnp.sum(jnp.square(X.astype(jnp.float32)), axis=(-2, -1), keepdims=True))
    X = (X.astype(jnp.float32) / (norm + eps)).astype(jnp.bfloat16)
    for _ in range(steps):
        A = X @ jnp.swapaxes(X, -1, -2)
        B = b * A + c * (A @ A)
        X = a * X + B @ X
    if transposed:
        X = jnp.swapaxes(X, -1, -2)
    return X


class MuonState(NamedTuple):
    mu: Any
    count: Any


def scale_by_muon(beta: float = 0.95, nesterov: bool = True, ns_steps: int = 5, warmup_steps: int = 0,
                  beta0: float = 0.85) -> optax.GradientTransformation:
    """Momentum + Orthogonalisierung. Unsere Matrizen sind [.., fan_in, fan_out]
    (x @ W); skaliert wird mit sqrt(max(1, fan_out / fan_in)) wie bei Keller Jordan.
    Mit warmup_steps > 0 steigt das Momentum linear von beta0 auf beta (wie im PyTorch-Trainer)."""

    def init(params):
        return MuonState(mu=jax.tree.map(lambda p: jnp.zeros_like(p, dtype=jnp.float32), params),
                         count=jnp.zeros([], jnp.int32))

    def update(updates, state, params=None):
        if warmup_steps > 0:
            frac = jnp.minimum(1.0, state.count.astype(jnp.float32) / float(warmup_steps))
            b = beta0 + (beta - beta0) * frac
        else:
            b = beta
        mu = jax.tree.map(lambda m, g: b * m + (1 - b) * g.astype(jnp.float32), state.mu, updates)
        if nesterov:
            u = jax.tree.map(lambda m, g: b * m + (1 - b) * g.astype(jnp.float32), mu, updates)
        else:
            u = mu

        def orth(x):
            o = newton_schulz(x, ns_steps).astype(jnp.float32)
            fan_in, fan_out = x.shape[-2], x.shape[-1]
            return o * max(1.0, fan_out / fan_in) ** 0.5

        return jax.tree.map(orth, u), MuonState(mu=mu, count=state.count + 1)

    return optax.GradientTransformation(init, update)


# ---------------------------------------------------------------------------- Aufbau
def _extra(tc: TrainConfig) -> Dict:
    return getattr(tc, "extra", None) or {}


def freeze_steps(tc: TrainConfig) -> int:
    return max(0, int(_extra(tc).get("freeze_backbone_steps", 0)))


def _name(path) -> str:
    return "/".join(str(getattr(k, "key", k)) for k in path)


def adamw_label(path, x=None) -> str:
    """Gruppe eines Parameters im AdamW-Pfad: block | norm | embed (embed + lm_head)."""
    if _is_hidden_matrix(path):
        return "block"
    if _is_norm(path):
        return "norm"
    return "embed"


def muon_label(path, x=None) -> str:
    if _is_hidden_matrix(path):
        return "muon"
    if _is_norm(path):
        return "norm"
    return "head" if _name(path).startswith("lm_head") else "embed"


def group_schedules(tc: TrainConfig, total_steps: int) -> Dict[str, Callable]:
    """WSD-Pläne je Gruppe über den absoluten Trainingsschritt (ohne Wiederaufwärmen)."""
    extra = _extra(tc)
    n_freeze = freeze_steps(tc)
    norm_start = 0 if extra.get("freeze_train_norms", False) else n_freeze

    def wsd(peak, start=0):
        return wsd_schedule(peak, tc.warmup_steps, total_steps, tc.decay_frac, tc.min_lr_frac, start=start)

    if tc.optimizer == "adamw":
        return {"block": wsd(tc.lr, n_freeze),
                "norm": wsd(float(extra.get("norm_lr_adamw", tc.lr)), norm_start),
                "embed": wsd(float(extra.get("embed_lr_adamw", tc.lr)))}
    if tc.optimizer == "muon":
        return {"muon": wsd(tc.muon_lr, n_freeze),
                "embed": wsd(tc.embed_lr),
                "head": wsd(float(extra.get("head_lr", tc.embed_lr))),
                "norm": wsd(float(extra.get("norm_lr", tc.embed_lr)), norm_start)}
    raise ValueError(f"Unbekannter Optimierer: {tc.optimizer}")


def build_optimizer(tc: TrainConfig, total_steps: int, params, step_offset: int = 0,
                    rewarm_from: Optional[int] = None) -> optax.GradientTransformation:
    """Optimierer mit eigenen Plänen je Gruppe.

    step_offset: echter Trainingsschritt beim (frischen) Initialisieren, wenn der
    Optimiererzustand nicht mitgeladen wurde. rewarm_from: Schritt, ab dem linear über
    ``extra["rewarm_steps"]`` (Standard 100) wieder aufgewärmt wird.
    """
    extra = _extra(tc)
    rewarm_steps = int(extra.get("rewarm_steps", 100))
    scheds = {g: with_offset_and_rewarm(f, step_offset, rewarm_from, rewarm_steps)
              for g, f in group_schedules(tc, total_steps).items()}
    clip = optax.clip_by_global_norm(tc.grad_clip) if tc.grad_clip > 0 else optax.identity()
    if tc.optimizer == "adamw":
        labels = jax.tree_util.tree_map_with_path(adamw_label, params)
        txs = {"block": optax.adamw(scheds["block"], b1=tc.beta1, b2=tc.beta2, eps=1e-8,
                                    weight_decay=tc.weight_decay),
               "norm": optax.adamw(scheds["norm"], b1=tc.beta1, b2=tc.beta2, eps=1e-8, weight_decay=0.0),
               "embed": optax.adamw(scheds["embed"], b1=tc.beta1, b2=tc.beta2, eps=1e-8, weight_decay=0.0)}
        used = set(jax.tree.leaves(labels))
        txs = {k: v for k, v in txs.items() if k in used}
        return optax.chain(clip, optax.multi_transform(txs, labels))
    if tc.optimizer == "muon":
        labels = jax.tree_util.tree_map_with_path(muon_label, params)
        muon_tx = optax.chain(
            scale_by_muon(tc.muon_momentum, warmup_steps=int(extra.get("muon_momentum_warmup", 0))),
            optax.add_decayed_weights(tc.weight_decay),
            optax.scale_by_learning_rate(scheds["muon"]),
        )
        txs = {"muon": muon_tx}
        for g in ("embed", "head", "norm"):
            txs[g] = optax.adamw(scheds[g], b1=tc.beta1, b2=tc.beta2, eps=1e-8, weight_decay=0.0)
        used = set(jax.tree.leaves(labels))
        txs = {k: v for k, v in txs.items() if k in used}
        return optax.chain(clip, optax.multi_transform(txs, labels))
    raise ValueError(f"Unbekannter Optimierer: {tc.optimizer}")


def current_lrs(tc: TrainConfig, total_steps: int, step: int, rewarm_from: Optional[int] = None) -> Dict[str, float]:
    """Lernrate je Gruppe beim absoluten Schritt `step` (für Logs/Tests)."""
    rewarm_steps = int(_extra(tc).get("rewarm_steps", 100))
    return {g: float(with_offset_and_rewarm(f, 0, rewarm_from, rewarm_steps)(step))
            for g, f in group_schedules(tc, total_steps).items()}


def current_lr(tc: TrainConfig, total_steps: int, step: int, rewarm_from: Optional[int] = None) -> float:
    """Lernrate der Hauptgruppe (Schicht-Matrizen)."""
    lrs = current_lrs(tc, total_steps, step, rewarm_from)
    return lrs["muon" if tc.optimizer == "muon" else "block"]
