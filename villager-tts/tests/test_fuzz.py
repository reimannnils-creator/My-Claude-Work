"""Random inputs must never crash or produce NaN/Inf/clipped garbage."""

import random
import unittest

import numpy as np

from villagertts import VOICES, VillagerTTS

ALPHABETS = [
    "abcdefghijklmnopqrstuvwxyz", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "äöüßÄÖÜéèêñçøåœ", "0123456789",
    " " * 6 + ",.;:!?…-—", "[]()*_#/\\\"'«»", "日本語中文한국어", "Привет мир αβγδ", "😀🎉‍️",
    "\n\t\r",
]
TAGS = ["[yes]", "[no 2]", "[hurt]", "[death]", "[pause 120ms]", "[pitch -5]", "[speed 2]", "[volume 0.3]",
        "[reset]", "[ambient 1]", "[trade]", "[celebrate]", "[bogus]", "[pause", "[speed 0]", "[pitch]"]


def random_text(rng: random.Random) -> str:
    parts = []
    for _ in range(rng.randint(0, 12)):
        if rng.random() < 0.15:
            parts.append(rng.choice(TAGS))
        else:
            alpha = rng.choice(ALPHABETS)
            parts.append("".join(rng.choice(alpha) for _ in range(rng.randint(1, 10))))
    return rng.choice([" ", "", "\n"]).join(parts)


class FuzzTests(unittest.TestCase):
    def test_random_inputs(self):
        rng = random.Random(12345)
        voices = sorted(VOICES)
        for i in range(60):
            text = random_text(rng)
            tts = VillagerTTS(mode="mumble", voice=rng.choice(voices), seed=rng.randint(0, 9), sr=rng.choice([16000, 22050, 44100]),
                              speed=rng.choice([0.5, 1.0, 2.0]), pitch=rng.choice([-6.0, 0.0, 5.0]))
            sp = tts.synthesize(text)
            x = sp.samples
            self.assertTrue(np.isfinite(x).all(), repr(text))
            self.assertLessEqual(float(np.abs(x).max()), 1.0, repr(text))
            self.assertLess(sp.duration, 120.0, repr(text))
            for _label, s, e in sp.timeline:
                self.assertLessEqual(s, e + 1e-9, repr(text))


if __name__ == "__main__":
    unittest.main()
