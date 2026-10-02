/* lib/shot.js — bootstrap shared by all 100 shots.
 *
 *   Shot.init({ id: 33 })
 *     - looks the shot up in TIMELINE (frames, start frame, title)
 *     - scales the 1920×1080 stage to the window
 *     - fills every .robot with its parts, mounts the subtitles
 *     - starts the clock once fonts and layout are ready
 *
 *   Shot.kf(el, '--x', [[0, 0], [60, 240, 'inOutCubic'], ...])
 *     one Web Animation per property, keyframes given in LOCAL frames,
 *     easing names from lib/ease.js (converted to CSS linear() so CSS and
 *     JS use exactly the same curve). Ease belongs to the segment that ENDS
 *     at that key.
 *
 *   Shot.F(f) / Shot.f(F)  local frame <-> film frame (1-based)
 */
(function () {
  'use strict';
  const MS = 1000 / ((window.TIMELINE && window.TIMELINE.fps) || 40);
  const cache = {};

  function cssEase(name) {
    if (!name || name === 'linear') return 'linear';
    if (name === 'step') return 'step-end';
    if (cache[name]) return cache[name];
    const fn = typeof name === 'function' ? name : Ease.E[name];
    if (!fn) throw new Error('unknown ease ' + name);
    const pts = [];
    const N = 48;
    for (let i = 0; i <= N; i++) pts.push(+fn(i / N).toFixed(5));
    return (cache[name] = 'linear(' + pts.join(', ') + ')');
  }

  function fit() {
    const stage = document.querySelector('.stage');
    if (!stage) return;
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.setProperty('--fit', s);
    stage.style.setProperty('--fit-x', (innerWidth - 1920 * s) / 2 + 'px');
    stage.style.setProperty('--fit-y', (innerHeight - 1080 * s) / 2 + 'px');
  }


  const Shot = {
    info: null,
    sfx: [],
    stage: null,
    MS,
    cssEase,
    init(o) {
      const info = window.TIMELINE.shots.find((s) => s.id === o.id);
      if (!info) throw new Error('shot not in timeline: ' + o.id);
      Shot.info = info;
      // sound cues of this shot: [[localFrame, 'type', {gain, pitch}]] — collected
      // into timeline.json "sfx" by tools/collect.js, played by audio/sfx.js
      Shot.sfx = (o.sfx || []).map(([f, type, opt]) => Object.assign({ F: info.start + f, type, shot: o.id }, opt || {}));
      Clock.frames = info.frames;
      Clock.start = info.start;
      Shot.stage = document.querySelector('.stage');
      document.title = String(o.id).padStart(3, '0') + ' · ' + info.title;
      fit();
      window.addEventListener('resize', fit);
      Shot.applyTheme(info, o);
      if (window.Robot) Robot.hydrate(Shot.stage);
      if (o.subs !== false && !new URLSearchParams(location.search).has('nosubs') && window.Subs) Subs.mount(Shot.stage);
      const go = () => document.fonts.ready.then(() => framesReady()).then(() => requestIdle(() => Clock.go()));
      if (document.readyState === 'complete') go();
      else window.addEventListener('load', go);
      return info;
    },
    F(f) { return Clock.start + f; },
    f(F) { return F - Clock.start; },
    kf(el, prop, keys, opt = {}) {
      if (typeof el === 'string') el = document.querySelector(el);
      if (!el) throw new Error('Shot.kf: no element for ' + prop);
      // Web Animations want camelCase names ('borderColor'); a hyphenated name
      // like 'border-color' would be ignored silently (FIXES.md). Custom
      // properties (--x) stay as they are.
      if (!prop.startsWith('--')) prop = prop.replace(/-([a-z])/g, (m, c) => c.toUpperCase());
      const total = Clock.frames;
      const frames = keys.map((k, i) => {
        const o = { offset: Math.max(0, Math.min(1, k[0] / total)) };
        o[prop] = k[1];
        const next = keys[i + 1];
        if (next) o.easing = cssEase(next[2] || 'inOutCubic');
        return o;
      });
      if (frames[0].offset > 0) frames.unshift(Object.assign({}, frames[0], { offset: 0, easing: 'linear' }));
      const lastK = frames[frames.length - 1];
      if (lastK.offset < 1) frames.push(Object.assign({}, lastK, { offset: 1, easing: undefined }));
      frames.forEach((fr) => { if (fr.easing === undefined) delete fr.easing; });
      // guard against equal offsets (Web Animations requires ascending order)
      return el.animate(frames, { duration: total * MS, fill: 'both', composite: opt.composite || 'replace' });
    },
    /* several properties at once: Shot.kfs(el, { '--x': [...], opacity: [...] }) */
    kfs(el, map) {
      return Object.entries(map).map(([p, k]) => Shot.kf(el, p, k));
    },
  };

  // ------------------------------------------------------------------ colour system (v2)
  // Every scene has a theme (timeline.json "theme", shots may override it): its accent (--acc, --acc2) and the two
  // background glow colours (--bg-a, --bg-b) are written on the stage. The robot (--bot) and the live numbers (--num)
  // stay orange. When a shot of the same scene has a different theme than the shot before it (scene 5: one theme per
  // model), the colours cross-fade during the first frames, so the cut stays continuous.
  const THEMES = {
    orange: { acc: '#ff7a1a', acc2: '#ffb347', a: '#ff7a1a', b: '#ff3d7f' },
    map:    { acc: '#35d4e6', acc2: '#5a9bff', a: '#35d4e6', b: '#7c8cff' },
    chat:   { acc: '#5a9bff', acc2: '#35d4e6', a: '#5a9bff', b: '#a58bff' },
    menu:   { acc: '#7c8cff', acc2: '#a58bff', a: '#7c8cff', b: '#35d4e6' },
    haiku:  { acc: '#4be0a0', acc2: '#b8e65a', a: '#4be0a0', b: '#35d4e6' },
    sonnet: { acc: '#5a9bff', acc2: '#35d4e6', a: '#5a9bff', b: '#4be0a0' },
    opus:   { acc: '#a58bff', acc2: '#ff5ca8', a: '#7c5cff', b: '#ff5ca8' },
    fable:  { acc: '#ffc542', acc2: '#ff8a3d', a: '#ffc542', b: '#ff5ca8' },
    mythos: { acc: '#ff5b6e', acc2: '#a58bff', a: '#ff5b6e', b: '#7c5cff' },
    models: { acc: '#a58bff', acc2: '#4be0a0', a: '#5a9bff', b: '#ffc542' },
    effort: { acc: '#ffc542', acc2: '#ff5ca8', a: '#35d4e6', b: '#ff5ca8' },
    think:  { acc: '#b79cff', acc2: '#5a9bff', a: '#b79cff', b: '#35d4e6' },
    code:   { acc: '#46e08a', acc2: '#35d4e6', a: '#46e08a', b: '#35d4e6' },
    design: { acc: '#ff5ca8', acc2: '#ffc542', a: '#ff5ca8', b: '#a58bff' },
    cowork: { acc: '#2dd4bf', acc2: '#5a9bff', a: '#2dd4bf', b: '#5a9bff' },
    quiz:   { acc: '#ffd23f', acc2: '#ff5ca8', a: '#ffd23f', b: '#ff5ca8' },
    making: { acc: '#35d4e6', acc2: '#a58bff', a: '#35d4e6', b: '#a58bff' },
    prompt: { acc: '#ff7a1a', acc2: '#ffb347', a: '#ff7a1a', b: '#ff3d7f' },
    bug:    { acc: '#ff5b6e', acc2: '#ff8a3d', a: '#ff5b6e', b: '#7c5cff' },
    ok:     { acc: '#3fb950', acc2: '#35d4e6', a: '#3fb950', b: '#35d4e6' },
  };
  Shot.THEMES = THEMES;
  function setThemeVars(el, t) {
    el.style.setProperty('--acc', t.acc); el.style.setProperty('--acc2', t.acc2);
    el.style.setProperty('--bg-a', t.a); el.style.setProperty('--bg-b', t.b);
  }
  Shot.applyTheme = function (info, o) {
    const stage = Shot.stage;
    const T = window.TIMELINE;
    const name = o.theme || info.theme || 'orange';
    const t = THEMES[name] || THEMES.orange;
    setThemeVars(stage, t);
    Shot.themeName = name;
    // cross-fade from the previous shot's theme when it differs (same scene)
    const prev = T.shots.find((s) => s.id === info.id - 1);
    const prevName = o.themeFrom || (prev && prev.scene === info.scene ? (prev.theme || (T.scenes.find((s) => s.id === prev.scene) || {}).theme) : null);
    if (prevName && prevName !== name && THEMES[prevName]) {
      const p = THEMES[prevName], n = o.themeFade || 30;
      Shot.kf(stage, '--acc', [[0, p.acc], [n, t.acc, 'inOutCubic']]);
      Shot.kf(stage, '--acc2', [[0, p.acc2], [n, t.acc2, 'inOutCubic']]);
      Shot.kf(stage, '--bg-a', [[0, p.a], [n, t.a, 'inOutCubic']]);
      Shot.kf(stage, '--bg-b', [[0, p.b], [n, t.b, 'inOutCubic']]);
    }
    if (o.bg === false) return;
    // the background glows: fade in over the first 36 frames of a scene, out over the last 36
    const bg = document.createElement('div');
    bg.className = 'bgfx';
    stage.insertBefore(bg, stage.firstChild);
    const sc = T.scenes.find((s) => s.id === info.scene);
    const N = info.frames, first = sc && sc.shots[0] === info.id, last = sc && sc.shots[1] === info.id;
    const keys = [[0, first || o.bgIn ? 0 : 1]];
    if (o.bgIn) keys.push([o.bgIn[0], 0], [o.bgIn[1], 1, 'inOutSine']);   // bgIn: [from, to] local frames of a slow fade-in inside this shot
    else if (first) keys.push([Math.min(36, N - 1), 1, 'inOutSine']);
    if (last) { keys.push([Math.max(N - 37, keys[keys.length - 1][0]), 1]); keys.push([N - 1, 0, 'inOutSine']); }
    if (keys.length > 1) Shot.kf(bg, 'opacity', keys);
    // slow drift, driven by the GLOBAL film frame so it continues across shots
    Clock.on((f) => {
      const F = Clock.F(f);
      bg.style.setProperty('--gx1', (16 + 9 * Math.sin(F / 410)).toFixed(2) + '%');
      bg.style.setProperty('--gy1', (20 + 8 * Math.cos(F / 530)).toFixed(2) + '%');
      bg.style.setProperty('--gx2', (86 + 8 * Math.cos(F / 470)).toFixed(2) + '%');
      bg.style.setProperty('--gy2', (88 + 7 * Math.sin(F / 590)).toFixed(2) + '%');
    });
  };


  /* Shot.hops(el, start, hops) — a choreography of hops as ONE set of animations on the robot's
   * --x --y --sx --sy (do not animate those four again on the same element).
   *   start: { x, y }                 values of --x/--y before the first hop
   *   hops:  [{ f, x, y, dur, h, sq }] take off at local frame f, land at --x = x, --y = y after
   *          dur frames (default 18), arc height h px above the higher end (default 50),
   *          sq = squash amount (default .18). x / y may be omitted to keep the previous value.
   * Every hop: anticipation squash (6 frames before f), stretch in the air, landing squash, settle.
   * Adds 'jump' and 'land' sound cues. Returns the final {x, y}.  */
  Shot.hops = function (el, start, hops, opt = {}) {
    const info = Shot.info;
    let x = start.x || 0, y = start.y || 0;
    const kx = [[0, x]], ky = [[0, y]], ksx = [[0, 1]], ksy = [[0, 1]];
    let last = 0;
    for (const hp of hops) {
      const dur = hp.dur || 18, h = hp.h === undefined ? 50 : hp.h, sq = hp.sq === undefined ? 0.18 : hp.sq;
      const nx = hp.x === undefined ? x : hp.x, ny = hp.y === undefined ? y : hp.y;
      const f = hp.f, apex = Math.round(dur * 0.45), top = Math.min(y, ny) - h;
      if (f <= last) throw new Error('Shot.hops: hop at ' + f + ' starts before the previous one has settled (' + last + ')');
      const ant = Math.min(6, f - last);                 // anticipation shrinks when hops follow each other closely
      kx.push([f, x], [f + dur, nx, 'inOutSine']);
      ky.push([f, y], [f + apex, top, 'outCubic'], [f + dur, ny, 'inQuad']);
      ksy.push([f - ant, 1], [f, 1 - sq, 'inOutSine'], [f + 3, 1 + sq * 0.8, 'outCubic'], [f + dur - 3, 1 + sq * 0.25, 'inOutSine'], [f + dur, 1 - sq * 1.1, 'outCubic'], [f + dur + 5, 1, 'outBack']);
      ksx.push([f - ant, 1], [f, 1 + sq * 0.5, 'inOutSine'], [f + 3, 1 - sq * 0.4, 'outCubic'], [f + dur - 3, 1 - sq * 0.12, 'inOutSine'], [f + dur, 1 + sq * 0.65, 'outCubic'], [f + dur + 5, 1, 'outBack']);
      last = f + dur + 5;
      x = nx; y = ny;
      if (info) {
        Shot.sfx.push({ F: info.start + f, type: 'jump', shot: info.id, gain: hp.gain || 0.8, pitch: hp.pitch || 1 });
        Shot.sfx.push({ F: info.start + f + dur, type: 'land', shot: info.id, gain: hp.gain || 0.9 });
      }
    }
    // keys of one property must not move backwards in time: drop anything that would
    const clean = (k) => { const out = []; for (const e of k) { if (!out.length || e[0] >= out[out.length - 1][0]) out.push(e); } return out; };
    Shot.kf(el, '--x', clean(kx)); Shot.kf(el, '--y', clean(ky)); Shot.kf(el, '--sx', clean(ksx)); Shot.kf(el, '--sy', clean(ksy));
    return { x, y };
  };

  // Real miniature shots inside a shot (film strip, mosaic): Shot.iframe()
  // creates an <iframe> of another shot as a still (?f=N&nosubs). The clock only
  // starts when every such frame has reported that its still is drawn.
  const pending = new Set();
  let resolveFrames = null;
  window.addEventListener('message', (e) => {
    if (!e.data || !e.data.shotReady) return;
    for (const fr of pending) if (fr.contentWindow === e.source) pending.delete(fr);
    if (!pending.size && resolveFrames) resolveFrames();
  });
  function framesReady() {
    if (!pending.size) return Promise.resolve();
    return new Promise((res) => { resolveFrames = res; });
  }
  Shot.iframe = function (parent, id, f, css) {
    const host = typeof parent === 'string' ? document.querySelector(parent) : parent;
    if (window.parent !== window) {
      // This shot is itself a miniature inside another shot (film strip, mosaic).
      // Do not nest further: every level would load whole chains of shots
      // (FIXES.md). At that size an empty tile reads the same.
      const d = document.createElement('div');
      d.className = 'mini-placeholder';
      d.style.cssText = 'position:absolute;background:#141413;' + (css || '');
      host.appendChild(d);
      return d;
    }
    const fr = document.createElement('iframe');
    // id: a shot number, or a path relative to the film folder (e.g. 'fixes/01-039-before.html')
    fr.src = (typeof id === 'string' ? '../' + id : `../shots/${String(id).padStart(3, '0')}.html`) + `?f=${f}&nosubs`;
    fr.setAttribute('scrolling', 'no');
    fr.style.cssText = 'position:absolute;border:0;background:#0d0d0d;' + (css || '');
    pending.add(fr);
    // a page that does not exist (yet) or fails never reports ready: release it a few seconds after it loaded
    fr.addEventListener('load', () => setTimeout(() => { if (pending.delete(fr) && !pending.size && resolveFrames) resolveFrames(); }, 4000));
    host.appendChild(fr);
    return fr;
  };

  // helper: run after layout has settled
  function requestIdle(cb) { setTimeout(cb, 0); }

  window.Shot = Shot;
})();
