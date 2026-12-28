"""JAX-Trainer (CPU, 8 virtuelle Geräte, winziges Modell): Einfrierphase (eigener Schritt ohne
Gewichtsgradienten der Schichten, Clip nur über trainierbare Gruppen, Embedding-Lernrate danach),
Gruppen-Lernraten, Checkpoints nur mit Gewichten + Fortsetzen mit Wiederaufwärmen,
Lernratenplan über drei Sitzungen (Plan-Verschiebung in meta.json), Muon-Pfad, AdamW mit
bf16-Momenten, Konfiguration aus init_from/config.json, speicherschonendes Laden/Speichern
(auch bf16), Checkpoint-Tausch über ein anderes Dateisystem bzw. einen anderen Einhängepunkt
(EXDEV), Geräteprüfung (KERN_EXPECT_*) und TPU-Schätzer.

    cd kern && python3 tests/test_train_jax.py
"""
import contextlib
import errno
import io
import json
import os
import re
import shutil
import sys
import tempfile

os.environ["XLA_FLAGS"] = (os.environ.get("XLA_FLAGS", "") + " --xla_force_host_platform_device_count=8").strip()
os.environ["JAX_PLATFORMS"] = "cpu"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import ml_dtypes  # noqa: E402
import numpy as np  # noqa: E402
import jax  # noqa: E402
import jax.numpy as jnp  # noqa: E402
import optax  # noqa: E402
from jax.sharding import Mesh  # noqa: E402

from kern import model_jax as mj  # noqa: E402
from kern import tpu_plan  # noqa: E402
from kern import train as T  # noqa: E402
from kern.config import ModelConfig, TrainConfig, save_json  # noqa: E402
from kern.optim import build_optimizer, current_lrs, round_to_bf16, scale_by_adam_lowp, wsd_schedule  # noqa: E402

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


def _make_init(name: str, seed: int = 0, neg_zero: bool = True, bf16: bool = False) -> str:
    """Startmodell wie nach einer Transplantation: config.json + params.npz (float32 oder bfloat16)."""
    d = os.path.join(_TMP, name)
    os.makedirs(d, exist_ok=True)
    flat = {k: np.array(v) for k, v in T._flat(mj.init_params(CFG, jax.random.PRNGKey(seed))).items()}
    if neg_zero:  # exakte Nullen mit Vorzeichen müssen in der Einfrierphase bit-genau bleiben
        flat["layers/wo"][0, 0, 0] = -0.0
        flat["layers/w_down"][1, 3, 5] = -0.0
    if bf16:
        flat = {k: v.astype(ml_dtypes.bfloat16) for k, v in flat.items()}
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
    r = T.NpzReader(path)  # liest auch bfloat16 ('|V2')
    return {k: np.array(r.get(k)) for k in r.keys()}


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
    # Embeddings nach der Einfrierphase niedriger: bis Schritt 3 die hohe Spitze, dann linear über warmup_steps
    # (2) auf embed_lr_after_freeze; Schichten und Normen unverändert
    tc2 = TrainConfig(optimizer="adamw", lr=1e-3, warmup_steps=2, decay_frac=0.5,
                      extra={"embed_lr_adamw": 4e-3, "embed_lr_after_freeze": 1e-3, "freeze_backbone_steps": 4})
    e = [current_lrs(tc2, 100, s)["embed"] for s in (0, 1, 3, 4, 5, 20)]
    assert np.allclose(e, [2e-3, 4e-3, 4e-3, 2.5e-3, 1e-3, 1e-3]), e
    assert abs(current_lrs(tc2, 100, 99)["embed"] - 1e-3 / 50) < 1e-9  # Abfall am Ende bleibt (WSD)
    assert [current_lrs(tc2, 100, s)["block"] for s in (3, 4, 5)] == [current_lrs(
        TrainConfig(optimizer="adamw", lr=1e-3, warmup_steps=2, decay_frac=0.5,
                    extra={"embed_lr_adamw": 4e-3, "freeze_backbone_steps": 4}), 100, s)["block"] for s in (3, 4, 5)]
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
    # bfloat16 (wie Spendergewichte): unkomprimiert und komprimiert, exakt nach fp32
    for name, saver in (("bf16.npz", np.savez), ("bf16_zip.npz", np.savez_compressed)):
        path = os.path.join(_TMP, name)
        saver(path, **{k: v.astype(ml_dtypes.bfloat16) for k, v in flat.items()})
        assert T.NpzReader(path).get("embed").dtype == ml_dtypes.bfloat16
        back = T._flat(T.load_params_sharded(path, abstract, sh))
        for k, v in flat.items():
            assert back[k].dtype == np.float32 and np.array_equal(back[k], v.astype(ml_dtypes.bfloat16).astype(np.float32)), (name, k)
        host = T.load_params_npz(path, abstract)
        assert np.array_equal(host["embed"], back["embed"])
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
    assert r["fits"] and 10 < r["peak_gib"] < 16, r["peak_gib"]
    assert abs(r["tok_s"] - 0.35 * 197e12 * 8 / cfg.flops_per_token(2048)) < 1 and r["mfu_assumed"] == 0.35
    assert abs(r["ckpt_params_gib"] - 4 * r["params"] / 2 ** 30) < 1e-9  # GiB, nicht GB
    rec = tpu_plan.recommend(cfg, 256)
    assert rec["micro_batch_seqs"] in (8, 16), rec["micro_batch_seqs"]
    assert not tpu_plan.estimate(cfg, 64)["fits"]
    txt = tpu_plan.report(cfg, 256)
    assert "Empfehlung: micro_batch_seqs" in txt and "GiB" in txt and " GB" not in txt
    assert "ANGENOMMENER MFU" in txt and "Annahme" in txt
    # bf16-Momente: Optimiererzustand halb so groß, Spitze sinkt um genau diese Differenz
    c32 = ModelConfig.from_dict({**cfg.to_dict(), "n_layers": 32})
    f32, b16 = tpu_plan.estimate(c32, 16), tpu_plan.estimate(c32, 16, moments="bf16")
    assert abs(f32["ckpt_opt_gib"] - 8 * f32["params"] / 2 ** 30) < 1e-9
    assert abs(b16["parts_gib"]["optimierer"] * 2 - f32["parts_gib"]["optimierer"]) < 1e-9
    assert abs((f32["peak_gib"] - b16["peak_gib"]) - b16["parts_gib"]["optimierer"]) < 1e-6
    assert not f32["fits"] and b16["fits"], (f32["peak_gib"], b16["peak_gib"])
    assert tpu_plan.recommend(c32, 256, moments="bf16")["micro_batch_seqs"] == 16
    assert "Momente bf16" in tpu_plan.report(c32, 256, moments="bf16")


# ---------------------------------------------------------------------------- Lernratenplan über drei Sitzungen
def _opt_leaves(opt_state, group: str, field: str):
    """Blätter des Optimiererzustands einer AdamW-Gruppe (z. B. "embed", "mu") als {Name: Array}."""
    out = {}
    for path, x in jax.tree_util.tree_flatten_with_path(opt_state)[0]:
        ks = jax.tree_util.keystr(path)  # z. B. [1].inner_states['embed'].inner_state[0].mu['embed']
        g = re.search(r"inner_states\['(\w+)'\]", ks)
        if g and g.group(1) == group and f".{field}[" in ks:
            out[ks.split(f".{field}")[-1]] = x
    return out


def test_lr_plan_three_sessions():
    """A: nur Gewichte -> B: Optimierer neu (Verschiebung 1, Wiederaufwärmen ab 1), speichert opt.npz ->
    C: lädt opt.npz. C muss exakt wie ein Lauf rechnen, der B ohne Unterbrechung zu Ende führt (R)."""
    init = _make_init("init_3s", seed=7, neg_zero=False)
    a, b, c, r, c_bad = (os.path.join(_TMP, x) for x in ("s3_a", "s3_b", "s3_c", "s3_r", "s3_c_bad"))
    tj = dict(warmup_steps=2, decay_frac=0.5, lr=3e-3)
    ex = {"embed_lr_adamw": 6e-3, "rewarm_steps": 3}
    _train(a, 6, dict(ex, ckpt_params_only=True), init_from=init, time_budget_s=0, **tj)
    assert json.load(open(os.path.join(a, "checkpoint", "meta.json")))["step"] == 1
    log_b = _train(b, 6, ex, resume=a, time_budget_s=0, **tj)
    assert "Optimierer neu initialisiert" in log_b, log_b
    mb = json.load(open(os.path.join(b, "checkpoint", "meta.json")))
    assert mb["step"] == 2 and mb["opt_saved"] is True, mb
    assert mb["opt_step_offset"] == 1 and mb["opt_rewarm_from"] == 1, mb
    log_c = _train(c, 6, ex, resume=b, **tj)
    assert "neu initialisiert" not in log_c and "angelegt bei Schritt 1, Wiederaufwärmen ab 1" in log_c, log_c
    assert json.load(open(os.path.join(c, "checkpoint", "meta.json")))["opt_step_offset"] == 1
    _train(r, 6, ex, resume=a, **tj)  # Referenz: B ohne Unterbrechung bis zum Ende
    lc, lr_ = _losses(c), _losses(r)
    assert [x["step"] for x in lc] == [3, 4, 5, 6] and [x["step"] for x in lr_] == [2, 3, 4, 5, 6]
    for x, y in zip(lc, lr_[1:]):
        assert x["lrs"] == y["lrs"], (x, y)
        assert abs(x["loss"] - y["loss"]) < 1e-5, (x, y)
    pc, pr = _params(os.path.join(c, "model", "params.npz")), _params(os.path.join(r, "model", "params.npz"))
    for k in pr:
        assert np.allclose(pc[k], pr[k], rtol=0, atol=1e-6), k
    # Gegenprobe: ohne die Angaben in meta.json (alter Stand) weicht der Plan ab -> Gewichte anders
    shutil.copytree(b, b + "_old")
    mp = os.path.join(b + "_old", "checkpoint", "meta.json")
    mo = json.load(open(mp))
    del mo["opt_step_offset"], mo["opt_rewarm_from"]
    save_json(mo, mp)
    _train(c_bad, 6, ex, resume=b + "_old", **tj)
    pb = _params(os.path.join(c_bad, "model", "params.npz"))
    assert max(float(np.abs(pb[k] - pr[k]).max()) for k in pr) > 1e-4


# ---------------------------------------------------------------------------- Einfrierphase: Clip nur über trainierbare Gruppen
def test_freeze_clip_trainable_only():
    devs = jax.devices()
    mesh = Mesh(np.array(devs), ("data",))
    key = jax.random.PRNGKey(11)
    abstract = jax.eval_shape(lambda k: mj.init_params(CFG, k), key)
    psh = T.to_shardings(mesh, T.tree_specs(abstract, len(devs)))
    host = {k: np.array(v) for k, v in T._flat(mj.init_params(CFG, key)).items()}
    rng = np.random.default_rng(0)
    tok = rng.integers(10, 4000, size=(1, 8, SEQ + 1)).astype(np.int32)
    msk = np.ones_like(tok)
    tree0 = mj.init_params(CFG, key)

    def ref_grads():
        inp, tgt, m = tok[0, :, :-1], tok[0, :, 1:], msk[0, :, 1:]
        return jax.grad(lambda p: mj.loss_fn(p, inp, tgt, m, CFG, z_loss=1e-4, remat="none")[0])(tree0)

    gf = T._flat(ref_grads())
    sq = {k: float(np.sum(np.square(v.astype(np.float64)))) for k, v in gf.items()}
    n_train = np.sqrt(sq["embed"] + sq["lm_head"])
    n_all = np.sqrt(sum(sq.values()))
    assert n_all > 1.2 * n_train, (n_all, n_train)  # sonst prüft der Test nichts

    def one_step(step, train_norms=False):
        tc = TrainConfig(seq_len=SEQ, global_batch_seqs=8, micro_batch_seqs=8, optimizer="adamw", lr=1e-3,
                         warmup_steps=1, decay_frac=0.0, grad_clip=1e-3, z_loss=1e-4,
                         extra={"freeze_backbone_steps": 2, "embed_lr_adamw": 1e-3,
                                "freeze_train_norms": train_norms})
        tx = build_optimizer(tc, 10, abstract)
        osh = T.to_shardings(mesh, T.tree_specs(jax.eval_shape(tx.init, abstract), len(devs)))
        params = jax.tree.map(lambda x, s: jax.device_put(x, s), jax.tree_util.tree_unflatten(
            jax.tree_util.tree_structure(abstract), [host[k] for k, _ in T._iter_flat(abstract)]), psh)
        opt = jax.jit(tx.init, out_shardings=osh)(params)
        train_step, _, bsh, _ = T.build_step_fns(CFG, tc, tx, mesh, psh, osh, 1)
        _, o1, m = train_step(params, opt, jax.device_put(tok, bsh), jax.device_put(msk, bsh), np.int32(step))
        return o1, float(m["gnorm"])

    o1, gn = one_step(0)  # in der Einfrierphase
    assert abs(gn - n_train) / n_train < 2e-3, (gn, n_train, n_all)
    # Adam-m der Embeddings = (1 - b1) * geclippter Gradient, Clip-Faktor über die trainierbare Norm
    mu = _opt_leaves(o1, "embed", "mu")
    scale = 1e-3 / n_train
    got = np.asarray(mu["['embed']"], np.float64)
    want = 0.1 * gf["embed"].astype(np.float64) * scale
    ratio = np.linalg.norm(got) / np.linalg.norm(want)  # ohne Maske wäre es n_train / n_all
    assert abs(ratio - 1) < 1e-3 and abs(ratio - n_train / n_all) > 0.1, (ratio, n_train / n_all)
    assert np.linalg.norm(got - want) / np.linalg.norm(want) < 2e-2  # Einzelwerte: bf16-Rechnung, remat
    assert all(float(jnp.abs(v).max()) == 0.0 for v in _opt_leaves(o1, "block", "mu").values())  # maskiert
    assert all(float(jnp.abs(v).max()) == 0.0 for v in _opt_leaves(o1, "norm", "mu").values())
    _, gn_norms = one_step(0, train_norms=True)  # Normen trainierbar -> zählen mit
    n_norms = np.sqrt(sum(v for k, v in sq.items() if k.endswith("norm")) + n_train ** 2)
    assert abs(gn_norms - n_norms) / n_norms < 2e-3, (gn_norms, n_norms)
    _, gn_after = one_step(2)  # nach der Einfrierphase: volle Norm
    assert abs(gn_after - n_all) / n_all < 2e-3, (gn_after, n_all)


def test_freeze_step_skips_weight_grads():
    """Eigener Schritt der Einfrierphase: gleiche Ergebnisse wie der volle Schritt mit maskierten Gradienten
    (Verlust, |g|, Adam-Momente der Embeddings, eingefrorene Gewichte bit-genau), aber ohne die
    Gewichtsgradienten der Schichten - laut XLA-Kostenanalyse deutlich weniger Rechnung."""
    cfg = ModelConfig(vocab_size=512, d_model=128, n_layers=2, n_heads=4, n_kv_heads=2, head_dim=32, ffn_dim=512,
                      max_seq_len=64)
    devs = jax.devices()
    mesh = Mesh(np.array(devs), ("data",))
    key = jax.random.PRNGKey(5)
    abstract = jax.eval_shape(lambda k: mj.init_params(cfg, k), key)
    psh = T.to_shardings(mesh, T.tree_specs(abstract, len(devs)))
    tc = TrainConfig(seq_len=SEQ, global_batch_seqs=16, micro_batch_seqs=8, optimizer="adamw", lr=1e-3,
                     warmup_steps=1, decay_frac=0.0, grad_clip=1.0, z_loss=1e-4, remat="block",
                     extra={"freeze_backbone_steps": 3, "embed_lr_adamw": 1e-3})
    tx = build_optimizer(tc, 10, abstract)
    osh = T.to_shardings(mesh, T.tree_specs(jax.eval_shape(tx.init, abstract), len(devs)))
    step_fn, _, bsh, _ = T.build_step_fns(cfg, tc, tx, mesh, psh, osh, 2)
    host = {k: np.array(v) for k, v in T._flat(mj.init_params(cfg, key)).items()}

    def fresh():
        params = jax.tree.map(lambda x, s: jax.device_put(x, s), jax.tree_util.tree_unflatten(
            jax.tree_util.tree_structure(abstract), [host[k] for k, _ in T._iter_flat(abstract)]), psh)
        return params, jax.jit(tx.init, out_shardings=osh)(params)

    rng = np.random.default_rng(1)
    tb = jax.device_put(rng.integers(10, 500, size=(2, 8, SEQ + 1)).astype(np.int32), bsh)
    mb = jax.device_put(np.ones((2, 8, SEQ + 1), np.int32), bsh)
    flops = {}
    for name, fn in (("einfrier", step_fn.frozen), ("voll", step_fn.full)):
        ca = fn.lower(*fresh(), tb, mb, np.int32(0)).compile().cost_analysis()
        flops[name] = float((ca[0] if isinstance(ca, (list, tuple)) else ca)["flops"])
    assert flops["einfrier"] < 0.9 * flops["voll"], flops  # mit remat "block" etwa 3/4
    p1, o1, m1 = step_fn(*fresh(), tb, mb, np.int32(0))  # Weiche -> Schritt der Einfrierphase
    p2, o2, m2 = step_fn.full(*fresh(), tb, mb, np.int32(0))
    assert abs(float(m1["loss"]) - float(m2["loss"])) < 1e-5, (float(m1["loss"]), float(m2["loss"]))
    assert abs(float(m1["gnorm"]) - float(m2["gnorm"])) < 1e-4 * float(m2["gnorm"]), (m1["gnorm"], m2["gnorm"])
    mu1, mu2 = _opt_leaves(o1, "embed", "mu"), _opt_leaves(o2, "embed", "mu")
    assert mu1 and set(mu1) == set(mu2)
    for k in mu2:
        assert np.allclose(np.asarray(mu1[k]), np.asarray(mu2[k]), rtol=1e-3, atol=1e-9), k
    assert all(float(jnp.abs(v).max()) == 0.0 for v in _opt_leaves(o1, "block", "mu").values())
    f1 = T._flat(p1)
    for k in [f"layers/{m}" for m in MATS] + list(NORMS):
        assert _bits_equal(f1[k], host[k]), k
    assert not np.array_equal(f1["embed"], host["embed"]) and not np.array_equal(f1["lm_head"], host["lm_head"])


def test_check_devices():
    """KERN_EXPECT_PLATFORM/KERN_EXPECT_DEVICES: Abweichung (z. B. still auf die CPU gefallen) -> Abbruch mit 4."""
    devs = jax.devices()
    old = {k: os.environ.get(k) for k in ("KERN_EXPECT_PLATFORM", "KERN_EXPECT_DEVICES")}
    try:
        for k in old:
            os.environ.pop(k, None)
        T.check_devices(devs)  # ohne Erwartung: nichts prüfen
        os.environ.update(KERN_EXPECT_PLATFORM="cpu", KERN_EXPECT_DEVICES=str(len(devs)))
        T.check_devices(devs)
        for p, n in (("tpu", len(devs)), ("cpu", len(devs) + 1)):
            os.environ.update(KERN_EXPECT_PLATFORM=p, KERN_EXPECT_DEVICES=str(n))
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                try:
                    T.check_devices(devs)
                    raise AssertionError("Abweichung nicht erkannt")
                except SystemExit as e:
                    assert e.code == 4
            assert "FEHLER: Geräte passen nicht" in buf.getvalue(), buf.getvalue()
        # im Trainer: Abbruch vor dem Laden, Rückgabecode 4
        os.environ.update(KERN_EXPECT_PLATFORM="tpu", KERN_EXPECT_DEVICES=str(len(devs)))
        try:
            _train(os.path.join(_TMP, "run_expect"), 1, {}, init_from=_make_init("init_expect", seed=12))
            raise AssertionError("Trainer lief trotz falscher Geräte")
        except SystemExit as e:
            assert e.code == 4
        assert not os.path.exists(os.path.join(_TMP, "run_expect", "checkpoint"))
    finally:
        for k, v in old.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v


# ---------------------------------------------------------------------------- AdamW mit bf16-Momenten
def test_adam_lowp_matches_optax_and_rounding():
    rng = np.random.default_rng(1)
    params = {"a": jnp.asarray(rng.normal(size=(64, 32)), jnp.float32), "b": jnp.asarray(rng.normal(size=(7,)), jnp.float32)}
    ref, own = optax.scale_by_adam(0.9, 0.95, eps=1e-8), scale_by_adam_lowp(0.9, 0.95, eps=1e-8, moments_dtype=jnp.float32)
    sr, so = ref.init(params), own.init(params)
    for t in range(5):
        g = jax.tree.map(lambda p: jnp.asarray(rng.normal(size=p.shape) * 10 ** (t - 2), jnp.float32), params)
        ur, sr = ref.update(g, sr, params)
        uo, so = own.update(g, so, params)
        for k in params:
            assert np.allclose(ur[k], uo[k], rtol=1e-5, atol=1e-7), (t, k)
    assert int(so.count) == 5
    # stochastisches Runden ist erwartungstreu, Runden zum Nächsten nicht
    x = jnp.full((200000,), 1.0 + 2.0 ** -10, jnp.float32)  # liegt zwischen den bf16-Nachbarn 1 und 1 + 2^-7
    assert float(round_to_bf16(x, None)[0]) == 1.0
    m = float(jnp.mean(round_to_bf16(x, jax.random.PRNGKey(0)).astype(jnp.float32)))
    assert abs(m - (1.0 + 2.0 ** -10)) < 2e-5, m
    neg = round_to_bf16(-x, jax.random.PRNGKey(1)).astype(jnp.float32)
    assert abs(float(jnp.mean(neg)) + (1.0 + 2.0 ** -10)) < 2e-5 and set(np.unique(neg).tolist()) <= {-1.0, -1.0078125}
    # beta2 nahe 1: v bliebe mit Rundung zum Nächsten stehen, stochastisch wächst es im Mittel richtig
    b2, v0 = 0.999, 1.0
    v_rn, v_sr = jnp.full((20000,), v0, jnp.bfloat16), jnp.full((20000,), v0, jnp.bfloat16)
    for i in range(50):
        v_rn = round_to_bf16(b2 * v_rn.astype(jnp.float32) + (1 - b2) * 2.0, None)
        v_sr = round_to_bf16(b2 * v_sr.astype(jnp.float32) + (1 - b2) * 2.0, jax.random.PRNGKey(100 + i))
    exact = 2.0 - (2.0 - v0) * b2 ** 50
    assert float(v_rn[0]) == 1.0, float(v_rn[0])
    assert abs(float(jnp.mean(v_sr.astype(jnp.float32))) - exact) < 2e-3, (float(jnp.mean(v_sr.astype(jnp.float32))), exact)


def test_adam_bf16_moments_train_resume():
    init = _make_init("init_bf16m", seed=8, neg_zero=False, bf16=True)  # Spendergewichte in bf16
    p0 = _params(os.path.join(init, "params.npz"))
    assert p0["embed"].dtype == ml_dtypes.bfloat16
    out, out2 = os.path.join(_TMP, "run_bf16m"), os.path.join(_TMP, "run_bf16m2")
    ex = {"adam_moments_dtype": "bfloat16", "embed_lr_adamw": 1e-2, "freeze_backbone_steps": 2}
    _train(out, 8, ex, init_from=init, time_budget_s=1e9)
    l1 = _losses(out)
    assert all(np.isfinite(r["loss"]) for r in l1) and l1[-1]["loss"] < l1[0]["loss"] - 0.05, l1
    opt = T.NpzReader(os.path.join(out, "checkpoint", "opt.npz"))
    dts = {np.dtype(opt.get(k).dtype).name for k in opt.keys()}
    assert "bfloat16" in dts and "float32" not in dts, dts  # m, v in bf16 (Zähler int32)
    n_bf16 = sum(np.dtype(opt.get(k).dtype).name == "bfloat16" for k in opt.keys())
    assert n_bf16 == 2 * len(p0), (n_bf16, len(p0))
    pz = _params(os.path.join(out, "model", "params.npz"))
    assert all(v.dtype == np.float32 for v in pz.values())  # Gewichte bleiben fp32
    # Fortsetzen lädt den bf16-Zustand (kein Neuanlegen) und trainiert weiter
    log2 = _train(out2, 10, ex, resume=out)
    assert "neu initialisiert" not in log2 and "Fortsetzen ab Schritt 8" in log2, log2
    l2 = _losses(out2)
    assert [r["step"] for r in l2] == [9, 10] and all(np.isfinite(r["loss"]) for r in l2)
    assert l2[-1]["loss"] < l1[0]["loss"] - 0.05


# ---------------------------------------------------------------------------- Checkpoint-Tausch
def test_checkpoint_swap_cross_fs():
    shm = "/dev/shm"
    other = tempfile.mkdtemp(prefix="kern_ck_", dir=shm) if os.path.isdir(shm) and os.access(shm, os.W_OK) else ""
    root = os.path.join(_TMP, "ck_swap")
    ck = os.path.join(root, "checkpoint")
    p1 = {"w": np.arange(6, dtype=np.float32).reshape(2, 3)}
    p2 = {"w": np.arange(6, dtype=np.float32).reshape(2, 3) + 10}
    orig_same = T._same_fs
    try:
        if not other or os.stat(other).st_dev == os.stat(_TMP).st_dev:
            other = os.path.join(_TMP, "ck_other")
            T._same_fs = lambda a, b: False  # anderes Dateisystem nachstellen
        T.save_checkpoint(ck, p1, None, {"step": 1})
        T.save_checkpoint(ck, p2, None, {"step": 2}, tmp_root=other)
        assert json.load(open(os.path.join(ck, "meta.json")))["step"] == 2
        assert np.array_equal(_params(os.path.join(ck, "params.npz"))["w"], p2["w"])
        assert sorted(os.listdir(root)) == ["checkpoint"] and not os.listdir(other)
        # Fehler beim Kopieren (z. B. Platz): alter Checkpoint bleibt vollständig, kein .new-Rest
        orig_copy = T.shutil.copyfile

        def fail(src, dst, *a, **k):
            if dst.endswith("meta.json"):
                raise OSError(28, "No space left on device")
            return orig_copy(src, dst, *a, **k)

        T.shutil.copyfile = fail
        try:
            T.save_checkpoint(ck, p1, None, {"step": 3}, tmp_root=other)
            raise AssertionError("Fehler wurde verschluckt")
        except OSError:
            pass
        finally:
            T.shutil.copyfile = orig_copy
        assert sorted(os.listdir(root)) == ["checkpoint"]
        assert json.load(open(os.path.join(ck, "meta.json")))["step"] == 2
        assert np.array_equal(_params(os.path.join(ck, "params.npz"))["w"], p2["w"])
        # gleiches Dateisystem: direkter Tausch per rename
        T._same_fs = orig_same
        T.save_checkpoint(ck, p1, None, {"step": 4}, tmp_root=os.path.join(_TMP, "ck_same"))
        assert json.load(open(os.path.join(ck, "meta.json")))["step"] == 4
        assert sorted(os.listdir(root)) == ["checkpoint"] and not os.listdir(os.path.join(_TMP, "ck_same"))
        # gleiches Gerät, aber anderer Einhängepunkt (z. B. zwei Bind-Mounts): rename meldet EXDEV -> Kopierweg
        orig_replace = os.replace
        same = os.path.join(_TMP, "ck_same")

        def exdev(src, dst, *a, **k):
            if os.path.dirname(os.path.abspath(src)) == os.path.abspath(same) and dst.endswith(".new"):
                raise OSError(errno.EXDEV, "Invalid cross-device link")
            return orig_replace(src, dst, *a, **k)

        os.replace = exdev
        try:
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                T.save_checkpoint(ck, p2, None, {"step": 5}, tmp_root=same)
        finally:
            os.replace = orig_replace
        assert "anderer Einhängepunkt" in buf.getvalue(), buf.getvalue()
        assert json.load(open(os.path.join(ck, "meta.json")))["step"] == 5
        assert np.array_equal(_params(os.path.join(ck, "params.npz"))["w"], p2["w"])
        assert sorted(os.listdir(root)) == ["checkpoint"] and not os.listdir(same)
        # andere Fehler beim Umbenennen werden nicht verschluckt; der alte Checkpoint bleibt

        def denied(src, dst, *a, **k):
            if dst.endswith(".new"):
                raise OSError(errno.EACCES, "verboten")
            return orig_replace(src, dst, *a, **k)

        os.replace = denied
        try:
            T.save_checkpoint(ck, p1, None, {"step": 6}, tmp_root=same)
            raise AssertionError("Fehler wurde verschluckt")
        except OSError as e:
            assert e.errno == errno.EACCES
        finally:
            os.replace = orig_replace
        assert json.load(open(os.path.join(ck, "meta.json")))["step"] == 5
        assert sorted(os.listdir(root)) == ["checkpoint"]
        # unterbrochener Tausch: checkpoint.new mit meta.json wird von --resume direkt erkannt
        assert T.resume_dir(ck) == ck and T.resume_dir(root) == ck
        os.replace(ck, ck + ".new")
        assert T.resume_dir(ck + ".new") == ck + ".new"
    finally:
        T._same_fs = orig_same
        if other.startswith(shm):
            shutil.rmtree(other, ignore_errors=True)


# ---------------------------------------------------------------------------- Messmodus (KERN_NO_CKPT, KERN_MEMLOG)
def test_no_ckpt_memlog_with_params_only():
    """Hauptstand-Funktionen zusammen mit den neuen: ohne Checkpoints (Messlauf) und mit nur-Gewichte-
    Checkpoints muss am Ende trotzdem ein Modell entstehen; KERN_MEMLOG schreibt eine Speicherzeile."""
    init = _make_init("init_noc", seed=9, neg_zero=False)
    out = os.path.join(_TMP, "run_noc")
    os.environ["KERN_NO_CKPT"], os.environ["KERN_MEMLOG"] = "1", "1"
    try:
        log = _train(out, 2, {"ckpt_params_only": True, "freeze_backbone_steps": 1}, init_from=init)
    finally:
        del os.environ["KERN_NO_CKPT"], os.environ["KERN_MEMLOG"]
    assert "Speicher" in log and "Fertiges Modell" in log, log
    assert not os.path.exists(os.path.join(out, "checkpoint"))
    assert os.path.exists(os.path.join(out, "model", "params.npz"))


def test_bf16_checkpoint_and_model_after_time_budget():
    """ckpt_dtype bfloat16 + model_every_session: schon nach einem Zeitbudget-Stopp liegt out/model in bf16 vor
    (der Checkpoint verweist darauf); die nächste Sitzung setzt fort, PyTorch liest bf16 exakt."""
    from kern import model_torch as mt
    init = _make_init("init_bf16ck", seed=3, neg_zero=False)
    out = os.path.join(_TMP, "run_bf16ck")
    ex = {"ckpt_params_only": True, "ckpt_dtype": "bfloat16", "model_every_session": True}
    log = _train(out, 4, ex, init_from=init, time_budget_s=0.0)
    assert "Zeitbudget erreicht" in log and "Zwischenstand (Schritt 1)" in log, log
    meta = json.load(open(os.path.join(out, "checkpoint", "meta.json")))
    assert meta["step"] == 1 and meta["params_dtype"] == "bfloat16"
    assert meta["params_file"] == os.path.join("..", "model", "params.npz")
    assert not os.path.exists(os.path.join(out, "checkpoint", "params.npz"))
    mp = os.path.join(out, "model", "params.npz")
    p1 = _params(mp)
    assert {v.dtype for v in p1.values()} == {np.dtype(ml_dtypes.bfloat16)}
    log2 = _train(out, 4, ex, resume=out)
    assert "Fertiges Modell" in log2, log2
    assert json.load(open(os.path.join(out, "checkpoint", "meta.json")))["step"] == 4
    p2 = _params(mp)
    assert not _bits_equal(p1["embed"], p2["embed"])
    model, _ = mt.load_model(os.path.join(out, "model"))
    assert np.array_equal(model.embed.weight.detach().numpy(), p2["embed"].astype(np.float32))


def test_time_up():
    """Zeitbudget: an den Log-Punkten vorausschauend stoppen, aber nicht kurz vor dem Ziel."""
    assert T.time_up(101, 100, 5, 1000, 10, 2)  # Budget überschritten
    assert T.time_up(81, 100, 10, 1000, 10, 2)  # Log-Punkt: die nächsten 10 Schritte passen nicht mehr
    assert not T.time_up(81, 100, 11, 1000, 10, 2)  # zwischen den Log-Punkten zählt nur die echte Zeit
    assert not T.time_up(81, 100, 990, 997, 10, 2)  # nur noch 7 Schritte: zu Ende rechnen
    assert not T.time_up(81, 100, 990, 1000, 10, 2)  # genau ein Abstand bis zum Ziel: zu Ende rechnen
    assert not T.time_up(101, 100, 1000, 1000, 10, 2)  # fertig ist fertig
    assert not T.time_up(50, 100, 10, 1000, 10, 0.0)  # noch nichts gemessen


if __name__ == "__main__":
    try:
        for name, fn in list(globals().items()):
            if name.startswith("test_"):
                fn()
                print("ok", name, flush=True)
    finally:
        shutil.rmtree(_TMP, ignore_errors=True)
