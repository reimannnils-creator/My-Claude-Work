import unittest

import numpy as np

from villagertts import EVENT_LIST, VillagerTTS
from villagertts.events import VARIANTS, apply_overrides, event_units
from villagertts.melmetric import mel_distance
from villagertts.units import Unit


class EventTests(unittest.TestCase):
    def test_every_event_and_variant_renders(self):
        tts = VillagerTTS(mode="mumble")
        for name in EVENT_LIST:
            for v in range(VARIANTS[name]):
                sp = tts.event(name, v)
                self.assertTrue(np.isfinite(sp.samples).all(), (name, v))
                self.assertGreater(sp.duration, 0.15, (name, v))
                self.assertLess(sp.duration, 3.0, (name, v))

    def test_unknown_event(self):
        with self.assertRaises(ValueError):
            event_units("moo")

    def test_variants_wrap_around(self):
        a = event_units("yes", 1, 0, overrides=[])
        b = event_units("yes", 1 + VARIANTS["yes"], 0, overrides=[])
        self.assertEqual([u.tag for u in a], [u.tag for u in b])
        self.assertEqual(len(a), len(b))

    def test_original_durations(self):
        """Measured on the game's files (active part): death is the longest, hit the shortest."""
        tts = VillagerTTS(mode="mumble")
        dur = {n: np.mean([tts.event(n, v).duration for v in range(VARIANTS[n])]) for n in EVENT_LIST}
        self.assertLess(dur["hurt"], dur["no"])
        self.assertLess(dur["hurt"], dur["ambient"])

    def test_idle_pitch_glides_down_to_rest(self):
        """Original idle sounds start near 190 Hz and sink to ~100 Hz."""
        u = event_units("ambient", 0, 0, overrides=[])[0]
        self.assertGreater(u.contour[0][1] - u.contour[-1][1], 8.0)

    def test_trade_rises(self):
        u = event_units("trade", 0, 0, overrides=[])[0]
        self.assertGreater(u.contour[-1][1], u.contour[0][1] + 4)

    def test_overrides_apply(self):
        u = Unit(dur=0.2, contour=[(0.0, 10.0), (1.0, 0.0)], energy=1.0, grit=1.0)
        apply_overrides([u], [{"dur": 2.0, "gap": 0.07, "onset_dur": 0.03, "glide": 0.5, "pitch": 1.0,
                               "energy": 0.5, "voicing": 0.4, "breath": 0.3, "growl": 0.2, "creak": 0.1,
                               "grit": 3.0}])
        self.assertAlmostEqual(u.dur, 0.4)
        self.assertAlmostEqual(u.gap_after, 0.07)
        self.assertAlmostEqual(u.onset_dur, 0.03)
        self.assertAlmostEqual(u.contour[0][1], 0.0 + 0.5 * 10.0 + 1.0)
        self.assertAlmostEqual(u.contour[-1][1], 1.0)
        self.assertAlmostEqual(u.energy, 0.5)
        self.assertAlmostEqual(u.voicing, 0.4)
        self.assertAlmostEqual(u.grit, 3.0)


class MelMetricTests(unittest.TestCase):
    def test_identical_is_zero(self):
        t = VillagerTTS(mode="mumble").event("yes", 0)
        x = t.samples.astype(float)
        self.assertAlmostEqual(mel_distance(x, x, t.sr), 0.0, places=6)

    def test_distinguishes_sounds_and_ignores_leading_silence(self):
        tts = VillagerTTS(mode="mumble")
        a = tts.event("ambient", 0)
        b = tts.event("hurt", 0)
        x, y = a.samples.astype(float), b.samples.astype(float)
        shifted = np.concatenate([np.zeros(4000), x])
        self.assertLess(mel_distance(x, shifted, a.sr), 1.0)
        self.assertGreater(mel_distance(x, y, a.sr), 5.0)


if __name__ == "__main__":
    unittest.main()
