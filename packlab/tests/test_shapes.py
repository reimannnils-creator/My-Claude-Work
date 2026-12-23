"""Measures block shapes in Mojang's official server and compares PackLab's shapes with them.

Skipped when the server is not installed (packlab setup --accept-eula)."""
import itertools, json, re, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import bds  # noqa: E402

CARD, WALL = "minecraft:cardinal_direction", "wall_connection_type_"
CARDS, BOOL = ("south", "west", "north", "east"), (False, True)


def jobs():
    out = []

    def every(name, **states):
        keys = [k.replace("__", ":") for k in states]
        out.extend([f"minecraft:{name}", dict(zip(keys, v))] for v in itertools.product(*states.values()))

    def beside(name, states, *near):
        out.append([f"minecraft:{name}", states, [[*n[:3], f"minecraft:{n[3]}", *n[4:]] for n in near]])
    card = {"minecraft__cardinal_direction": CARDS}
    every("oak_stairs", weirdo_direction=range(4), upside_down_bit=BOOL)
    every("oak_slab", minecraft__vertical_half=("bottom", "top"))
    every("trapdoor", direction=range(4), open_bit=BOOL, upside_down_bit=BOOL)
    every("stone_button", facing_direction=range(6))
    every("snow_layer", height=range(8))
    every("cake", bite_counter=range(7))
    every("cocoa", direction=range(4), age=range(3))
    # not listed: blocks whose thin extras (saw blade, plants, flames) are missing from the engine's outline
    for n in ("oak_shelf", "anvil", "chest", "lectern", "dried_ghast"):
        every(n, **card)
    every("torch", torch_facing_direction=("west", "east", "north", "south", "top"))
    for n in ("wall_sign", "hopper"):
        every(n, facing_direction=range(2, 6))
    for n in ("lightning_rod", "end_rod"):
        every(n, facing_direction=range(6))
    every("grindstone", attachment=("standing", "hanging", "side"), direction=range(4))
    every("bell", attachment=("hanging", "side", "multiple"), direction=range(4))
    every("vine", vine_direction_bits=(1, 2, 4, 8, 5))
    every("glow_lichen", multi_face_direction_bits=(1, 2, 4, 8, 16, 32))
    every("iron_chain", pillar_axis="xyz")
    every("tripwire_hook", direction=range(4))
    every("candle", candles=range(4))
    for n in "stone_pressure_plate composter daylight_detector sniffer_egg heavy_core white_carpet farmland grass_path cactus flower_pot waterlily cauldron dragon_egg scaffolding azalea glass_pane iron_bars".split():
        every(n)
    for c, o, h in itertools.product(CARDS, BOOL, BOOL):  # a door needs both halves
        q = {CARD: c, "open_bit": o, "door_hinge_bit": h}
        beside("wooden_door", {**q, "upper_block_bit": False}, (0, 1, 0, "wooden_door", {**q, "upper_block_bit": True}), (0, -1, 0, "stone"))
    for t in ("oak_fence", "nether_brick_fence", "glass_pane", "iron_bars", "cobblestone_wall"):
        for n in "stone glass oak_leaves oak_fence nether_brick_fence cobblestone_wall glass_pane iron_bars oak_slab pumpkin melon_block barrier ice chest oak_log trapdoor furnace white_shulker_box farmland piston beacon".split():
            beside(t, {}, (1, 0, 0, n))
        for c in CARDS[:2]:
            beside(t, {}, (1, 0, 0, "fence_gate", {CARD: c}))
        for w in range(4):
            beside(t, {}, (1, 0, 0, "oak_stairs", {"weirdo_direction": w}))
    around = ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1))
    for d, n, e in itertools.product(range(4), around, range(4)):
        beside("oak_stairs", {"weirdo_direction": d}, (*n, "oak_stairs", {"weirdo_direction": e}))
    for sel, up in itertools.product(((0,), (0, 1), (2, 3), (0, 2), (0, 1, 2), (0, 1, 2, 3)), (None, "stone", "cobblestone_wall", "torch")):
        beside("cobblestone_wall", {}, *[(*around[i], "cobblestone_wall") for i in sel], *([(0, 1, 0, up)] if up else []))
    return out


@unittest.skipUnless(bds.installed_dir(), "offizieller Server nicht installiert")
class Shapes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.jobs = jobs()
        tmp = Path(tempfile.mkdtemp(prefix="packlab-shapes-"))
        cls.addClassCleanup(shutil.rmtree, tmp, True)
        shutil.copytree(ROOT / "tests/shapes_bp", tmp / "bp")
        (tmp / "bp/scripts/jobs.js").write_text("export const JOBS = " + json.dumps(cls.jobs), "utf-8")
        r = bds.run([tmp / "bp"], [], commands=["gamerule randomtickspeed 0", "tickingarea add 0 0 0 47 0 47 m"], seconds=90, until="FORM-FERTIG")
        found = (json.loads(m[1]) for m in re.finditer(r"FORM (\{.*\})", r["raw_stdout"]))
        cls.measured = {x["i"]: x for x in found}
        p = subprocess.run(["node", str(ROOT / "tests/shapes.mjs")], input=json.dumps({"jobs": cls.jobs, "measured": cls.measured}), text=True, capture_output=True, check=True)
        cls.rows = [json.loads(x) for x in p.stdout.splitlines()]

    def test_everything_was_measured(self):
        self.assertEqual(len(self.measured), len(self.jobs))
        self.assertEqual([x for x in self.rows if x.get("error")], [])

    def test_neighbours_were_still_there_when_measured(self):
        # dry farmland turns into dirt by itself, and a block beside dirt connects differently
        lost = [(j[0], want, self.measured[i]["near"]) for i, j in enumerate(self.jobs) if len(j) > 2 and (want := [n[3] for n in j[2]]) != self.measured[i]["near"]]
        self.assertEqual(lost, [])

    def test_states_from_neighbours_match_the_engine(self):
        checked = [x for x in self.rows if x.get("around")]
        self.assertGreater(len(checked), 200)
        self.assertEqual([(x["name"], x["states"], x["around"], x["state"]) for x in checked if x["state"]], [])

    def test_shapes_match_the_engine(self):
        # inner corners: the engine leaves the extra quarter out of its outline, although it draws it
        bad = [x for x in self.rows if not x.get("cube") and x["score"] < .985 and x["off"] > 1.6 and not (x["name"] == "oak_stairs" and x.get("around"))]
        self.assertEqual([(x["name"], x["states"], x.get("around"), x["score"], x["off"]) for x in bad], [])


if __name__ == "__main__":
    unittest.main()
