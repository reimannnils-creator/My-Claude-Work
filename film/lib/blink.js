/* lib/blink.js — builds Blink's DOM (body + two eyes) and a few helpers.
 * Markup in a shot is just:
 *   <div class="blink" id="b" style="--size:360; --bx:1380; --by:780"></div>
 * Blink.hydrate() fills every empty .blink with its parts.
 */
(function () {
  'use strict';
  function build(el) {
    if (el.querySelector('.bk-body')) return el;
    const body = document.createElement('div');
    body.className = 'bk-body';
    const eyes = document.createElement('div');
    eyes.className = 'bk-eyes';
    eyes.appendChild(document.createElement('i'));
    eyes.appendChild(document.createElement('i'));
    el.appendChild(body);
    el.appendChild(eyes);
    return el;
  }

  const Blink = {
    build,
    hydrate(root = document) {
      root.querySelectorAll('.blink').forEach(build);
    },
    /* create a Blink in code: Blink.make(parent, {size, bx, by, cls}) */
    make(parent, o = {}) {
      const el = document.createElement('div');
      el.className = 'blink ' + (o.cls || '');
      if (o.id) el.id = o.id;
      el.style.setProperty('--size', o.size || 360);
      el.style.setProperty('--bx', o.bx === undefined ? 960 : o.bx);
      el.style.setProperty('--by', o.by === undefined ? 720 : o.by);
      build(el);
      parent.appendChild(el);
      return el;
    },
    /* the characters Blink falls apart into: a size×size grid of glyphs
       that together fill his body. Returns [{el, gx, gy}] */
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
  window.Blink = Blink;
})();
