#!/usr/bin/env python3
"""Uploads the finished shorts to YouTube through the YouTube Data API v3 (videos.insert, resumable upload).

Run it on YOUR computer (not in the cloud container). One-time setup: see README.md in this folder.

  python upload_youtube.py auth                      # sign in once (opens the browser), writes token.json
  python upload_youtube.py plan  --first-day 2026-11-17 --times 15:30,17:00,18:30
  python upload_youtube.py upload --only 36_minecraft_comment-food-saturation --privacy private          # test with ONE video
  python upload_youtube.py upload --limit 3 --first-day 2026-11-17 --times 15:30,17:00,18:30            # 3 videos, scheduled
  python upload_youtube.py upload --dry-run ...      # shows exactly what would be sent, uploads nothing

Rules: titles/descriptions/tags come from plan.csv (python make_plan.py rewrites it). Uploaded episodes are remembered in uploaded.json and skipped
next time. With --times the videos are uploaded as private with a publishAt time (YouTube publishes them by itself, times are Europe/Berlin).
Quota (Google docs, checked 15 Nov 2026): videos.insert has its own bucket, default 100 uploads per day. Since 2 Nov 2026 Google no longer forces uploads from
unverified API projects to private. Test with ONE private video first anyway.
No-library mode:  python upload_youtube.py upload --http --access-token <token from the OAuth Playground> ...
"""
import argparse
import csv
import datetime as dt
import json
import pathlib
import sys
import time
from zoneinfo import ZoneInfo

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]
CLIENT = HERE / "client_secret.json"
TOKEN = HERE / "token.json"
LOG = HERE / "uploaded.json"
TZ = ZoneInfo("Europe/Berlin")


def load_plan():
    with open(HERE / "plan.csv", encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def load_log():
    return json.loads(LOG.read_text()) if LOG.exists() else {}


def video_path(ep):
    return ROOT / "episodes" / ep / "out" / f"{ep}.mp4"


def slots(first_day, times, n):
    """n publish times (UTC, RFC 3339) from first_day on, the given local times each day."""
    day = dt.date.fromisoformat(first_day)
    hhmm = [tuple(int(x) for x in t.split(":")) for t in times.split(",")]
    out, d = [], day
    while len(out) < n:
        for h, m in hhmm:
            if len(out) < n:
                out.append(dt.datetime(d.year, d.month, d.day, h, m, tzinfo=TZ).astimezone(dt.timezone.utc))
        d += dt.timedelta(days=1)
    return out


def body_for(row, privacy, publish_at):
    tags = [t.strip() for t in row["tags"].split(",") if t.strip()]
    while sum(len(t) + 1 for t in tags) > 480:          # the API allows 500 characters of tags in total
        tags.pop()
    status = {"privacyStatus": "private" if publish_at else privacy, "selfDeclaredMadeForKids": False}
    if publish_at:
        status["publishAt"] = publish_at.strftime("%Y-%m-%dT%H:%M:%S.000Z")
    return {"snippet": {"title": row["title"][:100], "description": row["description"][:4900], "tags": tags, "categoryId": row["category"],
                        "defaultLanguage": "en", "defaultAudioLanguage": "en"}, "status": status}


def credentials():
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    if not TOKEN.exists():
        sys.exit("no token.json yet - run:  python upload_youtube.py auth")
    cred = Credentials.from_authorized_user_file(str(TOKEN), SCOPES)
    if not cred.valid:
        if cred.refresh_token:
            cred.refresh(Request())
            TOKEN.write_text(cred.to_json())
        else:
            sys.exit("token expired - run:  python upload_youtube.py auth")
    return cred


def cmd_auth(_):
    from google_auth_oauthlib.flow import InstalledAppFlow
    if not CLIENT.exists():
        sys.exit(f"missing {CLIENT.name}: download the OAuth client (Desktop app) JSON from Google Cloud and save it here (see README.md)")
    flow = InstalledAppFlow.from_client_secrets_file(str(CLIENT), SCOPES)
    cred = flow.run_local_server(port=0, prompt="consent", authorization_prompt_message="Browser opens - choose the Google account that owns the YouTube channel ...")
    TOKEN.write_text(cred.to_json())
    print("signed in, token saved to", TOKEN.name)


def pending(args):
    log, rows = load_log(), load_plan()
    rows = [r for r in rows if r["episode"] not in log and (not args.only or r["episode"] in args.only)]
    rows = [r for r in rows if video_path(r["episode"]).exists() or print("missing mp4, skipped:", r["episode"]) or False]
    return rows[: args.limit] if args.limit else rows


def cmd_plan(args):
    rows = pending(args)
    times = slots(args.first_day, args.times, len(rows)) if args.times else [None] * len(rows)
    for r, t in zip(rows, times):
        when = t.astimezone(TZ).strftime("%a %d.%m. %H:%M") if t else "-"
        print(f"{when:16s} {r['episode']:42s} {r['title']}")
    print(f"\n{len(rows)} videos pending, uploads (default limit: 100 per day)")


def token_from_env():
    """Exchanges the refresh token for a short-lived access token. Reads YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN (GitHub Actions secrets)."""
    import os
    import urllib.error
    import urllib.parse
    import urllib.request
    try:
        data = urllib.parse.urlencode({"client_id": os.environ["YT_CLIENT_ID"], "client_secret": os.environ["YT_CLIENT_SECRET"], "refresh_token": os.environ["YT_REFRESH_TOKEN"], "grant_type": "refresh_token"}).encode()
    except KeyError as e:
        sys.exit(f"missing environment variable {e} (set the three secrets YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN)")
    try:
        with urllib.request.urlopen(urllib.request.Request("https://oauth2.googleapis.com/token", data=data, method="POST"), timeout=60) as r:
            return json.loads(r.read().decode())["access_token"]
    except urllib.error.HTTPError as e:
        sys.exit(f"token refresh failed: HTTP {e.code} {e.read().decode()[:300]}")


def cmd_secrets(_):
    """Prints the three values for GitHub -> Settings -> Secrets and variables -> Actions (after `auth`)."""
    c = json.loads(CLIENT.read_text()); c = c.get("installed") or c.get("web")
    t = json.loads(TOKEN.read_text())
    print("Add these three repository secrets (never share or commit them):")
    print("YT_CLIENT_ID     =", c["client_id"]); print("YT_CLIENT_SECRET =", c["client_secret"]); print("YT_REFRESH_TOKEN =", t["refresh_token"])


def http_upload(path, body, token=None):
    """Resumable upload with plain HTTPS (no Google libraries). Without --access-token no Authorization header is sent: the cloud container's proxy adds the saved credential."""
    import urllib.error
    import urllib.request
    size = path.stat().st_size
    hdr = {"Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": str(size)}
    if token:
        hdr["Authorization"] = "Bearer " + token
    req = urllib.request.Request("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", data=json.dumps(body).encode(), headers=hdr, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            session = r.headers["Location"]
    except urllib.error.HTTPError as e:
        sys.exit(f"start of upload refused: HTTP {e.code} {e.read().decode()[:400]}")
    with open(path, "rb") as f:
        put = urllib.request.Request(session, data=f.read(), headers={"Content-Type": "video/mp4", "Content-Length": str(size)}, method="PUT")
    try:
        with urllib.request.urlopen(put, timeout=900) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        sys.exit(f"upload failed: HTTP {e.code} {e.read().decode()[:400]}")


def cmd_upload(args):
    rows = pending(args)
    if not rows:
        return print("nothing to upload")
    times = slots(args.first_day, args.times, len(rows)) if args.times else [None] * len(rows)
    yt = None
    if not args.dry_run and not args.http:
        from googleapiclient.discovery import build
        yt = build("youtube", "v3", credentials=credentials(), cache_discovery=False)
    for r, t in zip(rows, times):
        body, path = body_for(r, args.privacy, t), video_path(r["episode"])
        print(f"\n== {r['episode']}  ({path.stat().st_size / 1e6:.1f} MB)\n{json.dumps(body, indent=1, ensure_ascii=False)}")
        if args.dry_run:
            continue
        if args.http:
            resp = http_upload(path, body, args.access_token or (token_from_env() if args.env_auth else None))
            log = load_log(); log[r["episode"]] = {"videoId": resp["id"], "publishAt": body["status"].get("publishAt"), "privacy": body["status"]["privacyStatus"], "at": dt.datetime.now().isoformat(timespec="seconds")}
            LOG.write_text(json.dumps(log, indent=1))
            print(f"   done: https://studio.youtube.com/video/{resp['id']}/edit")
            continue
        from googleapiclient.errors import HttpError
        from googleapiclient.http import MediaFileUpload
        req = yt.videos().insert(part="snippet,status", body=body, media_body=MediaFileUpload(str(path), mimetype="video/mp4", chunksize=8 * 1024 * 1024, resumable=True))
        resp, tries = None, 0
        while resp is None:
            try:
                st, resp = req.next_chunk()
                if st:
                    print(f"   {int(st.progress() * 100)} %", end="\r")
            except HttpError as e:
                if e.resp.status in (500, 502, 503, 504) and tries < 8:
                    tries += 1; time.sleep(2 ** tries); continue
                sys.exit(f"upload failed: {e}")
        log = load_log(); log[r["episode"]] = {"videoId": resp["id"], "publishAt": body["status"].get("publishAt"), "privacy": body["status"]["privacyStatus"], "at": dt.datetime.now().isoformat(timespec="seconds")}
        LOG.write_text(json.dumps(log, indent=1))
        print(f"   done: https://studio.youtube.com/video/{resp['id']}/edit   (short link: https://youtube.com/shorts/{resp['id']})")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("auth").set_defaults(fn=cmd_auth)
    sub.add_parser("secrets").set_defaults(fn=cmd_secrets)
    for name, fn in (("plan", cmd_plan), ("upload", cmd_upload)):
        p = sub.add_parser(name); p.set_defaults(fn=fn)
        p.add_argument("--only", nargs="*", help="episode folder names to handle (default: all pending rows of plan.csv)")
        p.add_argument("--limit", type=int, help="at most N videos")
        p.add_argument("--first-day", default=(dt.date.today() + dt.timedelta(days=1)).isoformat(), help="first publish day, YYYY-MM-DD")
        p.add_argument("--times", help="comma-separated local times (Europe/Berlin), e.g. 15:30,17:00,18:30 -> scheduled publishing")
        p.add_argument("--privacy", default="private", choices=["private", "unlisted", "public"], help="used when --times is not given (default private)")
        if name == "upload":
            p.add_argument("--dry-run", action="store_true")
            p.add_argument("--http", action="store_true", help="plain HTTPS upload without Google libraries (needs --access-token, or a proxy that adds the credential)")
            p.add_argument("--env-auth", action="store_true", help="with --http: get the access token from YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN (GitHub secrets)")
            p.add_argument("--access-token", help="OAuth access token with the youtube.upload scope (e.g. from developers.google.com/oauthplayground), valid ~1 hour")
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
