// Titelbildschirm und Heldenauswahl (UI). Die 3D-Bühne dahinter: 84c/84d (StageRun), gestartet in GAME.toTitle().

// ---------- Logo: Steinrelief mit Goldrand, Prisma-Steinen und Band (Canvas, einmal gemalt) ----------
function paintTitleLogo() {
  const W = 1100, H = 470, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const out = mk(), g = out.getContext('2d');
  const font = (px) => `${px}px Impact, Haettenschweiler, "Arial Black", "Trebuchet MS", sans-serif`;
  const r = RNG(77);
  // Steinmuster
  const pat = document.createElement('canvas'); pat.width = pat.height = 256; const pg = pat.getContext('2d');
  pg.fillStyle = '#7d776f'; pg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const v = 100 + r() * 70 | 0, a = 0.08 + r() * 0.18; pg.fillStyle = `rgba(${v},${v - 6},${v - 14},${a})`; const s = 2 + r() * 14; pg.beginPath(); pg.ellipse(r() * 256, r() * 256, s, s * (0.5 + r() * 0.6), r() * 3, 0, TAU); pg.fill(); }
  for (let i = 0; i < 220; i++) { pg.fillStyle = r() < 0.5 ? 'rgba(40,34,30,0.25)' : 'rgba(230,224,210,0.18)'; pg.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
  // ---- DUNGEONS ----
  const big = 'DUNGEONS';
  g.font = font(212); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  if ('letterSpacing' in g) g.letterSpacing = '4px';
  const mw = g.measureText(big).width, sx = Math.min(1, (W - 90) / mw);
  const by = 318;
  const textPath = (ctx, fill, stroke, lw, dx = 0, dy = 0) => {
    ctx.save(); ctx.translate(W / 2 + dx, by + dy); ctx.scale(sx, 1); ctx.font = font(212); ctx.textAlign = 'center'; if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = lw / sx; ctx.strokeStyle = stroke; ctx.strokeText(big, 0, 0); }
    if (fill) { ctx.fillStyle = fill; ctx.fillText(big, 0, 0); }
    ctx.restore();
  };
  // Maske der Buchstaben
  const mask = mk(), mg = mask.getContext('2d'); textPath(mg, '#fff');
  // Steinschicht
  const stone = mk(), sg = stone.getContext('2d');
  textPath(sg, '#fff');
  sg.globalCompositeOperation = 'source-in'; sg.fillStyle = sg.createPattern(pat, 'repeat'); sg.fillRect(0, 0, W, H);
  sg.globalCompositeOperation = 'source-atop';
  let gr = sg.createLinearGradient(0, by - 170, 0, by + 10); gr.addColorStop(0, 'rgba(255,230,190,0.22)'); gr.addColorStop(0.5, 'rgba(90,80,110,0.12)'); gr.addColorStop(1, 'rgba(30,18,34,0.62)');
  sg.fillStyle = gr; sg.fillRect(0, 0, W, H);
  // Moos am Fuß der Buchstaben
  for (let i = 0; i < 140; i++) { const x = 40 + r() * (W - 80), y = by - r() * r() * 70; sg.fillStyle = `rgba(${90 + r() * 40 | 0},${130 + r() * 40 | 0},${50 + r() * 20 | 0},${0.35 + r() * 0.3})`; sg.beginPath(); sg.ellipse(x, y, 4 + r() * 10, 2 + r() * 5, 0, 0, TAU); sg.fill(); }
  // Risse
  sg.strokeStyle = 'rgba(30,22,20,0.75)'; sg.lineWidth = 2;
  for (let i = 0; i < 26; i++) { let x = 50 + r() * (W - 100), y = by - 20 - r() * 140; sg.beginPath(); sg.moveTo(x, y); for (let k = 0; k < 4; k++) { x += r.range(-14, 14); y += r.range(6, 22); sg.lineTo(x, y); } sg.stroke(); }
  // Fase: Licht oben links, Schatten unten rechts (innen)
  const edge = (dx, dy, col) => { const e = mk(), eg = e.getContext('2d'); eg.drawImage(mask, 0, 0); eg.globalCompositeOperation = 'destination-out'; eg.drawImage(mask, dx, dy); eg.globalCompositeOperation = 'source-in'; eg.fillStyle = col; eg.fillRect(0, 0, W, H); sg.globalCompositeOperation = 'source-atop'; sg.drawImage(e, 0, 0); };
  edge(5, 7, 'rgba(255,240,210,0.6)'); edge(-5, -7, 'rgba(26,14,24,0.8)');
  // Zusammensetzen: Schatten, Umriss, Goldrand, Stein
  g.save(); g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 26; g.shadowOffsetY = 10; textPath(g, null, '#140b06', 30); g.restore();
  const gold = g.createLinearGradient(0, by - 175, 0, by + 14); gold.addColorStop(0, '#fff2b0'); gold.addColorStop(0.35, '#f2c14a'); gold.addColorStop(0.62, '#b8741e'); gold.addColorStop(0.8, '#ffd76a'); gold.addColorStop(1, '#7a4410');
  textPath(g, null, gold, 17); textPath(g, null, '#2a170a', 5);
  g.drawImage(stone, 0, 0);
  // ---- Band mit Untertitel ----
  const ry = 352, rw = 700, rx = (W - rw) / 2, rh = 54;
  const ribbon = (x0, y0, w, h, col, dark) => {
    g.fillStyle = dark; // Enden (gefaltet)
    g.beginPath(); g.moveTo(x0 - 60, y0 + 14); g.lineTo(x0 + 20, y0 + 14); g.lineTo(x0 + 20, y0 + h + 14); g.lineTo(x0 - 60, y0 + h + 14); g.lineTo(x0 - 38, y0 + 14 + h / 2); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(x0 + w + 60, y0 + 14); g.lineTo(x0 + w - 20, y0 + 14); g.lineTo(x0 + w - 20, y0 + h + 14); g.lineTo(x0 + w + 60, y0 + h + 14); g.lineTo(x0 + w + 38, y0 + 14 + h / 2); g.closePath(); g.fill();
    const rg = g.createLinearGradient(0, y0, 0, y0 + h); rg.addColorStop(0, col[0]); rg.addColorStop(0.5, col[1]); rg.addColorStop(1, col[2]);
    g.fillStyle = rg; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + w / 2, y0 - 14, x0 + w, y0); g.lineTo(x0 + w, y0 + h); g.quadraticCurveTo(x0 + w / 2, y0 + h - 14, x0, y0 + h); g.closePath(); g.fill();
    g.strokeStyle = '#f2c14a'; g.lineWidth = 3; g.stroke();
  };
  g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 12; g.shadowOffsetY = 5; ribbon(rx, ry, rw, rh, ['#c2393a', '#9a2228', '#6a1418'], '#5a1014'); g.restore();
  g.save(); g.font = 'bold 30px "Trebuchet MS", "Segoe UI", sans-serif'; g.textAlign = 'center'; if ('letterSpacing' in g) g.letterSpacing = '7px';
  g.fillStyle = '#3a0c0c'; g.fillText('DIE SPLITTER VON ALDENMARK', W / 2, ry + 37 + 2 - 7); g.fillStyle = '#fbe9c4'; g.fillText('DIE SPLITTER VON ALDENMARK', W / 2, ry + 35 - 7); g.restore();
  // ---- HTML (Gold) mit Prisma-Steinen ----
  g.save(); g.font = font(96); g.textAlign = 'center'; if ('letterSpacing' in g) g.letterSpacing = '22px';
  const hy = 104, hw = g.measureText('HTML').width;
  g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 14; g.shadowOffsetY = 5; g.lineWidth = 14; g.strokeStyle = '#140b06'; g.strokeText('HTML', W / 2 + 11, hy); g.shadowColor = 'transparent';
  const hg = g.createLinearGradient(0, hy - 80, 0, hy); hg.addColorStop(0, '#fff6c8'); hg.addColorStop(0.45, '#ffcf55'); hg.addColorStop(0.7, '#c27a1c'); hg.addColorStop(1, '#ffe08a');
  g.fillStyle = hg; g.fillText('HTML', W / 2 + 11, hy); g.lineWidth = 2; g.strokeStyle = '#5a3010'; g.strokeText('HTML', W / 2 + 11, hy);
  g.restore();
  const gem = (x, y, s, c0, c1) => {
    g.save(); g.translate(x, y);
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, s * 2.6); glow.addColorStop(0, c0 + 'aa'); glow.addColorStop(1, c0 + '00'); g.fillStyle = glow; g.fillRect(-s * 3, -s * 3, s * 6, s * 6);
    g.fillStyle = '#140b06'; g.beginPath(); g.moveTo(0, -s * 1.45); g.lineTo(s * 0.95, 0); g.lineTo(0, s * 1.45); g.lineTo(-s * 0.95, 0); g.closePath(); g.fill();
    const f = [[0, -s * 1.2, s * 0.75, 0, 0, 0, c0], [s * 0.75, 0, 0, s * 1.2, 0, 0, c1], [0, s * 1.2, -s * 0.75, 0, 0, 0, '#ffffff'], [-s * 0.75, 0, 0, -s * 1.2, 0, 0, c1]];
    for (const [ax, ay, bx2, by2, cx, cy, col] of f) { g.fillStyle = col; g.globalAlpha = col === '#ffffff' ? 0.75 : 1; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx2, by2); g.lineTo(cx, cy); g.closePath(); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = '#ffffffcc'; g.beginPath(); g.moveTo(-s * 0.2, -s * 0.7); g.lineTo(0, -s * 1.0); g.lineTo(s * 0.12, -s * 0.5); g.closePath(); g.fill();
    g.restore();
  };
  const gx = hw / 2 + 50;
  // Zierlinien
  for (const sgn of [-1, 1]) {
    const x0 = W / 2 + sgn * (gx + 28), x1 = W / 2 + sgn * (gx + 230);
    const lg = g.createLinearGradient(x0, 0, x1, 0); lg.addColorStop(0, '#f2c14a'); lg.addColorStop(1, '#f2c14a00');
    g.fillStyle = '#140b06'; g.fillRect(Math.min(x0, x1), hy - 38, Math.abs(x1 - x0), 9); g.fillStyle = lg; g.fillRect(Math.min(x0, x1), hy - 36, Math.abs(x1 - x0), 5);
    g.fillStyle = '#f2c14a'; g.beginPath(); g.arc(W / 2 + sgn * (gx + 110), hy - 34, 5, 0, TAU); g.fill();
  }
  gem(W / 2 - gx, hy - 34, 21, '#5ad8ff', '#8a6aff'); gem(W / 2 + gx, hy - 34, 21, '#c070ff', '#5ad8ff');
  gem(W / 2, by - 196, 15, '#8affd8', '#5ab8ff');
  return { canvas: out, mask, W, H };
}

// Kleine Symbole für das Titelmenü (Inline-SVG, ohne externe Verweise)
const TITLE_ICONS = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2l3 7h7l-5.5 4.5 2 7.5-6.5-4.5-6.5 4.5 2-7.5L2 9h7z" fill="currentColor"/></svg>',
  scroll: '<svg viewBox="0 0 24 24"><path d="M6 3h11a3 3 0 010 6h-1v10a3 3 0 01-3 3H5a3 3 0 010-6h1zM8 5v11h5v3a1 1 0 001 1V7H8zm9 2a1 1 0 000-2h-1v2z" fill="currentColor"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M10 2h4l.6 3 2.4 1.2 2.6-1.6 2.8 2.8-1.6 2.6L22 12l-1.2 2.4 1.6 2.6-2.8 2.8-2.6-1.6L14.6 19l-.6 3h-4l-.6-3-2.4-1.2-2.6 1.6-2.8-2.8L3.2 14 2 12l1.2-2.4L1.6 7l2.8-2.8L7 5.8 9.4 4.6zm2 7a3 3 0 100 6 3 3 0 000-6z" fill="currentColor"/></svg>',
  keys: '<svg viewBox="0 0 24 24"><path d="M3 6h18a1 1 0 011 1v10a1 1 0 01-1 1H3a1 1 0 01-1-1V7a1 1 0 011-1zm2 3v2h2V9zm4 0v2h2V9zm4 0v2h2V9zm4 0v2h2V9zM7 13v2h10v-2z" fill="currentColor"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21l-8.5-8.6A5 5 0 0112 5.6a5 5 0 018.5 6.8z" fill="currentColor"/></svg>',
};

UI.reg('title', {
  dim: false, noEsc: true,
  build(el, data, inst) {
    el.classList.add('ttl-screen');
    el.style.alignItems = 'stretch'; el.style.justifyContent = 'flex-start';
    el.innerHTML = `<div class="ttl-shade"></div><div class="ttl-bottom"></div>
      <div class="ttl-left">
        <div class="ttl-logo"><canvas></canvas></div>
        <div class="ttl-menu"></div>
        <div class="ttl-foot"><span class="ttl-keys"><b>↑ ↓</b> Auswahl · <b>Eingabe</b> bestätigen</span><br>Version 2.0 · Ein eigenständiges Fan-Spiel – eigene Welt, eigene Figuren, eigene Grafik und Musik.</div>
      </div>
      <div class="ttl-save hidden"></div>`;
    // Logo
    const L = paintTitleLogo(), cv = el.querySelector('.ttl-logo canvas');
    cv.width = L.W; cv.height = L.H; cv.getContext('2d').drawImage(L.canvas, 0, 0);
    inst.logo = { L, cv, g: cv.getContext('2d'), fx: document.createElement('canvas'), t: 0, sparks: [] };
    inst.logo.fx.width = L.W; inst.logo.fx.height = L.H;
    // Spielstand
    const has = SAVE.hasLocal(), local = has ? SAVE.loadLocal() : null;
    const hero = local ? (HEROES.find((h) => h.id === local.hero) || HEROES[0]) : null;
    const items = [
      { t: 'Fortsetzen', sub: local ? `${hero.name} · Stufe ${local.level}` : 'Kein Spielstand vorhanden', ic: 'play', cls: 'primary', disabled: !local, fn: () => GAME.continueGame() },
      { t: 'Neues Spiel', sub: 'Wähle deine Heldin oder deinen Helden', ic: 'star', fn: () => UI.open('heroselect') },
      { t: 'Spielstand laden', sub: 'Datei (.spielstand) öffnen', ic: 'scroll', fn: () => GAME.loadFromFile() },
      { t: 'Einstellungen', ic: 'gear', fn: () => UI.open('settings') },
      { t: 'Steuerung', ic: 'keys', fn: () => UI.open('controls') },
      { t: 'Mitwirkende', ic: 'heart', fn: () => UI.open('credits') },
    ];
    const box = el.querySelector('.ttl-menu');
    inst.btns = [];
    items.forEach((it, i) => {
      const b = document.createElement('button'); b.className = 'tm-btn' + (it.cls ? ' ' + it.cls : ''); b.disabled = !!it.disabled;
      b.style.animationDelay = (0.55 + i * 0.07) + 's';
      b.innerHTML = `<i class="tm-ic">${TITLE_ICONS[it.ic]}</i><span class="tm-t">${it.t}${it.sub ? `<small>${it.sub}</small>` : ''}</span><i class="tm-arrow"></i>`;
      b.onmouseenter = () => { AUDIO.play('uiHover', 0.4); inst.sel = i; this.mark(inst); };
      b.onclick = () => { AUDIO.init(); AUDIO.play('uiClick', 0.6); it.fn(); };
      box.appendChild(b); inst.btns.push(b);
    });
    inst.sel = local ? 0 : 1; this.mark(inst);
    // Karte des Spielstands
    if (local) {
      const dn = local.progress.done || {}, done = Object.keys(dn).length;
      const next = LEVELS.find((l) => !l.secret && !l.rift && !dn[l.id]), ch = CHAPTERS[Math.max(0, Math.min(CHAPTERS.length - 1, (next ? next.chapter : CHAPTERS.length) - 1))];
      const sv = el.querySelector('.ttl-save'); sv.classList.remove('hidden');
      sv.innerHTML = `<canvas class="sv-p" width="20" height="20"></canvas><div class="sv-k">Letzter Spielstand</div><div class="sv-n">${hero.name}</div><div class="sv-d">${hero.desc}</div>
        <div class="sv-row"><span>Stufe</span><b>${local.level}</b></div><div class="sv-row"><span>Kapitel</span><b>${ch ? ch.n + ' · ' + ch.name : '–'}</b></div>
        <div class="sv-row"><span>Gemeistert</span><b>${done} Orte</b></div><div class="sv-row"><span>Spielzeit</span><b>${fmtTime(local.stats.playtime || 0)}</b></div>`;
      // kleines Porträt (Pixelbüste)
      const pg = sv.querySelector('.sv-p').getContext('2d'), px = (x, y, w, h, c) => { pg.fillStyle = c; pg.fillRect(x, y, w, h); };
      px(0, 0, 20, 20, '#2a2018'); px(0, 14, 20, 6, hero.shirt); px(2, 15, 16, 1, '#0003');
      px(5, 3, 10, 10, '#140b06'); px(6, 4, 8, 9, hero.skin); px(6, 4, 8, 2, hero.hair); if (hero.longHair) { px(5, 4, 2, 9, hero.hair); px(13, 4, 2, 9, hero.hair); }
      px(7, 8, 2, 1, hero.eyes || '#222'); px(11, 8, 2, 1, hero.eyes || '#222'); if (hero.beard) px(7, 10, 6, 3, hero.beard); else px(9, 11, 2, 1, '#00000040');
      px(6, 4, 8, 1, '#ffffff30');
    }
  },
  mark(inst) { inst.btns.forEach((b, i) => b.classList.toggle('sel', i === inst.sel)); },
  onKey(k, inst) {
    const n = inst.btns.length; let d = 0;
    if (k === 'ArrowDown' || k === 'KeyS' || k === 'Pad13') d = 1; else if (k === 'ArrowUp' || k === 'KeyW' || k === 'Pad12') d = -1;
    if (d) { let i = inst.sel; for (let s = 0; s < n; s++) { i = (i + d + n) % n; if (!inst.btns[i].disabled) break; } inst.sel = i; this.mark(inst); AUDIO.play('uiHover', 0.4); }
    if (k === 'Enter' || k === 'Space' || k === 'Pad0') { const b = inst.btns[inst.sel]; if (b && !b.disabled) b.click(); }
  },
  update(dt, inst) {
    // Glanz und Funken über dem Logo
    const o = inst.logo; if (!o || inst.el.classList.contains('ttl-away')) return;
    o.t += dt;
    const { L, g, fx } = o, W = L.W, H = L.H;
    g.clearRect(0, 0, W, H); g.drawImage(L.canvas, 0, 0);
    const cyc = o.t % 6.5;
    if (cyc < 1.4) {
      const fg = fx.getContext('2d'), x = -300 + cyc / 1.4 * (W + 600);
      fg.globalCompositeOperation = 'source-over'; fg.clearRect(0, 0, W, H);
      const gr = fg.createLinearGradient(x - 120, 0, x + 120, H * 0.3); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,250,225,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      fg.fillStyle = gr; fg.fillRect(0, 0, W, H);
      fg.globalCompositeOperation = 'destination-in'; fg.drawImage(L.mask, 0, 0);
      g.save(); g.globalCompositeOperation = 'lighter'; g.drawImage(fx, 0, 0); g.restore();
    }
    // Funken steigen von den Buchstaben auf
    if (o.sparks.length < 40 && rnd() < dt * 18) o.sparks.push({ x: 80 + rnd() * (W - 160), y: 300 + rnd() * 20, vx: rnd.range(-12, 12), vy: -rnd.range(30, 70), l: 0, L: rnd.range(1.4, 2.6), s: rnd.range(1.5, 3.5) });
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const s of o.sparks) {
      s.l += dt; s.x += (s.vx + Math.sin(s.l * 3 + s.y) * 10) * dt; s.y += s.vy * dt;
      const a = Math.max(0, 1 - s.l / s.L) * Math.min(1, s.l * 4);
      g.fillStyle = `rgba(255,${150 + 60 * a | 0},60,${a})`; g.beginPath(); g.arc(s.x, s.y, s.s * (0.6 + a * 0.6), 0, TAU); g.fill();
    }
    g.restore();
    o.sparks = o.sparks.filter((s) => s.l < s.L);
  },
});

// ---------- Heldenauswahl: Helden am Lagerfeuer, Kamera fährt zum gewählten Helden ----------
UI.reg('heroselect', {
  dim: false,
  build(el, data, inst) {
    el.classList.add('hs-screen');
    const st = (G.run instanceof StageRun) ? G.run : null; inst.st = st;
    const title = UI.stack.find((s) => s.id === 'title'); if (title) title.el.classList.add('ttl-away');
    inst.sample = null; try { inst.sample = newProfile(HEROES[0].id); } catch (e) { inst.sample = null; }
    el.innerHTML = `<div class="hs-shade"></div>
      <div class="hs-top"><div class="hs-kick">Neues Abenteuer</div><h1>Wähle deine Heldin oder deinen Helden</h1></div>
      <div class="hs-card"><div class="hs-inner"></div></div>
      <div class="hs-labels"></div>
      <div class="hs-bar">
        <button class="hs-arrow l" title="Vorheriger Held">‹</button><div class="hs-dots"></div><button class="hs-arrow r" title="Nächster Held">›</button>
      </div>
      <div class="hs-btns"><button class="tm-btn hs-back"><i class="tm-ic">‹</i><span class="tm-t">Zurück</span></button><button class="tm-btn primary hs-go"><i class="tm-ic">${TITLE_ICONS.play}</i><span class="tm-t">Abenteuer beginnen<small>Mit dieser Figur losziehen</small></span><i class="tm-arrow"></i></button></div>
      <div class="hs-hint"><b>← →</b> Held wechseln · <b>Eingabe</b> bestätigen · <b>Esc</b> zurück</div>`;
    const dots = el.querySelector('.hs-dots'), labs = el.querySelector('.hs-labels');
    inst.dots = []; inst.labels = [];
    HEROES.slice(0, 8).forEach((h, i) => {
      const d = document.createElement('button'); d.className = 'hs-dot'; d.title = h.name;
      d.style.background = `linear-gradient(135deg, ${h.hair} 0 45%, ${h.shirt} 55% 100%)`;
      d.onclick = () => this.pick(inst, i); d.onmouseenter = () => AUDIO.play('uiHover', 0.3); dots.appendChild(d); inst.dots.push(d);
      const lb = document.createElement('button'); lb.className = 'hs-lab'; lb.innerHTML = `<b>${h.name}</b>`; lb.onclick = () => { if (inst.idx === i) this.go(inst); else this.pick(inst, i); };
      labs.appendChild(lb); inst.labels.push(lb);
    });
    el.querySelector('.hs-arrow.l').onclick = () => this.pick(inst, inst.idx - 1);
    el.querySelector('.hs-arrow.r').onclick = () => this.pick(inst, inst.idx + 1);
    el.querySelector('.hs-back').onclick = () => { AUDIO.play('uiClick', 0.5); UI.close('heroselect'); };
    el.querySelector('.hs-go').onclick = () => this.go(inst);
    const last = HEROES.findIndex((h) => h.id === (data && data.hero)), start = last >= 0 ? last : Math.floor(rnd() * Math.min(8, HEROES.length));
    inst.idx = -1;
    if (st) st.setMode('select', { sel: start, dur: 1.7 });
    this.pick(inst, start, true);
  },
  pick(inst, i, quiet) {
    if (inst.going) return;
    const n = Math.min(8, HEROES.length); i = ((i % n) + n) % n;
    if (i === inst.idx) return;
    inst.idx = i;
    if (inst.st) inst.st.select(i, quiet);
    if (!quiet) AUDIO.play('uiClick', 0.4);
    inst.dots.forEach((d, k) => d.classList.toggle('on', k === i));
    inst.labels.forEach((d, k) => d.classList.toggle('on', k === i));
    const h = HEROES[i], lore = (typeof HERO_LORE !== 'undefined' && HERO_LORE[h.id]) || { title: h.desc, text: '', motto: '' };
    const box = inst.el.querySelector('.hs-inner');
    box.innerHTML = `<div class="hs-num">${String(i + 1).padStart(2, '0')} <span>/ ${String(n).padStart(2, '0')}</span></div>
      <div class="hs-name">${h.name}</div><div class="hs-title">${lore.title}</div>
      <div class="hs-desc">${h.desc}</div>
      <div class="hs-sw">${[h.hair, h.skin, h.shirt, h.pants].map((c) => `<i style="background:${c}"></i>`).join('')}</div>
      <p class="hs-lore">${lore.text}</p><div class="hs-motto">${lore.motto}</div>
      <div class="hs-eqh">Startausrüstung</div><div class="hs-eq"></div>
      <div class="hs-note">Alle Helden sind gleich stark – wähle, wer dir am besten gefällt.</div>`;
    box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
    const eq = box.querySelector('.hs-eq'), P = inst.sample;
    if (P) for (const k of ['melee', 'ranged', 'chest', 'art0']) {
      const it = P.equip[k]; if (!it) continue;
      const row = document.createElement('div'); row.className = 'hs-it';
      try { row.appendChild(itemSlot(it, { compare: false, showNew: false })); } catch (e) { /* Symbol fehlt */ }
      const nm = document.createElement('span'); nm.textContent = k === 'chest' ? (DB.sets[it.ref] ? DB.sets[it.ref].name : itemName(it)) : itemName(it); row.appendChild(nm);
      eq.appendChild(row);
    }
  },
  async go(inst) {
    if (inst.going) return; inst.going = true;
    const h = HEROES[inst.idx]; AUDIO.play('uiClick', 0.7);
    inst.el.classList.add('hs-leave');
    if (inst.st) { inst.st.confirm(); await new Promise((r) => setTimeout(r, 1500)); }
    await UI.fadeTo(1, 0.6);
    UI.closeAll(); GAME.newGame(h.id);
  },
  onKey(k, inst) {
    if (k === 'ArrowLeft' || k === 'KeyA' || k === 'Pad14') this.pick(inst, inst.idx - 1);
    else if (k === 'ArrowRight' || k === 'KeyD' || k === 'Pad15') this.pick(inst, inst.idx + 1);
    else if (k === 'Enter' || k === 'Space' || k === 'Pad0') this.go(inst);
    else if (k === 'Pad1' && !inst.going) UI.close('heroselect');
  },
  update(dt, inst) {
    // Namensschilder über den Köpfen
    const st = inst.st; if (!st || !G.cam) return;
    const w = innerWidth, h = innerHeight;
    for (let i = 0; i < inst.labels.length; i++) {
      const p = st.headPos(i), q = G.cam.project(p[0], p[1], p[2], w, h), lb = inst.labels[i];
      if (!q || q[0] < -60 || q[0] > w + 60) { lb.style.opacity = 0; lb.style.pointerEvents = 'none'; continue; }
      lb.style.opacity = inst.going ? 0 : 1; lb.style.pointerEvents = inst.going ? 'none' : 'auto';
      lb.style.transform = `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px) translate(-50%, -100%) scale(${clamp(5 / q[2], 0.6, 1.15).toFixed(3)})`;
    }
  },
  close(inst) {
    const title = UI.stack.find((s) => s.id === 'title'); if (title && !inst.going) title.el.classList.remove('ttl-away');
    if (inst.st && !inst.going) inst.st.setMode('title', { dur: 1.8 });
  },
});
