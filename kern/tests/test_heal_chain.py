"""Kaggle-Kette für Aqua 2.0: Startmodell (kaggle/jobs/donor_init_job.py) und Heilen (kaggle/run_pretrain.py
init|heal, kaggle/jobs/pretrain_tpu_job.py).

Einheiten: Bauen und Hochladen (nur mit --push), Heil-Konfiguration und Speicherplan, Funktionen des Init-Jobs
(Texte aus Shards, Kalibrierstücke, bf16-Umwandlung, Hilfsmodell, Qualitätsschranke). Ende zu Ende auf der CPU mit
umgebogenen /kaggle-Pfaden und 8 virtuellen Geräten: Init-Job mit einem winzigen Zufalls-Qwen3 (transformers) ->
Heil-Sitzung 1 (Einfrierphase, Abbruch am Zeitbudget, doppelt angehängte Daten) -> Heil-Sitzung 2
(TOTAL_TOKENS=auto, Abfall bis zum Ende, bf16-Momente der Vorsitzung); Abbrüche des Heil-Jobs vor dem Training
(Sitzung 2 ohne Checkpoint, anderer Tokenizer); Wächter des Heil-Jobs mit Ersatz-Trainer (Hänger, Hänger beim
Speichern, Frist) und Fortsetzen am geretteten Stand.

    cd kern && python3 tests/test_heal_chain.py              # alles außer 0.6B
    KERN_HEAL_UNIT_ONLY=1 python3 tests/test_heal_chain.py   # ohne Ende-zu-Ende-Läufe
    KERN_HEAL_06B=1 python3 tests/test_heal_chain.py         # zusätzlich: Init-Job mit Qwen/Qwen3-0.6B-Base

Für den 0.6B-Lauf: KERN_DONOR_DIR (wie tests/test_donor.py; vorhandener Download unter qwen3-0.6b-base wird
benutzt, sonst - oder mit KERN_HEAL_06B_DOWNLOAD=1 - lädt der Job selbst), KERN_DONOR_HELPER (eigenes Modell
mit unserem Tokenizer, z. B. d16), KERN_HEAL_06B_RESULT (Kopie von init_eval.json), KERN_HEAL_KEEP=1 behält
die Testordner.
"""
import atexit
import base64
import contextlib
import importlib.util
import io
import json
import os
import py_compile
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile

os.environ.setdefault("JAX_PLATFORMS", "cpu")  # Einheiten: JAX nur auf der CPU (libtpu nicht anfassen)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "kaggle"))

import numpy as np  # noqa: E402

import run_pretrain as R  # noqa: E402
from kern.config import ModelConfig, save_json  # noqa: E402
from kern.safetensors_io import _bf16_bits  # noqa: E402
from kern.tokenizer import Tokenizer  # noqa: E402

ASSET_TOK = os.path.join(ROOT, "kern", "assets", "tokenizer.json")
JOB = os.path.join(ROOT, "kaggle", "jobs", "donor_init_job.py")
_TMP = tempfile.mkdtemp(prefix="kern_heal_chain_")
_STATE = {}


def _cleanup():
    if os.environ.get("KERN_HEAL_KEEP") != "1":
        shutil.rmtree(_TMP, ignore_errors=True)


atexit.register(_cleanup)  # auch unter pytest und beim bloßen Import
REQUIRED = ["en", "syn_en", "de_web", "de_hq", "code", "code_x", "math"]


def _load_job():
    """Init-Job als Modul (nur Funktionen; KERN_JOB_NOMAIN verhindert den Ablauf)."""
    old = os.environ.get("KERN_JOB_NOMAIN")
    os.environ["KERN_JOB_NOMAIN"] = "1"
    try:
        spec = importlib.util.spec_from_file_location("donor_init_job_test", JOB)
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
    raise AssertionError(f"{getattr(fn, '__name__', fn)} hätte {exc.__name__} werfen müssen")


def _tok():
    if "tok" not in _STATE:
        _STATE["tok"] = Tokenizer.load(ASSET_TOK)
    return _STATE["tok"]


# ---------------------------------------------------------------------------- Testtexte und Datenkernel
def _repo_text(paths, limit=60000):
    parts = []
    for p in paths:
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                parts.append(f.read())
    return "\n\n".join(parts)[:limit]


def _english_docs(n=60, seed=0):
    """Englische Absätze für Tests (aus Satzbausteinen; der Inhalt ist hier unwichtig)."""
    rng = np.random.default_rng(seed)
    subj = ["The river", "A small company", "Our teacher", "The old library", "Every student", "The city council",
            "A young engineer", "The research team", "My neighbour", "The museum"]
    verb = ["explains", "describes", "builds", "studies", "changes", "measures", "remembers", "discusses",
            "improves", "plans"]
    obj = ["the history of the bridge", "a new way to store energy", "how plants grow in winter",
           "the rules of the game", "a simple model of the weather", "the cost of public transport",
           "why the sky looks blue", "a better school schedule", "the life of honey bees", "the old trade routes"]
    tail = ["every morning.", "with great care.", "in a short report.", "for the whole town.", "before the summer.",
            "using clear examples.", "after many years.", "in the evening news."]
    docs = []
    for _ in range(n):
        k = int(rng.integers(4, 9))
        docs.append(" ".join(f"{subj[rng.integers(len(subj))]} {verb[rng.integers(len(verb))]} "
                             f"{obj[rng.integers(len(obj))]} {tail[rng.integers(len(tail))]}" for _ in range(k)))
    return docs


def _texts():
    """{"DE": [...], "EN": [...], "Code": [...]} Dokumente: Repo-Texte bzw. erzeugtes Englisch."""
    if "texts" in _STATE:
        return _STATE["texts"]
    de = _repo_text([os.path.join(ROOT, "README.md"), os.path.join(ROOT, "DESIGN.md"),
                     os.path.join(os.path.dirname(ROOT), "docs", "research", "lego-friends-heartlake-rush.md")])
    code = _repo_text([os.path.join(ROOT, "kern", f) for f in ("config.py", "generate.py", "optim.py", "data.py",
                                                                "tokenizer.py", "safetensors_io.py")])
    split = lambda t: [p.strip() for p in re.split(r"\n\s*\n", t) if len(p.strip()) > 40]  # noqa: E731
    _STATE["texts"] = {"DE": split(de), "EN": _english_docs(), "Code": split(code)}
    return _STATE["texts"]


def _ids(docs, tok, n_tokens):
    """Dokumente (mit <|endoftext|> dahinter) aneinander, bis n_tokens erreicht sind (wiederholt, falls nötig);
    n_tokens=None: jedes Dokument genau einmal."""
    out, i = [], 0
    while (i < len(docs)) if n_tokens is None else (len(out) < n_tokens):
        out += tok.encode(docs[i % len(docs)]) + [tok.eot_id]
        i += 1
    return np.asarray(out if n_tokens is None else out[:n_tokens], np.uint16)


def _data_kernel(root, domains, tok, n_tokens=12000, shards=1):
    """Datenkernel wie kaggle/jobs/data_job.py: data/manifest.json, <domäne>_000k.bin, tokenizer.json."""
    d = os.path.join(root, "data")
    os.makedirs(d, exist_ok=True)
    entries = []
    for dom, docs in domains.items():
        arr = _ids(docs, tok, None if n_tokens is None else n_tokens * shards)
        for k, part in enumerate(np.array_split(arr, shards)):
            fn = f"{dom}_{k:04d}.bin"
            part.astype(np.uint16).tofile(os.path.join(d, fn))
            entries.append({"file": fn, "domain": dom, "tokens": int(part.size)})
    dom_tot = {}
    for e in entries:
        dom_tot[e["domain"]] = dom_tot.get(e["domain"], 0) + e["tokens"]
    save_json({"shards": entries, "domains": dom_tot}, os.path.join(d, "manifest.json"))
    shutil.copy(ASSET_TOK, os.path.join(d, "tokenizer.json"))
    return d


def _fake_inputs(inp, tok, n_tokens=12000):
    """Zwei Datenkernel mit allen Pflicht-Domänen des Heil-Laufs (Texte nach Sprache)."""
    t = _texts()
    _data_kernel(os.path.join(inp, "kern-data-a"), {"en": t["EN"], "syn_en": t["EN"][::-1], "de_web": t["DE"],
                                                    "de_hq": t["DE"][::-1]}, tok, n_tokens)
    _data_kernel(os.path.join(inp, "kern-data-b"), {"code": t["Code"], "code_x": t["Code"][::-1],
                                                    "code_web": t["Code"], "math": t["EN"]}, tok, n_tokens)


def _write_helper(d, tok, d_model=32, seed=0):
    """Winziges eigenes Modell (Zufallsgewichte) mit unserem Tokenizer: Hilfsraum für OMP."""
    os.makedirs(d, exist_ok=True)
    cfg = ModelConfig(vocab_size=tok.vocab_size, d_model=d_model, n_layers=1, n_heads=2, n_kv_heads=1,
                      head_dim=16, ffn_dim=64)
    rng = np.random.default_rng(seed)
    r = lambda *s: (0.02 * rng.standard_normal(s)).astype(np.float32)  # noqa: E731
    p = {"embed": r(tok.vocab_size, d_model), "lm_head": r(d_model, tok.vocab_size),
         "final_norm": np.ones(d_model, np.float32)}
    for k, s in (("attn_norm", (1, d_model)), ("mlp_norm", (1, d_model)), ("q_norm", (1, 16)), ("k_norm", (1, 16))):
        p[f"layers/{k}"] = np.ones(s, np.float32)
    for k, s in (("wq", (1, d_model, 32)), ("wk", (1, d_model, 16)), ("wv", (1, d_model, 16)), ("wo", (1, 32, d_model)),
                 ("w_gate", (1, d_model, 64)), ("w_up", (1, d_model, 64)), ("w_down", (1, 64, d_model))):
        p[f"layers/{k}"] = r(*s)
    np.savez(os.path.join(d, "params.npz"), **p)
    save_json(cfg.to_dict(), os.path.join(d, "config.json"))
    shutil.copy(ASSET_TOK, os.path.join(d, "tokenizer.json"))
    return d


def _tiny_donor(dst, n_layers=4, seed=0):
    """Winziger Qwen3 (transformers, Zufallsgewichte) mit eigenem kleinem Byte-BPE-Tokenizer und LICENSE."""
    import torch
    from transformers import Qwen3Config, Qwen3ForCausalLM
    from kern.export import hf_tokenizer_json
    from kern.tokenizer import train_tokenizer
    t = _texts()
    dtok = train_tokenizer(t["EN"] + t["DE"][:40] + t["Code"][:40], 700, verbose=False)
    hc = Qwen3Config(vocab_size=dtok.vocab_size, hidden_size=64, intermediate_size=128, num_hidden_layers=n_layers,
                     num_attention_heads=4, num_key_value_heads=2, head_dim=16, max_position_embeddings=512,
                     rope_theta=1e6, rms_norm_eps=1e-6, tie_word_embeddings=True)
    torch.manual_seed(seed)
    m = Qwen3ForCausalLM(hc).eval()
    with torch.no_grad():
        for n, p in m.named_parameters():
            if n.endswith("norm.weight"):
                p.copy_(1 + 0.2 * torch.randn_like(p))
            else:
                p.normal_(0, 0.08)
    m.save_pretrained(dst)
    with open(os.path.join(dst, "tokenizer.json"), "w", encoding="utf-8") as f:
        json.dump(hf_tokenizer_json(dtok), f, ensure_ascii=False)
    with open(os.path.join(dst, "LICENSE"), "w", encoding="utf-8") as f:
        f.write("Apache License, Version 2.0 (Testtext)\n")
    return dst


def _localize(script, root):
    """Gebautes Skript wie auf Kaggle, aber mit Ordnern unter root (input/working/tmp)."""
    with open(script, encoding="utf-8") as f:
        src = f.read()
    for a, b in (("/kaggle/input", os.path.join(root, "input")), ("/kaggle/working", os.path.join(root, "working")),
                 ("/kaggle/tmp", os.path.join(root, "tmp"))):
        src = src.replace(a, b)
    out = os.path.join(root, os.path.basename(script))
    with open(out, "w", encoding="utf-8") as f:
        f.write(src)
    os.makedirs(os.path.join(root, "working"), exist_ok=True)
    return out


def _run(script, root, timeout=2400, extra_env=None):
    """Lokalisiertes Skript ausführen (CPU, 8 virtuelle Geräte); Rückgabe (Rückgabecode, Log)."""
    env = dict(os.environ, KERN_ALLOW_CPU="1", JAX_PLATFORMS="cpu",
               XLA_FLAGS="--xla_force_host_platform_device_count=8", PYTHONIOENCODING="utf-8", **(extra_env or {}))
    env.pop("KERN_JOB_NOMAIN", None)
    env.pop("PYTHONPATH", None)  # das Skript bringt sein Paket selbst mit
    t0 = time.time()
    p = subprocess.run([sys.executable, script], cwd=root, env=env, capture_output=True, text=True, timeout=timeout)
    log = p.stdout + p.stderr
    with open(os.path.join(root, "run.log"), "w", encoding="utf-8") as f:
        f.write(log)
    print(f"   {os.path.basename(root)}: {time.time() - t0:.0f} s, Rückgabe {p.returncode}", flush=True)
    return p.returncode, log, time.time() - t0


def _metrics(out):
    rows = []
    with open(os.path.join(out, "metrics.jsonl"), encoding="utf-8") as f:
        for line in f:
            try:
                rows.append(json.loads(line))
            except ValueError:
                pass
    return rows


def _zip_modules(script):
    with open(script, encoding="utf-8") as f:
        src = f.read()
    z = zipfile.ZipFile(io.BytesIO(base64.b64decode(re.search(r'_KERN_ZIP = "([^"]+)"', src).group(1))))
    return src, set(z.namelist())


# ---------------------------------------------------------------------------- Bauen und Konfiguration
def test_heal_config_matches_plan():
    tj = R.HEAL_TRAIN
    ex = tj["extra"]
    assert tj["optimizer"] == "adamw" and tj["lr"] == 5e-5 and ex["embed_lr_adamw"] == 3e-4
    assert ex["embed_lr_after_freeze"] == 1e-4
    assert ex["norm_lr_adamw"] == 5e-5 and ex["freeze_backbone_steps"] == 300 and tj["warmup_steps"] == 100
    assert tj["weight_decay"] == 0.1 and tj["grad_clip"] == 1.0 and tj["eval_every"] == 250
    assert (tj["global_batch_seqs"], tj["seq_len"], tj["micro_batch_seqs"]) == (256, 2048, 8)
    assert tj["remat"] == "block" and tj["fsdp"] and ex["ckpt_params_only"] and ex["adam_moments_dtype"] == "auto"
    assert tj["init_from"] == "/kaggle/input/**/aqua-donor-init2/out/model"
    assert R.HEAL_TIME_BUDGET_S == 31200 and R.HEAL_TOTAL >= 5e9
    # nominales Ziel: der Abfall beginnt nicht vor ~8 Sitzungen à 0,72 Mrd. Token (Schätzung 23,6k Tok/s)
    assert (1 - tj["decay_frac"]) * R.HEAL_TOTAL > 8 * 0.72e9
    m = R.merged_heal({"lr": 1e-3, "extra": {"rewarm_steps": 7}})
    assert m["lr"] == 1e-3 and m["extra"]["rewarm_steps"] == 7 and m["extra"]["embed_lr_adamw"] == 3e-4
    assert R.HEAL_TRAIN["extra"]["rewarm_steps"] == 100  # Vorlage unverändert
    # WSD mit Einfrierphase: Schichten 0 bis Schritt 300, danach eigenes Aufwärmen; Embeddings ab Schritt 0 mit
    # 3e-4, nach der Einfrierphase linear (über die 100 Aufwärmschritte der Schichten) auf 1e-4
    from kern.config import TrainConfig
    from kern.optim import current_lrs
    tc = TrainConfig.from_dict({k: v for k, v in tj.items() if k != "init_from"})
    steps = int(R.HEAL_TOTAL / (256 * 2048))
    lr = lambda s: current_lrs(tc, steps, s)  # noqa: E731
    close = lambda a, b: abs(a - b) <= 1e-6 * abs(b)  # noqa: E731 - Pläne rechnen in float32
    assert lr(0)["block"] == 0 and lr(299)["block"] == 0 and lr(299)["norm"] == 0
    assert close(lr(0)["embed"], 3e-4 / 100) and close(lr(99)["embed"], 3e-4) and close(lr(299)["embed"], 3e-4)
    assert close(lr(300)["block"], 5e-5 / 100) and close(lr(399)["block"], 5e-5) and close(lr(399)["norm"], 5e-5)
    assert close(lr(349)["embed"], 2e-4) and close(lr(399)["embed"], 1e-4)
    assert close(lr(5000)["block"], 5e-5) and close(lr(5000)["embed"], 1e-4)  # stabile Phase


def test_heal_memory_plan():
    """Mikro-Batch 8 mit float32-Momenten passt laut kern.tpu_plan bei 32 Schichten, bei 36 nicht (-> bf16)."""
    from kern import tpu_plan
    q = dict(vocab_size=49152, d_model=2560, n_heads=32, n_kv_heads=8, head_dim=128, ffn_dim=9728, max_seq_len=4096)
    c32, c36 = ModelConfig(n_layers=32, **q), ModelConfig(n_layers=36, **q)
    assert 3.4e9 < c32.num_params() < 3.6e9
    e32 = tpu_plan.estimate(c32, 8, seq_len=2048, moments="fp32")
    assert e32["fits"], e32["peak_gib"]
    assert not tpu_plan.estimate(c36, 8, seq_len=2048, moments="fp32")["fits"]
    assert tpu_plan.estimate(c36, 8, seq_len=2048, moments="bf16")["fits"]
    assert R.HEAL_TRAIN["global_batch_seqs"] % R.HEAL_TRAIN["micro_batch_seqs"] == 0


def test_build_scripts():
    d = os.path.join(_TMP, "build")
    s_init = R.build_init(os.path.join(d, "init.py"))
    s1 = R.build_heal(os.path.join(d, "heal1.py"))
    s3 = R.build_heal(os.path.join(d, "heal3.py"), total="auto")
    for s in (s_init, s1, s3):
        py_compile.compile(s, doraise=True)
    src, mods = _zip_modules(s_init)
    assert not re.search(r"\{\{\w+\}\}", src) and len(src) < 600_000, len(src)
    assert {"kern/donor.py", "kern/quick_eval.py", "kern/weights.py", "kern/model_torch.py", "kern/generate.py",
            "kern/export.py", "kern/tokenizer.py"} <= mods, mods
    assert "kern/train.py" not in mods and "kern/evals.py" not in mods, mods  # nichts aus den Rückfalltexten
    assert 'repo = "Qwen/Qwen3-4B-Base"' in src and 'keep, select, method = "32", "block", "mean"' in src
    m = re.search(r"fallback = json.loads\(r'''(.*?)'''\)", src, re.S)
    assert json.loads(m.group(1)) == R.fallback_texts()
    m = re.search(r"prompts = json.loads\(r'''(.*?)'''\)", src, re.S)
    assert json.loads(m.group(1)) == R.PROMPTS
    src1, mods1 = _zip_modules(s1)
    assert {"kern/train.py", "kern/tpu_plan.py", "kern/optim.py", "kern/data.py", "kern/tokenizer.py",
            "kern/export.py"} <= mods1, mods1
    assert len(src1) < 300_000 and 'TOTAL = "10000000000"' in src1 and 'PRESET = "auto"' in src1
    assert '"adam_moments_dtype": "auto"' in src1 and R.HEAL_INIT_PATTERN in src1
    assert 'TOTAL = "auto"' in open(s3, encoding="utf-8").read()
    # Sitzungsnummer: ab Sitzung 2 verlangt das Skript den Checkpoint der Vorsitzung (Sitzung 1 und 2 verschieden)
    assert "REQUIRE = ''''''.strip()" in src1  # Sitzung 1: leer
    s2 = R.build_heal(os.path.join(d, "heal2.py"), session=2)
    src2 = open(s2, encoding="utf-8").read()
    assert "REQUIRE = '''aqua-heal-1'''.strip()" in src2 and src2 != src1
    assert "'''mein-heal-4'''" in open(R.build_heal(os.path.join(d, "heal5.py"), session=5, slug="mein-heal"),
                                         encoding="utf-8").read()
    assert "session" in _raises(ValueError, R.build_heal, os.path.join(d, "x.py"), session=0)
    assert "Unbekannte" in _raises(ValueError, R.build_init, os.path.join(d, "x.py"), GIBTS="1")
    assert "Anführungszeichen" in _raises(ValueError, R.build_init, os.path.join(d, "x.py"), REPO='a"b')
    assert "init_from" in _raises(ValueError, R.build_heal, os.path.join(d, "x.py"), train_json={"init_from": ""})
    assert R.heal_sources(1) == R.HEAL_DATA_KERNELS + ["aqua-donor-init2"]
    assert R.heal_sources(3) == R.HEAL_DATA_KERNELS + ["aqua-donor-init2", "aqua-heal-2"]
    assert "aqua-data-code2" in R.HEAL_DATA_KERNELS and "aqua-data-code2" not in R.init_sources()
    for mix in (R.HEAL_MIX, R.HEAL_ANNEAL):  # Anteile summieren zu 1, alle Pflicht-Domänen kommen vor
        assert abs(sum(mix.values()) - 1) < 1e-9 and set(R.HEAL_REQUIRED) <= set(mix), mix
    assert R.init_sources() == ["kern-pretrain-2"] + R.DATA_KERNELS
    assert R.init_sources(None) == R.DATA_KERNELS
    # Wächter: Standardwerte, beide Bauwege desselben Jobs
    assert R.IDLE_LIMIT_S >= 45 * 60 and R.HEAL_TIME_BUDGET_S < R.HARD_LIMIT_S <= 9 * 3600 - 600
    times = lambda src: re.search(r'watchdog_times\(T_START, float\("([\d.]+)"\), float\("([\d.]+)"\),\s*'  # noqa: E731
                                  r'float\("([\d.]+)"\)\)', src).groups()
    assert 'IDLE_LIMIT_S = float("2700.0")' in src1 and times(src1) == ("31200.0", "900.0", "31800.0")
    t = os.path.join(d, "tpu.py")
    R.build_tpu("base", "1000000000", 30000, t)
    py_compile.compile(t, doraise=True)
    src_t = open(t, encoding="utf-8").read()
    assert not re.search(r"\{\{\w+\}\}", src_t) and times(src_t) == ("30000", "900", "31800")
    assert "idle_limit_s" in _raises(ValueError, R.build_heal, os.path.join(d, "x.py"), idle_limit_s=0)


def test_cli_push_only_on_request():
    d = os.path.join(_TMP, "cli")
    calls = []
    orig = (R.kapi.push, R.kapi._req)

    def forbidden(*a, **k):
        raise AssertionError("Netzwerkzugriff ohne --push")

    try:
        R.kapi.push = R.kapi._req = forbidden
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            assert R.cli(["init", "--out", os.path.join(d, "i.py")]) == 0
            assert R.cli(["heal", "--session", "2", "--idle-limit-min", "90", "--out", os.path.join(d, "h.py")]) == 0
        assert buf.getvalue().count("nichts hochgeladen") == 2, buf.getvalue()
        with contextlib.redirect_stderr(io.StringIO()) as err:
            _raises(SystemExit, R.cli, ["heal", "--session", "1", "--total", "auto", "--out", os.path.join(d, "x.py")])
            _raises(SystemExit, R.cli, ["init", "--set", "NIX", "--out", os.path.join(d, "x.py")])
            _raises(SystemExit, R.cli, ["init", "--set", "GIBTS=1", "--out", os.path.join(d, "x.py")])
        assert "Vorsitzung" in err.getvalue() and "Unbekannte" in err.getvalue(), err.getvalue()
        assert 'IDLE_LIMIT_S = float("5400.0")' in open(os.path.join(d, "h.py"), encoding="utf-8").read()
        R.kapi.push = lambda slug, script, **k: calls.append((slug, os.path.basename(script), k))
        with contextlib.redirect_stdout(io.StringIO()):
            assert R.cli(["init", "--push", "--keep", "30", "--set", "OMP_K=32", "--out", os.path.join(d, "i.py")]) == 0
            assert R.cli(["heal", "--session", "3", "--total", "auto", "--push", "--out", os.path.join(d, "h3.py")]) == 0
            assert R.cli(["heal", "--session", "1", "--push", "--init-kernel", "mein-init",
                          "--out", os.path.join(d, "h1.py")]) == 0
            assert R.cli(["heal", "--session", "2", "--push", "--extra-kernel", "aqua-data-code2", "--mixture",
                          '{"en": 0.5, "shell": 0.5}', "--out", os.path.join(d, "h2.py")]) == 0
        with contextlib.redirect_stderr(io.StringIO()):
            _raises(SystemExit, R.cli, ["heal", "--session", "2", "--mixture", "{kaputt", "--out", os.path.join(d, "x.py")])
    finally:
        R.kapi.push, R.kapi._req = orig
    assert calls[0] == ("aqua-donor-init2", "i.py", {"acc": "cpu", "kernel_sources": R.init_sources(None),
                                                     "internet": True}), calls[0]
    assert calls[1] == ("aqua-heal-3", "h3.py", {"acc": "tpu", "internet": True, "kernel_sources":
                                                 R.HEAL_DATA_KERNELS + ["aqua-donor-init2", "aqua-heal-2"]}), calls[1]
    assert calls[2][2]["kernel_sources"] == R.HEAL_DATA_KERNELS + ["mein-init"]
    assert calls[3][2]["kernel_sources"] == R.DATA_KERNELS + ["aqua-data-code2", "aqua-donor-init2", "aqua-heal-1"]
    assert '"--mixture", \'\'\'{"en": 0.5, "shell": 0.5}\'\'\'' in open(os.path.join(d, "h2.py"), encoding="utf-8").read()
    src = open(os.path.join(d, "i.py"), encoding="utf-8").read()
    assert 'keep, select, method = "30", "block", "mean"' in src and 'int("32")' in src  # OMP_K
    h1 = open(os.path.join(d, "h1.py"), encoding="utf-8").read()
    assert "/kaggle/input/**/mein-init/out/model" in h1 and 'TOTAL = "auto"' in open(os.path.join(d, "h3.py")).read()


# ---------------------------------------------------------------------------- Funktionen des Init-Jobs
def test_texts_from_shards():
    J = _load_job()
    tok = _tok()
    assert J.holdout_start(2048 * 100 + 1) == 2048 * 36 and J.holdout_start(1000) == 0
    inp = os.path.join(_TMP, "texte", "input")
    docs = [f"Dokument {i}: " + "Ein kurzer Satz über das Wetter in der Stadt. " * (3 + i % 5) for i in range(400)]
    _data_kernel(os.path.join(inp, "k-de"), {"de_web": docs}, tok, n_tokens=150_000, shards=2)
    J.INPUT = inp
    doms, toks = J.find_data()
    assert list(doms) == ["de_web"] and len(doms["de_web"]) == 2 and toks == [os.path.join(inp, "k-de", "data",
                                                                                            "tokenizer.json")]
    first, last = doms["de_web"]
    cal, ev = J.domain_texts(doms["de_web"], tok, 3000, 1500)
    assert cal.startswith("Dokument 0:") and 2000 < len(cal.encode()) <= 3000, len(cal.encode())
    assert 800 < len(ev.encode()) <= 1500 and ev.startswith("Dokument ") and "\ufffd" not in ev
    # Messtexte stammen aus dem zurückgehaltenen Ende des letzten Shards (ganze Dokumente)
    mm = np.memmap(last, dtype=np.uint16, mode="r")
    tail = tok.decode(np.asarray(mm[J.holdout_start(mm.size):]).tolist())
    assert ev.split("\n\n")[0] in tail and ev.split("\n\n")[0] not in cal
    # read_docs: angeschnittenes erstes Dokument fällt weg, Budget gilt
    t = J.read_docs(first, 5, 4000, tok, 400)
    assert t.startswith("Dokument 1:") and len(t.encode()) <= 400
    # Gruppen: fehlende Domänen -> Rückfalltexte (DE/Code aus dem Repo, EN aus der Spender-Lizenz)
    with contextlib.redirect_stdout(io.StringIO()) as buf:
        cal, ev, src = J.collect_texts(doms, tok, 4, 2, {"DE": "x", "Code": "def f():\n    return 1\n" * 300},
                                       donor_license="Licensed under the Apache License.\n" * 100)
    assert src["DE"] == ["de_web"] and src["EN"] == ["Rückfall: Lizenz des Spenders"] and src["Code"] == [
        "Rückfall: Repo"], src
    assert "Apache" in cal["EN"] and "Apache" in ev["EN"] and len(ev["Code"]) <= 2000
    assert buf.getvalue().count("WARNUNG") == 2
    # Kalibrierstücke abwechselnd je Gruppe
    files = J.write_calib({"DE": "a\n" * 4000, "EN": "b\n" * 1000, "Code": "c\n" * 4000}, os.path.join(_TMP, "cal"),
                          piece_chars=1000)
    names = [os.path.basename(f)[5:-4] for f in files]
    assert names[:6] == ["DE", "EN", "Code", "DE", "EN", "Code"] and names.count("EN") == 2, names
    assert len(files) == 8 + 2 + 8 and all(os.path.getsize(f) <= 1000 for f in files)


def test_find_helper():
    J = _load_job()
    tok = _tok()
    inp = os.path.join(_TMP, "helper", "input")
    _write_helper(os.path.join(inp, "kern-pretrain-2", "out", "model"), tok, d_model=16)
    big = _write_helper(os.path.join(inp, "kern-pretrain-9", "out", "model"), tok, d_model=24)
    other = os.path.join(inp, "fremd", "out", "model")
    _write_helper(other, tok, d_model=40)
    d = json.load(open(ASSET_TOK, encoding="utf-8"))
    d["merges"] = d["merges"][:-1]
    d["vocab_size"] = d.get("vocab_size", 0) - 1
    with open(os.path.join(other, "tokenizer.json"), "w", encoding="utf-8") as f:
        json.dump(d, f)
    J.INPUT = inp
    with contextlib.redirect_stdout(io.StringIO()) as buf:
        assert J.find_helper("/kaggle/input/**/out/model", tok) == big  # größtes mit unserem Tokenizer
    assert "anderem Tokenizer" in buf.getvalue() and "Mehrere" in buf.getvalue()
    with contextlib.redirect_stdout(io.StringIO()):
        assert J.find_helper("/kaggle/input/**/kern-pretrain-2/out/model", tok).endswith("kern-pretrain-2/out/model")
        assert J.find_helper("/kaggle/input/**/nichts", tok) is None


def test_convert_params_bf16():
    J = _load_job()
    d = os.path.join(_TMP, "conv")
    os.makedirs(d)
    rng = np.random.default_rng(0)
    arrays = {"embed": rng.standard_normal((300, 17)).astype(np.float32) * 3,
              "layers/wq": rng.standard_normal((2, 17, 9)).astype(np.float32),
              "final_norm": np.array([1.0, -2.5, 3.0e38, 1e-40], np.float32), "zaehler": np.arange(5, dtype=np.int32),
              "leer": np.zeros((0, 4), np.float32), "fort": np.asfortranarray(rng.standard_normal((3, 5)).astype(np.float32))}
    src = os.path.join(d, "params.npz")
    np.savez(src, **arrays)
    kinds = J.convert_params(src, os.path.join(d, "bf16.npz"), "bfloat16", chunk=50)  # viele Stücke
    assert kinds["embed"] == "bfloat16" and kinds["zaehler"] == "int32", kinds
    from kern.model_torch import _to_float32
    with np.load(os.path.join(d, "bf16.npz")) as z:
        got = {k: z[k] for k in z.files}
    for k, a in arrays.items():
        if a.dtype == np.float32:
            assert got[k].dtype.itemsize == 2 and got[k].shape == a.shape, k
            want = (_bf16_bits(np.ascontiguousarray(a)).astype(np.uint32) << 16).view(np.float32)
            assert np.array_equal(_to_float32(np.ascontiguousarray(got[k])), want), k
        else:
            assert np.array_equal(got[k], a), k
    assert np.isfinite(_to_float32(got["final_norm"])).all()  # 3e38 bleibt endlich
    # gleiche Datei wie die bf16-Checkpoints des Trainers: dessen Leser liefert float32
    from kern.train import NpzReader
    r = NpzReader(os.path.join(d, "bf16.npz"))
    assert np.array_equal(np.asarray(r.get("layers/wq"), np.float32),
                          (_bf16_bits(arrays["layers/wq"]).astype(np.uint32) << 16).view(np.float32))
    J.convert_params(src, os.path.join(d, "f32.npz"), "float32")
    with np.load(os.path.join(d, "f32.npz")) as z:
        assert all(np.array_equal(z[k], a) for k, a in arrays.items())
    assert "PARAMS_DTYPE" in _raises(ValueError, J.convert_params, src, os.path.join(d, "x.npz"), "float16")


def test_quality_gate():
    """Schranke des Init-Jobs: fehlgeschlagene Messung, keine Werte oder nicht endliche bpb -> fehler (Code 6);
    mittleres bpb über dem 2-Fachen des Spenders -> warnung; leere Messtexte zählen nicht."""
    J = _load_job()
    b = lambda **kw: {"bpb": {g: {"bpb": v, "token": 100} for g, v in kw.items()}}  # noqa: E731
    ok = J.quality_gate({"ergebnis": b(DE=1.6, EN=1.0, Code=1.1), "original": b(DE=1.5, EN=0.9, Code=0.8)})
    assert ok["status"] == "ok" and not ok["fehler"] and abs(ok["verhaeltnis"] - 3.7 / 3.2) < 1e-3, ok
    assert ok["mittel_bpb"] == 1.2333 and ok["gruppen"] == ["Code", "DE", "EN"]
    w = J.quality_gate({"ergebnis": b(DE=3.4, EN=1.5, Code=2.4), "original": b(DE=1.5, EN=0.9, Code=0.8)})
    assert w["status"] == "warnung" and "2-Fachen" in w["warnungen"][0], w
    assert J.quality_gate({"ergebnis": b(DE=3.4, EN=1.5, Code=2.4)})["status"] == "ok"  # ohne Spender kein Vergleich
    nan = J.quality_gate({"ergebnis": b(DE=float("nan"), EN=1.0), "original": b(DE=1.5, EN=0.9)})
    assert nan["status"] == "fehler" and "DE" in nan["fehler"][0] and nan["verhaeltnis"] is None, nan
    assert J.quality_gate({"ergebnis": b(DE=float("inf"))})["status"] == "fehler"
    assert J.quality_gate({"ergebnis": b(EN=0.0)})["status"] == "fehler"
    failed = J.quality_gate({"ergebnis": {"kind": "ergebnis", "fehler": "Rückgabecode 1"}, "original": b(DE=1.5)})
    assert failed["status"] == "fehler" and "ungeprüft" in failed["fehler"][0], failed
    assert J.quality_gate({"ergebnis": {"bpb": {}}})["status"] == "fehler"
    assert J.quality_gate({})["status"] == "fehler"
    empty = {"bpb": {"DE": {"bpb": 0.0, "token": 0}, "EN": {"bpb": 1.0, "token": 10}}}
    assert J.quality_gate({"ergebnis": empty})["status"] == "ok"  # DE ohne Token zählt nicht


# ---------------------------------------------------------------------------- Ende zu Ende: Init -> Heilen 1 -> 2
TINY_INIT = {"REPO": "test/winzig-qwen3", "KEEP": "3", "SELECT": "block", "METHOD": "omp", "MAX_SEQ_LEN": "256",
             "CALIB_KB": "30", "CALIB_MAX_TOKENS": "3072", "EVAL_KB": "2", "OMP_K": "8", "OMP_CANDIDATES": "128",
             "OMP_GRAM_GB": "0.5", "DOWNLOAD": "0", "REFERENCE": "1", "SAMPLE_TOKENS": "8"}
TINY_HEAL = {"global_batch_seqs": 16, "micro_batch_seqs": 8, "seq_len": 64, "warmup_steps": 2, "eval_every": 6,
             "log_every": 1, "ckpt_every_s": 1e9, "lr": 1e-3,
             "extra": {"embed_lr_adamw": 1e-2, "embed_lr_after_freeze": 3e-3, "norm_lr_adamw": 1e-3,
                       "freeze_backbone_steps": 3, "rewarm_steps": 2}}


def test_e2e_init_heal_chain():
    if os.environ.get("KERN_HEAL_UNIT_ONLY") == "1":
        print("  übersprungen (KERN_HEAL_UNIT_ONLY=1)")
        return
    tok = _tok()
    base = os.path.join(_TMP, "e2e")
    # ---- Init-Job: Datenkernel, Hilfsmodell (kern-pretrain-2), winziger Spender (schon "geladen")
    r0 = os.path.join(base, "init")
    inp0 = os.path.join(r0, "input")
    _fake_inputs(inp0, tok)
    _write_helper(os.path.join(inp0, "kern-pretrain-2", "out", "model"), tok)
    _tiny_donor(os.path.join(r0, "tmp", "donor", "test--winzig-qwen3"))
    s0 = _localize(R.build_init(os.path.join(base, "init.py"), **TINY_INIT), r0)
    rc, log0, t_init = _run(s0, r0)
    assert rc == 0, log0[-6000:]
    mdir = os.path.join(r0, "working", "out", "model")
    assert sorted(os.listdir(mdir)) == ["DONOR_LICENSE", "NOTICE", "config.json", "donor_report.json", "params.npz",
                                        "tokenizer.json"], os.listdir(mdir)
    with np.load(os.path.join(mdir, "params.npz")) as z:
        assert all(z[k].dtype.itemsize == 2 for k in z.files), {k: z[k].dtype for k in z.files}
        assert z["embed"].shape == (tok.vocab_size, 64) and z["layers/wq"].shape[0] == 3
    cfg = json.load(open(os.path.join(mdir, "config.json")))
    assert cfg["n_layers"] == 3 and cfg["vocab_size"] == tok.vocab_size and cfg["max_seq_len"] == 256
    rep = json.load(open(os.path.join(mdir, "donor_report.json")))
    assert rep["transplantation"]["verfahren"] == "omp" and len(rep["schichten_entfernt"]) == 1
    notice0 = open(os.path.join(mdir, "NOTICE"), encoding="utf-8").read()
    assert "winzig-qwen3" in notice0 and "wird danach weitertrainiert" in notice0, notice0
    assert "liegt als `DONOR_LICENSE` bei" in notice0 and "`LICENSE`" not in notice0, notice0
    ev = json.load(open(os.path.join(r0, "working", "out", "init_eval.json")))
    assert ev["qualitaet"]["status"] in ("ok", "warnung") and ev["qualitaet"]["verhaeltnis"] > 0, ev["qualitaet"]
    for kind in ("ergebnis", "original"):
        b = ev["messung"][kind]["bpb"]
        assert set(b) == {"DE", "EN", "Code"} and all(np.isfinite(v["bpb"]) and v["bpb"] > 0 for v in b.values()), b
        assert len(ev["messung"][kind]["proben"]) == len(R.PROMPTS)
    assert ev["messung"]["original"]["n_layers"] == 4 and ev["messung"]["ergebnis"]["n_layers"] == 3
    assert ev["texte"]["DE"]["quellen"] == ["de_hq", "de_web"] and ev["kalibrier_token"] <= 3072
    # Kalibrierung: alle drei Sprachen kommen ins Budget (Stücke abwechselnd)
    assert {f.split("_")[1] for f in rep["kalibrierung"]["dateien"]} >= {"DE.txt", "EN.txt", "Code.txt"}
    for s in ("Hilfsmodell für OMP:", "Spender-Werkzeug fertig", "Bits pro Byte", "INIT-STATUS: fertig"):
        assert s in log0, s
    assert os.path.exists(os.path.join(r0, "working", "job.log"))
    assert not os.path.exists(os.path.join(r0, "tmp", "donor_out"))  # float32-Zwischenstand aufgeräumt
    _STATE["zeiten"] = {"init": t_init}

    # ---- Heil-Sitzung 1: Startgewichte aus aqua-donor-init, Einfrierphase, Abbruch am Zeitbudget
    r1 = os.path.join(base, "heal1")
    inp1 = os.path.join(r1, "input")
    _fake_inputs(inp1, tok)
    # dieselben Daten doppelt angehängt: einmal als Symlink (gleicher echter Ordner), einmal als Kopie
    os.symlink(os.path.join(inp1, "kern-data-a"), os.path.join(inp1, "zz-kopie-a"))
    shutil.copytree(os.path.join(inp1, "kern-data-b"), os.path.join(inp1, "zz-kopie-b"))
    shutil.copytree(os.path.join(r0, "working", "out"), os.path.join(inp1, R.INIT_SLUG, "out"))
    s1 = _localize(R.build_heal(os.path.join(base, "heal1.py"), train_json=TINY_HEAL, time_budget_s=150,
                                required=REQUIRED), r1)
    rc, log1, t1 = _run(s1, r1)
    assert rc == 0, log1[-6000:]
    out1 = os.path.join(r1, "working", "out")
    for s in ("Startgewichte:", "AdamW-Momente auto: mit float32", "-> float32", "Einfrierphase: Schritte 0..2",
              "Einfrierphase beendet nach Schritt 3", "Zeitbudget erreicht", "Speichern: Gewichte float32",
              "Übergehe doppelte Datenquelle", "Shards in", "Datenkernel: 2 (dazu 2 doppelt angehängte übergangen)",
              "gleich: 3 aus Datenkerneln, 1 aus Modellordnern",
              "Kompiliere Trainingsschritt der Einfrierphase", "Kompiliere Trainingsschritt für alle Gewichte",
              "Speicher Gerät 0", "Checkpoint-Zwischenablage", "neuer Checkpoint per umbenennen"):
        assert s in log1, (s, log1[-4000:])
    man1 = json.load(open(os.path.join(r1, "tmp", "data", "manifest.json")))
    assert len(man1["shards"]) == 8 and all(not s["file"].startswith("q") for s in man1["shards"]), man1
    notice1 = open(os.path.join(out1, "model", "NOTICE"), encoding="utf-8").read()
    assert "wurde danach weitertrainiert" in notice1 and "`DONOR_LICENSE`" in notice1, notice1
    m1 = json.load(open(os.path.join(out1, "checkpoint", "meta.json")))
    assert m1["step"] > 4 and m1["params_file"] == os.path.join("..", "model", "params.npz"), m1.get("step")
    assert m1["train"]["extra"]["adam_moments_dtype"] == "float32" and not m1["opt_saved"]
    assert sorted(os.listdir(os.path.join(out1, "model"))) == ["DONOR_LICENSE", "NOTICE", "config.json",
                                                                "donor_report.json", "params.npz", "tokenizer.json"]
    rows1 = [r for r in _metrics(out1) if "loss" in r]
    assert [r["step"] for r in rows1] == list(range(1, m1["step"] + 1))
    assert all(r["lrs"]["block"] == 0 and r["lrs"]["norm"] == 0 and r["lrs"]["embed"] > 0 for r in rows1[:3])
    assert rows1[3]["lrs"]["block"] > 0 and abs(rows1[-1]["lrs"]["block"] - 1e-3) < 1e-9, rows1[3]["lrs"]
    _STATE["zeiten"]["heil1"] = t1

    # ---- Heil-Sitzung 2: wie Kaggle mit Sitzung 1 als weiterer Quelle, TOTAL_TOKENS=auto
    r2 = os.path.join(base, "heal2")
    inp2 = os.path.join(r2, "input")
    shutil.copytree(inp1, inp2)
    shutil.copytree(out1, os.path.join(inp2, "aqua-heal-1", "out"))
    # wie nach Speichermangel mit float32 in Sitzung 1: die Vorsitzung lief mit bf16-Momenten
    mp1 = os.path.join(inp2, "aqua-heal-1", "out", "checkpoint", "meta.json")
    meta1 = json.load(open(mp1))
    meta1["train"]["extra"]["adam_moments_dtype"] = "bfloat16"
    save_json(meta1, mp1)
    s2 = _localize(R.build_heal(os.path.join(base, "heal2.py"), total="auto", train_json=TINY_HEAL,
                                time_budget_s=900 + 25, required=REQUIRED, session=2), r2)
    rc, log2, t2 = _run(s2, r2)
    assert rc == 0, log2[-6000:]
    out2 = os.path.join(r2, "working", "out")
    for s in ("Fortsetzen von", "Auto-Länge:", "Optimierer neu initialisiert", "Fertiges Modell gespeichert",
              "die vorige Sitzung lief mit bfloat16", "Datenkernel: 2 (dazu 2 doppelt angehängte übergangen)",
              "gleich: 4 aus Datenkerneln, 3 aus Modellordnern"):
        assert s in log2, (s, log2[-4000:])
    assert "Kompiliere Trainingsschritt der Einfrierphase" not in log2 and "WARNUNG: der Checkpoint" not in log2
    m2 = json.load(open(os.path.join(out2, "checkpoint", "meta.json")))
    assert m2["train"]["extra"]["adam_moments_dtype"] == "bfloat16", m2["train"]["extra"]
    assert m2["step"] == m2["total_steps"] > m1["step"], (m2["step"], m2["total_steps"], m1["step"])
    rows = [r for r in _metrics(out2) if "loss" in r]
    assert [r["step"] for r in rows] == list(range(1, m2["step"] + 1)), [r["step"] for r in rows][:5]
    # Abfall in dieser Sitzung: Lernrate fällt bis zum letzten Schritt Richtung 10 % (min_lr_frac)
    blk = [r["lrs"]["block"] for r in rows]
    assert 0.1e-3 - 1e-12 <= blk[-1] < 0.4e-3 and blk[-1] < blk[-2] < blk[-3], blk[-5:]
    assert rows[-1]["lrs"]["embed"] < 0.4e-2, rows[-1]["lrs"]
    assert rows[m1["step"]]["lrs"]["block"] < 1e-3  # Wiederaufwärmen nach dem Fortsetzen
    assert rows[-1]["loss"] < rows[0]["loss"], (rows[0]["loss"], rows[-1]["loss"])
    mdir2 = os.path.join(out2, "model")
    for f in ("config.json", "params.npz", "tokenizer.json", "DONOR_LICENSE", "NOTICE", "donor_report.json"):
        assert os.path.exists(os.path.join(mdir2, f)), f
    from kern.model_torch import load_model
    model, mcfg = load_model(mdir2, device="cpu")
    assert mcfg.n_layers == 3 and mcfg.vocab_size == tok.vocab_size
    from kern.model_torch import _to_float32
    with np.load(os.path.join(mdir, "params.npz")) as z0, np.load(os.path.join(mdir2, "params.npz")) as z2:
        for k in ("embed", "lm_head", "layers/wq", "layers/w_down"):  # alle Gruppen haben gelernt
            a, b = _to_float32(z0[k]), _to_float32(z2[k])
            assert a.shape == b.shape and not np.array_equal(a, b), k
    _STATE["zeiten"]["heil2"] = t2
    print(f"  Init {t_init:.0f} s, Heilen 1: {m1['step']} Schritte in {t1:.0f} s, Heilen 2 (auto): bis Schritt "
          f"{m2['step']} in {t2:.0f} s; Verlust {rows[0]['loss']:.3f} -> {rows[-1]['loss']:.3f}")


def test_heal_job_input_checks():
    """Der Heil-Job bricht vor dem Training ab: Sitzung 2 ohne Checkpoint der Vorsitzung (Code 5, statt still beim
    Startmodell neu zu beginnen) und ein Startmodell mit anderem Tokenizer bei gleicher Größe (Code 2)."""
    if os.environ.get("KERN_HEAL_UNIT_ONLY") == "1":
        print("  übersprungen (KERN_HEAL_UNIT_ONLY=1)")
        return
    tok = _tok()
    base = os.path.join(_TMP, "checks")
    cfg = ModelConfig(vocab_size=tok.vocab_size, d_model=64, n_layers=3, n_heads=4, n_kv_heads=2, head_dim=16,
                      ffn_dim=128, max_seq_len=256)

    def setup(root, tok_json=None):
        inp = os.path.join(root, "input")
        _fake_inputs(inp, tok, n_tokens=3000)
        md = os.path.join(inp, R.INIT_SLUG, "out", "model")  # ohne params.npz: Abbruch kommt vorher
        os.makedirs(md)
        save_json(cfg.to_dict(), os.path.join(md, "config.json"))
        if tok_json is None:
            shutil.copy(ASSET_TOK, os.path.join(md, "tokenizer.json"))
        else:
            with open(os.path.join(md, "tokenizer.json"), "w", encoding="utf-8") as f:
                json.dump(tok_json, f)

    r = os.path.join(base, "ohne_checkpoint")
    setup(r)
    s = _localize(R.build_heal(os.path.join(base, "h2.py"), train_json=TINY_HEAL, required=REQUIRED, session=2), r)
    rc, log, _ = _run(s, r, timeout=600)
    assert rc == 5 and "setzt am Checkpoint von aqua-heal-1 fort, gefunden wurde keiner" in log, (rc, log[-3000:])
    assert "Kompiliere" not in log and not os.path.exists(os.path.join(r, "working", "out", "model"))
    # anderer Tokenizer gleicher Größe: die letzten beiden Merges vertauscht (zwei Token tauschen ihre IDs)
    d = json.load(open(ASSET_TOK, encoding="utf-8"))
    d["merges"][-2], d["merges"][-1] = d["merges"][-1], d["merges"][-2]
    r = os.path.join(base, "tokenizer")
    setup(r, d)
    s = _localize(R.build_heal(os.path.join(base, "h1.py"), train_json=TINY_HEAL, required=REQUIRED), r)
    rc, log, _ = _run(s, r, timeout=600)
    assert rc == 2 and "weicht von dem der Datenkernel" in log, (rc, log[-3000:])
    assert "Kompiliere" not in log


# ---------------------------------------------------------------------------- Wächter des Heil-Jobs
# Ersatz für kern/train.py (FAKE_MODE): "hang" bleibt sofort hängen, "save" beim Speichern (neuer Stand fertig in
# der Zwischenablage, halbe Kopie in checkpoint.new), "chatty" redet endlos, "report" endet gleich, "crash" stürzt
# nach dem Speichern ab, "crash_early" davor
FAKE_TRAINER = '''import json, os, sys, time

import numpy as np

args = dict(zip(sys.argv[1::2], sys.argv[2::2]))
mode, out, tj = os.environ["FAKE_MODE"], args["--out"], json.loads(args["--train-json"])
print("FAKE Argumente", json.dumps(args), flush=True)
if mode == "report":
    sys.exit(0)
if mode == "crash_early":
    sys.exit(1)
if mode != "hang":
    with open(os.path.join(tj["init_from"], "config.json")) as f:
        model = json.load(f)


def ckpt(d, step, complete=True):
    os.makedirs(d, exist_ok=True)
    np.savez(os.path.join(d, "params.npz"), embed=np.full(4, step, np.float32))
    if complete:  # meta.json zuletzt: erst damit gilt der Stand als vollständig
        with open(os.path.join(d, "meta.json"), "w") as f:
            json.dump({"step": step, "model": model, "train": tj}, f)


if mode != "hang":
    ckpt(os.path.join(out, "checkpoint"), 1)
if mode == "save":
    ckpt(os.path.join(tj["extra"]["ckpt_tmp_dir"], "checkpoint.tmp"), 2)
    ckpt(os.path.join(out, "checkpoint.new"), 2, complete=False)
    print("FAKE speichert", flush=True)
if mode == "crash":
    raise RuntimeError("FAKE Absturz (z. B. TPU-Fehler)")
while True:
    if mode == "chatty":
        print("FAKE Schritt", flush=True)
    time.sleep(0.5 if mode == "chatty" else 3600)
'''


def _with_trainer(script, root, code):
    """Im lokalisierten Skript kern/train.py (im entpackten Paket unter root) durch code ersetzen."""
    fake = os.path.join(root, "fake_train.py")
    with open(fake, "w", encoding="utf-8") as f:
        f.write(code)
    with open(script, encoding="utf-8") as f:
        src = f.read()
    marker = "# ---------------------------------------------------------------- Job\n"
    assert src.count(marker) == 1 and f'_SRC = "{root}' in src  # Paket wird unter root entpackt, nie im Repo
    src = src.replace(marker, marker + "import shutil as _sh\n"
                      f"_sh.copyfile({fake!r}, os.path.join(_SRC, 'kern', 'train.py'))\n")
    with open(script, "w", encoding="utf-8") as f:
        f.write(src)
    return script


def test_e2e_heal_watchdog():
    if os.environ.get("KERN_HEAL_UNIT_ONLY") == "1":
        print("  übersprungen (KERN_HEAL_UNIT_ONLY=1)")
        return
    tok = _tok()
    base = os.path.join(_TMP, "watchdog")
    cfg = ModelConfig(vocab_size=tok.vocab_size, d_model=64, n_layers=3, n_heads=4, n_kv_heads=2, head_dim=16,
                      ffn_dim=128, max_seq_len=256)

    def session(name, mode, prev_out="", **build):
        r = os.path.join(base, name)
        inp = os.path.join(r, "input")
        _fake_inputs(inp, tok, n_tokens=3000)
        md = os.path.join(inp, R.INIT_SLUG, "out", "model")
        os.makedirs(md)
        save_json(cfg.to_dict(), os.path.join(md, "config.json"))
        shutil.copy(ASSET_TOK, os.path.join(md, "tokenizer.json"))
        with open(os.path.join(md, "DONOR_LICENSE"), "w") as f:
            f.write("Test-Lizenztext\n")
        if prev_out:
            shutil.copytree(prev_out, os.path.join(inp, "aqua-heal-1", "out"))
        script = R.build_heal(os.path.join(base, name + ".py"), train_json=TINY_HEAL, required=REQUIRED, **build)
        rc, log, _ = _run(_with_trainer(_localize(script, r), r, FAKE_TRAINER), r, timeout=600,
                          extra_env={"FAKE_MODE": mode})
        return rc, log, os.path.join(r, "working", "out")

    # Hänger vor dem ersten Speichern: nichts zum Fortsetzen -> Code 7
    rc, log, out = session("haengt", "hang", idle_limit_s=10)
    assert rc == 7 and "WÄCHTER: seit" in log and "kein fortsetzbarer Checkpoint" in log, (rc, log[-3000:])
    assert not os.path.exists(os.path.join(out, "checkpoint"))
    # Hänger beim Speichern: der neueste vollständige Stand (aus /kaggle/tmp) liegt danach in out/checkpoint,
    # die Gewichte wie am Sitzungsende in out/model (mit Lizenz) -> Code 0
    rc, log, out = session("speichern", "save", idle_limit_s=10)
    assert rc == 0 and "FAKE speichert" in log and "Checkpoint bei Schritt 2" in log, (rc, log[-3000:])
    assert sorted(os.listdir(out)) == ["checkpoint", "model", "tokenizer.json"], os.listdir(out)
    meta = json.load(open(os.path.join(out, "checkpoint", "meta.json")))
    assert meta["step"] == 2 and meta["params_file"] == os.path.join("..", "model", "params.npz"), meta
    with np.load(os.path.join(out, "model", "params.npz")) as z:
        assert z["embed"][0] == 2
    assert sorted(os.listdir(os.path.join(out, "model"))) == ["DONOR_LICENSE", "config.json", "params.npz",
                                                              "tokenizer.json"]
    # Sitzung 2 setzt am geretteten Stand fort
    rc, log, _ = session("fortsetzen", "report", prev_out=out, session=2)
    resume = os.path.join(base, "fortsetzen", "input", "aqua-heal-1", "out", "checkpoint")
    assert rc == 0 and f"Fortsetzen von {resume} 2" in log and "WARNUNG: der Checkpoint" not in log, log[-3000:]
    assert f'"--resume": "{resume}"' in log, log[-3000:]
    # Absturz nach dem Speichern (kein Wächter): Stand gesichert, out/model vorhanden, Code 0 mit Fehlermeldung
    rc, log, out = session("absturz", "crash")
    assert rc == 0 and "FEHLER: Der Trainer brach mit Code 1 ab" in log and "Schritt 1" in log, (rc, log[-3000:])
    assert os.path.exists(os.path.join(out, "model", "params.npz"))
    # Absturz vor dem ersten Speichern: nichts zu retten, der Fehlercode bleibt
    rc, log, out = session("absturz_frueh", "crash_early")
    assert rc == 1 and "ist gesichert" not in log, (rc, log[-3000:])
    # endlose Ausgabe: die Frist (Zeitbudget + Reserve) beendet den Trainer
    rc, log, out = session("frist", "chatty", time_budget_s=1, margin_s=40)
    assert rc == 0 and "WÄCHTER: Frist erreicht" in log and "FAKE Schritt" in log, (rc, log[-3000:])
    assert "Checkpoint bei Schritt 1" in log, log[-3000:]


# ---------------------------------------------------------------------------- Optional: Init-Job mit Qwen3-0.6B-Base
def test_e2e_init_qwen3_06b():
    if os.environ.get("KERN_HEAL_06B") != "1":
        print("  übersprungen (KERN_HEAL_06B=1 setzen)")
        return
    tok = _tok()
    donor_base = os.environ.get("KERN_DONOR_DIR") or os.path.join(tempfile.gettempdir(), "kern_donor")
    helper = os.environ.get("KERN_DONOR_HELPER") or os.path.join(donor_base, "helper")
    assert all(os.path.exists(os.path.join(helper, f)) for f in ("config.json", "params.npz", "tokenizer.json")), \
        f"Hilfsmodell fehlt: {helper} (KERN_DONOR_HELPER)"
    root = os.path.join(_TMP, "e2e06b")
    inp = os.path.join(root, "input")
    # Daten: echte Texte (Repo; Englisch aus dem fineweb-Zwischenspeicher von test_donor, falls vorhanden)
    t = dict(_texts())
    en_cache = os.path.join(donor_base, "texte", "en_fineweb_edu.txt")
    if os.path.exists(en_cache):
        t["EN"] = [p for p in open(en_cache, encoding="utf-8").read().split("\n\n") if len(p) > 200]
    # jedes Dokument einmal, je Domäne zwei Shards: Kalibrierung (Anfang des ersten) und Messung (Ende des
    # letzten) sehen verschiedene Texte
    half = len(t["DE"]) // 2
    _data_kernel(os.path.join(inp, "kern-data-en"), {"en": t["EN"]}, tok, None, shards=2)
    _data_kernel(os.path.join(inp, "kern-data-de"), {"de_web": t["DE"][:half], "de_hq": t["DE"][half:]}, tok, None,
                 shards=2)
    _data_kernel(os.path.join(inp, "kern-data-code"), {"code": t["Code"]}, tok, None, shards=2)
    hdst = os.path.join(inp, "kern-pretrain-2", "out", "model")
    os.makedirs(hdst)
    for f in ("config.json", "params.npz", "tokenizer.json"):
        os.symlink(os.path.join(helper, f), os.path.join(hdst, f))
    # wie auf Kaggle (4 von 36 -> hier 4 von 28 Schichten weg), nur die Gram-Matrix kleiner (float16, 15-GB-Rechner)
    sets = {"REPO": "Qwen/Qwen3-0.6B-Base", "KEEP": "24", "OMP_GRAM_GB": os.environ.get("KERN_DONOR_OMP_GRAM_GB", "3")}
    if os.environ.get("KERN_HEAL_CALIB_TOKENS"):
        sets["CALIB_MAX_TOKENS"] = os.environ["KERN_HEAL_CALIB_TOKENS"]
    local = os.path.join(donor_base, "qwen3-0.6b-base")
    if os.environ.get("KERN_HEAL_06B_DOWNLOAD") == "1":
        print("  Spender wird wie auf Kaggle von huggingface.co geladen (KERN_HEAL_06B_DOWNLOAD=1)")
    elif os.path.exists(os.path.join(local, "model.safetensors")):  # vorhandener Download: nicht erneut laden
        dl = os.path.join(root, "tmp", "donor", "Qwen--Qwen3-0.6B-Base")
        os.makedirs(dl)
        for f in os.listdir(local):
            os.symlink(os.path.join(local, f), os.path.join(dl, f))
        sets["DOWNLOAD"] = "0"
    script = _localize(R.build_init(os.path.join(root, "init06b.py"), **sets), root)
    rc, log, secs = _run(script, root, timeout=7200)
    assert rc == 0, log[-6000:]
    ev = json.load(open(os.path.join(root, "working", "out", "init_eval.json")))
    mdir = os.path.join(root, "working", "out", "model")
    print("\n".join(l for l in log.splitlines() if "Probe " in l or l.startswith("  ") and "  Mittel" in l
                    or re.match(r"^\s+(ergebnis|original)\s", l)))
    print(f"  Laufzeit {secs:.0f} s; Abschnitte {ev['sekunden']}; RAM {ev['speicher_gb']}; "
          f"params.npz {os.path.getsize(os.path.join(mdir, 'params.npz')) / 1e9:.2f} GB")
    out = os.environ.get("KERN_HEAL_06B_RESULT")
    if out:
        shutil.copyfile(os.path.join(root, "working", "out", "init_eval.json"), out)
    b = ev["messung"]["ergebnis"]["bpb"]
    assert all(np.isfinite(v["bpb"]) for v in b.values()) and ev["behalten"] and len(ev["entfernt"]) == 4


if __name__ == "__main__":
    t0 = time.time()
    failed = 0
    try:
        for name, fn in list(globals().items()):
            if name.startswith("test_") and callable(fn):
                print(f"[{name}]", flush=True)
                t1 = time.time()
                try:
                    fn()
                    print(f"ok {name} ({time.time() - t1:.1f} s)", flush=True)
                except Exception:  # alle Tests laufen lassen, Fehler am Ende zählen
                    failed += 1
                    import traceback
                    traceback.print_exc()
                    print(f"FEHLER {name}", flush=True)
    finally:
        if os.environ.get("KERN_HEAL_KEEP") == "1":
            print("Testordner:", _TMP)
        _cleanup()
    print(f"{'Alle Tests bestanden' if not failed else f'{failed} Test(s) fehlgeschlagen'} ({time.time() - t0:.0f} s)")
    sys.exit(1 if failed else 0)
