"""Genaueres Stimm-Klonen durch Feinabstimmung des Stimmvektors (braucht PyTorch, läuft auf der CPU).

Benötigt Aufnahmen MIT Text: einen Ordner mit Paaren  satz01.wav + satz01.txt  (je 2-10 s, ab ca. 10 Sätzen).
Aufruf: python -m sprachki.klon_training --ckpt last.pt --ordner meine_aufnahmen/ --name Anna --modell modell/
Bitte nur Stimmen klonen, deren Sprecher damit einverstanden sind.
"""
import argparse
import glob
import os

import numpy as np
import torch

from . import audio, text
from .export import load_model


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--ordner", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--modell", required=True, help="exportiertes Modellverzeichnis")
    ap.add_argument("--schritte", type=int, default=300)
    ap.add_argument("--sprache", default="de", help="de oder en")
    a = ap.parse_args()
    model, _ = load_model(a.ckpt)
    for p in model.parameters():
        p.requires_grad_(False)
    items = []
    for w in sorted(glob.glob(os.path.join(a.ordner, "*.wav"))):
        t = os.path.splitext(w)[0] + ".txt"
        if not os.path.exists(t):
            continue
        wav = audio.trim_silence(audio.load_wav(w))
        wav = wav / (np.abs(wav).max() + 1e-6) * 0.9
        mel = torch.from_numpy(audio.log_mel(wav))
        ids = text.to_ids(text.phonemize(open(t, encoding="utf8").read().strip(), a.sprache))
        if 1.15 * len(ids) <= mel.shape[1] <= 1000:
            items.append((torch.tensor(ids), mel))
    if not items:
        raise SystemExit("Keine passenden wav+txt-Paare gefunden")
    with torch.no_grad():
        v0 = torch.stack([model.spk_enc(model.norm(m[None]))[0] for _, m in items]).mean(0)
    v = torch.nn.Parameter(v0.clone())
    opt = torch.optim.Adam([v], lr=5e-3)
    rng = np.random.default_rng(0)
    for step in range(a.schritte):
        ids, mel = items[rng.integers(len(items))]
        spk = torch.nn.functional.normalize(v, dim=0)[None]
        d, p, f, _ = model.loss(ids[None], torch.tensor([len(ids)]), mel[None], torch.tensor([mel.shape[1]]),
                                mel[None], torch.tensor([mel.shape[1]]), torch.tensor([0]),
                                lang=torch.tensor([text.LANGS.index(a.sprache)]), spk=spk)
        opt.zero_grad()
        (d + p + f).backward()
        opt.step()
        if step % 50 == 0:
            print("Schritt %d: Verlust %.4f" % (step, (d + p + f).item()), flush=True)
    out = os.path.join(a.modell, "eigene_stimmen")
    os.makedirs(out, exist_ok=True)
    name = "".join(ch for ch in a.name if ch.isalnum() or ch in " -_").strip()
    np.save(os.path.join(out, name + ".npy"), torch.nn.functional.normalize(v.detach(), dim=0).numpy().astype(np.float32))
    print("Stimme gespeichert:", os.path.join(out, name + ".npy"))


if __name__ == "__main__":
    main()
