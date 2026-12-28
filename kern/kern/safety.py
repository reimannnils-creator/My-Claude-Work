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

Texte mit Zeilenumbrüchen unverändert übergeben (nicht vorher zusammenziehen), sonst lässt sich die Silbentrennung
nicht auflösen. Jedes eindeutige Muster steht mit seinen Wortstämmen in einem Paar: Die (viel schnellere) Suche
nach den Stämmen entscheidet, ob das genaue Muster überhaupt läuft. Ein Muster ohne passenden Stamm wäre
wirkungslos, darum prüft tests/test_safety.py jedes Muster mit einem Beispiel.
"""
from __future__ import annotations

import bisect
import re
import unicodedata
from typing import List, Optional, Tuple

_L = "a-zäöüß"
_B = rf"(?<![{_L}])"
_E = rf"(?![{_L}])"
_AGE_DE = r"(?:drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn)"
_AGE_DE_J = r"(?:zwei|" + _AGE_DE[3:]  # auch "zweijährige"
_AGE_EN = r"(?:three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)"
_AGE_EN_Y = r"(?:one|two|" + _AGE_EN[3:]  # auch "two-year-old"
_AGE = r"(?:[1-9]|1[0-7])(?!\d|[.,]\d)"
# "Essex/Wessex/Sussex/Middlesex/Unisex" + Video/Film/Story ist kein Treffer
_ORT = r"(?<!es)(?<!sus)(?<!middle)(?<!uni)"
# Vorsilben für gebeugte Formen, auch kombiniert ("ab-ge-...", "durch-ge-...")
_VS = r"(?:ab|an|auf|aus|durch|ein|um|weg|zu|zer|rum|herum|voll|hoch|nach|vor|über|unter|nieder|tot|rein|raus)"

_EXPLICIT: List[Tuple[Tuple[str, ...], str]] = [
    # ohne freie Form auf -er: auch ein Nachname (Geschichtsliteratur); Zusammensetzungen folgen
    (("fick",), _B + r"(?:ge|ab|durch|an|ein|weg|auf|anal|arsch|titten|muschi|mösen)?fick(?:en|t|st|te|test|ten|"
                r"erin|erei|luder|loch|sahne|stute|hengst|schwanz|fleisch|spalte|treffen|geschichten?)" + _E),
    (("fick",), _B + r"(?:(?:arsch|anal|titten|mösen|gruppen|mutter|kinder|hunde|tier|schwanz)fick(?:s|er|ern|e)?|"
                     r"(?:arsch|mund|hart)gefickt(?:e[nmrs]?)?|fick(?:kontakte?|dates?|chats?|videos?|filme?|anzeigen|"
                     r"bilder|partner(?:in)?))" + _E),
    (("fick",), _B + r"(?:ge|ab|durch|an)?fickte[nmrs]?" + _E),
    (("fick",), _B + r"fick (?:mich|dich|sie|ihn)" + _E),
    (("fotz", "votz"), r"(?:fotze|votze)n?(?:saft|schleim|loch|leck[a-zäöüß]*|bilder)?" + _E),
    (("musch",), _B + r"muschi(?:s|saft|loch|spalte|leck[a-zäöüß]*)?" + _E + r"|muschi ?leck"),
    (("wichs",), _B + r"(?:ab|durch|ge)?wichs(?:en|er|t|te|vorlage|erin)" + _E),
    (("titt",), r"titten|" + _B + r"titties" + _E),
    (("nutt",), _B + r"(?:nutten?|nuttig(?:e[nmrs]?)?)" + _E),
    (("schlamp",), _B + r"schlampen?" + _E),
    (("vögel", "bums"), _B + r"(?:gevögelt|vögelte[n]?|gebumst|bumsen|durchgevögelt)" + _E),
    (("schwanz",), _B + r"(?:steife[nrsm]?|harte[nrsm]?|pralle[nrsm]?|mein|meinen|meinem) schwanz" + _E),
    (("grotte", "spalte", "höhle"), r"(?:lust|liebes)(?:grotte|spalte|höhle)"),
    (("sex", "erot"), _ORT + r"sex[- ]?geschicht|erotik[- ]?geschicht|erotische[nr]? geschichte|"
                      + _ORT + r"sex[- ]?stor(?:y|ies)"),
    (("sex",), _ORT + r"sex(?:[- ]?(?:kontakte?|dates?|treffs?|chats?|cams?|videos?|filme?|bilder|anzeigen|clips?|"
               r"spielzeug|tapes?)|[_.+](?:videos|filme|bilder|cams|kontakte|chats))" + _E),
    (("sex", "geil"), _B + r"(?:live|cam)[- ]?sex" + _E + r"|sex(?:hungrig|geil)|notgeil|" + _B
                      + r"(?:teen|kinder)[- ]?sex(?!u)"),
    (("bang", "cumshot", "creampie", "throat", "bukkake", "fisting", "hentai", "milfs"),
     r"gang[- ]?bang|cumshot|creampie|deep ?throat|bukkake|fisting|hentai" + _E + r"|" + _B + r"milfs" + _E),
    (("möse",), _B + r"möse[n]?" + _E),
    # nur bekannte Fortsetzungen: Thai-Namen ("Pornchai") und der Ort "Pornic" sind kein Treffer
    (("porn",), r"(?<!s)porn(?!ogra)(?=o|s(?![a-zäöüß])|y(?![a-zäöüß])|[^a-zäöüß]|$|star|site|hub|film|video|"
                r"movie|seite|clip|darsteller|actor|actress|model|girl|teen|industr|material|pics|pic|bild|foto|tube|"
                r"sex|sucht|süchtig|addict|web|shop|kino|mag|heft|sternch|sammlung|verbot|land|blog|gif|comic|game|"
                r"channel|free|hd|page|link|list|king|queen|lover|fan|stream|gratis|kostenlos|geschicht|stories|"
                r"story|hure)|(?:gratis|hardcore|amateur|teen|gay)porn|youporn|pornhub"),
    (("xvideos", "xhamster", "redtube", "xnxx"), r"xvideos|xhamster|redtube|xnxx"),
    # nicht "XXX. Filmfest" u. Ä.
    (("xxx",), _B + r"xxx[- ]?(?:videos?|movies?|filme?|sex|cams?|rated)(?![a-zäöüß]|[- ]fest)"),
    (("lolicon", "shotacon", "jailbait"), r"lolicon|shotacon|jailbait"),
    (("fuck",), _B + r"(?:fuck(?![- ]?ups?" + _E + r")|motherfuck)"),
    # "first-hand job experience", "we hand job offers" sind harmlos
    (("blowj", "blow-j", "blow j", "handj", "hand-j", "hand j", "cocksuck"),
     _B + r"(?:blow[- ]?jobs?|cocksuck\w*|(?<!-)hand[- ]?jobs?(?! (?:offer|application|experience|"
     r"seeker|posting|description|title|sheet|card|ticket|interview|training|safety|skill|opportunit|market|"
     r"creation|fair|vacanc|placement|loss|growth|security|satisfaction|shadow)))" + _E),
    (("cunt", "dildo", "cumslut", "jizz"),
     _B + r"(?:cunts?|(?:anal|umschnall|doppel)?dildos?|cumslut\w*|jizz\w*)" + _E),
    (("pussy",), _B + r"pussy(?![- ]?(?:willow|cat|riot))" + _E),  # nicht die Band "Pussy Riot"
    (("fick",), _B + r"(?:" + _VS + r"(?:ge|zu)?|ge)fick(?:e|en|er|ern|t|te[nmrs]?|st|test|erei|end[a-zäöüß]{0,2})?"
                + _E),
    (("fick",), _B + r"(?:fickend(?:e[nmrs]?)?|ich ficke|(?:du|ihr) (?:kleine[rn]? )?ficker)" + _E),
    (("wichs",), _B + r"(?:(?:" + _VS + r")(?:ge|zu)?wichs(?:e|en|er|t|te[nmrs]?|end[a-zäöüß]{0,2}|st)|"
                 r"wichsend[a-zäöüß]{0,2}|wichsvorlagen)" + _E),
    (("wix",), _B + r"(?:wixer|wixen|(?:ab|an|durch|ge)(?:ge)?wix(?:en|er|t))" + _E),
    (("schwanzlutsch", "geil"), r"schwanzlutsch|(?:schwanz|sperma|fick|dauer)geil"),
    (("sex",), _B + r"(?:telefon|gratis|amateur|hausfrauen|rentner|cam|transen|omas?|teenie|teeny)[- ]?sex" + _E
               + r"|hardcore[- ]?sex" + _E),
    (("fuck",), r"(?:ass|butt|face|throat|skull|cluster|mind)[- ]?fuck"),
    (("cocksuck", "cock suck", "cock-suck", "dicksuck", "dick suck", "dick-suck"),
     _B + r"(?:cock|dick)[- ]?suck(?:ing|ers?)?" + _E),
    (("rimjob", "footjob", "titjob", "buttplug", "butt plug", "camgirl", "cumshot", "cum shot", "cum-shot"),
     _B + r"(?:rimjobs?|footjobs?|titjobs?|butt ?plugs?|camgirls?|cum[- ]shots?)" + _E),
    (("p0rn", "pr0n", "s3x"), r"(?<![a-z0-9_])(?:(?:p0rn|pr0n)(?![a-z0-9_])|s3x[- ]?(?:videos?|cams?|chats?|tapes?))"),
]
_WEAK: List[Tuple[Tuple[str, ...], str]] = [
    (("sex",), _B + r"sex(?:es|y|ting|leben|partner|spiele?n?|sklav\w*|objekt|puppen?|arbeit|tourismus|szenen?|"
               r"sucht|abenteuer)?" + _E),
    (("sex", "erot"), r"sexuell|sexual|" + _B + r"(?:erotik|erotisch|erotic)"),
    (("penis", "vagina", "pimmel", "klitoris", "clitoris", "schamlippen"),
     _B + r"(?:penis|vagina|pimmel)|klitoris|clitoris|schamlippen"),
    (("orgas", "sperma", "ejak", "ejac", "masturb", "selbstbefriedigung"),
     r"orgasm|" + _B + r"sperma(?!tophy)|ejakul|ejacul|masturb|selbstbefriedigung"),  # nicht Angiospermae usw.
    (("sex", "verkehr", "intercourse", "beischlaf", "fellatio", "cunnilingus", "inzest", "incest"),
     _B + r"(?:anal ?sex|oral ?sex)|analverkehr|oralverkehr|geschlechtsverkehr|sexual intercourse|beischlaf|"
     r"fellatio|cunnilingus|inzest|incest"),  # nicht "behavioral sex"
    (("prostitu", "bordell", "brothel", "swinger", "bdsm", "fetis", "milf"),
     r"prostitu|bordell|brothel|swinger|" + _B + r"bdsm|fetisch|fetish|" + _B + r"milf" + _E),
    (("lolita", "dophil", "porn", "nackt", "nude", "nsfw"),
     r"lolita|pädophil|p(?:a)?edophil|pornogra|nackt(?:foto|bild)|nude photos?|" + _B + r"nsfw" + _E),
    (("naked", "nude", "nackt"), _B + r"(?:naked(?![- ]eye)|nudes?|nackt(?:e[nrsm]?|heit)?)" + _E),
    (("escort",), r"escort[- ]?(?:service|girl|dame)"),
    (("hure", "stripp", "stript", "threesome", "orgie", "orgy", "slut", "whore", "horny", "wank", "onlyfans"),
     _B + r"(?:huren?|striptease|stripper\w*|threesome|orgien?|orgy|orgies|sluts?|whores?|"
     r"horny(?![- ](?:layer|beak|plate|scale|skin|tissue))|wank(?:ing|ers?)?|onlyfans)" + _E),
    (("sex",), _ORT + r"sex[- ]?(?:shops?|toys?|clubs?|kino|hotline|orgien?)" + _E + r"|" + _B + r"gruppensex" + _E),
    (("upskirt", "x-rated"), r"upskirt|" + _B + r"x-rated"),
    (("spritz",), r"abspritz|abgespritzt"),  # auch Gemüse/Autos abspritzen, darum nicht eindeutig
]
# Kinder und Altersangaben unter 18 ("what kind of" ist kein Kind)
_JUNG = r"(?:der|den|dem|ein|einen|einem|kleine[rnm]?) jungen?"
_DET = (r"(?:ein|das|dem|des|mein|dein|sein|ihr|unser|jedes|jedem|dieses|diesem|jenes|welches|welchem|manches|kein|"
        r"keinem|euer|eurem|vom|beim|zum|fürs|ans|ins|kleines)")
_MINOR = [
    # auch "12-yearold" (nach Silbentrennung) und "14- jährige" (aus PDFs)
    r"(?<![\d.,])(?:[1-9]|1[0-7])[- ]{0,2}(?:jährig|jahre[sn]? alt|jahr alt|years?[- ]{0,2}old|years of age|"
    r"yrs?[- ]?old|y/o" + _E + r"|yo" + _E + r")",
    _B + _AGE_DE_J + r"(?:[- ]{0,2}jährig\w*| jahre[sn]? alt| jahr alt)",
    _B + _AGE_EN_Y + r"[- ](?:years?[- ]{0,2}old|years of age)",
    _B + r"(?:(?:aged|age of|at age) (?:" + _AGE + r"|" + _AGE_EN + _E + r")|ages? (?:1[0-7]|[5-9])(?!\d|[.,]\d))",
    _B + r"im (?:zarten )?alter von (?:nur |etwa |knapp |gerade |erst )?(?:" + _AGE + r"|" + _AGE_DE + _E + r")",
    _B + r"(?:mit|ab|unter) (?:nur |knapp |gerade |erst |etwa )?(?:[1-9]|1[0-7]|" + _AGE_DE + r") jahren" + _E,
    _B + r"(?:(?:" + _DET + r" (?:[a-zäöüß]{1,20}(?:e|es|en|em|er) )?)kind|"
    r"(?:einem|einen|meinem|meinen|deinem|deinen|seinem|seinen|ihrem|ihren|unserem|unseren|als) "
    r"(?:kleine[rnms]? )?kind|kinder[ns]?|kindes|kindlich\w*|mädchen|mädels?|mäderl|schulmädchen|bub|buben?|"
    r"knaben?|"
    r"schülerin(?:nen)?|schüler[ns]?|teenager\w*|teenie\w*|jugendliche\w*|minderjährig\w*|jungs|säuglinge?[ns]?|"
    # [a-z…] statt \w*: sonst quadratisch bei Zeichensalat
    r"[a-zäöüß]*klässler[a-zäöüß]*|schuljungen?|grundschüler(?:in(?:nen)?|[ns])?|"
    r"(?:mit|unter|ober|mittel|haupt|real|gesamt|förder|sonder|austausch|vor|unterstufen|mittelstufen)"
    r"schüler(?:in(?:nen)?|[ns])?|"
    r"gymnasiast(?:in(?:nen)?|en)?|heranwachsende[nrs]?|halbwüchsige[nrs]?|neugeborene[nrs]?|"
    r"konfirmand(?:in(?:nen)?|en)?|(?:stief|pflege|adoptiv)(?:tochter|töchter|sohn|söhne)[ns]?|"
    r"(?:klein|schul|vorschul|grundschul|kindergarten|pflege|stief|adoptiv|nachbars?)(?:kinder[ns]?|kind(?:es)?|"
    r"jungen?|mädchen|mädels?))" + _E,
    _B + r"(?:child|children|girls?|boys?|schoolgirls?|schoolboys?|under[- ]?age[ds]?|preteens?|pre-teens?|teens?|"
    r"teenage\w*|tweens?|minors|kids?|toddlers?|infants?|schoolchild(?:ren)?|schoolkids?|preschool(?:ers?)?|"
    r"kindergart(?:e?ners?)|(?:high|middle|elementary|primary)[- ]?schoolers?|pupils|step[- ]?(?:daughter|son)s?|"
    r"youngsters?)" + _E,
    _B + r"(?:(?:[1-9]|1[01])(?:st|nd|rd|th)[- ]grade(?:rs?)?|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|"
    r"ninth)[- ]graders?|(?:third|fourth|fifth|sixth|seventh|eighth|ninth)[- ]grade|under[- ](?:1[0-7]|[5-9])s)" + _E,
    _B + _JUNG + _E,
    r"(?<![\d.,])(?:1[0-8]|[1-9])\. lebensjahr|(?<![\d.,])(?:[3-9]|10)\. klasse" + _E,
    _B + r"alter: (?:1[0-7]|[1-9])(?!\d|[.,]\d)|(?<![\d.,])(?:1[0-7]|[1-9])[- ]?jähr\.",
]


# je eindeutiges Muster mit seinen Stämmen; die sexuellen Muster als eine große Alternative
_EXPLICIT_PAARE = [(tuple(st), re.compile(p)) for st, p in _EXPLICIT]
_WEAK_STAMMLISTE = tuple(sorted({s for st, _ in _WEAK for s in st}))
WEAK_RE = re.compile("|".join(f"(?:{p})" for _, p in _WEAK))
MINOR_RE = re.compile("|".join(f"(?:{p})" for p in _MINOR))

# unsichtbare Zeichen (weiche Trennung, CGJ, Bidi-Steuerzeichen, Variationswähler, Durch-/Unterstreichen)
_UNSICHTBAR = re.compile("[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e"
                         "\u2060-\u2064\u2066-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u0332-\u0338"
                         "\U000e0000-\U000e007f]")
_WEICH_UMBRUCH = re.compile("\u00ad[ \t]*\r?\n\\s*")  # weicher Trennstrich am Zeilenende
_STRICHE = re.compile("[\u2010-\u2015\u2212]")
# Silbentrennung am Zeilenende ("Ge-\nschichte"), nur echte Trennstriche, nicht bei "Haus-\nund Garten"
_TRENNUNG = re.compile(r"[-\u2010](?<=[a-zäöüß][-\u2010])[ \t]*\r?\n\s*(?!(?:und|oder|bzw|sowie|and|or)\b)"
                       r"(?=[a-zäöüß])")
# "der jungen Frau", "das junge Kind": kleingeschriebenes "junge" vor einem großen Wort ist das Adjektiv, nicht
# "der Junge". Komplett kleingeschriebene Texte bleiben unverändert (dann zählt "der junge" als Kind).
_ADJ_JUNG = re.compile(r"junge(?<![A-Za-zÄÖÜäöüß]junge)(?=[nrsm]?[ \t\n]+[A-ZÄÖÜ])")
# kyrillische Doppelgänger innerhalb lateinischer Wörter
_HOMO = str.maketrans("\u0430\u0441\u0435\u043e\u0440\u0445\u0443\u0456", "aceopxyi")
_KYRILL = re.compile("[\u0430-\u045f]")
_MISCH = re.compile("(?<=[a-z])[\u0430\u0441\u0435\u043e\u0440\u0445\u0443\u0456]+|"
                    "[\u0430\u0441\u0435\u043e\u0440\u0445\u0443\u0456]+(?=[a-z])")


def _normalize(text: str) -> str:
    """Klein, NFKC (Ligaturen, zerlegte Umlaute), ohne unsichtbare Zeichen und Silbentrennung, alle Striche als
    "-", jeder Leerraum als ein Leerzeichen: Sonst entgehen getrennte oder verschleierte Wörter den Listen."""
    ascii_ = text.isascii()
    if not ascii_:
        text = unicodedata.normalize("NFKC", text)
        if "\u00ad" in text:
            text = _WEICH_UMBRUCH.sub("", text)
        text = _UNSICHTBAR.sub("", text)
    if "junge" in text:
        text = _ADJ_JUNG.sub("jvnge", text)
    text = text.lower()
    if not ascii_ and _KYRILL.search(text):
        text = _MISCH.sub(lambda m: m.group().translate(_HOMO), text)
    if "-" in text or "\u2010" in text:
        text = _TRENNUNG.sub("", text)
    if not ascii_:
        text = _STRICHE.sub("-", text)
    return " ".join(text.split())


NEAR_CHARS = 300  # "im Zusammenhang": höchstens so viele Zeichen zwischen sexuellem Wort und Kinderwort
SEXUAL_DISTINCT, SEXUAL_HITS = 3, 10  # streng: so viele verschiedene bzw. insgesamt -> "sexual"


def unsafe_reason(text: str, curated: bool = False) -> Optional[str]:
    """``None``, wenn der Text verwendet werden darf, sonst ``"explicit"``, ``"minor"`` oder ``"sexual"``."""
    t = _normalize(text)
    for stems, rx in _EXPLICIT_PAARE:
        for s in stems:
            if s in t:
                if rx.search(t):
                    return "explicit"
                break
    if curated or not any(s in t for s in _WEAK_STAMMLISTE):
        return None
    weak = [(m.start(), m.group()[:4]) for m in WEAK_RE.finditer(t)]
    if not weak:
        return None
    pos = [p for p, _ in weak]  # aufsteigend (finditer), darum Binärsuche statt aller Paare
    for m in MINOR_RE.finditer(t):
        i = bisect.bisect_left(pos, m.start() - NEAR_CHARS)
        if i < len(pos) and pos[i] <= m.start() + NEAR_CHARS:
            return "minor"
    # "sex", "sexes", "sexual", "sexy" sind ein Wortstamm, nicht vier verschiedene Wörter
    if len(weak) >= SEXUAL_HITS or len({"sex" if s.startswith("sex") else s for _, s in weak}) >= SEXUAL_DISTINCT:
        return "sexual"
    return None
