"""Vibrant Visuals: every kind of data file a pack may bring changes the picture the way the documentation says; weather, clouds, stars and water in both looks.
Run: python3 -m unittest discover -s packlab/tests"""
import json, shutil, sys, tempfile, unittest, uuid
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import film  # noqa: E402
from packlab.web import App  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="packlab-vv-"))
CUBE = [(200, 40, 40), (40, 200, 40), (40, 40, 200), (200, 200, 40), (200, 40, 200), (40, 200, 200)]  # north east south west up down


def pack(name, files, cube=False):
    root = TMP / name
    files = {"manifest.json": {"format_version": 2, "header": {"name": name, "description": "Probe", "uuid": str(uuid.uuid4()), "version": [0, 0, 1], "min_engine_version": [1, 21, 120]},
                               "modules": [{"type": "resources", "uuid": str(uuid.uuid4()), "version": [0, 0, 1]}], "capabilities": ["pbr"]}, **files}
    for f, d in files.items():
        (root / f).parent.mkdir(parents=True, exist_ok=True)
        (root / f).write_text(json.dumps(d))
    if cube:
        (d := root / "textures/environment/overworld_cubemap").mkdir(parents=True)
        for i, c in enumerate(CUBE):
            Image.new("RGBA", (16, 16), (*c, 255)).save(d / f"cubemap_{i}.png")
    return root


def biome(**c):
    return {"format_version": "1.21.120", "minecraft:client_biome": {"description": {"identifier": "minecraft:plains"}, "components": {f"minecraft:{k}": v for k, v in c.items()}}}


PACKS = {
    "leer": {},
    "block": {"shadows/global.json": {"format_version": "1.21.80", "minecraft:shadow_settings": {"shadow_style": "blocky_shadows", "texel_size": 4}}},
    "licht": {"local_lighting/local_lighting.json": {"format_version": "1.21.120", "minecraft:local_light_settings": {"minecraft:lantern": {"light_color": "#ff20ff", "light_type": "point_light"}, "minecraft:glowstone": {"light_color": "#20ff40", "light_type": "static_light"}}}},
    "glut": {"pbr/global.json": {"format_version": "1.21.40", "minecraft:pbr_fallback_settings": {"blocks": {"global_metalness_emissive_roughness_subsurface": [0, 255, 255, 0]}}},
             # a block without a texture set of its own
             "blocks.json": {"format_version": [1, 1, 0], "probe:stein": {"textures": "probe"}}, "textures/terrain_texture.json": {"resource_pack_name": "p", "texture_name": "atlas.terrain", "texture_data": {"probe": {"textures": "textures/blocks/probe"}}}},
    "nebel": {"fogs/strahlen.json": {"format_version": "1.21.90", "minecraft:fog_settings": {"description": {"identifier": "probe:strahlen"}, "volumetric": {"density": {"air": {"max_density": .5, "uniform": True}}, "media_coefficients": {"air": {"scattering": [.12, .12, .12], "absorption": [0, 0, 0]}}}}},
              "biomes/plains.client_biome.json": biome(fog_appearance={"fog_identifier": "probe:strahlen"})},
    "wasser": {"water/gruen.json": {"format_version": "1.21.80", "minecraft:water_settings": {"description": {"identifier": "probe:gruen"}, "particle_concentrations": {"cdom": 12, "chlorophyll": 8, "suspended_sediment": 20}, "waves": {"enabled": True, "depth": 1.5, "frequency": .7, "octaves": 12}}},
               "biomes/plains.client_biome.json": biome(water_identifier={"water_identifier": "probe:gruen"})},
    "wuerfel": {},
}


def setUpModule():
    global APP, S
    APP, S = App().start(), {}
    for n, f in PACKS.items():
        root = pack(n, f, n == "wuerfel")
        if n == "glut":
            (root / "textures/blocks").mkdir(parents=True)
            Image.new("RGBA", (16, 16), (120, 120, 120, 255)).save(root / "textures/blocks/probe.png")
        S[n] = APP.add(root)


def tearDownModule():
    APP.stop()
    shutil.rmtree(TMP, ignore_errors=True)


def grid(b, y, r=9):
    return {"block": f"minecraft:{b}", "pos": [-r, y, -r], "repeat": [2 * r + 1, 1, 2 * r + 1]}


TURNED = [grid("stone", 0), {"entity": "minecraft:iron_golem", "pos": [0, 1, 0], "yaw": 40}]
FLOOR = [grid("stone", 0), {"block": "minecraft:oak_log", "pos": [0, 1, 0], "repeat": [1, 5, 1]}]
LAMPS = [grid("stone", 0), {"block": "minecraft:lantern", "pos": [-5, 1, 0]}, {"block": "minecraft:glowstone", "pos": [5, 1, 0]}]
SEA = [grid("sand", -3), grid("water", -2), grid("water", -1), grid("water", 0)]
ABOVE = {"pos": [0, 12, .1], "at": [0, 0, 0], "fov": 70}
OUT = {"pos": [0, 3, 8], "at": [0, 4, 0], "fov": 90}  # looks north
BASE = {"mode": "vv", "sky": True, "ground": False, "biome": "plains", "time": .1}


def scene(objects, camera, **k):
    return {**BASE, "objects": objects, "camera": camera, **k}


class Look(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        want = {"schatten": ("leer", scene(TURNED, {"pos": [2, 6, .1], "at": [2, 0, 0], "fov": 60}, time=.15)), "schatten_block": ("block", scene(TURNED, {"pos": [2, 6, .1], "at": [2, 0, 0], "fov": 60}, time=.15)),
                "lampen": ("leer", scene(LAMPS, ABOVE, time=.5)), "lampen_bunt": ("licht", scene(LAMPS, ABOVE, time=.5)),
                "glut0": ("glut", scene([grid("stone", 0, 3), {"block": "probe:stein", "pos": [0, 1, 0]}], ABOVE, time=.5)),
                "klar": ("leer", scene(FLOOR, OUT)), "nebel": ("nebel", scene(FLOOR, OUT)), "wuerfel": ("wuerfel", scene(FLOOR, OUT)), "wuerfel_klassik": ("wuerfel", scene(FLOOR, OUT, mode="classic")),
                "warm": ("leer", scene(FLOOR, OUT, biome="desert")), "kalt": ("leer", scene(FLOOR, OUT, biome="ice_plains")),
                "wasser": ("leer", scene(SEA, ABOVE)), "wasser_gruen": ("wasser", scene(SEA, ABOVE)),
                "tief": ("leer", scene([grid("sand", -3), *SEA[1:]], {"pos": [0, -1.5, 5], "at": [0, -2.6, -3], "fov": 80})),
                "tief_klassik": ("leer", scene([grid("sand", -3), *SEA[1:]], {"pos": [0, -1.5, 5], "at": [0, -2.6, -3], "fov": 80}, mode="classic"))}
        up = {"pos": [0, 3, 0], "at": [30, 34, 10], "fov": 80}
        for m in ("classic", "vv"):
            want |= {f"{m}_mittag": ("leer", scene(FLOOR, up, mode=m, time=0)), f"{m}_nacht": ("leer", scene(FLOOR, up, mode=m, time=.5)), f"{m}_wolken": ("leer", scene(FLOOR, up, mode=m, time=0, clouds=True)),
                     f"{m}_regen": ("leer", scene(FLOOR, OUT, mode=m, weather="rain")), f"{m}_trocken": ("leer", scene(FLOOR, OUT, mode=m)), f"{m}_schnee": ("leer", scene(FLOOR, OUT, mode=m, weather="rain", biome="ice_plains"))}
        cls.p, cls.w = {}, {}
        for k in PACKS:
            for r in film.render(APP, S[k], [{"name": n, "spec": s, "w": 320, "h": 180, "out": str(TMP / f"{n}.png")} for n, (q, s) in want.items() if q == k], say=lambda *_: None):
                assert r["ok"], r
                cls.p[r["name"]] = np.asarray(Image.open(TMP / f"{r["name"]}.png").convert("RGB")).astype(float)
                cls.w[r["name"]] = r.get("warnings") or []

    def far(self, a, b):
        return np.abs(self.p[a] - self.p[b]).mean()

    def test_shadow_style(self):
        self.assertGreater(self.far("schatten", "schatten_block"), .8)
        for n in ("schatten", "schatten_block"):
            self.assertGreater(np.percentile(self.p[n].mean(2), 90), np.percentile(self.p[n].mean(2), 3) * 1.4, n)

    def test_colour_of_lamps(self):
        a, b = self.p["lampen"], self.p["lampen_bunt"]
        left, right = b[70:110, 60:100].mean((0, 1)), b[70:110, 220:260].mean((0, 1))
        self.assertGreater(min(left[0], left[2]), left[1] * 1.3)
        self.assertGreater(right[1], max(right[0], right[2]) * 1.3)
        plain = a[70:110, 220:260].mean((0, 1))
        self.assertGreater(plain[0], plain[2])  # warm without a pack

    def test_fallback_for_blocks_without_pbr(self):
        g = self.p["glut0"].mean(2)
        self.assertGreater(g[91:101, 162:170].mean(), 120)
        self.assertLess(g[60:70, 120:130].mean(), g[91:101, 162:170].mean() / 2)

    def test_fog_swallows_the_view(self):
        trunk = lambda n: np.abs(self.p[n][70:100, 165:169].mean() - self.p[n][70:100, 140:150].mean())  # noqa: E731
        self.assertLess(trunk("nebel"), trunk("klar") * .6)

    def test_sky_box(self):
        for n in ("wuerfel", "wuerfel_klassik"):
            c = self.p[n][20, 80]
            self.assertGreater(c[0], max(c[1], c[2]) * 1.8, n)  # north is red
            self.assertGreater(self.p[n][20, 318][1], self.p[n][20, 318][0], n)  # east, at the right, is green

    def test_water_of_the_pack(self):
        a, b = self.p["wasser"][60:120, 120:200].mean((0, 1)), self.p["wasser_gruen"][60:120, 120:200].mean((0, 1))
        self.assertGreater(a[2] / a[1], b[2] / b[1] * 1.3)

    def test_under_water(self):
        for n in ("tief", "tief_klassik"):
            c = self.p[n][:60].mean((0, 1))
            self.assertGreater(c[2], c[0] * 1.5, n)

    def test_sky_by_night_and_day(self):
        for m in ("classic", "vv"):
            d, n, c = (self.p[f"{m}_{k}"].mean(2) for k in ("mittag", "nacht", "wolken"))
            self.assertGreater(d.mean(), n.mean() * 5, m)
            self.assertGreater((n > np.median(n) + 40).sum(), 15, m)  # stars
            self.assertGreater(np.abs(d - c).mean(), .6, m)
            self.assertLess((d > np.median(d) + 60).sum(), d.size * .2, m)

    def test_rain_and_snow(self):
        for m in ("classic", "vv"):
            a, b = self.p[f"{m}_regen"], self.p[f"{m}_trocken"]
            self.assertLess(a[:40].mean(), b[:40].mean(), m)
            blue = lambda p: (p[:40, :, 2] - p[:40, :, 0]).mean()  # noqa: E731
            self.assertLess(blue(a), blue(b), m)
            edge = lambda p: np.abs(np.diff(p[:55], axis=1)).max()  # noqa: E731
            self.assertLess(edge(b), 3, m)
            self.assertGreater(edge(a), 8, m)  # drops, bluer than the sky
            self.assertGreater(edge(self.p[f"{m}_schnee"]), 8, m)

    def test_warm_desert_and_cool_ice(self):
        a, b = (self.p[n][130:].mean((0, 1)) for n in ("warm", "kalt"))
        self.assertGreater(a[0] / a[2], b[0] / b[2] * 1.3)

    def test_no_complaints(self):
        self.assertEqual({k: v for k, v in self.w.items() if v}, {})


class Evening(unittest.TestCase):
    """The sun in view: brightness does not hang on the size of the picture and nothing jumps when it sets."""
    @classmethod
    def setUpClass(cls):
        west = {"pos": [4, 3, 0], "at": [-20, 9, 0], "fov": 70}
        jobs = [{"name": f"a{w}", "spec": scene(FLOOR, west, time=.2), "w": w, "h": h} for w, h in ((320, 180), (400, 224), (480, 270), (640, 360))] + [{"name": f"u{i}", "spec": scene(FLOOR, west, time=t), "w": 320, "h": 180} for i, t in enumerate((.247, .2495, .2505, .253))]
        cls.p = {}
        for r in film.render(APP, S["leer"], [{**j, "out": str(TMP / f"{j['name']}.png")} for j in jobs], say=lambda *_: None):
            assert r["ok"], r
            cls.p[r["name"]] = np.asarray(Image.open(TMP / f"{r['name']}.png").convert("RGB").resize((160, 90), Image.BOX)).astype(float)

    def test_size_does_not_matter(self):
        for w in (400, 480, 640):
            self.assertLess(np.abs(self.p[f"a{w}"].mean((0, 1)) - self.p["a320"].mean((0, 1))).max(), 4, w)

    def test_sunset_is_smooth(self):
        step = [np.abs(self.p[f"u{i + 1}"][:30].mean((0, 1)) - self.p[f"u{i}"][:30].mean((0, 1))).max() for i in range(3)]
        self.assertLess(max(step), 6, step)


class Soft(unittest.TestCase):
    """Light like in the game: shade keeps its drawing, colours stay close to the classic look, the sun does not burn out the evening sky."""
    @classmethod
    def setUpClass(cls):
        wood = [grid("grass_block", 0, 16), {"block": "minecraft:oak_log", "pos": [-4, 1, -4], "repeat": [1, 4, 1]}, {"block": "minecraft:oak_leaves", "pos": [-6, 4, -6], "repeat": [5, 3, 5]}]
        view, west = {"pos": [6, 5, 8], "at": [0, 1, -3], "fov": 70}, {"pos": [4, 3, 0], "at": [-20, 9, 0], "fov": 70}
        want = {"tag": scene(wood, view, time=.05), "abend": scene(wood, view, time=.2), "klassisch": scene(wood, view, time=.05, mode="classic"), "sonne": scene(FLOOR, west, time=.24)}
        cls.p = {}
        for r in film.render(APP, S["leer"], [{"name": n, "spec": s, "w": 480, "h": 270, "out": str(TMP / f"weich-{n}.png")} for n, s in want.items()], say=lambda *_: None):
            assert r["ok"], r
            cls.p[r["name"]] = np.asarray(Image.open(TMP / f"weich-{r['name']}.png").convert("RGB")).astype(float)

    def test_shade_is_not_black(self):  # Microsoft's pictures: the darkest twentieth lies between 28 and 50
        for n in ("tag", "abend"):
            self.assertGreater(np.percentile(self.p[n].mean(2), 1), 25, n)
        light, shade = (np.median(self.p["tag"][y0:y1, x0:x1].reshape(-1, 3), 0).mean() for y0, y1, x0, x1 in ((200, 250, 30, 100), (127, 136, 217, 234)))
        self.assertGreater(light / shade, 1.5)  # and is still shade
        self.assertLess(light / shade, 2.2)

    def test_colour_stays_near_the_classic_look(self):
        a, b = (np.median(self.p[n][200:250, 30:100].reshape(-1, 3), 0) for n in ("tag", "klassisch"))
        full = lambda c: 1 - c.min() / c.max()  # noqa: E731
        self.assertLess(full(a), full(b) * 1.15)  # strong, but no neon
        self.assertGreater(full(a), full(b) * .85)
        self.assertGreater(a.mean(), b.mean())

    def test_evening_glow_is_warm_and_soft(self):  # beside the sun Microsoft's picture has (214, 157, 140)
        self.assertLess(np.abs(np.median(self.p["sonne"][140:160, 320:340].reshape(-1, 3), 0) - (214, 157, 140)).max(), 16)


class Classic(unittest.TestCase):
    """Colours read from the screenshots of Microsoft's documentation (flat grass world, seen without fog)."""
    def test_grass_and_sky(self):
        jobs = [{"name": f"m{i}", "spec": scene([grid("grass_block", 0, 16)], {"pos": [6, 5, 8], "at": [0, 1, -3], "fov": 70}, mode="classic", time=t), "w": 480, "h": 270, "out": str(TMP / f"m{i}.png")} for i, t in enumerate((0, .5))]
        for r in film.render(APP, S["leer"], jobs, say=lambda *_: None):
            assert r["ok"], r
        day, night = (np.asarray(Image.open(TMP / f"m{i}.png").convert("RGB")).astype(float) for i in (0, 1))
        near = lambda got, want, d: self.assertLess(np.abs(np.array(got) - want).max(), d, (got, want))  # noqa: E731
        near(np.median(day[200:250, 50:120].reshape(-1, 3), 0), (82, 106, 51), 5)
        near(np.median(night[200:250, 50:120].reshape(-1, 3), 0), (25, 32, 25), 5)
        near(day[2, 240], (132, 177, 255), 8)


if __name__ == "__main__":
    unittest.main()
