"""Kern-Transformer in PyTorch: Inferenz (CPU / CUDA / Apple MPS) mit KV-Cache
und Training (z. B. Kaggle-GPUs). Mathematisch identisch zu model_jax.py;
Gewichte sind 1:1 austauschbar (gleiche Namen, gleiche Formen).
"""
from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import torch.utils.checkpoint

from .config import ModelConfig


class _RMSNormFn(torch.autograd.Function):
    """RMSNorm mit fp32-Rechnung, speichert aber nur Eingabe (AMP-Typ) + 1/rms.
    Spart gegenüber der naiven Version die fp32-Kopien der Aktivierungen."""

    @staticmethod
    def forward(ctx, x, w, eps):
        cd = torch.float64 if x.dtype == torch.float64 else torch.float32
        xf = x.to(cd)
        rstd = torch.rsqrt(xf.pow(2).mean(-1, keepdim=True) + eps)
        y = (xf * rstd * w.to(cd)).to(x.dtype)
        ctx.save_for_backward(x, w, rstd)
        return y

    @staticmethod
    def backward(ctx, gy):
        x, w, rstd = ctx.saved_tensors
        cd = rstd.dtype
        xhat = x.to(cd) * rstd
        g = gy.to(cd)
        gw = (g * xhat).reshape(-1, x.shape[-1]).sum(0)
        gxhat = g * w.to(cd)
        gx = rstd * (gxhat - xhat * (gxhat * xhat).mean(-1, keepdim=True))
        return gx.to(x.dtype), gw.to(w.dtype), None


class RMSNorm(nn.Module):
    def __init__(self, dim: int, eps: float):
        super().__init__()
        self.weight = nn.Parameter(torch.ones(dim))
        self.eps = eps

    def forward(self, x):
        if torch.is_grad_enabled() and (x.requires_grad or self.weight.requires_grad):
            return _RMSNormFn.apply(x, self.weight, self.eps)
        xf = x.float()
        return (xf * torch.rsqrt(xf.pow(2).mean(-1, keepdim=True) + self.eps) * self.weight.float()).to(x.dtype)


def rope_cos_sin(T: int, head_dim: int, theta: float, offset: int, device, dtype=torch.float32):
    half = head_dim // 2
    inv = 1.0 / (theta ** (torch.arange(0, half, device=device, dtype=torch.float32) / half))
    pos = torch.arange(offset, offset + T, device=device, dtype=torch.float32)
    ang = pos[:, None] * inv[None, :]
    return ang.cos(), ang.sin()


def apply_rope(x, cos, sin):
    """x: [B, H, T, hd]; cos/sin: [T, hd/2]."""
    half = x.shape[-1] // 2
    x1, x2 = x[..., :half], x[..., half:]
    c, s = cos[None, None].to(x.dtype), sin[None, None].to(x.dtype)
    return torch.cat([x1 * c - x2 * s, x2 * c + x1 * s], dim=-1)


class Block(nn.Module):
    def __init__(self, cfg: ModelConfig):
        super().__init__()
        self.cfg = cfg
        d = cfg.d_model
        self.attn_norm = RMSNorm(d, cfg.norm_eps)
        self.q_norm = RMSNorm(cfg.head_dim, cfg.norm_eps)
        self.k_norm = RMSNorm(cfg.head_dim, cfg.norm_eps)
        self.wq = nn.Linear(d, cfg.q_dim, bias=False)
        self.wk = nn.Linear(d, cfg.kv_dim, bias=False)
        self.wv = nn.Linear(d, cfg.kv_dim, bias=False)
        self.wo = nn.Linear(cfg.q_dim, d, bias=False)
        self.mlp_norm = RMSNorm(d, cfg.norm_eps)
        self.w_gate = nn.Linear(d, cfg.ffn_dim, bias=False)
        self.w_up = nn.Linear(d, cfg.ffn_dim, bias=False)
        self.w_down = nn.Linear(cfg.ffn_dim, d, bias=False)

    def forward(self, x, cos, sin, cache: Optional[Tuple[torch.Tensor, torch.Tensor]] = None, pos: int = 0):
        cfg = self.cfg
        B, T, _ = x.shape
        h = self.attn_norm(x)
        q = self.wq(h).view(B, T, cfg.n_heads, cfg.head_dim)
        k = self.wk(h).view(B, T, cfg.n_kv_heads, cfg.head_dim)
        v = self.wv(h).view(B, T, cfg.n_kv_heads, cfg.head_dim)
        q = apply_rope(self.q_norm(q).transpose(1, 2), cos, sin)
        k = apply_rope(self.k_norm(k).transpose(1, 2), cos, sin)
        v = v.transpose(1, 2)
        new_cache = None
        if cache is not None:
            ck, cv = cache  # [B, Hkv, Tmax, hd]
            ck[:, :, pos:pos + T] = k
            cv[:, :, pos:pos + T] = v
            k = ck[:, :, :pos + T]
            v = cv[:, :, :pos + T]
            new_cache = cache
        rep = cfg.n_heads // cfg.n_kv_heads
        if rep > 1:
            k = k.repeat_interleave(rep, dim=1)
            v = v.repeat_interleave(rep, dim=1)
        if cache is None or pos == 0:
            a = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        elif T == 1:
            a = F.scaled_dot_product_attention(q, k, v)
        else:  # mehrere neue Token mit Cache: kausale Maske mit Versatz
            Tk = k.shape[2]
            mask = torch.ones(T, Tk, dtype=torch.bool, device=x.device).tril(diagonal=Tk - T)
            a = F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
        a = a.transpose(1, 2).reshape(B, T, cfg.q_dim)
        x = x + self.wo(a)
        h = self.mlp_norm(x)
        x = x + self.w_down(F.silu(self.w_gate(h)) * self.w_up(h))
        return x, new_cache


def _chunk_ce(hc, W, tc, mc):
    lg = F.linear(hc, W).float()
    lse = torch.logsumexp(lg, dim=-1)
    tgt = lg.gather(-1, tc[..., None])[..., 0]
    return ((lse - tgt) * mc).sum(), (lse * lse * mc).sum()


class KernModel(nn.Module):
    def __init__(self, cfg: ModelConfig):
        super().__init__()
        self.cfg = cfg
        self.embed = nn.Embedding(cfg.vocab_size, cfg.d_model)
        self.layers = nn.ModuleList([Block(cfg) for _ in range(cfg.n_layers)])
        self.final_norm = RMSNorm(cfg.d_model, cfg.norm_eps)
        self.lm_head = None if cfg.tie_embeddings else nn.Linear(cfg.d_model, cfg.vocab_size, bias=False)
        self.grad_checkpointing = False

    # ----------------------------------------------------------------- Initialisierung (wie JAX)
    def init_weights(self, seed: int = 0):
        g = torch.Generator().manual_seed(seed)
        cfg = self.cfg
        std = cfg.init_std
        out_std = 0.0 if cfg.zero_out_proj else std / math.sqrt(2 * cfg.n_layers)
        with torch.no_grad():
            for name, p in self.named_parameters():
                if name.endswith("norm.weight"):
                    p.fill_(1.0)
                elif name.endswith("wo.weight") or name.endswith("w_down.weight"):
                    p.copy_(torch.randn(p.shape, generator=g) * out_std)
                elif name == "embed.weight":
                    p.copy_(torch.randn(p.shape, generator=g) * cfg.embed_std)
                elif name == "lm_head.weight":
                    p.copy_(torch.randn(p.shape, generator=g) * cfg.head_std)
                else:
                    p.copy_(torch.randn(p.shape, generator=g) * std)

    def output_weight(self):
        return self.embed.weight if self.lm_head is None else self.lm_head.weight

    def hidden(self, tokens, caches=None, pos: int = 0):
        B, T = tokens.shape
        x = self.embed(tokens)
        dev = tokens.device.type
        if torch.is_autocast_enabled(dev):
            # Residualstrom im AMP-Datentyp halten (halbiert den Aktivierungsspeicher)
            x = x.to(torch.get_autocast_dtype(dev))
        cos, sin = rope_cos_sin(T, self.cfg.head_dim, self.cfg.rope_theta, pos, tokens.device)
        new = []
        for i, layer in enumerate(self.layers):
            c = None if caches is None else caches[i]
            if self.grad_checkpointing and self.training:
                x, nc = torch.utils.checkpoint.checkpoint(layer, x, cos, sin, c, pos, use_reentrant=False)
            else:
                x, nc = layer(x, cos, sin, c, pos)
            new.append(nc)
        return self.final_norm(x), (new if caches is not None else None)

    def forward(self, tokens, caches=None, pos: int = 0, last_only: bool = False):
        h, caches = self.hidden(tokens, caches, pos)
        if last_only:
            h = h[:, -1:]
        logits = F.linear(h, self.output_weight())
        return logits, caches

    def loss(self, inputs, targets, mask=None, z_loss: float = 1e-4, chunk: int = 0):
        """Kreuzentropie stückweise (speichersparend). Gibt (gesamt, nll, ntok) zurück."""
        h, _ = self.hidden(inputs)
        W = self.output_weight()
        B, T, D = h.shape
        if mask is None:
            mask = torch.ones_like(targets, dtype=torch.float32)
        mask = mask.float()
        nll_sum = h.new_zeros((), dtype=torch.float32)
        z_sum = h.new_zeros((), dtype=torch.float32)
        use_ckpt = torch.is_grad_enabled()
        if chunk <= 0:  # höchstens ~4096 Token-Logits gleichzeitig im Speicher
            chunk = max(64, min(T, 4096 // max(1, B)))
        for s in range(0, T, chunk):
            args = (h[:, s:s + chunk], W, targets[:, s:s + chunk], mask[:, s:s + chunk])
            if use_ckpt:  # Logits nicht speichern, im Rückwärtsdurchlauf neu berechnen
                a, b = torch.utils.checkpoint.checkpoint(_chunk_ce, *args, use_reentrant=False)
            else:
                a, b = _chunk_ce(*args)
            nll_sum = nll_sum + a
            z_sum = z_sum + b
        ntok = mask.sum().clamp(min=1.0)
        nll = nll_sum / ntok
        return nll + z_loss * z_sum / ntok, nll, ntok

    # ----------------------------------------------------------------- KV-Cache
    def new_cache(self, batch: int, max_len: int, device, dtype):
        cfg = self.cfg
        return [(torch.zeros(batch, cfg.n_kv_heads, max_len, cfg.head_dim, device=device, dtype=dtype),
                 torch.zeros(batch, cfg.n_kv_heads, max_len, cfg.head_dim, device=device, dtype=dtype))
                for _ in range(cfg.n_layers)]


# ============================================================================ Gewichte <-> JAX-Namen
def jax_to_torch_state(params: Dict[str, np.ndarray], cfg: ModelConfig) -> Dict[str, torch.Tensor]:
    """Wandelt flache JAX-Parameter ("layers/wq" [L, D, Q] usw.) in einen
    PyTorch-state_dict ([out, in]-Matrizen) um."""
    sd: Dict[str, torch.Tensor] = {}
    t = lambda a: torch.from_numpy(np.ascontiguousarray(_to_float32(a))).float()
    sd["embed.weight"] = t(params["embed"])
    sd["final_norm.weight"] = t(params["final_norm"])
    if not cfg.tie_embeddings:
        sd["lm_head.weight"] = t(params["lm_head"].T)
    for i in range(cfg.n_layers):
        g = lambda k: params[f"layers/{k}"][i]
        sd[f"layers.{i}.attn_norm.weight"] = t(g("attn_norm"))
        sd[f"layers.{i}.q_norm.weight"] = t(g("q_norm"))
        sd[f"layers.{i}.k_norm.weight"] = t(g("k_norm"))
        sd[f"layers.{i}.mlp_norm.weight"] = t(g("mlp_norm"))
        for k in ("wq", "wk", "wv", "wo", "w_gate", "w_up", "w_down"):
            sd[f"layers.{i}.{k}.weight"] = t(g(k).T)
    return sd


def _to_float32(a: np.ndarray) -> np.ndarray:
    """bfloat16 aus einer .npz (numpy liest es als '|V2') exakt nach float32."""
    if a.dtype.itemsize == 2 and (a.dtype.kind == "V" or a.dtype.name == "bfloat16"):
        return (a.view(np.uint16).astype(np.uint32) << 16).view(np.float32)
    return a


def torch_to_jax_params(sd: Dict[str, torch.Tensor], cfg: ModelConfig) -> Dict[str, np.ndarray]:
    n = lambda x: x.detach().float().cpu().numpy()
    out = {"embed": n(sd["embed.weight"]), "final_norm": n(sd["final_norm.weight"])}
    if not cfg.tie_embeddings:
        out["lm_head"] = n(sd["lm_head.weight"]).T.copy()
    stack = {}
    for k in ("attn_norm", "q_norm", "k_norm", "mlp_norm"):
        stack[k] = np.stack([n(sd[f"layers.{i}.{k}.weight"]) for i in range(cfg.n_layers)])
    for k in ("wq", "wk", "wv", "wo", "w_gate", "w_up", "w_down"):
        stack[k] = np.stack([n(sd[f"layers.{i}.{k}.weight"]).T for i in range(cfg.n_layers)])
    for k, v in stack.items():
        out[f"layers/{k}"] = v
    return out


def default_dtype(device) -> torch.dtype:
    """Rechen-Datentyp beim Laden: CPU float32; GPU mit echter bf16-Hardware (NVIDIA ab Ampere, AMD) bfloat16
    (wie beim Training, ohne die Überlaufgefahr von fp16), sonst fp16. Bewusst nicht is_bf16_supported():
    Das meldet auch auf T4/P100 (Kaggle) True, dort wird bf16 aber nur langsam nachgebildet."""
    kind = torch.device(device).type
    if kind == "cpu":
        return torch.float32
    if kind == "cuda" and torch.cuda.is_available():
        try:
            if torch.cuda.get_device_capability(torch.device(device))[0] >= 8:
                return torch.bfloat16
        except (AssertionError, RuntimeError):  # z. B. Gerätenummer, die es nicht gibt: das meldet erst das Laden
            pass
    return torch.float16


def load_model(model_dir: str, device: str = "cpu", dtype=None) -> Tuple[KernModel, ModelConfig]:
    """Lädt ein Modell aus einem Verzeichnis mit config.json und params.npz (JAX-Format; float32, float16
    oder bfloat16) oder kern.safetensors (PyTorch-Namen von Kern).

    Speichersparend: Das Modell entsteht zuerst ohne Speicher (Gerät "meta"), dann wird jeder Tensor einzeln
    gelesen (kern.weights), umgewandelt und eingesetzt. Im RAM liegt nie mehr als das Modell im Zieldatentyp
    plus ein Tensor (bei 3,5 Mrd. Parametern auf der CPU rund 14 GB statt rund 35-42 GB), beim Laden auf die
    GPU nur ein Tensor. Braucht keinen Tokenizer. ``dtype=None``: siehe :func:`default_dtype`."""
    from .weights import open_weights, read_config
    cfg = read_config(model_dir)
    weights = open_weights(model_dir, cfg)  # prüft Vollständigkeit und Formen gegen config.json
    if dtype is None:
        dtype = default_dtype(device)
    with torch.device("meta"):
        model = KernModel(cfg)
    state = {}
    for name in weights:
        state[name] = torch.from_numpy(weights[name]).to(device=device, dtype=dtype)
    missing, unexpected = model.load_state_dict(state, strict=False, assign=True)
    missing = [m for m in missing if not (cfg.tie_embeddings and m.startswith("lm_head"))]
    left = [n for n, p in list(model.named_parameters()) + list(model.named_buffers()) if p.is_meta]
    if missing or unexpected or left:
        raise RuntimeError(f"Gewichte passen nicht zum Modell: fehlend={missing[:3]} unerwartet={unexpected[:3]} "
                           f"ohne Speicher={left[:3]}")
    return model.eval(), cfg
