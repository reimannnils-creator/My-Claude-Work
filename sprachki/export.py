"""Exportiert ein trainiertes Modell als ONNX-Paket für die schlanke Laufzeit (ohne PyTorch).

Aufruf: python -m sprachki.export --ckpt last.pt --vocos pytorch_model.bin --data <datenordner> --out modell/
"""
import argparse
import json
import os

import numpy as np
import torch

from . import text
from .model import Config, SprachKI
from .vocos import Vocos


class Enc(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, tokens, g):
        return self.m.enc(tokens, g)


class Dec(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, x, mu, t, g):
        return self.m.dec(x, mu, t, g)


class Spk(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, mel):
        return self.m.spk_enc(mel)


class Voc(torch.nn.Module):
    def __init__(self, v):
        super().__init__()
        self.v = v

    def forward(self, mel):
        return self.v.spec(mel)


def load_model(ckpt, use_ema=True):
    ck = torch.load(ckpt, map_location="cpu")
    m = SprachKI(Config(**ck["cfg"]))
    m.load_state_dict(ck["ema" if use_ema else "model"])
    return m.eval(), ck


def voice_vector(model, data, items, n=40):
    vs = []
    for it in items[:n]:
        mel = torch.from_numpy(np.load(os.path.join(it.get("root", data), "mels", it["id"] + ".npy")).astype(np.float32))[None]
        with torch.no_grad():
            vs.append(model.spk_enc(model.norm(mel))[0].numpy())
    v = np.mean(vs, 0)
    return (v / np.linalg.norm(v)).astype(np.float32)


def calibrate(model, data, meta, n=150):
    """Bestimmt den Faktor, mit dem die vorhergesagte Gesamtdauer zur echten passt."""
    import random
    rng = random.Random(0)
    pred, true = [], []
    for it in rng.sample(meta, n):
        mel = torch.from_numpy(np.load(os.path.join(it.get("root", data), "mels", it["id"] + ".npy")).astype(np.float32))[None]
        with torch.no_grad():
            lang = torch.tensor([text.LANGS.index(it.get("lang", "de"))])
            g = model.cond(model.spk_enc(model.norm(mel)), model.emo(torch.tensor([it["emo"]])), lang)
            _, logw = model.enc(torch.tensor([it["ids"]]), g)
        pred.append(torch.exp(logw[0]).numpy())
        true.append(it["frames"])
    best = min(np.arange(0.85, 1.6, 0.01), key=lambda s: abs(sum(np.clip(np.round(p * s), 1, 80).sum() for p in pred) - sum(true)))
    return round(float(best), 3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--vocos", required=True)
    ap.add_argument("--data", required=True)
    ap.add_argument("--voices", required=True, help="JSON: {Anzeigename: Korpus-Sprecher}")
    ap.add_argument("--extra", default="", help="Zusatzdaten-Ordner (Komma getrennt), z. B. Kokoro-Stimmen")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    model, ck = load_model(a.ckpt)
    cfg = model.cfg
    meta = [json.loads(l) for l in open(os.path.join(a.data, "meta.jsonl"))]
    for d in [e for e in a.extra.split(",") if e]:
        for l in open(os.path.join(d, "meta.jsonl")):
            m = json.loads(l)
            m["root"] = d
            meta.append(m)
    voices = json.load(open(a.voices))
    known = {m["spk"] for m in meta}
    for name, spk in voices.items():
        if spk not in known:
            raise SystemExit("Sprecher %r (für Stimme %r) nicht im Datensatz. Vorhanden: %s" % (spk, name, sorted(known)))
    cfg.len_scale = calibrate(model, a.data, meta)
    print("len_scale", cfg.len_scale)
    T, F = 37, 91
    tok = torch.randint(1, cfg.n_sym, (1, T))
    g = torch.randn(1, cfg.d_cond)
    x = torch.randn(1, cfg.n_mels, F)
    kw = dict(opset_version=17, dynamo=False)
    torch.onnx.export(Enc(model).eval(), (tok, g), os.path.join(a.out, "encoder.onnx"), input_names=["tokens", "g"],
                      output_names=["mu", "logw"], dynamic_axes={"tokens": {1: "T"}, "mu": {1: "T"}, "logw": {1: "T"}}, **kw)
    torch.onnx.export(Dec(model).eval(), (x, x, torch.tensor([0.3]), g), os.path.join(a.out, "decoder.onnx"),
                      input_names=["x", "mu", "t", "g"], output_names=["v"],
                      dynamic_axes={"x": {2: "F"}, "mu": {2: "F"}, "v": {2: "F"}}, **kw)
    torch.onnx.export(Spk(model).eval(), (x,), os.path.join(a.out, "speaker.onnx"), input_names=["mel"], output_names=["spk"],
                      dynamic_axes={"mel": {2: "F"}}, **kw)
    torch.onnx.export(Voc(Vocos.load(a.vocos)).eval(), (x,), os.path.join(a.out, "vocoder.onnx"), input_names=["mel"],
                      output_names=["mag", "cos", "sin"],
                      dynamic_axes={"mel": {2: "F"}, "mag": {2: "F"}, "cos": {2: "F"}, "sin": {2: "F"}}, **kw)
    model.eval()
    # Stimmen
    names, vecs = [], []
    for name, spk in voices.items():
        items = [m for m in meta if m["spk"] == spk and m["emo"] == 0 and m["dur"] > 3.0]
        names.append(name)
        vecs.append(voice_vector(model, a.data, items))
    np.savez(os.path.join(a.out, "stimmen.npz"),
             names=np.array(names), vecs=np.stack(vecs),
             emo=model.emo.weight.detach().numpy(),
             lang=(model.lang.weight.detach().numpy() if cfg.n_lang else np.zeros((1, cfg.d_cond), np.float32)),
             spk_w=model.spk_proj.weight.detach().numpy(), spk_b=model.spk_proj.bias.detach().numpy())
    json.dump({"cfg": cfg.to_dict(), "symbols": text.SYMBOLS, "emotions": text.EMOTIONS, "languages": (text.LANGS if cfg.n_lang else ["de"]), "step": ck["step"],
               "voices": names}, open(os.path.join(a.out, "config.json"), "w"), ensure_ascii=False, indent=1)
    print("exportiert nach", a.out, {f: os.path.getsize(os.path.join(a.out, f)) // 1024 for f in os.listdir(a.out)})


if __name__ == "__main__":
    main()
