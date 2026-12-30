import sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "py"))
from packlab import uiplay  # noqa: E402

B = [{"rect": [x, 100, 80, 80]} for x in (0, 100, 200)]


class Input(unittest.TestCase):
    def test_controller_walks_to_the_button(self):
        self.assertEqual(uiplay.plan("konsole", B, 2, 3, 0)[0], 0)
        self.assertEqual(uiplay.plan("konsole", B, 2, 3, 2.2)[0], 1)
        self.assertEqual(uiplay.plan("konsole", B, 2, 3, 3.1)[:2], (2, 2))

    def test_mouse_hovers_and_touch_does_not(self):
        self.assertEqual(uiplay.plan("pc", B, 1, 2, 1.95)[0], 1)
        self.assertIsNone(uiplay.plan("touch", B, 1, 2, 1.0)[2])
        self.assertEqual(uiplay.plan("touch", B, 1, 2, 2.1)[:2], (None, 1))


if __name__ == "__main__":
    unittest.main()
