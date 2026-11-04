// Fernkulisse: zwei Panorama-Zylinder (fern/mittel) mit prozedural gemalten Silhouetten.
// Folgen der Kamera, drehen sich mit der Kurvenfahrt (Parallaxe), überblenden zwischen Zonen.
import * as E from '../engine/index.js';
import { rng, fbm2, noise2 } from './util.js';
import { cvs, toTex } from './tex.js';

const TW = 2048, TH = 256;

function ridge(r, w, base, amp, freq, oct, seed, sharp = 0) {
  const ys = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const u = x / w;
    // kachelbar: auf Kreis abbilden
    const a = u * Math.PI * 2;
    let n = fbm2(Math.cos(a) * freq + seed, Math.sin(a) * freq + seed * 1.7, oct);
    if (sharp) n = Math.pow(1 - Math.abs(n * 2 - 1), 1 + sharp) * 0.5 + n * 0.5;
    ys[x] = base + amp * n;
  }
  return ys;
}

function fillRidge(g, ys, colTop, colBot, topY = 0) {
  const grd = g.createLinearGradient(0, topY, 0, TH);
  grd.addColorStop(0, colTop); grd.addColorStop(1, colBot);
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(0, TH);
  for (let x = 0; x < ys.length; x++) g.lineTo(x, TH - ys[x]);
  g.lineTo(TW, TH);
  g.closePath();
  g.fill();
}

/** Zeichnet eine Kulissen-Ebene. def: { kind, seed, top, bottom, h, ... } */
function paintLayer(def) {
  const { c, g } = cvs(TW, TH);
  const r = rng(def.seed || 1);
  const H = def.h ?? 0.45;
  const top = def.top, bot = def.bottom;
  switch (def.kind) {
    case 'islands': {
      // flache Inseln + vereinzelte Felsnadeln
      const ys = new Float32Array(TW).fill(TH * 0.18);
      for (let i = 0; i < 14; i++) {
        const cx = r() * TW, w = 80 + r() * 260, h = TH * (0.05 + r() * H * 0.5);
        for (let x = -w; x <= w; x++) {
          const t = x / w;
          const y = TH * 0.18 + h * Math.pow(Math.max(0, 1 - t * t), 0.7) * (0.85 + 0.15 * noise2((cx + x) * 0.05, i));
          const xi = ((Math.round(cx + x) % TW) + TW) % TW;
          ys[xi] = Math.max(ys[xi], y);
        }
      }
      for (let i = 0; i < (def.stacks ?? 4); i++) {
        const cx = r() * TW, w = 10 + r() * 14, h = TH * (0.12 + r() * H * 0.35);
        for (let x = -w; x <= w; x++) {
          const t = Math.abs(x / w);
          const y = TH * 0.18 + h * (1 - Math.pow(t, 3)) * (0.9 + 0.1 * r());
          const xi = ((Math.round(cx + x) % TW) + TW) % TW;
          ys[xi] = Math.max(ys[xi], y);
        }
      }
      fillRidge(g, ys, top, bot, TH * (1 - H));
      break;
    }
    case 'mountains':
    case 'peaks': {
      const ys = ridge(r, TW, TH * 0.2, TH * H, def.freq ?? 2.2, 5, def.seed || 1, def.kind === 'peaks' ? 2.5 : 0);
      fillRidge(g, ys, top, bot, TH * (1 - H - 0.2));
      if (def.snow) {
        g.save();
        g.beginPath(); g.moveTo(0, TH);
        for (let x = 0; x < TW; x++) g.lineTo(x, TH - ys[x]);
        g.lineTo(TW, TH); g.closePath(); g.clip();
        g.fillStyle = def.snow;
        g.beginPath(); g.moveTo(0, 0);
        for (let x = 0; x < TW; x++) {
          const cap = ys[x] - (TH * 0.06 + 18 * noise2(x * 0.04, 3.3) + 10 * noise2(x * 0.2, 1.1));
          g.lineTo(x, TH - Math.max(cap, TH * (0.2 + H * 0.55)));
        }
        g.lineTo(TW, 0); g.closePath(); g.fill();
        // Schattenseite
        g.globalAlpha = 0.25; g.fillStyle = bot;
        for (let x = 1; x < TW; x++) if (ys[x] > ys[x - 1]) g.fillRect(x, TH - ys[x], 1, ys[x]);
        g.restore();
      }
      break;
    }
    case 'spires': {
      const ys = ridge(r, TW, TH * 0.22, TH * H * 0.45, 3.0, 4, def.seed || 2);
      for (let i = 0; i < 46; i++) {
        const cx = r() * TW, w = 6 + r() * 26, h = TH * (0.12 + r() * H * 0.9);
        const lean = (r() - 0.5) * 0.4;
        for (let x = -w; x <= w; x++) {
          const t = Math.abs(x / w);
          const y = TH * 0.22 + h * (1 - Math.pow(t, 1.4)) + lean * x;
          const xi = ((Math.round(cx + x) % TW) + TW) % TW;
          ys[xi] = Math.max(ys[xi], y);
        }
      }
      // Tafelberge
      for (let i = 0; i < 5; i++) {
        const cx = r() * TW, w = 60 + r() * 120, h = TH * (0.3 + r() * 0.2);
        for (let x = -w; x <= w; x++) {
          const t = Math.abs(x / w);
          const y = TH * 0.22 + h * Math.min(1, (1 - t) * 4) + noise2(x * 0.1, i) * 6;
          const xi = ((Math.round(cx + x) % TW) + TW) % TW;
          ys[xi] = Math.max(ys[xi], y);
        }
      }
      fillRidge(g, ys, top, bot, TH * (1 - H));
      if (def.glow) {
        for (let i = 0; i < 70; i++) {
          const x = r() * TW; const yy = TH - ys[Math.floor(x)] * (0.3 + r() * 0.6);
          g.fillStyle = def.glow; g.globalAlpha = 0.85;
          g.beginPath(); g.moveTo(x, yy - 6 - r() * 8); g.lineTo(x + 2.5, yy); g.lineTo(x - 2.5, yy); g.fill();
        }
        g.globalAlpha = 1;
      }
      break;
    }
    case 'skyline': {
      const baseY = TH * 0.16;
      for (let pass = 0; pass < 2; pass++) {
        let x = 0;
        while (x < TW) {
          const w = 14 + r() * 42;
          const h = TH * (0.12 + Math.pow(r(), 1.6) * H * (pass ? 0.75 : 1));
          const col = pass ? bot : top;
          g.fillStyle = col;
          g.fillRect(x, TH - baseY - h, w, h + baseY);
          if (r() < 0.25) g.fillRect(x + w * 0.45, TH - baseY - h - 14 - r() * 20, 2, 30);   // Antenne
          if (r() < 0.2) { g.fillRect(x + 3, TH - baseY - h - 6, w - 6, 6); }
          // Fenster
          if (def.windows) {
            const cw = 4, chh = 5;
            for (let wy = TH - baseY - h + 6; wy < TH - baseY - 4; wy += chh + 3) {
              for (let wx = x + 3; wx < x + w - 4; wx += cw + 3) {
                if (r() < (pass ? 0.18 : 0.3)) {
                  g.fillStyle = def.windows[Math.floor(r() * def.windows.length)];
                  g.fillRect(wx, wy, cw, chh);
                }
              }
            }
          }
          // Neon-Kante
          if (def.neon && r() < 0.18) {
            g.fillStyle = def.neon[Math.floor(r() * def.neon.length)];
            g.fillRect(x, TH - baseY - h, w, 2);
            if (r() < 0.5) g.fillRect(x + w - 2, TH - baseY - h, 2, h * 0.6);
          }
          x += w + (pass ? 6 + r() * 30 : 1 + r() * 8);
        }
      }
      break;
    }
    case 'volcano': {
      const ys = ridge(r, TW, TH * 0.18, TH * H * 0.35, 2.5, 4, def.seed || 3);
      const cones = [];
      for (let i = 0; i < 4; i++) {
        const cx = (i + r() * 0.6) * TW / 4, w = 160 + r() * 140, h = TH * (0.35 + r() * H * 0.6);
        cones.push({ cx, w, h });
        for (let x = -w; x <= w; x++) {
          const t = Math.abs(x / w);
          const y = TH * 0.18 + h * Math.max(0, 1 - t) * (t < 0.12 ? 0.92 + t * 0.6 : 1) + noise2(x * 0.08, i) * 6;
          const xi = ((Math.round(cx + x) % TW) + TW) % TW;
          ys[xi] = Math.max(ys[xi], y);
        }
      }
      // Fabrik-Silhouetten
      for (let i = 0; i < 30; i++) {
        const cx = r() * TW, w = 6 + r() * 30, h = TH * (0.1 + r() * 0.22);
        for (let x = 0; x < w; x++) { const xi = Math.floor(cx + x) % TW; ys[xi] = Math.max(ys[xi], TH * 0.18 + h); }
        if (r() < 0.6) { const xi = Math.floor(cx + w * 0.5) % TW; for (let k = 0; k < 4; k++) ys[(xi + k) % TW] = Math.max(ys[(xi + k) % TW], TH * 0.18 + h + 30 + r() * 30); }
      }
      fillRidge(g, ys, top, bot, TH * (1 - H));
      if (def.lava) {
        g.strokeStyle = def.lava; g.lineWidth = 2.5; g.globalAlpha = 0.9;
        for (const cn of cones) {
          for (let k = 0; k < 3; k++) {
            g.beginPath();
            let x = cn.cx + (r() - 0.5) * 12, y = TH - (TH * 0.18 + cn.h * 0.97);
            g.moveTo(x, y);
            for (let s = 0; s < 12; s++) { x += (r() - 0.5) * 10 + (k - 1) * 4; y += cn.h / 14; g.lineTo(x, y); }
            g.stroke();
          }
          const gr = g.createRadialGradient(cn.cx, TH - (TH * 0.18 + cn.h), 2, cn.cx, TH - (TH * 0.18 + cn.h), 40);
          gr.addColorStop(0, def.lava); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(cn.cx - 40, TH - (TH * 0.18 + cn.h) - 40, 80, 80);
        }
        for (let i = 0; i < 120; i++) {
          const x = r() * TW, y = TH - ys[Math.floor(x)] * (0.2 + r() * 0.5);
          g.fillStyle = def.lights || def.lava; g.fillRect(x, y, 2, 2);
        }
        g.globalAlpha = 1;
      }
      break;
    }
    case 'floating': {
      // Wolkenbank unten + schwebende Inseln mit zerklüfteter Unterseite
      const ys = ridge(r, TW, TH * 0.1, TH * 0.14, 4.0, 4, def.seed || 5);
      g.fillStyle = bot;
      g.beginPath(); g.moveTo(0, TH);
      for (let x = 0; x < TW; x++) g.lineTo(x, TH - ys[x] - 12 * Math.abs(Math.sin(x * 0.025 + noise2(x * 0.01, 2) * 6)));
      g.lineTo(TW, TH); g.closePath(); g.fill();
      for (let i = 0; i < 18; i++) {
        const cx = r() * TW, cy = TH * (0.3 + r() * H * 0.75), w = 14 + r() * 46;
        const depth = w * (0.9 + r() * 0.9);
        g.fillStyle = top;
        g.beginPath();
        g.moveTo(cx - w, cy);
        const n = 9;
        for (let k = 1; k < n; k++) {
          const t = k / n, x = cx - w + 2 * w * t;
          const prof = Math.pow(Math.sin(t * Math.PI), 0.8);
          g.lineTo(x + (r() - 0.5) * 4, cy + depth * prof * (0.6 + 0.4 * r()));
        }
        g.lineTo(cx + w, cy);
        g.closePath(); g.fill();
        g.fillStyle = def.tree || top;
        g.fillRect(cx - w, cy - 3, w * 2, 4);
        for (let k = 0; k < 3 + (w / 12 | 0); k++) { g.beginPath(); g.arc(cx - w * 0.75 + r() * w * 1.5, cy - 3, 3 + r() * 6, Math.PI, 0); g.fill(); }
      }
      break;
    }
  }
  // Kachelung horizontal sicherstellen: 2-px-Überblendung an der Naht
  return c;
}

export function createBackdrop() {
  const group = new E.Group();
  group.name = 'backdrop';
  const geoCache = new Map();
  const mkGeo = (R) => {
    if (geoCache.has(R)) return geoCache.get(R);
    const H = R * 0.42;
    const g = E.geo.cylinder(R, R, H, 96, 1, true);
    g.translate(0, H / 2 - R * 0.085, 0);
    geoCache.set(R, g);
    return g;
  };
  const layers = new Map(); // zoneId -> [{mesh, mat, k}]

  function makeMat(tex, glow, fogMix) {
    return new E.ShaderMaterial({
      uniforms: {
        map: { value: tex }, uFogCol: { value: new E.Color() }, uFog: { value: fogMix },
        uOpacity: { value: 0 }, uGlow: { value: glow },
      },
      vertex: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(position, 1.0));
        }
      `,
      fragment: /* glsl */`
        uniform sampler2D map; uniform vec3 uFogCol; uniform float uFog, uOpacity, uGlow;
        varying vec2 vUv;
        void main() {
          vec4 t = texture2D(map, vec2(vUv.x * 2.0, vUv.y));
          if (t.a < 0.01) discard;
          vec3 col = dd_toLinear(t.rgb);
          float lum = max(max(col.r, col.g), col.b);
          col *= 1.0 + smoothstep(0.35, 0.9, lum) * uGlow;
          float base = smoothstep(0.15, 0.34, vUv.y);
          col = mix(uFogCol, col, (1.0 - uFog) * base);
          gl_FragColor = vec4(col, t.a * uOpacity);
        }
      `,
      side: 'back', transparent: true, depthWrite: false, fog: false, noBend: true,
    });
  }

  return {
    group,
    build(zoneId, defs) {
      if (layers.has(zoneId)) return;
      const list = [];
      defs.forEach((def, i) => {
        const canvas = paintLayer(def);
        const tex = toTex(canvas, { srgb: false, aniso: false, wrap: 'repeat' });
        tex.wrapT = 'clamp';
        const mat = makeMat(tex, def.glow ?? 0, def.fog ?? (i === 0 ? 0.55 : 0.3));
        const R = def.radius ?? (i === 0 ? 395 : 340);
        const mesh = new E.Mesh(mkGeo(R), mat);
        mesh.frustumCulled = false;
        mesh.renderOrder = -900 + i;
        mesh.visible = false;
        mesh.name = `backdrop-${zoneId}-${i}`;
        mesh.rotation.y = def.rot ?? 0;
        group.add(mesh);
        list.push({ mesh, mat, k: def.parallax ?? (i === 0 ? 1.0 : 1.18), rot0: def.rot ?? 0, yOff: def.y ?? 0 });
      });
      layers.set(zoneId, list);
    },
    /** weights: Map zoneId -> Deckkraft (0..1) */
    update(camera, yaw, fogColor, weights) {
      for (const [zid, list] of layers) {
        const w = weights.get(zid) || 0;
        for (const l of list) {
          l.mesh.visible = w > 0.003;
          if (!l.mesh.visible) continue;
          l.mat.uniforms.uOpacity.value = w;
          l.mat.uniforms.uFogCol.value.copy(fogColor);
          l.mesh.position.set(camera.position.x, camera.position.y + l.yOff, camera.position.z);
          l.mesh.rotation.y = l.rot0 + yaw * l.k;
        }
      }
    },
  };
}
