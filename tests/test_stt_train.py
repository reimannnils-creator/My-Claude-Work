"""Tests für Daten-Pipeline, Training (Overfit, Resume) und Export – auf winzigen synthetischen Daten."""
from __future__ import annotations

import json

import numpy as np
import pytest
import torch

from stimme.stt.augment import AugmentConfig, spec_augment, tempo_stretch
from stimme.stt.data import (CharTokenizer, STTCorpus, TrainLoader, collate, dev_subset, eval_batches, load_feat_meta,
                             make_plan, write_synthetic_corpus)
from stimme.stt.eval import evaluate
from stimme.stt.export import export
from stimme.stt.model import build_model, load_inference
from stimme.stt.train import load_config, train

torch.set_num_threads(1)

TINY = [
    "model.d_model=64", "model.n_layers=3", "model.n_heads=2", "model.strides=[2,2]", "model.inter_ctc_layer=2",
    "model.conv_kernel=7", "model.dropout=0.0", 'data.bpe="bpe.json"', "data.max_frames=1500", "data.min_utt_frames=20",
    "data.max_utt_frames=600", "train.eval_utts=16", "optim.lr=3e-3", "optim.warmup_frac=0.05", "optim.ema_decay=0.99",
    "augment.strength_start=1.0", "augment.time_masks=1", "augment.freq_masks=1", "train.log_every_s=1000",
]


@pytest.fixture(scope="module")
def syn(tmp_path_factory):
    return write_synthetic_corpus(tmp_path_factory.mktemp("syn"), n_train=96, n_dev=24, n_test=8)


def _cfg(extra=()):
    return load_config(None, TINY + list(extra))


def _corpus(syn, split="train", strides=(2, 2), **kw):
    return STTCorpus(syn, split, CharTokenizer.load(syn / "bpe.json"), list(strides), 20, 600, **kw)


# ---- Daten ----------------------------------------------------------------------------------
def test_corpus_features_normalized_and_disjoint_splits(syn):
    c = _corpus(syn)
    x = c.features(0)
    assert x.shape == (c.n_frames[0], 80) and x.dtype == np.float32
    allx = np.concatenate([c.features(i) for i in range(c.n)])
    assert abs(allx.mean()) < 0.5 and 0.5 < allx.std() < 1.6
    dev = _corpus(syn, "dev")
    assert not set(c.uid) & set(dev.uid)  # kein Datenleck: Train/Dev-IDs disjunkt
    meta = load_feat_meta(syn)
    assert meta.mean.shape == (80,) and (meta.std > 0).all()


def test_plan_budget_and_determinism(syn):
    c = _corpus(syn)
    p1 = make_plan(c.n_frames, 1500, np.random.default_rng([1, 0]))
    p2 = make_plan(c.n_frames, 1500, np.random.default_rng([1, 0]))
    p3 = make_plan(c.n_frames, 1500, np.random.default_rng([1, 1]))
    assert [b.tolist() for b in p1] == [b.tolist() for b in p2]
    assert [b.tolist() for b in p1] != [b.tolist() for b in p3]
    seen = np.concatenate(p1)
    assert sorted(seen.tolist()) == list(range(c.n))  # jede Äußerung genau einmal je Epoche
    for b in p1:
        assert len(b) * c.n_frames[b].max() <= 1500 or len(b) == 1


def test_collate_shapes_and_padding(syn):
    c = _corpus(syn)
    b = collate(c, np.arange(5), None, None, pad_to=8)
    assert b["x"].shape[0] == 5 and b["x"].shape[1] % 8 == 0 and b["x"].shape[2] == 80
    for i in range(5):
        assert (b["x"][i, int(b["x_len"][i]):] == 0).all()
    assert int(b["y_len"].sum()) == b["y"].numel() == sum(len(c.ids[i]) for i in range(5))


def test_loader_resume_position_is_exact(syn):
    c = _corpus(syn)
    aug = AugmentConfig(strength=1.0)
    full = TrainLoader(c, 1500, 3, 0, 0, aug)
    it = iter(full)
    seq = [next(it) for _ in range(9)]
    full.close()
    ep, bi, _, pos = seq[3]
    res = TrainLoader(c, 1500, 3, pos[0], pos[1], aug)
    it2 = iter(res)
    for k in range(4, 9):
        e2, b2, batch2, _ = next(it2)
        assert (e2, b2) == (seq[k][0], seq[k][1])
        assert torch.equal(batch2["x"], seq[k][2]["x"])  # gleiche Augmentierung (RNG nur von seed/epoche/batch)
    res.close()


def test_loader_crosses_epoch_boundary(syn):
    c = _corpus(syn)
    ld = TrainLoader(c, 1500, 3, 0, 0, None)
    n = ld.batches_per_epoch(0)
    it = iter(ld)
    seq = [next(it) for _ in range(n + 2)]
    ld.close()
    assert [s[0] for s in seq[:n]] == [0] * n and seq[n][0] == 1 and seq[n][1] == 0
    assert seq[n - 1][3] == (1, 0)


def test_augment_masks_and_tempo():
    rng = np.random.default_rng(0)
    x = np.ones((200, 80), np.float32)
    y = spec_augment(x.copy(), rng, AugmentConfig(freq_masks=2, freq_width=10, time_masks=2, time_width=20, strength=1.0))
    assert 0 < (y == 0).mean() < 0.35
    z = spec_augment(x.copy(), rng, AugmentConfig(strength=0.0))
    assert (z == 1).all()
    s = tempo_stretch(np.random.default_rng(1).normal(size=(100, 80)).astype(np.float32), 1.25)
    assert s.shape == (80, 80)


# ---- Training ---------------------------------------------------------------------------------
def test_ctc_overfit_tiny_data_one_thread(syn, tmp_path):
    """Winzige Daten werden auf 1 Thread in <1 min fast perfekt gelernt."""
    cfg = _cfg(["train.schedule_steps=350", "train.eval_every_steps=350", "train.ckpt_every_steps=0",
                "train.ckpt_every_min=100"])
    s = train(cfg, "overfit", 1, 1.0, data_dir=str(syn), run_dir=tmp_path / "run", quiet=True)
    assert s["step"] == 350
    assert s["dev"]["cer"] < 0.1, s
    m = [json.loads(line) for line in (tmp_path / "run" / "metrics.jsonl").read_text().splitlines()]
    assert any(r["type"] == "eval" for r in m)
    assert (tmp_path / "run" / "ckpt_best.pt").exists() and (tmp_path / "run" / "ckpt_last.pt").exists()


def test_resume_continues_seamlessly(syn, tmp_path):
    base = ["train.schedule_steps=60", "train.eval_every_steps=1000", "train.ckpt_every_steps=1000", "optim.accum=2"]
    straight = train(_cfg(base), "a", 1, 1.0, data_dir=str(syn), run_dir=tmp_path / "a", quiet=True)
    part = train(_cfg(base), "b", 1, 1.0, data_dir=str(syn), run_dir=tmp_path / "b", max_steps=25, quiet=True)
    assert part["step"] == 25
    res = train(_cfg(base), "b", 1, 1.0, resume=True, data_dir=str(syn), run_dir=tmp_path / "b", quiet=True)
    assert res["step"] == 60 == straight["step"]
    ca = torch.load(tmp_path / "a" / "ckpt_last.pt", weights_only=False)
    cb = torch.load(tmp_path / "b" / "ckpt_last.pt", weights_only=False)
    for k, v in ca["train"]["model"].items():
        assert torch.allclose(v.float(), cb["train"]["model"][k].float(), atol=2e-4, rtol=1e-3), k
    # Daten-Position setzt fort (nicht von vorn)
    assert (ca["train"]["state"]["epoch"], ca["train"]["state"]["batch_idx"]) == (
        cb["train"]["state"]["epoch"], cb["train"]["state"]["batch_idx"])
    assert cb["train"]["state"]["train_seconds"] > 0


def test_sigterm_flag_saves_checkpoint(syn, tmp_path):
    import os
    import signal
    import threading

    cfg = _cfg(["train.schedule_steps=100000", "train.eval_every_steps=100000", "train.ckpt_every_min=100"])
    threading.Timer(2.0, lambda: os.kill(os.getpid(), signal.SIGTERM)).start()
    s = train(cfg, "sig", 1, 1.0, data_dir=str(syn), run_dir=tmp_path / "run", quiet=True)
    assert s["stop"] == "signal" and (tmp_path / "run" / "ckpt_last.pt").exists()
    assert not (tmp_path / "run" / "ckpt_last.pt.tmp").exists()


def test_export_roundtrip(syn, tmp_path):
    cfg = _cfg(["train.schedule_steps=30", "train.eval_every_steps=1000", "train.ckpt_every_min=100"])
    train(cfg, "exp", 1, 1.0, data_dir=str(syn), run_dir=tmp_path / "run", quiet=True)
    info = export(tmp_path / "run" / "ckpt_last.pt", tmp_path / "out")
    assert (tmp_path / "out" / "model.pt").exists() and (tmp_path / "out" / "bpe.json").exists()
    assert 0 < info["size_mb"] < 90
    m16, meta = load_inference(tmp_path / "out" / "model.pt")
    m32, _ = load_inference(tmp_path / "run" / "ckpt_last.pt")  # Trainings-Checkpoint ist ebenfalls ladbar
    assert meta["vocab_size"] == m16.vocab_size and meta["subsampling"] == 4 and len(meta["feat_mean"]) == 80
    assert meta["bpe_file"] == "bpe.json"
    x = torch.randn(2, 120, 80)
    xl = torch.tensor([120, 90])
    with torch.no_grad():
        a, _ = m16(x, xl)
        b, _ = m32(x, xl)
    assert (a - b).abs().max() < 0.05
    # fp16-Datei kleiner als fp32
    sz32 = (tmp_path / "run" / "ckpt_best.pt").stat().st_size if (tmp_path / "run" / "ckpt_best.pt").exists() else 1e12
    assert info["size_mb"] * 1e6 < sz32


def test_evaluate_on_untrained_model_runs(syn):
    c = _corpus(syn, "dev")
    tok = CharTokenizer.load(syn / "bpe.json")
    m = build_model({"d_model": 32, "n_layers": 2, "n_heads": 2, "strides": [2, 2], "vocab_size": tok.vocab_size})
    idx = dev_subset(c, 10)
    res = evaluate(m, c, eval_batches(c, idx), tok, bf16=False)
    assert res["n"] == 10 and res["cer"] > 0.5  # ungelernt -> schlecht, aber läuft


def test_inter_ctc_delayed_start_and_overrides(syn, tmp_path):
    cfg = _cfg(["train.schedule_steps=24", "train.eval_every_steps=1000", "train.ckpt_every_min=100",
                "optim.inter_start_frac=0.5", "optim.inter_weight=0.3"])
    assert cfg["optim"]["inter_start_frac"] == 0.5 and cfg["model"]["inter_ctc_layer"] == 2
    s = train(cfg, "inter", 1, 1.0, data_dir=str(syn), run_dir=tmp_path / "run", quiet=True)
    assert s["step"] == 24
    assert s["dev"]["ctc"] == s["dev"]["ctc"]  # nicht NaN
    assert (tmp_path / "run" / "summary.json").exists()
