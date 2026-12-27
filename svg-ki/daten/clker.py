"""Clker (CC0) entpacken; Dateien mit verlorenen Verlaufsfarben ueberspringen."""
import io, json, sys, zstandard
for f in sys.argv[1:]:
    for l in io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(open(f, 'rb')), encoding='utf8'):
        d = json.loads(l); s = d['svg_content']
        if len(s) < 60000 and '<stop/>' not in s and '<stop>' not in s and 'url(#' not in s: print(json.dumps({'id': d['id'], 'title': d.get('title') or '', 'tags': d.get('tags'), 'svg': s}))
