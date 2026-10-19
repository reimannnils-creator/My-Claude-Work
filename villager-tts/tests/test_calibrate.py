import os
import tempfile
import unittest

import numpy as np

from villagertts import Voice, VillagerTTS, get_voice
from villagertts.audio_io import write_wav
from villagertts.calibrate import CENTERS, fit_voice, ltas_bands, probe_signal, reference_profile
from villagertts.voice import VILLAGER


class VoiceFileTests(unittest.TestCase):
    def test_json_roundtrip(self):
        v = VILLAGER.with_(name="x", base_f0=123.0, shape=(500.0, 1400.0, 2500.0, 3400.0))
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "v.json")
            v.save(p)
            self.assertEqual(Voice.load(p), v)
            self.assertEqual(get_voice(p), v)

    def test_unknown_field_rejected(self):
        with self.assertRaises(ValueError):
            Voice.from_dict({"nope": 1})

    def test_voice_file_is_usable_by_the_engine(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "v.json")
            VILLAGER.with_(name="mine", base_f0=140.0).save(p)
            sp = VillagerTTS(mode="mumble", voice=p).synthesize("Hallo")
            self.assertGreater(sp.duration, 0.3)


class LtasTests(unittest.TestCase):
    def test_band_layout(self):
        self.assertAlmostEqual(CENTERS[0], 70.0)
        self.assertLess(CENTERS[-1], 9100)

    def test_sine_peaks_in_its_band(self):
        sr = 22050
        x = np.sin(2 * np.pi * 1000 * np.arange(sr) / sr)
        L = ltas_bands(x, sr)
        self.assertLess(abs(CENTERS[int(np.argmax(L))] - 1000), 150)

    def test_silence_does_not_crash(self):
        ltas_bands(np.zeros(8000), 22050)


class FitTests(unittest.TestCase):
    def test_fit_recovers_a_known_voice(self):
        """Render with a deliberately different voice, fit from the villager, expect a close match."""
        truth = VILLAGER.with_(hum=1.0, floor=0.12, brightness=2.0, h1=0.5, breathiness=2.0)
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "t.wav")
            y = probe_signal(truth)
            write_wav(p, 0.5 * y / np.abs(y).max(), 22050)      # keep clear of 16-bit quantisation noise
            target, f0 = reference_profile([p])
            before = np.sqrt(np.mean((ltas_bands(probe_signal(VILLAGER), 22050)[5:] - target[5:]) ** 2))
            res = fit_voice([p], start=VILLAGER, free=["floor", "brightness", "h1", "breathiness"],
                            rounds=2, maxiter=200)
            self.assertGreater(before, 2.0)
            self.assertLess(res.rms_db, 1.5)
            self.assertLess(res.rms_db, before * 0.6)
            self.assertAlmostEqual(res.voice.base_f0, truth.base_f0, delta=25)


if __name__ == "__main__":
    unittest.main()
