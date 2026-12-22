#!/usr/bin/env python3
"""Stand-in for bedrock_server. A file fake_mode.txt in a behavior pack selects the behaviour:
ok (default), clean, crash, nostart, hang."""
import json
import os
import pathlib
import socket
import sys
import time


def log(level, text):
    print(f"[2026-12-22 10:00:00:123 {level}] {text}", flush=True)


props = dict(line.split("=", 1) for line in
             pathlib.Path("server.properties").read_text().splitlines() if "=" in line)
world = pathlib.Path("worlds", props["level-name"])
bp = json.loads((world / "world_behavior_packs.json").read_text())
rp = json.loads((world / "world_resource_packs.json").read_text())
marks = list(pathlib.Path("development_behavior_packs").glob("*/fake_mode.txt"))
mode = marks[0].read_text().strip() if marks else "ok"

print("NO LOG FILE! - [2026-12-22 10:00:00:000 INFO] Starting Server", flush=True)
log("INFO", "Version: 1.99.0.1")
log("INFO", f"Packs: bp={len(bp)} rp={len(rp)} level.dat={(world / 'level.dat').stat().st_size > 8}")
log("INFO", "Env: " + ",".join(sorted(os.environ)))
log("INFO", "Interfaces: " + ",".join(name for _, name in socket.if_nameindex()))
with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
    s.bind(("127.0.0.1", int(props["server-port"])))
if mode == "nostart":
    time.sleep(60)
if mode != "clean":
    log("ERROR", "[Json] blocks/broken.json | unexpected token")
    log("ERROR", "[Scripting] TypeError: cannot read property 'x' of undefined\n"
                 "    at run (main.js:3)\n    at <anonymous> (main.js:9)\n")
    pathlib.Path("ContentLog__fake.txt").write_text(
        "10:00:00[Json][error]-Fake Pack | blocks/broken.json | unexpected token\n"
        "10:00:00[Texture][warning]-Fake Pack | textures/a.png | missing texture\n")
log("INFO", "Server started.")
if mode == "crash":
    sys.exit(139)
for line in sys.stdin:
    command = line.strip()
    if command == "stop":
        if mode == "hang":
            time.sleep(60)
        log("INFO", "Server stop requested.")
        break
    log("INFO", f"Command: {command}")
