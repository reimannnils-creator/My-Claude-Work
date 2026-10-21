#!/usr/bin/env python3
"""Claude Code Stop hook: silently log the token usage of the turn that just finished.

The hook gets the session JSON on stdin (session_id, transcript_path, ...). The transcript is a
JSONL file with one `usage` object per API response. A turn starts at the last user prompt, so this
script sums every assistant response after it, counting each message id once (a response is written
once per content block). Nothing is printed and the exit code is always 0, so it never blocks Stop.

    python3 stop_usage_log.py --report [session_id]   # table of all logged turns

Note: the transcript format is internal to Claude Code and the sums are close to, but not identical
with, what `/usage` shows. Use `/usage` for the billed total and this log for the split per turn.
"""
import csv
import json
import os
import sys
from datetime import datetime
from pathlib import Path

LOG_DIR = Path(os.environ.get("TOKEN_STATUSLINE_DIR", Path.home() / ".claude" / "token-statusline"))
HEAD = ["logged_at", "turn_started", "calls", "in", "cache_read", "cache_write", "out", "thinking", "models"]


def fmt(n):
    n = int(n)
    if n >= 1_000_000:
        return f"{n / 1_000_000:.2f}m"
    if n >= 1000:
        return f"{n / 1000:.1f}k"
    return str(n)


def is_prompt(entry):
    """A user entry that carries text (not only tool results) starts a new turn.

    Meta entries (hook feedback, skill loads, command caveats) and local command output such as
    /usage are not prompts, so they must not split a turn."""
    if entry.get("type") != "user" or entry.get("isSidechain") or entry.get("isMeta"):
        return False
    content = (entry.get("message") or {}).get("content")
    texts = [content] if isinstance(content, str) else [
        b.get("text", "") for b in content or [] if isinstance(b, dict) and b.get("type") == "text"]
    texts = [t for t in texts if t.strip() and not t.lstrip().startswith(("<command-name>", "<local-command"))]
    return bool(texts)


def last_turn(transcript):
    entries = []
    with open(transcript) as fh:
        for line in fh:
            try:
                entries.append(json.loads(line))
            except ValueError:
                continue
    start = max((i for i, e in enumerate(entries) if is_prompt(e)), default=-1)
    best = {}
    for e in entries[start + 1:]:
        if e.get("type") != "assistant" or e.get("isSidechain"):
            continue
        msg = e.get("message") or {}
        usage = msg.get("usage") or {}
        key = msg.get("id") or e.get("uuid")
        if key not in best or usage.get("output_tokens", 0) >= best[key][1].get("output_tokens", 0):
            best[key] = (msg.get("model"), usage)
    started = entries[start].get("timestamp", "") if start >= 0 else ""
    tot = dict(calls=len(best), i=0, cr=0, cw=0, o=0, t=0)
    models = set()
    for model, u in best.values():
        tot["i"] += u.get("input_tokens", 0)
        tot["cr"] += u.get("cache_read_input_tokens", 0)
        tot["cw"] += u.get("cache_creation_input_tokens", 0)
        tot["o"] += u.get("output_tokens", 0)
        tot["t"] += (u.get("output_tokens_details") or {}).get("thinking_tokens", 0)
        if model:
            models.add(model)
    return started, tot, sorted(models)


def log_turn():
    data = json.load(sys.stdin)
    transcript = data.get("transcript_path")
    if not transcript or not os.path.exists(transcript):
        return
    started, t, models = last_turn(transcript)
    if not t["calls"]:
        return
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    path = LOG_DIR / f"{data.get('session_id', 'unknown')}.turns.csv"
    new = not path.exists()
    with path.open("a", newline="") as fh:
        w = csv.writer(fh)
        if new:
            w.writerow(HEAD)
        w.writerow([datetime.now().isoformat(timespec="seconds"), started, t["calls"], t["i"], t["cr"], t["cw"], t["o"], t["t"], "+".join(models)])


def report(session_id=None):
    logs = sorted(LOG_DIR.glob("*.turns.csv"), key=lambda p: p.stat().st_mtime)
    if session_id:
        logs = [LOG_DIR / f"{session_id}.turns.csv"]
    if not logs or not logs[-1].exists():
        print(f"Kein Log in {LOG_DIR}")
        return 1
    print(f"Session {logs[-1].name.removesuffix('.turns.csv')}")
    print(f"{'Turn gestartet':20} {'Calls':>5} {'in':>7} {'cache-r':>9} {'cache-w':>9} {'out':>8} {'think':>8}")
    tot = [0] * 6
    with logs[-1].open() as fh:
        for r in csv.DictReader(fh):
            vals = [int(r[k]) for k in ("calls", "in", "cache_read", "cache_write", "out", "thinking")]
            tot = [a + b for a, b in zip(tot, vals)]
            print(f"{r['turn_started'][:19]:20} {vals[0]:>5} {fmt(vals[1]):>7} {fmt(vals[2]):>9} {fmt(vals[3]):>9} {fmt(vals[4]):>8} {fmt(vals[5]):>8}")
    print(f"{'Summe':20} {tot[0]:>5} {fmt(tot[1]):>7} {fmt(tot[2]):>9} {fmt(tot[3]):>9} {fmt(tot[4]):>8} {fmt(tot[5]):>8}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--report":
        sys.exit(report(sys.argv[2] if len(sys.argv) > 2 else None))
    try:
        log_turn()
    except Exception:
        pass
    sys.exit(0)
