// UI-Kern: Ebenen, schwebende Texte, Meldungen, Bildschirm-Stapel, Tooltips, Dialoge, Kino-Elemente, Item-Symbole.

const UI = {
  root: null, floats: [], labels: [], screens: {}, stack: [], tipEl: null, dlg: null,
  init() {
    const r = this.root = document.getElementById('ui');
    r.innerHTML = `
      <div id="hud" class="hidden"></div>
      <div id="floats"></div>
      <div id="labels"></div>
      <div id="lootfeed"></div>
      <div id="toasts"></div>
      <div id="prompt" class="hidden"></div>
      <div id="letterbox"><div class="bar t"></div><div class="bar b"></div></div>
      <div id="titlecard"><div class="k"></div><div class="n"></div><div class="s"></div></div>
      <div id="subs"></div>
      <div id="skiphint" class="hidden">Halten: <span class="key">Leertaste</span> überspringen</div>
      <div id="screens"></div>
      <div id="loading" class="hidden"></div>
      <div id="fade"></div>
      <div id="tip" class="hidden"></div>`;
    this.floatEl = $('#floats'); this.labelEl = $('#labels'); this.toastEl = $('#toasts'); this.promptEl = $('#prompt'); this.fadeEl = $('#fade');
    this.tipEl = $('#tip'); this.screenEl = $('#screens'); this.lootEl = $('#lootfeed');
    window.addEventListener('mousemove', (e) => { if (!this.tipEl.classList.contains('hidden')) this.placeTip(e.clientX, e.clientY); });
    HUD.init();
  },
  // ---- schwebende Texte ----
  floatText(x, y, z, text, col = '#fff', scale = 1) {
    if (this.floats.length > 70) { const o = this.floats.shift(); o.el.remove(); }
    const el = document.createElement('div'); el.className = 'ft'; el.textContent = text; el.style.color = col;
    this.floatEl.appendChild(el);
    this.floats.push({ el, x, y, z, t: 0, life: 1.0, scale, vx: rnd.range(-0.4, 0.4) });
  },
  updateFloats(dt) {
    const cam = G.cam, w = window.innerWidth, h = window.innerHeight;
    for (const f of this.floats) {
      f.t += dt; f.y += dt * (1.2 - f.t); f.x += f.vx * dt;
      const p = cam.project(f.x, f.y, f.z, w, h);
      if (!p || f.t > f.life) { f.el.style.opacity = 0; continue; }
      const sc = f.scale * (f.t < 0.1 ? 0.6 + f.t * 6 : 1) * clamp(12 / p[2], 0.55, 1.4);
      f.el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-50%) scale(${sc})`;
      f.el.style.opacity = f.t > f.life * 0.6 ? 1 - (f.t - f.life * 0.6) / (f.life * 0.4) : 1;
    }
    const keep = [];
    for (const f of this.floats) { if (f.t > f.life) f.el.remove(); else keep.push(f); }
    this.floats = keep;
  },
  // ---- Namensschilder / Gegner-Leisten (pro Frame neu) ----
  labelPool: [], labelUsed: 0,
  beginLabels() { this.labelUsed = 0; },
  _label() { let el = this.labelPool[this.labelUsed]; if (!el) { el = document.createElement('div'); this.labelEl.appendChild(el); this.labelPool.push(el); } this.labelUsed++; el.style.display = ''; return el; },
  endLabels() { for (let i = this.labelUsed; i < this.labelPool.length; i++) this.labelPool[i].style.display = 'none'; },
  worldLabel(ent, name, title, mark) {
    const p = G.cam.project(ent.x, ent.y + ent.height + 0.55, ent.z, window.innerWidth, window.innerHeight); if (!p) return;
    const el = this._label(); el.className = 'wl';
    const html = (mark ? `<span class="mark">${mark}</span>` : '') + `<b>${name}</b>` + (title ? `<i>${title}</i>` : '');
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
    el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
  },
  enemyBar(e) {
    const p = G.cam.project(e.x, e.y + e.height + 0.35, e.z, window.innerWidth, window.innerHeight); if (!p || p[2] > 30) return;
    const el = this._label(); el.className = 'ehp' + (e.elite ? ' elite' : '');
    if (!el.firstChild) el.innerHTML = '<div></div>';
    el.firstChild.style.width = (clamp(e.hp / e.maxHp, 0, 1) * 100) + '%';
    el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,0)`;
    if (e.elite) {
      const n = this._label(); n.className = 'ehp-name';
      const txt = e.type.name + ' · ' + e.affixes.map((a) => AFFIXES[a].name).join(', ');
      if (n.textContent !== txt) n.textContent = txt;
      n.style.transform = `translate(${p[0]}px,${p[1] - 2}px) translate(-50%,-100%)`;
    }
  },
  // ---- Meldungen ----
  toast(text, type = '') {
    const el = document.createElement('div'); el.className = 'toast ' + type; el.textContent = text;
    this.toastEl.appendChild(el);
    while (this.toastEl.children.length > 4) this.toastEl.firstChild.remove();
    setTimeout(() => { el.style.transition = 'opacity .4s'; el.style.opacity = 0; setTimeout(() => el.remove(), 450); }, 2600);
  },
  lootFeed(it) {
    const el = document.createElement('div'); el.className = 'lf';
    el.style.borderLeftColor = RARITY[it.rarity].col;
    const im = document.createElement('img'); im.src = ICON.get(it); el.appendChild(im);
    const s = document.createElement('span'); s.textContent = itemName(it); s.style.color = RARITY[it.rarity].col; el.appendChild(s);
    this.lootEl.appendChild(el);
    while (this.lootEl.children.length > 6) this.lootEl.firstChild.remove();
    setTimeout(() => { el.style.transition = 'opacity .5s'; el.style.opacity = 0; setTimeout(() => el.remove(), 550); }, 4500);
  },
  setPrompt(text) {
    if (!text) { this.promptEl.classList.add('hidden'); return; }
    const key = INPUT.usingPad ? 'Y' : 'E';
    const html = `<span class="key">${key}</span>${text}`;
    if (this.promptEl._h !== html) { this.promptEl.innerHTML = html; this.promptEl._h = html; }
    this.promptEl.classList.remove('hidden');
  },
  // ---- Überblendung ----
  fadeTo(a, dur = 0.5) { return new Promise((res) => { this.fadeEl.style.transition = `opacity ${dur}s`; this.fadeEl.style.opacity = a; setTimeout(res, dur * 1000 + 30); }); },
  fadeSet(a) { this.fadeEl.style.transition = 'none'; this.fadeEl.style.opacity = a; },
  letterbox(on) { $('#letterbox').classList.toggle('on', !!on); },
  subtitle(who, text) {
    const el = $('#subs');
    if (!text) { el.classList.remove('on'); return; }
    el.innerHTML = (who ? `<span class="who">${who}</span>` : '') + text;
    el.classList.add('on');
  },
  titleCard(k, n, s) {
    const el = $('#titlecard');
    if (!n) { el.classList.remove('on'); return; }
    $('.k', el).textContent = k || ''; $('.n', el).textContent = n; $('.s', el).textContent = s || '';
    el.classList.add('on');
  },
  // ---- Bildschirme ----
  reg(id, def) { this.screens[id] = def; },
  open(id, data) {
    const def = this.screens[id]; if (!def) { console.warn('Bildschirm fehlt', id); return; }
    const el = document.createElement('div'); el.className = 'screen' + (def.dim === false ? '' : ' dim');
    this.screenEl.appendChild(el);
    const inst = { id, def, el, data };
    this.stack.push(inst);
    def.build && def.build(el, data, inst);
    AUDIO.play('uiOpen', 0.5);
    this.syncBlock();
    return inst;
  },
  close(id) {
    const i = id ? this.stack.findIndex((s) => s.id === id) : this.stack.length - 1;
    if (i < 0) return;
    const inst = this.stack[i];
    inst.def.close && inst.def.close(inst);
    inst.el.remove(); this.stack.splice(i, 1);
    this.hideTip();
    AUDIO.play('uiClose', 0.4);
    this.syncBlock();
  },
  closeAll() { while (this.stack.length) this.close(); },
  top() { return this.stack[this.stack.length - 1] || null; },
  isOpen(id) { return this.stack.some((s) => s.id === id); },
  syncBlock() {
    const blocking = this.stack.some((s) => s.def.pause !== false);
    G.uiBlock = blocking || !!this.dlg;
    INPUT.setWantLock(!G.uiBlock && (G.mode === 'level' || G.mode === 'hub') && G.camCtl && G.camCtl.mode === 'third' && !G.cutscene);
    document.body.classList.toggle('playing', !G.uiBlock && (G.mode === 'level' || G.mode === 'hub') && !G.cutscene);
  },
  updateScreens(dt) { const t = this.top(); if (t && t.def.update) t.def.update(dt, t); },
  // ---- Tooltip ----
  showTip(html, x, y) { this.tipEl.innerHTML = html; this.tipEl.classList.remove('hidden'); this.placeTip(x, y); },
  placeTip(x, y) { const r = this.tipEl.getBoundingClientRect(); let px = x + 18, py = y + 14; if (px + r.width > innerWidth - 8) px = x - r.width - 18; if (py + r.height > innerHeight - 8) py = innerHeight - r.height - 8; this.tipEl.style.left = px + 'px'; this.tipEl.style.top = Math.max(8, py) + 'px'; },
  hideTip() { this.tipEl.classList.add('hidden'); },
  itemTipHTML(it, cmp) {
    const R0 = RARITY[it.rarity], st = itemStats(it);
    let h = `<div class="tn" style="color:${R0.col}">${itemName(it)}</div><div class="tr" style="color:${R0.col}">${R0.name} · ${KIND_NAME[it.kind]}${it.rift ? ' · <span style="color:#ff80e0">Rissgeschmiedet</span>' : ''}</div>`;
    if (it.kind !== 'talisman' && it.kind !== 'book') h += `<div class="tl">Macht <b class="gold">${itemPower(it)}</b>${it.upg ? ` <span class="muted">(+${it.upg})</span>` : ''}</div>`;
    if (it.kind === 'melee' || it.kind === 'ranged') {
      const b = itemBase(it), fam = it.kind === 'melee' ? MELEE_FAM[b.fam] : null;
      h += `<div class="tl">Schaden <b>${Math.round(st.dmg)}</b>${cmp ? cmpTxt(st.dmg, itemStats(cmp).dmg) : ''}${fam ? ` · ${fam.name}` : ''}</div>`;
      if (it.kind === 'melee') h += `<div class="tl muted">Tempo ${b.speed >= 1.15 ? 'schnell' : b.speed <= 0.85 ? 'langsam' : 'mittel'} · Reichweite ${b.range >= 2.8 ? 'groß' : b.range <= 2 ? 'kurz' : 'mittel'}</div>`;
      else h += `<div class="tl muted">${b.charge > 0.7 ? 'Lange Spannzeit' : b.charge === 0 ? 'Nachladen' : 'Kurze Spannzeit'}${b.pierce ? ' · durchbohrend' : ''}${b.shots > 1 ? ' · ' + b.shots + ' Geschosse' : ''}</div>`;
    } else if (ARMOR_KINDS.includes(it.kind)) {
      h += `<div class="tl">Rüstung <b>${st.armor}</b>${cmp ? cmpTxt(st.armor, itemStats(cmp).armor) : ''} · Leben <b>+${st.hp}</b></div>`;
      const set = DB.sets[it.ref];
      if (set) { h += `<div class="tl muted">Set: ${set.name}</div>`; for (const n of [2, 4]) { const b = set['bonus' + n]; if (b) { const have = G.stats && G.stats.sets[set.id] >= n; h += `<div class="tl" style="color:${have ? '#9f9' : '#888'}">(${n}) ${b.desc}</div>`; } } }
    } else if (it.kind === 'artifact') {
      const b = itemBase(it);
      h += `<div class="tl">Stufe ${ROMAN[(it.tier || 1) - 1]} · Kosten <b style="color:#9ff">${b.cost}</b> Essenz · Abklingzeit <b>${b.cd}s</b></div><div class="tl">${b.desc}</div>`;
    } else if (it.kind === 'talisman') {
      const b = itemBase(it); h += `<div class="tl">Stufe ${ROMAN[(it.tier || 1) - 1]}</div><div class="tl">${b.desc.replace('{v}', fmtVal(talismanValue(it)))}</div>`;
    } else if (it.kind === 'book') {
      const b = itemBase(it); h += `<div class="tl">Für: ${b.gear === 'melee' ? 'Nahkampfwaffen' : b.gear === 'ranged' ? 'Fernkampfwaffen' : 'Rüstungsteile'}</div><div class="tl ench">${b.desc.replace('{v}', fmtVal(b.tiers[0]))}</div><div class="tl muted">Beim Runenschmied einsetzbar.</div>`;
    }
    for (const f of fixedEffects(it)) h += `<div class="tl fx fixed">★ ${effectText({ id: f.e, v: f.v })}</div>`;
    for (const e of it.effects) h += `<div class="tl fx">◆ ${effectText(e)}</div>`;
    for (const en of it.enchants) h += `<div class="tl ench">✧ ${enchantText(en)}</div>`;
    if ((it.kind === 'melee' || it.kind === 'ranged' || ARMOR_KINDS.includes(it.kind)) && it.enchants.length < (it.enchSlots || 1)) h += `<div class="tl muted">○ Freier Runenplatz (${(it.enchSlots || 1) - it.enchants.length})</div>`;
    const d = itemDesc(it); if (d && it.kind !== 'artifact' && it.kind !== 'talisman' && it.kind !== 'book') h += `<div class="desc">„${d}“</div>`;
    const sv = itemSalvage(it); h += `<div class="tl muted" style="margin-top:6px">Zerlegen: ${sv.gold} Gold${sv.shards ? ', ' + sv.shards + ' Splitter' : ''}</div>`;
    return h;
    function cmpTxt(a, b) { const d = Math.round(a - b); return d === 0 ? '' : ` <span style="color:${d > 0 ? '#7f7' : '#f77'}">(${d > 0 ? '+' : ''}${d})</span>`; }
  },
  // ---- Dialog ----
  dialog(who, text, opts = []) {
    return new Promise((res) => {
      this.closeDialog();
      const el = document.createElement('div'); el.id = 'dialog'; el.className = 'panel';
      el.innerHTML = `<div class="who">${who}</div><div class="txt"></div><div class="opts"></div>`;
      const txt = $('.txt', el), op = $('.opts', el);
      let i = 0; const full = text;
      const typer = setInterval(() => { i += 2; txt.textContent = full.slice(0, i); if (i >= full.length) { clearInterval(typer); } }, 16);
      const finish = (v) => { clearInterval(typer); this.closeDialog(); res(v); };
      if (!opts.length) opts = [{ t: 'Weiter', v: null }];
      opts.forEach((o, k) => { const b = document.createElement('button'); b.className = 'btn' + (o.primary ? ' primary' : ''); b.textContent = (k + 1) + '. ' + o.t; b.onclick = () => { AUDIO.play('uiClick', 0.5); finish(o.v); }; op.appendChild(b); });
      el._keys = (e) => { const n = parseInt(e.key, 10); if (n >= 1 && n <= opts.length) finish(opts[n - 1].v); else if (e.code === 'Escape') finish(null); else if ((e.code === 'Enter' || e.code === 'KeyE') && opts.length === 1) finish(opts[0].v); };
      window.addEventListener('keydown', el._keys);
      this.root.appendChild(el); this.dlg = el; this.syncBlock(); INPUT.exitLock();
    });
  },
  closeDialog() { if (this.dlg) { window.removeEventListener('keydown', this.dlg._keys); this.dlg.remove(); this.dlg = null; this.syncBlock(); } },
  showLore(title, text) { return this.dialog(title, text, [{ t: 'Schließen', v: null }]); },
  confirm(title, text) { return this.dialog(title, text, [{ t: 'Ja', v: true, primary: true }, { t: 'Nein', v: false }]); },
  update(dt) {
    this.updateFloats(dt);
    this.updateScreens(dt);
  },
};

// ---------- Item-Symbole (Pixelkunst, zur Laufzeit gemalt) ----------
const ICON = {
  cache: {},
  get(it) {
    const b = itemBase(it) || {};
    const key = it.kind + ':' + it.ref + ':' + it.rarity;
    if (this.cache[key]) return this.cache[key];
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d');
    const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    const line = (x0, y0, x1, y1, col) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) px(Math.round(lerp(x0, x1, i / n)), Math.round(lerp(y0, y1, i / n)), col); };
    const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const col = b.col || {};
    const metal = col.metal || '#d8dee6', wood = col.wood || '#8a5a34', acc = col.acc || '#e0b040', glow = col.glow || metal;
    const dark = '#1a1410';
    const outline = () => { const d = g.getImageData(0, 0, 16, 16); const o = g.createImageData(16, 16); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = (y * 16 + x) * 4; if (d.data[i + 3]) { o.data.set(d.data.slice(i, i + 4), i); continue; } let n = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < 16 && yy < 16 && d.data[(yy * 16 + xx) * 4 + 3]) n = true; } if (n) { o.data[i] = 16; o.data[i + 1] = 12; o.data[i + 2] = 8; o.data[i + 3] = 255; } } g.putImageData(o, 0, 0); };
    const model = b.model || '';
    const P = { px, line, rect, col, metal, wood, acc, glow, dark, g, b };
    const custom = (it.kind === 'melee' || it.kind === 'ranged') ? ICON_PAINT[model] : it.kind === 'artifact' ? ICON_PAINT['art:' + (b.icon || '')] : it.kind === 'talisman' ? ICON_PAINT['tal:' + (b.icon || '')] : null;
    if (custom) custom(P);
    else if (it.kind === 'melee') {
      switch (model) {
        case 'axt': line(4, 13, 10, 3, wood); rect(9, 2, 4, 5, metal); px(13, 3, metal); px(13, 4, metal); px(8, 3, dark); break;
        case 'hammer': line(4, 13, 9, 5, wood); rect(7, 1, 6, 5, metal); rect(8, 2, 4, 1, acc); break;
        case 'dolche': line(3, 12, 8, 7, metal); line(3, 13, 2, 14, wood); px(4, 11, acc); line(8, 12, 13, 7, metal); line(8, 13, 7, 14, wood); px(9, 11, acc); break;
        case 'speer': line(2, 14, 11, 5, wood); line(11, 5, 14, 2, metal); px(12, 3, metal); px(13, 4, metal); px(10, 6, acc); break;
        case 'sense': line(4, 14, 9, 2, wood); line(9, 2, 14, 4, metal); line(9, 3, 13, 5, metal); px(14, 5, metal); break;
        case 'stab': line(4, 14, 10, 4, wood); rect(10, 1, 4, 4, glow); px(11, 2, '#ffffff'); break;
        case 'klauen': for (let k = 0; k < 3; k++) line(4 + k * 2, 13, 8 + k * 2, 3, metal); rect(3, 12, 8, 3, '#6a5a4a'); break;
        case 'keule': line(4, 13, 8, 7, wood); rect(7, 3, 5, 5, wood); px(8, 4, '#a07040'); break;
        default: line(3, 13, 12, 4, metal); line(4, 13, 13, 4, metal); px(13, 3, metal); line(2, 10, 6, 14, acc); line(1, 15, 3, 13, wood); px(12, 5, '#ffffff');
      }
    } else if (it.kind === 'ranged') {
      if (model === 'armbrust') { rect(3, 7, 10, 2, wood); line(4, 3, 12, 3, metal); line(4, 3, 4, 7, metal); line(12, 3, 12, 7, metal); line(8, 9, 8, 13, wood); line(4, 5, 12, 5, '#eeeeee'); }
      else { for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI; px(Math.round(10 - Math.sin(a) * 5), 2 + k + (k > 5 ? 1 : 0), wood); } line(10, 2, 10, 14, '#eeeeee'); line(3, 8, 12, 8, '#c8b8a0'); px(13, 8, metal); px(2, 7, '#e05050'); px(2, 9, '#e05050'); px(model === 'langbogen' ? 5 : 6, 8, acc); }
    } else if (ARMOR_KINDS.includes(it.kind)) {
      const L = (b.look && b.look[it.kind]) || {};
      const c1 = L.col || L.shirt || L.pants || L.shoes || '#888888', c2 = L.col2 || L.shoulders || L.crest || L.belt || acc;
      if (it.kind === 'helm') { rect(4, 4, 8, 7, c1); rect(5, 9, 6, 2, dark); rect(4, 3, 8, 1, c2); if (L.style === 'hat') { rect(2, 10, 12, 2, c1); rect(5, 2, 6, 8, c1); } if (L.style === 'horns') { rect(2, 2, 2, 4, '#e8e0d0'); rect(12, 2, 2, 4, '#e8e0d0'); } if (L.style === 'crown') { for (let k = 4; k < 12; k += 2) px(k, 2, c1); } }
      else if (it.kind === 'chest') { rect(4, 3, 8, 10, c1); rect(2, 3, 3, 4, c2); rect(11, 3, 3, 4, c2); rect(6, 3, 4, 2, dark); rect(4, 11, 8, 1, L.belt || '#5a3a20'); }
      else if (it.kind === 'legs') { rect(4, 3, 8, 3, c1); rect(4, 6, 3, 8, c1); rect(9, 6, 3, 8, c1); rect(4, 3, 8, 1, L.belt || '#5a3a20'); }
      else { rect(3, 8, 4, 6, c1); rect(9, 8, 4, 6, c1); rect(2, 12, 5, 2, c1); rect(9, 12, 5, 2, c1); rect(3, 8, 4, 1, c2); rect(9, 8, 4, 1, c2); }
    } else if (it.kind === 'artifact') {
      const ac = b.col || '#ffffff', icon = b.icon || 'orb';
      switch (icon) {
        case 'pouch': rect(4, 6, 8, 7, '#8a5a34'); rect(6, 4, 4, 2, '#6a4024'); rect(5, 8, 6, 3, ac); break;
        case 'horn': line(3, 11, 12, 4, ac); line(3, 12, 12, 5, ac); rect(11, 3, 3, 3, ac); px(3, 11, '#e0d0b0'); break;
        case 'totem': rect(6, 3, 4, 11, '#8a6a44'); rect(5, 4, 6, 3, ac); px(6, 5, dark); px(9, 5, dark); rect(4, 13, 8, 2, '#5a4a3a'); break;
        case 'quiver': rect(5, 3, 6, 11, '#7a4a2a'); line(6, 1, 6, 4, ac); line(8, 1, 8, 4, ac); line(10, 1, 10, 4, ac); break;
        case 'banner': line(4, 2, 4, 14, '#6a4a2a'); rect(5, 2, 7, 6, ac); px(8, 4, '#fff'); break;
        case 'bracelet': for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; px(Math.round(8 + Math.cos(a) * 4), Math.round(8 + Math.sin(a) * 3), ac); } px(8, 5, '#fff'); break;
        case 'mushroom': rect(4, 4, 8, 4, ac); rect(7, 8, 2, 5, '#e8e0d0'); px(6, 5, '#fff'); px(9, 6, '#fff'); break;
        case 'instrument': rect(6, 6, 5, 7, '#a07040'); line(8, 2, 8, 6, '#6a4a2a'); px(8, 9, dark); line(9, 3, 12, 3, ac); break;
        case 'scepter': line(4, 13, 10, 5, '#8a6a44'); rect(10, 2, 4, 4, ac); px(11, 3, '#fff'); break;
        case 'mine': rect(4, 7, 8, 6, '#555'); rect(6, 5, 4, 2, ac); px(8, 4, '#ff4'); break;
        case 'lantern': rect(5, 4, 6, 9, '#5a5a6a'); rect(6, 5, 4, 7, ac); rect(7, 2, 2, 2, '#5a5a6a'); break;
        case 'feather': line(4, 13, 11, 3, ac); line(5, 12, 11, 5, ac); px(4, 14, '#fff'); break;
        case 'stone': rect(4, 4, 8, 8, '#6a6a7a'); rect(6, 6, 4, 4, ac); break;
        case 'beacon': rect(5, 9, 6, 5, '#4a4a5a'); rect(6, 3, 4, 6, ac); px(7, 2, '#fff'); break;
        default: for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 5.5) px(x, y, d < 2 ? '#ffffff' : ac); }
      }
    } else if (it.kind === 'talisman') {
      const tc = b.col || '#ffd060';
      line(4, 1, 8, 6, '#c8b070'); line(12, 1, 8, 6, '#c8b070'); rect(5, 6, 6, 7, tc); rect(6, 7, 4, 5, '#ffffff55'); px(8, 9, '#ffffff');
    } else if (it.kind === 'book') {
      rect(3, 3, 10, 11, '#6a3a8a'); rect(4, 4, 8, 9, '#8a5aaa'); rect(12, 3, 1, 11, '#e8e0d0'); px(7, 7, '#ffd0ff'); px(8, 8, '#ffd0ff'); px(7, 9, '#ffd0ff');
    }
    outline();
    // hochskalieren
    const big = document.createElement('canvas'); big.width = big.height = 64;
    const bg = big.getContext('2d'); bg.imageSmoothingEnabled = false; bg.drawImage(c, 0, 0, 64, 64);
    const url = big.toDataURL();
    this.cache[key] = url;
    return url;
  },
  // Platzhalter-Symbole für leere Slots
  slot(kind) {
    const key = 'slot:' + kind; if (this.cache[key]) return this.cache[key];
    const fake = { kind, ref: Object.keys(kind === 'melee' ? DB.melee : kind === 'ranged' ? DB.ranged : kind === 'artifact' ? DB.artifacts : kind === 'talisman' ? DB.talismans : DB.sets)[0], rarity: 0, effects: [], enchants: [] };
    const url = this.get(fake); this.cache[key] = url; return url;
  },
};

// Gemeinsamer Item-Slot (für Inventar, Händler, Ergebnisse)
function itemSlot(it, o = {}) {
  const s = document.createElement('div'); s.className = 'slot r' + it.rarity + (it.rift ? ' rift' : '') + (o.sel ? ' sel' : '');
  const im = document.createElement('img'); im.src = ICON.get(it); s.appendChild(im);
  if (it.kind !== 'talisman' && it.kind !== 'book') { const l = document.createElement('span'); l.className = 'lvl'; l.textContent = it.kind === 'artifact' ? ROMAN[(it.tier || 1) - 1] : itemPower(it); s.appendChild(l); }
  else if (it.kind === 'talisman') { const l = document.createElement('span'); l.className = 'lvl'; l.textContent = ROMAN[(it.tier || 1) - 1]; s.appendChild(l); }
  if (it.isNew && o.showNew !== false) { const n = document.createElement('span'); n.className = 'new'; s.appendChild(n); }
  if (o.equipped) { const e = document.createElement('span'); e.className = 'eq'; e.textContent = 'E'; s.appendChild(e); }
  s.onmouseenter = (ev) => { AUDIO.play('uiHover', 0.25); const cmp = o.compare !== false ? equippedFor(it) : null; UI.showTip(UI.itemTipHTML(it, cmp && cmp !== it ? cmp : null), ev.clientX, ev.clientY); };
  s.onmouseleave = () => UI.hideTip();
  if (o.onClick) s.onclick = () => { AUDIO.play('uiClick', 0.4); o.onClick(it); };
  if (o.onDbl) s.ondblclick = () => o.onDbl(it);
  return s;
}
function equippedFor(it) {
  const eq = G.profile && G.profile.equip; if (!eq) return null;
  if (SLOT_KINDS.includes(it.kind)) return eq[it.kind];
  return null;
}
