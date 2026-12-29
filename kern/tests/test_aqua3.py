"""Tests für kern.aqua3: Wörterbuch aus Spender-Merges nachbauen und Daten umstellen."""
import json
import os
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern.aqua3 import Umsetzer, baue_tokenizer, pruefe_masken  # noqa: E402
from kern.export import hf_tokenizer_json  # noqa: E402
from kern.tokenizer import SPECIAL_TOKENS, train_tokenizer  # noqa: E402

DE = ["Die Wissenschaft ist möglich, sagt der Fuchs über den faulen Hund. " * 2,
      "Grüße aus Köln! Die Straße ist schön und die Bäckerei hat Brötchen.",
      "def haupt():\n    return der_wert + 1\n", "Hallo Welt, das ist ein Test mit Zahlen 12345."] * 20
EN = ["the quick brown fox jumps over the lazy dog. " * 3, "def main():\n    return the_value + 1\n",
      "Hello world, this is a tokenizer test with some English words and numbers 12345.",
      "Wissenschaft and science are words; möglich is German."] * 20


@pytest.fixture(scope="module")
def toks():
    return train_tokenizer(DE, 300, verbose=False), train_tokenizer(EN, 380, verbose=False)


def _chat(tok, turns):
    msgs = [{"role": r, "content": c} for r, c in turns]
    return tok.render_chat(msgs, add_generation_prompt=False, with_mask=True)


def test_gespraeche_masken_und_sondertoken(toks):
    alt, neu = toks
    assert alt.special_to_id["<|im_start|>"] != neu.special_to_id["<|im_start|>"]  # verschiedene Nummern
    a_ids, a_m = _chat(alt, [("system", "Du bist Aqua 2.0."), ("user", "Hallo!"), ("assistant", "Grüße aus Köln!")])
    b_ids, b_m = _chat(alt, [("user", "What is 2+2?"), ("assistant", "4"), ("user", "Thanks"),
                             ("assistant", "You are welcome.")])
    u = Umsetzer(alt, neu)
    gespraeche = u.gespraeche(a_ids + b_ids, a_m + b_m)
    # ohne Systemanweisung ist ein Folgezug nicht von einem neuen Gespräch zu unterscheiden -> dort getrennt
    assert len(gespraeche) == 3
    ids = [x for g in gespraeche for x in g[0]]
    assert neu.decode(ids, skip_special=False) == alt.decode(a_ids + b_ids, skip_special=False)
    antworten = falsch = 0
    for g_ids, g_m in gespraeche:
        assert len(g_ids) == len(g_m)
        x, y = pruefe_masken(neu, g_ids, g_m)
        antworten, falsch = antworten + x, falsch + y
    assert (antworten, falsch) == (3, 0)
    # die alte Fassung besteht dieselbe Prüfung
    assert pruefe_masken(alt, a_ids + b_ids, a_m + b_m) == (3, 0)


def test_strom_behaelt_dokumentgrenzen(toks):
    alt, neu = toks
    eot_a, eot_n = alt.special_to_id["<|endoftext|>"], neu.special_to_id["<|endoftext|>"]
    ids = alt.encode("Die Straße ist schön.") + [eot_a] + alt.encode("def haupt():\n    return 1\n")
    out = Umsetzer(alt, neu).strom(ids)
    i = out.index(eot_n)
    assert neu.decode(out[:i]) == "Die Straße ist schön."
    assert neu.decode(out[i + 1:]) == "def haupt():\n    return 1\n"


def test_baue_tokenizer_trennt_wie_der_spender(toks, tmp_path):
    spender, _ = toks
    pfad = os.path.join(tmp_path, "tokenizer.json")
    with open(pfad, "w", encoding="utf-8") as f:
        json.dump(hf_tokenizer_json(spender), f, ensure_ascii=False)
    from kern.donor import DonorTokenizer
    sp = DonorTokenizer(pfad)
    # Auswahl = alle Merges des Spenders in seiner Reihenfolge (256 Bytes, dann Merges, dann Sondertoken)
    u2b = {sp.to_unicode(bytes([x])): x for x in range(256)}
    with open(pfad, encoding="utf-8") as f:
        merges = [tuple(m.split(" ")) if isinstance(m, str) else tuple(m) for m in json.load(f)["model"]["merges"]]
    zuordnung = [sp.vocab[s] for s, x in sorted(u2b.items(), key=lambda kv: kv[1])]
    zuordnung += [sp.vocab[a + b] for a, b in merges]
    zuordnung += [-1] * len(SPECIAL_TOKENS)
    tok, _ = baue_tokenizer(pfad, zuordnung)
    assert tok.vocab_size == len(zuordnung)
    for text in ("Grüße aus Köln!", "def haupt():\n    return der_wert + 1\n", "Zahlen 12345 und ∑ Zeichen"):
        ids = tok.encode(text)
        assert [zuordnung[i] for i in ids] == sp.encode(text)
        assert tok.decode(ids) == text
