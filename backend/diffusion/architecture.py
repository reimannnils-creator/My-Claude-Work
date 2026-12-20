"""From-Scratch PyTorch Diffusion & Super-Resolution Neural Network Architectures.

Implements:
1. `TextTransformerEncoder`: End-to-end trained Transformer encoder for compositional
   German/English text prompts (token-level Cross-Attention context + pooled AdaGN vector).
2. `AetherUNet`: 64x64 RGB Variance-Preserving v-Prediction Diffusion U-Net with:
   - Sinusoidal continuous-time Fourier embeddings
   - Adaptive Group Normalization (AdaGN) conditioning in every residual block
   - Multi-head spatial-to-text Cross-Attention at 16x16 and 8x8 scales (with attention
     weight recording for live prompt-token heatmap visualization)
   - Global Multi-Head Self-Attention at the 8x8 bottleneck
   - Lossless PixelUnshuffle/PixelShuffle + full-resolution skip branch for crisp 64x64 edges
3. `DetailRefinerSR`: Learned 4x Sub-Pixel Convolutional Super-Resolution Network
   (64x64 -> 256x256 RGB) conditioned via AdaGN on prompt semantics.
4. `EMA`: Exponential Moving Average shadow parameter tracker.
"""

from __future__ import annotations

import copy
import math
from typing import Dict, List, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F

from .tokenizer import MAX_SEQ_LEN, VOCAB_SIZE


class SinusoidalPosEmb(nn.Module):
    """Continuous Fourier embeddings for diffusion angle phi_t."""

    def __init__(self, dim: int):
        super().__init__()
        self.dim = dim

    def forward(self, phi: torch.Tensor) -> torch.Tensor:
        half = self.dim // 2
        freqs = torch.exp(
            -math.log(10000.0) * torch.arange(half, device=phi.device, dtype=torch.float32) / max(half - 1, 1)
        )
        # Scale phi in [0, pi/2] up to [0, 1000] for rich multi-frequency resolution
        args = (phi.float().unsqueeze(-1) * (1000.0 / (math.pi * 0.5))) * freqs.unsqueeze(0)
        emb = torch.cat([torch.sin(args), torch.cos(args)], dim=-1)
        return emb


class TextTransformerBlock(nn.Module):
    def __init__(self, dim: int, heads: int = 4, mlp_ratio: int = 2):
        super().__init__()
        self.norm1 = nn.LayerNorm(dim)
        self.attn = nn.MultiheadAttention(dim, heads, dropout=0.0, batch_first=True)
        self.norm2 = nn.LayerNorm(dim)
        self.mlp = nn.Sequential(
            nn.Linear(dim, dim * mlp_ratio),
            nn.GELU(),
            nn.Linear(dim * mlp_ratio, dim),
        )

    def forward(self, x: torch.Tensor, valid_mask: torch.Tensor) -> torch.Tensor:
        key_padding_mask = ~valid_mask  # True where padded
        h = self.norm1(x)
        attn_out, _ = self.attn(h, h, h, key_padding_mask=key_padding_mask, need_weights=False)
        x = x + attn_out
        x = x + self.mlp(self.norm2(x))
        return x


class TextTransformerEncoder(nn.Module):
    """Self-contained Transformer encoding token sequences into spatial & global conditioning.

    Combines unit-scale learned token embeddings with a residual multi-head self-attention
    stack so distinct semantic concepts stay well-separated from step 1 without rank collapse.
    """

    def __init__(self, vocab_size: int = VOCAB_SIZE, dim: int = 128, depth: int = 2, heads: int = 4):
        super().__init__()
        self.dim = dim
        self.token_emb = nn.Embedding(vocab_size, dim, padding_idx=0)
        self.pos_emb = nn.Parameter(torch.randn(1, MAX_SEQ_LEN, dim) * 0.05)
        self.blocks = nn.ModuleList([TextTransformerBlock(dim, heads=heads) for _ in range(depth)])
        self.norm_out = nn.LayerNorm(dim)
        self.pool_gate = nn.Linear(dim, 1)

        # Unit-scale normal init preserves near-orthogonality across concepts at initialization
        nn.init.normal_(self.token_emb.weight, std=0.5)
        with torch.no_grad():
            self.token_emb.weight[0].zero_()

    def forward(self, token_ids: torch.Tensor, valid_mask: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        raw_tok = self.token_emb(token_ids)
        h = raw_tok + self.pos_emb[:, : token_ids.shape[1], :]
        for blk in self.blocks:
            h = blk(h, valid_mask)
        # Residual skip from raw token embeddings prevents LayerNorm rank-1 collapse
        h = self.norm_out(h) + 0.5 * raw_tok

        # Attention-weighted + mean pooling across valid tokens for rich global AdaGN vector
        scores = self.pool_gate(h).squeeze(-1)
        scores = scores.masked_fill(~valid_mask, -1e4)
        weights = torch.softmax(scores, dim=-1).unsqueeze(-1)
        attn_pool = (h * weights).sum(dim=1)

        mask_f = valid_mask.float().unsqueeze(-1)
        mean_raw = (raw_tok * mask_f).sum(dim=1) / mask_f.sum(dim=1).clamp(min=1.0)
        pooled = attn_pool + 0.5 * mean_raw
        return h, pooled


class AdaGNResBlock(nn.Module):
    """Residual convolutional block with Adaptive Group Normalization (scale & shift)."""

    def __init__(self, in_ch: int, out_ch: int, cond_dim: int, groups: int = 8):
        super().__init__()
        g1 = min(groups, in_ch)
        while in_ch % g1 != 0:
            g1 -= 1
        g2 = min(groups, out_ch)
        while out_ch % g2 != 0:
            g2 -= 1

        self.norm1 = nn.GroupNorm(g1, in_ch)
        self.conv1 = nn.Conv2d(in_ch, out_ch, kernel_size=3, padding=1)
        self.norm2 = nn.GroupNorm(g2, out_ch)
        self.conv2 = nn.Conv2d(out_ch, out_ch, kernel_size=3, padding=1)
        self.cond_proj = nn.Sequential(
            nn.SiLU(),
            nn.Linear(cond_dim, out_ch * 2),
        )
        self.skip = nn.Conv2d(in_ch, out_ch, kernel_size=1) if in_ch != out_ch else nn.Identity()

        # Zero-init second conv slightly dampened for stable deep residual flow
        nn.init.zeros_(self.cond_proj[-1].bias)

    def forward(self, x: torch.Tensor, cond: torch.Tensor) -> torch.Tensor:
        h = self.conv1(F.silu(self.norm1(x)))
        scale_shift = self.cond_proj(cond).unsqueeze(-1).unsqueeze(-1)
        scale, shift = scale_shift.chunk(2, dim=1)
        h = self.norm2(h) * (1.0 + scale) + shift
        h = self.conv2(F.silu(h))
        return self.skip(x) + h


class SpatialSelfAttention(nn.Module):
    """Multi-head self-attention across 2D spatial positions."""

    def __init__(self, channels: int, heads: int = 4):
        super().__init__()
        self.heads = heads
        self.head_dim = channels // heads
        self.scale = self.head_dim ** -0.5
        self.norm = nn.GroupNorm(8, channels)
        self.qkv = nn.Conv2d(channels, channels * 3, kernel_size=1, bias=False)
        self.proj = nn.Conv2d(channels, channels, kernel_size=1)
        nn.init.normal_(self.proj.weight, std=0.01)
        nn.init.zeros_(self.proj.bias)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        b, c, h, w = x.shape
        qkv = self.qkv(self.norm(x))
        q, k, v = qkv.chunk(3, dim=1)
        q = q.view(b, self.heads, self.head_dim, h * w).transpose(-1, -2)  # [B, heads, HW, d]
        k = k.view(b, self.heads, self.head_dim, h * w)                    # [B, heads, d, HW]
        v = v.view(b, self.heads, self.head_dim, h * w).transpose(-1, -2)  # [B, heads, HW, d]

        attn = torch.softmax((q @ k) * self.scale, dim=-1)
        out = (attn @ v).transpose(-1, -2).contiguous().view(b, c, h, w)
        return x + self.proj(out)


class SpatialTextCrossAttention(nn.Module):
    """Multi-head Cross-Attention injecting token-level prompt semantics into 2D feature maps."""

    def __init__(self, channels: int, context_dim: int = 128, heads: int = 4):
        super().__init__()
        self.heads = heads
        self.head_dim = channels // heads
        self.scale = self.head_dim ** -0.5
        self.norm = nn.GroupNorm(8, channels)
        self.norm_ctx = nn.LayerNorm(context_dim)
        self.to_q = nn.Linear(channels, channels, bias=False)
        self.to_k = nn.Linear(context_dim, channels, bias=False)
        self.to_v = nn.Linear(context_dim, channels, bias=False)
        self.to_out = nn.Linear(channels, channels)
        nn.init.normal_(self.to_out.weight, std=0.05)
        nn.init.zeros_(self.to_out.bias)

        self.record_attn: bool = False
        self.last_attn_map: Optional[torch.Tensor] = None  # [B, H, W, L]

    def forward(
        self,
        x: torch.Tensor,
        context: torch.Tensor,
        context_mask: torch.Tensor,
    ) -> torch.Tensor:
        b, c, h, w = x.shape
        seq_in = self.norm(x).flatten(2).transpose(1, 2)  # [B, HW, C]
        ctx = self.norm_ctx(context)                      # [B, L, ctx_dim]
        seq_len = ctx.shape[1]

        q = self.to_q(seq_in).view(b, h * w, self.heads, self.head_dim).transpose(1, 2)
        k = self.to_k(ctx).view(b, seq_len, self.heads, self.head_dim).transpose(1, 2)
        v = self.to_v(ctx).view(b, seq_len, self.heads, self.head_dim).transpose(1, 2)

        scores = (q @ k.transpose(-1, -2)) * self.scale  # [B, heads, HW, L]
        scores = scores.masked_fill(~context_mask[:, None, None, :], -1e4)
        attn = torch.softmax(scores, dim=-1)

        if self.record_attn:
            self.last_attn_map = attn.mean(dim=1).detach().view(b, h, w, seq_len)

        out = (attn @ v).transpose(1, 2).contiguous().view(b, h * w, c)
        out = self.to_out(out).transpose(1, 2).view(b, c, h, w)
        return x + out


class AetherUNet(nn.Module):
    """64x64 RGB Conditional Diffusion U-Net predicting cosine angular velocity v_theta.

    Uses CoordConv spatial position channels (x, y in [-1, 1]) alongside RGB so the U-Net
    learns global scene composition (horizon, sky/water symmetry, centered celestial bodies)
    rapidly on CPU without external pretrained backbones.
    """

    def __init__(self, context_dim: int = 128, cond_dim: int = 256):
        super().__init__()
        self.time_mlp = nn.Sequential(
            SinusoidalPosEmb(128),
            nn.Linear(128, cond_dim),
            nn.SiLU(),
            nn.Linear(cond_dim, cond_dim),
        )
        self.ctx_proj = nn.Sequential(
            nn.Linear(context_dim, cond_dim),
            nn.SiLU(),
            nn.Linear(cond_dim, cond_dim),
        )

        # Static 2D normalized CoordConv grid [1, 2, 64, 64]
        ys = torch.linspace(-1.0, 1.0, 64).view(1, 1, 64, 1).expand(1, 1, 64, 64)
        xs = torch.linspace(-1.0, 1.0, 64).view(1, 1, 1, 64).expand(1, 1, 64, 64)
        self.register_buffer("coord_grid", torch.cat([xs, ys], dim=1), persistent=False)

        # Full-res 64x64 shallow branch (3 RGB + 2 XY) + lossless PixelUnshuffle(2) -> 32x32
        self.stem_full = nn.Conv2d(5, 24, kernel_size=3, padding=1)
        self.unshuffle = nn.PixelUnshuffle(2)  # 3x64x64 -> 12x32x32
        self.stem_down = nn.Conv2d(24, 36, kernel_size=3, stride=2, padding=1)

        # Encoder Level 1: 32x32, C=48
        self.enc1_1 = AdaGNResBlock(48, 48, cond_dim)
        self.enc1_2 = AdaGNResBlock(48, 48, cond_dim)
        self.down1 = nn.Conv2d(48, 96, kernel_size=3, stride=2, padding=1)

        # Encoder Level 2: 16x16, C=96
        self.enc2_1 = AdaGNResBlock(96, 96, cond_dim)
        self.enc2_xattn = SpatialTextCrossAttention(96, context_dim=context_dim, heads=4)
        self.enc2_2 = AdaGNResBlock(96, 96, cond_dim)
        self.down2 = nn.Conv2d(96, 160, kernel_size=3, stride=2, padding=1)

        # Bottleneck: 8x8, C=160
        self.mid_1 = AdaGNResBlock(160, 160, cond_dim)
        self.mid_sattn = SpatialSelfAttention(160, heads=4)
        self.mid_xattn = SpatialTextCrossAttention(160, context_dim=context_dim, heads=4)
        self.mid_2 = AdaGNResBlock(160, 160, cond_dim)

        # Decoder Level 2: 16x16, C=96
        self.up2_conv = nn.Conv2d(160, 96, kernel_size=3, padding=1)
        self.dec2_1 = AdaGNResBlock(192, 96, cond_dim)
        self.dec2_xattn = SpatialTextCrossAttention(96, context_dim=context_dim, heads=4)
        self.dec2_2 = AdaGNResBlock(96, 96, cond_dim)

        # Decoder Level 1: 32x32, C=48
        self.up1_conv = nn.Conv2d(96, 48, kernel_size=3, padding=1)
        self.dec1_1 = AdaGNResBlock(96, 48, cond_dim)
        self.dec1_2 = AdaGNResBlock(48, 48, cond_dim)

        # Output Head: 32x32 -> 64x64
        self.to_subpixel = nn.Conv2d(48, 24 * 4, kernel_size=3, padding=1)
        self.shuffle = nn.PixelShuffle(2)
        self.final_head = nn.Sequential(
            nn.GroupNorm(8, 48),
            nn.SiLU(),
            nn.Conv2d(48, 24, kernel_size=3, padding=1),
            nn.SiLU(),
            nn.Conv2d(24, 3, kernel_size=3, padding=1),
        )
        nn.init.normal_(self.final_head[-1].weight, std=0.02)
        nn.init.zeros_(self.final_head[-1].bias)

    def set_record_attention(self, flag: bool) -> None:
        self.enc2_xattn.record_attn = flag
        self.dec2_xattn.record_attn = flag
        if not flag:
            self.enc2_xattn.last_attn_map = None
            self.dec2_xattn.last_attn_map = None

    def get_recorded_16x16_attention(self) -> Optional[torch.Tensor]:
        maps = [
            m for m in (self.enc2_xattn.last_attn_map, self.dec2_xattn.last_attn_map) if m is not None
        ]
        if not maps:
            return None
        return torch.stack(maps, dim=0).mean(dim=0)  # [B, 16, 16, L]

    def forward(
        self,
        x: torch.Tensor,
        phi: torch.Tensor,
        token_ctx: torch.Tensor,
        pooled_ctx: torch.Tensor,
        ctx_mask: torch.Tensor,
    ) -> torch.Tensor:
        cond = self.time_mlp(phi) + self.ctx_proj(pooled_ctx)

        coords = self.coord_grid.expand(x.shape[0], -1, -1, -1)
        h_full = F.silu(self.stem_full(torch.cat([x, coords], dim=1)))
        h = torch.cat([self.unshuffle(x), self.stem_down(h_full)], dim=1)

        # Level 1 (32x32)
        h = self.enc1_1(h, cond)
        h = self.enc1_2(h, cond)
        s1 = h

        # Level 2 (16x16)
        h = self.down1(h)
        h = self.enc2_1(h, cond)
        h = self.enc2_xattn(h, token_ctx, ctx_mask)
        h = self.enc2_2(h, cond)
        s2 = h

        # Bottleneck (8x8)
        h = self.down2(h)
        h = self.mid_1(h, cond)
        h = self.mid_sattn(h)
        h = self.mid_xattn(h, token_ctx, ctx_mask)
        h = self.mid_2(h, cond)

        # Decode Level 2 (16x16)
        h = F.interpolate(h, scale_factor=2.0, mode="nearest")
        h = self.up2_conv(h)
        h = torch.cat([h, s2], dim=1)
        h = self.dec2_1(h, cond)
        h = self.dec2_xattn(h, token_ctx, ctx_mask)
        h = self.dec2_2(h, cond)

        # Decode Level 1 (32x32)
        h = F.interpolate(h, scale_factor=2.0, mode="nearest")
        h = self.up1_conv(h)
        h = torch.cat([h, s1], dim=1)
        h = self.dec1_1(h, cond)
        h = self.dec1_2(h, cond)

        # Full-res 64x64 reconstruction
        h_up = self.shuffle(self.to_subpixel(h))
        out = self.final_head(torch.cat([h_up, h_full], dim=1))
        return out


class DetailRefinerSR(nn.Module):
    """Learned 4x Neural Super-Resolution Refiner (64x64 -> 256x256 RGB).

    Uses AdaGN semantic conditioning + sub-pixel PixelShuffle convolutions on top of a
    bicubic residual skip to synthesize crisp edges, stars, horizons, and fine textures.
    """

    def __init__(self, context_dim: int = 128, feat_ch: int = 48):
        super().__init__()
        self.stem = nn.Conv2d(3, feat_ch, kernel_size=3, padding=1)
        self.blocks = nn.ModuleList([AdaGNResBlock(feat_ch, feat_ch, cond_dim=context_dim) for _ in range(4)])

        self.up1 = nn.Sequential(
            nn.Conv2d(feat_ch, feat_ch * 4, kernel_size=3, padding=1),
            nn.PixelShuffle(2),
            nn.SiLU(),
            nn.Conv2d(feat_ch, 32, kernel_size=3, padding=1),
            nn.SiLU(),
        )
        self.up2 = nn.Sequential(
            nn.Conv2d(32, 24 * 4, kernel_size=3, padding=1),
            nn.PixelShuffle(2),
            nn.SiLU(),
            nn.Conv2d(24, 3, kernel_size=3, padding=1),
        )
        nn.init.normal_(self.up2[-1].weight, std=0.01)
        nn.init.zeros_(self.up2[-1].bias)

    def forward(self, x_64: torch.Tensor, pooled_ctx: torch.Tensor) -> torch.Tensor:
        base = F.interpolate(x_64, size=(256, 256), mode="bicubic", align_corners=False)
        h = F.silu(self.stem(x_64))
        for blk in self.blocks:
            h = blk(h, pooled_ctx)
        h = self.up1(h)
        residual = self.up2(h)
        return torch.clamp(base + residual, -1.0, 1.0)


class AetherDiffSystem(nn.Module):
    """Complete From-Scratch Generative Image Diffusion System."""

    def __init__(self):
        super().__init__()
        self.text_encoder = TextTransformerEncoder(vocab_size=VOCAB_SIZE, dim=128, depth=2, heads=4)
        self.unet = AetherUNet(context_dim=128, cond_dim=256)
        self.sr_net = DetailRefinerSR(context_dim=128, feat_ch=48)

    def parameter_breakdown(self) -> Dict[str, int]:
        def count(m: nn.Module) -> int:
            return sum(p.numel() for p in m.parameters())

        text_p = count(self.text_encoder)
        unet_p = count(self.unet)
        sr_p = count(self.sr_net)
        return {
            "text_encoder": text_p,
            "diffusion_unet": unet_p,
            "super_resolution_net": sr_p,
            "total": text_p + unet_p + sr_p,
        }

    def inspect_layers(self) -> List[Dict[str, object]]:
        groups = [
            ("TextTransformerEncoder", "Token + Pos Embedding + 2x Self-Attention", self.text_encoder, "[B, 24] -> [B, 24, 128]"),
            ("AetherUNet.Stem64+CoordConv", "CoordConv(5ch) + PixelUnshuffle(2) Space-to-Depth", self.unet.stem_full, "[B, 5, 64, 64] -> [B, 48, 32, 32]"),
            ("AetherUNet.Encoder32", "2x AdaGN Residual Blocks (32x32)", nn.ModuleList([self.unet.enc1_1, self.unet.enc1_2]), "[B, 48, 32, 32]"),
            ("AetherUNet.Encoder16+CrossAttn", "2x AdaGN ResBlock + 4-Head Text Cross-Attention", nn.ModuleList([self.unet.enc2_1, self.unet.enc2_xattn, self.unet.enc2_2]), "[B, 96, 16, 16]"),
            ("AetherUNet.Bottleneck8", "Self-Attention + Text Cross-Attention + AdaGN (8x8)", nn.ModuleList([self.unet.mid_1, self.unet.mid_sattn, self.unet.mid_xattn, self.unet.mid_2]), "[B, 160, 8, 8]"),
            ("AetherUNet.Decoder16+CrossAttn", "Skip Fusion + 4-Head Text Cross-Attention (16x16)", nn.ModuleList([self.unet.dec2_1, self.unet.dec2_xattn, self.unet.dec2_2]), "[B, 96, 16, 16]"),
            ("AetherUNet.Decoder32+Head64", "Skip Fusion + PixelShuffle(2) Velocity Head", nn.ModuleList([self.unet.dec1_1, self.unet.dec1_2, self.unet.final_head]), "[B, 48, 32, 32] -> [B, 3, 64, 64]"),
            ("DetailRefinerSR (4x)", "4x AdaGN ResBlocks + 2x Sub-Pixel Shuffle (64->256)", self.sr_net, "[B, 3, 64, 64] -> [B, 3, 256, 256]"),
        ]
        report = []
        for name, desc, mod, shape in groups:
            params = [p.detach().float() for p in mod.parameters()]
            numel = sum(p.numel() for p in params)
            flat = torch.cat([p.flatten() for p in params]) if params else torch.zeros(1)
            report.append(
                {
                    "name": name,
                    "description": desc,
                    "tensor_shape": shape,
                    "parameters": int(numel),
                    "weight_mean": round(float(flat.mean().item()), 5),
                    "weight_std": round(float(flat.std().item()), 5),
                    "l2_norm": round(float(torch.linalg.vector_norm(flat).item()), 3),
                }
            )
        return report


class EMA:
    """Exponential Moving Average of model weights with warmup for clean, artifact-free sampling."""

    def __init__(self, model: nn.Module, decay: float = 0.992):
        self.decay = decay
        self.updates = 0
        self.shadow = copy.deepcopy(model).eval()
        for p in self.shadow.parameters():
            p.requires_grad_(False)

    @torch.no_grad()
    def update(self, model: nn.Module) -> None:
        self.updates += 1
        d = min(self.decay, (1.0 + self.updates) / (10.0 + self.updates))
        for s_param, m_param in zip(self.shadow.parameters(), model.parameters()):
            s_param.data.mul_(d).add_(m_param.data, alpha=1.0 - d)
        for s_buf, m_buf in zip(self.shadow.buffers(), model.buffers()):
            s_buf.data.copy_(m_buf.data)
