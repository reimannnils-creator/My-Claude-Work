#!/usr/bin/env python3
"""Daily routine helper for the week plan (WEEKPLAN.md), through Zernio (needs ZERNIO_API_KEY or youtube/.env).

  python daily.py report                 # subscribers, views, the newest videos, all comments that are new since the last run (seen_comments.json)
  python daily.py report --all           # every comment again
  python daily.py reply <videoId> <commentId> "text"     # answer one comment as the channel (POST /v1/inbox/comments/{postId})
  python daily.py scheduled              # posts that are scheduled in Zernio (to avoid double uploads)

Channel insights (30 days) are only available after 09:00 Berlin (Google quota); this script does not need them.
"""
import argparse
import json
import pathlib
import sys
import time

from zernio_upload import call

HERE = pathlib.Path(__file__).resolve().parent
SEEN = HERE / "seen_comments.json"


def account():
    return next(a for a in call("GET", "/accounts")["accounts"] if a["platform"] == "youtube" and a["username"] == "xx_animations")


def videos(acc):
    posts = call("GET", f"/analytics?accountId={acc['_id']}&platform=youtube&limit=100&view=full&sortBy=date&order=desc").get("posts", [])
    out = []
    for p in posts:
        a = p.get("analytics", {})
        out.append({"id": (p.get("platforms") or [{}])[0].get("platformPostId"), "title": (p.get("content") or "").split("\n")[0][:70],
                    "published": p.get("publishedAt") or "", "views": a.get("views", 0), "likes": a.get("likes", 0), "comments": a.get("comments", 0)})
    return sorted(out, key=lambda v: v["published"], reverse=True)


def cmd_report(args):
    acc = account()
    pd = acc["metadata"]["profileData"]
    vs = videos(acc)
    print(f"SUBSCRIBERS {pd.get('followersCount')} | total views {pd.get('extraData', {}).get('totalViews')} | videos {pd.get('extraData', {}).get('videoCount')}")
    print("\nnewest 12 videos:")
    for v in vs[:12]:
        print(f"  {v['published'][:16]}  {v['views']:6d} v {v['likes']:4d} l {v['comments']:3d} c  {v['title']}")
    print("\ntop 8 by views:")
    for v in sorted(vs, key=lambda v: -v["views"])[:8]:
        print(f"  {v['views']:6d} v  {v['title']}")
    seen = set(json.loads(SEEN.read_text())) if SEEN.exists() and not args.all else set()
    new = []
    for v in vs:
        if not v["comments"] or not v["id"]:
            continue
        time.sleep(1.1)
        res = call("GET", f"/inbox/comments/{v['id']}?accountId={acc['_id']}&limit=50")
        for c in res.get("comments", res.get("data", [])):
            if c["id"] in seen or (c.get("from") or {}).get("isOwner"):
                continue
            new.append((v, c))
    print(f"\nNEW COMMENTS: {len(new)}")
    for v, c in sorted(new, key=lambda vc: vc[1].get("createdTime", "")):
        print(f"  [{c.get('createdTime', '')[:16]}] {v['title'][:40]} | {(c.get('from') or {}).get('name')}: {c.get('message', '').replace(chr(10), ' ')[:200]}")
        print(f"      reply: python daily.py reply {v['id']} {c['id']} \"...\"   (replies so far: {c.get('replyCount', 0)})")
    allseen = seen | {c["id"] for _, c in new}
    SEEN.write_text(json.dumps(sorted(allseen), indent=0))


def cmd_reply(args):
    acc = account()
    res = call("POST", f"/inbox/comments/{args.video}", {"accountId": acc["_id"], "message": args.text, "commentId": args.comment})
    print("replied:", json.dumps(res)[:300])


def cmd_scheduled(_):
    r = call("GET", "/posts?status=scheduled&limit=100")
    for p in sorted(r.get("posts", []), key=lambda p: p.get("scheduledFor") or ""):
        print(p.get("scheduledFor"), p.get("_id"), (p.get("content") or "").split("\n")[0][:70])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("report"); r.add_argument("--all", action="store_true"); r.set_defaults(f=cmd_report)
    p = sub.add_parser("reply"); p.add_argument("video"); p.add_argument("comment"); p.add_argument("text"); p.set_defaults(f=cmd_reply)
    s = sub.add_parser("scheduled"); s.set_defaults(f=cmd_scheduled)
    args = ap.parse_args()
    args.f(args)


if __name__ == "__main__":
    sys.exit(main())
