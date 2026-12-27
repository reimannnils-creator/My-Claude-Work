"""Baut alphart-visot.html: eine Datei mit Oberflaeche, Code und Rechenkern. Die Gewichte (.bin) laedt man darin."""
import base64, os, subprocess
D = os.path.dirname(os.path.abspath(__file__))
subprocess.run(['clang', '--target=wasm32', '-O3', '-msimd128', '-mbulk-memory', '-nostdlib', '-Wl,--no-entry', '-Wl,--max-memory=4294967296', '-o', D + '/kern.wasm', D + '/kern.c'], check=True)
js = '\n'.join(open(f'{D}/js/{n}.js').read() for n in ('text', 'svg', 'modell', 'arbeiter'))
assert '</script' not in js
s = open(D + '/seite.html').read().replace('@@JS@@', js).replace('@@WASM@@', base64.b64encode(open(D + '/kern.wasm', 'rb').read()).decode())
open(D + '/alphart-visot.html', 'w').write(s); print('alphart-visot.html', len(s) // 1024, 'KB')
