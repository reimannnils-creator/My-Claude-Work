#!/usr/bin/env python3
"""Uploads / schedules the finished shorts to YouTube through the Zernio API (https://zernio.com, docs: https://zernio.com/agent-quickstart.md).

Zernio owns the Google app, so no Google Cloud project, OAuth consent screen or audit is needed: connect the channel once in the Zernio dashboard,
copy the API key, and set it in the environment:   export ZERNIO_API_KEY=sk_...      (or a line ZERNIO_API_KEY=... in youtube/.env, which is gitignored)

  python zernio_upload.py accounts                                  # read-only check: lists connected accounts (verifies the key)
  python zernio_upload.py plan   --first-day 2026-11-17 --times 15:30,17:00,18:30
  python zernio_upload.py upload --only 44_math_rope-around-earth --visibility private --now        # one private test upload, published right away
  python zernio_upload.py upload --limit 3 --first-day 2026-11-17 --times 15:30,17:00,18:30         # 3 videos, public at those times (Europe/Berlin)
  python zernio_upload.py upload --dry-run ...                      # shows the request, sends nothing
  python zernio_upload.py publish --only 61_math_pizza-size ...     # already uploaded + scheduled episodes: publish right away (no second upload)
  python zernio_upload.py thumbnail --only 66_longform_minecraft-numbers ...   # (re)sets the custom thumbnail of published longforms; YouTube needs a phone-verified channel

Flow per video: POST /v1/media/presign -> PUT the mp4 to the returned uploadUrl -> POST /v1/posts with the publicUrl (+ title/visibility/tags/schedule).
Titles, descriptions and tags come from plan.csv; uploaded episodes are remembered in uploaded.json (shared with upload_youtube.py).
"""
import argparse
import datetime as dt
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request

from upload_youtube import LOG, TZ, load_log, load_plan, slots, video_path   # same plan, schedule slots and log as the Google-API tool

BASE = "https://zernio.com/api/v1"
HERE = pathlib.Path(__file__).resolve().parent


def api_key():
    key = os.environ.get("ZERNIO_API_KEY")
    env = HERE / ".env"
    if not key and env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("ZERNIO_API_KEY="):
                key = line.split("=", 1)[1].strip().strip('"').strip("'")
    if not key:
        sys.exit("ZERNIO_API_KEY is not set (export it or put it into youtube/.env)")
    return key


def call(method, path, body=None, headers=None, raw=None, ctype="application/json", timeout=120):
    h = {"Authorization": "Bearer " + api_key(), "Accept": "application/json"}
    if headers:
        h.update(headers)
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    if data is not None:
        h["Content-Type"] = ctype
    req = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            txt = r.read().decode()
            return json.loads(txt) if txt else {}
    except urllib.error.HTTPError as e:
        sys.exit(f"{method} {path} -> HTTP {e.code}: {e.read().decode()[:600]}")


def youtube_account():
    accs = [a for a in call("GET", "/accounts").get("accounts", []) if a.get("platform") == "youtube" and a.get("isActive", True) and a.get("username") == "xx_animations"]
    if not accs:
        sys.exit("channel @xx_animations is not active in Zernio: connect it in the dashboard (https://zernio.com) first")
    return accs[0]


def pending(args):
    log, rows = load_log(), load_plan()
    rows = [r for r in rows if r["episode"] not in log and (not args.only or r["episode"] in args.only)]
    rows = [r for r in rows if video_path(r["episode"]).exists() or print("missing mp4, skipped:", r["episode"]) or False]
    return rows[: args.limit] if args.limit else rows


def post_body(row, account_id, args, when):
    tags = [t.strip() for t in row["tags"].split(",") if t.strip()]
    while sum(len(t) for t in tags) > 480:
        tags.pop()
    data = {"title": row["title"][:100], "visibility": args.visibility, "madeForKids": False, "categoryId": row["category"],
            "defaultLanguage": "en", "defaultAudioLanguage": "en", "containsSyntheticMedia": False}
    if (row.get("first_comment") or "").strip():     # longform rows: the comment that is pinned by hand afterwards (the API cannot pin)
        data["firstComment"] = row["first_comment"].strip()[:10000]
    return {"content": row["description"][:4900], "tags": tags, "mediaItems": None,
            "platforms": [{"platform": "youtube", "accountId": account_id, "platformSpecificData": data}],
            **({"publishNow": True} if args.now else ({"scheduledFor": when.astimezone(TZ).strftime("%Y-%m-%dT%H:%M:%S"), "timezone": "Europe/Berlin"} if when else {"isDraft": True}))}


def put_media(path, ctype):
    """POST /media/presign -> PUT the file to the returned uploadUrl -> its publicUrl."""
    pre = call("POST", "/media/presign", {"filename": path.name, "contentType": ctype})
    put = urllib.request.Request(pre["uploadUrl"], data=path.read_bytes(), headers={"Content-Type": ctype}, method="PUT")
    try:
        urllib.request.urlopen(put, timeout=900).read()
    except urllib.error.HTTPError as e:
        sys.exit(f"media upload failed: HTTP {e.code} {e.read().decode()[:300]}")
    return pre["publicUrl"]


def thumbnail_for(episode):
    """Longform episodes carry a custom thumbnail (out/thumbnail.png, 1280x720); shorts use YouTube's own frame."""
    p = video_path(episode).parent / "thumbnail.png"
    return p if "_longform_" in episode and p.exists() else None


def cmd_accounts(_):
    for a in call("GET", "/accounts").get("accounts", []):
        print(f"{a['platform']:10s} {a.get('displayName')}  @{a.get('username')}  id={a['_id']}  active={a.get('isActive')}")


def cmd_plan(args):
    rows = pending(args)
    times = slots(args.first_day, args.times, len(rows)) if args.times and not args.now else [None] * len(rows)
    for r, t in zip(rows, times):
        print(f"{(t.astimezone(TZ).strftime('%a %d.%m. %H:%M') if t else ('now' if args.now else 'draft')):16s} {r['episode']:42s} {r['title']}")
    print(f"\n{len(rows)} videos pending")


def cmd_upload(args):
    rows = pending(args)
    if not rows:
        return print("nothing to upload")
    times = slots(args.first_day, args.times, len(rows)) if args.times and not args.now else [None] * len(rows)
    acc = None if args.dry_run else youtube_account()
    for r, t in zip(rows, times):
        path = video_path(r["episode"])
        thumb = thumbnail_for(r["episode"])
        body = post_body(r, acc["_id"] if acc else "<accountId>", args, t)
        print(f"\n== {r['episode']}  ({path.stat().st_size / 1e6:.1f} MB{', thumbnail ' + thumb.name if thumb else ''})  {json.dumps({k: v for k, v in body.items() if k != 'content'}, ensure_ascii=False)[:900]}")
        if args.dry_run:
            continue
        item = {"type": "video", "url": put_media(path, "video/mp4")}
        if thumb:
            item["thumbnail"] = put_media(thumb, "image/png")
        body["mediaItems"] = [item]
        res = call("POST", "/posts", body, headers={"Idempotency-Key": f"xx-{r['episode']}-{args.visibility}-{body.get('scheduledFor', 'now')}"}, timeout=600)
        post = res.get("post", res)
        st = [(p.get("platform"), p.get("status"), p.get("platformPostUrl") or p.get("error")) for p in post.get("platforms", [])]
        log = load_log(); log[r["episode"]] = {"via": "zernio", "postId": post.get("_id"), "scheduledFor": body.get("scheduledFor"), "visibility": args.visibility, "at": dt.datetime.now().isoformat(timespec="seconds")}
        LOG.write_text(json.dumps(log, indent=1))
        print(f"   post {post.get('_id')} status={post.get('status')} platforms={st}")


def cmd_status(args):
    p = call("GET", f"/posts/{args.post_id}").get("post")
    print(json.dumps(p, indent=1)[:2500])


def cmd_thumbnail(args):
    """Sets the custom thumbnail (out/thumbnail.png) of longform videos that are already published: POST /v1/posts/{id}/update-metadata with thumbnailUrl.
    YouTube only accepts custom thumbnails on phone-verified channels; otherwise it answers 403 and nothing changes."""
    for ep in args.only:
        entry, thumb = load_log().get(ep), thumbnail_for(ep)
        if not entry or entry.get("via") != "zernio" or not entry.get("postId") or not thumb:
            print(f"{ep}: no Zernio post in uploaded.json or no out/thumbnail.png (longform only), skipped")
            continue
        try:
            res = call("POST", f"/posts/{entry['postId']}/update-metadata", {"platform": "youtube", "thumbnailUrl": put_media(thumb, "image/png")}, timeout=180)
        except SystemExit as e:
            msg = str(e.code)
            print(f"{ep}: thumbnail NOT set -> " + ("YouTube refuses custom thumbnails: verify the channel by phone first (https://www.youtube.com/verify)" if "custom video thumbnails" in msg else msg[:400]))
            continue
        print(f"{ep}: thumbnail set {json.dumps(res, ensure_ascii=False)[:300]}")


def cmd_publish(args):
    """Publishes posts that are already uploaded (scheduled in Zernio) right away: PUT /v1/posts/{id} with publishNow, no second upload."""
    for ep in args.only:
        log = load_log()
        entry = log.get(ep)
        if not entry or entry.get("via") != "zernio" or not entry.get("postId"):
            print(f"{ep}: no Zernio post in uploaded.json, skipped")
            continue
        res = call("PUT", f"/posts/{entry['postId']}", {"publishNow": True}, timeout=900)
        post = res.get("post", res)
        st = [(p.get("platform"), p.get("status"), p.get("platformPostUrl") or p.get("errorMessage") or p.get("error")) for p in post.get("platforms", [])]
        print(f"{ep}: post {post.get('_id')} status={post.get('status')} platforms={st}")
        if post.get("status") in ("published", "publishing", "partial"):    # a post that stays "scheduled" (transient error, Zernio retries) keeps its logged slot
            log[ep] = {**entry, "scheduledFor": None, "at": dt.datetime.now().isoformat(timespec="seconds")}
            LOG.write_text(json.dumps(log, indent=1))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("accounts").set_defaults(fn=cmd_accounts)
    s = sub.add_parser("status"); s.add_argument("post_id"); s.set_defaults(fn=cmd_status)
    s = sub.add_parser("publish", help="publish already uploaded (scheduled) episodes right away"); s.add_argument("--only", nargs="+", required=True); s.set_defaults(fn=cmd_publish)
    s = sub.add_parser("thumbnail", help="set out/thumbnail.png on already published longform episodes (needs a phone-verified channel)"); s.add_argument("--only", nargs="+", required=True); s.set_defaults(fn=cmd_thumbnail)
    for name, fn in (("plan", cmd_plan), ("upload", cmd_upload)):
        p = sub.add_parser(name); p.set_defaults(fn=fn)
        p.add_argument("--only", nargs="*"); p.add_argument("--limit", type=int)
        p.add_argument("--first-day", default=(dt.date.today() + dt.timedelta(days=1)).isoformat())
        p.add_argument("--times", help="comma-separated local times (Europe/Berlin), e.g. 15:30,17:00,18:30 -> scheduled; without it (and without --now) posts are saved as drafts")
        p.add_argument("--now", action="store_true", help="publish right away (with --visibility private for a test)")
        p.add_argument("--visibility", default="public", choices=["public", "unlisted", "private"])
        if name == "upload":
            p.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    sys.path.insert(0, str(HERE))
    main()
