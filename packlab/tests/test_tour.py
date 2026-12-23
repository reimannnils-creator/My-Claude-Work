"""Flight through a generated world: own changes to the land, digging, course and gaze of the camera, places for mobs, worlds in several folders, scenes that change on the way.
Run: python3 -m unittest discover -s packlab/tests"""
import importlib.util, json, subprocess, sys, unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import far, take, tour  # noqa: E402

SCIPY = importlib.util.find_spec("scipy") is not None


def node(code):
    r = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


class Hills(far.World):
    """Grass up to y 63; a lake (x 32..47) down to 56; a stone hill (x 64..95) up to 95."""
    def __init__(self):
        self.names = [{"id": f"minecraft:{n}", "states": {}} for n in ("air", "grass_block", "water", "stone")]
        self.numbers, self.plan, self.bottom = {1: "minecraft:plains", 2: "minecraft:ocean"}, {"seed": 1, "chunks": 8}, -4
        self.chunks = [(x, z) for x in range(-2, 8) for z in range(-2, 4)]
        self.data = {c: {bytes([47, sy]): b"" for sy in range(2, 7)} for c in self.chunks}

    def section(self, c, sy):
        y = np.arange(16) + sy * 16
        v = np.zeros((16, 16, 16), np.uint16)
        v[:, :, y <= 63] = 1
        if c[0] == 2:
            v[:, :, (y > 56) & (y <= 62)] = 2
            v[:, :, y > 62] = 0
        if c[0] in (4, 5):
            v[:, :, (y > 63) & (y < 96)] = 3
        return [v]

    def biomes(self, c):
        return np.full((16, 16, 24), 2 if c[0] == 2 else 1, np.int32)


class Ground(unittest.TestCase):
    def setUp(self):
        self.land = tour.Land(Hills(), [[0, 64, 0, 3, 66, 0, "gold_block"], [0, 65, 0, 3, 65, 0, "air"]])

    def id(self, *p):
        return self.land.palette[self.land.box(*p, *(v + 1 for v in p))[0, 0, 0]]["id"]

    def test_own_changes_lie_on_top_in_order(self):
        self.assertEqual([self.id(1, y, 0) for y in (63, 64, 65, 66, 67)], ["minecraft:" + n for n in ("grass_block", "gold_block", "air", "gold_block", "air")])
        self.assertEqual(self.land.biome(40, 60, 8), "minecraft:ocean")

    def test_two_lands_share_one_world(self):
        other = tour.Land(self.land.world)
        self.assertIs(other.world, self.land.world)
        self.assertEqual(other.palette[other.box(1, 64, 0, 2, 65, 1)[0, 0, 0]]["id"], "minecraft:air")

    def test_the_part_drawn_finely(self):
        n = self.land.near(-16, -16, 32, 32)
        vol = take.blocks(n)
        self.assertEqual(n["size"][::2], [32, 32])
        self.assertEqual(n["palette"][vol[17, 16, 64 - n["origin"][1]]]["id"], "minecraft:gold_block")
        self.assertEqual(n["biomes"]["names"], ["minecraft:plains"])

    def test_a_cave_that_goes_on_below_the_part_has_a_floor(self):
        land = tour.Land(self.land.world, [[2, 40, 2, 6, 66, 6, "air"]])
        n = land.near(-16, -16, 32, 32, (50, 90))
        vol = take.blocks(n)
        self.assertEqual(n["origin"][1], 50)
        self.assertEqual([n["palette"][vol[20, 20, y]]["id"] for y in (0, 1)], ["minecraft:stone", "minecraft:air"])

    def test_a_dug_way_is_free_and_water_runs_in(self):
        h = tour.dig(np.array([[40., 60, 8], [40, 50, 8], [80, 80, 8]]), self.land, 1.9)
        self.land.hollow = h
        self.assertEqual(self.id(40, 53, 8), "minecraft:water")   # under the lake
        self.assertEqual(self.id(80, 80, 8), "minecraft:air")     # in the hill
        self.assertEqual(self.id(80, 86, 8), "minecraft:stone")

    def test_blocks_of_coral_are_solid_and_fans_are_not(self):
        self.assertEqual([far.kind("minecraft:" + n) for n in ("fire_coral_block", "dead_tube_coral_block", "fire_coral", "tube_coral_fan")], [far.SOLID, far.SOLID, far.AIR, far.AIR])

    def test_nobody_is_placed_inside_a_pillar(self):
        land = tour.Land(Hills(), [[4, 64, 4, 6, 70, 6, "pointed_dripstone"]])
        S = tour.Scan(land, np.array([0., 60, 0]), np.array([12., 72, 12]))
        at = lambda x, y, z: S.free[x - S.o[0], z - S.o[2], y - S.o[1]]
        self.assertEqual([bool(at(*p)) for p in ((5, 65, 5), (9, 65, 9), (9, 62, 9))], [False, True, False])

    def test_mobs_stand_where_the_camera_sees_them(self):
        t = np.arange(0, 6, .1)
        pos = np.stack([-20 + 6 * t, np.full(len(t), 67.), np.full(len(t), 8.)], 1)
        look = np.tile([1., -.1, 0], (len(t), 1))
        look /= np.linalg.norm(look, axis=1)[:, None]
        out = tour.stage(self.land, ["cow", "cod"], pos, look, t, 3)
        self.assertEqual([o[0] for o in out][0], "cow")
        for kind, (x, y, z), share, tall in out:
            self.assertEqual(self.id(int(np.floor(x)), int(np.floor(y)), int(np.floor(z))), "minecraft:water" if kind == "cod" else "minecraft:air")
            self.assertGreater(tall, .01)


@unittest.skipUnless(SCIPY, "SciPy fehlt")
class Course(unittest.TestCase):
    def test_even_steps(self):
        p, s = tour.even(np.array([[0., 0, 0], [10, 0, 0], [10, 0, 10]]), 1)
        np.testing.assert_allclose(np.linalg.norm(np.diff(p, axis=0), axis=1)[:9], 1, atol=.05)
        self.assertAlmostEqual(s[-1], 20, delta=.5)

    def test_speed_changes_gently(self):
        s = np.arange(0, 400.)
        v = tour.pace(s, np.where(abs(s - 200) < 20, 8., 60.), 12)
        v = v[0] if isinstance(v, tuple) else v
        self.assertTrue(np.isfinite(v).all())

    def test_gaze_never_whips_round(self):
        a = np.linspace(0, 4 * np.pi, 1200)
        way = np.stack([60 * np.cos(a), 80 + 3 * np.sin(a * 3), 60 * np.sin(a)], 1)
        way[600:] += np.linspace(0, 1, 600)[:, None] * [80, 0, 0]
        d = tour.gaze(way, 30)
        self.assertEqual(d.shape, way.shape)
        np.testing.assert_allclose(np.linalg.norm(d, axis=1), 1, atol=1e-6)
        yaw = np.degrees(np.unwrap(np.arctan2(d[:, 2], d[:, 0])))
        self.assertLess(abs(np.diff(yaw)).max() * 30, 90)
        pitch = np.degrees(np.arcsin(d[:, 1]))
        self.assertGreater(pitch.min(), -35)
        self.assertLess(pitch.max(), 21)

    def test_size_on_the_picture(self):
        spot, ahead = tour.lens(np.zeros((1, 3)), np.array([[0., 0, 1]]), np.array([[0., 0, 10], [0, 7, 10], [0, 0, -10]]))
        np.testing.assert_allclose(spot[0, 0], [0, 0], atol=1e-9)
        self.assertAlmostEqual(spot[0, 1, 1], 1, delta=.01)  # half the picture is 35 degrees
        self.assertLess(ahead[0, 2], 0)


class OnTheWay(unittest.TestCase):
    """Values of a scene that run along with the film."""
    def test_haze_of_a_cave_never_turns_round(self):
        for r in node("""import { murk } from './engine/vv.js'; const out = []; for (const open of [null, { start: 942, end: 1024 }, { start: 12, end: 200 }]) for (let k = 0; k <= 1; k += 1 / 32) out.push({ k, ...murk(open, { start: 14, end: 104 }, k) }); console.log(JSON.stringify(out))"""):
            self.assertLess(r["start"], r["end"], r)
            if r["k"] == 1:
                self.assertAlmostEqual(r["end"], 104)

    def test_blend_of_two_biomes(self):
        r = node("""import { blend, environment } from './engine/vv.js'; import { Stack } from './engine/stack.js';
            const a = { a: 1, b: [0, 2], c: 'x', d: { e: 4 } }, b = { a: 3, b: [2, 4], c: 'y', d: { e: 8 } }; console.log(JSON.stringify([blend(a, b, .5), blend(a, b, 0).a, blend(a, b, 1).a]))""")
        self.assertEqual((r[0]["a"], r[0]["b"], r[0]["d"]["e"], r[1], r[2]), (2, [1, 3], 6, 1, 3))


if __name__ == "__main__":
    unittest.main()
