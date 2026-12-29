# Kaggle-CPU-Job (Internet an): Startmodell von Aqua 2.0 mit dem größeren Wörterbuch (65.536 Token).
#
# 32 der 36 Schichten aus Qwen/Qwen3-4B-Base (Apache-2.0, fester Stand); die Schichten 15-18 entfallen.
# Wörterbuch: Byte-BPE aus einer Auswahl der Spender-Merges, nach Häufigkeit auf unseren Daten gewählt und
# unter Vorstufen abgeschlossen - trennt Text genau wie der Spender, soweit alle Stücke in der Auswahl sind.
# ZUORDNUNG (eingebettet) nennt je Token die Spenderzeile (-1: Sondertoken ohne eigene Zeile, startet wie
# <|endoftext|>). Ein- und Ausgabeschicht bekommen die Spenderzeilen (beim Spender gekoppelt).
# Ausgabe: out/model/{params.npz (bf16), config.json, tokenizer.json, DONOR_LICENSE, NOTICE, donor_report.json}.
# Danach: kaggle/jobs/aqua3_data_job.py (Daten umstellen) und das SFT (kaggle/run_sft_tpu.py).
import base64
import gc
import hashlib
import json
import os
import shutil
import sys
import time
import zlib

REPO = "Qwen/Qwen3-4B-Base"
REVISION = "906bfd4b4dc7f14ee4320094d8b41684abff8539"
KEEP = list(range(15)) + list(range(19, 36))
ZUORDNUNG = "{{ZUORDNUNG}}"
TOKENIZER_SHA1 = "{{TOKENIZER_SHA1}}"
CONFIG = r'''{{CONFIG}}'''
WORK, TMP = "/kaggle/working", "/kaggle/tmp"
OUT = os.path.join(WORK, "out", "model")


def main() -> int:
    t0 = time.time()
    import numpy as np
    from kern import donor
    from kern.aqua3 import baue_tokenizer
    from kern.safetensors_io import _bf16_bits

    orig_url = donor._hf_url
    donor._hf_url = lambda repo, fname, base_url=None, revision=REVISION: orig_url(repo, fname, base_url, revision)
    dl = os.path.join(TMP, "donor")
    donor.download_hf(REPO, dl)
    print(f"Spender geladen ({time.time() - t0:.0f} s)", flush=True)

    z = np.frombuffer(zlib.decompress(base64.b64decode(ZUORDNUNG)), dtype=np.int32)
    cfg_soll = json.loads(CONFIG)
    assert z.size == cfg_soll["vocab_size"], (z.size, cfg_soll["vocab_size"])
    os.makedirs(OUT, exist_ok=True)

    tok, sp = baue_tokenizer(os.path.join(dl, "tokenizer.json"), z)
    assert tok.vocab_size == z.size
    tok_pfad = os.path.join(OUT, "tokenizer.json")
    tok.save(tok_pfad)
    with open(tok_pfad, "rb") as f:
        sha = hashlib.sha1(f.read()).hexdigest()
    if sha != TOKENIZER_SHA1:
        raise SystemExit(f"tokenizer.json weicht vom lokal gebauten ab (sha1 {sha} statt {TOKENIZER_SHA1})")
    print("Wörterbuch nachgebaut und geprüft", flush=True)

    hfc, tensors = donor.read_hf_checkpoint(dl)
    cfg, params = donor.hf_qwen3_to_params(hfc, tensors, layers=KEEP, embeddings=False)
    for k in ("d_model", "n_layers", "n_heads", "n_kv_heads", "head_dim", "ffn_dim"):
        assert getattr(cfg, k) == cfg_soll[k], (k, getattr(cfg, k), cfg_soll[k])
    V2 = np.dtype("V2")

    def v2(a):  # zeilenweise (bei Stapeln: je Schicht), sonst entstehen mehrere GB Zwischenwerte
        out = np.empty(a.shape, dtype=np.uint16)
        for i in range(a.shape[0] if a.ndim > 1 else 1):
            out[i if a.ndim > 1 else ...] = _bf16_bits(a[i] if a.ndim > 1 else a)
        return out.view(V2)

    arrays = {}
    for k in list(params):
        arrays[k] = v2(params.pop(k))
        gc.collect()

    E = np.asarray(tensors["model.embed_tokens.weight"], dtype=np.float32)
    ende = sp.added["<|endoftext|>"]
    idx = np.where(z >= 0, z, ende)
    emb = E[idx]
    del E
    gc.collect()
    arrays["embed"] = v2(emb)
    arrays["lm_head"] = v2(np.ascontiguousarray(emb.T))
    del emb
    gc.collect()
    tmp = os.path.join(OUT, "params.npz.part")
    with open(tmp, "wb") as f:
        np.savez(f, **arrays)
    os.replace(tmp, os.path.join(OUT, "params.npz"))
    del arrays
    gc.collect()

    with open(os.path.join(OUT, "config.json"), "w", encoding="utf-8") as f:
        json.dump(cfg_soll, f, indent=1)
    lizenz = os.path.join(dl, "LICENSE")
    if not os.path.isfile(lizenz):
        raise SystemExit("Keine LICENSE im Spender - ohne Lizenztext wird nichts weitergegeben")
    shutil.copyfile(lizenz, os.path.join(OUT, "DONOR_LICENSE"))
    report = {"spender": {"repo": REPO, "stand": REVISION, "lizenz": "Apache-2.0", "schichten": 36},
              "schichten_behalten": KEEP, "schichten_entfernt": [15, 16, 17, 18], "max_seq_len": cfg_soll["max_seq_len"],
              "vokabular": {"groesse": int(z.size), "verfahren": "Auswahl von Spender-Merges, Zeilen kopiert",
                            "ohne_spenderzeile": int((z < 0).sum())}}
    with open(os.path.join(OUT, "donor_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    from kern.export import donor_notice
    with open(os.path.join(OUT, "NOTICE"), "w", encoding="utf-8") as f:
        f.write(donor_notice(report, with_license=True, license_name="DONOR_LICENSE", trained=False) + "\n")

    from kern.weights import open_weights, read_config
    mcfg = read_config(OUT)
    open_weights(OUT, mcfg)  # Vollständigkeit und Formen
    shutil.rmtree(dl, ignore_errors=True)
    print(f"Fertig in {time.time() - t0:.0f} s: {OUT} ({mcfg.num_params() / 1e9:.3f} Mrd. Parameter, "
          f"{os.path.getsize(os.path.join(OUT, 'params.npz')) / 1e9:.2f} GB) {sorted(os.listdir(OUT))}", flush=True)
    return 0


if __name__ == "__main__" and os.environ.get("KERN_JOB_NOMAIN") != "1":
    sys.exit(main())
