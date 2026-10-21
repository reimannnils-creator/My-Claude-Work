"""Syllable counts and stress per line, from the CMU pronouncing dictionary with fallbacks."""
import re

import cmudict

from lyrics import SYLLABLE_OVERRIDES

CMU = cmudict.dict()
FUNCTION_WORDS = {"the", "a", "an", "of", "to", "it", "in", "is", "and", "i", "no", "with", "that", "its", "by", "on",
                  "at", "for", "as", "or", "up", "into", "them", "he", "she", "we", "you", "was", "do", "did", "one"}


def _heuristic_count(word):
    groups = re.findall(r"[aeiouy]+", word)
    n = max(1, len(groups))
    if word.endswith("e") and n > 1 and not word.endswith(("le", "ee")):
        n -= 1
    return n


def syllables(text):
    """Returns one stress value per syllable: 1 stressed, 0.5 secondary, 0 unstressed."""
    words = re.findall(r"[a-z']+", text.lower().replace("-", " "))
    out = []
    for w in words:
        if w in CMU:
            stress = [int(p[-1]) for p in CMU[w][0] if p[-1].isdigit()]
            vals = [1.0 if s == 1 else 0.5 if s == 2 else 0.0 for s in stress]
        else:
            n = SYLLABLE_OVERRIDES.get(w) or _heuristic_count(w)
            vals = [1.0] + [0.0] * (n - 1)
        if len(vals) == 1 and w in FUNCTION_WORDS:
            vals = [0.0]
        out.extend(vals)
    return out
