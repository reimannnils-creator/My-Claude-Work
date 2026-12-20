"""Replace the video (and optionally title/description/tags) of an already scheduled Zernio post.
   python3 replace_media.py <episode> [--post POSTID] [--meta]   (episode must have a row in plan.csv; --meta also updates title/description/tags)"""
import argparse, json, sys, types
import zernio_upload as Z
ap = argparse.ArgumentParser(); ap.add_argument("episode"); ap.add_argument("--post"); ap.add_argument("--meta", action="store_true"); a = ap.parse_args()
log = Z.load_log(); post_id = a.post or (log.get(a.episode) or {}).get("postId")
if not post_id: sys.exit("no post id (pass --post)")
row = next(r for r in Z.load_plan() if r["episode"] == a.episode)
url = Z.put_media(Z.video_path(a.episode), "video/mp4")
body = {"mediaItems": [{"type": "video", "url": url}]}
if a.meta:
    acc = Z.youtube_account(); args = types.SimpleNamespace(visibility="public", now=False)
    full = Z.post_body(row, acc["_id"], args, None)
    body.update({"content": full["content"], "tags": full["tags"], "platforms": full["platforms"]})
res = Z.call("PUT", f"/posts/{post_id}", body, timeout=900)
p = res.get("post", res); print("updated", post_id, p.get("status"), p.get("scheduledFor"))
log[a.episode] = Object = {**(log.get(a.episode) or {}), "via": "zernio", "postId": post_id, "scheduledFor": p.get("scheduledFor") or (log.get(a.episode) or {}).get("scheduledFor"), "visibility": "public", "replaced": True}
Z.LOG.write_text(json.dumps(log, indent=1))
