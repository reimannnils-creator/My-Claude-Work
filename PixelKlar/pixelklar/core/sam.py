"""Segment Anything: Objektauswahl per Klickpunkten und/oder Rechteck."""

from __future__ import annotations

import cv2
import numpy as np

from .models import ModelInfo, get_session

TARGET = 1024


class SamPredictor:
    def __init__(self, model: ModelInfo):
        self.model = model
        enc_path, dec_path = model.paths()
        self.encoder = get_session(enc_path)
        self.decoder = get_session(dec_path)
        self.embedding: np.ndarray | None = None
        self.image_id: object = None
        self.orig_size = (0, 0)
        self.scale = 1.0
        self.resized = (0, 0)

    def set_image(self, image: np.ndarray, image_id: object = None) -> None:
        """Berechnet das Bild-Embedding (der langsame Schritt, einmal pro Bild)."""
        if image_id is not None and image_id == self.image_id and self.embedding is not None:
            return
        h, w = image.shape[:2]
        s = TARGET / max(h, w)
        nh, nw = int(h * s + 0.5), int(w * s + 0.5)
        resized = cv2.resize(image, (nw, nh), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR)
        inp = self.encoder.get_inputs()[0]
        if len(inp.shape) == 3:
            # samexporter-Format: HxWx3 float, Normalisierung im Modell
            feed = resized.astype(np.float32)
        else:
            mean = np.array([123.675, 116.28, 103.53], np.float32)
            std = np.array([58.395, 57.12, 57.375], np.float32)
            norm = (resized.astype(np.float32) - mean) / std
            pad = np.zeros((TARGET, TARGET, 3), np.float32)
            pad[:nh, :nw] = norm
            feed = pad.transpose(2, 0, 1)[None]
        self.embedding = self.encoder.run(None, {inp.name: feed})[0]
        self.image_id = image_id
        self.orig_size = (h, w)
        self.scale = s
        self.resized = (nh, nw)

    def predict(self, points: list[tuple[float, float, int]],
                box: tuple[float, float, float, float] | None = None) -> np.ndarray:
        """points: [(x, y, label)] mit label 1 = gehört dazu, 0 = gehört nicht dazu.

        Rückgabe: Wahrscheinlichkeitsmaske float32 (0..1) in Originalgröße.
        """
        if self.embedding is None:
            raise RuntimeError("Kein Bild gesetzt")
        coords, labels = [], []
        for x, y, lab in points:
            coords.append((x, y))
            labels.append(1 if lab else 0)
        if box is not None:
            x0, y0, x1, y1 = box
            coords += [(min(x0, x1), min(y0, y1)), (max(x0, x1), max(y0, y1))]
            labels += [2, 3]
        if not coords:
            return np.zeros(self.orig_size, np.float32)
        if box is None:
            coords.append((0.0, 0.0))
            labels.append(-1)
        pc = (np.asarray(coords, np.float32) * self.scale)[None]
        pl = np.asarray(labels, np.float32)[None]
        nh, nw = self.resized
        _masks, iou, low_res = self.decoder.run(None, {
            "image_embeddings": self.embedding,
            "point_coords": pc,
            "point_labels": pl,
            "mask_input": np.zeros((1, 1, 256, 256), np.float32),
            "has_mask_input": np.zeros(1, np.float32),
            "orig_im_size": np.array([nh, nw], np.float32),
        })
        best = int(np.argmax(iou[0])) if iou.shape[-1] > 1 else 0
        # Die im Modell eingebaute Hochskalierung liefert bei Rechteck-Eingaben teils leere
        # Masken. Daher wie im Original-SAM selbst skalieren: 256² → 1024² (gepolstert),
        # Polsterung abschneiden, dann auf Originalgröße.
        low = low_res[0, best].astype(np.float32)
        logits = cv2.resize(low, (TARGET, TARGET), interpolation=cv2.INTER_LINEAR)[:nh, :nw]
        h, w = self.orig_size
        logits = cv2.resize(logits, (w, h), interpolation=cv2.INTER_LINEAR)
        # Weiche, aber klar begrenzte Kante
        return (1.0 / (1.0 + np.exp(-np.clip(logits * 4.0, -30, 30)))).astype(np.float32)
