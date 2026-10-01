/* lib/subs.js — subtitles.
 * Every narration line in timeline.json has a fixed start frame (film frame,
 * 1-based) and, once the voice has been synthesised, a length in frames.
 * The subtitle snaps in on exactly that start frame and snaps out a few
 * frames after the voice ends. The robot's own lines are shown in orange.
 */
(function () {
  'use strict';
  const HOLD = 14; // frames the text stays after the voice has stopped

  function windows() {
    const lines = (window.TIMELINE.narration || []).slice().sort((a, b) => a.start - b.start);
    return lines.map((l, i) => {
      const dur = l.dur || Math.ceil(l.text.split(/\s+/).length * 0.42 * (window.TIMELINE.fps || 40));
      let end = l.start + dur + HOLD;
      const next = lines[i + 1];
      if (next && end > next.start) end = next.start;
      return { from: l.start, to: end, text: l.text, who: l.who };
    });
  }

  const Subs = {
    windows,
    at(F) {
      return windows().find((w) => F >= w.from && F < w.to) || null;
    },
    mount(stage) {
      const el = document.createElement('div');
      el.className = 'subs';
      const span = document.createElement('span');
      stage.appendChild(el);
      const list = windows();
      let current = null;
      Clock.on((f) => {
        const F = Clock.F(Math.floor(f + 1e-6));
        const w = list.find((x) => F >= x.from && F < x.to) || null;
        if (w === current) return;
        current = w;
        if (!w) { el.textContent = ''; return; }
        span.textContent = w.text;
        el.classList.toggle('robot-line', w.who === 'robot');
        el.textContent = '';
        el.appendChild(span);
      });
      return el;
    },
  };
  window.Subs = Subs;
})();
