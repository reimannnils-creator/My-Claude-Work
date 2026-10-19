"""Tests für das regelbasierte G2P (stimme.text.g2p)."""
from __future__ import annotations

import time
from pathlib import Path

import pytest

from stimme.text import g2p, phonemes as P
from stimme.text.normalize import normalize

# Wörter, die in der Aufgabenstellung als bekannte Problemfälle genannt sind
PROBLEM_WORDS = [
    ('Mädchen', 'ˈmɛːtçən'),
    ('Chemie', 'çeˈmiː'),
    ('Sprache', 'ˈʃpʁaːxə'),
    ('Straße', 'ˈʃtʁaːsə'),
    ('wichtig', 'ˈvɪçtɪç'),
    ('Bücher', 'ˈbyːçɐ'),
    ('Computer', 'kɔmˈpjuːtɐ'),
    ('Zeitung', 'ˈtsaɪtʊŋ'),
    ('Ordnung', 'ˈʔɔɐtnʊŋ'),
    ('vierzehn', 'ˈfɪɐtseːn'),
    ('Gewissen', 'gəˈvɪsən'),
    ('Journal', 'ʒʊɐˈnaːl'),
    ('Orange', 'oˈʁaŋʒə'),
    ('Pferd', 'ˈpfeːɐt'),
    ('Quelle', 'ˈkvɛlə'),
]

FUNCTION_WORDS = [
    ('das', 'das'),
    ('ich', 'ʔɪç'),
    ('der', 'deːɐ'),
    ('und', 'ʔʊnt'),
    ('nicht', 'nɪçt'),
    ('ist', 'ʔɪst'),
    ('ein', 'ʔaɪn'),
    ('hat', 'hat'),
    ('wir', 'viːɐ'),
    ('sie', 'ziː'),
]

RULE_WORDS = [
    ('Haus', 'ˈhaʊs'),
    ('Hund', 'ˈhʊnt'),
    ('Katze', 'ˈkatsə'),
    ('Schule', 'ˈʃuːlə'),
    ('Buch', 'ˈbuːx'),
    ('Nacht', 'ˈnaxt'),
    ('Fach', 'ˈfax'),
    ('Tisch', 'ˈtɪʃ'),
    ('Tasche', 'ˈtaʃə'),
    ('Mutter', 'ˈmʊtɐ'),
    ('Vater', 'ˈfaːtɐ'),
    ('Kuchen', 'ˈkuːxən'),
    ('Küche', 'ˈkʏçə'),
    ('hoch', 'ˈhoːx'),
    ('Tochter', 'ˈtɔxtɐ'),
    ('Garten', 'ˈgaɐtən'),
    ('Herz', 'ˈhɛɐts'),
    ('Tür', 'ˈtyːɐ'),
    ('Uhr', 'ˈʔuːɐ'),
    ('Zahl', 'ˈtsaːl'),
    ('Kaffee', 'kaˈfeː'),
    ('Tier', 'ˈtiːɐ'),
    ('Studie', 'ˈʃtuːdjə'),
    ('Nation', 'naˈtsjoːn'),
    ('Politik', 'poliˈtiːk'),
    ('Information', 'ʔɪnfɔɐmaˈtsjoːn'),
    ('Familie', 'faˈmiːljə'),
    ('Hotel', 'hoˈtɛl'),
    ('Student', 'ʃtuˈdɛnt'),
    ('Restaurant', 'ʁɛstoˈʁaŋ'),
    ('Quatsch', 'ˈkvatʃ'),
    ('Aquarium', 'ʔaˈkvaːʁjʊm'),
    ('Yoga', 'ˈjoːga'),
    ('Yacht', 'ˈjaxt'),
    ('Wunder', 'ˈvʊndɐ'),
    ('Tag', 'ˈtaːk'),
    ('Weg', 'ˈveːk'),
    ('Lob', 'ˈloːp'),
    ('lebt', 'ˈleːpt'),
    ('sagte', 'ˈzaːktə'),
    ('Obst', 'ˈʔoːpst'),
    ('Jagd', 'ˈjaːkt'),
    ('Bad', 'ˈbaːt'),
    ('Kopf', 'ˈkɔpf'),
    ('Tropfen', 'ˈtʁɔpfən'),
    ('Pfeffer', 'ˈpfɛfɐ'),
    ('Apfel', 'ˈʔapfəl'),
    ('Zeit', 'ˈtsaɪt'),
    ('Satz', 'ˈzats'),
    ('Platz', 'ˈplats'),
    ('Spitze', 'ˈʃpɪtsə'),
    ('Blitz', 'ˈblɪts'),
    ('Fisch', 'ˈfɪʃ'),
    ('Schiff', 'ˈʃɪf'),
    ('Sport', 'ˈʃpɔɐt'),
    ('Spaß', 'ˈʃpaːs'),
    ('Stein', 'ˈʃtaɪn'),
    ('Stadt', 'ˈʃtat'),
    ('Wasser', 'ˈvasɐ'),
    ('Hase', 'ˈhaːzə'),
    ('Eis', 'ˈʔaɪs'),
    ('Gans', 'ˈgans'),
    ('Linse', 'ˈlɪnzə'),
    ('Erbse', 'ˈʔɛɐpsə'),
    ('Rätsel', 'ˈʁɛtsəl'),
    ('Bach', 'ˈbax'),
    ('Dach', 'ˈdax'),
    ('Tuch', 'ˈtuːx'),
    ('Fluch', 'ˈfluːx'),
    ('ach', 'ˈʔax'),
    ('noch', 'nɔx'),
    ('Loch', 'ˈlɔx'),
    ('Koch', 'ˈkɔx'),
    ('Woche', 'ˈvɔxə'),
    ('Licht', 'ˈlɪçt'),
    ('Milch', 'ˈmɪlç'),
    ('durch', 'dʊɐç'),
    ('München', 'ˈmʏnçən'),
    ('Kirche', 'ˈkɪɐçə'),
    ('welche', 'vɛlçə'),
    ('Karte', 'ˈkaɐtə'),
    ('Berg', 'ˈbɛɐk'),
    ('Wort', 'ˈvɔɐt'),
    ('Ort', 'ˈʔɔɐt'),
    ('Art', 'ˈʔaːɐt'),
    ('Wert', 'ˈveːɐt'),
    ('singen', 'ˈzɪŋən'),
    ('Bank', 'ˈbaŋk'),
    ('Angst', 'ˈʔaŋst'),
    ('Finger', 'ˈfɪŋɐ'),
    ('Onkel', 'ˈʔɔŋkəl'),
    ('trinken', 'ˈtʁɪŋkən'),
    ('Quark', 'ˈkvaɐk'),
    ('Qualle', 'ˈkvalə'),
    ('Stuhl', 'ˈʃtuːl'),
    ('Sohn', 'ˈzoːn'),
    ('Kuh', 'ˈkuː'),
    ('Reh', 'ˈʁeː'),
    ('See', 'ˈzeː'),
    ('Tee', 'ˈteː'),
    ('Fee', 'ˈfeː'),
    ('Bett', 'ˈbɛt'),
    ('Fett', 'ˈfɛt'),
    ('Kuss', 'ˈkʊs'),
    ('Fluss', 'ˈflʊs'),
    ('Fuß', 'ˈfuːs'),
    ('groß', 'ˈgʁoːs'),
    ('heiß', 'ˈhaɪs'),
    ('Italien', 'ʔiˈtaːljən'),
    ('Spanien', 'ˈʃpaːnjən'),
    ('Union', 'ʔuˈnjoːn'),
    ('Aktie', 'ˈʔaktsjə'),
    ('Chor', 'ˈkoːɐ'),
    ('Chef', 'ˈʃɛf'),
    ('Chaos', 'ˈkaːɔs'),
    ('China', 'ˈçiːna'),
    ('Christ', 'ˈkʁɪst'),
    ('Chirurg', 'çiˈʁʊɐk'),
    ('Jahr', 'ˈjaːɐ'),
    ('Juli', 'ˈjuːli'),
    ('Januar', 'ˈjanuaːɐ'),
    ('September', 'zɛpˈtɛmbɐ'),
    ('Auto', 'ˈʔaʊto'),
    ('Radio', 'ˈʁaːdjo'),
    ('Kino', 'ˈkiːno'),
    ('Baby', 'ˈbeːbi'),
    ('Taxi', 'ˈtaksi'),
    ('Hobby', 'ˈhɔbi'),
    ('Idee', 'iˈdeː'),
    ('Armee', 'ʔaɐˈmeː'),
    ('Café', 'kaˈfeː'),
    ('Ingenieur', 'ɪnʒeˈnjøːɐ'),
    ('Garage', 'gaˈʁaːʒə'),
    ('Etage', 'eˈtaːʒə'),
    ('Friseur', 'fʁiˈzøːɐ'),
]

COMPOUNDS = [
    ('Hauptstadt', 'ˈhaʊptˌʃtat'),
    ('Bahnhof', 'ˈbaːnˌhoːf'),
    ('Beispiel', 'ˈbaɪˌʃpiːl'),
    ('verstehen', 'fɛɐˈʃteːən'),
    ('Besuch', 'bəˈzuːx'),
    ('gestern', 'ˈgɛstɐn'),
    ('Rathaus', 'ˈʁaːtˌhaʊs'),
    ('Einkauf', 'ˈʔaɪnˌkaʊf'),
    ('Regierung', 'ʁeˈgiːʁʊŋ'),
    ('Entscheidung', 'ʔɛntˈʃaɪdʊŋ'),
    ('Freundschaft', 'ˈfʁɔʏntˌʃaft'),
    ('hoffentlich', 'ˈhɔfəntlɪç'),
    ('Computerspiel', 'kɔmˈpjuːtɐˌʃpiːl'),
    ('Straßenbahn', 'ˈʃtʁaːsənˌbaːn'),
    ('Wochenende', 'ˈvɔxənˌʔɛndə'),
    ('Weihnachten', 'ˈvaɪnaxtən'),
    ('Geburtstag', 'gəˈbuːɐtsˌtaːk'),
]

NUMBER_AND_UNIT_WORDS = [
    ('zwanzig', 'ˈtsvantsɪç'),
    ('dreiundzwanzig', 'ˈdʁaɪʔʊntˌtsvantsɪç'),
    ('tausend', 'ˈtaʊzənt'),
    ('hundert', 'ˈhʊndɐt'),
    ('Million', 'mɪˈljoːn'),
    ('Kilometer', 'kiloˈmeːtɐ'),
    ('Prozent', 'pʁoˈtsɛnt'),
    ('Euro', 'ˈʔɔʏʁo'),
    ('Celsius', 'ˈtsɛlzjʊs'),
    ('Megabyte', 'megaˈbaɪt'),
    ('zweitausendeinundzwanzig', 'ˈtsvaɪˌtaʊzəntˌʔaɪnʔʊntˌtsvantsɪç'),
]


def ph(word: str) -> str:
    return "".join(g2p.word_to_phonemes(word))


@pytest.mark.parametrize("word,expected", PROBLEM_WORDS)
def test_problem_words(word, expected):
    assert ph(word) == expected


@pytest.mark.parametrize("word,expected", FUNCTION_WORDS)
def test_function_words_unstressed(word, expected):
    assert ph(word) == expected
    assert "ˈ" not in ph(word)


@pytest.mark.parametrize("word,expected", RULE_WORDS)
def test_rule_words(word, expected):
    assert ph(word) == expected


@pytest.mark.parametrize("word,expected", COMPOUNDS)
def test_compounds_and_prefixes(word, expected):
    assert ph(word) == expected


@pytest.mark.parametrize("word,expected", NUMBER_AND_UNIT_WORDS)
def test_number_and_unit_words(word, expected):
    assert ph(word) == expected


# ---- Eigenschaften (unabhängig von der exakten Zeichenkette) -------------------------------------------------------
@pytest.mark.parametrize("word", ["Hund", "Tag", "Weg", "Rad", "Lob", "Kind", "Berg", "Hand", "Zug", "Bad", "und", "Jagd"])
def test_final_devoicing(word):
    last_cons = [p for p in g2p.word_to_phonemes(word) if p in P.CONSONANTS][-1]
    assert last_cons not in ("b", "d", "g")


@pytest.mark.parametrize("word", ["Katze", "Platz", "Zeit", "Zahl", "Satz", "Zug", "Zimmer", "Herz"])
def test_z_is_affricate(word):
    assert "ts" in g2p.word_to_phonemes(word)


@pytest.mark.parametrize("word", ["Spiel", "Sport", "Stein", "Stadt", "Straße", "Sprache", "Student", "verstehen", "Aufstand"])
def test_initial_sp_st_is_sch(word):
    p = list(g2p.word_to_phonemes(word))
    assert "ʃ" in p and "s" not in p[:3]


@pytest.mark.parametrize("word", ["Fenster", "Kasten", "Meister", "Wespe", "Osten"])
def test_medial_st_sp_is_s(word):
    p = g2p.word_to_phonemes(word)
    assert "ʃ" not in p


@pytest.mark.parametrize("word,sym", [("ich", "ç"), ("Licht", "ç"), ("Milch", "ç"), ("Küche", "ç"), ("wichtig", "ç"),
                                       ("ach", "x"), ("Buch", "x"), ("Nacht", "x"), ("Tuch", "x"), ("auch", "x")])
def test_ich_ach_laut(word, sym):
    assert sym in g2p.word_to_phonemes(word)


@pytest.mark.parametrize("word", ["Wasser", "Lehrer", "Zimmer", "Vater", "Computer", "wieder", "Kinder"])
def test_er_ending_is_vocalic_r(word):
    assert g2p.word_to_phonemes(word)[-1] == "ɐ"


@pytest.mark.parametrize("word", ["haben", "Garten", "Wagen", "Zeiten", "Lesen", "Namen"])
def test_en_ending_reduced(word):
    p = g2p.word_to_phonemes(word)
    assert p[-2:] == ("ə", "n")


@pytest.mark.parametrize("word", ["Beamte", "beachten", "Verein", "Theater", "Eingang", "Auto", "ich", "und", "Uhr"])
def test_glottal_stop_before_initial_vowel(word):
    assert "ʔ" in g2p.word_to_phonemes(word)


@pytest.mark.parametrize("word,idx", [("Haus", 0), ("Hauptstadt", 0), ("verstehen", 1), ("Gebäude", 1), ("Beispiel", 0),
                                      ("Politik", 2), ("Nation", 1), ("Student", 1), ("Universität", 4)])
def test_primary_stress_position(word, idx):
    p = g2p.word_to_phonemes(word)
    stressed_syl = sum(1 for x in p[:p.index("ˈ")] if x in P.VOWELS and x != "ɐ")
    assert stressed_syl == idx


@pytest.mark.parametrize("word", ["Haus", "Mädchen", "Computer", "Hauptstadt", "wichtig", "dreiundzwanzig", "Bundesregierung"])
def test_exactly_one_primary_stress(word):
    assert list(g2p.word_to_phonemes(word)).count("ˈ") == 1


def test_all_lexicon_entries_valid_symbols():
    lex = g2p._lexicon()
    assert len(lex) > 800
    for w, p in lex.items():
        assert all(x in P.SYMBOL_TO_ID for x in p), w
        assert not any(x in ("<pad>", "<unk>") for x in p), w


def test_case_insensitive_except_marked_entries():
    assert ph("HAUS") == ph("Haus") == ph("haus") or ph("haus") == ph("Haus")
    assert ph("Weg") != ph("weg")  # Nomen (lang) vs. Adverb (kurz)


# ---- Satz-Ebene -----------------------------------------------------------------------------------------------------
def test_sentence_structure():
    p = g2p.to_phonemes("Hallo, Welt!")
    assert p[0] != P.SP_TOKEN and p[-1] == "!"
    assert "," in p and p.index(",") + 1 < len(p) and p[p.index(",") + 1] != P.SP_TOKEN  # Pause ersetzt <sp>
    assert p[p.index(",") - 1] != P.SP_TOKEN


def test_sp_between_words_only():
    p = g2p.to_phonemes("der Hund schläft")
    assert p.count(P.SP_TOKEN) == 2
    assert p[0] != P.SP_TOKEN and p[-1] != P.SP_TOKEN


@pytest.mark.parametrize("punct", [",", ".", ";", ":", "!", "?", "-"])
def test_punctuation_symbols(punct):
    p = g2p.to_phonemes(f"ja {punct} nein")
    assert punct in p
    assert P.SP_TOKEN not in p[p.index(punct) - 1:p.index(punct) + 1]


def test_no_double_punctuation_and_no_leading_pause():
    p = g2p.to_phonemes(", , Hallo ,, Welt ..")
    assert p[0] not in P.PUNCT
    for a, b in zip(p, p[1:]):
        assert not (a in P.PUNCT and b in P.PUNCT)


def test_text_to_ids_equals_pipeline():
    txt = "Am 3. Mai um 14:30 Uhr kostet es 5,99 €."
    assert g2p.text_to_ids(txt) == P.encode(g2p.to_phonemes(normalize(txt)))


def test_digits_in_to_phonemes_are_spoken():
    assert g2p.to_phonemes("Gleis 7") == g2p.to_phonemes("Gleis sieben")


def test_ids_range_and_no_unk_on_prompts():
    prompts = Path(__file__).parent / "data" / "prompts_de.txt"
    lines = [ln.strip() for ln in prompts.read_text(encoding="utf-8").splitlines() if ln.strip()]
    assert len(lines) >= 30
    for ln in lines:
        ids = g2p.text_to_ids(ln)
        assert ids and all(0 < i < P.N_SYMBOLS for i in ids)
        assert P.UNK not in ids, ln


def test_determinism():
    txt = "Zwischen Köln und Düsseldorf liegen etwa vierzig Kilometer."
    runs = [g2p.text_to_ids(txt) for _ in range(3)]
    g2p.word_to_phonemes.cache_clear()
    runs.append(g2p.text_to_ids(txt))
    assert all(r == runs[0] for r in runs)


def test_acronyms_are_spelled():
    p = g2p.to_phonemes("BMW")
    assert p.count(P.SP_TOKEN) == 2  # be em we
    assert "eː" in p and "ɛ" in p and "m" in p
    p2 = g2p.to_phonemes("EU")
    assert p2.count(P.SP_TOKEN) == 1


def test_uppercase_words_are_not_spelled():
    assert g2p.to_phonemes("NEIN") == g2p.to_phonemes("nein")


def test_hyphen_compound_has_no_pause_symbol():
    p = g2p.to_phonemes("Baden-Württemberg")
    assert P.SP_TOKEN not in p and "-" not in p


def test_apostrophe_is_ignored():
    assert g2p.to_phonemes("geht's") == g2p.to_phonemes("gehts")


def test_vowelless_tokens_are_spelled():
    assert g2p.to_phonemes("hm") == g2p.to_phonemes("HM")


def test_single_letters():
    assert "".join(g2p.word_to_phonemes("z")) == "ˈtsɛt"


def test_unknown_characters_do_not_crash():
    assert isinstance(g2p.to_phonemes("日本 ☃ ¿"), list)


@pytest.mark.parametrize("word", ["Computerspielenthusiast", "Donaudampfschifffahrtsgesellschaft", "Xqzvk", "a", "zzz", "Ärgernis"])
def test_arbitrary_words_do_not_crash(word):
    out = g2p.word_to_phonemes(word)
    assert all(x in P.SYMBOL_TO_ID for x in out)


# ---- Leistung ---------------------------------------------------------------------------------------------------------
def test_throughput_12000_sentences_under_30s():
    thorsten = Path("/home/user/stimme-data/raw/thorsten")
    lines = []
    if thorsten.exists() and list(thorsten.glob("*.parquet")):
        pq = pytest.importorskip("pyarrow.parquet")
        for f in sorted(thorsten.glob("*.parquet")):
            lines += pq.read_table(f, columns=["text"]).column("text").to_pylist()
    if len(lines) < 12000:
        base = (Path(__file__).parent / "data" / "prompts_de.txt").read_text(encoding="utf-8").splitlines()
        lines = [f"{base[i % len(base)]} {i}" for i in range(12000)]
    lines = lines[:12000]
    g2p.word_to_phonemes.cache_clear()
    t = time.time()
    n = sum(len(g2p.text_to_ids(s)) for s in lines)
    dt = time.time() - t
    assert n > 12000
    assert dt < 30, f"{dt:.1f} s für {len(lines)} Sätze"
