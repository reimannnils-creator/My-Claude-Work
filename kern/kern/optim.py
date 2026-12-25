"""Optimierer für Kern: AdamW oder eigenes Muon (+ AdamW für Embeddings/Normen).

Lernratenplan: Warmup -> konstant -> linearer Abfall am Ende (WSD,
"warmup-stable-decay"). Vorteil: Das Ende des Trainings kann noch
verschoben werden, solange der Abfall nicht begonnen hat.
"""
from __future__ import annotations

from typing import Any, Callable, Dict, NamedTuple

import jax
import jax.numpy as jnp
import optax

from .config import TrainConfig


def wsd_schedule(peak: float, warmup: int, total: int, decay_frac: float, min_frac: float = 0.0) -> Callable:
    decay_start = int(total * (1.0 - decay_frac))
    decay_len = max(1, total - decay_start)

    def f(step):
        step = jnp.asarray(step, jnp.float32)
        warm = peak * jnp.minimum(1.0, (step + 1.0) / max(1, warmup))
        frac = jnp.clip((step - decay_start) / decay_len, 0.0, 1.0)
        dec = peak * (1.0 - frac * (1.0 - min_frac))
        return jnp.where(step < decay_start, warm, jnp.minimum(warm, dec))

    return f


def _is_hidden_matrix(path) -> bool:
    name = "/".join(str(getattr(k, "key", k)) for k in path)
    return name.startswith("layers/") and name.split("/")[-1] in (
        "wq", "wk", "wv", "wo", "w_gate", "w_up", "w_down")


def _decay_mask(params):
    """Gewichtsverfall nur für Matrizen (keine Normen)."""
    return jax.tree_util.tree_map_with_path(lambda p, x: x.ndim >= 2 and not _is_norm(p), params)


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


def scale_by_muon(beta: float = 0.95, nesterov: bool = True, ns_steps: int = 5) -> optax.GradientTransformation:
    """Momentum + Orthogonalisierung. Unsere Matrizen sind [.., fan_in, fan_out]
    (x @ W); skaliert wird mit sqrt(max(1, fan_out / fan_in)) wie bei Keller Jordan."""

    def init(params):
        return MuonState(mu=jax.tree.map(lambda p: jnp.zeros_like(p, dtype=jnp.float32), params))

    def update(updates, state, params=None):
        mu = jax.tree.map(lambda m, g: beta * m + (1 - beta) * g.astype(jnp.float32), state.mu, updates)
        if nesterov:
            u = jax.tree.map(lambda m, g: beta * m + (1 - beta) * g.astype(jnp.float32), mu, updates)
        else:
            u = mu

        def orth(x):
            o = newton_schulz(x, ns_steps).astype(jnp.float32)
            fan_in, fan_out = x.shape[-2], x.shape[-1]
            return o * max(1.0, fan_out / fan_in) ** 0.5

        return jax.tree.map(orth, u), MuonState(mu=mu)

    return optax.GradientTransformation(init, update)


# ---------------------------------------------------------------------------- Aufbau
def build_optimizer(tc: TrainConfig, total_steps: int, params) -> optax.GradientTransformation:
    sched = wsd_schedule(tc.lr, tc.warmup_steps, total_steps, tc.decay_frac, tc.min_lr_frac)
    clip = optax.clip_by_global_norm(tc.grad_clip) if tc.grad_clip > 0 else optax.identity()
    if tc.optimizer == "adamw":
        return optax.chain(
            clip,
            optax.adamw(sched, b1=tc.beta1, b2=tc.beta2, eps=1e-8, weight_decay=tc.weight_decay,
                        mask=_decay_mask),
        )
    if tc.optimizer == "muon":
        muon_sched = wsd_schedule(tc.muon_lr, tc.warmup_steps, total_steps, tc.decay_frac, tc.min_lr_frac)
        embed_sched = wsd_schedule(tc.embed_lr, tc.warmup_steps, total_steps, tc.decay_frac, tc.min_lr_frac)
        labels = jax.tree_util.tree_map_with_path(lambda p, x: "muon" if _is_hidden_matrix(p) else "adam", params)
        muon_tx = optax.chain(
            scale_by_muon(tc.muon_momentum),
            optax.add_decayed_weights(tc.weight_decay),
            optax.scale_by_learning_rate(muon_sched),
        )
        adam_tx = optax.adamw(embed_sched, b1=tc.beta1, b2=tc.beta2, eps=1e-8, weight_decay=0.0)
        return optax.chain(clip, optax.multi_transform({"muon": muon_tx, "adam": adam_tx}, labels))
    raise ValueError(f"Unbekannter Optimierer: {tc.optimizer}")


def current_lr(tc: TrainConfig, total_steps: int, step: int) -> float:
    base = tc.muon_lr if tc.optimizer == "muon" else tc.lr
    return float(wsd_schedule(base, tc.warmup_steps, total_steps, tc.decay_frac, tc.min_lr_frac)(step))
