"""Java Edition: parts that need no download, plus one run on Mojang's server when it is set up."""
import unittest

from packlab import java, javavideo, packs


class Java(unittest.TestCase):
    def test_worlds(self):
        self.assertEqual(java.world_settings("amplified"), {"level-type": "minecraft:amplified"})
        s = java.world_settings("flat:bedrock,3*stone")
        self.assertIn('"block":"minecraft:stone","height":3', s["generator-settings"])
        with self.assertRaises(packs.PackError):
            java.world_settings("round")

    def test_downloaded_paths_stay_inside(self):
        with self.assertRaises(packs.PackError):
            java._inside(java.HOME, "../outside")

    def test_libraries_for_linux_only(self):
        self.assertTrue(java._for_linux({}))
        self.assertFalse(java._for_linux({"rules": [{"action": "allow", "os": {"name": "osx"}}]}))

    def test_steps(self):
        got = javavideo.steps(["/say hi", "time set noon", "chat:Hallo: du", "wait:2", "key:e", "# Kommentar", ""])
        self.assertEqual(got, [("command", "say hi"), ("command", "time set noon"), ("chat", "Hallo: du"), ("wait", 2.0), ("key", "e")])
        with self.assertRaises(packs.PackError):
            javavideo.steps(["wait:lang"])

    def test_flight(self):
        p = javavideo.flight("0,0,0,350,0; 10,0,0,10,0")
        self.assertEqual(p[1][3], 370)  # the short way round
        self.assertEqual(javavideo.along(p, 0), p[0])
        self.assertEqual(javavideo.along(p, 1), p[1])
        with self.assertRaises(packs.PackError):
            javavideo.flight("1,2,3")

    @unittest.skipUnless(java.installed(), "packlab java setup nicht gelaufen")
    def test_command_on_the_server(self):
        out = java.run(["summon pig 2 -60 2", "data get entity @e[type=pig,limit=1] Pos"])
        self.assertEqual(out[0]["output"], ["Summoned new Pig"])
        self.assertIn("[2.5d, -60.0d, 2.5d]", out[1]["output"][0])
        self.assertIn("/setblock <pos> <block>", java.syntax("setblock"))


if __name__ == "__main__":
    unittest.main()
