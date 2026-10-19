// Menüs: Pause, Einstellungen, Steuerung, Mitwirkende, Ergebnis, Niederlage (+ gemeinsame Menü-Bausteine).

// Blockschrift-Logo (eigene 5x7-Pixelschrift)
const PIXFONT = {
  A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01110100011000010000100001000101110', D: '11110100011000110001100011000111110',
  E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', G: '01110100011000010111100011000101111', H: '10001100011000111111100011000110001',
  I: '01110001000010000100001000010001110', L: '10000100001000010000100001000011111', M: '10001110111010110101100011000110001', N: '10001110011010110011100011000110001',
  O: '01110100011000110001100011000101110', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100',
  U: '10001100011000110001100011000101110', ' ': '00000000000000000000000000000000000',
};
function drawPixelLogo(text, scale = 8, opts = {}) {
  const chars = text.split('');
  const w = chars.length * 6 * scale, h = 9 * scale;
  const c = document.createElement('canvas'); c.width = w + scale * 2; c.height = h + scale * 2;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, scale, 0, h);
  (opts.grad || [[0, '#fff2c0'], [0.5, '#ffc84a'], [1, '#c8741c']]).forEach(([k, col]) => grad.addColorStop(k, col));
  const pass = (ox, oy, fill) => { chars.forEach((ch, i) => { const pat = PIXFONT[ch] || PIXFONT[' ']; for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (pat[y * 5 + x] === '1') { g.fillStyle = fill; g.fillRect(scale + (i * 6 + x) * scale + ox, scale + y * scale + oy, scale, scale); } }); };
  pass(scale * 0.5, scale * 0.9, '#2a1406'); pass(-scale * 0.25, 0, '#3a1d08'); pass(scale * 0.25, 0, '#3a1d08');
  pass(0, 0, grad);
  chars.forEach((ch, i) => { const pat = PIXFONT[ch] || ''; for (let y = 0; y < 2; y++) for (let x = 0; x < 5; x++) if (pat[y * 5 + x] === '1' && (x + y + i) % 3 === 0) { g.fillStyle = '#ffffffaa'; g.fillRect(scale + (i * 6 + x) * scale, scale + y * scale, scale * 0.5, scale * 0.5); } });
  return c;
}

// Ältere Schnittstelle (einfache Knöpfe in .menu)
function menuButtons(el, items) {
  const box = el.querySelector('.menu') || el;
  items.forEach((it) => {
    const b = document.createElement('button'); b.className = 'btn' + (it.cls ? ' ' + it.cls : ''); b.textContent = it.t; if (it.disabled) b.disabled = true;
    b.onmouseenter = () => AUDIO.play('uiHover', 0.4);
    b.onclick = () => { AUDIO.init(); AUDIO.play('uiClick', 0.6); it.fn(); };
    box.appendChild(b);
  });
}

// ---------- Gemeinsame Bausteine ----------
const MN_ICONS = {
  play: '<path d="M8 5l12 7-12 7z" fill="currentColor"/>',
  bag: '<path d="M8 8V6a4 4 0 018 0v2h3l-1 13H6L5 8zm2 0h4V6a2 2 0 00-4 0z" fill="currentColor"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zm6 0v12m6-10v12" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>',
  gear: '<path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zm8.6 5.2l2-1.6-2-3.4-2.4.8a7.5 7.5 0 00-1.8-1L16 6h-4l-.4 2.5c-.6.2-1.2.6-1.8 1l-2.4-.8-2 3.4 2 1.6a7 7 0 000 2l-2 1.6 2 3.4 2.4-.8c.6.4 1.2.8 1.8 1L12 22h4l.4-2.5c.6-.2 1.2-.6 1.8-1l2.4.8 2-3.4-2-1.6a7 7 0 000-2z" transform="translate(-2 -2)" fill="currentColor"/>',
  keys: '<path d="M3 7h18v10H3zM6 10h2M10 10h2M14 10h2M18 10h0M7 14h10" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
  save: '<path d="M5 3h11l4 4v14H5zM8 3v6h8V3M8 21v-7h9v7" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>',
  load: '<path d="M4 6h6l2 2h8v12H4zM12 11v6m-3-3l3 3 3-3" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>',
  flag: '<path d="M6 21V4m0 1h11l-2 4 2 4H6" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>',
  home: '<path d="M3 11l9-7 9 7M6 9v11h12V9" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>',
  back: '<path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  retry: '<path d="M19 12a7 7 0 11-2.1-5M19 4v4h-4" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  next: '<path d="M5 5l7 7-7 7M12 5l7 7-7 7" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  reset: '<path d="M4 12a8 8 0 108-8M4 4v6h6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  scroll: '<path d="M6 4h11a2 2 0 012 2v12a2 2 0 01-2 2H7m-1-16a2 2 0 00-2 2v1h4V6a2 2 0 00-2-2zM8 9h7M8 13h7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
};
const mnIcon = (k) => `<svg viewBox="0 0 24 24">${MN_ICONS[k] || ''}</svg>`;

// Rahmen mit Kopfzeile. Rückgabe: { panel, body, foot }
function mnFrame(el, o = {}) {
  el.classList.add('mn-screen');
  el.innerHTML = `<div class="mn-panel ${o.cls || ''}" style="${o.width ? 'width:' + o.width : ''}">
    <i class="mn-corner tl"></i><i class="mn-corner tr"></i><i class="mn-corner bl"></i><i class="mn-corner br"></i>
    <div class="mn-head">${o.kicker ? `<div class="mn-kicker">${o.kicker}</div>` : ''}<div class="mn-title">${o.title || ''}</div><div class="mn-rule"><i></i></div></div>
    <div class="mn-body"></div><div class="mn-foot"></div></div>`;
  return { panel: $('.mn-panel', el), body: $('.mn-body', el), foot: $('.mn-foot', el) };
}
// Großer Menüknopf mit Symbol, Titel und Unterzeile
function mnButton(it) {
  const b = document.createElement('button');
  b.className = 'mn-btn' + (it.cls ? ' ' + it.cls : ''); b.disabled = !!it.disabled;
  b.innerHTML = `<i class="mn-ic">${mnIcon(it.ic || 'play')}</i><span class="mn-t">${it.t}${it.sub ? `<small>${it.sub}</small>` : ''}</span>${it.key ? `<kbd>${it.key}</kbd>` : ''}`;
  b.onmouseenter = () => { if (!b.disabled) AUDIO.play('uiHover', 0.35); };
  b.onclick = () => { if (b.disabled) return; AUDIO.init(); AUDIO.play('uiClick', 0.6); it.fn(); };
  return b;
}
// Tastatur-/Gamepad-Navigation für Knopflisten (inst.btns, inst.sel)
const MN_NAV = {
  attach(inst, btns, sel = 0) { inst.btns = btns; inst.sel = sel; btns.forEach((b, i) => b.addEventListener('mouseenter', () => { inst.sel = i; MN_NAV.mark(inst); })); MN_NAV.mark(inst); },
  mark(inst) { inst.btns.forEach((b, i) => b.classList.toggle('sel', i === inst.sel)); },
  key(k, inst) {
    if (!inst.btns || !inst.btns.length) return false;
    const n = inst.btns.length; let d = 0;
    if (k === 'ArrowDown' || k === 'KeyS' || k === 'Pad13') d = 1; else if (k === 'ArrowUp' || k === 'KeyW' || k === 'Pad12') d = -1;
    if (d) { let i = inst.sel; for (let s = 0; s < n; s++) { i = (i + d + n) % n; if (!inst.btns[i].disabled) break; } inst.sel = i; MN_NAV.mark(inst); AUDIO.play('uiHover', 0.35); return true; }
    if (k === 'Enter' || k === 'Space' || k === 'Pad0') { const b = inst.btns[inst.sel]; if (b && !b.disabled) b.click(); return true; }
    return false;
  },
};
// Zahl hochzählen (Ergebnisbildschirm)
function mnCount(el, to, dur = 0.9, fmtFn = fmt, delay = 0) {
  const t0 = performance.now() + delay * 1000;
  const step = (now) => { const k = clamp((now - t0) / (dur * 1000), 0, 1); el.textContent = fmtFn(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
  el.textContent = fmtFn(0); requestAnimationFrame(step);
}

// ---------- Pause ----------
UI.reg('pause', {
  build(el, data, inst) {
    const run = G.run, prof = G.profile, inLevel = G.mode === 'level' && run;
    el.classList.add('mn-pause');
    el.innerHTML = `<div class="mn-pause-bg"></div>
      <div class="mn-pause-l"><div class="mn-big">Pause</div><div class="mn-big-sub">${inLevel ? run.spec.name : 'Lichtwacht'}</div><div class="mn-list"></div>
        <div class="mn-hint"><kbd>↑</kbd><kbd>↓</kbd> Auswahl · <kbd>Eingabe</kbd> bestätigen · <kbd>Esc</kbd> weiterspielen</div></div>
      <div class="mn-pause-r"></div>`;
    const items = [
      { ic: 'play', t: 'Weiterspielen', sub: 'Zurück ins Abenteuer', cls: 'primary', fn: () => UI.close() },
      { ic: 'bag', t: 'Inventar', sub: 'Ausrüstung, Artefakte, Verzauberungen', key: 'I', fn: () => { UI.close(); UI.open('inventory'); } },
      ...(inLevel ? [{ ic: 'map', t: 'Karte', sub: 'Erkundetes Gebiet und Ziele', key: 'M', fn: () => { UI.close(); UI.open('levelmap'); } }] : []),
      { ic: 'gear', t: 'Einstellungen', sub: 'Grafik, Ton, Steuerung, Spiel', fn: () => UI.open('settings') },
      { ic: 'keys', t: 'Steuerung', sub: 'Tastatur, Maus und Gamepad', fn: () => UI.open('controls') },
      { ic: 'save', t: 'Spielstand speichern', sub: 'Als .spielstand-Datei sichern', key: 'F5', fn: () => SAVE.exportFile() },
      { ic: 'load', t: 'Spielstand laden', sub: '.spielstand-Datei öffnen', key: 'F9', fn: () => GAME.loadFromFile() },
      ...(inLevel ? [{ ic: 'flag', t: 'Mission aufgeben', sub: 'Zurück nach Lichtwacht – Beute bleibt', cls: 'danger', fn: async () => { if (await UI.confirm('Mission aufgeben?', 'Der Fortschritt in dieser Mission geht verloren. Gefundene Beute und Erfahrung behältst du.')) { G.profile.current = null; SAVE.autosave(); GAME.enterHub(); } } }] : []),
      { ic: 'home', t: 'Hauptmenü', sub: 'Automatisch gespeichert', fn: async () => { SAVE.autosave(); GAME.toTitle(); } },
    ];
    const list = $('.mn-list', el), btns = items.map((it, i) => { const b = mnButton(it); b.style.animationDelay = (i * 0.035) + 's'; list.appendChild(b); return b; });
    MN_NAV.attach(inst, btns, 0);
    // Rechte Seite: Infokarten
    const S = G.stats || {}, r = $('.mn-pause-r', el);
    let h = '';
    if (inLevel) {
      const lines = run.questLines ? run.questLines() : [];
      h += `<div class="mn-card"><div class="mn-card-h">${run.spec.rift ? 'Splitterriss · Tiefe ' + run.spec.depth : run.spec.chapter ? 'Kapitel ' + run.spec.chapter + ' · Mission ' + run.spec.idx : 'Geheimer Ort'}</div>
        <div class="mn-card-t">${run.spec.name}</div>${run.spec.desc ? `<div class="mn-card-d">${run.spec.desc}</div>` : ''}
        <div class="mn-goals">${lines.map((l) => l.title ? `<div class="g-t">${l.title}</div>` : `<div class="g${l.done ? ' done' : ''}${l.side ? ' side' : ''}"><i>${l.done ? mnIcon('check') : ''}</i>${l.text}</div>`).join('')}</div>
        ${run.event ? `<div class="mn-event"><b>${run.event.name}</b>${run.event.desc ? ' – ' + run.event.desc : ''}</div>` : ''}</div>
        <div class="mn-card mn-stats">
          <div><small>Zeit</small><b>${fmtTime(run.time)}</b></div><div><small>Besiegt</small><b>${run.stats.kills}</b></div><div><small>Truhen</small><b>${run.stats.chests}</b></div>
          <div><small>Bedrohung</small><b>${run.threat}</b></div><div><small>Gold</small><b class="gold">+${fmt(run.stats.gold)}</b></div><div><small>Wiederbeleb.</small><b>${run.revives ?? '–'}</b></div></div>`;
    } else {
      const done = Object.keys(prof.progress.done).length, total = LEVELS.filter((l) => !l.secret).length;
      h += `<div class="mn-card"><div class="mn-card-h">Sicherer Hafen</div><div class="mn-card-t">Lager Lichtwacht</div>
        <div class="mn-card-d">Rüste dich bei Hilde, Oswin und Mara aus und wähle am Kartentisch deine nächste Mission.</div>
        <div class="mn-prog"><div class="bar"><i style="width:${(done / Math.max(1, total) * 100).toFixed(1)}%"></i></div><span>${done} / ${total} Missionen abgeschlossen</span></div></div>`;
    }
    const hero = HEROES.find((x) => x.id === prof.hero) || HEROES[0], need = xpForLevel(prof.level);
    h += `<div class="mn-card mn-hero"><div class="mn-lv"><b>${prof.level}</b><small>Stufe</small></div>
      <div class="mn-hero-i"><div class="mn-card-t">${hero.name}${prof.name ? ' <small>' + prof.name + '</small>' : ''}</div>
        <div class="mn-xp"><i style="width:${clamp(prof.xp / need * 100, 0, 100).toFixed(1)}%"></i></div><div class="mn-hero-row"><span>Macht <b>${S.gearPower ?? '–'}</b></span><span>Gold <b class="gold">${fmt(prof.gold)}</b></span><span>Spielzeit <b>${fmtTime(prof.stats.playtime || 0)}</b></span></div></div></div>`;
    r.innerHTML = h;
  },
  onKey(k, inst) { MN_NAV.key(k, inst); },
});

// ---------- Einstellungen ----------
const SETTINGS_TABS = [
  { id: 'gfx', t: 'Grafik', ic: 'gear', rows: [
    { k: 'quality', t: 'Grafikqualität', d: 'Schatten, Kantenglättung, Detaildichte. Niedrig für schwache Rechner.', opts: [[0, 'Niedrig'], [1, 'Mittel'], [2, 'Hoch']] },
    { k: 'fov', t: 'Sichtfeld', d: 'Blickwinkel der Kamera in Grad – höher zeigt mehr von der Umgebung.', range: [45, 110, 1], fmt: (v) => v + '°' },
    { k: 'camDist', t: 'Kameraabstand', d: 'Wie weit die Kamera hinter dem Helden schwebt (Zoom). Mausrad zoomt zusätzlich.', range: [0.6, 2, 0.05], fmt: (v) => Math.round(v * 100) + ' %' },
    { k: 'shake', t: 'Bildschirmwackeln', d: 'Kamerastöße bei Explosionen und schweren Treffern.', opts: [[true, 'An'], [false, 'Aus']] },
  ] },
  { id: 'snd', t: 'Ton', ic: 'scroll', rows: [
    { k: 'master', t: 'Gesamtlautstärke', range: [0, 1, 0.05], fmt: (v) => Math.round(v * 100) + ' %' },
    { k: 'music', t: 'Musik', range: [0, 1, 0.05], fmt: (v) => Math.round(v * 100) + ' %' },
    { k: 'sfx', t: 'Effekte', range: [0, 1, 0.05], fmt: (v) => Math.round(v * 100) + ' %', test: 'hit' },
    { k: 'telegraphSound', t: 'Warnton bei Angriffen', d: 'Kurzer Ton, wenn ein starker Gegnerangriff angekündigt wird.', opts: [[true, 'An'], [false, 'Aus']] },
  ] },
  { id: 'ctl', t: 'Steuerung', ic: 'keys', rows: [
    { k: 'camera', t: 'Kamera', d: 'Schulteransicht mit Maussteuerung oder klassische Ansicht von schräg oben. Umschalten im Spiel mit V.', opts: [['third', 'Schulter'], ['iso', 'Von oben']] },
    { k: 'sens', t: 'Maus-Empfindlichkeit', range: [0.3, 2.5, 0.05], fmt: (v) => v.toFixed(2) + '×' },
    { k: 'invertY', t: 'Y-Achse umkehren', opts: [[false, 'Nein'], [true, 'Ja']] },
  ] },
  { id: 'game', t: 'Spiel', ic: 'flag', rows: [
    { k: 'difficulty', t: 'Schwierigkeit', d: 'Wirkt zusätzlich zur gewählten Bedrohungsstufe einer Mission.', opts: [['easy', 'Entspannt'], ['normal', 'Normal'], ['hard', 'Hart']] },
    { k: 'dmgNumbers', t: 'Schadenszahlen', d: 'Zahlen über getroffenen Gegnern anzeigen.', opts: [[true, 'An'], [false, 'Aus']] },
  ] },
];
UI.reg('settings', {
  build(el, data, inst) {
    const s = G.settings;
    const f = mnFrame(el, { kicker: 'Optionen', title: 'Einstellungen', width: 'min(760px,94vw)', cls: 'mn-settings' });
    f.body.innerHTML = `<div class="st-tabs"></div><div class="st-rows scroll"></div>`;
    inst.tab = inst.tab || 0;
    const tabs = $('.st-tabs', f.body), rows = $('.st-rows', f.body);
    const render = () => {
      tabs.innerHTML = SETTINGS_TABS.map((t, i) => `<button class="st-tab${i === inst.tab ? ' on' : ''}" data-i="${i}">${mnIcon(t.ic)}<span>${t.t}</span></button>`).join('');
      $$('.st-tab', tabs).forEach((b) => b.onclick = () => { inst.tab = +b.dataset.i; AUDIO.play('uiClick', 0.5); render(); });
      rows.innerHTML = '';
      for (const r of SETTINGS_TABS[inst.tab].rows) {
        const row = document.createElement('div'); row.className = 'st-row';
        row.innerHTML = `<div class="st-l"><b>${r.t}</b>${r.d ? `<small>${r.d}</small>` : ''}</div><div class="st-c"></div>`;
        const c = $('.st-c', row);
        if (r.opts) {
          const seg = document.createElement('div'); seg.className = 'st-seg';
          for (const [v, t] of r.opts) {
            const b = document.createElement('button'); b.textContent = t; b.className = String(s[r.k]) === String(v) ? 'on' : '';
            b.onclick = () => { s[r.k] = v; saveSettings(); AUDIO.play('uiClick', 0.5); $$('button', seg).forEach((x) => x.className = x === b ? 'on' : ''); };
            seg.appendChild(b);
          }
          c.appendChild(seg);
        } else if (r.range) {
          const [mn, mx, st] = r.range, v0 = s[r.k] ?? mn;
          c.innerHTML = `<div class="st-range"><input type="range" min="${mn}" max="${mx}" step="${st}" value="${v0}"><span class="st-val"></span></div>`;
          const inp = $('input', c), val = $('.st-val', c);
          const paint = () => { const v = Number(inp.value); val.textContent = r.fmt ? r.fmt(v) : v; inp.style.setProperty('--p', ((v - mn) / (mx - mn) * 100).toFixed(1) + '%'); };
          inp.oninput = () => { s[r.k] = Number(inp.value); saveSettings(); paint(); };
          if (r.test) inp.onchange = () => AUDIO.play(r.test, 0.7);
          paint();
        }
        rows.appendChild(row);
      }
    };
    render();
    const reset = mnButton({ ic: 'reset', t: 'Standard', cls: 'small', fn: async () => { if (await UI.confirm('Einstellungen zurücksetzen?', 'Alle Optionen werden auf die Standardwerte gesetzt.')) { Object.assign(G.settings, DEFAULT_SETTINGS); saveSettings(); render(); } } });
    const ok = mnButton({ ic: 'check', t: 'Fertig', cls: 'small primary', fn: () => UI.close() });
    f.foot.append(reset, ok);
  },
  onKey(k, inst) {
    if (k === 'KeyQ' || k === 'Pad4') { inst.tab = (inst.tab + SETTINGS_TABS.length - 1) % SETTINGS_TABS.length; $$('.st-tab', inst.el)[inst.tab].click(); }
    if (k === 'KeyE' || k === 'Pad5') { inst.tab = (inst.tab + 1) % SETTINGS_TABS.length; $$('.st-tab', inst.el)[inst.tab].click(); }
  },
});

// ---------- Steuerung ----------
UI.reg('controls', {
  build(el, data, inst) {
    const f = mnFrame(el, { kicker: 'Hilfe', title: 'Steuerung', width: 'min(980px,96vw)', cls: 'mn-controls' });
    inst.tab = inst.tab || (INPUT.usingPad ? 1 : 0);
    // Tastenbelegung: Code → [Beschriftung, Aktion, Farbe]
    const ACT = { KeyW: ['W', 'Laufen', 'm'], KeyA: ['A', '', 'm'], KeyS: ['S', '', 'm'], KeyD: ['D', '', 'm'], Space: ['Leertaste', 'Ausweichrolle', 'a'], ShiftLeft: ['Umschalt', 'Ausweichrolle', 'a'], KeyC: ['C', 'Springen', 'a'],
      KeyQ: ['Q', 'Heiltrank', 'h'], KeyE: ['E', 'Interagieren', 'i'], KeyF: ['F', 'Interagieren', 'i'], Digit1: ['1', 'Artefakt 1', 'r'], Digit2: ['2', 'Artefakt 2', 'r'], Digit3: ['3', 'Artefakt 3', 'r'],
      KeyI: ['I', 'Inventar', 'u'], Tab: ['Tab', 'Inventar', 'u'], KeyM: ['M', 'Karte', 'u'], KeyV: ['V', 'Kamera', 'u'], Escape: ['Esc', 'Pause', 'u'], KeyJ: ['J', 'Nahkampf', 'a'], KeyK: ['K', 'Bogen', 'a'], F5: ['F5', 'Speichern', 'u'], F9: ['F9', 'Laden', 'u'], KeyL: ['L', 'Aufträge', 'u'] };
    const KB = [
      [['Escape', 1.2], ['', .4], ['F1'], ['F2'], ['F3'], ['F4'], ['', .3], ['F5'], ['F6'], ['F7'], ['F8'], ['', .3], ['F9'], ['F10'], ['F11'], ['F12']],
      [['Backquote'], ['Digit1'], ['Digit2'], ['Digit3'], ['Digit4'], ['Digit5'], ['Digit6'], ['Digit7'], ['Digit8'], ['Digit9'], ['Digit0'], ['Minus'], ['Equal'], ['Backspace', 2]],
      [['Tab', 1.5], ['KeyQ'], ['KeyW'], ['KeyE'], ['KeyR'], ['KeyT'], ['KeyZ'], ['KeyU'], ['KeyI'], ['KeyO'], ['KeyP'], ['BracketLeft'], ['BracketRight'], ['Enter', 1.5]],
      [['CapsLock', 1.8], ['KeyA'], ['KeyS'], ['KeyD'], ['KeyF'], ['KeyG'], ['KeyH'], ['KeyJ'], ['KeyK'], ['KeyL'], ['Semicolon'], ['Quote'], ['Backslash', 1.2]],
      [['ShiftLeft', 2.3], ['KeyY'], ['KeyX'], ['KeyC'], ['KeyV'], ['KeyB'], ['KeyN'], ['KeyM'], ['Comma'], ['Period'], ['Slash'], ['ShiftRight', 2.7]],
      [['ControlLeft', 1.4], ['', 1.2], ['AltLeft', 1.3], ['Space', 6.4], ['AltRight', 1.3], ['', 1.2], ['ControlRight', 1.4]],
    ];
    const lab = (code) => { if (ACT[code]) return ACT[code][0]; const m = /^(Key|Digit)(.)$/.exec(code); if (m) return m[2]; return ({ Backquote: '^', Minus: 'ß', Equal: '´', Backspace: '⟵', BracketLeft: 'Ü', BracketRight: '+', Enter: '⏎', CapsLock: '⇪', Semicolon: 'Ö', Quote: 'Ä', Backslash: '#', ShiftRight: 'Umschalt', Comma: ',', Period: '.', Slash: '-', ControlLeft: 'Strg', ControlRight: 'Strg', AltLeft: 'Alt', AltRight: 'AltGr' })[code] || code; };
    const kbHTML = KB.map((row) => `<div class="kb-row">${row.map(([code, w = 1]) => code ? `<div class="kb-key ${ACT[code] ? 'on c-' + ACT[code][2] : ''}" style="flex:${w}">${lab(code)}</div>` : `<div class="kb-gap" style="flex:${w}"></div>`).join('')}</div>`).join('');
    const legend = [['m', 'Bewegen', 'W A S D / Pfeiltasten'], ['a', 'Kampf', 'Linksklick / J Nahkampf · Rechtsklick / K Bogen · Leertaste/Umschalt Rolle · C Sprung'], ['r', 'Artefakte', '1 · 2 · 3'], ['h', 'Heiltrank', 'Q'], ['i', 'Interagieren', 'E oder F'], ['u', 'Menüs', 'I Inventar · M Karte · L Aufträge · V Kamera · Esc Pause · F5/F9 Datei speichern/laden']];
    const mouse = `<svg class="ct-mouse" viewBox="0 0 120 170"><defs><linearGradient id="mg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3c2c"/><stop offset="1" stop-color="#1c150f"/></linearGradient></defs>
      <path d="M60 6C30 6 14 28 14 62v46c0 32 20 56 46 56s46-24 46-56V62C106 28 90 6 60 6Z" fill="url(#mg1)" stroke="#c9a45a" stroke-width="3"/>
      <path d="M58 8C32 9 17 30 16 62h42Z" fill="#e2483c" fill-opacity=".85"/><path d="M62 8c26 1 41 22 42 54H62Z" fill="#4fb8ff" fill-opacity=".85"/>
      <rect x="53" y="22" width="14" height="28" rx="7" fill="#e8b84a" stroke="#1c150f" stroke-width="2"/><path d="M14 62h92" stroke="#c9a45a" stroke-width="2"/></svg>
      <div class="ct-ml"><span class="c-a">Linke Taste</span> Nahkampf (Kombo)</div><div class="ct-mr"><span class="c-b">Rechte Taste halten</span> Bogen spannen</div><div class="ct-mw"><span class="c-g">Mausrad</span> Zoom</div><div class="ct-mm">Bewegen: Kamera drehen</div>`;
    const PADB = [['A', '#5fbf4a', 'Ausweichrolle / Interagieren'], ['B', '#e2483c', 'Artefakt 2'], ['X', '#4f8fe8', 'Nahkampf'], ['Y', '#e8c040', 'Artefakt 1'], ['LB', '#8a7a6a', 'Heiltrank'], ['RB', '#8a7a6a', 'Artefakt 3'], ['LT', '#8a7a6a', 'Springen'], ['RT', '#8a7a6a', 'Bogen (halten)'], ['L-Stick', '#5a5048', 'Bewegen'], ['R-Stick', '#5a5048', 'Kamera'], ['▼ Steuerkreuz', '#5a5048', 'Karte'], ['Ansicht', '#5a5048', 'Inventar'], ['Menü', '#5a5048', 'Pause']];
    const pad = `<svg class="ct-pad" viewBox="0 0 360 220"><defs><linearGradient id="pg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3c2c"/><stop offset="1" stop-color="#1a130d"/></linearGradient></defs>
      <path d="M80 40h200c40 0 62 30 70 80 8 52-4 88-34 88-22 0-34-24-54-48H98c-20 24-32 48-54 48-30 0-42-36-34-88 8-50 30-80 70-80Z" fill="url(#pg1)" stroke="#c9a45a" stroke-width="3"/>
      <rect x="62" y="22" width="56" height="16" rx="7" fill="#6a5a4a"/><rect x="242" y="22" width="56" height="16" rx="7" fill="#6a5a4a"/>
      <text x="90" y="34" font-size="11" text-anchor="middle" fill="#fff">LB</text><text x="270" y="34" font-size="11" text-anchor="middle" fill="#fff">RB</text>
      <circle cx="98" cy="96" r="22" fill="#14100b" stroke="#8a7a6a" stroke-width="3"/><circle cx="214" cy="146" r="22" fill="#14100b" stroke="#8a7a6a" stroke-width="3"/>
      <path d="M138 136h12v-12h12v12h12v12h-12v12h-12v-12h-12Z" fill="#14100b" stroke="#8a7a6a" stroke-width="2"/>
      <circle cx="280" cy="78" r="12" fill="#e8c040"/><circle cx="304" cy="100" r="12" fill="#e2483c"/><circle cx="256" cy="100" r="12" fill="#4f8fe8"/><circle cx="280" cy="122" r="12" fill="#5fbf4a"/>
      <g font-size="12" font-weight="bold" text-anchor="middle" fill="#14100b"><text x="280" y="82">Y</text><text x="304" y="104">B</text><text x="256" y="104">X</text><text x="280" y="126">A</text></g>
      <rect x="160" y="78" width="16" height="10" rx="4" fill="#6a5a4a"/><rect x="186" y="78" width="16" height="10" rx="4" fill="#6a5a4a"/></svg>`;
    f.body.innerHTML = `<div class="st-tabs"><button class="st-tab" data-i="0">${mnIcon('keys')}<span>Tastatur & Maus</span></button><button class="st-tab" data-i="1">${mnIcon('play')}<span>Gamepad</span></button></div>
      <div class="ct-page ct-kb"><div class="kb">${kbHTML}</div><div class="ct-side"><div class="ct-mousebox">${mouse}</div><div class="ct-legend">${legend.map(([c, t, d]) => `<div><i class="c-${c}"></i><b>${t}</b><span>${d}</span></div>`).join('')}</div></div></div>
      <div class="ct-page ct-gp">${pad}<div class="ct-padlist">${PADB.map(([b, c, t]) => `<div><kbd style="--k:${c}">${b}</kbd><span>${t}</span></div>`).join('')}</div></div>
      <div class="ct-tips"><b>Tipps:</b> Kombos entstehen durch wiederholtes Zuschlagen im Takt · In der Luft angreifen erzeugt eine Schockwelle · Die Ausweichrolle macht kurz unverwundbar · Artefakte kosten Essenz – besiegte Gegner füllen sie wieder auf.</div>`;
    const show = () => { $$('.st-tab', f.body).forEach((b, i) => b.classList.toggle('on', i === inst.tab)); $('.ct-kb', f.body).classList.toggle('hidden', inst.tab !== 0); $('.ct-gp', f.body).classList.toggle('hidden', inst.tab !== 1); };
    $$('.st-tab', f.body).forEach((b) => b.onclick = () => { inst.tab = +b.dataset.i; AUDIO.play('uiClick', 0.5); show(); });
    show();
    f.foot.append(mnButton({ ic: 'back', t: 'Zurück', cls: 'small', fn: () => UI.close() }));
  },
  onKey(k, inst) { if (k === 'KeyQ' || k === 'KeyE' || k === 'Pad4' || k === 'Pad5') { inst.tab = 1 - inst.tab; $$('.st-tab', inst.el)[inst.tab].click(); } },
});

// ---------- Mitwirkende (laufender Abspann) ----------
UI.reg('credits', {
  dim: false,
  build(el, data, inst) {
    el.classList.add('mn-credits');
    const sec = (t, lines) => `<div class="cr-sec"><div class="cr-h">${t}</div>${lines.map((l) => `<div class="cr-l">${l}</div>`).join('')}</div>`;
    el.innerHTML = `<div class="cr-bg"></div><div class="cr-roll"><div class="cr-inner">
      <canvas class="cr-logo"></canvas><div class="cr-sub">Die Splitter von Aldenmark</div>
      ${sec('Ein Spiel in einer einzigen HTML-Datei', ['Keine Bibliotheken · keine Bilddateien · keine Audiodateien', 'Alles entsteht beim Start im Browser'])}
      ${sec('Idee & Auftrag', ['Nils'])}
      ${sec('Entwicklung', ['Claude (Anthropic) – mit einem Team spezialisierter Helfer'])}
      ${sec('Grafik-Engine', ['Eigene WebGL2-Engine', 'Schattenkarten · HDR · Bloom · Nebel · Wasser', 'Prozedurale Texturen und Modelle'])}
      ${sec('Welt & Figuren', ['Acht Gebiete von Aldenmark', 'Das Lager Lichtwacht und seine Bewohner', 'Helden, Gegner und Bosse aus dem eigenen Modellbaukasten'])}
      ${sec('Musik & Klang', ['Erzeugt in Echtzeit mit WebAudio'])}
      ${sec('Bewohner von Lichtwacht', ['Ida – Älteste', 'Hilde – Schmiedin', 'Oswin – Gelehrter und Verzauberer', 'Mara – Händlerin', 'Wenna – Kartografin'])}
      ${sec('Besonderer Dank', ['An alle, die das Leuchtfeuer am Brennen halten'])}
      <div class="cr-end">Danke fürs Spielen!</div></div></div>
      <div class="cr-ctl"></div>`;
    const lg = $('.cr-logo', el), src = drawPixelLogo('HTML DUNGEONS', 7); lg.width = src.width; lg.height = src.height; lg.getContext('2d').drawImage(src, 0, 0);
    inst.y = null; inst.speed = 36;
    $('.cr-ctl', el).append(mnButton({ ic: 'back', t: 'Zurück', cls: 'small', fn: () => UI.close() }));
    el.addEventListener('wheel', (e) => { inst.y += e.deltaY * 0.6; });
  },
  update(dt, inst) {
    const inner = $('.cr-inner', inst.el), roll = $('.cr-roll', inst.el); if (!inner) return;
    const max = inner.offsetHeight + roll.offsetHeight;
    if (inst.y === null) inst.y = roll.offsetHeight * 0.88; // Logo startet oben im Bild
    inst.y = (inst.y + dt * inst.speed) % max; if (inst.y < 0) inst.y += max;
    inner.style.transform = `translateY(${(roll.offsetHeight - inst.y).toFixed(1)}px)`;
  },
  onKey(k, inst) { if (k === 'ArrowDown' || k === 'KeyS') inst.y += 60; if (k === 'ArrowUp' || k === 'KeyW') inst.y -= 60; if (k === 'Enter' || k === 'Space') UI.close(); },
});

// ---------- Ergebnis ----------
UI.reg('results', {
  noEsc: true, dim: false,
  build(el, d, inst) {
    // Ende der Kampagne: zuerst das Finale
    if (d.run.spec.id === 'c8l6' && CUTSCENE.scripts.finale && !G.profile.flags.cut_finale) { setTimeout(() => { UI.close('results'); CUTSCENE.play('finale').then(() => UI.open('results', d)); }, 0); return; }
    const run = d.run, st = run.stats, prof = G.profile;
    const sideDone = run.sides.filter((s) => s.complete).length;
    el.classList.add('mn-results'); HUD.show(false);
    const kicker = run.spec.rift ? 'Splitterriss · Tiefe ' + run.spec.depth : run.spec.chapter ? 'Kapitel ' + run.spec.chapter + ' · Mission ' + run.spec.idx : 'Geheimer Ort';
    el.innerHTML = `<div class="rs-rays"></div><div class="rs-wrap">
      <div class="rs-banner"><div class="rs-k">${kicker}</div><div class="rs-t">Mission erfüllt!</div><div class="rs-n">${run.spec.name}${d.first ? '<span class="rs-first">Erstmals abgeschlossen</span>' : ''}</div></div>
      <div class="rs-grid">
        <div class="rs-col">
          <div class="rs-tiles">
            <div class="rs-tile"><small>Zeit</small><b class="cnt-time"></b></div><div class="rs-tile"><small>Besiegt</small><b class="cnt" data-v="${st.kills}"></b></div>
            <div class="rs-tile"><small>Truhen</small><b class="cnt" data-v="${st.chests}"></b></div><div class="rs-tile"><small>Geheimnisse</small><b class="cnt" data-v="${st.secrets}"></b></div>
            <div class="rs-tile gold"><small>Gold</small><b class="cnt" data-v="${st.gold + (d.bonusGold || 0)}" data-p="+"></b></div><div class="rs-tile xp"><small>Erfahrung</small><b class="cnt" data-v="${st.xp}" data-p="+"></b></div>
            <div class="rs-tile"><small>Gefallen</small><b class="cnt" data-v="${st.deaths}"></b></div><div class="rs-tile"><small>Bedrohung</small><b>${run.threat}</b></div>
          </div>
          <div class="rs-lv"><div class="rs-lvb"><b>${prof.level}</b><small>Stufe</small></div><div class="rs-xp"><i></i></div><span>${fmt(Math.floor(prof.xp))} / ${fmt(xpForLevel(prof.level))} EP</span></div>
          ${run.sides.length ? `<div class="rs-sides"><div class="rs-sh">Nebenaufgaben ${sideDone}/${run.sides.length}</div>${run.sides.map((s) => `<div class="rs-side${s.complete ? ' ok' : ''}"><i>${s.complete ? mnIcon('check') : ''}</i>${s.def.text ? s.def.text(run, s.st) : s.id}</div>`).join('')}</div>` : ''}
        </div>
        <div class="rs-col rs-loot"><div class="rs-sh">Beute</div><div class="rs-items"></div><div class="rs-none hidden">Diesmal keine neuen Gegenstände.</div></div>
      </div>
      <div class="rs-btns"></div></div>`;
    // Zahlen hochzählen
    $$('.cnt', el).forEach((n, i) => mnCount(n, +n.dataset.v, 0.9, (v) => (n.dataset.p || '') + fmt(v), 0.35 + i * 0.08));
    const tEl = $('.cnt-time', el); mnCount(tEl, Math.round(run.time), 0.9, (v) => fmtTime(v), 0.3);
    requestAnimationFrame(() => { const x = $('.rs-xp i', el); if (x) x.style.width = clamp(prof.xp / xpForLevel(prof.level) * 100, 0, 100).toFixed(1) + '%'; });
    // Beute nacheinander aufdecken
    const items = d.rewards.concat(st.items.slice(0, 14)), box = $('.rs-items', el);
    if (!items.length) $('.rs-none', el).classList.remove('hidden');
    items.forEach((it, i) => {
      const card = document.createElement('div'); card.className = 'rs-card r' + it.rarity; card.style.animationDelay = (0.9 + i * 0.12) + 's';
      card.appendChild(itemSlot(it)); const nm = document.createElement('span'); nm.textContent = itemName(it); card.appendChild(nm);
      box.appendChild(card);
      if (it.rarity >= 2) setTimeout(() => { if (card.isConnected) AUDIO.play(it.rarity >= 3 ? 'levelUp' : 'chest', 0.35); }, (0.9 + i * 0.12) * 1000);
    });
    // Knöpfe
    const btns = [mnButton({ ic: 'home', t: 'Zurück nach Lichtwacht', sub: 'Beute sortieren, Händler besuchen', cls: 'primary', fn: () => GAME.enterHub() })];
    const next = LEVELS.find((l) => !l.secret && levelUnlocked(prof, l) && !prof.progress.done[l.id]);
    if (run.spec.rift) btns.push(mnButton({ ic: 'next', t: `Tiefer in den Riss`, sub: 'Tiefe ' + (run.spec.depth + 1), fn: () => GAME.startLevel(riftSpec(run.spec.depth + 1), run.threat) }));
    else if (next) btns.push(mnButton({ ic: 'next', t: 'Nächste Mission', sub: next.name, fn: () => GAME.startLevel(next, run.threat) }));
    btns.forEach((b) => $('.rs-btns', el).appendChild(b));
    MN_NAV.attach(inst, btns, 0);
  },
  onKey(k, inst) { MN_NAV.key(k, inst); },
});

// ---------- Niederlage ----------
const FAIL_TIPS = ['Die Ausweichrolle macht kurz unverwundbar – nutze sie gegen rote Warnmarkierungen.', 'Verbessere deine Ausrüstung bei Hilde in Lichtwacht.', 'Eine niedrigere Bedrohungsstufe macht Gegner schwächer.', 'Artefakte mit Heilung oder Schild retten in brenzligen Momenten.', 'Fernkampf hilft gegen Gegner, die man besser nicht aus der Nähe trifft.', 'Leuchtfeuer sind Kontrollpunkte – zünde sie an, bevor es schwer wird.'];
UI.reg('failed', {
  noEsc: true, dim: false,
  build(el, d, inst) {
    el.classList.add('mn-failed'); HUD.show(false);
    el.innerHTML = `<div class="fl-wrap"><div class="fl-skull">${HUD_ICONS ? HUD_ICONS.skull : ''}</div><div class="fl-t">Mission gescheitert</div>
      <div class="fl-r">${d.reason || 'Deine Kräfte haben dich verlassen.'}</div><div class="fl-n">${d.run.spec.name}</div>
      <div class="fl-keep">Gefundene Beute und Erfahrung behältst du.</div>
      <div class="fl-tip"><b>Tipp:</b> ${FAIL_TIPS[Math.floor(Math.random() * FAIL_TIPS.length)]}</div><div class="fl-btns"></div></div>`;
    const btns = [mnButton({ ic: 'retry', t: 'Erneut versuchen', sub: 'Gleiche Mission, gleiche Bedrohung', cls: 'primary', fn: () => GAME.startLevel(d.run.spec, d.run.threat) }),
      mnButton({ ic: 'home', t: 'Zurück nach Lichtwacht', sub: 'Ausrüsten und neu planen', fn: () => GAME.enterHub() })];
    btns.forEach((b) => $('.fl-btns', el).appendChild(b));
    MN_NAV.attach(inst, btns, 0);
  },
  onKey(k, inst) { MN_NAV.key(k, inst); },
});
