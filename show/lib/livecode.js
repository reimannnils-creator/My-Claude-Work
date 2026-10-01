/* lib/livecode.js — the live code rule.
 *
 * A single real line of code, large on the left. It types itself in
 * (1 character every 2 frames). Its number is orange and animates live.
 *
 * The number and the robot come from THE SAME CSS custom property:
 *   1. the curve from timeline.json gives a value for this film frame,
 *   2. the value is written ONCE, as a custom property on the robot
 *      (e.g. --r), and the robot's CSS draws with var(--r),
 *   3. the digits on screen are read back from getComputedStyle(robot)
 *      .getPropertyValue('--r') — so the text is always exactly the value
 *      the robot was drawn with in that frame.
 *
 * Usage in a shot:
 *   <code class="live" id="code">border-radius:24px;</code>
 *   LiveCode.mount({ id: 'radius', el: '#code', target: '#robot' });
 * The text inside <code> must equal timeline.json livecode[id].line
 * (checked at runtime): the line on screen is verbatim code of the file.
 */
(function () {
  'use strict';
  const NUM = /(?<![\w.])-?\d+(?:\.\d+)?/g;

  // numbers in the code line: integers stay integers (opacity:1, scale:1 1);
  // readouts under the line always keep their decimals so they never jump in width
  function fmt(v, dp, fixed) {
    if (!dp) return String(Math.round(v) || 0);
    const q = Math.round(v * Math.pow(10, dp)) / Math.pow(10, dp);
    return Number.isInteger(q) && !fixed ? String(q) : q.toFixed(dp);
  }

  function tokens(line, hl) {
    const out = [];
    let last = 0, m, n = 0;
    NUM.lastIndex = 0;
    while ((m = NUM.exec(line))) {
      if (m.index > last) out.push({ text: line.slice(last, m.index) });
      out.push({ text: m[0], num: n++ });
      last = m.index + m[0].length;
    }
    if (last < line.length) out.push({ text: line.slice(last) });
    if (!hl) return out;
    // highlight a named token (a line without a number: "none", "w")
    const res = [];
    for (const tk of out) {
      if (!hl || tk.num !== undefined) { res.push(tk); continue; }
      const i = tk.text.indexOf(hl.token);
      if (i < 0) { res.push(tk); continue; }
      if (i > 0) res.push({ text: tk.text.slice(0, i) });
      res.push({ text: hl.token, hl: true });
      if (i + hl.token.length < tk.text.length) res.push({ text: tk.text.slice(i + hl.token.length) });
      hl = null;
    }
    return res;
  }

  function curveAt(curve, F) {
    return Ease.keys(curve.map((k) => ({ f: k.F, v: k.v, ease: k.ease || 'inOutCubic' })), F);
  }

  const LiveCode = {
    fmt,
    curveAt,
    /* value of a live property at film frame F, straight from timeline.json */
    value(id, prop, F) {
      const spec = window.TIMELINE.livecode.find((l) => l.id === id);
      return parseFloat(fmt(curveAt(spec.keys[prop], F), (spec.readout && spec.readout.prop === prop ? spec.readout.dp : spec.dp) || 0));
    },
    mount(opts) {
      const spec = (window.TIMELINE.livecode || []).find((l) => l.id === opts.id);
      if (!spec) throw new Error('livecode: unknown id ' + opts.id);
      const el = typeof opts.el === 'string' ? document.querySelector(opts.el) : opts.el;
      const target = typeof opts.target === 'string' ? document.querySelector(opts.target) : opts.target;
      const verbatim = el.textContent;
      if (verbatim !== spec.line) {
        throw new Error(`livecode: line in file "${verbatim}" differs from timeline "${spec.line}"`);
      }
      el.textContent = '';
      el.classList.add('live');
      const bind = spec.bind || {};
      const anyBound = Object.keys(bind).length > 0;
      const toks = tokens(spec.line, spec.hl);
      const spans = toks.map((tk) => {
        const s = document.createElement('span');
        s.textContent = tk.text;
        const isNum = tk.num !== undefined && (!anyBound || bind[tk.num]);
        if (isNum || tk.hl) s.className = 'num';
        el.appendChild(s);
        return s;
      });
      const caret = document.createElement('span');
      caret.className = 'caret';
      el.appendChild(caret);
      let readout = null;
      if (spec.readout) {
        readout = document.createElement('div');
        readout.className = 'lc-readout';
        el.appendChild(readout);
      }

      const state = { spec, el, target, values: {}, readout };
      const cpf = spec.framesPerChar || 2;
      const typedEnd = spec.type + cpf * (spec.line.length - 1);

      Clock.on((f) => {
        const F = Clock.F(Math.floor(f + 1e-6));
        // 1) value for this frame -> ONE custom property on the robot
        const shown = {};
        const write = (prop, raw, dp, fixed) => {
          const q = fmt(raw, dp);
          if (target) target.style.setProperty(prop, q);
          // 2) read it back from the element the robot is drawn with
          const back = target ? getComputedStyle(target).getPropertyValue(prop).trim() : q;
          state.values[prop] = parseFloat(back);
          return fmt(parseFloat(back), dp, fixed);
        };
        for (const [idx, prop] of Object.entries(bind)) {
          shown[idx] = write(prop, curveAt(spec.keys[prop], F), spec.dp || 0);
        }
        if (spec.readout) {
          const r = spec.readout;
          const txt = write(r.prop, curveAt(spec.keys[r.prop], F), r.dp || 0, true);
          readout.innerHTML = '';
          const a = document.createElement('span');
          a.textContent = r.label + ' = ';
          const b = document.createElement('span');
          b.className = 'num';
          b.textContent = txt;
          readout.appendChild(a);
          readout.appendChild(b);
          if (opts.readoutExtra) {
            const c = document.createElement('span');
            c.className = 'extra';
            c.textContent = opts.readoutExtra(state.values[r.prop], F);
            readout.appendChild(c);
          }
          readout.style.opacity = F > typedEnd + 6 ? 1 : 0;
        }
        let hlText = null;
        if (spec.bindText) {
          for (const [prop, val] of Object.entries(spec.bindText)) {
            if (target) target.style.setProperty(prop, val);
            hlText = target ? getComputedStyle(target).getPropertyValue(prop).trim() : val;
            state.values[prop] = hlText;
          }
        }
        if (spec.pulse) {
          const on = F >= (spec.pulseFrom || spec.type);
          const fpb = window.TIMELINE.framesPerBeat || 20;
          const ph = (((F - 1) % fpb) + fpb) % fpb / fpb;
          const beat = on ? Math.pow(1 - ph, 3) : 0;
          shown.__beat = write(spec.pulse, beat, 3);
        }
        // 3) typing: 1 character per 2 frames from spec.type
        const n = F < spec.type ? 0 : Math.min(spec.line.length, Math.floor((F - spec.type) / cpf) + 1);
        let left = n;
        toks.forEach((tk, i) => {
          let full = tk.text;
          if (tk.num !== undefined && shown[tk.num] !== undefined) full = shown[tk.num];
          if (tk.hl && hlText !== null) full = hlText;
          const len = left >= tk.text.length ? full.length : Math.max(0, left);
          spans[i].textContent = full.slice(0, len);
          if (spec.pulse && tk.num !== undefined && bind[tk.num]) {
            spans[i].style.display = 'inline-block';
            spans[i].style.scale = String(1 + 0.35 * state.values[spec.pulse]);
          }
          left -= tk.text.length;
        });
        const typing = n > 0 && F <= typedEnd + 24;
        caret.style.opacity = typing && (n < spec.line.length || Math.floor((F - typedEnd) / 10) % 2 === 0) ? 1 : 0;
        // 4) visibility and fade-out
        let op = F < spec.type ? 0 : 1;
        if (spec.fade && F >= spec.fade[0]) op = 1 - Ease.prog(F, spec.fade[0], spec.fade[1], 'inOutSine');
        el.style.opacity = op;
        if (opts.onFrame) opts.onFrame(state.values, F, f);
      });
      return state;
    },
  };

  window.LiveCode = LiveCode;
})();
