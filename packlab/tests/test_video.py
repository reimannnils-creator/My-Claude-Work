import sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "py"))
from packlab import video  # noqa: E402


class Plan(unittest.TestCase):
    def test_command_runs_when_typing_ends(self):
        todo = ["time set midnight", "title @s title Hallo"]
        way, keys, seconds = video.plan(todo, [["ok"], []])
        t, ran = 0, []
        for step in way:
            t += step.get("wait", 0)
            if "command" in step:
                ran.append(round(t, 2))
        shown = [k["t"] for k in keys if "type" not in k]
        self.assertTrue(all(abs(a - b) < .05 for a, b in zip(ran, shown)), (ran, shown))
        self.assertGreater(seconds, shown[-1])
        self.assertEqual(video.sky(todo, keys)[-1], {"t": shown[0], "time": 18000})
        self.assertEqual(keys[-1]["title"], "Hallo")


if __name__ == "__main__":
    unittest.main()
