"""Training des Akustikmodells (CPU-tauglich, fortsetzbar).

Aufruf: python -m sprachki.train --data <datenordner> --out <ckpt-ordner> --steps 30000 --hours 1.9
"""
import argparse
import copy
import json
import math
import os
import random
import time

import numpy as np
import torch

from .model import Config, SprachKI
from .text import EMOTIONS, LANGS, N_SYMBOLS


class Data(torch.utils.data.Dataset):
    def __init__(self, root, max_frames=6400, emo_repeat=2, val=False, seed=0, max_dur=99.0, hui_max=0, extra=(), extra_rep=1, lang="all"):
        self.root = root
        info = json.load(open(os.path.join(root, "info.json")))
        self.speakers = info["speakers"]
        self.stats = info["stats"]
        sid = {s: i for i, s in enumerate(self.speakers)}
        meta = [json.loads(l) for l in open(os.path.join(root, "meta.jsonl"))]
        if lang != "all":  # z. B. nur Englisch trainieren
            meta = [m for m in meta if m.get("lang", "de") == lang]
        for m in meta:
            m["sid"] = sid[m["spk"]]
            m["root"] = root
        rng = random.Random(1234)
        rng.shuffle(meta)
        if hui_max:  # Deutsch-Anteil begrenzen: höchstens hui_max Sätze je HUI-Sprecher
            cnt, keep = {}, []
            for m in meta:
                if m["id"].startswith("hui_"):
                    cnt[m["spk"]] = cnt.get(m["spk"], 0) + 1
                    if cnt[m["spk"]] > hui_max:
                        continue
                keep.append(m)
            meta = keep
        self.val_items, self.items = meta[:96], meta[96:]
        # Zusatzdaten (z. B. saubere synthetische Sprache von Kokoro): eigene Ordner mit meta.jsonl und mels/
        for d in [e for e in extra if e]:
            for l in open(os.path.join(d, "meta.jsonl")):
                m = json.loads(l)
                if lang != "all" and m.get("lang", "de") != lang:
                    continue
                if m["spk"] not in sid:
                    sid[m["spk"]] = len(sid)
                    self.speakers = list(self.speakers) + [m["spk"]]
                m["sid"], m["root"], m["w"] = sid[m["spk"]], d, int(extra_rep)
                self.items.append(m)
        self.items = [m for m in self.items if m["dur"] <= max_dur or m["emo"] != 0]
        if val:
            self.items = self.val_items
        self.neutral = {}
        for i, m in enumerate(self.items):
            if m["emo"] == 0:
                self.neutral.setdefault(m["sid"], []).append(i)
        self.max_frames, self.emo_repeat, self.val = max_frames, emo_repeat, val
        self.max_bs = max(32, max_frames // 200)
        self.rng = random.Random(seed)
        self.batches = []
        self.reshuffle()

    def reshuffle(self):
        idx = []
        for i, m in enumerate(self.items):
            rep = 1 if (m["emo"] == 0 or self.val) else (self.emo_repeat + 1 if m["emo"] == 5 else self.emo_repeat)
            rep *= 1 if self.val else m.get("w", 1)
            idx += [i] * rep
        if not self.val:
            self.rng.shuffle(idx)
        # in Blöcken nach Länge sortieren -> wenig Padding
        batches = []
        for s in range(0, len(idx), 2000):
            chunk = sorted(idx[s:s + 2000], key=lambda i: self.items[i]["frames"])
            cur, mx = [], 0
            for i in chunk:
                f = self.items[i]["frames"]
                if cur and (max(mx, f) * (len(cur) + 1) > self.max_frames or len(cur) >= self.max_bs or i in cur):
                    batches.append(cur)
                    cur, mx = [], 0
                cur.append(i)
                mx = max(mx, f)
            if cur:
                batches.append(cur)
        if not self.val:
            self.rng.shuffle(batches)
        self.batches = batches

    def __len__(self):
        return len(self.batches)

    def mel(self, i):
        return np.load(os.path.join(self.items[i].get("root", self.root), "mels", self.items[i]["id"] + ".npy")).astype(np.float32)

    def __getitem__(self, b):
        ids = self.batches[b]
        rng = np.random.default_rng(b if self.val else None)
        toks, mels, refs, emo, lang = [], [], [], [], []
        for i in ids:
            m = self.items[i]
            toks.append(m["ids"])
            mels.append(self.mel(i))
            emo.append(m["emo"])
            lang.append(LANGS.index(m.get("lang", "de")))
            cand = self.neutral.get(m["sid"], [i])
            j = cand[rng.integers(len(cand))]
            if j == i and len(cand) > 1:
                j = cand[rng.integers(len(cand))]
            r = self.mel(j)
            L = int(rng.integers(140, 330))
            if r.shape[1] > L:
                o = int(rng.integers(0, r.shape[1] - L + 1))
                r = r[:, o:o + L]
            refs.append(r)
        B = len(ids)
        x_len = torch.tensor([len(t) for t in toks])
        y_len = torch.tensor([m.shape[1] for m in mels])
        r_len = torch.tensor([r.shape[1] for r in refs])
        tok = torch.zeros(B, int(x_len.max()), dtype=torch.long)
        mel = torch.zeros(B, 100, int(y_len.max()))
        ref = torch.zeros(B, 100, int(r_len.max()))
        for k in range(B):
            tok[k, : x_len[k]] = torch.tensor(toks[k])
            mel[k, :, : y_len[k]] = torch.from_numpy(mels[k])
            ref[k, :, : r_len[k]] = torch.from_numpy(refs[k])
        return tok, x_len, mel, y_len, ref, r_len, torch.tensor(emo), torch.tensor(lang)


def lr_at(step, total, base, warm=1000, floor=0.05):
    if step < warm:
        return base * (step + 1) / warm
    p = min(1.0, (step - warm) / max(1, total - warm))
    return base * (floor + (1 - floor) * 0.5 * (1 + math.cos(math.pi * p)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--steps", type=int, default=30000)
    ap.add_argument("--hours", type=float, default=1.9)
    ap.add_argument("--lr", type=float, default=4e-4)
    ap.add_argument("--max_frames", type=int, default=6400)
    ap.add_argument("--ema", type=float, default=0.999)
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--bf16", type=int, default=-1, help="bfloat16 auf der CPU: 1 an, 0 aus, -1 automatisch (nur bei AMX/AVX512-BF16)")
    ap.add_argument("--schnell", type=int, default=0, help="1 = kleineres Modell (ca. 9 Mio. Parameter) für kurze Trainingszeit")
    ap.add_argument("--crop", type=int, default=256, help="Decoder-Ausschnitt in Rahmen")
    ap.add_argument("--max_dur", type=float, default=10.0, help="längere Sätze im Training auslassen")
    ap.add_argument("--hui_max", type=int, default=0, help="höchstens so viele Sätze je deutschem HUI-Sprecher (0 = alle)")
    ap.add_argument("--device", default="auto", help="auto, cpu oder cuda")
    ap.add_argument("--workers", type=int, default=1)
    ap.add_argument("--amp", type=int, default=-1, help="gemischte Genauigkeit auf der GPU: 1 an, 0 aus, -1 automatisch")
    ap.add_argument("--cfg_drop", type=float, default=-1, help="Anteil ohne Text/Stimme am Decoder (-1 = wie im Checkpoint)")
    ap.add_argument("--extra", default="", help="Zusatzdaten-Ordner (Komma getrennt), je mit meta.jsonl und mels/")
    ap.add_argument("--extra_rep", type=int, default=1, help="Zusatzdaten so oft je Durchgang verwenden")
    ap.add_argument("--lang", default="all", help="nur diese Sprache trainieren: en, de oder all")
    ap.add_argument("--init", default="", help="Start-Checkpoint (z. B. für Feinabstimmung)")
    a = ap.parse_args()
    dev = ("cuda" if torch.cuda.is_available() else "cpu") if a.device == "auto" else a.device
    if a.bf16 < 0:
        try:
            flags = open("/proc/cpuinfo").read()
            a.bf16 = int("amx_bf16" in flags or "avx512_bf16" in flags)
        except OSError:
            a.bf16 = 0
    if dev != "cpu":
        a.bf16 = 0
    else:
        torch.set_num_threads(a.threads)
    print("Gerät:", dev, "| bf16:", a.bf16, flush=True)
    torch.manual_seed(0)
    os.makedirs(a.out, exist_ok=True)
    kw = dict(hui_max=a.hui_max, extra=a.extra.split(","), extra_rep=a.extra_rep, lang=a.lang)
    ds = Data(a.data, a.max_frames, max_dur=a.max_dur, **kw)
    vds = Data(a.data, a.max_frames, val=True, **kw)
    cfg = Config(n_sym=N_SYMBOLS, n_emo=len(EMOTIONS), n_lang=len(LANGS), mel_mean=ds.stats["mel_mean"], mel_std=ds.stats["mel_std"])
    if a.schnell:
        cfg.enc_layers, cfg.enc_ffn, cfg.dec_stages = 4, 512, 3
    if os.path.exists(os.path.join(a.out, "last.pt")):
        cfg = Config(**torch.load(os.path.join(a.out, "last.pt"), map_location="cpu")["cfg"])
    if a.init and not os.path.exists(os.path.join(a.out, "last.pt")):
        try:
            cfg.cfg_drop = float(torch.load(a.init, map_location="cpu")["cfg"].get("cfg_drop", 0.0))
        except Exception:
            pass
    if a.cfg_drop >= 0:
        cfg.cfg_drop = a.cfg_drop
    print("cfg_drop:", cfg.cfg_drop, flush=True)
    model = SprachKI(cfg).to(dev)
    ema = copy.deepcopy(model).eval()
    for p in ema.parameters():
        p.requires_grad_(False)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, betas=(0.9, 0.99), weight_decay=0.01)
    step = 0
    last = os.path.join(a.out, "last.pt")
    src = last if os.path.exists(last) else a.init
    if src:
        ck = torch.load(src, map_location="cpu")
        if src == last:
            model.load_state_dict(ck["model"])
            ema.load_state_dict(ck["ema"])
        else:  # Warmstart: nur Gewichte mit passender Form übernehmen
            for net, key in ((model, "model"), (ema, "ema")):
                own = net.state_dict()
                ok = {k: v for k, v in ck[key].items() if k in own and own[k].shape == v.shape}
                net.load_state_dict(ok, strict=False)
            print("Warmstart: %d von %d Gewichten übernommen" % (len(ok), len(own)), flush=True)
        if src == last:
            opt.load_state_dict(ck["opt"])
            step = ck["step"]
        print("geladen:", src, "Schritt", step, flush=True)
    ds.rng = random.Random(1000003 + step)  # jede Fortsetzung bekommt eine neue Reihenfolge
    torch.manual_seed(step)
    print("Parameter: %.2f Mio | %d Äußerungen | %d Sprecher | %d Batches/Epoche" % (
        sum(p.numel() for p in model.parameters()) / 1e6, len(ds.items), len(ds.speakers), len(ds)), flush=True)

    def save():
        tmp = last + ".tmp"
        torch.save({"model": model.state_dict(), "ema": ema.state_dict(), "opt": opt.state_dict(), "step": step,
                    "cfg": cfg.to_dict(), "speakers": ds.speakers}, tmp)
        os.replace(tmp, last)

    def validate():
        ema.eval()
        tot = np.zeros(3)
        torch.manual_seed(1)
        with torch.no_grad():
            for b in range(len(vds)):
                d, p, f, _ = ema.loss(*[t.to(dev) for t in vds[b]])
                tot += np.array([d.item(), p.item(), f.item()])
        torch.manual_seed(step)
        return tot / len(vds)

    amp_dt = torch.bfloat16 if (dev == "cpu" and a.bf16) else (torch.float16 if (dev != "cpu" and a.amp != 0) else None)
    dev_type = "cpu" if dev == "cpu" else "cuda"
    model.amp = amp_dt
    scaler = torch.amp.GradScaler("cuda", enabled=(dev != "cpu" and amp_dt is not None))
    print("gemischte Genauigkeit:", amp_dt, flush=True)
    t0 = tw = time.time()
    acc = np.zeros(3)
    n = 0
    model.train()
    done = False
    bad = 0
    t_save = time.time()
    while not done:
        ds.reshuffle()
        loader = torch.utils.data.DataLoader(ds, batch_size=None, shuffle=False, num_workers=a.workers, prefetch_factor=4)
        for batch in loader:
            batch = [t.to(dev) for t in batch]
            for g in opt.param_groups:
                g["lr"] = lr_at(step, a.steps, a.lr)
            with torch.autocast(dev_type, dtype=amp_dt, enabled=amp_dt is not None):
                d, p, f, _ = model.loss(*batch, crop=a.crop)
            loss = d + p + f
            opt.zero_grad(set_to_none=True)
            if not torch.isfinite(loss):
                bad += 1
                print("  nicht-endlicher Verlust übersprungen (%d)" % bad, flush=True)
                if bad > 20 and amp_dt is not None and dev != "cpu":
                    print("  gemischte Genauigkeit abgeschaltet", flush=True)
                    amp_dt = model.amp = None
                    scaler = torch.amp.GradScaler("cuda", enabled=False)
                    bad = 0
                if bad > 50:
                    raise RuntimeError("zu viele nicht-endliche Verluste")
                continue
            scaler.scale(loss).backward()
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(opt)
            scaler.update()
            step += 1
            decay = a.ema if a.init else min(a.ema, (1 + step) / (10 + step))
            with torch.no_grad():
                for pe, pm in zip(ema.parameters(), model.parameters()):
                    pe.lerp_(pm, 1 - decay)
            acc += np.array([d.item(), p.item(), f.item()])
            n += 1
            if step % 50 == 0:
                el = time.time() - t0
                print("Schritt %d | dur %.4f prior %.4f flow %.4f | lr %.2e | %.2f Schritte/s | %.0f min" % (
                    step, *(acc / n), opt.param_groups[0]["lr"], n / (time.time() - tw), el / 60), flush=True)
            if step % 500 != 0 and time.time() - t_save > 600:
                save()
                t_save = time.time()
            if step % 5000 == 0:
                save()
                import shutil
                shutil.copy(last, os.path.join(a.out, "schritt_%06d.pt" % step))
            if step % 500 == 0:
                save()
                t_save = time.time()
                v = validate()
                print("  VAL Schritt %d | dur %.4f prior %.4f flow %.4f" % (step, *v), flush=True)
                acc[:] = 0
                n = 0
                tw = time.time()
            if step >= a.steps or (time.time() - t0) > a.hours * 3600:
                done = True
                break
    save()
    print("ENDE Schritt", step, flush=True)


if __name__ == "__main__":
    main()
