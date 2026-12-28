"""Jugendschutz-Filter für Trainingstexte: Pornoseiten und Sexuelles im Zusammenhang mit Kindern.

Web-Korpora enthalten trotz Qualitätsfilter Pornoseiten, darunter Erzählungen mit Minderjährigen (gefunden in
FineWeb2-HQ, deutsch). Verworfen wird immer das ganze Dokument bzw. Gespräch, nie nur ein Satz. Die Wortlisten sind
absichtlich grob: Ein Treffer heißt "nicht verwenden", nicht "ist Pornografie"; lieber ein paar Lexikonartikel
verlieren als ein einziges solches Dokument lernen. Treffer werden nur gezählt, nie ausgegeben.

``unsafe_reason(text, curated=False)`` gibt ``None`` oder den Grund zurück:

* ``"explicit"`` – eindeutig pornografisches Vokabular (in jedem Modus),
* ``"minor"``    – ein sexuelles Wort nahe einer Altersangabe unter 18 bzw. einem Kinderwort (nur streng),
* ``"sexual"``   – viele sexuelle Wörter ohne eindeutige (nur streng).

``curated=True`` nur für redaktionell geprüfte Quellen (Wikipedia, eigene Vorlagen) und für Code, damit sachliche
Artikel (Sexualkunde, Kinderschutz) und harmlose Bezeichner nicht verloren gehen. Lehr-PDFs und Markdown aus dem
Netz hat niemand redaktionell geprüft, sie laufen streng.

Jedes Muster steht mit seinen Wortstämmen in einem Paar: Zuerst wird (viel schneller) nur nach den Stämmen
gesucht, die genaue Prüfung läuft nur bei einem Treffer. Ein Muster ohne passenden Stamm wäre wirkungslos,
darum prüft tests/test_safety.py jedes Muster mit einem Beispiel.
"""
from __future__ import annotations

import re
import unicodedata
from typing import Iterable, List, Optional, Tuple

_L = "a-zäöüß"
_B = rf"(?<![{_L}])"  # Wortanfang
_E = rf"(?![{_L}])"  # Wortende
_AGE_DE = r"(?:drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn)"
_AGE_EN = r"(?:three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)"
_AGE = r"(?:[1-9]|1[0-7])(?!\d|[.,]\d)"  # 1-17, nicht Teil einer größeren oder Dezimalzahl

# eindeutig: Treffer genügt. (Stämme, Muster)
_EXPLICIT: List[Tuple[Tuple[str, ...], str]] = [
    # Deutsch. "Fick" allein ist auch ein Nachname (Ficksches Gesetz), darum nur gebeugte Formen/Zusammensetzungen
    (("fick",), _B + r"(?:ge|ab|durch|an|ein|weg|auf|anal|arsch|titten|muschi|mösen)?fick(?:en|t|st|te|test|ten|er|"
                r"erin|erei|luder|loch|sahne|stute|hengst|schwanz|fleisch|spalte|treffen|geschichten?)" + _E),
    (("fick",), _B + r"(?:arsch|anal|titten|mösen|gruppen)fick(?:s|er|e)?" + _E),
    (("fick",), _B + r"(?:ge|ab|durch|an)?fickte[nmrs]?" + _E),
    (("fick",), _B + r"fick (?:mich|dich|sie|ihn)" + _E),
    (("fotz", "votz"), r"(?:fotze|votze)n?" + _E),
    (("musch",), _B + r"muschis?" + _E + r"|muschi ?leck"),
    (("wichs",), _B + r"(?:ab|durch|ge)?wichs(?:en|er|t|te|vorlage|erin)" + _E),
    (("spritz",), r"abspritz|abgespritzt"),
    (("titt",), r"titten|" + _B + r"titties" + _E),
    (("nutt",), _B + r"nutten?" + _E),
    (("schlamp",), _B + r"schlampen?" + _E),
    (("vögel", "bums"), _B + r"(?:gevögelt|vögelte[n]?|gebumst|bumsen|durchgevögelt)" + _E),
    (("schwanz",), _B + r"(?:steife[nrsm]?|harte[nrsm]?|pralle[nrsm]?|mein|meinen|meinem) schwanz" + _E),
    (("grotte", "spalte", "höhle"), r"(?:lust|liebes)(?:grotte|spalte|höhle)"),
    (("sex", "erot"), r"sex[- ]?geschicht|erotik[- ]?geschicht|erotische[nr]? geschichte|sex[- ]?stor(?:y|ies)"),
    (("sex",), r"sex[- ]?(?:kontakte?|dates?|treffs?|chats?|cams?|videos?|filme?|bilder|anzeigen|clips?|spielzeug)"
               + _E),
    (("sex", "geil"), r"live[- ]?sex|sex(?:hungrig|geil)|notgeil|" + _B + r"(?:teen|kinder)[- ]?sex(?!u)"),
    (("bang", "cumshot", "creampie", "throat", "bukkake", "fisting", "hentai", "milfs"),
     r"gang[- ]?bang|cumshot|creampie|deep ?throat|bukkake|fisting|hentai" + _E + r"|" + _B + r"milfs" + _E),
    (("möse",), _B + r"möse[n]?" + _E),
    # "Ansporn"/"Sporn" sind harmlos, "pornografisch" (Rechts- und Medienkunde) nur "sexuell" (unten)
    (("porn",), r"(?<!s)porn(?!ogra)|(?:gratis|hardcore|amateur|teen|gay)porn|youporn|pornhub"),
    (("xvideos", "xhamster", "redtube", "xnxx"), r"xvideos|xhamster|redtube|xnxx"),
    (("xxx",), _B + r"xxx[- ]?(?:videos?|movies?|filme?|sex|cam)"),
    (("lolicon", "shotacon", "jailbait"), r"lolicon|shotacon|jailbait"),
    # Englisch
    # ohne "Fuck-up (Night)": Veranstaltungen über gescheiterte Projekte
    (("fuck",), _B + r"(?:fuck(?![- ]?ups?" + _E + r")|motherfuck)"),
    (("blowj", "blow-j", "blow j", "handj", "hand-j", "hand j", "cocksuck"),
     _B + r"(?:blow[- ]?jobs?|hand[- ]?jobs?|cocksuck\w*)" + _E),
    (("cunt", "dildo", "cumslut", "jizz"), _B + r"(?:cunts?|dildos?|cumslut\w*|jizz\w*)" + _E),
    (("pussy",), _B + r"pussy(?![- ]?(?:willow|cat))" + _E),
]
# sexuell, aber auch sachlich: nur im Zusammenhang mit Kindern oder gehäuft
_WEAK: List[Tuple[Tuple[str, ...], str]] = [
    (("sex",), _B + r"sex(?:es|y|ting|leben|partner|spiele?n?|sklav\w*|objekt|puppen?|arbeit|tourismus|szenen?|"
               r"sucht|abenteuer)?" + _E),
    (("sex", "erot"), r"sexuell|sexual|" + _B + r"(?:erotik|erotisch|erotic)"),
    (("penis", "vagina", "pimmel", "klitoris", "clitoris", "schamlippen"),
     _B + r"(?:penis|vagina|pimmel)|klitoris|clitoris|schamlippen"),
    (("orgas", "sperma", "ejak", "ejac", "masturb", "selbstbefriedigung"),
     r"orgasm|sperma|ejakul|ejacul|masturb|selbstbefriedigung"),
    (("sex", "verkehr", "intercourse", "beischlaf", "fellatio", "cunnilingus", "inzest", "incest"),
     r"anal ?sex|analverkehr|oral ?sex|oralverkehr|geschlechtsverkehr|sexual intercourse|beischlaf|fellatio|"
     r"cunnilingus|inzest|incest"),
    (("prostitu", "bordell", "brothel", "swinger", "bdsm", "fetis", "milf"),
     r"prostitu|bordell|brothel|swinger|" + _B + r"bdsm|fetisch|fetish|" + _B + r"milf" + _E),
    (("lolita", "dophil", "porn", "nackt", "nude", "nsfw"),
     r"lolita|pädophil|p(?:a)?edophil|pornogra|nackt(?:foto|bild)|nude photos?|" + _B + r"nsfw" + _E),
    (("naked", "nude", "nackt"), _B + r"(?:naked(?! eye)|nudes?|nackt(?:e[nrsm]?|heit)?)" + _E),
    (("escort",), r"escort[- ]?(?:service|girl|dame)"),
    (("hure", "stripp", "stript", "threesome", "orgie", "orgy", "slut", "whore", "horny", "wank", "onlyfans"),
     _B + r"(?:huren?|striptease|stripper\w*|threesome|orgien?|orgy|orgies|sluts?|whores?|horny|"
     r"wank(?:ing|ers?)?|onlyfans)" + _E),
]
# Kinder und Altersangaben unter 18 ("what kind of" ist kein Kind)
_MINOR = [
    r"(?<![\d.,])(?:[1-9]|1[0-7])[- ]?(?:jährig|jahre[sn]? alt|jahr alt|year[- ]old|years[- ]old|years of age|"
    r"yrs?[- ]old|y/o" + _E + r"|yo" + _E + r")",
    _B + _AGE_DE + r"(?:[- ]?jährig\w*| jahre[sn]? alt| jahr alt)",
    _B + _AGE_EN + r"[- ]years?[- ]old",
    _B + r"(?:aged|age of|at age) " + _AGE,
    _B + r"im alter von (?:" + _AGE + r"|" + _AGE_DE + _E + r")",
    _B + r"mit (?:[1-9]|1[0-7]|" + _AGE_DE + r") jahren" + _E,
    _B + r"(?:(?:ein|das|dem|des|mein|dein|sein|ihr|unser|jedes|kleines) (?:kleine[rnms]? )?kind|"
    r"(?:einem|einen|meinem|meinen|deinem|deinen|seinem|seinen|ihrem|ihren|unserem|unseren|als) "
    r"(?:kleine[rnms]? )?kind|kinder[ns]?|kindes|kindlich\w*|mädchen|mädels?|schulmädchen|buben?|knaben?|"
    r"schülerin(?:nen)?|schüler[ns]?|teenager\w*|teenie\w*|jugendliche\w*|minderjährig\w*|jungs|säuglinge?[ns]?|"
    r"\w*klässler\w*|schuljungen?|grundschüler(?:in(?:nen)?|[ns])?|"
    r"(?:klein|schul|grundschul|kindergarten|pflege|stief|adoptiv|nachbars?)(?:kinder[ns]?|kind(?:es)?|jungen?|"
    r"mädchen|mädels?))" + _E,
    _B + r"(?:child|children|girls?|boys?|schoolgirls?|schoolboys?|underage|preteens?|pre-teens?|teens?|teenage\w*|"
    r"minors|kids?|toddlers?|infants?|schoolchildren|preschoolers?|youngsters?)" + _E,
    _B + r"(?:[1-9]|1[01])(?:st|nd|rd|th)[- ]grade(?:rs?)?" + _E,
    _B + r"(?:der|den|dem|ein|einen|einem|kleine[rnm]?) jungen?" + _E,
]


def _compile(pairs: Iterable[Tuple[Tuple[str, ...], str]]) -> Tuple[re.Pattern, re.Pattern]:
    """(Vorprüfung nach Stämmen, genaues Muster)."""
    pairs = list(pairs)
    stems = sorted({s for stem_list, _ in pairs for s in stem_list})
    return re.compile("|".join(map(re.escape, stems))), re.compile("|".join(f"(?:{p})" for _, p in pairs))


_EXPLICIT_STEMS, EXPLICIT_RE = _compile(_EXPLICIT)
_WEAK_STEMS, WEAK_RE = _compile(_WEAK)
MINOR_RE = re.compile("|".join(f"(?:{p})" for p in _MINOR))

_UNSICHTBAR = re.compile("[\u00ad\u200b-\u200f\u2060\ufeff]")  # weiche Trennzeichen u. Ä.
_STRICHE = re.compile("[\u2010-\u2015\u2212]")
# Silbentrennung am Zeilenende ("Ge-\nschichte"), nicht bei "Haus-\nund Gartenarbeit"
_TRENNUNG = re.compile(r"-(?<=[a-zäöüß]-)[ \t]*\r?\n\s*(?!(?:und|oder|bzw|sowie|and|or)\b)(?=[a-zäöüß])")


def _normalize(text: str) -> str:
    """Klein, Ligaturen und zerlegte Umlaute zusammengesetzt, ohne unsichtbare Zeichen, alle Striche als "-",
    ohne Silbentrennung, jeder Leerraum (auch Umbrüche und geschützte Leerzeichen) als ein Leerzeichen: Sonst
    entgehen getrennte Wörter und Wortpaare den Listen."""
    if not text.isascii():
        text = _STRICHE.sub("-", _UNSICHTBAR.sub("", unicodedata.normalize("NFKC", text)))
    text = text.lower()
    if "-" in text:
        text = _TRENNUNG.sub("", text)
    return " ".join(text.split())


NEAR_CHARS = 300  # "im Zusammenhang": höchstens so viele Zeichen zwischen sexuellem Wort und Kinderwort
SEXUAL_DISTINCT, SEXUAL_HITS = 3, 10  # streng: so viele verschiedene bzw. insgesamt -> "sexual"


def unsafe_reason(text: str, curated: bool = False) -> Optional[str]:
    """``None``, wenn der Text verwendet werden darf, sonst ``"explicit"``, ``"minor"`` oder ``"sexual"``."""
    t = _normalize(text)
    if _EXPLICIT_STEMS.search(t) and EXPLICIT_RE.search(t):
        return "explicit"
    if curated or not _WEAK_STEMS.search(t):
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
