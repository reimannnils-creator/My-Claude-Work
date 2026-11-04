/* Super Joh Bros – PC-Oberfläche: Menüs (Tastatur/Maus/Gamepad), Tastenbelegung, Optionen,
   Levelauswahl mit Vorschaubildern, Pause, Spielschleife, Spielstand */
'use strict';
(() => {
  const SJB = window.SJB;
  const G = SJB.Game;
  const F = SJB.Font;
  const $ = (id) => document.getElementById(id);
  const A = () => SJB.Audio;
  const sfx = (n) => { if (A()) A().sfx(n); };

  // ================================================================ Spielstand
  const KEY = 'superjohbros.pc.v1';
  const DEFAULT_KEYS = {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
    jump: ['Space', 'KeyK'], run: ['ShiftLeft', 'KeyJ'], pause: ['Escape', 'KeyP'],
  };
  const ACTION_NAMES = { left: 'Links', right: 'Rechts', up: 'Hoch / Klettern', down: 'Ducken / Röhre', jump: 'Springen / Schwimmen', run: 'Rennen / Feuerball', pause: 'Pause' };
  const S = (() => {
    let d = {};
    try { d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { d = {}; }
    const def = {
      best: 0, unlocked: 0, done: [], last: 0, music: 70, sfx: 80, muted: false, levelBest: {},
      gfx: { integer: false, shake: true, particles: true, vignette: true, scanlines: false, fps: false },
      keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)),
    };
    for (const k in def) if (d[k] === undefined) d[k] = def[k];
    for (const k in def.gfx) if (d.gfx[k] === undefined) d.gfx[k] = def.gfx[k];
    for (const k in DEFAULT_KEYS) if (!Array.isArray(d.keys[k])) d.keys[k] = DEFAULT_KEYS[k].slice();
    return d;
  })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* privat/voll */ } }

  // ================================================================ Tastennamen
  const KEYNAMES = {
    Space: 'LEERTASTE', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT R', ControlLeft: 'STRG', ControlRight: 'STRG R', AltLeft: 'ALT',
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'ESC', Enter: 'ENTER', Tab: 'TAB', Backspace: 'RÜCK',
  };
  function keyLabel(code) {
    if (!code) return '—';
    if (KEYNAMES[code]) return KEYNAMES[code];
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
    return code.toUpperCase();
  }

  // ================================================================ Pixel-Schrift im DOM
  function pxCanvas(text, opt) { const c = F.canvas(text, opt); c.className = 'px'; return c; }
  function renderPxLabels(root) {
    (root || document).querySelectorAll('[data-px]').forEach((el) => {
      if (el._px) return; el._px = true;
      const t = el.getAttribute('data-px');
      const a = pxCanvas(t, { scale: 3, color: '#f4f1ff', shadow: '#0a0c18' }); a.classList.add('px-off');
      const b = pxCanvas(t, { scale: 3, colors: ['#fff3c4', '#ffd166', '#ffd166', '#ffb547', '#ffb547', '#ff9a3a', '#ff9a3a'], shadow: '#2a1406' }); b.classList.add('px-on');
      el.prepend(b); el.prepend(a);
    });
    (root || document).querySelectorAll('[data-pxh]').forEach((el) => {
      if (el._px) return; el._px = true;
      const sc = +(el.getAttribute('data-pxs') || 4);
      const c1 = el.getAttribute('data-pxc');
      const colors = c1 ? [c1] : ['#fff6d0', '#ffe08a', '#ffd166', '#ffc04d', '#ffb547', '#ff9a3a', '#ff8a2a'];
      el.appendChild(pxCanvas(el.getAttribute('data-pxh'), { scale: sc, colors, outline: '#0a0c18' }));
    });
  }
  function atlasImage(name, scale) {
    const f = G.sprites && G.R && G.R.atlasFrames[name];
    const c = document.createElement('canvas');
    if (!f) return c;
    c.width = f.w * scale; c.height = f.h * scale;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(G.R.atlasCanvas, f.x, f.y, f.w, f.h, 0, 0, c.width, c.height);
    c.className = 'px';
    return c;
  }

  // ================================================================ Bildschirme + Navigation
  let screen = null, sel = null, inGame = false, paused = false, waitKey = null;
  const backAction = {};
  function show(id, keepSel) {
    document.querySelectorAll('[data-screen]').forEach((el) => { el.hidden = el.id !== id; });
    screen = id;
    if (id) { const el = $(id); el.classList.remove('fadein'); void el.offsetWidth; el.classList.add('fadein'); }
    document.body.classList.toggle('playing', !id && inGame);
    if (!keepSel) { sel = null; const first = navItems()[0]; if (first) select(first, true); }
    updateMarker(); updateHints();
  }
  function navItems() {
    if (!screen) return [];
    return [...$(screen).querySelectorAll('.nav')].filter((el) => !el.hidden && el.offsetParent !== null && !el.disabled);
  }
  function select(el, silent) {
    if (sel === el) return;
    if (sel) sel.classList.remove('sel');
    sel = el;
    if (el) { el.classList.add('sel'); if (!silent) sfx('beep'); if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); if (el._onSelect) el._onSelect(); }
    updateMarker();
  }
  const marker = $('selMarker');
  function updateMarker() {
    if (!sel || !sel.classList.contains('mitem') || !screen) { marker.hidden = true; return; }
    const r = sel.getBoundingClientRect();
    marker.hidden = false;
    const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
    marker.style.left = (r.left - 46 * u) + 'px'; marker.style.top = (r.top + r.height / 2 - 18 * u) + 'px';
  }
  window.addEventListener('resize', () => setTimeout(updateMarker, 50));
  // räumliche Navigation: nächstes Element in Pfeilrichtung
  function moveSel(dx, dy) {
    const items = navItems();
    if (!items.length) return;
    if (!sel || !items.includes(sel)) { select(items[0]); return; }
    const r0 = sel.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    let best = null, bd = Infinity;
    for (const el of items) {
      if (el === sel) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const ddx = x - cx, ddy = y - cy;
      const along = dx ? ddx * dx : ddy * dy;
      if (along <= 2) continue;
      const across = dx ? Math.abs(ddy) : Math.abs(ddx);
      const d = along + across * 2.2;
      if (d < bd) { bd = d; best = el; }
    }
    if (!best && dy) { // umlaufend
      const sorted = items.slice().sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      best = dy > 0 ? sorted[0] : sorted[sorted.length - 1];
      if (best === sel) best = null;
    }
    if (best) select(best);
  }
  function activate() { if (sel) { sel.click(); } }
  function back() { const f = backAction[screen]; if (f) { sfx('select'); f(); } }

  // Maus
  document.addEventListener('mousemove', (e) => {
    const el = e.target.closest && e.target.closest('.nav');
    if (el && navItems().includes(el)) select(el);
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ================================================================ Tasten-Hinweise
  function updateHints() {
    const h = $('hints');
    if (!screen || screen === 'title' && false) { h.hidden = true; return; }
    if (!screen) { h.hidden = true; return; }
    h.hidden = false;
    const list = [['↑ ↓ ← →', 'Auswählen'], ['ENTER', 'Bestätigen']];
    if (backAction[screen]) list.push(['ESC', 'Zurück']);
    if (screen === 'options') list.push(['← →', 'Wert ändern']);
    h.textContent = '';
    for (const [k, t] of list) { const s = document.createElement('span'); const kb = document.createElement('kbd'); kb.textContent = k; s.appendChild(kb); s.appendChild(document.createTextNode(t)); h.appendChild(s); }
  }

  // ================================================================ Eingabe
  const down = new Set();
  const inp = { left: false, right: false, up: false, down: false, jump: false, run: false, confirm: false };
  const bound = (a) => S.keys[a].some((c) => down.has(c));
  function isAction(code, a) { return S.keys[a].includes(code); }

  window.addEventListener('keydown', (e) => {
    initAudio();
    if (waitKey) { e.preventDefault(); finishRebind(e.code); return; }
    const gameKeys = Object.values(S.keys).flat();
    if (gameKeys.includes(e.code) || ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat && screen) { if (e.code.startsWith('Arrow')) menuKey(e.code); return; }
    if (e.repeat) return;
    down.add(e.code);
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (e.code === 'F11' || e.code === 'KeyF' && !inGame) { /* Vollbild über Optionen */ }
    if (screen) { menuKey(e.code); return; }
    if (inGame && isAction(e.code, 'pause')) pause();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());

  function menuKey(code) {
    if (code === 'ArrowUp' || code === 'KeyW') adjustOrMove(0, -1);
    else if (code === 'ArrowDown' || code === 'KeyS') adjustOrMove(0, 1);
    else if (code === 'ArrowLeft' || code === 'KeyA') adjustOrMove(-1, 0);
    else if (code === 'ArrowRight' || code === 'KeyD') adjustOrMove(1, 0);
    else if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') activate();
    else if (code === 'Escape' || code === 'Backspace') back();
    else if (screen === 'pause' && isAction(code, 'pause')) resume();
  }
  function adjustOrMove(dx, dy) {
    if (dx && sel && sel._adjust) { sel._adjust(dx); return; }
    if (dx && screen === 'levels' && sel && sel.classList.contains('card')) {
      // links/rechts innerhalb der Welt, an den Rändern Welt wechseln
      const cards = [...$('levelCards').children];
      const i = cards.indexOf(sel);
      if ((i === 0 && dx < 0) || (i === cards.length - 1 && dx > 0)) { switchWorld(curWorld + dx, dx < 0 ? 'last' : 'first'); return; }
    }
    moveSel(dx, dy);
  }

  let padPrev = {};
  function readPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const st = { left: false, right: false, up: false, down: false, a: false, b: false, x: false, start: false };
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0, b = (i) => p.buttons[i] && p.buttons[i].pressed;
      if (ax < -0.45 || b(14)) st.left = true; if (ax > 0.45 || b(15)) st.right = true;
      if (ay < -0.5 || b(12)) st.up = true; if (ay > 0.5 || b(13)) st.down = true;
      if (b(0)) st.a = true; if (b(1)) st.b = true; if (b(2) || b(7) || b(5)) st.x = true; if (b(9)) st.start = true;
    }
    const edge = (k) => st[k] && !padPrev[k];
    if (screen) {
      if (edge('up')) adjustOrMove(0, -1); if (edge('down')) adjustOrMove(0, 1);
      if (edge('left')) adjustOrMove(-1, 0); if (edge('right')) adjustOrMove(1, 0);
      if (edge('a')) activate(); if (edge('b')) back();
      if (edge('start') && screen === 'pause') resume();
    } else if (inGame && edge('start')) pause();
    padPrev = st;
    return st;
  }
  function readInput(pad) {
    inp.left = bound('left') || pad.left; inp.right = bound('right') || pad.right;
    inp.up = bound('up') || pad.up; inp.down = bound('down') || pad.down;
    inp.jump = bound('jump') || pad.a; inp.run = bound('run') || pad.x || pad.b;
    inp.confirm = down.has('Enter') || down.has('NumpadEnter');
    G.setInput(inp);
  }

  // ================================================================ Audio
  let audioReady = false;
  function initAudio() {
    if (audioReady || !A()) return;
    try {
      A().init(); audioReady = true;
      A().setMusicVolume(S.music / 100); A().setSfxVolume(S.sfx / 100); A().setMuted(S.muted);
      if (!inGame) A().music('title');
    } catch (err) { console.warn('Audio', err); }
  }
  document.addEventListener('mousedown', initAudio);
  function toggleMute() { S.muted = !S.muted; save(); if (A()) A().setMuted(S.muted); toast(S.muted ? 'Ton aus (M)' : 'Ton an (M)'); }
  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms || 1500);
  }

  // ================================================================ Titel
  function refreshTitle() {
    $('tBest').textContent = S.best.toLocaleString('de-DE');
    $('tProg').textContent = S.done.length + '/' + G.levels.length;
    const L = G.levels[S.last];
    const cont = S.done.length > 0 && L;
    $('mContinue').hidden = !cont;
    if (cont) $('mContinueSub').textContent = 'Welt ' + L.id;
  }
  function openTitle() {
    inGame = false; paused = false;
    G.showTitle();
    refreshTitle();
    show('title');
    if (A()) A().music('title');
  }
  $('mContinue').onclick = () => startGame(S.last || 0);
  $('mNew').onclick = () => startGame(0);
  $('mLevels').onclick = () => { sfx('select'); openLevels(); };
  $('mOptions').onclick = () => { sfx('select'); openOptions('title'); };
  $('mHelp').onclick = () => { sfx('select'); show('help'); };
  backAction.help = () => show('title');

  // ================================================================ Levelauswahl
  const WORLD_DESC = [
    'Sonnige Wiesen, eine Wurzelgrotte und die Baumkronen – hier beginnt Johs Abenteuer.',
    'Sandstrand, ein Korallengarten unter Wasser und wackelige Brücken über dem Meer.',
    'Rutschiges Eis, Kristallhöhlen und eine sternklare Frostnacht voller Wolkis.',
    'Lava, Aschewolken und die Thronburg von Baron Grollhorn. Viel Glück!',
  ];
  let curWorld = 1, levelsBack = 'title';
  function worldsCount() { return Math.max(...G.levels.map((l) => parseInt(l.id, 10))); }
  function openLevels(from) {
    levelsBack = from || 'title';
    const L = G.levels[Math.min(S.last, S.unlocked)] || G.levels[0];
    curWorld = parseInt(L.id, 10) || 1;
    buildTabs(); buildCards('auto');
    show('levels', true);
    if (!sel) { const c = [...$('levelCards').children]; select(c.find((x) => !x.classList.contains('locked')) || c[0], true); }
  }
  backAction.levels = () => (levelsBack === 'pause' ? show('pause') : show('title'));
  function buildTabs() {
    const box = $('worldTabs'); box.textContent = '';
    const names = SJB.WORLD_NAMES || [];
    for (let w = 1; w <= worldsCount(); w++) {
      const first = G.levels.findIndex((l) => parseInt(l.id, 10) === w);
      const b = document.createElement('div');
      b.className = 'tab' + (w === curWorld ? ' on' : '') + (first > S.unlocked ? ' locked' : '');
      b.innerHTML = 'WELT ' + w + '<small></small>'; b.querySelector('small').textContent = names[w - 1] || '';
      b.onclick = () => switchWorld(w, 'first');
      box.appendChild(b);
    }
  }
  function switchWorld(w, pick) {
    const n = worldsCount();
    if (w < 1 || w > n) return;
    curWorld = w; sfx('beep');
    buildTabs(); buildCards(pick);
  }
  function buildCards(pick) {
    const box = $('levelCards'); box.textContent = '';
    $('worldDesc').textContent = WORLD_DESC[curWorld - 1] || '';
    let first = null, last = null, autoSel = null;
    G.levels.forEach((L, i) => {
      if (parseInt(L.id, 10) !== curWorld) return;
      const locked = i > S.unlocked, done = S.done.includes(L.id);
      const b = document.createElement('button');
      b.className = 'card nav' + (locked ? ' locked' : '') + (done ? ' done' : '');
      const th = thumb(i); th.classList.add('thumb'); b.appendChild(th);
      const row = document.createElement('div'); row.className = 'cid';
      row.appendChild(pxCanvas(L.id, { scale: 3, colors: ['#ffffff', '#ffe08a', '#ffd166'], shadow: '#0a0c18' }));
      const badge = document.createElement('span'); badge.className = 'badge';
      badge.textContent = locked ? '🔒 gesperrt' : done ? '✔ geschafft' : 'neu';
      row.appendChild(badge); b.appendChild(row);
      const nm = document.createElement('div'); nm.className = 'cname'; nm.textContent = L.name || ''; b.appendChild(nm);
      const bs = document.createElement('div'); bs.className = 'best';
      const lb = S.levelBest[L.id];
      bs.textContent = lb ? 'Bestwert ' + lb.score.toLocaleString('de-DE') + ' · ' + fmtTime(lb.time) : '';
      b.appendChild(bs);
      b.onclick = () => { if (locked) { sfx('bump'); toast('Erst die vorherigen Level schaffen!'); return; } startGame(i); };
      box.appendChild(b);
      if (!first) first = b; last = b;
      if (!locked) autoSel = b;
    });
    const target = pick === 'last' ? last : pick === 'auto' ? (autoSel || first) : first;
    if (target) { sel = null; select(target, true); }
  }
  function fmtTime(s) { s = Math.max(0, s | 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  // Vorschaubild eines Levels (Anfang der Hauptkarte)
  const thumbCache = {};
  const TILE = { X: 'block', G: 'block', B: 'brick', C: 'brick', '*': 'brick', U: 'brick', V: 'brick', '?': 'q1', M: 'q1', '[': 'pipe_tl', ']': 'pipe_tr', '{': 'pipe_l', '}': 'pipe_r', '=': 'semi', _: 'bridge', N: 'note', T: 'cannon_top', t: 'cannon_base' };
  const TILE2 = { '~': 't_water_top1', w: 't_water', '^': 't_lava1', v: 't_lavadeep', A: 't_spike', I: 't_ice', o: 'taler1', c: 't_chain' };
  function thumb(i) {
    if (thumbCache[i]) { const c = document.createElement('canvas'); c.width = thumbCache[i].width; c.height = thumbCache[i].height; c.getContext('2d').drawImage(thumbCache[i], 0, 0); return c; }
    const L = G.levels[i], m = L.areas.main.map, th = L.theme;
    const cols = 30, rows = 15, h = m.length, r0 = h - rows;
    const c = document.createElement('canvas'); c.width = cols * 16; c.height = rows * 16;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const fr = G.R.atlasFrames, at = G.R.atlasCanvas;
    const bg = (L.areas.main.bg || L.bg || '#6fb7ff');
    const grd = g.createLinearGradient(0, 0, 0, c.height); grd.addColorStop(0, shade(bg, -0.3)); grd.addColorStop(1, shade(bg, 0.2));
    g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
    const draw = (name, x, y) => { const f = fr[name]; if (f) g.drawImage(at, f.x, f.y, f.w, f.h, x, y, f.w, f.h); return f; };
    for (let k = 1; k <= 3; k++) { const f = fr['bg_' + th + '_' + k]; if (!f) continue; const ly = (SJB.BACKDROP_STYLE && SJB.BACKDROP_STYLE[th] && SJB.BACKDROP_STYLE[th].layerY || [70, 120, 170])[k - 1]; for (let x = -k * 40; x < c.width; x += f.w) draw('bg_' + th + '_' + k, x, ly); }
    for (let r = 0; r < rows; r++) {
      const row = m[r0 + r] || '';
      for (let col = 0; col < cols; col++) {
        const ch = row[col];
        let name = null;
        if (ch === '#') name = 't_' + th + '_' + (((m[r0 + r - 1] || '')[col] === '#') ? 'dirt' : 'ground');
        else if (TILE[ch]) name = 't_' + th + '_' + TILE[ch];
        else if (TILE2[ch]) name = TILE2[ch];
        else if (ch === 'P') { draw('joh_s_stand', col * 16, r * 16); continue; }
        if (name && !fr[name]) name = name.replace('t_' + th + '_', 't_wiese_');
        if (name) draw(name, col * 16, r * 16);
      }
    }
    thumbCache[i] = c;
    return thumb(i);
  }
  function shade(hex, k) {
    const v = parseInt(hex.slice(1), 16); let r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
    const t = k < 0 ? 0 : 255, a = Math.abs(k);
    r = Math.round(r + (t - r) * a); g = Math.round(g + (t - g) * a); b = Math.round(b + (t - b) * a);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  // ================================================================ Optionen
  let optTab = 'audio', optBack = 'title';
  const TABS = [['audio', 'AUDIO'], ['grafik', 'GRAFIK'], ['steuerung', 'STEUERUNG'], ['daten', 'SPIELSTAND']];
  function openOptions(from) { optBack = from || 'title'; buildOptTabs(); buildOptRows(); show('options', true); const it = navItems(); select(it[0], true); }
  backAction.options = () => { applyGfx(); show(optBack === 'pause' ? 'pause' : 'title'); if (optBack === 'pause') select($('pOptions'), true); };
  function buildOptTabs() {
    const box = $('optTabs'); box.textContent = '';
    for (const [id, label] of TABS) {
      const b = document.createElement('div'); b.className = 'tab' + (id === optTab ? ' on' : ''); b.textContent = label;
      b.onclick = () => { optTab = id; sfx('beep'); buildOptTabs(); buildOptRows(); select(navItems()[0], true); };
      box.appendChild(b);
    }
  }
  function row(label, sub, ctl, adjust, act) {
    const r = document.createElement('div'); r.className = 'orow nav';
    const l = document.createElement('div'); l.className = 'lbl'; l.textContent = label;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; l.appendChild(s); }
    r.appendChild(l); r.appendChild(ctl);
    if (adjust) r._adjust = (d) => { adjust(d); sfx('beep'); };
    r.onclick = (e) => { if (act) act(e); else if (adjust) r._adjust(1); };
    $('optRows').appendChild(r);
    return r;
  }
  function slider(get, set) {
    const c = document.createElement('div'); c.className = 'ctl';
    const l = document.createElement('span'); l.className = 'arrow'; l.textContent = '◀';
    const bar = document.createElement('div'); bar.className = 'bar'; const fill = document.createElement('i'); bar.appendChild(fill);
    const rr = document.createElement('span'); rr.className = 'arrow'; rr.textContent = '▶';
    const v = document.createElement('span'); v.className = 'val';
    const upd = () => { fill.style.width = get() + '%'; v.textContent = get() + '%'; };
    l.onclick = (e) => { e.stopPropagation(); set(Math.max(0, get() - 10)); upd(); };
    rr.onclick = (e) => { e.stopPropagation(); set(Math.min(100, get() + 10)); upd(); };
    bar.onclick = (e) => { e.stopPropagation(); const r = bar.getBoundingClientRect(); set(Math.round(((e.clientX - r.left) / r.width) * 20) * 5); upd(); };
    c.append(l, bar, rr, v); upd();
    c._upd = upd;
    return c;
  }
  function toggle(get) {
    const c = document.createElement('div'); c.className = 'ctl';
    const t = document.createElement('div'); t.className = 'toggle'; t.appendChild(document.createElement('i'));
    const v = document.createElement('span'); v.className = 'val';
    const upd = () => { t.classList.toggle('on', !!get()); v.textContent = get() ? 'AN' : 'AUS'; };
    c.append(t, v); upd(); c._upd = upd;
    return c;
  }
  function buildOptRows() {
    const box = $('optRows'); box.textContent = '';
    $('optNote').textContent = '';
    if (optTab === 'audio') {
      const m = slider(() => S.music, (v) => { S.music = v; save(); initAudio(); if (A()) A().setMusicVolume(v / 100); });
      row('Musik', 'Lautstärke der Chiptune-Musik', m, (d) => { S.music = Math.max(0, Math.min(100, S.music + d * 10)); save(); initAudio(); if (A()) A().setMusicVolume(S.music / 100); m._upd(); });
      const e = slider(() => S.sfx, (v) => { S.sfx = v; save(); initAudio(); if (A()) { A().setSfxVolume(v / 100); A().sfx('coin'); } });
      row('Effekte', 'Sprünge, Taler, Kisten …', e, (d) => { S.sfx = Math.max(0, Math.min(100, S.sfx + d * 10)); save(); initAudio(); if (A()) { A().setSfxVolume(S.sfx / 100); A().sfx('coin'); } e._upd(); });
      const mu = toggle(() => !S.muted);
      row('Ton', 'Taste M schaltet jederzeit stumm', mu, () => { S.muted = !S.muted; save(); if (A()) A().setMuted(S.muted); mu._upd(); });
    } else if (optTab === 'grafik') {
      const fsT = toggle(() => !!document.fullscreenElement);
      row('Vollbild', 'Spiel bildschirmfüllend anzeigen', fsT, () => { toggleFullscreen(); setTimeout(() => fsT._upd(), 200); });
      const opts = [
        ['integer', 'Gestochen scharfe Pixel', 'Ganzzahlige Vergrößerung (evtl. mit Rand)'],
        ['shake', 'Bildschirmwackeln', 'Bei Explosionen, Bosstreffern und Ziegeln'],
        ['particles', 'Wetter & Partikel', 'Blätter, Schnee, Glut, Blasen'],
        ['vignette', 'Vignette', 'Dunkle, weiche Bildränder'],
        ['scanlines', 'Röhrenfernseher-Effekt', 'Feine Bildzeilen wie früher'],
        ['fps', 'FPS anzeigen', 'Bilder pro Sekunde unten links'],
      ];
      for (const [k, label, sub] of opts) {
        const t = toggle(() => S.gfx[k]);
        row(label, sub, t, () => { S.gfx[k] = !S.gfx[k]; save(); applyGfx(); t._upd(); });
      }
    } else if (optTab === 'steuerung') {
      for (const a of Object.keys(DEFAULT_KEYS)) {
        const c = document.createElement('div'); c.className = 'ctl';
        const caps = [0, 1].map((i) => { const k = document.createElement('div'); k.className = 'keycap'; k.textContent = keyLabel(S.keys[a][i]); c.appendChild(k); return k; });
        let slot = 0;
        const r = row(ACTION_NAMES[a], null, c, (d) => { slot = d > 0 ? 1 : 0; caps.forEach((k, i) => k.classList.toggle('sel', i === slot)); }, (e) => {
          const ci = e && e.target && caps.indexOf(e.target);
          if (ci >= 0) slot = ci;
          startRebind(a, slot, caps[slot]);
        });
        r._onSelect = () => caps.forEach((k, i) => k.classList.toggle('sel', i === slot));
        r.addEventListener('mouseleave', () => caps.forEach((k) => k.classList.remove('sel')));
      }
      const rs = document.createElement('div'); rs.className = 'ctl'; rs.textContent = 'Enter';
      row('Standardbelegung wiederherstellen', null, rs, null, () => { S.keys = JSON.parse(JSON.stringify(DEFAULT_KEYS)); save(); buildOptRows(); select(navItems()[navItems().length - 1], true); toast('Tasten zurückgesetzt'); });
      $('optNote').textContent = 'Zeile wählen, ← → wählt die erste oder zweite Taste, Enter und dann die neue Taste drücken (Esc bricht ab). Gamepad: Steuerkreuz/Stick, A springen, X/B rennen, Start Pause.';
    } else if (optTab === 'daten') {
      const i1 = document.createElement('div'); i1.className = 'ctl'; i1.textContent = S.done.length + ' / ' + G.levels.length + ' Level · Rekord ' + S.best.toLocaleString('de-DE');
      row('Fortschritt', null, i1);
      const all = document.createElement('div'); all.className = 'ctl'; all.textContent = 'Enter';
      row('Alle Level freischalten', 'Zum Ausprobieren – der Rekord bleibt', all, null, () => { S.unlocked = G.levels.length - 1; save(); toast('Alle Level freigeschaltet'); });
      const del = document.createElement('div'); del.className = 'ctl'; del.textContent = 'Enter';
      row('Spielstand löschen', 'Freigeschaltete Level, Bestwerte und Rekord', del, null, () => ask('Spielstand wirklich löschen? Das lässt sich nicht rückgängig machen.', () => {
        S.best = 0; S.unlocked = 0; S.done = []; S.last = 0; S.levelBest = {}; save(); toast('Spielstand gelöscht'); openOptions(optBack);
      }, () => openOptions(optBack)));
    }
  }
  function startRebind(action, slot, cap) {
    waitKey = { action, slot, cap }; cap.classList.add('wait'); cap.textContent = 'TASTE …'; sfx('select');
  }
  function finishRebind(code) {
    const { action, slot, cap } = waitKey; waitKey = null; cap.classList.remove('wait');
    if (code !== 'Escape') {
      // Taste bei anderen Aktionen entfernen
      for (const a in S.keys) S.keys[a] = S.keys[a].map((c) => (c === code ? '' : c));
      S.keys[action][slot] = code; save(); sfx('coin');
    }
    const idx = navItems().indexOf(sel);
    buildOptRows(); select(navItems()[idx], true);
  }
  function applyGfx() {
    G.ui.gfx = S.gfx; G.ui.noShake = !S.gfx.shake;
    resize();
  }
  function toggleFullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => toast('Vollbild nicht erlaubt'));
  }

  // ================================================================ Bestätigung
  let confirmBack = null;
  function ask(text, yes, no) {
    $('cText').textContent = text;
    $('cYes').onclick = () => { sfx('select'); yes(); };
    $('cNo').onclick = () => { sfx('select'); (no || (() => show(confirmBack)))(); };
    confirmBack = screen;
    backAction.confirm = () => (no || (() => show(confirmBack)))();
    show('confirm', true); select($('cNo'), true);
  }

  // ================================================================ Spiel / Pause
  function startGame(index) {
    initAudio(); sfx('select');
    inGame = true; paused = false;
    show(null);
    G.newGame(index);
    acc = 0; last = performance.now();
  }
  function pause() {
    if (!inGame || paused || G.mode === 'win' || G.mode === 'over') return;
    paused = true; sfx('pause');
    if (A()) A().suspend();
    const L = G.level;
    $('pLevel').textContent = L ? 'Welt ' + L.id + ' · ' + (L.name || '') : '';
    $('pScore').textContent = G.score.toLocaleString('de-DE'); $('pCoins').textContent = G.coins;
    $('pLives').textContent = G.lives; $('pEnemies').textContent = G.stats ? G.stats.enemies : 0;
    show('pause');
  }
  function resume() {
    if (!paused) return;
    paused = false; show(null);
    if (A()) A().resume();
    last = performance.now(); acc = 0; down.clear();
  }
  backAction.pause = resume;
  $('pResume').onclick = resume;
  $('pRestart').onclick = () => ask('Level neu starten? Du verlierst den Fortschritt in diesem Level.', () => {
    if (A()) A().resume(); paused = false; show(null); G.lives = Math.max(G.lives, 1); G.startLevel(G.levelIndex, false);
  }, () => show('pause'));
  $('pOptions').onclick = () => { sfx('select'); openOptions('pause'); };
  $('pMenu').onclick = () => ask('Zurück ins Hauptmenü? Der Fortschritt im aktuellen Level geht verloren.', () => { if (A()) A().resume(); openTitle(); }, () => show('pause'));
  $('goRetry').onclick = () => { const w = parseInt(G.level.id, 10); const i = G.levels.findIndex((l) => parseInt(l.id, 10) === w); startGame(Math.max(0, i)); };
  $('goMenu').onclick = () => openTitle();
  backAction.gameover = openTitle;
  $('winMenu').onclick = () => openTitle();
  backAction.win = openTitle;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (inGame && !screen) pause(); if (A()) A().suspend(); } else if (!paused && A()) A().resume();
  });
  window.addEventListener('blur', () => { if (inGame && !screen && G.mode === 'play') pause(); });

  // ================================================================ Rückrufe der Engine
  const ui = {
    gfx: S.gfx, noShake: !S.gfx.shake,
    fps: () => fps,
    keyName: (a) => keyLabel(S.keys[a] && S.keys[a][0]),
    onHud() { },
    onIntro() { },
    onGameOver() {
      if (G.score > S.best) { S.best = G.score; save(); }
      $('goScore').textContent = G.score.toLocaleString('de-DE') + ' Punkte';
      $('goText').textContent = 'Du kannst ab Welt ' + parseInt(G.level.id, 10) + '-1 weiterspielen.';
      setTimeout(() => { if (G.mode === 'over') show('gameover'); }, 1200);
    },
    onResults(R) {
      const id = G.level.id, lb = S.levelBest[id];
      if (!lb || R.total > lb.score) R.record = !!lb;
    },
    onLevelDone(i) {
      const L = G.levels[i];
      if (!S.done.includes(L.id)) S.done.push(L.id);
      S.unlocked = Math.max(S.unlocked, Math.min(i + 1, G.levels.length - 1));
      S.last = Math.min(i + 1, G.levels.length - 1);
      const st = G.stats || {};
      const total = G.score - (st.startScore || 0), secs = Math.round((st.frames || 0) / 60);
      const lb = S.levelBest[L.id];
      if (!lb || total > lb.score) S.levelBest[L.id] = { score: total, time: secs };
      if (G.score > S.best) S.best = G.score;
      save();
    },
    onWin() {
      inGame = false;
      if (G.score > S.best) { S.best = G.score; }
      const L = G.levels[G.levelIndex]; if (L && !S.done.includes(L.id)) S.done.push(L.id);
      save();
      $('winScore').textContent = G.score.toLocaleString('de-DE') + ' Punkte';
      $('winText').textContent = 'Rekord: ' + S.best.toLocaleString('de-DE') + ' · ' + S.done.length + ' von ' + G.levels.length + ' Leveln geschafft';
      show('win');
      if (A()) A().music('finale');
    },
  };

  // ================================================================ Größe
  const canvas = $('gl');
  let W = 1, H = 1;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(window.innerWidth * dpr)); H = Math.max(1, Math.round(window.innerHeight * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    if (G.R) G.resize(W, H, S.gfx.integer);
    // Menüs mit der Fenstergröße mitwachsen lassen (Full HD ≈ 1.3, 1440p ≈ 1.7)
    const ui = Math.max(0.8, Math.min(2.2, Math.min(window.innerHeight / 740, window.innerWidth / 1200)));
    document.documentElement.style.setProperty('--ui', ui.toFixed(3));
    setTimeout(updateMarker, 30);
  }
  window.addEventListener('resize', resize);

  // ================================================================ Schleife
  const STEP = 1000 / 60;
  let last = performance.now(), acc = 0, fps = 60;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = now - last; last = now;
    if (dt > 250) dt = 250;
    fps += (1000 / Math.max(dt, 1) - fps) * 0.05;
    const pad = readPad();
    if (inGame && !paused && !screen) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) { readInput(pad); G.update(); acc -= STEP; n++; }
      if (n >= 5) acc = 0;
    } else if (!inGame && G.mode === 'title') {
      acc += dt;
      while (acc >= STEP) { G.titleScroll(); acc -= STEP; }
    }
    G.render();
  }

  // ================================================================ Anleitung füllen
  function buildHelp() {
    const box = $('helpItems'); box.textContent = '';
    const items = [['brezel', 'Brezel', 'Joh wird groß und hält einen Treffer aus.'], ['pepper1', 'Peperoni', 'Feuerbälle mit der Renn-Taste.'], ['star1', 'Sternkeks', 'Kurz unbesiegbar.'], ['herz', 'Grünes Herz', 'Ein Extraleben.'], ['taler1', 'Taler', '100 Taler = Extraleben.'], ['checkpoint1', 'Zwischenfahne', 'Nach einem Fehler geht es hier weiter.']];
    for (const [f, n, d] of items) {
      const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:12px;align-items:center;margin:6px 0';
      const img = atlasImage(f, 2); img.style.flex = 'none'; r.appendChild(img);
      const t = document.createElement('div'); t.innerHTML = '<b></b><br><span style="color:var(--muted)"></span>';
      t.querySelector('b').textContent = n; t.querySelector('span').textContent = d; r.appendChild(t); box.appendChild(r);
    }
    const k = (a) => S.keys[a].filter(Boolean).map(keyLabel).join(' / ');
    $('helpKeys').textContent = 'Tasten: Laufen ' + k('left') + ' · ' + k('right') + ' — Springen ' + k('jump') + ' — Rennen/Feuer ' + k('run') + ' — Ducken ' + k('down') + ' — Klettern ' + k('up') + ' — Pause ' + k('pause') + ' — Ton M. Alle Tasten lassen sich unter Optionen ändern.';
  }
  $('mHelp').addEventListener('click', buildHelp);

  // ================================================================ Start
  function fatal(msg) {
    show('title');
    const p = document.createElement('p'); p.textContent = msg; p.style.color = '#ff8a8a';
    document.querySelector('.title-col').appendChild(p);
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (inGame) pause(); }, false);
  canvas.addEventListener('webglcontextrestored', () => { try { G.init(canvas, ui); resize(); } catch (err) { fatal('Grafik-Neustart fehlgeschlagen.'); } }, false);

  try {
    if (!G.init(canvas, ui)) { fatal('Dein Browser unterstützt kein WebGL.'); return; }
    resize();
    renderPxLabels();
    // Logo und Auswahl-Markierung aus dem Atlas
    const lf = G.R.atlasFrames.logo;
    if (lf) { const lc = $('logo'); lc.width = lf.w * 2; lc.height = lf.h * 2; const g = lc.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(G.R.atlasCanvas, lf.x, lf.y, lf.w, lf.h, 0, 0, lc.width, lc.height); }
    const mk = atlasImage(G.R.atlasFrames.hud_joh ? 'hud_joh' : 'joh_s_stand', 3);
    marker.src = mk.toDataURL();
    openTitle();
    requestAnimationFrame(frame);
  } catch (err) {
    console.error(err); fatal('Spiel konnte nicht gestartet werden: ' + err.message);
  }

  // Test-Schnittstelle für automatische Prüfungen (keine Netzwerkfunktion)
  window.__GAME_DEBUG__ = {
    getState: () => {
      const p = G.player || { x: 0, y: 0 };
      return Object.assign(G.debugInfo(), { running: inGame && !paused && !screen, x: p.x / 16, z: p.y / 16, fps: Math.round(fps), webgl: G.R ? G.R.webgl : 0, screen });
    },
    start: () => startGame(0),
    startLevel: (i) => startGame(i),
    game: G,
    save: S,
  };
})();
