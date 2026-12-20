"""Compositional Multi-Scene Raster Dataset Generator & Custom Fine-Tuning Dataset.

Synthesizes rich, anti-aliased 256x256 RGB training scenes with vectorized NumPy
physics/lighting (Rayleigh/Mie sky gradients, fBm clouds & nebulae, 3D surface-normal
lit mountain ridges with snowlines, Fresnel water reflections with perspective ripples,
cyberpunk cityscapes with glowing window grids, erupting volcanoes, desert pyramids,
aurora curtains, ringed planets, pine forests, flower meadows, tropical palm beaches,
arctic glaciers, and synthwave crystal prisms) paired with bilingual DE/EN captions.

These images are ONLY used as ground-truth training data (x_0) for backpropagation.
During generation, the neural network receives ZERO pixels from this module — only
pure Gaussian noise `torch.randn(1, 3, 64, 64)` and text tokens!
"""

from __future__ import annotations

import io
import math
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import numpy as np
import torch
from PIL import Image
from torch.utils.data import Dataset


def _smoothstep(edge0: float | np.ndarray, edge1: float | np.ndarray, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / np.maximum(edge1 - edge0, 1e-6), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _value_noise_2d(h: int, w: int, freq_y: int, freq_x: int, rng: np.random.Generator) -> np.ndarray:
    grid = rng.uniform(-1.0, 1.0, size=(freq_y + 1, freq_x + 1)).astype(np.float32)
    grid[-1, :] = grid[0, :]
    ys = np.linspace(0, freq_y, h, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, freq_x, w, endpoint=False, dtype=np.float32)
    yi = ys.astype(np.int32)
    xi = xs.astype(np.int32)
    yf = ys - yi
    xf = xs - xi
    uy = (yf * yf * (3.0 - 2.0 * yf))[:, None]
    ux = (xf * xf * (3.0 - 2.0 * xf))[None, :]

    g00 = grid[yi[:, None], xi[None, :]]
    g10 = grid[yi[:, None] + 1, xi[None, :]]
    g01 = grid[yi[:, None], xi[None, :] + 1]
    g11 = grid[yi[:, None] + 1, xi[None, :] + 1]

    nx0 = g00 * (1.0 - ux) + g01 * ux
    nx1 = g10 * (1.0 - ux) + g11 * ux
    return nx0 * (1.0 - uy) + nx1 * uy


def _fbm_2d(h: int, w: int, base_fy: int, base_fx: int, rng: np.random.Generator, octaves: int = 4) -> np.ndarray:
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 0.5
    fy, fx = base_fy, base_fx
    norm = 0.0
    for _ in range(octaves):
        acc += amp * _value_noise_2d(h, w, fy, fx, rng)
        norm += amp
        amp *= 0.5
        fy = min(h // 2, fy * 2)
        fx = min(w // 2, fx * 2)
    return acc / max(norm, 1e-6)


def _fbm_1d(w: int, base_f: int, rng: np.random.Generator, octaves: int = 5) -> np.ndarray:
    xs = np.linspace(0.0, 1.0, w, dtype=np.float32)
    acc = np.zeros(w, dtype=np.float32)
    amp = 0.55
    freq = float(base_f)
    norm = 0.0
    for _ in range(octaves):
        phase = float(rng.uniform(0, 2.0 * math.pi))
        acc += amp * np.sin(2.0 * math.pi * freq * xs + phase)
        norm += amp
        amp *= 0.52
        freq *= 2.07
    return acc / max(norm, 1e-6)


SKY_PALETTES: Dict[str, Tuple[Tuple[float, float, float], Tuple[float, float, float], Tuple[float, float, float]]] = {
    # (zenith_rgb, mid_rgb, horizon_rgb) in [0, 1]
    "sunset": ((0.13, 0.09, 0.34), (0.78, 0.24, 0.38), (1.00, 0.68, 0.24)),
    "sunrise": ((0.14, 0.24, 0.52), (0.85, 0.45, 0.52), (1.00, 0.80, 0.44)),
    "night": ((0.02, 0.03, 0.10), (0.05, 0.09, 0.22), (0.11, 0.18, 0.36)),
    "day": ((0.12, 0.44, 0.88), (0.34, 0.66, 0.95), (0.74, 0.90, 1.00)),
    "golden_hour": ((0.20, 0.22, 0.46), (0.82, 0.48, 0.24), (1.00, 0.82, 0.38)),
    "aurora": ((0.02, 0.04, 0.12), (0.04, 0.16, 0.24), (0.08, 0.28, 0.34)),
    "crimson": ((0.12, 0.03, 0.10), (0.66, 0.09, 0.20), (0.98, 0.34, 0.18)),
    "cosmic_purple": ((0.04, 0.02, 0.14), (0.28, 0.08, 0.48), (0.72, 0.24, 0.78)),
    "storm": ((0.07, 0.09, 0.14), (0.18, 0.22, 0.30), (0.38, 0.43, 0.50)),
    "emerald_sea": ((0.04, 0.20, 0.28), (0.08, 0.54, 0.52), (0.45, 0.90, 0.78)),
}


BIOME_CONFIGS = [
    "alpine_lake",
    "snowy_peaks",
    "ocean_waves",
    "cyberpunk_city",
    "space_ring_planet",
    "galaxy_nebula",
    "volcano_lava",
    "desert_pyramids",
    "aurora_pines",
    "tropical_beach",
    "flower_meadow",
    "arctic_glacier",
    "canyon_mesa",
    "synthwave_prism",
]


@dataclass
class GeneratedSample:
    img_256: np.ndarray  # [256, 256, 3] float32 in [0, 1]
    caption_de: str
    caption_en: str
    biome: str
    sky: str


def render_compositional_scene(seed: int, forced_biome: Optional[str] = None, forced_sky: Optional[str] = None) -> GeneratedSample:
    rng = np.random.default_rng(seed)
    H = W = 256
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    yn = yy / (H - 1.0)
    xn = xx / (W - 1.0)

    biome = forced_biome or BIOME_CONFIGS[seed % len(BIOME_CONFIGS)]

    # Choose natural sky with 35% compositional cross-over so sky & terrain disentangle cleanly!
    default_skies = {
        "alpine_lake": ["sunset", "day", "golden_hour", "sunrise"],
        "snowy_peaks": ["day", "sunset", "night", "aurora", "sunrise"],
        "ocean_waves": ["sunset", "day", "night", "emerald_sea", "storm"],
        "cyberpunk_city": ["night", "cosmic_purple", "crimson", "sunset"],
        "space_ring_planet": ["night", "cosmic_purple", "crimson"],
        "galaxy_nebula": ["cosmic_purple", "night", "emerald_sea", "crimson"],
        "volcano_lava": ["crimson", "night", "storm", "sunset"],
        "desert_pyramids": ["golden_hour", "sunset", "night", "day"],
        "aurora_pines": ["aurora", "night"],
        "tropical_beach": ["day", "sunset", "sunrise", "emerald_sea"],
        "flower_meadow": ["day", "sunrise", "golden_hour", "sunset"],
        "arctic_glacier": ["aurora", "day", "night", "sunrise"],
        "canyon_mesa": ["golden_hour", "sunset", "crimson", "day"],
        "synthwave_prism": ["cosmic_purple", "crimson", "sunset"],
    }
    if forced_sky:
        sky_name = forced_sky
    elif rng.random() < 0.72:
        choices = default_skies[biome]
        sky_name = choices[int(rng.integers(0, len(choices)))]
    else:
        all_skies = list(SKY_PALETTES.keys())
        sky_name = all_skies[int(rng.integers(0, len(all_skies)))]

    zenith, mid_col, horizon_col = [np.array(c, dtype=np.float32) for c in SKY_PALETTES[sky_name]]
    horizon_y = float(rng.uniform(0.48, 0.62))
    if biome in ("space_ring_planet", "galaxy_nebula"):
        horizon_y = 1.0

    # 1. Sky atmospheric gradient
    t_sky = np.clip(yn / max(horizon_y, 0.01), 0.0, 1.0)[..., None]
    upper_mask = (t_sky < 0.55).astype(np.float32)
    u1 = np.clip(t_sky / 0.55, 0.0, 1.0)
    u2 = np.clip((t_sky - 0.55) / 0.45, 0.0, 1.0)
    img = upper_mask * (zenith * (1.0 - u1) + mid_col * u1) + (1.0 - upper_mask) * (mid_col * (1.0 - u2) + horizon_col * u2)

    is_night_like = sky_name in ("night", "aurora", "cosmic_purple") or biome in ("space_ring_planet", "galaxy_nebula")
    sun_x = float(rng.uniform(0.24, 0.76))
    sun_y = float(rng.uniform(0.18, min(0.44, horizon_y - 0.06)))

    de_parts: List[str] = []
    en_parts: List[str] = []

    # 2. Stars for night / cosmic scenes
    has_stars = is_night_like or (sky_name in ("sunset", "crimson") and rng.random() < 0.25)
    if has_stars:
        num_stars = int(rng.integers(90, 220))
        sy = rng.integers(0, int(H * min(horizon_y, 0.98)), size=num_stars)
        sx = rng.integers(0, W, size=num_stars)
        sb = rng.uniform(0.45, 1.0, size=num_stars).astype(np.float32)
        for y_i, x_i, b_val in zip(sy, sx, sb):
            star_col = np.array([1.0, 0.98, 1.0], dtype=np.float32) * b_val
            img[y_i, x_i] = np.clip(img[y_i, x_i] + star_col, 0.0, 1.0)
            if b_val > 0.82 and 1 <= y_i < H - 1 and 1 <= x_i < W - 1:
                img[y_i - 1, x_i] = np.clip(img[y_i - 1, x_i] + star_col * 0.45, 0.0, 1.0)
                img[y_i + 1, x_i] = np.clip(img[y_i + 1, x_i] + star_col * 0.45, 0.0, 1.0)
                img[y_i, x_i - 1] = np.clip(img[y_i, x_i - 1] + star_col * 0.45, 0.0, 1.0)
                img[y_i, x_i + 1] = np.clip(img[y_i, x_i + 1] + star_col * 0.45, 0.0, 1.0)

    # 3. Aurora curtains if aurora sky or aurora_pines
    has_aurora = sky_name == "aurora" or biome == "aurora_pines"
    if has_aurora:
        wave = np.sin(xn * 9.0 + float(rng.uniform(0, 6.28))) * 0.05 + _fbm_2d(H, W, 3, 6, rng, octaves=3) * 0.06
        curtain_band = np.exp(-((yn - (0.22 + wave)) ** 2) / (2.0 * 0.085 ** 2))
        striations = 0.55 + 0.45 * np.sin(xn * 38.0 + _fbm_2d(H, W, 2, 10, rng, octaves=2) * 3.0)
        aur_intensity = (curtain_band * striations * (yn < horizon_y))[..., None]
        c_emerald = np.array([0.10, 0.96, 0.58], dtype=np.float32)
        c_violet = np.array([0.62, 0.22, 0.95], dtype=np.float32)
        mix_y = np.clip((0.28 - yn) / 0.22, 0.0, 1.0)[..., None]
        aur_col = c_emerald * (1.0 - mix_y * 0.55) + c_violet * (mix_y * 0.55)
        img = np.clip(img + aur_intensity * aur_col * 0.82, 0.0, 1.0)

    # 4. Sun or Moon
    has_sun = sky_name in ("sunset", "sunrise", "day", "golden_hour", "crimson") and biome not in ("space_ring_planet", "galaxy_nebula")
    has_moon = (not has_sun) and biome not in ("galaxy_nebula", "synthwave_prism") and rng.random() < 0.82

    dist_cel = np.sqrt((xn - sun_x) ** 2 + (yn - sun_y) ** 2)
    if biome == "synthwave_prism":
        # Iconic striped retro sun on the horizon
        rs_y = horizon_y - 0.08
        dist_rs = np.sqrt((xn - 0.5) ** 2 + (yn - rs_y) ** 2)
        disc = _smoothstep(0.205, 0.195, dist_rs) * (yn < horizon_y)
        stripes = ((np.sin(yn * 95.0) > -0.25) | (yn < rs_y)).astype(np.float32)
        grad_rs = np.clip((yn - (rs_y - 0.2)) / 0.4, 0.0, 1.0)[..., None]
        col_rs = np.array([1.0, 0.92, 0.25], dtype=np.float32) * (1.0 - grad_rs) + np.array([1.0, 0.12, 0.58], dtype=np.float32) * grad_rs
        glow = np.exp(-(dist_rs ** 2) / (2.0 * 0.18 ** 2))[..., None] * np.array([0.95, 0.20, 0.65], dtype=np.float32) * 0.45
        img = np.clip(img + glow * (yn < horizon_y)[..., None], 0.0, 1.0)
        m = (disc * stripes)[..., None]
        img = img * (1.0 - m) + col_rs * m
    elif has_sun:
        rad = float(rng.uniform(0.055, 0.095))
        sun_core = _smoothstep(rad + 0.006, rad - 0.004, dist_cel)[..., None]
        sun_glow = np.exp(-(dist_cel ** 2) / (2.0 * (rad * 2.6) ** 2))[..., None]
        glow_col = np.array([1.0, 0.76, 0.36], dtype=np.float32) if sky_name != "day" else np.array([1.0, 0.97, 0.85], dtype=np.float32)
        img = np.clip(img + sun_glow * glow_col * 0.52, 0.0, 1.0)
        img = img * (1.0 - sun_core) + np.array([1.0, 0.98, 0.88], dtype=np.float32) * sun_core
    elif has_moon:
        rad = float(rng.uniform(0.048, 0.078))
        moon_disc = _smoothstep(rad + 0.004, rad - 0.004, dist_cel)
        is_crescent = rng.random() < 0.35
        if is_crescent:
            cut_dist = np.sqrt((xn - (sun_x + rad * 0.48)) ** 2 + (yn - (sun_y - rad * 0.18)) ** 2)
            moon_disc = moon_disc * _smoothstep(rad * 0.82, rad * 0.90, cut_dist)
        moon_glow = np.exp(-(dist_cel ** 2) / (2.0 * (rad * 2.3) ** 2))[..., None]
        img = np.clip(img + moon_glow * np.array([0.55, 0.72, 0.98], dtype=np.float32) * 0.35, 0.0, 1.0)
        m = moon_disc[..., None]
        img = img * (1.0 - m) + np.array([0.95, 0.97, 1.0], dtype=np.float32) * m

    # 5. Volumetric fBm Clouds (for atmospheric scenes)
    has_clouds = biome not in ("space_ring_planet", "galaxy_nebula", "synthwave_prism") and rng.random() < 0.68
    if sky_name == "storm":
        has_clouds = True
    if has_clouds:
        c_noise = _fbm_2d(H, W, 3, 5, rng, octaves=4)
        sky_band = np.exp(-((yn - horizon_y * 0.48) ** 2) / (2.0 * 0.19 ** 2)) * (yn < horizon_y)
        cloud_alpha = np.clip((c_noise + 0.18) * 1.6, 0.0, 1.0) * sky_band
        if sky_name in ("sunset", "sunrise", "golden_hour", "crimson"):
            c_lit = np.array([1.0, 0.72, 0.48], dtype=np.float32)
            c_shd = np.array([0.36, 0.20, 0.38], dtype=np.float32)
        elif sky_name == "storm":
            c_lit = np.array([0.52, 0.56, 0.64], dtype=np.float32)
            c_shd = np.array([0.14, 0.16, 0.22], dtype=np.float32)
        elif is_night_like:
            c_lit = np.array([0.28, 0.36, 0.52], dtype=np.float32)
            c_shd = np.array([0.08, 0.11, 0.20], dtype=np.float32)
        else:
            c_lit = np.array([0.99, 0.99, 1.0], dtype=np.float32)
            c_shd = np.array([0.68, 0.76, 0.88], dtype=np.float32)
        # Vertical cloud shading (lit bottom at sunset, lit top at day)
        c_grad = np.clip((c_noise + 0.4), 0.0, 1.0)[..., None]
        cloud_rgb = c_shd * (1.0 - c_grad) + c_lit * c_grad
        ca = (cloud_alpha * 0.68)[..., None]
        img = img * (1.0 - ca) + cloud_rgb * ca

    # Lightning bolt during storm
    if sky_name == "storm" and rng.random() < 0.75:
        bolt_x = float(rng.uniform(0.3, 0.7))
        wiggle = _fbm_1d(H, 6, rng, octaves=4) * 0.06
        bx = bolt_x + wiggle[:, None]
        bolt_d = np.abs(xn - bx) * (yn < horizon_y)
        bolt = np.exp(-(bolt_d ** 2) / (2.0 * 0.004 ** 2)) * (yn < horizon_y)
        bolt_glow = np.exp(-(bolt_d ** 2) / (2.0 * 0.035 ** 2)) * (yn < horizon_y)
        img = np.clip(img + bolt_glow[..., None] * np.array([0.55, 0.70, 1.0], dtype=np.float32) * 0.55 + bolt[..., None] * 1.0, 0.0, 1.0)

    # 6. Render Biome-Specific Subject & Geometry
    tex2d = _fbm_2d(H, W, 8, 8, rng, octaves=4)

    if biome in ("alpine_lake", "snowy_peaks", "arctic_glacier"):
        num_layers = 3
        has_snow = biome in ("snowy_peaks", "arctic_glacier") or rng.random() < 0.75
        for layer in range(num_layers):
            depth = layer / (num_layers - 1.0)  # 0 = far, 1 = near
            base_h = horizon_y - (0.24 - 0.06 * layer)
            ridge = base_h + _fbm_1d(W, 2 + layer * 2, rng, octaves=5) * (0.14 - 0.02 * layer)
            # Sharpen mountain peaks via abs ridge fold
            ridge -= np.abs(_fbm_1d(W, 3 + layer, rng, octaves=3)) * 0.08
            slope = np.gradient(ridge) * float(W)
            mask = _smoothstep(ridge - 0.004, ridge + 0.004, yn) * (yn <= horizon_y + 0.02 if biome != "snowy_peaks" else 1.0)

            light_dir = 1.0 if sun_x > 0.5 else -1.0
            lit = np.clip(0.5 + 0.5 * np.tanh(slope * light_dir * 0.9), 0.0, 1.0)[None, :, None]
            rock_dark = np.array([0.10, 0.13, 0.22], dtype=np.float32)
            rock_lit = np.array([0.36, 0.38, 0.48], dtype=np.float32) if not is_night_like else np.array([0.20, 0.26, 0.40], dtype=np.float32)
            if biome == "arctic_glacier":
                rock_dark = np.array([0.12, 0.30, 0.48], dtype=np.float32)
                rock_lit = np.array([0.58, 0.85, 0.98], dtype=np.float32)

            m_col = rock_dark * (1.0 - lit) + rock_lit * lit
            if has_snow:
                snow_line = ridge[None, :] + 0.085 + tex2d * 0.035
                snow_m = _smoothstep(snow_line + 0.015, snow_line - 0.015, yn)[..., None]
                snow_tint = np.array([0.96, 0.97, 1.0], dtype=np.float32)
                if sky_name in ("sunset", "sunrise", "crimson", "golden_hour"):
                    snow_tint = np.array([1.0, 0.86, 0.78], dtype=np.float32)
                snow_shd = snow_tint * 0.58 * np.array([0.78, 0.85, 1.0], dtype=np.float32)
                snow_rgb = snow_shd * (1.0 - lit) + snow_tint * lit
                m_col = m_col * (1.0 - snow_m) + snow_rgb * snow_m

            # Atmospheric haze toward horizon color for distant layers
            haze = (1.0 - depth) * 0.48
            m_col = m_col * (1.0 - haze) + horizon_col * haze
            m = mask[..., None]
            img = img * (1.0 - m) + m_col * m

        if biome in ("alpine_lake", "arctic_glacier"):
            img = _apply_water_reflection(img, horizon_y, sun_x, has_sun or has_moon, sky_name, rng)
            if biome == "arctic_glacier":
                # Floating ice floes on water
                floe_noise = _fbm_2d(H, W, 6, 10, rng, octaves=3)
                floes = _smoothstep(0.28, 0.34, floe_noise) * (yn > horizon_y + 0.05)
                img = img * (1.0 - floes[..., None]) + np.array([0.88, 0.96, 1.0], dtype=np.float32) * floes[..., None]
        else:
            # Foreground alpine valley / snow slope
            fg_y = horizon_y + _fbm_1d(W, 3, rng, octaves=3) * 0.04
            fg_m = _smoothstep(fg_y - 0.005, fg_y + 0.005, yn)[..., None]
            fg_col = (np.array([0.85, 0.90, 0.98], dtype=np.float32) if has_snow else np.array([0.14, 0.28, 0.18], dtype=np.float32)) * (0.8 + 0.2 * tex2d[..., None])
            img = img * (1.0 - fg_m) + np.clip(fg_col, 0.0, 1.0) * fg_m

    elif biome == "ocean_waves":
        img = _apply_water_reflection(img, horizon_y, sun_x, has_sun or has_moon, sky_name, rng, wave_amp=1.5)
        if rng.random() < 0.45:
            # Small sailboat silhouette on horizon
            bx = float(rng.uniform(0.32, 0.68))
            by = horizon_y + 0.015
            hull = (np.abs(xn - bx) < 0.035) & (yn > by) & (yn < by + 0.018)
            sail = (xn > bx - 0.004) & (xn < bx + 0.028 * (1.0 - (by - yn) / 0.075)) & (yn <= by) & (yn > by - 0.075)
            bm = (hull | sail)[..., None].astype(np.float32)
            img = img * (1.0 - bm) + np.array([0.08, 0.09, 0.14], dtype=np.float32) * bm
            de_parts.append("mit Segelboot")
            en_parts.append("with sailboat")

    elif biome == "cyberpunk_city":
        horizon_y = 0.64
        # Back & front skyscraper silhouettes + glowing windows + neon glow
        neon_a = np.array([0.0, 0.92, 1.0], dtype=np.float32)
        neon_b = np.array([1.0, 0.16, 0.72], dtype=np.float32)
        neon_c = np.array([1.0, 0.78, 0.22], dtype=np.float32)

        # Horizon neon bloom
        bloom = np.exp(-((yn - horizon_y) ** 2) / (2.0 * 0.09 ** 2))[..., None]
        img = np.clip(img + bloom * (0.5 * neon_a + 0.5 * neon_b) * 0.38, 0.0, 1.0)

        for layer in range(2):
            num_b = 14 if layer == 0 else 10
            edges = np.linspace(0.0, 1.0, num_b + 1)
            b_color = np.array([0.07, 0.08, 0.16], dtype=np.float32) if layer == 0 else np.array([0.03, 0.04, 0.09], dtype=np.float32)
            for bi in range(num_b):
                x0_b = edges[bi] - 0.008 * layer
                x1_b = edges[bi + 1] - float(rng.uniform(0.0, 0.015))
                top_b = horizon_y - float(rng.uniform(0.10, 0.36 if layer == 1 else 0.26))
                in_b = (xn >= x0_b) & (xn <= x1_b) & (yn >= top_b) & (yn <= horizon_y)
                img[in_b] = b_color

                # Procedural lit window grid
                win_x = ((xn - x0_b) * 180.0) % 1.0
                win_y = ((yn - top_b) * 150.0) % 1.0
                cell_x = ((xn - x0_b) * 180.0).astype(np.int32)
                cell_y = ((yn - top_b) * 150.0).astype(np.int32)
                cell_hash = ((cell_x * 73856093) ^ (cell_y * 19349663) ^ (bi * 83492791 + seed)) & 255
                win_on = in_b & (win_x > 0.28) & (win_x < 0.74) & (win_y > 0.25) & (win_y < 0.72) & (cell_hash > (135 if layer == 0 else 110))
                w_col = neon_c if (bi % 3 == 0) else (neon_a if bi % 3 == 1 else neon_b)
                img[win_on] = w_col * (0.72 if layer == 0 else 0.95)

        img = _apply_water_reflection(img, horizon_y, 0.5, False, "night", rng, wave_amp=0.9)

    elif biome == "space_ring_planet":
        # Nebula wisps in background
        neb = _fbm_2d(H, W, 3, 3, rng, octaves=4)
        neb_m = np.clip(neb + 0.15, 0.0, 1.0)[..., None]
        c1 = np.array([0.52, 0.12, 0.85], dtype=np.float32) if sky_name != "crimson" else np.array([0.85, 0.16, 0.22], dtype=np.float32)
        c2 = np.array([0.10, 0.65, 0.92], dtype=np.float32)
        img = np.clip(img + neb_m * (c1 * xn[..., None] + c2 * (1.0 - xn[..., None])) * 0.42, 0.0, 1.0)

        px, py = 0.50 + float(rng.uniform(-0.08, 0.08)), 0.50 + float(rng.uniform(-0.06, 0.06))
        pr = float(rng.uniform(0.18, 0.24))
        dx = xn - px
        dy = yn - py

        # Tilted coordinate system for Saturn-like rings
        tilt = float(rng.uniform(-0.38, 0.38))
        ct, st = math.cos(tilt), math.sin(tilt)
        rx = dx * ct + dy * st
        ry = (-dx * st + dy * ct) * 3.2  # foreshortened ellipse
        r_ring = np.sqrt(rx ** 2 + ry ** 2)
        ring_band = (r_ring > pr * 1.28) & (r_ring < pr * 2.25)
        ring_stripes = 0.55 + 0.45 * np.sin(r_ring * 140.0)
        ring_col = np.array([0.92, 0.78, 0.56], dtype=np.float32) if sky_name != "crimson" else np.array([0.96, 0.55, 0.42], dtype=np.float32)

        # Back half of rings (behind planet: ry < 0)
        back_ring = ring_band & (ry < 0)
        br_a = (back_ring.astype(np.float32) * ring_stripes * 0.72)[..., None]
        img = img * (1.0 - br_a) + ring_col * br_a

        # 3D Sphere shading for planet
        r2 = (dx / pr) ** 2 + (dy / pr) ** 2
        in_p = r2 <= 1.0
        nz = np.sqrt(np.clip(1.0 - r2, 0.0, 1.0))
        lx, ly, lz = -0.62, -0.45, 0.64
        ndotl = np.clip((dx / pr) * lx + (dy / pr) * ly + nz * lz, 0.03, 1.0)
        bands = 0.82 + 0.18 * np.sin((dy / pr) * 18.0 + tex2d * 2.2)
        p_base = np.array([0.86, 0.52, 0.30], dtype=np.float32) if sky_name == "crimson" else np.array([0.32, 0.64, 0.92], dtype=np.float32)
        if rng.random() < 0.45:
            p_base = np.array([0.88, 0.68, 0.36], dtype=np.float32)
        p_rgb = p_base * (ndotl * bands)[..., None]
        # Rim atmosphere glow
        rim = (np.pow(1.0 - nz, 3.0) * in_p * ndotl)[..., None]
        p_rgb = np.clip(p_rgb + rim * np.array([0.45, 0.80, 1.0], dtype=np.float32) * 0.65, 0.0, 1.0)
        p_mask = _smoothstep(pr + 0.004, pr - 0.004, np.sqrt(dx ** 2 + dy ** 2))[..., None]
        img = img * (1.0 - p_mask) + p_rgb * p_mask

        # Front half of rings (in front of planet: ry >= 0)
        front_ring = ring_band & (ry >= 0)
        fr_a = (front_ring.astype(np.float32) * ring_stripes * 0.82)[..., None]
        img = img * (1.0 - fr_a) + ring_col * fr_a

    elif biome == "galaxy_nebula":
        # Spiral glowing galaxy + rich cosmic dust filaments
        cx, cy = 0.5 + float(rng.uniform(-0.08, 0.08)), 0.5 + float(rng.uniform(-0.08, 0.08))
        dx = (xn - cx) * 1.15
        dy = (yn - cy) * 1.65
        rad = np.sqrt(dx ** 2 + dy ** 2)
        ang = np.arctan2(dy, dx)
        spiral = 0.5 + 0.5 * np.cos(2.0 * ang - rad * 15.0 + tex2d * 2.4)
        core = np.exp(-(rad ** 2) / (2.0 * 0.09 ** 2))
        arms = np.exp(-(rad ** 2) / (2.0 * 0.30 ** 2)) * spiral
        neb_f = np.clip(_fbm_2d(H, W, 4, 4, rng, octaves=5) + 0.25, 0.0, 1.0)

        col_arm = np.array([0.78, 0.22, 0.96], dtype=np.float32)
        col_cyan = np.array([0.14, 0.82, 0.98], dtype=np.float32)
        col_core = np.array([1.0, 0.94, 0.80], dtype=np.float32)
        img = np.clip(
            img
            + (arms * neb_f)[..., None] * col_arm * 0.85
            + (arms * (1.0 - spiral))[..., None] * col_cyan * 0.55
            + core[..., None] * col_core * 0.95,
            0.0,
            1.0,
        )

    elif biome == "volcano_lava":
        vx = 0.5 + float(rng.uniform(-0.08, 0.08))
        peak_y = horizon_y - 0.30
        crater_w = 0.055
        # Cone profile with flat crater rim
        cone_y = peak_y + np.maximum(0.0, np.abs(xn - vx) - crater_w) * 1.12 + _fbm_1d(W, 6, rng, octaves=3)[None, :] * 0.015

        # Smoke & ash plume rising from crater
        smoke_d = np.abs(xn - (vx + (peak_y - yn) * 0.18 + tex2d * 0.08))
        smoke_m = np.exp(-(smoke_d ** 2) / (2.0 * 0.11 ** 2)) * (yn < peak_y + 0.02)
        crater_glow = np.exp(-(((xn - vx) ** 2 + (yn - peak_y) ** 2)) / (2.0 * 0.09 ** 2))
        img = img * (1.0 - (smoke_m * 0.65)[..., None]) + np.array([0.18, 0.14, 0.16], dtype=np.float32) * (smoke_m * 0.65)[..., None]
        img = np.clip(img + crater_glow[..., None] * np.array([1.0, 0.38, 0.06], dtype=np.float32) * 0.85, 0.0, 1.0)

        v_mask = _smoothstep(cone_y - 0.004, cone_y + 0.004, yn) * (yn <= horizon_y + 0.08)
        rock = np.array([0.09, 0.07, 0.09], dtype=np.float32) * (0.75 + 0.35 * (tex2d + 0.5))[..., None]

        # Branching glowing lava streams down the volcano slope
        stream1 = vx + (yn - peak_y) * 0.22 + np.sin(yn * 32.0) * 0.018
        stream2 = vx - (yn - peak_y) * 0.28 + np.cos(yn * 27.0) * 0.020
        lava_d = np.minimum(np.abs(xn - stream1), np.abs(xn - stream2))
        lava_w = 0.012 + 0.014 * np.clip((yn - peak_y) / 0.35, 0.0, 1.0)
        lava_core = _smoothstep(lava_w, lava_w * 0.35, lava_d) * (yn >= peak_y)
        lava_halo = np.exp(-(lava_d ** 2) / (2.0 * (lava_w * 2.2) ** 2)) * (yn >= peak_y)
        v_rgb = np.clip(
            rock
            + lava_halo[..., None] * np.array([0.95, 0.22, 0.02], dtype=np.float32) * 0.75
            + lava_core[..., None] * np.array([1.0, 0.86, 0.22], dtype=np.float32),
            0.0,
            1.0,
        )
        m = v_mask[..., None]
        img = img * (1.0 - m) + v_rgb * m
        img = _apply_water_reflection(img, horizon_y + 0.06, vx, True, "crimson", rng, wave_amp=1.0)

    elif biome == "desert_pyramids":
        # Pyramids on horizon + sweeping golden/amber sand dunes
        for pi, (px, ps) in enumerate([(0.34, 0.15), (0.58, 0.21), (0.77, 0.11)]):
            py_top = horizon_y - ps
            half_w = np.maximum(0.0, (yn - py_top) * 0.85)
            in_pyr = (np.abs(xn - px) <= half_w) & (yn >= py_top) & (yn <= horizon_y + 0.02)
            right_side = xn >= px
            lit_face = np.array([0.92, 0.70, 0.38], dtype=np.float32) if not is_night_like else np.array([0.36, 0.32, 0.44], dtype=np.float32)
            shd_face = lit_face * 0.48
            img[in_pyr & (~right_side)] = lit_face if sun_x < 0.5 else shd_face
            img[in_pyr & right_side] = shd_face if sun_x < 0.5 else lit_face

        for d_idx in range(3):
            dy_base = horizon_y + d_idx * 0.11
            crest = dy_base + np.sin(xn * (5.0 + d_idx * 2.0) + d_idx * 1.7) * 0.035
            dm = _smoothstep(crest - 0.005, crest + 0.005, yn)[..., None]
            sand_lit = np.array([0.95, 0.72, 0.36], dtype=np.float32) if not is_night_like else np.array([0.24, 0.22, 0.36], dtype=np.float32)
            sand_shd = sand_lit * 0.62
            shade = (0.5 + 0.5 * np.cos(xn * (5.0 + d_idx * 2.0) + d_idx * 1.7))[..., None]
            d_col = sand_shd * (1.0 - shade) + sand_lit * shade
            img = img * (1.0 - dm) + d_col * dm

    elif biome == "aurora_pines":
        # Layered pine tree silhouettes + reflective snow/lake foreground
        for layer in range(3):
            base_y = horizon_y - 0.04 + layer * 0.05
            freq = 26 + layer * 10
            saw = np.abs(((xn[0] * freq) % 1.0) - 0.5) * 2.0
            tree_h = 0.09 + 0.04 * _fbm_1d(W, 5, rng, octaves=2)
            treeline = base_y - (1.0 - saw) * tree_h
            tm = _smoothstep(treeline - 0.004, treeline + 0.004, yn) * (yn <= horizon_y + 0.08)
            t_col = np.array([0.04, 0.12 - layer * 0.03, 0.10 - layer * 0.02], dtype=np.float32)
            m = tm[..., None]
            img = img * (1.0 - m) + t_col * m
        img = _apply_water_reflection(img, horizon_y + 0.06, sun_x, has_moon, sky_name, rng, wave_amp=0.8)

    elif biome == "tropical_beach":
        # Turquoise ocean + white surf foam + golden sand beach + curved palm trees
        ocean_m = (yn >= horizon_y) & (yn < 0.80)
        depth_t = np.clip((yn - horizon_y) / (0.80 - horizon_y), 0.0, 1.0)[..., None]
        deep_sea = np.array([0.04, 0.38, 0.72], dtype=np.float32) if not is_night_like else np.array([0.04, 0.14, 0.30], dtype=np.float32)
        shallow_turq = np.array([0.14, 0.86, 0.82], dtype=np.float32) if not is_night_like else np.array([0.08, 0.34, 0.42], dtype=np.float32)
        sea_col = deep_sea * (1.0 - depth_t) + shallow_turq * depth_t
        ripples = (0.92 + 0.08 * np.sin(yn * 180.0 + tex2d * 6.0))[..., None]
        om = ocean_m[..., None].astype(np.float32)
        img = img * (1.0 - om) + np.clip(sea_col * ripples, 0.0, 1.0) * om

        shore_line = 0.77 + 0.03 * np.sin(xn * 5.0 + 0.6)
        foam = np.exp(-((yn - shore_line) ** 2) / (2.0 * 0.009 ** 2))[..., None]
        sand_m = _smoothstep(shore_line - 0.006, shore_line + 0.008, yn)[..., None]
        sand_col = np.array([0.96, 0.86, 0.62], dtype=np.float32) if not is_night_like else np.array([0.28, 0.26, 0.32], dtype=np.float32)
        img = np.clip(img + foam * 0.75, 0.0, 1.0)
        img = img * (1.0 - sand_m) + sand_col * sand_m

        # Curved palm tree silhouette on left or right
        for side in [-1.0, 1.0]:
            if side == 1.0 and rng.random() < 0.4:
                continue
            base_px = 0.14 if side < 0 else 0.86
            top_px = base_px - side * 0.14
            top_py = 0.28
            t_p = np.clip((0.88 - yn) / (0.88 - top_py), 0.0, 1.0)
            trunk_x = base_px + (top_px - base_px) * (t_p ** 1.5)
            trunk_w = 0.016 * (1.0 - 0.55 * t_p)
            trunk = (np.abs(xn - trunk_x) < trunk_w) & (yn >= top_py) & (yn <= 0.88)
            dx_f = xn - top_px
            dy_f = yn - top_py
            r_f = np.sqrt(dx_f ** 2 + dy_f ** 2)
            ang_f = np.arctan2(dy_f, dx_f)
            fronds = (r_f < 0.15) & (np.cos(ang_f * 7.0) > 0.35) & (dy_f + (r_f ** 2) * 2.2 > -0.06)
            pm = (trunk | fronds)[..., None].astype(np.float32)
            p_dark = np.array([0.07, 0.14, 0.10], dtype=np.float32) if sky_name == "day" else np.array([0.05, 0.05, 0.08], dtype=np.float32)
            img = img * (1.0 - pm) + p_dark * pm

    elif biome == "flower_meadow":
        # Rolling green hills + colorful wildflower clusters in foreground
        for h_idx in range(2):
            hy = horizon_y - 0.04 + h_idx * 0.08 + np.sin(xn * (4.0 + h_idx * 2.0) + h_idx) * 0.04
            hm = _smoothstep(hy - 0.005, hy + 0.005, yn)[..., None]
            g_col = np.array([0.16 + 0.06 * h_idx, 0.52 + 0.10 * h_idx, 0.20], dtype=np.float32)
            if is_night_like:
                g_col *= 0.35
            g_col = g_col * (0.82 + 0.28 * (tex2d[..., None] + 0.5))
            img = img * (1.0 - hm) + np.clip(g_col, 0.0, 1.0) * hm

        # Dense perspective wildflower dots across foreground meadow
        f_colors = [
            np.array([1.0, 0.24, 0.36], dtype=np.float32),
            np.array([1.0, 0.86, 0.16], dtype=np.float32),
            np.array([0.76, 0.34, 1.0], dtype=np.float32),
            np.array([1.0, 0.98, 0.98], dtype=np.float32),
        ]
        for _ in range(180):
            fy = int(rng.integers(int(H * (horizon_y + 0.05)), H - 2))
            fx = int(rng.integers(2, W - 2))
            fc = f_colors[int(rng.integers(0, len(f_colors)))]
            if is_night_like:
                fc = fc * 0.55
            rad_px = 1 if fy < int(H * 0.75) else 2
            img[fy - rad_px : fy + rad_px + 1, fx - rad_px : fx + rad_px + 1] = fc

    elif biome == "canyon_mesa":
        # Terraced red-rock mesas & canyon walls
        for layer in range(3):
            raw = _fbm_1d(W, 3 + layer * 2, rng, octaves=4)
            # Quantize softly to flat-topped mesa plateaus
            mesa = horizon_y - (0.22 - layer * 0.06) + np.round(raw * 5.0) / 5.0 * 0.13
            mm = _smoothstep(mesa - 0.004, mesa + 0.004, yn)
            strata = 0.82 + 0.18 * np.sin(yn * 95.0 + tex2d * 1.5)[..., None]
            c_rock = np.array([0.78 - layer * 0.14, 0.30 - layer * 0.06, 0.16 - layer * 0.03], dtype=np.float32) * strata
            if is_night_like:
                c_rock *= 0.38
            m = mm[..., None]
            img = img * (1.0 - m) + np.clip(c_rock, 0.0, 1.0) * m

    elif biome == "synthwave_prism":
        # Perspective neon grid floor + glowing geometric crystal pyramid
        floor_m = yn >= horizon_y
        dy_f = np.maximum(yn - horizon_y, 0.004)
        u_persp = (xn - 0.5) / dy_f
        v_persp = 0.18 / dy_f
        gx = np.exp(-((np.sin(u_persp * math.pi * 1.8)) ** 2) / 0.012)
        gy = np.exp(-((np.sin(v_persp * math.pi * 2.5)) ** 2) / 0.018)
        grid_line = np.clip(np.maximum(gx, gy), 0.0, 1.0) * np.clip((yn - horizon_y) * 5.0, 0.0, 1.0)
        floor_bg = np.array([0.05, 0.02, 0.14], dtype=np.float32)
        grid_col = np.array([0.08, 0.92, 1.0], dtype=np.float32) * 0.7 + np.array([1.0, 0.15, 0.78], dtype=np.float32) * 0.3
        fm = floor_m[..., None].astype(np.float32)
        img = img * (1.0 - fm) + np.clip(floor_bg + grid_line[..., None] * grid_col, 0.0, 1.0) * fm

        # Central glowing crystal prism
        top_p = horizon_y - 0.24
        hw = (yn - top_p) * 0.58
        in_c = (np.abs(xn - 0.5) <= hw) & (yn >= top_p) & (yn <= horizon_y + 0.04)
        left_c = in_c & (xn < 0.5)
        right_c = in_c & (xn >= 0.5)
        img[left_c] = np.array([0.18, 0.85, 1.0], dtype=np.float32) * 0.85
        img[right_c] = np.array([0.78, 0.18, 0.95], dtype=np.float32) * 0.75

    # Assemble rich bilingual captions
    biome_labels = {
        "alpine_lake": ("Berge am Bergsee mit Spiegelung", "alpine mountains with lake reflection"),
        "snowy_peaks": ("Verschneite Alpengipfel im Winter", "snowy mountain peaks in winter"),
        "ocean_waves": ("Ozean und Meereswellen am Horizont", "ocean waves at the horizon"),
        "cyberpunk_city": ("Cyberpunk Stadt Skyline mit Neonlichtern am Wasser", "cyberpunk city skyline with neon lights and reflection"),
        "space_ring_planet": ("Ringplanet Saturn im Weltraum mit Sternen", "ringed planet in deep space with stars"),
        "galaxy_nebula": ("Leuchtende Galaxie und kosmischer Nebel im Weltraum", "glowing spiral galaxy nebula in space with stars"),
        "volcano_lava": ("Vulkanausbruch mit glühender roter Lava am Meer", "volcano eruption with glowing red lava"),
        "desert_pyramids": ("Sandwüste mit Pyramiden und Dünen", "desert dunes with ancient pyramids"),
        "aurora_pines": ("Nordlichter Aurora über Tannenwald am See", "northern lights aurora over pine forest and lake"),
        "tropical_beach": ("Tropischer Palmenstrand am türkisen Meer", "tropical beach with palm trees and turquoise ocean"),
        "flower_meadow": ("Grüne Blumenwiese im Frühling mit bunten Blumen", "green spring flower meadow with colorful flowers"),
        "arctic_glacier": ("Arktis Gletscher und Eisberge im kalten Polarmeer", "arctic glacier and icebergs on icy water"),
        "canyon_mesa": ("Rote Schlucht Canyon und Felsen", "red canyon mesa rock formations"),
        "synthwave_prism": ("Geometrisches Synthwave Kristall Prisma mit Neon Gitter", "synthwave crystal prism with glowing neon grid"),
    }
    sky_labels = {
        "sunset": ("bei Sonnenuntergang in Orange", "at warm orange sunset"),
        "sunrise": ("bei Sonnenaufgang", "at sunrise dawn"),
        "night": ("bei Nacht unter Sternenhimmel", "at night under starry sky"),
        "day": ("bei sonnigem Tag und blauem Himmel", "on a sunny day with blue sky"),
        "golden_hour": ("zur goldenen Stunde", "at golden hour"),
        "aurora": ("unter grünen Polarlichtern", "under emerald aurora borealis"),
        "crimson": ("unter karminrotem Abendrot", "under crimson red sky"),
        "cosmic_purple": ("unter violettem Himmel", "under purple violet sky"),
        "storm": ("im dramatischen Gewitter Sturm mit Blitz", "in a dramatic thunderstorm with lightning"),
        "emerald_sea": ("in smaragdgrün und türkis", "in emerald green and cyan tones"),
    }

    b_de, b_en = biome_labels[biome]
    s_de, s_en = sky_labels[sky_name]
    cel_de = " mit Sonne" if has_sun else (" mit Mond" if has_moon else "")
    cel_en = " with sun" if has_sun else (" with moon" if has_moon else "")
    cld_de = " und Wolken" if has_clouds else ""
    cld_en = " and clouds" if has_clouds else ""
    extra_de = (" " + " ".join(de_parts)) if de_parts else ""
    extra_en = (" " + " ".join(en_parts)) if en_parts else ""

    caption_de = f"{b_de} {s_de}{cel_de}{cld_de}{extra_de}".strip()
    caption_en = f"{b_en} {s_en}{cel_en}{cld_en}{extra_en}".strip()

    return GeneratedSample(
        img_256=np.clip(img, 0.0, 1.0).astype(np.float32),
        caption_de=caption_de,
        caption_en=caption_en,
        biome=biome,
        sky=sky_name,
    )


def _apply_water_reflection(
    img: np.ndarray,
    horizon_y: float,
    light_x: float,
    has_shimmer: bool,
    sky_name: str,
    rng: np.random.Generator,
    wave_amp: float = 1.0,
) -> np.ndarray:
    H, W, _ = img.shape
    h_px = int(round(horizon_y * H))
    if h_px >= H - 2:
        return img

    yy, xx = np.mgrid[h_px:H, 0:W].astype(np.float32)
    depth = (yy - h_px) / max(H - h_px - 1, 1)  # 0 at horizon -> 1 at bottom

    # Mirror vertical coordinate above horizon with perspective wave displacement
    ripple = np.sin((1.0 / np.maximum(depth, 0.04)) * 6.5 + xx * 0.08) * (4.5 * wave_amp * depth)
    src_y = np.clip((h_px - 1 - (yy - h_px) * 0.88 + ripple).astype(np.int32), 0, max(h_px - 1, 0))
    src_x = np.clip((xx + ripple * 1.4).astype(np.int32), 0, W - 1)

    refl = img[src_y, src_x]
    water_tint = np.array([0.04, 0.16, 0.28], dtype=np.float32) if sky_name != "emerald_sea" else np.array([0.03, 0.24, 0.26], dtype=np.float32)
    fresnel = (0.30 + 0.35 * depth)[..., None]
    water_rgb = refl * (1.0 - fresnel) + water_tint * fresnel

    if has_shimmer:
        xn_sub = xx / (W - 1.0)
        col_dist = np.abs(xn_sub - light_x)
        spread = 0.018 + 0.085 * depth
        sparkle = np.exp(-(col_dist ** 2) / (2.0 * spread ** 2)) * (0.55 + 0.45 * np.sin(yy * 1.9 + xx * 0.25))
        shim_col = np.array([1.0, 0.82, 0.50], dtype=np.float32) if sky_name in ("sunset", "sunrise", "golden_hour", "crimson") else np.array([0.88, 0.94, 1.0], dtype=np.float32)
        water_rgb = np.clip(water_rgb + (sparkle * 0.55)[..., None] * shim_col, 0.0, 1.0)

    out = img.copy()
    out[h_px:H] = np.clip(water_rgb, 0.0, 1.0)
    # Crisp shoreline horizon highlight
    out[h_px : min(H, h_px + 2)] = out[h_px : min(H, h_px + 2)] * 0.82 + 0.18 * refl[0:1]
    return out


def np_to_tensors(img_256: np.ndarray) -> Tuple[torch.Tensor, torch.Tensor]:
    """Converts [256, 256, 3] in [0, 1] -> (t_64 [3,64,64], t_256 [3,256,256]) in [-1, 1]."""
    pil_256 = Image.fromarray((np.clip(img_256, 0.0, 1.0) * 255.0).astype(np.uint8), mode="RGB")
    pil_64 = pil_256.resize((64, 64), resample=Image.Resampling.BOX)

    arr_256 = np.asarray(pil_256, dtype=np.float32) / 127.5 - 1.0
    arr_64 = np.asarray(pil_64, dtype=np.float32) / 127.5 - 1.0

    t_256 = torch.from_numpy(arr_256).permute(2, 0, 1).contiguous()
    t_64 = torch.from_numpy(arr_64).permute(2, 0, 1).contiguous()
    return t_64, t_256


def tensor_to_png_bytes(tensor_chw: torch.Tensor, resize_to: Optional[int] = None) -> bytes:
    arr = ((tensor_chw.detach().cpu().clamp(-1.0, 1.0) + 1.0) * 127.5).byte().permute(1, 2, 0).numpy()
    pil = Image.fromarray(arr, mode="RGB")
    if resize_to is not None and pil.size != (resize_to, resize_to):
        pil = pil.resize((resize_to, resize_to), resample=Image.Resampling.NEAREST)
    buf = io.BytesIO()
    pil.save(buf, format="PNG")
    return buf.getvalue()


class CompositionalDiffusionDataset(Dataset):
    """In-memory high-speed compositional dataset + user-uploaded custom fine-tuning pairs."""

    def __init__(self, num_base_samples: int = 560, base_seed: int = 1000):
        self.items_64: List[torch.Tensor] = []
        self.items_256: List[torch.Tensor] = []
        self.captions_de: List[str] = []
        self.captions_en: List[str] = []
        self.biomes: List[str] = []
        self.custom_items: List[Tuple[torch.Tensor, torch.Tensor, str]] = []

        for idx in range(num_base_samples):
            sample = render_compositional_scene(base_seed + idx * 17)
            t64, t256 = np_to_tensors(sample.img_256)
            self.items_64.append(t64)
            self.items_256.append(t256)
            self.captions_de.append(sample.caption_de)
            self.captions_en.append(sample.caption_en)
            self.biomes.append(sample.biome)

    def add_custom_sample(self, pil_img: Image.Image, caption: str) -> Dict[str, object]:
        rgb = pil_img.convert("RGB").resize((256, 256), resample=Image.Resampling.BICUBIC)
        arr = np.asarray(rgb, dtype=np.float32) / 255.0
        t64, t256 = np_to_tensors(arr)
        # Weight custom samples x8 in sampling pool so fine-tuning adapts rapidly!
        for _ in range(8):
            self.custom_items.append((t64, t256, caption.strip()))
        return {
            "custom_count": len(self.custom_items) // 8,
            "caption": caption.strip(),
        }

    def __len__(self) -> int:
        return len(self.items_64) + len(self.custom_items)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor, str]:
        base_n = len(self.items_64)
        if idx >= base_n:
            t64, t256, cap = self.custom_items[idx - base_n]
            if torch.rand(1).item() < 0.5:
                t64 = torch.flip(t64, dims=[2])
                t256 = torch.flip(t256, dims=[2])
            return t64, t256, cap

        t64 = self.items_64[idx]
        t256 = self.items_256[idx]
        # Randomly alternate between German & English captions during training for bilingual mastery!
        cap = self.captions_de[idx] if torch.rand(1).item() < 0.6 else self.captions_en[idx]
        if torch.rand(1).item() < 0.5:
            t64 = torch.flip(t64, dims=[2])
            t256 = torch.flip(t256, dims=[2])
        return t64, t256, cap
