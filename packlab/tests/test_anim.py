"""Minecraft animations: page, own texts, transparency, films, sound. Run: python3 -m unittest discover -s packlab/tests"""
import json, random, shutil, subprocess, sys, tempfile, unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import anim, packs, sound  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="packlab-anim-test-"))
quiet = lambda *_: None  # noqa: E731


def tearDownModule():
    shutil.rmtree(TMP, ignore_errors=True)


def stills(page, scene, times, w=192, h=108, samples=2):
    name = f"{page.stem}-{scene}"
    r = anim.shoot(page, [{"scene": scene, "out": str(TMP / f"{name}-%d.png"), "w": w, "h": h, "samples": samples, "stills": times}], quiet)
    assert r and all("error" not in x and "log" not in x for x in r) and r[-1]["ok"], r
    return [np.asarray(Image.open(TMP / f"{name}-{i:03d}.png").convert("RGBA")).astype(int) for i in range(len(times))]


class Pages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stack = packs.Stack([])
        cls.page = TMP / "seite.html"
        cls.info = anim.build(["levelup", "creepercut"], cls.page, cls.stack, sounds=False, say=quiet)

    def test_list(self):
        got = anim.scenes()
        self.assertEqual({g for g, _ in got.values()}, {"Player-Kill mit Mace", "Neu", "Nachgemacht"})
        self.assertGreaterEqual(len(got), 25)

    def test_page_works_offline(self):
        html = self.page.read_text()
        self.assertNotRegex(html, r"""(?:src|href)=["']?https?:|@import|fetch\(["']https?:""")
        self.assertLess(self.page.stat().st_size, 6e6)

    def test_overlay_is_transparent_and_repeatable(self):
        a, b, c = stills(self.page, "levelup", [2.4, .01, 2.4])
        self.assertEqual(a[0, 0, 3], 0)
        self.assertGreater((a[..., 3] > 200).mean(), .03)
        self.assertLess((b[..., 3] > 20).mean(), .02)
        self.assertTrue((a == c).all())

    def test_creeper_cut_covers_the_whole_picture_at_the_cut(self):
        cut, end = stills(self.page, "creepercut", [1.5, 2.68])
        self.assertEqual(cut[..., 3].min(), 255)
        self.assertLess((end[..., 3] > 20).mean(), .1)

    def test_own_words(self):
        p = TMP / "worte.html"
        anim.build(["levelup"], p, self.stack, sounds=False, texts={"say": "II"}, say=quiet)
        a, b = stills(self.page, "levelup", [2.4])[0], stills(p, "levelup", [2.4])[0]
        self.assertLess((b[20:55, :, 3] > 200).sum(), (a[20:55, :, 3] > 200).sum() * .5)
        with self.assertRaisesRegex(packs.PackError, "say"):
            anim.build(["levelup"], p, self.stack, sounds=False, texts={"quatsch": "x"}, say=quiet)
        with self.assertRaisesRegex(packs.PackError, "Szene fehlt"):
            anim.build(["gibtsnicht"], p, self.stack, sounds=False, say=quiet)

    def test_textures_of_a_pack(self):
        r = TMP / "rot"
        (r / "textures/items").mkdir(parents=True)
        (r / "manifest.json").write_text(json.dumps({"format_version": 2, "header": {"name": "Rot", "uuid": "0" * 8 + "-0000-4000-8000-" + "0" * 12, "version": [0, 0, 1]}, "modules": [{"type": "resources", "uuid": "1" * 8 + "-0000-4000-8000-" + "0" * 12, "version": [0, 0, 1]}]}))
        Image.new("RGBA", (16, 16), (255, 0, 0, 255)).save(r / "textures/items/mace.png")
        got = []
        for i, st in enumerate((self.stack, packs.Stack(packs.find_packs(r)))):
            p = TMP / f"pack{i}.html"
            anim.build(["chestloot"], p, st, sounds=False, say=quiet)
            x = stills(p, "chestloot", [3.4])[0][8:55, 60:132]
            got.append((x[..., 0] - x[..., 1:3].max(-1) > 60).mean())
        self.assertGreater(got[1], got[0] + .15)


class Films(unittest.TestCase):
    def test_film_with_alpha_and_sound(self):
        st, page, out = packs.Stack([]), TMP / "film.html", TMP / "film.mov"
        info = anim.build(["levelup"], page, st, sounds=False, say=quiet)
        anim.film("levelup", page, info, out, st, (160, 90), 1, clear=True, say=quiet)
        s = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_entries", "stream=codec_name,pix_fmt,nb_read_frames", "-of", "json", str(out)], capture_output=True, text=True).stdout)["streams"]
        self.assertEqual((s[0]["codec_name"], s[0]["nb_read_frames"], s[1]["codec_name"]), ("prores", "105", "aac"))
        self.assertIn("yuva", s[0]["pix_fmt"])
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", "2.4", "-i", str(out), "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"], capture_output=True).stdout
        a = np.frombuffer(raw, np.uint8).reshape(90, 160, 4)[..., 3]
        self.assertLess(a[:5].max(), 8)
        self.assertGreater(a.max(), 250)

    def test_night_is_quiet_but_never_silent(self):
        x = anim.mix([{"t": 0, "syn": "night", "dur": 8}], 8, packs.Stack([]), quiet)
        loud = [np.sqrt((x[i:i + anim.RATE // 2] ** 2).mean()) for i in range(anim.RATE * 2, anim.RATE * 6, anim.RATE // 2)]
        self.assertGreater(min(loud), .002)
        self.assertLess(np.abs(x).max(), .06)
        self.assertGreater(np.abs(x[:, 0] - x[:, 1]).max(), .003)

    def test_sound_starts_on_time(self):
        x = anim.mix([{"t": 1, "syn": "hit"}, {"t": 1.5, "id": "random.pop", "pan": -1}], 2, packs.Stack([]), quiet)
        r = anim.RATE
        self.assertEqual(np.abs(x[:r]).max(), 0)
        self.assertGreater(np.abs(x[r:r + 4800]).max(), .3)
        self.assertGreater(np.abs(x[int(1.5 * r):, 0]).max(), np.abs(x[int(1.5 * r):, 1]).max() * 4)
        self.assertLessEqual(np.abs(x).max(), 1)

    def test_every_scene_is_complete(self):
        st, page = packs.Stack([]), TMP / "alle.html"
        info = anim.build(list(anim.scenes()), page, st, sounds=False, say=quiet)  # pictures and models are there, or this fails
        S = sound.Sounds(st)
        lost = {(k, e["id"]) for k, s in info.items() for e in s.get("sound") or [] if e.get("id") and not ((p := S.pick(e["id"], random.Random(1))) and S.pcm(p[0]) is not None)}
        self.assertEqual(lost, set())
        jobs = [{"scene": k, "out": str(TMP / f"voll-{k}-%d.png"), "w": 128, "h": 72, "samples": 1, "stills": [s["dur"] * .5]} for k, s in info.items()]
        with ThreadPoolExecutor(3) as pool:
            r = [x for got in pool.map(lambda i: anim.shoot(page, jobs[i::3], quiet), range(3)) for x in got]
        self.assertEqual([x for x in r if not x.get("ok")], [])
        for k in info:
            self.assertGreater(np.asarray(Image.open(TMP / f"voll-{k}-000.png").convert("RGB")).std(), 4, k)


if __name__ == "__main__":
    unittest.main()
