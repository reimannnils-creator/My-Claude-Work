"""Liest SVGFind/SVGRepo (jsonl.zst), filtert aus und schreibt eine Zeile je SVG fuer 'kurve-daten jsonl'.  web.py DATEI..."""
import io, json, os, sys, zstandard
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from filter import erlaubt

raus = gesehen = 0
for f in sys.argv[1:]:
    with open(f, 'rb') as h:
        for l in io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(h), encoding='utf-8'):
            gesehen += 1
            d = json.loads(l); s = d.get('svg_content') or ''; t = (d.get('title') or '').strip(); tags = [str(x) for x in (d.get('tags') or [])][:8]; p = d.get('data_pack') or ''
            if not t or not s or len(s) > 40000 or not erlaubt(t, tags, p): raus += 1; continue
            sys.stdout.write(json.dumps({'id': d.get('id'), 'title': t, 'tags': tags, 'pack': p, 'svg': s}, ensure_ascii=False) + '\n')
print(f'web.py: {gesehen} gelesen, {raus} ausgefiltert', file=sys.stderr)
