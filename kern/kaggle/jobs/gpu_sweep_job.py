# Kaggle-GPU-Job (2x T4): Durchsatz messen + Lernraten-Suche an einem kleinen Modell.
import glob, json, os, subprocess, sys, time
import multiprocessing as mp

SRC = _SRC  # aus dem Kopf (entpacktes Paket)
WORK = "/kaggle/working"
TMP = "/kaggle/tmp"
os.makedirs(TMP, exist_ok=True)
REPORT = {"bench": {}, "sweep": {}}
def save():
    json.dump(REPORT, open(os.path.join(WORK, "sweep_report.json"), "w"), indent=1)

tok = sorted(glob.glob("/kaggle/input/**/tokenizer.json", recursive=True))[0]
print("Tokenizer:", tok, flush=True)
print(subprocess.run("nvidia-smi --query-gpu=name,memory.total,power.limit --format=csv", shell=True,
                     capture_output=True, text=True).stdout, flush=True)

# ---------------------------------------------------------------- kleine Datenmischung tokenisieren
from kern import data as kd
from kern.data import iter_parquet_texts, ShardWriter, write_manifest
import unicodedata
DATA = os.path.join(TMP, "data")
PLAN = json.loads('''{{PLAN}}''')
t0 = time.time()
ctx = mp.get_context("fork")
with ctx.Pool(4, initializer=kd._init_worker, initargs=(tok,)) as pool:
    for name, dom, repo, f, budget in PLAN:
        w = ShardWriter(DATA, name, dom, shard_tokens=10**9)
        batch, jobs = [], []
        for t in iter_parquet_texts(repo, f, "text"):
            batch.append(unicodedata.normalize("NFC", t)[:100000])
            if len(batch) == 256:
                jobs.append(pool.apply_async(kd._encode_safe, (batch,))); batch = []
                if len(jobs) > 16:
                    for a in jobs.pop(0).get()[0]: w.add(a)
                if w.total >= budget: break
        for j in jobs:
            for a in j.get()[0]: w.add(a)
        write_manifest(DATA, w.close())
        print(f"{name}: {w.total/1e6:.0f}M Token ({time.time()-t0:.0f}s)", flush=True)

env = dict(os.environ, PYTHONPATH=SRC, OMP_NUM_THREADS="2")
MIX = json.dumps({"en": 0.4, "de": 0.33, "code": 0.2, "math": 0.07})

def train(tag, preset, tokens, tj, mj=None, timeout=3600):
    out = os.path.join(TMP, "runs", tag)
    cmd = ["torchrun", "--nproc_per_node", "2", "-m", "kern.train_torch", "--preset", preset, "--data", DATA,
           "--out", out, "--tokenizer", tok, "--mixture", MIX, "--total-tokens", str(tokens),
           "--train-json", json.dumps(tj)]
    if mj:
        cmd += ["--model-json", json.dumps(mj)]
    t = time.time()
    p = subprocess.run(cmd, env=env, capture_output=True, text=True, timeout=timeout)
    lines = [l for l in (p.stdout + "\n" + p.stderr).splitlines() if "socket.cpp" not in l and "errno: 97" not in l]
    for l in (lines[-60:] if p.returncode else lines[-6:]):
        print(f"  [{tag}] {l[:220]}", flush=True)
    m = [json.loads(l) for l in open(os.path.join(out, "metrics.jsonl"))] if os.path.exists(os.path.join(out, "metrics.jsonl")) else []
    steps = [x for x in m if "tps" in x]
    vals = [x for x in m if "val" in x]
    tps = sum(x["tps"] for x in steps[1:]) / max(1, len(steps[1:])) if len(steps) > 1 else 0
    return {"rc": p.returncode, "tps": tps, "mfu": steps[-1]["mfu"] if steps else 0,
            "final_loss": steps[-1]["loss"] if steps else None, "val": vals[-1]["val"] if vals else None,
            "seconds": time.time() - t, "tail": lines[-3:]}

# ---------------------------------------------------------------- 1) Durchsatz
BENCH = json.loads('''{{BENCH}}''')
for tag, preset, micro, remat, compile_ in BENCH:
    tj = {"global_batch_seqs": micro * 2 * 4, "micro_batch_seqs": micro, "warmup_steps": 5, "log_every": 2,
          "eval_every": 100000, "optimizer": "muon", "remat": remat, "extra": {"compile": compile_}}
    gb = tj["global_batch_seqs"] * 2048
    r = train("bench_" + tag, preset, gb * 12, tj, timeout=1500)
    REPORT["bench"][tag] = r; save()
    print(f"BENCH {tag}: {r['tps']/1e3:.1f}k Tok/s, MFU {r['mfu']*100:.1f}%, rc={r['rc']}", flush=True)

# ---------------------------------------------------------------- 2) Lernraten-Suche (d12)
SWEEP = json.loads('''{{SWEEP}}''')
SWEEP_TOKENS = float("{{SWEEP_TOKENS}}")
for tag, tj_extra, mj in SWEEP:
    tj = {"global_batch_seqs": 128, "micro_batch_seqs": 16, "warmup_steps": 30, "log_every": 20, "eval_every": 100000,
          "decay_frac": 0.4, "remat": "block", **tj_extra}
    r = train("sweep_" + tag, "d12", SWEEP_TOKENS, tj, mj, timeout=4000)
    REPORT["sweep"][tag] = r; save()
    print(f"SWEEP {tag}: val {r['val']}  loss {r['final_loss']}  {r['tps']/1e3:.1f}k Tok/s", flush=True)
print("FERTIG", json.dumps({k: v.get("val") for k, v in REPORT["sweep"].items()}), flush=True)
