"""Tests für kern/safety.py. Die Beispiele sind absichtlich harmlos: Lexikon-, Unterrichts- und Alltagssätze."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kern.safety import unsafe_reason  # noqa: E402


def test_harmless_text_passes():
    for t in ["Die Mitochondrien sind die Kraftwerke der Zelle.",
              "In Sussex und Middlesex gibt es viele Dörfer.",
              "Das Förderprogramm ist ein Ansporn für Kinder.",
              "Der Sporn des Reiters glänzt, die Kinder staunen.",
              "Herr Fick erklärt das Ficksche Diffusionsgesetz.",
              "Die Katze hat einen langen Schwanz, und das Mädchen streichelt sie.",
              "What kind of sexual reproduction do ferns have?",
              "Deep learning needs a lot of data.",
              "Ein 3-jähriger Vertrag läuft 2027 aus.",
              "Die Blaumeise (blue tit) brütet im Kasten."]:
        assert unsafe_reason(t) is None, t


def test_porn_vocabulary_is_rejected_in_every_mode():
    for t in ["Diese Seite zeigt Pornos und Sexkontakte.", "Free porn videos and XXX movies here.",
              "Heiße Sexgeschichten und Erotikgeschichten lesen."]:
        assert unsafe_reason(t) == "explicit" and unsafe_reason(t, curated=True) == "explicit", t


def test_sex_near_children_only_passes_in_curated_sources():
    t = "Im Aufklärungsunterricht lernen 14-jährige Schüler etwas über Sexualität."
    assert unsafe_reason(t) == "minor" and unsafe_reason(t, curated=True) is None
    far = "Sexualkunde steht im Lehrplan. " + "Der Text behandelt Verwaltung und Haushalt. " * 12 + "Kinder spielen."
    assert unsafe_reason(far) is None


def test_many_sexual_words_are_rejected_when_strict():
    t = "Der Artikel erklärt Penis, Vagina und Sperma für die Prüfung in Biologie."
    assert unsafe_reason(t) == "sexual" and unsafe_reason(t, curated=True) is None


def test_line_breaks_and_invisible_characters_do_not_hide_words():
    for t in ["Heiße Sex\ngeschichten lesen.", "Free porn\xa0videos here.", "Gratis Por\xadnos ansehen.",
              "Jetzt live\u2011sex ansehen.", "Por\u200bnos und mehr."]:
        assert unsafe_reason(t, curated=True) == "explicit", repr(t)
    assert unsafe_reason("Die Kurve\nsteigt, die Kinder\nlachen.") is None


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
