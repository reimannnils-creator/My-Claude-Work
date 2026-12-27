# Kaggle-TPU-Job (v5e-8): Kern mit JAX vortrainieren (oder fortsetzen). Max. 9 h pro Sitzung.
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
T_START = time.time()
# Passendes libtpu für JAX 0.11 (das Image bringt ein zu altes mit; dann fiele JAX still auf die CPU zurück)
r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "libtpu==0.0.44.1"], capture_output=True, text=True)
print("libtpu:", r.returncode, r.stderr[-300:], flush=True)
import jax
print("Geräte:", jax.devices(), flush=True)
if jax.devices()[0].platform != "tpu" and not os.environ.get("KERN_ALLOW_CPU"):
    print("FEHLER: keine TPU zugeteilt - Abbruch", flush=True)
    sys.exit(4)

WORK = "/kaggle/working"
TMP = "/kaggle/tmp"
DATA = os.path.join(TMP, "data")
os.makedirs(DATA, exist_ok=True)
OUT = os.path.join(WORK, "out")
shards, dom = [], {}
for man in sorted(glob.glob("/kaggle/input/**/data/manifest.json", recursive=True)):
    d = os.path.dirname(man)
    for s in json.load(open(man))["shards"]:
        dst = os.path.join(DATA, s["file"])
        if not os.path.exists(dst):
            os.symlink(os.path.join(d, s["file"]), dst)
        shards.append(s)
        dom[s["domain"]] = dom.get(s["domain"], 0) + s["tokens"]
json.dump({"shards": shards, "domains": dom}, open(os.path.join(DATA, "manifest.json"), "w"), indent=1)
print("Daten:", {k: f"{v / 1e9:.2f}B" for k, v in dom.items()}, flush=True)
REQUIRED = json.loads('''{{REQUIRED_DOMAINS}}''')
missing = [d for d in REQUIRED if dom.get(d, 0) <= 0]
if missing:
    print("FEHLER: Pflicht-Domänen fehlen:", missing, flush=True)
    sys.exit(2)
tok = sorted(glob.glob("/kaggle/input/**/data/tokenizer.json", recursive=True))[0]

resume = ""
# Ein checkpoint/-Ordner ohne meta.json ist unvollständig: laut abbrechen statt still von vorn zu beginnen
broken = [d for d in sorted(glob.glob("/kaggle/input/**/out/checkpoint", recursive=True))
          if os.path.isdir(d) and not os.path.exists(os.path.join(d, "meta.json"))]
if broken:
    print("FEHLER: Checkpoint ohne meta.json (unvollständig):", broken, flush=True)
    sys.exit(5)
# checkpoint.new/.tmp/.old mit meta.json (wird zuletzt geschrieben) sind vollständig; sie bleiben nur bei einem
# unterbrochenen Tausch liegen. Bei gleichem Schritt gewinnt checkpoint/.
prev = sorted(sum((glob.glob(f"/kaggle/input/**/out/{n}/meta.json", recursive=True)
                   for n in ("checkpoint", "checkpoint.new", "checkpoint.tmp", "checkpoint.old")), []))
TJ0 = json.loads('''{{TRAIN_JSON}}''')
if prev and TJ0.get("init_from"):
    # Heilen eines Startmodells: nur Checkpoints desselben Modells fortsetzen (andere Eingaben, z. B. ein
    # Hilfsmodell mit eigenem Checkpoint, dürfen nicht als Fortsetzung gelten)
    ih = [TJ0["init_from"]] if os.path.exists(TJ0["init_from"]) else sorted(glob.glob(TJ0["init_from"], recursive=True))
    icfg = None
    for h in ih[:1]:
        d0 = os.path.dirname(h) if h.endswith((".json", ".npz")) else h
        if os.path.exists(os.path.join(d0, "config.json")):
            icfg = json.load(open(os.path.join(d0, "config.json")))
    if icfg is not None:
        keys = ("vocab_size", "d_model", "n_layers", "n_heads", "n_kv_heads", "head_dim", "ffn_dim")
        same = [m for m in prev if all(json.load(open(m)).get("model", {}).get(k) == icfg.get(k) for k in keys)]
        for m in sorted(set(prev) - set(same)):
            print("Übergehe Checkpoint eines anderen Modells:", m, flush=True)
        prev = same
if prev:
    best = max(prev, key=lambda m: (json.load(open(m))["step"], os.path.basename(os.path.dirname(m)) == "checkpoint"))
    resume = os.path.dirname(best)
    if os.path.basename(resume) != "checkpoint":
        print("WARNUNG: unterbrochener Checkpoint-Tausch - setze fort aus", resume, flush=True)
    os.makedirs(OUT, exist_ok=True)
    for f in ("run_config.json", "metrics.jsonl"):
        p = os.path.join(os.path.dirname(resume), f)
        if os.path.exists(p):
            shutil.copy(p, os.path.join(OUT, f))
    print("Fortsetzen von", resume, json.load(open(best))["step"], flush=True)

TJ = json.loads('''{{TRAIN_JSON}}''')
TJ["time_budget_s"] = float("{{TIME_BUDGET_S}}") - (time.time() - T_START)
TOTAL = "{{TOTAL_TOKENS}}"
# Auto-Länge: "auto" = so viele Token, dass das Training (inkl. Abfall) in diesem Zeitbudget endet.
if TOTAL.startswith("auto"):
    if not resume:
        raise SystemExit("TOTAL_TOKENS=auto braucht einen Checkpoint (Fortsetzung)")
    m = json.load(open(os.path.join(resume, "meta.json")))
    seen = float(m["tokens_seen"])
    tps = float(m.get("session_tokens", seen)) / max(1.0, float(m.get("elapsed_s", 1.0)))  # konservativ (inkl. Kompilieren)
    margin = 0.93
    TOTAL = str(int(seen + tps * (TJ["time_budget_s"] - 900) * margin))  # ~15 min für Start, Kompilieren, Speichern
    print(f"Auto-Länge: bisher {seen / 1e9:.3f} Mrd. Token mit {tps / 1e3:.1f}k Tok/s -> Ziel {float(TOTAL) / 1e9:.3f} Mrd.", flush=True)
    # Langer Lauf (viele Sitzungen in der stabilen Phase): Abfall und Abkühlmischung über genau diese letzte Sitzung legen,
    # statt mitten in einen schon "vergangenen" Abfall zu springen.
    tot = float(TOTAL)
    rest = max(0.0, (tot - seen) / tot)
    if seen > (1.0 - float(TJ.get("decay_frac", 0.4))) * tot:
        TJ["decay_frac"] = rest
        print(f"Abfall über diese Sitzung: decay_frac={rest:.3f}", flush=True)
    ex = TJ.setdefault("extra", {})
    if seen > (1.0 - float(ex.get("anneal_frac", TJ.get("decay_frac", 0.4)))) * tot:
        ex["anneal_frac"] = rest
        print(f"Abkühlmischung über diese Sitzung: anneal_frac={rest:.3f}", flush=True)
# Startgewichte (z. B. aus Spendergewichten zusammengesetztes Modell): init_from darf ein Glob-Muster unter
# /kaggle/input sein; die Modellkonfiguration kommt dann aus dessen config.json (PRESET "auto" = kein Preset).
if TJ.get("init_from") and not os.path.exists(TJ["init_from"]):
    hits = sorted(glob.glob(TJ["init_from"], recursive=True))
    if not hits and not resume:
        raise SystemExit(f"init_from nicht gefunden: {TJ['init_from']}")
    if hits:
        TJ["init_from"] = os.path.dirname(hits[0]) if hits[0].endswith((".json", ".npz")) else hits[0]
        print("Startgewichte:", TJ["init_from"], flush=True)
ex = TJ.setdefault("extra", {})
if ex.get("ckpt_params_only") and not ex.get("ckpt_tmp_dir"):
    ex["ckpt_tmp_dir"] = os.path.join(TMP, "ckpt_tmp")  # nie zwei Checkpoints gleichzeitig in /kaggle/working
    os.makedirs(ex["ckpt_tmp_dir"], exist_ok=True)
PRESET = "{{PRESET}}"
PRESET_ARGS = [] if PRESET in ("", "auto") else ["--preset", PRESET]
env = dict(os.environ, PYTHONPATH=SRC, LIBTPU_INIT_ARGS="--xla_tpu_scoped_vmem_limit_kib=65536")
micro0 = int(TJ.get("micro_batch_seqs", 32))
gbs = int(TJ.get("global_batch_seqs", 256))
ndev = jax.device_count()
# Bei Speichermangel halbieren bis hinunter zu 1 Sequenz je Chip (Vielfaches der Chipzahl, teilt den Batch)
micros, m = [], micro0
while m >= ndev:
    if m % ndev == 0 and gbs % m == 0:
        micros.append(m)
    m //= 2
if not micros:
    micros = [ndev]
print("Mikro-Batch-Stufen:", micros, flush=True)
rc = 1
for micro in micros:
    TJ["micro_batch_seqs"] = micro
    TJ["time_budget_s"] = float("{{TIME_BUDGET_S}}") - (time.time() - T_START)
    cmd = [sys.executable, "-m", "kern.train"] + PRESET_ARGS + ["--data", DATA, "--out", OUT, "--tokenizer", tok,
           "--mixture", '''{{MIXTURE}}''', "--anneal-mixture", '''{{ANNEAL}}''', "--total-tokens", TOTAL,
           "--train-json", json.dumps(TJ), "--prompts", '''{{PROMPTS}}''']
    if resume:
        cmd += ["--resume", resume]
    print(f"Start mit micro_batch_seqs={micro}:", " ".join(cmd), flush=True)
    p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
    oom = False
    for line in p.stdout:
        if "RESOURCE_EXHAUSTED" in line or "Out of memory" in line or "out of memory" in line:
            oom = True
        print(line.rstrip(), flush=True)
    rc = p.wait()
    print("Rückgabecode", rc, flush=True)
    if rc == 0 or not oom:
        break
    print("Speicher zu knapp - nächster Versuch mit halbem Mikro-Batch", flush=True)
if os.path.isdir(OUT):
    shutil.copy(tok, os.path.join(OUT, "tokenizer.json"))
sys.exit(rc)
