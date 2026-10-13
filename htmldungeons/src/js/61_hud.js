// HUD während des Spiels.

const HUD = {
  el: null, mm: null, mmCtx: null, mmT: 0, lag: 1, shown: false,
  init() {
    const h = this.el = $('#hud');
    h.innerHTML = `
      <div id="topinfo"></div>
      <div id="threat"></div>
      <div id="minimap"><canvas width="96" height="96"></canvas></div>
      <div id="quest"></div>
      <div id="bossbar" class="hidden"><div class="bn"></div><div class="bb"><div class="lag"></div><div class="cur"></div></div></div>
      <div id="crosshair" class="hidden"><div class="ch"></div></div>
      <div id="status"></div>
      <div id="essbar"><div></div><span></span></div>
      <div id="roll"></div>
      <div id="ammo"></div>
      <div id="revives"></div>
      <div id="hotbar">
        <div class="hb" id="hb-pot"><span class="k">Q</span><img alt=""><div class="cd"></div><div class="cdt"></div></div>
        <div class="hb" id="hb-a0"><span class="k">1</span><img alt=""><div class="cd"></div><div class="cdt"></div><span class="cost"></span></div>
        <div id="heart"><svg viewBox="0 0 100 100"><defs><clipPath id="hc"><path d="M50 92 L12 54 C-4 38 6 10 28 10 C40 10 46 18 50 26 C54 18 60 10 72 10 C94 10 104 38 88 54 Z"/></clipPath></defs>
          <path d="M50 92 L12 54 C-4 38 6 10 28 10 C40 10 46 18 50 26 C54 18 60 10 72 10 C94 10 104 38 88 54 Z" fill="#2a0a0a" stroke="#000" stroke-width="6"/>
          <g clip-path="url(#hc)"><rect id="hfill" x="0" y="0" width="100" height="100" fill="#e2483c"/><rect id="hshine" x="0" y="0" width="100" height="100" fill="#ff8a7a" opacity=".35"/></g>
          <path d="M50 92 L12 54 C-4 38 6 10 28 10 C40 10 46 18 50 26 C54 18 60 10 72 10 C94 10 104 38 88 54 Z" fill="none" stroke="#f3ead6" stroke-width="3" opacity=".5"/>
          </svg><div class="num"></div></div>
        <div class="hb" id="hb-a1"><span class="k">2</span><img alt=""><div class="cd"></div><div class="cdt"></div><span class="cost"></span></div>
        <div class="hb" id="hb-a2"><span class="k">3</span><img alt=""><div class="cd"></div><div class="cdt"></div><span class="cost"></span></div>
      </div>
      <div id="lvl"></div><div id="xpbar"><div></div></div>
      <div id="hurtv"></div><div id="lowhp"></div>`;
    // Das SVG enthält eine Clip-Referenz innerhalb des Dokuments (#hc) – kein externer Link.
    this.mm = $('#minimap canvas'); this.mmCtx = this.mm.getContext('2d');
    this.potImg = this.potionIcon();
    $('#hb-pot img').src = this.potImg;
  },
  potionIcon() {
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
    const r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    r(6, 1, 4, 2, '#8a5a34'); r(6, 3, 4, 2, '#dfe8f0'); r(4, 5, 8, 9, '#dfe8f0'); r(5, 7, 6, 6, '#e2483c'); r(6, 8, 2, 2, '#ff9a8a'); r(4, 14, 8, 1, '#9aa');
    const b = document.createElement('canvas'); b.width = b.height = 64; const bg = b.getContext('2d'); bg.imageSmoothingEnabled = false; bg.drawImage(c, 0, 0, 64, 64); return b.toDataURL();
  },
  show(on) { this.el.classList.toggle('hidden', !on); this.shown = on; },
  update(dt) {
    const p = G.player, run = G.run, S = G.stats;
    if (!p || !run || !this.shown) return;
    // Herz
    const f = clamp(p.hp / p.maxHp, 0, 1);
    $('#hfill').setAttribute('y', String(10 + (1 - f) * 84));
    $('#hshine').setAttribute('y', String(10 + (1 - f) * 84)); $('#hshine').setAttribute('height', '6');
    $('#heart .num').textContent = Math.ceil(p.hp);
    // Trank
    this.cd('#hb-pot', p.potionCd, S.potionCd * S.potionCdMult);
    // Artefakte
    for (let i = 0; i < 3; i++) {
      const it = G.profile.equip['art' + i], el = $('#hb-a' + i);
      const img = $('img', el);
      if (it) { const url = ICON.get(it); if (img._u !== url) { img.src = url; img._u = url; } img.style.visibility = ''; const d = DB.artifacts[it.ref]; $('.cost', el).textContent = d.cost; el.classList.toggle('noess', p.ess < d.cost); this.cd('#hb-a' + i, p.artCd[i], d.cd * (1 - S.cd)); }
      else { img.style.visibility = 'hidden'; $('.cost', el).textContent = ''; el.classList.remove('noess'); this.cd('#hb-a' + i, 0, 1); }
    }
    // Essenz
    $('#essbar>div').style.width = (p.ess / S.essMax * 100) + '%';
    $('#essbar span').textContent = Math.floor(p.ess) + ' / ' + S.essMax + ' Essenz';
    // Rolle
    const rl = $('#roll'); const want = S.rollCharges;
    if (rl.children.length !== want) { rl.innerHTML = ''; for (let i = 0; i < want; i++) rl.appendChild(document.createElement('i')); }
    for (let i = 0; i < want; i++) rl.children[i].classList.toggle('off', i >= p.rollCharges);
    // Pfeile
    const rb = p.rangedBase();
    $('#ammo').innerHTML = rb ? `<span style="color:#e0c090">➶</span> ${p.ammo}` : '';
    // Wiederbelebungen
    $('#revives').textContent = run.revives !== undefined && run.kind === 'level' ? '♥ Wiederbelebungen: ' + run.revives : '';
    // EP
    const prof = G.profile;
    $('#xpbar>div').style.width = (prof.xp / xpForLevel(prof.level) * 100) + '%';
    $('#lvl').textContent = 'Stufe ' + prof.level;
    // Oben links
    const ti = `<b>${run.title || ''}</b><br><span class="gold">◆ ${fmt(prof.gold)}</span> Gold &nbsp; <span style="color:#9ef">◇ ${fmt(prof.shards)}</span> Splitter &nbsp; <span style="color:#d8b4ff">✧ ${prof.runePoints}</span> Runenpunkte<br><span class="muted">Macht ${S.gearPower}${run.kind === 'level' ? ' · ' + fmtTime(run.time) : ''}</span>`;
    const tie = $('#topinfo'); if (tie._h !== ti) { tie.innerHTML = ti; tie._h = ti; }
    const th = run.kind === 'level' ? `Bedrohung ${run.threat}${run.event ? ' · ' + run.event.name : ''}` : '';
    const the = $('#threat'); if (the._h !== th) { the.textContent = th; the._h = th; }
    // Status
    const st = $('#status'); let sh = '';
    for (const k in p.status) { const d = STATUS[k]; if (!d) continue; sh += `<div class="st${d.bad ? ' bad' : ''}" title="${d.name}" style="color:${rgbCss(d.col)}">${d.icon}</div>`; }
    if (st._h !== sh) { st.innerHTML = sh; st._h = sh; }
    // Bossleiste
    const bb = $('#bossbar'), boss = run.bossBar;
    if (boss && boss.alive && run.bossVisible !== false) {
      bb.classList.remove('hidden');
      const bf = clamp(boss.hp / boss.maxHp, 0, 1);
      this.lag = Math.max(bf, this.lag - dt * 0.25);
      $('.cur', bb).style.width = (bf * 100) + '%'; $('.lag', bb).style.width = (this.lag * 100) + '%';
      $('.bn', bb).textContent = boss.bossName || boss.type.name;
    } else { bb.classList.add('hidden'); this.lag = 1; }
    // Fadenkreuz
    const showX = G.camCtl.mode === 'third' && !G.cutscene;
    const ch = $('#crosshair'); ch.classList.toggle('hidden', !showX);
    if (showX) ch.style.setProperty('--c', p.aiming ? (1.4 - p.charge * 0.6).toFixed(2) : '1');
    // Treffer
    G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - dt * 2.2);
    $('#hurtv').style.opacity = G.hurtFlash;
    $('#lowhp').style.opacity = f < 0.3 && p.alive ? 0.8 : 0;
    // Quest
    this.questUpdate();
    // Minikarte
    this.mmT -= dt; if (this.mmT <= 0) { this.mmT = 0.12; this.drawMinimap(); }
  },
  cd(sel, t, max) {
    const el = $(sel), a = max > 0 ? clamp(t / max, 0, 1) * 360 : 0;
    $('.cd', el).style.setProperty('--a', a + 'deg');
    const txt = t > 0.05 ? (t >= 10 ? Math.ceil(t) : t.toFixed(1)) : '';
    const e2 = $('.cdt', el); if (e2.textContent !== String(txt)) e2.textContent = txt;
  },
  questUpdate() {
    const run = G.run, q = $('#quest');
    const lines = run.questLines ? run.questLines() : [];
    let h = '';
    for (const l of lines) {
      if (l.title) h += `<div class="qt">${l.title}</div>`;
      else h += `<div class="qo${l.done ? ' done' : ''}${l.side ? ' side' : ''}">${l.side ? '◇ ' : '◆ '}${l.text}</div>`;
    }
    if (q._h !== h) { q.innerHTML = h; q._h = h; }
  },
  drawMinimap() {
    const run = G.run, p = G.player; if (!run.L) return;
    const g = this.mmCtx, L = run.L, S = 96, R = 30;
    g.clearRect(0, 0, S, S);
    const img = g.createImageData(S, S);
    const cx = p.x, cz = p.z;
    const rot = G.camCtl.mode === 'third' ? G.camCtl.yaw + Math.PI : G.camCtl.isoYaw + Math.PI;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x - S / 2) / (S / 2) * R, v = (y - S / 2) / (S / 2) * R;
      const wx = cx + u * cs - v * sn, wz = cz - u * sn - v * cs;
      const ix = Math.floor(wx), iz = Math.floor(wz);
      const i = (y * S + x) * 4;
      if (ix < 0 || iz < 0 || ix >= L.W || iz >= L.D) { img.data[i + 3] = 0; continue; }
      const k = iz * L.W + ix;
      if (!run.explored[k]) { img.data[i] = 10; img.data[i + 1] = 8; img.data[i + 2] = 6; img.data[i + 3] = 200; continue; }
      const h = L.hmap[k], wk = L.walk[k];
      let r, gg, b;
      if (wk === 1) { const sh = 0.6 + clamp((h - p.y) * 0.04, -0.3, 0.3); r = 170 * sh; gg = 150 * sh; b = 110 * sh; if (L.isCorr[k]) { r *= 1.1; gg *= 1.05; } }
      else if (wk === 2) { r = 230; gg = 90; b = 30; }
      else if (L.floor[k] >= 0) { r = 80; gg = 110; b = 70; }
      else { r = 40; gg = 34; b = 28; }
      img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 235;
    }
    g.putImageData(img, 0, 0);
    const toMM = (wx, wz) => { const dx = wx - cx, dz = wz - cz; const u = dx * cs - dz * sn, v = -(dx * sn + dz * cs); return [S / 2 + u / R * (S / 2), S / 2 + v / R * (S / 2)]; };
    // Markierungen
    const dot = (wx, wz, col, r = 2) => { const [x, y] = toMM(wx, wz); if (x < 0 || y < 0 || x > S || y > S) return; g.fillStyle = col; g.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const pr of run.props) {
      const k = Math.floor(pr.z) * L.W + Math.floor(pr.x); if (!run.explored[k]) continue;
      if (pr.kind === 'chest' && !pr.done) dot(pr.x, pr.z, '#ffd040');
      else if (pr.kind === 'shrine') dot(pr.x, pr.z, pr.lit ? '#ffb040' : '#8090b0');
      else if (pr.kind === 'portal') dot(pr.x, pr.z, run.portalOpen() ? '#80d0ff' : '#506070', 3);
      else if ((pr.kind === 'cage' || pr.kind === 'pillar') && !pr.done) dot(pr.x, pr.z, '#ffffff');
    }
    for (const e of run.entities) { if (!e.alive || e === p) continue; if (e.team === TEAM.ENEMY && Math.hypot(e.x - cx, e.z - cz) < R) dot(e.x, e.z, e.boss ? '#ff4040' : e.elite ? '#c060ff' : '#e04030', e.boss ? 3 : 1.5); else if (e.team === TEAM.HERO) dot(e.x, e.z, '#60ff80', 1.5); }
    if (run.questMarkers) for (const m of run.questMarkers()) { const [x, y] = toMM(m[0], m[1]); const xx = clamp(x, 4, S - 4), yy = clamp(y, 4, S - 4); g.fillStyle = m[2] || '#ffe060'; g.beginPath(); g.arc(xx, yy, 3, 0, TAU); g.fill(); }
    // Spielerpfeil
    g.save(); g.translate(S / 2, S / 2); g.rotate(-(p.yaw - rot) + Math.PI);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -5); g.lineTo(3.5, 4); g.lineTo(0, 2); g.lineTo(-3.5, 4); g.closePath(); g.fill(); g.restore();
  },
};
