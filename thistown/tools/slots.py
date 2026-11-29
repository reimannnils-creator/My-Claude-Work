#!/usr/bin/env python3
"""Posting-time experiments + performance log for the ThisTown channel.

Data lives in data/posts.jsonl (one JSON object per uploaded video, committed to git so that every
daily run learns from the earlier ones).

  python3 tools/slots.py plan [--date YYYY-MM-DD] [--n 4]     -> UTC slots for the day (explore first, then favour winners)
  python3 tools/slots.py record <meta.json> <post_id> <scheduled_iso> [--url ...]
  python3 tools/slots.py refresh                              -> pull views/likes from Zernio into posts.jsonl
  python3 tools/slots.py report                               -> best hours, best moods/topics, top videos
"""
import argparse
import json
import math
import os
import sys
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
DATA = os.path.join(ROOT, 'data', 'posts.jsonl')
CHANNEL = json.load(open(os.path.join(ROOT, 'channel.json')))


def load():
    if not os.path.exists(DATA):
        return []
    return [json.loads(l) for l in open(DATA) if l.strip()]


def save(rows):
    os.makedirs(os.path.dirname(DATA), exist_ok=True)
    with open(DATA, 'w') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')


def parse(ts):
    return datetime.fromisoformat(ts.replace('Z', '+00:00')).astimezone(timezone.utc)


def score_rows(rows, now=None):
    """views per day (age capped at 3 days) for posts that are at least 6 hours old."""
    now = now or datetime.now(timezone.utc)
    out = []
    for r in rows:
        if r.get('views') is None or not r.get('scheduled'):
            continue
        age_h = (now - parse(r['scheduled'])).total_seconds() / 3600
        if age_h < 6:
            continue
        out.append((r, r['views'] / max(1.0, min(age_h / 24.0, 3.0))))
    return out


def hour_stats(rows, now=None):
    st = {}
    for r, v in score_rows(rows, now):
        h = parse(r['scheduled']).strftime('%H:%M')
        s = st.setdefault(h, {'n': 0, 'sum': 0.0})
        s['n'] += 1
        s['sum'] += v
    return {h: {'n': s['n'], 'mean': s['sum'] / s['n']} for h, s in st.items()}


def plan(date, n):
    rows = load()
    st = hour_stats(rows)
    N = max(1, sum(s['n'] for s in st.values()))
    now = datetime.now(timezone.utc) + timedelta(minutes=75)
    used = {(r.get('scheduled') or '')[:16] for r in rows}  # 'YYYY-MM-DDTHH:MM' slots that already carry a post
    cands = [h for h in CHANNEL['slotCandidatesUtc']
             if (date + 'T' + h) not in used
             and datetime.strptime(date + ' ' + h, '%Y-%m-%d %H:%M').replace(tzinfo=timezone.utc) > now]
    scored = []
    for h in cands:
        s = st.get(h)
        if not s:
            scored.append((float('inf'), h))  # never tried: explore
        else:
            ucb = s['mean'] + (1.0 + s['mean']) * 0.9 * math.sqrt(math.log(N + 1) / s['n'])
            scored.append((ucb, h))
    scored.sort(key=lambda x: (-x[0], x[1]))
    chosen = sorted(h for _, h in scored[:n])
    return [datetime.strptime(date + ' ' + h, '%Y-%m-%d %H:%M').replace(tzinfo=timezone.utc).strftime('%Y-%m-%dT%H:%M:00Z') for h in chosen]


def cmd_record(a):
    meta = json.load(open(a.meta))
    rows = load()
    rows.append({
        'id': meta['id'], 'title': meta['title'], 'topic': meta.get('topic', ''), 'mood': meta.get('mood'), 'duration': meta.get('duration'),
        'zernio_post_id': a.post_id, 'scheduled': a.scheduled, 'url': a.url, 'views': None, 'likes': None, 'comments': None,
    })
    save(rows)
    print('recorded', meta['id'], a.scheduled)


def cmd_refresh(a):
    import zernio
    from datetime import date
    to = date.today() + timedelta(days=1)
    fr = to - timedelta(days=60)
    r = zernio.api('GET', '/analytics', params={'platform': 'youtube', 'fromDate': fr.isoformat(), 'toDate': to.isoformat()})
    if r.status_code != 200:
        print('analytics HTTP', r.status_code, r.text[:300]); return
    by_id, by_url = {}, {}
    for p in r.json().get('posts', []):
        by_id[p.get('_id')] = p
        if p.get('platformPostUrl'):
            by_url[p['platformPostUrl']] = p
    rows = load(); n = 0
    for row in rows:
        p = by_id.get(row.get('zernio_post_id')) or by_url.get(row.get('url'))
        if p and p.get('analytics'):
            an = p['analytics']
            row['views'], row['likes'], row['comments'] = an.get('views'), an.get('likes'), an.get('comments')
            if p.get('platformPostUrl'):
                row['url'] = p['platformPostUrl']
            n += 1
    save(rows)
    print('refreshed %d/%d posts' % (n, len(rows)))


def cmd_report(a):
    rows = load()
    st = hour_stats(rows)
    print('posts logged:', len(rows), '| with metrics:', sum(1 for r in rows if r.get('views') is not None))
    print('\nhour (UTC) -> mean views/day, samples')
    for h in sorted(st, key=lambda k: -st[k]['mean']):
        print('  %s  %8.1f  n=%d' % (h, st[h]['mean'], st[h]['n']))
    for key in ('mood', 'topic'):
        agg = {}
        for r, v in score_rows(rows):
            agg.setdefault(r.get(key) or '?', []).append(v)
        if agg:
            print('\nbest by %s:' % key)
            for k, vs in sorted(agg.items(), key=lambda kv: -sum(kv[1]) / len(kv[1]))[:8]:
                print('  %-40s %8.1f (n=%d)' % (k[:40], sum(vs) / len(vs), len(vs)))
    top = sorted(score_rows(rows), key=lambda x: -x[1])[:8]
    if top:
        print('\ntop videos (views/day):')
        for r, v in top:
            print('  %7.1f  %s  %s' % (v, r['scheduled'][:16], r['title'][:70]))


def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd')
    p = sp.add_parser('plan'); p.add_argument('--date', default=datetime.now(timezone.utc).strftime('%Y-%m-%d')); p.add_argument('--n', type=int, default=CHANNEL['videosPerDay'])
    r = sp.add_parser('record'); r.add_argument('meta'); r.add_argument('post_id'); r.add_argument('scheduled'); r.add_argument('--url')
    sp.add_parser('refresh'); sp.add_parser('report')
    a = ap.parse_args()
    if a.cmd == 'plan':
        print('\n'.join(plan(a.date, a.n)))
    elif a.cmd == 'record':
        cmd_record(a)
    elif a.cmd == 'refresh':
        cmd_refresh(a)
    elif a.cmd == 'report':
        cmd_report(a)
    else:
        ap.print_help()


if __name__ == '__main__':
    main()
