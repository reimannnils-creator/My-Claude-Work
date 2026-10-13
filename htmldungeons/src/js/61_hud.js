// HUD während des Spiels: Lebensherz mit Flüssigkeit, Aktionsleiste, Essenz/EP, Minikarte, Ziele, Bossleiste, Zustände.
// Alles als DOM/SVG/Canvas, keine externen Ressourcen. Skaliert mit der Fensterhöhe (CSS-Variable --hs).

const HUD_ICONS = {
  coin: '<svg viewBox="0 0 20 20"><ellipse cx="10" cy="11" rx="8" ry="7.5" fill="#8a5a12"/><ellipse cx="10" cy="9.5" rx="8" ry="7.5" fill="#ffcf4a"/><ellipse cx="10" cy="9.5" rx="5.6" ry="5.1" fill="none" stroke="#c88a1a" stroke-width="1.6"/><path d="M8.6 6.6h2.8v5.8H8.6z" fill="#fff3b0"/></svg>',
  shard: '<svg viewBox="0 0 20 20"><path d="M10 1 16 8 10 19 4 8Z" fill="#4fd8ff"/><path d="M10 1 16 8 10 10Z" fill="#c8f6ff"/><path d="M4 8 10 10 10 19Z" fill="#1f88b8"/></svg>',
  rune: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.4" fill="#2a1840" stroke="#c8a0ff" stroke-width="1.6"/><path d="M10 4v12M6.5 7.5 10 10l3.5-2.5M6.5 13 10 10l3.5 3" stroke="#e8d0ff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  power: '<svg viewBox="0 0 20 20"><path d="M10 1.5 17 5v5c0 4.4-3 7.5-7 8.7C6 17.5 3 14.4 3 10V5Z" fill="#6a4a24" stroke="#ffd77a" stroke-width="1.5"/><path d="M10 5.5 11.6 9h3.4l-2.8 2.2 1 3.6L10 12.7l-3.2 2.1 1-3.6L5 9h3.4Z" fill="#ffd77a"/></svg>',
  clock: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="#1d1813" stroke="#c9bda2" stroke-width="1.6"/><path d="M10 5v5l3.5 2" stroke="#f3ead6" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
  skull: '<svg viewBox="0 0 20 20"><path d="M10 2.5c-4.2 0-7 2.8-7 6.6 0 2.3 1 3.7 2.4 4.6v3h9.2v-3c1.4-.9 2.4-2.3 2.4-4.6 0-3.8-2.8-6.6-7-6.6Z" fill="#e8dcc4"/><circle cx="7.2" cy="9.6" r="1.9" fill="#2a1a12"/><circle cx="12.8" cy="9.6" r="1.9" fill="#2a1a12"/><path d="M8.2 16.7v-2M11.8 16.7v-2M10 16.7v-2" stroke="#2a1a12" stroke-width="1.1"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M3 21 17 7" stroke="#d8b888" stroke-width="2.2" stroke-linecap="round"/><path d="M15 4h6v6l-2-1-3.5-1.5Z" fill="#dfe6ee"/><path d="M3 21l1.2-4.5 1.4 1.4M3 21l4.5-1.2-1.4-1.4M5.2 18.8 3.8 15M5.2 18.8l3.8 1.4" stroke="#e85a4a" stroke-width="1.6" stroke-linecap="round"/></svg>',
  roll: '<svg viewBox="0 0 20 20"><path d="M3 13c2.5 3.6 9.5 4 12.5-.5M5 7.5C7.2 4 13 3.6 15.6 7" stroke="#cfefff" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M15.6 7l.3-3.6M15.6 7l-3.3-.8" stroke="#cfefff" stroke-width="2" stroke-linecap="round"/></svg>',
  heartSmall: '<svg viewBox="0 0 20 20"><path d="M10 18 2.6 10.6C-.6 7.4 1.4 2 5.8 2c2.1 0 3.4 1.3 4.2 2.8C10.8 3.3 12.1 2 14.2 2c4.4 0 6.4 5.4 3.2 8.6Z" fill="#e2483c" stroke="#3a0a08" stroke-width="1.4"/></svg>',
  check: '<svg viewBox="0 0 16 16"><path d="M3 8.5 6.5 12 13 4.5" stroke="#9cf07a" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

// Herzform (Umriss, 100×100)
const HUD_HEART = 'M50 93 L13 56 C-5 38 5 8 29 8 C41 8 47 15 50 23 C53 15 59 8 71 8 C95 8 105 38 87 56 Z';

const HUD = {
  el: null, mm: null, mmCtx: null, mmT: 0, lag: 1, shown: false,
  hpLag: 1, hpPrev: -1, healGlow: 0, waveT: 0, statusMax: {}, cdPrev: [0, 0, 0, 0], money: null, qPrev: {},
  init() {
    const h = this.el = $('#hud');
    const slot = (id, key, extra = '') => `<div class="hb" id="${id}"><div class="hb-frame"></div><img alt=""><div class="cd"></div><div class="cdt"></div><span class="k">${key}</span>${extra}<div class="ready"></div></div>`;
    h.innerHTML = `
      <div id="hud-tl">
        <div id="topinfo"><div class="ti-title"><span class="ti-name"></span><span class="ti-sub"></span></div>
          <div class="ti-money"><span class="m-gold">${HUD_ICONS.coin}<b></b></span><span class="m-shard">${HUD_ICONS.shard}<b></b></span><span class="m-rune">${HUD_ICONS.rune}<b></b></span></div>
          <div class="ti-chips"><span class="chip c-power">${HUD_ICONS.power}<b></b></span><span class="chip c-time">${HUD_ICONS.clock}<b></b></span></div></div>
        <div id="threat"></div>
      </div>
      <div id="hud-tr">
        <div id="minimap"><canvas width="168" height="168"></canvas>
          <svg class="mm-ring" viewBox="0 0 200 200"><defs><linearGradient id="mmg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dc96"/><stop offset=".5" stop-color="#b8863a"/><stop offset="1" stop-color="#6a4a1e"/></linearGradient></defs>
            <circle cx="100" cy="100" r="93" fill="none" stroke="#120c06" stroke-width="12"/><circle cx="100" cy="100" r="93" fill="none" stroke="url(#mmg)" stroke-width="6"/>
            <circle cx="100" cy="100" r="86" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="2"/>
            <g class="mm-ticks">${Array.from({ length: 24 }, (_, i) => `<rect x="99" y="4" width="2" height="${i % 6 === 0 ? 9 : 5}" fill="#3a2810" transform="rotate(${i * 15} 100 100)"/>`).join('')}</g>
            <g class="mm-n"><path d="M100 -2 L108 14 L100 10 L92 14 Z" fill="#e2483c" stroke="#1a0a06" stroke-width="2"/><text x="100" y="31" text-anchor="middle" font-size="15" font-family="Impact,Arial Black,sans-serif" fill="#ffe8b0" stroke="#000" stroke-width="3" paint-order="stroke">N</text></g>
            <circle cx="100" cy="193" r="6" fill="#4fd8ff" stroke="#120c06" stroke-width="2.5"/><circle cx="7" cy="100" r="5" fill="#e2483c" stroke="#120c06" stroke-width="2.5"/><circle cx="193" cy="100" r="5" fill="#6fd66a" stroke="#120c06" stroke-width="2.5"/>
          </svg></div>
        <div id="quest"></div>
      </div>
      <div id="bossbar" class="hidden"><div class="bt"></div><div class="bn"></div>
        <div class="bb"><div class="cap l">${HUD_ICONS.skull}</div><div class="track"><div class="lag"></div><div class="cur"></div><div class="marks"></div><div class="sheen"></div></div><div class="cap r">${HUD_ICONS.skull}</div></div></div>
      <div id="crosshair" class="hidden"><i class="t"></i><i class="r"></i><i class="b"></i><i class="l"></i><div class="dot"></div><div class="ch"></div></div>
      <div id="hud-bottom">
        <div id="status"></div>
        <div id="essbar"><div class="fill"></div><div class="ticks"></div><span></span></div>
        <div id="hotbar">
          <div id="roll"></div>
          ${slot('hb-pot', 'Q', '<svg class="potion" viewBox="0 0 40 40"><path d="M16 4h8v4h-8z" fill="#8a5a34"/><path d="M17 8h6v6c5 1.5 9 5.4 9 11 0 6.6-5.4 11-12 11S8 31.6 8 25c0-5.6 4-9.5 9-11Z" fill="#dfe8f0" fill-opacity=".35" stroke="#e8f0f6" stroke-width="1.6"/><path d="M10.3 24c3-1.6 6.5 1.6 9.7 0s6.7-1.6 9.7 0c.2 5.2-4.3 9.6-9.7 9.6S10.1 29.2 10.3 24Z" fill="#e2483c"/><ellipse cx="15" cy="20" rx="2" ry="4" fill="#fff" fill-opacity=".55" transform="rotate(25 15 20)"/></svg>')}
          ${slot('hb-a0', '1', '<span class="cost"></span>')}
          <div id="heart"><div class="halo"></div>
            <svg viewBox="-8 -6 116 112"><defs>
              <clipPath id="hc"><path d="${HUD_HEART}"/></clipPath>
              <linearGradient id="hliq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a62"/><stop offset=".45" stop-color="#e2382c"/><stop offset="1" stop-color="#7a0e0c"/></linearGradient>
              <linearGradient id="hrim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".35" stop-color="#e2b04a"/><stop offset=".7" stop-color="#8a5a1c"/><stop offset="1" stop-color="#f0c86a"/></linearGradient>
              <radialGradient id="hglass" cx=".35" cy=".25" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
              <path d="${HUD_HEART}" fill="#1a0606" stroke="#000" stroke-width="12" stroke-linejoin="round"/>
              <g clip-path="url(#hc)"><rect x="-10" y="0" width="120" height="100" fill="#2c0a0a"/>
                <rect id="hlag" x="-10" y="100" width="120" height="100" fill="#ffb0a0" fill-opacity=".55"/>
                <path id="hwave2" d="" fill="#a01a14"/><path id="hwave" d="" fill="url(#hliq)"/>
                <g id="hbub"></g>
                <rect x="-10" y="0" width="120" height="100" fill="url(#hglass)"/></g>
              <path d="${HUD_HEART}" fill="none" stroke="url(#hrim)" stroke-width="5" stroke-linejoin="round"/>
              <path d="${HUD_HEART}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="1.2" transform="translate(50 50) scale(.9) translate(-50 -50)"/>
              <path d="M24 18c-6 2-9 9-7 15" stroke="#fff" stroke-opacity=".7" stroke-width="3.5" fill="none" stroke-linecap="round"/>
            </svg><div class="num"><b></b><small></small></div></div>
          ${slot('hb-a1', '2', '<span class="cost"></span>')}
          ${slot('hb-a2', '3', '<span class="cost"></span>')}
          <div id="ammo">${HUD_ICONS.arrow}<b></b><small></small></div>
        </div>
        <div id="xprow"><div id="lvl"><b></b><small>Stufe</small></div><div id="xpbar"><div class="fill"></div><div class="ticks"></div><span></span></div><div id="revives"></div></div>
      </div>
      <div id="hurtv"></div><div id="lowhp"></div>`;
    // Das SVG nutzt nur dokumentinterne Referenzen (#hc, #hliq …) – keine externen Links.
    this.mm = $('#minimap canvas'); this.mmCtx = this.mm.getContext('2d');
    $('#essbar .ticks').innerHTML = '<i></i>'.repeat(9);
    $('#xpbar .ticks').innerHTML = '<i></i>'.repeat(19);
    this.bub = $('#hbub');
    this.bub.innerHTML = '<circle fill="#ffb0a0" fill-opacity=".5"/>'.repeat(6); // Bläschen in der Flüssigkeit
    this.bubs = Array.from({ length: 6 }, (_, i) => ({ x: 25 + i * 10, y: 100 + i * 13, r: 1 + (i % 3), s: 8 + (i % 4) * 4 }));
    const fit = () => { const s = clamp(Math.min(innerHeight / 940, innerWidth / 1500), 0.62, 1.6); document.documentElement.style.setProperty('--hs', s.toFixed(3)); };
    fit(); addEventListener('resize', fit);
    this.mmFog = this.makeFog();
  },
  // Gesprenkeltes Muster für Unerkundetes
  makeFog() { const c = document.createElement('canvas'); c.width = c.height = 168; const g = c.getContext('2d'); const id = g.createImageData(168, 168); for (let i = 0; i < 168 * 168; i++) { const v = 14 + hash3(i % 168, (i / 168) | 0, 7) * 10; id.data[i * 4] = v; id.data[i * 4 + 1] = v * 0.85; id.data[i * 4 + 2] = v * 0.7; id.data[i * 4 + 3] = 235; } g.putImageData(id, 0, 0); return id; },
  potionIcon() { return ''; },
  show(on) { this.el.classList.toggle('hidden', !on); this.shown = on; },
  update(dt) {
    const p = G.player, run = G.run, S = G.stats;
    if (!p || !run || !this.shown) return;
    const pad = INPUT.usingPad;
    this.el.classList.toggle('pad', pad);
    // ---- Herz ----
    const f = clamp(p.hp / p.maxHp, 0, 1);
    if (this.hpPrev >= 0 && f > this.hpPrev + 0.005) this.healGlow = 1;
    if (f >= this.hpLag) { this.hpLag = f; this.lagHold = 0.45; } else if ((this.lagHold -= dt) <= 0) this.hpLag = Math.max(f, this.hpLag - dt * 0.7);
    this.hpPrev = f;
    this.healGlow = Math.max(0, this.healGlow - dt * 1.5);
    this.waveT += dt;
    const top = 8, bot = 93, lvl = top + (1 - f) * (bot - top) + (f >= 0.999 ? -4 : 0);
    const wave = (amp, ph, sp) => { let d = `M-10 ${lvl}`; for (let x = -10; x <= 110; x += 6) d += ` L${x} ${(lvl + Math.sin(x * 0.09 + this.waveT * sp + ph) * amp).toFixed(2)}`; return d + ' L110 110 L-10 110 Z'; };
    const amp = f > 0.02 && f < 0.995 ? 2.2 : 0.4;
    $('#hwave').setAttribute('d', wave(amp, 0, 3.2)); $('#hwave2').setAttribute('d', wave(amp * 1.3, 2.1, 2.1));
    $('#hlag').setAttribute('y', String(top + (1 - this.hpLag) * (bot - top)));
    for (let i = 0; i < this.bubs.length; i++) {
      const b = this.bubs[i]; b.y -= dt * b.s; if (b.y < lvl + 3) { b.y = 96; b.x = 20 + Math.random() * 60; }
      const c = this.bub.children[i]; c.setAttribute('cx', (b.x + Math.sin(this.waveT * 2 + i) * 2).toFixed(1)); c.setAttribute('cy', b.y.toFixed(1)); c.setAttribute('r', f > 0.05 ? b.r : 0);
    }
    const ht = $('#heart'); ht.classList.toggle('low', f < 0.3 && p.alive); ht.style.setProperty('--heal', this.healGlow.toFixed(2));
    const hn = Math.ceil(p.hp), hb = $('#heart .num b'); if (hb._v !== hn) { hb.textContent = hn; hb._v = hn; }
    const mx = '/' + Math.ceil(p.maxHp), hs = $('#heart .num small'); if (hs._v !== mx) { hs.textContent = mx; hs._v = mx; }
    // ---- Trank & Artefakte ----
    this.cd(0, '#hb-pot', p.potionCd, S.potionCd * S.potionCdMult);
    $('#hb-pot .k').textContent = pad ? '▼' : 'Q';
    const padKeys = ['LB', 'RB', 'LT'];
    for (let i = 0; i < 3; i++) {
      const it = G.profile.equip['art' + i], el = $('#hb-a' + i), img = $('img', el);
      $('.k', el).textContent = pad ? padKeys[i] : String(i + 1);
      if (it) {
        const url = ICON.get(it); if (img._u !== url) { img.src = url; img._u = url; } img.style.visibility = '';
        const d = DB.artifacts[it.ref]; const c = $('.cost', el); if (c._v !== d.cost) { c.textContent = d.cost ? d.cost : ''; c._v = d.cost; }
        el.classList.toggle('noess', p.ess < d.cost); el.classList.remove('empty');
        this.cd(i + 1, '#hb-a' + i, p.artCd[i], d.cd * (1 - S.cd));
      } else { img.style.visibility = 'hidden'; $('.cost', el).textContent = ''; el.classList.remove('noess'); el.classList.add('empty'); this.cd(i + 1, '#hb-a' + i, 0, 1); }
    }
    // ---- Essenz ----
    const ef = clamp(p.ess / S.essMax, 0, 1);
    $('#essbar .fill').style.width = (ef * 100).toFixed(1) + '%';
    $('#essbar').classList.toggle('full', ef >= 0.999);
    const et = Math.floor(p.ess) + ' / ' + S.essMax, es = $('#essbar span'); if (es._v !== et) { es.textContent = et; es._v = et; }
    // ---- Rolle ----
    const rl = $('#roll'), want = S.rollCharges;
    if (rl.children.length !== want) { rl.innerHTML = ''; for (let i = 0; i < want; i++) { const d = document.createElement('i'); d.innerHTML = HUD_ICONS.roll; rl.appendChild(d); } }
    for (let i = 0; i < want; i++) rl.children[i].classList.toggle('off', i >= p.rollCharges);
    // ---- Pfeile ----
    const rb = p.rangedBase(), am = $('#ammo');
    am.classList.toggle('hidden', !rb);
    if (rb) { const ab = $('b', am); if (ab._v !== p.ammo) { if (ab._v !== undefined && p.ammo > ab._v) am.classList.remove('pop'), void am.offsetWidth, am.classList.add('pop'); ab.textContent = p.ammo; ab._v = p.ammo; } am.classList.toggle('low', p.ammo <= 3); $('small', am).textContent = pad ? 'RT' : 'Pfeile'; }
    // ---- Wiederbelebungen ----
    const rv = run.revives !== undefined && run.kind === 'level' ? run.revives : null, rve = $('#revives');
    if (rve._v !== rv) { rve.innerHTML = rv === null ? '' : HUD_ICONS.heartSmall + `<b>${rv}</b><small>Wiederbelebungen</small>`; rve._v = rv; rve.classList.toggle('none', rv === 0); }
    // ---- Erfahrung ----
    const prof = G.profile, need = xpForLevel(prof.level);
    $('#xpbar .fill').style.width = clamp(prof.xp / need * 100, 0, 100).toFixed(2) + '%';
    const lv = $('#lvl b'); if (lv._v !== prof.level) { if (lv._v !== undefined) { const l = $('#lvl'); l.classList.remove('up'); void l.offsetWidth; l.classList.add('up'); } lv.textContent = prof.level; lv._v = prof.level; }
    const xt = `${fmt(Math.floor(prof.xp))} / ${fmt(need)} EP`, xs = $('#xpbar span'); if (xs._v !== xt) { xs.textContent = xt; xs._v = xt; }
    // ---- Oben links ----
    const nm = $('#topinfo .ti-name'), title = run.title || '';
    if (nm._v !== title) { nm.textContent = title; nm._v = title; const sub = $('#topinfo .ti-sub'); sub.textContent = run.kind === 'level' ? (run.spec && run.spec.rift ? 'Splitterriss · Tiefe ' + run.spec.depth : run.spec && run.spec.chapter ? 'Kapitel ' + run.spec.chapter + ' · Mission ' + run.spec.idx : 'Geheimer Ort') : 'Sicherer Hafen'; }
    this.money = this.money || {};
    for (const [k, sel, v] of [['gold', '.m-gold', prof.gold], ['shards', '.m-shard', prof.shards], ['rune', '.m-rune', prof.runePoints]]) {
      if (this.money[k] === v) continue;
      const e = $('#topinfo ' + sel); $('b', e).textContent = fmt(v);
      if (this.money[k] !== undefined && v > this.money[k]) { const pop = document.createElement('em'); pop.textContent = '+' + fmt(v - this.money[k]); e.appendChild(pop); setTimeout(() => pop.remove(), 1200); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
      this.money[k] = v;
    }
    const pw = $('#topinfo .c-power b'); if (pw._v !== S.gearPower) { pw.textContent = 'Macht ' + S.gearPower; pw._v = S.gearPower; }
    const tc = $('#topinfo .c-time'); tc.classList.toggle('hidden', run.kind !== 'level');
    if (run.kind === 'level') { const t = fmtTime(run.time), tb = $('b', tc); if (tb._v !== t) { tb.textContent = t; tb._v = t; } }
    const th = run.kind === 'level' ? `<span class="tl">${HUD_ICONS.skull}<b>Bedrohung ${run.threat}</b></span>${run.event ? `<span class="ev">${run.event.name}</span>` : ''}` : '';
    const the = $('#threat'); if (the._h !== th) { the.innerHTML = th; the._h = th; the.classList.toggle('hidden', !th); }
    // ---- Zustände ----
    const st = $('#status'); let keys = [];
    for (const k in p.status) { const s = p.status[k]; if (!STATUS[k] || !s || s.t <= 0) continue; keys.push(k); if (!this.statusMax[k] || s.t > this.statusMax[k]) this.statusMax[k] = s.t; }
    for (const k in this.statusMax) if (!keys.includes(k)) delete this.statusMax[k];
    const sig = keys.join(',');
    if (st._sig !== sig) {
      st.innerHTML = keys.map((k) => { const d = STATUS[k]; return `<div class="st${d.bad ? ' bad' : ''}" data-k="${k}" style="--c:${rgbCss(d.col)}"><div class="sr"></div><span>${d.icon}</span><em>${d.name}</em><small></small></div>`; }).join('');
      st._sig = sig;
    }
    for (const n of st.children) { const k = n.dataset.k, s = p.status[k]; if (!s) continue; const fr = clamp(s.t / (this.statusMax[k] || 1), 0, 1); n.style.setProperty('--a', (fr * 360).toFixed(0) + 'deg'); const tt = s.t < 99 ? Math.ceil(s.t) + 's' : ''; const sm = $('small', n); if (sm._v !== tt) { sm.textContent = tt; sm._v = tt; } n.classList.toggle('ending', s.t < 2); }
    // ---- Bossleiste ----
    const bb = $('#bossbar'), boss = run.bossBar;
    if (boss && boss.alive && run.bossVisible !== false && !G.cutscene) {
      if (bb.classList.contains('hidden')) {
        bb.classList.remove('hidden'); bb.classList.remove('enter'); void bb.offsetWidth; bb.classList.add('enter');
        const B = run.spec && BOSS_DEFS[run.spec.boss];
        $('.bn', bb).textContent = boss.bossName || boss.type.name; $('.bt', bb).textContent = B && B.title ? B.title : (boss.elite ? 'Anführer' : '');
        $('.marks', bb).innerHTML = B && B.phases ? B.phases.filter((ph) => ph.hp < 1).map((ph) => `<i style="left:${(ph.hp * 100).toFixed(1)}%"></i>`).join('') : '';
      }
      const bf = clamp(boss.hp / boss.maxHp, 0, 1);
      if (bf >= this.lag) { this.lag = bf; this.bossHold = 0.5; } else if ((this.bossHold -= dt) <= 0) this.lag = Math.max(bf, this.lag - dt * 0.5);
      $('.cur', bb).style.width = (bf * 100).toFixed(2) + '%'; $('.lag', bb).style.width = (this.lag * 100).toFixed(2) + '%';
      bb.classList.toggle('rage', bf < 0.33);
    } else { bb.classList.add('hidden'); this.lag = 1; }
    // ---- Fadenkreuz ----
    const showX = G.camCtl.mode === 'third' && !G.cutscene;
    const ch = $('#crosshair'); ch.classList.toggle('hidden', !showX);
    if (showX) { ch.style.setProperty('--c', p.aiming ? (1.45 - p.charge * 0.75).toFixed(2) : '1'); ch.classList.toggle('aim', !!p.aiming); ch.classList.toggle('full', p.aiming && p.charge >= 0.99); }
    // ---- Treffer / niedriges Leben ----
    G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - dt * 2.2);
    $('#hurtv').style.opacity = G.hurtFlash.toFixed(3);
    $('#lowhp').style.opacity = f < 0.3 && p.alive ? (0.3 + (0.3 - f) * 1.2).toFixed(2) : 0;
    // ---- Ziele ----
    this.questUpdate();
    // ---- Minikarte ----
    this.mmT -= dt; if (this.mmT <= 0) { this.mmT = 0.1; this.drawMinimap(); }
  },
  // Abklingzeit: Kegel + Zahl; kurzes Aufleuchten, wenn wieder bereit
  cd(idx, sel, t, max) {
    const el = $(sel), a = max > 0 ? clamp(t / max, 0, 1) * 360 : 0;
    $('.cd', el).style.setProperty('--a', a.toFixed(1) + 'deg');
    const txt = t > 0.05 ? (t >= 10 ? Math.ceil(t) : t.toFixed(1)) : '';
    const e2 = $('.cdt', el); if (e2.textContent !== String(txt)) e2.textContent = txt;
    el.classList.toggle('cooling', t > 0.05);
    if (this.cdPrev[idx] > 0.05 && t <= 0.05) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
    this.cdPrev[idx] = t;
  },
  questUpdate() {
    const run = G.run, q = $('#quest');
    const lines = run.questLines ? run.questLines() : [];
    let h = '';
    for (const l of lines) {
      if (l.title) h += `<div class="qt"><i></i><span>${l.title}</span></div>`;
      else h += `<div class="qo${l.done ? ' done' : ''}${l.side ? ' side' : ''}"><i class="box">${l.done ? HUD_ICONS.check : ''}</i><span>${l.text}</span></div>`;
    }
    if (q._h !== h) {
      // Neu erledigte Zeilen kurz aufleuchten lassen
      const doneNow = new Set(lines.filter((l) => l.done).map((l) => l.text));
      q.innerHTML = h; q._h = h;
      $$('.qo', q).forEach((n, i) => { const t = n.textContent; if (n.classList.contains('done') && !this.qPrev[t]) n.classList.add('justdone'); });
      this.qPrev = {}; for (const t of doneNow) this.qPrev[t] = true;
      for (const n of $$('.qo', q)) if (n.classList.contains('done')) this.qPrev[n.textContent] = true;
      q.classList.toggle('hidden', !lines.length);
    }
  },
  drawMinimap() {
    const run = G.run, p = G.player; if (!run.L) return;
    const g = this.mmCtx, L = run.L, S = 168, R = 32;
    const img = g.createImageData(S, S), D = img.data, fog = this.mmFog.data;
    const cx = p.x, cz = p.z;
    const rot = G.camCtl.mode === 'third' ? G.camCtl.yaw + Math.PI : G.camCtl.isoYaw + Math.PI;
    const cs = Math.cos(rot), sn = Math.sin(rot), half = S / 2, rr = half * half;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, dx = x - half, dy = y - half;
      if (dx * dx + dy * dy > rr) continue;
      const u = dx / half * R, v = dy / half * R;
      const wx = cx + u * cs - v * sn, wz = cz - u * sn - v * cs;
      const ix = Math.floor(wx), iz = Math.floor(wz);
      if (ix < 0 || iz < 0 || ix >= L.W || iz >= L.D) { D[i] = 12; D[i + 1] = 10; D[i + 2] = 8; D[i + 3] = 235; continue; }
      const k = iz * L.W + ix;
      if (!run.explored[k]) { D[i] = fog[i]; D[i + 1] = fog[i + 1]; D[i + 2] = fog[i + 2]; D[i + 3] = 235; continue; }
      const h = L.hmap[k], wk = L.walk[k];
      let r, gg, b;
      if (wk === 1) {
        const sh = 0.78 + clamp((h - p.y) * 0.05, -0.28, 0.25);
        r = 214 * sh; gg = 192 * sh; b = 146 * sh;
        if (L.isCorr && L.isCorr[k]) { r *= 0.93; gg *= 0.9; b *= 0.82; }
        // Kante zu Mauern betonen
        const nb = (ix > 0 && L.walk[k - 1] !== 1) || (ix < L.W - 1 && L.walk[k + 1] !== 1) || (iz > 0 && L.walk[k - L.W] !== 1) || (iz < L.D - 1 && L.walk[k + L.W] !== 1);
        if (nb) { r *= 0.72; gg *= 0.68; b *= 0.62; }
      } else if (wk === 2) { const fl = 0.85 + 0.15 * Math.sin(G.time * 4 + ix * 0.7 + iz * 0.5); r = 255 * fl; gg = 110 * fl; b = 30; }
      else if (L.floor[k] >= 0) { r = 70; gg = 112; b = 150; } // nicht begehbarer Boden (meist Wasser)
      else { const sh = clamp(0.5 + (h - p.y) * 0.02, 0.35, 0.7); r = 72 * sh; gg = 58 * sh; b = 44 * sh; }
      D[i] = r; D[i + 1] = gg; D[i + 2] = b; D[i + 3] = 245;
    }
    g.clearRect(0, 0, S, S);
    g.putImageData(img, 0, 0);
    const toMM = (wx, wz) => { const dx = wx - cx, dz = wz - cz; const u = dx * cs - dz * sn, v = -(dx * sn + dz * cs); return [half + u / R * half, half + v / R * half]; };
    const inside = (x, y, m = 4) => (x - half) ** 2 + (y - half) ** 2 < (half - m) ** 2;
    const icon = (wx, wz, kind, col) => {
      const [x, y] = toMM(wx, wz); if (!inside(x, y)) return;
      g.save(); g.translate(x, y); g.lineWidth = 1.5; g.strokeStyle = '#120c06';
      if (kind === 'chest') { g.fillStyle = col; g.fillRect(-4, -3, 8, 6); g.strokeRect(-4, -3, 8, 6); g.fillStyle = '#7a4a14'; g.fillRect(-4, -1, 8, 1.4); }
      else if (kind === 'portal') { g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); g.ellipse(0, 0, 4, 5.5, 0, 0, TAU); g.stroke(); g.fillStyle = col + '88'; g.fill(); }
      else if (kind === 'flame') { g.fillStyle = col; g.beginPath(); g.moveTo(0, -5); g.quadraticCurveTo(4, 0, 0, 4); g.quadraticCurveTo(-4, 0, 0, -5); g.fill(); g.stroke(); }
      else if (kind === 'diamond') { g.fillStyle = col; g.beginPath(); g.moveTo(0, -4); g.lineTo(4, 0); g.lineTo(0, 4); g.lineTo(-4, 0); g.closePath(); g.fill(); g.stroke(); }
      else { g.fillStyle = col; g.beginPath(); g.arc(0, 0, kind === 'big' ? 4 : 2.2, 0, TAU); g.fill(); g.stroke(); }
      g.restore();
    };
    for (const pr of run.props) {
      const k = Math.floor(pr.z) * L.W + Math.floor(pr.x); if (!run.explored[k]) continue;
      if (pr.kind === 'chest' && !pr.done) icon(pr.x, pr.z, 'chest', pr.tier === 'gold' ? '#ffe070' : pr.tier === 'cursed' ? '#c070ff' : '#e0a040');
      else if (pr.kind === 'shrine') icon(pr.x, pr.z, 'flame', pr.lit ? '#ffb040' : '#8090b0');
      else if (pr.kind === 'portal') icon(pr.x, pr.z, 'portal', run.portalOpen() ? '#80e0ff' : '#607080');
      else if ((pr.kind === 'cage' || pr.kind === 'pillar') && !pr.done) icon(pr.x, pr.z, 'diamond', '#ffffff');
    }
    for (const e of run.entities) {
      if (!e.alive || e === p) continue;
      if (e.team === TEAM.ENEMY && Math.hypot(e.x - cx, e.z - cz) < R * 1.1) icon(e.x, e.z, e.boss ? 'big' : 'dot', e.boss ? '#ff3030' : e.elite ? '#c060ff' : '#e85040');
      else if (e.team === TEAM.HERO) icon(e.x, e.z, 'dot', '#70ff90');
    }
    // Zielmarker: am Rand festgeklemmt, pulsierend
    if (run.questMarkers) for (const m of run.questMarkers()) {
      let [x, y] = toMM(m[0], m[1]); const dx = x - half, dy = y - half, d = Math.hypot(dx, dy), lim = half - 9;
      const edge = d > lim; if (edge) { x = half + dx / d * lim; y = half + dy / d * lim; }
      const pul = 1 + 0.2 * Math.sin(G.time * 5);
      g.save(); g.translate(x, y); g.fillStyle = m[2] || '#ffe060'; g.strokeStyle = '#120c06'; g.lineWidth = 2;
      if (edge) { g.rotate(Math.atan2(dy, dx) + Math.PI / 2); g.beginPath(); g.moveTo(0, -7 * pul); g.lineTo(5 * pul, 3); g.lineTo(-5 * pul, 3); g.closePath(); }
      else { g.beginPath(); g.moveTo(0, -6 * pul); g.lineTo(4.5 * pul, 0); g.lineTo(0, 6 * pul); g.lineTo(-4.5 * pul, 0); g.closePath(); }
      g.fill(); g.stroke(); g.restore();
    }
    // Spielerpfeil mit Blickkegel
    g.save(); g.translate(half, half); g.rotate(-(p.yaw - rot) + Math.PI);
    const grd = g.createRadialGradient(0, 0, 2, 0, 0, 30); grd.addColorStop(0, '#fff6d855'); grd.addColorStop(1, '#fff6d800');
    g.fillStyle = grd; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 30, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.strokeStyle = '#120c06'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath(); g.stroke(); g.fill();
    g.restore();
    // Innenschatten
    const vg = g.createRadialGradient(half, half, half * 0.6, half, half, half); vg.addColorStop(0, '#0000'); vg.addColorStop(1, '#000a');
    g.fillStyle = vg; g.beginPath(); g.arc(half, half, half, 0, TAU); g.fill();
    // Nordmarker dreht mit
    $('#minimap .mm-n').setAttribute('transform', `rotate(${(-rot * 180 / Math.PI + 180).toFixed(1)} 100 100)`);
  },
};
