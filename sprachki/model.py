"""Akustikmodell: Text + Stimme + Emotion -> Mel-Spektrogramm.

Aufbau (angelehnt an Matcha-TTS, stark verkleinert für schwache Rechner):
  * TextEncoder (Transformer mit RoPE) sagt einen groben Mel-Verlauf je Phonem voraus
  * DurationPredictor sagt die Dauer je Phonem voraus (Ausrichtung im Training per Monotonic Alignment Search)
  * Decoder (ConvNeXt + Transformer) verfeinert per Conditional Flow Matching in wenigen Schritten
  * SpeakerEncoder berechnet aus einer Referenzaufnahme einen Stimmvektor (-> Stimm-Klonen)
"""
import math
from dataclasses import dataclass, asdict

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F


@dataclass
class Config:
    n_sym: int = 160
    n_emo: int = 8
    n_lang: int = 0  # 0 = einsprachiges Modell ohne Sprach-Embedding
    n_mels: int = 100
    d_enc: int = 192
    enc_layers: int = 6
    enc_ffn: int = 768
    d_dec: int = 256
    dec_stages: int = 4
    d_spk: int = 192
    d_cond: int = 192
    heads: int = 4
    dropout: float = 0.1
    sigma_min: float = 1e-4
    mel_mean: float = 0.0
    mel_std: float = 1.0
    len_scale: float = 1.0  # Kalibrierung der Sprechdauer (beim Export bestimmt)
    distilliert: int = 0  # > 0: Decoder auf so viele Euler-Schritte destilliert (Führung eingebaut)
    cfg_drop: float = 0.0  # Anteil der Trainingsbeispiele ohne Text/Stimme am Decoder (ermöglicht Führung beim Sprechen)

    def to_dict(self):
        return asdict(self)


def seq_mask(lengths, max_len=None):
    max_len = max_len or int(lengths.max())
    return torch.arange(max_len, device=lengths.device)[None, :] < lengths[:, None]


# ---------------------------------------------------------------- Bausteine
def rope(x):
    """Rotary Position Embedding auf (B, H, T, D)."""
    d = x.shape[-1]
    t = torch.arange(x.shape[-2], device=x.device, dtype=x.dtype)
    inv = 1.0 / (10000 ** (torch.arange(0, d, 2, device=x.device, dtype=x.dtype) / d))
    ang = t[:, None] * inv[None, :]
    cos, sin = ang.cos(), ang.sin()
    x1, x2 = x[..., 0::2], x[..., 1::2]
    return torch.stack([x1 * cos - x2 * sin, x1 * sin + x2 * cos], dim=-1).flatten(-2)


class Attention(nn.Module):
    def __init__(self, dim, heads, band=0):
        super().__init__()
        self.h = heads
        self.band = band  # >0: nur Nachbarn im Abstand <= band (gleich in Training und Synthese, beliebige Länge)
        self.qkv = nn.Linear(dim, dim * 3)
        self.out = nn.Linear(dim, dim)

    def forward(self, x, mask=None):  # x (B,T,D), mask (B,T) bool
        B, T, D = x.shape
        q, k, v = self.qkv(x).view(B, T, 3, self.h, D // self.h).permute(2, 0, 3, 1, 4)
        q, k = rope(q), rope(k)
        att = (q @ k.transpose(-1, -2)) / math.sqrt(D // self.h)
        if mask is not None:
            att = att.masked_fill(~mask[:, None, None, :], -1e4)
        if self.band:
            i = torch.arange(T, device=x.device)
            att = att.masked_fill(((i[None, :] - i[:, None]).abs() > self.band)[None, None], -1e4)
        y = att.softmax(-1) @ v
        return self.out(y.transpose(1, 2).reshape(B, T, D))


class EncBlock(nn.Module):
    def __init__(self, dim, heads, ffn, p):
        super().__init__()
        self.n1, self.n2 = nn.LayerNorm(dim), nn.LayerNorm(dim)
        self.att = Attention(dim, heads)
        self.c1 = nn.Conv1d(dim, ffn, 3, padding=1)
        self.c2 = nn.Conv1d(ffn, dim, 3, padding=1)
        self.drop = nn.Dropout(p)

    def forward(self, x, mask=None):
        m = 1.0 if mask is None else mask[..., None].to(x.dtype)
        x = x + self.drop(self.att(self.n1(x), mask))
        h = (self.n2(x) * m).transpose(1, 2)
        h = self.c2(F.gelu(self.c1(h)) * (m.transpose(1, 2) if mask is not None else 1.0))
        return (x + self.drop(h.transpose(1, 2))) * m


class TextEncoder(nn.Module):
    def __init__(self, c):
        super().__init__()
        self.emb = nn.Embedding(c.n_sym, c.d_enc)
        nn.init.normal_(self.emb.weight, 0.0, c.d_enc ** -0.5)
        self.cond = nn.Linear(c.d_cond, c.d_enc)
        self.blocks = nn.ModuleList([EncBlock(c.d_enc, c.heads, c.enc_ffn, c.dropout) for _ in range(c.enc_layers)])
        self.norm = nn.LayerNorm(c.d_enc)
        self.proj = nn.Linear(c.d_enc, c.n_mels)
        # Dauer-Vorhersage
        self.d_in = nn.Linear(c.d_cond, c.d_enc)
        self.d1 = nn.Conv1d(c.d_enc, c.d_enc, 3, padding=1)
        self.dn1 = nn.LayerNorm(c.d_enc)
        self.d2 = nn.Conv1d(c.d_enc, c.d_enc, 3, padding=1)
        self.dn2 = nn.LayerNorm(c.d_enc)
        self.d_out = nn.Linear(c.d_enc, 1)
        self.drop = nn.Dropout(c.dropout)
        self.scale = math.sqrt(c.d_enc)

    def forward(self, tokens, g, mask=None):
        """tokens (B,T), g (B,d_cond) -> mu (B,T,n_mels), logw (B,T)"""
        m = 1.0 if mask is None else mask[..., None].to(g.dtype)
        x = (self.emb(tokens) * self.scale + self.cond(g)[:, None, :]) * m
        for b in self.blocks:
            x = b(x, mask)
        x = self.norm(x) * m
        mu = self.proj(x) * m
        h = (x.detach() + self.d_in(g.detach())[:, None, :]) * m
        h = self.drop(self.dn1(F.relu(self.d1(h.transpose(1, 2))).transpose(1, 2))) * m
        h = self.drop(self.dn2(F.relu(self.d2(h.transpose(1, 2))).transpose(1, 2))) * m
        logw = self.d_out(h).squeeze(-1)
        return mu, logw


class CondConvNeXt(nn.Module):
    def __init__(self, dim, d_c):
        super().__init__()
        self.dw = nn.Conv1d(dim, dim, 7, padding=3, groups=dim)
        self.norm = nn.LayerNorm(dim)
        self.c = nn.Linear(d_c, dim)
        self.p1 = nn.Linear(dim, dim * 4)
        self.p2 = nn.Linear(dim * 4, dim)
        nn.init.zeros_(self.p2.weight)
        nn.init.zeros_(self.p2.bias)

    def forward(self, x, c, m):  # x (B,T,D), c (B,d_c)
        h = self.dw((x * m).transpose(1, 2)).transpose(1, 2)
        h = self.norm(h) + self.c(c)[:, None, :]
        return (x + self.p2(F.gelu(self.p1(h)))) * m


class DecAttn(nn.Module):
    def __init__(self, dim, heads, p):
        super().__init__()
        self.n1, self.n2 = nn.LayerNorm(dim), nn.LayerNorm(dim)
        self.att = Attention(dim, heads, band=128)
        self.f1 = nn.Linear(dim, dim * 2)
        self.f2 = nn.Linear(dim * 2, dim)
        self.drop = nn.Dropout(p)

    def forward(self, x, mask, m):
        x = x + self.drop(self.att(self.n1(x), mask))
        return (x + self.drop(self.f2(F.gelu(self.f1(self.n2(x)))))) * m


class Decoder(nn.Module):
    """Schätzt das Flow-Matching-Vektorfeld v(x_t, t | mu, Stimme, Emotion)."""

    def __init__(self, c):
        super().__init__()
        d = c.d_dec
        self.d = d
        self.inp = nn.Linear(c.n_mels * 2, d)
        self.t_mlp = nn.Sequential(nn.Linear(d, d * 2), nn.SiLU(), nn.Linear(d * 2, d))
        self.g = nn.Linear(c.d_cond, d)
        self.convs = nn.ModuleList([CondConvNeXt(d, d) for _ in range(c.dec_stages * 2)])
        self.atts = nn.ModuleList([DecAttn(d, c.heads, 0.0) for _ in range(c.dec_stages)])
        self.norm = nn.LayerNorm(d)
        self.out = nn.Linear(d, c.n_mels)

    def forward(self, x, mu, t, g, mask=None):
        """x, mu (B,n_mels,T); t (B,); g (B,d_cond) -> v (B,n_mels,T)"""
        m = 1.0 if mask is None else mask[..., None].to(x.dtype)
        half = self.d // 2
        f = torch.exp(-math.log(10000.0) * torch.arange(half, device=x.device, dtype=x.dtype) / (half - 1))
        te = t[:, None] * 1000.0 * f[None, :]
        c = self.t_mlp(torch.cat([te.sin(), te.cos()], -1)) + self.g(g)
        h = self.inp(torch.cat([x, mu], 1).transpose(1, 2)) * m
        for i, att in enumerate(self.atts):
            h = self.convs[2 * i](h, c, m)
            h = self.convs[2 * i + 1](h, c, m)
            h = att(h, mask, m)
        return (self.out(self.norm(h)) * m).transpose(1, 2)


class SpeakerEncoder(nn.Module):
    """Referenz-Mel (B,n_mels,T) -> normierter Stimmvektor (B,d_spk)."""

    def __init__(self, c):
        super().__init__()
        d = 256
        self.convs = nn.ModuleList([nn.Conv1d(c.n_mels if i == 0 else d, d, 5, padding=2) for i in range(4)])
        self.norms = nn.ModuleList([nn.LayerNorm(d) for _ in range(4)])
        self.att = nn.Sequential(nn.Linear(d, 128), nn.Tanh(), nn.Linear(128, 1))
        self.out = nn.Linear(d * 2, c.d_spk)

    def forward(self, mel, mask=None):
        h = mel
        mm = 1.0 if mask is None else mask[:, None, :].to(mel.dtype)
        for conv, norm in zip(self.convs, self.norms):
            h = norm(F.relu(conv(h * mm)).transpose(1, 2)).transpose(1, 2)
        h = h.transpose(1, 2)  # (B,T,d)
        a = self.att(h).squeeze(-1)
        if mask is not None:
            a = a.masked_fill(~mask, -1e4)
        w = a.softmax(-1)[..., None]
        mean = (h * w).sum(1)
        std = ((h - mean[:, None, :]) ** 2 * w).sum(1).clamp(min=1e-5).sqrt()
        return F.normalize(self.out(torch.cat([mean, std], -1)), dim=-1)


# ---------------------------------------------------------------- Ausrichtung
def maximum_path(logp, x_len, y_len):
    """Monotonic Alignment Search. logp (B,Tx,Ty) numpy -> Pfad (B,Tx,Ty) float32."""
    B, Tx, Ty = logp.shape
    neg = -1e9
    v = np.full((B, Tx), neg, dtype=np.float32)
    v[:, 0] = logp[:, :, 0][:, 0]
    diag = np.zeros((B, Tx, Ty), dtype=bool)  # True: kam von (i-1, j-1)
    for j in range(1, Ty):
        prev = np.concatenate([np.full((B, 1), neg, dtype=np.float32), v[:, :-1]], 1)
        d = prev > v
        diag[:, :, j] = d
        v = np.where(d, prev, v) + logp[:, :, j]
        v = np.maximum(v, neg)
    path = np.zeros((B, Tx, Ty), dtype=np.float32)
    idx = np.asarray(x_len) - 1
    ar = np.arange(B)
    y_len = np.asarray(y_len)
    for j in range(Ty - 1, -1, -1):
        act = j < y_len
        path[ar[act], idx[act], j] = 1.0
        dec = act & (idx > 0) & ((idx >= j) | diag[ar, idx, j])
        idx = idx - dec.astype(idx.dtype)
    return path


# ---------------------------------------------------------------- Gesamtmodell
class SprachKI(nn.Module):
    def __init__(self, cfg: Config):
        super().__init__()
        self.cfg = cfg
        self.emo = nn.Embedding(cfg.n_emo, cfg.d_cond)
        nn.init.normal_(self.emo.weight, 0.0, 0.1)
        self.spk_proj = nn.Linear(cfg.d_spk, cfg.d_cond)
        if cfg.n_lang:
            self.lang = nn.Embedding(cfg.n_lang, cfg.d_cond)
            nn.init.normal_(self.lang.weight, 0.0, 0.1)
        self.spk_enc = SpeakerEncoder(cfg)
        self.enc = TextEncoder(cfg)
        self.dec = Decoder(cfg)

    def norm(self, mel):
        return (mel - self.cfg.mel_mean) / self.cfg.mel_std

    def denorm(self, mel):
        return mel * self.cfg.mel_std + self.cfg.mel_mean

    def cond(self, spk, emo_vec, lang=None):
        g = self.spk_proj(spk) + emo_vec
        if self.cfg.n_lang and lang is not None:
            g = g + self.lang(lang)
        return g

    def loss(self, tokens, x_len, mel, y_len, ref, ref_len, emo, lang=None, crop=256, spk=None):
        """mel/ref roh (log-Mel). Liefert dur-, prior- und flow-Verlust."""
        c = self.cfg
        x_mask, y_mask = seq_mask(x_len, tokens.shape[1]), seq_mask(y_len, mel.shape[2])
        y = self.norm(mel) * y_mask[:, None, :]
        if spk is None:
            spk = self.spk_enc(self.norm(ref), seq_mask(ref_len, ref.shape[2]))
        g = self.cond(spk, self.emo(emo), lang)
        mu, logw = self.enc(tokens, g, x_mask)  # (B,Tx,M)
        amp = getattr(self, "amp", None)  # (Gerätetyp, dtype) oder None; gesetzt vom Training
        dt = tokens.device.type
        with torch.autocast(dt, enabled=False):
            mu, logw, g, y = mu.float(), logw.float(), g.float(), y.float()
            with torch.no_grad():
                # log N(y | mu, 1) je (Phonem, Rahmen)
                mu2 = (mu ** 2).sum(-1)[:, :, None]
                y2 = (y ** 2).sum(1)[:, None, :]
                logp = -0.5 * (mu2 + y2) + mu @ y
                amask = x_mask[:, :, None] & y_mask[:, None, :]
                logp = logp.masked_fill(~amask, -1e9)
                attn = torch.from_numpy(maximum_path(logp.cpu().numpy(), x_len.cpu().numpy(), y_len.cpu().numpy())).to(mu.device)
            dur = attn.sum(-1)
            dur_loss = (((logw - torch.log(dur.clamp(min=1e-8) + 1e-8).clamp(min=-3)) ** 2) * x_mask).sum() / x_mask.sum()
            mu_y = (attn.transpose(1, 2) @ mu).transpose(1, 2)  # (B,M,Ty)
            prior_loss = (0.5 * ((y - mu_y) ** 2) * y_mask[:, None, :]).sum() / (y_mask.sum() * c.n_mels)
            # Ausschnitt für den Decoder
            B, _, Ty = y.shape
            if Ty > crop:
                mx = (y_len - crop).clamp(min=0)
                off = (torch.rand(B, device=y.device) * (mx + 1).float()).long()
                ix = off[:, None] + torch.arange(crop, device=y.device)[None, :]
                ixm = ix[:, None, :].expand(-1, c.n_mels, -1)
                y_c, mu_c = y.gather(2, ixm), mu_y.gather(2, ixm)
                m_c = y_mask.gather(1, ix)
            else:
                y_c, mu_c, m_c = y, mu_y, y_mask
            t = torch.rand(B, device=y.device)
            x0 = torch.randn_like(y_c)
            tt = t[:, None, None]
            xt = (1 - (1 - c.sigma_min) * tt) * x0 + tt * y_c
            u = y_c - (1 - c.sigma_min) * x0
            g_d = g
            if self.training and c.cfg_drop > 0:
                # einen Teil ohne Text und Stimme lernen lassen: Grundlage für die Führung (classifier-free guidance)
                keep = (torch.rand(B, device=y.device) >= c.cfg_drop).float()
                mu_c, g_d = mu_c * keep[:, None, None], g * keep[:, None]
            with torch.autocast(dt, dtype=amp, enabled=amp is not None):
                v = self.dec(xt, mu_c, t, g_d, m_c)
            v = v.float()
            flow_loss = (((v - u) ** 2) * m_c[:, None, :]).sum() / (m_c.sum() * c.n_mels)
        return dur_loss, prior_loss, flow_loss, attn

    @torch.no_grad()
    def synthesize(self, tokens, spk, emo_vec, steps=6, temperature=0.667, speed=1.0, seed=0, lang=None):
        """Ein Satz: tokens (1,T) -> log-Mel (1,n_mels,frames)."""
        g = self.cond(spk, emo_vec, lang)
        mu, logw = self.enc(tokens, g)
        dur = torch.round(torch.exp(logw) * self.cfg.len_scale / speed).clamp(min=1, max=80).long()[0]
        dur[tokens[0] == 0] = torch.clamp(dur[tokens[0] == 0], max=40)
        mu_y = torch.repeat_interleave(mu[0], dur, dim=0).T[None]
        gen = torch.Generator().manual_seed(seed)
        x = torch.randn(mu_y.shape, generator=gen) * temperature
        for i in range(steps):
            t = torch.full((1,), i / steps)
            x = x + self.dec(x, mu_y, t, g) / steps
        return self.denorm(x)
