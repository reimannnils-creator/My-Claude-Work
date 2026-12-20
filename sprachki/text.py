"""Text -> Phonem-IDs (espeak-ng, Deutsch)."""
import os
import re

PAD = "_"
PUNCT = ';:,.!?—…"() '
IPA = (
    "abcdefghijklmnopqrstuvwxyzæçðøħŋœǀǁǂǃɐɑɒɓɔɕɖɗɘəɚɛɜɞɟɠɡɢɣɤɥɦɧɨɪɫɬɭɮɯɰɱɲɳɴɵɶɸɹɺɻɽɾʀʁʂʃʄʈʉʊʋʌʍʎʏʐʑʒʔʕʘʙʛʜʝʟʡʢ"
    "ˈˌːˑ˞βθχᵻⱱ̩̯̃͡"
)
SYMBOLS = [PAD] + list(PUNCT) + list(IPA)
SYM2ID = {s: i for i, s in enumerate(SYMBOLS)}
N_SYMBOLS = len(SYMBOLS)

EMOTIONS = ["neutral", "amuesiert", "wuetend", "angewidert", "betrunken", "schlaefrig", "ueberrascht", "fluestern",
            "traurig", "verwirrt", "lachend", "betont"]
EMO_ALIASES = {
    "neutral": 0, "amused": 1, "amüsiert": 1, "amuesiert": 1, "froehlich": 1, "fröhlich": 1,
    "angry": 2, "wütend": 2, "wuetend": 2, "disgusted": 3, "angewidert": 3,
    "drunk": 4, "angetrunken": 4, "betrunken": 4, "sleepy": 5, "schläfrig": 5, "schlaefrig": 5, "muede": 5, "müde": 5,
    "surprised": 6, "überrascht": 6, "ueberrascht": 6, "whisper": 7, "flüstern": 7, "fluestern": 7,
    "happy": 1, "sad": 8, "traurig": 8, "confused": 9, "verwirrt": 9, "laughing": 10, "lachend": 10,
    "emphasis": 11, "enunciated": 11, "betont": 11, "sleepy": 5,
}

LANGS = ["de", "en"]
_ESPEAK = {"de": "de", "en": "en-us"}
_backend = {}


def detect_lang(text):
    """Grobe Spracherkennung Deutsch/Englisch über häufige Wörter und Umlaute."""
    t = " " + re.sub(r"[^a-zäöüß']+", " ", text.lower()) + " "
    de = sum(t.count(w) for w in (" der ", " die ", " das ", " und ", " ist ", " nicht ", " ich ", " ein ", " eine ", " zu ", " mit ", " auf ", " für ", " es ", " wir ", " du ", " sie ")) + 2 * sum(t.count(c) for c in "äöüß")
    en = sum(t.count(w) for w in (" the ", " and ", " is ", " are ", " of ", " to ", " you ", " it ", " that ", " this ", " with ", " for ", " was ", " have ", " not ", " i ", " we ", " what "))
    return "en" if en > de else "de"


def _get_backend(lang="de"):
    if lang not in _backend:
        from phonemizer.backend import EspeakBackend
        from phonemizer.backend.espeak.wrapper import EspeakWrapper
        try:  # gebündeltes espeak-ng 1.52 (pip install espeakng-loader) - dieselbe Version wie im Training
            import espeakng_loader
            EspeakWrapper.set_library(espeakng_loader.get_library_path())
            os.environ.setdefault("ESPEAK_DATA_PATH", espeakng_loader.get_data_path())
            try:
                EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
            except Exception:
                pass
        except ImportError:
            import warnings
            warnings.warn("espeakng-loader fehlt: es wird das System-espeak-ng benutzt. Das Modell wurde mit "
                          "espeak-ng 1.52 trainiert; andere Versionen sprechen manche Wörter falsch aus. "
                          "Abhilfe: pip install espeakng-loader")
        _backend[lang] = EspeakBackend(_ESPEAK[lang], preserve_punctuation=True, with_stress=True, language_switch="remove-flags")
    return _backend[lang]


_norm_tab = str.maketrans({"„": '"', "“": '"', "”": '"', "«": '"', "»": '"', "‚": "'", "‘": "'", "’": "'",
                           "–": "—", "-": "-", "\n": " ", "\t": " ", "[": "(", "]": ")"})


ABK = {
    "z.B.": "zum Beispiel", "z. B.": "zum Beispiel", "d.h.": "das heißt", "d. h.": "das heißt", "u.a.": "unter anderem",
    "u. a.": "unter anderem", "o.ä.": "oder ähnliches", "usw.": "und so weiter", "bzw.": "beziehungsweise",
    "ca.": "circa", "evtl.": "eventuell", "ggf.": "gegebenenfalls", "inkl.": "inklusive", "Nr.": "Nummer",
    "Dr.": "Doktor", "Prof.": "Professor", "Hr.": "Herr", "Fr.": "Frau", "St.": "Sankt", "Str.": "Straße",
    "Tel.": "Telefon", "vgl.": "vergleiche", "etc.": "et cetera", "bspw.": "beispielsweise", "sog.": "sogenannte",
    "Mio.": "Millionen", "Mrd.": "Milliarden", "min.": "mindestens", "max.": "maximal", "u.U.": "unter Umständen",
}
_ABK_RE = re.compile("|".join(r"(?<![\w.])" + re.escape(k) for k in sorted(ABK, key=len, reverse=True)))
MONATE = "Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember"
_ORD = {1: "erste", 3: "dritte", 7: "siebte", 8: "achte"}
_ZAHL = ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn",
         "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"]
_ZEHN = {20: "zwanzig", 30: "dreißig"}


def _ordinal(n):
    if n in _ORD:
        return _ORD[n] + "n"
    if n < 20:
        return _ZAHL[n] + "ten"
    z, e = n // 10 * 10, n % 10
    return ((_ZAHL[e] + "und") if e else "") + _ZEHN[z] + "sten"


def normalize(text, lang="de"):
    if lang != "de":
        text = text.translate(_norm_tab).replace("...", "…").replace("&", " and ").replace("%", " percent")
        text = re.sub(r"\s+-\s+", " — ", text)
        return re.sub(r"\s+", " ", text).strip()
    text = _ABK_RE.sub(lambda m: ABK[m.group(0)], text)
    # Datum "3. Mai" -> "dritten Mai", Uhrzeit "14:30 Uhr" -> "14 Uhr 30", Prozent/Währung
    text = re.sub(r"\b([1-9]|[12]\d|3[01])\.\s*(?=(%s)\b)" % MONATE, lambda m: _ordinal(int(m.group(1))) + " ", text)
    text = re.sub(r"\b(\d{1,2}):(\d{2})\s*Uhr\b", lambda m: "%s Uhr %s" % (m.group(1), m.group(2).lstrip("0") or ""), text)
    text = re.sub(r"(\d)\s*%", r"\1 Prozent", text).replace("€", " Euro").replace("$", " Dollar").replace("&", " und ")
    text = text.translate(_norm_tab).replace("...", "…")
    text = re.sub(r"\s+-\s+", " — ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def phonemize(texts, lang="de"):
    """Liste von Texten -> Liste von IPA-Strings."""
    single = isinstance(texts, str)
    if single:
        texts = [texts]
    out = _get_backend(lang).phonemize([normalize(t, lang) for t in texts], strip=True)
    out = [re.sub(r"\s+", " ", o).strip() for o in out]
    return out[0] if single else out


def has_speech(ids):
    """True, wenn mindestens ein echtes Phonem (nicht nur Satzzeichen) enthalten ist."""
    return any(i > len(PUNCT) for i in ids)


def to_ids(phonemes, add_blank=True):
    ids = [SYM2ID[c] for c in phonemes if c in SYM2ID]
    if add_blank:
        res = [0] * (2 * len(ids) + 1)
        res[1::2] = ids
        return res
    return ids


def split_sentences(text, max_chars=140):
    """Teilt langen Text in satzweise Stücke für die Synthese."""
    parts = re.split(r"(?<=[.!?…:;])\s+", normalize(text))
    out, cur = [], ""
    for p in parts:
        if not p:
            continue
        if len(cur) + len(p) + 1 <= max_chars:
            cur = (cur + " " + p).strip()
        else:
            if cur:
                out.append(cur)
            while len(p) > max_chars:  # überlange Sätze an Kommas/Leerzeichen teilen
                k = p.rfind(",", 0, max_chars)
                k = k if k > 40 else p.rfind(" ", 0, max_chars)
                k = k if k > 0 else max_chars
                out.append(p[:k + 1].strip())
                p = p[k + 1:].strip()
            cur = p
    if cur:
        out.append(cur)
    return out
