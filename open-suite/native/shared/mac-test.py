#!/usr/bin/env python3
"""Startet jede Mac-App zweimal mit Selbsttest (zweiter Start prüft das Wiederöffnen) und fotografiert den Bildschirm."""
import glob, json, os, subprocess as sp, sys, tempfile, time
S = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); rep = {}
for a in sorted(glob.glob(os.path.join(S, 'release/macos/apps/*.app'))):
    n = os.path.basename(a)[:-4]; res = []
    for k in range(2):
        f = os.path.join(tempfile.mkdtemp(), 'st.json'); p = sp.Popen([f'{a}/Contents/MacOS/{n}', '--selftest', f], stdout=sp.DEVNULL, stderr=sp.PIPE)
        for _ in range(90):
            if os.path.exists(f) or p.poll() is not None: break
            time.sleep(.5)
        time.sleep(1.2)
        if k == 0: sp.run(['screencapture', '-x', '-t', 'jpg', os.path.join(OUT, f'mac-{n}.jpg')])
        p.terminate()
        try: err = p.communicate(timeout=8)[1]
        except sp.TimeoutExpired: p.kill(); err = p.communicate()[1]
        try: res.append(json.load(open(f)))
        except Exception as e: res.append({'ok': False, 'errors': [str(e), err.decode(errors='replace')[-800:]]})
        time.sleep(.5)
    rep[n] = res; print(n, json.dumps(res, ensure_ascii=False), flush=True)
json.dump(rep, open(os.path.join(OUT, 'mac.json'), 'w'), ensure_ascii=False, indent=1)
sys.exit(0 if len(rep) == 12 and all(x.get('ok') for r in rep.values() for x in r) and all(r[1].get('reopened') for r in rep.values()) else 1)
