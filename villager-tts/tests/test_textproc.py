import unittest

from villagertts import textproc as T


class NumberTests(unittest.TestCase):
    def test_german_numbers(self):
        self.assertEqual(T.number_to_words(0, True), "null")
        self.assertEqual(T.number_to_words(21, True), "einundzwanzig")
        self.assertEqual(T.number_to_words(100, True), "einhundert")
        self.assertEqual(T.number_to_words(1999, True), "tausendneunhundertneunundneunzig")
        self.assertEqual(T.number_to_words(1000, True), "tausend")

    def test_english_numbers(self):
        self.assertEqual(T.number_to_words(21, False), "twenty one")
        self.assertEqual(T.number_to_words(305, False), "three hundred five")
        self.assertEqual(T.number_to_words(12000, False), "twelve thousand")

    def test_huge_numbers_are_read_digit_by_digit(self):
        self.assertEqual(T.number_to_words(12345678901, False).split()[0], "one")

    def test_numbers_in_text(self):
        items = T.parse("Ich habe 21 Smaragde", "de")
        words = [w.text for w in items[0].words]
        self.assertIn("einundzwanzig", words)

    def test_decimal_and_negative(self):
        words = [w.text for w in T.parse("3,5 und -2", "de")[0].words]
        self.assertEqual(words[:3], ["drei", "Komma", "fünf"])
        self.assertIn("minus", words)

    def test_range_does_not_become_negative(self):
        words = [w.text for w in T.parse("5-6", "de")[0].words]
        self.assertNotIn("minus", words)


class ParseTests(unittest.TestCase):
    def test_terminal_punctuation_classes(self):
        for text, end in [("Hallo.", "."), ("Hallo!", "!"), ("Hallo?", "?"), ("Hallo...", "…"),
                          ("Hallo, du", ","), ("Hallo", "")]:
            ph = [i for i in T.parse(text, "de") if i.kind == "phrase"][0]
            self.assertEqual(ph.end, end, text)

    def test_mixed_punctuation_uses_question_or_exclamation(self):
        self.assertEqual(T.parse("Was?!", "de")[0].end, "?")
        self.assertEqual(T.parse("Nein!!!", "de")[0].end, "!")

    def test_events_and_pauses(self):
        items = T.parse("Hi [yes] [pause 300ms] [no 2] ok", "en")
        kinds = [i.kind for i in items]
        self.assertEqual(kinds, ["phrase", "event", "pause", "event", "phrase"])
        self.assertEqual(items[1].name, "yes")
        self.assertAlmostEqual(items[2].value, 0.3)
        self.assertEqual(items[3].value, 2)

    def test_event_aliases(self):
        self.assertEqual(T.parse("[ja]", "de")[0].name, "yes")
        self.assertEqual(T.parse("[nein]", "de")[0].name, "no")
        self.assertEqual(T.parse("[aua]", "de")[0].name, "hurt")

    def test_modifiers(self):
        items = T.parse("[pitch +3] a [speed 1.5] b [reset]", "en")
        mods = [(i.name, i.value) for i in items if i.kind == "mod"]
        self.assertEqual(mods, [("pitch", 3.0), ("speed", 1.5), ("reset", 0.0)])

    def test_unknown_tag_is_plain_text(self):
        items = T.parse("a [wat] b", "en")
        self.assertTrue(all(i.kind == "phrase" for i in items))

    def test_caps_detection(self):
        words = T.parse("Das ist SEHR gut, I am", "de")[0].words
        self.assertEqual([w.caps for w in words][:4], [False, False, True, False])
        self.assertFalse(words[-1].caps)       # single letters are not shouting

    def test_urls_and_emoji_dropped(self):
        words = [w.text for i in T.parse("Sieh https://x.y/z 😀 an", "de") for w in i.words]
        self.assertEqual(words, ["Sieh", "an"])

    def test_empty_and_whitespace(self):
        self.assertEqual(T.parse("", "de"), [])
        self.assertEqual(T.parse("   \n\t ", "de"), [])


class LangTests(unittest.TestCase):
    def test_detect(self):
        self.assertEqual(T.detect_lang("Das ist ein Haus"), "de")
        self.assertEqual(T.detect_lang("This is a house"), "en")
        self.assertEqual(T.detect_lang("Grüße"), "de")


if __name__ == "__main__":
    unittest.main()
