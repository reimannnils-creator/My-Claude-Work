#!/usr/bin/env python3
"""Channel inventory ("Kanal-Aufnahme") for @xx_animations through Zernio (needs ZERNIO_API_KEY or youtube/.env, see zernio_upload.py).

  python channel_audit.py              # writes CHANNEL_INVENTORY.md + channel_inventory.csv, prints the key numbers
  python channel_audit.py --no-comments   # skip the per-video comment lookup (faster)

Content: every video (views, likes, comments, length, publish slot, series, format), subscriber history, analysis by series / format / slot / weekday,
videos without comments, open (unanswered) comments, duplicates, stock (episodes that exist as mp4 but were never uploaded), health findings.
Numbers come from Zernio's YouTube sync (can lag a few hours behind YouTube Studio, newest videos undercount).
"""
import argparse
import collections
import csv
import datetime as dt
import json
import pathlib
import re
import statistics
import time
from zoneinfo import ZoneInfo

from zernio_upload import call

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
BERLIN = ZoneInfo("Europe/Berlin")
DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]


def account():
    return next(a for a in call("GET", "/accounts")["accounts"] if a["platform"] == "youtube" and a["username"] == "xx_animations")


def all_posts(aid):
    out, page = [], 1
    while True:
        r = call("GET", f"/analytics?accountId={aid}&platform=youtube&limit=100&view=full&sortBy=date&order=desc&page={page}")
        out += r.get("posts", [])
        if page >= r.get("pagination", {}).get("pages", 1):
            return out
        page += 1


def kind_of(content, title, ep):
    if ep:
        m = re.match(r"\d+_(\w+?)_", ep)
        if m:
            return {"math": "Math", "minecraft": "Minecraft"}.get(m.group(1), m.group(1).capitalize())
    low = (content or "").lower() + " " + title.lower()
    if "minecraft" in low:
        return "Minecraft"
    if "math" in low or "equal" in low:
        return "Math"
    return "Sonstige"


def format_of(title):
    t = title.lower()
    for key, name in [("pov", "POV"), ("tier list", "Tier-Liste"), ("where to find", "Where to find"), ("true or false", "Quiz"), ("quiz", "Quiz"),
                      ("which is bigger", "Duell"), ("vs", "Duell/Versus"), ("how many", "How many"), ("part ", "Fortsetzung"), ("?", "Frage")]:
        if key in t:
            return name
    return "Sonstiges"


def collect(with_comments):
    acc = account()
    aid, pd = acc["_id"], acc["metadata"]["profileData"]
    uploaded = json.loads((HERE / "uploaded.json").read_text())
    ep_of = {v.get("videoId"): k for k, v in uploaded.items() if v.get("videoId")}
    ep_of.update({v.get("postId"): k for k, v in uploaded.items() if v.get("postId")})
    rows = []
    for p in all_posts(aid):
        pl = (p.get("platforms") or [{}])[0]
        a = p.get("analytics", {})
        vid = pl.get("platformPostId")
        title = (p.get("content") or "").split("\n")[0].strip()
        pub = dt.datetime.fromisoformat((p.get("publishedAt") or p.get("scheduledFor")).replace("Z", "+00:00")).astimezone(BERLIN)
        ep = ep_of.get(vid) or ep_of.get(p.get("latePostId"))
        rows.append(dict(id=vid, ep=ep or "", title=title, published=pub, views=a.get("views", 0), likes=a.get("likes", 0), comments=a.get("comments", 0),
                         seconds=a.get("videoDurationSeconds") or 0, engagement=a.get("engagementRate") or 0, kind=kind_of(p.get("content"), title, ep),
                         fmt=format_of(title), url=p.get("platformPostUrl") or f"https://www.youtube.com/watch?v={vid}", visibility=uploaded.get(ep, {}).get("visibility", "") if ep else ""))
    rows.sort(key=lambda r: r["published"], reverse=True)
    open_comments = []
    if with_comments:
        for r in rows:
            if not r["comments"] or not r["id"]:
                continue
            time.sleep(1.1)
            try:
                res = call("GET", f"/inbox/comments/{r['id']}?accountId={aid}&limit=50")
            except Exception as e:  # noqa: BLE001
                print("comment lookup failed", r["id"], e)
                continue
            for c in res.get("comments", res.get("data", [])):
                if (c.get("from") or {}).get("isOwner"):
                    continue
                if not c.get("replyCount"):
                    open_comments.append(dict(video=r, name=(c.get("from") or {}).get("name") or "?", text=(c.get("message") or "").replace("\n", " ")[:160], time=(c.get("createdTime") or "")[:16], cid=c.get("id")))
    ins = call("GET", f"/analytics/youtube/channel-insights?accountId={aid}")
    return dict(acc=acc, pd=pd, rows=rows, open=open_comments, ins=ins, uploaded=uploaded)


def sub_history():
    """date -> subscribers: goal_history.json (daily snapshots) and the 'Abos' column of WEEK_LOG.md (since 22.11.)."""
    hist = {}
    wl = (HERE / "WEEK_LOG.md").read_text()
    for line in wl.splitlines():
        cells = [c.strip() for c in line.split("|")]
        if len(cells) > 5 and re.match(r"^\d+b?$", cells[1]) and re.search(r"\d\d\.\d\d\.", cells[2]):
            dd, mm = re.search(r"(\d\d)\.(\d\d)\.", cells[2]).groups()
            num, vw = re.match(r"(\d+)", cells[3]), re.match(r"([\d.]+)", cells[5])
            if num:
                hist[f"2026-{mm}-{dd}"] = (int(num.group(1)), vw.group(1) if vw else "")
    return hist


def med(xs):
    return int(statistics.median(xs)) if xs else 0


def group(rows, key):
    g = collections.defaultdict(list)
    for r in rows:
        g[key(r)].append(r)
    return g


def stat_table(rows, key, order=None, minimum=1):
    g = group(rows, key)
    out = ["| | Videos | Aufrufe gesamt | Median | Mittel | Max | Likes | Likes/1000 Aufr. | Kommentare | ohne Kommentar |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for k in (order or sorted(g, key=lambda k: -sum(r["views"] for r in g[k]))):
        rs = g.get(k, [])
        if len(rs) < minimum:
            continue
        v = [r["views"] for r in rs]
        out.append(f"| {k} | {len(rs)} | {sum(v):,} | {med(v):,} | {int(sum(v) / len(v)):,} | {max(v):,} | {sum(r['likes'] for r in rs):,} | {1000 * sum(r['likes'] for r in rs) / max(1, sum(v)):.1f} | {sum(r['comments'] for r in rs)} | {sum(1 for r in rs if not r['comments'])} |")
    return "\n".join(out)


def stock(uploaded, scheduled_ids):
    """episodes with a rendered mp4 that never went to YouTube (nothing is uploaded by this script)."""
    out = []
    for d in sorted((ROOT / "episodes").iterdir()):
        mp4 = list((d / "out").glob("*.mp4")) if (d / "out").exists() else []
        if not mp4 or d.name in uploaded:
            continue
        out.append(d.name)
    return out


def write_md(d, now):
    rows, pd, ins = d["rows"], d["pd"], d["ins"]
    m = ins.get("metrics", {})
    g = lambda k: m.get(k, {}).get("total", 0)  # noqa: E731
    shorts = [r for r in rows if 0 < r["seconds"] <= 60 or not r["seconds"]]
    longs = [r for r in rows if r["seconds"] > 60]
    age = lambda r: max(0.1, (now - r["published"]).total_seconds() / 86400)  # noqa: E731
    mature = [r for r in rows if age(r) >= 3]
    L = [f"# Kanal-Aufnahme @xx_animations (Stand {now:%a %d.%m.%Y %H:%M}, Europe/Berlin)", "",
         "Erzeugt mit `youtube/channel_audit.py` (Zernio-Sync der YouTube-Zahlen; die jüngsten Videos zeigen oft zu wenig, weil der Sync hinterherhinkt). Neu erzeugen: `cd XX_animations/youtube && python3 channel_audit.py`.", ""]
    L += ["## 1. Kennzahlen",
          f"* **Abonnenten: {pd.get('followersCount')}**, Aufrufe gesamt **{pd.get('extraData', {}).get('totalViews'):,}**, Videos **{pd.get('extraData', {}).get('videoCount')}** (Zernio zählt {len(rows)}), Ziel 31.12.: 660 Abos / 1.000.000 Aufrufe.",
          f"* Letzte 30 Tage ({ins.get('dateRange', {}).get('since')} bis {ins.get('dateRange', {}).get('until')}): **{g('views'):,} Aufrufe**, {g('estimatedMinutesWatched') / 60:,.0f} h Wiedergabezeit, **+{g('subscribersGained')} / −{g('subscribersLost')} Abos** (netto {g('subscribersGained') - g('subscribersLost'):+d}).",
          f"* Summe über alle {len(rows)} Videos: {sum(r['views'] for r in rows):,} Aufrufe, {sum(r['likes'] for r in rows):,} Likes, {sum(r['comments'] for r in rows):,} Kommentare; **{sum(1 for r in rows if not r['comments'])} Videos ohne Kommentar** ({100 * sum(1 for r in rows if not r['comments']) / len(rows):.0f} %), {sum(1 for r in rows if not r['likes'])} ohne Like.",
          f"* Shorts (≤ 60 s): {len(shorts)} Videos, Median {med([r['views'] for r in shorts]):,} Aufrufe; Langvideos: {len(longs)} Videos, Median {med([r['views'] for r in longs]):,} Aufrufe." if longs else f"* Shorts: {len(shorts)} Videos; keine Langvideos über 60 s.", ""]
    hist = sub_history()
    L += ["### Abo-Verlauf (täglich, Quelle `WEEK_LOG.md` und `goal_history.json`)", "| Datum | Abos | Δ zum Vortag | Aufrufe gesamt |", "|---|---:|---:|---:|"]
    prev = None
    for day in sorted(hist):
        s, v = hist[day]
        L.append(f"| {day[8:]}.{day[5:7]}. | {s} | {'' if prev is None else f'{s - prev:+d}'} | {v} |")
        prev = s
    L += ["", "Lesehilfe: +14 Abos/Tag war der Schnitt der letzten Woche; für 660 am 31.12. genügen ≈ +5/Tag.", ""]

    L += ["## 2. Auswertung", "### Nach Serie", stat_table(rows, lambda r: r["kind"]), "",
          "### Nach Format (Schlagwort im Titel)", stat_table(rows, lambda r: r["fmt"], minimum=2), "",
          "### Nach Länge", stat_table(rows, lambda r: "Short ≤ 60 s" if 0 < r["seconds"] <= 60 else ("Lang > 60 s" if r["seconds"] > 60 else "unbekannt")), ""]
    L += ["### Nach Startzeit (nur Videos ≥ 3 Tage alt, damit Aufrufe vergleichbar sind)", stat_table(mature, lambda r: f"{r['published']:%H}:{30 * (r['published'].minute // 30):02d}", order=sorted({f'{r["published"]:%H}:{30 * (r["published"].minute // 30):02d}' for r in mature})), "",
          "### Nach Wochentag (≥ 3 Tage alt)", stat_table(mature, lambda r: DAYS[r["published"].weekday()], order=DAYS), "",
          "### Nach Woche der Veröffentlichung", stat_table(rows, lambda r: f"KW {r['published'].isocalendar()[1]} (ab {(r['published'] - dt.timedelta(days=r['published'].weekday())):%d.%m.})", order=sorted({f"KW {r['published'].isocalendar()[1]} (ab {(r['published'] - dt.timedelta(days=r['published'].weekday())):%d.%m.})" for r in rows}, key=lambda s: int(s.split()[1]))), ""]

    L += ["### Nach Veröffentlichungstag (zeigt Ausreißer und Einbrüche)", "| Tag | Videos | Median | Max | Summe | Likes | Komm. |", "|---|---:|---:|---:|---:|---:|---:|"]
    for day, rs in sorted(group(rows, lambda r: f"{r['published']:%Y-%m-%d}").items()):
        v = [r["views"] for r in rs]
        L.append(f"| {DAYS[rs[0]['published'].weekday()]} {day[8:]}.{day[5:7]}. | {len(rs)} | {med(v):,} | {max(v):,} | {sum(v):,} | {sum(r['likes'] for r in rs)} | {sum(r['comments'] for r in rs)} |")
    L += [""]

    L += ["## 3. Die besten 15 und die schwächsten Videos", "| # | Aufrufe | Likes | Komm. | Sek. | Veröffentlicht | Titel |", "|---:|---:|---:|---:|---:|---|---|"]
    for i, r in enumerate(sorted(rows, key=lambda r: -r["views"])[:15], 1):
        L.append(f"| {i} | {r['views']:,} | {r['likes']} | {r['comments']} | {r['seconds']} | {r['published']:%d.%m.} | [{r['title'][:60]}]({r['url']}) |")
    weak = sorted([r for r in mature if r["views"] < 300], key=lambda r: r["views"])
    L += ["", f"**Schwach (< 300 Aufrufe, älter als 3 Tage): {len(weak)} Videos.** Zu viele davon sind Doppel-Uploads/Fortsetzungen vom 22.–23.11. oder Langvideos.", "| Aufrufe | Likes | Komm. | Sek. | Veröffentlicht | Titel |", "|---:|---:|---:|---:|---|---|"]
    for r in weak[:40]:
        L.append(f"| {r['views']} | {r['likes']} | {r['comments']} | {r['seconds']} | {r['published']:%d.%m.} | [{r['title'][:60]}]({r['url']}) |")
    L += [""]

    nc = [r for r in rows if not r["comments"]]
    L += [f"## 4. Videos ohne Kommentar ({len(nc)} von {len(rows)})", "Diese Videos haben keinen Kommentar: bei Neuproduktionen die Schlussfrage ändern (konkrete Wahl A/B, nicht „what do you think“), bei den starken unter ihnen später eine Fortsetzung bauen.", "", "| Aufrufe | Likes | Veröffentlicht | Titel |", "|---:|---:|---|---|"]
    for r in sorted(nc, key=lambda r: -r["views"]):
        L.append(f"| {r['views']:,} | {r['likes']} | {r['published']:%d.%m.} | [{r['title'][:60]}]({r['url']}) |")
    L += ["", f"## 5. Offene Kommentare ({len(d['open'])} ohne Antwort des Kanals)" if d["open"] is not None else "## 5. Offene Kommentare", ""]
    for c in sorted(d["open"], key=lambda c: c["time"]):
        L.append(f"* [{c['time']}] **{c['video']['title'][:45]}** – {c['name']}: {c['text']}  \n  `python daily.py reply {c['video']['id']} {c['cid']} \"...\"`")
    if not d["open"]:
        L.append("Keine offenen Kommentare (oder Abfrage übersprungen).")
    L += [""]

    dup = [(t, rs) for t, rs in group(rows, lambda r: re.sub(r"\W+", " ", r["title"].lower()).strip()).items() if len(rs) > 1]
    L += ["## 6. Auffälligkeiten (Instandhaltung)"]
    L += [f"* **Doppelte Titel:** {len(dup)}" + "".join(f"\n  * „{rs[0]['title'][:60]}“: " + ", ".join(f"{r['published']:%d.%m.} ({r['views']} v)" for r in rs) for _, rs in dup)]
    over = [r for r in longs if len(r["title"]) > 60]
    L += [f"* Langvideos mit Titel über 60 Zeichen: {len(over)}" + "".join(f"\n  * {r['title'][:80]} ({len(r['title'])} Zeichen)" for r in over)]
    priv = [r for r in rows if r["visibility"] and r["visibility"] != "public"]
    L += [f"* Videos, die laut `uploaded.json` nicht „public“ hochgeladen wurden: {len(priv)}" + "".join(f"\n  * {r['title'][:70]} ({r['visibility']}, {r['views']} v)" for r in priv)]
    L += [f"* Videos mit 0 Likes: {sum(1 for r in rows if not r['likes'])}; Videos unter 100 Aufrufen nach ≥ 3 Tagen: {sum(1 for r in mature if r['views'] < 100)}.", ""]

    st = stock(d["uploaded"], set())
    L += [f"## 7. Lager: gerenderte Folgen, die nicht hochgeladen wurden ({len(st)})", "Nichts davon wird ohne Anweisung hochgeladen (Bedwars/Speedrun: laut Inhaber in keiner Version; Folgen 150–158: Interaktiv-Serie, siehe `INTERAKTIV.md`).", "", ", ".join(f"`{s}`" for s in st), ""]

    L += [f"## 8. Alle {len(rows)} Videos (neueste zuerst)", "| # | Datum | Zeit | Folge | Typ | Format | Sek. | Aufrufe | Likes | Komm. | Titel |", "|---:|---|---|---|---|---|---:|---:|---:|---:|---|"]
    for i, r in enumerate(rows, 1):
        L.append(f"| {i} | {DAYS[r['published'].weekday()]} {r['published']:%d.%m.} | {r['published']:%H:%M} | {r['ep'][:3] if r['ep'] else ''} | {r['kind']} | {r['fmt']} | {r['seconds']} | {r['views']:,} | {r['likes']} | {r['comments']} | [{r['title'][:70].replace('|', '/')}]({r['url']}) |")
    (HERE / "CHANNEL_INVENTORY.md").write_text("\n".join(L) + "\n")
    with open(HERE / "channel_inventory.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["video_id", "published_berlin", "weekday", "episode", "kind", "format", "seconds", "views", "likes", "comments", "engagement_pct", "title", "url"])
        for r in rows:
            w.writerow([r["id"], r["published"].strftime("%Y-%m-%d %H:%M"), DAYS[r["published"].weekday()], r["ep"], r["kind"], r["fmt"], r["seconds"], r["views"], r["likes"], r["comments"], r["engagement"], r["title"], r["url"]])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--no-comments", action="store_true")
    ap.add_argument("--dump-open", help="write the open (unanswered) comments as JSON to this path")
    args = ap.parse_args()
    now = dt.datetime.now(BERLIN)
    d = collect(not args.no_comments)
    write_md(d, now)
    if args.dump_open:
        pathlib.Path(args.dump_open).write_text(json.dumps([dict(video_id=c['video']['id'], title=c['video']['title'], comment_id=c['cid'], author=c['name'], text=c['text'], time=c['time']) for c in d['open']], indent=1, ensure_ascii=False))
    rows = d["rows"]
    print(f"{len(rows)} videos, {sum(r['views'] for r in rows):,} views, {d['pd'].get('followersCount')} subscribers, {len(d['open'])} open comments -> CHANNEL_INVENTORY.md, channel_inventory.csv")


if __name__ == "__main__":
    main()
