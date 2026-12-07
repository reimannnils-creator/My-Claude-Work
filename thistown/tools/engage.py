#!/usr/bin/env python3
"""Interactive layer for the ThisTown channel: read comments, count the A/B votes of the
"Town Vote" ending (story_kit ask={...}), optionally reply.

  python3 tools/engage.py report [--days 14]        # videos with comments + A/B tally -> data/votes.json
  python3 tools/engage.py reply [--send] [--days 14] # thank voters (dry run unless --send, never replies twice)

A vote is a comment whose first word is A or B (case-insensitive, "a!", "B)", "Option b" also count).
Replies are written to data/replied.json so nobody is answered twice. Needs $ZERNIO_API_KEY (or the
zernio.com network secret) like tools/zernio.py.
"""
import argparse
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import zernio  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'data')
VOTES = os.path.join(DATA, 'votes.json')
REPLIED = os.path.join(DATA, 'replied.json')
VOTE_RE = re.compile(r'^\W*(?:option|choice|vote)?\W*([ab])\b', re.I)


def load(path, default):
    try:
        return json.load(open(path))
    except Exception:
        return default


def videos(acc, days):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    out, cursor = [], None
    while True:
        p = {'accountId': acc, 'limit': 100}
        if cursor:
            p['cursor'] = cursor
        r = zernio.api('GET', '/inbox/comments', params=p)
        r.raise_for_status()
        j = r.json()
        for v in j.get('data', []):
            if datetime.fromisoformat(v['createdTime'].replace('Z', '+00:00')) >= since:
                out.append(v)
        cur = (j.get('pagination') or {}).get('nextCursor')
        if not cur or not (j.get('pagination') or {}).get('hasMore') or not j.get('data'):
            break
        if datetime.fromisoformat(j['data'][-1]['createdTime'].replace('Z', '+00:00')) < since:
            break
        cursor = cur
    return out


def comments(acc, vid):
    r = zernio.api('GET', '/inbox/comments/' + vid, params={'accountId': acc})
    r.raise_for_status()
    return r.json().get('comments', [])


def vote_of(text):
    m = VOTE_RE.match(text or '')
    return m.group(1).upper() if m else None


def story_for(title, posts):
    for p in posts:
        if p.get('title', '').strip()[:60] == title.strip()[:60]:
            return p['id']
    return None


def scan(acc, days):
    posts = [json.loads(l) for l in open(os.path.join(DATA, 'posts.jsonl')) if l.strip()]
    res = []
    for v in videos(acc, days):
        n = int(v.get('commentCount') or 0)
        cs = comments(acc, v['id']) if n else []
        tally = {'A': 0, 'B': 0}
        for c in cs:
            if (c.get('from') or {}).get('isOwner'):
                continue
            t = vote_of(c.get('message'))
            if t:
                tally[t] += 1
        title = v['content'].strip().split('\n')[0]
        res.append(dict(video=v['id'], story=story_for(title, posts), title=title, likes=int(v.get('likeCount') or 0),
                        comments=n, tally=tally, items=cs))
    return res


def cmd_report(a):
    acc = zernio.channel_account_id()
    res = scan(acc, a.days)
    votes = {}
    for r in res:
        print('%-70s  likes %-3d comments %-3d  A:%d B:%d' % (r['title'][:70], r['likes'], r['comments'], r['tally']['A'], r['tally']['B']))
        for c in r['items']:
            print('     - %s: %s' % ((c.get('from') or {}).get('name', '?'), (c.get('message') or '').replace('\n', ' ')[:110]))
        if r['story'] and (r['tally']['A'] or r['tally']['B']):
            votes[r['story']] = dict(video=r['video'], **r['tally'])
    old = load(VOTES, {})
    old.update(votes)
    json.dump(old, open(VOTES, 'w'), indent=1)
    print('votes ->', VOTES, '(%d stories with votes)' % len(old))


def cmd_reply(a):
    acc = zernio.channel_account_id()
    done = load(REPLIED, {})
    n = 0
    for r in scan(acc, a.days):
        for c in r['items']:
            cid = c['id']
            if cid in done or (c.get('from') or {}).get('isOwner') or c.get('replies') or not c.get('canReply'):
                continue
            v = vote_of(c.get('message'))
            if not v:
                continue
            msg = 'Vote %s counted! Town votes are in the next story.' % v
            print('%s -> %s  [%s]' % ((c.get('from') or {}).get('name', '?'), msg, r['title'][:50]))
            if a.send:
                resp = zernio.api('POST', '/inbox/comments/' + r['video'], json={'accountId': acc, 'commentId': cid, 'message': msg})
                print('   ', resp.status_code, resp.text[:120])
                if resp.status_code < 300:
                    done[cid] = msg
                    n += 1
    if a.send:
        json.dump(done, open(REPLIED, 'w'), indent=1)
    print('replied: %d%s' % (n, '' if a.send else '  (dry run, use --send)'))


def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd', required=True)
    for name in ('report', 'reply'):
        p = sp.add_parser(name)
        p.add_argument('--days', type=int, default=14)
        if name == 'reply':
            p.add_argument('--send', action='store_true')
    a = ap.parse_args()
    {'report': cmd_report, 'reply': cmd_reply}[a.cmd](a)


if __name__ == '__main__':
    main()
