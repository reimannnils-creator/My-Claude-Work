# Kaggle-CPU-Job: Quellen streamen, mit dem Kern-Tokenizer tokenisieren, Shards schreiben.
import glob, json, os, queue, threading, time, unicodedata
import multiprocessing as mp
import numpy as np
from kern.data import iter_parquet_texts, iter_jsonl_gz_texts, hf_tree, ShardWriter, write_manifest
from kern import data as kd

OUT = "/kaggle/working/data"
os.makedirs(OUT, exist_ok=True)
PLAN = json.loads('''{{PLAN}}''')
MAX_DOC_CHARS = 100_000


def find_tokenizer():
    hits = sorted(glob.glob("/kaggle/input/**/tokenizer.json", recursive=True))
    if not hits:
        raise SystemExit("tokenizer.json nicht gefunden (Kernel-Quelle kern-tokenizer anhängen)")
    return hits[0]


TOK = find_tokenizer()
print("Tokenizer:", TOK, flush=True)


def files_for(src):
    if "files" in src:
        return src["files"]
    if "pattern" in src:
        return [src["pattern"].format(i=i) for i in range(src["start"], src["stop"])]
    if "tree" in src:
        for attempt in range(8):
            try:
                fs = [x["path"] for x in hf_tree(src["repo"], src["tree"]) if x["path"].endswith(src.get("suffix", ".parquet"))]
                fs = [f for f in sorted(fs) if all(s in f for s in src.get("contains", []))]
                return fs[src.get("skip", 0): src.get("skip", 0) + src.get("max_files", 1000)]
            except Exception as e:
                print("Liste fehlgeschlagen, neuer Versuch:", e, flush=True)
                time.sleep(30 * (attempt + 1))
    raise ValueError(src)


def _first_json(repo, f):
    import gzip, io, urllib.request
    try:
        req = urllib.request.Request(f"https://huggingface.co/datasets/{repo}/resolve/main/{f}", headers={"User-Agent": "kern-data/1.0"})
        with urllib.request.urlopen(req, timeout=120) as r:
            with gzip.GzipFile(fileobj=r) as g:
                return json.loads(io.TextIOWrapper(g, encoding="utf-8").readline())
    except Exception as e:
        print("Sprachprobe fehlgeschlagen:", f, e, flush=True)
        return None


def text_stream(src):
    kind = src.get("kind", "parquet")
    cap = src.get("max_chars_per_file")
    for f in files_for(src):
        try:
            if kind == "parquet":
                it = iter_parquet_texts(src["repo"], f, src.get("column", "text"))
            else:
                langs = set(src.get("languages", []))
                if langs and src.get("probe_language"):
                    # nur die erste Zeile lesen: passt die Sprache dieser (nach Sprache sortierten) Datei?
                    first = _first_json(src["repo"], f)
                    lang = (first or {}).get("metadata", {}).get("language")
                    if lang not in langs:
                        print(f"[{src['name']}] {f}: Sprache {lang} - übersprungen", flush=True)
                        continue
                filt = (lambda d: d.get("metadata", {}).get("language") in langs) if langs else None
                it = iter_jsonl_gz_texts(src["repo"], f, src.get("column", "text"), filt)
            yield ("file", f, None)
            n = 0
            for t in it:
                yield ("text", t, None)
                n += len(t)
                if cap and n >= cap:
                    break
        except Exception as e:  # einzelne defekte Datei überspringen
            print(f"[{src['name']}] Datei {f} übersprungen: {e}", flush=True)


def producer(src, q, stop):
    batch = []
    for kind, val, extra in text_stream(src):
        if stop.is_set():
            break
        if kind == "file":
            if batch:
                q.put(("texts", batch)); batch = []
            q.put(("file", (val, extra)))
            continue
        t = unicodedata.normalize("NFC", val)
        if len(t) > MAX_DOC_CHARS:
            t = t[:MAX_DOC_CHARS]
        batch.append(t)
        if len(batch) >= 256:
            q.put(("texts", batch)); batch = []
    if batch:
        q.put(("texts", batch))
    q.put(("done", None))


def run_source(pool, src):
    name, domain, budget = src["name"], src["domain"], int(src["budget_tokens"])
    w = ShardWriter(OUT, name, domain, shard_tokens=250_000_000)
    q = queue.Queue(maxsize=64)
    stop = threading.Event()
    th = threading.Thread(target=producer, args=(src, q, stop), daemon=True)
    th.start()
    t0 = last = time.time()
    file_tokens = 0
    pending = []
    dropped = 0
    curated = bool(src.get("curated"))  # Jugendschutz-Filter (kern/safety.py); geprüfte Quellen: nur Eindeutiges
    def drain(force=False):
        nonlocal file_tokens, dropped
        while pending and (force or pending[0].ready()):
            arrays, bad = pending.pop(0).get()
            dropped += bad
            for a in arrays:
                w.add(a); file_tokens += a.size
    done = False
    while not done and w.total < budget:
        kind, val = q.get()
        if kind == "done":
            done = True
        elif kind == "file":
            drain(force=True)
            file_tokens = 0
            print(f"[{name}] Datei {val[0]}", flush=True)
        elif kind == "texts":
            pending.append(pool.apply_async(kd._encode_safe, (val, curated)))
            if len(pending) > 16:
                pending[0].wait()
            drain()
        if time.time() - last > 60:
            last = time.time()
            print(f"[{name}] {w.total/1e6:.0f}M / {budget/1e6:.0f}M Token, {w.total/(last-t0)/1e3:.0f}k Tok/s", flush=True)
    drain(force=True)
    stop.set()
    shards = w.close()
    write_manifest(OUT, shards, {"tokenizer_vocab": None})
    print(f"[{name}] fertig: {w.total/1e6:.1f}M Token, {len(shards)} Shards, {time.time()-t0:.0f}s, "
          f"Jugendschutz-Filter verwarf {dropped} Dokumente", flush=True)
    return w.total


ctx = mp.get_context("fork")
with ctx.Pool(4, initializer=kd._init_worker, initargs=(TOK,)) as pool:
    summary = {}
    for src in PLAN:
        summary[src["name"]] = run_source(pool, src)
json.dump(summary, open(os.path.join(OUT, "summary.json"), "w"), indent=1)
import shutil
shutil.copy(TOK, os.path.join(OUT, "tokenizer.json"))
print("Zusammenfassung:", summary, flush=True)
