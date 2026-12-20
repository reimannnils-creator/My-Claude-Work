// Eingabe-Element „Chat inbox 1“: Rahmen-Shader, Pixelstaub beim Löschen, getippter Platzhalter, Zustand „hat Text“.
// Logik unverändert aus dem Element übernommen; Farben auf OpenHarness-Silber umgestellt, Senden läuft über das Formular.
const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function boot() {
  const root = $('#acbroot'), card = root.querySelector('[data-acb-card]'), ta = $('#input'), body = document.body, filesWrap = $('#atts');
  if (!root || !ta) return;

  // ---------- Pixelstaub beim Löschen ----------
  const vaporFrame = root.querySelector('[data-acb-frame]'), vaporCanvas = document.createElement('canvas');
  vaporCanvas.className = 'acb-vapor-canvas'; vaporCanvas.setAttribute('aria-hidden', 'true'); vaporFrame.appendChild(vaporCanvas);
  const vaporCtx = vaporCanvas.getContext('2d'); let vaporParticles = [], vaporRaf = null; const vaporDpr = Math.min(window.devicePixelRatio || 1, 2);
  function resizeVaporCanvas() { const r = vaporFrame.getBoundingClientRect(); vaporCanvas.width = Math.round(r.width * vaporDpr); vaporCanvas.height = Math.round(r.height * vaporDpr); vaporCanvas.style.width = r.width + 'px'; vaporCanvas.style.height = r.height + 'px'; }
  resizeVaporCanvas(); addEventListener('resize', resizeVaporCanvas); new ResizeObserver(resizeVaporCanvas).observe(vaporFrame);
  const vaporMirror = document.createElement('div');
  (function () { const cs = getComputedStyle(ta); vaporMirror.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;white-space:pre-wrap;word-break:break-word;overflow:hidden;box-sizing:border-box;top:0;left:0;'; vaporMirror.style.font = cs.font; vaporMirror.style.lineHeight = cs.lineHeight; vaporMirror.style.letterSpacing = cs.letterSpacing; vaporMirror.style.padding = '14px 18px 0 24px'; card.appendChild(vaporMirror); })();
  function getCharRect(textBefore, textThrough) {
    const fr = vaporFrame.getBoundingClientRect(); vaporMirror.style.width = card.offsetWidth + 'px'; vaporMirror.textContent = textBefore;
    const m1 = document.createElement('span'); m1.textContent = '\u200b'; vaporMirror.appendChild(m1); const r1 = m1.getBoundingClientRect();
    vaporMirror.textContent = textThrough; const m2 = document.createElement('span'); m2.textContent = '\u200b'; vaporMirror.appendChild(m2); const r2 = m2.getBoundingClientRect();
    return { leftX: r1.left - fr.left, rightX: r2.left - fr.left, centerY: r1.top - fr.top + r1.height / 2, lineH: r1.height };
  }
  function spawnParticles(text, b) {
    const cs = getComputedStyle(ta), fsPx = parseFloat(cs.fontSize), charW = Math.max(b.rightX - b.leftX, 2), charH = b.lineH;
    const oc = document.createElement('canvas'); oc.width = Math.ceil(charW * vaporDpr); oc.height = Math.ceil(charH * vaporDpr);
    const oct = oc.getContext('2d'); oct.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + (fsPx * vaporDpr) + 'px ' + cs.fontFamily; oct.textBaseline = 'middle'; oct.textAlign = 'left'; oct.fillStyle = cs.color || '#F4F4F6'; oct.fillText(text, 0, oc.height / 2);
    const d = oct.getImageData(0, 0, oc.width, oc.height).data, step = Math.ceil(vaporDpr);
    for (let py = 0; py < oc.height; py += step) for (let px = 0; px < oc.width; px += step) {
      if (vaporParticles.length >= 600) break; const i = (py * oc.width + px) * 4; if (d[i + 3] < 15) continue;
      vaporParticles.push({ x: b.leftX + px / vaporDpr, y: b.centerY - charH / 2 + py / vaporDpr, vx: (Math.random() - .5) * 2, vy: -(Math.random() * 1.8 + .3), op: (d[i + 3] / 255) * .85, r: d[i], g: d[i + 1], b: d[i + 2], sz: 1.5 });
    }
    if (!vaporRaf) animateVapor();
  }
  function animateVapor() {
    vaporCtx.clearRect(0, 0, vaporCanvas.width, vaporCanvas.height); vaporCtx.save(); vaporCtx.scale(vaporDpr, vaporDpr); let live = false;
    for (let i = vaporParticles.length - 1; i >= 0; i--) { const p = vaporParticles[i]; p.x += p.vx; p.y += p.vy; p.vy += .05; p.vx *= .95; p.op -= .03; if (p.op <= 0) { vaporParticles.splice(i, 1); continue; } live = true; vaporCtx.fillStyle = 'rgba(' + p.r + ',' + p.g + ',' + p.b + ',' + p.op.toFixed(3) + ')'; vaporCtx.fillRect(p.x, p.y, p.sz, p.sz); }
    vaporCtx.restore(); vaporRaf = live ? requestAnimationFrame(animateVapor) : null;
  }
  ta.addEventListener('keydown', e => {
    const key = e.key; if (key !== 'Backspace' && key !== 'Delete') return; const val = ta.value, sel = ta.selectionStart, selEnd = ta.selectionEnd; let before, deleted;
    if (sel !== selEnd) { before = val.substring(0, sel); deleted = val.substring(sel, selEnd); }
    else if (key === 'Backspace' && sel > 0) { deleted = val[sel - 1]; before = val.substring(0, sel - 1); }
    else if (key === 'Delete' && sel < val.length) { before = val.substring(0, sel); deleted = val[sel]; } else return;
    if (!deleted || /^\s+$/.test(deleted)) return;
    spawnParticles(deleted, getCharRect(before, before + deleted));
  });

  // ---------- Rahmen-Shader (Original, Farben: Silber mit Limetten-Schimmer) ----------
  (function () {
    const wrap = root.querySelector('.acb-input-wrap'); const bc = document.createElement('canvas'); bc.className = 'acb-border-canvas'; bc.setAttribute('aria-hidden', 'true'); wrap.insertBefore(bc, wrap.firstChild);
    const gl = bc.getContext('webgl') || bc.getContext('experimental-webgl'); if (!gl) return;
    function resizeBC() { const dpr = Math.min(window.devicePixelRatio || 1, 2); bc.width = wrap.offsetWidth * dpr; bc.height = wrap.offsetHeight * dpr; }
    resizeBC(); addEventListener('resize', resizeBC); new ResizeObserver(resizeBC).observe(wrap);
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fs = ['precision mediump float;', 'uniform float u_t;uniform vec2 u_r;',
      'float h(vec2 p){p=fract(p*vec2(234.34,435.345));p+=dot(p,p+34.23);return fract(p.x*p.y);}',
      'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);', 'return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}',
      'void main(){', 'vec2 uv=gl_FragCoord.xy/u_r;float t=u_t*.40;',
      'float m=n(uv*3.+vec2(t*.6,t*.2))*.30+n(uv*7.-vec2(t*.4,t*.5))*.30', '       +n(uv*14.+vec2(t*.2,t*.7))*.20+n(uv*2.-vec2(t*.1,t*.15))*.10;',
      'float diag=uv.x+uv.y;', 'float sw=sin(diag*4.71-t*2.0)*.5+.5;', 'm=mix(m,sw,.55);', 'float sp=pow(max(0.,sw),10.)*.85;', 'float hue=n(uv*2.+vec2(t*.2,t*.15));',
      'vec3 dk=mix(vec3(.05,.05,.055),vec3(.06,.065,.05),hue);', 'vec3 st=mix(vec3(.38,.39,.41),vec3(.37,.41,.31),hue);', 'vec3 sv=mix(vec3(.74,.75,.78),vec3(.78,.83,.64),hue);', 'vec3 wh=vec3(1.,1.,1.);',
      'vec3 c=mix(dk,st,smoothstep(.22,.50,m));', 'c=mix(c,sv,smoothstep(.46,.72,m));', 'c=mix(c,wh,smoothstep(.66,.86,m)+sp);', 'gl_FragColor=vec4(c,1.);}'].join('');
    const mkS = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, mkS(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, mkS(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const ap = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    const uT = gl.getUniformLocation(prog, 'u_t'), uR = gl.getUniformLocation(prog, 'u_r'); let t0 = null;
    function draw(ts) { if (!t0) t0 = ts; const t = reduce ? 3 : (ts - t0) * .001; gl.viewport(0, 0, bc.width, bc.height); gl.uniform1f(uT, t); gl.uniform2f(uR, bc.width, bc.height); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (!reduce) requestAnimationFrame(draw); }
    requestAnimationFrame(draw);
  })();

  // ---------- Höhe, „hat Text“, getippter Platzhalter ----------
  const growTextarea = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 150) + 'px'; };
  const updateSend = () => root.classList.toggle('acb-has-text', ta.value.trim() !== '' || !!filesWrap.querySelector('.acb-file'));
  ta.addEventListener('input', () => { growTextarea(); updateSend(); });
  new MutationObserver(updateSend).observe(filesWrap, { childList: true }); setInterval(updateSend, 250);
  const PHRASES = ['Woran arbeiten wir?', 'Frag etwas zu deinem Projekt …', 'Beschreibe, was sich ändern soll …', 'Lies hallo.js und erkläre mir die Datei'];
  let pi = 0, pc = 0, erasing = false, ptimer = 0, focused = false;
  const PH_TYPE_MS = 65, PH_ERASE_MS = 35, PH_PAUSE_MS = 2000, PH_IDLE_MS = 600;
  function phTick() {
    if (focused || ta.value) return; const ph = PHRASES[pi];
    if (!erasing) { pc++; ta.placeholder = ph.slice(0, pc); if (pc >= ph.length) { ptimer = setTimeout(() => { erasing = true; phTick(); }, PH_PAUSE_MS); return; } ptimer = setTimeout(phTick, PH_TYPE_MS); }
    else { pc--; ta.placeholder = ph.slice(0, pc); if (pc <= 0) { erasing = false; pi = (pi + 1) % PHRASES.length; ptimer = setTimeout(phTick, PH_IDLE_MS); return; } ptimer = setTimeout(phTick, PH_ERASE_MS); }
  }
  ta.addEventListener('focus', () => { focused = true; clearTimeout(ptimer); ta.placeholder = ''; });
  ta.addEventListener('blur', () => { focused = false; if (!ta.value) { pc = 0; erasing = false; ta.placeholder = ''; ptimer = setTimeout(phTick, 600); } });
  window.OH_startPlaceholder = () => { if (reduce) { ta.placeholder = PHRASES[0]; return; } clearTimeout(ptimer); pc = 0; erasing = false; ptimer = setTimeout(phTick, 300); };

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
