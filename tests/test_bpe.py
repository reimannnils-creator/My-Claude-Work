"""Tests für den eigenen BPE-Tokenizer und den Zeichen-Tokenizer (stimme.text.bpe)."""
from __future__ import annotations

import json
import random
from collections import Counter

import pytest

from stimme.config import STT_DATA
from stimme.text.bpe import (
    BLANK,
    CHARS,
    WORD_MARK,
    BPETokenizer,
    CharTokenizer,
    load_tokenizer,
    main as bpe_main,
    token_stats,
)

TEXTS = [
    "die kleine katze schläft auf dem warmen sofa",
    "der große hund jagt die kleine katze durch den garten",
    "im garten blühen die ersten blumen des frühlings",
    "straße und fußball gehören zusammen sagte der müller",
    "die katze und der hund schlafen auf dem sofa im garten",
    "über den dächern der stadt scheint die sonne",
] * 5


def _random_corpus(seed: int, n: int = 300) -> list[str]:
    rng = random.Random(seed)
    syll = ["ge", "ste", "ber", "ein", "ung", "sch", "lich", "au", "ß", "ä", "ö", "ü", "th", "en", "er", "ch", "ie", "ka", "ta", "mo"]
    vocab = ["".join(rng.choice(syll) for _ in range(rng.randint(1, 4))) for _ in range(120)]
    return [" ".join(rng.choice(vocab) for _ in range(rng.randint(3, 9))) for _ in range(n)]


def naive_bpe(texts: list[str], vocab_size: int) -> list[tuple[str, str]]:
    """Langsame Referenz: Paare nach jedem Merge komplett neu zählen, Tie-Break wie in der Implementierung (kleinste IDs zuerst)."""
    tokens = [BLANK, WORD_MARK, *CHARS]
    tid = {t: i for i, t in enumerate(tokens)}
    wc = Counter(w for t in texts for w in t.split())
    words = {(WORD_MARK, *w): c for w, c in wc.items()}
    merges = []
    while len(tokens) < vocab_size:
        pc: Counter = Counter()
        for w, c in words.items():
            for p in zip(w, w[1:]):
                pc[p] += c
        if not pc:
            break
        best = min(pc, key=lambda p: (-pc[p], tid[p[0]], tid[p[1]]))
        merges.append(best)
        new = best[0] + best[1]
        tid[new] = len(tokens)
        tokens.append(new)
        nw = {}
        for w, c in words.items():
            out, i = [], 0
            while i < len(w):
                if i + 1 < len(w) and (w[i], w[i + 1]) == best:
                    out.append(new)
                    i += 2
                else:
                    out.append(w[i])
                    i += 1
            nw[tuple(out)] = nw.get(tuple(out), 0) + c
        words = nw
    return merges


def test_base_layout():
    tok = BPETokenizer()
    assert tok.n_vocab == 32 == len(CHARS) + 2
    assert tok.id_to_token[0] == BLANK and tok.token_to_id[BLANK] == 0 and tok.blank_id == 0
    assert tok.id_to_token[1] == WORD_MARK == "▁"
    assert "".join(tok.id_to_token[2:]) == CHARS
    assert tok.encode("ab") == [1, 2, 3]
    assert tok.decode([1, 2, 3]) == "ab"


def test_train_vocab_size_and_ids():
    for size in (64, 100, 150):
        tok = BPETokenizer.train(TEXTS, size)
        assert tok.n_vocab <= size
        assert len(set(tok.id_to_token)) == tok.n_vocab
        assert all(tok.token_to_id[t] == i for i, t in enumerate(tok.id_to_token))
    big = BPETokenizer.train(_random_corpus(1), 200)
    assert big.n_vocab == 200  # genug Daten -> genau die Zielgröße
    # sehr kleines Korpus: bricht ab, wenn keine Paare mehr übrig sind
    tiny = BPETokenizer.train(["ab ab"], 500)
    assert tiny.n_vocab == 32 + 2  # ▁a, ▁ab
    assert tiny.encode("ab") == [tiny.token_to_id["▁ab"]]
    with pytest.raises(ValueError):
        BPETokenizer.train(TEXTS, 10)


def test_merge_matches_naive_reference():
    for seed, size in ((1, 80), (2, 150), (3, 260)):
        corpus = _random_corpus(seed)
        tok = BPETokenizer.train(corpus, size)
        assert tok.merges == naive_bpe(corpus, size)
    assert BPETokenizer.train(TEXTS, 120).merges == naive_bpe(TEXTS, 120)


def test_first_merge_is_most_frequent_pair():
    tok = BPETokenizer.train(["abc abc abc xyz"], 40)
    assert tok.merges[0] == (WORD_MARK, "a")  # ▁a (3x), ab (3x), bc (3x), ▁x... -> kleinste ID gewinnt den Gleichstand
    assert tok.merges[1] in {("ab", "c"), ("▁a", "b"), ("b", "c")}


def test_roundtrip_training_and_unseen_text():
    tok = BPETokenizer.train(TEXTS, 100)
    for t in TEXTS[:6]:
        ids = tok.encode(t)
        assert 0 not in ids and all(0 < i < tok.n_vocab for i in ids)
        assert tok.decode(ids) == t
    unseen = "zwölf boxkämpfer jagen quer über den großen sylter deich"
    assert tok.decode(tok.encode(unseen)) == unseen
    assert tok.encode("") == [] and tok.decode([]) == ""
    # Mehrfach-Leerzeichen werden zusammengefasst
    assert tok.decode(tok.encode("  die   katze ")) == "die katze"


def test_roundtrip_all_chars_and_random_words():
    tok = BPETokenizer.train(_random_corpus(5), 220)
    rng = random.Random(0)
    for _ in range(200):
        s = " ".join("".join(rng.choice(CHARS) for _ in range(rng.randint(1, 12))) for _ in range(rng.randint(1, 6)))
        assert tok.decode(tok.encode(s)) == s


def test_determinism_and_save_load(tmp_path):
    corpus = _random_corpus(7)
    a = BPETokenizer.train(corpus, 180)
    b = BPETokenizer.train(list(reversed(corpus)), 180)  # Reihenfolge der Eingabe darf nichts ändern
    assert a.merges == b.merges and a.id_to_token == b.id_to_token
    p1, p2 = tmp_path / "a.json", tmp_path / "b.json"
    a.save(p1)
    b.save(p2)
    assert p1.read_bytes() == p2.read_bytes()
    d = json.loads(p1.read_text(encoding="utf-8"))
    assert d["version"] == 1 and d["type"] == "bpe" and d["n_vocab"] == 180 and d["vocab"][0] == BLANK and d["word_marker"] == WORD_MARK
    c = BPETokenizer.load(p1)
    assert c.n_vocab == a.n_vocab and c.merges == a.merges and c.id_to_token == a.id_to_token and c.token_to_id == a.token_to_id
    for t in corpus[:50]:
        assert c.encode(t) == a.encode(t)
    c.save(tmp_path / "c.json")
    assert (tmp_path / "c.json").read_bytes() == p1.read_bytes()
    assert not list(tmp_path.glob("*.tmp"))


def test_load_rejects_bad_files(tmp_path):
    tok = BPETokenizer.train(TEXTS, 60)
    d = tok.to_dict()
    bad = dict(d, version=99)
    (tmp_path / "v.json").write_text(json.dumps(bad), encoding="utf-8")
    with pytest.raises(ValueError):
        BPETokenizer.load(tmp_path / "v.json")
    bad = dict(d, vocab=d["vocab"][:-1])
    (tmp_path / "w.json").write_text(json.dumps(bad), encoding="utf-8")
    with pytest.raises(ValueError):
        BPETokenizer.load(tmp_path / "w.json")


def test_unknown_chars_blank_and_invalid_ids():
    tok = BPETokenizer.train(TEXTS, 80)
    assert tok.encode("die 3 katzen") == tok.encode("die  katzen")  # Ziffer wird übersprungen
    with pytest.raises(ValueError):
        tok.encode("die 3 katzen", strict=True)
    ids = tok.encode("die katze")
    assert tok.decode([0, *ids[:2], 0, 0, *ids[2:], 0]) == "die katze"  # Blanks werden ignoriert
    with pytest.raises(ValueError):
        tok.decode([tok.n_vocab])
    with pytest.raises(ValueError):
        tok.decode([-1])


def test_word_start_flags_and_greedy_order():
    tok = BPETokenizer.train(TEXTS, 100)
    ws = tok.word_start
    assert len(ws) == tok.n_vocab and not ws[0] and ws[1]
    # jedes Wort beginnt mit einem Wortanfangs-Token und enthält danach keines mehr
    for w in "die katze schläft".split():
        ids = tok.encode(w)
        assert ws[ids[0]] and not any(ws[i] for i in ids[1:])
    # Kodierung = Merges in Lernreihenfolge: ein Wort aus dem Training wird mit höchstens so vielen Tokens kodiert wie Zeichen+1
    assert len(tok.encode("katze")) <= 6


def test_cache_consistency():
    tok = BPETokenizer.train(_random_corpus(2), 150)
    s = _random_corpus(9, 20)
    first = [tok.encode(t) for t in s]
    assert first == [tok.encode(t) for t in s]  # zweiter Durchlauf aus dem Cache identisch
    fresh = BPETokenizer(tok.merges)
    assert first == [fresh.encode(t) for t in s]


def test_char_tokenizer(tmp_path):
    ct = CharTokenizer()
    assert ct.n_vocab == 32 and ct.id_to_token[0] == BLANK
    s = "straße für größe"
    ids = ct.encode(s)
    assert len(ids) == len(s.replace(" ", "")) + len(s.split())  # je Buchstabe ein Token + je Wort ein Marker
    assert ct.decode(ids) == s
    assert CharTokenizer.train(["egal"], 999).n_vocab == 32
    ct.save(tmp_path / "c.json")
    for loaded in (load_tokenizer(tmp_path / "c.json"), BPETokenizer.load(tmp_path / "c.json"), CharTokenizer.load(tmp_path / "c.json")):
        assert isinstance(loaded, CharTokenizer) and loaded.decode(loaded.encode(s)) == s
    with pytest.raises(ValueError):
        CharTokenizer(merges=[("a", "b")])
    # gleiche Schnittstelle wie BPE
    for attr in ("n_vocab", "token_to_id", "id_to_token", "encode", "decode", "save", "load", "word_start", "blank_id"):
        assert hasattr(ct, attr)
    assert load_tokenizer(_save(BPETokenizer.train(TEXTS, 60), tmp_path / "b.json")).n_vocab == BPETokenizer.train(TEXTS, 60).n_vocab


def _save(tok, p):
    tok.save(p)
    return p


def test_token_stats():
    rows = [{"text": t, "n_frames": 100 * (len(t) // 14 + 2) + 1} for t in TEXTS[:6]]
    st = token_stats(BPETokenizer.train(TEXTS, 100), rows)
    for k in ("tokens_per_second_mean", "tokens_per_second_p95", "tokens_per_word", "share_ratio_gt_0.6", "share_ctc_infeasible"):
        assert k in st
    assert st["tokens_per_word"] >= 1.0
    sc = token_stats(CharTokenizer(), rows)
    assert sc["tokens_per_second_mean"] > st["tokens_per_second_mean"]  # Zeichen-Tokens sind länger als BPE


def test_cli_train(tmp_path):
    rows = [{"id": str(i), "text": t, "speaker": "1", "n_frames": 100 * (len(t) // 12 + 1) + 1, "offset": 0} for i, t in enumerate(TEXTS)]
    jl = tmp_path / "train.jsonl"
    jl.write_text("\n".join(json.dumps(r) for r in rows), encoding="utf-8")
    bpe_main(["train", "--jsonl", str(jl), "--out", str(tmp_path), "--sizes", "48", "64", "--default", "64"])
    assert (tmp_path / "bpe_48.json").exists() and (tmp_path / "bpe_64.json").exists()
    assert (tmp_path / "bpe.json").read_bytes() == (tmp_path / "bpe_64.json").read_bytes()
    stats = json.loads((tmp_path / "bpe_stats.json").read_text(encoding="utf-8"))
    assert {"48", "64", "char"} <= set(stats)


def test_train_speed_many_words():
    """Wortfrequenzen nutzen: 400k Wortvorkommen, aber nur ~2k verschiedene Wörter -> deutlich unter 10 s."""
    import time

    rng = random.Random(0)
    base = _random_corpus(11, 100)
    words = [w for t in base for w in t.split()]
    corpus = [" ".join(rng.choice(words) for _ in range(10)) for _ in range(40_000)]
    t0 = time.time()
    BPETokenizer.train(corpus, 300)
    assert time.time() - t0 < 10


@pytest.mark.skipif(not (STT_DATA / "bpe.json").exists(), reason="stt/bpe.json nicht vorhanden")
def test_real_bpe_file():
    tok = BPETokenizer.load(STT_DATA / "bpe.json")
    assert tok.n_vocab == 512
    s = "die gefahr war groß und wurde dadurch noch erhöht"
    assert tok.decode(tok.encode(s)) == s
    assert tok.id_to_token[0] == BLANK
