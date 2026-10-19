"""Tests für die Bildverarbeitung (ohne Oberfläche).

Tests, die KI-Modelle brauchen, werden übersprungen, wenn die Modelle nicht installiert sind.
"""

from __future__ import annotations

import cv2
import numpy as np
import pytest

from pixelklar.core import models as M
from pixelklar.core.compose import (
    BackgroundParams,
    CropParams,
    apply_crop,
    compose,
    crop_rect,
    estimate_foreground,
    outline_alpha,
    resize_output,
)
from pixelklar.core.document import Document, apply_overrides
from pixelklar.core.imageio import load_image, load_mask, save_image
from pixelklar.core.inpaint import InpaintParams, inpaint
from pixelklar.core.pipeline import ExportParams, ProcessSettings, finalize
from pixelklar.core.refine import MaskParams, edge_refine, guided_filter, refine_alpha, sample_at
from pixelklar.core.selection import brush_stamp, grabcut, magic_wand, polygon_mask, stroke


@pytest.fixture
def scene():
    """Grauer Hintergrund mit rotem Kreis (Motiv) und weichem KI-Rohmaske."""
    h, w = 240, 320
    img = np.full((h, w, 3), 90, np.uint8)
    yy, xx = np.mgrid[0:h, 0:w]
    circle = (xx - 160) ** 2 + (yy - 120) ** 2 <= 70 ** 2
    img[circle] = (220, 40, 40)
    # Wie eine KI-Maske aus niedriger Auflösung: verkleinert berechnet, dann hochskaliert
    small = cv2.resize(circle.astype(np.float32), (w // 8, h // 8), interpolation=cv2.INTER_AREA)
    raw = np.clip(cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC), 0, 1).astype(np.float32)
    return img, raw, circle


# ----------------------------------------------------------------------------- Maske

def test_refine_defaults_keep_shape(scene):
    img, raw, circle = scene
    a = refine_alpha(raw, img, MaskParams())
    assert a.dtype == np.float32 and a.shape == raw.shape
    assert a[circle].mean() > 0.95
    assert a[~circle].mean() < 0.05


def test_edge_refine_snaps_to_image_edge(scene):
    img, raw, circle = scene
    a = edge_refine(img, raw, 6, 1e-4)
    err_before = np.abs((raw > 0.5) != circle).mean()
    err_after = np.abs((a > 0.5) != circle).mean()
    assert err_after <= err_before


def test_guided_filter_identity_on_flat():
    g = np.full((50, 60, 3), 0.5, np.float32)
    p = np.full((50, 60), 0.7, np.float32)
    assert np.allclose(guided_filter(g, p, 4, 1e-3), 0.7, atol=1e-3)


def test_sample_at_large_counts():
    img = np.arange(100, dtype=np.float32).reshape(10, 10)
    xs = np.full(50000, 3.0)
    ys = np.full(50000, 2.0)
    v = sample_at(img, xs, ys)
    assert v.shape == (50000,) and np.allclose(v, 23.0)


def test_levels_binarize_invert(scene):
    img, raw, _ = scene
    a = refine_alpha(raw, img, MaskParams(edge_refine=False, binarize=True, threshold=0.5))
    assert set(np.unique(a)).issubset({0.0, 1.0})
    inv = refine_alpha(raw, img, MaskParams(edge_refine=False, invert=True))
    assert inv[120, 160] < 0.01 and inv[5, 5] > 0.99


def test_islands_holes_largest(scene):
    img, raw, _ = scene
    noisy = raw.copy()
    noisy[10:14, 10:14] = 1.0          # kleine Insel
    noisy[118:122, 158:162] = 0.0      # kleines Loch
    p = MaskParams(edge_refine=False, remove_islands=0.1, fill_holes=0.1)
    a = refine_alpha(noisy, img, p)
    assert a[12, 12] == 0.0
    assert a[120, 160] == 1.0
    big = noisy.copy()
    big[0:40, 0:40] = 1.0
    a2 = refine_alpha(big, img, MaskParams(edge_refine=False, keep_largest=True))
    assert a2[20, 20] == 0.0 and a2[120, 130] > 0.9


def test_shift_and_feather(scene):
    img, raw, _ = scene
    base = refine_alpha(raw, img, MaskParams(edge_refine=False)).sum()
    grown = refine_alpha(raw, img, MaskParams(edge_refine=False, shift=5)).sum()
    shrunk = refine_alpha(raw, img, MaskParams(edge_refine=False, shift=-5)).sum()
    assert shrunk < base < grown
    soft = refine_alpha(raw, img, MaskParams(edge_refine=False, binarize=True, feather=3))
    assert ((soft > 0.05) & (soft < 0.95)).sum() > 0


def test_params_roundtrip():
    p = MaskParams(shift=-3, feather=2.5, binarize=True)
    q = MaskParams.from_dict(p.to_dict())
    assert q == p
    b = BackgroundParams.from_dict({"color": [1, 2, 3], "mode": "color", "unknown": 5})
    assert b.color == (1, 2, 3) and b.mode == "color"
    s = ProcessSettings.from_dict(ProcessSettings().to_dict())
    assert s.to_dict() == ProcessSettings().to_dict()


# ----------------------------------------------------------------------------- Komposition

@pytest.mark.parametrize("mode", ["transparent", "color", "gradient", "blur", "grayscale", "original", "image"])
def test_compose_modes(scene, mode):
    img, raw, circle = scene
    a = refine_alpha(raw, img, MaskParams())
    out = compose(img, a, BackgroundParams(mode=mode, shadow=True, outline=True))
    assert out.shape == img.shape[:2] + (4,) and out.dtype == np.uint8
    if mode == "transparent":
        assert out[5, 5, 3] == 0
    else:
        assert out[..., 3].min() == 255
    # Motivmitte bleibt erhalten
    assert tuple(out[120, 160, :3]) == (220, 40, 40)


def test_color_background_blend(scene):
    img, raw, circle = scene
    a = refine_alpha(raw, img, MaskParams(edge_refine=False, binarize=True))
    out = compose(img, a, BackgroundParams(mode="color", color=(0, 0, 255), decontaminate=False))
    assert tuple(out[5, 5, :3]) == (0, 0, 255)


def test_decontaminate_only_soft_pixels(scene):
    img, raw, _ = scene
    fg = estimate_foreground(img, raw)
    hard = (raw == 0) | (raw == 1)
    assert np.array_equal(fg[hard], img[hard])


def test_outline_alpha_width():
    a = np.zeros((100, 100), np.float32)
    a[40:60, 40:60] = 1
    ol = outline_alpha(a, 10, 0)
    assert ol[50, 31] == 1.0 and ol[50, 25] == 0.0


def test_crop_and_resize(scene):
    img, raw, _ = scene
    a = (raw * 255).astype(np.uint8)
    rect = crop_rect(a, CropParams(enabled=True, aspect="1:1", padding=0), (320, 240))
    x0, y0, x1, y1 = rect
    assert abs((x1 - x0) - (y1 - y0)) <= 1
    rgba = np.dstack([img, a])
    cropped = apply_crop(rgba, (-10, -10, 50, 50))
    assert cropped.shape == (60, 60, 4) and cropped[0, 0, 3] == 0
    small = resize_output(rgba, "long", 160)
    assert small.shape[:2] == (120, 160)


def test_finalize_pipeline(scene):
    img, raw, _ = scene
    rgba, mask = finalize(img, raw, BackgroundParams(), CropParams(enabled=True, padding=10),
                          ExportParams(resize_mode="scale", resize_value=50))
    assert rgba.shape[:2] == mask.shape


# ----------------------------------------------------------------------------- Auswahl/Pinsel

def test_brush_stroke_and_erase():
    layer = np.zeros((100, 100), np.uint8)
    rect = stroke(layer, (10, 50), (90, 50), 5, 1.0)
    assert rect is not None and layer[50, 50] == 255 and layer[10, 10] == 0
    stroke(layer, (50, 50), (50, 50), 8, 1.0, erase=True)
    assert layer[50, 50] == 0 and layer[50, 20] == 255
    assert brush_stamp(10, 0.5).max() == 1.0


def test_polygon_wand_grabcut(scene):
    img, _, circle = scene
    m = polygon_mask(img.shape[:2], [(10, 10), (100, 10), (100, 100), (10, 100)])
    assert m[50, 50] == 255 and m[150, 150] == 0
    ro = img.copy()
    ro.setflags(write=False)  # wie von Pillow geladene Bilder
    w = magic_wand(ro, 160, 120, tolerance=10)
    assert (w > 0)[circle].mean() > 0.95 and (w > 0)[~circle].mean() < 0.05
    g = grabcut(img, (80, 40, 240, 200))
    assert ((g > 0) == circle).mean() > 0.9


# ----------------------------------------------------------------------------- Dokument

def test_document_undo_redo(scene):
    img, raw, _ = scene
    doc = Document(img)
    doc.set_raw(raw, "KI")
    doc.begin("Pinsel", "keep")
    doc.keep[0:10, 0:10] = 255
    assert doc.can_undo()
    final = doc.final_alpha(MaskParams(edge_refine=False))
    assert final[5, 5] == 1.0
    assert doc.undo() == "Pinsel"
    assert doc.keep.max() == 0
    assert doc.redo() == "Pinsel"
    assert doc.keep[5, 5] == 255
    doc.undo()
    doc.undo()
    assert doc.raw is None


def test_overrides():
    base = np.full((4, 4), 0.5, np.float32)
    keep = np.zeros((4, 4), np.uint8)
    drop = np.zeros((4, 4), np.uint8)
    keep[0, 0] = 255
    drop[1, 1] = 255
    out = apply_overrides(base, keep, drop)
    assert out[0, 0] == 1.0 and out[1, 1] == 0.0 and out[2, 2] == 0.5


# ----------------------------------------------------------------------------- Inpainting / IO

@pytest.mark.parametrize("method", ["telea", "ns"])
def test_inpaint_classic(method):
    img = np.full((120, 160, 3), 128, np.uint8)
    img[50:70, 70:90] = (255, 0, 0)
    mask = np.zeros((120, 160), np.uint8)
    mask[50:70, 70:90] = 255
    out = inpaint(img, mask, InpaintParams(method=method, grow=2))
    assert np.abs(out[60, 80].astype(int) - 128).max() < 20
    assert np.array_equal(out[0:20, 0:20], img[0:20, 0:20])


@pytest.mark.parametrize("fmt,ext", [("PNG", ".png"), ("WebP", ".webp"), ("TIFF", ".tif"), ("JPEG", ".jpg")])
def test_save_load_roundtrip(tmp_path, fmt, ext):
    rgba = np.zeros((20, 30, 4), np.uint8)
    rgba[..., 0] = 200
    rgba[5:15, 5:25, 3] = 255
    p = save_image(tmp_path / f"x{ext}", rgba, fmt, quality=100)
    rgb, alpha = load_image(p)
    assert rgb.shape == (20, 30, 3)
    if fmt == "JPEG":
        assert alpha is None
    else:
        assert alpha is not None and alpha[10, 10] == 255 and alpha[0, 0] == 0
        m = load_mask(p)
        assert m[10, 10] == 255


# ----------------------------------------------------------------------------- Modelle

def test_model_catalog_consistent():
    ids = [m.id for m in M.MODELS]
    assert len(ids) == len(set(ids))
    for m in M.MODELS:
        assert m.files and all(f.url.startswith("https://") for f in m.files)
        assert m.kind in (M.SEGMENT, M.SAM, M.INPAINT)
    for meth in ("lama", "migan"):
        assert M.get_model(meth).kind == M.INPAINT


def _need(model_id):
    if not M.get_model(model_id).is_installed():
        pytest.skip(f"Modell {model_id} nicht installiert")


def test_segment_model(scene):
    _need("u2netp")
    from pixelklar.core.segment import predict_alpha

    img, _, circle = scene
    a = predict_alpha(img, M.get_model("u2netp"), tta=True)
    assert a.shape == circle.shape
    assert a[circle].mean() > a[~circle].mean()


def test_sam_box_selection(scene):
    _need("sam-vit-b")
    from pixelklar.core.sam import SamPredictor

    img, _, circle = scene
    p = SamPredictor(M.get_model("sam-vit-b"))
    p.set_image(img)
    m = p.predict([], (80, 40, 240, 200)) > 0.5
    assert (m == circle).mean() > 0.9
    m2 = p.predict([(160, 120, 1)]) > 0.5
    assert m2[120, 160]


@pytest.mark.parametrize("method", ["lama", "migan"])
def test_inpaint_models(method):
    _need(method)
    img = np.full((300, 400, 3), 100, np.uint8)
    img[::20] = 160
    img[120:180, 180:240] = (250, 0, 0)
    mask = np.zeros((300, 400), np.uint8)
    mask[120:180, 180:240] = 255
    out = inpaint(img, mask, InpaintParams(method=method))
    assert out[150, 210, 0] < 200  # Rot ist verschwunden
    assert np.array_equal(out[0:50, 0:50], img[0:50, 0:50])
