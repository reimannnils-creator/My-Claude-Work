"""Sprachumschaltung des TTS-Text-Frontends: ``get_frontend(lang)`` liefert Symbole, Normalisierer und ``text_to_ids``.

* ``"de"``: bisheriges deutsches Frontend (Normalisierer + regelbasiertes G2P, 64 Phonemsymbole) – unverändert.
* ``"en"``: englisches Zeichen-Frontend (``stimme.text.en``: Normalisierer + 37 Zeichensymbole, kein Aussprachewörterbuch).

``set_default_lang`` legt die Sprache für Module fest, die kein ``lang`` durchreichen (Trainings-CLIs mit ``--lang``).
Die Standardsprache ist ``"de"``, damit alle bisherigen Aufrufe unverändert funktionieren.
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Callable

LANGS = ("de", "en")
_DEFAULT_LANG = "de"


def set_default_lang(lang: str) -> None:
    global _DEFAULT_LANG
    if lang not in LANGS:
        raise ValueError(f"Unknown language {lang!r}; expected one of {LANGS}")
    _DEFAULT_LANG = lang


def default_lang() -> str:
    return _DEFAULT_LANG


@dataclass(frozen=True)
class Frontend:
    lang: str
    symbols: tuple[str, ...]
    pad: int
    unk: int
    sp: int
    punct_ids: frozenset[int]
    pause_ids: frozenset[int]  # Interpunktion + <sp>
    stress_ids: frozenset[int]
    symbols_sha1: str
    normalize: Callable[[str], str]
    encode_normalized: Callable[[str], list[int]]  # bereits normalisierter Text -> IDs (ohne Rand-<sp>)
    text_to_ids: Callable[[str], list[int]]        # Rohtext -> IDs (normalize + encode)
    source_dir: Path

    @property
    def n_symbols(self) -> int:
        return len(self.symbols)

    def source_hash(self) -> str:
        """Prüfsumme der Frontend-Quellen (+ Lexika): ändert sie sich, muss der ID-Cache / die Dauern neu berechnet werden."""
        h = hashlib.sha1()
        base = self.source_dir
        files = sorted(list(base.glob("*.py")) + list((base / "data").glob("*")))
        for f in files:
            if f.is_file() and f.name not in ("stt_norm.py", "bpe.py", "frontend.py"):
                h.update(f.name.encode())
                h.update(f.read_bytes())
        return h.hexdigest()


@lru_cache(maxsize=None)
def get_frontend(lang: str | None = None) -> Frontend:
    lang = lang or _DEFAULT_LANG
    if lang == "de":
        from stimme.text import g2p, phonemes
        from stimme.text.normalize import normalize

        return Frontend(
            lang="de", symbols=tuple(phonemes.SYMBOLS), pad=phonemes.PAD, unk=phonemes.UNK, sp=phonemes.SP,
            punct_ids=frozenset(phonemes.PUNCT_IDS), pause_ids=frozenset(phonemes.PAUSE_IDS),
            stress_ids=frozenset(phonemes.STRESS_IDS), symbols_sha1=phonemes.SYMBOLS_SHA1, normalize=normalize,
            encode_normalized=lambda s: phonemes.encode(g2p.to_phonemes(s)), text_to_ids=g2p.text_to_ids,
            source_dir=Path(phonemes.__file__).parent,
        )
    if lang == "en":
        from stimme.text import en

        return Frontend(
            lang="en", symbols=tuple(en.symbols.SYMBOLS), pad=en.symbols.PAD, unk=en.symbols.UNK, sp=en.symbols.SP,
            punct_ids=en.symbols.PUNCT_IDS, pause_ids=en.symbols.PAUSE_IDS, stress_ids=en.symbols.STRESS_IDS,
            symbols_sha1=en.symbols.SYMBOLS_SHA1, normalize=en.normalize,
            encode_normalized=lambda s: en.symbols.encode(en.to_chars(s)), text_to_ids=en.text_to_ids,
            source_dir=Path(en.__file__).parent,
        )
    raise ValueError(f"Unknown language {lang!r}; expected one of {LANGS}")
