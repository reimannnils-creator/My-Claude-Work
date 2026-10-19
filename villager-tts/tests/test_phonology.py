import unittest

from villagertts.phonology import g2p, syllabify


def n_syl(word, lang="de"):
    return len(syllabify(word, lang))


class SyllableCountTests(unittest.TestCase):
    def test_german(self):
        cases = {"Hallo": 2, "Dorf": 1, "Smaragde": 3, "Reisender": 3, "Bibliothekar": 5,
                 "Brot": 1, "Zombie": 2, "Straße": 2, "Schmied": 1, "verlassen": 3,
                 "Dorfbewohner": 4}
        for w, n in cases.items():
            self.assertEqual(n_syl(w), n, w)

    def test_english(self):
        cases = {"hello": 2, "villager": 3, "trade": 1, "emerald": 3, "night": 1, "the": 1,
                 "make": 1, "table": 2}
        for w, n in cases.items():
            self.assertEqual(n_syl(w, "en"), n, w)

    def test_vowelless_words_get_a_syllable(self):
        for w in ("hm", "mmm", "pst", "Brr", "hmm", "psst"):
            self.assertEqual(n_syl(w), 1, w)

    def test_hm_is_a_hum(self):
        s = syllabify("hm", "de")[0]
        self.assertEqual((s.onset, s.coda), ("h", "m"))

    def test_empty_or_symbols(self):
        self.assertEqual(syllabify("", "de"), [])
        self.assertEqual(syllabify("123", "de"), [])
        self.assertEqual(syllabify("'", "de"), [])


class GraphemeTests(unittest.TestCase):
    def test_umlauts_map_to_front_vowels(self):
        vs = [p[1] for p in g2p("über", "de") if p[0] == "V"]
        self.assertEqual(vs[0], "y")
        vs = [p[1] for p in g2p("schön", "de") if p[0] == "V"]
        self.assertEqual(vs[0], "Q")

    def test_diphthongs(self):
        v = [p for p in g2p("Haus", "de") if p[0] == "V"][0]
        self.assertEqual((v[1], v[2]), ("a", "u"))
        v = [p for p in g2p("Eis", "de") if p[0] == "V"][0]
        self.assertEqual((v[1], v[2]), ("a", "i"))

    def test_silent_h_after_vowel(self):
        cons = [p[1] for p in g2p("sehr", "de") if p[0] == "C"]
        self.assertNotIn("h", cons)

    def test_sch_is_one_sound(self):
        cons = [p[1] for p in g2p("Schiff", "de") if p[0] == "C"]
        self.assertEqual(cons[0], "sh")

    def test_unstressed_prefix(self):
        syls = syllabify("verlassen", "de")
        self.assertEqual(max(range(3), key=lambda k: syls[k].stress), 1)

    def test_accents_and_apostrophes_do_not_crash(self):
        for w in ("café", "naïve", "don't", "Ñandú", "Œuvre"):
            syllabify(w, "en")


if __name__ == "__main__":
    unittest.main()
