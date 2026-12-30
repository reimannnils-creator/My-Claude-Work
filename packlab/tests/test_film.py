"""Films: screenplay, camera, mobs from a take, HUD, sound and Java shader packs. Run: python3 -m unittest discover -s packlab/tests"""
import base64, gzip, json, shutil, subprocess, sys, tempfile, unittest, urllib.request, zipfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import film, packs, take  # noqa: E402
from packlab.web import App  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="packlab-film-"))
DEMO = TMP / "demo"
VSH = "#version 120\nvarying vec2 uv; varying vec4 tint; varying vec3 n;\nvoid main(){ gl_Position = ftransform(); uv = (gl_TextureMatrix[0]*gl_MultiTexCoord0).xy; tint = gl_Color; n = gl_Normal; }\n"
# a shader pack of our own: mobs and ground in their colours, the final pass turns the picture into its negative when NEGATIVE is on
SHADER = {"gbuffers_textured.vsh": VSH, "gbuffers_textured.fsh": "#version 120\nuniform sampler2D texture; varying vec2 uv; varying vec4 tint; varying vec3 n;\n/* DRAWBUFFERS:0 */\nvoid main(){ vec4 c = texture2D(texture, uv)*tint; if (c.a < .1) discard; gl_FragData[0] = vec4(c.rgb, 1.); }\n",
          "gbuffers_skybasic.vsh": VSH, "gbuffers_skybasic.fsh": "#version 120\n/* DRAWBUFFERS:0 */\nvoid main(){ gl_FragData[0] = vec4(0.,0.,1.,1.); }\n",
          "final.vsh": VSH, "final.fsh": "#version 120\n//#define NEGATIVE\nuniform sampler2D colortex0; varying vec2 uv;\nvoid main(){ vec3 c = texture2D(colortex0, uv).rgb;\n#ifdef NEGATIVE\n c = 1.-c;\n#endif\n gl_FragColor = vec4(c, 1.); }\n",
          "shaders.properties": "screen = NEGATIVE\nprofile.PLAIN = !NEGATIVE\nprofile.INVERTED = NEGATIVE\n"}


def small_take(ticks=60):
    """Flat grass, a cow that walks east and a sheep that stands."""
    size, air = [48, 6, 48], [{"id": f"minecraft:{n}", "states": {}, "wet": 0} for n in ("air", "grass_block", "stone")]
    vol = np.zeros((size[0], size[2], size[1]), np.uint16)  # x, z, y
    vol[..., 0], vol[..., 1] = 2, 1
    return {"format": 1, "version": "test", "tps": 20, "ticks": ticks, "origin": [-24, 62, -24], "size": size, "center": [0, 64, 0], "palette": air, "blocks": base64.b64encode(gzip.compress(vol.tobytes())).decode(),
            "cast": [{"n": 0, "type": "minecraft:cow", "from": 0, "track": [[-3 + i * .1, 64, 0, -90, 0, 0, 1] for i in range(ticks)], "traits": []},
                     {"n": 1, "type": "minecraft:sheep", "from": 0, "track": [[2, 64, 4, 180, 0, 0, 1]] * ticks, "traits": []}],
            "events": [], "notes": [], "time": .1, "weather": "clear"}


class Players(unittest.TestCase):
    def test_names_are_checked_before_the_server_starts(self):
        for bad in ([{"name": "A"}, {"name": "A"}], [{"name": "viel_zu_langer_name_x"}], [{}, {}]):
            with self.assertRaises(packs.PackError):
                take.record(packs.Stack([]), {"players": bad}, 1)

    def test_assemble_keeps_player_names(self):
        raw = {"who": {0: {"type": "minecraft:player", "name": "Alex"}}, "traits": [], "events": [], "pal": {}, "rows": [], "notes": [],
               "set": {"size": [1, 1, 1], "origin": [0, 0, 0], "center": [0, 0, 0], "biomes": {}}, "frames": [[0, [0, 0, 0, 0, 0, 0, 0, 1]]]}
        self.assertEqual(take.assemble(raw)["cast"][0]["name"], "Alex")


def setUpModule():
    subprocess.run([sys.executable, str(ROOT / "demo/make_demo.py"), str(DEMO)], check=True)
    global APP, S
    APP = App().start()
    S = APP.add(DEMO)


def tearDownModule():
    APP.stop()
    shutil.rmtree(TMP, ignore_errors=True)


def pic(p):
    return np.asarray(Image.open(p).convert("RGB")).astype(int)


def probe(p, what, kind):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", kind, "-show_entries", what, "-count_frames", "-of", "json", str(p)], capture_output=True, text=True)
    return json.loads(r.stdout)["streams"]


def shoot(jobs):
    out = film.render(APP, S, jobs, say=lambda *_: None)
    for r in out:
        assert r["ok"], r
    return out


class Screenplay(unittest.TestCase):
    def test_take_runs_on_over_cuts(self):
        d = {"take": small_take(), "fps": 10, "size": "320x180", "seconds": 1, "shots": [{"camera": {"move": "orbit"}}, {"seconds": .5, "look": "vv"}, {"from": 0, "hud": True}]}
        a, b, c = film.plan(S, "f", d, TMP / "f.mp4")
        self.assertEqual([j["spec"]["from"] for j in (a, b, c)], [0, 1, 0])
        self.assertEqual([j["duration"] for j in (a, b, c)], [1, .5, 1])
        self.assertEqual((a["spec"]["mode"], b["spec"]["mode"], a["w"], a["h"], c["hud"]), ("classic", "vv", 320, 180, True))
        self.assertTrue(a["sound"])
        self.assertNotIn("shader", a)

    def test_command_line_wins_and_length_of_a_path(self):
        d = {"objects": [{"block": "stone"}], "fps": 24, "camera": {"path": [{"t": 0, "pos": [0, 2, -4]}, {"t": 2.5, "pos": [4, 2, -4]}]}}
        j, = film.plan(S, "f", d, TMP / "f.mp4", fps=12, look="shader", shader="x")
        self.assertEqual((j["duration"], j["fps"], j["shader"], j["sound"]), (2.5, 12, {"pack": "x"}, False))

    def test_wide_view_only_where_it_is_drawn(self):
        said = []
        a, b = film.plan(S, "f", {"take": small_take(), "seconds": 1, "shots": [{"far": 24}, {"far": 24, "look": "shader"}]}, TMP / "f.mp4", say=said.append)
        self.assertNotIn("far", a["spec"])
        self.assertNotIn("far", b["spec"])
        self.assertEqual([("classic" in x, "shader" in x) for x in said], [(True, False), (False, True)])

    def test_wrong_look_is_named(self):
        with self.assertRaisesRegex(packs.PackError, "Look unbekannt: bunt"):
            film.plan(S, "f", {"objects": [], "look": "bunt"}, TMP / "f.mp4")

    def test_newest_definition_of_a_mob_counts(self):
        root = TMP / "alt"
        for n, v in (("a", "1.8.0"), ("b", "1.21.0"), ("c", "1.10.0")):
            f = root / f"entity/{n}.entity.json"
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(json.dumps({"format_version": "1.10.0", "minecraft:client_entity": {"description": {"identifier": "t:x", "min_engine_version": v}}}))
        (root / "manifest.json").write_text(json.dumps({"header": {"name": "t", "uuid": "u", "version": [1, 0, 0]}, "modules": [{"type": "resources"}]}))
        self.assertEqual(packs.Stack([packs.Pack(root)]).catalog["entity"]["t:x"][1], "entity/b.entity.json")


class Pictures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        t = small_take()
        cam = {"camera": {"pos": [0, 1.5, -5], "at": [0, .8, 0], "fov": 60}}
        j = lambda n, spec, **k: {"name": n, "spec": spec, "w": 320, "h": 180, "out": str(TMP / f"{n}.{'mp4' if k.get('duration') else 'png'}"), **k}
        follow = {"take": t, "camera": {"move": "follow", "target": "cow", "yaw": 180, "turns": 0}}
        walk = {"take": t, "first_person": True, "held": "diamond_sword", "camera": {"path": [{"t": 0, "pos": [-6, "+1.62", -8], "at": [0, 1, 0]}, {"t": 2, "pos": [6, "+1.62", -6], "at": [0, 1, 4]}]}}
        spot = lambda x: {"take": t, "freeCamera": {"pos": [x, 1.6, -5], "at": [x, .8, 0], "fov": 60}}  # noqa: E731
        cls.r = {r["name"]: r for r in shoot([
            j("geht0", walk, t=0), j("geht1", walk, t=2), *(j(f"ort{x}{h}", spot(x), **({"hud": {"position": True}} if h else {})) for x in (0, 9) for h in ("", "h")),
            j("kurz", {"take": t, **cam}, duration=4.5, fps=1, sound=True),
            j("t0", {"take": t, **cam}), j("t1", {"take": t, **cam}, t=2), j("from", {"take": t, **cam, "from": 2}),
            j("hud", {"take": t, **cam}, hud={"state": {"health": 7}}), j("follow0", follow), j("follow1", follow, t=2),
            j("vv", {"take": t, **cam, "mode": "vv"}), j("ohne", {"take": t}), j("ohne2", {"take": t, "camera": {}}),
            j("film", {"take": t, "camera": {"path": [{"t": 0, "pos": [0, "+2", -6], "at": "cow"}, {"t": 1, "pos": [3, "+3", -5], "at": "cow"}]}, "sounds": [{"t": .2, "sound": "mob.cow.say", "at": "cow"}]}, duration=1, fps=10, hud=True, sound=True)])}
        cls.p = {n: pic(TMP / f"{n}.png") for n in ("t0", "t1", "from", "hud", "follow0", "follow1", "vv", "ohne", "ohne2", "geht0", "geht1", "ort0", "ort0h", "ort9", "ort9h")}

    def test_mobs_move_along_the_take(self):
        brown = lambda a: np.nonzero((a[..., 0] > a[..., 2] + 15) & (a[..., 0] > a[..., 1]))[1].mean()
        self.assertGreater(abs(brown(self.p["t0"]) - brown(self.p["t1"])), 60)
        np.testing.assert_array_equal(self.p["t1"][90:], self.p["from"][90:])

    def test_follow_keeps_the_mob_in_the_middle(self):
        for n in ("follow0", "follow1"):
            a = self.p[n]
            y, x = np.nonzero(a[..., 0] > a[..., 1])  # brown on green grass under a blue sky
            self.assertGreater(len(x), 1000, n)
            self.assertLess(abs(x.mean() - 160), 25, n)
            self.assertLess(abs(y.mean() - 90), 25, n)

    def test_no_camera_at_all_is_the_usual_view(self):
        np.testing.assert_array_equal(self.p["ohne"], self.p["ohne2"])

    def test_first_person_walks_with_the_camera(self):
        a, b = self.p["geht0"], self.p["geht1"]
        blade = lambda p: (p[..., 2] > p[..., 0] + 60) & (p[..., 1] > p[..., 0] + 60)  # noqa: E731
        self.assertGreater(blade(a)[90:, 200:].sum(), 300)
        self.assertLess((blade(a) ^ blade(b))[90:, 200:].sum(), blade(a)[90:, 200:].sum() * .1)  # the sword stays in the hand
        self.assertGreater(np.abs(a[:, :160] - b[:, :160]).mean(), 3)  # while the world goes by

    def test_position_is_that_of_the_camera(self):
        text = [(self.p[f"ort{x}h"].min(2) > 240) & (self.p[f"ort{x}"].min(2) < 240) for x in (0, 9)]
        self.assertTrue((text[0] ^ text[1])[:90, :120].any())

    def test_sound_never_shortens_the_pictures(self):
        self.assertEqual(probe(TMP / "kurz.mp4", "stream=nb_read_frames", "v")[0]["nb_read_frames"], "5")

    def test_web_surface(self):  # render and record as the page asks for them
        s = APP.sessions[S.id]
        ask = lambda what, body: json.loads(urllib.request.urlopen(urllib.request.Request(f"{APP.url}/api/{what}?s={s.id}", json.dumps(body).encode()), timeout=100).read())  # noqa: E731
        r = ask("render", {"spec": {"take": small_take(), "mode": "vv", "camera": {"move": "orbit"}}, "w": 320, "h": 180, "duration": .5, "fps": 10, "hud": True, "sound": True, "t": 1})
        self.assertTrue(r["ok"], r)
        v, = probe(s.out / r["out"], "stream=width,nb_read_frames", "v")
        self.assertEqual((v["width"], v["nb_read_frames"]), (320, "5"))
        self.assertTrue(probe(s.out / r["out"], "stream=channels", "a"))
        r = ask("render", {"spec": {"take": small_take()}, "w": 320, "h": 180, "hud": False, "sound": True})
        self.assertTrue(r["ok"] and r["out"].endswith(".png"), r)

    def test_hud_only_adds(self):
        d = np.abs(self.p["hud"] - self.p["t0"]).sum(2) > 0
        self.assertTrue(d[140:].any())
        self.assertFalse(d[:60, 40:280].any())

    def test_looks_differ(self):
        self.assertGreater(np.abs(self.p["vv"] - self.p["t0"]).mean(), 8)

    def test_film_has_pictures_and_sound(self):
        v, = probe(TMP / "film.mp4", "stream=width,height,nb_read_frames", "v")
        a, = probe(TMP / "film.mp4", "stream=channels,sample_rate", "a")
        self.assertEqual((v["width"], v["height"], v["nb_read_frames"], a["channels"], a["sample_rate"]), (320, 180, "10", 2, "48000"))
        self.assertGreater(self.r["film"]["sounds"], 0)
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(TMP / "film.mp4"), "-f", "f32le", "-"], capture_output=True).stdout
        self.assertGreater(np.abs(np.frombuffer(raw, "f4")).max(), .01)



class OwnSounds(unittest.TestCase):
    """An add-on's own mob: the beep hangs in its animation at .5 s and must be heard there, on the side where the mob stands."""
    def test_animation_plays_its_sound(self):
        root = TMP / "ton"

        def put(n, d):
            (root / n).parent.mkdir(parents=True, exist_ok=True)
            (root / n).write_text(json.dumps(d))
        put("manifest.json", {"format_version": 2, "header": {"name": "t", "uuid": "0b7c8f52-6a80-4b0a-9a55-6b8f5f0a1c01", "version": [1, 0, 0], "min_engine_version": [1, 21, 0]}, "modules": [{"type": "resources", "uuid": "0b7c8f52-6a80-4b0a-9a55-6b8f5f0a1c02", "version": [1, 0, 0]}]})
        put("entity/gnom.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {"identifier": "t:gnom", "materials": {"default": "entity_alphatest"}, "textures": {"default": "textures/entity/gnom"}, "geometry": {"default": "geometry.gnom"},
            "render_controllers": ["controller.render.default"], "animations": {"ruf": "animation.gnom.ruf"}, "sound_effects": {"hallo": "t.beep"}, "scripts": {"animate": ["ruf"]}}}})
        put("animations/gnom.json", {"format_version": "1.8.0", "animations": {"animation.gnom.ruf": {"loop": "hold_on_last_frame", "animation_length": 1, "sound_effects": {"0.5": {"effect": "hallo"}}, "bones": {"leib": {"rotation": [0, 0, 0]}}}}})
        put("models/entity/gnom.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{"description": {"identifier": "geometry.gnom", "texture_width": 16, "texture_height": 16}, "bones": [{"name": "leib", "pivot": [0, 0, 0], "cubes": [{"origin": [-4, 0, -4], "size": [8, 12, 8], "uv": [0, 0]}]}]}]})
        put("sounds/sound_definitions.json", {"format_version": "1.20.20", "sound_definitions": {"t.beep": {"category": "neutral", "sounds": ["sounds/beep"]}}})
        (root / "textures/entity").mkdir(parents=True)
        Image.new("RGBA", (16, 16), (200, 60, 60, 255)).save(root / "textures/entity/gnom.png")
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=900:duration=0.2", "-ar", "22050", str(root / "sounds/beep.wav")], check=True)
        s = APP.add(root)
        r, = film.render(APP, s, [{"name": "ruf", "spec": {"objects": [{"entity": "t:gnom", "pos": [3, 0, 0]}], "camera": {"pos": [0, 1, 4], "at": [0, 1, 0], "fov": 90}}, "w": 160, "h": 90, "out": str(TMP / "ruf.mp4"), "duration": 1.5, "fps": 10, "sound": True}], say=lambda *_: None)
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["sounds"], 1)
        raw = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", str(TMP / "ruf.mp4"), "-f", "f32le", "-ar", "48000", "-"], capture_output=True).stdout, "f4").reshape(-1, 2)
        loud = lambda a, b: np.sqrt((raw[int(a * 48000):int(b * 48000)] ** 2).mean(0))  # noqa: E731
        self.assertGreater(loud(.52, .68).max(), .01)
        self.assertLess(loud(0, .45).max(), .001)
        self.assertLess(loud(.9, 1.4).max(), .001)
        self.assertGreater(loud(.52, .68)[1], loud(.52, .68)[0] * 1.3)  # it stands to the right


class Mobs(unittest.TestCase):
    """How Mojang's own files have to be read; the numbers are places in the picture."""
    @classmethod
    def setUpClass(cls):
        one = lambda n, side=True: {"name": n, "spec": {"objects": [{"entity": f"minecraft:{n}", "pos": [0, 0, 0], "yaw": 90 if side else 180}], "ground": False, "time": 0, "freeCamera": {"pos": [0, .8, -4], "at": [0, .8, 0], "fov": 45}}, "w": 240, "h": 240, "out": str(TMP / f"m_{n}.png")}
        shoot([one(n) for n in ("turtle", "horse", "iron_golem", "cat", "polar_bear", "cow", "guardian")])

    def shape(self, n):
        a = pic(TMP / f"m_{n}.png")
        return a, np.abs(a - a[0, 0]).sum(2) > 12

    def test_body_is_one_piece(self):  # legs, spikes and tails hang on the body: resting pose and `this` are read as the game does
        for n in ("turtle", "cat", "polar_bear", "cow", "guardian", "horse"):
            _, m = self.shape(n)
            seen, todo = np.zeros_like(m), [tuple(np.argwhere(m)[len(np.argwhere(m)) // 2])]
            while todo:
                y, x = todo.pop()
                if 0 <= y < 240 and 0 <= x < 240 and m[y, x] and not seen[y, x]:
                    seen[y, x] = True
                    todo += [(y + a, x + b) for a in (-1, 0, 1) for b in (-1, 0, 1)]
            self.assertGreater(seen.sum() / m.sum(), .97, n)

    def test_four_legged_mobs_lie_flat(self):
        for n in ("cat", "polar_bear", "cow"):
            y, x = np.nonzero(self.shape(n)[1])
            self.assertGreater(np.ptp(x), np.ptp(y) * .95, n)

    def test_horse_is_not_black_and_golem_is_whole(self):
        a, m = self.shape("horse")
        self.assertGreater(a[m].mean(), 60)
        self.assertGreater(self.shape("iron_golem")[1].mean(), .1)

    def test_layered_pictures(self):
        w, h, b = S.stack.picture("layers:textures/entity/llama/llama_creamy|textures/entity/llama/decor/decor_blue")
        a = np.frombuffer(b, np.uint8).reshape(h, w, 4)
        base, top = (np.frombuffer(x[2], np.uint8).reshape(h, w, 4) for x in (S.stack.picture("textures/entity/llama/llama_creamy"), S.stack.picture("textures/entity/llama/decor/decor_blue")))
        full = top[..., 3] == 255
        np.testing.assert_array_equal(a[full], top[full])
        np.testing.assert_array_equal(a[top[..., 3] == 0], base[top[..., 3] == 0])


try:
    from packlab import iris  # noqa: F401
    GL = ""
except Exception as e:  # noqa: BLE001
    GL = str(e)


@unittest.skipIf(GL, "Shaderpacks brauchen Mesa und PyOpenGL: " + GL)
class JavaShader(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.zip = TMP / "Eigen.zip"
        with zipfile.ZipFile(cls.zip, "w") as z:
            for n, t in SHADER.items():
                z.writestr(f"shaders/{n}", t)
        spec = {"take": small_take(), "camera": {"pos": [0, 1.5, -5], "at": [0, .8, 0], "fov": 60}}
        j = lambda n, **sh: {"name": n, "spec": spec, "w": 320, "h": 180, "t": .5, "shader": {"pack": str(cls.zip), **sh}, "out": str(TMP / f"{n}.png")}
        cls.keep = film.SHADERS
        film.SHADERS = TMP / "shaderpacks"
        shoot([j("s_plain", profile="PLAIN"), j("s_inv", profile="INVERTED"), j("s_opt", options={"NEGATIVE": True}), {**j("s_hud", profile="PLAIN"), "hud": True}, {"name": "s_classic", "spec": spec, "w": 320, "h": 180, "t": .5, "out": str(TMP / "s_classic.png")}])

    @classmethod
    def tearDownClass(cls):
        film.SHADERS = cls.keep

    def test_own_shader_from_a_zip(self):
        a = pic(TMP / "s_plain.png")
        self.assertEqual(a[4, 160].tolist(), [0, 0, 255])  # its own sky
        grass = a[170, 20]
        self.assertGreater(grass[1], grass[2])

    def test_profiles_and_options(self):
        a, b, c = (pic(TMP / f"s_{n}.png") for n in ("plain", "inv", "opt"))
        self.assertLessEqual(np.abs(a + b - 255).max(), 1)
        np.testing.assert_array_equal(b, c)

    def test_same_scene_as_the_bedrock_look(self):
        sky = lambda a: (a[..., 2] > a[..., 1] + 5) & (a[..., 2] > a[..., 0] + 5)
        a, b = sky(pic(TMP / "s_plain.png")), sky(pic(TMP / "s_classic.png"))
        self.assertGreater((a == b).mean(), .95)

    def test_hud_on_a_shader_picture(self):
        a, b = pic(TMP / "s_plain.png"), pic(TMP / "s_hud.png")
        d = np.abs(a - b).sum(2) > 0
        self.assertTrue(d[140:].any())
        self.assertFalse(d[:60, 40:280].any())


if __name__ == "__main__":
    unittest.main()
