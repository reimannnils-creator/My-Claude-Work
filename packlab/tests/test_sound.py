import glob, json, math, os, shutil, struct, subprocess, sys, tempfile, unittest, wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "py"))
from packlab import packs, sound, take

SOUNDS = packs.VANILLA / "resource_pack" / "sounds"


def tone(path, freq, seconds=0.4):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"sine=frequency={freq}:duration={seconds}:sample_rate=22050", str(path)], check=True)


def put(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data), "utf-8")


def camera(t):
    return [0.0, 1.5, 0.0], [1.0, 0.0, 0.0]


@unittest.skipUnless(SOUNDS.exists(), "Vanilla-Cache fehlt")
class Fsb(unittest.TestCase):
    def test_history_matches_across_frames(self):
        """A frame header stores the encoder's original last two samples: the decoded ones lie within one quantisation step."""
        files = sorted(glob.glob(str(SOUNDS / "**/*.fsb"), recursive=True))[::40]
        good = total = stereo = 0
        for f in files:
            raw = Path(f).read_bytes()
            version, _, headers, names, size, mode = struct.unpack_from("<6I", raw, 4)
            rate, x = sound.decode(f)
            self.assertTrue(len(x) and rate >= 8000 and np.abs(x).max() <= 1, f)
            if mode != 16:
                continue
            ch = x.shape[1]
            stereo += ch == 2
            start = (0x3C if version == 1 else 0x40) + headers + names
            n = min(size // 0x8C // ch, (len(x) + 255) // 256)
            data = raw[start:start + n * ch * 0x8C]
            pcm = sound._fadpcm(data, ch).reshape(n, 256, ch)
            frames = np.frombuffer(data, np.uint8).reshape(n, ch, 0x8C)
            hist = frames[:, :, 8:12].copy().view("<i2").astype(int)
            step = 1 << (frames[:-1, :, 7] >> 4).astype(int)
            ok = (np.abs(hist[1:, :, 0] - pcm[:-1, 255]) <= step) & (np.abs(hist[1:, :, 1] - pcm[:-1, 254]) <= step)
            good, total = good + int(ok.sum()), total + ok.size
        self.assertGreater(total, 10000)
        self.assertGreater(good / total, 0.98)


@unittest.skipUnless(SOUNDS.exists() and shutil.which("ffmpeg"), "Vanilla-Cache oder ffmpeg fehlt")
class AddOn(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        root = Path(cls.tmp.name) / "rp"
        put(root / "manifest.json", {"header": {"name": "t", "uuid": "u", "version": [1, 0, 0]}, "modules": [{"type": "resources"}]})
        (root / "sounds/t").mkdir(parents=True)
        tone(root / "sounds/t/moo.ogg", 500)
        tone(root / "sounds/t/beep.wav", 900)
        put(root / "sounds/sound_definitions.json", {"format_version": "1.20.20", "sound_definitions": {
            "mob.cow.say": {"category": "neutral", "sounds": ["sounds/t/moo"]},
            "t.beep": {"category": "neutral", "max_distance": 8, "sounds": [{"name": "sounds/t/beep", "volume": 0.5, "pitch": [1.0, 1.0]}]},
            "t.gone": {"sounds": ["sounds/t/nothing"]}}})
        put(root / "sounds.json", {"entity_sounds": {"entities": {"t:gnome": {"volume": 0.7, "pitch": 1.0, "events": {"ambient": "t.beep", "hurt": "", "step": {"sound": "t.beep", "volume": 0.2}},
            "variants": {"key": "query.property('t:kind')", "map": {"old": {"events": {"ambient": "mob.cow.say"}}}}}}}})
        put(root / "entity/gnome.entity.json", {"minecraft:client_entity": {"description": {"identifier": "t:gnome", "sound_effects": {"hi": "t.beep"}}}})
        cls.S = sound.Sounds(packs.Stack([packs.Pack(root)]))
        cls.root = root

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_own_pack_wins(self):
        rng = __import__("random").Random(1)
        path = self.S.pick("mob.cow.say", rng)[0]
        self.assertEqual(path, self.root / "sounds/t/moo.ogg")
        rate, x = sound.decode(path)
        self.assertEqual((rate, x.shape[1]), (22050, 1))
        self.assertIn(str(SOUNDS), str(self.S.pick("mob.sheep.say", rng)[0]))

    def test_entity_and_block(self):
        e = self.S.entity
        self.assertEqual(e("t:gnome", "ambient"), ("t.beep", 0.7, 1.0))
        self.assertEqual(e("t:gnome", "ambient", {"t:kind": "old"})[0], "mob.cow.say")
        self.assertIsNone(e("t:gnome", "hurt"))  # empty string: silent, not the default hurt sound
        self.assertEqual(e("t:gnome", "death")[0], "game.player.die")
        self.assertEqual(e("minecraft:pig", "ambient", {"is_baby": 1})[0], "mob.baby_pig.ambient")
        self.assertEqual(self.S.step("minecraft:grass_block")[0], "step.grass")
        self.assertEqual(self.S.step("t:custom")[0], "step.stone")
        self.assertIsNone(self.S.step("minecraft:air"))

    def test_events_of_a_take(self):
        walk = [[0.5 + i * 0.2, 1.0, 0.5, 0, 0, 0, 1] for i in range(100)]
        vol = np.full((32, 8, 4), 0, np.uint16)
        vol[:, :, 0] = 1
        import base64, gzip
        t = {"ticks": 100, "tps": 20, "origin": [0, 0, -4], "size": [32, 4, 8], "weather": "rain", "palette": [{"id": "minecraft:air"}, {"id": "minecraft:grass_block"}],
             "blocks": base64.b64encode(gzip.compress(vol.tobytes())).decode(),
             "cast": [{"n": 0, "type": "minecraft:sheep", "from": 0, "track": walk, "traits": []},
                      {"n": 1, "type": "minecraft:creeper", "from": 0, "track": walk[:40], "traits": []},
                      {"n": 2, "type": "minecraft:arrow", "from": 5, "track": walk[:3], "traits": []}],
             "events": [{"t": 10, "type": "trigger", "n": 1, "name": "minecraft:start_exploding"}, {"t": 39, "type": "explosion", "n": 1}, {"t": 39, "type": "hurt", "n": 0, "cause": "entityExplosion"}]}
        ev = sound.events(t, self.S, extra=[{"t": 1.0, "sound": "t.beep", "at": [1, 1, 1]}], effects=[{"t": 2.0, "n": 0, "effect": "t.beep"}])
        got = [e["sound"] for e in ev]
        for want in ("mob.creeper.fuse", "random.explode", "mob.sheep.hurt", "mob.sheep.step", "random.bow", "ambient.weather.rain", "t.beep"):
            self.assertIn(want, got)
        self.assertEqual(sum(e["why"] == "step" and e["who"] == 0 for e in ev), 11)  # 19.8 blocks * 0.6
        self.assertEqual(ev, [{**a, **({"track": b["track"]} if "track" in a else {})} for a, b in zip(sound.events(t, self.S, extra=[{"t": 1.0, "sound": "t.beep", "at": [1, 1, 1]}], effects=[{"t": 2.0, "n": 0, "effect": "t.beep"}]), ev)])
        self.assertEqual(sound.effect(self.S, "t:gnome", "hi"), "t.beep")
        self.assertEqual(take.blocks(t).shape, (32, 8, 4))

    def test_mix(self):
        def one(x, **more):
            return sound.mix([{"t": 0.0, "sound": "t.beep", "volume": 1.0, "pitch": 1.0, "pos": [x, 1.5, 0.0], **more}], camera, 0.5, self.S)
        energy = lambda a: np.sqrt((a ** 2).mean(0))
        l, r = energy(one(3.0))
        self.assertGreater(r, 3 * l)
        l, r = energy(one(-3.0))
        self.assertGreater(l, 3 * r)
        self.assertGreater(energy(one(2.0))[1], energy(one(6.0))[1])
        self.assertEqual(np.abs(one(9.0)).max(), 0)  # max_distance 8
        a = one(0.0, track=lambda t: [-4.0 + 20 * t, 1.5, 0.5])
        self.assertGreater(energy(a[:4000])[0], energy(a[:4000])[1])
        self.assertGreater(energy(a[14000:19000])[1], energy(a[14000:19000])[0])
        np.testing.assert_array_equal(one(3.0), one(3.0))
        high = one(3.0, pitch=2.0)
        self.assertLess(np.nonzero(high[:, 1])[0].max(), 0.21 * 48000)
        loud = sound.mix([{"t": 0.0, "sound": "t.beep", "volume": 4.0, "pitch": 1.0, "pos": None}] * 30, camera, 0.5, self.S)
        self.assertLessEqual(np.abs(loud).max(), 0.98)
        self.assertLess((np.abs(loud) > 0.96).mean(), 0.001)

    def test_loop_notes_and_wav(self):
        a = sound.mix([{"t": 0.0, "sound": "t.beep", "volume": 1.0, "pitch": 1.0, "pos": None, "loop": 2.0}, {"t": 0.1, "sound": "t.unknown", "volume": 1, "pitch": 1, "pos": None},
                       {"t": 0.1, "sound": "t.gone", "volume": 1, "pitch": 1, "pos": None}], camera, 2.0, self.S)
        self.assertTrue(all(np.abs(a[i:i + 4800]).max() > 0.01 for i in range(9600, 81600, 4800)))
        self.assertIn("Unbekannter Ton: t.unknown", self.S.notes)
        self.assertTrue(any("t/nothing" in n for n in self.S.notes))
        out = Path(self.tmp.name) / "a.wav"
        sound.write_wav(out, a)
        with wave.open(str(out)) as w:
            self.assertEqual((w.getnframes(), w.getnchannels(), w.getframerate()), (96000, 2, 48000))


if __name__ == "__main__":
    unittest.main()
