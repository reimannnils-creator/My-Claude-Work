"""Jugendschutz-Filter für Trainingstexte: Pornoseiten und Sexuelles im Zusammenhang mit Kindern.

Web-Korpora enthalten trotz Qualitätsfilter Pornoseiten, darunter Erzählungen mit Minderjährigen (gefunden in
FineWeb2-HQ, deutsch). Verworfen wird immer das ganze Dokument bzw. Gespräch, nie nur ein Satz. Die Wortlisten sind
absichtlich grob: Ein Treffer heißt "nicht verwenden", nicht "ist Pornografie"; lieber ein paar Lexikonartikel
verlieren als ein einziges solches Dokument lernen. Treffer werden nur gezählt, nie ausgegeben.

``unsafe_reason(text, curated=False)`` gibt ``None`` oder den Grund zurück:

* ``"explicit"`` – eindeutig pornografisches Vokabular (in jedem Modus),
* ``"minor"``    – ein sexuelles Wort nahe einer Altersangabe unter 18 bzw. einem Kinderwort (nur streng),
* ``"sexual"``   – viele sexuelle Wörter ohne eindeutige (nur streng).

``curated=True`` nur für redaktionell geprüfte Quellen (Wikipedia, Lehr-PDFs), damit sachliche Artikel
(Sexualkunde, Kinderschutz) nicht verloren gehen.
"""
from __future__ import annotations

import re
from typing import Optional

_L = "a-zäöüß"
_B = rf"(?<![{_L}])"  # Wortanfang
_E = rf"(?![{_L}])"  # Wortende

# eindeutig: Treffer genügt
_EXPLICIT = [
    # Deutsch. "Fick" allein ist auch ein Nachname (Ficksches Gesetz), darum nur gebeugte Formen/Zusammensetzungen
    _B + r"(?:ge|ab|durch|an|ein|weg|auf|anal|arsch|titten|muschi|mösen)?fick(?:en|t|st|te|test|ten|er|erin|erei|luder|"
    r"loch|sahne|stute|hengst|schwanz|fleisch|spalte|treffen|geschichten?)" + _E,
    _B + r"fick (?:mich|dich|sie|ihn)" + _E,
    r"fotzen?" + _E, _B + r"muschis?" + _E, r"muschi ?leck",
    _B + r"(?:ab|durch|ge)?wichs(?:en|er|t|te|vorlage|erin)" + _E, r"abspritz|abgespritzt",
    r"titten", _B + r"nutten?" + _E, _B + r"schlampen?" + _E,
    _B + r"(?:gevögelt|vögelte[n]?|gebumst|bumsen|durchgevögelt)" + _E,
    _B + r"(?:steife[nrsm]?|harte[nrsm]?|pralle[nrsm]?) schwanz" + _E,
    _B + r"(?:mein|meinen|meinem) schwanz" + _E,
    r"(?:lust|liebes)(?:grotte|spalte|höhle)",
    r"sex[- ]?geschicht|erotik[- ]?geschicht|erotische[nr]? geschichte|sex[- ]?stor(?:y|ies)",
    r"sex[- ]?(?:kontakte?|dates?|treffs?|chats?|cams?|videos?|filme?|bilder|anzeigen|clips?|spielzeug)" + _E,
    r"live[- ]?sex|sex(?:hungrig|geil)|notgeil|teen[- ]?sex|kinder[- ]?sex",
    r"gang[- ]?bang|cumshot|creampie|deep ?throat|bukkake|fisting|hentai" + _E, _B + r"milfs" + _E,
    # "Ansporn"/"Sporn" sind harmlos, "pornografisch" (Rechts- und Medienkunde) nur "sexuell" (unten)
    r"(?<!s)porn(?!ogra)", r"(?:gratis|hardcore|amateur|teen|gay)porn|youporn|pornhub|xvideos|xhamster|redtube",
    _B + r"xxx[- ]?(?:videos?|movies?|filme?|sex|cam)",
    # Englisch
    _B + r"(?:fuck|motherfuck)", _B + r"(?:blow[- ]?jobs?|hand[- ]?jobs?|cocksuck\w*)" + _E,
    _B + r"cunts?" + _E, _B + r"dildos?" + _E, _B + r"titties" + _E,
    _B + r"pussy(?![- ]?(?:willow|cat))" + _E,
]
# sexuell, aber auch sachlich: nur im Zusammenhang mit Kindern oder gehäuft
_WEAK = [
    _B + r"sex(?:es)?" + _E, r"sexuell|sexual", _B + r"erotik|erotisch|erotic", _B + r"penis|" + _B + r"vagina",
    r"klitoris|clitoris|schamlippen", r"orgasm|sperma|ejakul|ejacul|masturb|selbstbefriedigung",
    r"anal ?sex|analverkehr|oral ?sex|oralverkehr|geschlechtsverkehr|sexual intercourse|beischlaf",
    r"prostitu|bordell|brothel|swinger|" + _B + r"bdsm|fetisch|fetish|" + _B + r"milf" + _E,
    r"lolita|pädophil|p(?:a)?edophil|pornogra|nackt(?:foto|bild)|nude photos?|" + _B + r"nudes" + _E + r"|" + _B
    + r"nsfw" + _E,
    r"escort[- ]?(?:service|girl|dame)",
]
# Kinder und Altersangaben unter 18 ("what kind of" ist kein Kind)
_MINOR = [
    r"(?<![\d.,])(?:[1-9]|1[0-7])[- ]?(?:jährig|jahre[sn]? alt|jahr alt|year[- ]old|years[- ]old|years of age|yo" + _E
    + r")",
    _B + r"(?:(?:ein|das|dem|des|mein|dein|sein|ihr|unser|jedes|kleines) kind|kinder[ns]?|kindes|kindlich\w*|"
    r"mädchen|schulmädchen|buben?|knaben?|schülerin(?:nen)?|schüler[ns]?|teenager\w*|teenie\w*|jugendliche\w*|"
    r"minderjährig\w*)" + _E,
    _B + r"(?:child|children|girls?|boys?|schoolgirls?|schoolboys?|underage|preteens?|teens?|teenage\w*|minors)" + _E,
    _B + r"(?:der|den|dem|ein|einen|einem|kleine[rnm]?) jungen?" + _E,
]

EXPLICIT_RE = re.compile("|".join(f"(?:{p})" for p in _EXPLICIT))
WEAK_RE = re.compile("|".join(f"(?:{p})" for p in _WEAK))
MINOR_RE = re.compile("|".join(f"(?:{p})" for p in _MINOR))

_UNSICHTBAR = re.compile("[\u00ad\u200b-\u200f\u2060\ufeff]")  # weiche Trennzeichen u. Ä.
_STRICHE = re.compile("[\u2010-\u2015\u2212]")


def _normalize(text: str) -> str:
    """Klein, ohne unsichtbare Zeichen, alle Striche als "-", jeder Leerraum (auch Umbrüche und geschützte
    Leerzeichen) als ein Leerzeichen: Sonst entgehen getrennte Wörter und Wortpaare den Listen."""
    return " ".join(_STRICHE.sub("-", _UNSICHTBAR.sub("", text.lower())).split())


NEAR_CHARS = 300  # "im Zusammenhang": höchstens so viele Zeichen zwischen sexuellem Wort und Kinderwort
SEXUAL_DISTINCT, SEXUAL_HITS = 3, 10  # streng: so viele verschiedene bzw. insgesamt -> "sexual"


def unsafe_reason(text: str, curated: bool = False) -> Optional[str]:
    """``None``, wenn der Text verwendet werden darf, sonst ``"explicit"``, ``"minor"`` oder ``"sexual"``."""
    t = _normalize(text)
    if EXPLICIT_RE.search(t):
        return "explicit"
    if curated:
        return None
    weak = [(m.start(), m.group()[:4]) for m in WEAK_RE.finditer(t)]
    if not weak:
        return None
    for m in MINOR_RE.finditer(t):
        if any(abs(m.start() - pos) <= NEAR_CHARS for pos, _ in weak):
            return "minor"
    if len(weak) >= SEXUAL_HITS or len({s for _, s in weak}) >= SEXUAL_DISTINCT:
        return "sexual"
    return None
