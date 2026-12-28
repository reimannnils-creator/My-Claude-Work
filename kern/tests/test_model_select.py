"""Tests für kern/model_select.py (Modellwahl unter den Kernel-Eingaben) und die Jobs, die sie nutzen.

Ausführen:  python tests/test_model_select.py   (oder mit pytest)

Die Eingaben werden wie bei Kaggle nachgebaut: <Kernel>/out/{checkpoint/meta.json, run_config.json, model/…}.
"""
import atexit
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import numpy as np  # noqa: E402

from kern.config import ModelConfig, save_json  # noqa: E402
from kern.model_select import candidates, find_model, run_kind  # noqa: E402

ASSET_TOK = os.path.join(ROOT, "kern", "assets", "tokenizer.json")
_TMP = tempfile.mkdtemp(prefix="kern_select_")
atexit.register(shutil.rmtree, _TMP, True)

# winzig, aber mit dem echten Vokabular (damit der eingebaute Tokenizer passt)
CFG = ModelConfig(vocab_size=49152, d_model=16, n_layers=1, n_heads=2, n_kv_heads=1, head_dim=8, ffn_dim=32,
                  max_seq_len=128)
OTHER = ModelConfig.from_dict({**CFG.to_dict(), "n_layers": 2})


def _add(root, name, kind=None, step=0, cfg=CFG, checkpoint=True, weights=False, config=True):
    """Ausgabe eines Kernels ``name``: out/model und - je nach ``kind`` - die Angaben des Trainers."""
    out = os.path.join(root, name, "out")
    mdir = os.path.join(out, "model")
    os.makedirs(mdir, exist_ok=True)
    if weights:
        from kern.model_torch import KernModel, torch_to_jax_params
        m = KernModel(cfg)
        m.init_weights(len(name))
        np.savez(os.path.join(mdir, "params.npz"), **torch_to_jax_params(m.state_dict(), cfg))
        shutil.copy(ASSET_TOK, os.path.join(mdir, "tokenizer.json"))
    else:  # für die Auswahl genügt eine (leere) ZIP-Datei
        zipfile.ZipFile(os.path.join(mdir, "params.npz"), "w").close()
    if config:
        save_json(cfg.to_dict(), os.path.join(mdir, "config.json"))
    if kind:
        meta = {"model": cfg.to_dict(), "train": {"loss_mask": kind == "sft"}, "total_steps": 1000}
        save_json(meta, os.path.join(out, "run_config.json"))  # zu Sitzungsbeginn, ohne Schritt
        if checkpoint:
            os.makedirs(os.path.join(out, "checkpoint"), exist_ok=True)
            save_json(dict(meta, step=step), os.path.join(out, "checkpoint", "meta.json"))
    return mdir


def _root(name):
    d = os.path.join(_TMP, name)
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    return d


def _pick(root):
    logs = []
    return find_model(root, log=lambda *a: logs.append(" ".join(str(x) for x in a))), "\n".join(logs)


def _fails(root, needle):
    try:
        _pick(root)
    except SystemExit as e:
        assert needle in str(e), str(e)
        return str(e)
    raise AssertionError("Fehler erwartet")


def test_run_kind():
    root = _root("kind")
    a = os.path.dirname(_add(root, "a", "sft", 7))
    b = os.path.dirname(_add(root, "b", "vortraining", 3))
    c = os.path.dirname(_add(root, "c", "sft", 5, checkpoint=False))
    d = os.path.dirname(_add(root, "d"))
    assert [run_kind(x) for x in (a, b, c, d)] == [("sft", 7), ("vortraining", 3), ("sft", 0), (None, 0)]


def test_sft_before_pretrain_then_highest_step():
    root = _root("sft")
    _add(root, "a-spender-init")  # alphabetisch zuerst (früher vom Export genommen)
    _add(root, "x-heilen", "vortraining", 5000)
    best = _add(root, "m-sft-2", "sft", 900)
    _add(root, "n-sft-1", "sft", 400)
    _add(root, "z-spender-init")  # alphabetisch zuletzt (früher von den Benchmarks genommen)
    got, log = _pick(root)
    assert got == best, log
    assert "Schritt 900" in log and "nicht genutzt" in log and "WARNUNG" not in log
    # ohne SFT: der weiteste Vortrainings-/Heil-Stand, nie das Spender-Init
    shutil.rmtree(os.path.join(root, "m-sft-2"))
    shutil.rmtree(os.path.join(root, "n-sft-1"))
    _add(root, "b-heilen-1", "vortraining", 200)
    assert _pick(root)[0] == os.path.join(root, "x-heilen", "out", "model")


def test_kaggle_layout_and_session_without_checkpoint():
    """Verschachtelte Eingaben (notebooks/<Nutzer>/<Kernel>); ein Stand ohne checkpoint/ zählt als Schritt 0."""
    root = _root("layout")
    _add(root, os.path.join("notebooks", "u", "aqua-sft-2"), "sft", checkpoint=False)
    best = _add(root, os.path.join("notebooks", "u", "aqua-sft-1"), "sft", 10)
    assert _pick(root)[0] == best


def test_architectures_must_match():
    root = _root("arch")
    _add(root, "heilen", "vortraining", 500)
    _add(root, "sft", "sft", 100, cfg=OTHER)
    msg = _fails(root, "Verschiedene Modell-Architekturen")
    assert "heilen" in msg and "sft" in msg and "1 Schichten" in msg and "2 Schichten" in msg
    # ein abweichendes Spender-Init stört nicht, solange trainierte Modelle da sind
    root = _root("arch2")
    _add(root, "a-spender", cfg=OTHER)
    best = _add(root, "heilen", "vortraining", 5)
    got, log = _pick(root)
    assert got == best and "a-spender" in log
    # nur Spender-Inits mit verschiedener Form: ebenfalls Fehler
    root = _root("arch3")
    _add(root, "a", cfg=OTHER)
    _add(root, "b")
    _fails(root, "Verschiedene Modell-Architekturen")


def test_donor_only_incomplete_and_empty():
    root = _root("nur_spender")
    md = _add(root, "spender")
    got, log = _pick(root)
    assert got == md and "WARNUNG" in log
    root = _root("unvollstaendig")
    _add(root, "kaputt", "sft", 99, config=False)
    best = _add(root, "ok", "vortraining", 1)
    got, log = _pick(root)
    assert got == best and "Übergehe unvollständiges Modell" in log
    assert [c.path for c in candidates(root, log=lambda *a: None)] == [best]
    _fails(_root("leer"), "Kein Modell")


def test_truncated_params_are_skipped():
    """Beim Schreiben abgebrochene params.npz (Teilstand) zählt nicht - auch wenn ihr Schritt höher ist."""
    root = _root("abgeschnitten")
    best = _add(root, "a-sft-1", "sft", 100, weights=True)
    bad = os.path.join(_add(root, "b-sft-2", "sft", 200, weights=True), "params.npz")
    with open(bad, "rb") as f:
        data = f.read()
    with open(bad, "wb") as f:
        f.write(data[:len(data) // 2])
    got, log = _pick(root)
    assert got == best and "abgeschnitten" in log and "b-sft-2" in log, log
    with open(bad, "wb"):  # leere Datei
        pass
    assert _pick(root)[0] == best
    shutil.rmtree(os.path.join(root, "a-sft-1"))
    _fails(root, "Kein Modell")


# ============================================================================ Jobs
def _build(job, sets, envs=(), name=None):
    built = os.path.join(_TMP, (name or job) + ".py")
    r = subprocess.run([sys.executable, os.path.join(ROOT, "kaggle", "build_kernel.py"),
                        os.path.join(ROOT, "kaggle", "jobs", job + ".py"), "-o", built]
                       + [a for s in sets for a in ("--set", s)] + [a for e in envs for a in ("--env", e)],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return built


def _run_built(built, root, **extra):
    work = tempfile.mkdtemp(dir=_TMP)
    env = {k: v for k, v in os.environ.items() if k != "PYTHONPATH"}
    env.update(AQUA_INPUT=root, AQUA_WORK=work, AQUA_TMP=os.path.join(work, "tmp"), HF_HUB_OFFLINE="1", **extra)
    r = subprocess.run([sys.executable, built], cwd=work, env=env, capture_output=True, text=True, timeout=600)
    return r, work


def test_eval_gpu_job_picks_sft_model():
    """Gebauter Benchmark-Job (auf der CPU): wählt das SFT-Modell und bewertet es mit kern.evals."""
    root = _root("job_eval")
    _add(root, "a-spender", weights=True)
    _add(root, "x-heilen", "vortraining", 50, weights=True)
    best = _add(root, "m-sft", "sft", 3, weights=True)
    text = os.path.join(_TMP, "probe.txt")
    with open(text, "w", encoding="utf-8") as f:
        f.write("Aqua ist ein kleines Sprachmodell und antwortet auf Deutsch.\n")
    runs = json.dumps([["t", ["--device", "cpu", "--tasks", "none", "--texts", text]]])
    r, work = _run_built(_build("eval_gpu_job", ["RUNS=" + runs]), root)
    assert r.returncode == 0, r.stderr[-3000:]
    assert f"Modell: {best} [SFT, Schritt 3;" in r.stdout, r.stdout[-3000:]
    with open(os.path.join(work, "evals_t.json"), encoding="utf-8") as f:
        res = json.load(f)
    assert res["vollstaendig"] and "bpb:probe.txt" in res["ergebnisse"], res


def test_export_job_refuses_mixed_architectures():
    """Gebauter Export-Job: verschiedene Architekturen -> klare Meldung (auch in job.log), vor jedem Bau."""
    root = _root("job_export")
    _add(root, "heilen", "vortraining", 5)
    _add(root, "sft", "sft", 5, cfg=OTHER)
    built = _build("export_job", ["FORMATS=auto", "QUANTS=q8_0", "EVAL_TASKS=", "EVAL_LIMIT=0", "GEN_TASKS=",
                                  "GEN_LIMIT=0"])
    r, work = _run_built(built, root)
    assert r.returncode != 0 and "Verschiedene Modell-Architekturen" in r.stderr, r.stderr[-3000:]
    with open(os.path.join(work, "job.log"), encoding="utf-8") as f:
        log = f.read()
    assert "Verschiedene Modell-Architekturen" in log and "llama" not in log, log


def test_export_job_refuses_base_model_and_missing_license():
    """Großes Modell (hier erzwungen): ohne SFT-Stand oder ohne DONOR_LICENSE bricht der Export vor jedem Bau ab."""
    built = _build("export_job", ["FORMATS=auto", "QUANTS=q8_0", "EVAL_TASKS=", "EVAL_LIMIT=0", "GEN_TASKS=",
                                  "GEN_LIMIT=0"])
    root = _root("job_base")
    _add(root, "heilen", "vortraining", 50)
    os.environ["AQUA_LARGE"] = "1"
    try:
        r, work = _run_built(built, root)
        assert r.returncode != 0 and "Kein SFT-Modell" in r.stderr and "Schritt 50" in r.stderr, r.stderr[-3000:]
        _add(root, "m-sft", "sft", 1000)  # fertig: Schritt 1000 von 1000
        r, work = _run_built(built, root)
        assert r.returncode != 0 and "DONOR_LICENSE fehlt" in r.stderr, r.stderr[-3000:]
    finally:
        del os.environ["AQUA_LARGE"]
    with open(os.path.join(work, "job.log"), encoding="utf-8") as f:
        log = f.read()
    assert "DONOR_LICENSE fehlt" in log and "llama" not in log, log


def _sft_status(root, name, step, total):
    """sft_status.json neben out/, geschrieben von write_status des TPU-Jobs selbst (gleiches Format)."""
    os.environ["KERN_JOB_NOMAIN"] = "1"
    try:
        spec = importlib.util.spec_from_file_location("sft_tpu_job_status",
                                                      os.path.join(ROOT, "kaggle", "jobs", "sft_tpu_job.py"))
        job = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(job)
    finally:
        del os.environ["KERN_JOB_NOMAIN"]
    job.WORK = os.path.join(root, name)
    job.write_status(step >= total, step, total, 0)


EXPORT_SETS = ["FORMATS=gguf", "QUANTS=q8_0", "EVAL_TASKS=", "EVAL_LIMIT=0", "GEN_TASKS=", "GEN_LIMIT=0"]


def test_export_job_refuses_unfinished_sft():
    """Am Zeitbudget beendetes Chat-Training: Ein großes Modell (hier erzwungen) bricht vor jedem Bau ab
    (außer AQUA_ALLOW_PARTIAL=1), ein fertiges läuft wie bisher bis zur Lizenzprüfung."""
    built = _build("export_job", EXPORT_SETS)
    root = _root("job_offen")
    _add(root, "aqua-sft-tpu-1", "sft", 3)  # Schritt 3 von 1000
    _sft_status(root, "aqua-sft-tpu-1", 3, 1000)
    r, work = _run_built(built, root, AQUA_LARGE="1")
    assert r.returncode != 0 and "Chat-Training unvollständig (Schritt 3 von 1000)" in r.stderr, r.stderr[-3000:]
    assert "run_sft_tpu.py --push --start 2 " in r.stderr and "AQUA_ALLOW_PARTIAL=1" in r.stderr, r.stderr[-3000:]
    with open(os.path.join(work, "job.log"), encoding="utf-8") as f:
        log = f.read()
    assert "Chat-Training unvollständig" in log and "llama" not in log and "DONOR_LICENSE" not in log, log
    r, _ = _run_built(built, root, AQUA_LARGE="1", AQUA_ALLOW_PARTIAL="1")
    assert "WARNUNG: Chat-Training unvollständig (Schritt 3 von 1000)" in r.stdout, r.stdout[-3000:]
    assert r.returncode != 0 and "DONOR_LICENSE fehlt" in r.stderr, r.stderr[-3000:]
    # auf Kaggle gibt es keine Variablen von außen: --env beim Bauen schreibt sie ins Skript
    forced = _build("export_job", EXPORT_SETS, envs=["AQUA_ALLOW_PARTIAL=1"], name="export_job_forced")
    r, _ = _run_built(forced, root, AQUA_LARGE="1")
    assert "WARNUNG: Chat-Training unvollständig (Schritt 3 von 1000)" in r.stdout, r.stdout[-3000:]
    # zweite Sitzung, noch immer offen: weiter geht es mit Sitzung 3
    _add(root, "aqua-sft-tpu-2", "sft", 500)
    r, _ = _run_built(built, root, AQUA_LARGE="1")
    assert "Schritt 500 von 1000" in r.stderr and "--start 3 " in r.stderr, r.stderr[-3000:]
    # fertig (alle Schritte): keine Warnung, der Export läuft wie bisher
    _add(root, "aqua-sft-tpu-3", "sft", 1000)
    r, _ = _run_built(built, root, AQUA_LARGE="1")
    assert "DONOR_LICENSE fehlt" in r.stderr and "unvollständig" not in r.stdout + r.stderr, r.stderr[-3000:]


def test_export_job_reads_status_without_checkpoint():
    """Ohne checkpoint/ kommt der erreichte Schritt aus sft_status.json, die Schrittzahl aus run_config.json."""
    built = _build("export_job", EXPORT_SETS)
    root = _root("job_status")
    _add(root, "aqua-sft-tpu-1", "sft", checkpoint=False)
    r, _ = _run_built(built, root, AQUA_LARGE="1")
    assert "Chat-Training unvollständig (Schritt 0 von 1000)" in r.stderr, r.stderr[-3000:]
    _sft_status(root, "aqua-sft-tpu-1", 1000, 1000)
    r, _ = _run_built(built, root, AQUA_LARGE="1")
    assert "DONOR_LICENSE fehlt" in r.stderr and "unvollständig" not in r.stdout + r.stderr, r.stderr[-3000:]


def test_export_job_labels_unfinished_sft():
    """Gebauter Export-Job bis zur Vorführung (ohne llama.cpp): ERGEBNISSE.md nennt ein unfertiges Chat-Training
    (kleines Modell, großes mit AQUA_ALLOW_PARTIAL=1), ein fertiges nicht; gefragt wird mit Systemanweisung."""
    built = _build("export_job", EXPORT_SETS)
    no_llama = tempfile.mkdtemp(dir=_TMP)  # leer: weder llama.cpp-Bau noch llama-server
    note = "\n**Chat-Training unvollständig (Schritt 3 von 1000)**\n"

    def results(root, **env):
        r, work = _run_built(built, root, KERN_LLAMA_CPP_BIN=no_llama, **env)
        assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-3000:]
        assert os.path.exists(os.path.join(work, "export", "gguf", "aqua-2.0-q8_0.gguf"))
        with open(os.path.join(work, "ERGEBNISSE.md"), encoding="utf-8") as f:
            text = f.read()
        assert "**Unvollständig:**" not in text, text[-2000:]  # die Vorführung lief vollständig
        assert "mit Standard-Systemanweisung" in text and "**Frage:** Wer bist du?" in text, text[:2000]
        return text, r.stdout

    root = _root("job_label")
    _add(root, "aqua-sft-tpu-1", "sft", 3, weights=True)
    text, out = results(root)
    assert note in text and "SFT, Schritt 3" in text and "WARNUNG: Chat-Training unvollständig" in out, text[:2000]
    mdir = _add(root, "aqua-sft-tpu-1", "sft", 3, weights=True)
    with open(os.path.join(mdir, "DONOR_LICENSE"), "w", encoding="utf-8") as f:
        f.write("Apache License\n")
    text, _ = results(root, AQUA_LARGE="1", AQUA_ALLOW_PARTIAL="1")
    assert note in text, text[:2000]
    root = _root("job_label_fertig")
    _add(root, "aqua-sft-tpu-1", "sft", 1000, weights=True)
    text, out = results(root)
    assert "Chat-Training" not in text and "unvollständig" not in out, text[:2000]


def test_export_job_keeps_quantize_when_server_build_fails():
    """Scheitert nur der Bau von llama-server, bleibt llama-quantize nutzbar (sonst fehlte q4_k_m)."""
    import ast
    import signal
    import time
    with open(os.path.join(ROOT, "kaggle", "jobs", "export_job.py"), encoding="utf-8") as f:
        tree = ast.parse(f.read())
    funcs = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in ("run", "setup_llama")]
    assert len(funcs) == 2
    fake = os.path.join(_TMP, "fake_cmake")
    os.makedirs(fake, exist_ok=True)
    with open(os.path.join(fake, "cmake"), "w") as f:
        # wie cmake: --build <dir> --target <Ziele ...> -j N; $FAIL scheitert beim Linken (Rest bleibt liegen)
        f.write('#!/bin/sh\n[ "$1" = --build ] || exit 0\ndir="$2"; shift 3; rc=0\n'
                'for t in "$@"; do\n  [ "$t" = -j ] && break\n'
                '  mkdir -p "$dir/bin" && : > "$dir/bin/$t"\n'
                '  if [ "$t" = "$FAIL" ]; then echo "Fehler beim Bau von $t"; rc=1; fi\ndone\nexit $rc\n')
    os.chmod(os.path.join(fake, "cmake"), 0o755)
    old = {k: os.environ.get(k) for k in ("PATH", "FAIL", "KERN_LLAMA_CPP_BIN")}
    os.environ["PATH"] = fake + os.pathsep + os.environ["PATH"]
    os.environ.pop("KERN_LLAMA_CPP_BIN", None)
    try:
        for fail, usable in (("llama-server", True), ("llama-quantize", False), ("nichts", True)):
            tmp = os.path.join(_TMP, "build_" + fail)
            os.makedirs(os.path.join(tmp, "llama.cpp"), exist_ok=True)
            open(os.path.join(tmp, "llama.cpp", "CMakeLists.txt"), "w").close()  # vorhanden: kein git
            ns = dict(os=os, shutil=shutil, signal=signal, subprocess=subprocess, time=time, TMP=tmp,
                      BUILD_LIMIT_S=60.0, remaining=lambda: 600.0, LLAMA_REPO="", LLAMA_COMMIT="")
            exec(compile(ast.Module(body=funcs, type_ignores=[]), "export_job", "exec"), ns)
            os.environ["FAIL"] = fail
            bin_dir, gguf_py = ns["setup_llama"]()
            assert bool(bin_dir) == usable and gguf_py.endswith("gguf-py"), (fail, bin_dir)
            if usable:
                assert os.path.isfile(os.path.join(bin_dir, "llama-quantize"))
                # ein halb gebauter llama-server wird nicht liegen gelassen (er würde sonst gestartet)
                assert os.path.exists(os.path.join(bin_dir, "llama-server")) == (fail != "llama-server")
    finally:
        for k, v in old.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v


if __name__ == "__main__":
    import time
    t0, failed = time.time(), 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"ok {name}", flush=True)
            except Exception:
                failed += 1
                import traceback
                traceback.print_exc()
                print(f"FEHLER {name}", flush=True)
    print(f"{'Alle Tests bestanden' if not failed else f'{failed} Test(s) fehlgeschlagen'} ({time.time() - t0:.0f} s)")
    sys.exit(1 if failed else 0)
