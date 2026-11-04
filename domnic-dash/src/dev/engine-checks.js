// DashGL – automatische Browser-Prüfungen (Pixel lesen). Ergebnis in window.__checks.
// #gl1 = WebGL1, #noext = ohne optionale Erweiterungen.
import * as E from '../engine/index.js';

if (location.hash.includes('gl1')) window.__webgl1 = true;
if (location.hash.includes('noext')) window.__dglNoExt = ['*'];
const canvas = document.getElementById('game');
const r = new E.Renderer(canvas, { quality: 'high' });
r.setSize(64, 64, 1);
const out = { webgl: 0, results: {} };
const check = (name, ok, info) => { out.results[name] = ok ? 'ok' : 'FEHLER ' + (info !== undefined ? JSON.stringify(info) : ''); };

// Pixel aus einem Offscreen-Bild lesen (renderToImage → Canvas)
async function pixels(scene, cam, opts = {}) {
  const url = r.renderToImage(scene, cam, 64, 64, opts);
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, 64, 64).data;
}
const px = (d, x, y) => { const o = (y * 64 + x) * 4; return [d[o], d[o + 1], d[o + 2], d[o + 3]]; };
function baseScene() {
  const s = new E.Scene();
  s.background = new E.Color(0x000000);
  s.ambient = { sky: new E.Color(0xffffff), ground: new E.Color(0xffffff), intensity: 1 };
  s.env = { top: new E.Color(0), horizon: new E.Color(0), bottom: new E.Color(0), intensity: 0 };
  return s;
}
function cam(z = 3) { const c = new E.PerspectiveCamera(40, 1, 0.1, 100); c.position.set(0, 0, z); c.lookAt(0, 0, 0); return c; }
function solidTex(hex) { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = hex; g.fillRect(0, 0, 4, 4); return E.Texture.fromCanvas(c); }

async function run() {
  out.webgl = r.webglVersion;
  E.bend.h = 0; E.bend.v = 0;
  r.post = { bloomStrength: 0, saturation: 1, contrast: 1, exposure: 1 };

  // 1) Mehrere Texturen: schon im ersten Bild richtig zugeordnet
  {
    const s = baseScene();
    const nm = E.Texture.fromData(new Uint8Array([128, 128, 255, 255]), 1, 1, {});
    const m = new E.Mesh(E.geo.planeXY(4, 4), new E.UnlitMaterial({ map: solidTex('#ff0000') }));
    const m2 = new E.Mesh(E.geo.planeXY(4, 4), new E.LitMaterial({ map: solidTex('#00ff00'), normalMap: nm, roughnessMap: solidTex('#ffffff') }));
    s.add(m);
    const a = await pixels(s, cam());
    s.remove(m); s.add(m2);
    const b1 = await pixels(s, cam());
    const b2 = await pixels(s, cam());
    const p1 = px(b1, 32, 32), p2 = px(b2, 32, 32);
    check('map+normalMap erstes Bild = zweites Bild', Math.abs(p1[0] - p2[0]) + Math.abs(p1[1] - p2[1]) + Math.abs(p1[2] - p2[2]) < 6 && p1[1] > p1[2] + 40, { p1, p2 });
    check('Unlit-Textur rot', px(a, 32, 32)[0] > 200 && px(a, 32, 32)[1] < 40, px(a, 32, 32));
  }
  // 2) Gespiegelter Knoten (negative Skalierung) zeigt die Außenseite
  {
    const s = baseScene();
    const box = new E.Mesh(E.geo.box(1, 1, 1), new E.UnlitMaterial({ color: 0x3060ff }));
    box.scale.set(-1.5, 1.5, 1.5);
    s.add(box);
    const d = await pixels(s, cam());
    check('Spiegelung: Vorderseiten sichtbar', px(d, 32, 32)[2] > 150, px(d, 32, 32));
  }
  // 3) Eigenes Instanz-Attribut in Hooks
  {
    const s = baseScene();
    const im = new E.InstancedMesh(E.geo.box(0.8, 0.8, 0.8), new E.UnlitMaterial({
      color: 0xffffff,
      hooks: { vertexHead: 'attribute float aHue;\nvarying float vHue;', vertex: 'vHue = aHue;', fragmentHead: 'varying float vHue;', fragment: 'albedo = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), vHue);' },
    }), 2);
    im.setTransformAt(0, -0.6, 0, 0); im.setTransformAt(1, 0.6, 0, 0);
    im.setInstanceAttribute('aHue', 1);
    im.setAttributeAt('aHue', 0, 0); im.setAttributeAt('aHue', 1, 1);
    im.needsUpdate = true;
    s.add(im);
    const d = await pixels(s, cam(4));
    const L = px(d, 20, 32), R = px(d, 44, 32);
    check('Instanz-Attribut wirkt je Instanz', L[0] > 150 && L[2] < 60 && R[2] > 150 && R[0] < 60, { L, R });
  }
  // 4) Transparentes Vorschaubild: additives Glühen bekommt Deckkraft
  {
    const s = baseScene();
    s.background = null;
    const glow = new E.Mesh(E.geo.planeXY(1.5, 1.5), new E.UnlitMaterial({ color: 0xffaa00, intensity: 2, blending: 'additive', transparent: true, depthWrite: false }));
    s.add(glow);
    const d = await pixels(s, cam(), { transparent: true });
    const c = px(d, 32, 32), corner = px(d, 2, 2);
    check('Glow-Alpha im transparenten Bild', c[3] > 200 && corner[3] < 8, { c, corner });
    const d2 = await pixels(s, cam(), { transparent: true, glowAlpha: false });
    check('ohne glowAlpha bleibt Additives durchsichtig', px(d2, 32, 32)[3] < 8, px(d2, 32, 32));
  }
  // 5) Schatten mit autoUpdate = false bleibt erhalten
  {
    const s = baseScene();
    s.ambient.intensity = 0.05;
    const sun = new E.DirectionalLight(0xffffff, 3); sun.direction.set(0.7, 1, 0).normalize(); sun.castShadow = true; sun.shadow.extent = 4;
    s.sun = sun;
    const ground = new E.Mesh(E.geo.plane(6, 6), new E.LitMaterial({ color: 0xffffff, roughness: 1 })); ground.receiveShadow = true;
    const blocker = new E.Mesh(E.geo.box(1, 0.2, 1), new E.LitMaterial({ color: 0xffffff })); blocker.position.y = 1; blocker.castShadow = true;
    s.add(ground, blocker);
    const c = new E.PerspectiveCamera(50, 1, 0.1, 50); c.position.set(0, 4, 0.01); c.lookAt(0, 0, 0);
    blocker.visible = true;
    const d1 = await pixels(s, c);
    sun.shadow.autoUpdate = false;
    const d2 = await pixels(s, c);
    // Sonne schräg (+x): Schatten des Blocks liegt bei x ≈ -0.7 (Pixel ~15), rechts ist Licht
    const lit = px(d1, 55, 32), shade1 = px(d1, 15, 32), shade2 = px(d2, 15, 32);
    check('Schatten sichtbar', lit[0] > shade1[0] + 60, { lit, shade1 });
    check('Schatten bleibt mit autoUpdate=false', Math.abs(shade1[0] - shade2[0]) < 6, { shade1, shade2 });
    sun.shadow.autoUpdate = true;
  }
  // 6) Biegung: Objekt außerhalb des ungebogenen Sichtfelds wird nicht wegsortiert
  {
    const s = baseScene();
    const far = new E.Mesh(E.geo.box(2, 2, 2), new E.UnlitMaterial({ color: 0x00ff00 }));
    far.position.set(-30, 0, -100);
    s.add(far);
    const c = new E.PerspectiveCamera(30, 1, 0.1, 400); c.position.set(0, 0, 0); c.lookAt(0, 0, -100);
    E.bend.h = 0.003; E.bend.v = 0; E.bend.refZ = 0; E.bend.start = 0;
    r.render(s, c);
    const culled = r.info.culled;
    const d = await pixels(s, c);
    E.bend.h = 0;
    let green = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 150 && d[i] < 80) green++;
    check('gebogenes Objekt nicht weggeschnitten', culled === 0 && green > 4, { culled, green });
  }
  // 7) Uint32-Index (> 65535 Vertices) zeichnet überall
  {
    const s = baseScene();
    const g = E.geo.plane(4, 4, 300, 300);
    check('Uint32-Index erzeugt', g.index.array instanceof Uint32Array, g.vertexCount);
    s.add(new E.Mesh(g, new E.UnlitMaterial({ color: 0xffffff })));
    const d = await pixels(s, (() => { const c = new E.PerspectiveCamera(40, 1, 0.1, 50); c.position.set(0, 4, 0.01); c.lookAt(0, 0, 0); return c; })());
    check('Uint32-Index sichtbar', px(d, 32, 32)[0] > 200, px(d, 32, 32));
  }
  // 8) Normal-Map-Ausrichtung: Kuppel, Licht von links bzw. oben -> linke bzw. obere Hälfte heller
  {
    const N = 64, data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      // Kuppel: Höhe h = sqrt(1 - r²); Normale (-dh/dx, -dh/dy, 1); Zeile 0 = unten (v = 0)
      const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, q = Math.min(0.95, u * u + v * v), h = Math.sqrt(1 - q);
      let nx = u / h, ny = v / h, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const o = (y * N + x) * 4; data[o] = (nx * 0.5 + 0.5) * 255; data[o + 1] = (ny * 0.5 + 0.5) * 255; data[o + 2] = (nz * 0.5 + 0.5) * 255; data[o + 3] = 255;
    }
    const nm = E.Texture.fromData(data, N, N, { wrap: 'clamp' });
    for (const [name, dir, A, B] of [['links', [-1, 0, 0.35], [16, 32], [48, 32]], ['oben', [0, 1, 0.35], [32, 16], [32, 48]]]) {
      const s = baseScene(); s.ambient.intensity = 0;
      const sun = new E.DirectionalLight(0xffffff, 2); sun.direction.set(...dir).normalize(); s.sun = sun;
      s.add(new E.Mesh(E.geo.planeXY(1.2, 1.2), new E.LitMaterial({ color: 0xffffff, roughness: 1, normalMap: nm })));
      const d = await pixels(s, cam(1.7));
      const a = px(d, A[0], A[1]), b = px(d, B[0], B[1]);
      check('Normal-Map erhaben (Licht ' + name + ')', !r.core.derivatives || a[0] > b[0] + 30, { a, b, deriv: r.core.derivatives });
    }
  }
  // 9) Kontext: keine GL-Fehler
  const err = r.gl.getError();
  check('kein GL-Fehler', err === 0, err);
  window.__checks = out;
  document.title = 'checks done';
}
window.__engine = { E, r, ready: false };
run().then(() => { window.__engine.ready = true; }).catch((e) => { out.error = String(e && e.stack || e); window.__checks = out; window.__engine.ready = true; });
const boot = document.getElementById('boot'); if (boot) boot.remove();
