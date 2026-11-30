/*
 * ThisTown engine - prop library (buildings, houses, trees, cars, furniture, hand items ...).
 * Every factory: TT.Props[type](ctx, o) -> Node.  Origin = centre of the base on the ground, front faces +Z.
 * ctx = { R: renderer, W: world, rnd: seeded rng }
 */
(function (global) {
  'use strict';
  const TT = global.TT;
  const PI = Math.PI;

  // ---------------------------------------------------------------- helpers
  function B(ctx, parent, size, pos, color, o) {
    o = o || {};
    const n = new TT.Node();
    n.mesh = ctx.R.rbox(size[0] / 2, size[1] / 2, size[2] / 2, o.r || 0);
    n.mat = TT.mat({ color, tex: o.tex, tile: o.tile, spec: o.spec, shin: o.shin, emissive: o.emissive, alpha: o.alpha });
    n.pos = pos; if (o.rot) n.rot = o.rot; if (o.cast === false) n.cast = false;
    parent.add(n); return n;
  }
  function CY(ctx, parent, r, h, pos, color, o) {
    o = o || {};
    const n = new TT.Node();
    n.mesh = ctx.R.cylinder(r, h, o.seg || 20);
    n.mat = TT.mat({ color, tex: o.tex, spec: o.spec, shin: o.shin, emissive: o.emissive, alpha: o.alpha });
    n.pos = pos; if (o.rot) n.rot = o.rot; if (o.cast === false) n.cast = false;
    parent.add(n); return n;
  }
  function SP(ctx, parent, r, pos, color, o) {
    o = o || {};
    const n = new TT.Node();
    n.mesh = ctx.R.sphere(r, o.seg || 16);
    n.mat = TT.mat({ color, tex: o.tex, spec: o.spec, shin: o.shin, emissive: o.emissive, alpha: o.alpha });
    n.pos = pos; if (o.cast === false) n.cast = false;
    parent.add(n); return n;
  }
  const T = (ctx, name, opts) => TT.getTex(ctx.R, name, opts);
  TT.P = { B, CY, SP };

  // text on a sign: returns a GL texture
  TT.textTex = function (R, text, o) {
    o = o || {};
    const key = 'text|' + text + '|' + (o.bg || '') + '|' + (o.fg || '') + '|' + (o.w || 512) + 'x' + (o.h || 128);
    return R.texture(key, 512, (ctx, S) => {
      ctx.fillStyle = o.bg || '#1d2b53'; ctx.fillRect(0, 0, S, S);
      if (o.border !== false) { ctx.strokeStyle = o.fg || '#ffffff'; ctx.lineWidth = 10; ctx.strokeRect(14, S * 0.5 - S * 0.17, S - 28, S * 0.34); }
      ctx.fillStyle = o.fg || '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let size = o.size || 150;
      ctx.font = '900 ' + size + 'px Inter, "DejaVu Sans", sans-serif';
      while (ctx.measureText(text).width > S * 0.88 && size > 20) { size -= 6; ctx.font = '900 ' + size + 'px Inter, "DejaVu Sans", sans-serif'; }
      ctx.fillText(text, S / 2, S / 2 + 4);
    }, { clamp: true });
  };
  function signBoard(ctx, parent, text, w, h, pos, o) {
    o = o || {};
    const board = B(ctx, parent, [w, h, 0.4], pos, '#ffffff', { r: 0.06 });
    // sign face: use a dedicated front plate so the texture is not tiled on sides
    board.mat.faceTex = { front: TT.textTex(ctx.R, text, o) };
    board.mat.color = [1, 1, 1];
    board.mat.tex = T(ctx, 'metal');
    board.mat.emissive = o.glow ? TT.hex(o.glow) : [0, 0, 0];
    return board;
  }

  const P = (TT.Props = {});
  const pick = (ctx, arr) => arr[Math.floor(ctx.rnd() * arr.length)];

  // ---------------------------------------------------------------- nature
  P.tree = (ctx, o) => {
    o = o || {}; const g = new TT.Node('tree'), s = o.size || 1, r = ctx.rnd;
    CY(ctx, g, 0.5 * s, 4.5 * s, [0, 2.25 * s, 0], '#ffffff', { tex: T(ctx, 'bark') });
    const greens = o.autumn ? ['#ffb870', '#ff9a58', '#ffd080'] : ['#e8ffd8', '#d8f4c4', '#f0ffe0', '#cde8b8'];
    const mk = (x, y, z, sz, c) => B(ctx, g, [sz * s, sz * 0.85 * s, sz * s], [x * s, y * s, z * s], c, { r: sz * s * 0.32, tex: T(ctx, 'leaves'), tile: [4, 4], spec: 0.05 });
    mk(0, 6.2, 0, 5, pick(ctx, greens)); mk(1.2, 7.4, 0.6, 3.6, pick(ctx, greens)); mk(-1.2, 7.0, -0.8, 3.8, pick(ctx, greens));
    return g;
  };
  P.pine = (ctx, o) => {
    o = o || {}; const g = new TT.Node('pine'), s = o.size || 1;
    CY(ctx, g, 0.45 * s, 3 * s, [0, 1.5 * s, 0], '#ffffff', { tex: T(ctx, 'bark') });
    [[5, 3.5], [4, 6], [3, 8.3], [2, 10.3]].forEach(([w, y], i) => B(ctx, g, [w * s, 2.6 * s, w * s], [0, y * s, 0], i % 2 ? '#a0c098' : '#b4d4ac', { r: 0.5, tex: T(ctx, 'leaves'), tile: [4, 4], spec: 0.04 }));
    if (o.snow) [[5, 4.6], [4, 7.1], [3, 9.4], [2, 11.3]].forEach(([w, y]) => B(ctx, g, [w * 0.8 * s, 0.35, w * 0.8 * s], [0, y * s, 0], '#f4f8ff', { r: 0.15 }));
    return g;
  };
  P.bush = (ctx, o) => { const g = new TT.Node('bush'), s = (o && o.size) || 1; B(ctx, g, [3 * s, 1.8 * s, 2.4 * s], [0, 0.9 * s, 0], (o && o.color) || '#d8f0c8', { r: 0.7 * s, tex: T(ctx, 'leaves'), tile: [3, 3], spec: 0.04 }); return g; };
  P.flowerbed = (ctx, o) => {
    const g = new TT.Node('flowerbed'), w = (o && o.w) || 4;
    B(ctx, g, [w, 0.5, 1.4], [0, 0.25, 0], '#6b4a2e', { r: 0.1 });
    for (let i = 0; i < 9; i++) { const c = pick(ctx, ['#ff5d73', '#ffd23f', '#ffffff', '#b46bff', '#ff9a3c']); B(ctx, g, [0.28, 0.28, 0.28], [(ctx.rnd() - 0.5) * (w - 0.6), 0.65, (ctx.rnd() - 0.5) * 0.9], c, { r: 0.1 }); }
    return g;
  };
  P.rock = (ctx, o) => { const g = new TT.Node('rock'), s = (o && o.size) || 1; B(ctx, g, [2.2 * s, 1.4 * s, 1.8 * s], [0, 0.6 * s, 0], '#cfd2d6', { r: 0.5 * s, tex: T(ctx, 'concrete_wall'), tile: [4, 4] }); return g; };
  P.pond = (ctx, o) => { const g = new TT.Node('pond'), w = (o && o.w) || 14, d = (o && o.d) || 10; B(ctx, g, [w + 1.2, 0.4, d + 1.2], [0, 0.0, 0], '#d0d3d8', { r: 0.2, tex: T(ctx, 'concrete'), tile: [8, 8] }); B(ctx, g, [w, 0.3, d], [0, 0.12, 0], '#ffffff', { r: 0.1, tex: T(ctx, 'water'), tile: [6, 6], spec: 0.7, shin: 80 }); return g; };
  P.fountain = (ctx) => {
    const g = new TT.Node('fountain'); CY(ctx, g, 4, 0.8, [0, 0.4, 0], '#d8dce0', { tex: T(ctx, 'concrete') }); CY(ctx, g, 3.5, 0.3, [0, 0.8, 0], '#ffffff', { tex: T(ctx, 'water'), spec: 0.8 });
    CY(ctx, g, 0.6, 3, [0, 1.8, 0], '#b7bdc4', {}); CY(ctx, g, 1.5, 0.4, [0, 3.4, 0], '#b7bdc4', {}); CY(ctx, g, 0.15, 1.5, [0, 4.3, 0], '#8fd0ff', { alpha: 0.7, cast: false }); return g;
  };

  // ---------------------------------------------------------------- street furniture
  P.lamp = (ctx, o) => {
    const g = new TT.Node('lamp'), H = (o && o.h) || 11;
    CY(ctx, g, 0.35, 0.5, [0, 0.25, 0], '#2b2d31', {}); CY(ctx, g, 0.18, H, [0, H / 2, 0], '#33363b', {});
    B(ctx, g, [2.4, 0.2, 0.2], [0.9, H, 0], '#33363b', { r: 0.05 });
    const bulb = B(ctx, g, [0.9, 0.35, 0.7], [1.9, H - 0.15, 0], '#fff3cf', { r: 0.12, emissive: ctx.W.night ? '#ffd9a0' : '#222018', cast: false });
    if (o && o.flip) g.rot = [PI, 0, 0], g.rot = [PI, 0, 0];
    g.lightPos = [(o && o.flip ? -1.9 : 1.9), H - 0.8, 0]; g.isLamp = true;
    return g;
  };
  P.bench = (ctx, o) => {
    const g = new TT.Node('bench'), w = (o && o.w) || 5, wood = '#9a6a3a';
    B(ctx, g, [w, 0.25, 1.5], [0, 1.4, 0], wood, { r: 0.06, tex: T(ctx, 'wood_neutral'), tile: [4, 4] });
    B(ctx, g, [w, 1.2, 0.2], [0, 2.3, -0.65], wood, { r: 0.06, tex: T(ctx, 'wood_neutral'), tile: [4, 4] });
    [-1, 1].forEach((s) => { B(ctx, g, [0.25, 1.4, 1.4], [s * (w / 2 - 0.3), 0.7, 0], '#2b2d31', { r: 0.05 }); });
    return g;
  };
  P.mailbox = (ctx, o) => { const g = new TT.Node('mailbox'); B(ctx, g, [0.3, 3, 0.3], [0, 1.5, 0], '#5a4632', {}); B(ctx, g, [1, 0.9, 1.6], [0, 3.2, 0], (o && o.color) || '#2c5fd1', { r: 0.3 }); B(ctx, g, [0.1, 0.5, 0.3], [0.55, 3.6, 0.3], '#d62b2b', {}); return g; };
  P.hydrant = (ctx) => { const g = new TT.Node('hydrant'); CY(ctx, g, 0.45, 1.8, [0, 0.9, 0], '#d62b2b', {}); SP(ctx, g, 0.5, [0, 1.8, 0], '#d62b2b'); B(ctx, g, [1.3, 0.35, 0.4], [0, 1.2, 0], '#c02020', { r: 0.1 }); return g; };
  P.trash = (ctx) => { const g = new TT.Node('trash'); CY(ctx, g, 0.7, 2, [0, 1, 0], '#3c5a3c', { seg: 12 }); CY(ctx, g, 0.78, 0.2, [0, 2.05, 0], '#2b402b', { seg: 12 }); return g; };
  P.crate = (ctx, o) => { const g = new TT.Node('crate'), s = (o && o.size) || 2; B(ctx, g, [s, s, s], [0, s / 2, 0], '#b98b4e', { r: 0.08, tex: T(ctx, 'wood_neutral'), tile: [2, 2] }); return g; };
  P.cone = (ctx) => { const g = new TT.Node('cone'); B(ctx, g, [1.2, 0.2, 1.2], [0, 0.1, 0], '#333', {}); B(ctx, g, [0.8, 1.2, 0.8], [0, 0.8, 0], '#ff7a1a', { r: 0.2 }); B(ctx, g, [0.5, 0.2, 0.5], [0, 1.0, 0], '#ffffff', {}); return g; };
  P.fence = (ctx, o) => {
    const g = new TT.Node('fence'), n = (o && o.n) || 6, col = (o && o.color) || '#ffffff';
    for (let i = 0; i < n; i++) B(ctx, g, [0.45, 2.6, 0.2], [i * 1.2 - (n - 1) * 0.6, 1.3, 0], col, { r: 0.05 });
    B(ctx, g, [n * 1.2, 0.3, 0.15], [0, 2.0, 0.0], col, {}); B(ctx, g, [n * 1.2, 0.3, 0.15], [0, 0.8, 0], col, {}); return g;
  };
  P.traffic_light = (ctx) => {
    const g = new TT.Node('traffic_light'); CY(ctx, g, 0.2, 10, [0, 5, 0], '#2b2d31', {}); B(ctx, g, [1.1, 3, 1.1], [0, 9.4, 0.3], '#1e1f23', { r: 0.2 });
    [['#ff3b3b', 10.4], ['#ffd23f', 9.4], ['#3bff6b', 8.4]].forEach(([c, y], i) => SP(ctx, g, 0.33, [0, y, 0.9], c, { emissive: i === (o_idx(ctx)) ? c : '#101010' })); return g;
  };
  function o_idx(ctx) { return 2; }
  P.bus_stop = (ctx) => {
    const g = new TT.Node('bus_stop'); B(ctx, g, [6, 0.3, 3], [0, 6.6, 0], '#2f6fd1', { r: 0.1 });
    [-2.8, 2.8].forEach((x) => B(ctx, g, [0.25, 6.4, 0.25], [x, 3.2, -1.2], '#555a60', {}));
    B(ctx, g, [6, 4.2, 0.1], [0, 3.6, -1.35], '#bfe3ff', { alpha: 0.35, spec: 0.9 }); B(ctx, g, [4.5, 0.25, 1.3], [0, 1.6, -0.6], '#8a6a3a', { tex: T(ctx, 'wood_neutral'), tile: [4, 4] });
    signBoard(ctx, g, 'BUS', 1.6, 1.6, [3.6, 8.0, 0], { bg: '#2f6fd1' }); return g;
  };
  P.signpost = (ctx, o) => { const g = new TT.Node('signpost'); B(ctx, g, [0.3, 7, 0.3], [0, 3.5, 0], '#5a5f66', {}); signBoard(ctx, g, (o && o.text) || 'STOP', 3.6, 1.8, [0, 6.8, 0.3], { bg: (o && o.bg) || '#c62828' }); return g; };
  P.billboard = (ctx, o) => { const g = new TT.Node('billboard'); [-4, 4].forEach((x) => B(ctx, g, [0.5, 9, 0.5], [x, 4.5, 0], '#4a4f55', {})); signBoard(ctx, g, (o && o.text) || 'THIS TOWN', 14, 6, [0, 10.5, 0.2], { bg: (o && o.bg) || '#1d2b53', glow: ctx.W.night ? '#303050' : null }); return g; };
  P.balloon = (ctx, o) => { const g = new TT.Node('balloon'); SP(ctx, g, 0.8, [0, 5, 0], (o && o.color) || '#ff4d6d', { spec: 0.8 }); B(ctx, g, [0.05, 4, 0.05], [0, 2.8, 0], '#ffffff', {}); return g; };
  P.flag = (ctx, o) => { const g = new TT.Node('flag'); B(ctx, g, [0.2, 10, 0.2], [0, 5, 0], '#bbbbbb', {}); B(ctx, g, [3.4, 2.2, 0.08], [1.8, 9, 0], (o && o.color) || '#d62b2b', {}); return g; };
  P.manhole = (ctx) => { const g = new TT.Node('manhole'); CY(ctx, g, 1.1, 0.06, [0, 0.03, 0], '#2a2c30', { seg: 24 }); return g; };

  // ---------------------------------------------------------------- vehicles
  P.car = (ctx, o) => {
    o = o || {}; const g = new TT.Node('car'), c = o.color || '#d62b2b';
    B(ctx, g, [8.4, 1.5, 4], [0, 1.45, 0], c, { r: 0.45, spec: 0.5, shin: 50 });
    B(ctx, g, [4.6, 1.4, 3.7], [-0.4, 2.8, 0], c, { r: 0.5, spec: 0.5, shin: 50 });
    B(ctx, g, [4.2, 1.05, 3.72], [-0.4, 2.85, 0], '#9fd0ff', { r: 0.2, alpha: 0.45, spec: 0.9, shin: 90, cast: false });
    B(ctx, g, [0.2, 0.55, 3.2], [4.25, 1.5, 0], '#fff7d0', { emissive: ctx.W.night ? '#fff3b0' : '#6a6650', cast: false });
    B(ctx, g, [0.2, 0.55, 3.2], [-4.25, 1.6, 0], '#ff3030', { emissive: '#661010', cast: false });
    B(ctx, g, [0.5, 0.45, 4.1], [4.1, 0.85, 0], '#333', { r: 0.15 }); B(ctx, g, [0.5, 0.45, 4.1], [-4.1, 0.85, 0], '#333', { r: 0.15 });
    g.wheels = [];
    [[-2.6, 2.1], [2.6, 2.1], [-2.6, -2.1], [2.6, -2.1]].forEach(([x, z]) => {
      const w = CY(ctx, g, 0.95, 0.7, [x, 0.95, z], '#1b1b1d', { rot: [0, 0, PI / 2], seg: 20 }); g.wheels.push(w);
      CY(ctx, g, 0.5, 0.74, [x, 0.95, z], '#c4c8cf', { rot: [0, 0, PI / 2], seg: 12, cast: false });
    });
    g.seat = [-0.2, 1.7, 0.85]; g.isCar = true;
    return g;
  };
  P.bus = (ctx, o) => {
    const g = new TT.Node('bus'), c = (o && o.color) || '#f2b81c';
    B(ctx, g, [16, 5.5, 4.6], [0, 3.4, 0], c, { r: 0.6, spec: 0.4 });
    B(ctx, g, [15, 1.6, 4.7], [0, 4.4, 0], '#9fd0ff', { alpha: 0.5, spec: 0.9, cast: false });
    [[-5, 2], [5, 2], [-5, -2], [5, -2]].forEach(([x, z]) => CY(ctx, g, 1.1, 0.8, [x, 1.1, z], '#1b1b1d', { rot: [0, 0, PI / 2] }));
    signBoard(ctx, g, 'SCHOOL BUS', 6, 1.1, [4, 6.4, 2.35], { bg: '#f2b81c', fg: '#111' }); return g;
  };

  // ---------------------------------------------------------------- buildings
  P.building = (ctx, o) => {
    o = o || {}; const g = new TT.Node('building');
    const w = o.w || 18, d = o.d || 14, floors = o.floors || 3, fh = 9, h = floors * fh;
    const wall = o.color || '#d9c7a0';
    const style = o.style || 'plaster';
    const facade = T(ctx, 'facade', { wall, glass: o.glass || '#6f93b8', frame: o.frame || '#f4f1ea' });
    const body = B(ctx, g, [w, h, d], [0, h / 2, 0], '#ffffff', { tex: style === 'brick' ? T(ctx, 'brick') : facade, tile: style === 'brick' ? [7, 5] : [24, 18], spec: 0.08 });
    if (style === 'brick') { body.mat.color = TT.hex(o.brickTint || '#ffffff'); }
    // ground floor storefront
    if (o.shop !== false) {
      const sf = B(ctx, g, [w - 1.2, 6.2, 0.4], [0, 3.1, d / 2 + 0.05], '#ffffff', { tex: T(ctx, 'storefront', { wall }), tile: [Math.max(5, (w - 1.2) / Math.max(1, Math.round((w - 1.2) / 8))), 6.2], spec: 0.35 });
      B(ctx, g, [w, 0.5, 0.9], [0, 6.5, d / 2 + 0.4], o.awning || '#c0392b', { r: 0.1 });
      B(ctx, g, [2.6, 5.4, 0.3], [(o.doorX === undefined ? w / 2 - 3.5 : o.doorX), 2.7, d / 2 + 0.3], '#4a3426', { r: 0.1, tex: T(ctx, 'door') });
      if (o.sign) signBoard(ctx, g, o.sign, Math.min(w - 3, 11), 2.1, [0, 7.8, d / 2 + 0.45], { bg: o.signBg || '#1d2b53', fg: o.signFg || '#ffffff', glow: ctx.W.night ? (o.signBg || '#1d2b53') : null });
    }
    // roof
    B(ctx, g, [w + 0.6, 0.8, d + 0.6], [0, h + 0.4, 0], '#9a9893', { r: 0.1, tex: T(ctx, 'concrete_wall'), tile: [8, 8] });
    if (o.roofUnits !== false) { B(ctx, g, [3, 1.6, 2], [-w * 0.2, h + 1.6, -d * 0.15], '#aeb4ba', { r: 0.2, tex: T(ctx, 'metal') }); CY(ctx, g, 0.5, 2, [w * 0.25, h + 1.8, 0], '#8a8f95', {}); }
    // lit windows at night
    if (ctx.W.night) {
      const cols = Math.max(2, Math.round(w / 8)), cw = w / cols;
      for (let f = 1; f < floors; f++) for (let c = 0; c < cols; c++) if (ctx.rnd() > 0.45) B(ctx, g, [cw * 0.46, fh * 0.56, 0.1], [-w / 2 + cw * (c + 0.5), f * fh + fh * 0.5, d / 2 + 0.07], '#ffd98a', { emissive: '#ffcf70', cast: false });
    }
    g.size = [w, h, d];
    return g;
  };
  P.house = (ctx, o) => {
    o = o || {}; const g = new TT.Node('house');
    const w = o.w || 16, d = o.d || 12, h = o.h || 9, wall = o.color || '#e8d7b0', roof = o.roof || '#8c3b2a';
    B(ctx, g, [w, h, d], [0, h / 2, 0], wall, { tex: T(ctx, 'plaster'), tile: [8, 8], spec: 0.05 });
    // gable roof (two slabs)
    const ang = 0.62, slabW = (d / 2) / Math.cos(ang) + 1.1;
    [-1, 1].forEach((s) => { const r = B(ctx, g, [w + 1.6, 0.6, slabW], [0, h + Math.sin(ang) * (slabW / 2) - 0.2, s * (d / 4 + 0.1)], roof, { r: 0.1, tex: T(ctx, 'roof'), tile: [4, 4] }); r.mat.color = TT.hex(roof); r.rot = [0, s * ang, 0]; });
    // gable end fillers
    [-1, 1].forEach((s) => B(ctx, g, [0.4, Math.sin(ang) * (d / 2), 0.4], [s * (w / 2), h + 1.2, 0], wall, {}));
    // door + steps + porch
    B(ctx, g, [2.8, 5.6, 0.3], [-w * 0.22, 2.8, d / 2 + 0.05], o.door || '#3b5b9c', { r: 0.1, tex: T(ctx, 'door_front') });
    B(ctx, g, [4.6, 0.5, 2.4], [-w * 0.22, 0.25, d / 2 + 1.2], '#d9d6cf', { r: 0.1, tex: T(ctx, 'concrete'), tile: [8, 8] });
    B(ctx, g, [5.4, 0.35, 2.6], [-w * 0.22, 6.2, d / 2 + 1.3], roof, { r: 0.1 });
    [-1, 1].forEach((s) => B(ctx, g, [0.3, 6, 0.3], [-w * 0.22 + s * 2.4, 3, d / 2 + 2.4], '#f1efe9', {}));
    // windows
    const win = T(ctx, 'window_cell', { wall });
    [[w * 0.18, 4.6], [w * 0.38, 4.6]].forEach(([x, y]) => B(ctx, g, [3.4, 3.8, 0.2], [x, y, d / 2 + 0.05], '#ffffff', { tex: win, tile: [3.4 * 2.1, 3.8 * 1.8], spec: 0.4 }));
    if (ctx.W.night) [[w * 0.18, 4.6], [w * 0.38, 4.6]].forEach(([x, y]) => { if (ctx.rnd() > 0.2) B(ctx, g, [2.8, 3.0, 0.1], [x, y, d / 2 + 0.2], '#ffd98a', { emissive: '#ffcf70', cast: false }); });
    // chimney
    B(ctx, g, [1.6, 5, 1.6], [w * 0.3, h + 3.2, -d * 0.15], '#e0b8a8', { r: 0.05, tex: T(ctx, 'brick'), tile: [4, 4] });
    if (o.garage) B(ctx, g, [7, 6, 0.3], [w * 0.5 + 3.5, 3, d / 2 - 1], '#e9e6df', { tex: T(ctx, 'garage'), tile: [7, 6] });
    g.size = [w, h, d];
    return g;
  };
  P.school = (ctx, o) => {
    const g = P.building(ctx, { w: 34, d: 16, floors: 2, color: '#c9876a', style: 'brick', sign: 'SCHOOL', signBg: '#15405c', awning: '#15405c', doorX: 0, roofUnits: false });
    B(ctx, g, [6, 6, 6], [0, 21, 0], '#c9876a', { tex: T(ctx, 'brick'), tile: [6, 4] }); B(ctx, g, [7, 0.8, 7], [0, 24.4, 0], '#6d6a66', {}); CY(ctx, g, 1.4, 0.6, [0, 23.6, 3.1], '#eee', { rot: [PI / 2, 0, 0] }); return g;
  };
  P.skyscraper = (ctx, o) => { o = o || {}; return P.building(ctx, { w: o.w || 16, d: o.d || 16, floors: o.floors || 12, color: o.color || '#8fa3b8', glass: '#4c6f93', shop: false, style: 'plaster' }); };

  // ---------------------------------------------------------------- interior furniture
  P.sofa = (ctx, o) => {
    const g = new TT.Node('sofa'), c = (o && o.color) || '#5b6fb5', w = (o && o.w) || 8;
    B(ctx, g, [w, 1.4, 3], [0, 1.1, 0], c, { r: 0.35, tex: T(ctx, 'carpet'), tile: [4, 4], spec: 0.05 }); B(ctx, g, [w, 2.4, 0.9], [0, 2.4, -1.15], c, { r: 0.35, tex: T(ctx, 'carpet'), tile: [4, 4], spec: 0.05 });
    [-1, 1].forEach((s) => B(ctx, g, [0.9, 1.9, 3], [s * (w / 2 - 0.3), 1.7, 0], c, { r: 0.3, tex: T(ctx, 'carpet'), tile: [4, 4], spec: 0.05 }));
    [-1, 1].forEach((s) => B(ctx, g, [0.3, 0.5, 0.3], [s * (w / 2 - 0.5), 0.25, 1.1], '#2a2a2a', {}));
    g.seat = 1.9; return g;
  };
  P.chair = (ctx, o) => { const g = new TT.Node('chair'), c = (o && o.color) || '#9a6a3a'; B(ctx, g, [2.2, 0.35, 2.2], [0, 1.75, 0], c, { r: 0.08, tex: T(ctx, 'wood_neutral'), tile: [3, 3] }); B(ctx, g, [2.2, 2.4, 0.3], [0, 3.1, -1.0], c, { r: 0.08, tex: T(ctx, 'wood_neutral'), tile: [3, 3] }); [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].forEach(([x, z]) => B(ctx, g, [0.25, 1.6, 0.25], [x, 0.8, z], c, {})); g.seat = 1.9; return g; };
  P.table = (ctx, o) => { const g = new TT.Node('table'), w = (o && o.w) || 7, d = (o && o.d) || 4, h = (o && o.h) || 2.8, c = (o && o.color) || '#9a6a3a'; B(ctx, g, [w, 0.4, d], [0, h, 0], c, { r: 0.08, tex: T(ctx, 'wood_neutral'), tile: [4, 4] }); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => B(ctx, g, [0.4, h, 0.4], [sx * (w / 2 - 0.4), h / 2, sz * (d / 2 - 0.4)], c, {})); return g; };
  P.coffee_table = (ctx) => P.table(ctx, { w: 4.4, d: 2.4, h: 1.4, color: '#7a5230' });
  P.tv = (ctx, o) => {
    const g = new TT.Node('tv'); B(ctx, g, [6, 0.3, 2.2], [0, 0.15, 0], '#2a2a2e', {}); B(ctx, g, [6.4, 2.6, 0.4], [0, 1.9, 0], '#111114', { r: 0.1 });
    const s = B(ctx, g, [5.8, 2.4, 0.1], [0, 1.9, 0.25], '#ffffff', { tex: T(ctx, 'screen'), emissive: (o && o.off) ? '#050505' : '#7a7a9a', cast: false }); if (o && o.off) { s.mat.tex = null; s.mat.color = [0.03, 0.03, 0.04]; } return g;
  };
  P.bed = (ctx, o) => {
    const g = new TT.Node('bed'), c = (o && o.color) || '#6aa0d8'; B(ctx, g, [5, 1.2, 8], [0, 0.9, 0], '#7a5230', { r: 0.1, tex: T(ctx, 'wood_neutral'), tile: [4, 4] }); B(ctx, g, [4.6, 0.9, 7.4], [0, 1.9, 0.1], '#f1f1f1', { r: 0.25, tex: T(ctx, 'carpet'), tile: [3, 3] });
    B(ctx, g, [4.7, 1.0, 4.8], [0, 2.1, 1.3], c, { r: 0.25, tex: T(ctx, 'carpet'), tile: [3, 3] }); B(ctx, g, [3.2, 0.7, 1.6], [0, 2.7, -2.7], '#ffffff', { r: 0.3 }); B(ctx, g, [5, 3.2, 0.5], [0, 2.4, -4.2], '#7a5230', { r: 0.1, tex: T(ctx, 'wood_neutral'), tile: [4, 4] }); return g;
  };
  P.desk = (ctx, o) => { const g = new TT.Node('desk'); B(ctx, g, [6, 0.35, 3], [0, 2.8, 0], '#a87a4a', { r: 0.06, tex: T(ctx, 'wood_neutral'), tile: [4, 4] }); [-1, 1].forEach((s) => B(ctx, g, [0.4, 2.8, 2.6], [s * 2.8, 1.4, 0], '#8a5f36', {})); if (!o || o.computer !== false) { B(ctx, g, [2.8, 1.8, 0.2], [0, 4.1, -0.7], '#111114', { r: 0.06 }); B(ctx, g, [2.5, 1.5, 0.05], [0, 4.1, -0.58], '#ffffff', { tex: T(ctx, 'screen'), emissive: '#6a6a9a', cast: false }); B(ctx, g, [0.5, 0.9, 0.5], [0, 3.4, -0.7], '#222', {}); B(ctx, g, [2.4, 0.12, 0.9], [0, 3.05, 0.5], '#2a2a2e', { r: 0.03 }); } return g; };
  P.bookshelf = (ctx, o) => {
    const g = new TT.Node('bookshelf'), h = 7; B(ctx, g, [5, h, 1.4], [0, h / 2, 0], '#7a5230', { r: 0.05, tex: T(ctx, 'wood_neutral'), tile: [4, 4] });
    for (let i = 0; i < 4; i++) { B(ctx, g, [4.5, 0.15, 1.45], [0, 1 + i * 1.7, 0.02], '#5c3c20', {}); let x = -2.0; while (x < 1.9) { const w = 0.25 + ctx.rnd() * 0.3; B(ctx, g, [w, 1.15, 0.9], [x + w / 2, 1.7 + i * 1.7, 0.1], pick(ctx, ['#c0392b', '#2e86c1', '#27ae60', '#f1c40f', '#8e44ad', '#ecf0f1']), {}); x += w + 0.03; } } return g;
  };
  P.fridge = (ctx) => { const g = new TT.Node('fridge'); B(ctx, g, [3, 7, 2.6], [0, 3.5, 0], '#e8ecef', { r: 0.2, spec: 0.5 }); B(ctx, g, [2.9, 0.1, 0.1], [0, 4.7, 1.32], '#999', {}); B(ctx, g, [0.15, 1.6, 0.15], [1.1, 5.4, 1.4], '#777', {}); B(ctx, g, [0.15, 1.6, 0.15], [1.1, 3.2, 1.4], '#777', {}); return g; };
  P.counter = (ctx, o) => { const g = new TT.Node('counter'), w = (o && o.w) || 10; B(ctx, g, [w, 3, 2.6], [0, 1.5, 0], (o && o.color) || '#f2f2f2', { r: 0.08, tex: T(ctx, 'plaster'), tile: [4, 4] }); B(ctx, g, [w + 0.3, 0.3, 3], [0, 3.1, 0], '#5c4a38', { r: 0.05, tex: T(ctx, 'wood_neutral'), tile: [4, 4] }); return g; };
  P.shelf = (ctx, o) => {
    const g = new TT.Node('shelf'), w = (o && o.w) || 8; B(ctx, g, [w, 7, 1.6], [0, 3.5, -0.2], '#cfd3d8', { r: 0.05, tex: T(ctx, 'metal') });
    for (let i = 0; i < 3; i++) { B(ctx, g, [w, 0.2, 1.8], [0, 1.4 + i * 2.2, 0], '#8b9096', {}); for (let k = 0; k < Math.floor(w / 1.1); k++) B(ctx, g, [0.8, 1.0 + ctx.rnd() * 0.5, 0.8], [-w / 2 + 0.7 + k * 1.1, 2.0 + i * 2.2, 0], pick(ctx, ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71', '#ecf0f1', '#e67e22']), { r: 0.1 }); } return g;
  };
  P.window = (ctx, o) => { const g = new TT.Node('window'), w = (o && o.w) || 5, h = (o && o.h) || 5; B(ctx, g, [w + 0.6, h + 0.6, 0.3], [0, h / 2, 0], '#f4f1ea', { r: 0.05 }); B(ctx, g, [w, h, 0.32], [0, h / 2, 0.02], (o && o.night) ? '#12214a' : '#9fd0ff', { emissive: (o && o.night) ? '#101a3a' : '#7ab6ee', cast: false }); B(ctx, g, [0.2, h, 0.34], [0, h / 2, 0.03], '#f4f1ea', {}); B(ctx, g, [w, 0.2, 0.34], [0, h / 2, 0.03], '#f4f1ea', {}); return g; };
  P.door = (ctx, o) => { const g = new TT.Node('door'); B(ctx, g, [3.8, 7.4, 0.35], [0, 3.7, 0], '#f1efe9', { r: 0.05 }); const d = B(ctx, g, [3.2, 7, 0.3], [0, 3.5, 0.05], (o && o.color) || '#6b4a2e', { r: 0.08, tex: T(ctx, 'door_front') }); g.leaf = d; return g; };
  P.painting = (ctx, o) => { const g = new TT.Node('painting'); B(ctx, g, [3.6, 2.6, 0.2], [0, 0, 0], '#4a3322', { r: 0.04 }); B(ctx, g, [3.1, 2.1, 0.22], [0, 0, 0.02], (o && o.color) || '#5aa0d8', {}); B(ctx, g, [1.2, 1.2, 0.24], [0.4, -0.1, 0.03], '#f2c230', { r: 0.3 }); return g; };
  P.clock = (ctx) => { const g = new TT.Node('clock'); CY(ctx, g, 1.1, 0.25, [0, 0, 0], '#f4f4f4', { rot: [PI / 2, 0, 0] }); B(ctx, g, [0.1, 0.8, 0.08], [0, 0.35, 0.18], '#222', {}); B(ctx, g, [0.6, 0.1, 0.08], [0.25, 0, 0.18], '#222', {}); return g; };
  P.rug = (ctx, o) => { const g = new TT.Node('rug'); B(ctx, g, [(o && o.w) || 9, 0.08, (o && o.d) || 6], [0, 0.04, 0], (o && o.color) || '#b04a4a', { r: 0.03, tex: T(ctx, 'carpet'), tile: [3, 3], cast: false }); return g; };
  P.plant = (ctx) => { const g = new TT.Node('plant'); CY(ctx, g, 0.8, 1.4, [0, 0.7, 0], '#b5651d', { seg: 14 }); [[0, 2.4, 0, 1.5], [0.5, 3.1, 0.2, 1.1], [-0.5, 2.9, -0.2, 1.2]].forEach(([x, y, z, s]) => B(ctx, g, [s, s, s], [x, y, z], '#3f8f3a', { r: 0.4, tex: T(ctx, 'leaves'), tile: [2, 2] })); return g; };
  P.floor_lamp = (ctx) => { const g = new TT.Node('floor_lamp'); CY(ctx, g, 0.6, 0.2, [0, 0.1, 0], '#2a2a2e', {}); CY(ctx, g, 0.1, 6, [0, 3, 0], '#2a2a2e', {}); CY(ctx, g, 0.9, 1.2, [0, 6.4, 0], '#fff1c2', { emissive: '#ffd990', cast: false }); g.lightPos = [0, 6, 0]; g.isLamp = true; return g; };
  P.ceiling_lamp = (ctx) => { const g = new TT.Node('ceiling_lamp'); CY(ctx, g, 0.1, 1.5, [0, -0.75, 0], '#2a2a2e', {}); CY(ctx, g, 1.2, 0.5, [0, -1.6, 0], '#fff7dd', { emissive: '#ffe6a8', cast: false }); g.lightPos = [0, -2.2, 0]; g.isLamp = true; return g; };
  P.locker = (ctx, o) => { const g = new TT.Node('locker'), n = (o && o.n) || 6; for (let i = 0; i < n; i++) { const c = pick(ctx, ['#2f6fd1', '#d1452f', '#2fa05a']); B(ctx, g, [1.9, 7, 1.6], [i * 2 - (n - 1), 3.5, 0], (o && o.color) || '#3a74c8', { r: 0.05 }); B(ctx, g, [1.5, 0.25, 0.1], [i * 2 - (n - 1), 5.5, 0.85], '#1c3b73', {}); B(ctx, g, [0.15, 0.6, 0.15], [i * 2 - (n - 1) + 0.5, 3.6, 0.9], '#cfd6dc', {}); } return g; };
  P.school_desk = (ctx) => { const g = new TT.Node('school_desk'); B(ctx, g, [3.2, 0.25, 2.2], [0, 2.7, 0], '#c9a66b', { r: 0.05, tex: T(ctx, 'wood_neutral'), tile: [3, 3] }); [[-1.3, -0.8], [1.3, -0.8], [-1.3, 0.8], [1.3, 0.8]].forEach(([x, z]) => B(ctx, g, [0.2, 2.7, 0.2], [x, 1.35, z], '#555a60', {})); return g; };
  P.whiteboard = (ctx, o) => { const g = new TT.Node('whiteboard'); B(ctx, g, [12, 5.4, 0.4], [0, 0, 0], '#7a7f86', { r: 0.1 }); const b = B(ctx, g, [11.4, 4.8, 0.45], [0, 0, 0.02], '#ffffff', { r: 0.05, spec: 0.5 }); if (o && o.text) b.mat.faceTex = { front: TT.textTex(ctx.R, o.text, { bg: '#ffffff', fg: '#1d2b53', border: false, size: 110 }) }; return g; };
  P.stairs = (ctx, o) => { const g = new TT.Node('stairs'), n = (o && o.n) || 6; for (let i = 0; i < n; i++) B(ctx, g, [4, 0.6, 1.4], [0, 0.3 + i * 0.6, -i * 1.4 + (n - 1) * 0.7], '#9a6a3a', { tex: T(ctx, 'wood_neutral'), tile: [3, 3] }); return g; };

  // ---------------------------------------------------------------- play / sport
  P.swing = (ctx) => { const g = new TT.Node('swing'); [-4, 4].forEach((x) => { B(ctx, g, [0.4, 9, 0.4], [x, 4.5, -1.2], '#d62b2b', { rot: [0, 0, x * 0.03] }); B(ctx, g, [0.4, 9, 0.4], [x, 4.5, 1.2], '#d62b2b', { rot: [0, 0, x * 0.03] }); }); B(ctx, g, [9, 0.5, 0.5], [0, 9, 0], '#d62b2b', { r: 0.1 }); [-1.4, 1.4].forEach((x) => { B(ctx, g, [0.08, 6, 0.08], [x, 5.8, 0], '#555', {}); B(ctx, g, [0.08, 6, 0.08], [x + 1.4 * 0, 5.8, 0], '#555', {}); }); B(ctx, g, [3, 0.4, 1.2], [0, 2.7, 0], '#2f6fd1', { r: 0.1 }); g.seatNode = null; return g; };
  P.slide = (ctx) => { const g = new TT.Node('slide'); B(ctx, g, [3.4, 0.3, 11], [0, 4.2, 4.5], '#ffd23f', { r: 0.1, rot: [-0.45, 0, 0], spec: 0.6 }); B(ctx, g, [3.4, 0.4, 3], [0, 7.4, -2.5], '#2f6fd1', { r: 0.1 }); [[-1.5, -1.5], [1.5, -1.5], [-1.5, -3.5], [1.5, -3.5]].forEach(([x, z]) => B(ctx, g, [0.3, 7.4, 0.3], [x, 3.7, z], '#d62b2b', {})); return g; };
  P.hoop = (ctx) => { const g = new TT.Node('hoop'); B(ctx, g, [0.4, 10, 0.4], [0, 5, -3], '#555a60', {}); B(ctx, g, [6, 4, 0.3], [0, 10, -2.5], '#ffffff', { r: 0.1, spec: 0.4 }); B(ctx, g, [1.8, 0.2, 1.8], [0, 8.6, -1.5], '#ff7a1a', { r: 0.1 }); return g; };
  P.ball = (ctx, o) => { const g = new TT.Node('ball'); SP(ctx, g, 0.9, [0, 0.9, 0], (o && o.color) || '#ff7a1a', { spec: 0.6 }); return g; };
  P.soccer_goal = (ctx) => { const g = new TT.Node('goal'); [-5, 5].forEach((x) => B(ctx, g, [0.3, 6, 0.3], [x, 3, 0], '#f5f5f5', {})); B(ctx, g, [10.3, 0.3, 0.3], [0, 6, 0], '#f5f5f5', {}); return g; };

  // ---------------------------------------------------------------- hand items & story objects
  P.phone = (ctx) => { const g = new TT.Node('phone'); B(ctx, g, [0.55, 1.0, 0.1], [0, 0, 0], '#18181c', { r: 0.05 }); B(ctx, g, [0.48, 0.9, 0.11], [0, 0, 0.01], '#ffffff', { tex: T(ctx, 'screen'), emissive: '#8a8ab8', cast: false }); return g; };
  P.bag = (ctx, o) => { const g = new TT.Node('bag'); B(ctx, g, [1.4, 1.4, 0.7], [0, 0, 0], (o && o.color) || '#d2691e', { r: 0.2 }); B(ctx, g, [0.8, 0.1, 0.1], [0, 0.85, 0], '#5a3a1e', {}); return g; };
  P.letter = (ctx) => { const g = new TT.Node('letter'); B(ctx, g, [1.2, 0.8, 0.08], [0, 0, 0], '#f7f3e8', { r: 0.02 }); B(ctx, g, [0.2, 0.2, 0.09], [0, 0, 0.01], '#c0392b', { r: 0.1 }); return g; };
  P.flashlight = (ctx) => { const g = new TT.Node('flashlight'); CY(ctx, g, 0.22, 1.4, [0, 0, 0], '#2a2a2e', { rot: [PI / 2, 0, 0] }); CY(ctx, g, 0.32, 0.4, [0, 0, 0.8], '#cfd3d8', { rot: [PI / 2, 0, 0], emissive: '#fff6c8' }); g.lightPos = [0, 0, 1.2]; g.isLamp = true; return g; };
  P.pizza = (ctx) => { const g = new TT.Node('pizza'); B(ctx, g, [1.8, 0.2, 1.8], [0, 0, 0], '#b98b4e', { r: 0.03 }); B(ctx, g, [1.6, 0.05, 1.6], [0, 0.14, 0], '#f2b84c', {}); [[-0.4, 0.3], [0.3, -0.2], [0.2, 0.5], [-0.3, -0.4]].forEach(([x, z]) => CY(ctx, g, 0.16, 0.06, [x, 0.2, z], '#c0392b', {})); return g; };
  P.icecream = (ctx, o) => { const g = new TT.Node('icecream'); B(ctx, g, [0.5, 1.2, 0.5], [0, -0.6, 0], '#d9a35b', { r: 0.1, rot: [0, 0, 0] }); [['#ff9ec4', 0.15, 0.0], ['#7a4a2b', 0.12, 0.65], ['#f7f3e8', 0.1, 1.25]].forEach(([c, x, y]) => SP(ctx, g, 0.42, [x * 0.0, y * 0.9 + 0.05, 0], c, { spec: 0.4 })); return g; };
  P.pizza_box = (ctx, o) => { const g = new TT.Node('pizza_box'); B(ctx, g, [2.6, 0.32, 2.6], [0, 0, 0], '#ffffff', { r: 0.05, tex: T(ctx, 'cardboard'), tile: [2, 2] }); B(ctx, g, [2.6, 0.12, 2.6], [0, 0.22, 0], '#f2e2c8', { r: 0.04, tex: T(ctx, 'cardboard'), tile: [2, 2] }); B(ctx, g, [1.4, 0.04, 0.5], [0, 0.3, 0], '#c0392b', { r: 0.02 }); return g; };
  P.note = (ctx, o) => { const g = new TT.Node('note'); const n = B(ctx, g, [1.4, 1.0, 0.06], [0, 0, 0], '#fff8c4', { r: 0.02 }); if (o && o.text) n.mat.faceTex = { front: TT.textTex(ctx.R, o.text, { bg: '#fff8c4', fg: '#222', border: false, size: 90 }) }; return g; };
  P.gift = (ctx, o) => { const g = new TT.Node('gift'), c = (o && o.color) || '#2f6fd1'; B(ctx, g, [1.6, 1.4, 1.6], [0, 0.7, 0], c, { r: 0.05 }); B(ctx, g, [0.3, 1.45, 1.65], [0, 0.72, 0], '#ffd23f', {}); B(ctx, g, [1.65, 1.45, 0.3], [0, 0.72, 0], '#ffd23f', {}); B(ctx, g, [0.7, 0.4, 0.4], [0, 1.6, 0], '#ffd23f', { r: 0.15 }); return g; };
  P.key = (ctx) => { const g = new TT.Node('key'); CY(ctx, g, 0.3, 0.1, [0, 0.5, 0], '#f2c230', { rot: [PI / 2, 0, 0], spec: 0.8 }); B(ctx, g, [0.14, 0.9, 0.08], [0, -0.1, 0], '#f2c230', { spec: 0.8 }); B(ctx, g, [0.35, 0.14, 0.08], [0.2, -0.4, 0], '#f2c230', {}); return g; };
  P.book = (ctx, o) => { const g = new TT.Node('book'); B(ctx, g, [1.0, 1.3, 0.25], [0, 0, 0], (o && o.color) || '#8e44ad', { r: 0.03 }); B(ctx, g, [0.9, 1.2, 0.2], [0.05, 0, 0.0], '#f7f3e8', {}); return g; };
  P.mug = (ctx) => { const g = new TT.Node('mug'); CY(ctx, g, 0.32, 0.55, [0, 0, 0], '#f4f4f4', { seg: 14 }); B(ctx, g, [0.25, 0.3, 0.08], [0.38, 0, 0], '#f4f4f4', { r: 0.05 }); return g; };
  P.camera = (ctx) => { const g = new TT.Node('camera'); B(ctx, g, [1.1, 0.7, 0.6], [0, 0, 0], '#2a2a2e', { r: 0.1 }); CY(ctx, g, 0.26, 0.4, [0, 0, 0.45], '#111', { rot: [PI / 2, 0, 0] }); return g; };
  P.chest = (ctx) => { const g = new TT.Node('chest'); B(ctx, g, [3.2, 1.6, 2], [0, 0.8, 0], '#8a5a2b', { r: 0.1, tex: T(ctx, 'wood_neutral'), tile: [3, 3] }); B(ctx, g, [3.3, 1.0, 2.05], [0, 1.9, 0], '#9a6a3a', { r: 0.4, tex: T(ctx, 'wood_neutral'), tile: [3, 3] }); B(ctx, g, [0.5, 0.7, 0.1], [0, 1.5, 1.05], '#f2c230', { spec: 0.8 }); return g; };
  P.cake = (ctx) => { const g = new TT.Node('cake'); CY(ctx, g, 1.1, 0.8, [0, 0.4, 0], '#f7d9a8', { seg: 18 }); CY(ctx, g, 1.12, 0.35, [0, 0.95, 0], '#ff9ec4', { seg: 18 }); [0, 1, 2].forEach((i) => { const a = i * 2.1; B(ctx, g, [0.1, 0.5, 0.1], [Math.cos(a) * 0.5, 1.4, Math.sin(a) * 0.5], '#4aa3e8', {}); B(ctx, g, [0.12, 0.16, 0.12], [Math.cos(a) * 0.5, 1.72, Math.sin(a) * 0.5], '#ffcf70', { emissive: '#ffb000' }); }); return g; };
  P.sword = (ctx) => { const g = new TT.Node('sword'); B(ctx, g, [0.2, 2.4, 0.08], [0, 1.2, 0], '#d9e2ec', { spec: 0.9, shin: 80 }); B(ctx, g, [0.9, 0.16, 0.16], [0, 0.1, 0], '#8a5a2b', {}); B(ctx, g, [0.16, 0.6, 0.16], [0, -0.25, 0], '#5a3a1e', {}); return g; };
  P.boombox = (ctx) => { const g = new TT.Node('boombox'); B(ctx, g, [3, 1.6, 1], [0, 0.8, 0], '#2a2a2e', { r: 0.1 }); [-0.9, 0.9].forEach((x) => CY(ctx, g, 0.55, 0.1, [x, 0.8, 0.52], '#555a60', { rot: [PI / 2, 0, 0] })); return g; };
  P.dog = (ctx, o) => { const g = new TT.Node('dog'), c = (o && o.color) || '#b98b4e'; B(ctx, g, [2.4, 1.1, 1.0], [0, 1.3, 0], c, { r: 0.3 }); B(ctx, g, [1.0, 0.95, 0.95], [1.5, 1.8, 0], c, { r: 0.3 }); B(ctx, g, [0.5, 0.4, 0.5], [2.1, 1.65, 0], '#222', { r: 0.1 }); [[-0.9, -0.3], [-0.9, 0.3], [0.8, -0.3], [0.8, 0.3]].forEach(([x, z]) => B(ctx, g, [0.3, 0.9, 0.3], [x, 0.45, z], c, { r: 0.06 })); B(ctx, g, [0.8, 0.2, 0.2], [-1.4, 1.8, 0], c, { rot: [0, 0, 0.5] }); [-0.3, 0.3].forEach((z) => B(ctx, g, [0.25, 0.5, 0.2], [1.3, 2.4, z], '#7a5a2e', { r: 0.05 })); return g; };
  P.cat = (ctx, o) => { const g = new TT.Node('cat'), c = (o && o.color) || '#444'; B(ctx, g, [1.8, 0.8, 0.8], [0, 0.9, 0], c, { r: 0.25 }); B(ctx, g, [0.8, 0.7, 0.7], [1.05, 1.3, 0], c, { r: 0.25 }); [-0.25, 0.25].forEach((z) => B(ctx, g, [0.2, 0.3, 0.15], [1.05, 1.75, z], c, { r: 0.04 })); B(ctx, g, [1.4, 0.18, 0.18], [-1.3, 1.5, 0], c, { rot: [0, 0, 0.9] }); [[-0.6, -0.25], [-0.6, 0.25], [0.6, -0.25], [0.6, 0.25]].forEach(([x, z]) => B(ctx, g, [0.22, 0.6, 0.22], [x, 0.3, z], c, { r: 0.05 })); return g; };
  P.mystery_box = (ctx) => { const g = new TT.Node('mystery_box'); B(ctx, g, [2.4, 2.4, 2.4], [0, 1.2, 0], '#7a3fd0', { r: 0.2, emissive: '#2a0f55' }); B(ctx, g, [1.2, 1.2, 0.1], [0, 1.2, 1.25], '#ffd23f', { r: 0.1, emissive: '#6a5000' }); return g; };
  // friendly cartoon ghost: dome head, soft body, scalloped hem, little arms, big black eyes
  P.ghost = (ctx) => {
    const g = new TT.Node('ghost'), R = ctx.R;
    const add = (mesh, sc, pos, o) => { const n = new TT.Node(); n.mesh = mesh; n.scale = sc; n.pos = pos; n.mat = TT.mat(Object.assign({ color: '#f4f7ff', alpha: 0.86, emissive: '#7f90e8', spec: 0.5, shin: 40 }, o)); n.cast = false; g.add(n); return n; };
    add(R.dome(30, 90), [1.3, 1.45, 1.1], [0, 2.3, 0]);
    add(R.cylinder(1, 2.3, 30), [1.3, 1, 1.1], [0, 1.15, 0]);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; add(R.sphere(1, 14), [0.5, 0.42, 0.45], [Math.cos(a) * 1.0, 0.05, Math.sin(a) * 0.82]); }
    [-1, 1].forEach((s) => add(R.sphere(1, 16), [0.3, 0.75, 0.3], [s * 1.55, 1.65, 0.25], { }).rot = [0, 0.4 * s, s * 0.7]);
    [-0.5, 0.5].forEach((x) => add(R.sphere(1, 16), [0.2, 0.34, 0.06], [x, 2.55, 1.05], { color: '#0e0e16', emissive: '#000', alpha: 1, spec: 0.7 }));
    [-0.5, 0.5].forEach((x) => add(R.sphere(1, 10), [0.07, 0.07, 0.03], [x - 0.07, 2.65, 1.12], { color: '#fff', emissive: '#fff', alpha: 1 }));
    add(R.sphere(1, 16), [0.2, 0.26, 0.06], [0, 1.95, 1.06], { color: '#0e0e16', emissive: '#000', alpha: 1, spec: 0.7 });
    [-0.95, 0.95].forEach((x) => add(R.sphere(1, 12), [0.26, 0.15, 0.04], [x * 0.78, 2.1, 1.0], { color: '#ff9cb8', emissive: '#ff9cb8', alpha: 0.5 }));
    return g;
  };
  // stage spotlight: warm beam from the ceiling with a bright pool of light on the floor (place it at an actor's feet)
  P.spotlight = (ctx, o) => {
    const g = new TT.Node('spotlight'), R = ctx.R, c = (o && o.color) || '#fff0b0', r = (o && o.radius) || 2.6, h = (o && o.height) || 12;
    const add = (mesh, sc, pos, ex) => { const n = new TT.Node(); n.mesh = mesh; n.scale = sc; n.pos = pos; n.mat = TT.mat(Object.assign({ color: c, emissive: c, spec: 0 }, ex)); n.cast = false; g.add(n); return n; };
    add(R.cone(1, 1, 28), [r, h, r], [0, 0, 0], { alpha: 0.16 });
    add(R.cone(1, 1, 28), [r * 0.62, h, r * 0.62], [0, 0, 0], { alpha: 0.12 });
    add(R.cylinder(1, 0.06, 32), [r, 1, r], [0, 0.04, 0], { alpha: 0.5 });
    add(R.cylinder(1, 0.07, 32), [r * 0.55, 1, r * 0.55], [0, 0.06, 0], { alpha: 0.5, color: '#ffffff', emissive: '#ffffff' });
    return g;
  };
  // small personal rain cloud with falling drops and a puddle (origin on the ground below the cloud; the cloud floats at ~5)
  P.raincloud = (ctx, o) => {
    const g = new TT.Node('raincloud'), R = ctx.R, c = (o && o.color) || '#8d97a8', y0 = (o && o.height) || 5.2;
    const add = (mesh, sc, pos, ex) => { const n = new TT.Node(); n.mesh = mesh; n.scale = sc; n.pos = pos; n.mat = TT.mat(Object.assign({ color: c, spec: 0.05 }, ex)); n.cast = false; g.add(n); return n; };
    [[0, 0, 0, 1.15], [1.1, -0.12, 0.2, 0.95], [-1.1, -0.1, -0.1, 1.0], [0.55, 0.38, -0.2, 0.9], [-0.5, 0.42, 0.2, 0.85], [0.1, -0.25, 0.7, 0.75], [-0.2, -0.2, -0.7, 0.8]].forEach(([x, y, z, r], i) => add(R.sphere(1, 18), [r, r * 0.78, r], [x, y0 + y, z], { color: i % 2 ? shadeHex(c, -0.12) : c }));
    const rnd = TT.rng(5);
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 1.5; add(R.cylinder(0.045, 0.8, 6), [1, 1, 1], [Math.cos(a) * d, 0.6 + rnd() * (y0 - 1.6), Math.sin(a) * d], { color: '#a8d8ff', emissive: '#6aaeea', alpha: 0.7 }); }
    add(R.cylinder(1.7, 0.03, 28), [1, 1, 1], [0, 0.03, 0], { color: '#7fb4e8', alpha: 0.4, spec: 0.9 });
    return g;
  };
  function shadeHex(hex, k) { return TT.shade ? TT.shade(hex, k) : hex; }
  P.skeleton_hand = (ctx) => P.ghost(ctx);

  // ---------------------------------------------------------------- shop-specific setups
  P.shop = (ctx, o) => {
    const names = { pizza: ['PIZZA', '#c0392b'], bakery: ['BAKERY', '#d98e3c'], cafe: ['CAFE', '#3b6e4a'], toys: ['TOY SHOP', '#8e44ad'], bank: ['BANK', '#1d3b6d'], market: ['MARKET', '#2f8f4a'], arcade: ['ARCADE', '#2a2a6a'], pharmacy: ['PHARMACY', '#1a8a7a'], burger: ['BURGERS', '#d1452f'], ice: ['ICE CREAM', '#ec6fb0'], police: ['POLICE', '#1b2e6b'], hospital: ['HOSPITAL', '#2a7fb8'] };
    const k = (o && o.kind) || 'cafe', nm = names[k] || [String(k).toUpperCase(), '#2a4a7a'];
    return P.building(ctx, Object.assign({ sign: nm[0], signBg: nm[1], awning: nm[1], floors: 2 }, o || {}));
  };
})(typeof window !== 'undefined' ? window : globalThis);
