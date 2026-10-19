"""Schnelltest für scripts/make_am_mels.py (Batch-Planung)."""
import importlib.util
from pathlib import Path

import numpy as np

_spec = importlib.util.spec_from_file_location("make_am_mels", Path(__file__).resolve().parents[1] / "scripts" / "make_am_mels.py")
mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mod)


def test_plan_buckets_budget_und_vollstaendigkeit():
    lengths = np.array([100, 500, 50, 300, 20, 700, 10])
    order = np.argsort(-lengths)
    batches = mod.plan_buckets(lengths, order, max_frames=1000, max_items=3)
    assert sorted(i for b in batches for i in b) == list(range(len(lengths)))
    for b in batches:
        assert len(b) <= 3 and len(b) * max(lengths[i] for i in b) <= 1000 or len(b) == 1
