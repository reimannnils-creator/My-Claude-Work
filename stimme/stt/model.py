"""Conformer-CTC für deutsches STT, auf CPU/bf16 (AMX) getrimmt.

Entwurfsentscheidungen (Rechenbudget ist knapp):
* Subsampling-Frontend: gestapelte strided Conv1d, Mel-Bänder = Eingangskanäle (statt Conv2d).
* Attention über ``F.scaled_dot_product_attention`` mit Key-Padding-Maske, Positionen per RoPE.
* Macaron-FFN, Depthwise-Conv-Modul mit LayerNorm (Standard) oder maskierter BatchNorm.
* Pre-LN; optionaler Zwischen-CTC (InterCTC, optional mit Rückführung) in der Mitte.
* Padding-Invarianz: gepolsterte Frames beeinflussen gültige Ausgaben nicht (Masken in Frontend,
  Attention und Conv-Modul).
* Schnittstelle (ARCHITEKTUR.md §5b): ``build_model``, ``forward(x, x_len) -> (logits, out_len)``,
  ``load_inference``. Zusätze (``return_aux``) sind abwärtskompatibel.
"""
from __future__ import annotations

import math
from typing import Any

import torch
import torch.nn as nn
import torch.nn.functional as F

DEFAULT_MODEL_CFG: dict[str, Any] = dict(
    n_mels=80,
    d_model=256,
    n_layers=12,
    n_heads=4,
    ffn_mult=4,
    conv_kernel=15,
    dropout=0.1,
    attn_dropout=0.0,
    stochastic_depth=0.0,   # max. Layer-Drop-Wahrscheinlichkeit (linear steigend, ganze Batch-Ebene)
    strides=[2, 2, 2],      # Subsampling je Conv1d; Produkt = Gesamt-Faktor
    frontend_kernel=3,
    frontend_channels=0,    # 0 = d_model
    pos="rope",             # "rope" | "none"
    attn_impl="auto",       # "sdpa" | "manual" | "auto" (manual bis auto_T Frames, darüber sdpa)
    attn_auto_T=256,
    fp32_residual=False,    # Residual-Strom in fp32 halten (genauer, langsamer)
    conv_norm="layer",      # "layer" | "batch" | "none"
    inter_ctc_layer=0,      # 0 = aus; sonst nach diesem Block (1-basiert)
    inter_ctc_feedback=False,
    vocab_size=512,
)


_POOL_SIZE = 1 << 24
_POOLS: dict[tuple, torch.Tensor] = {}


class FastDropout(nn.Module):
    """Dropout über einen vorberechneten Masken-Pool mit zufälligem Offset.

    ``F.dropout`` (bernoulli_) kostet auf der CPU ~35 % der Schrittzeit; das Slicing eines Pools
    ~100x weniger. Masken sind nicht i.i.d. über Schritte hinweg, für Regularisierung reicht das.
    ``residual(x, y, alpha)`` = ``x + alpha * dropout(y)`` in einem fusionierten Durchgang (addcmul).
    """

    native = False  # True: F.dropout (z. B. unter torch.compile, wo der Kernel fusioniert wird)

    def __init__(self, p: float):
        super().__init__()
        self.p = float(p)

    def _mask(self, y: torch.Tensor) -> torch.Tensor | None:
        n = y.numel()
        if self.native or n > _POOL_SIZE // 2:
            return None
        key = (y.dtype, self.p)
        pool = _POOLS.get(key)
        if pool is None:
            g = torch.Generator().manual_seed(1234)
            pool = ((torch.rand(_POOL_SIZE, generator=g) >= self.p).to(y.dtype) / (1.0 - self.p))
            _POOLS[key] = pool
        off = int(torch.randint(0, _POOL_SIZE - n, ()))
        return pool[off:off + n].view(y.shape)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        if not self.training or self.p <= 0.0:
            return x
        m = self._mask(x)
        return F.dropout(x, self.p, True) if m is None else x * m

    def residual(self, x: torch.Tensor, y: torch.Tensor, alpha: float = 1.0) -> torch.Tensor:
        if y.dtype != x.dtype:
            y = y.to(x.dtype)
        if self.training and self.p > 0.0:
            m = self._mask(y)
            if m is None:
                return torch.add(x, F.dropout(y, self.p, True), alpha=alpha)
            return torch.addcmul(x, y, m, value=alpha)
        return torch.add(x, y, alpha=alpha)


def _model_cfg(cfg: dict) -> dict:
    """Akzeptiert Vollkonfig ({"model": {...}}) oder nur den Modellteil."""
    if isinstance(cfg.get("model"), dict):
        cfg = cfg["model"]
    out = dict(DEFAULT_MODEL_CFG)
    out.update({k: v for k, v in cfg.items() if k in DEFAULT_MODEL_CFG})
    out["strides"] = [int(s) for s in out["strides"]]
    return out


def out_lengths(x_len: torch.Tensor, strides: list[int]) -> torch.Tensor:
    """Ausgabelänge des Frontends (Kernel ungerade, Padding k//2: ceil(L/s) je Stufe)."""
    for s in strides:
        x_len = (x_len - 1) // s + 1
    return x_len


def length_mask(lengths: torch.Tensor, max_len: int) -> torch.Tensor:
    return torch.arange(max_len, device=lengths.device)[None, :] < lengths[:, None]


class Subsampling(nn.Module):
    def __init__(self, n_mels: int, d_model: int, strides: list[int], kernel: int, channels: int, dropout: float):
        super().__init__()
        assert kernel % 2 == 1
        self.strides = list(strides)
        convs = []
        c_in = n_mels
        for s in strides:
            convs.append(nn.Conv1d(c_in, channels, kernel, stride=s, padding=kernel // 2))
            c_in = channels
        self.convs = nn.ModuleList(convs)
        self.proj = nn.Linear(channels, d_model)
        self.drop = FastDropout(dropout)

    def forward(self, x: torch.Tensor, x_len: torch.Tensor):
        x = x.transpose(1, 2)  # [B, mel, T]
        cur = x_len
        x = x * length_mask(cur, x.size(-1))[:, None, :].to(x.dtype)
        for conv, s in zip(self.convs, self.strides):
            x = F.silu(conv(x))
            cur = (cur - 1) // s + 1
            x = x * length_mask(cur, x.size(-1))[:, None, :].to(x.dtype)
        x = self.proj(x.transpose(1, 2))
        return self.drop(x), cur


class FeedForward(nn.Module):
    def __init__(self, d: int, mult: int):
        super().__init__()
        self.w1 = nn.Linear(d, d * mult)
        self.w2 = nn.Linear(d * mult, d)

    def forward(self, x):
        return self.w2(F.silu(self.w1(x)))


def _rope_tables(T: int, dh: int, device, base: float = 10000.0):
    inv = 1.0 / (base ** (torch.arange(0, dh, 2, device=device, dtype=torch.float32) / dh))
    ang = torch.arange(T, device=device, dtype=torch.float32)[:, None] * inv[None, :]  # [T, dh/2]
    ang = torch.cat([ang, ang], dim=-1)
    return ang.cos(), ang.sin()  # [T, dh]


def _apply_rope(x: torch.Tensor, cos: torch.Tensor, sin: torch.Tensor) -> torch.Tensor:
    h = x.shape[-1] // 2
    rot = torch.cat([-x[..., h:], x[..., :h]], dim=-1)
    return x * cos + rot * sin


class SelfAttention(nn.Module):
    def __init__(self, d: int, heads: int, attn_dropout: float, impl: str = "auto", auto_T: int = 256):
        super().__init__()
        assert d % heads == 0
        self.impl, self.auto_T = impl, auto_T
        self.h, self.dh = heads, d // heads
        self.qkv = nn.Linear(d, 3 * d)
        self.out = nn.Linear(d, d)
        self.attn_drop = attn_dropout

    def forward(self, x, attn_mask, rope):
        B, T, _ = x.shape
        q, k, v = self.qkv(x).view(B, T, 3, self.h, self.dh).permute(2, 0, 3, 1, 4)
        if rope is not None:
            cos, sin = rope
            q = _apply_rope(q, cos.to(q.dtype), sin.to(q.dtype))
            k = _apply_rope(k, cos.to(k.dtype), sin.to(k.dtype))
        if self.impl == "manual" or (self.impl == "auto" and T <= self.auto_T):
            # kurze Sequenzen: explizite bmm-Variante ist auf der CPU schneller als der Flash-Kernel
            a = torch.matmul(q * (self.dh ** -0.5), k.transpose(-1, -2)).masked_fill(~attn_mask, float("-inf"))
            a = F.softmax(a, dim=-1)
            if self.training and self.attn_drop > 0:
                a = F.dropout(a, self.attn_drop, True)
            o = torch.matmul(a, v)
        else:
            o = F.scaled_dot_product_attention(
                q, k, v, attn_mask=attn_mask, dropout_p=self.attn_drop if self.training else 0.0
            )
        return self.out(o.transpose(1, 2).reshape(B, T, -1))


class MaskedBatchNorm1d(nn.Module):
    """BatchNorm über [B, C, T], Statistiken nur über gültige Frames (Padding-korrekt)."""

    def __init__(self, c: int, momentum: float = 0.1, eps: float = 1e-5):
        super().__init__()
        self.weight = nn.Parameter(torch.ones(c))
        self.bias = nn.Parameter(torch.zeros(c))
        self.register_buffer("running_mean", torch.zeros(c))
        self.register_buffer("running_var", torch.ones(c))
        self.momentum, self.eps = momentum, eps

    def forward(self, x, mask):  # x [B,C,T], mask [B,1,T] (float, 0/1)
        if self.training:
            xf = x.float()
            n = mask.sum().clamp(min=1.0)
            mean = (xf * mask).sum((0, 2)) / n
            var = (((xf - mean[None, :, None]) ** 2) * mask).sum((0, 2)) / n
            with torch.no_grad():
                self.running_mean.lerp_(mean.detach(), self.momentum)
                self.running_var.lerp_(var.detach(), self.momentum)
        else:
            mean, var = self.running_mean, self.running_var
        scale = self.weight * torch.rsqrt(var + self.eps)
        shift = self.bias - mean * scale
        return (x * scale[None, :, None].to(x.dtype) + shift[None, :, None].to(x.dtype))


class ConvModule(nn.Module):
    def __init__(self, d: int, kernel: int, norm: str):
        super().__init__()
        assert kernel % 2 == 1
        self.pw1 = nn.Linear(d, 2 * d)
        self.dw = nn.Conv1d(d, d, kernel, padding=kernel // 2, groups=d)
        self.norm_kind = norm
        if norm == "layer":
            self.norm = nn.LayerNorm(d)
        elif norm == "batch":
            self.norm = MaskedBatchNorm1d(d)
        elif norm == "none":
            self.norm = None
        else:
            raise ValueError(f"conv_norm: {norm}")
        self.pw2 = nn.Linear(d, d)

    def forward(self, x, mask_bt):  # x [B,T,d], mask_bt [B,T] bool
        y = F.glu(self.pw1(x), dim=-1)
        y = y * mask_bt.unsqueeze(-1).to(y.dtype)           # Padding = 0, wie implizites Conv-Padding
        y = self.dw(y.transpose(1, 2))                      # [B,d,T]
        if self.norm_kind == "layer":
            y = self.norm(y.transpose(1, 2)).transpose(1, 2)
        elif self.norm_kind == "batch":
            y = self.norm(y, mask_bt[:, None, :].to(y.dtype))
        y = F.silu(y).transpose(1, 2)
        return self.pw2(y)


class ConformerBlock(nn.Module):
    def __init__(self, c: dict):
        super().__init__()
        d = c["d_model"]
        self.ln_ff1 = nn.LayerNorm(d)
        self.ff1 = FeedForward(d, c["ffn_mult"])
        self.ln_att = nn.LayerNorm(d)
        self.att = SelfAttention(d, c["n_heads"], c["attn_dropout"], c["attn_impl"], c["attn_auto_T"])
        self.ln_conv = nn.LayerNorm(d)
        self.conv = ConvModule(d, c["conv_kernel"], c["conv_norm"])
        self.ln_ff2 = nn.LayerNorm(d)
        self.ff2 = FeedForward(d, c["ffn_mult"])
        self.drop = FastDropout(c["dropout"])

    def forward(self, x, mask_bt, attn_mask, rope):
        r = self.drop.residual
        x = r(x, self.ff1(self.ln_ff1(x)), 0.5)
        x = r(x, self.att(self.ln_att(x), attn_mask, rope))
        x = r(x, self.conv(self.ln_conv(x), mask_bt))
        x = r(x, self.ff2(self.ln_ff2(x)), 0.5)
        return x


class ConformerCTC(nn.Module):
    def __init__(self, cfg: dict):
        super().__init__()
        c = _model_cfg(cfg)
        self.cfg = c
        d = c["d_model"]
        self.vocab_size = int(c["vocab_size"])
        self.strides = c["strides"]
        self.subsampling = int(math.prod(self.strides))
        self.frontend = Subsampling(
            c["n_mels"], d, self.strides, c["frontend_kernel"], c["frontend_channels"] or d, c["dropout"]
        )
        self.blocks = nn.ModuleList([ConformerBlock(c) for _ in range(c["n_layers"])])
        self.final_ln = nn.LayerNorm(d)
        self.head = nn.Linear(d, self.vocab_size)
        self.inter_layer = int(c["inter_ctc_layer"])
        if self.inter_layer:
            assert 1 <= self.inter_layer < c["n_layers"]
            self.inter_ln = nn.LayerNorm(d)
            self.inter_head = nn.Linear(d, self.vocab_size)
            self.inter_feedback = bool(c["inter_ctc_feedback"])
            if self.inter_feedback:
                self.inter_fb = nn.Linear(self.vocab_size, d)
        else:
            self.inter_feedback = False
        sd = float(c["stochastic_depth"])
        n = c["n_layers"]
        self.drop_probs = [sd * (i + 1) / n for i in range(n)]
        self.rope_on = c["pos"] == "rope"
        self._init_weights()

    def _init_weights(self):
        for m in self.modules():
            if isinstance(m, nn.Linear):
                nn.init.xavier_uniform_(m.weight)
                nn.init.zeros_(m.bias)
        # leicht Blank-lastig starten: beschleunigt das Anlaufen von CTC
        with torch.no_grad():
            self.head.bias[0] = 1.0

    def out_lengths(self, x_len):
        return out_lengths(x_len, self.strides)

    def forward(self, x: torch.Tensor, x_len: torch.Tensor, return_aux: bool = False):
        h, out_len = self.frontend(x, x_len)
        B, T, _ = h.shape
        mask_bt = length_mask(out_len, T)
        h = h * mask_bt.unsqueeze(-1).to(h.dtype)
        if self.cfg["fp32_residual"]:
            h = h.float()
        attn_mask = mask_bt[:, None, None, :]
        rope = _rope_tables(T, self.cfg["d_model"] // self.cfg["n_heads"], h.device) if self.rope_on else None
        aux = {}
        for i, blk in enumerate(self.blocks):
            p = self.drop_probs[i]
            if self.training and p > 0 and torch.rand(()) < p:
                pass  # Layer-Drop: Block für diesen Schritt überspringen
            else:
                h = blk(h, mask_bt, attn_mask, rope)
            if self.inter_layer and i + 1 == self.inter_layer and (return_aux or self.inter_feedback):
                il = self.inter_head(self.inter_ln(h))
                aux["inter_logits"] = il
                if self.inter_feedback:
                    h = h + self.inter_fb(F.softmax(il.float(), dim=-1).to(h.dtype))
        logits = self.head(self.final_ln(h))
        if return_aux:
            return logits, out_len, aux
        return logits, out_len


def ctc_loss_sum(logits: torch.Tensor, out_len: torch.Tensor, targets: torch.Tensor, tgt_len: torch.Tensor) -> torch.Tensor:
    """CTC-Summe über den Batch in fp32 (Blank=0). ``targets`` flach [Σ tgt_len]."""
    logp = F.log_softmax(logits.float(), dim=-1).transpose(0, 1)  # [T,B,V]
    return F.ctc_loss(logp, targets, out_len, tgt_len, blank=0, reduction="sum", zero_infinity=True)


def build_model(cfg: dict) -> nn.Module:
    return ConformerCTC(cfg)


def count_params(model: nn.Module) -> int:
    return sum(p.numel() for p in model.parameters())


def load_inference(path, device: str | torch.device = "cpu", dtype: torch.dtype = torch.float32):
    """Lädt einen (Trainings- oder Export-)Checkpoint -> (model.eval(), meta)."""
    ck = torch.load(path, map_location="cpu", weights_only=False)
    model = build_model(ck["config"])
    sd = {k: (v.float() if v.is_floating_point() else v) for k, v in ck["state_dict"].items()}
    model.load_state_dict(sd)
    model.to(device=device, dtype=dtype).eval()
    meta = dict(ck.get("meta", {}))
    meta.setdefault("vocab_size", model.vocab_size)
    meta.setdefault("subsampling", model.subsampling)
    return model, meta
