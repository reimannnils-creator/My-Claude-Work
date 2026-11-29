/*
 * ThisTown engine - procedural textures (drawn with canvas 2D, uploaded as GL textures).
 * Usage: TT.getTex(renderer, 'brick') or TT.getTex(renderer, 'facade', {cols:..})
 * All textures tile seamlessly unless noted.
 */
(function (global) {
  'use strict';
  const TT = global.TT;
  const P = {};

  function speckle(ctx, S, seed, n, size, lo, hi, alpha) {
    const r = TT.rng(seed);
    for (let i = 0; i < n; i++) {
      const v = Math.floor(lo + r() * (hi - lo));
      ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + alpha + ')';
      const x = r() * S, y = r() * S, w = size * (0.5 + r());
      for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) ctx.fillRect(x + dx, y + dy, w, w);
    }
  }
  function blotches(ctx, S, seed, n, rad, colors, alpha) {
    const r = TT.rng(seed);
    for (let i = 0; i < n; i++) {
      const x = r() * S, y = r() * S, rr = rad * (0.5 + r());
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.globalAlpha = alpha;
      for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, rr, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  P.asphalt = (ctx, S) => {
    ctx.fillStyle = '#3d4046'; ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, 3, 40, S * 0.12, ['#363940', '#44474e', '#3a3d43'], 0.35);
    speckle(ctx, S, 5, S * 3, 1.6, 20, 110, 0.55);
    speckle(ctx, S, 9, S * 0.8, 1.2, 150, 200, 0.5);
  };
  P.concrete = (ctx, S) => { // sidewalk with slab joints
    ctx.fillStyle = '#b9b6ae'; ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, 4, 40, S * 0.15, ['#aeaba3', '#c2bfb7', '#b4b1a9'], 0.3);
    speckle(ctx, S, 6, S * 2, 1.4, 120, 220, 0.35);
    ctx.fillStyle = '#8f8c85';
    ctx.fillRect(0, 0, S, 3); ctx.fillRect(0, 0, 3, S);
    ctx.fillRect(0, S / 2, S, 2); ctx.fillRect(S / 2, 0, 2, S);
  };
  P.grass = (ctx, S) => {
    ctx.fillStyle = '#5a9c3a'; ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, 7, 70, S * 0.1, ['#4f8d33', '#66a843', '#5a9c3a', '#4a8530'], 0.4);
    const r = TT.rng(8);
    for (let i = 0; i < S * 5; i++) {
      const x = r() * S, y = r() * S, l = 3 + r() * 5, a = -0.4 + r() * 0.8;
      ctx.strokeStyle = r() > 0.5 ? 'rgba(120,190,80,0.5)' : 'rgba(40,100,30,0.5)';
      ctx.lineWidth = 1;
      for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) { ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx + Math.sin(a) * l, y + dy - l); ctx.stroke(); }
    }
  };
  P.dirt = (ctx, S) => { ctx.fillStyle = '#8a6a45'; ctx.fillRect(0, 0, S, S); blotches(ctx, S, 12, 60, S * 0.1, ['#7b5d3b', '#977750', '#826342'], 0.4); speckle(ctx, S, 13, S * 2, 1.5, 40, 120, 0.5); };
  P.sand = (ctx, S) => { ctx.fillStyle = '#e0cc94'; ctx.fillRect(0, 0, S, S); speckle(ctx, S, 14, S * 3, 1.3, 150, 255, 0.35); blotches(ctx, S, 15, 30, S * 0.12, ['#d7c286', '#e8d6a0'], 0.3); };
  P.water = (ctx, S) => {
    ctx.fillStyle = '#3b8fd4'; ctx.fillRect(0, 0, S, S);
    const r = TT.rng(16);
    for (let i = 0; i < 90; i++) { ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; const x = r() * S, y = r() * S; for (const dx of [0, -S, S]) { ctx.beginPath(); ctx.moveTo(x + dx, y); ctx.quadraticCurveTo(x + dx + 10, y - 4, x + dx + 22, y); ctx.stroke(); } }
  };
  P.plaster = (ctx, S) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S); speckle(ctx, S, 17, S * 2.5, 1.5, 215, 255, 0.5); blotches(ctx, S, 18, 30, S * 0.15, ['#f1f1f1', '#fafafa'], 0.3); };
  P.brick = (ctx, S) => {
    ctx.fillStyle = '#b9b0a2'; ctx.fillRect(0, 0, S, S); // mortar
    const r = TT.rng(19), rows = 8, bw = S / 4, bh = S / rows;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 4; i++) {
      const off = j % 2 ? bw / 2 : 0, x = i * bw + off, y = j * bh;
      const v = r(); ctx.fillStyle = 'rgb(' + Math.floor(150 + v * 40) + ',' + Math.floor(70 + v * 25) + ',' + Math.floor(55 + v * 20) + ')';
      for (const dx of [0, S]) ctx.fillRect(x + 3 + dx - S * (dx ? 1 : 0), y + 3, bw - 6, bh - 6);
    }
    speckle(ctx, S, 20, S * 2, 1.4, 40, 160, 0.25);
  };
  P.wood = (ctx, S) => { // floor planks
    ctx.fillStyle = '#9b6b3f'; ctx.fillRect(0, 0, S, S);
    const r = TT.rng(21), n = 6, h = S / n;
    for (let j = 0; j < n; j++) {
      const t = r(); ctx.fillStyle = 'rgb(' + Math.floor(145 + t * 40) + ',' + Math.floor(98 + t * 30) + ',' + Math.floor(58 + t * 20) + ')';
      ctx.fillRect(0, j * h, S, h - 2);
      for (let k = 0; k < 14; k++) { ctx.strokeStyle = 'rgba(70,40,20,0.18)'; ctx.lineWidth = 1; const y = j * h + 2 + r() * (h - 4); ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(S * 0.3, y + r() * 3 - 1.5, S * 0.7, y + r() * 3 - 1.5, S, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(40,20,10,0.45)'; ctx.fillRect(0, j * h + h - 2, S, 2);
      const jx = r() * S; ctx.fillRect(jx, j * h, 2, h);
    }
  };
  P.carpet = (ctx, S) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S); speckle(ctx, S, 22, S * 6, 1.2, 190, 255, 0.5); speckle(ctx, S, 23, S * 4, 1.2, 150, 210, 0.4); };
  P.wallpaper = (ctx, S) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.0)'; ctx.fillRect((S / 8) * i, 0, S / 8, S); }
    speckle(ctx, S, 24, S, 1.2, 220, 255, 0.4);
  };
  P.tiles = (ctx, S) => {
    ctx.fillStyle = '#d8d8d8'; ctx.fillRect(0, 0, S, S);
    const n = 4, t = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { ctx.fillStyle = (i + j) % 2 ? '#f3f3f3' : '#e4e4e4'; ctx.fillRect(i * t + 2, j * t + 2, t - 4, t - 4); }
  };
  P.roof = (ctx, S) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S);
    const rows = 8, h = S / rows, r = TT.rng(25);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < 8; i++) { const x = i * (S / 8) + (j % 2 ? S / 16 : 0), v = 215 + r() * 40; ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; for (const dx of [0, -S]) ctx.fillRect(x + dx, j * h, S / 8 - 2, h - 2); }
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, j * h + h - 3, S, 3);
    }
  };
  P.bark = (ctx, S) => { ctx.fillStyle = '#6b4a2e'; ctx.fillRect(0, 0, S, S); const r = TT.rng(26); for (let i = 0; i < 70; i++) { ctx.fillStyle = r() > 0.5 ? 'rgba(40,25,12,0.5)' : 'rgba(120,85,55,0.4)'; const x = r() * S; for (const dx of [0, -S, S]) ctx.fillRect(x + dx, 0, 2 + r() * 4, S); } };
  P.leaves = (ctx, S) => {
    ctx.fillStyle = '#3f8f3a'; ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, 27, 140, S * 0.05, ['#2f7a2e', '#4da043', '#3a8a35', '#5bb04c'], 0.6);
  };
  P.metal = (ctx, S) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S); const r = TT.rng(28); for (let i = 0; i < S * 1.5; i++) { const v = 200 + r() * 55; ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.5)'; ctx.fillRect(0, r() * S, S, 1); } };
  P.stripes = (ctx, S) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S); ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < 4; i++) ctx.fillRect(i * S / 4, 0, S / 8, S); };
  P.checker = (ctx, S) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { ctx.fillStyle = (i + j) % 2 ? '#ffffff' : '#222222'; ctx.fillRect(i * S / 8, j * S / 8, S / 8, S / 8); } };
  P.crosswalk = (ctx, S) => { ctx.fillStyle = '#3d4046'; ctx.fillRect(0, 0, S, S); ctx.fillStyle = '#f2f2f2'; for (let i = 0; i < 4; i++) ctx.fillRect(i * S / 4 + S / 16, 0, S / 8, S); speckle(ctx, S, 30, S * 2, 1.4, 0, 120, 0.4); };

  // Building facade tile: one floor x one window bay. o: {wall, glass, frame, cols}
  P.window_cell = (ctx, S, o) => {
    o = o || {};
    ctx.fillStyle = o.wall || '#d9c7a0'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, 31, S * 2, 1.4, 0, 255, 0.07);
    const gw = S * 0.46, gh = S * 0.56, gx = (S - gw) / 2, gy = S * 0.22;
    ctx.fillStyle = o.frame || '#f4f1ea'; ctx.fillRect(gx - 6, gy - 6, gw + 12, gh + 12);
    const g = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
    g.addColorStop(0, o.glass || '#6f93b8'); g.addColorStop(0.5, '#a9c6e2'); g.addColorStop(1, o.glass || '#6f93b8');
    ctx.fillStyle = g; ctx.fillRect(gx, gy, gw, gh);
    ctx.fillStyle = o.frame || '#f4f1ea'; ctx.fillRect(gx + gw / 2 - 2, gy, 4, gh); ctx.fillRect(gx, gy + gh / 2 - 2, gw, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(gx - 8, gy + gh + 6, gw + 16, 6);
  };
  P.facade = P.window_cell;
  P.storefront = (ctx, S, o) => { // big shop window + door band
    o = o || {};
    ctx.fillStyle = o.wall || '#cfa77a'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#e9e5dc'; ctx.fillRect(S * 0.05, S * 0.12, S * 0.9, S * 0.78);
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#8fb4d6'); g.addColorStop(0.5, '#cfe3f5'); g.addColorStop(1, '#8fb4d6');
    ctx.fillStyle = g; ctx.fillRect(S * 0.08, S * 0.16, S * 0.84, S * 0.7);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(S * 0.2, S * 0.16); ctx.lineTo(S * 0.38, S * 0.16); ctx.lineTo(S * 0.18, S * 0.86); ctx.lineTo(S * 0.08, S * 0.86); ctx.fill();
  };
  P.door = (ctx, S) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(S * 0.12, S * 0.08, S * 0.76, S * 0.38); ctx.fillRect(S * 0.12, S * 0.54, S * 0.76, S * 0.38);
    ctx.fillStyle = '#d9b34a'; ctx.beginPath(); ctx.arc(S * 0.82, S * 0.52, S * 0.035, 0, 7); ctx.fill();
  };
  P.garage = (ctx, S) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S); ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 1; i < 5; i++) ctx.fillRect(0, i * S / 5, S, 4); };
  P.screen = (ctx, S) => { // TV / monitor screen glow
    const g = ctx.createLinearGradient(0, 0, S, S); g.addColorStop(0, '#4aa3ff'); g.addColorStop(0.5, '#9b6bff'); g.addColorStop(1, '#ff6bb3');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(S * 0.08, S * 0.1, S * 0.5, S * 0.06);
  };
  P.sky_photo = (ctx, S) => { const g = ctx.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#79b9f2'); g.addColorStop(1, '#e8f4ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S); };

  // ---- generated photo textures (engine/assets/tex/*.jpg, see tools/make_textures.py) take precedence over the painters above
  TT.IMG = TT.IMG || {};
  TT.loadAssets = function () {
    const list = TT.ASSET_LIST || [];
    return Promise.all(list.map((n) => new Promise((res) => {
      const im = new Image(); TT.IMG[n] = im;
      im.onload = () => res(); im.onerror = () => { delete TT.IMG[n]; res(); };
      im.src = 'assets/tex/' + n + '.jpg';
    })));
  };
  const CLAMP = new Set(['door_front', 'storefront']);
  const FACADE_PALETTE = { '': [232, 215, 168], blue: [157, 184, 216], pink: [232, 184, 200], green: [184, 212, 176], gray: [184, 188, 196], peach: [232, 192, 160], white: [236, 234, 228] };
  function facadeVariant(wall) {
    const c = TT.hex(wall || '#d9c7a0').map((v) => v * 255);
    let best = '', bd = 1e9;
    Object.keys(FACADE_PALETTE).forEach((k) => { const p = FACADE_PALETTE[k], d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (d < bd) { bd = d; best = k; } });
    return best ? 'facade_' + best : 'facade';
  }
  const ready = (n) => TT.IMG[n] && TT.IMG[n].complete && TT.IMG[n].naturalWidth > 0;

  TT.getTex = function (renderer, name, opts) {
    let n = name;
    if (name === 'facade') n = facadeVariant(opts && opts.wall);
    if (ready(n)) return renderer.textureFromImage('img:' + n, TT.IMG[n], { clamp: CLAMP.has(n) });
    if (name === 'crosswalk' && ready('asphalt')) {
      return renderer.texture('crosswalk_photo', 512, (ctx, S) => {
        ctx.drawImage(TT.IMG.asphalt, 0, 0, S, S);
        ctx.fillStyle = 'rgba(244,244,240,0.92)';
        for (let i = 0; i < 4; i++) ctx.fillRect(i * S / 4 + S / 16, 0, S / 8, S);
        const g = ctx.getImageData(0, 0, S, S), d = g.data; // roughen the paint so it looks worn
        for (let i = 0; i < d.length; i += 4) { const k = 0.85 + 0.15 * ((i * 2654435761 % 1000) / 1000); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
        ctx.putImageData(g, 0, 0);
      });
    }
    const painter = P[name];
    if (!painter) throw new Error('unknown texture ' + name);
    return renderer.texture(name + (opts ? JSON.stringify(opts) : ''), 256, (ctx, S) => painter(ctx, S, opts), opts && opts.clamp ? { clamp: true } : undefined);
  };
  TT.TEXTURE_NAMES = Object.keys(P);
})(typeof window !== 'undefined' ? window : globalThis);
