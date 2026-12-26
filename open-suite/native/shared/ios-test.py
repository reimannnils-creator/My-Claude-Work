#!/usr/bin/env python3
"""Startet jede App im iPhone-/iPad-Simulator (Selbsttest, zweiter Start prüft das Wiederöffnen) und macht Bildschirmfotos."""
import json, os, subprocess as sp, sys, time, glob
S = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
run = lambda *a, **k: sp.run(a, capture_output=True, text=True, **k)
sims = json.loads(run('xcrun', 'simctl', 'list', 'devices', 'available', '-j').stdout)['devices']
def find(pat):
    for rt in sorted(sims, reverse=True, key=lambda r: [int(x) if x.isdigit() else 0 for x in r.split('iOS-')[-1].split('-')] if 'iOS-' in r else [0]):
        if 'iOS-' not in rt: continue
        for d in sims[rt]:
            if d['name'].startswith(pat): return d['udid'], d['name'], rt.split('.')[-1]
KIND = sys.argv[2]; devs = {KIND: find('iPhone 1') if KIND == 'iphone' else find('iPad Pro') or find('iPad')}; print(devs, flush=True)
apps = sorted(glob.glob(os.path.join(S, 'native/apple/build/ddsim/Build/Products/Release-iphonesimulator/*.app'))); rep = {}
for kind, dev in devs.items():
    if not dev: continue
    u = dev[0]; run('xcrun', 'simctl', 'boot', u); run('xcrun', 'simctl', 'bootstatus', u, '-b', timeout=400)
    run('xcrun', 'simctl', 'status_bar', u, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100')
    for a in apps:
        n = os.path.basename(a)[:-4]; b = 'com.nilsreimann.' + n.lower(); r = run('xcrun', 'simctl', 'install', u, a); key = f'{kind}/{n}'; res = []
        for k in range(2 if kind == 'iphone' else 1):
            box = run('xcrun', 'simctl', 'get_app_container', u, b, 'data').stdout.strip(); f = os.path.join(box, 'tmp', f'selftest-{k}.json')
            l = run('xcrun', 'simctl', 'launch', '--terminate-running-process', u, b, '--selftest', f); t0 = time.time()
            # Die allererste App startet auf dem kalten Simulator WebKit mit: dort länger warten
            while not os.path.exists(f) and time.time() - t0 < (150 if not rep and k == 0 else 90): time.sleep(.5)
            print(f'  {n} Start {k + 1}: {time.time() - t0:.1f} s', flush=True)
            try: res.append(json.load(open(f)))
            except Exception as e: res.append({'ok': False, 'errors': [str(e), l.stderr[-300:], r.stderr[-300:]], 'schritt': open(f + '.schritt').read() if os.path.exists(f + '.schritt') else 'Seite nie bereit'})
            time.sleep(1.2)
            if k == 0: run('xcrun', 'simctl', 'io', u, 'screenshot', os.path.join(OUT, f'{kind}-{n}.png'))
            time.sleep(.8); run('xcrun', 'simctl', 'terminate', u, b)
        rep[key] = res; print(key, json.dumps(res, ensure_ascii=False), flush=True)
    run('xcrun', 'simctl', 'shutdown', u)
json.dump(rep, open(os.path.join(OUT, f'{KIND}.json'), 'w'), ensure_ascii=False, indent=1)
sys.exit(0 if rep and all(x.get('ok') for r in rep.values() for x in r) and all(r[1].get('reopened') for k, r in rep.items() if k.startswith('iphone')) else 1)
