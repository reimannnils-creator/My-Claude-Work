#!/usr/bin/env python3
"""Goal tracker (owner goal 30.11.2026): 660 subscribers and 1,000,000 total views by 31.12.2026 (Europe/Berlin).

  python goal_tracker.py            # prints progress, needed per day, 7-day trend, and appends a snapshot to goal_history.json

Run it once a day (the 'do this day' routine) and put the line into WEEK_LOG.md.
"""
import datetime as dt
import json
import pathlib
from zoneinfo import ZoneInfo

from daily import account

HERE = pathlib.Path(__file__).resolve().parent
HIST = HERE / "goal_history.json"
GOAL_SUBS, GOAL_VIEWS = 660, 1_000_000
END = dt.datetime(2026, 12, 31, 23, 59, tzinfo=ZoneInfo("Europe/Berlin"))

pd = account()["metadata"]["profileData"]
subs, views = pd.get("followersCount"), pd.get("extraData", {}).get("totalViews")
now = dt.datetime.now(ZoneInfo("Europe/Berlin"))
days = max(0.5, (END - now).total_seconds() / 86400)
hist = json.loads(HIST.read_text()) if HIST.exists() else []
hist.append({"t": now.isoformat(timespec="minutes"), "subs": subs, "views": views})
HIST.write_text(json.dumps(hist, indent=1))

def trend(key):
    past = [h for h in hist if (now - dt.datetime.fromisoformat(h["t"])).total_seconds() >= 6 * 86400]
    if not past:
        return None
    h = past[-1]
    return (hist[-1][key] - h[key]) / max(1.0, (now - dt.datetime.fromisoformat(h["t"])).total_seconds() / 86400)

print(f"{now:%a %d.%m. %H:%M}  {days:.1f} days left")
for name, cur, goal, key in [("subscribers", subs, GOAL_SUBS, "subs"), ("total views", views, GOAL_VIEWS, "views")]:
    need = (goal - cur) / days
    tr = trend(key)
    proj = cur + tr * days if tr is not None else None
    print(f"{name:12s} {cur:>9,}  / {goal:,}  ({100 * cur / goal:5.1f} %)  needed {need:>9,.0f}/day" + (f"  7-day trend {tr:,.0f}/day -> projection {proj:,.0f}" if tr is not None else "  (trend after 7 days of snapshots)"))
