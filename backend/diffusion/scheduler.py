"""Variance-Preserving Trigonometric Cosine Diffusion Scheduler & Samplers.

Formulation (Salimans & Ho 2022, v-prediction on the unit hypersphere):
  phi(t) = eps_min + t * (pi/2 - 2*eps_min),   t in [0, 1]
  alpha_t = cos(phi(t)),   sigma_t = sin(phi(t))   => alpha_t^2 + sigma_t^2 == 1
  Forward marginal:  x_t = alpha_t * x_0 + sigma_t * eps,   eps ~ N(0, I)
  Velocity target:   v_t = alpha_t * eps - sigma_t * x_0
  Exact inverse:
    x0_hat  = alpha_t * x_t - sigma_t * v_hat
    eps_hat = sigma_t * x_t + alpha_t * v_hat

Samplers implemented from scratch:
  - `heun`: 2nd-Order Spherical Predictor-Corrector ODE Solver
  - `ddim`: Deterministic Cosine DDIM
  - `ddpm`: Stochastic Ancestral DDPM (eta = 0.85)
"""

from __future__ import annotations

import math
import time
from typing import Callable, Dict, List, Optional, Tuple

import torch
import torch.nn.functional as F

from .architecture import AetherDiffSystem
from .tokenizer import AetherTokenizer

PHI_MIN = 0.004
PHI_MAX = (math.pi * 0.5) - 0.004


def time_to_phi(t: torch.Tensor) -> torch.Tensor:
    return PHI_MIN + t.clamp(0.0, 1.0) * (PHI_MAX - PHI_MIN)


def alpha_sigma_from_phi(phi: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
    return torch.cos(phi), torch.sin(phi)


def dynamic_threshold(x0: torch.Tensor, percentile: float = 0.992) -> torch.Tensor:
    """Imagen-style dynamic thresholding to prevent high-CFG color clipping."""
    b = x0.shape[0]
    flat = x0.abs().view(b, -1)
    s = torch.quantile(flat, percentile, dim=1).clamp(min=1.0).view(b, 1, 1, 1)
    return torch.clamp(x0, -s, s) / s


def spatial_gradient(img: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
    gx = img[:, :, :, 1:] - img[:, :, :, :-1]
    gy = img[:, :, 1:, :] - img[:, :, :-1, :]
    return gx, gy


class CosineDiffusionScheduler:
    """Handles forward diffusion noising, training loss, and reverse denoising trajectories."""

    def __init__(self, tokenizer: AetherTokenizer):
        self.tokenizer = tokenizer

    def q_sample(
        self,
        x0: torch.Tensor,
        t: torch.Tensor,
        noise: Optional[torch.Tensor] = None,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        """Forward diffusion q(x_t | x_0) -> (x_t, v_target, phi, eps)."""
        if noise is None:
            noise = torch.randn_like(x0)
        phi = time_to_phi(t)
        alpha, sigma = alpha_sigma_from_phi(phi)
        a = alpha.view(-1, 1, 1, 1)
        s = sigma.view(-1, 1, 1, 1)
        xt = a * x0 + s * noise
        v_target = a * noise - s * x0
        return xt, v_target, phi, noise

    def compute_diffusion_loss(
        self,
        system: AetherDiffSystem,
        x0_64: torch.Tensor,
        token_ids: torch.Tensor,
        attn_mask: torch.Tensor,
    ) -> Tuple[torch.Tensor, Dict[str, float]]:
        b = x0_64.shape[0]
        device = x0_64.device

        # Stratified continuous time sampling across [0, 1] for low-variance gradients
        base_u = (torch.arange(b, device=device, dtype=torch.float32) + torch.rand(b, device=device)) / b
        t = base_u[torch.randperm(b, device=device)]

        xt, v_target, phi, _ = self.q_sample(x0_64, t)
        token_ctx, pooled_ctx = system.text_encoder(token_ids, attn_mask)
        v_pred = system.unet(xt, phi, token_ctx, pooled_ctx, attn_mask)

        # Core v-prediction MSE loss
        mse_v = F.mse_loss(v_pred, v_target)

        # Reconstructed x0_hat perceptual/edge sharpness consistency weighted by alpha_t^2
        alpha, sigma = alpha_sigma_from_phi(phi)
        a = alpha.view(-1, 1, 1, 1)
        s = sigma.view(-1, 1, 1, 1)
        x0_hat = (a * xt - s * v_pred).clamp(-1.5, 1.5)

        snr_weight = (alpha ** 2).view(-1, 1, 1, 1)
        l1_x0 = (snr_weight * (x0_hat - x0_64).abs()).mean()

        gx_p, gy_p = spatial_gradient(x0_hat)
        gx_t, gy_t = spatial_gradient(x0_64)
        grad_loss = (snr_weight * (gx_p - gx_t).abs()).mean() + (snr_weight * (gy_p - gy_t).abs()).mean()

        total_loss = mse_v + 0.35 * l1_x0 + 0.20 * grad_loss
        return total_loss, {
            "v_mse": float(mse_v.detach().item()),
            "x0_l1": float(l1_x0.detach().item()),
            "edge_l1": float(grad_loss.detach().item()),
        }

    def compute_sr_loss(
        self,
        system: AetherDiffSystem,
        x0_64: torch.Tensor,
        x0_256: torch.Tensor,
        token_ids: torch.Tensor,
        attn_mask: torch.Tensor,
    ) -> torch.Tensor:
        with torch.no_grad():
            _, pooled_ctx = system.text_encoder(token_ids, attn_mask)
            # Slight simulated diffusion reconstruction jitter so SR learns to clean mild artifacts
            aug_64 = (x0_64 + 0.025 * torch.randn_like(x0_64)).clamp(-1.0, 1.0)

        pred_256 = system.sr_net(aug_64, pooled_ctx.detach())
        l1 = F.l1_loss(pred_256, x0_256)
        gx_p, gy_p = spatial_gradient(pred_256)
        gx_t, gy_t = spatial_gradient(x0_256)
        edge = F.l1_loss(gx_p, gx_t) + F.l1_loss(gy_p, gy_t)
        return l1 + 0.35 * edge

    @torch.no_grad()
    def predict_guided(
        self,
        system: AetherDiffSystem,
        xt: torch.Tensor,
        phi_scalar: float,
        pos_ctx: torch.Tensor,
        pos_pool: torch.Tensor,
        pos_mask: torch.Tensor,
        neg_ctx: torch.Tensor,
        neg_pool: torch.Tensor,
        neg_mask: torch.Tensor,
        guidance_scale: float,
        record_attn: bool = False,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        """Classifier-Free Guidance step -> returns consistent (v_guided, x0_pred, eps_pred)."""
        device = xt.device
        phi_1 = torch.tensor([phi_scalar], device=device, dtype=torch.float32)
        alpha = math.cos(phi_scalar)
        sigma = math.sin(phi_scalar)

        system.unet.set_record_attention(record_attn)

        if guidance_scale > 1.001:
            x_in = torch.cat([xt, xt], dim=0)
            phi_in = torch.cat([phi_1, phi_1], dim=0)
            t_ctx = torch.cat([pos_ctx, neg_ctx], dim=0)
            p_ctx = torch.cat([pos_pool, neg_pool], dim=0)
            m_ctx = torch.cat([pos_mask, neg_mask], dim=0)

            v_both = system.unet(x_in, phi_in, t_ctx, p_ctx, m_ctx)
            v_cond, v_uncond = v_both.chunk(2, dim=0)
            v_raw = v_uncond + guidance_scale * (v_cond - v_uncond)
        else:
            v_raw = system.unet(xt, phi_1, pos_ctx, pos_pool, pos_mask)

        x0_pred = alpha * xt - sigma * v_raw
        x0_pred = dynamic_threshold(x0_pred) if guidance_scale > 2.0 else x0_pred.clamp(-1.0, 1.0)
        eps_pred = (xt - alpha * x0_pred) / max(sigma, 1e-4)
        v_consistent = alpha * eps_pred - sigma * x0_pred
        return v_consistent, x0_pred, eps_pred

    @torch.no_grad()
    def sample(
        self,
        system: AetherDiffSystem,
        prompt: str,
        negative_prompt: str = "",
        steps: int = 24,
        guidance_scale: float = 4.5,
        sampler: str = "heun",
        seed: Optional[int] = None,
        use_super_res: bool = True,
        init_image_64: Optional[torch.Tensor] = None,
        strength: float = 0.75,
        step_callback: Optional[Callable[[int, int, float, torch.Tensor, torch.Tensor], None]] = None,
    ) -> Dict[str, object]:
        """Full reverse diffusion trajectory from Gaussian noise (or SDEdit noised init image)."""
        system.eval()
        device = next(system.parameters()).device
        t0_clock = time.perf_counter()

        if seed is None or seed < 0:
            seed = int(torch.randint(0, 2**31 - 1, (1,)).item())
        gen = torch.Generator(device="cpu").manual_seed(int(seed))

        pos_enc = self.tokenizer.encode(prompt)
        neg_enc = self.tokenizer.encode(negative_prompt) if negative_prompt.strip() else self.tokenizer.encode_null()

        pos_ids = pos_enc.token_ids.unsqueeze(0).to(device)
        pos_mask = pos_enc.attention_mask.unsqueeze(0).to(device)
        neg_ids = neg_enc.token_ids.unsqueeze(0).to(device)
        neg_mask = neg_enc.attention_mask.unsqueeze(0).to(device)

        # Precompute prompt embeddings ONCE outside the denoising loop
        pos_ctx, pos_pool = system.text_encoder(pos_ids, pos_mask)
        neg_ctx, neg_pool = system.text_encoder(neg_ids, neg_mask)

        steps = max(4, min(int(steps), 60))
        t_start = 1.0
        noise_init = torch.randn((1, 3, 64, 64), generator=gen, dtype=torch.float32).to(device)

        if init_image_64 is not None:
            t_start = max(0.15, min(float(strength), 0.99))
            phi_start = float(time_to_phi(torch.tensor(t_start)).item())
            xt = math.cos(phi_start) * init_image_64.to(device) + math.sin(phi_start) * noise_init
        else:
            phi_start = float(time_to_phi(torch.tensor(1.0)).item())
            xt = noise_init.clone()

        # Build cosine time schedule from t_start -> 0.0
        ts = torch.linspace(t_start, 0.0, steps + 1, dtype=torch.float32)
        phis = [float(time_to_phi(t_val).item()) for t_val in ts]

        trajectory: List[Dict[str, object]] = []
        # Record initial pure Gaussian noise state (Step 0)
        trajectory.append(
            {
                "step": 0,
                "t": round(float(ts[0].item()), 3),
                "snr_db": round(20.0 * math.log10(max(math.cos(phis[0]), 1e-4) / max(math.sin(phis[0]), 1e-4)), 2),
                "xt": xt[0].detach().cpu().clamp(-1.0, 1.0),
                "x0_pred": xt[0].detach().cpu().clamp(-1.0, 1.0),
            }
        )
        if step_callback is not None:
            step_callback(0, steps, float(ts[0].item()), xt[0].detach().cpu(), xt[0].detach().cpu())

        # Capture ~6 evenly spaced intermediate snapshots + final step
        capture_indices = set(
            int(round(i * steps / min(steps, 6))) for i in range(1, min(steps, 6) + 1)
        )
        capture_indices.add(steps)

        attn_accum: Optional[torch.Tensor] = None
        attn_count = 0
        x0_final = xt

        for i in range(steps):
            phi_t = phis[i]
            phi_s = phis[i + 1]
            t_next = float(ts[i + 1].item())
            is_mid_step = 0.15 <= float(ts[i].item()) <= 0.75

            v_t, x0_hat, eps_hat = self.predict_guided(
                system,
                xt,
                phi_t,
                pos_ctx,
                pos_pool,
                pos_mask,
                neg_ctx,
                neg_pool,
                neg_mask,
                guidance_scale=guidance_scale,
                record_attn=is_mid_step,
            )

            if is_mid_step:
                rec = system.unet.get_recorded_16x16_attention()
                if rec is not None:
                    # rec[0] is conditional branch [16, 16, L]
                    attn_accum = rec[0].cpu() if attn_accum is None else (attn_accum + rec[0].cpu())
                    attn_count += 1

            dphi = phi_t - phi_s  # > 0 moving from noise toward clean signal
            alpha_s = math.cos(phi_s)
            sigma_s = math.sin(phi_s)
            alpha_t = math.cos(phi_t)
            sigma_t = math.sin(phi_t)

            if sampler == "heun" and i < steps - 1:
                # Exact spherical predictor step
                x_pred = math.cos(dphi) * xt - math.sin(dphi) * v_t
                v_s, x0_s, _ = self.predict_guided(
                    system,
                    x_pred,
                    phi_s,
                    pos_ctx,
                    pos_pool,
                    pos_mask,
                    neg_ctx,
                    neg_pool,
                    neg_mask,
                    guidance_scale=guidance_scale,
                    record_attn=False,
                )
                v_avg = 0.5 * (v_t + v_s)
                xt = math.cos(dphi) * xt - math.sin(dphi) * v_avg
                x0_final = x0_s
            elif sampler == "ddpm" and i < steps - 1:
                eta = 0.85
                ratio = (sigma_s / max(sigma_t, 1e-4)) * math.sqrt(max(0.0, 1.0 - (alpha_t / max(alpha_s, 1e-4)) ** 2))
                sigma_tilde = min(sigma_s * 0.98, eta * ratio)
                dir_coeff = math.sqrt(max(0.0, sigma_s ** 2 - sigma_tilde ** 2))
                z = torch.randn((1, 3, 64, 64), generator=gen, dtype=torch.float32).to(device)
                xt = alpha_s * x0_hat + dir_coeff * eps_hat + sigma_tilde * z
                x0_final = x0_hat
            else:
                # Deterministic Cosine DDIM / final exact projection
                xt = alpha_s * x0_hat + sigma_s * eps_hat
                x0_final = x0_hat

            step_num = i + 1
            if step_num in capture_indices:
                snr_db = 20.0 * math.log10(max(alpha_s, 1e-4) / max(sigma_s, 1e-4))
                trajectory.append(
                    {
                        "step": step_num,
                        "t": round(t_next, 3),
                        "snr_db": round(snr_db, 2),
                        "xt": xt[0].detach().cpu().clamp(-1.0, 1.0),
                        "x0_pred": x0_final[0].detach().cpu().clamp(-1.0, 1.0),
                    }
                )
            if step_callback is not None and (step_num % max(1, steps // 8) == 0 or step_num == steps):
                step_callback(step_num, steps, t_next, xt[0].detach().cpu(), x0_final[0].detach().cpu())

        system.unet.set_record_attention(False)
        img_64 = x0_final.clamp(-1.0, 1.0)

        if use_super_res:
            img_256 = system.sr_net(img_64, pos_pool).clamp(-1.0, 1.0)
        else:
            img_256 = F.interpolate(img_64, size=(256, 256), mode="nearest")

        # Extract per-token 16x16 Cross-Attention maps (excluding <bos> and <eos>)
        token_attention_maps: List[Dict[str, object]] = []
        if attn_accum is not None and attn_count > 0:
            avg_attn = attn_accum / float(attn_count)  # [16, 16, L]
            for tok_idx, tok_label in enumerate(pos_enc.tokens):
                if tok_label in ("<bos>", "<eos>", "<uncond>"):
                    continue
                if "(" in tok_label:
                    # Skip secondary auto-expanded tag pills to keep UI clean
                    continue
                raw_map = avg_attn[:, :, tok_idx]
                lo = float(raw_map.min().item())
                hi = float(raw_map.max().item())
                norm_map = (raw_map - lo) / max(hi - lo, 1e-5)
                token_attention_maps.append(
                    {
                        "token": tok_label,
                        "grid_16x16": [[round(float(v), 3) for v in row] for row in norm_map.tolist()],
                    }
                )

        elapsed_ms = int((time.perf_counter() - t0_clock) * 1000)

        return {
            "seed": int(seed),
            "steps": steps,
            "guidance_scale": guidance_scale,
            "sampler": sampler,
            "elapsed_ms": elapsed_ms,
            "matched_concepts": pos_enc.matched_concepts,
            "image_64": img_64[0].detach().cpu(),
            "image_256": img_256[0].detach().cpu(),
            "trajectory": trajectory,
            "attention_maps": token_attention_maps,
        }

    def schedule_curve(self, num_points: int = 25) -> List[Dict[str, float]]:
        points = []
        for i in range(num_points):
            t = i / max(num_points - 1, 1)
            phi = PHI_MIN + t * (PHI_MAX - PHI_MIN)
            a = math.cos(phi)
            s = math.sin(phi)
            snr_db = 20.0 * math.log10(max(a, 1e-4) / max(s, 1e-4))
            points.append(
                {
                    "t": round(t, 3),
                    "alpha": round(a, 4),
                    "sigma": round(s, 4),
                    "snr_db": round(snr_db, 2),
                }
            )
        return points
