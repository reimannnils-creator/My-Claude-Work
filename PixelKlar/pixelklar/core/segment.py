"""KI-Freistellung: berechnet eine Alpha-Maske mit einem Segmentierungsmodell."""

from __future__ import annotations

import cv2
import numpy as np
from PIL import Image

from .models import SEGMENT, ModelInfo, get_session


def _input_size(session, model: ModelInfo) -> tuple[int, int]:
    shape = session.get_inputs()[0].shape
    try:
        h, w = int(shape[2]), int(shape[3])
        if h > 0 and w > 0:
            return h, w
    except (TypeError, ValueError, IndexError):
        pass
    return model.input_size, model.input_size


def _preprocess(image: np.ndarray, size: tuple[int, int], mean, std) -> np.ndarray:
    h, w = size
    im = Image.fromarray(image).resize((w, h), Image.Resampling.LANCZOS)
    arr = np.asarray(im, dtype=np.float32)
    arr = arr / max(float(arr.max()), 1e-6)
    arr = (arr - np.asarray(mean, np.float32)) / np.asarray(std, np.float32)
    return arr.transpose(2, 0, 1)[None].astype(np.float32)


def _run(session, model: ModelInfo, image: np.ndarray) -> np.ndarray:
    size = _input_size(session, model)
    tensor = _preprocess(image, size, model.mean, model.std)
    out = session.run(None, {session.get_inputs()[0].name: tensor})[0]
    pred = np.asarray(out, dtype=np.float32)
    while pred.ndim > 2:
        pred = pred[0]
    if model.sigmoid:
        pred = 1.0 / (1.0 + np.exp(-np.clip(pred, -50, 50)))
    else:
        lo, hi = float(pred.min()), float(pred.max())
        pred = (pred - lo) / (hi - lo) if hi - lo > 1e-6 else np.zeros_like(pred)
    return pred


def predict_alpha(image: np.ndarray, model: ModelInfo, tta: bool = False) -> np.ndarray:
    """Liefert eine Alpha-Maske (float32, 0..1) in Originalgröße.

    tta: Test-Time-Augmentation – zusätzlicher Durchlauf mit gespiegeltem Bild,
    beide Ergebnisse werden gemittelt (stabilere Kanten, doppelte Rechenzeit).
    """
    if model.kind != SEGMENT:
        raise ValueError(f"{model.name} ist kein Freistellmodell")
    session = get_session(model.paths()[0])
    pred = _run(session, model, image)
    if tta:
        flipped = _run(session, model, np.ascontiguousarray(image[:, ::-1]))
        pred = (pred + flipped[:, ::-1]) * 0.5
    h, w = image.shape[:2]
    interp = cv2.INTER_CUBIC if max(h, w) > max(pred.shape) else cv2.INTER_AREA
    alpha = cv2.resize(pred, (w, h), interpolation=interp)
    return np.clip(alpha, 0.0, 1.0).astype(np.float32)
