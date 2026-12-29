# Kaggle-CPU-Job (Internet an): Startmodell von Aqua 2.0 mit dem größeren Wörterbuch (65.536 Token).
#
# 32 der 36 Schichten aus Qwen/Qwen3-4B-Base (Apache-2.0, fester Stand); die Schichten 15-18 entfallen.
# Wörterbuch: Byte-BPE aus einer Auswahl der Spender-Merges, nach Häufigkeit auf unseren Daten gewählt und
# unter Vorstufen abgeschlossen - trennt Text genau wie der Spender, soweit alle Stücke in der Auswahl sind.
# ZUORDNUNG (eingebettet) nennt je Token die Spenderzeile (-1: Sondertoken ohne eigene Zeile, startet wie
# <|endoftext|>, außer <|im_end|> mit kleiner Störung, damit keine zwei Zeilen gleich sind). Ein- und
# Ausgabeschicht bekommen die Spenderzeilen (beim Spender gekoppelt).
# Hängt ein Datensatz mit bruecke.safetensors an (gelernte Schichten hinter dem Schnitt), werden sie eingesetzt.
# Ausgabe: out/model/{params.npz (bf16), config.json, tokenizer.json, DONOR_LICENSE, NOTICE, donor_report.json}
# und out/run_config.json (kennzeichnet das Startmodell als Basis für das SFT, das hier zugleich heilt).
# Danach: kaggle/jobs/aqua3_data_job.py (Daten umstellen) und das SFT (kaggle/run_sft_tpu.py).
import base64
import gc
import glob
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
WORK, TMP, INPUT = "/kaggle/working", "/kaggle/tmp", "/kaggle/input"
OUT = os.path.join(WORK, "out", "model")


def stoerung(emb, z, ende_nummern, noise, anteil=0.05):
    """Zeilen ohne Spenderzeile (außer <|im_end|>, das wie <|endoftext|> startet) leicht und wiederholbar
    unterscheidbar machen (wie donor.transplant_vocab)."""
    import numpy as np
    med = float(np.median(np.linalg.norm(emb[z >= 0][::97], axis=1)))
    for i in np.where(z < 0)[0]:
        if i != ende_nummern:
            emb[i] += noise(f"aqua3/sonder/{i}", emb.shape[1], anteil * med)
    return emb


def bruecke_einsetzen(arrays, cfg_soll) -> int:
    """Gelernte Schichten aus bruecke.safetensors (PyTorch-Namen "layers.15.wq.weight") in die Stapel
    "layers/wq" [L, ...] einsetzen; Matrizen dabei ins JAX-Layout transponieren. Gibt die Zahl der Gewichte zurück."""
    from kern.weights import _LAYER_MATS, _LAYER_NORMS, _SafetensorsArrays
    hits = sorted({os.path.realpath(p): p for p in
                   glob.glob(os.path.join(INPUT, "**", "bruecke.safetensors"), recursive=True)}.values())
    if not hits:
        return 0
    if len(hits) != 1:
        raise SystemExit(f"Mehrere bruecke.safetensors: {hits}")
    st = _SafetensorsArrays(hits[0])
    n = 0
    for name in st.keys():
        teile = name.split(".")
        if len(teile) != 4 or teile[0] != "layers" or teile[3] != "weight" or teile[2] not in _LAYER_MATS + _LAYER_NORMS:
            raise SystemExit(f"Unerwarteter Name in {hits[0]}: {name}")
        i, mat = int(teile[1]), teile[2]
        a = st.read(name)
        if mat in _LAYER_MATS:
            a = a.T
        ziel = arrays["layers/" + mat]
        if not 0 <= i < cfg_soll["n_layers"] or ziel[i].shape != a.shape or ziel.dtype != a.dtype:
            raise SystemExit(f"{name}: passt nicht ({a.shape} {a.dtype} gegen {ziel[i].shape} {ziel.dtype})")
        ziel[i] = a
        n += 1
    return n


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
    emb = np.array(E[idx], dtype=np.float32)
    del E
    gc.collect()
    emb = stoerung(emb, z, tok.special_to_id["<|im_end|>"], donor._noise)
    arrays["embed"] = v2(emb)
    arrays["lm_head"] = v2(np.ascontiguousarray(emb.T))
    del emb
    gc.collect()
    n_bruecke = bruecke_einsetzen(arrays, cfg_soll)
    print(f"Überbrückung: {n_bruecke} Gewichte eingesetzt" if n_bruecke else
          "Ohne Überbrückung (kein bruecke.safetensors angehängt)", flush=True)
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
              "bruecke_gewichte": n_bruecke,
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
    # Erst jetzt kennzeichnen (find_base im SFT-Job nimmt nur Modelle mit Trainer-Angaben); Schritt 0, damit
    # ein geheiltes Modell mit höherem Schritt Vorrang hätte
    with open(os.path.join(WORK, "out", "run_config.json"), "w", encoding="utf-8") as f:
        json.dump({"train": {"loss_mask": False}, "model": cfg_soll, "step": 0}, f, indent=1)
    shutil.rmtree(dl, ignore_errors=True)
    print(f"Fertig in {time.time() - t0:.0f} s: {OUT} ({mcfg.num_params() / 1e9:.3f} Mrd. Parameter, "
          f"{os.path.getsize(os.path.join(OUT, 'params.npz')) / 1e9:.2f} GB) {sorted(os.listdir(OUT))}", flush=True)
    return 0


if __name__ == "__main__" and os.environ.get("KERN_JOB_NOMAIN") != "1":
    sys.exit(main())
