"""Wortschatz-Format von better/vok: welche Formen es je Sprache und Wortart gibt (gleiche Tabelle wie in der App, Domain/Lexicon.swift).

Ein Wort speichert NUR, was es gibt. Fehlt eine Form, wird sie in der App nie abgefragt und nie erfunden.
Kein Semikolon, keine Aufzählungszeichen, kein Zeilenumbruch: jede Bedeutung und jede Form ist ein eigener Eintrag.
"""

LANGUAGES = {"la": "Latein", "grc": "Altgriechisch", "en": "Englisch", "es": "Spanisch", "fr": "Französisch", "it": "Italienisch", "pt": "Portugiesisch"}
POS = ["noun", "verb", "adj", "adv", "prep", "conj", "pron", "num", "interj", "other"]
GENDERS = {"la": ["m", "f", "n"], "grc": ["m", "f", "n"], "en": [], "es": ["m", "f"], "fr": ["m", "f"], "it": ["m", "f"], "pt": ["m", "f"]}
FIELDS = ["nomSg", "gender", "gen", "plural", "inf", "pres1", "perf1", "aor1", "past", "pret1", "pp", "adj", "word"]
FORBIDDEN = set(";•·▪‣◦\n")

# Formen, nach denen die App fragt: (Schlüssel, Index bei adj oder None)
ASKED = {
    ("la", "noun"): [("gender", None), ("gen", None)],
    ("grc", "noun"): [("gender", None), ("gen", None)],
    ("la", "verb"): [("inf", None), ("perf1", None)],
    ("grc", "verb"): [("inf", None), ("aor1", None)],
    ("la", "adj"): [("adj", 0), ("adj", 1), ("adj", 2)],
    ("grc", "adj"): [("adj", 0), ("adj", 1), ("adj", 2)],
    ("en", "noun"): [("plural", None)],
    ("en", "verb"): [("past", None), ("pp", None)],
    ("en", "adj"): [("adj", 1), ("adj", 2)],
    **{(l, "noun"): [("gender", None), ("plural", None)] for l in ("es", "fr", "it", "pt")},
    ("es", "verb"): [("pres1", None), ("pret1", None), ("pp", None)],
    ("pt", "verb"): [("pres1", None), ("pret1", None), ("pp", None)],
    ("fr", "verb"): [("pres1", None), ("pp", None)],
    ("it", "verb"): [("pres1", None), ("pp", None)],
    **{(l, "adj"): [("adj", 1)] for l in ("es", "fr", "it", "pt")},
}

# Was in welcher Sprache und Wortart sinnvoll gespeichert wird (Hilfe für Claude beim Bauen)
HINT = {
    "la": "Nomen: nomSg, gender, gen · Verb: pres1 (amo), inf (amare), perf1 (amavi) · Adjektiv: adj [m, f, n] (pius, pia, pium) · Rest: word",
    "grc": "Nomen: nomSg, gender, gen · Verb: pres1, inf, aor1 · Adjektiv: adj [m, f, n] · Rest: word",
    "en": "Nomen: nomSg, plural (nur wenn unregelmäßig oder gefragt) · Verb: inf, past, pp · Adjektiv: adj [Grundform, Komparativ, Superlativ] · Rest: word",
    "es": "Nomen: nomSg, gender, plural · Verb: inf, pres1, pret1, pp · Adjektiv: adj [m, f] · Rest: word",
    "fr": "Nomen: nomSg, gender, plural · Verb: inf, pres1, pp · Adjektiv: adj [m, f] · Rest: word",
    "it": "Nomen: nomSg, gender, plural · Verb: inf, pres1, pp · Adjektiv: adj [m, f] · Rest: word",
    "pt": "Nomen: nomSg, gender, plural · Verb: inf, pres1, pret1, pp · Adjektiv: adj [m, f] · Rest: word",
}


def clean(s):
    return str(s if s is not None else "").strip()


def headword(e, lang):
    pos = e.get("pos")
    if pos == "noun":
        return clean(e.get("nomSg") or e.get("word"))
    if pos == "verb":
        order = ("pres1", "inf") if lang in ("la", "grc") else ("inf", "pres1")
        return clean(e.get(order[0]) or e.get(order[1]) or e.get("word"))
    if pos == "adj":
        a = e.get("adj") or []
        return clean(a[0] if a else e.get("word"))
    return clean(e.get("word") or e.get("nomSg"))


def problem(e, eid, lang):
    """Fehlertext oder None. e = ein Eintrag aus content.json."""
    name = f"Wort {eid}"
    if e.get("pos") not in POS:
        return f"{name}: unbekannte Wortart „{e.get('pos')}“ (erlaubt: {', '.join(POS)})."
    m = e.get("meaning")
    if isinstance(m, str):
        m = [m]
    if not isinstance(m, list) or not [x for x in m if clean(x)]:
        return f"{name}: „meaning“ ist leer."
    strings = list(m)
    for k in FIELDS:
        v = e.get(k)
        if v is None:
            continue
        if k == "adj":
            if not isinstance(v, list) or not 1 <= len(v) <= 3:
                return f"{name}: „adj“ ist eine Liste mit 1 bis 3 Einträgen."
            strings += v
        elif isinstance(v, str):
            strings.append(v)
        else:
            return f"{name}: „{k}“ muss Text sein."
    if any(set(clean(s)) & FORBIDDEN for s in strings):
        return f"{name}: kein Semikolon, Aufzählungszeichen oder Zeilenumbruch, jede Angabe ist ein eigener Eintrag."
    if not headword(e, lang):
        return f"{name}: es fehlt das Wort selbst (nomSg, inf/pres1, adj oder word)."
    g = clean(e.get("gender"))
    if g and g not in GENDERS.get(lang, ["m", "f", "n"]):
        return f"{name}: Genus „{g}“ gibt es in dieser Sprache nicht."
    return None


def asked_value(e, key, idx):
    if key == "adj":
        a = e.get("adj") or []
        return clean(a[idx]) if idx is not None and idx < len(a) else ""
    return clean(e.get(key))
