import json, shutil, pathlib, sys
root = pathlib.Path("/home/claude/pvpkit")
t = root / "test/bench_build"
shutil.rmtree(t, ignore_errors=True)
shutil.copytree(root / "src", t)
shutil.copy(root / "test/bench.js", t / "BP/scripts/main.js")
mf = t / "BP/manifest.json"
d = json.loads(mf.read_text())
d["dependencies"] = [x for x in d["dependencies"] if x.get("module_name") != "@minecraft/server-ui"]
mf.write_text(json.dumps(d))
sys.path.insert(0, "/root/.claude/skills/synced/4141f472-1f7a-436b-9ee3-469013178551_143e9773-284c-4847-8a15-396eb3b4575d/minecraft-building/scripts/packlab/py")
from packlab import bds
log = open(root / "test/bench.log", "w")
r = bds.run([str(t / "BP")], [str(t / "RP")], commands=["scriptevent pvpkit:bench"], seconds=900, until="TEST ENDE",
            command_delay=3, log_cb=lambda l: (log.write(l + "\n"), log.flush()))
print([l[-160:] for l in r["raw_stdout"].splitlines() if "TEST" in l or "ERROR" in l][:30], r["duration"])
