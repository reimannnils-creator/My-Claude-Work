import unittest

import numpy as np

from villagertts import VillagerTTS, synthesize
from villagertts.analysis import active_regions, band_energy_db, pitch_track, rms_db


def max_click_ratio(x: np.ndarray, sr: int) -> float:
    """Largest sample-to-sample jump relative to the local noisiness (a click is >> 6)."""
    d = np.diff(x.astype(float))
    k = max(8, int(0.01 * sr))
    local = np.sqrt(np.convolve(d * d, np.ones(k) / k, mode="same"))
    local = np.maximum(local, 2e-3 * np.abs(x).max())
    return float(np.max(np.abs(d) / local))


def f0_of(sp, lo=0.0, hi=None):
    t, f = pitch_track(sp.samples.astype(float), sp.sr)
    hi = hi if hi is not None else t[-1] + 1
    m = (t >= lo) & (t < hi) & (f > 0)
    return f[m]


class BasicTests(unittest.TestCase):
    def setUp(self):
        self.tts = VillagerTTS(mode="mumble")

    def test_returns_valid_audio(self):
        sp = self.tts.synthesize("Hallo Reisender! Ich habe frische Smaragde für dich.")
        x = sp.samples
        self.assertEqual(x.dtype, np.float32)
        self.assertEqual(sp.sr, 44100)
        self.assertTrue(np.isfinite(x).all())
        self.assertLessEqual(float(np.abs(x).max()), 1.0)
        self.assertGreater(float(np.abs(x).max()), 0.5)           # normalised, not tiny
        self.assertGreater(sp.duration, 2.0)

    def test_deterministic(self):
        a = self.tts.synthesize("Hallo Reisender!").samples
        b = VillagerTTS(mode="mumble").synthesize("Hallo Reisender!").samples
        np.testing.assert_array_equal(a, b)

    def test_seed_changes_sound(self):
        a = self.tts.synthesize("Hallo Reisender!", seed=1).samples
        b = self.tts.synthesize("Hallo Reisender!", seed=2).samples
        self.assertFalse(len(a) == len(b) and np.array_equal(a, b))

    def test_different_text_different_sound(self):
        a = self.tts.synthesize("Hallo Reisender!").samples
        b = self.tts.synthesize("Guten Tag Fremder!").samples
        self.assertFalse(len(a) == len(b) and np.array_equal(a, b))

    def test_longer_text_is_longer(self):
        short = self.tts.synthesize("Hallo.").duration
        long = self.tts.synthesize("Hallo, ich bin ein Dorfbewohner und handle mit Smaragden.").duration
        self.assertGreater(long, 2.5 * short)

    def test_speed_scales_duration(self):
        slow = self.tts.synthesize("Hast du Brot für mich?", speed=0.5).duration
        norm = self.tts.synthesize("Hast du Brot für mich?", speed=1.0).duration
        fast = self.tts.synthesize("Hast du Brot für mich?", speed=2.0).duration
        self.assertGreater(slow, 1.5 * norm)
        self.assertLess(fast, 0.7 * norm)

    def test_extreme_speeds_are_finite(self):
        for sp in (0.1, 0.3, 4.0, 8.0):
            x = self.tts.synthesize("Hast du Brot? Nein... [yes] Schön!", speed=sp).samples
            self.assertTrue(np.isfinite(x).all(), sp)

    def test_empty_inputs(self):
        for t in ("", "   ", "...", "!!!", "[pause 100ms]", "😀"):
            sp = self.tts.synthesize(t)
            self.assertTrue(np.isfinite(sp.samples).all(), t)
            self.assertLess(sp.duration, 1.0, t)

    def test_unusual_characters_do_not_crash(self):
        for t in ("日本語のテキスト", "Привет", "a" * 500, "\n\n\n", "1234567890123456789", "ß ä ö ü É ñ",
                  "[[[[]]]]", "[yes", "yes]", "[pause -5]", "[pause abc]", "[speed 0]", "[pitch x]"):
            sp = self.tts.synthesize(t)
            self.assertTrue(np.isfinite(sp.samples).all(), t)

    def test_no_clicks(self):
        sp = self.tts.synthesize("Hallo Reisender! Ich habe frische Smaragde. Hast du Brot? [hurt] [death]")
        self.assertLess(max_click_ratio(sp.samples, sp.sr), 9.0)

    def test_starts_and_ends_silent(self):
        x = self.tts.synthesize("Hallo Reisender!").samples
        self.assertLess(abs(float(x[0])), 1e-3)
        self.assertLess(abs(float(x[-1])), 1e-3)

    def test_sample_rate_option(self):
        sp = VillagerTTS(mode="mumble", sr=22050).synthesize("Hallo Reisender!")
        self.assertEqual(sp.sr, 22050)
        self.assertTrue(np.isfinite(sp.samples).all())
        sp16 = VillagerTTS(mode="mumble", sr=16000).synthesize("Hallo")
        self.assertEqual(sp16.sr, 16000)

    def test_volume(self):
        quiet = self.tts.synthesize("Hallo", volume=0.25).samples
        loud = self.tts.synthesize("Hallo", volume=1.0).samples
        self.assertAlmostEqual(float(np.abs(quiet).max() / np.abs(loud).max()), 0.25, places=2)

    def test_one_shot_function(self):
        sp = synthesize("Hallo", voice="baby", seed=3, mode="mumble")
        self.assertGreater(sp.duration, 0.3)

    def test_lofi_changes_signal_but_stays_valid(self):
        a = self.tts.synthesize("Hallo Reisender!").samples
        b = self.tts.synthesize("Hallo Reisender!", lofi=1.0).samples
        self.assertEqual(len(a), len(b))
        self.assertFalse(np.array_equal(a, b))
        self.assertTrue(np.isfinite(b).all())


class TimelineTests(unittest.TestCase):
    def test_timeline_is_ordered_and_inside_audio(self):
        sp = VillagerTTS(mode="mumble").synthesize("Hallo Reisender! Hast du Brot?")
        last_end = 0.0
        for _label, s, e in sp.timeline:
            self.assertGreaterEqual(s, last_end - 1e-9)
            self.assertGreater(e, s)
            last_end = e
        self.assertLessEqual(last_end, sp.duration)
        self.assertTrue(all(label for label, _, _ in sp.timeline))

    def test_timeline_matches_audio_activity(self):
        sp = VillagerTTS(mode="mumble").synthesize("Hallo [pause 800ms] Reisender")
        regions = active_regions(sp.samples.astype(float), sp.sr, thresh_db=-35, min_gap_s=0.3)
        self.assertEqual(len(regions), 2)
        first_end = max(e for l, s, e in sp.timeline if l == "Hallo")
        second_start = min(s for l, s, e in sp.timeline if l == "Reisender")
        self.assertAlmostEqual(regions[0][1], first_end, delta=0.12)
        self.assertAlmostEqual(regions[1][0], second_start, delta=0.12)

    def test_pause_markup_adds_time(self):
        a = VillagerTTS(mode="mumble").synthesize("Hallo Reisender").duration
        b = VillagerTTS(mode="mumble").synthesize("Hallo [pause 1000ms] Reisender").duration
        self.assertAlmostEqual(b - a, 1.0, delta=0.15)


class ProsodyTests(unittest.TestCase):
    """The villager must at least get intonation right."""

    def setUp(self):
        self.tts = VillagerTTS(mode="mumble", seed=0)

    def _final_slope(self, text):
        sp = self.tts.synthesize(text)
        s0, e0 = sp.timeline[-1][1], sp.timeline[-1][2]
        f = f0_of(sp, lo=s0, hi=e0 - 0.15 * (e0 - s0))
        f = f[np.abs(np.log2(f / np.median(f))) < 0.45]       # drop octave-error frames of the tracker
        self.assertGreater(len(f), 5)
        n = max(3, len(f) // 4)
        return 12 * np.log2(np.median(f[-n:]) / np.median(f[:n]))

    def test_question_rises_statement_falls(self):
        for words in ("Hast du Brot", "Wer ist da", "Do you have bread"):
            q = self._final_slope(words + "?")
            s = self._final_slope(words + ".")
            self.assertGreater(q, 1.5, words)
            self.assertLess(s, -1.0, words)

    def test_exclamation_is_louder_than_statement(self):
        a = self.tts.synthesize("Hallo Reisender!").samples
        # compare activity, not peak (both are peak-normalised)
        b = self.tts.synthesize("Hallo Reisender.").samples
        self.assertGreater(rms_db(a.astype(float)), rms_db(b.astype(float)) - 0.5)

    def test_shouting_has_higher_pitch(self):
        low = np.median(f0_of(self.tts.synthesize("das ist gut")))
        high = np.median(f0_of(self.tts.synthesize("DAS IST GUT")))
        self.assertGreater(high, low)

    def test_comma_leaves_pitch_up(self):
        def end_pitch(text):
            sp = self.tts.synthesize(text)
            s, e = [(s, e) for l, s, e in sp.timeline if l == "Hallo"][-1]
            f = f0_of(sp, s + 0.5 * (e - s), e)
            return float(np.median(f))

        self.assertGreater(end_pitch("Hallo, Reisender") / end_pitch("Hallo Reisender"), 1.02)

    def test_pitch_option_shifts_median(self):
        base = np.median(f0_of(self.tts.synthesize("Hallo Reisender, hast du Brot")))
        up = np.median(f0_of(self.tts.synthesize("Hallo Reisender, hast du Brot", pitch=12)))
        self.assertAlmostEqual(float(up / base), 2.0, delta=0.12)

    def test_pitch_modifier_markup(self):
        sp = self.tts.synthesize("Hallo Reisender [pitch +12] Hallo Reisender")
        half = sp.duration / 2
        a = np.median(f0_of(sp, 0, half * 0.9))
        b = np.median(f0_of(sp, half * 1.1))
        self.assertGreater(b / a, 1.6)


class VoiceTests(unittest.TestCase):
    def test_pitch_order_of_voices(self):
        med = {}
        for v in ("zombie", "villager", "baby"):
            med[v] = np.median(f0_of(VillagerTTS(mode="mumble", voice=v).synthesize("Hallo Reisender, hast du Brot")))
        self.assertLess(med["zombie"], med["villager"])
        self.assertLess(med["villager"], med["baby"])

    def test_median_pitch_close_to_base_f0(self):
        tts = VillagerTTS(mode="mumble", voice="villager")
        m = np.median(f0_of(tts.synthesize("Hallo Reisender, ich habe frische Smaragde für dich")))
        self.assertAlmostEqual(float(m), tts.voice.base_f0, delta=0.12 * tts.voice.base_f0)

    def test_all_voices_render(self):
        from villagertts import VOICES
        for name in VOICES:
            sp = VillagerTTS(mode="mumble", voice=name).synthesize("Hallo Reisender! Hast du Brot? [hurt]")
            self.assertTrue(np.isfinite(sp.samples).all(), name)

    def test_unknown_voice_raises(self):
        with self.assertRaises(ValueError):
            VillagerTTS(mode="mumble", voice="creeper")

    def test_spectral_fingerprint_matches_the_original_villager(self):
        """Measured on the game's sounds: energy plateau 500-2500 Hz, noise floor ~25 dB below it,
        less energy between f0 and F1 (150-400 Hz). Checked on spoken text, i.e. the voice itself."""
        for text in ("Hallo Reisender! Ich habe frische Smaragde für dich. Möchtest du handeln?",
                     "Hello traveler! Would you like to trade?"):
            sp = VillagerTTS(mode="mumble").synthesize(text)
            x = sp.samples.astype(float)
            plateau = band_energy_db(x, sp.sr, 500, 2500) - 10 * np.log10(2000)
            floor = band_energy_db(x, sp.sr, 5000, 9000) - 10 * np.log10(4000)
            gap = band_energy_db(x, sp.sr, 150, 400) - 10 * np.log10(250)
            self.assertGreater(plateau - floor, 15.0, text)
            self.assertLess(plateau - floor, 35.0, text)
            self.assertGreater(plateau - gap, 3.0, text)

    def test_baby_is_the_villager_sped_up_by_1_5(self):
        """The game plays baby sounds 1.5x faster, which shifts pitch, formants and tempo."""
        a = VillagerTTS(mode="mumble", voice="villager").synthesize("Hallo Reisender, hast du Brot?")
        b = VillagerTTS(mode="mumble", voice="baby").synthesize("Hallo Reisender, hast du Brot?")
        self.assertAlmostEqual(a.duration / b.duration, 1.5, delta=0.15)
        fa, fb = np.median(f0_of(a)), np.median(f0_of(b))
        self.assertAlmostEqual(float(fb / fa), 1.5, delta=0.15)


class LongInputTests(unittest.TestCase):
    def test_long_text_is_chunked_without_artifacts(self):
        text = "Hallo Reisender! Ich habe frische Smaragde für dich. " * 12
        sp = VillagerTTS(mode="mumble").synthesize(text)
        x = sp.samples.astype(float)
        self.assertGreater(sp.duration, 30)
        self.assertTrue(np.isfinite(x).all())
        self.assertLess(max_click_ratio(sp.samples, sp.sr), 9.0)
        # timeline stays monotone across chunk borders
        ends = [e for _, _, e in sp.timeline]
        self.assertEqual(ends, sorted(ends))
        self.assertLessEqual(ends[-1], sp.duration)


if __name__ == "__main__":
    unittest.main()
