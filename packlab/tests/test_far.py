"""Wide view, world database, course of the sun, recorded player, small copies of textures. Run: python3 -m unittest discover -s packlab/tests"""
import base64, gzip, json, shutil, struct, subprocess, sys, tempfile, types, unittest, zlib
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import far, film, leveldb, take  # noqa: E402
from packlab.web import App  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="packlab-far-"))


def tearDownModule():
    shutil.rmtree(TMP, ignore_errors=True)


def node(code):
    r = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


class Database(unittest.TestCase):
    """A LevelDB folder written by hand: a table with an old value, a log with a newer one and a deletion."""
    def test_newest_living_entry_wins(self):
        d = TMP / "db"
        d.mkdir()
        v = lambda n: bytes([n]) if n < 128 else bytes([n & 127 | 128, n >> 7])  # noqa: E731
        inner = lambda k, seq, kind=1: k + struct.pack("<Q", seq << 8 | kind)  # noqa: E731

        def block(rows, squeeze=0):
            last, out = b"", b""
            for k, x in rows:
                same = next((i for i, (a, b) in enumerate(zip(last, k)) if a != b), min(len(last), len(k)))
                out += v(same) + v(len(k) - same) + v(len(x)) + k[same:] + x
                last = k
            out += struct.pack("<II", 0, 1)
            c = zlib.compressobj(wbits=-15)
            return (c.compress(out) + c.flush() if squeeze else out) + bytes([4 if squeeze else 0]) + b"\0\0\0\0"
        data = block([(inner(b"baum", 1), b"alt"), (inner(b"baumhaus", 2), b"bleibt" * 40), (inner(b"weg", 3), b"x")], 1)
        index = block([(inner(b"weg", 3), v(0) + v(len(data) - 5))])
        meta = block([])
        at = len(data)
        foot = v(at + len(index)) + v(len(meta) - 5) + v(at) + v(len(index) - 5)
        (d / "000005.ldb").write_bytes(data + index + meta + foot.ljust(40, b"\0") + struct.pack("<Q", leveldb.MAGIC))
        batch = struct.pack("<QI", 10, 2) + b"\1" + v(4) + b"baum" + v(3) + b"neu" + b"\0" + v(3) + b"weg"
        (d / "000006.log").write_bytes(struct.pack("<IHB", 0, len(batch), 1) + batch)
        self.assertEqual(leveldb.read(d), {b"baum": b"neu", b"baumhaus": b"bleibt" * 40})
        self.assertEqual(leveldb.read(d, lambda k: len(k) > 4), {b"baumhaus": b"bleibt" * 40})


class Faces(unittest.TestCase):
    def test_every_chunk_is_asked_for_once(self):
        seen = [(a, b) for part in far.pieces((8, 8), 12) for x, z, w, d in ([part] if isinstance(part[0], int) else part) for a in range(x, x + w) for b in range(z, z + d)]
        self.assertEqual(len(seen), len(set(seen)))
        self.assertTrue({(a, b) for a in range(-11, 12) for b in range(-11, 12) if a * a + b * b < 121} <= set(seen))

    def test_flat_ground_becomes_large_faces_inside_their_tiles(self):
        cls = np.zeros((96, 96, 8), np.uint8)
        cls[:, :, :3] = far.SOLID
        keep = np.zeros((96, 96), bool)
        keep[8:72, 8:72] = True
        rows, sea, _ = far.surface((cls == far.SOLID).astype(np.uint16), cls, 1, keep)
        up = rows[rows[:, 4] == 2]
        self.assertEqual((up[:, 6] * up[:, 7]).sum(), 64 * 64)  # all of the ground, nothing twice
        self.assertLess(len(up), 200)
        for k in (0, 1):
            np.testing.assert_array_equal(up[:, k] // far.TILE, (up[:, k] + up[:, 6 + k] - 1) // far.TILE)
        self.assertEqual(len(sea), 0)

    def test_a_deep_cave_ends_in_a_dark_wall(self):
        cls = np.zeros((40, 12, 20), np.uint8)
        cls[:, :, :12] = far.SOLID
        cls[4:36, 5:7, 5:8] = far.AIR      # a tunnel with one open end
        cls[2:4, 5:7, 5:] = far.AIR
        block, keep = np.where(cls == far.SOLID, 1, 0).astype(np.uint16), np.ones((40, 12), bool)
        a, b = far.surface(block, cls, 1, keep)[0], far.surface(block, cls, 1, keep, dark=7)[0]
        wall = b[b[:, 3] == 7]
        self.assertEqual((wall[:, 6] * wall[:, 7]).sum(), 2 * 3)   # as large as the tunnel
        self.assertTrue((wall[:, 5] <= 2).all())
        self.assertEqual((a[:, 6] * a[:, 7]).sum(), (b[:, 6] * b[:, 7]).sum() - 6)
        own = np.zeros((40, 12), bool)     # the end of the tunnel lies in the finely drawn part
        own[30:] = True
        c = far.surface(block, cls, 1, ~own, own, dark=7)[0]
        self.assertEqual((c[c[:, 3] == 7][:, 6:8].prod(1)).sum(), 2 * 2 * 3)

    def test_light_comes_from_above(self):
        solid = np.zeros((5, 5, 6), bool)
        solid[1:4, 1:4, 3] = True  # a roof
        solid[:, :, 0] = True
        l = far.daylight(solid, np.zeros_like(solid), 1)
        self.assertEqual((l[2, 2, 5], l[0, 0, 1]), (15, 15))
        self.assertLess(l[2, 2, 1], 15)
        self.assertGreater(l[2, 2, 1], 0)


class Sun(unittest.TestCase):
    """Speed of the game: 24000 ticks in 20 minutes; the sun is slower at noon than at the horizon."""
    @classmethod
    def setUpClass(cls):
        cls.d = node("""import { dayAt, sunAt, dayOf } from './engine/camera.js'; const at = (time, t, o) => dayAt({ time, ...o }, t);
            console.log(JSON.stringify({ back: [0, .1, .25, .5, .77, .99].map(a => sunAt(dayOf(a)) - a), noon: at(0, 0), five: at(0, 300), ten: at(0, 600), sunset: at(12000, 0), rise: at(18000, 300), still: at(.2, 60, { daylight: false }),
              keys: at([{ t: 0, time: .1 }, { t: 2, time: .2 }], 1), later: at(.1, 5, { since: 55 }), minute: at(.1, 60), night: at([{ t: 0, time: 6000 }, { t: 2, time: 18000 }], 2) }))""")

    def test_course(self):
        d = self.d
        self.assertLess(max(map(abs, d["back"])), 1e-6)
        for k, v in (("noon", 0), ("ten", .5), ("still", .2), ("keys", .15), ("night", .5)):
            self.assertAlmostEqual(d[k], v, 5, k)
        self.assertAlmostEqual(d["five"], .2155, 3)
        self.assertAlmostEqual(d["sunset"], .2155, 3)  # tick 12000: the disc still stands above the horizon
        self.assertAlmostEqual(d["rise"], .7845, 3)
        self.assertAlmostEqual(d["later"], d["minute"], 6)

    def test_server_gets_the_same_time(self):
        self.assertEqual([take.clock(v) for v in (0, .5, 13000, 6000)], [6000, 18000, 13000, 6000])
        for v in (.08, .25, .6, .8):
            self.assertAlmostEqual(node(f"import {{ dayAt }} from './engine/camera.js'; console.log(dayAt({{ time: {take.clock(v)} }}, 0))"), v, 3)


class Cull(unittest.TestCase):
    """What a view cannot show is left out; everything else stays as it was."""

    @classmethod
    def setUpClass(cls):
        cls.r = node("""import { cells, planes, inside } from './engine/cull.js'; import { mul, persp, lookAt } from './engine/mat.js';
            const F = 84, n = 3000, v = new Float32Array(n * F); let s = 7; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;
            for (let i = 0; i < n; i++) { const c = [rnd() * 200 - 100, rnd() * 60, rnd() * 200 - 100]; for (let k = 0; k < F; k += 14) { for (let a = 0; a < 3; a++) v[i * F + k + a] = c[a] + rnd(); v[i * F + k + 3] = i; } }
            const k = cells(v), P = planes(mul(persp(60, 16 / 9, .1, 300), lookAt([0, 30, 0], [50, 25, 20]))), seen = new Set(), ids = []; let wrong = 0, last = 0, gaps = 0;
            for (const c of k.cells) { if (c.from !== last) gaps++; last = c.from + c.n; let before = -1; const shown = inside(P, c.lo, c.hi);
              for (let f = c.from / 6; f < last / 6; f++) { const id = k.v[f * F + 3]; ids.push(id); if (id < before) wrong++; before = id; for (let q = 0; q < F; q++) if (k.v[f * F + q] !== v[id * F + q]) wrong++; if (shown) seen.add(id); } }
            let missed = 0; for (let i = 0; i < n; i++) for (let q = 0; q < F; q += 14) { const p = [0, 1, 2].map(a => v[i * F + q + a]); if (inside(P, p, p) && !seen.has(i)) { missed++; break; } }
            console.log(JSON.stringify({ all: new Set(ids).size, wrong, gaps, end: last, missed, seen: seen.size, small: cells(new Float32Array(F * 5)).cells }));""")

    def test_all_faces_are_kept_once_and_in_their_order(self):
        self.assertEqual((self.r["all"], self.r["wrong"], self.r["gaps"], self.r["end"]), (3000, 0, 0, 18000))

    def test_nothing_in_view_is_left_out_and_much_else_is(self):
        self.assertEqual(self.r["missed"], 0)
        self.assertLess(self.r["seen"], 1500)

    def test_small_meshes_stay_whole(self):
        self.assertIsNone(self.r["small"])


class SmallCopies(unittest.TestCase):
    def test_holes_keep_their_share_and_stay_out_of_the_colour(self):
        r = node("""import { mips } from './engine/mips.js'; const n = 32, d = new Uint8Array(n * n * 4); let s = 7; for (let i = 0; i < n * n; i++) { s = s * 48271 % 2147483647; const on = s % 100 < 70; d.set(on ? [40, 200, 60, 255] : [255, 0, 255, 0], i * 4); }
            const m = mips({ w: n, h: n, data: d }, { cut: true }), film = mips({ w: 16, h: 16 * 3, data: new Uint8Array(16 * 48 * 4).fill(9) }, { frames: 3 });
            console.log(JSON.stringify({ size: m.map(l => [l.w, l.h]), share: m.map(l => { let k = 0; for (let i = 3; i < l.data.length; i += 4) k += l.data[i] >= 128; return k / l.w / l.h; }), colour: [...m[1].data.slice(0, 3)], film: film.map(l => [l.w, l.h]), odd: mips({ w: 20, h: 20, data: new Uint8Array(1600) }).length }))""")
        self.assertEqual(r["size"], [[16, 16], [8, 8], [4, 4], [2, 2]])
        for v in r["share"][:3]:
            self.assertAlmostEqual(v, .7, delta=.13)
        np.testing.assert_allclose(r["colour"], [40, 200, 60], atol=1)
        self.assertEqual((r["film"], r["odd"]), ([[8, 24], [4, 12], [2, 6], [1, 3]], 0))


class Land:
    """Stands in for a generated world: grass at the height of the take, a red wall 64 blocks to the east."""
    numbers, missing, plan = {1: "minecraft:plains"}, 0, {"chunks": 8}

    def __init__(self):
        self.names = [{"id": f"minecraft:{n}", "states": {}} for n in ("air", "grass_block", "redstone_block", "snow")]
        self.chunks = [(x, z) for x in range(-9, 9) for z in range(-9, 9)]
        self.data = {c: {bytes([47, sy]): b"" for sy in range(2, 7)} for c in self.chunks}

    def entry(self, raw):
        return 3

    def section(self, c, sy):
        y = np.arange(16) + sy * 16
        v = np.zeros((16, 16, 16), np.uint16)
        v[:, :, y <= 63] = 1
        if c[0] == 4:
            v[:, :, (y > 63) & (y < 90)] = 2
        return [v]

    def biomes(self, c):
        return np.ones((16, 16, 24), np.int32)


def stage(ticks=80, pool=False):
    """Flat grass; a player who stands, strikes at .5 s and walks north from 1 s on."""
    size, names = [48, 6, 48], ("air", "grass_block", "stone", "water")
    vol = np.zeros((size[0], size[2], size[1]), np.uint16)
    vol[..., 0], vol[..., 1] = 2, 1
    if pool:
        vol[8:20, 8:40, 1] = 3
    track = [[0, 64, 10 - max(0, i - 20) * .2159, 180, 180, 0, 1] for i in range(ticks)]
    return {"format": 1, "version": "test", "tps": 20, "ticks": ticks, "origin": [-24, 62, -24], "size": size, "center": [0, 64, 0], "palette": [{"id": f"minecraft:{n}", "states": {}, "wet": 0} for n in names],
            "blocks": base64.b64encode(gzip.compress(vol.tobytes())).decode(), "cast": [{"n": 0, "type": "minecraft:player", "from": 0, "track": track, "traits": [[0, {"equipment": {"mainhand": "minecraft:diamond_sword"}}]]}],
            "events": [{"t": 10, "type": "swing", "n": 0}], "notes": [], "time": .1, "weather": "clear"}


class Pictures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.was, far.CACHE = far.CACHE, TMP / "fern"
        far.CACHE.mkdir()
        t, key = stage(), "0123456789abcdef"
        cls.head, body = far.cut(Land(), t["origin"], t["size"], t["center"], 8)
        far.write(far.CACHE / f"{key}.bin", cls.head, body)
        cls.app = App().start()
        root = TMP / "leer"
        root.mkdir()
        (root / "manifest.json").write_text(json.dumps({"format_version": 2, "header": {"name": "t", "uuid": "0b7c8f52-6a80-4b0a-9a55-6b8f5f0a1d01", "version": [1, 0, 0], "min_engine_version": [1, 21, 0]}, "modules": [{"type": "resources", "uuid": "0b7c8f52-6a80-4b0a-9a55-6b8f5f0a1d02", "version": [1, 0, 0]}]}))
        s, wide = cls.app.add(root), {"url": f"/far/{key}.bin", "chunks": 8}
        east = {"take": t, "mode": "vv", "clouds": False, "camera": {"pos": [0, 6, 0], "at": [60, 10, 0], "fov": 60}}
        eyes = lambda k, **o: {"take": t, "far": wide, "mode": "vv", "clouds": False, "camera": {"player": k, **o}}  # noqa: E731
        jobs = [{"name": n, "spec": spec, "w": 320, "h": 180, "t": at, "out": str(TMP / f"{n}.png")} for n, spec, at in (
            ("nah", east, 0), ("weit", {**east, "far": wide}, 0), ("ich", eyes("first"), 0), ("schlag", eyes("first"), .6), ("geht", eyes("first", bob=False), 2.5), ("dritte", eyes("third"), 0), ("vorn", eyes("front"), 2.5))]
        sea = {**eyes("third"), "take": stage(pool=True), "daylight": False}  # more than one picture: what the one before left bound must not disturb the water
        jobs.append({"name": "see", "spec": sea, "w": 320, "h": 180, "duration": .4, "fps": 10, "out": str(TMP / "see.mp4")})
        cls.r = {r["name"]: r for r in film.render(cls.app, s, jobs, say=lambda *_: None)}
        cls.p = {n: np.asarray(Image.open(TMP / f"{n}.png").convert("RGB")).astype(int) for n, r in cls.r.items() if r["ok"] and n != "see"}

    @classmethod
    def tearDownClass(cls):
        cls.app.stop()
        far.CACHE = cls.was

    def test_all_were_drawn(self):
        self.assertEqual([n for n, r in self.r.items() if not r["ok"]], [], self.r)

    def test_the_part_of_the_take_is_left_out(self):
        self.assertEqual(self.head["parts"]["heights"]["side"], 128)
        self.assertGreater(self.head["parts"]["faces"]["count"], 100)
        self.assertEqual(self.head["biomes"], ["minecraft:plains"])

    def test_land_beyond_the_take(self):
        red = lambda a: ((a[..., 0] > a[..., 1] * 2) & (a[..., 0] > 60)).sum()  # noqa: E731
        self.assertEqual(red(self.p["nah"]), 0)
        self.assertGreater(red(self.p["weit"]), 3000)

    def test_views_of_the_player(self):
        shirt = lambda a: ((a[..., 2] > a[..., 0] + 70) & (a[..., 1] > a[..., 0] + 50) & (abs(a[..., 1] - a[..., 2]) < 40))  # noqa: E731
        blade = lambda n: shirt(self.p[n])[60:, 200:].sum()  # noqa: E731
        self.assertGreater(blade("ich"), 300)
        self.assertGreater(blade("geht"), 300)
        self.assertLess(blade("schlag"), blade("ich") * .8)  # the sword is on its way
        self.assertLess(shirt(self.p["ich"])[60:, :160].sum(), 20)  # nobody stands in his own way
        for n in ("dritte", "vorn"):
            y, x = np.nonzero(shirt(self.p[n])[40:, 110:210])
            self.assertGreater(len(x), 150, n)
            self.assertLess(abs(x.mean() - 50), 14, n)

    def test_walking_bob(self):
        r = node("""import { cameraAt } from './engine/camera.js'; const p = { eye: [0, 65.62, 0], yaw: 180, pitch: 0, way: .5, bob: .1, fov: 1.15 }, at = (camera, o) => cameraAt({ camera }, 0, { center: [0, 0, 0], radius: 9, hero: () => ({ ...p, ...o }) });
            console.log(JSON.stringify([at({ player: 'first' }), at({ player: 'first' }, { bob: 0, fov: 1 }), at({ player: 'third' }, { bob: 0 }), at({ player: 'first', bob: false, widen: false })]))""")
        self.assertAlmostEqual(r[0]["fov"], 66 * 1.15, 5)
        self.assertAlmostEqual(abs(r[0]["pos"][0]), .05, 3)  # half a step: farthest to the side
        self.assertEqual((r[1]["pos"], r[1]["fov"], r[3]["pos"], r[3]["fov"]), ([0, 65.62, 0], 66, [0, 65.62, 0], 66))
        self.assertAlmostEqual(r[2]["pos"][2], 4, 5)  # looks north, so the camera stands to the south


if __name__ == "__main__":
    unittest.main()
