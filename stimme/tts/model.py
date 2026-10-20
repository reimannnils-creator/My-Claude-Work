"""FastSpeech2-artiges Akustikmodell: Phonem-IDs -> rohe Log-Mel (22,05 kHz, 80 Bänder).

Aufbau (Details und Begründungen in docs/TTS_MODELL.md):

* Symbol-Embedding + Sinus-Positionskodierung -> Encoder (FFT-Blöcke, Pre-LN: Self-Attention mit Padding-Maske
  + Conv1d-FFN).
* Varianz-Adaptor: Dauer-Prädiktor (log(1+Dauer in Frames) je Symbol, Satzzeichen/``<sp>`` bekommen gelernte Dauern),
  Längenregulierer (batch-fähig per ``searchsorted``/``gather``), danach auf Decoder-Rate reduziert
  (``reduction`` r Frames -> 1 Decoder-Schritt, Konkatenation + Linear). Pitch (log-F0, z-normalisiert, plus
  stimmhaft/stimmlos) und Energie (log, z-normalisiert) werden auf **Frame-Ebene** vorhergesagt (r Werte je
  Decoder-Schritt) und per Conv in die Sequenz eingebettet; Training mit Teacher-Forcing, Inferenz mit Vorhersage.
* Decoder (FFT-Blöcke bei Rate 1/r) -> Mel-Kopf (r*80) -> optionales leichtes Postnet (Residual-Convs).
* Alle Statistiken (Mel-Mittel/-Std, F0, Energie) liegen als Buffer im Modell; ``infer`` liefert **rohe** Log-Mel.

Checkpoint: ``{"config": {"model": {...}, ...}, "state_dict": ..., "meta": {...}}``; ``load_acoustic_model``
rekonstruiert das Modell nur aus ``config``.
"""
from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

PAD = 0

DEFAULT_MODEL_CFG: dict[str, Any] = dict(
    n_symbols=64,
    n_mels=80,
    d_model=256,
    n_heads=4,
    enc_layers=4,
    dec_layers=4,
    enc_ff=1024,
    dec_ff=1024,
    enc_kernel=5,
    dec_kernel=5,
    dropout=0.0,  # Dropout kostet auf der CPU viel (bernoulli_) und bringt bei diesem Datenumfang/Budget nichts
    reduction=2,  # Decoder-Schritt = r Mel-Frames
    dur_hidden=256,
    dur_layers=2,
    dur_kernel=3,
    dur_dropout=0.2,
    var_hidden=128,
    var_layers=2,
    var_kernel=3,
    var_dropout=0.1,
    postnet_layers=0,  # 0 = kein Postnet
    postnet_channels=128,
    postnet_kernel=5,
    pitch_log=True,  # Info für Daten/Eval: Pitch als ln(F0) z-normalisiert
    energy_log=True,
)


def model_cfg(cfg: dict | None) -> dict:
    """Modellteil einer (ggf. verschachtelten) Konfiguration mit Standardwerten."""
    if cfg is None:
        cfg = {}
    if "model" in cfg and isinstance(cfg["model"], dict):
        cfg = cfg["model"]
    out = dict(DEFAULT_MODEL_CFG)
    out.update({k: v for k, v in cfg.items() if k in DEFAULT_MODEL_CFG})
    return out


# --------------------------------------------------------------------------------------------------
# Bausteine
# --------------------------------------------------------------------------------------------------
def sinusoid(length: int, dim: int, device: torch.device | str = "cpu") -> torch.Tensor:
    """Sinus-Positionskodierung ``[length, dim]`` (float32)."""
    pos = torch.arange(length, dtype=torch.float32, device=device)[:, None]
    i = torch.arange(0, dim, 2, dtype=torch.float32, device=device)[None, :]
    ang = pos / torch.pow(torch.tensor(10000.0, device=device), i / dim)
    pe = torch.zeros(length, dim, device=device)
    pe[:, 0::2] = torch.sin(ang)
    pe[:, 1::2] = torch.cos(ang)[:, : dim // 2]
    return pe


def lengths_to_mask(lengths: torch.Tensor, max_len: int | None = None) -> torch.Tensor:
    """``[B]`` Längen -> ``bool[B, max_len]`` (True = gültig)."""
    if max_len is None:
        max_len = int(lengths.max().item()) if lengths.numel() else 0
    return torch.arange(max_len, device=lengths.device)[None, :] < lengths[:, None]


class FFTBlock(nn.Module):
    """Pre-LN-Transformer-Block: MHSA (Key-Padding-Bias) + Conv1d-FFN (Kernel k, dann 1x1).

    Pad-Positionen dürfen im Reststrom beliebige Werte haben: Attention ignoriert Pad-Keys (Bias), die einzige
    positionsübergreifende Faltung (conv1) sieht nur maskierte Eingaben, conv2 ist punktweise. Der Stapel maskiert am Ausgang.
    Eigene Attention statt SDPA-Maske: auf der CPU in bf16 spürbar schneller.
    """

    def __init__(self, d: int, heads: int, ff: int, kernel: int, dropout: float):
        super().__init__()
        assert d % heads == 0
        self.heads = heads
        self.scale = (d // heads) ** -0.5
        self.ln1 = nn.LayerNorm(d)
        self.qkv = nn.Linear(d, 3 * d)
        self.proj = nn.Linear(d, d)
        self.ln2 = nn.LayerNorm(d)
        self.conv1 = nn.Conv1d(d, ff, kernel, padding=kernel // 2)
        self.conv2 = nn.Conv1d(ff, d, 1)
        self.drop = nn.Dropout(dropout) if dropout > 0 else nn.Identity()

    def forward(self, x: torch.Tensor, m: torch.Tensor, bias: torch.Tensor) -> torch.Tensor:
        b, t, d = x.shape
        q, k, v = self.qkv(self.ln1(x)).view(b, t, 3, self.heads, d // self.heads).permute(2, 0, 3, 1, 4)
        s = (q @ k.transpose(-1, -2)) * self.scale + bias.to(q.dtype)
        a = torch.softmax(s, dim=-1) @ v
        x = x + self.drop(self.proj(a.transpose(1, 2).reshape(b, t, d)))
        h = F.relu(self.conv1((self.ln2(x) * m).transpose(1, 2)))
        return x + self.drop(self.conv2(h).transpose(1, 2))


class FFTStack(nn.Module):
    def __init__(self, n: int, d: int, heads: int, ff: int, kernel: int, dropout: float):
        super().__init__()
        self.blocks = nn.ModuleList([FFTBlock(d, heads, ff, kernel, dropout) for _ in range(n)])
        self.ln = nn.LayerNorm(d)

    def forward(self, x: torch.Tensor, valid: torch.Tensor) -> torch.Tensor:
        m = valid.unsqueeze(-1).to(x.dtype)
        bias = (~valid)[:, None, None, :].to(x.dtype) * -1e4
        x = x * m
        for blk in self.blocks:
            x = blk(x, m, bias)
        return self.ln(x) * m


def fp32_linear(lin: nn.Linear, x: torch.Tensor) -> torch.Tensor:
    """Linearer Kopf in fp32 (auch unter bf16-Autocast): die Ausgänge (Mel, Dauer, Pitch, Energie) behalten volle Genauigkeit."""
    with torch.autocast("cpu", enabled=False):
        return F.linear(x.float(), lin.weight.float(), None if lin.bias is None else lin.bias.float())


class ConvPredictor(nn.Module):
    """Conv1d(k)-ReLU-LN-Dropout-Stapel + Linear-Kopf; arbeitet kanalletzt ``[B, T, C]`` mit Pad-Maske."""

    def __init__(self, d_in: int, hidden: int, layers: int, kernel: int, d_out: int, dropout: float):
        super().__init__()
        self.convs = nn.ModuleList()
        self.lns = nn.ModuleList()
        c = d_in
        for _ in range(layers):
            self.convs.append(nn.Conv1d(c, hidden, kernel, padding=kernel // 2))
            self.lns.append(nn.LayerNorm(hidden))
            c = hidden
        self.drop = nn.Dropout(dropout)
        self.out = nn.Linear(c, d_out)

    def forward(self, x: torch.Tensor, valid: torch.Tensor) -> torch.Tensor:
        m = valid.unsqueeze(-1).to(x.dtype)
        x = x * m
        for conv, ln in zip(self.convs, self.lns):
            x = F.relu(conv(x.transpose(1, 2)).transpose(1, 2))
            x = self.drop(ln(x)) * m
        return fp32_linear(self.out, x) * m.float()


class Postnet(nn.Module):
    """Leichtes Residual-Postnet auf voller Frame-Rate (Conv-Tanh-Stapel, letzte Schicht linear)."""

    def __init__(self, n_mels: int, channels: int, layers: int, kernel: int):
        super().__init__()
        convs = []
        c = n_mels
        for i in range(layers):
            c_out = n_mels if i == layers - 1 else channels
            convs.append(nn.Conv1d(c, c_out, kernel, padding=kernel // 2))
            c = c_out
        self.convs = nn.ModuleList(convs)

    def forward(self, mel: torch.Tensor, valid: torch.Tensor) -> torch.Tensor:
        m = valid.unsqueeze(1).to(mel.dtype)
        x = mel.transpose(1, 2) * m
        for i, conv in enumerate(self.convs):
            x = conv(x)
            if i < len(self.convs) - 1:
                x = torch.tanh(x)
            x = x * m
        return mel + x.transpose(1, 2)


# --------------------------------------------------------------------------------------------------
# Längenregulierer
# --------------------------------------------------------------------------------------------------
def expand_index(dur: torch.Tensor, multiple: int = 1) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
    """Frame -> Symbolindex: ``idx [B, T]`` (Symbol je Frame), ``valid bool[B, T]``, ``t [B, T]`` (Frame-Nummer)."""
    b, n = dur.shape
    cum = dur.cumsum(1)
    total = cum[:, -1]
    t_max = int(total.max().item()) if b else 0
    t_max = max(multiple, -(-t_max // multiple) * multiple)
    t = torch.arange(t_max, device=dur.device)[None, :].expand(b, t_max).contiguous()
    idx = torch.searchsorted(cum.contiguous(), t, right=True).clamp_(max=n - 1)
    return idx, t < total[:, None], t


def length_regulate(x: torch.Tensor, dur: torch.Tensor, multiple: int = 1) -> tuple[torch.Tensor, torch.Tensor]:
    """Wiederholt ``x[b, i]`` genau ``dur[b, i]``-mal (batch-fähig, ohne Python-Schleife).

    ``x`` ``[B, N, D]``, ``dur`` ``int64[B, N]`` (Pad = 0). Rückgabe: ``(out [B, T, D], frame_valid bool[B, T])`` mit
    ``T = max(sum(dur))`` aufgerundet auf ein Vielfaches von ``multiple``; Pad-Frames sind null. Gradienten laufen zu ``x``.
    """
    idx, valid, _ = expand_index(dur, multiple)
    b, t_max = idx.shape
    out = x.gather(1, idx.unsqueeze(-1).expand(b, t_max, x.shape[2])) * valid.unsqueeze(-1).to(x.dtype)
    return out, valid


N_POS = 4  # Anzahl Positionsmerkmale je Frame


def position_features(dur: torch.Tensor, multiple: int = 1) -> torch.Tensor:
    """Frame-Merkmale ``[B, T, 4]`` zur Position im Symbol: relative Position, log-Dauer, Frames seit Beginn/bis Ende (je auf 8 begrenzt).

    Der Decoder sieht sonst nur wiederholte Symbolvektoren und könnte lange Laute nicht von kurzen unterscheiden (Anlaut/Auslaut).
    """
    idx, valid, t = expand_index(dur, multiple)
    cum = dur.cumsum(1)
    start = (cum - dur).gather(1, idx)
    d = dur.gather(1, idx).clamp_min(1)
    k = (t - start).clamp_min(0)
    feats = torch.stack([(k + 0.5) / d, torch.log1p(d.float()) / 3.0, k.clamp(max=8) / 8.0, (d - 1 - k).clamp(0, 8) / 8.0], dim=-1)
    return feats.float() * valid.unsqueeze(-1)


def round_durations(dur_float: torch.Tensor, token_valid: torch.Tensor) -> torch.Tensor:
    """Gleitkomma-Dauern -> ganze Frames über kumulatives Runden (Gesamtlänge/Rhythmus bleiben erhalten)."""
    d = dur_float * token_valid.to(dur_float.dtype)
    ends = torch.round(d.cumsum(1)).long()
    starts = torch.cat([torch.zeros_like(ends[:, :1]), ends[:, :-1]], dim=1)
    return (ends - starts).clamp_min(0) * token_valid.long()


def smooth_noise(n: int, std: float, width: int, generator: torch.Generator | None = None) -> torch.Tensor:
    """Zeitlich geglättetes Gauß-Rauschen ``[n]`` mit Standardabweichung ``std`` (Hann-Glättung über ``width`` Frames)."""
    if std <= 0 or n <= 0:
        return torch.zeros(n)
    w = torch.hann_window(max(3, width), periodic=False)
    w = w / w.pow(2).sum().sqrt()  # Rauschvarianz bleibt 1
    z = torch.randn(n + len(w) - 1, generator=generator)
    return F.conv1d(z[None, None], w[None, None])[0, 0] * std


# --------------------------------------------------------------------------------------------------
# Akustikmodell
# --------------------------------------------------------------------------------------------------
class AcousticModel(nn.Module):
    def __init__(self, cfg: dict | None = None):
        super().__init__()
        c = model_cfg(cfg)
        self.cfg = c
        d, r = c["d_model"], c["reduction"]
        self.d_model, self.r, self.n_mels = d, r, c["n_mels"]
        self.embed = nn.Embedding(c["n_symbols"], d, padding_idx=PAD)
        self.encoder = FFTStack(c["enc_layers"], d, c["n_heads"], c["enc_ff"], c["enc_kernel"], c["dropout"])
        self.dur_pred = ConvPredictor(d, c["dur_hidden"], c["dur_layers"], c["dur_kernel"], 1, c["dur_dropout"])
        self.merge = nn.Linear(r * (d + N_POS), d)
        self.pitch_pred = ConvPredictor(d, c["var_hidden"], c["var_layers"], c["var_kernel"], 2 * r, c["var_dropout"])
        self.energy_pred = ConvPredictor(d, c["var_hidden"], c["var_layers"], c["var_kernel"], r, c["var_dropout"])
        self.pitch_emb = nn.Conv1d(2 * r, d, 3, padding=1)
        self.energy_emb = nn.Conv1d(r, d, 3, padding=1)
        self.decoder = FFTStack(c["dec_layers"], d, c["n_heads"], c["dec_ff"], c["dec_kernel"], c["dropout"])
        self.mel_out = nn.Linear(d, r * c["n_mels"])
        self.postnet = (
            Postnet(c["n_mels"], c["postnet_channels"], c["postnet_layers"], c["postnet_kernel"])
            if c["postnet_layers"] > 0
            else None
        )
        n = c["n_mels"]
        self.register_buffer("mel_mean", torch.zeros(n))
        self.register_buffer("mel_std", torch.ones(n))
        self.register_buffer("stats", torch.tensor([0.0, 1.0, 0.0, 1.0]))  # f0_mean, f0_std, energy_mean, energy_std
        self.meta: dict = {}
        self.dur_pred.out.bias.data.fill_(math.log1p(4.7))  # Start bei der mittleren Dauer (~4,7 Frames je Symbol)

    # -- Statistiken -------------------------------------------------------------------------------
    def set_stats(self, mel_mean, mel_std, f0_mean: float, f0_std: float, energy_mean: float, energy_std: float) -> None:
        self.mel_mean.copy_(torch.as_tensor(np.asarray(mel_mean), dtype=torch.float32))
        self.mel_std.copy_(torch.as_tensor(np.asarray(mel_std), dtype=torch.float32).clamp_min(1e-3))
        self.stats.copy_(torch.tensor([f0_mean, max(f0_std, 1e-3), energy_mean, max(energy_std, 1e-3)], dtype=torch.float32))

    @property
    def f0_std(self) -> float:
        return float(self.stats[1])

    # -- Teile -------------------------------------------------------------------------------------
    def encode(self, ids: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        valid = ids != PAD
        x = self.embed(ids) + sinusoid(ids.shape[1], self.d_model, ids.device)[None]
        return self.encoder(x, valid), valid

    def _reduce(self, h: torch.Tensor, frame_valid: torch.Tensor, pos: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        """r Frames -> 1 Decoder-Schritt: Konkatenation (Symbolvektor + Positionsmerkmale je Frame) + Linear."""
        b, t, d = h.shape
        r = self.r
        dec_valid = frame_valid.view(b, t // r, r)[:, :, 0]
        x = torch.cat([h, pos.to(h.dtype)], dim=-1).reshape(b, t // r, r * (d + N_POS))
        hd = self.merge(x)
        return hd * dec_valid.unsqueeze(-1).to(hd.dtype), dec_valid

    @staticmethod
    def _to_steps(x: torch.Tensor, t: int, r: int) -> torch.Tensor:
        """``[B, T0]`` -> ``[B, T/r, r]`` (auf T mit Nullen aufgefüllt/gekürzt)."""
        if x.shape[1] < t:
            x = F.pad(x, (0, t - x.shape[1]))
        return x[:, :t].reshape(x.shape[0], t // r, r)

    def decode(
        self,
        hd: torch.Tensor,
        dec_valid: torch.Tensor,
        pitch: torch.Tensor,
        voiced: torch.Tensor,
        energy: torch.Tensor,
    ) -> torch.Tensor:
        """Pitch/Stimmhaft/Energie ``[B, T/r, r]`` einbetten, Decoder, Mel-Kopf -> normierte Mel ``[B, T, n_mels]``."""
        b, ts, _ = hd.shape
        pv = torch.cat([pitch * voiced, voiced], dim=-1).transpose(1, 2).to(hd.dtype)
        x = hd + self.pitch_emb(pv).transpose(1, 2) + self.energy_emb(energy.transpose(1, 2).to(hd.dtype)).transpose(1, 2)
        x = x + sinusoid(ts, self.d_model, hd.device)[None]
        x = self.decoder(x, dec_valid)
        return fp32_linear(self.mel_out, x).reshape(b, ts * self.r, self.n_mels)

    # -- Training / Evaluation mit gegebenen Dauern ------------------------------------------------
    def forward(
        self,
        ids: torch.Tensor,
        dur: torch.Tensor,
        f0: torch.Tensor | None = None,
        voiced: torch.Tensor | None = None,
        energy: torch.Tensor | None = None,
        teacher_forcing: bool = True,
    ) -> dict[str, torch.Tensor]:
        """Vorwärtslauf mit vorgegebenen Dauern ``dur`` (Frames, ``[B, N]``).

        ``teacher_forcing=True``: Pitch/Energie aus ``f0``/``voiced``/``energy`` (normiert, ``[B, T]``); sonst Vorhersage.
        Rückgabe (alles normiert): ``mel [B,T,n_mels]`` (T = aufgerundet auf Vielfaches von r), ``mel_post``,
        ``log_dur [B,N]``, ``pitch/voiced_logit/energy [B,T/r,r]``, ``frame_valid [B,T]``, ``token_valid [B,N]``.
        """
        enc, tok_valid = self.encode(ids)
        log_dur = self.dur_pred(enc, tok_valid).squeeze(-1)
        h, frame_valid = length_regulate(enc, dur, self.r)
        hd, dec_valid = self._reduce(h, frame_valid, position_features(dur, self.r))
        t, r = h.shape[1], self.r
        p_out = self.pitch_pred(hd, dec_valid)
        p_pred, v_logit = p_out[..., :r], p_out[..., r:]
        e_pred = self.energy_pred(hd, dec_valid)
        if teacher_forcing:
            assert f0 is not None and voiced is not None and energy is not None
            fm = frame_valid.view(frame_valid.shape[0], t // r, r).to(p_pred.dtype)
            p_in, v_in, e_in = (self._to_steps(x, t, r).to(p_pred.dtype) * fm for x in (f0, voiced, energy))
        else:
            v_in = (v_logit.detach() > 0).to(p_pred.dtype)
            p_in, e_in = p_pred.detach(), e_pred.detach()
        mel = self.decode(hd, dec_valid, p_in, v_in, e_in)
        out = dict(mel=mel, log_dur=log_dur, pitch=p_pred, voiced_logit=v_logit, energy=e_pred,
                   frame_valid=frame_valid, token_valid=tok_valid, dec_valid=dec_valid)
        out["mel_post"] = self.postnet(mel, frame_valid) if self.postnet is not None else mel
        return out

    # -- Inferenz ----------------------------------------------------------------------------------
    @torch.inference_mode()
    def infer(
        self,
        ids: torch.Tensor,
        speed: float = 1.0,
        pitch_shift: float = 0.0,
        durations: torch.Tensor | None = None,
        dur_noise: float = 0.0,
        pitch_noise: float = 0.0,
        energy_noise: float = 0.0,
        noise_width: int = 16,
        seed: int | None = None,
        return_aux: bool = False,
        pitch_scale: float = 1.0,
        energy_scale: float = 1.0,
    ):
        """``ids`` ``LongTensor[1, N]`` (= ``wrap_ids(text_to_ids(text))``) -> rohe Log-Mel ``[T, n_mels]`` (denormalisiert).

        ``speed`` > 1 = schneller (Dauern / speed, kumulativ gerundet); ``pitch_shift`` in Halbtönen (auf stimmhaften Frames);
        ``durations`` (``[1, N]`` Frames) überschreibt den Dauer-Prädiktor; ``*_noise`` = Standardabweichung eines zeitlich
        geglätteten Rauschens (Dauer in ln-Einheiten, Pitch/Energie in z-Einheiten) für lebendigere Prosodie (Standard 0).
        Mit ``return_aux=True`` zusätzlich ein Dict (``durations``, ``f0_hz`` [T], ``voiced`` [T], ``energy`` [T] normiert).
        """
        was_training = self.training
        self.eval()
        try:
            gen = torch.Generator().manual_seed(seed) if seed is not None else None
            if ids.dim() == 1:
                ids = ids[None]
            ids = ids.to(self.mel_mean.device)
            enc, tok_valid = self.encode(ids)
            if durations is None:
                log_dur = self.dur_pred(enc, tok_valid).squeeze(-1).float()
                if dur_noise > 0:
                    log_dur = log_dur + smooth_noise(log_dur.shape[1], dur_noise, 5, gen).to(log_dur.device)[None]
                d_float = torch.expm1(log_dur).clamp_min(0.0) / max(speed, 1e-3)
                dur = round_durations(d_float, tok_valid)
            else:
                dur = durations.to(ids.device).long() * tok_valid.long()
            if int(dur.sum()) < 2:  # degenerierte Eingabe: wenigstens 2 Frames
                dur = torch.where(tok_valid, torch.ones_like(dur), torch.zeros_like(dur))
            h, frame_valid = length_regulate(enc, dur, self.r)
            hd, dec_valid = self._reduce(h, frame_valid, position_features(dur, self.r))
            r = self.r
            p_out = self.pitch_pred(hd, dec_valid).float()
            p_pred, v_logit = p_out[..., :r], p_out[..., r:]
            e_pred = self.energy_pred(hd, dec_valid).float()
            voiced = (v_logit > 0).float()
            t = h.shape[1]
            if pitch_noise > 0:
                p_pred = p_pred + smooth_noise(t, pitch_noise, noise_width, gen).view(1, t // r, r)
            if energy_noise > 0:
                e_pred = e_pred + smooth_noise(t, energy_noise, noise_width, gen).view(1, t // r, r)
            if pitch_scale != 1.0 and float(voiced.sum()) > 0:  # Tonhöhenverlauf um den stimmhaften Mittelwert dehnen (gegen Monotonie)
                m = (p_pred * voiced).sum() / voiced.sum()
                p_pred = m + (p_pred - m) * pitch_scale
            if energy_scale != 1.0:  # Lautstärkekontrast zwischen betonten/unbetonten Stellen
                e_pred = e_pred.mean() + (e_pred - e_pred.mean()) * energy_scale
            if pitch_shift:
                p_pred = p_pred + (pitch_shift * math.log(2.0) / 12.0) / self.f0_std
            mel = self.decode(hd, dec_valid, p_pred, voiced, e_pred).float()
            if self.postnet is not None:
                mel = self.postnet(mel, frame_valid)
            n_frames = int(dur.sum())
            raw = mel[0, :n_frames] * self.mel_std + self.mel_mean
            if not return_aux:
                return raw
            f0n = (p_pred * voiced).reshape(-1)[:n_frames]
            v = voiced.reshape(-1)[:n_frames]
            f0_hz = torch.exp(f0n * self.stats[1] + self.stats[0]) * v
            aux = dict(durations=dur[0].cpu(), f0_hz=f0_hz.cpu(), voiced=v.cpu(),
                       energy=e_pred.reshape(-1)[:n_frames].cpu(), speed=speed)
            return raw, aux
        finally:
            self.train(was_training)


# --------------------------------------------------------------------------------------------------
# Verlust
# --------------------------------------------------------------------------------------------------
def mel_bin_weights(mel_std: torch.Tensor, mode: str = "raw") -> torch.Tensor:
    """Bandgewichte für den L1 auf normierten Mels: ``raw`` = L1 im rohen Log-Mel-Raum (relativ zur mittleren Std),
    ``norm`` = gleichgewichtet im z-normierten Raum."""
    if mode == "norm":
        return torch.ones_like(mel_std)
    return mel_std / mel_std.mean()


def acoustic_loss(
    out: dict[str, torch.Tensor],
    batch: dict[str, torch.Tensor],
    mel_w: torch.Tensor,
    weights: dict[str, float] | None = None,
) -> tuple[torch.Tensor, dict[str, float]]:
    """Gesamtverlust: Mel-L1 (+Postnet) + Dauer-MSE(log) + Pitch-MSE (stimmhaft) + Stimmhaft-BCE + Energie-MSE (+GV).

    ``batch``: ``mel`` (normiert), ``mel_len``, ``dur``, ``f0`` (normiert, 0 wenn stimmlos), ``voiced``, ``energy`` (normiert).
    """
    w = dict(mel=1.0, mel_post=1.0, dur=1.0, pitch=0.5, voiced=0.1, energy=0.5, gv=0.0)
    if weights:
        w.update(weights)
    pred = out["mel"].float()
    b, t, n = pred.shape
    tgt = batch["mel"].float()
    if tgt.shape[1] < t:
        tgt = F.pad(tgt, (0, 0, 0, t - tgt.shape[1]))
    tgt = tgt[:, :t]
    fv = out["frame_valid"]
    fvf = fv.unsqueeze(-1).float()
    denom = fv.sum().clamp_min(1) * n
    mw = mel_w.view(1, 1, n)
    losses: dict[str, torch.Tensor] = {}
    losses["mel"] = ((pred - tgt).abs() * mw * fvf).sum() / denom
    post = out["mel_post"].float()
    if out["mel_post"] is not out["mel"]:
        losses["mel_post"] = ((post - tgt).abs() * mw * fvf).sum() / denom
    tv = out["token_valid"].float()
    tdur = torch.log1p(batch["dur"].float())
    losses["dur"] = (((out["log_dur"].float() - tdur) ** 2) * tv).sum() / tv.sum().clamp_min(1)
    r = pred.shape[1] // out["pitch"].shape[1]

    def steps(x: torch.Tensor) -> torch.Tensor:
        x = batch[x].float()
        if x.shape[1] < t:
            x = F.pad(x, (0, t - x.shape[1]))
        return x[:, :t].reshape(b, t // r, r)

    fvs = fv.reshape(b, t // r, r).float()
    vt = steps("voiced") * fvs
    losses["pitch"] = (((out["pitch"].float() - steps("f0")) ** 2) * vt).sum() / vt.sum().clamp_min(1)
    losses["voiced"] = (F.binary_cross_entropy_with_logits(out["voiced_logit"].float(), steps("voiced"), reduction="none")
                        * fvs).sum() / fvs.sum().clamp_min(1)
    losses["energy"] = (((out["energy"].float() - steps("energy")) ** 2) * fvs).sum() / fvs.sum().clamp_min(1)
    if w.get("gv", 0.0) > 0:  # Über-Glättung: zeitliche Std je Band und Äußerung angleichen
        m = fvf
        cnt = fvf.sum(1).clamp_min(2)

        def tstd(x: torch.Tensor) -> torch.Tensor:
            mu = (x * m).sum(1, keepdim=True) / cnt.unsqueeze(1)
            return (((x - mu) ** 2 * m).sum(1) / cnt + 1e-6).sqrt()

        ref = post if "mel_post" in losses else pred
        losses["gv"] = ((tstd(ref) - tstd(tgt)).abs() * mel_w.view(1, n)).mean()
    total = sum(w.get(k, 0.0) * v for k, v in losses.items())
    stats = {k: float(v.detach()) for k, v in losses.items()}
    stats["total"] = float(total.detach())
    return total, stats  # type: ignore[return-value]


# --------------------------------------------------------------------------------------------------
# Bauen / Laden / Exportieren
# --------------------------------------------------------------------------------------------------
def build_acoustic_model(cfg: dict | None = None) -> AcousticModel:
    """Baut das Modell aus ``cfg`` (Modell-Dict oder Gesamtkonfiguration mit Schlüssel ``model``).

    Fehlt ``n_symbols``, wird ``stimme.text.N_SYMBOLS`` benutzt (falls importierbar).
    """
    raw = cfg.get("model", cfg) if cfg else {}
    if "n_symbols" not in raw:
        try:
            from stimme.text import phonemes

            raw = dict(raw, n_symbols=phonemes.N_SYMBOLS)
        except Exception:  # noqa: BLE001 - Text-Modul noch nicht verfügbar: Standardwert
            pass
    return AcousticModel(raw)


def count_parameters(model: nn.Module) -> int:
    return sum(p.numel() for p in model.parameters())


def apply_meta(model: AcousticModel, meta: dict | None) -> None:
    """Überträgt Normalisierung aus ``meta`` (``mel_mean``, ``mel_std``, ``f0_mean``, ``f0_std``, ``energy_mean``, ``energy_std``)."""
    meta = meta or {}
    model.meta = dict(meta)
    if all(k in meta for k in ("mel_mean", "mel_std", "f0_mean", "f0_std", "energy_mean", "energy_std")):
        model.set_stats(meta["mel_mean"], meta["mel_std"], meta["f0_mean"], meta["f0_std"],
                        meta["energy_mean"], meta["energy_std"])


def load_acoustic_model(path: str | Path, device: str | torch.device = "cpu") -> AcousticModel:
    """Lädt ``{"config","state_dict","meta"}`` (fp16 oder fp32) und gibt das Modell im Eval-Modus zurück."""
    ck = torch.load(Path(path), map_location="cpu", weights_only=True)
    model = build_acoustic_model(ck["config"])
    model.load_state_dict({k: v.float() if v.is_floating_point() else v for k, v in ck["state_dict"].items()})
    apply_meta(model, ck.get("meta"))
    return model.to(device).eval()


def export_inference(ckpt: dict, out: str | Path, fp16: bool = True) -> Path:
    """Schreibt ein inference-only-Checkpoint (nur config/state_dict/meta; Gleitkomma-Gewichte optional fp16)."""
    sd = {k: (v.half() if fp16 and v.is_floating_point() and v.dim() > 1 else v.float() if v.is_floating_point() else v)
          for k, v in ckpt["state_dict"].items()}
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(out.suffix + ".tmp")
    torch.save({"config": ckpt["config"], "state_dict": sd, "meta": ckpt.get("meta", {})}, tmp)
    tmp.replace(out)
    return out
