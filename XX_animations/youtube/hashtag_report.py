#!/usr/bin/env python3
"""Hashtag experiment report (owner wish 30.11.): average views per hashtag set for the episodes >= 106.

  python hashtag_report.py            # needs ZERNIO_API_KEY (youtube/.env); matches published videos to plan.csv by title

Sets are defined in make_plan.py (HASHTAG_SETS, chosen by episode number mod 3); older episodes are listed as 'old'.
"""
import csv
import collections
import pathlib
import statistics

from daily import account, videos
from make_plan import HASHTAG_SETS, MC, hashtags  # noqa: F401  (importing make_plan also rewrites plan.csv, harmless)

HERE = pathlib.Path(__file__).resolve().parent
rows = {r["title"].strip().lower()[:70]: r for r in csv.DictReader(open(HERE / "plan.csv", encoding="utf-8"))}
by = collections.defaultdict(list)
for v in videos(account()):
    r = rows.get(v["title"].strip().lower()[:70])
    if not r:
        continue
    ep = r["episode"]
    if int(ep.split("_")[0]) < 106:
        continue
    by[(r["category"], hashtags(ep, r["category"]))].append((v["views"], v["likes"], v["comments"], ep))
for (cat, tags), vs in sorted(by.items()):
    views = [x[0] for x in vs]
    print(f"{'MC  ' if cat == MC else 'MATH'}  {tags:60s} n={len(vs):2d}  median views {statistics.median(views):7.0f}  mean likes {statistics.mean(x[1] for x in vs):5.1f}")
