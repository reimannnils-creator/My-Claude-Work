#!/usr/bin/env python3
"""Price line for the previous message, e.g.  [ input: 0,038€ ; output: 0,023€ ; price: **0,061€** ]

Reads the per-turn log written by stop_usage_log.py. As a UserPromptSubmit hook it hands the line to
Claude as extra context, so it is available at the start of every reply without an extra tool call.
By hand:  python3 price_line.py --plain [session_id]

input = uncached input + cache reads + cache writes, output = output tokens (thinking included).
Prices are USD per million tokens, calibrated so that they reproduce the totals of `/usage` for
claude-sonnet-5-5 (cache reads come out at $0.10 there, not at the $0.20 of the public price list).
The exchange rate is an assumption, set USD_TO_EUR to change it.
"""
import csv
import json
import os
import sys
from pathlib import Path

LOG_DIR = Path(os.environ.get("TOKEN_STATUSLINE_DIR", Path.home() / ".claude" / "token-statusline"))
USD_PER_MTOK = {"in": 2.00, "cache_read": 0.10, "cache_write": 4.00, "out": 10.00}
USD_TO_EUR = float(os.environ.get("USD_TO_EUR", "0.92"))
# Weekly limit of the plan in API-equivalent dollars. Anthropic publishes no figure for Max 5x. Measured by
# wokey.ai for the week of 2026-10-12: Pro $170, Max 20x $1,643 (+-7%); Max 5x unpublished. $575 interpolates
# between them (weekly value grows roughly with plan size^0.76), the plausible range is $410 to $850.
# Calibrate with your own usage page: WEEKLY_LIMIT_USD = (cost of a stretch of messages) / (percent it moved / 100).
WEEKLY_LIMIT_USD = float(os.environ.get("WEEKLY_LIMIT_USD", "575"))
DECIMALS = 3


def euro(usd):
    return f"{usd * USD_TO_EUR:.{DECIMALS}f}".replace(".", ",") + "€"


def last_turn_row(session_id):
    logs = [LOG_DIR / f"{session_id}.turns.csv"] if session_id else sorted(LOG_DIR.glob("*.turns.csv"), key=lambda p: p.stat().st_mtime)
    if not logs or not logs[-1].exists():
        return None
    rows = {}
    with logs[-1].open() as fh:
        for row in csv.DictReader(fh):
            rows[row["turn_started"]] = row  # a later row of the same turn is the more complete one
    return list(rows.values())[-1] if rows else None


def price_line(session_id=None):
    row = last_turn_row(session_id)
    if row is None:
        return "[ input: –€ ; output: –€ ; price: **–€** ; **≈–% des Wochenlimits** ]"
    m = 1e6
    input_usd = (int(row["in"]) * USD_PER_MTOK["in"] + int(row["cache_read"]) * USD_PER_MTOK["cache_read"]
                 + int(row["cache_write"]) * USD_PER_MTOK["cache_write"]) / m
    output_usd = int(row["out"]) * USD_PER_MTOK["out"] / m
    total_usd = input_usd + output_usd
    week = f"{total_usd / WEEKLY_LIMIT_USD * 100:.{DECIMALS}f}".replace(".", ",")
    return f"[ input: {euro(input_usd)} ; output: {euro(output_usd)} ; price: **{euro(total_usd)}** ; **≈{week}% des Wochenlimits** ]"


def main():
    args = [a for a in sys.argv[1:] if a != "--plain"]
    if "--plain" in sys.argv or sys.stdin.isatty():
        print(price_line(args[0] if args else None))
        return 0
    try:
        session_id = json.load(sys.stdin).get("session_id")
    except ValueError:
        session_id = None
    line = price_line(session_id)
    note = ("The user asked for a price line at the very start of every reply. Begin your reply with exactly this line, "
            f"then continue as usual: {line}")
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": note}}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        sys.exit(0)
