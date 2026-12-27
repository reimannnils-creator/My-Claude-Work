"""JAX-Trainer (CPU, 8 virtuelle Geräte, winziges Modell): Einfrierphase, Gruppen-Lernraten,
Checkpoints nur mit Gewichten + Fortsetzen mit Wiederaufwärmen, Muon-Pfad, Konfiguration
aus init_from/config.json, speicherschonendes Laden/Speichern und TPU-Schätzer.

    cd kern && python3 tests/test_train_jax.py
"""
import contextlib
import io
import json
import os
import shutil
import sys
import tempfile

os.environ["XLA_FLAGS"] = (os.environ.get("XLA_FLAGS", "") + " --xla_force_host_platform_device_count=8").strip()
os.environ["JAX_PLATFORMS"] = "cpu"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import numpy as np  # noqa: E402
import jax  # noqa: E402
from jax.sharding import Mesh  # noqa: E402

from kern import model_jax as mj  # noqa: E402
from kern import tpu_plan  # noqa: E402
from kern import train as T  # noqa: E402
from kern.config import ModelConfig, TrainConfig, save_json  # noqa: E402
from kern.optim import current_lrs, wsd_schedule  # noqa: E402

SCRATCH = "/tmp/claude-0/s/766768518341/scratchpad"
DATA = os.environ.get("KERN_TEST_DATA", os.path.join(SCRATCH, "t1", "data"))
MIX = {"code": 0.5, "de": 0.5}
# Kein Preset: 3 Schichten, ffn 128 (würde mit --preset test nicht passen -> beweist config.json-Vorrang)
CFG = ModelConfig(vocab_size=4096, d_model=64, n_layers=3, n_heads=4, n_kv_heads=2, head_dim=16, ffn_dim=128,
                  max_seq_len=64)
SEQ, GB, MB = 32, 16, 8
TOK_PER_STEP = SEQ * GB
BASE_TJ = {"global_batch_seqs": GB, "micro_batch_seqs": MB, "seq_len": SEQ, "optimizer": "adamw", "lr": 3e-3,
           "warmup_steps": 2, "decay_frac": 0.0, "weight_decay": 0.1, "log_every": 1, "eval_every": 1000,
           "ckpt_every_s": 1e9, "z_loss": 1e-4, "grad_clip": 1.0}
MATS = ("wq", "wk", "wv", "wo", "w_gate", "w_up", "w_down")
NORMS = ("layers/attn_norm", "layers/q_norm", "layers/k_norm", "layers/mlp_norm", "final_norm")

_TMP = tempfile.mkdtemp(prefix="kern_train_jax_", dir=SCRATCH if os.path.isdir(SCRATCH) else None)


def _data_dir() -> str:
    """Testdaten (manifest.json + .bin); fehlen sie, entstehen lernbare synthetische Daten."""
    if os.path.exists(os.path.join(DATA, "manifest.json")):
        return DATA
    d = os.path.join(_TMP, "data")
    if not os.path.exists(os.path.join(d, "manifest.json")):
        os.makedirs(d, exist_ok=True)
        rng = np.random.default_rng(0)
        shards = []
        for dom, period in (("code", 7), ("de", 11)):
            base = rng.integers(10, 4000, size=period)
            toks = np.tile(base, 40000 // period + 1)[:40000].astype(np.uint16)
            noise = rng.random(toks.size) < 0.1
            toks[noise] = rng.integers(10, 4000, size=int(noise.sum()))
            f = f"{dom}_0000.bin"
            toks.tofile(os.path.join(d, f))
            shards.append({"file": f, "domain": dom, "tokens": int(toks.size)})
        save_json({"shards": shards}, os.path.join(d, "manifest.json"))
    return d


def _make_init(name: str, seed: int = 0, neg_zero: bool = True) -> str:
    """Startmodell wie nach einer Transplantation: config.json + params.npz (float32)."""
    d = os.path.join(_TMP, name)
    os.makedirs(d, exist_ok=True)
    flat = {k: np.array(v) for k, v in T._flat(mj.init_params(CFG, jax.random.PRNGKey(seed))).items()}
    if neg_zero:  # exakte Nullen mit Vorzeichen müssen in der Einfrierphase bit-genau bleiben
        flat["layers/wo"][0, 0, 0] = -0.0
        flat["layers/w_down"][1, 3, 5] = -0.0
    np.savez(os.path.join(d, "params.npz"), **flat)
    save_json(CFG.to_dict(), os.path.join(d, "config.json"))
    return d


def _train(out: str, steps: int, extra=None, init_from: str = "", resume: str = "", **tj) -> str:
    """Startet `python -m kern.train` im selben Prozess; gibt die Logausgabe zurück."""
    cfg = dict(BASE_TJ, **tj)
    cfg["extra"] = dict(extra or {})
    argv = ["--preset", "test", "--data", _data_dir(), "--out", out, "--mixture", json.dumps(MIX),
            "--total-tokens", str(steps * TOK_PER_STEP), "--train-json", json.dumps(cfg)]
    if init_from:
        argv += ["--init-from", init_from]
    if resume:
        argv += ["--resume", resume]
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        T.main(argv)
    return buf.getvalue()


def _params(path: str):
    z = np.load(path)
    return {k: z[k] for k in z.files}


def _bits_equal(a: np.ndarray, b: np.ndarray) -> bool:
    return a.shape == b.shape and np.array_equal(a.astype(np.float32).view(np.uint32),
                                                 b.astype(np.float32).view(np.uint32))


def _losses(out: str):
    rows = [json.loads(l) for l in open(os.path.join(out, "metrics.jsonl"))]
    return [r for r in rows if "loss" in r]


# ---------------------------------------------------------------------------- Lernratenpläne
def test_schedules():
    tc = TrainConfig(optimizer="adamw", lr=1e-3, warmup_steps=2, decay_frac=0.0,
                     extra={"embed_lr_adamw": 4e-3, "freeze_backbone_steps": 4, "rewarm_steps": 4})
    lr = [current_lrs(tc, 100, s) for s in range(7)]
    assert [x["block"] for x in lr[:4]] == [0.0] * 4, lr
    assert abs(lr[4]["block"] - 5e-4) < 1e-9 and abs(lr[5]["block"] - 1e-3) < 1e-9, lr
    assert [x["norm"] for x in lr[:4]] == [0.0] * 4  # Normen frieren mit ein ...
    assert abs(lr[0]["embed"] - 2e-3) < 1e-9 and abs(lr[1]["embed"] - 4e-3) < 1e-9  # ... embed nicht
    tc.extra["freeze_train_norms"] = True
    assert abs(current_lrs(tc, 100, 0)["norm"] - 5e-4) < 1e-9
    # Wiederaufwärmen ab Schritt 10 über 4 Schritte: Faktor 1/4, 2/4, ...
    rw = [current_lrs(tc, 100, s, rewarm_from=10)["block"] for s in (10, 11, 13, 20)]
    assert np.allclose(rw, [2.5e-4, 5e-4, 1e-3, 1e-3]), rw
    # Ohne Einfrieren identisch zum bisherigen WSD-Plan (auch Muon nutzt ihn unverändert)
    from kern.train_torch import wsd
    f = wsd_schedule(0.02, 7, 50, 0.4, 0.1)
    for s in range(50):
        assert abs(float(f(s)) - 0.02 * wsd(s, 7, 50, 0.4, 0.1)) < 1e-8, s


# ---------------------------------------------------------------------------- Einfrieren + nur-Gewichte-Checkpoints
def test_freeze_params_only_resume():
    init = _make_init("init_freeze")
    p0 = _params(os.path.join(init, "params.npz"))
    a, b, c = (os.path.join(_TMP, x) for x in ("run_a", "run_b", "run_c"))
    ex = {"embed_lr_adamw": 1e-2, "freeze_backbone_steps": 3, "ckpt_params_only": True, "rewarm_steps": 2}

    # A: genau die Einfrierphase (3 Schritte), endet regulär -> Gewichte wandern nach model/
    log_a = _train(a, 3, ex, init_from=init)
    assert "Modellkonfiguration aus" in log_a and "config.json" in log_a, log_a
    assert "Einfrierphase beendet nach Schritt 3" in log_a, log_a
    pa = _params(os.path.join(a, "model", "params.npz"))
    for k in [f"layers/{m}" for m in MATS] + list(NORMS):
        assert _bits_equal(pa[k], p0[k]), f"{k} hat sich in der Einfrierphase verändert"
    assert pa["layers/wo"][0, 0, 0] == 0 and np.signbit(pa["layers/wo"][0, 0, 0])  # -0.0 bleibt -0.0
    assert not np.array_equal(pa["embed"], p0["embed"]) and not np.array_equal(pa["lm_head"], p0["lm_head"])
    meta_a = json.load(open(os.path.join(a, "checkpoint", "meta.json")))
    assert not os.path.exists(os.path.join(a, "checkpoint", "opt.npz"))
    assert not os.path.exists(os.path.join(a, "checkpoint", "params.npz"))  # nicht doppelt gespeichert
    assert meta_a["params_file"] == os.path.join("..", "model", "params.npz") and meta_a["opt_saved"] is False

    # B: Fortsetzen (Gewichte über den Verweis), neuer Checkpoint über ckpt_tmp_dir; Zeitbudget 0 -> 1 Schritt
    exb = dict(ex, ckpt_tmp_dir=os.path.join(_TMP, "ckpt_tmp"))
    log_b = _train(b, 6, exb, resume=a, time_budget_s=0)
    assert "Optimierer neu initialisiert" in log_b and "Fortsetzen ab Schritt 3" in log_b, log_b
    assert "Zeitbudget erreicht" in log_b, log_b
    assert os.path.exists(os.path.join(b, "checkpoint", "params.npz"))
    assert not os.path.exists(os.path.join(b, "checkpoint", "opt.npz"))
    assert not os.path.exists(os.path.join(b, "model"))
    assert not os.listdir(os.path.join(_TMP, "ckpt_tmp"))  # Zwischenablage wieder leer
    lb = _losses(b)
    assert lb[0]["step"] == 4 and np.isfinite(lb[0]["loss"])
    # Schritt-Index 3: Blöcke wärmen ab 3 auf (1/2) und zusätzlich Wiederaufwärmen ab 3 (1/2) -> lr/4
    assert abs(lb[0]["lrs"]["block"] - 3e-3 / 4) < 1e-9, lb[0]
    assert abs(lb[0]["lrs"]["embed"] - 1e-2 / 2) < 1e-9, lb[0]
    la = _losses(a)
    assert lb[0]["loss"] < la[0]["loss"] and abs(lb[0]["loss"] - la[-1]["loss"]) < 1.0, (la, lb)

    # C: Fortsetzen aus B (Gewichte direkt im Checkpoint) bis Schritt 6 -> jetzt lernen auch die Schichten
    log_c = _train(c, 6, ex, resume=b)
    assert "Fortsetzen ab Schritt 4" in log_c and "Fertiges Modell" in log_c, log_c
    lc = _losses(c)
    assert [r["step"] for r in lc] == [5, 6] and all(np.isfinite(r["loss"]) for r in lc)
    pc = _params(os.path.join(c, "model", "params.npz"))
    for k in [f"layers/{m}" for m in MATS] + list(NORMS):
        assert not np.array_equal(pc[k], p0[k]), f"{k} wurde nach der Einfrierphase nicht trainiert"
    assert lc[-1]["loss"] < la[0]["loss"], (la, lc)


def test_freeze_train_norms():
    init = _make_init("init_norms", seed=1)
    p0 = _params(os.path.join(init, "params.npz"))
    out = os.path.join(_TMP, "run_norms")
    _train(out, 2, {"freeze_backbone_steps": 5, "freeze_train_norms": True}, init_from=init)
    p = _params(os.path.join(out, "model", "params.npz"))
    for k in [f"layers/{m}" for m in MATS]:
        assert _bits_equal(p[k], p0[k]), k
    for k in NORMS + ("embed", "lm_head"):
        assert not np.array_equal(p[k], p0[k]), k
    assert os.path.exists(os.path.join(out, "checkpoint", "opt.npz"))  # Standard: mit Optimiererzustand


# ---------------------------------------------------------------------------- Gruppen-Lernraten
def test_group_lrs_first_step():
    """Erster AdamW-Schritt: |Δ| = lr * |g| / (|g| + eps) ≈ lr je Gruppe."""
    init = _make_init("init_lr", seed=2, neg_zero=False)
    p0 = _params(os.path.join(init, "params.npz"))
    out = os.path.join(_TMP, "run_lr")
    _train(out, 1, {"embed_lr_adamw": 4e-3, "norm_lr_adamw": 2e-3}, init_from=init, lr=1e-3, warmup_steps=1)
    p = _params(os.path.join(out, "model", "params.npz"))

    def med(k):
        d = np.abs(p[k].astype(np.float64) - p0[k])
        return float(np.median(d[d > 0])), d

    for m in MATS:
        v, d = med(f"layers/{m}")
        assert abs(v - 1e-3) < 2e-5, (m, v)  # Gewichtsverfall 0.1 * |w| ~ 0.002 relativ
        assert d.max() < 1.01e-3, (m, d.max())
    for k in ("embed", "lm_head"):
        v, d = med(k)
        assert abs(v - 4e-3) < 4e-5, (k, v)
        assert d.max() < 4.001e-3, (k, d.max())
    for k in NORMS:
        v, _ = med(k)
        assert abs(v - 2e-3) < 2e-5, (k, v)
    # Kein Gewichtsverfall auf embed: Zeilen ohne Token im Batch bleiben exakt gleich
    rows_same = np.all(p["embed"] == p0["embed"], axis=1)
    assert rows_same.sum() > 0, "jede Embedding-Zeile kam vor? (Datensatz zu groß für den Test)"


# ---------------------------------------------------------------------------- Muon
def test_muon_path():
    init = _make_init("init_muon", seed=3, neg_zero=False)
    p0 = _params(os.path.join(init, "params.npz"))
    out, out2 = os.path.join(_TMP, "run_muon"), os.path.join(_TMP, "run_muon2")
    tj = {"optimizer": "muon", "muon_lr": 0.02, "embed_lr": 6e-3, "weight_decay": 0.0}
    log1 = _train(out, 4, {"head_lr": 4e-3, "norm_lr": 6e-3, "muon_momentum_warmup": 3}, init_from=init, **tj)
    l1 = _losses(out)
    assert all(np.isfinite(r["loss"]) for r in l1) and l1[-1]["loss"] < l1[0]["loss"], l1
    assert abs(l1[1]["lr"] - 0.02) < 1e-9 and abs(l1[1]["lrs"]["head"] - 4e-3) < 1e-9, l1[1]
    p = _params(os.path.join(out, "checkpoint", "params.npz"))
    for k in [f"layers/{m}" for m in MATS] + ["embed", "lm_head", "final_norm"]:
        assert not np.array_equal(p[k], p0[k]), k
    # Fortsetzen mit gespeichertem Muon-Zustand (opt.npz) - kein Neuanlegen
    log2 = _train(out2, 6, {"head_lr": 4e-3, "norm_lr": 6e-3, "muon_momentum_warmup": 3}, resume=out, **tj)
    assert "neu initialisiert" not in log2 and "Fortsetzen ab Schritt 4" in log2, log2
    l2 = _losses(out2)
    assert [r["step"] for r in l2] == [5, 6] and all(np.isfinite(r["loss"]) for r in l2)


# ---------------------------------------------------------------------------- Konfiguration, Laden, Schätzer
def test_model_config_resolution():
    init = _make_init("init_cfg", seed=4, neg_zero=False)
    cfg, src = T.resolve_model_config("test", None, init, "")
    assert cfg == CFG and src.endswith("config.json (--preset test ignoriert)"), src
    cfg, _ = T.resolve_model_config(None, {"rope_theta": 1e6}, init, "")
    assert cfg.n_layers == 3 and cfg.rope_theta == 1e6
    cfg, src = T.resolve_model_config("d8", None, "", "")
    assert cfg.n_layers == 8 and src == "Preset d8"
    # --model-json als Datei
    pj = os.path.join(_TMP, "m.json")
    save_json({"n_layers": 5}, pj)
    assert T._json_arg(pj) == {"n_layers": 5} and T._json_arg('{"a": 1}') == {"a": 1}


def test_npz_loading_sharded():
    """Unkomprimiert (memmap) und komprimiert (Fallback) laden; Schreiben Blatt für Blatt."""
    flat = T._flat(mj.init_params(CFG, jax.random.PRNGKey(5)))
    devs = jax.devices()
    mesh = Mesh(np.array(devs), ("data",))
    abstract = jax.eval_shape(lambda k: mj.init_params(CFG, k), jax.random.PRNGKey(0))
    sh = T.to_shardings(mesh, T.tree_specs(abstract, len(devs)))
    for name, saver in (("plain.npz", np.savez), ("zip.npz", np.savez_compressed)):
        path = os.path.join(_TMP, name)
        saver(path, **flat)
        tree = T.load_params_sharded(path, abstract, sh)
        back = T._flat(tree)
        for k, v in flat.items():
            assert _bits_equal(back[k], v), (name, k)
        assert tree["layers"]["w_up"].sharding.spec == sh["layers"]["w_up"].spec
    path = os.path.join(_TMP, "stream.npz")
    T.save_npz_stream(path, T._iter_flat(tree))
    z = np.load(path)
    assert sorted(z.files) == sorted(flat) and all(_bits_equal(z[k], flat[k]) for k in flat)
    try:
        T.load_params_sharded(path, jax.eval_shape(lambda k: mj.init_params(
            ModelConfig.from_dict({**CFG.to_dict(), "ffn_dim": 192}), k), jax.random.PRNGKey(0)), sh)
        raise AssertionError("falsche Form wurde nicht erkannt")
    except ValueError:
        pass


def test_tpu_plan():
    cfg = ModelConfig(vocab_size=49152, d_model=2560, n_layers=27, n_heads=32, n_kv_heads=8, head_dim=128,
                      ffn_dim=9728, max_seq_len=2048, tie_embeddings=False)
    r = tpu_plan.estimate(cfg, 8)
    assert abs(r["params"] - 2.977e9) < 5e6, r["params"]
    assert r["fits"] and 10 < r["peak_gb"] < 16, r["peak_gb"]
    assert abs(r["tok_s"] - 0.35 * 197e12 * 8 / cfg.flops_per_token(2048)) < 1
    rec = tpu_plan.recommend(cfg, 256)
    assert rec["micro_batch_seqs"] in (8, 16), rec["micro_batch_seqs"]
    assert not tpu_plan.estimate(cfg, 64)["fits"]
    txt = tpu_plan.report(cfg, 256)
    assert "Empfehlung: micro_batch_seqs" in txt


if __name__ == "__main__":
    try:
        for name, fn in list(globals().items()):
            if name.startswith("test_"):
                fn()
                print("ok", name, flush=True)
    finally:
        shutil.rmtree(_TMP, ignore_errors=True)
