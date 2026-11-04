/* Super Joh Bros – Anzeige im Spiel (HUD), Bildschirme in WebGL (Level-Einblendung, Ergebnis,
   Dialog), Parallax-Hintergründe, Wetter-Partikel, Licht, Vignette, Scanlines.
   Hängt sich über G.hooks in die Engine ein. */
'use strict';
(() => {
  const SJB = window.SJB;
  const G = SJB.Game;
  const T = 16, VH = 240;

  // ------------------------------------------------------------------ Effekt-Grafiken
  SJB.buildFx = function () {
    const c = document.createElement('canvas'); c.width = 256; c.height = 136;
    const g = c.getContext('2d');
    const frames = {};
    // Vignette 128×72 (weiche, dunkle Ränder)
    const vg = g.createRadialGradient(64, 36, 18, 64, 36, 78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.65, 'rgba(0,0,0,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,0.75)');
    g.save(); g.translate(0, 0); g.scale(1, 1); g.fillStyle = vg; g.fillRect(0, 0, 128, 72); g.restore();
    frames.fx_vignette = { x: 0, y: 0, w: 128, h: 72 };
    // weiches Licht 32×32
    const gl = g.createRadialGradient(146, 16, 0, 146, 16, 16);
    gl.addColorStop(0, 'rgba(255,255,255,0.9)'); gl.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.fillRect(130, 0, 32, 32);
    frames.fx_glow = { x: 130, y: 0, w: 32, h: 32 };
    // Lichtstrahl 16×64 (für Unterwasser/Höhle)
    const lr = g.createLinearGradient(0, 0, 0, 64);
    lr.addColorStop(0, 'rgba(255,255,255,0.55)'); lr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lr;
    g.beginPath(); g.moveTo(166, 0); g.lineTo(176, 0); g.lineTo(182, 64); g.lineTo(164, 64); g.closePath(); g.fill();
    frames.fx_ray = { x: 164, y: 0, w: 18, h: 64 };
    // kleine Partikel (weiß, werden eingefärbt)
    g.fillStyle = '#fff';
    g.fillRect(190, 0, 2, 2); frames.fx_dot = { x: 190, y: 0, w: 2, h: 2 };
    g.fillRect(195, 1, 1, 1); g.fillRect(194, 2, 3, 1); g.fillRect(195, 3, 1, 1); frames.fx_flake = { x: 194, y: 1, w: 3, h: 3 };
    // Blatt 4×3
    g.fillRect(200, 1, 2, 1); g.fillRect(199, 2, 4, 1); g.fillRect(201, 3, 2, 1); frames.fx_leaf = { x: 199, y: 1, w: 4, h: 3 };
    // Blase 5×5 (Ring)
    g.fillRect(207, 0, 3, 1); g.fillRect(206, 1, 1, 3); g.fillRect(210, 1, 1, 3); g.fillRect(207, 4, 3, 1); g.fillRect(207, 1, 1, 1);
    frames.fx_bubble = { x: 206, y: 0, w: 5, h: 5 };
    // Panel-Ecke / Pfeil ▼
    g.fillRect(214, 0, 5, 1); g.fillRect(215, 1, 3, 1); g.fillRect(216, 2, 1, 1); frames.fx_arrow = { x: 214, y: 0, w: 5, h: 3 };
    return { canvas: c, frames };
  };

  // ------------------------------------------------------------------ Hilfen
  const hex = (h) => parseInt(String(h || '#000000').slice(1), 16);
  const mix = (a, b, t) => {
    const r = ((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t;
    const gg = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t;
    const bb = (a & 255) * (1 - t) + (b & 255) * t;
    return ((r & 255) << 16) | ((gg & 255) << 8) | (bb & 255);
  };
  const DEFAULT_BG = { wiese: '#6fb7ff', hoehle: '#000000', himmel: '#8fd0ff', wasser: '#2a6fd6', burg: '#1a1020', schnee: '#a8d8ff' };
  function frac(x) { return x - Math.floor(x); }
  function hash(i) { return frac(Math.sin(i * 127.1 + 311.7) * 43758.5453); }

  function stretch(R, name, x, y, w, h, alpha, tint) {
    const f = R.frame(name), s = R.scale;
    const sx = Math.round(x * s + R.offX), sy = Math.round(y * s + R.offY);
    R.quad(f, sx, sy, Math.round((x + w) * s + R.offX), Math.round((y + h) * s + R.offY), false, false, pack(tint, alpha));
  }
  function pack(tint, alpha) {
    const a = alpha === undefined ? 255 : (Math.max(0, Math.min(1, alpha)) * 255) | 0;
    const t = tint === undefined || tint === null ? 0xffffff : tint;
    return ((a << 24) | ((t & 255) << 16) | (((t >> 8) & 255) << 8) | ((t >> 16) & 255)) >>> 0;
  }
  // Pixel-Panel mit abgeschrägten Ecken
  function panel(R, x, y, w, h, fill, border, alpha) {
    const a = alpha === undefined ? 0.88 : alpha;
    const b = border === undefined ? 0x6c74b8 : border, f = fill === undefined ? 0x141832 : fill;
    R.rect(x + 2, y, w - 4, h, b, a); R.rect(x, y + 2, w, h - 4, b, a); R.rect(x + 1, y + 1, w - 2, h - 2, b, a);
    R.grad(x + 2, y + 1, w - 4, h - 2, mix(f, 0xffffff, 0.08), f, a, a);
    R.grad(x + 1, y + 2, w - 2, h - 4, mix(f, 0xffffff, 0.08), f, a, a);
    R.rect(x + 2, y + 2, w - 4, 1, 0xffffff, 0.12 * a);
  }

  // ------------------------------------------------------------------ Hintergrund
  const bottomColorCache = {};
  function bottomColor(R, name) {
    if (bottomColorCache[name] !== undefined) return bottomColorCache[name];
    let col = null;
    try {
      const f = R.atlasFrames && R.atlasFrames[name];
      if (f) {
        const d = R.atlasCanvas.getContext('2d').getImageData(f.x + 2, f.y + f.h - 1, 1, 1).data;
        col = (d[0] << 16) | (d[1] << 8) | d[2];
      }
    } catch { col = null; }
    bottomColorCache[name] = col;
    return col;
  }
  function styleFor(A) {
    const st = (SJB.BACKDROP_STYLE && SJB.BACKDROP_STYLE[A.theme]) || {};
    const bg = hex(A.bg);
    const def = hex(DEFAULT_BG[A.theme] || A.bg);
    const custom = A.bg && bg !== def;
    let top, bot;
    if (st.skyTop && !custom) { top = hex(st.skyTop); bot = hex(st.skyBottom); }
    else { top = mix(bg, 0x000000, 0.35); bot = mix(bg, 0xffffff, 0.22); }
    // Farbstich für Nacht/Abend-Level: Ebenen in Richtung Himmelsfarbe tönen
    const tint = custom ? mix(0xffffff, bg, 0.5) : null;
    return { st, top, bot, tint, custom, bg };
  }
  G.hooks.backdrop = function (G2, R, A) {
    const S = styleFor(A);
    const vw = G.cam.w;
    R.grad(0, 0, vw, VH, S.top, S.bot);
    const camX = G.cam.x, extraY = (A.h * T - VH) - G.cam.y;  // > 0 wenn Kamera bei hohen Karten nach oben schaut
    const th = A.theme;
    // Sonne/Mond
    if (th === 'wiese' || th === 'schnee' || th === 'himmel') {
      const night = S.custom && ((S.bg & 255) + ((S.bg >> 8) & 255) + (S.bg >> 16)) < 200;
      const sx = vw - 70 - (camX * 0.02) % 40, sy = 34 + extraY * 0.05;
      stretch(R, 'fx_glow', sx - 22, sy - 22, 60, 60, night ? 0.25 : 0.55, night ? 0xdfe8ff : 0xfff2b0);
      R.rect(sx, sy, 16, 16, night ? 0xf2f4ff : 0xfff4c8, 1);
      R.rect(sx - 1, sy + 2, 18, 12, night ? 0xf2f4ff : 0xfff4c8, 1); R.rect(sx + 2, sy - 1, 12, 18, night ? 0xf2f4ff : 0xfff4c8, 1);
      if (night) {
        R.rect(sx + 5, sy + 4, 3, 3, 0xc9cfe8, 1); R.rect(sx + 10, sy + 9, 2, 2, 0xc9cfe8, 1);
        for (let i = 0; i < 40; i++) {
          const x = hash(i) * vw, y = hash(i + 50) * 120;
          const tw = 0.4 + 0.6 * Math.abs(Math.sin(G.tick * 0.03 + i));
          R.rect(Math.round(x), Math.round(y), 1, 1, 0xffffff, tw);
        }
      }
    }
    // Parallax-Ebenen
    const pars = [0.12, 0.28, 0.48], ly = (S.st.layerY) || [70, 120, 170];
    for (let k = 1; k <= 3; k++) {
      const name = 'bg_' + th + '_' + k;
      if (!R.has(name)) continue;
      const f = R.frame(name), par = pars[k - 1];
      const y = Math.round(ly[k - 1] + extraY * par * 0.6);
      let x = -frac((camX * par) / f.w) * f.w;
      const tint = S.tint ? mix(S.tint, 0xffffff, (k - 1) * 0.15) : null;
      for (; x < vw; x += f.w) R.sprUI(f, Math.round(x), y, 1, tint);
      const bc = bottomColor(R, name);
      if (bc !== null && y + f.h < VH) R.rect(0, y + f.h, vw, VH - y - f.h, tint ? mulTint(bc, tint) : bc, 1);
      // ziehende Wolken zwischen fern und mittel
      if (k === 1 && (th === 'wiese' || th === 'schnee' || th === 'himmel')) clouds(R, vw, camX, extraY, S);
    }
    if (!R.has('bg_' + th + '_1')) G.drawBackdropBasic(R, A);
    if (th === 'wasser') rays(R, vw, camX);
  };
  function mulTint(c, t) {
    const r = (((c >> 16) & 255) * ((t >> 16) & 255) / 255) | 0, g = (((c >> 8) & 255) * ((t >> 8) & 255) / 255) | 0, b = ((c & 255) * (t & 255) / 255) | 0;
    return (r << 16) | (g << 8) | b;
  }
  function clouds(R, vw, camX, extraY, S) {
    const span = 190;
    const off = camX * 0.2 + G.tick * 0.08;
    const start = Math.floor(off / span) - 1;
    for (let i = start; i < start + Math.ceil(vw / span) + 2; i++) {
      const x = i * span - off + hash(i) * 70;
      const y = 14 + hash(i + 9) * 46 + extraY * 0.1;
      R.sprUI((i & 1) ? 'd_cloud1' : 'd_cloud3', Math.round(x), Math.round(y), 0.9, S.tint);
    }
  }
  function rays(R, vw, camX) {
    for (let i = 0; i < 5; i++) {
      const x = ((i * 97 - camX * 0.3) % (vw + 60) + vw + 60) % (vw + 60) - 30;
      const a = 0.08 + 0.06 * Math.sin(G.tick * 0.02 + i);
      stretch(R, 'fx_ray', x, 0, 26, 170, a, 0xbfe6ff);
    }
  }

  // ------------------------------------------------------------------ Vordergrund: Licht, Partikel, Vignette
  const PART = { wiese: 'leaves', hoehle: 'dust', himmel: 'none', wasser: 'bubbles', burg: 'embers', schnee: 'snow' };
  G.hooks.front = function (G2, R, A) {
    const vw = G.cam.w, t = G.tick, opts = G.ui.gfx || {};
    // Lava-Leuchten
    const c0 = Math.max(0, Math.floor(G.cam.x / T)), c1 = Math.min(A.w - 1, Math.floor((G.cam.x + vw) / T) + 1);
    const r0 = Math.max(0, Math.floor(G.cam.y / T)), r1 = Math.min(A.h - 1, Math.floor((G.cam.y + VH) / T) + 1);
    for (let r = r0; r <= r1; r++) {
      const row = A.rows[r];
      for (let c = c0; c <= c1; c += 2) {
        if (row[c] === '^') {
          const fl = 0.22 + 0.08 * Math.sin(t * 0.07 + c);
          R.spr('fx_glow', c * T - 16, r * T - 22, false, false, fl, 0xff7a2a);
        }
      }
    }
    // Feuerbälle / Glut leuchten
    for (const e of G.entities) {
      if (!e.active || e.dead) continue;
      if (e instanceof G.Fireball || e.lavaProof) R.spr('fx_glow', e.x + e.w / 2 - 16, e.y + e.h / 2 - 16, false, false, 0.35, 0xffa040);
    }
    if (G.player && G.player.star > 0 && !G.player.hidden) R.spr('fx_glow', G.player.x + G.player.w / 2 - 16, G.player.y + G.player.h / 2 - 16, false, false, 0.45, 0xfff0a0);
    // Wetter
    if (opts.particles !== false) {
      const kind = (SJB.BACKDROP_STYLE && SJB.BACKDROP_STYLE[A.theme] && SJB.BACKDROP_STYLE[A.theme].particles) || PART[A.theme] || 'none';
      particles(R, kind, vw, t);
    }
    // Vignette
    if (opts.vignette !== false) stretch(R, 'fx_vignette', 0, 0, vw, VH, A.theme === 'hoehle' || A.theme === 'burg' ? 0.9 : 0.55);
  };
  function particles(R, kind, vw, t) {
    const camX = G.cam.x;
    if (kind === 'none') return;
    const n = kind === 'snow' ? 70 : kind === 'leaves' ? 14 : kind === 'embers' ? 30 : kind === 'bubbles' ? 18 : 24;
    for (let i = 0; i < n; i++) {
      const h1 = hash(i), h2 = hash(i + 100), h3 = hash(i + 200);
      const W2 = vw + 40;
      let x, y, name, tint, a = 1;
      if (kind === 'snow') {
        x = (h1 * W2 - camX * (0.5 + h3 * 0.5) + Math.sin(t * 0.02 + i) * 8) % W2; y = (h2 * 260 + t * (0.25 + h3 * 0.45)) % 260 - 10;
        name = h3 > 0.6 ? 'fx_flake' : 'fx_dot'; tint = 0xffffff; a = 0.6 + h3 * 0.4;
      } else if (kind === 'leaves') {
        x = (h1 * W2 - camX * 0.7 - t * (0.15 + h3 * 0.2) + Math.sin(t * 0.03 + i * 2) * 12) % W2; y = (h2 * 260 + t * (0.18 + h3 * 0.2)) % 260 - 10;
        name = 'fx_leaf'; tint = [0x7cc84a, 0xe0b040, 0x5aa83a][i % 3]; a = 0.85;
      } else if (kind === 'embers') {
        x = (h1 * W2 - camX * 0.6 + Math.sin(t * 0.04 + i) * 6) % W2; y = 250 - (h2 * 260 + t * (0.3 + h3 * 0.5)) % 260;
        name = 'fx_dot'; tint = h3 > 0.5 ? 0xffb040 : 0xff6030; a = 0.5 + 0.5 * Math.sin(t * 0.1 + i);
      } else if (kind === 'bubbles') {
        x = (h1 * W2 - camX * 0.8 + Math.sin(t * 0.05 + i) * 4) % W2; y = 250 - (h2 * 260 + t * (0.35 + h3 * 0.4)) % 260;
        name = 'fx_bubble'; tint = 0xdff4ff; a = 0.55;
      } else {
        x = (h1 * W2 - camX * 0.3 + Math.sin(t * 0.01 + i) * 10) % W2; y = (h2 * 240 + Math.sin(t * 0.012 + i) * 10);
        name = 'fx_dot'; tint = 0xc8c0ff; a = 0.15 + 0.25 * Math.abs(Math.sin(t * 0.02 + i));
      }
      if (x < 0) x += W2;
      R.sprUI(name, Math.round(x - 20), Math.round(y), a, tint);
    }
  }

  // ------------------------------------------------------------------ HUD
  let shownScore = 0, lastLevel = null;
  const MUTED = 0x9aa6d6, WHITE = 0xffffff, GOLD = 0xffd166, ACC = 0xffb547, SH = 0x0a0c18;
  G.hooks.hud = function (G2, R) {
    if (G.mode === 'intro' || G.mode === 'over') return;
    const vw = G.cam.w, opts = G.ui.gfx || {};
    if (G.level !== lastLevel || G.score < shownScore) { shownScore = G.score; lastLevel = G.level; }
    shownScore += Math.ceil((G.score - shownScore) * 0.25);
    // Balken
    R.grad(0, 0, vw, 26, 0x080a18, 0x080a18, 0.8, 0);
    const y1 = 4, y2 = 13;
    // Leben
    R.sprUI('hud_joh', 7, 5);
    R.text('×' + G.lives, 22, 8, WHITE, { shadow: SH });
    // Punkte
    let x = 52;
    R.text('PUNKTE', x, y1, MUTED, { shadow: SH });
    R.text(String(Math.max(0, shownScore)).padStart(7, '0'), x, y2, WHITE, { shadow: SH, colorBottom: 0xd8e0ff });
    // Taler
    x = 106;
    R.text('TALER', x, y1, MUTED, { shadow: SH });
    R.sprUI('hud_taler', x, y2 - 1);
    const cf = G.coinFlash > 0;
    R.text('×' + String(G.coins).padStart(2, '0'), x + 11, y2, cf ? GOLD : WHITE, { shadow: SH });
    // Welt + Fortschritt
    const cx = Math.round(vw / 2) + 10;
    const L = G.level;
    R.text('WELT ' + (L ? L.id : ''), cx, y1, ACC, { shadow: SH, align: 'center' });
    const bw = 76, bx = cx - bw / 2, by = y2 + 1;
    R.rect(bx - 1, by - 1, bw + 2, 6, 0x000000, 0.55);
    R.rect(bx, by, bw, 4, 0x2a3060, 0.95);
    const A = G.area;
    let prog = 0;
    if (A && G.areaName === 'main') prog = Math.max(0, Math.min(1, (G.player.x / T) / ((A.goal ? A.goal.col : A.w - 8))));
    else if (A && A.goal) prog = Math.max(0, Math.min(1, (G.player.x / T) / A.goal.col));
    else prog = G.lastProg || 0;
    if (A && (G.areaName === 'main' || A.goal)) G.lastProg = prog;
    R.grad(bx, by, Math.round(bw * prog), 4, 0xffd36b, 0xff8a3a, 1, 1);
    R.rect(bx + Math.round(bw * prog) - 1, by - 2, 3, 8, WHITE, 1);
    R.sprUI('hud_flag', bx + bw + 3, by - 5);
    // Zeit
    x = vw - 76;
    const low = G.time <= 100 && G.mode === 'play';
    R.text('ZEIT', x, y1, MUTED, { shadow: SH });
    R.sprUI('hud_clock', x, y2 - 1, low && ((G.tick >> 4) & 1) ? 0.4 : 1);
    R.text(String(Math.max(0, G.time)).padStart(3, '0'), x + 12, y2, low ? 0xff6b6b : WHITE, { shadow: SH });
    // Power-up-Feld
    const px = vw - 30, py = 3;
    panel(R, px, py, 22, 20, 0x141832, 0x6c74b8, 0.85);
    const p = G.player || {};
    const icon = p.big === 2 ? 'hud_pepper' : p.big === 1 ? 'hud_brezel' : null;
    if (icon) R.sprUI(icon, px + 5, py + 4); else R.rect(px + 10, py + 9, 2, 2, MUTED, 0.6);
    if (p.star > 0) {
      R.sprUI('hud_star', px - 12, py + 6, (p.star < 120 && ((G.tick >> 2) & 1)) ? 0.4 : 1);
      R.rect(px, py + 21, 22, 2, 0x000000, 0.6);
      R.rect(px, py + 21, Math.round(22 * Math.min(1, p.star / 620)), 2, 0xffe066, 1);
    }
    // Boss-Leiste
    const boss = G.entities.find((e) => e.boss && e.active && !e.dead && !e.dying);
    if (boss && boss.hp !== undefined) {
      const w = 120, bx2 = Math.round(vw / 2 - w / 2), byy = VH - 22;
      panel(R, bx2 - 6, byy - 11, w + 12, 21, 0x1c0f24, 0x9b4fd0, 0.85);
      R.text('BARON GROLLHORN', vw / 2, byy - 7, 0xe7b8ff, { shadow: SH, align: 'center' });
      R.rect(bx2, byy + 2, w, 4, 0x2a1030, 1);
      R.grad(bx2, byy + 2, Math.round(w * Math.max(0, boss.hp) / 5), 4, 0xff6bd0, 0xb02a8a, 1, 1);
    }
    // Einblendungen
    if (G.banners) {
      G.banners.forEach((b, i) => {
        const k = Math.min(1, b.t / 10), fadeOut = Math.min(1, (b.life - b.t) / 15);
        const yy = 62 + i * 22 - (1 - k) * 12;
        R.text(b.text, vw / 2, Math.round(yy), b.color, { scale: 2, outline: 0x10121f, align: 'center', alpha: k * fadeOut, colorBottom: mix(b.color, 0xffffff, 0.45) });
      });
    }
    if (opts.fps) R.text(Math.round(G.ui.fps ? G.ui.fps() : 0) + ' FPS', 4, VH - 10, 0x9fffa0, { shadow: SH });
    if (opts.scanlines) for (let yy = 0; yy < VH; yy++) R.rect(0, yy + 0.62, vw, 0.38, 0x000000, 0.22);
  };

  // ------------------------------------------------------------------ Bildschirme
  G.hooks.screen = function (G2, R) {
    const vw = G.cam.w, t = G.modeT;
    if (G.mode === 'intro') return intro(R, vw, t);
    if (G.mode === 'results' && G.results) return results(R, vw);
    if (G.mode === 'endtalk' && G.dialog) return dialog(R, vw);
  };

  function intro(R, vw, t) {
    const L = G.level; if (!L) return;
    const w = parseInt(L.id, 10), names = SJB.WORLD_NAMES || [];
    const theme = L.theme;
    const col = { wiese: 0x7cd65a, hoehle: 0x9a8cff, himmel: 0x8fd0ff, wasser: 0x4fa8ff, burg: 0xff7a5a, schnee: 0xcfe9ff }[theme] || ACC;
    // Hintergrundstreifen
    R.grad(0, 0, vw, VH, 0x0b0d1c, 0x05060c);
    const k = Math.min(1, t / 18);
    R.grad(0, 70, vw, 100, mix(col, 0x000000, 0.75), mix(col, 0x000000, 0.88), 0.9 * k, 0.9 * k);
    R.rect(0, 70, vw, 1, col, 0.8 * k); R.rect(0, 169, vw, 1, col, 0.8 * k);
    R.text('WELT ' + w + ' · ' + (names[w - 1] || '').toUpperCase(), vw / 2, 52, MUTED, { align: 'center', shadow: SH, alpha: k });
    const slide = Math.round((1 - k) * 40);
    R.text(L.id, vw / 2 - slide, 84, WHITE, { scale: 4, align: 'center', outline: 0x05060c, colorBottom: col });
    R.text(L.name || '', vw / 2 + slide, 124, ACC, { scale: 2, align: 'center', shadow: SH });
    // Joh × Leben
    const f = R.frame('joh_s_stand');
    R.sprUI(f, Math.round(vw / 2 - 26), 145, 1, null, 1);
    R.text('×  ' + G.lives, vw / 2 - 6, 151, WHITE, { scale: 1, shadow: SH });
    // Thema-Symbol
    const tName = { wiese: 'Wiese', hoehle: 'Höhle', himmel: 'Himmel', wasser: 'Unterwasser', burg: 'Burg', schnee: 'Schnee' }[theme] || '';
    R.text(tName.toUpperCase(), vw / 2, 182, col, { align: 'center', shadow: SH, alpha: k });
    if (t > 25 && ((t >> 4) & 1)) R.text(keyHint('jump') + ' LOS GEHT\'S', vw / 2, 214, MUTED, { align: 'center', shadow: SH });
  }

  function keyHint(action) {
    const k = G.ui.keyName ? G.ui.keyName(action) : 'LEERTASTE';
    return '[' + k + ']';
  }

  function results(R, vw) {
    const S = G.results, t = S.t;
    R.rect(0, 0, vw, VH, 0x000000, Math.min(0.55, t / 30));
    const w = 230, h = 150, x = Math.round(vw / 2 - w / 2), y = 40 - Math.max(0, 20 - t);
    panel(R, x, y, w, h, 0x151a3a, 0xffb547, 0.95);
    R.text('LEVEL GESCHAFFT!', vw / 2, y + 10, GOLD, { scale: 2, align: 'center', outline: 0x10121f, colorBottom: 0xff9a3a });
    R.text((G.level ? G.level.id + '  ' + (G.level.name || '') : '').toUpperCase(), vw / 2, y + 30, MUTED, { align: 'center' });
    R.rect(x + 12, y + 41, w - 24, 1, 0x6c74b8, 0.6);
    S.lines.forEach((ln, i) => {
      const at = 12 + i * 10;
      if (t < at) return;
      const k = Math.min(1, (t - at) / 8);
      const ly = y + 49 + i * 15;
      R.sprUI(ln.icon, x + 16, ly - 1, k);
      R.text(ln.label.toUpperCase(), x + 30, ly, WHITE, { alpha: k, shadow: SH });
      let v = ln.value;
      const cnt = Math.round(v * Math.min(1, (t - at) / 20));
      const txt = ln.time ? Math.floor(cnt / 60) + ':' + String(cnt % 60).padStart(2, '0') : (ln.label === 'Zeitbonus' ? '+' + cnt : String(cnt));
      R.text(txt, x + w - 16, ly, GOLD, { align: 'right', alpha: k, shadow: SH });
    });
    const at2 = 12 + S.lines.length * 10 + 6;
    if (t > at2) {
      R.rect(x + 12, y + h - 34, w - 24, 1, 0x6c74b8, 0.6);
      R.text('PUNKTE IM LEVEL', x + 16, y + h - 26, MUTED, { shadow: SH });
      const tot = Math.round(S.total * Math.min(1, (t - at2) / 25));
      R.text(String(tot), x + w - 16, y + h - 28, WHITE, { scale: 2, align: 'right', shadow: SH, colorBottom: GOLD });
      if (S.record && ((t >> 3) & 1)) R.text('NEUER LEVEL-REKORD!', vw / 2, y + h + 8, 0x7dff8a, { align: 'center', outline: 0x10121f });
    }
    if (t > 50 && ((t >> 4) & 1)) R.text(keyHint('jump') + ' WEITER', vw / 2, VH - 16, MUTED, { align: 'center', shadow: SH });
  }

  function dialog(R, vw) {
    const D = G.dialog;
    const w = Math.min(vw - 24, 340), h = 64, x = Math.round(vw / 2 - w / 2), y = VH - h - 12;
    panel(R, x, y, w, h, 0x141832, D.fin ? 0xff8ad8 : 0x8ad8ff, 0.94);
    // Porträt
    panel(R, x + 8, y + 8, 40, 48, 0x0c0f22, 0x4a5290, 1);
    const f = R.frame(D.portrait === 'lina1' ? (((G.tick >> 5) & 1) ? 'lina2' : 'lina1') : D.portrait);
    R.sprUI(f, x + 28 - f.w, y + 52 - f.h * 2, 1, null, 2);
    R.text(D.name.toUpperCase(), x + 56, y + 8, D.fin ? 0xff9ad8 : 0x9ae0ff, { shadow: SH });
    const txt = D.pages[D.page];
    const shown = txt.slice(0, Math.floor(D.chars));
    const lines = SJB.Font.wrap(shown.toUpperCase(), w - 72);
    // vollständigen Umbruch nutzen, damit Wörter nicht springen
    const full = SJB.Font.wrap(txt.toUpperCase(), w - 72);
    let left = shown.length;
    full.slice(0, 4).forEach((ln, i) => {
      const part = ln.slice(0, Math.max(0, left));
      left -= ln.length + 1;
      if (part) R.text(part, x + 56, y + 21 + i * 10, WHITE, { shadow: SH });
    });
    void lines;
    if (D.chars >= txt.length && ((G.tick >> 4) & 1)) R.sprUI('fx_arrow', x + w - 14, y + h - 10, 1, ACC, 1);
  }
})();
