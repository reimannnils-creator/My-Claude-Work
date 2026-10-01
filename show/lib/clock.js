/* lib/clock.js — one controlled clock for every shot.
 *
 * A shot never reads the wall clock. Time comes from here, in three modes:
 *
 *   play   shots/033.html          plays in real time and loops
 *   still  shots/033.html?f=120    renders exactly local frame 120, then stops
 *   rec    shots/033.html?rec      waits for record.js to call __setFrame(f)
 *
 * On every frame the clock
 *   1. pauses every CSS animation / Web Animation and sets currentTime = t,
 *   2. calls the shot's own frame callbacks (Clock.on) with (f, t),
 *   3. flushes requestAnimationFrame callbacks with the controlled time,
 *   4. catches animations created in step 2/3 and sets their time as well.
 *
 * performance.now, Date.now and requestAnimationFrame are replaced so that
 * even plain JS animation code sees the controlled time. Math.random is
 * disabled: all randomness is seeded (lib/seeded.js).
 */
(function () {
  'use strict';
  // the frame rate comes from timeline.json (lib/timeline.js is loaded first)
  const FPS = (window.TIMELINE && window.TIMELINE.fps) || 40;
  const MS = 1000 / FPS;
  const params = new URLSearchParams(location.search);
  const mode = params.has('f') ? 'still' : params.has('rec') ? 'rec' : 'play';
  const realNow = performance.now.bind(performance);
  const realRAF = window.requestAnimationFrame.bind(window);
  const EPOCH = Date.UTC(2026, 0, 1);

  let t = 0;
  let rafQueue = [];
  let rafId = 0;
  const callbacks = [];

  performance.now = () => t;
  Date.now = () => EPOCH + t;
  window.requestAnimationFrame = (cb) => { rafQueue.push([++rafId, cb]); return rafId; };
  window.cancelAnimationFrame = (id) => { rafQueue = rafQueue.filter((e) => e[0] !== id); };
  Math.random = () => { throw new Error('Math.random is forbidden in this film. Use seeded(n).'); };

  // No animation may ever run on its own, not even for the first milliseconds
  // while the page (or its iframes) loads: CSS animations start paused, and every
  // Web Animation is paused the moment it is created. Only the clock moves them.
  // (Animations that had started on the compositor sometimes ignored later seeks
  // for a few frames: FIXES.md.)
  const hold = document.createElement('style');
  hold.textContent = '*, *::before, *::after { animation-play-state: paused !important; }';
  (document.head || document.documentElement).appendChild(hold);
  const animate = Element.prototype.animate;
  Element.prototype.animate = function () {
    const a = animate.apply(this, arguments);
    a.pause();
    a.currentTime = t;
    return a;
  };

  function syncAnimations() {
    for (const a of document.getAnimations()) {
      if (a.playState !== 'paused') a.pause();
      a.currentTime = t;
    }
  }

  const Clock = {
    FPS,
    MS,
    mode,
    frames: 0,        // length of this shot in frames
    start: 1,         // film frame (1-based) shown at local frame 0
    get t() { return t; },
    get f() { return t / MS; },
    /* film frame (1-based) for a local frame */
    F(f) { return Clock.start + f; },
    on(fn) { callbacks.push(fn); return fn; },
    render(ms) {
      t = ms;
      window.__t = t;
      const f = t / MS;
      syncAnimations();
      for (const fn of callbacks) fn(f, t);
      const q = rafQueue; rafQueue = [];
      for (const [, cb] of q) cb(t);
      // new elements may have started CSS animations: give them the same time
      document.documentElement.getBoundingClientRect();
      syncAnimations();
    },
    go() {
      const total = Math.max(1, Clock.frames) * MS;
      if (mode === 'still') {
        const f = Math.max(0, Math.min(Clock.frames - 1, parseFloat(params.get('f')) || 0));
        // Same path as recording: first pause everything at 0, then seek to the
        // frame one real frame later (a seek in the same task as the pause can be
        // lost for animations already running on the compositor, e.g. while
        // iframes were loading). Report "ready" once the frame has been painted.
        Clock.render(0);
        // a still never changes again: give the page its real requestAnimationFrame
        // back (tools like Playwright's waitForFunction poll with it)
        window.requestAnimationFrame = realRAF;
        realRAF(() => {
          Clock.render(f * MS);
          realRAF(() => realRAF(() => {
            document.documentElement.dataset.ready = '1';
            // inside another shot (film strip, mosaic): tell the parent this still is drawn
            if (window.parent !== window) window.parent.postMessage({ shotReady: location.href }, '*');
          }));
        });
      } else if (mode === 'rec') {
        window.__setFrame = (f) => { Clock.render(f * MS); return f; };
        Clock.render(0);
        document.documentElement.dataset.ready = '1';
      } else {
        const t0 = realNow();
        const loop = () => {
          Clock.render((realNow() - t0) % total);
          realRAF(loop);
        };
        loop();
        document.documentElement.dataset.ready = '1';
      }
    },
  };

  window.Clock = Clock;
})();
