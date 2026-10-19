import os
import shutil
import tempfile
import unittest

import numpy as np

from villagertts import VillagerTTS, audio_io


class WavTests(unittest.TestCase):
    def test_roundtrip(self):
        x = (0.5 * np.sin(2 * np.pi * 220 * np.arange(4410) / 44100)).astype(np.float32)
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "a.wav")
            audio_io.write_wav(p, x, 44100)
            y, sr = audio_io.read_wav(p)
        self.assertEqual(sr, 44100)
        self.assertEqual(len(y), len(x))
        self.assertLess(float(np.abs(y - x).max()), 1e-4)

    def test_clipping_is_safe(self):
        x = np.array([2.0, -2.0, 0.0])
        pcm = audio_io.to_int16(x)
        self.assertEqual(list(pcm), [32767, -32768, 0])

    def test_speech_save_adds_extension(self):
        sp = VillagerTTS(mode="mumble").synthesize("Hallo")
        with tempfile.TemporaryDirectory() as d:
            path = sp.save(os.path.join(d, "hallo"))
            self.assertTrue(path.endswith(".wav"))
            self.assertTrue(os.path.getsize(path) > 1000)

    def test_unknown_format(self):
        sp = VillagerTTS(mode="mumble").synthesize("Hallo")
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises((ValueError, RuntimeError)):
                sp.save(os.path.join(d, "x.xyz"))

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg nicht installiert")
    def test_ogg_export(self):
        sp = VillagerTTS(mode="mumble").synthesize("Hallo Reisender")
        with tempfile.TemporaryDirectory() as d:
            p = sp.save(os.path.join(d, "a.ogg"))
            with open(p, "rb") as fh:
                self.assertEqual(fh.read(4), b"OggS")


if __name__ == "__main__":
    unittest.main()
