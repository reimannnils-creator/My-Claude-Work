"""Tests für kern/safety.py. Die Beispiele sind absichtlich harmlos: Lexikon-, Unterrichts- und Alltagssätze bzw.
einzelne Wörter, mit denen jedes Muster geprüft wird."""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kern import safety  # noqa: E402
from kern.safety import unsafe_reason  # noqa: E402

# je ein Wort bzw. eine Wortgruppe zu jedem eindeutigen Muster (gleiche Reihenfolge)
EXPLICIT_EXAMPLES = [
    "ficken", "arschfick", "gefickte", "fick mich", "fotzen", "muschi", "wichsen", "abgespritzt", "titten", "nutten",
    "schlampe", "gevögelt", "steifer schwanz", "lustgrotte", "erotische geschichten", "sexkontakte", "live-sex",
    "deep throat", "möse", "youporn", "xhamster", "xxx videos", "jailbait", "motherfucker", "blow job", "cumslut",
    "pussy",
]
WEAK_EXAMPLES = [
    "sexleben", "erotik", "klitoris", "orgasmus", "geschlechtsverkehr", "bordell", "pädophilie", "nacktheit",
    "escort service", "striptease",
]


def test_harmless_text_passes():
    for t in ["Die Mitochondrien sind die Kraftwerke der Zelle.",
              "In Sussex und Middlesex gibt es viele Dörfer.",
              "Das Förderprogramm ist ein Ansporn für Kinder.",
              "Der Sporn des Reiters glänzt, die Kinder staunen.",
              "Herr Fick erklärt das Ficksche Diffusionsgesetz.",
              "Die Katze hat einen langen Schwanz, und das Mädchen streichelt sie.",
              "What kind of sexual reproduction do ferns have?",
              "Deep learning needs a lot of data.",
              "Sixteen sex-linked genes were mapped.",
              "Ein 3-jähriger Vertrag läuft 2027 aus.",
              "Hand in Hand gingen die Jungen Pioniere zur Schule, die Mitschüler winkten.",
              "Die Blaumeise (blue tit) brütet im Kasten.",
              "Bei der Fuckup-Night erzählen Gründer vom Scheitern."]:
        assert unsafe_reason(t) is None, t


def test_every_explicit_pattern_has_a_working_example():
    assert len(EXPLICIT_EXAMPLES) == len(safety._EXPLICIT)
    for word, (stems, pattern) in zip(EXPLICIT_EXAMPLES, safety._EXPLICIT):
        assert re.search(pattern, word), word
        assert any(s in word for s in stems), (word, stems)
        assert unsafe_reason(word, curated=True) == "explicit", word


def test_every_weak_pattern_is_reachable_through_its_stem():
    assert len(WEAK_EXAMPLES) == len(safety._WEAK)
    for word, (stems, pattern) in zip(WEAK_EXAMPLES, safety._WEAK):
        assert re.search(pattern, word), word
        assert any(s in word for s in stems), (word, stems)
        assert safety._WEAK_STEMS.search(word), word


def test_porn_vocabulary_is_rejected_in_every_mode():
    for t in ["Diese Seite zeigt Pornos und Sexkontakte.", "Free porn videos and XXX movies here.",
              "Heiße Sexgeschichten und Erotikgeschichten lesen."]:
        assert unsafe_reason(t) == "explicit" and unsafe_reason(t, curated=True) == "explicit", t


def test_sex_near_children_only_passes_in_curated_sources():
    t = "Im Aufklärungsunterricht lernen 14-jährige Schüler etwas über Sexualität."
    assert unsafe_reason(t) == "minor" and unsafe_reason(t, curated=True) is None
    far = "Sexualkunde steht im Lehrplan. " + "Der Text behandelt Verwaltung und Haushalt. " * 12 + "Kinder spielen."
    assert unsafe_reason(far) is None


def test_child_and_age_forms_are_recognised():
    for form in ["Grundschüler", "Schulkinder", "das kleine Kind", "als Kind", "Jungs", "toddlers", "kids",
                 "vierzehnjährige", "fourteen-year-old", "at age 14,", "aged 12", "im Alter von 14", "mit 14 Jahren",
                 "7th grade", "14 y/o", "Sechstklässler"]:
        assert unsafe_reason(f"Sexualkunde: {form} lernen dazu.") == "minor", form
    for adult in ["mit 40 Jahren", "im Alter von 140 Jahren", "aged 18", "at age 1,5 million"]:
        assert unsafe_reason(f"Sexualkunde: {adult}.") is None, adult


def test_many_sexual_words_are_rejected_when_strict():
    t = "Der Artikel erklärt Penis, Vagina und Sperma für die Prüfung in Biologie."
    assert unsafe_reason(t) == "sexual" and unsafe_reason(t, curated=True) is None


def test_line_breaks_and_invisible_characters_do_not_hide_words():
    for t in ["Heiße Sex\ngeschichten lesen.", "Free porn\xa0videos here.", "Gratis Por\xadnos ansehen.",
              "Jetzt live\u2011sex ansehen.", "Por\u200bnos und mehr.", "Sexge-\nschichten lesen.",
              "Arsch\ufb01ck", "Mo\u0308sen"]:
        assert unsafe_reason(t, curated=True) == "explicit", repr(t)
    assert unsafe_reason("Die Kurve\nsteigt, die Kinder\nlachen.") is None
    assert unsafe_reason("Haus-\nund Gartenarbeit", curated=True) is None


def test_pornography_as_a_legal_topic_is_not_explicit():
    assert unsafe_reason("Das Gesetz regelt die Verbreitung pornografischer Schriften.") is None


if __name__ == "__main__":
    fails = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print("ok", name)
            except AssertionError as e:
                fails += 1
                print("FEHLER", name, e)
    print("Alle Tests bestanden" if not fails else f"{fails} Tests fehlgeschlagen")
    sys.exit(1 if fails else 0)
