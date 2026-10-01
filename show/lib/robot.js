/* lib/robot.js — builds the robot's DOM (body, visor, eyes, antenna, feet)
 * and a few helpers. Markup in a shot is just:
 *   <div class="robot idle" id="b" style="--size:360; --bx:1380; --by:780"></div>
 * Robot.hydrate() fills every empty .robot with its parts.
 */
(function () {
  'use strict';
  function build(el) {
    if (el.querySelector('.bk-body')) return el;
    const mk = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
    el.appendChild(mk('bk-body'));
    el.appendChild(mk('bk-visor'));
    const eyes = mk('bk-eyes');
    eyes.appendChild(document.createElement('i'));
    eyes.appendChild(document.createElement('i'));
    el.appendChild(eyes);
    const ant = mk('bk-ant');
    ant.appendChild(mk('bk-tip'));
    el.appendChild(ant);
    el.appendChild(mk('bk-foot fl'));
    el.appendChild(mk('bk-foot fr'));
    return el;
  }

  const Robot = {
    build,
    hydrate(root = document) {
      root.querySelectorAll('.robot').forEach(build);
    },
    /* create a robot in code: Robot.make(parent, {size, bx, by, cls, id}) */
    make(parent, o = {}) {
      const el = document.createElement('div');
      el.className = 'robot ' + (o.cls || '');
      if (o.id) el.id = o.id;
      el.style.setProperty('--size', o.size || 360);
      el.style.setProperty('--bx', o.bx === undefined ? 960 : o.bx);
      el.style.setProperty('--by', o.by === undefined ? 720 : o.by);
      build(el);
      parent.appendChild(el);
      return el;
    },
    /* the characters the robot can fall apart into: a n x n grid of glyphs
       that together fill his body. Returns [{el, gx, gy, r, r2, r3}] */
    glyphs(parent, o = {}) {
      const n = o.n || 9;
      const size = o.size || 360;
      const cell = size / n;
      const chars = o.chars || '{}[]();:=+-*/<>#$%&@!?';
      const rnd = seeded(o.seed || 7);
      const list = [];
      for (let gy = 0; gy < n; gy++) {
        for (let gx = 0; gx < n; gx++) {
          const el = document.createElement('b');
          el.className = 'bk-glyph';
          el.textContent = chars[Math.floor(rnd() * chars.length)];
          el.style.cssText = `position:absolute;left:${gx * cell}px;top:${gy * cell}px;width:${cell}px;height:${cell}px;` +
            `font-size:${cell * 0.9}px;line-height:${cell}px;text-align:center;color:var(--acc);font-weight:bold;`;
          parent.appendChild(el);
          list.push({ el, gx, gy, r: rnd(), r2: rnd(), r3: rnd() });
        }
      }
      return list;
    },
  };
  window.Robot = Robot;
})();
