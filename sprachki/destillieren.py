"""Schritt-Destillation: bringt dem Decoder bei, mit wenigen Schritten (Standard 8) dasselbe zu erreichen wie der
Lehrer mit vielen genauen Schritten und eingerechneter Führung.

Je Trainingsschritt: Lehrer integriert von t_i nach t_(i+1) mit mehreren feinen Teilschritten (Mittelpunkt, geführt),
der Schüler muss mit einem einzigen Euler-Schritt dasselbe Ergebnis erreichen.

Aufruf: python -m sprachki.destillieren --ckpt lehrer.pt --data daten --out ckpt_fast --steps 8000
"""
import argparse
import copy
import os
import random
import time

import numpy as np
import torch

from .export import load_model
from .model import maximum_path, seq_mask
from .train import Data


def vg(net, x, mu, t, g, m, w):
    vc = net.dec(x, mu, t, g, m)
    if abs(w - 1.0) < 1e-6:
        return vc
    vu = net.dec(x, torch.zeros_like(mu), t, torch.zeros_like(g), m)
    return vu + w * (vc - vu)


def vorbereiten(model, tokens, x_len, mel, y_len, ref, ref_len, emo, lang, crop):
    """Wie model.loss: Ausrichtung, Ausschnitt, Bedingung. Liefert y_c (Ziel), mu_c, Maske, g."""
    c = model.cfg
    x_mask, y_mask = seq_mask(x_len, tokens.shape[1]), seq_mask(y_len, mel.shape[2])
    y = model.norm(mel) * y_mask[:, None, :]
    with torch.no_grad():
        spk = model.spk_enc(model.norm(ref), seq_mask(ref_len, ref.shape[2]))
        g = model.cond(spk, model.emo(emo), lang)
        mu, _ = model.enc(tokens, g, x_mask)
        mu = mu.float()
        logp = -0.5 * ((mu ** 2).sum(-1)[:, :, None] + (y ** 2).sum(1)[:, None, :]) + mu @ y
        amask = x_mask[:, :, None] & y_mask[:, None, :]
        logp = logp.masked_fill(~amask, -1e9)
        attn = torch.from_numpy(maximum_path(logp.cpu().numpy(), x_len.cpu().numpy(), y_len.cpu().numpy())).to(mu.device)
        mu_y = (attn.transpose(1, 2) @ mu).transpose(1, 2)
        B, _, Ty = y.shape
        if Ty > crop:
            mx = (y_len - crop).clamp(min=0)
            off = (torch.rand(B, device=y.device) * (mx + 1).float()).long()
            ix = off[:, None] + torch.arange(crop, device=y.device)[None, :]
            ixm = ix[:, None, :].expand(-1, c.n_mels, -1)
            return y.gather(2, ixm), mu_y.gather(2, ixm), y_mask.gather(1, ix), g.float()
    return y, mu_y, y_mask, g.float()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True, help="Lehrer (Checkpoint mit cfg_drop > 0 für Führung)")
    ap.add_argument("--data", required=True)
    ap.add_argument("--extra", default="")
    ap.add_argument("--extra_rep", type=int, default=3)
    ap.add_argument("--lang", default="en")
    ap.add_argument("--out", required=True)
    ap.add_argument("--steps", type=int, default=8000)
    ap.add_argument("--hours", type=float, default=6.0)
    ap.add_argument("--schueler", type=int, default=8, help="Schritte des Schülers")
    ap.add_argument("--teil", type=int, default=2, help="Teilschritte (Mittelpunkt) des Lehrers je Schülerschritt")
    ap.add_argument("--fuehrung", type=float, default=1.5)
    ap.add_argument("--lr", type=float, default=4e-5)
    ap.add_argument("--max_frames", type=int, default=1600)
    ap.add_argument("--crop", type=int, default=160)
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--workers", type=int, default=1)
    ap.add_argument("--device", default="auto")
    a = ap.parse_args()
    dev = ("cuda" if torch.cuda.is_available() else "cpu") if a.device == "auto" else a.device
    if dev == "cpu":
        torch.set_num_threads(a.threads)
    os.makedirs(a.out, exist_ok=True)
    teacher, ck = load_model(a.ckpt)
    teacher = teacher.to(dev)
    for p_ in teacher.parameters():
        p_.requires_grad_(False)
    student = copy.deepcopy(teacher)
    ema = copy.deepcopy(teacher)
    for m_ in (student, ema):
        for n_, p_ in m_.named_parameters():
            p_.requires_grad_(n_.startswith("dec.") and m_ is student)
    opt = torch.optim.AdamW([p_ for p_ in student.parameters() if p_.requires_grad], lr=a.lr, betas=(0.9, 0.99), weight_decay=0.0)
    kw = dict(hui_max=0, extra=a.extra.split(","), extra_rep=a.extra_rep, lang=a.lang)
    ds = Data(a.data, a.max_frames, max_dur=7.0, **kw)
    vds = Data(a.data, a.max_frames, val=True, **kw)
    amp = torch.bfloat16 if dev == "cpu" else torch.float16
    N, D = a.schueler, 1.0 / a.schueler
    sig = teacher.cfg.sigma_min
    print("Lehrer cfg_drop %.2f | Führung %.2f | Schüler %d Schritte | Teilschritte %d" % (teacher.cfg.cfg_drop, a.fuehrung, N, a.teil), flush=True)

    def schritt(batch, train):
        tok, x_len, mel, y_len, ref, ref_len, emo, lang = [t.to(dev) for t in batch]
        with torch.autocast(dev if dev != "cpu" else "cpu", dtype=amp):
            y_c, mu_c, m_c, g = vorbereiten(teacher, tok, x_len, mel, y_len, ref, ref_len, emo, lang, a.crop)
        B = y_c.shape[0]
        i = torch.randint(0, N, (B,), device=dev)
        t0 = (i.float() * D)
        x0 = torch.randn_like(y_c)
        tt = t0[:, None, None]
        xt = (1 - (1 - sig) * tt) * x0 + tt * y_c
        with torch.no_grad(), torch.autocast(dev, dtype=amp):
            x, h = xt, D / a.teil
            for s in range(a.teil):  # Lehrer: Mittelpunkt, geführt
                ts = t0 + s * h
                k1 = vg(teacher, x, mu_c, ts, g, m_c, a.fuehrung).float()
                x = x + h * vg(teacher, x + 0.5 * h * k1, mu_c, ts + 0.5 * h, g, m_c, a.fuehrung).float()
            ziel = x.float()
        with torch.set_grad_enabled(train), torch.autocast(dev, dtype=amp):
            v = student.dec(xt, mu_c, t0, g, m_c).float()
        pred = xt + D * v
        l = (((pred - ziel) / D) ** 2 * m_c[:, None, :]).sum() / (m_c.sum() * y_c.shape[1])
        return l

    def validieren():
        tot = 0.0
        torch.manual_seed(1)
        with torch.no_grad():
            for b in range(min(len(vds), 12)):
                tot += float(schritt(vds[b], False))
        return tot / min(len(vds), 12)

    student.eval()
    base = validieren()
    print("Ausgangswert (Schüler = Lehrer): Verlust %.4f" % base, flush=True)
    t0_ = time.time()
    step, acc, n, done = 0, 0.0, 0, False
    while not done:
        ds.reshuffle()
        loader = torch.utils.data.DataLoader(ds, batch_size=None, shuffle=False, num_workers=a.workers, prefetch_factor=4)
        for batch in loader:
            for gr in opt.param_groups:
                gr["lr"] = a.lr * min(1.0, (step + 1) / 200) * (0.1 + 0.9 * 0.5 * (1 + np.cos(np.pi * min(1.0, step / a.steps))))
            l = schritt(batch, True)
            opt.zero_grad(set_to_none=True)
            if not torch.isfinite(l):
                continue
            l.backward()
            torch.nn.utils.clip_grad_norm_(student.parameters(), 1.0)
            opt.step()
            step += 1
            with torch.no_grad():
                for pe, pm in zip(ema.parameters(), student.parameters()):
                    pe.lerp_(pm, 1 - 0.998)
            acc += float(l)
            n += 1
            if step % 25 == 0:
                print("Schritt %d | Verlust %.4f | %.2f Schritte/s | %.0f min" % (step, acc / n, step / (time.time() - t0_), (time.time() - t0_) / 60), flush=True)
                acc, n = 0.0, 0
            if step % 250 == 0:
                student.eval()
                print("  VAL Schritt %d | Verlust %.4f (Ausgang %.4f)" % (step, validieren(), base), flush=True)
                cfg = ck["cfg"].copy()
                cfg["distilliert"] = N
                torch.save({"model": student.state_dict(), "ema": ema.state_dict(), "step": step, "cfg": cfg,
                            "speakers": ck.get("speakers", [])}, os.path.join(a.out, "last.pt"))
            if step >= a.steps or time.time() - t0_ > a.hours * 3600:
                done = True
                break
    cfg = ck["cfg"].copy()
    cfg["distilliert"] = N
    torch.save({"model": student.state_dict(), "ema": ema.state_dict(), "step": step, "cfg": cfg, "speakers": ck.get("speakers", [])},
               os.path.join(a.out, "last.pt"))
    print("ENDE Schritt", step, flush=True)


if __name__ == "__main__":
    main()
