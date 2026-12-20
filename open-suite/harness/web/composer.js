// Eingabeleiste (eckig), Rahmen-Shader, getippter Platzhalter, Pixelstaub beim Löschen, Startanimation und Statuszeile.
// Grundlage: das mitgelieferte Element „Chat inbox 1“, auf Schwarz/Silber mit Limette als Lichtkante umgefärbt.
const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function boot() {
  const card = $('#ccard'), ta = $('#input'), wrap = $('.cwrap'), canvas = $('#cborder'), body = document.body;
  if (!card || !ta) return;

  // ---------- Rahmen-Shader (silbrig, Limette nur als schmale Lichtkante) ----------
  (function shader() {
    const gl = canvas.getContext('webgl'); if (!gl) return;
    const fit = () => { const d = Math.min(devicePixelRatio || 1, 2); canvas.width = wrap.offsetWidth * d; canvas.height = wrap.offsetHeight * d; };
    fit(); new ResizeObserver(fit).observe(wrap);
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fs = `precision mediump float;uniform float u_t;uniform vec2 u_r;uniform float u_f;
float h(vec2 p){p=fract(p*vec2(234.34,435.345));p+=dot(p,p+34.23);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 uv=gl_FragCoord.xy/u_r;float t=u_t*.40;
float m=n(uv*3.+vec2(t*.6,t*.2))*.30+n(uv*7.-vec2(t*.4,t*.5))*.30+n(uv*14.+vec2(t*.2,t*.7))*.20+n(uv*2.-vec2(t*.1,t*.15))*.10;
float diag=uv.x+uv.y;float sw=sin(diag*4.71-t*2.0)*.5+.5;m=mix(m,sw,.55);
float sp=pow(max(0.,sw),10.)*.85;float hue=n(uv*2.+vec2(t*.2,t*.15));
vec3 dk=mix(vec3(.05,.05,.055),vec3(.06,.065,.05),hue);
vec3 st=mix(vec3(.38,.39,.41),vec3(.36,.41,.30),hue);
vec3 sv=mix(vec3(.74,.75,.78),vec3(.78,.84,.62),hue);
vec3 c=mix(dk,st,smoothstep(.22,.50,m));c=mix(c,sv,smoothstep(.46,.72,m));c=mix(c,vec3(1.),smoothstep(.66,.86,m)+sp);
gl_FragColor=vec4(c,1.);}`;
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const ap = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    const uT = gl.getUniformLocation(pr, 'u_t'), uR = gl.getUniformLocation(pr, 'u_r'), uF = gl.getUniformLocation(pr, 'u_f');
    let focus = 0, t0 = performance.now(), raf = 0;
    const frame = ts => {
      const target = document.activeElement === ta ? 1 : 0; focus += (target - focus) * .08;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(uT, reduce ? 3 : (ts - t0) / 1000); gl.uniform2f(uR, canvas.width, canvas.height); gl.uniform1f(uF, 1.);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = reduce ? 0 : requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else if (!reduce) raf = requestAnimationFrame(frame); });
  })();

  const comp = $('#composer'); const updText = () => comp.classList.toggle('acb-has-text', ta.value.trim() !== '' || !!document.querySelector('#atts .att')); ta.addEventListener('input', updText); new MutationObserver(updText).observe($('#atts'), { childList: true }); setInterval(updText, 300);
  // ---------- Getippter Platzhalter ----------
  const PHRASES = ['Woran arbeiten wir?', 'Frag etwas zu deinem Projekt …', 'Beschreibe, was sich ändern soll …', 'Lies hallo.js und erkläre mir die Datei'];
  let pi = 0, pc = 0, erasing = false, ptimer = 0, focusedOnce = false;
  const tick = () => {
    if (document.activeElement === ta && focusedOnce || ta.value) { ta.placeholder = ''; return; }
    const ph = PHRASES[pi];
    if (!erasing) { pc++; ta.placeholder = ph.slice(0, pc); if (pc >= ph.length) { ptimer = setTimeout(() => { erasing = true; tick(); }, 2200); return; } ptimer = setTimeout(tick, 55); }
    else { pc--; ta.placeholder = ph.slice(0, pc); if (pc <= 0) { erasing = false; pi = (pi + 1) % PHRASES.length; ptimer = setTimeout(tick, 500); return; } ptimer = setTimeout(tick, 28); }
  };
  ta.addEventListener('focus', () => { focusedOnce = true; clearTimeout(ptimer); ta.placeholder = ''; });
  ta.addEventListener('blur', () => { if (!ta.value) { pc = 0; erasing = false; ptimer = setTimeout(tick, 600); } });
  window.OH_startPlaceholder = () => { if (reduce) { ta.placeholder = PHRASES[0]; return; } clearTimeout(ptimer); pc = 0; erasing = false; ptimer = setTimeout(tick, 300); };

  // ---------- Pixelstaub beim Löschen ----------
  const vc = document.createElement('canvas'); vc.className = 'vapor'; vc.setAttribute('aria-hidden', 'true'); card.appendChild(vc);
  const vx = vc.getContext('2d'); let parts = [], vraf = 0; const dpr = Math.min(devicePixelRatio || 1, 2);
  const mirror = document.createElement('div'); mirror.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;white-space:pre-wrap;overflow-wrap:anywhere;top:0;left:0;box-sizing:border-box'; card.appendChild(mirror);
  const sizeV = () => { const r = card.getBoundingClientRect(); vc.width = r.width * dpr; vc.height = r.height * dpr; vc.style.width = r.width + 'px'; vc.style.height = r.height + 'px'; };
  sizeV(); new ResizeObserver(sizeV).observe(card);
  function rectOf(before, through) {
    const cs = getComputedStyle(ta), cr = card.getBoundingClientRect(), tr = ta.getBoundingClientRect();
    mirror.style.font = cs.font; mirror.style.letterSpacing = cs.letterSpacing; mirror.style.lineHeight = cs.lineHeight;
    mirror.style.width = ta.clientWidth + 'px'; mirror.style.padding = '0';
    const at = txt => { mirror.textContent = txt; const m = document.createElement('span'); m.textContent = '\u200b'; mirror.appendChild(m); const r = m.getBoundingClientRect(), mr = mirror.getBoundingClientRect(); return { x: r.left - mr.left, y: r.top - mr.top, h: r.height }; };
    const a = at(before), b = at(through);
    return { x: tr.left - cr.left + a.x, w: Math.max(b.x - a.x, 3), y: tr.top - cr.top + a.y - ta.scrollTop, h: a.h };
  }
  function spawn(ch, r) {
    const cs = getComputedStyle(ta), o = document.createElement('canvas'); o.width = Math.ceil(r.w * dpr); o.height = Math.ceil(r.h * dpr);
    const c = o.getContext('2d'); c.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize) * dpr}px ${cs.fontFamily}`; c.textBaseline = 'middle'; c.fillStyle = cs.color; c.fillText(ch, 0, o.height / 2);
    const d = c.getImageData(0, 0, o.width, o.height).data, step = Math.ceil(dpr);
    for (let y = 0; y < o.height; y += step) for (let x = 0; x < o.width; x += step) {
      const i = (y * o.width + x) * 4; if (d[i + 3] < 20 || parts.length > 500) continue;
      parts.push({ x: r.x + x / dpr, y: r.y + y / dpr, vx: (Math.random() - .5) * 2, vy: -(Math.random() * 1.6 + .3), a: d[i + 3] / 255 * .9, c: `${d[i]},${d[i + 1]},${d[i + 2]}` });
    }
    if (!vraf) vraf = requestAnimationFrame(vloop);
  }
  function vloop() {
    vx.clearRect(0, 0, vc.width, vc.height); vx.save(); vx.scale(dpr, dpr); let live = false;
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += .05; p.vx *= .95; p.a -= .03; if (p.a <= 0) { parts.splice(i, 1); continue; } live = true; vx.fillStyle = `rgba(${p.c},${p.a.toFixed(2)})`; vx.fillRect(p.x, p.y, 1.5, 1.5); }
    vx.restore(); vraf = live ? requestAnimationFrame(vloop) : 0;
  }
  if (!reduce) ta.addEventListener('keydown', e => {
    if (e.key !== 'Backspace' && e.key !== 'Delete') return;
    const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd; let before, del;
    if (s !== en) { before = v.slice(0, s); del = v.slice(s, en); }
    else if (e.key === 'Backspace' && s > 0) { del = v[s - 1]; before = v.slice(0, s - 1); }
    else if (e.key === 'Delete' && s < v.length) { before = v.slice(0, s); del = v[s]; } else return;
    if (!del || /^\s+$/.test(del) || del.length > 40) return;
    spawn(del, rectOf(before, before + del));
  });

  // ---------- Startanimation ----------
  const mark = $('#hero-mark');
  const SHAPE = ['M15 0H725Q740 0 740 15V538Q740 556 726 550L370 309 14 550Q0 556 0 538V15Q0 0 15 0Z', 'M370 412 495 554H245Z'];
  function intro() {
    if (reduce || !body.classList.contains('empty') || sessionStorage.getItem('oh:intro')) { body.classList.add('ready'); window.OH_startPlaceholder?.(); return; }
    sessionStorage.setItem('oh:intro', '1');
    body.classList.add('intro');
    const r = mark.getBoundingClientRect(), W = 740, H = 554, sc = r.width / W;
    const pad = Math.max(innerWidth, innerHeight) * .5;
    const cv = document.createElement('canvas'); cv.className = 'introcv'; const d = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * d; cv.height = innerHeight * d; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:50;pointer-events:none';
    document.body.appendChild(cv); const c = cv.getContext('2d'); c.scale(d, d);
    // Zielpunkte aus der Form abtasten
    const o = document.createElement('canvas'); o.width = Math.ceil(r.width); o.height = Math.ceil(r.height); const oc = o.getContext('2d'); oc.scale(sc, sc);
    oc.fill(new Path2D(SHAPE[0])); oc.fill(new Path2D(SHAPE[1]));
    // Das kleine Dreieck bleibt ausgespart (V-Aussparung): Form 1 ist der Block mit V, Form 2 das Dreieck
    const px = oc.getImageData(0, 0, o.width, o.height).data, step = Math.max(2, Math.round(r.width / 70)), P = [];
    for (let y = 0; y < o.height; y += step) for (let x = 0; x < o.width; x += step) {
      if (px[(y * o.width + x) * 4 + 3] < 128) continue;
      const u = x / o.width, v = y / o.height;
      const silver = Math.max(0, 1 - Math.hypot(u * 1.0, v * 1.15) * 1.25), lime = Math.max(0, 1 - Math.hypot((1 - u) * 1.1, (1 - v) * 1.0) * 1.6);
      const keep = .1 + silver * .9 + lime * .8; if (Math.random() > keep) continue;
      const ang = Math.random() * 6.283, dist = pad * (.4 + Math.random() * .9);
      P.push({ tx: r.left + x, ty: r.top + y, sx: r.left + x + Math.cos(ang) * dist, sy: r.top + y + Math.sin(ang) * dist, silver, lime, delay: Math.random() * .35, s: 1.4 + Math.random() * 1.2 });
    }
    const T = 1700, t0 = performance.now();
    const ease = t => 1 - Math.pow(1 - t, 4);
    function f(now) {
      const t = (now - t0) / T; c.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of P) {
        const k = ease(Math.min(1, Math.max(0, (t - p.delay) / (1 - .35)))); const x = p.sx + (p.tx - p.sx) * k, y = p.sy + (p.ty - p.sy) * k;
        const a = Math.min(1, k * 1.4) * (.25 + .75 * (p.silver + p.lime * .8));
        c.fillStyle = p.lime > p.silver ? `rgba(159,214,48,${Math.min(1, a + .15)})` : `rgba(${196 + 50 * p.silver | 0},${200 + 45 * p.silver | 0},${206 + 40 * p.silver | 0},${a})`;
        c.fillRect(x, y, p.s, p.s);
      }
      if (t < 1.05) requestAnimationFrame(f);
      else { mark.classList.add('on'); cv.style.transition = 'opacity .5s'; cv.style.opacity = '0'; setTimeout(() => cv.remove(), 600); body.classList.remove('intro'); body.classList.add('ready'); setTimeout(() => window.OH_startPlaceholder?.(), 500); }
    }
    requestAnimationFrame(f);
  }
  if (mark.complete) setTimeout(intro, 50); else mark.addEventListener('load', () => setTimeout(intro, 50));

  // ---------- Statuszeile ----------
  const sb = { mode: $('#sb-mode'), where: $('#sb-where'), run: $('#sb-run'), tok: $('#sb-tok'), host: $('#sb-host') };
  const MODES = { ask: 'nachfragen', edits: 'dateien automatisch', plan: 'nur planen', full: 'volle freigabe' };
  function status() {
    const OH = window.OH; if (!OH?.S?.info) return;
    const st = OH.S.info.settings || {};
    sb.mode.textContent = OH.S.info.features?.fs ? MODES[st.permMode] || '' : '';
    sb.where.textContent = st.root ? '~/' + st.root.split(/[\\/]/).filter(Boolean).pop() : '';
    sb.run.textContent = OH.S.running ? 'esc anhalten' : '';
    const u = OH.S.usage; sb.tok.textContent = u && (u.in || u.out) ? `${u.in >= 1000 ? (u.in / 1000).toFixed(1) + 'k' : u.in} ein · ${u.out >= 1000 ? (u.out / 1000).toFixed(1) + 'k' : u.out} aus` : '';
    sb.host.textContent = OH.S.info.host === 'desktop' ? 'Desktop' : OH.S.info.host === 'server' ? 'Web' : 'Artefakt';
  }
  setInterval(status, 400); status();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
