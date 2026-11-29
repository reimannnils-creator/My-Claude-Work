/*
 * ThisTown engine - world: lighting presets (time of day, weather), ground zones, anchors and locations.
 * TT.Locations[name](world, opts) builds a location. Add new locations by assigning to TT.Locations.
 *
 * Anchors are named stand points the story can refer to: "anchor:pizza_door", "anchor:bench1", ...
 * An anchor is {x, z, yaw, y?, seat?}.
 */
(function (global) {
  'use strict';
  const TT = global.TT;
  const { B, CY } = TT.P;
  const PI = Math.PI;

  // ---------------------------------------------------------------- lighting presets
  TT.TIMES = {
    day: { sunDir: [-0.5, 0.78, 0.38], sunColor: '#fff1d6', sunIntensity: 2.5, skyTop: '#3f86d9', skyHorizon: '#cfe5ff', skyAmb: '#a9c8ff', groundAmb: '#85755a', ambIntensity: 0.75, fogDen: 0.0042, exposure: 1.0, cloud: 0.7, stars: 0 },
    noon: { sunDir: [-0.15, 0.97, 0.2], sunColor: '#fffaf0', sunIntensity: 2.7, skyTop: '#2f78d0', skyHorizon: '#c4e0ff', skyAmb: '#a9c8ff', groundAmb: '#8a7a60', ambIntensity: 0.75, fogDen: 0.004, exposure: 1.0, cloud: 0.6, stars: 0 },
    sunset: { sunDir: [-0.85, 0.2, 0.4], sunColor: '#ff9a4d', sunIntensity: 2.3, skyTop: '#2f3f8a', skyHorizon: '#ff9b6a', skyAmb: '#b48fd0', groundAmb: '#6a4a4a', ambIntensity: 0.65, fogColor: '#ffb08a', fogDen: 0.006, exposure: 1.05, cloud: 0.8, sunGlow: 1.8, stars: 0 },
    dawn: { sunDir: [0.85, 0.2, 0.3], sunColor: '#ffc7a1', sunIntensity: 2.0, skyTop: '#4a6fb0', skyHorizon: '#ffcfb5', skyAmb: '#a8b8e0', groundAmb: '#7a6a6a', ambIntensity: 0.65, fogColor: '#ffd8c4', fogDen: 0.006, exposure: 1.0, cloud: 0.6, sunGlow: 1.5, stars: 0.15 },
    night: { sunDir: [0.3, 0.6, 0.55], sunColor: '#8fa8ff', sunIntensity: 0.7, skyTop: '#050a22', skyHorizon: '#1a2b55', skyAmb: '#5a70b8', groundAmb: '#26324a', ambIntensity: 0.75, fogColor: '#101a3a', fogDen: 0.007, exposure: 1.3, cloud: 0.25, stars: 1, sunGlow: 0.2 },
  };

  TT.makeEnv = function (time, weather, indoor, nightLights) {
    const base = Object.assign({}, TT.TIMES[time] || TT.TIMES.day);
    if (weather === 'cloudy' || weather === 'rain' || weather === 'snow') {
      base.sunIntensity *= 0.4; base.cloud = 1; base.skyTop = time === 'night' ? '#0a1020' : '#7b8794'; base.skyHorizon = time === 'night' ? '#161f33' : '#b8c2cc';
      base.skyAmb = time === 'night' ? '#46567a' : '#b8c2cc'; base.fogColor = base.skyHorizon; base.fogDen = (base.fogDen || 0.004) * 1.8; base.stars = 0; base.sunGlow = 0.1;
      if (weather === 'rain') { base.sunIntensity *= 0.6; base.ambIntensity *= 0.85; }
    }
    if (weather === 'fog') { base.fogDen = 0.03; base.fogColor = time === 'night' ? '#202a3a' : '#c9d2da'; base.skyHorizon = base.fogColor; base.sunIntensity *= 0.5; base.stars = 0; }
    if (indoor) {
      const nite = time === 'night';
      Object.assign(base, { sunDir: [-0.35, 0.9, 0.45], sunColor: nite ? '#ffd9a0' : '#fff0d6', sunIntensity: nite ? 0.5 : 1.3, skyAmb: '#fff0dc', groundAmb: '#b09a80', ambIntensity: nite ? 0.55 : 0.9, fogDen: 0.0015, exposure: 1.05, shadowExtent: 18, skyTop: '#000', skyHorizon: '#000' });
    }
    base.shadows = true;
    return base;
  };

  // ---------------------------------------------------------------- world
  class World {
    constructor(R, o) {
      o = o || {};
      this.R = R; this.o = o;
      this.time = o.time || 'day'; this.weather = o.weather || 'clear';
      this.night = this.time === 'night';
      this.rnd = TT.rng(o.seed || 7);
      this.root = new TT.Node('world');
      this.props = {}; this.anchors = {}; this.zones = []; this.lights = []; this.placed = []; this.solids = []; this.camBounds = null;
      this.indoor = false; this.bounds = [-60, 60, -40, 40];
      this.ctx = { R, W: this, rnd: this.rnd };
      const loc = TT.Locations[o.location || 'street'];
      if (!loc) throw new Error('unknown location ' + o.location + ' (have: ' + Object.keys(TT.Locations).join(', ') + ')');
      loc(this, o);
      this.env = TT.makeEnv(this.time, this.weather, this.indoor);
      if (o.env) Object.assign(this.env, o.env);
    }
    place(type, id, pos, yaw, opts) {
      const f = TT.Props[type];
      if (!f) throw new Error('unknown prop ' + type);
      const node = f(this.ctx, opts || {});
      const p = pos.length === 2 ? [pos[0], 0, pos[1]] : pos;
      node.pos = [p[0], p[1], p[2]]; node.rot = [yaw || 0, 0, 0];
      node.propType = type; node.id = id || null;
      if (opts && opts.scale) node.scale = opts.scale;
      if (node.size && ['building', 'house', 'shop', 'school', 'skyscraper'].includes(type)) { // camera collision volume
        const w = node.size[0], h = node.size[1], d = node.size[2], front = Math.cos(yaw || 0) > 0 ? 1 : -1, fm = type === 'house' ? 3.4 : 1.6;
        this.solids.push({ x0: p[0] - w / 2 - 0.6, x1: p[0] + w / 2 + 0.6, z0: front > 0 ? p[2] - d / 2 - 0.6 : p[2] - d / 2 - fm, z1: front > 0 ? p[2] + d / 2 + fm : p[2] + d / 2 + 0.6, h: h + 3 });
      }
      const occR = TT.OCCLUDE_R[type];
      if (occR && !(opts && opts.occlude === false)) { node.occR = occR; this.placed.push(node); }
      this.root.add(node);
      if (id) this.props[id] = node;
      if (node.lightPos && node.isLamp && (opts ? opts.light !== false : true)) {
        const c = Math.cos(yaw || 0), s = Math.sin(yaw || 0), l = node.lightPos;
        this.lights.push({ pos: [p[0] + l[0] * c + l[2] * s, p[1] + l[1], p[2] - l[0] * s + l[2] * c], color: opts && opts.lightColor || '#ffd9a0', range: opts && opts.lightRange || (this.indoor ? 20 : 17), intensity: opts && opts.lightIntensity || (this.indoor ? 1.6 : 2.2) });
      }
      return node;
    }
    anchor(name, x, z, yaw, extra) { this.anchors[name] = Object.assign({ x, z, yaw: yaw || 0, y: 0 }, extra || {}); }
    zone(x0, x1, z0, z1, y) { this.zones.push([x0, x1, z0, z1, y]); }
    groundY(x, z) {
      let y = 0;
      for (const zn of this.zones) if (x >= zn[0] && x <= zn[1] && z >= zn[2] && z <= zn[3]) y = zn[4];
      return y;
    }
    slab(size, pos, color, tex, tile, o) {
      return B(this.ctx, this.root, size, pos, '#ffffff', Object.assign({ tex: tex ? TT.getTex(this.R, tex) : null, tile }, o || {}));
    }
    tinted(size, pos, color, tex, tile, o) {
      const n = this.slab(size, pos, color, tex, tile, o); n.mat.color = TT.hex(color); return n;
    }
  }
  // radius (studs) within which a prop is hidden when it blocks the line from camera to subject
  TT.OCCLUDE_R = { tree: 3.4, pine: 2.6, bush: 1.6, lamp: 1.3, bench: 2.6, mailbox: 1.1, hydrant: 1.1, trash: 1.1, car: 4.6, bus: 8, bus_stop: 3.6, signpost: 1.4, traffic_light: 1.2, billboard: 8, hoop: 3, fountain: 4.8, swing: 5, slide: 4, flag: 1.2, rock: 1.6, fence: 3, flowerbed: 2.6, crate: 1.6, cone: 0.9,
    sofa: 4.6, chair: 1.4, table: 3.6, coffee_table: 2.4, tv: 3, bed: 4.2, desk: 3.2, bookshelf: 2.8, fridge: 2, counter: 5.5, shelf: 4.5, plant: 1.2, floor_lamp: 1, school_desk: 1.8, locker: 7, rug: 0 };
  TT.World = World;
  TT.Locations = {};
  const L = TT.Locations;

  // ---------------------------------------------------------------- outdoor helpers
  function groundBase(W, tex, color) {
    const snow = W.weather === 'snow';
    const n = W.tinted([700, 0.4, 700], [0, -0.22, 0], snow ? '#eef3fb' : (color || '#6fae4a'), snow ? null : (tex || 'grass'), [16, 16], { cast: false });
    n.mat.spec = 0.02; return n;
  }
  function backdrop(W, o) {
    o = o || {}; const r = W.rnd;
    const far = o.dist || 150;
    for (let i = 0; i < 16; i++) {
      const a = -PI + (i / 16) * 2 * PI, d = far + r() * 40, w = 30 + r() * 50, h = o.hills ? 6 + r() * 16 : 20 + r() * 60;
      const x = Math.sin(a) * d, z = -Math.cos(a) * d;
      const col = o.hills ? '#4f8a4a' : (r() > 0.5 ? '#8493a8' : '#9aa7b8');
      const n = B(W.ctx, W.root, [w, h, w * (0.6 + r() * 0.5)], [x, h / 2 - 0.5, z], col, { r: o.hills ? 6 : 0.5, cast: false });
      n.rot = [a, 0, 0];
    }
  }
  function carParked(W, id, x, z, yaw, color) { return W.place('car', id, [x, z], yaw, { color }); }
  const CAR_COLORS = ['#d62b2b', '#2f6fd1', '#f2b81c', '#2fa05a', '#e8e8e8', '#2a2a2e', '#ff7a1a', '#8e44ad'];

  // ---------------------------------------------------------------- street (downtown)
  L.street = (W, o) => {
    groundBase(W);
    const r = W.rnd;
    W.tinted([300, 0.1, 10], [0, 0, 0], '#ffffff', 'asphalt', [10, 10], { cast: false }).mat.color = [1, 1, 1];
    [-1, 1].forEach((s) => {
      W.slab([300, 0.5, 5], [0, 0.0, s * 7.5], '#fff', 'concrete', [5, 5], { cast: false });
      B(W.ctx, W.root, [300, 0.45, 0.4], [0, 0.05, s * 5.1], '#b5b2aa', { cast: false });
    });
    W.zone(-200, 200, -10, -5, 0.2); W.zone(-200, 200, 5, 10, 0.2);
    // road markings
    for (let x = -120; x < 120; x += 8) B(W.ctx, W.root, [4, 0.03, 0.35], [x, 0.07, 0], '#e8c43a', { cast: false });
    [-4.4, 4.4].forEach((z) => B(W.ctx, W.root, [300, 0.03, 0.25], [0, 0.07, z], '#eeeeee', { cast: false }));
    W.slab([5, 0.04, 10], [14, 0.08, 0], '#fff', 'crosswalk', [5, 5], { cast: false });
    // buildings
    const north = [
      { x: -50, w: 20, floors: 3, kind: 'pizza', color: '#d9b48a' }, { x: -28, w: 18, floors: 2, kind: 'bakery', color: '#e8c9a0' },
      { x: -6, w: 22, floors: 4, kind: 'market', color: '#b9552f', style: 'brick' }, { x: 22, w: 20, floors: 3, kind: 'cafe', color: '#9ac0a8' },
      { x: 45, w: 20, floors: 2, kind: 'toys', color: '#c8a0d8' }, { x: 68, w: 20, floors: 3, kind: 'arcade', color: '#8fa3c8' },
    ];
    const south = [
      { x: -46, w: 20, floors: 3, kind: 'bank', color: '#c9c3b0' }, { x: -22, w: 20, floors: 2, kind: 'pharmacy', color: '#a8d0c8' },
      { x: 2, w: 22, floors: 3, kind: 'burger', color: '#d4604a', style: 'brick' }, { x: 28, w: 20, floors: 2, kind: 'ice', color: '#f0b8d0' },
      { x: 50, w: 22, floors: 3, kind: 'police', color: '#8fa0c8' },
    ];
    north.forEach((b, i) => { const d = 14; const n = W.place('shop', 'bn' + i, [b.x, -10 - d / 2], 0, Object.assign({ d }, b)); W.anchor(b.kind + '_door', b.x + (b.w / 2 - 3.5), -8.2, 0, { facing: 0 }); W.anchor(b.kind + '_front', b.x, -8, 0); });
    south.forEach((b, i) => { const d = 14; W.place('shop', 'bs' + i, [b.x, 10 + d / 2], PI, Object.assign({ d }, b)); W.anchor(b.kind + '_door', b.x - (b.w / 2 - 3.5), 8.2, PI); W.anchor(b.kind + '_front', b.x, 8, PI); });
    // lamps, trees, benches
    for (let x = -60; x <= 70; x += 18) {
      W.place('lamp', null, [x, -6.1], -PI / 2); W.place('lamp', null, [x + 9, 6.1], PI / 2);
      W.place('tree', null, [x + 9, -6.4], r() * 6, { size: 0.8 + r() * 0.3 }); W.place('tree', null, [x, 6.4], r() * 6, { size: 0.8 + r() * 0.3 });
    }
    W.place('bench', 'bench1', [-14, -8.6], 0); W.anchor('bench1', -14, -8.2, 0, { seat: 1.5, y: 0.2, sit: true });
    W.place('bench', 'bench2', [10, 8.6], PI); W.anchor('bench2', 10, 8.2, PI, { seat: 1.5, y: 0.2, sit: true });
    W.place('hydrant', null, [-20, -5.9], 0); W.place('trash', null, [-8.5, -5.9], 0); W.place('trash', null, [18, 5.9], 0);
    W.place('mailbox', 'mailbox1', [-2.5, 5.9], 0); W.anchor('mailbox1', -2.5, 7, PI);
    W.place('bus_stop', 'busstop', [-36, 6.8], PI); W.anchor('bus_stop', -36, 8.2, PI);
    W.place('traffic_light', null, [12, -5.4], 0); W.place('traffic_light', null, [16, 5.4], PI);
    W.place('signpost', null, [30, -5.6], 0, { text: 'STOP' });
    W.place('billboard', null, [90, -22], 0, { text: 'THIS TOWN' });
    // cars
    const cx = [-44, -30, -6, 6, 34, 56];
    if (!o.noCars) cx.forEach((x, i) => carParked(W, 'car' + i, x, i % 2 ? 2.9 : -2.9, i % 2 ? PI : 0, CAR_COLORS[(i * 3) % CAR_COLORS.length]));
    W.anchor('center', 0, 0, 0); W.anchor('road', 0, 0, 0); W.anchor('north_walk', 0, -7.6, 0); W.anchor('south_walk', 0, 7.6, PI); W.anchor('crosswalk', 14, 0, 0);
    W.anchor('curb_n', 0, -5.6, 0); W.anchor('curb_s', 0, 5.6, PI);
    W.bounds = [-60, 60, -9.5, 9.5]; W.camBounds = [-75, 75, -9.4, 9.4];
    backdrop(W);
  };

  // ---------------------------------------------------------------- suburb
  L.suburb = (W, o) => {
    groundBase(W);
    const r = W.rnd;
    W.tinted([300, 0.1, 8], [0, 0, 0], '#fff', 'asphalt', [8, 8], { cast: false }).mat.color = [1, 1, 1];
    for (let x = -120; x < 120; x += 8) B(W.ctx, W.root, [3.4, 0.03, 0.3], [x, 0.07, 0], '#e8c43a', { cast: false });
    [-1, 1].forEach((s) => { W.slab([300, 0.4, 3.2], [0, 0.0, s * 5.6], '#fff', 'concrete', [4, 4], { cast: false }); });
    W.zone(-200, 200, -7.2, -4, 0.2); W.zone(-200, 200, 4, 7.2, 0.2);
    const colors = ['#e8d7b0', '#c8dbe8', '#e8c8c8', '#d3e8c8', '#f2e2a0', '#d8c8e8'], roofs = ['#8c3b2a', '#3f4a5c', '#5a3a2a', '#2f5a3f'], doors = ['#3b5b9c', '#b03a3a', '#2f7a4a', '#8a5a2b'];
    for (let i = 0; i < 6; i++) {
      const x = -44 + i * 20;
      // north houses face +z
      W.place('house', 'hn' + i, [x, -17], 0, { color: colors[i % 6], roof: roofs[i % 4], door: doors[i % 4], w: 15 + (i % 2) * 2, d: 12, garage: i % 3 === 0 });
      W.anchor('house' + (i + 1) + '_door', x - (15 + (i % 2) * 2) * 0.22, -9.2, 0); W.zone(x - (15 + (i % 2) * 2) * 0.22 - 2.3, x - (15 + (i % 2) * 2) * 0.22 + 2.3, -11, -8.6, 0.5);
      W.tinted([5, 0.1, 9], [x + 11, 0.02, -11], '#b5b2aa', 'concrete', [4, 4], { cast: false });
      W.place('tree', null, [x + 12, -22], r() * 6, { size: 1.0 + r() * 0.3 }); W.place('bush', null, [x - 5, -9.8], 0, { size: 0.9 });
      W.place('fence', null, [x - 3, -7.7], 0, { n: 5 });
      W.place('mailbox', i === 1 ? 'mailbox1' : null, [x + 4, -6.6], 0, { color: ['#2c5fd1', '#d62b2b', '#2fa05a'][i % 3] });
      // south houses face -z
      W.place('house', 'hs' + i, [x + 8, 17], PI, { color: colors[(i + 3) % 6], roof: roofs[(i + 2) % 4], door: doors[(i + 1) % 4], w: 16, d: 12 });
      W.anchor('house' + (i + 7) + '_door', x + 8 + 16 * 0.22, 9.2, PI); W.zone(x + 8 + 16 * 0.22 - 2.3, x + 8 + 16 * 0.22 + 2.3, 8.6, 11, 0.5);
      W.place('tree', null, [x + 20, 21], r() * 6, { size: 1.0 + r() * 0.3 }); W.place('flowerbed', null, [x + 3, 9.6], PI, { w: 5 });
    }
    W.anchor('mailbox1', -35.2 + 5, -8, 0);
    for (let x = -50; x <= 60; x += 22) { W.place('lamp', null, [x, -4.2], -PI / 2); W.place('lamp', null, [x + 11, 4.2], PI / 2); }
    [[-30, 2.6, 0, 0], [-6, -2.6, PI, 1], [20, 2.6, 0, 2]].forEach(([x, z, y, i]) => carParked(W, 'car' + i, x, z, i % 2 ? 0 : PI, CAR_COLORS[(i * 2 + 1) % 8]));
    W.place('hoop', null, [-8, -12], 0); W.place('hydrant', null, [-18, -4.5], 0);
    W.anchor('center', 0, 0, 0); W.anchor('road', 0, 0, 0); W.anchor('north_walk', 0, -5.6, 0); W.anchor('south_walk', 0, 5.6, PI);
    W.bounds = [-55, 60, -8, 8]; W.camBounds = [-75, 75, -10.3, 10.3];
    backdrop(W, { hills: true });
  };

  // ---------------------------------------------------------------- park
  L.park = (W, o) => {
    groundBase(W);
    const r = W.rnd;
    // paths
    W.tinted([120, 0.1, 6], [0, 0.0, 0], '#cdbf9a', 'concrete', [5, 5], { cast: false });
    W.tinted([6, 0.1, 80], [-12, 0.0, 0], '#cdbf9a', 'concrete', [5, 5], { cast: false });
    W.tinted([6, 0.1, 80], [26, 0.0, 0], '#cdbf9a', 'concrete', [5, 5], { cast: false });
    W.zone(-60, 60, -3, 3, 0.05); W.zone(-15, -9, -40, 40, 0.05); W.zone(23, 29, -40, 40, 0.05);
    W.place('pond', 'pond', [-26, -18], 0, { w: 16, d: 11 }); W.anchor('pond_edge', -26, -10, 0);
    W.place('fountain', 'fountain', [6, -10], 0); W.anchor('fountain', 6, -4.5, 0);
    W.place('swing', 'swing', [38, -10], 0); W.anchor('swing', 38, -6, PI);
    W.place('slide', 'slide', [46, -14], PI / 2); W.anchor('slide', 40, -14, 0);
    for (let i = 0; i < 46; i++) {
      const x = -58 + r() * 116, z = -36 + r() * 72;
      if (Math.abs(z) < 5 || Math.abs(x + 12) < 5 || Math.abs(x - 26) < 5) continue;
      if (x > -36 && x < -14 && z > -25 && z < -10) continue;
      if (x > 30 && x < 52 && z > -22 && z < -4) continue;
      if (Math.abs(x - 6) < 8 && z > -18 && z < -3) continue;
      W.place(r() > 0.25 ? 'tree' : 'pine', null, [x, z], r() * 6, { size: 0.9 + r() * 0.6 });
    }
    [[-30, -3.8, 0], [-4, 3.8, PI], [14, -3.8, 0], [40, 3.8, PI]].forEach(([x, z, yaw], i) => { W.place('bench', 'bench' + (i + 1), [x, z], yaw); W.anchor('bench' + (i + 1), x, z + (yaw ? -0.4 : 0.4), yaw, { seat: 1.5, y: 0.05, sit: true }); });
    for (let x = -50; x <= 60; x += 18) W.place('lamp', null, [x, 3.6], PI / 2);
    W.place('flowerbed', null, [18, -6], 0, { w: 6 }); W.place('rock', null, [-40, 8], 1, { size: 1.4 }); W.place('trash', null, [-8, -3.6], 0);
    W.anchor('center', 0, 0, 0); W.anchor('path', 0, 0, 0); W.anchor('crossing', -12, 0, 0);
    W.bounds = [-55, 55, -34, 34];
    backdrop(W, { hills: true });
  };

  // ---------------------------------------------------------------- forest (spooky / night)
  L.forest = (W, o) => {
    groundBase(W, 'grass', '#4a7a3a');
    const r = W.rnd;
    W.tinted([8, 0.1, 140], [0, 0, 0], '#7a5d3a', 'dirt', [6, 6], { cast: false });
    W.zone(-4, 4, -70, 70, 0.05);
    for (let i = 0; i < 120; i++) {
      const x = -50 + r() * 100, z = -60 + r() * 120;
      if (Math.abs(x) < 5.5) continue;
      W.place(r() > 0.3 ? 'pine' : 'tree', null, [x, z], r() * 6, { size: 0.9 + r() * 0.7, snow: W.weather === 'snow' });
    }
    for (let i = 0; i < 14; i++) W.place('rock', null, [(r() - 0.5) * 70, (r() - 0.5) * 100], r() * 6, { size: 0.8 + r() });
    W.place('signpost', 'sign', [6, -6], 0.3, { text: 'KEEP OUT', bg: '#8a2a2a' });
    W.place('lamp', null, [-6.5, 4], -PI / 2); W.place('bench', 'bench1', [7, 12], -PI / 2); W.anchor('bench1', 6.2, 12, -PI / 2, { seat: 1.5, sit: true });
    W.anchor('center', 0, 0, 0); W.anchor('path', 0, 0, 0); W.anchor('deep', 0, -40, 0); W.anchor('edge', 0, 30, PI);
    W.bounds = [-6, 6, -55, 45];
    backdrop(W, { hills: true });
  };

  // ---------------------------------------------------------------- school (outside)
  L.school = (W, o) => {
    groundBase(W);
    const r = W.rnd;
    W.place('school', 'school', [0, -24], 0, {}); W.anchor('school_door', 0, -14.8, 0);
    W.tinted([60, 0.1, 16], [0, 0.0, -8], '#b5b2aa', 'concrete', [5, 5], { cast: false }); W.zone(-30, 30, -16, 0, 0.05);
    W.tinted([70, 0.1, 40], [0, 0.0, 28], '#4f9a3a', 'grass', [8, 8], { cast: false });
    W.place('soccer_goal', null, [-18, 40], PI, {}); W.place('soccer_goal', null, [18, 40], 0, {});
    W.place('bus', 'bus', [-40, 6], 0, {}); W.place('flag', null, [14, -12], 0, {});
    for (let i = 0; i < 8; i++) W.place('tree', null, [-44 + i * 12, -18 + (i % 2) * 40], r() * 6, { size: 1 + r() * 0.3 });
    W.place('bench', 'bench1', [-12, -4], 0); W.anchor('bench1', -12, -3.6, 0, { seat: 1.5, y: 0.05, sit: true });
    W.place('hoop', null, [30, 10], PI);
    W.anchor('center', 0, 0, 0); W.anchor('yard', 0, 10, 0); W.anchor('field', 0, 30, 0);
    W.bounds = [-40, 40, -14, 45];
    backdrop(W, { hills: true });
  };

  // ---------------------------------------------------------------- interiors
  function room(W, o) {
    W.indoor = true;
    const w = o.w, d = o.d, h = o.h || 10;
    const floor = W.tinted([w + 2, 0.6, d + 2], [0, -0.3, 0], o.floorColor || '#ffffff', o.floorTex || 'wood', o.floorTile || [6, 6], { cast: false });
    floor.mat.spec = 0.3;
    const wallTex = o.wallTex || 'plaster', wc = o.wall || '#e8dcc4';
    W.tinted([w + 1.2, h, 0.6], [0, h / 2, -d / 2 - 0.3], wc, wallTex, [6, 6], { cast: false });
    W.tinted([0.6, h, d], [-w / 2 - 0.3, h / 2, 0], wc, wallTex, [6, 6], { cast: false });
    W.tinted([0.6, h, d], [w / 2 + 0.3, h / 2, 0], wc, wallTex, [6, 6], { cast: false });
    W.tinted([w + 1.2, h, 0.6], [0, h / 2, d / 2 + 0.3], wc, wallTex, [6, 6], { cast: false });
    W.tinted([w + 2, 0.6, d + 2], [0, h + 0.3, 0], '#f4f1ea', 'plaster', [8, 8], { cast: false });
    B(W.ctx, W.root, [w, 0.7, 0.16], [0, 0.35, -d / 2 + 0.08], '#f4f1ea', { cast: false });
    B(W.ctx, W.root, [0.16, 0.7, d], [-w / 2 + 0.08, 0.35, 0], '#f4f1ea', { cast: false });
    B(W.ctx, W.root, [0.16, 0.7, d], [w / 2 - 0.08, 0.35, 0], '#f4f1ea', { cast: false });
    W.bounds = [-w / 2 + 1.2, w / 2 - 1.2, -d / 2 + 1.2, d / 2 - 1.2];
    W.anchor('center', 0, 0, 0);
    W.place('ceiling_lamp', null, [0, h, 0], 0, { lightIntensity: 1.7, lightRange: 26 });
    if (W.o.window !== false) {
      const wn = W.place('window', 'window', [w * 0.22, 3.2, -d / 2 + 0.05], 0, { w: 6, h: 5, night: W.night });
    }
  }

  L.living_room = (W, o) => {
    room(W, { w: 28, d: 20, wall: '#e6d3b8', floorTex: 'wood', floorColor: '#ffffff' });
    W.place('rug', null, [0, 2], 0, { w: 14, d: 9, color: '#b04a4a' });
    W.place('sofa', 'sofa', [0, 4.6], PI, { color: '#5b6fb5', w: 9 }); W.anchor('sofa', 0, 4.6, PI, { seat: 1.9, sit: true });
    W.place('coffee_table', 'table', [0, 0.6], 0, {}); W.place('tv', 'tv', [0, -8.2], 0, {}); W.anchor('tv_front', 0, -4, PI);
    W.place('bookshelf', 'bookshelf', [-10.5, -8.9], 0); W.place('plant', null, [11.5, -8.5], 0); W.place('plant', null, [-12.5, 8], 0);
    W.place('floor_lamp', null, [8.4, 6], 0, { lightColor: '#ffd9a0' });
    W.place('painting', null, [-5, 5.6, -9.7], 0, { color: '#5aa0d8' }); W.place('clock', null, [4.5, 7.2, -9.7], 0);
    W.place('chair', 'chair', [-8, 2.5], PI / 2, {}); W.anchor('chair', -8, 2.5, PI / 2, { seat: 1.9, sit: true });
    W.place('door', 'door', [-13.9, 0, 1], PI / 2, {}); W.anchor('door', -12.5, 1, PI / 2);
    W.place('cat', 'cat', [6.5, 2.2], 2.5, {});
    W.anchor('window', 6.1, -6.5, 0); W.anchor('couch_front', 0, 0.4, PI);
  };
  L.bedroom = (W, o) => {
    room(W, { w: 24, d: 18, wall: '#c9d8ec', floorTex: 'carpet', floorColor: '#8e7fb8', floorTile: [8, 8] });
    W.place('bed', 'bed', [-6.5, -4.6], 0, { color: '#6aa0d8' }); W.anchor('bed', -6.5, -0.2, PI, { seat: 2.7, sit: true }); W.anchor('bedside', -3.2, -1.0, PI / 2);
    W.place('desk', 'desk', [7, -7.1], 0, {}); W.place('chair', 'chair', [7, -4.6], PI, {}); W.anchor('desk', 7, -4.2, PI, { seat: 1.9, sit: true });
    W.place('bookshelf', null, [10.6, 3.4], -PI / 2); W.place('rug', null, [1, 3.5], 0, { w: 9, d: 6, color: '#d8a24a' }); W.place('plant', null, [-10.5, 6.5], 0);
    W.place('painting', null, [-9.5, 6, -8.8], 0, { color: '#d86a8a' }); W.place('floor_lamp', null, [-3.2, -8], 0);
    W.place('door', 'door', [-11.9, 0, 5], PI / 2, {}); W.anchor('door', -10.5, 5, PI / 2); W.anchor('window', 5.3, -6.5, 0);
    W.place('mystery_box', 'box', [1, 4], 0.4, {});
  };
  L.kitchen = (W, o) => {
    room(W, { w: 26, d: 18, wall: '#f1e7c9', floorTex: 'tiles', floorTile: [6, 6] });
    W.place('counter', 'counter', [-6, -7.6], 0, { w: 14, color: '#f2f2f2' }); W.place('fridge', 'fridge', [5, -7.7], 0);
    W.place('table', 'table', [2, 2.6], 0, { w: 8, d: 5 }); [[-2, 4.5, PI], [1, 4.8, PI], [4, 4.5, PI], [-0.5, -0.4, 0], [3, -0.4, 0]].forEach(([x, z, y], i) => { W.place('chair', 'chair' + i, [x, z], y, {}); W.anchor('chair' + i, x, z, y, { seat: 1.9, sit: true }); });
    W.place('pizza', 'pizza', [2, 3.0, 2.6], 0, {});
    W.place('plant', null, [11.5, 7], 0); W.place('door', 'door', [-12.9, 0, 4], PI / 2, {}); W.anchor('door', -11.5, 4, PI / 2); W.anchor('fridge_front', 5, -4.5, PI); W.anchor('window', 5.7, -6.5, 0);
  };
  L.classroom = (W, o) => {
    room(W, { w: 32, d: 22, wall: '#e8e2cc', floorTex: 'tiles', floorTile: [6, 6], window: false, h: 10 });
    W.place('whiteboard', 'board', [0, 5.6, -10.7], 0, { text: o.boardText || 'WELCOME' });
    W.place('desk', 'teacher', [-8, -8], 0, { computer: false });
    for (let r = (o.frontClear ? 1 : 0); r < 3; r++) for (let c = 0; c < 4; c++) { const x = -9 + c * 6, z = -2 + r * 5; W.place('school_desk', 'sd' + r + c, [x, z], 0, {}); W.place('chair', 'sc' + r + c, [x, z + 1.8], PI, { color: '#3a74c8' }); W.anchor('seat' + r + c, x, z + 1.8, PI, { seat: 1.9, sit: true }); }
    W.place('locker', null, [12, 0, 10.2], PI, { n: 7 }); W.place('clock', null, [8, 7.5, -10.7], 0); W.place('door', 'door', [-15.9, 0, 6], PI / 2, {}); W.anchor('door', -14.5, 6, PI / 2); W.anchor('board_front', 0, -7, 0);
    [-10, 10].forEach((x) => W.place('window', null, [x, 3.2, -10.7], 0, { w: 6, h: 5, night: W.night }));
  };
  L.shop_inside = (W, o) => {
    room(W, { w: 30, d: 20, wall: '#d6e4f0', floorTex: 'tiles', floorTile: [6, 6] });
    W.place('counter', 'counter', [0, -4], 0, { w: 14 }); W.anchor('counter_front', 0, -1.4, PI); W.anchor('behind_counter', 0, -6.4, 0);
    W.place('shelf', null, [-11, -9.1], 0, { w: 8 }); W.place('shelf', null, [11, -9.1], 0, { w: 8 }); W.place('shelf', null, [-14.1, 0], PI / 2, { w: 8 }); W.place('shelf', null, [14.1, 0], -PI / 2, { w: 8 });
    W.place('door', 'door', [0, 0, 9.9], PI, {}); W.anchor('door', 0, 8, PI);
    W.place('plant', null, [-12, 8], 0); W.place('plant', null, [12, 8], 0);
  };
})(typeof window !== 'undefined' ? window : globalThis);
