# Kaggle-GPU-Job (2x T4): Kern vortrainieren (oder fortsetzen) mit torchrun.
import glob, json, os, shutil, subprocess, sys, time
import builtins as _bi
os.makedirs("/kaggle/working", exist_ok=True)
_LOGF = open("/kaggle/working/job.log", "a", buffering=1)
_orig_print = _bi.print
def print(*a, **k):  # noqa: A001 - Ausgabe zusätzlich in job.log
    k2 = {kk: v for kk, v in k.items() if kk not in ("file", "flush")}
    _orig_print(*a, **k)
    try:
        _orig_print(*a, file=_LOGF, **k2)
    except Exception:
        pass

SRC = _SRC
WORK = "/kaggle/working"
TMP = "/kaggle/tmp"
DATA = os.path.join(TMP, "data")
os.makedirs(DATA, exist_ok=True)
OUT = os.path.join(WORK, "out")

# ---------------------------------------------------------------- Datensätze zusammenführen (Symlinks)
shards = []
for i, man in enumerate(sorted(glob.glob("/kaggle/input/**/data/manifest.json", recursive=True))):
    d = os.path.dirname(man)
    m = json.load(open(man))
    for s in m["shards"]:
        src = os.path.join(d, s["file"])
        name = s["file"]
        if os.path.lexists(os.path.join(DATA, name)) and os.readlink(os.path.join(DATA, name)) != src:
            name = f"q{i}_{name}"  # gleicher Dateiname in zwei Datenkerneln: beide behalten
        if not os.path.lexists(os.path.join(DATA, name)):
            os.symlink(src, os.path.join(DATA, name))
        shards.append(dict(s, file=name))
    print("Daten:", d, m["domains"], flush=True)
dom = {}
for s in shards:
    dom[s["domain"]] = dom.get(s["domain"], 0) + s["tokens"]
json.dump({"shards": shards, "domains": dom}, open(os.path.join(DATA, "manifest.json"), "w"), indent=1)
print("Zusammen:", {k: f"{v/1e9:.2f}B" for k, v in dom.items()}, flush=True)
tok = sorted(glob.glob("/kaggle/input/**/data/tokenizer.json", recursive=True))[0]

# ---------------------------------------------------------------- Fortsetzen?
resume = ""
prev = sorted(glob.glob("/kaggle/input/**/out/checkpoint/meta.json", recursive=True))
if prev:
    best = max(prev, key=lambda m: json.load(open(m))["step"])  # weitester Checkpoint
    src_ckpt = os.path.dirname(best)
    # Checkpoint nach /kaggle/working kopieren (Eingaben sind schreibgeschützt; Lauf schreibt dort weiter)
    os.makedirs(OUT, exist_ok=True)
    for f in ("run_config.json", "metrics.jsonl"):
        p = os.path.join(os.path.dirname(src_ckpt), f)
        if os.path.exists(p):
            shutil.copy(p, os.path.join(OUT, f))
    resume = src_ckpt
    print("Fortsetzen von", resume, json.load(open(best))["step"], flush=True)

PRESET = "{{PRESET}}"
TOTAL = "{{TOTAL_TOKENS}}"
TJ = json.loads('''{{TRAIN_JSON}}''')
MJ = '''{{MODEL_JSON}}'''
MIX = '''{{MIXTURE}}'''
ANNEAL = '''{{ANNEAL}}'''
PROMPTS = '''{{PROMPTS}}'''
REQUIRED = json.loads('''{{REQUIRED_DOMAINS}}''')
T_START = time.time()
TJ["time_budget_s"] = float("{{TIME_BUDGET_S}}")
NGPU = max(1, int(subprocess.run("nvidia-smi -L | wc -l", shell=True, capture_output=True, text=True).stdout.strip() or 1))
env = dict(os.environ, PYTHONPATH=SRC, OMP_NUM_THREADS="2", PYTORCH_CUDA_ALLOC_CONF="expandable_segments:True")

missing = [d for d in REQUIRED if dom.get(d, 0) <= 0]
if missing:
    print("FEHLER: Pflicht-Domänen fehlen:", missing, "- Abbruch (keine Daten verschwenden)", flush=True)
    sys.exit(2)

# ---------------------------------------------------------------- Selbstabstimmung (Mikro-Batch, Checkpointing, compile)
os.makedirs(OUT, exist_ok=True)
tune_file = os.path.join(OUT, "autotune.json")
prev_tune = sorted(glob.glob("/kaggle/input/**/out/autotune.json", recursive=True))
if prev_tune:
    shutil.copy(prev_tune[-1], tune_file)
if os.path.exists(tune_file):
    best = json.load(open(tune_file))
    print("Abstimmung aus voriger Sitzung:", best, flush=True)
else:
    cands = json.loads('''{{TUNE_CANDIDATES}}''')
    results = []
    for micro, remat, comp in cands:
        tj = dict(TJ, micro_batch_seqs=micro, global_batch_seqs=micro * NGPU * 2, remat=remat, warmup_steps=2,
                  log_every=1, eval_every=10 ** 9, time_budget_s=900, ckpt_every_s=10 ** 9,
                  extra=dict(TJ.get("extra", {}), compile=comp))
        pout = os.path.join(TMP, f"tune_{micro}_{remat}_{comp}")
        c = ["torchrun", "--nproc_per_node", str(NGPU), "-m", "kern.train_torch", "--preset", PRESET, "--data", DATA,
             "--out", pout, "--mixture", MIX, "--total-tokens", str(micro * NGPU * 2 * 2048 * 8), "--train-json", json.dumps(tj)]
        if MJ.strip():
            c += ["--model-json", MJ]
        t0 = time.time()
        try:
            p = subprocess.run(c, env=env, capture_output=True, text=True, timeout=1200)
            rc = p.returncode
        except subprocess.TimeoutExpired:
            rc = -1
        tps = 0.0
        mp_ = os.path.join(pout, "metrics.jsonl")
        if rc == 0 and os.path.exists(mp_):
            ms = [json.loads(l) for l in open(mp_) if '"tps"' in l]
            ms = ms[3:] if len(ms) > 4 else ms[1:]
            tps = sum(m["tps"] for m in ms) / max(1, len(ms))
        else:
            err = [l for l in ((p.stdout + p.stderr) if rc != -1 else "Zeitüberschreitung").splitlines()
                   if "Error" in l or "error" in l][-3:]
            print("  Fehler:", err, flush=True)
        print(f"Probe micro={micro} remat={remat} compile={comp}: rc={rc} {tps / 1e3:.1f}k Tok/s ({time.time() - t0:.0f}s)", flush=True)
        results.append({"micro": micro, "remat": remat, "compile": comp, "tps": tps, "rc": rc})
        shutil.rmtree(pout, ignore_errors=True)
    ok = [r for r in results if r["rc"] == 0 and r["tps"] > 0]
    if not ok:
        print("FEHLER: keine Konfiguration lief durch", results, flush=True)
        sys.exit(3)
    best = dict(max(ok, key=lambda r: r["tps"]))
    best["all"] = [dict(r) for r in results]
    json.dump(best, open(tune_file, "w"), indent=1)
    print("Gewählt:", best, flush=True)
TJ["micro_batch_seqs"] = best["micro"]
TJ["remat"] = best["remat"]
TJ.setdefault("extra", {})["compile"] = best["compile"]
TJ["time_budget_s"] = TJ["time_budget_s"] - (time.time() - T_START)  # Abstimmzeit abziehen

# Auto-Länge: "auto" = so viele Token, dass das Training (inkl. Abfall) in diesem Zeitbudget endet.
if TOTAL.startswith("auto"):
    if not resume:
        raise SystemExit("TOTAL_TOKENS=auto braucht einen Checkpoint (Fortsetzung)")
    m = json.load(open(os.path.join(resume, "meta.json")))
    seen = float(m["tokens_seen"])
    tps = seen / max(1.0, float(m.get("elapsed_s", 1.0)))  # konservativ (enthält Start/Kompilieren)
    margin = 0.94
    TOTAL = str(int(seen + tps * TJ["time_budget_s"] * margin))
    print(f"Auto-Länge: bisher {seen / 1e9:.3f} Mrd. Token mit {tps / 1e3:.1f}k Tok/s -> Ziel {float(TOTAL) / 1e9:.3f} Mrd.", flush=True)
cmd = ["torchrun", "--nproc_per_node", str(NGPU),
       "-m", "kern.train_torch", "--preset", PRESET, "--data", DATA, "--out", OUT, "--tokenizer", tok,
       "--mixture", MIX, "--total-tokens", TOTAL, "--train-json", json.dumps(TJ), "--prompts", PROMPTS]
if MJ.strip():
    cmd += ["--model-json", MJ]
if ANNEAL.strip():
    cmd += ["--anneal-mixture", ANNEAL]
if resume:
    cmd += ["--resume", resume]
print(" ".join(cmd), flush=True)
p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
for line in p.stdout:
    if "socket.cpp" in line or "errno: 97" in line:
        continue
    print(line.rstrip(), flush=True)
rc = p.wait()
print("Rückgabecode", rc, flush=True)
shutil.copy(tok, os.path.join(OUT, "tokenizer.json")) if os.path.isdir(OUT) else None
# Platz sparen: alte Checkpoint-Reste entfernen
for d in glob.glob(os.path.join(OUT, "checkpoint.*")):
    shutil.rmtree(d, ignore_errors=True)
sys.exit(rc)
