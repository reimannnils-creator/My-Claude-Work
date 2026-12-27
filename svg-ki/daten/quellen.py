"""Waehlt die Iconify-Sets aus: nur freie Lizenzen ohne Weitergabe-/Nichtkommerziell-Klausel, keine Marken-Sets."""
import json, sys
J = sys.argv[1]
c = json.load(open(f'{J}/collections.json'))
OK = ('MIT', 'Apache-2.0', 'ISC', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-3.0', 'OFL-1.1', 'Unlicense', 'BSD-3-Clause')
RAUS = {'vscode-icons', 'devicon', 'devicon-plain', 'file-icons', 'material-icon-theme', 'skill-icons', 'catppuccin', 'gcp', 'k8s', 'unjs',
        'nonicons', 'brandico', 'svg-spinners', 'line-md', 'academicons', 'fa7-brands', 'fa6-brands', 'fa-brands', 'token', 'token-branded'}
out = []
for k, v in c.items():
    if v['license'].get('spdx') in OK and v.get('category') != 'Logos' and k not in RAUS: out.append((k, v['total'], v['license']['spdx'], v['license'].get('url', ''), v['name'], (v.get('author') or {}).get('name', '')))
if len(sys.argv) > 2:
    json.dump([dict(zip(('set', 'n', 'lizenz', 'url', 'name', 'autor'), o)) for o in out], open(sys.argv[2], 'w'), indent=0, ensure_ascii=False)
print(' '.join(f'{J}/json/{o[0]}.json' for o in out)); print(len(out), sum(o[1] for o in out), file=sys.stderr)
