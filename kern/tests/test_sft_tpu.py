"""TPU-SFT (kaggle/jobs/sft_tpu_job.py, kaggle/run_sft_tpu.py): Speicher-/Plattenplan, Suche der Eingaben,
Proben im Chat-Format, Bauen/Hochladen (nur mit --push), Wächter (hängender/überfälliger Trainer) und ein
Ende-zu-Ende-Lauf des gebauten Skripts auf der CPU mit 8 virtuellen Geräten: Sitzung 1 bricht am Zeitbudget ab
(bf16-Checkpoint), Sitzung 2 setzt fort und speichert das fertige Modell, Sitzung 3 erkennt "schon fertig",
Sitzung 4 schreibt ein fehlendes Modell aus dem fertigen Checkpoint nach. Zweiter Lauf zum Wächter: Sitzung 2
ohne Checkpoint bricht ab (5), ein Hänger vor dem ersten Speichern endet mit 7, ein Hänger mitten im Speichern
mit 0 - und die nächste Sitzung setzt am geretteten Stand fort.

    cd kern && python3 tests/test_sft_tpu.py          # alles
    KERN_SFT_UNIT_ONLY=1 python3 tests/test_sft_tpu.py  # ohne Ende-zu-Ende-Lauf
    KERN_SFT_TEST_DATA=<Ordner mit rows.json> ...      # echte Chat-Zeilen statt synthetischer
"""
import base64
import contextlib
import errno
import importlib.util
import io
import json
import os
import py_compile
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import zipfile

os.environ["XLA_FLAGS"] = (os.environ.get("XLA_FLAGS", "") + " --xla_force_host_platform_device_count=8").strip()
os.environ["JAX_PLATFORMS"] = "cpu"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "kaggle"))

import ml_dtypes  # noqa: E402
import numpy as np  # noqa: E402

import run_sft_tpu as R  # noqa: E402
from kern.config import ModelConfig, save_json  # noqa: E402
from kern.model_torch import _to_float32  # noqa: E402
from kern.tokenizer import Tokenizer  # noqa: E402

E2E_DATA = os.environ.get("KERN_SFT_TEST_DATA", "")
ASSET_TOK = os.path.join(ROOT, "kern", "assets", "tokenizer.json")
# Kleines Modell mit dem echten Vokabular (49152), Schichten ~d64
CFG = ModelConfig(vocab_size=49152, d_model=64, n_layers=2, n_heads=4, n_kv_heads=2, head_dim=16, ffn_dim=128,
                  max_seq_len=4096)
_TMP = tempfile.mkdtemp(prefix="kern_sft_tpu_")


def _load_job():
    """Job-Datei als Modul (nur Funktionen; KERN_JOB_NOMAIN verhindert den Ablauf)."""
    old = os.environ.get("KERN_JOB_NOMAIN")
    os.environ["KERN_JOB_NOMAIN"] = "1"
    try:
        spec = importlib.util.spec_from_file_location("sft_tpu_job_test", R.JOB)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
    finally:
        if old is None:
            del os.environ["KERN_JOB_NOMAIN"]
        else:
            os.environ["KERN_JOB_NOMAIN"] = old
    return mod


def _raises(exc, fn, *a, **k):
    try:
        fn(*a, **k)
    except exc as e:
        return str(e)
    raise AssertionError(f"{fn.__name__} hätte {exc.__name__} werfen müssen")


# ---------------------------------------------------------------------------- Plan
def test_checkpoint_plan_and_micro_steps():
    J = _load_job()
    cfg = ModelConfig(vocab_size=49152, d_model=2560, n_layers=32, n_heads=32, n_kv_heads=8, head_dim=128,
                      ffn_dim=9728, max_seq_len=4096)
    n = cfg.num_params()
    assert 3.4e9 < n < 3.6e9, n
    # 3,5 Mrd.: nur Gewichte in bf16 (zwei Stände ~14 GB < 20 GB), periodisch
    assert J.checkpoint_plan(n) == ("bfloat16", True, True)
    assert J.checkpoint_plan(306_000_000) == ("float32", False, True)  # klein: wie der Trainer selbst
    assert J.checkpoint_plan(1_500_000_000) == ("float32", True, True)
    assert J.checkpoint_plan(6_000_000_000) == ("bfloat16", True, False)  # zwei Stände passen nie
    # fp32-Momente sind doppelt so groß: der Optimiererzustand passt dann nicht mehr mit
    assert J.checkpoint_plan(1_100_000_000) == ("float32", False, True)
    assert J.checkpoint_plan(1_100_000_000, opt_per_param=8) == ("float32", True, True)
    assert J.micro_steps(16, 64, 8) == [16, 8]
    assert J.micro_steps(64, 64, 8) == [64, 32, 16, 8]
    assert J.micro_steps(8, 8, 8) == [8]
    assert J.micro_steps(12, 64, 8) == [8]  # 12 kein Vielfaches der Chipzahl -> direkt 8
    assert J.is_oom("E0000 RESOURCE_EXHAUSTED: XLA:TPU Out of memory allocating 12 bytes")
    assert not J.is_oom("16:00:00   Probe: [1] -> 'the error says out of memory'")
    assert not J.is_oom("16:00:00 Verlust ist NaN/Inf - Abbruch ohne Speichern")


def test_memory_plan_3_5b():
    """Die gewählte Konfiguration passt laut kern.tpu_plan auf die v5e-8 (bf16-Momente, Mikro-Batch 16/8)."""
    from kern import tpu_plan
    cfg = ModelConfig(vocab_size=49152, d_model=2560, n_layers=32, n_heads=32, n_kv_heads=8, head_dim=128,
                      ffn_dim=9728, max_seq_len=4096)
    gbs = R.SFT_TRAIN["global_batch_seqs"]
    rec = tpu_plan.recommend(cfg, gbs, seq_len=2048, moments="bf16")["micro_batch_seqs"]
    assert rec == R.SFT_TRAIN["micro_batch_seqs"] == 16, rec
    assert tpu_plan.estimate(cfg, 8, seq_len=2048, moments="bf16")["peak_gib"] < 13
    ex = R.SFT_TRAIN["extra"]
    assert ex["adam_moments_dtype"] == "bfloat16" and 1e-5 <= R.SFT_TRAIN["lr"] <= 2e-5
    assert ex["embed_lr_adamw"] > R.SFT_TRAIN["lr"]
    m = R.merged_train({"lr": 1e-3, "extra": {"rewarm_steps": 7}})
    assert m["lr"] == 1e-3 and m["extra"]["rewarm_steps"] == 7 and m["extra"]["embed_lr_adamw"] == ex["embed_lr_adamw"]
    assert R.SFT_TRAIN["extra"]["rewarm_steps"] == ex["rewarm_steps"] != 7  # Vorlage unverändert


# ---------------------------------------------------------------------------- Eingaben
def _fake_out(root: str, loss_mask, step: int, cfg: dict, ckpt: bool = True, model: bool = True):
    out = os.path.join(root, "out")
    os.makedirs(out, exist_ok=True)
    if loss_mask is not None:
        save_json({"train": {"loss_mask": loss_mask, "total_tokens": 1e6, "global_batch_seqs": 8}, "model": cfg},
                  os.path.join(out, "run_config.json"))
    if ckpt:
        ck = os.path.join(out, "checkpoint")
        os.makedirs(ck, exist_ok=True)
        save_json({"step": step, "train": {"loss_mask": loss_mask, "total_tokens": 1e6, "global_batch_seqs": 8},
                   "model": cfg}, os.path.join(ck, "meta.json"))
        np.savez(os.path.join(ck, "params.npz"), x=np.zeros(2, np.float32))
    if model:
        md = os.path.join(out, "model")
        os.makedirs(md, exist_ok=True)
        save_json(cfg, os.path.join(md, "config.json"))
        np.savez(os.path.join(md, "params.npz"), x=np.zeros(2, np.float32))
    return out


def test_find_inputs():
    J = _load_job()
    inp = os.path.join(_TMP, "find")
    cfg = CFG.to_dict()
    other = dict(cfg, n_layers=3)
    _fake_out(os.path.join(inp, "heil"), False, 500, cfg)
    _fake_out(os.path.join(inp, "startmodell"), None, 0, cfg, ckpt=False)  # ohne Trainer-Angaben
    _fake_out(os.path.join(inp, "sft-1"), True, 10, cfg)  # fertige SFT-Ausgabe: nie Basis
    _fake_out(os.path.join(inp, "sft-2"), True, 20, cfg, model=False)
    _fake_out(os.path.join(inp, "sft-fremd"), True, 99, other, model=False)
    J.INPUT = inp
    with contextlib.redirect_stdout(io.StringIO()):
        base = J.find_base("/kaggle/input/**/out/model/params.npz")
        d, meta = J.find_resume(cfg)
    assert base == os.path.join(inp, "heil", "out", "model"), base
    assert d == os.path.join(inp, "sft-2", "out", "checkpoint") and meta["step"] == 20, d
    # unterbrochener Tausch: checkpoint.new mit höherem Schritt gewinnt
    ck = os.path.join(inp, "sft-2", "out", "checkpoint")
    shutil.copytree(ck, ck + ".new")
    m = json.load(open(os.path.join(ck + ".new", "meta.json")))
    save_json(dict(m, step=21), os.path.join(ck + ".new", "meta.json"))
    assert J.find_resume(cfg)[0] == ck + ".new"
    shutil.rmtree(ck + ".new")
    os.remove(os.path.join(ck, "meta.json"))
    assert "unvollständig" in _raises(SystemExit, J.find_resume, cfg)
    J.INPUT = os.path.join(_TMP, "find_leer")
    assert "nicht gefunden" in _raises(SystemExit, J.find_base, "**/out/model/params.npz")
    assert J.find_resume(cfg) == (None, None)
    # SFT-Daten: Größen prüfen, genau ein Datensatz
    d1 = os.path.join(_TMP, "find_sft", "a", "sft")
    os.makedirs(d1)
    np.zeros((3, 5), np.int32).tofile(os.path.join(d1, "rows.bin"))
    np.zeros((3, 5), np.uint8).tofile(os.path.join(d1, "mask.bin"))
    save_json({"rows": 3, "row_len": 5, "val_rows": 1}, os.path.join(d1, "rows.json"))
    J.INPUT = os.path.join(_TMP, "find_sft")
    assert J.find_sft("/kaggle/input/**/sft/rows.json")[0] == d1
    save_json({"rows": 4, "row_len": 5, "val_rows": 1}, os.path.join(d1, "rows.json"))
    assert "Größe" in _raises(SystemExit, J.find_sft, "**/sft/rows.json")
    save_json({"rows": 3, "row_len": 5, "val_rows": 1}, os.path.join(d1, "rows.json"))
    shutil.copytree(d1, os.path.join(_TMP, "find_sft", "b", "sft"))
    assert "Mehrere" in _raises(SystemExit, J.find_sft, "**/sft/rows.json")
    # derselbe Datensatz unter zwei Einhängepfaden zählt nur einmal
    shutil.rmtree(os.path.join(_TMP, "find_sft", "b"))
    os.symlink(os.path.join(_TMP, "find_sft", "a"), os.path.join(_TMP, "find_sft", "b"))
    with contextlib.redirect_stdout(io.StringIO()):
        assert J.find_sft("**/sft/rows.json")[1]["rows"] == 3


def test_check_healed():
    J = _load_job()
    out = os.path.join(_TMP, "heil_stand", "out")
    model, ck = os.path.join(out, "model"), os.path.join(out, "checkpoint")
    os.makedirs(model)
    os.makedirs(ck)

    def check(**meta):
        save_json(dict({"total_steps": 1183, "train": {"warmup_steps": 100,
                                                        "extra": {"freeze_backbone_steps": 300}}}, **meta),
                  os.path.join(ck, "meta.json"))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            J.check_healed(model)
        return buf.getvalue()

    # Schichten noch (fast) ungeheilt: Einfrierphase und das Aufwärmen der Lernrate danach (bis Schritt 400)
    for step, why in ((5, "periodisch"), (300, "periodisch"), (320, "zeitbudget"), (399, "periodisch")):
        assert "Einfrierphase" in _raises(SystemExit, check, step=step, reason=why)
    assert "nicht regulär" in check(step=400, reason="periodisch")
    out_ = check(step=900, reason="zeitbudget")
    assert "nicht bis zum Ende (900 von 1183" in out_ and "WARNUNG" not in out_
    out_ = check(step=1183, reason="fertig")
    assert "1183 von 1183" in out_ and "WARNUNG" not in out_ and "nicht bis zum Ende" not in out_
    os.remove(os.path.join(ck, "meta.json"))
    with contextlib.redirect_stdout(io.StringIO()) as buf:
        J.check_healed(model)
    assert "nicht prüfbar" in buf.getvalue()


def test_tokenizer_check():
    J = _load_job()
    base, data = os.path.join(_TMP, "tok_base"), os.path.join(_TMP, "tok_data")
    os.makedirs(base)
    os.makedirs(data)
    shutil.copy(ASSET_TOK, os.path.join(base, "tokenizer.json"))
    assert J.tokenizer_path(base, data) == os.path.join(base, "tokenizer.json")  # Daten ohne eigene Datei
    shutil.copy(ASSET_TOK, os.path.join(data, "tokenizer.json"))
    assert J.tokenizer_path(base, data) == os.path.join(base, "tokenizer.json")
    d = json.load(open(ASSET_TOK, encoding="utf-8"))
    d["merges"] = d["merges"][:-1]
    d["vocab_size"] -= 1
    with open(os.path.join(data, "tokenizer.json"), "w", encoding="utf-8") as f:
        json.dump(d, f)
    assert "verschieden" in _raises(SystemExit, J.tokenizer_path, base, data)


def test_samples_fit_chat_format():
    J = _load_job()
    tok = Tokenizer.load(ASSET_TOK)
    assert tok.vocab_size == 49152
    out = J.sample_ids(tok, R.PROMPTS)
    assert len(out) == len(R.PROMPTS), "eine Probe ist länger als das Probenfenster des Trainers"
    for _, ids in out:
        assert ids[0] == tok.im_start_id and len(ids) <= J.SAMP_LEN - J.SAMP_NEW
        assert tok.decode(ids).endswith("<|im_start|>assistant\n")
    with contextlib.redirect_stdout(io.StringIO()) as buf:
        assert J.sample_ids(tok, ["sehr lang " * 60]) == []
    assert "zu lang" in buf.getvalue()
    assert J.clean_sample("Canberra.<|im_end|><|pad|><|pad|>") == "Canberra."
    assert J.clean_sample(" ohne Ende ") == "ohne Ende"


def test_show_samples_tolerates_cut_off_line():
    J = _load_job()
    path = os.path.join(_TMP, "metrics_cut.jsonl")
    with open(path, "w", encoding="utf-8") as f:
        f.write(json.dumps({"step": 3, "val": {"sft": 1.0}, "samples": ["Gut.<|im_end|><|pad|>"]}) + "\n")
        f.write('{"step": 4, "loss": 0.')
    with contextlib.redirect_stdout(io.StringIO()) as buf:
        J.show_samples(path, [("Wie geht es?", [1, 2])])
    assert "nach Schritt 3" in buf.getvalue() and "'Gut.'" in buf.getvalue(), buf.getvalue()


# ---------------------------------------------------------------------------- Wächter
def _alive(pid: int) -> bool:
    try:
        with open(f"/proc/{pid}/stat") as f:
            return f.read().rsplit(")", 1)[1].split()[0] != "Z"  # Zombie zählt als beendet
    except OSError:
        return False


def test_watchdog_block_same_in_both_jobs():
    """Die Jobs sind eigenständige Skripte: Der Wächter steht in beiden - er muss gleich bleiben."""
    def block(name):
        with open(os.path.join(ROOT, "kaggle", "jobs", name), encoding="utf-8") as f:
            src = f.read()
        return src[src.index("Wächter (in beiden TPU-Jobs gleich)"):src.index("Ende Wächter")]

    assert block("sft_tpu_job.py") == block("pretrain_tpu_job.py")


def test_watchdog_times():
    J = _load_job()
    # SFT: Budget 8,5 h + 15 min Reserve; bei größerem Budget gilt die harte Grenze, und der Trainer hört vorher auf
    assert J.watchdog_times(1000.0, 30600, 900, 31800) == (30600, 1000.0 + 31500)
    assert J.watchdog_times(0.0, 31200, 900, 31800) == (31200, 31800.0)
    assert J.watchdog_times(0.0, 36000, 900, 31800) == (31800 - J.FINAL_SAVE_S, 31800.0)
    assert R.IDLE_LIMIT_S >= 45 * 60 and R.HARD_LIMIT_S <= 9 * 3600 - 600
    assert R.TIME_BUDGET_H * 3600 <= R.HARD_LIMIT_S - J.FINAL_SAVE_S  # Standardbudget wird nicht gekürzt


def test_watchdog_kills_stalled_trainer():
    """run_watched mit Ersatz-Trainern: normal, still, endlos gesprächig, taub für SIGTERM, Kind hält die Ausgabe."""
    J = _load_job()
    env, got = dict(os.environ), []
    py = lambda code: [sys.executable, "-u", "-c", code]  # noqa: E731

    def run(code, seconds, idle, **kw):
        got.clear()
        t0 = time.time()
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            rc, why = J.run_watched(py(code), env, got.append, t0 + seconds, idle, **kw)
        return rc, why, time.time() - t0, buf.getvalue()

    rc, why, _, _ = run("print('a'); print('b'); raise SystemExit(3)", 60, 30)
    assert (rc, why) == (3, "") and [x.strip() for x in got] == ["a", "b"], (rc, why, got)
    rc, why, secs, out = run("import time; print('start'); time.sleep(600)", 300, 2)
    assert rc == -signal.SIGTERM and "keine Ausgabe" in why and secs < 30 and "WÄCHTER" in out, (rc, why, secs, out)
    assert got and got[0].strip() == "start"
    rc, why, secs, _ = run("import time\nwhile True:\n    print('x'); time.sleep(0.1)", 3, 30)
    assert "Frist" in why and rc == -signal.SIGTERM and 3 <= secs < 30, (rc, why, secs)
    rc, why, secs, _ = run("import signal, time; signal.signal(signal.SIGTERM, signal.SIG_IGN); print('start'); "
                           "time.sleep(600)", 300, 2, grace_s=1)
    assert rc == -signal.SIGKILL and why and secs < 30, (rc, why, secs)
    # Trainer fertig, ein Kindprozess hält die Ausgabe offen: nicht darauf warten, Kind beenden
    rc, why, secs, _ = run("import subprocess, sys; c = subprocess.Popen([sys.executable, '-c', "
                           "'import time; time.sleep(600)']); print(c.pid)", 300, 300)
    assert (rc, why) == (0, "") and secs < 60, (rc, why, secs)
    child = int(got[-1])
    for _ in range(100):
        if not _alive(child):
            break
        time.sleep(0.1)
    assert not _alive(child), "Kindprozess läuft noch"


def test_secure_checkpoint_after_abort():
    """Nach dem Abbruch liegt der neueste vollständige Stand (auch aus der Zwischenablage) in out/checkpoint;
    halbe Stände und *.part verschwinden."""
    J = _load_job()

    def ck(d, step, complete=True, **extra):
        os.makedirs(d, exist_ok=True)
        if "params_file" not in extra:
            np.savez(os.path.join(d, "params.npz"), x=np.full(2, step, np.float32))
        if complete:
            save_json(dict(extra, step=step, model=CFG.to_dict()), os.path.join(d, "meta.json"))

    def value(out):
        with np.load(os.path.join(out, "checkpoint", "params.npz")) as z:
            return int(z["x"][0])

    def interrupted(name):
        """Stand 5 in der Ausgabe, Stand 9 fertig in /kaggle/tmp, halbe Kopie in checkpoint.new, *.part."""
        root = os.path.join(_TMP, "secure", name)
        out, tmp = os.path.join(root, "out"), os.path.join(root, "tmp")
        ck(os.path.join(out, "checkpoint"), 5)
        ck(os.path.join(tmp, "checkpoint.tmp"), 9)
        ck(os.path.join(out, "checkpoint.new"), 9, complete=False)
        os.makedirs(os.path.join(out, "model"))
        open(os.path.join(out, "model", "params.npz.part"), "w").close()
        return out, tmp

    out, tmp = interrupted("umbenennen")
    assert J.secure_checkpoint(out, tmp) == 9 and value(out) == 9
    assert sorted(os.listdir(out)) == ["checkpoint", "model"] and os.listdir(os.path.join(out, "model")) == []
    # anderes Dateisystem (rename scheitert): kopieren
    out, tmp = interrupted("kopieren")
    orig_replace, orig_copy = os.replace, shutil.copyfile

    def cross_device(a, b):
        if a.startswith(tmp):
            # vor dem Kopieren sind halbe Kopie und *.part schon weg (20 GB)
            assert not os.path.exists(os.path.join(out, "checkpoint.new"))
            assert not os.listdir(os.path.join(out, "model"))
            raise OSError(errno.EXDEV, "anderes Dateisystem")
        return orig_replace(a, b)

    try:
        J.os.replace = cross_device  # J.os ist das Modul os
        assert J.secure_checkpoint(out, tmp) == 9 and value(out) == 9
    finally:
        J.os.replace = orig_replace
    assert sorted(os.listdir(out)) == ["checkpoint", "model"]
    # Kopieren scheitert (Platz): der ältere Stand in der Ausgabe bleibt
    out, tmp = interrupted("kein_platz")

    def no_space(a, b):
        raise OSError(errno.ENOSPC, "kein Platz")

    try:
        J.os.replace, J.shutil.copyfile = cross_device, no_space
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            assert J.secure_checkpoint(out, tmp) == 5 and value(out) == 5
    finally:
        J.os.replace, J.shutil.copyfile = orig_replace, orig_copy
    assert "nicht übernommen" in buf.getvalue() and sorted(os.listdir(out)) == ["checkpoint", "model"]
    # unterbrochener Tausch: nur checkpoint.old und checkpoint.new
    out = os.path.join(_TMP, "secure", "tausch", "out")
    ck(os.path.join(out, "checkpoint.old"), 3)
    ck(os.path.join(out, "checkpoint.new"), 4)
    assert J.secure_checkpoint(out) == 4 and value(out) == 4 and os.listdir(out) == ["checkpoint"]
    # nichts Vollständiges: nichts übrig
    out = os.path.join(_TMP, "secure", "leer", "out")
    ck(os.path.join(out, "checkpoint.new"), 4, complete=False)
    ck(os.path.join(out, "checkpoint"), 2, complete=False)
    assert J.secure_checkpoint(out, os.path.join(_TMP, "secure", "leer", "tmp")) is None and os.listdir(out) == []
    # Gewichte schon nach out/model gewandert (params_file), Speichern von config.json/tokenizer.json abgebrochen
    out = os.path.join(_TMP, "secure", "verweis", "out")
    ck(os.path.join(out, "checkpoint"), 7, params_file="../model/params.npz")
    assert J.checkpoint_step(os.path.join(out, "checkpoint")) is None  # Gewichte fehlen noch
    os.makedirs(os.path.join(out, "model"))
    np.savez(os.path.join(out, "model", "params.npz"), x=np.zeros(2, np.float32))
    assert J.secure_checkpoint(out) == 7
    J.complete_model(out, ASSET_TOK)
    assert json.load(open(os.path.join(out, "model", "config.json"))) == CFG.to_dict()
    assert os.path.getsize(os.path.join(out, "model", "tokenizer.json")) == os.path.getsize(ASSET_TOK)
    # nur Gewichte + model_every_session: wie am Sitzungsende nach out/model, der Checkpoint verweist darauf
    out = os.path.join(_TMP, "secure", "modell", "out")
    ck(os.path.join(out, "checkpoint"), 8, train={"extra": {"ckpt_params_only": True, "model_every_session": True}})
    J.complete_model(out, ASSET_TOK)
    assert os.listdir(os.path.join(out, "checkpoint")) == ["meta.json"]
    assert J.checkpoint_step(os.path.join(out, "checkpoint")) == 8
    with np.load(os.path.join(out, "model", "params.npz")) as z:
        assert int(z["x"][0]) == 8
    assert sorted(os.listdir(os.path.join(out, "model"))) == ["config.json", "params.npz", "tokenizer.json"]


# ---------------------------------------------------------------------------- Bauen / Hochladen
def test_build_and_push_only_on_request():
    path = os.path.join(_TMP, "build", "job.py")
    R.build(path)
    py_compile.compile(path, doraise=True)
    src = open(path, encoding="utf-8").read()
    assert not re.search(r"\{\{\w+\}\}", src)
    z = zipfile.ZipFile(io.BytesIO(base64.b64decode(re.search(r'_KERN_ZIP = "([^"]+)"', src).group(1))))
    assert set(z.namelist()) == {f"kern/{m}.py" for m in R.needed_modules()}
    assert {"kern/train.py", "kern/optim.py", "kern/tpu_plan.py", "kern/tokenizer.py"} <= set(z.namelist())
    assert len(src) < 300_000, len(src)  # ohne die großen Datenerzeuger
    assert "Ich habe gestern das Buch gelesen" in src and R.BASE_PATTERN in src
    assert "Anführungszeichen" in _raises(ValueError, R.build, path, base_pattern='x"')

    calls = []
    orig = (R.push, R.kapi.push, R.kapi._req, R.kapi.wait_done, R.kapi.log_text)
    rest_orig = R.remaining_tpu_h
    R.remaining_tpu_h = lambda: None

    def forbidden(*a, **k):
        raise AssertionError("Netzwerkzugriff ohne --push")

    try:
        R.push = R.kapi.push = R.kapi._req = R.kapi.wait_done = R.kapi.log_text = forbidden
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            assert R.main(["--out", path]) == 0
        assert "nichts hochgeladen" in buf.getvalue()
        with contextlib.redirect_stderr(io.StringIO()):
            _raises(SystemExit, R.main, ["--push", "--out", path])  # Quellen fehlen
        # mit --push: Sitzung 2 bekommt Sitzung 1 als Quelle; "fertig" beendet die Kette
        R.push = lambda slug, script, sources: calls.append((slug, sources))
        R.kapi.wait_done = lambda slug, **k: "complete"
        R.kapi.log_text = lambda slug: ("... SFT-STATUS: offen" if slug.endswith("-1") else "SFT-STATUS: fertig (..)")
        with contextlib.redirect_stdout(io.StringIO()):
            assert R.main(["--push", "--base-kernel", "heil", "--data-kernel", "daten", "--extra-kernel", "init",
                           "--sessions", "3", "--out", path]) == 0
        assert calls == [("aqua-sft-tpu-1", ["heil", "daten", "init"]),
                         ("aqua-sft-tpu-2", ["heil", "daten", "init", "aqua-sft-tpu-1"])], calls
    finally:
        R.push, R.kapi.push, R.kapi._req, R.kapi.wait_done, R.kapi.log_text = orig
        R.remaining_tpu_h = rest_orig
    # Restkontingent begrenzt das Zeitbudget (nur beim Hochladen)
    built, seen = [], R.build
    R.build = lambda out, tj, **k: built.append(k["time_budget_s"]) or seen(out, tj, **k)
    R.push, R.remaining_tpu_h = lambda slug, script, sources: None, lambda: 5.0
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            assert R.main(["--push", "--base-kernel", "heil", "--data-kernel", "daten", "--out", path]) == 0
        assert abs(built[-1] - 4.7 * 3600) < 1, built
        R.remaining_tpu_h = lambda: 0.5
        _raises(SystemExit, R.main, ["--push", "--base-kernel", "heil", "--data-kernel", "daten", "--out", path])
    finally:
        R.build, R.push, R.remaining_tpu_h = seen, orig[0], rest_orig
    _check_push_per_session(path)
    q = {"tpuQuota": {"totalTimeAllowed": "72000s", "timeUsed": "31200s", "timeReserved": "0s"}}
    R.kapi._req = lambda *a, **k: q
    try:
        assert abs(R.remaining_tpu_h() - (72000 - 31200) / 3600) < 1e-9
    finally:
        R.kapi._req = orig[2]    # push() reicht an kapi.push mit TPU weiter
    seen = {}
    try:
        R.kapi.push = lambda slug, script, **k: seen.update(k, slug=slug, script=script)
        R.push("x-1", path, ["a", "b"])
    finally:
        R.kapi.push = orig[1]
    assert seen == {"slug": "x-1", "script": path, "acc": "tpu", "kernel_sources": ["a", "b"]}


def _value(script: str, name: str) -> float:
    """Eingebauter Wert aus watchdog_times(t_start, float("..."), ...) bzw. idle_s = float("...")."""
    args = re.search(r'watchdog_times\(t_start, float\("([\d.]+)"\), float\("([\d.]+)"\),\s*float\("([\d.]+)"\)\)',
                     script)
    if name == "idle":
        return float(re.search(r'idle_s = float\("([\d.]+)"\)', script).group(1))
    return float(args.group({"budget": 1, "margin": 2, "hard": 3}[name]))


def _check_push_per_session(path: str):
    """Mit --push vor jeder Sitzung: Kontingent neu abfragen, Skript neu bauen (Vorsitzung verlangt)."""
    orig = (R.push, R.kapi.wait_done, R.kapi.log_text, R.remaining_tpu_h)
    pushed, quota = [], []

    def run(hours, *args, rc=0):
        pushed.clear()
        quota[:] = hours
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            assert R.main(["--push", "--base-kernel", "heil", "--data-kernel", "daten", "--out", path, *args]) == rc
        assert quota == [], quota  # je Sitzung genau eine Abfrage
        return buf.getvalue()

    try:
        R.push = lambda slug, script, sources: pushed.append((slug, open(script, encoding="utf-8").read()))
        R.kapi.wait_done = lambda slug, **k: "complete"
        R.kapi.log_text = lambda slug: "SFT-STATUS: offen (Schritt 5/9)"
        R.remaining_tpu_h = lambda: quota.pop(0)
        out = run([20.0, 5.0], "--sessions", "2", "--idle-limit-min", "90")
        (k1, s1), (k2, s2) = pushed
        assert (k1, k2) == ("aqua-sft-tpu-1", "aqua-sft-tpu-2")
        assert 'require = r"".strip()' in s1 and 'require = r"aqua-sft-tpu-1".strip()' in s2
        assert _value(s1, "budget") == 8.5 * 3600 and abs(_value(s2, "budget") - 4.7 * 3600) < 1
        assert _value(s1, "hard") == R.HARD_LIMIT_S and abs(_value(s2, "hard") - (5 * 3600 - 600)) < 1
        assert _value(s1, "margin") == R.WATCHDOG_MARGIN_S and _value(s2, "idle") == 5400
        assert "Zeitbudget 4.7 h für aqua-sft-tpu-2" in out and "--epochs senken" not in out, out
        assert "--epochs senken" in run([5.0])  # erste Sitzung beim geheilten Modell
        out = run([5.0], "--start", "2")  # Fortsetzen: Token-Ziel steht fest
        assert "Zeitbudget 4.7 h" in out and "--epochs senken" not in out, out
        out = run([20.0, 1.0], "--sessions", "3", rc=1)  # Kontingent nach Sitzung 1 aufgebraucht
        assert [k for k, _ in pushed] == ["aqua-sft-tpu-1"] and "aqua-sft-tpu-2 wird nicht gestartet" in out, out
    finally:
        R.push, R.kapi.wait_done, R.kapi.log_text, R.remaining_tpu_h = orig


# ---------------------------------------------------------------------------- Ende zu Ende
def _sft_dir(dst: str) -> int:
    """Chat-Daten für den Lauf: die e2e-Testdaten (Tokenizer mit 4096 Token), die 16 Sondertoken auf die IDs
    des 49152er-Tokenizers umgesetzt; fehlen sie, synthetische Zeilen. Gibt die Zeilenlänge zurück."""
    os.makedirs(dst, exist_ok=True)
    tok = Tokenizer.load(ASSET_TOK)
    if E2E_DATA and os.path.exists(os.path.join(E2E_DATA, "rows.json")):
        meta = json.load(open(os.path.join(E2E_DATA, "rows.json")))
        rows = np.fromfile(os.path.join(E2E_DATA, "rows.bin"), np.int32)
        shutil.copy(os.path.join(E2E_DATA, "mask.bin"), os.path.join(dst, "mask.bin"))
        if rows.max() < 4096:
            rows = np.where(rows >= 4080, rows - 4080 + tok.eot_id, rows).astype(np.int32)
    else:
        rng = np.random.default_rng(0)
        n, row_len = 64, 513
        rows = np.full((n, row_len), tok.pad_id, np.int32)
        mask = np.zeros((n, row_len), np.uint8)
        for r in range(n):
            ids, m = [], []
            while len(ids) < 400:
                q, a = tok.encode("Wie heißt die Hauptstadt?"), tok.encode("Berlin.")
                ids += [tok.im_start_id] + q + [tok.im_end_id, tok.im_start_id] + a + [tok.im_end_id]
                m += [0] * (len(q) + 3) + [1] * (len(a) + 1)
                ids += list(rng.integers(300, 3000, size=3))
                m += [0] * 3
            rows[r, :len(ids)] = ids
            mask[r, :len(m)] = m
        mask.tofile(os.path.join(dst, "mask.bin"))
        meta = {"rows": n, "row_len": row_len, "val_rows": 8}
    rows.tofile(os.path.join(dst, "rows.bin"))
    save_json(meta, os.path.join(dst, "rows.json"))
    shutil.copy(ASSET_TOK, os.path.join(dst, "tokenizer.json"))
    assert rows.max() < tok.vocab_size
    return int(meta["row_len"])


def _heal_dir(dst: str) -> dict:
    """Heil-Ausgabe: out/model (fp32), Lizenz daneben, out/checkpoint eines Vortrainings (darf nie
    fortgesetzt werden, sein Lader-Zustand passt nicht zum SFT)."""
    import jax
    from kern import model_jax as mj
    from kern import train as T
    md = os.path.join(dst, "out", "model")
    os.makedirs(md)
    flat = {k: np.array(v) for k, v in T._flat(mj.init_params(CFG, jax.random.PRNGKey(1))).items()}
    np.savez(os.path.join(md, "params.npz"), **flat)
    save_json(CFG.to_dict(), os.path.join(md, "config.json"))
    shutil.copy(ASSET_TOK, os.path.join(md, "tokenizer.json"))
    with open(os.path.join(md, "DONOR_LICENSE"), "w") as f:
        f.write("Test-Lizenztext\n")
    meta = {"model": CFG.to_dict(), "train": {"loss_mask": False}, "step": 999, "tokens_seen": 1,
            "loader": {"step": 999, "seed": 0, "weights": {"de": 1.0}, "domains": {}}}
    save_json(meta, os.path.join(dst, "out", "run_config.json"))
    os.makedirs(os.path.join(dst, "out", "checkpoint"))
    save_json(meta, os.path.join(dst, "out", "checkpoint", "meta.json"))
    np.savez(os.path.join(dst, "out", "checkpoint", "params.npz"), **flat)
    return flat


def _private_copy(script: str, cwd: str, trainer: str = "") -> str:
    """Kopie des gebauten Skripts, die ihr Paket nach cwd/_kern_src entpackt (nicht nach /kaggle/working, falls es
    den Ordner auf diesem Rechner gibt). trainer: ersetzt kern/train.py; das echte bleibt als kern.train_real."""
    with open(script, encoding="utf-8") as f:
        src, n = re.subn(r"(?m)^_SRC = .*$", '_SRC = os.path.abspath("_kern_src")', f.read(), count=1)
    assert n == 1
    if trainer:
        marker = "# ---------------------------------------------------------------- Job\n"
        assert src.count(marker) == 1
        fake = os.path.join(cwd, "fake_train.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(trainer)
        src = src.replace(marker, marker + "import shutil as _sh\n"
                          "_sh.copyfile(os.path.join(_SRC, 'kern', 'train.py'), os.path.join(_SRC, 'kern', "
                          "'train_real.py'))\n"
                          f"_sh.copyfile({fake!r}, os.path.join(_SRC, 'kern', 'train.py'))\n")
    path = os.path.join(cwd, "job.py")
    with open(path, "w", encoding="utf-8") as f:
        f.write(src)
    return path


def _run_job(name: str, script: str, inp: str, rc: int = 0, trainer: str = ""):
    """Gebautes Skript wie auf Kaggle ausführen (eigenes Arbeitsverzeichnis)."""
    cwd = os.path.join(_TMP, "e2e", name)
    work, tmp = os.path.join(cwd, "working"), os.path.join(cwd, "tmp")
    os.makedirs(cwd)
    script = _private_copy(script, cwd, trainer)
    env = dict(os.environ, KERN_INPUT=inp, KERN_WORK=work, KERN_TMP=tmp, KERN_ALLOW_CPU="1",
               JAX_PLATFORMS="cpu")
    env.pop("KERN_JOB_NOMAIN", None)
    env.pop("PYTHONPATH", None)  # das Skript bringt sein Paket selbst mit
    t0 = time.time()
    p = subprocess.run([sys.executable, script], cwd=cwd, env=env, capture_output=True, text=True, timeout=1500)
    log = p.stdout + p.stderr
    print(f"   {name}: {time.time() - t0:.0f}s, Rückgabe {p.returncode}", flush=True)
    assert p.returncode == rc, (p.returncode, log[-6000:])
    path = os.path.join(work, "sft_status.json")
    status = json.load(open(path)) if os.path.exists(path) else None
    return log, work, status


def _metrics(out: str):
    with open(os.path.join(out, "metrics.jsonl")) as f:
        return [json.loads(x) for x in f]


def test_e2e_two_sessions():
    e2e = os.path.join(_TMP, "e2e")
    in1, in2, in3 = (os.path.join(e2e, x) for x in ("in1", "in2", "in3"))
    row_len = _sft_dir(os.path.join(in1, "daten", "sft"))
    flat0 = _heal_dir(os.path.join(in1, "heil"))
    seq, gbs = row_len - 1, 8
    tj = R.merged_train({"global_batch_seqs": gbs, "micro_batch_seqs": 8, "lr": 1e-3, "warmup_steps": 1,
                         "log_every": 1, "eval_every": 1000, "ckpt_every_s": 0,
                         "extra": {"embed_lr_adamw": 1e-2, "norm_lr_adamw": 1e-3, "rewarm_steps": 1}})
    kw = dict(train_json=tj, epochs=2.0, max_tokens=4 * gbs * seq, ckpt_dtype="bfloat16", params_only="1",
              prompts=["Wer bist du?", "Was ist die Hauptstadt von Australien?"])
    s1 = R.build(os.path.join(e2e, "s1.py"), time_budget_s=1, **kw)  # nach dem ersten Schritt Schluss
    s2 = R.build(os.path.join(e2e, "s2.py"), time_budget_s=3000, **kw)

    # ---- Sitzung 1: Start vom geheilten Modell, Abbruch am Zeitbudget, bf16-Checkpoint nur mit Gewichten
    log1, w1, st1 = _run_job("sitzung1", s1, in1)
    out1 = os.path.join(w1, "out")
    assert "Checkpoints: Gewichte bfloat16" in log1, log1[-4000:]
    assert "4 Schritte" in log1 and "Basismodell: " + os.path.join(in1, "heil", "out", "model") in log1
    assert "ohne Optimiererzustand" in log1 and "Probe 1: Wer bist du?" in log1
    assert "Zeitbudget erreicht" in log1 and "SFT-STATUS: offen (Schritt 1/4)" in log1, log1[-4000:]
    assert st1 == {"fertig": False, "schritt": 1, "schritte": 4, "rc": 0}, st1
    ck = os.path.join(out1, "checkpoint")
    # auch nach dem Zeitbudget-Stopp liegt ein Modell vor: die bf16-Gewichte sind vom Checkpoint dorthin
    # gewandert (nicht doppelt), der Checkpoint verweist darauf
    with np.load(os.path.join(out1, "model", "params.npz")) as z:
        assert all(z[k].dtype.itemsize == 2 for k in z.files), {z[k].dtype for k in z.files}
    assert not os.path.exists(os.path.join(ck, "opt.npz")) and not os.path.exists(os.path.join(ck, "params.npz"))
    assert os.path.exists(os.path.join(out1, "model", "DONOR_LICENSE"))
    assert os.path.exists(os.path.join(w1, "job.log")) and os.path.exists(os.path.join(out1, "tokenizer.json"))
    m1 = json.load(open(os.path.join(ck, "meta.json")))
    assert m1["params_file"] == os.path.join("..", "model", "params.npz")
    assert m1["train"]["loss_mask"] and m1["loader"]["cursor"] == gbs and m1["total_steps"] == 4, m1["loader"]

    # ---- Sitzung 2: wie Kaggle mit Sitzung 1 als weiterer Quelle
    shutil.copytree(in1, in2)
    shutil.copytree(out1, os.path.join(in2, "aqua-sft-tpu-1", "out"))
    log2, w2, st2 = _run_job("sitzung2", s2, in2)
    out2 = os.path.join(w2, "out")
    assert "Fortsetzen ab Schritt 1" in log2 and "Optimierer neu initialisiert" in log2, log2[-4000:]
    assert "SFT-STATUS: fertig (Schritt 4/4)" in log2, log2[-4000:]
    assert st2["fertig"] and st2["schritt"] == 4
    mdir = os.path.join(out2, "model")
    with np.load(os.path.join(mdir, "params.npz")) as z:
        pz = {k: z[k] for k in z.files}
    assert all(v.dtype.itemsize == 2 for v in pz.values()), {v.dtype for v in pz.values()}
    pz = {k: _to_float32(v) for k, v in pz.items()}
    for k in ("embed", "lm_head", "layers/wq", "layers/w_down"):
        assert not np.array_equal(pz[k], flat0[k].astype(ml_dtypes.bfloat16).astype(np.float32)), k
    for f in ("config.json", "tokenizer.json", "DONOR_LICENSE"):
        assert os.path.exists(os.path.join(mdir, f)), f
    meta2 = json.load(open(os.path.join(out2, "checkpoint", "meta.json")))
    assert meta2["params_file"] == os.path.join("..", "model", "params.npz") and meta2["step"] == 4
    assert meta2["loader"]["cursor"] == 4 * gbs  # Daten-Cursor lückenlos weitergezählt
    rows = _metrics(out2)
    losses = [r for r in rows if "loss" in r]
    assert [r["step"] for r in losses] == [1, 2, 3, 4], losses  # Sitzung 1 übernommen, dann 2..4
    assert losses[-1]["loss"] < losses[0]["loss"] - 0.1, [r["loss"] for r in losses]
    assert abs(losses[1]["lrs"]["block"] - 1e-3) < 1e-9 and abs(losses[1]["lrs"]["embed"] - 1e-2) < 1e-9, losses[1]
    ev = [r for r in rows if "val" in r]
    assert ev and np.isfinite(ev[-1]["val"]["sft"]) and len(ev[-1]["samples"]) == 2
    assert "Proben nach Schritt 4" in log2
    # das fertige Modell lädt mit dem PyTorch-Lader (Chat-App, Benchmarks)
    from kern.model_torch import load_model
    model, cfg = load_model(mdir, device="cpu")
    assert cfg.d_model == CFG.d_model

    # ---- Sitzung 3: schon fertig -> kein Training
    shutil.copytree(in1, in3)
    shutil.copytree(out1, os.path.join(in3, "aqua-sft-tpu-1", "out"))
    shutil.copytree(out2, os.path.join(in3, "aqua-sft-tpu-2", "out"))
    log3, w3, st3 = _run_job("sitzung3", s2, in3)
    assert "SFT bereits abgeschlossen" in log3 and "Kompiliere" not in log3, log3[-3000:]
    assert st3["fertig"] and not os.path.exists(os.path.join(w3, "out", "model"))

    # ---- Sitzung 4: alle Schritte gemacht, aber das Modell fehlt (Sitzung 2 vor dem Verschieben beendet)
    in4 = os.path.join(e2e, "in4")
    shutil.copytree(in3, in4)
    prev = os.path.join(in4, "aqua-sft-tpu-2", "out")
    shutil.move(os.path.join(prev, "model", "params.npz"), os.path.join(prev, "checkpoint", "params.npz"))
    shutil.rmtree(os.path.join(prev, "model"))
    log4, w4, st4 = _run_job("sitzung4", s2, in4)
    assert "fehlt - der Trainer schreibt das Modell jetzt" in log4, log4[-3000:]
    assert st4["fertig"] and st4["schritt"] == 4 and "Kompiliere" not in log4, log4[-3000:]
    with np.load(os.path.join(w4, "out", "model", "params.npz")) as z:
        assert all(z[k].dtype.itemsize == 2 and np.array_equal(_to_float32(z[k]), pz[k]) for k in pz), \
            "Gewichte verändert"


# Ersatz-Trainer für den Wächter: hängt sofort (vor jedem Speichern)
HANG_AT_START = """import time
print("TEST: der Trainer haengt", flush=True)
time.sleep(3600)
"""
# Echter Trainer, der beim zweiten Speichern hängt: der Stand liegt fertig in /kaggle/tmp, noch nicht in der Ausgabe
HANG_IN_SAVE = """import time
import kern.train_real as T

calls = []
same_fs = T._same_fs


def hang_in_second_save(a, b):
    calls.append(a)
    if len(calls) == 2:
        print("TEST: Speichern haengt", flush=True)
        time.sleep(3600)
    return same_fs(a, b)


T._same_fs = hang_in_second_save
T.main()
"""
# ... und einer, der dort abstürzt (z. B. TPU-Fehler nach Stunden)
CRASH_IN_SAVE = HANG_IN_SAVE.replace('print("TEST: Speichern haengt", flush=True)\n        time.sleep(3600)',
                                     'raise RuntimeError("TEST: simulierter TPU-Fehler")')


def test_e2e_watchdog():
    e2e = os.path.join(_TMP, "e2e")
    in1, in2 = os.path.join(e2e, "wd_in1"), os.path.join(e2e, "wd_in2")
    row_len = _sft_dir(os.path.join(in1, "daten", "sft"))
    _heal_dir(os.path.join(in1, "heil"))
    gbs = 8
    tj = R.merged_train({"global_batch_seqs": gbs, "micro_batch_seqs": 8, "lr": 1e-3, "warmup_steps": 1,
                         "log_every": 1, "eval_every": 1000, "ckpt_every_s": 0,
                         "extra": {"embed_lr_adamw": 1e-2, "norm_lr_adamw": 1e-3, "rewarm_steps": 1}})
    kw = dict(train_json=tj, epochs=2.0, max_tokens=4 * gbs * (row_len - 1), ckpt_dtype="bfloat16",
              params_only="1", prompts=["Wer bist du?"], time_budget_s=3000)

    # ---- Sitzung 2 ohne Checkpoint der Vorsitzung: Abbruch statt Neubeginn beim geheilten Modell
    s2 = R.build(os.path.join(e2e, "wd_s2.py"), require_resume="aqua-sft-tpu-1", **kw)
    log, work, status = _run_job("wd_ohne_vorsitzung", s2, in1, rc=5)
    assert "gefunden wurde keiner" in log and "Start mit" not in log and status is None, log[-3000:]
    assert not os.path.exists(os.path.join(work, "out"))

    # ---- Hänger vor dem ersten Speichern: nichts zum Fortsetzen -> Code 7
    s0 = R.build(os.path.join(e2e, "wd_s0.py"), idle_limit_s=10, **kw)
    log, work, status = _run_job("wd_haengt_am_start", s0, in1, rc=7, trainer=HANG_AT_START)
    assert "TEST: der Trainer haengt" in log and "WÄCHTER: seit" in log, log[-3000:]
    assert "kein fortsetzbarer Checkpoint" in log and "SFT-STATUS: Fehler (Rückgabecode 7)" in log, log[-3000:]
    assert status["rc"] == 7 and status["fertig"] is False and "keine Ausgabe" in status["waechter"], status

    # ---- Hänger beim zweiten Speichern (echter Trainer): der Stand aus /kaggle/tmp wird mitgenommen -> Code 0
    s1 = R.build(os.path.join(e2e, "wd_s1.py"), idle_limit_s=60, **kw)  # Kompilieren ist still
    log, work, status = _run_job("wd_haengt_beim_speichern", s1, in1, trainer=HANG_IN_SAVE)
    out1 = os.path.join(work, "out")
    assert "TEST: Speichern haengt" in log and "Checkpoint bei Schritt 2" in log, log[-4000:]
    assert "SFT-STATUS: offen (Schritt 2/4)" in log, log[-4000:]
    assert status["schritt"] == 2 and status["rc"] == 0 and status["waechter"], status

    # ---- Absturz beim zweiten Speichern: der erste Stand bleibt nutzbar, Code 0, Status "Fehler"
    assert "time.sleep(3600)" not in CRASH_IN_SAVE
    s3 = R.build(os.path.join(e2e, "wd_s3.py"), idle_limit_s=600, **kw)
    log3, work3, status3 = _run_job("wd_absturz_beim_speichern", s3, in1, trainer=CRASH_IN_SAVE)
    assert "simulierter TPU-Fehler" in log3 and "ist gesichert" in log3, log3[-4000:]
    assert "SFT-STATUS: Fehler (Rückgabecode 1)" in log3 and "fortsetzbar" in log3, log3[-4000:]
    assert status3["rc"] == 1 and status3["fertig"] is False and status3["schritt"] >= 1, status3
    assert os.path.exists(os.path.join(work3, "out", "model", "params.npz"))
    ck = os.path.join(out1, "checkpoint")
    # wie am Sitzungsende: Gewichte in out/model, der Checkpoint verweist darauf
    meta = json.load(open(os.path.join(ck, "meta.json")))
    assert meta["step"] == 2 and os.listdir(ck) == ["meta.json"], (meta, os.listdir(ck))
    assert meta["params_file"] == os.path.join("..", "model", "params.npz")
    assert not [d for d in os.listdir(out1) if d.startswith("checkpoint.")], os.listdir(out1)
    with np.load(os.path.join(out1, "model", "params.npz")) as z:
        assert all(z[k].dtype.itemsize == 2 for k in z.files)
    for f in ("config.json", "tokenizer.json", "DONOR_LICENSE"):
        assert os.path.exists(os.path.join(out1, "model", f)), f

    # ---- die nächste Sitzung setzt am geretteten Stand fort und wird fertig
    shutil.copytree(in1, in2)
    shutil.copytree(out1, os.path.join(in2, "aqua-sft-tpu-1", "out"))
    log, work, status = _run_job("wd_fortsetzen", s2, in2)
    assert "Fortsetzen ab Schritt 2" in log and "WARNUNG: der Checkpoint" not in log, log[-4000:]
    assert "SFT-STATUS: fertig (Schritt 4/4)" in log and status["fertig"] and "waechter" not in status, log[-4000:]


if __name__ == "__main__":
    try:
        for name, fn in list(globals().items()):
            if name.startswith("test_") and not (name.startswith("test_e2e") and os.environ.get("KERN_SFT_UNIT_ONLY")):
                t0 = time.time()
                fn()
                print(f"ok {name} ({time.time() - t0:.0f}s)", flush=True)
    finally:
        if not os.environ.get("KERN_SFT_KEEP"):
            shutil.rmtree(_TMP, ignore_errors=True)
        else:
            print("Testordner:", _TMP)
