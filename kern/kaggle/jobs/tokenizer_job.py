# Kaggle-CPU-Job: Stichprobe aus allen Domänen laden und den Kern-Tokenizer trainieren.
import json, os, random, sys, time, unicodedata
from kern.data import iter_parquet_texts
from kern.safety import unsafe_reason
from kern.tokenizer import train_tokenizer

OUT = "/kaggle/working"
VOCAB = int("{{VOCAB}}")
# Quellen: [Domäne, Repo, Datei, Textspalte, Zielmenge in Zeichen]
SOURCES = json.loads('''{{SOURCES}}''')

t0 = time.time()
texts = []
held = {}
stats = {}
for dom, repo, f, col, max_chars in SOURCES:
    n = 0
    got = 0
    h = held.setdefault(dom, [])
    for t in iter_parquet_texts(repo, f, col):
        t = unicodedata.normalize("NFC", t)
        if unsafe_reason(t) is not None:  # Jugendschutz: ganzes Dokument weglassen
            continue
        if len(h) < 300:  # zurückgehalten für die Kompressionsmessung
            h.append(t)
            continue
        if len(t) > 20000:
            t = t[:20000]
        texts.append(t)
        n += len(t)
        got += 1
        if n >= max_chars:
            break
    stats[f"{dom}:{repo}/{f}"] = {"docs": got, "chars": n}
    print(f"{dom}: {repo}/{f}: {got} Dokumente, {n/1e6:.1f}M Zeichen ({time.time()-t0:.0f}s)", flush=True)

random.Random(0).shuffle(texts)
print(f"Gesamt {sum(len(t) for t in texts)/1e6:.0f}M Zeichen, trainiere BPE mit Vokabular {VOCAB} ...", flush=True)
tok = train_tokenizer(texts, VOCAB, workers=4, verbose=True)
tok.save(os.path.join(OUT, "tokenizer.json"))
print(f"Tokenizer gespeichert: {tok.vocab_size} Token, {time.time()-t0:.0f}s", flush=True)

comp = {}
for dom, sample in held.items():
    chars = sum(len(s) for s in sample)
    toks = sum(len(tok.encode(s)) for s in sample)
    comp[dom] = round(chars / max(1, toks), 3)
print("Zeichen pro Token (zurückgehaltene Texte):", comp, flush=True)
json.dump({"stats": stats, "chars_per_token": comp, "vocab": tok.vocab_size, "seconds": time.time() - t0},
          open(os.path.join(OUT, "tokenizer_report.json"), "w"), indent=1)
for s in ["Hallo! Wie geht es dir heute? Die Straße führt nach München.",
          "The quick brown fox jumps over the lazy dog.",
          "def fibonacci(n):\n    if n < 2:\n        return n\n    return fibonacci(n - 1) + fibonacci(n - 2)\n"]:
    ids = tok.encode(s)
    print(len(s), "Zeichen ->", len(ids), "Token:", [tok.decode([i]) for i in ids][:40], flush=True)
