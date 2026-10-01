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
    host.appendChild(fr);
    return fr;
  };

  // helper: run after layout has settled
  function requestIdle(cb) { setTimeout(cb, 0); }

  window.Shot = Shot;
})();
