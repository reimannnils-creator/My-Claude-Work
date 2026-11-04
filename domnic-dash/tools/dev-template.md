Dev-Harness-Muster (Beispiel src/dev/ball-gallery.js):
  import { installBend } from '../core/bend.js';
  installBend();
  ... eigene Szene / Renderer aufbauen, nur EIGENE Module + core importieren ...
Bauen:  node build.mjs --entry src/dev/ball-gallery.js --out <SCRATCH>/ball-gallery.html --title "Ball Gallery"
Shot:   node tools/shot.mjs --html <SCRATCH>/ball-gallery.html --out <SCRATCH>/g1.png --wait 4000
Ansehen: Read-Tool auf die PNG-Datei.
