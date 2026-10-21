#!/usr/bin/env python3
"""Claude Code status line that shows token usage per API call, per turn and per session.

Claude Code runs this script after every assistant message and pipes the session JSON to stdin.
`context_window.current_usage` holds the exact token counts of the last API call, and
`cost.total_cost_usd` is the running session cost. The script sums the calls of one prompt
(`prompt_id`) into a turn and appends every call to a CSV, so you can look at it later:

    python3 token_statusline.py --report [session_id]

Settings (user or project settings.json):

    {"statusLine": {"type": "command", "command": "python3 /path/to/token_statusline.py"}}

Labels: in = uncached input, cr = cache read, cw = cache write, out = output.
"""
import csv
import json
import os
import sys
from datetime import datetime
from pathlib import Path

STATE_DIR = Path(os.environ.get("TOKEN_STATUSLINE_DIR", Path.home() / ".claude" / "token-statusline"))
FIELDS = ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens")
CSV_HEAD = ["time", "prompt_id", "in", "cr", "cw", "out", "cost_delta_usd", "cost_total_usd"]


def fmt(n):
    n = int(n)
    if n >= 1_000_000:
        return f"{n / 1_000_000:.2f}m"
    if n >= 1000:
        return f"{n / 1000:.1f}k"
    return str(n)


def load_state(path):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return {}


def record(data, usage):
    """Add the call to the turn totals and the CSV log. Returns (turn, is_new_call)."""
    sid = data.get("session_id") or "unknown"
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    state_path = STATE_DIR / f"{sid}.json"
    state = load_state(state_path)

    cost_total = float(data.get("cost", {}).get("total_cost_usd") or 0)
    api_ms = data.get("cost", {}).get("total_api_duration_ms") or 0
    counts = [int(usage.get(f) or 0) for f in FIELDS]
    # The script also runs on mode switches and timers, so identical snapshots must not be counted twice
    sig = [counts, api_ms, round(cost_total, 6)]
    if state.get("sig") == sig:
        return state.get("turn", {}), False

    prompt_id = data.get("prompt_id") or ""
    turn = state.get("turn", {})
    if turn.get("prompt_id") != prompt_id:
        turn = {"prompt_id": prompt_id, "calls": 0, "tokens": [0, 0, 0, 0], "cost": 0.0}
    last_cost = state.get("last_cost")
    delta = cost_total - last_cost if last_cost is not None and cost_total >= last_cost else cost_total
    turn["calls"] += 1
    turn["tokens"] = [a + b for a, b in zip(turn["tokens"], counts)]
    turn["cost"] += delta

    state.update(sig=sig, turn=turn, last_cost=cost_total)
    state_path.write_text(json.dumps(state))

    log = STATE_DIR / f"{sid}.csv"
    new_file = not log.exists()
    with log.open("a", newline="") as fh:
        w = csv.writer(fh)
        if new_file:
            w.writerow(CSV_HEAD)
        w.writerow([datetime.now().isoformat(timespec="seconds"), prompt_id, *counts, f"{delta:.6f}", f"{cost_total:.6f}"])
    return turn, True


def status_line(data):
    model = (data.get("model") or {}).get("display_name", "?")
    cw = data.get("context_window") or {}
    cost_total = float((data.get("cost") or {}).get("total_cost_usd") or 0)
    parts = [model]
    if cw.get("used_percentage") is not None:
        parts.append(f"Ctx {cw['used_percentage']}%")
    usage = cw.get("current_usage")
    if usage:
        i, cr, cwr, o = (int(usage.get(f) or 0) for f in FIELDS)
        parts.append(f"Call in {fmt(i)} cr {fmt(cr)} cw {fmt(cwr)} out {fmt(o)}")
        try:
            turn, _ = record(data, usage)
            t = turn["tokens"]
            parts.append(f"Turn({turn['calls']}) in {fmt(t[0])} cr {fmt(t[1])} cw {fmt(t[2])} out {fmt(t[3])} ${turn['cost']:.3f}")
        except OSError as exc:
            parts.append(f"log: {exc.strerror}")
    parts.append(f"Σ ${cost_total:.2f}")
    return " │ ".join(parts)


def report(session_id=None):
    logs = sorted(STATE_DIR.glob("*.csv"), key=lambda p: p.stat().st_mtime)
    if session_id:
        logs = [STATE_DIR / f"{session_id}.csv"]
    if not logs or not logs[-1].exists():
        print(f"Kein Log in {STATE_DIR}")
        return 1
    path = logs[-1]
    turns = {}
    with path.open() as fh:
        for row in csv.DictReader(fh):
            t = turns.setdefault(row["prompt_id"] or "-", {"calls": 0, "in": 0, "cr": 0, "cw": 0, "out": 0, "cost": 0.0, "time": row["time"]})
            t["calls"] += 1
            for k in ("in", "cr", "cw", "out"):
                t[k] += int(row[k])
            t["cost"] += float(row["cost_delta_usd"])
    print(f"Session {path.stem}")
    print(f"{'Zeit':19}  {'Prompt':8}  {'Calls':>5}  {'in':>8}  {'cache-r':>9}  {'cache-w':>9}  {'out':>8}  {'USD':>7}")
    tot = dict.fromkeys(("calls", "in", "cr", "cw", "out", "cost"), 0)
    for pid, t in turns.items():
        print(f"{t['time']:19}  {pid[:8]:8}  {t['calls']:>5}  {fmt(t['in']):>8}  {fmt(t['cr']):>9}  {fmt(t['cw']):>9}  {fmt(t['out']):>8}  {t['cost']:>7.3f}")
        for k in tot:
            tot[k] += t[k]
    print(f"{'Summe':19}  {'':8}  {tot['calls']:>5}  {fmt(tot['in']):>8}  {fmt(tot['cr']):>9}  {fmt(tot['cw']):>9}  {fmt(tot['out']):>8}  {tot['cost']:>7.3f}")
    return 0


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--report":
        return report(sys.argv[2] if len(sys.argv) > 2 else None)
    try:
        data = json.load(sys.stdin)
    except ValueError:
        print("statusline: ungültige Eingabe")
        return 0
    print(status_line(data))
    return 0


if __name__ == "__main__":
    sys.exit(main())
