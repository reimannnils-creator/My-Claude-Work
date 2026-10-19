"""Log-Posteriors eines STT-Checkpoints für Dev/Test-Äußerungen als npz speichern (Eingabe für scripts/tune_decoder.py).

Aufruf: python scripts/dump_logp.py --ckpt runs/stt_main/ckpt_best.pt --split dev --n 300 --out dev_logp.npz
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import torch

from stimme.config import STT_DATA
from stimme.stt.model import load_inference


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--split", default="dev", choices=["dev", "test"])
    ap.add_argument("--n", type=int, default=300)
    ap.add_argument("--out", required=True)
    ap.add_argument("--threads", type=int, default=2)
    args = ap.parse_args()
    torch.set_num_threads(args.threads)

    meta_d = json.load(open(STT_DATA / "meta.json"))
    q_min, q_step = meta_d["quant"]["q_min"], meta_d["quant"]["q_step"]
    fb = np.memmap(STT_DATA / "fbank.u8", dtype=np.uint8, mode="r").reshape(-1, 80)
    model, meta = load_inference(args.ckpt)
    mean = torch.tensor(meta["feat_mean"], dtype=torch.float32)
    std = torch.tensor(meta["feat_std"], dtype=torch.float32).clamp_min(1e-3)

    rows = [json.loads(line) for line in open(STT_DATA / f"{args.split}.jsonl")][: args.n]
    logps, refs = [], []
    with torch.inference_mode():
        for r in rows:
            x = torch.from_numpy(np.asarray(fb[r["offset"] : r["offset"] + r["n_frames"]], dtype=np.float32) * q_step + q_min)
            x = ((x - mean) / std)[None]
            with torch.autocast("cpu", dtype=torch.bfloat16):
                logits, olen = model(x, torch.tensor([x.shape[1]]))
            logps.append(torch.log_softmax(logits[0, : int(olen[0])].float(), -1).numpy().astype(np.float16))
            refs.append(r["text"])
    out = {"refs": np.array(refs)}
    out.update({f"logp_{i:05d}": lp for i, lp in enumerate(logps)})
    np.savez(args.out, **out)
    print(f"{len(logps)} Äußerungen -> {args.out}")


if __name__ == "__main__":
    main()
