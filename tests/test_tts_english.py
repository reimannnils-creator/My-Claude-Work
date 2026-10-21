"""Englische Stimme: Frontend (Normalisierer + Zeichensymbole), Sprachumschaltung, Warmstart, Synthesizer(lang='en')."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest
import torch

from stimme.text import en, g2p, phonemes
from stimme.text.en import symbols as ES
from stimme.text.en.normalize import cardinal, normalize, ordinal, year_words
from stimme.text.frontend import get_frontend
from stimme.tts import model as M
from stimme.tts import synth as S
from stimme.tts import train_am as T
from stimme.tts.vocoder import GriffinLimVocoder

SMALL = dict(d_model=32, n_heads=2, enc_layers=1, dec_layers=1, enc_ff=64, dec_ff=64, dur_hidden=16, var_hidden=16)


# --------------------------------------------------------------------------------------------------
# Normalisierer
# --------------------------------------------------------------------------------------------------
def test_number_words():
    assert cardinal(0) == "zero" and cardinal(13) == "thirteen" and cardinal(21) == "twenty-one"
    assert cardinal(100) == "one hundred" and cardinal(1234) == "one thousand two hundred thirty-four"
    assert cardinal(1_000_000) == "one million" and cardinal(-5) == "minus five"
    assert ordinal(1) == "first" and ordinal(2) == "second" and ordinal(12) == "twelfth" and ordinal(21) == "twenty-first"
    assert ordinal(40) == "fortieth" and ordinal(100) == "one hundredth"
    assert year_words(1984) == "nineteen eighty-four" and year_words(2005) == "two thousand five"
    assert year_words(1905) == "nineteen oh five" and year_words(1900) == "nineteen hundred" and year_words(2000) == "two thousand"


@pytest.mark.parametrize("raw, expected", [
    ("Welcome to Stimme, a speech system trained entirely from scratch.", "Welcome to Stimme, a speech system trained entirely from scratch."),
    ("Dr. Smith paid $5.50 for 3 apples.", "Doctor Smith paid five dollars and fifty cents for three apples."),
    ("Mr. Jones lives at 42 Maple St. today.", "Mister Jones lives at forty two Maple Street today."),
    ("On March 5th, 2023 it rained.", "On March fifth, twenty twenty three it rained."),
    ("The train leaves at 7:15 p.m.", "The train leaves at seven fifteen pee em"),
    ("It is 7:00.", "It is seven o'clock."),
    ("In 1984, 1,500 people came.", "In nineteen eighty four, one thousand five hundred people came."),
    ("85% of 3.5 million", "Eighty five percent of three point five million"),
    ("the 21st century", "The twenty first century"),
    ("She ran 5 km in 25 min.", "She ran five kilometers in twenty five minutes."),
    ("Visit www.example.com now", "Visit www dot example dot com now"),
    ("The FBI and NASA", "The eff bee eye and NASA"),
    ("J. R. R. Tolkien", "Jay are are Tolkien"),
    ("café — naïve", "Cafe, naive"),
    ("He said “no” (twice)!", "He said no, twice!"),
    ("Don't go; it's late.", "Don't go; it's late."),
    ("well-known 24/7 service", "Well known twenty four seven service"),
])
def test_normalize_examples(raw, expected):
    assert normalize(raw) == expected


def test_normalize_robust_and_idempotent_on_clean_text():
    assert normalize("") == "" and normalize("   ") == "" and normalize("!!!") == "" and normalize("😀") == ""
    for t in ["Hello there, how are you?", "First, preheat the oven; then mix.", "No digits here at all."]:
        assert normalize(normalize(t)) == normalize(t) == t
    out = normalize("PRICES: $1,234.50 / 10% off! Call 555-1234 or 1-800-FLOWERS (not 12345678901234567890).")
    assert all(c.isalpha() or c in " ',.?!;:" for c in out), out


def test_sentence_start_is_capitalized_for_the_splitter():
    from stimme.tts.textsplit import split_sentences

    out = normalize("5 people came. 10 left.")
    assert out == "Five people came. Ten left."
    assert len(split_sentences(out)) == 2


# --------------------------------------------------------------------------------------------------
# Symbole / Frontend
# --------------------------------------------------------------------------------------------------
def test_english_symbols_layout():
    assert ES.N_SYMBOLS == 37 and ES.SYMBOLS[:10] == phonemes.SYMBOLS[:10]  # <pad> <unk> <sp> , . ? ! ; : - wie im Deutschen
    assert ES.SP == phonemes.SP == 2 and ES.PUNCT_IDS == phonemes.PUNCT_IDS and ES.PAUSE_IDS == phonemes.PAUSE_IDS
    assert ES.SYMBOLS[11:] == list("abcdefghijklmnopqrstuvwxyz") and ES.SYMBOLS[10] == "'"
    assert ES.SYMBOLS_SHA1 == hashlib.sha1("\n".join(ES.SYMBOLS).encode()).hexdigest()


def test_english_text_to_ids():
    ids = en.text_to_ids("Hello, world! It's 3 o'clock.")
    assert ES.UNK not in ids and ES.PAD not in ids and max(ids) < ES.N_SYMBOLS
    assert ES.decode_str(ids) == "hello, world! it's three o'clock."
    assert ids[5] == ES.SYMBOL_TO_ID[","] and ids.count(ES.SP) == 4
    assert en.text_to_ids("") == []


def test_frontend_switch_and_german_unchanged():
    de, e = get_frontend("de"), get_frontend("en")
    assert de.n_symbols == phonemes.N_SYMBOLS == 64 and e.n_symbols == 37 and de.sp == e.sp == 2
    assert de.text_to_ids("Guten Morgen, wie geht es dir?") == g2p.text_to_ids("Guten Morgen, wie geht es dir?")
    assert de.symbols_sha1 == phonemes.SYMBOLS_SHA1 and e.symbols_sha1 == ES.SYMBOLS_SHA1
    assert e.encode_normalized("Good morning.") == en.text_to_ids("Good morning.")
    with pytest.raises(ValueError):
        get_frontend("fr")


def test_german_frontend_hash_matches_legacy_formula():
    """Der ID-Cache der deutschen Daten bleibt gültig: dieselbe Prüfsumme wie vor der Sprachumschaltung."""
    import stimme.text as txt

    base = Path(txt.__file__).parent
    h = hashlib.sha1()
    for f in sorted(list(base.glob("*.py")) + list((base / "data").glob("*"))):
        if f.is_file() and f.name not in ("stt_norm.py", "bpe.py", "frontend.py"):
            h.update(f.name.encode())
            h.update(f.read_bytes())
    assert get_frontend("de").source_hash() == h.hexdigest()


def test_aligner_text_api_follows_language():
    from stimme.tts import aligner as A

    try:
        A.set_language("en")
        api = A.text_api()
        assert api.N_SYMBOLS == 37 and api.SP_ID == 2 and A.wrap_ids(api.text_to_ids("Hi.")) == [2] + en.text_to_ids("Hi.") + [2]
        kinds = A.symbol_kinds(api.SYMBOLS, api.N_SYMBOLS)
        assert kinds[ES.SYMBOL_TO_ID["'"]] == A.KIND_NORMAL and kinds[ES.SYMBOL_TO_ID["a"]] == A.KIND_NORMAL
        assert kinds[ES.SYMBOL_TO_ID["."]] == A.KIND_PAUSE and kinds[ES.SP] == A.KIND_PAUSE
    finally:
        A.set_language("de")
    assert A.text_api().N_SYMBOLS == 64


# --------------------------------------------------------------------------------------------------
# Warmstart
# --------------------------------------------------------------------------------------------------
def _ckpt(tmp_path: Path, n_symbols: int, lang: str | None = None) -> Path:
    torch.manual_seed(1)
    m = M.build_acoustic_model(dict(SMALL, n_symbols=n_symbols))
    m.set_stats(np.full(80, -7.0), np.full(80, 2.0), 4.8, 0.25, 1.5, 1.0)
    meta = dict(mel_mean=[-7.0] * 80, mel_std=[2.0] * 80, f0_mean=4.8, f0_std=0.25, energy_mean=1.5, energy_std=1.0)
    if lang:
        meta["lang"] = lang
    p = tmp_path / f"am_{n_symbols}.pt"
    M.export_inference({"config": {"model": dict(SMALL, n_symbols=n_symbols)}, "state_dict": m.state_dict(), "meta": meta}, p, fp16=False)
    return p


def test_warm_start_from_german_model(tmp_path):
    src = _ckpt(tmp_path, 64)
    m = M.build_acoustic_model(dict(SMALL, n_symbols=37))
    m.set_stats(np.full(80, -9.0), np.full(80, 3.0), 5.3, 0.24, 3.0, 0.9)  # englische Statistik darf nicht überschrieben werden
    msg = T.warm_start(m, str(src), "en", "letters")
    sd = torch.load(src, weights_only=True)["state_dict"]
    key = next(k for k in sd if k.startswith("encoder.blocks.0.") and sd[k].dim() > 1)
    assert torch.allclose(m.state_dict()[key], sd[key].float())
    assert float(m.mel_mean[0]) == -9.0 and float(m.stats[0]) == pytest.approx(5.3)
    emb, emb_src = m.embed.weight.data, sd["embed.weight"].float()
    assert torch.allclose(emb[2], emb_src[2]) and torch.allclose(emb[4], emb_src[4])  # <sp>, "."
    assert torch.allclose(emb[ES.SYMBOL_TO_ID["p"]], emb_src[phonemes.SYMBOL_TO_ID["p"]])
    assert float(emb[0].abs().sum()) == 0.0 and "embed.weight" in msg
    m2 = M.build_acoustic_model(dict(SMALL, n_symbols=37))
    T.warm_start(m2, str(src), "en", "random")
    assert not torch.allclose(m2.embed.weight.data[ES.SYMBOL_TO_ID["p"]], emb_src[phonemes.SYMBOL_TO_ID["p"]])
    assert torch.allclose(m2.embed.weight.data[2], emb_src[2])


# --------------------------------------------------------------------------------------------------
# Synthesizer(lang="en")
# --------------------------------------------------------------------------------------------------
def test_synthesizer_english_components(tmp_path):
    torch.manual_seed(0)
    am = M.build_acoustic_model(dict(SMALL, n_symbols=37))
    am.set_stats(np.full(80, -7.0), np.full(80, 2.0), 5.3, 0.24, 3.0, 0.9)
    s = S.Synthesizer.from_components(am, GriffinLimVocoder(n_iter=2), lang="en")
    assert s.lang == "en" and s.normalize("Dr. Who paid $2") == "Doctor Who paid two dollars"
    wav = s.synthesize("Good morning. It is 7:15!")
    assert wav.dtype == np.float32 and len(wav) > 4000 and np.isfinite(wav).all()
    chunks = list(s.stream("Good morning. It is 7:15!"))
    assert np.allclose(np.concatenate(chunks), wav)
    # Satzteilung nach der Normalisierung: "Five people came. Ten left." -> 2 Chunks
    assert len(s.plan("5 people came. 10 left.")) == 2


def test_synthesizer_load_language_from_model_meta(tmp_path):
    p = _ckpt(tmp_path, 37, lang="en")
    d = tmp_path / "voice"
    d.mkdir()
    (d / "am.pt").write_bytes(p.read_bytes())
    s = S.Synthesizer.load(d, vocoder="griffinlim")
    assert s.lang == "en" and s.opt.pitch_scale == S.NATURAL_PRESETS["en"]["pitch_scale"]
    assert len(s.synthesize("Hello there.")) > 2000
    with pytest.raises(ValueError):
        S.Synthesizer.load(d, vocoder="griffinlim", lang="fr")


def test_speed_scale_stretches_model_durations_only():
    torch.manual_seed(0)
    am = M.build_acoustic_model(dict(SMALL, n_symbols=37))
    am.set_stats(np.full(80, -7.0), np.full(80, 2.0), 5.3, 0.24, 3.0, 0.9)
    base = S.Synthesizer.from_components(am, GriffinLimVocoder(n_iter=2), lang="en")
    slow = S.Synthesizer.from_components(am, GriffinLimVocoder(n_iter=2), lang="en", speed_scale=0.5)
    t = "Good morning, it is a lovely day."
    mb, ms = base.text_to_mel(t), slow.text_to_mel(t)
    assert 1.8 < ms.shape[0] / mb.shape[0] < 2.2
    assert S.NATURAL_PRESETS["en"]["speed_scale"] == 0.96 and S.NATURAL_PRESETS["de"].get("speed_scale", 1.0) == 1.0


def test_synthesizer_load_missing_english_weights(tmp_path):
    with pytest.raises(S.ModelNotFoundError) as e:
        S.Synthesizer.load(tmp_path / "nothing", lang="en")
    assert "am.pt" in str(e.value) and "English" in str(e.value)


def test_cli_lang_option_is_wired():
    from stimme.cli import build_parser

    a = build_parser().parse_args(["tts", "Hello", "--lang", "en"])
    assert a.lang == "en"
    assert build_parser().parse_args(["tts", "Hallo"]).lang == "de"


def test_prompts_normalize_to_speakable_text():
    lines = [ln.strip() for ln in (Path(__file__).parent / "data" / "prompts_en.txt").read_text(encoding="utf-8").splitlines() if ln.strip()]
    assert len(lines) >= 30
    for ln in lines:
        ids = en.text_to_ids(ln)
        assert ids and ES.UNK not in ids, ln
        assert not any(ch.isdigit() for ch in normalize(ln)), ln
