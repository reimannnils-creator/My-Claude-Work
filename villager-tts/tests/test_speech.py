import unittest
import warnings

import numpy as np

from villagertts import VillagerTTS, speech
from villagertts.analysis import band_energy_db, pitch_track


@unittest.skipUnless(speech.available(), "piper-tts nicht installiert")
class SpeechModeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            speech.ensure_model("de")
            speech.ensure_model("en")
        except RuntimeError as e:
            raise unittest.SkipTest(str(e))
        cls.tts = VillagerTTS(mode="speech")

    def test_speaks_text_with_villager_register(self):
        sp = self.tts.synthesize("Hallo Reisender! Ich habe frische Smaragde für dich.")
        x = sp.samples.astype(float)
        self.assertTrue(np.isfinite(x).all())
        self.assertGreater(sp.duration, 2.0)
        t, f0 = pitch_track(x, sp.sr, fmin=60, fmax=400)
        v = f0[f0 > 0]
        self.assertGreater(len(v), 50)
        self.assertLess(abs(np.log2(np.median(v) / self.tts.voice.base_f0)), 1.3)   # speech sits well above the resting pitch

    def test_spectrum_is_villagers(self):
        sp = self.tts.synthesize("Hello traveler, would you like to trade with me?")
        x = sp.samples.astype(float)
        plateau = band_energy_db(x, sp.sr, 500, 2500) - 10 * np.log10(2000)
        floor = band_energy_db(x, sp.sr, 5000, 9000) - 10 * np.log10(4000)
        self.assertGreater(plateau - floor, 12.0)
        self.assertLess(plateau - floor, 40.0)

    def test_markup_events_and_pauses(self):
        a = self.tts.synthesize("Hallo Reisender").duration
        b = self.tts.synthesize("Hallo [pause 1000ms] Reisender [yes]").duration
        self.assertGreater(b - a, 1.4)

    def test_pitch_and_speed_options(self):
        base = self.tts.synthesize("Hast du Brot für mich?")
        fast = self.tts.synthesize("Hast du Brot für mich?", speed=2.0)
        self.assertLess(fast.duration, 0.9 * base.duration)

    def test_deterministic(self):
        a = self.tts.synthesize("Guten Tag").samples
        b = VillagerTTS(mode="speech").synthesize("Guten Tag").samples
        np.testing.assert_array_equal(a, b)

    def test_only_events_falls_back_to_mumble_engine(self):
        sp = self.tts.synthesize("[no]")
        self.assertGreater(sp.duration, 0.2)

    def test_timeline(self):
        sp = self.tts.synthesize("Hallo Reisender")
        self.assertEqual([w for w, _, _ in sp.timeline], ["Hallo", "Reisender"])


class FallbackTests(unittest.TestCase):
    def test_auto_falls_back_when_piper_missing(self):
        orig = speech.available
        speech.available = lambda: False
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                sp = VillagerTTS(mode="auto").synthesize("Hallo Reisender")
            self.assertGreater(sp.duration, 0.5)
            with self.assertRaises(RuntimeError):
                VillagerTTS(mode="speech").synthesize("Hallo")
        finally:
            speech.available = orig

    def test_mumble_mode_never_needs_piper(self):
        self.assertGreater(VillagerTTS(mode="mumble").synthesize("Hallo").duration, 0.3)


if __name__ == "__main__":
    unittest.main()
