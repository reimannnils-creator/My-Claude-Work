/* lib/shot.js — bootstrap shared by all 100 shots.
 *
 *   Shot.init({ id: 33 })
 *     - looks the shot up in TIMELINE (frames, start frame, title)
 *     - scales the 1920×1080 stage to the window
 *     - fills every .blink with its parts, mounts the subtitles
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
  const MS = 1000 / 30;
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
      if (window.Blink) Blink.hydrate(Shot.stage);
      if (o.subs !== false && window.Subs) Subs.mount(Shot.stage);
      const go = () => document.fonts.ready.then(() => requestIdle(() => Clock.go()));
      if (document.readyState === 'complete') go();
      else window.addEventListener('load', go);
      return info;
    },
    F(f) { return Clock.start + f; },
    f(F) { return F - Clock.start; },
    kf(el, prop, keys, opt = {}) {
      if (typeof el === 'string') el = document.querySelector(el);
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

  // helper: run after layout has settled
  function requestIdle(cb) { setTimeout(cb, 0); }

  window.Shot = Shot;
})();
