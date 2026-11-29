#!/usr/bin/env python3
"""Minimal Zernio client for the ThisTown channel (upload, schedule, analytics).

The API key is read from $ZERNIO_API_KEY. In the cloud automation the key is stored as a network
secret for zernio.com, so any placeholder value works there (the proxy injects the real one).
Never write the key into files or commit it.

  python3 tools/zernio.py accounts
  python3 tools/zernio.py upload out/x/final.mp4 out/x/meta.json [--thumb t.jpg] [--at 2026-12-01T15:00:00Z | --now]
  python3 tools/zernio.py analytics [--days 14]
  python3 tools/zernio.py posts [--limit 50]
"""
import argparse
import hashlib
import json
import os
import re
import sys
import time

import requests

BASE = 'https://zernio.com/api/v1'
HERE = os.path.dirname(os.path.abspath(__file__))
CHANNEL = json.load(open(os.path.join(HERE, '..', 'channel.json')))


def headers(extra=None):
    key = os.environ.get('ZERNIO_API_KEY', 'proxy-injected')
    h = {'Authorization': 'Bearer ' + key}
    h.update(extra or {})
    return h


def api(method, path, **kw):
    for attempt in range(4):
        r = requests.request(method, BASE + path, headers=headers(kw.pop('headers', None)), timeout=120, **kw)
        if r.status_code == 429 or r.status_code >= 500:
            time.sleep(2 ** attempt * 2)
            continue
        return r
    return r


def accounts():
    r = api('GET', '/accounts')
    r.raise_for_status()
    return r.json().get('accounts', [])


def channel_account_id():
    want = CHANNEL['username'].lower()
    for a in accounts():
        if a.get('platform') == 'youtube' and (a.get('username') or '').lower() == want:
            return a['_id']
    raise SystemExit('YouTube account %s is not connected to this Zernio key' % want)


def upload_media(path, content_type='video/mp4'):
    size = os.path.getsize(path)
    r = api('POST', '/media/presign', json={'filename': os.path.basename(path), 'contentType': content_type, 'size': size})
    r.raise_for_status()
    p = r.json()
    with open(path, 'rb') as f:
        put = requests.put(p['uploadUrl'], data=f, headers={'Content-Type': content_type}, timeout=600)
    put.raise_for_status()
    return p['publicUrl']


def check_title(meta):
    """Hard channel rules: every title starts with 'In This Town' and never contains roblox / animation."""
    rules = CHANNEL.get('titleRules', {})
    t = meta['title'].strip()
    bad = [w for w in rules.get('banned', []) if re.search(w, t, re.I)]
    if bad:
        raise SystemExit('TITLE RULE: title must not contain ' + ', '.join(bad) + ' -> ' + t)
    if rules.get('prefix') and not t.lower().startswith(rules['prefix'].lower()):
        raise SystemExit("TITLE RULE: title must start with '%s' -> %s" % (rules['prefix'], t))
    if len(t) > rules.get('maxLen', 100):
        raise SystemExit('TITLE RULE: title longer than %d chars' % rules.get('maxLen', 100))
    first3 = [h.lstrip('#').lower() for h in (meta.get('hashtags') or CHANNEL['defaultHashtags'])[:3]]
    if any('roblox' in h or 'anima' in h for h in first3):
        raise SystemExit('TITLE RULE: the first 3 hashtags are shown next to the title - keep roblox/animation out of them')


def build_content(meta):
    tags = ['#' + t.lstrip('#') for t in (meta.get('hashtags') or CHANNEL['defaultHashtags'])]
    desc = (meta.get('description') or '').strip()
    return (meta['title'].strip() + '\n\n' + desc + '\n\n' + ' '.join(tags)).strip()


def create_post(video_url, meta, thumb_url=None, at=None, now=False, tz='UTC', idem=None):
    check_title(meta)
    item = {'type': 'video', 'url': video_url}
    if thumb_url:
        item['thumbnail'] = thumb_url
    body = {
        'content': build_content(meta),
        'tags': meta.get('tags') or CHANNEL['defaultTags'],
        'mediaItems': [item],
        'platforms': [{
            'platform': 'youtube', 'accountId': CHANNEL['accountId'],
            'platformSpecificData': {
                'title': meta['title'][:100], 'visibility': 'public', 'categoryId': CHANNEL['categoryId'],
                'madeForKids': CHANNEL['madeForKids'], 'containsSyntheticMedia': CHANNEL.get('containsSyntheticMedia', False),
            },
        }],
    }
    if now:
        body['publishNow'] = True
    elif at:
        body['scheduledFor'] = at
        body['timezone'] = tz
    h = {'Idempotency-Key': idem} if idem else None
    r = api('POST', '/posts', json=body, headers=h)
    return r


def cmd_upload(a):
    meta = json.load(open(a.meta))
    if channel_account_id() != CHANNEL['accountId']:
        raise SystemExit('accountId in channel.json does not match the connected account')
    url = upload_media(a.video)
    print('uploaded video ->', url)
    thumb = upload_media(a.thumb, 'image/jpeg') if a.thumb else None
    idem = hashlib.sha1((meta['title'] + str(a.at or 'now') + os.path.basename(a.video)).encode()).hexdigest()[:32]
    r = create_post(url, meta, thumb, a.at, a.now, a.tz, idem)
    print('HTTP', r.status_code)
    try:
        data = r.json()
    except Exception:
        print(r.text[:500]); sys.exit(1)
    post = data.get('post', {})
    print(json.dumps({'id': post.get('_id'), 'status': post.get('status'), 'scheduledFor': post.get('scheduledFor'),
                      'platforms': post.get('platforms')}, indent=1))
    if r.status_code >= 300:
        print(json.dumps(data)[:800]); sys.exit(1)
    return data


def cmd_retitle(a):
    """Change title/description/hashtags of a scheduled post (PUT) or, with --published, of a live video (edit endpoint)."""
    meta = json.load(open(a.meta)); check_title(meta)
    if a.published:  # live YouTube video: title/description/tags go through update-metadata (the edit endpoint only changes the description)
        tags = ['#' + t.lstrip('#') for t in (meta.get('hashtags') or CHANNEL['defaultHashtags'])]
        r = api('POST', '/posts/%s/update-metadata' % a.post_id, json={
            'platform': 'youtube', 'accountId': CHANNEL['accountId'], 'title': meta['title'][:100],
            'description': ((meta.get('description') or '').strip() + '\n\n' + ' '.join(tags)).strip(), 'tags': meta.get('tags') or CHANNEL['defaultTags']})
    else:
        body = {'content': build_content(meta), 'tags': meta.get('tags') or CHANNEL['defaultTags'],
                'platforms': [{'platform': 'youtube', 'accountId': CHANNEL['accountId'],
                               'platformSpecificData': {'title': meta['title'][:100], 'visibility': 'public', 'categoryId': CHANNEL['categoryId'],
                                                        'madeForKids': CHANNEL['madeForKids'], 'containsSyntheticMedia': CHANNEL.get('containsSyntheticMedia', False)}}]}
        r = api('PUT', '/posts/%s' % a.post_id, json=body)
    print('HTTP', r.status_code, r.text[:600])
    return r


def cmd_analytics(a):
    from datetime import date, timedelta
    to = date.today(); fr = to - timedelta(days=a.days)
    r = api('GET', '/analytics', params={'platform': 'youtube', 'fromDate': fr.isoformat(), 'toDate': to.isoformat()})
    r.raise_for_status()
    data = r.json()
    print(json.dumps(data, indent=1)[:6000] if a.raw else '')
    return data


def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd')
    sp.add_parser('accounts')
    u = sp.add_parser('upload'); u.add_argument('video'); u.add_argument('meta'); u.add_argument('--thumb'); u.add_argument('--at'); u.add_argument('--now', action='store_true'); u.add_argument('--tz', default='UTC')
    rt = sp.add_parser('retitle'); rt.add_argument('post_id'); rt.add_argument('meta'); rt.add_argument('--published', action='store_true')
    an = sp.add_parser('analytics'); an.add_argument('--days', type=int, default=14); an.add_argument('--raw', action='store_true')
    po = sp.add_parser('posts'); po.add_argument('--limit', type=int, default=50)
    a = ap.parse_args()
    if a.cmd == 'accounts':
        for x in accounts():
            print(x.get('platform'), x.get('username'), x['_id'], 'followers', x.get('followersCount'), x.get('platformStatus'))
    elif a.cmd == 'upload':
        cmd_upload(a)
    elif a.cmd == 'retitle':
        cmd_retitle(a)
    elif a.cmd == 'analytics':
        cmd_analytics(a)
    elif a.cmd == 'posts':
        r = api('GET', '/posts', params={'limit': a.limit}); print(json.dumps(r.json(), indent=1)[:5000])
    else:
        ap.print_help()


if __name__ == '__main__':
    main()
