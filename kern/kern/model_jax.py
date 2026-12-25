"""Kern-Transformer in reinem JAX (Training auf TPU/GPU/CPU).

Parameter-Baum (Schichten gestapelt, damit `lax.scan` schnell kompiliert):

    embed        [V, D]
    layers/
      attn_norm  [L, D]       q_norm [L, hd]    k_norm [L, hd]
      wq [L, D, Hq*hd]  wk [L, D, Hkv*hd]  wv [L, D, Hkv*hd]  wo [L, Hq*hd, D]
      mlp_norm   [L, D]
      w_gate [L, D, F]  w_up [L, D, F]  w_down [L, F, D]
    final_norm   [D]
    lm_head      [D, V]       (fehlt bei tie_embeddings)

Mathematisch identisch zu Qwen3 (RMSNorm mit Gewicht, QK-Norm vor RoPE,
RoPE mit Hälften-Rotation), damit der Export nach HF/GGUF ohne Umrechnung klappt.
"""
from __future__ import annotations

import math
from functools import partial
from typing import Dict, Optional, Tuple

import jax
import jax.numpy as jnp
from jax.sharding import NamedSharding, PartitionSpec as P

from .config import ModelConfig

Params = Dict

COMPUTE_DTYPE = jnp.bfloat16


# ---------------------------------------------------------------------------- Initialisierung
def init_params(cfg: ModelConfig, key: jax.Array) -> Params:
    L, D, V, F = cfg.n_layers, cfg.d_model, cfg.vocab_size, cfg.ffn_dim
    std = cfg.init_std
    out_std = 0.0 if cfg.zero_out_proj else std / math.sqrt(2 * L)  # Residual-Ausgänge klein (GPT-2-Stil) oder 0
    ks = jax.random.split(key, 10)

    def nrm(k, shape, s):
        return (jax.random.normal(k, shape, jnp.float32) * s).astype(jnp.float32)

    params = {
        "embed": nrm(ks[0], (V, D), cfg.embed_std),
        "layers": {
            "attn_norm": jnp.ones((L, D), jnp.float32),
            "q_norm": jnp.ones((L, cfg.head_dim), jnp.float32),
            "k_norm": jnp.ones((L, cfg.head_dim), jnp.float32),
            "wq": nrm(ks[1], (L, D, cfg.q_dim), std),
            "wk": nrm(ks[2], (L, D, cfg.kv_dim), std),
            "wv": nrm(ks[3], (L, D, cfg.kv_dim), std),
            "wo": nrm(ks[4], (L, cfg.q_dim, D), out_std),
            "mlp_norm": jnp.ones((L, D), jnp.float32),
            "w_gate": nrm(ks[5], (L, D, F), std),
            "w_up": nrm(ks[6], (L, D, F), std),
            "w_down": nrm(ks[7], (L, F, D), out_std),
        },
        "final_norm": jnp.ones((D,), jnp.float32),
    }
    if not cfg.tie_embeddings:
        params["lm_head"] = nrm(ks[8], (D, V), cfg.head_std)
    return params


def param_count(params: Params) -> int:
    return int(sum(x.size for x in jax.tree.leaves(params)))


# ---------------------------------------------------------------------------- Bausteine
def rms_norm(x: jax.Array, w: jax.Array, eps: float) -> jax.Array:
    x32 = x.astype(jnp.float32)
    y = x32 * jax.lax.rsqrt(jnp.mean(x32 * x32, axis=-1, keepdims=True) + eps)
    return (y * w.astype(jnp.float32)).astype(x.dtype)


def rope_tables(T: int, head_dim: int, theta: float, offset: int = 0) -> Tuple[jax.Array, jax.Array]:
    half = head_dim // 2
    inv = 1.0 / (theta ** (jnp.arange(0, half, dtype=jnp.float32) / half))
    pos = jnp.arange(offset, offset + T, dtype=jnp.float32)
    ang = pos[:, None] * inv[None, :]  # [T, half]
    return jnp.cos(ang), jnp.sin(ang)


def apply_rope(x: jax.Array, cos: jax.Array, sin: jax.Array) -> jax.Array:
    """x: [B, T, H, hd]; Hälften-Rotation wie HF `rotate_half` / llama.cpp NEOX."""
    half = x.shape[-1] // 2
    x32 = x.astype(jnp.float32)
    x1, x2 = x32[..., :half], x32[..., half:]
    c = cos[None, :, None, :]
    s = sin[None, :, None, :]
    out = jnp.concatenate([x1 * c - x2 * s, x2 * c + x1 * s], axis=-1)
    return out.astype(x.dtype)


def attention(q, k, v):
    """Kausale Attention mit GQA. q: [B,T,Hq,hd], k/v: [B,T,Hkv,hd]."""
    return jax.nn.dot_product_attention(q, k, v, is_causal=True)


def _constrain(x, spec):
    if spec is None:
        return x
    return jax.lax.with_sharding_constraint(x, spec)


def block(cfg: ModelConfig, x: jax.Array, lp: Params, cos, sin, act_spec=None) -> jax.Array:
    B, T, D = x.shape
    h = rms_norm(x, lp["attn_norm"], cfg.norm_eps)
    q = (h @ lp["wq"]).reshape(B, T, cfg.n_heads, cfg.head_dim)
    k = (h @ lp["wk"]).reshape(B, T, cfg.n_kv_heads, cfg.head_dim)
    v = (h @ lp["wv"]).reshape(B, T, cfg.n_kv_heads, cfg.head_dim)
    q = apply_rope(rms_norm(q, lp["q_norm"], cfg.norm_eps), cos, sin)
    k = apply_rope(rms_norm(k, lp["k_norm"], cfg.norm_eps), cos, sin)
    a = attention(q, k, v).reshape(B, T, cfg.q_dim)
    x = x + a @ lp["wo"]
    x = _constrain(x, act_spec)
    h = rms_norm(x, lp["mlp_norm"], cfg.norm_eps)
    m = jax.nn.silu(h @ lp["w_gate"]) * (h @ lp["w_up"])
    x = x + m @ lp["w_down"]
    return _constrain(x, act_spec)


def cast_params(params: Params, dtype=COMPUTE_DTYPE) -> Params:
    return jax.tree.map(lambda w: w.astype(dtype), params)


def hidden_states(params: Params, tokens: jax.Array, cfg: ModelConfig, remat: str = "block",
                  act_spec=None) -> jax.Array:
    """Endgültige normierte Hidden States [B, T, D] (in bf16)."""
    p = cast_params(params)
    B, T = tokens.shape
    x = jnp.take(p["embed"], tokens, axis=0)
    x = _constrain(x, act_spec)
    cos, sin = rope_tables(T, cfg.head_dim, cfg.rope_theta)

    def body(carry, lp):
        return block(cfg, carry, lp, cos, sin, act_spec), None

    if remat == "block":
        body = jax.checkpoint(body, policy=jax.checkpoint_policies.nothing_saveable)
    x, _ = jax.lax.scan(body, x, p["layers"])
    return rms_norm(x, p["final_norm"], cfg.norm_eps)


def output_matrix(params: Params, cfg: ModelConfig) -> jax.Array:
    w = params["embed"].T if cfg.tie_embeddings else params["lm_head"]
    return w.astype(COMPUTE_DTYPE)


def logits_fn(params: Params, tokens: jax.Array, cfg: ModelConfig) -> jax.Array:
    """Volle Logits [B, T, V] in fp32 (nur für kleine Eingaben / Evaluation)."""
    h = hidden_states(params, tokens, cfg, remat="none")
    return (h @ output_matrix(params, cfg)).astype(jnp.float32)


def loss_fn(params: Params, inputs: jax.Array, targets: jax.Array, mask: jax.Array, cfg: ModelConfig,
            z_loss: float = 1e-4, remat: str = "block", act_spec=None, chunk: int = 512):
    """Kreuzentropie, stückweise über die Sequenz berechnet (spart Speicher für [B,T,V]).

    Gibt (gesamt_verlust, (mittlere_nll, anzahl_token)) zurück.
    """
    h = hidden_states(params, inputs, cfg, remat=remat, act_spec=act_spec)
    W = output_matrix(params, cfg)
    B, T, D = h.shape
    c = min(chunk, T)
    assert T % c == 0, "seq_len muss durch chunk teilbar sein"
    n = T // c
    hs = h.reshape(B, n, c, D).transpose(1, 0, 2, 3)
    ts = targets.reshape(B, n, c).transpose(1, 0, 2)
    ms = mask.reshape(B, n, c).transpose(1, 0, 2).astype(jnp.float32)

    def chunk_loss(carry, xs):
        hc, tc, mc = xs
        logits = (hc @ W).astype(jnp.float32)  # [B, c, V]
        lse = jax.nn.logsumexp(logits, axis=-1)
        tgt = jnp.take_along_axis(logits, tc[..., None], axis=-1)[..., 0]
        nll = (lse - tgt) * mc
        z = (lse * lse) * mc
        return (carry[0] + nll.sum(), carry[1] + z.sum()), None

    chunk_loss = jax.checkpoint(chunk_loss)
    (nll_sum, z_sum), _ = jax.lax.scan(chunk_loss, (jnp.float32(0), jnp.float32(0)), (hs, ts, ms))
    ntok = jnp.maximum(ms.sum(), 1.0)
    nll = nll_sum / ntok
    total = nll + z_loss * z_sum / ntok
    return total, (nll, ntok)


# ---------------------------------------------------------------------------- Sharding (FSDP)
def param_specs(params: Params, n_shards: int, axis: str = "data", fsdp: bool = True):
    """PartitionSpecs: jede Matrix wird entlang der größten teilbaren Achse
    (nicht der Schicht-Achse) über alle Chips verteilt. Normen bleiben repliziert."""

    def spec(path, x):
        if not fsdp or x.ndim < 2:
            return P()
        name = "/".join(str(getattr(k, "key", k)) for k in path)
        stacked = name.startswith("layers/")
        dims = list(range(1, x.ndim)) if stacked else list(range(x.ndim))
        best = None
        for d in sorted(dims, key=lambda d: -x.shape[d]):
            if x.shape[d] % n_shards == 0:
                best = d
                break
        if best is None:
            return P()
        s = [None] * x.ndim
        s[best] = axis
        return P(*s)

    return jax.tree_util.tree_map_with_path(spec, params)


# ---------------------------------------------------------------------------- Einfache Generierung (Tests)
def generate_greedy(params: Params, cfg: ModelConfig, prompt: jax.Array, steps: int) -> jax.Array:
    """Langsame Referenz-Generierung ohne KV-Cache (nur für Tests/kurze Proben)."""
    toks = prompt
    for _ in range(steps):
        lg = logits_fn(params, toks[None, -cfg.max_seq_len:], cfg)[0, -1]
        toks = jnp.concatenate([toks, jnp.argmax(lg)[None].astype(toks.dtype)])
    return toks
