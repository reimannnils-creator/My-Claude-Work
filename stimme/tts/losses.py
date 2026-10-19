"""Verluste für das Vokoder-Training: Multi-Resolution-STFT, Mel-L1 und eine kleine GAN-Stufe.

* Mel-L1 benutzt ``stimme.audio.features.tts_mel`` (differenzierbar, gleiche Definition wie überall im Projekt).
* STFT-/Mel-Verluste laufen immer in fp32 (kein Autocast).
* GAN: Multi-Resolution-Spektrogramm-Diskriminator (Vocos-Stil, aber klein), Hinge oder LSGAN, Feature-Matching.
"""
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F

from stimme.audio.features import tts_mel

_EPS = 1e-7


def mel_l1(y: torch.Tensor, x_mel: torch.Tensor, trim: int = 2) -> torch.Tensor:
    """L1 zwischen ``tts_mel(y)`` und dem Ziel-Mel ``x_mel`` ``[B, T, 80]``.

    ``trim`` Frames an beiden Rändern werden ausgelassen: dort wirkt das Reflect-Padding des Segments (Fensterbreite 1024 =
    4 Hops -> die ersten/letzten 2 Frames sind betroffen), das Ziel-Mel aber nicht.
    """
    m = tts_mel(y.float())
    if trim:
        m, x_mel = m[:, trim:-trim], x_mel[:, trim:-trim]
    return F.l1_loss(m, x_mel)


class MultiResSTFTLoss(nn.Module):
    """Spektrale Konvergenz + L1 der Log-Beträge über mehrere FFT-Grössen (hop = n_fft/4, Hann-Fenster)."""

    def __init__(self, fft_sizes: tuple[int, ...] = (512, 1024, 2048), hop_div: int = 4):
        super().__init__()
        self.fft_sizes = tuple(fft_sizes)
        self.hop_div = hop_div
        for n in self.fft_sizes:
            self.register_buffer(f"win{n}", torch.hann_window(n, periodic=True), persistent=False)

    def _mag(self, x: torch.Tensor, n: int) -> torch.Tensor:
        s = torch.stft(x, n, n // self.hop_div, n, getattr(self, f"win{n}"), center=True, return_complex=True)
        return torch.sqrt(s.real.pow(2) + s.imag.pow(2) + _EPS)

    def forward(self, y: torch.Tensor, x: torch.Tensor) -> dict[str, torch.Tensor]:
        """``y`` (Vorhersage), ``x`` (Ziel): ``[B, N]`` -> ``{"sc", "mag", "loss"}`` (Mittel über die Auflösungen)."""
        y, x = y.float(), x.float()
        sc = y.new_zeros(())
        mag = y.new_zeros(())
        for n in self.fft_sizes:
            my, mx = self._mag(y, n), self._mag(x, n)
            sc = sc + torch.linalg.vector_norm(mx - my, dim=(1, 2)).div(torch.linalg.vector_norm(mx, dim=(1, 2)) + 1e-8).mean()
            mag = mag + F.l1_loss(torch.log(my), torch.log(mx))
        k = len(self.fft_sizes)
        sc, mag = sc / k, mag / k
        return {"sc": sc, "mag": mag, "loss": sc + mag}


# --------------------------------------------------------------------------------------------------
# GAN
# --------------------------------------------------------------------------------------------------
class _ResDisc(nn.Module):
    """Ein Diskriminator auf dem Log-Betragsspektrogramm einer FFT-Grösse (2-D-Faltungen über Zeit x Frequenz)."""

    def __init__(self, n_fft: int, ch: int, hop_div: int = 4):
        super().__init__()
        self.n_fft, self.hop = n_fft, n_fft // hop_div
        self.register_buffer("win", torch.hann_window(n_fft, periodic=True), persistent=False)
        self.convs = nn.ModuleList(
            [
                nn.Conv2d(1, ch, (3, 9), padding=(1, 4)),
                nn.Conv2d(ch, ch, (3, 9), stride=(1, 2), padding=(1, 4)),
                nn.Conv2d(ch, ch, (3, 9), stride=(1, 2), padding=(1, 4)),
                nn.Conv2d(ch, ch, (3, 9), stride=(1, 2), padding=(1, 4)),
                nn.Conv2d(ch, ch, (3, 3), padding=1),
            ]
        )
        self.out = nn.Conv2d(ch, 1, (3, 3), padding=1)

    def forward(self, wav: torch.Tensor) -> tuple[torch.Tensor, list[torch.Tensor]]:
        with torch.autocast("cpu", enabled=False):
            s = torch.stft(wav.float(), self.n_fft, self.hop, self.n_fft, self.win, center=True, return_complex=True)
            x = torch.log(torch.sqrt(s.real.pow(2) + s.imag.pow(2) + _EPS)).transpose(1, 2).unsqueeze(1)  # [B,1,T,F]
        feats = []
        for c in self.convs:
            x = F.leaky_relu(c(x), 0.1)
            feats.append(x)
        return self.out(x), feats


class MultiResDiscriminator(nn.Module):
    """Satz von :class:`_ResDisc` (Standard: FFT 512/1024/2048)."""

    def __init__(self, fft_sizes: tuple[int, ...] = (512, 1024, 2048), channels: int = 16):
        super().__init__()
        self.discs = nn.ModuleList([_ResDisc(n, channels) for n in fft_sizes])

    def forward(self, wav: torch.Tensor) -> tuple[list[torch.Tensor], list[list[torch.Tensor]]]:
        outs, feats = [], []
        for d in self.discs:
            o, f = d(wav)
            outs.append(o.float())
            feats.append(f)
        return outs, feats


def d_loss(real_out: list[torch.Tensor], fake_out: list[torch.Tensor], kind: str = "hinge") -> torch.Tensor:
    """Diskriminator-Verlust (Mittel über Auflösungen)."""
    tot = 0.0
    for r, f in zip(real_out, fake_out):
        if kind == "hinge":
            tot = tot + F.relu(1.0 - r).mean() + F.relu(1.0 + f).mean()
        else:  # lsgan
            tot = tot + (r - 1.0).pow(2).mean() + f.pow(2).mean()
    return tot / len(real_out)


def g_adv_loss(fake_out: list[torch.Tensor], kind: str = "hinge") -> torch.Tensor:
    tot = 0.0
    for f in fake_out:
        tot = tot + (F.relu(1.0 - f).mean() if kind == "hinge" else (f - 1.0).pow(2).mean())
    return tot / len(fake_out)


def feature_matching(real_feats: list[list[torch.Tensor]], fake_feats: list[list[torch.Tensor]]) -> torch.Tensor:
    """Mittleres L1 zwischen den Zwischenmerkmalen (reale Seite ohne Gradient), über Schichten und Auflösungen gemittelt."""
    tot, n = 0.0, 0
    for rf, ff in zip(real_feats, fake_feats):
        for a, b in zip(rf, ff):
            tot = tot + F.l1_loss(b.float(), a.detach().float())
            n += 1
    return tot / max(n, 1)
