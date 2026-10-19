"""Tests für das Kneser-Ney-n-Gramm-LM (stimme/stt/lm.py)."""
from __future__ import annotations

import math
import os
import random
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import pytest

from stimme.config import TEXT_DATA
from stimme.stt.lm import BOS, EOS, UNK, NGramLM


def _write(path: Path, sents: list[str]) -> str:
    path.write_text("\n".join(sents) + "\n", encoding="utf-8")
    return str(path)


# ---------------------------------------------------------------- von Hand gerechnet ----
def test_hand_computed_bigram(tmp_path):
    """Korpus 'a b', 'a b', 'a c'; Rabatte fest (0.5, 1.0, 1.5); Werte siehe Herleitung im Kommentar."""
    f = _write(tmp_path / "c.txt", ["a b", "a b", "a c"])
    d = {1: (0.5, 1.0, 1.5), 2: (0.5, 1.0, 1.5)}
    lm = NGramLM.train([f], vocab_size=100, order=2, discounts=d, dtype=np.float64)
    # Unigramm (Fortsetzungszähler a:1 b:1 c:1 </s>:2, Summe 5, gamma = (0.5*3 + 1.0*1)/5 = 0.5, Rest 0.5/5 je Wort)
    assert lm.score((), "a") == pytest.approx(math.log(0.2), abs=1e-6)
    assert lm.score((), EOS) == pytest.approx(math.log(0.3), abs=1e-6)
    assert lm.score((), UNK) == pytest.approx(math.log(0.1), abs=1e-6)
    # Bigramme (höchste Ordnung: rohe Zähler)
    assert lm.score((BOS,), "a") == pytest.approx(math.log(0.6), abs=1e-6)          # (3-1.5)/3 + 0.5*0.2
    assert lm.score(("a",), "b") == pytest.approx(math.log(1 / 3 + 0.1), abs=1e-6)  # (2-1)/3 + 0.5*0.2
    assert lm.score(("a",), "c") == pytest.approx(math.log(0.5 / 3 + 0.1), abs=1e-6)  # (1-0.5)/3 + 0.5*0.2
    assert lm.score(("b",), EOS) == pytest.approx(math.log(0.65), abs=1e-6)         # (2-1)/2 + 0.5*0.3
    # ungesehenes Bigramm: Backoff gamma(b) * p(c) = 0.5 * 0.2
    assert lm.score(("b",), "c") == pytest.approx(math.log(0.1), abs=1e-6)
    # Satz 'a b' = 0.6 * (1/3+0.1) * 0.65
    assert lm.score_sentence(["a", "b"]) == pytest.approx(math.log(0.6 * (1 / 3 + 0.1) * 0.65), abs=1e-6)
    for h in [(), (BOS,), ("a",), ("b",), ("c",), (EOS,)]:
        assert lm.normalization(h) == pytest.approx(1.0, abs=1e-6)


def test_hand_computed_trigram(tmp_path):
    """Trigramm-Ordnung: 'a b c' zweimal, 'a b d' einmal; alle Rabatte (0.5, 1.0, 1.5)."""
    f = _write(tmp_path / "c.txt", ["a b c", "a b c", "a b d"])
    d = {n: (0.5, 1.0, 1.5) for n in (1, 2, 3)}
    lm = NGramLM.train([f], vocab_size=100, order=3, discounts=d, dtype=np.float64)
    # Unigramm-Ebene: Fortsetzungszähler a:1 b:1 c:1 d:1 </s>:2 (Summe 6), gamma = (0.5*4 + 1.0*1)/6 = 0.5,
    # Rest 0.5/6 je Wort ausser <s> (V = 7 -> 6 Wörter): p(a)=p(b)=p(c)=p(d)=1/6, p(</s>)=1/6+0.5/6=0.25, p(<unk>)=1/12
    for w in "abcd":
        assert lm.score((), w) == pytest.approx(math.log(1 / 6), abs=1e-6)
    assert lm.score((), EOS) == pytest.approx(math.log(0.25), abs=1e-6)
    assert lm.score((), UNK) == pytest.approx(math.log(1 / 12), abs=1e-6)
    # Bigramm-Ebene: Kontext b hat Fortsetzungszähler c:1, d:1 -> gamma(b) = 0.5; p2(c|b) = (1-0.5)/2 + 0.5*p1(c)
    p2_cb = 0.25 + 0.5 / 6
    assert lm.score(("b",), "c") == pytest.approx(math.log(p2_cb), abs=1e-6)
    # Trigramm (a,b,c): Zähler 2, Kontext (a,b): c:2 d:1 (Summe 3), gamma = (1.0 + 0.5)/3 = 0.5
    p3 = (2 - 1.0) / 3 + 0.5 * p2_cb
    assert lm.score(("a", "b"), "c") == pytest.approx(math.log(p3), abs=1e-6)
    # ungesehenes Trigramm (b,c,b): Backoff gamma(b,c) * p2(b|c); Kontext (b,c): </s>:2 -> gamma = D(2)/2 = 0.5;
    # p2(b|c): Kontext c hat nur </s> (Zähler 1, gamma 0.5) -> 0.5 * p1(b)
    assert lm.score(("b", "c"), "b") == pytest.approx(math.log(0.5 * (0.5 * (1 / 6))), abs=1e-6)
    for h in [(), (BOS,), ("a",), ("b",), (BOS, "a"), ("a", "b"), ("b", "c"), ("c", EOS)]:
        assert lm.normalization(h) == pytest.approx(1.0, abs=1e-6)


# ------------------------------------------------ unabhängige Referenzimplementierung ----
class RefKN:
    """Naive dict-Implementierung des gleichen Modells (gewichtete Fortsetzungszähler, Rabatte aus Zähler-Zählern)."""

    def __init__(self, sources, vocab, order):
        self.order, self.vocab = order, list(vocab)
        vset = set(vocab)
        raw_f = []
        for sents, w in sources:
            raw = {n: Counter() for n in range(1, order + 1)}
            for s in sents:
                toks = [BOS] + [x if x in vset else UNK for x in s.split()] + [EOS]
                for n in range(1, order + 1):
                    for i in range(len(toks) - n + 1):
                        raw[n][tuple(toks[i: i + n])] += 1
            raw_f.append((raw, w))
        self.a = {}
        for n in range(1, order + 1):
            a: Counter = Counter()
            if n == order:
                for raw, w in raw_f:
                    for g, c in raw[n].items():
                        a[g] += w * c
            else:
                for raw, w in raw_f:
                    left = defaultdict(set)
                    for g in raw[n + 1]:
                        left[g[1:]].add(g[0])
                    for g in raw[n]:
                        first_bos = g[0] == BOS
                        if first_bos and n == 1:
                            continue
                        a[g] += w * (raw[n][g] if first_bos else len(left[g]))
            self.a[n] = {g: c for g, c in a.items() if c > 0}
        self.D = {}
        for n in range(1, order + 1):
            cc = Counter(min(c, 5) for c in self.a[n].values())
            n1, n2, n3, n4 = (cc[i] for i in range(1, 5))
            if n1 < 1 or n2 < 1:  # Rückfall wie in lm.py (bei gewichteten Zählern möglich)
                self.D[n] = (0.5, 1.0, 1.5)
                continue
            y = n1 / (n1 + 2 * n2)
            d1 = 1 - 2 * y * n2 / n1
            d2 = 2 - 3 * y * n3 / n2 if n3 > 0 else d1 + 0.5
            d3 = 3 - 4 * y * n4 / n3 if n3 > 0 and n4 > 0 else d2
            self.D[n] = (min(max(d1, 0.05), 0.99), min(max(d2, 0.05), 1.99), min(max(d3, 0.05), 2.99))
        self.ctx = {n: defaultdict(list) for n in range(1, order + 1)}
        for n in range(2, order + 1):
            for g, c in self.a[n].items():
                self.ctx[n][g[:-1]].append((g[-1], c))

    def d(self, n, c):
        return self.D[n][0] if c == 1 else self.D[n][1] if c == 2 else self.D[n][2]

    def p(self, h, w):
        n = len(h) + 1
        if n == 1:
            tot = sum(self.a[1].values())
            gam = sum(self.d(1, c) for c in self.a[1].values()) / tot
            c = self.a[1].get((w,), 0)
            return (max(c - self.d(1, c), 0) / tot if c else 0.0) + gam / (len(self.vocab) - 1)
        kids = self.ctx[n].get(tuple(h))
        low = self.p(h[1:], w)
        if not kids:
            return low
        tot = sum(c for _, c in kids)
        gam = sum(self.d(n, c) for _, c in kids) / tot
        c = self.a[n].get(tuple(h) + (w,), 0)
        return (max(c - self.d(n, c), 0) / tot if c else 0.0) + gam * low


def _random_corpus(rng, n_sent, words):
    out = []
    for _ in range(n_sent):
        L = rng.randint(2, 9)
        # Zipf-artig + etwas Struktur, damit Zähler 1..>=4 vorkommen
        out.append(" ".join(rng.choices(words, weights=[1 / (i + 1) for i in range(len(words))], k=L)))
    return out


def test_matches_reference_implementation(tmp_path):
    rng = random.Random(7)
    words = [f"w{i}" for i in range(22)]
    s1 = _random_corpus(rng, 900, words)
    s2 = _random_corpus(rng, 250, words[:12])
    f1, f2 = _write(tmp_path / "a.txt", s1), _write(tmp_path / "b.txt", s2)
    vocab = [UNK, BOS, EOS] + words[:20]  # w20, w21 sind OOV -> <unk>
    lm = NGramLM.train_full([f1, (f2, 2)], order=3, vocab=vocab).prune(None, dtype=np.float64)
    ref = RefKN([(s1, 1), (s2, 2)], vocab, 3)
    hists = [(), (BOS,), (BOS, "w0"), ("w0",), ("w1", "w0"), ("w3", "w3"), ("w19", "w18"), (EOS,), ("w5", "w20"), ("w2", "w1")]
    worst = 0.0
    for h in hists:
        hh = tuple(x if x in set(vocab) else UNK for x in h)
        for w in vocab:
            if w == BOS:
                continue
            want = math.log(ref.p(hh[-2:], w))
            got = lm.score(h, w)
            worst = max(worst, abs(want - got))
    assert worst < 1e-5, worst
    # Normalisierung über alle Historien dieses Satzes
    for h in hists:
        assert lm.normalization(h) == pytest.approx(1.0, abs=1e-6)


# ------------------------------------------------------------------------- Pruning ----
@pytest.fixture(scope="module")
def mini_full(tmp_path_factory):
    rng = random.Random(3)
    words = [f"x{i}" for i in range(60)]
    sents = _random_corpus(rng, 3000, words)
    d = tmp_path_factory.mktemp("lm")
    f = _write(d / "c.txt", sents)
    return NGramLM.train_full([f], vocab_size=70, order=3), sents


def test_pruning_keeps_normalization(mini_full):
    full, sents = mini_full
    base = full.prune(None, dtype=np.float64)
    n0 = base.n_entries()
    prev = n0[3]
    for theta in (0.5, 2.0, 6.0):
        lm = full.prune(theta, dtype=np.float64)
        n = lm.n_entries()
        assert n[3] < prev and n[2] <= n0[2]
        prev = n[3]
        for h in [(), (BOS,), ("x0",), ("x1", "x0"), (BOS, "x2"), ("x5", "x9"), ("x40", "x41")]:
            assert lm.normalization(h) == pytest.approx(1.0, abs=1e-6), (theta, h)
    # Perplexität auf den Trainingssätzen: Pruning verschlechtert nur mässig, bleibt weit unter dem Unigramm
    p_full = base.perplexity(sents[:500])["ppl"]
    p_pruned = full.prune(2.0).perplexity(sents[:500])["ppl"]
    assert p_pruned >= p_full * 0.999
    assert p_pruned < p_full * 1.5


def test_prune_none_equals_full_score(mini_full):
    full, _ = mini_full
    lm = full.prune(None, dtype=np.float32)
    # gesehenes Trigramm = gespeicherter Wert, Backoff-Pfad für ungesehenes
    k = full.keys[3][5]
    h1, h2, w = int(k >> np.uint64(36)), int((k >> np.uint64(18)) & np.uint64(2**18 - 1)), int(k & np.uint64(2**18 - 1))
    assert lm.score_ids(h1, h2, w) == pytest.approx(math.log(float(full.p[3][5])), abs=1e-6)


# --------------------------------------------------------- Speichern / Perplexität ----
def test_save_load_roundtrip(mini_full, tmp_path):
    full, sents = mini_full
    lm = full.prune(1.0)
    size = lm.save(tmp_path / "lm.bin")
    assert size == (tmp_path / "lm.bin").stat().st_size and size > 0
    lm2 = NGramLM.load(tmp_path / "lm.bin")
    assert lm2.vocab == lm.vocab and lm2.order == 3
    rng = random.Random(1)
    for _ in range(200):
        h = tuple(rng.choice(lm.vocab[3:]) for _ in range(rng.randint(0, 2)))
        w = rng.choice(lm.vocab[2:])
        assert lm2.score(h, w) == pytest.approx(lm.score(h, w), abs=0.02)  # float16-Ablage
    assert lm2.normalization((BOS,)) == pytest.approx(1.0, abs=0.01)
    assert lm2.perplexity(sents[:100])["ppl"] == pytest.approx(lm.perplexity(sents[:100])["ppl"], rel=0.01)


def test_perplexity_matches_scoring(mini_full):
    full, sents = mini_full
    lm = full.prune(1.0)
    sub = sents[:40]
    total = sum(lm.score_sentence(s.split()) for s in sub)
    count = sum(len(s.split()) + 1 for s in sub)
    res = lm.perplexity(sub)
    assert res["ppl"] == pytest.approx(math.exp(-total / count), rel=1e-5)
    assert res["n_sentences"] == 40 and res["oov_rate"] == 0.0


def test_ppl_better_than_baselines(tmp_path):
    rng = random.Random(11)
    words = [f"v{i}" for i in range(30)]
    # Daten 2. Ordnung: Folgewort hängt (zu 80 %) deterministisch von den beiden Vorgängern ab
    sents = []
    for _ in range(7000):
        s = [rng.choice(words), rng.choice(words)]
        for _ in range(rng.randint(2, 7)):
            if rng.random() < 0.8:
                s.append(words[(words.index(s[-1]) * 7 + words.index(s[-2]) * 3 + 1) % 30])
            else:
                s.append(rng.choice(words))
        sents.append(" ".join(s))
    f = _write(tmp_path / "c.txt", sents[:6000])
    held = sents[6000:]
    uni = NGramLM.train([f], vocab_size=40, order=1).perplexity(held)["ppl"]
    bi = NGramLM.train([f], vocab_size=40, order=2).perplexity(held)["ppl"]
    tri = NGramLM.train([f], vocab_size=40, order=3).perplexity(held)["ppl"]
    assert tri < 0.7 * bi < 0.7 * 0.9 * uni


# ------------------------------------------------------------------ echtes Modell ----
REAL = Path(os.environ.get("STIMME_LM", TEXT_DATA / "lm.bin"))


@pytest.mark.skipif(not REAL.exists(), reason="kein echtes LM unter $STIMME_DATA/text/lm.bin")
def test_real_lm_smoke():
    lm = NGramLM.load(REAL)
    assert lm.order >= 2 and lm.vocab_size > 50_000
    for h in [(), (BOS,), ("der",), ("in", "der"), ("ich", "habe")]:
        assert lm.normalization(h) == pytest.approx(1.0, abs=0.02), h
    good = lm.score_sentence("das ist ein sehr schönes haus".split())
    bad = lm.score_sentence("haus schönes sehr ein ist das".split())
    assert good > bad + 3
    assert lm.score(("das", "ist"), "ein") > lm.score(("das", "ist"), "zwölf") + 1


def test_vocab_helpers(tmp_path):
    f = _write(tmp_path / "c.txt", ["haus hof", "haus tor", "hund"])
    lm = NGramLM.train([f], vocab_size=50, order=2, dtype=np.float32)
    assert "haus" in lm and "xyz" not in lm and UNK not in lm
    assert lm.has_prefix("ha") and lm.has_prefix("haus") and lm.has_prefix("h") and not lm.has_prefix("hx") and not lm.has_prefix("z")
    assert lm.word_id("xyz") == 0
    # OOV im Verlauf wird wie <unk> behandelt
    assert lm.score(("xyz",), "haus") == lm.score((UNK,), "haus")
