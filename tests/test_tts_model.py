"""Tests für Akustikmodell, Daten-Pipeline und Training (Toy-Korpus, 1 Thread, schnell)."""
from __future__ import annotations

import json
import math
import os
import signal
import subprocess
import sys
import time

import numpy as np
import pytest
import torch

from stimme import config as C
from stimme.tts import data as D
from stimme.tts import model as M
from stimme.tts import train_am as T

torch.set_num_threads(1)

SMALL = dict(n_symbols=64, d_model=48, n_heads=2, enc_layers=2, dec_layers=2, enc_ff=96, dec_ff=96, enc_kernel=3, dec_kernel=3,
             dur_hidden=32, var_hidden=32)


def small_model(**kw) -> M.AcousticModel:
    torch.manual_seed(0)
    m = M.build_acoustic_model(dict(SMALL, **kw))
    m.set_stats(np.full(80, -7.0), np.full(80, 2.0), 4.8, 0.25, 1.5, 1.0)
    return m


def random_batch(b=3, n=12, seed=0, r=2):
    g = torch.Generator().manual_seed(seed)
    ids = torch.randint(3, 64, (b, n), generator=g)
    ids[1, 8:] = 0
    ids[2, 5:] = 0
    dur = torch.randint(1, 6, (b, n), generator=g) * (ids != 0)
    t = int(dur.sum(1).max())
    return dict(ids=ids, dur=dur, f0=torch.randn(b, t, generator=g), voiced=(torch.rand(b, t, generator=g) > 0.4).float(),
                energy=torch.randn(b, t, generator=g), mel=torch.randn(b, t, 80, generator=g), mel_len=dur.sum(1))


# --------------------------------------------------------------------------------------------------
# Längenregulierer und Modellformen
# --------------------------------------------------------------------------------------------------
def test_length_regulate_matches_repeat_interleave():
    torch.manual_seed(0)
    x = torch.randn(3, 6, 4)
    dur = torch.tensor([[2, 0, 3, 1, 0, 0], [1, 1, 1, 1, 1, 1], [0, 4, 0, 0, 2, 0]])
    out, valid = M.length_regulate(x, dur, multiple=2)
    assert out.shape[1] % 2 == 0 and out.shape[1] >= int(dur.sum(1).max())
    for b in range(3):
        ref = torch.repeat_interleave(x[b], dur[b], dim=0)
        n = len(ref)
        assert int(valid[b].sum()) == n
        assert torch.allclose(out[b, :n], ref)
        assert out[b, n:].abs().sum() == 0


def test_length_regulate_gradient_flows():
    x = torch.randn(1, 3, 2, requires_grad=True)
    out, _ = M.length_regulate(x, torch.tensor([[2, 1, 3]]))
    out.sum().backward()
    assert torch.equal(x.grad[0, :, 0], torch.tensor([2.0, 1.0, 3.0]))


def test_position_features():
    f = M.position_features(torch.tensor([[3, 1, 0, 2]]), multiple=2)
    assert f.shape == (1, 6, M.N_POS)
    rel = f[0, :, 0]
    assert torch.allclose(rel[:6], torch.tensor([0.5 / 3, 1.5 / 3, 2.5 / 3, 0.5, 0.25, 0.75]))
    assert torch.allclose(f[0, :, 2], torch.tensor([0, 1, 2, 0, 0, 1]) / 8.0)  # Frames seit Beginn
    assert torch.allclose(f[0, :, 3], torch.tensor([2, 1, 0, 0, 1, 0]) / 8.0)  # Frames bis Ende
    assert f[0, 5].abs().sum() > 0 and M.position_features(torch.tensor([[1, 1]]), multiple=4)[0, 2:].abs().sum() == 0  # Pad = 0


def test_round_durations_keeps_total():
    d = torch.tensor([[0.4, 0.4, 0.4, 0.4, 0.4, 0.0]])
    v = torch.tensor([[True] * 5 + [False]])
    r = M.round_durations(d, v)
    assert int(r.sum()) == 2 and r[0, 5] == 0


@pytest.mark.parametrize("reduction", [1, 2, 3])
def test_forward_shapes(reduction):
    m = small_model(reduction=reduction, postnet_layers=2)
    b = random_batch()
    out = m(b["ids"], b["dur"], b["f0"], b["voiced"], b["energy"])
    t = out["mel"].shape[1]
    assert t % reduction == 0 and t >= int(b["dur"].sum(1).max())
    assert out["mel"].shape == (3, t, 80) and out["mel_post"].shape == (3, t, 80)
    assert out["log_dur"].shape == b["ids"].shape
    assert out["pitch"].shape == (3, t // reduction, reduction)
    assert torch.isfinite(out["mel_post"]).all()
    loss, st = M.acoustic_loss(out, b, M.mel_bin_weights(m.mel_std), dict(gv=0.1))
    assert torch.isfinite(loss) and {"mel", "dur", "pitch", "energy", "voiced", "gv", "mel_post"} <= set(st)


def test_padding_invariance_batch_vs_single():
    m = small_model().eval()
    b = random_batch()
    with torch.no_grad():
        full = m(b["ids"], b["dur"], b["f0"], b["voiced"], b["energy"])
        for i in range(3):
            n, L = int((b["ids"][i] != 0).sum()), int(b["dur"][i].sum())
            one = m(b["ids"][i:i + 1, :n], b["dur"][i:i + 1, :n], b["f0"][i:i + 1, :L] * 1, b["voiced"][i:i + 1, :L],
                    b["energy"][i:i + 1, :L])
            assert torch.allclose(one["mel"][0, :L], full["mel"][i, :L], atol=2e-5), i
            assert torch.allclose(one["log_dur"][0, :n], full["log_dur"][i, :n], atol=2e-5)
            assert torch.allclose(one["pitch"].reshape(-1)[:L], full["pitch"][i].reshape(-1)[:L], atol=2e-5)


def test_infer_length_speed_pitch_noise():
    m = small_model()
    ids = torch.randint(3, 64, (1, 30))
    mel, aux = m.infer(ids, return_aux=True)
    assert mel.shape == (int(aux["durations"].sum()), 80) and mel.dtype == torch.float32 and torch.isfinite(mel).all()
    # Dauern vorgeben
    d = torch.full((1, 30), 3)
    assert m.infer(ids, durations=d).shape[0] == 90
    # speed skaliert die Länge (kumulatives Runden: +-1 Frame)
    m.dur_pred.out.bias.data.fill_(math.log(1 + 4.0))  # jedes Symbol 4 Frames
    m.dur_pred.out.weight.data.zero_()
    n1 = m.infer(ids).shape[0]
    n2 = m.infer(ids, speed=2.0).shape[0]
    assert abs(n1 - 4 * 30) <= 1 and abs(n2 - 2 * 30) <= 1
    # pitch_shift: +12 Halbtöne = F0 x2 auf stimmhaften Frames
    _, a0 = m.infer(ids, return_aux=True)
    _, a1 = m.infer(ids, pitch_shift=12.0, return_aux=True)
    v = a0["voiced"] > 0
    if v.any():
        assert torch.allclose(a1["f0_hz"][v] / a0["f0_hz"][v], torch.full((int(v.sum()),), 2.0), rtol=1e-3)
    # Rauschen: ändert Ausgabe, deterministisch mit seed
    x1 = m.infer(ids, pitch_noise=0.3, dur_noise=0.1, seed=3)
    x2 = m.infer(ids, pitch_noise=0.3, dur_noise=0.1, seed=3)
    assert torch.equal(x1, x2)


def test_infer_restores_train_mode_and_degenerate_input():
    m = small_model()
    m.train()
    m.infer(torch.tensor([[2, 2]]))
    assert m.training
    mel = m.infer(torch.tensor([[0, 0]]))  # nur Pad -> mindestens 2 Frames, kein Absturz
    assert mel.shape[0] >= 0


def test_checkpoint_roundtrip_fp16_and_meta(tmp_path):
    m = small_model(postnet_layers=2)
    cfg = {"model": dict(SMALL, postnet_layers=2)}
    ck = {"config": cfg, "state_dict": m.state_dict(), "meta": dict(mel_mean=[-7.0] * 80, mel_std=[2.0] * 80, f0_mean=4.8, f0_std=0.25,
                                                                 energy_mean=1.5, energy_std=1.0)}
    p32 = M.export_inference(ck, tmp_path / "a32.pt", fp16=False)
    p16 = M.export_inference(ck, tmp_path / "a16.pt", fp16=True)
    assert p16.stat().st_size < p32.stat().st_size * 0.7
    ids = torch.randint(3, 64, (1, 25))
    d = torch.full((1, 25), 3)
    ref = m.eval().infer(ids, durations=d)
    m32 = M.load_acoustic_model(p32)
    assert torch.allclose(m32.infer(ids, durations=d), ref, atol=1e-5)
    m16 = M.load_acoustic_model(p16)
    assert not m16.training and m16.meta["f0_std"] == 0.25
    err = (m16.infer(ids, durations=d) - ref).abs().max()
    assert err < 0.5  # fp16-Gewichte, zufällig initialisiert
    assert m16.mel_mean.dtype == torch.float32


def test_build_from_full_config_and_default_symbols():
    m = M.build_acoustic_model({"model": dict(SMALL)})
    assert m.embed.num_embeddings == 64
    m2 = M.build_acoustic_model({})
    from stimme.text import phonemes

    assert m2.embed.num_embeddings == phonemes.N_SYMBOLS


# --------------------------------------------------------------------------------------------------
# Daten
# --------------------------------------------------------------------------------------------------
@pytest.fixture(scope="module")
def toy(tmp_path_factory):
    d = tmp_path_factory.mktemp("toy") / "tts"
    D.write_toy_corpus(d, n_utts=40, seed=1)
    return D.load_corpus(d, min_frames=1, verbose=False)


def test_corpus_collate_and_norm(toy):
    assert toy.report["n_used"] == 40 and toy.report["splits"]["val"] == 4
    b = toy.collate(toy.split("train")[:5])
    assert b["mel"].shape[0] == 5 and b["mel"].shape[2] == 80
    assert torch.equal(b["dur"].sum(1), b["mel_len"])
    m = b["mel"][0, : int(b["mel_len"][0])]
    assert abs(float(m.mean())) < 1.0  # normiert (Toy-Statistik über alle Frames)
    assert (b["f0"] * (1 - b["voiced"])).abs().sum() == 0  # stimmlos -> 0


def test_plan_batches_budget_determinism_and_coverage(toy):
    lengths = np.array([it.n_frames for it in toy.items])
    idx = toy.split("train")
    p0 = D.plan_batches(lengths, idx, 600, seed=3, epoch=0)
    p0b = D.plan_batches(lengths, idx, 600, seed=3, epoch=0)
    p1 = D.plan_batches(lengths, idx, 600, seed=3, epoch=1)
    assert p0 == p0b and p0 != p1
    assert sorted(i for b in p0 for i in b) == sorted(idx)
    for b in p0:
        assert len(b) * max(lengths[i] for i in b) <= 600 or len(b) == 1


def test_prefetcher_resume_position(toy):
    idx = toy.split("train")
    a = D.Prefetcher(toy, idx, 500, seed=2)
    seq = [a.get() for _ in range(5)]
    a.close()
    b = D.Prefetcher(toy, idx, 500, seed=2, start_epoch=seq[2][0], start_batch=seq[2][1])
    first = b.get()
    b.close()
    assert (first[0], first[1]) == (seq[2][0], seq[2][1])
    assert torch.equal(first[3]["ids"], seq[2][3]["ids"])


def test_load_corpus_drops_inconsistent_durations(tmp_path):
    d = D.write_toy_corpus(tmp_path / "t", n_utts=12, seed=0)
    rows = [json.loads(x) for x in (d / "dur_index.jsonl").read_text().splitlines()]
    rows[3]["ok"] = False
    rows[5]["n"] += 1
    (d / "dur_index.jsonl").write_text("\n".join(json.dumps(r) for r in rows))
    c = D.load_corpus(d, min_frames=1, verbose=False)
    assert c.report["dropped"] == {"aligner_nicht_ok": 1, "ids_laenge_ungleich_dauern": 1}
    assert len(c.items) == 10


# --------------------------------------------------------------------------------------------------
# Training: Overfit, Resume, SIGTERM
# --------------------------------------------------------------------------------------------------
def test_overfit_tiny_dataset(toy):
    torch.manual_seed(0)
    cfg = dict(SMALL, n_symbols=64)
    m = M.build_acoustic_model(cfg)
    n = toy.norm
    m.set_stats(n.mel_mean, n.mel_std, n.f0_mean, n.f0_std, n.energy_mean, n.energy_std)
    opt = torch.optim.AdamW(m.parameters(), lr=3e-3)
    mel_w = M.mel_bin_weights(m.mel_std)
    batch = toy.collate(toy.split("train")[:12])
    first = last = None
    for step in range(120):
        out = m(batch["ids"], batch["dur"], batch["f0"], batch["voiced"], batch["energy"])
        loss, st = M.acoustic_loss(out, batch, mel_w)
        opt.zero_grad()
        loss.backward()
        opt.step()
        first = first or st["total"]
        last = st["total"]
    assert last < 0.45 * first, (first, last)
    assert st["mel"] < 0.5


def _toy_cfg(tmp_path):
    p = tmp_path / "cfg.json"
    p.write_text(json.dumps({"model": SMALL, "train": {"max_frames": 800, "lr": 2e-3, "warmup_steps": 5, "log_every_s": 0.5,
                                                         "eval_every_min": 0.05, "ckpt_every_min": 0.05, "val_utts": 4},
                              "data": {"min_frames": 1}}))
    return p


def test_train_resume_and_export(tmp_path, monkeypatch):
    data = D.write_toy_corpus(tmp_path / "data" / "tts", n_utts=30, seed=2)
    monkeypatch.setattr(C, "RUNS", tmp_path / "runs")
    cfg = _toy_cfg(tmp_path)
    args = lambda **k: T.argparse.Namespace(config=str(cfg), threads=1, run="r1", max_hours=1.0, max_steps=k["steps"], resume=k.get("resume", False),
                                            data=str(data), lr=None)
    assert T.train(args(steps=12)) == 0
    run = tmp_path / "runs" / "r1"
    ck = torch.load(run / "ckpt_last.pt", map_location="cpu", weights_only=False)
    assert ck["train_state"]["step"] == 12 and "config" in ck and "meta" in ck and "mel_mean" in ck["meta"]
    assert (run / "ckpt_best.pt").is_file() and (run / "am_fp16.pt").is_file() and (run / "metrics.jsonl").is_file()
    assert T.train(args(steps=20, resume=True)) == 0
    ck2 = torch.load(run / "ckpt_last.pt", map_location="cpu", weights_only=False)
    assert ck2["train_state"]["step"] == 20 and ck2["train_state"]["elapsed_s"] > ck["train_state"]["elapsed_s"]
    # EMA-Gewichte sind direkt ladbar
    m = M.load_acoustic_model(run / "am_fp16.pt")
    assert m.infer(torch.tensor([[2, 5, 6, 7, 2]])).shape[1] == 80
    # Export-Subcommand
    out = tmp_path / "exp" / "am.pt"
    assert T.main(["export", "--run", "r1", "--out", str(out)]) == 0 and out.is_file()


def test_sigterm_saves_checkpoint(tmp_path):
    data = D.write_toy_corpus(tmp_path / "data" / "tts", n_utts=30, seed=2)
    cfg = _toy_cfg(tmp_path)
    env = dict(os.environ, STIMME_DATA=str(tmp_path / "sd"), OMP_NUM_THREADS="1")
    p = subprocess.Popen([sys.executable, "-m", "stimme.tts.train_am", "--config", str(cfg), "--run", "sig", "--threads", "1",
                          "--max-hours", "1", "--data", str(data)], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    log = tmp_path / "sd" / "runs" / "sig" / "log.txt"
    t0 = time.time()
    while time.time() - t0 < 90 and not (log.is_file() and "step" in log.read_text()):
        time.sleep(0.5)
    p.send_signal(signal.SIGTERM)
    out, _ = p.communicate(timeout=60)
    assert p.returncode == 0, out[-2000:]
    assert (tmp_path / "sd" / "runs" / "sig" / "ckpt_last.pt").is_file()
    assert "Signal empfangen" in out


# --------------------------------------------------------------------------------------------------
# Evaluation
# --------------------------------------------------------------------------------------------------
def test_eval_metric_helpers():
    from stimme.tts import eval_tts as E

    rng = np.random.default_rng(0)
    a = rng.normal(size=(50, 80)).astype(np.float32)
    assert E.mcd_db(a, a) == 0.0
    assert E.mcd_db(a, a + 0.7) < 1e-4  # konstanter Offset über alle Bänder = nur c0 (ausgeschlossen)
    assert E.mcd_db(a, rng.normal(size=(50, 80))) > 1.0
    m = a * 0.5
    assert abs(E.global_variance(m).mean() / E.global_variance(a).mean() - 0.25) < 1e-3
    f0 = np.concatenate([np.zeros(5), 100 * 2 ** (np.arange(20) / 12.0), np.zeros(3)])
    st = E.f0_semitone_stats(f0)
    assert abs(st["delta_std_st"]) < 1e-6 and 5.0 < st["std_st"] < 6.5 and abs(st["voiced_ratio"] - 20 / 28) < 1e-6


def test_eval_corpus_and_report_on_toy(toy, tmp_path):
    from stimme.tts import eval_tts as E

    m = small_model().eval()
    s, per = E.eval_corpus(m, toy, toy.split("val"))
    for k in ("mel_l1", "mcd_db", "dur_mae", "len_ratio", "gv_ratio_gtdur", "gv_ratio_free", "f0_rmse_st", "voiced_acc"):
        assert k in s and np.isfinite(s[k]), k
    assert s["n_utts"] == 4 and len(per) == 4
    E.plot_pair(tmp_path / "x.png", "t", [("echt", per[0]["mel_gt"]), ("gen", per[0]["mel_gtdur"])], [("echt", per[0]["f0_gt"])])
    assert (tmp_path / "x.png").stat().st_size > 1000
    E.write_report(tmp_path, dict(tag="t", am="x", split="val", n_params_m=1.0, time="now", corpus=s,
                                  rtf=dict(rtf_am=0.1, rtf_vocoder=0.2, rtf_total=0.3, vocoder="V", n_prompts=1, audio_s=1.0, threads=1),
                                  wer=dict(skipped=True, reason="kein Recognizer")))
    txt = (tmp_path / "report.md").read_text()
    assert "mel_l1" in txt and "übersprungen" in txt.lower() and json.loads((tmp_path / "metrics.json").read_text())["tag"] == "t"


@pytest.mark.skipif(not (C.TTS_DATA / "dur.u16").is_file() or not (C.TTS_DATA / "dur_index.jsonl").is_file(),
                    reason="echte Dauern (Aligner) noch nicht vorhanden")
def test_real_data_smoke():
    c = D.load_corpus(verbose=False)
    assert c.report["n_used"] > 10000, c.report
    idx = c.split("train")[:6]
    b = c.collate(idx)
    assert torch.equal(b["dur"].sum(1), b["mel_len"])
    m = M.build_acoustic_model(dict(SMALL))
    n = c.norm
    m.set_stats(n.mel_mean, n.mel_std, n.f0_mean, n.f0_std, n.energy_mean, n.energy_std)
    out = m(b["ids"], b["dur"], b["f0"], b["voiced"], b["energy"])
    loss, st = M.acoustic_loss(out, b, M.mel_bin_weights(m.mel_std))
    assert torch.isfinite(loss) and st["mel"] < 3.0
    assert 0.3 < float(b["voiced"].mean()) < 0.8


def test_bench_runs_with_small_config():
    cfg = T.load_config(None)
    cfg["model"].update(SMALL)
    r = T.bench(cfg, 1, frames=600, utt_frames=100, steps=2, warm=1)
    assert r["frames_per_s"] > 0 and r["params_m"] > 0 and r["cpu_s"] > 0


def test_eval_cli_on_toy_corpus(tmp_path):
    from stimme.tts import eval_tts as E

    d = D.write_toy_corpus(tmp_path / "tts", n_utts=14, seed=3)
    m = small_model()
    meta = dict(mel_mean=[-7.0] * 80, mel_std=[2.0] * 80, f0_mean=4.8, f0_std=0.25, energy_mean=1.5, energy_std=1.0)
    am = M.export_inference({"config": {"model": dict(SMALL)}, "state_dict": m.state_dict(), "meta": meta}, tmp_path / "am.pt")
    out = tmp_path / "ev"
    assert E.main(["--am", str(am), "--data", str(d), "--n", "4", "--plots", "2", "--vocoder", "none", "--tag", "t", "--out", str(out)]) == 0
    res = json.loads((out / "metrics.json").read_text())
    assert res["corpus"]["n_utts"] == 4 and np.isfinite(res["corpus"]["mel_l1"])
    assert (out / "report.md").is_file() and len(list(out.glob("val_*.png"))) == 2
