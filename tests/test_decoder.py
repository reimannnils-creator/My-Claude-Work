"""Tests für greedy_decode und CTCBeamSearch (stimme/stt/decoder.py)."""
from __future__ import annotations

import random

import numpy as np
import pytest

from stimme.stt.decoder import CTCBeamSearch, DecodeResult, greedy_decode
from stimme.stt.lm import NGramLM
from stimme.text.bpe import BPETokenizer, CharTokenizer

TOK = CharTokenizer()  # <blank>, ▁, a-z, ä, ö, ü, ß
V = TOK.n_vocab


# ----------------------------------------------------------- synthetische Posteriors ----
def make_logp(tokens, rng, peak=0.95, v=V, dur=(1, 2), gap=(0, 2), lead=2, tail=2):
    """Frame-Pfad für ``tokens`` (mit Wiederholungen -> Blank dazwischen); liefert (logp, erste Frames je Token)."""
    labels: list[int] = [0] * lead
    starts: list[int] = []
    prev = None
    for t in tokens:
        g = rng.randint(*gap)
        if t == prev:
            g = max(g, 1)  # CTC: zwischen gleichen Token braucht es ein Blank
        labels += [0] * g
        starts.append(len(labels))
        labels += [t] * rng.randint(*dur)
        prev = t
    labels += [0] * tail
    probs = np.empty((len(labels), v))
    nrng = np.random.default_rng(rng.randint(0, 10**6))
    for i, lab in enumerate(labels):
        noise = nrng.dirichlet(np.full(v, 0.3))
        row = noise * (1 - peak)
        row[lab] += peak
        probs[i] = row / row.sum()
    return np.log(probs), starts


def test_greedy_clean_and_frames():
    rng = random.Random(1)
    ids = TOK.encode("hallo welt")  # enthält 'l','l' -> Wiederholung
    logp, starts = make_logp(ids, rng)
    res = greedy_decode(logp, TOK)
    assert isinstance(res, DecodeResult)
    assert res.tokens == ids and res.text == "hallo welt"
    assert res.frames == starts
    assert len(res.frames) == len(res.tokens)
    assert res.score < 0


def test_greedy_empty_and_all_blank():
    assert greedy_decode(np.zeros((0, V)), TOK).text == ""
    lp = np.full((5, V), -10.0)
    lp[:, 0] = -0.01
    r = greedy_decode(lp, TOK)
    assert r.tokens == [] and r.frames == []


def test_beam_without_lm_equals_greedy_on_clean_input():
    rng = random.Random(2)
    for text in ["das ist ein haus", "grüße aus köln", "ssss aaa", "straße"]:
        ids = TOK.encode(text)
        logp, starts = make_logp(ids, rng, peak=0.97)
        g = greedy_decode(logp, TOK)
        b = CTCBeamSearch(TOK, None, beam_size=8, word_bonus=0.0).decode(logp)
        assert g.tokens == b.tokens == ids
        assert b.text == text
        assert b.frames == starts, (text, b.frames, starts)


def test_beam1_lmweight0_close_to_greedy():
    rng = random.Random(3)
    same = 0
    n = 40
    for i in range(n):
        text = " ".join("".join(rng.choice("abcdeghilmnrstu") for _ in range(rng.randint(1, 6))) for _ in range(rng.randint(2, 5)))
        ids = TOK.encode(text)
        logp, _ = make_logp(ids, rng, peak=0.85)
        g = greedy_decode(logp, TOK)
        b = CTCBeamSearch(TOK, None, beam_size=1, lm_weight=0.0, word_bonus=0.0, top_k=V).decode(logp)
        same += g.tokens == b.tokens
    assert same >= int(0.95 * n)


def test_deterministic():
    rng = random.Random(4)
    ids = TOK.encode("wir fahren morgen nach berlin")
    logp, _ = make_logp(ids, rng, peak=0.6)
    bs = CTCBeamSearch(TOK, None, beam_size=12)
    r1, r2 = bs.decode(logp), bs.decode(logp)
    r3 = CTCBeamSearch(TOK, None, beam_size=12).decode(logp)
    assert (r1.tokens, r1.frames, r1.score) == (r2.tokens, r2.frames, r2.score) == (r3.tokens, r3.frames, r3.score)


# ------------------------------------------------------------------- mit LM ----
@pytest.fixture(scope="module")
def mini_lm(tmp_path_factory):
    sents = (
        ["das haus ist alt"] * 30 + ["er hat ein haus"] * 30 + ["er hat das buch"] * 20 + ["sie hut das"] * 1
        + ["ein alter mann hat ein altes haus"] * 10 + ["das buch ist neu"] * 15 + ["ich sehe das haus"] * 15
    )
    f = tmp_path_factory.mktemp("lm") / "c.txt"
    f.write_text("\n".join(sents) + "\n", encoding="utf-8")
    return NGramLM.train([str(f)], vocab_size=100, order=3, dtype=np.float32)


def ambiguous_logp(text, positions, rng, margin=0.0, peak=0.95):
    """Sauberes logp für ``text``; an ``positions`` (Token-Index -> (alt_id)) wird zwischen Soll- und Alternativ-Token
    gemischt: Alternative bekommt etwas MEHR akustische Masse (margin>0 -> Akustik sagt fälschlich Alternative)."""
    ids = TOK.encode(text)
    logp, starts = make_logp(ids, rng, peak=peak, dur=(1, 1), gap=(0, 0))
    p = np.exp(logp)
    for tok_idx, alt in positions.items():
        fr = starts[tok_idx]
        want = ids[tok_idx]
        total = p[fr, want] + p[fr, alt]
        p[fr, alt] = total * (0.5 + margin)
        p[fr, want] = total * (0.5 - margin)
    return np.log(p / p.sum(axis=1, keepdims=True)), ids


def test_lm_flips_ambiguous_decision(mini_lm):
    rng = random.Random(5)
    text = "er hat ein haus"
    # Position des 'a' in 'hat' (Token-Index: ▁ e r ▁ h a t -> 5) wird akustisch als 'u' ('hut') bevorzugt
    logp, ids = ambiguous_logp(text, {5: TOK.token_to_id["u"]}, rng, margin=0.05)
    greedy = greedy_decode(logp, TOK)
    assert greedy.text == "er hut ein haus"
    no_lm = CTCBeamSearch(TOK, None, beam_size=8, word_bonus=0.0).decode(logp)
    assert no_lm.text == "er hut ein haus"
    with_lm = CTCBeamSearch(TOK, mini_lm, beam_size=8, lm_weight=0.8, word_bonus=0.5).decode(logp)
    assert with_lm.text == "er hat ein haus"
    # LM-Gewicht 0 -> wieder die akustische Entscheidung
    assert CTCBeamSearch(TOK, mini_lm, beam_size=8, lm_weight=0.0, word_bonus=0.0).decode(logp).text == "er hut ein haus"


def test_lm_fixes_oov_variant(mini_lm):
    rng = random.Random(6)
    # 'heus' ist OOV, 'haus' bekannt; Akustik bevorzugt knapp 'e'
    logp, _ = ambiguous_logp("das haus ist alt", {6: TOK.token_to_id["e"]}, rng, margin=0.04)
    assert greedy_decode(logp, TOK).text == "das heus ist alt"
    r = CTCBeamSearch(TOK, mini_lm, beam_size=8, lm_weight=0.5, word_bonus=0.5).decode(logp)
    assert r.text == "das haus ist alt"


def test_oov_survives_with_strong_acoustics(mini_lm):
    rng = random.Random(7)
    ids = TOK.encode("das xylophon ist alt")
    logp, _ = make_logp(ids, rng, peak=0.98)
    r = CTCBeamSearch(TOK, mini_lm, beam_size=8, lm_weight=0.5, word_bonus=0.5).decode(logp)
    assert r.text == "das xylophon ist alt"
    assert "xylophon" in r.words


def test_result_words_frames_and_streaming(mini_lm):
    rng = random.Random(8)
    ids = TOK.encode("das buch ist neu")
    logp, starts = make_logp(ids, rng, peak=0.95)
    bs = CTCBeamSearch(TOK, mini_lm, beam_size=8)
    full = bs.decode(logp)
    assert full.text == "das buch ist neu" and full.words == ["das", "buch", "ist", "neu"]
    assert full.frames == starts
    assert full.am_score < 0 and full.score == pytest.approx(full.am_score + full.lm_score)
    st = bs.stream()
    for i in range(0, len(logp), 7):
        st.feed(logp[i: i + 7])
        part = st.partial()
        assert part.tokens == full.tokens[: len(part.tokens)] or i < len(logp) - 7
    fin = st.finalize()
    assert (fin.tokens, fin.frames) == (full.tokens, full.frames)
    assert fin.score == pytest.approx(full.score)


def test_works_with_bpe_tokenizer(mini_lm):
    corpus = ["das haus ist alt", "er hat ein haus", "das buch ist neu", "ich sehe das haus"] * 20
    bpe = BPETokenizer.train(corpus, 60)
    rng = random.Random(9)
    for text in ["das haus ist alt", "er hat ein haus"]:
        ids = bpe.encode(text)
        logp, starts = make_logp(ids, rng, v=bpe.n_vocab, peak=0.9)
        r = CTCBeamSearch(bpe, mini_lm, beam_size=8).decode(logp)
        assert r.text == text and r.tokens == ids and r.frames == starts
        assert greedy_decode(logp, bpe).text == text


class _DuckTok:
    """Minimaler Tokenizer: id_to_token als Methode, n_vocab als Methode, decode fehlt."""

    def __init__(self):
        self._t = ["<blank>", "▁", "a", "b"]

    def n_vocab(self):
        return 4

    def id_to_token(self, i):
        return self._t[i]


def test_duck_typed_tokenizer():
    tok = _DuckTok()
    lp = np.log(np.array([[0.05, 0.9, 0.025, 0.025], [0.05, 0.05, 0.85, 0.05], [0.9, 0.04, 0.03, 0.03]]))
    r = CTCBeamSearch(tok, None, beam_size=4, word_bonus=0.0).decode(lp)
    assert r.tokens == [1, 2] and r.text == "a"


def test_fixed_beam_is_not_worse_than_greedy_score():
    """Prefix-Beam summiert Pfade: akustischer Score des Ergebnisses >= Greedy-Pfadscore."""
    rng = random.Random(10)
    for _ in range(10):
        ids = TOK.encode("".join(rng.choice("abcdefgh ") for _ in range(12)).strip() or "a")
        logp, _ = make_logp(ids, rng, peak=0.5)
        g = greedy_decode(logp, TOK)
        b = CTCBeamSearch(TOK, None, beam_size=24, word_bonus=0.0, top_k=V, token_prune=-30.0).decode(logp)
        assert b.am_score >= g.score - 1e-6


# ------------------------------------------------------- Lexikon-Präfix / OOV-Strafe ----
def test_early_oov_penalty_booked_once(mini_lm):
    rng = random.Random(12)
    ids = TOK.encode("qx")
    logp, _ = make_logp(ids, rng, peak=0.99)
    lw, wb, oov = 0.5, 1.0, -4.0
    r = CTCBeamSearch(TOK, mini_lm, beam_size=8, lm_weight=lw, word_bonus=wb, oov_penalty=oov, oov_char_penalty=0.0).decode(logp)
    assert r.text == "qx" and r.words == ["qx"]
    want = lw * mini_lm.score(("<s>",), "<unk>") + oov + wb + lw * mini_lm.score(("qx",), "</s>")
    assert r.lm_score == pytest.approx(want, abs=1e-6)  # Strafe genau einmal (früh verbucht, nicht erneut beim Wortende)
    # Wort, das Präfix eines Vokabelworts ist, aber selbst keines ('ha' von 'haus'): Strafe erst beim Wortende
    logp2, _ = make_logp(TOK.encode("ha"), rng, peak=0.99)
    r2 = CTCBeamSearch(TOK, mini_lm, beam_size=8, lm_weight=lw, word_bonus=wb, oov_penalty=oov, oov_char_penalty=0.0).decode(logp2)
    assert r2.text == "ha"
    want2 = lw * mini_lm.score(("<s>",), "<unk>") + oov + wb + lw * mini_lm.score(("ha",), "</s>")
    assert r2.lm_score == pytest.approx(want2, abs=1e-6)
    # pro Zeichen ausserhalb des Lexikons
    r3 = CTCBeamSearch(TOK, mini_lm, beam_size=8, lm_weight=lw, word_bonus=wb, oov_penalty=oov, oov_char_penalty=-0.5).decode(logp)
    assert r3.lm_score == pytest.approx(want - 0.5, abs=1e-6)  # 'q' verlässt den Baum (Strafe), 'x' kostet ein Zeichen


def test_lexicon_prefix_keeps_beam_on_real_words():
    """Mit LM+Lexikon-Präfix liegt die WER auf verrauschten Posteriors weit unter dem Beam ohne LM (Selbsttest des Tuners)."""
    import importlib.util
    from pathlib import Path

    spec = importlib.util.spec_from_file_location("tune_decoder", Path(__file__).resolve().parents[1] / "scripts" / "tune_decoder.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    res = mod.selftest(verbose=False, n_utts=10, beam=12, rounds=1)
    assert res["greedy_wer"] > 0.3
    assert res["wer"] < 0.5 * res["beam_no_lm_wer"]
    assert res["best"]["lm_weight"] > 0


def test_logposterior_file_roundtrip(tmp_path):
    import importlib.util
    from pathlib import Path

    spec = importlib.util.spec_from_file_location("tune_decoder", Path(__file__).resolve().parents[1] / "scripts" / "tune_decoder.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    rng = random.Random(3)
    lps = [mod.synth_logp(TOK.encode(t), V, rng) for t in ["das haus", "ein buch"]]
    mod.save_logposteriors(tmp_path / "x.npz", lps, ["das haus", "ein buch"])
    got, refs = mod.load_logposteriors(tmp_path / "x.npz")
    assert refs == ["das haus", "ein buch"] and len(got) == 2
    assert got[0].shape == lps[0].shape and np.allclose(got[0], lps[0], atol=0.05)
    assert mod.wer(["a b c", "d e"], ["a b c", "d f"]) == pytest.approx(1 / 5)


def test_edge_cases_and_order2_lm(tmp_path):
    f = tmp_path / "c.txt"
    f.write_text("\n".join(["das haus ist alt", "das buch ist neu"] * 20) + "\n", encoding="utf-8")
    lm2 = NGramLM.train([str(f)], vocab_size=50, order=2, dtype=np.float32)
    bs = CTCBeamSearch(TOK, lm2, beam_size=4)
    empty = bs.decode(np.zeros((0, V)))
    assert empty.text == "" and empty.tokens == [] and empty.frames == []
    rng = random.Random(13)
    logp, starts = make_logp(TOK.encode("das buch ist neu"), rng, peak=0.97)
    r = bs.decode(logp)
    assert r.text == "das buch ist neu" and r.frames == starts
    with pytest.raises(ValueError):
        bs.decode(np.zeros((3, V + 1)))
    # nur Blanks -> leerer Text, auch mit LM
    lp = np.full((6, V), -12.0)
    lp[:, 0] = -1e-4
    assert bs.decode(lp).text == ""
