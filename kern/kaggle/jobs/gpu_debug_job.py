# Kaggle-GPU-Diagnose: kurzer Trainingslauf mit voller Ausgabe (1 Prozess, dann 2 Prozesse).
import glob, json, os, subprocess, sys, time
import multiprocessing as mp
SRC = _SRC
TMP = "/kaggle/tmp"; os.makedirs(TMP, exist_ok=True)
tok = sorted(glob.glob("/kaggle/input/**/tokenizer.json", recursive=True))[0]
from kern import data as kd
from kern.data import iter_parquet_texts, ShardWriter, write_manifest
DATA = os.path.join(TMP, "data")
w = ShardWriter(DATA, "en", "en", shard_tokens=10**9)
kd._init_worker(tok)
batch = []
for t in iter_parquet_texts("karpathy/fineweb-edu-100b-shuffle", "shard_00100.parquet", "text"):
    batch.append(t)
    if len(batch) == 256:
        for a in kd._encode_safe(batch)[0]: w.add(a)
        batch = []
        if w.total > 3_000_000: break
write_manifest(DATA, w.close())
env = dict(os.environ, PYTHONPATH=SRC, OMP_NUM_THREADS="2")
tj = {"global_batch_seqs": 16, "micro_batch_seqs": 4, "warmup_steps": 2, "log_every": 1, "eval_every": 100000,
      "optimizer": "muon", "extra": {"head_lr": 0.004}}
base = ["-m", "kern.train_torch", "--preset", "d12", "--data", DATA, "--tokenizer", tok, "--mixture", '{"en":1}',
        "--total-tokens", str(16 * 2048 * 6), "--train-json", json.dumps(tj)]
for name, pre in [("single", [sys.executable]), ("ddp", ["torchrun", "--nproc_per_node", "2"])]:
    print("=" * 30, name, flush=True)
    p = subprocess.run(pre + base + ["--out", os.path.join(TMP, name)], env=env, capture_output=True, text=True)
    out = "\n".join(l for l in (p.stdout + "\n" + p.stderr).splitlines() if "socket.cpp" not in l)
    print(out[-6000:], flush=True)
    print("rc", p.returncode, flush=True)
