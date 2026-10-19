#!/usr/bin/env python
"""Training/Auswertung des Groß-/Kleinschreibungs- und Interpunktionsmodells (``stimme.stt.punct``). Siehe docs/STT_PUNKT.md.

Teilbefehle (alles unter ``$STIMME_DATA/punct/`` bzw. ``runs/<name>/``)::

    python scripts/train_punct.py prepare [--max-words 12000000]          # Daten aufbereiten (CPU-Zeit: einige Minuten)
    python scripts/train_punct.py train --run punct1 --threads 1 --max-minutes 45 [--resume]
    python scripts/train_punct.py eval  --run punct1 [--tune-bias]         # Metriken + Beispiele (Checkpoint oder punct.pt)
    python scripts/train_punct.py export --run punct1                      # fp16 -> models/stt/punct.pt

Lange Läufe nur über ``scripts/run_bg.sh <name> 1 nice -n 10 <python> scripts/train_punct.py ...``.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import pickle
import random
import signal
import sys
import time
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))

from stimme.config import DATA, MODELS, RAW, RUNS, TTS_DATA  # noqa: E402
from stimme.stt import punct as P  # noqa: E402

PDIR = DATA / "punct"
CKPT_EVERY_S = 180.0


def log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


# ================================================================================================ prepare
class Stream:
    """Sammelt Sätze als flache Arrays (Wort-Typ-ID, Schreibung, Satzzeichen) + Satzanfänge."""

    def __init__(self, vocab: dict[str, int]):
        self.vocab = vocab
        self.wid: list[int] = []
        self.case: list[int] = []
        self.punct: list[int] = []
        self.starts: list[int] = []

    def add(self, sent) -> None:
        self.starts.append(len(self.wid))
        for w, c, p in sent:
            i = self.vocab.get(w)
            if i is None:
                i = self.vocab[w] = len(self.vocab)
            self.wid.append(i)
            self.case.append(c)
            self.punct.append(p)

    def arrays(self) -> dict:
        return {"wid": np.asarray(self.wid, np.int32), "case": np.asarray(self.case, np.int8),
                "punct": np.asarray(self.punct, np.int8), "starts": np.asarray(self.starts, np.int64)}


def wiki_sentences(shard: Path, frac: float, seed: int, row_groups=None, max_articles: int | None = None):
    """Liefert je Artikel eine Liste Sätze; Artikel werden mit Wahrscheinlichkeit ``frac`` gezogen."""
    import pyarrow.parquet as pq

    rng = random.Random(seed)
    pf = pq.ParquetFile(str(shard))
    n_art = 0
    for g in (row_groups if row_groups is not None else range(pf.num_row_groups)):
        for text in pf.read_row_group(g, columns=["text"]).column("text").to_pylist():
            if rng.random() > frac:
                continue
            sents = []
            for line in text.split("\n"):
                line = line.strip()
                if len(line) < 30 or line[0] in "*#=|:;-•" or line[-1] not in ".!?":
                    continue
                sents.extend(P.label_paragraph(line))
            n_art += 1
            yield sents
            if max_articles and n_art >= max_articles:
                return


def cmd_prepare(a) -> None:
    PDIR.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    vocab: dict[str, int] = {}
    wiki = Stream(vocab)
    th = Stream(vocab)
    ev: dict[str, list] = {"wiki_dev": [], "wiki_test": [], "th_val": [], "th_test": []}

    # Thorsten (nur Satzzeichen nutzbar; Schreibung maskiert)
    n_th = 0
    for line in open(TTS_DATA / "manifest.jsonl", encoding="utf-8"):
        d = json.loads(line)
        sents = P.label_paragraph(d["text"].strip(), keep_case=False)
        for s in sents:
            if d["split"] == "train":
                th.add(s)
                n_th += len(s)
            elif d["split"] == "val":
                ev["th_val"].append(s)
            else:
                ev["th_test"].append(s)
    log(f"Thorsten: {n_th} Trainings-Wörter, {len(th.starts)} Sätze, val {len(ev['th_val'])} test {len(ev['th_test'])} Sätze")

    # Wikipedia: Evaluation aus Shard 10 (disjunkt zum Training aus Shard 1)
    ev_words = 0
    for sents in wiki_sentences(RAW / "wiki_de" / "wiki-00010.parquet", 0.04, 7, row_groups=range(0, 12)):
        key = "wiki_dev" if ev_words < a.dev_words else "wiki_test"
        ev[key].extend(sents)
        ev_words += sum(len(s) for s in sents)
        if ev_words >= a.dev_words + a.test_words:
            break
    log(f"Wiki-Eval: dev {sum(map(len, ev['wiki_dev']))} Wörter, test {sum(map(len, ev['wiki_test']))} Wörter")

    # Wikipedia-Training (Shard 1)
    n = 0
    for sents in wiki_sentences(RAW / "wiki_de" / "wiki-00001.parquet", a.frac, 1):
        for s in sents:
            wiki.add(s)
            n += len(s)
        if n >= a.max_words:
            break
        if len(wiki.starts) % 20000 < len(sents):
            log(f"  {n} Wörter, Vokabular {len(vocab)}, {time.time() - t0:.0f} s")
    log(f"Wiki-Training: {n} Wörter, {len(wiki.starts)} Sätze, Typen {len(vocab)}")

    # Typen nach Häufigkeit sortieren
    cnt = np.bincount(np.concatenate([wiki.arrays()["wid"], th.arrays()["wid"]]), minlength=len(vocab))
    order = np.argsort(-cnt, kind="stable")
    rank = np.empty(len(vocab), np.int32)
    rank[order] = np.arange(len(vocab), dtype=np.int32)
    words = [None] * len(vocab)
    for w, i in vocab.items():
        words[rank[i]] = w
    out = {}
    for name, s in (("wiki", wiki), ("th", th)):
        arr = s.arrays()
        arr["wid"] = rank[arr["wid"]]
        out.update({f"{name}_{k}": v for k, v in arr.items()})
    np.savez(PDIR / "train.npz", **out)
    (PDIR / "words.txt").write_text("\n".join(words) + "\n", encoding="utf-8")
    np.save(PDIR / "feats.npy", P.feature_matrix(words))
    np.save(PDIR / "counts.npy", cnt[order].astype(np.int64))
    with open(PDIR / "eval.pkl", "wb") as f:
        pickle.dump({k: [([w for w, _, _ in s], [c for _, c, _ in s], [p for _, _, p in s]) for s in v] for k, v in ev.items()}, f)
    top = cnt[order][:30000].sum() / cnt.sum()
    stats = {"wiki_words": n, "th_words": n_th, "types": len(vocab), "top30k_coverage": float(top),
             "singletons": int((cnt == 1).sum()), "seconds": round(time.time() - t0)}
    (PDIR / "stats.json").write_text(json.dumps(stats, indent=1))
    log(f"fertig: {stats}")


# ================================================================================================= train
def load_train():
    z = np.load(PDIR / "train.npz")
    words = (PDIR / "words.txt").read_text(encoding="utf-8").split("\n")[:-1]
    return z, words


def make_batch(rng: np.random.Generator, z, emb_map, feats, n_words_emb: int, bs: int, p_th: float, noise: bool,
               q_starts: dict | None = None, q_boost: float = 0.0):
    srcs = []
    Ls = rng.integers(12, P.WINDOW + 1, size=bs)
    T = int(Ls.max())
    V = len(emb_map) - 1  # Zeile V = Padding
    wid = np.full((bs, T), V, np.int64)
    case = np.full((bs, T), P.IGNORE, np.int64)
    punct = np.full((bs, T), P.IGNORE, np.int64)
    for b in range(bs):
        pre = "th" if rng.random() < p_th else "wiki"
        w, c, p, st = z[pre + "_wid"], z[pre + "_case"], z[pre + "_punct"], z[pre + "_starts"]
        N = len(w)
        L = int(Ls[b])
        if q_boost and rng.random() < q_boost and len(q_starts[pre]):
            s = int(q_starts[pre][rng.integers(len(q_starts[pre]))])  # Satz mit ? oder ! (selten in Wikipedia)
        elif rng.random() < 0.7:
            s = int(st[rng.integers(len(st))])
        else:
            s = int(rng.integers(0, N - L))
        e = min(s + L, N)
        n = e - s
        wid[b, :n] = w[s:e]
        case[b, :n] = c[s:e]
        punct[b, :n] = p[s:e]
        if punct[b, n - 1] < P.P_PERIOD:  # abgeschnittenes Ende: Schlusszeichen nicht lernbar (Inferenz erzwingt es)
            punct[b, n - 1] = P.IGNORE
    mask = wid != V
    if noise:
        sub = mask & (rng.random((bs, T)) < 0.01)
        wid = np.where(sub, rng.integers(0, min(n_words_emb, V), size=(bs, T)), wid)
    ids = emb_map[wid]
    if noise:
        ids = np.where(mask & (rng.random((bs, T)) < 0.10), 0, ids)
    return ids, feats[wid], mask, case, punct


def cmd_train(a) -> None:
    import torch
    from torch import nn

    torch.set_num_threads(a.threads)
    torch.manual_seed(0)
    run = RUNS / a.run
    run.mkdir(parents=True, exist_ok=True)
    z, words = load_train()
    z = {k: z[k] for k in z.files}
    n_emb = P.DEFAULT_CFG["n_words"] - 1
    V = len(words)
    emb_map = np.zeros(V + 1, np.int64)
    emb_map[:V] = np.where(np.arange(V) < n_emb, np.arange(V) + 1, 0)
    feats = np.zeros((V + 1, P.N_FEATS), np.int64)
    feats[:V] = np.load(PDIR / "feats.npy")
    cfg = dict(P.DEFAULT_CFG)
    model = build_model_cfg(cfg)
    n_params = sum(p.numel() for p in model.parameters())
    decay = [p for n, p in model.named_parameters() if p.ndim >= 2 and "emb" not in n]
    other = [p for n, p in model.named_parameters() if not (p.ndim >= 2 and "emb" not in n)]
    opt = torch.optim.AdamW([{"params": decay, "weight_decay": 0.01}, {"params": other, "weight_decay": 0.0}],
                            lr=a.lr, betas=(0.9, 0.98))
    step, spent = 0, 0.0
    q_starts = {}
    for pre in ("wiki", "th"):
        st_, pu = z[pre + "_starts"], z[pre + "_punct"]
        ends = np.append(st_[1:] - 1, len(pu) - 1)
        q_starts[pre] = st_[pu[ends] >= P.P_QUESTION]
    if a.init:
        model.load_state_dict(torch.load(a.init, map_location="cpu", weights_only=False)["model"])
        log(f"Gewichte aus {a.init}")
    ck = run / "ckpt_last.pt"
    if a.resume and ck.is_file():
        st = torch.load(ck, map_location="cpu", weights_only=False)
        model.load_state_dict(st["model"])
        opt.load_state_dict(st["opt"])
        step, spent = st["step"], st["train_seconds"]
        log(f"Fortsetzung bei Schritt {step}, {spent / 60:.1f} min bereits trainiert")
    budget = a.max_minutes * 60.0
    log(f"Modell {n_params / 1e6:.2f} M Parameter, Vokabular {V} Typen, Batch {a.bs}, Budget {a.max_minutes} min, {a.threads} Thread(s)")
    stop = {"sig": False}
    signal.signal(signal.SIGTERM, lambda *_: stop.__setitem__("sig", True))

    def save() -> None:
        tmp = run / "ckpt_last.pt.tmp"
        torch.save({"model": model.state_dict(), "opt": opt.state_dict(), "step": step, "train_seconds": spent,
                    "config": cfg, "args": vars(a)}, tmp)
        os.replace(tmp, ck)

    ce = nn.CrossEntropyLoss(ignore_index=P.IGNORE)
    model.train()
    t_last_ck = time.time()
    t_log = time.time()
    acc = {"loss": 0.0, "case": 0.0, "punct": 0.0, "n": 0}
    metrics = open(run / "metrics.jsonl", "a")
    t_prev = time.time()
    while spent < budget:
        rng = np.random.default_rng(1000 + step)
        ids, ft, mask, case, punct = make_batch(rng, z, emb_map, feats, n_emb, a.bs, a.p_thorsten, True, q_starts, a.q_boost)
        frac = spent / budget
        lr = a.lr * min(1.0, (step + 1) / a.warmup) * (0.03 + 0.97 * 0.5 * (1 + math.cos(math.pi * frac)))
        for g in opt.param_groups:
            g["lr"] = lr
        ids_t, ft_t, mask_t = torch.from_numpy(ids), torch.from_numpy(ft), torch.from_numpy(mask)
        case_t, punct_t = torch.from_numpy(case), torch.from_numpy(punct)
        with torch.autocast("cpu", dtype=torch.bfloat16, enabled=a.bf16):
            lc, lp = model(ids_t, ft_t, mask_t)
        lc, lp = lc.float(), lp.float()
        l_case, l_punct = ce(lc.reshape(-1, 3), case_t.reshape(-1)), ce(lp.reshape(-1, 5), punct_t.reshape(-1))
        loss = l_case + l_punct
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        step += 1
        now = time.time()
        spent += now - t_prev
        t_prev = now
        with torch.no_grad():
            mc, mp = case_t != P.IGNORE, punct_t != P.IGNORE
            acc["loss"] += float(loss)
            acc["case"] += float((lc.argmax(-1) == case_t)[mc].float().mean())
            acc["punct"] += float((lp.argmax(-1) == punct_t)[mp].float().mean())
            acc["n"] += 1
        if now - t_log > 30:
            n = acc["n"]
            rec = {"step": step, "loss": acc["loss"] / n, "case_acc": acc["case"] / n, "punct_acc": acc["punct"] / n, "lr": lr,
                   "words_s": n * a.bs * 38 / (now - t_log), "spent_min": spent / 60}
            log(f"step {step} loss {rec['loss']:.4f} case {rec['case_acc']:.4f} punct {rec['punct_acc']:.4f} lr {lr:.2e} "
                f"~{rec['words_s']:.0f} W/s, {spent / 60:.1f}/{a.max_minutes} min")
            metrics.write(json.dumps(rec) + "\n")
            metrics.flush()
            acc = {"loss": 0.0, "case": 0.0, "punct": 0.0, "n": 0}
            t_log = now
        if now - t_last_ck > CKPT_EVERY_S or stop["sig"]:
            save()
            t_last_ck = time.time()
            t_prev = t_last_ck
            if stop["sig"]:
                log("SIGTERM: Checkpoint geschrieben, Ende")
                sys.exit(143)
    save()
    log(f"Training fertig: {step} Schritte, {spent / 60:.1f} min")


def build_model_cfg(cfg):
    return P.build_model(cfg)


# =============================================================================================== export
def _vocab_top(n: int) -> list[str]:
    return (PDIR / "words.txt").read_text(encoding="utf-8").split("\n")[: n - 1]


def load_punctuator(run: str | None, path: str | None, bias=None) -> P.Punctuator:
    import torch

    if path:
        return P.Punctuator.load(path)
    st = torch.load(RUNS / run / "ckpt_last.pt", map_location="cpu", weights_only=False)
    model = P.build_model(st["config"])
    model.load_state_dict(st["model"])
    return P.Punctuator(model, _vocab_top(st["config"]["n_words"]), st["config"], bias)


def cmd_export(a) -> None:
    import torch

    st = torch.load(RUNS / a.run / "ckpt_last.pt", map_location="cpu", weights_only=False)
    meta = {"steps": st["step"], "train_minutes": round(st["train_seconds"] / 60, 1), "punct_bias": None,
            "data": "wiki_de shard 1 (Sätze) + thorsten train (nur Satzzeichen)"}
    bj = RUNS / a.run / "punct_bias.json"
    if bj.is_file():
        meta["punct_bias"] = json.loads(bj.read_text())
    ev = RUNS / a.run / "eval.json"
    if ev.is_file():
        meta["eval"] = json.loads(ev.read_text())
    sd = {k: v.half() for k, v in st["model"].items()}
    out = Path(a.out) if a.out else MODELS / "stt" / "punct.pt"
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".pt.tmp")
    torch.save({"config": st["config"], "state_dict": sd, "vocab": _vocab_top(st["config"]["n_words"]), "meta": meta}, tmp)
    os.replace(tmp, out)
    log(f"exportiert: {out} ({out.stat().st_size / 1e6:.1f} MB)")
    p = P.Punctuator.load(out)
    log("Probe: " + p.restore("das ist ein kleiner test wie spät ist es"))


# ================================================================================================== eval
def chunks_from(sents, min_words: int = 25, max_words: int = 56):
    cur: list = []
    for s in sents:
        if cur and len(cur[0]) + len(s[0]) > max_words:
            yield cur
            cur = []
        if not cur:
            cur = [list(s[0]), list(s[1]), list(s[2])]
        else:
            cur[0] += s[0]
            cur[1] += s[1]
            cur[2] += s[2]
        if len(cur[0]) >= min_words:
            yield cur
            cur = []
    if cur and len(cur[0]) >= 6:
        yield cur


def evaluate(pz: P.Punctuator, sents, with_case: bool) -> dict:
    gp, pp, gc, pc, first = [], [], [], [], []
    n_words, t0 = 0, time.perf_counter()
    for words, case, punct in chunks_from(sents):
        c, p = pz.tag(words)
        n_words += len(words)
        gp += punct
        pp += p
        gc += case
        pc += c
        first += [i == 0 or punct[i - 1] >= P.P_PERIOD for i in range(len(words))]
    dt = time.perf_counter() - t0
    res = {"words": n_words, "words_per_s": n_words / dt, "punct": P.punct_scores(gp, pp)}
    gp_a = np.asarray(gp)
    res["punct_acc_all_words"] = float((np.asarray(pp) == gp_a).mean())
    if with_case:
        g, p, f = np.asarray(gc), np.asarray(pc), np.asarray(first)
        res["case_acc"] = float((g == p).mean())
        res["case_acc_not_sentence_initial"] = float((g == p)[~f].mean())
        res["case_acc_lowercase_baseline_not_initial"] = float((g[~f] == 0).mean())
        for name, k in (("title", 1), ("upper", 2)):
            tp, fp, fn = int(((g == k) & (p == k) & ~f).sum()), int(((g != k) & (p == k) & ~f).sum()), int(((g == k) & (p != k) & ~f).sum())
            res[f"case_{name}_not_initial"] = dict(zip(("p", "r", "f1"), P.prf(tp, fp, fn)), n=int(((g == k) & ~f).sum()))
    return res


def tune_bias(pz: P.Punctuator, sents) -> list[float]:
    """Koordinatensuche der Logit-Verschiebung je Satzzeichen-Klasse auf dem Dev-Satz (max. Summe F1 Komma/Punkt/Frage)."""
    import torch

    logp, gold = [], []
    for words, case, punct in chunks_from(sents):
        _, pp = pz.predict_proba(words)
        logp.append(np.log(pp + 1e-9))
        gold.append(np.asarray(punct))
    lp, g = np.concatenate(logp), np.concatenate(gold)
    bias = np.zeros(5)

    def score(b):
        pr = (lp + b).argmax(1)
        s = P.punct_scores(g, pr)
        return s["komma"]["f1"] + s["punkt"]["f1"] + s["frage"]["f1"]

    best = score(bias)
    for _ in range(3):
        for k in (1, 2, 3, 4):
            for d in np.arange(-1.5, 1.51, 0.25):
                b = bias.copy()
                b[k] = d
                s = score(b)
                if s > best + 1e-6:
                    best, bias = s, b
    log(f"Bias {bias.tolist()} -> Dev-Summe-F1 {best:.4f}")
    return bias.tolist()


def cmd_eval(a) -> None:
    import torch

    torch.set_num_threads(1)
    ev = pickle.load(open(PDIR / "eval.pkl", "rb"))
    pz = load_punctuator(a.run, a.path)
    if a.tune_bias:
        bias = tune_bias(pz, ev["wiki_dev"] + ev["th_val"])
        (RUNS / a.run / "punct_bias.json").write_text(json.dumps(bias))
        pz.punct_bias = torch.tensor(bias, dtype=torch.float32)
    elif (RUNS / a.run / "punct_bias.json").is_file() and not a.path:
        pz.punct_bias = torch.tensor(json.loads((RUNS / a.run / "punct_bias.json").read_text()), dtype=torch.float32)
    out = {"wiki_test": evaluate(pz, ev["wiki_test"], True), "thorsten_test": evaluate(pz, ev["th_test"] + ev["th_val"], False)}
    for k, v in out.items():
        pr = v["punct"]
        extra = ""
        if "case_acc" in v:
            extra = (f"  Schreibung: Acc {v['case_acc']:.4f} (nicht-satzinitial {v['case_acc_not_sentence_initial']:.4f}, "
                     f"Basis alles-klein {v['case_acc_lowercase_baseline_not_initial']:.4f}), "
                     f"Initial-groß F1 {v['case_title_not_initial']['f1']:.4f}")
        log(f"{k}: {v['words']} Wörter, {v['words_per_s']:.0f} W/s | Komma F1 {pr['komma']['f1']:.4f} (P {pr['komma']['p']:.3f}/R {pr['komma']['r']:.3f}) "
            f"Punkt F1 {pr['punkt']['f1']:.4f} Frage F1 {pr['frage']['f1']:.4f} (n={pr['frage']['n']}) Ausruf F1 {pr['ausruf']['f1']:.4f} "
            f"(n={pr['ausruf']['n']}) alle F1 {pr['alle']['f1']:.4f}{extra}")
    (RUNS / a.run / "eval.json").write_text(json.dumps(out, indent=1))
    rng = random.Random(3)
    for src, k in (("wiki_test", 7), ("th_test", 3)):
        cs = list(chunks_from(ev[src], min_words=8, max_words=30))
        for words, case, punct in rng.sample(cs, k):
            gold = " ".join(P.apply_case(w, max(c, 0)) + P.PUNCT_MARKS[p] for w, c, p in zip(words, case, punct)) if src == "wiki_test" \
                else " ".join(w + P.PUNCT_MARKS[p] for w, p in zip(words, punct))
            print(f"\n[{src}] EIN : {' '.join(words)}\n       AUS : {pz.restore(' '.join(words))}\n       REF : {gold}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("prepare")
    s.add_argument("--max-words", type=int, default=12_000_000)
    s.add_argument("--frac", type=float, default=0.13, help="Anteil der Artikel aus Shard 1")
    s.add_argument("--dev-words", type=int, default=40_000)
    s.add_argument("--test-words", type=int, default=150_000)
    s = sub.add_parser("train")
    s.add_argument("--run", default="punct1")
    s.add_argument("--threads", type=int, default=1)
    s.add_argument("--max-minutes", type=float, default=45.0)
    s.add_argument("--bs", type=int, default=64)
    s.add_argument("--lr", type=float, default=1.5e-3)
    s.add_argument("--p-thorsten", type=float, default=0.08)
    s.add_argument("--bf16", action=argparse.BooleanOptionalAction, default=True)
    s.add_argument("--resume", action="store_true")
    s.add_argument("--init", default=None, help="Gewichte eines Checkpoints übernehmen (Feintuning, neuer Optimizer)")
    s.add_argument("--warmup", type=int, default=300)
    s.add_argument("--q-boost", type=float, default=0.0, help="Anteil der Beispiele, die an einem ?/!-Satz beginnen")
    s = sub.add_parser("eval")
    s.add_argument("--run", default="punct1")
    s.add_argument("--path", default=None, help="punct.pt statt Lauf-Checkpoint")
    s.add_argument("--tune-bias", action="store_true")
    s = sub.add_parser("export")
    s.add_argument("--run", default="punct1")
    s.add_argument("--out", default=None)
    a = ap.parse_args()
    {"prepare": cmd_prepare, "train": cmd_train, "eval": cmd_eval, "export": cmd_export}[a.cmd](a)


if __name__ == "__main__":
    main()
