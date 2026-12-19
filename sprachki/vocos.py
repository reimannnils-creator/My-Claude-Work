"""Vocos-Vocoder (Mel -> Wellenform), eigene schlanke Umsetzung für die vortrainierten Gewichte
von charactr/vocos-mel-24khz (MIT-Lizenz)."""
import torch
import torch.nn as nn


class ConvNeXtBlock(nn.Module):
    def __init__(self, dim, inter):
        super().__init__()
        self.dwconv = nn.Conv1d(dim, dim, 7, padding=3, groups=dim)
        self.norm = nn.LayerNorm(dim, eps=1e-6)
        self.pwconv1 = nn.Linear(dim, inter)
        self.pwconv2 = nn.Linear(inter, dim)
        self.gamma = nn.Parameter(torch.ones(dim))

    def forward(self, x):
        r = x
        x = self.dwconv(x).transpose(1, 2)
        x = self.pwconv2(torch.nn.functional.gelu(self.pwconv1(self.norm(x))))
        return r + (self.gamma * x).transpose(1, 2)


class Backbone(nn.Module):
    def __init__(self, n_mels=100, dim=512, inter=1536, layers=8):
        super().__init__()
        self.embed = nn.Conv1d(n_mels, dim, 7, padding=3)
        self.norm = nn.LayerNorm(dim, eps=1e-6)
        self.convnext = nn.ModuleList([ConvNeXtBlock(dim, inter) for _ in range(layers)])
        self.final_layer_norm = nn.LayerNorm(dim, eps=1e-6)

    def forward(self, x):
        x = self.norm(self.embed(x).transpose(1, 2)).transpose(1, 2)
        for b in self.convnext:
            x = b(x)
        return self.final_layer_norm(x.transpose(1, 2))


class Head(nn.Module):
    def __init__(self, dim=512, n_fft=1024):
        super().__init__()
        self.out = nn.Linear(dim, n_fft + 2)


class Vocos(nn.Module):
    def __init__(self):
        super().__init__()
        self.backbone = Backbone()
        self.head = Head()

    def spec(self, mel):
        """mel (B,100,T) -> Betrag, cos, sin je (B,513,T)."""
        x = self.head.out(self.backbone(mel)).transpose(1, 2)
        mag, p = x.chunk(2, dim=1)
        mag = torch.exp(mag).clamp(max=1e2)
        return mag, torch.cos(p), torch.sin(p)

    @torch.no_grad()
    def forward(self, mel):
        mag, c, s = self.spec(mel)
        S = torch.complex(mag * c, mag * s)
        return torch.istft(S, 1024, 256, 1024, torch.hann_window(1024, device=mel.device), center=True)

    @classmethod
    def load(cls, path):
        m = cls()
        sd = torch.load(path, map_location="cpu")
        sd = {k: v for k, v in sd.items() if k.startswith(("backbone.", "head.out"))}
        m.load_state_dict(sd)
        return m.eval()
