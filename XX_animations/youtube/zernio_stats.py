#!/usr/bin/env python3
"""Prints a statistics report of the YouTube channel connected in Zernio (needs ZERNIO_API_KEY, see zernio_upload.py).

  python zernio_stats.py                 # channel totals, last-30-day insights, table of all videos sorted by views
  python zernio_stats.py --comments 5    # additionally the newest comments of the 5 most commented videos
  python zernio_stats.py --json          # raw numbers as JSON
Data: GET /v1/accounts, /v1/analytics/youtube/channel-insights (2-3 days delay), /v1/analytics (per video views, likes, comments, engagement), /v1/inbox/comments/{id}.
"""
import argparse
import datetime as dt
import json
import sys

from zernio_upload import call


def title(content):
    t = (content or "").split("\n")[0].strip()
    return t[:60] + ("..." if len(t) > 60 else "")


def collect():
    acc = next(a for a in call("GET", "/accounts")["accounts"] if a["platform"] == "youtube" and a["username"] == "xx_animations")
    aid, pd = acc["_id"], acc.get("metadata", {}).get("profileData", {})
    ins = call("GET", f"/analytics/youtube/channel-insights?accountId={aid}")
    posts = call("GET", f"/analytics?accountId={aid}&platform=youtube&limit=100&view=full&sortBy=views&order=desc")
    rows = []
    for p in posts.get("posts", []):
        a = p.get("analytics", {})
        rows.append({"id": (p.get("platforms") or [{}])[0].get("platformPostId"), "title": title(p.get("content")), "published": (p.get("publishedAt") or "")[:10],
                     "views": a.get("views", 0), "likes": a.get("likes", 0), "comments": a.get("comments", 0), "seconds": a.get("videoDurationSeconds"),
                     "engagement": a.get("engagementRate"), "url": p.get("platformPostUrl")})
    return {"account": acc, "followers": acc.get("metadata", {}).get("profileData", {}).get("followersCount"), "channel": pd, "insights": ins, "videos": rows}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--comments", type=int, default=0); ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    d = collect()
    if args.json:
        return print(json.dumps({k: v for k, v in d.items() if k != "account"}, indent=1))
    m, v = d["insights"].get("metrics", {}), d["videos"]
    g = lambda k: m.get(k, {}).get("total", 0)   # noqa: E731
    print(f"Channel {d['account'].get('displayName')} (@{d['account'].get('username')}): {d['followers']} subscribers, {d['channel'].get('extraData', {}).get('totalViews')} total views, {d['channel'].get('extraData', {}).get('videoCount')} videos")
    r = d["insights"].get("dateRange", {})
    print(f"Last 30 days ({r.get('since')} .. {r.get('until')}): {g('views')} views, {g('estimatedMinutesWatched') / 60:.0f} h watch time, +{g('subscribersGained')} / -{g('subscribersLost')} subscribers")
    print(f"\n{'#':>2} {'views':>6} {'likes':>5} {'comm':>4} {'sec':>4} {'eng%':>5}  {'date':10}  title")
    for i, x in enumerate(v, 1):
        print(f"{i:>2} {x['views']:>6} {x['likes']:>5} {x['comments']:>4} {x['seconds'] or '':>4} {x['engagement'] or '':>5}  {x['published']:10}  {x['title']}")
    print(f"\nTotal over {len(v)} videos: {sum(x['views'] for x in v)} views, {sum(x['likes'] for x in v)} likes, {sum(x['comments'] for x in v)} comments")
    for x in sorted(v, key=lambda y: -y["comments"])[: args.comments]:
        print(f"\n-- {x['title']} ({x['comments']} comments)")
        res = call("GET", f"/inbox/comments/{x['id']}?accountId={d['account']['_id']}&limit=25")
        for c in res.get("data", res.get("comments", [])):
            print(f"   {c.get('from', {}).get('name') or c.get('author') or '?'}: {c.get('message') or c.get('text')}")


if __name__ == "__main__":
    main()
