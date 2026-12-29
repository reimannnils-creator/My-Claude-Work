# Kaggle-CPU-Job (Internet an): Trainingsdaten für Aqua 2.0 mit dem größeren Wörterbuch (65.536 Token).
#
# Eingaben (Kernel-Quellen): genau eine Chat-Datenquelle (sft/rows.json, rows.bin, mask.bin, tokenizer.json) -
# am besten aqua3-sft-data (kaggle/jobs/sft_job.py mit aqua3-init als Quelle, schon mit dem neuen Wörterbuch,
# wird unverändert übernommen); eine mit dem alten Wörterbuch gebaute wird je Gespräch neu zerlegt - und die
# Vortrainings-Datenkernel (data/manifest.json + *.bin, altes Wörterbuch).
# Das neue Wörterbuch wird aus der tokenizer.json des Spenders und der eingebetteten ZUORDNUNG nachgebaut.
# Ergebnis /kaggle/working/sft/{rows.json, rows.bin, mask.bin, tokenizer.json}: die Chat-Gespräche neu zerlegt
# und dicht gepackt, dazu TEXT_TOKENS reiner Text aus den Datenkernels (Maske 1 auf allem; hält das
# Sprachmodell breit und heilt die Schnittstelle), Zeilen gemischt.
import base64
import glob
import json
import os
import sys
import time
import zlib
from multiprocessing import get_context

REPO = "Qwen/Qwen3-4B-Base"
REVISION = "906bfd4b4dc7f14ee4320094d8b41684abff8539"
ZUORDNUNG = "{{ZUORDNUNG}}"
TOKENIZER_SHA1 = "{{TOKENIZER_SHA1}}"
TEXT_TOKENS = float("{{TEXT_TOKENS}}")     # neue Token reiner Text (etwa)
MIX = r'''{{MIX}}'''                       # Anteile je Domäne (JSON)
INPUT, WORK, TMP = "/kaggle/input", "/kaggle/working", "/kaggle/tmp"
OUT = os.path.join(WORK, "sft")
STUECK = 65536                             # alte Token je Textaufgabe
RAND = 200_000                             # am Ende jedes Shards nicht benutzt (dort liegen die Prüffenster)
SEED = 3

U = None  # Umsetzer (je Prozess vom Elternprozess geerbt)


def sha1(pfad: str) -> str:
    import hashlib
    with open(pfad, "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()


def chat_teil(arg):
    """Zeilen [a, b) der alten Chat-Daten -> Liste (ids int32, maske uint8) je Gespräch, dazu Zählwerte."""
    import numpy as np
    from kern.aqua3 import pruefe_masken
    rows_pfad, mask_pfad, L, pad, a, b = arg
    rows = np.memmap(rows_pfad, dtype=np.int32, mode="r").reshape(-1, L)[a:b]
    mask = np.memmap(mask_pfad, dtype=np.uint8, mode="r").reshape(-1, L)[a:b]
    out, ant, falsch, alt_token = [], 0, 0, 0
    for r, m in zip(rows, mask):
        n = int((r != pad).sum())
        alt_token += n
        for ids, ms in U.gespraeche(r[:n], m[:n]):
            x, y = pruefe_masken(U.neu, ids, ms)
            ant, falsch = ant + x, falsch + y
            out.append((np.asarray(ids[:L], np.int32), np.asarray(ms[:L], np.uint8)))
    return out, ant, falsch, alt_token


def text_teil(arg):
    """Ein Stück eines Text-Shards (alte Token) neu zerlegt."""
    import numpy as np
    domaene, pfad, start, n = arg
    ids = np.memmap(pfad, dtype=np.uint16, mode="r")[start:start + n]
    return domaene, np.asarray(U.strom(ids.tolist()), np.int32)


def text_aufgaben(shards, anteile, ziel_token, rng):
    """Zufällige, nicht überlappende Stücke je Domäne (ohne das Ende jedes Shards)."""
    je_domaene = {}
    for domaene, pfad, n in shards:
        frei = max(0, n - RAND)
        je_domaene.setdefault(domaene, []).extend((pfad, s, min(STUECK, frei - s)) for s in range(0, frei, STUECK)
                                                  if frei - s >= 4096)
    gewicht = {d: w for d, w in anteile.items() if d in je_domaene and w > 0}
    ges = sum(gewicht.values())
    aufgaben = []
    for d, w in sorted(gewicht.items()):
        kand = je_domaene[d]
        k = min(len(kand), int(round(ziel_token * w / ges / STUECK)) + 1)
        for i in rng.permutation(len(kand))[:k]:
            pfad, s, n = kand[int(i)]
            aufgaben.append((d, pfad, s, n))
        print(f"  Text {d}: {k} Stücke aus {len(kand)}", flush=True)
    return aufgaben


def packe(beispiele, text_zeilen, L, pad, out_dir, seed=SEED, val_frac=0.005, fertig=()):
    """Gespräche dicht in Zeilen (ein Gespräch nie geteilt), dazu fertige Chat-Zeilen (ids, maske) und
    Textzeilen; alle Zeilen gemischt speichern."""
    import numpy as np
    rng = np.random.default_rng(seed)
    zeilen = []
    cur_i, cur_m, voll = [], [], 0

    def ablegen(teile_i, teile_m):
        r = np.full(L, pad, np.int32)
        m = np.zeros(L, np.uint8)
        a = np.concatenate(teile_i)
        r[:a.size] = a
        m[:a.size] = np.concatenate(teile_m)
        zeilen.append((r, m))

    for i in rng.permutation(len(beispiele)):
        ids, ms = beispiele[int(i)]
        if not ms.any():
            continue
        if voll + ids.size > L and cur_i:
            ablegen(cur_i, cur_m)
            cur_i, cur_m, voll = [], [], 0
        cur_i.append(ids)
        cur_m.append(ms)
        voll += ids.size
    if cur_i:
        ablegen(cur_i, cur_m)
    zeilen.extend(fertig)
    n_chat = len(zeilen)
    for r in text_zeilen:
        z = np.full(L, pad, np.int32)
        m = np.zeros(L, np.uint8)
        z[:r.size] = r
        m[:r.size] = 1
        zeilen.append((z, m))
    reihenfolge = rng.permutation(len(zeilen))
    n_val = max(1, int(len(zeilen) * val_frac)) if len(zeilen) > 20 else 0
    os.makedirs(out_dir, exist_ok=True)
    ziele = 0
    with open(os.path.join(out_dir, "rows.bin"), "wb") as fr, open(os.path.join(out_dir, "mask.bin"), "wb") as fm:
        for i in reihenfolge:
            r, m = zeilen[int(i)]
            r.tofile(fr)
            m.tofile(fm)
            ziele += int(m.sum())
    meta = {"rows": len(zeilen), "row_len": L, "val_rows": n_val, "examples": len(beispiele),
            "chat_zeilen": n_chat, "text_zeilen": len(zeilen) - n_chat, "ziele": ziele}
    with open(os.path.join(out_dir, "rows.json"), "w") as f:
        json.dump(meta, f)
    return meta


def treffer(*teile):
    """Dateien unter INPUT, ohne Doppel (Kaggle kann dieselbe Kernel-Ausgabe unter zwei Pfaden einhängen)."""
    return sorted({os.path.realpath(p): p for p in glob.glob(os.path.join(INPUT, "**", *teile), recursive=True)}.values())


def main() -> int:
    global U
    t0 = time.time()
    import numpy as np
    from kern import donor
    from kern.aqua3 import Umsetzer, baue_tokenizer
    from kern.tokenizer import Tokenizer

    sft = treffer("sft", "rows.json")
    if len(sft) != 1:
        raise SystemExit(f"Genau eine Chat-Datenquelle erwartet, gefunden: {sft}")
    sft_dir = os.path.dirname(sft[0])
    alt_toks = treffer("data", "tokenizer.json")
    # Wörterbuch der Textdaten (alt): das der Datenkernel, sonst das der Chat-Daten
    if len({sha1(p) for p in alt_toks}) > 1:
        raise SystemExit(f"Die Datenkernel nutzen verschiedene Wörterbücher: {alt_toks}")
    alt = Tokenizer.load(alt_toks[0] if alt_toks else os.path.join(sft_dir, "tokenizer.json"))
    orig_url = donor._hf_url
    donor._hf_url = lambda repo, fname, base_url=None, revision=REVISION: orig_url(repo, fname, base_url, revision)
    dl = os.path.join(TMP, "donor")
    donor.download_hf(REPO, dl, files=["tokenizer.json"])
    z = np.frombuffer(zlib.decompress(base64.b64decode(ZUORDNUNG)), dtype=np.int32)
    neu, _ = baue_tokenizer(os.path.join(dl, "tokenizer.json"), z)
    os.makedirs(OUT, exist_ok=True)
    neu.save(os.path.join(OUT, "tokenizer.json"))
    if sha1(os.path.join(OUT, "tokenizer.json")) != TOKENIZER_SHA1:
        raise SystemExit("tokenizer.json weicht vom lokal gebauten ab")
    U = Umsetzer(alt, neu)
    print(f"Wörterbücher bereit ({time.time() - t0:.0f} s)", flush=True)

    with open(sft[0]) as f:
        meta = json.load(f)
    L, n_rows = int(meta["row_len"]), int(meta["rows"])
    pad_alt, pad_neu = alt.special_to_id["<|pad|>"], neu.special_to_id["<|pad|>"]
    rows_pfad, mask_pfad = os.path.join(sft_dir, "rows.bin"), os.path.join(sft_dir, "mask.bin")
    schon_neu = sha1(os.path.join(sft_dir, "tokenizer.json")) == TOKENIZER_SHA1
    if schon_neu and not alt_toks and TEXT_TOKENS > 0:
        raise SystemExit("Für den Text fehlt das alte Wörterbuch (data/tokenizer.json der Datenkernel)")

    ctx = get_context("fork")
    n_proz = max(1, os.cpu_count() or 1)
    beispiele, fertig, ant, falsch, alt_token = [], [], 0, 0, 0
    if schon_neu:  # Chat-Daten schon mit dem neuen Wörterbuch gebaut (kaggle/jobs/sft_job.py): unverändert
        r_alle = np.fromfile(rows_pfad, np.int32).reshape(-1, L)
        m_alle = np.fromfile(mask_pfad, np.uint8).reshape(-1, L)
        assert len(r_alle) == len(m_alle) == n_rows and int(r_alle.max()) < neu.vocab_size
        fertig = [(r_alle[i], m_alle[i]) for i in range(n_rows)]
        print(f"Chat: {n_rows} Zeilen schon mit dem neuen Wörterbuch, unverändert übernommen", flush=True)
    with ctx.Pool(n_proz) as pool:
        auf = [] if schon_neu else [(rows_pfad, mask_pfad, L, pad_alt, a, min(a + 400, n_rows))
                                    for a in range(0, n_rows, 400)]
        for k, (teil, x, y, n) in enumerate(pool.imap(chat_teil, auf)):
            beispiele += teil
            ant, falsch, alt_token = ant + x, falsch + y, alt_token + n
            if k % 25 == 0:
                print(f"  Chat: {min((k + 1) * 400, n_rows)}/{n_rows} Zeilen ({time.time() - t0:.0f} s)", flush=True)
        if not schon_neu:
            neu_token = sum(i.size for i, _ in beispiele)
            print(f"Chat: {alt_token / 1e6:.1f} Mio. alte -> {neu_token / 1e6:.1f} Mio. neue Token, "
                  f"{len(beispiele)} Gespräche, {ant} Antworten, {falsch} falsche Masken", flush=True)
            if falsch:
                raise SystemExit("Lernmasken stimmen nicht - Abbruch")

        shards = []
        for man in treffer("data", "manifest.json"):
            d = os.path.dirname(man)
            with open(man) as f:
                for s in json.load(f)["shards"]:
                    shards.append((s["domain"], os.path.join(d, s["file"]), int(s["tokens"])))
        anteile = json.loads(MIX)
        rng = np.random.default_rng(SEED)
        aufgaben = text_aufgaben(shards, anteile, TEXT_TOKENS, rng) if TEXT_TOKENS > 0 else []
        puffer, text_zeilen = {}, []
        for k, (dom, ids) in enumerate(pool.imap(text_teil, aufgaben)):
            a = np.concatenate([puffer.get(dom, np.empty(0, np.int32)), ids])
            voll = (a.size // L) * L
            text_zeilen.extend(np.array_split(a[:voll], voll // L) if voll else [])
            puffer[dom] = a[voll:]
            if k % 200 == 0:
                print(f"  Text: {k + 1}/{len(aufgaben)} Stücke ({time.time() - t0:.0f} s)", flush=True)

    m = packe(beispiele, text_zeilen, L, pad_neu, OUT, fertig=fertig)
    text_token = sum(t.size for t in text_zeilen)
    print(f"Fertig in {time.time() - t0:.0f} s: {m} (Text {text_token / 1e6:.1f} Mio. Token)", flush=True)
    return 0


if __name__ == "__main__" and os.environ.get("KERN_JOB_NOMAIN") != "1":
    sys.exit(main())
