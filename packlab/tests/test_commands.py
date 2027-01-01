import shutil, sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "py"))
from packlab import bds, commands, packs  # noqa: E402


class Parse(unittest.TestCase):
    def test_world_types(self):
        self.assertEqual(commands.world_type("flat:bedrock,2*dirt"), [("bedrock", 1), ("dirt", 2)])
        with self.assertRaises(packs.PackError):
            commands.world_type("amplified")


@unittest.skipUnless(bds.installed_dir(), "needs the server")
class Server(unittest.TestCase):
    def test_answers_and_worlds(self):
        todo = ["tickingarea add circle 0 0 0 2", "testforblock 0 -61 0 grass_block", "summon zombie 0 -60 0", "testfor @e[type=zombie]", "gamemode 9"]
        out = [" ".join(r["output"]) for r in commands.run([], todo, pause=1, say=lambda *a: None)]
        self.assertIn("Successfully found", out[1])
        self.assertEqual(out[3], "Found Zombie")
        self.assertIn("invalid", out[4])
        out = commands.run([], [todo[0], "testforblock 0 -61 0 air"], world="void", pause=1)
        self.assertIn("Successfully found", " ".join(out[1]["output"]))


if __name__ == "__main__":
    unittest.main()
