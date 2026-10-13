// Menüs: Titel, Heldenauswahl, Pause, Einstellungen, Steuerung, Mitwirkende, Weltkarte, Levelkarte, Ergebnis, Niederlage.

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
  // Glanzpixel
  chars.forEach((ch, i) => { const pat = PIXFONT[ch] || ''; for (let y = 0; y < 2; y++) for (let x = 0; x < 5; x++) if (pat[y * 5 + x] === '1' && (x + y + i) % 3 === 0) { g.fillStyle = '#ffffffaa'; g.fillRect(scale + (i * 6 + x) * scale, scale + y * scale, scale * 0.5, scale * 0.5); } });
  return c;
}

function menuButtons(el, items) {
  const box = el.querySelector('.menu') || el;
  items.forEach((it) => {
    const b = document.createElement('button'); b.className = 'btn' + (it.cls ? ' ' + it.cls : ''); b.textContent = it.t; if (it.disabled) b.disabled = true;
    b.onmouseenter = () => AUDIO.play('uiHover', 0.4);
    b.onclick = () => { AUDIO.init(); AUDIO.play('uiClick', 0.6); it.fn(); };
    box.appendChild(b);
  });
}

UI.reg('title', {
  dim: false, noEsc: true,
  build(el) {
    el.style.alignItems = 'stretch'; el.style.justifyContent = 'flex-start';
    el.innerHTML = `<div style="position:absolute;inset:0;background:linear-gradient(90deg,#000c 0%,#0008 35%,#0000 60%)"></div>
      <div style="position:relative;padding:6vh 0 0 6vw;display:flex;flex-direction:column;gap:6px;width:min(460px,90vw)">
        <div class="logo"></div>
        <div style="font-size:18px;color:#f3ead6;text-shadow:0 2px 0 #000;margin:-6px 0 22px 6px;letter-spacing:3px">DIE SPLITTER VON ALDENMARK</div>
        <div class="menu"></div>
        <div class="muted" style="margin-top:16px;font-size:12px;text-shadow:0 1px 0 #000">Version 1.0 · Ein eigenständiges Fan-Spiel – eigene Welt, eigene Figuren, eigene Grafik und Musik.</div>
      </div>`;
    const logo = drawPixelLogo('HTML DUNGEONS', 7); logo.style.width = 'min(440px,86vw)'; logo.style.imageRendering = 'pixelated'; el.querySelector('.logo').appendChild(logo);
    const has = SAVE.hasLocal();
    const local = has ? SAVE.loadLocal() : null;
    menuButtons(el, [
      { t: has ? `Fortsetzen (${(HEROES.find((h) => h.id === local.hero) || HEROES[0]).name}, Stufe ${local.level})` : 'Fortsetzen', cls: 'primary', disabled: !has, fn: () => GAME.continueGame() },
      { t: 'Neues Spiel', fn: () => UI.open('heroselect') },
      { t: 'Spielstand laden (.spielstand)', fn: () => GAME.loadFromFile() },
      { t: 'Einstellungen', fn: () => UI.open('settings') },
      { t: 'Steuerung', fn: () => UI.open('controls') },
      { t: 'Mitwirkende', fn: () => UI.open('credits') },
    ]);
  },
});

UI.reg('heroselect', {
  build(el) {
    el.innerHTML = `<div class="panel" style="width:min(980px,94vw)"><h2>Wähle deine Heldin oder deinen Helden</h2><div class="heroes" style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px"></div><div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn small back">Zurück</button></div></div>`;
    const grid = el.querySelector('.heroes');
    for (const h of HEROES) {
      const card = document.createElement('div'); card.className = 'slot'; card.style.cssText = 'width:auto;height:auto;flex-direction:column;padding:12px;gap:6px;cursor:pointer';
      const cv = document.createElement('canvas'); cv.width = 16; cv.height = 20; cv.style.cssText = 'width:64px;height:80px;image-rendering:pixelated';
      const g = cv.getContext('2d'); const r = (x, y, w, hh, c) => { g.fillStyle = c; g.fillRect(x, y, w, hh); };
      r(4, 1, 8, 8, h.skin); r(4, 1, 8, 2, h.hair); if (h.longHair) r(3, 2, 2, 7, h.hair), r(11, 2, 2, 7, h.hair); r(6, 5, 1, 1, '#111'); r(9, 5, 1, 1, '#111'); if (h.beard) r(5, 7, 6, 2, h.beard);
      r(4, 9, 8, 6, h.shirt); r(2, 9, 2, 6, h.shirt); r(12, 9, 2, 6, h.shirt); r(5, 15, 3, 4, h.pants); r(8, 15, 3, 4, h.pants); r(5, 19, 3, 1, h.shoes); r(8, 19, 3, 1, h.shoes);
      card.appendChild(cv);
      const n = document.createElement('div'); n.innerHTML = `<b style="font-family:var(--fontH);font-size:20px">${h.name}</b><div class="muted" style="font-size:13px">${h.desc}</div>`; n.style.textAlign = 'center'; card.appendChild(n);
      card.onclick = () => { AUDIO.play('uiClick', 0.6); UI.closeAll(); GAME.newGame(h.id); };
      card.onmouseenter = () => AUDIO.play('uiHover', 0.4);
      grid.appendChild(card);
    }
    el.querySelector('.back').onclick = () => UI.close();
  },
});

UI.reg('pause', {
  build(el) {
    el.innerHTML = `<div class="panel" style="width:min(420px,92vw)"><h2>Pause</h2><div class="menu"></div><div class="muted" style="font-size:12px;margin-top:8px">F5: Spielstand speichern · F9: Spielstand laden</div></div>`;
    menuButtons(el, [
      { t: 'Weiterspielen', cls: 'primary', fn: () => UI.close() },
      { t: 'Spielstand speichern (.spielstand)', fn: () => SAVE.exportFile() },
      { t: 'Spielstand laden (.spielstand)', fn: () => GAME.loadFromFile() },
      { t: 'Inventar', fn: () => { UI.close(); UI.open('inventory'); } },
      { t: 'Einstellungen', fn: () => UI.open('settings') },
      { t: 'Steuerung', fn: () => UI.open('controls') },
      ...(G.mode === 'level' ? [{ t: 'Mission aufgeben (zum Lager)', cls: 'red', fn: async () => { if (await UI.confirm('Mission aufgeben?', 'Fortschritt in dieser Mission geht verloren. Gefundene Beute behältst du.')) { G.profile.current = null; SAVE.autosave(); GAME.enterHub(); } } }] : []),
      { t: 'Hauptmenü', fn: async () => { SAVE.autosave(); GAME.toTitle(); } },
    ]);
  },
});

UI.reg('settings', {
  build(el) {
    const s = G.settings;
    el.innerHTML = `<div class="panel" style="width:min(560px,94vw)"><h2>Einstellungen</h2><div class="opts" style="display:grid;grid-template-columns:1fr 1.2fr;gap:10px 16px;align-items:center"></div><div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn small ok">Fertig</button></div></div>`;
    const box = el.querySelector('.opts');
    const add = (label, ctrl) => { const l = document.createElement('div'); l.textContent = label; box.appendChild(l); box.appendChild(ctrl); };
    const sel = (key, opts) => { const d = document.createElement('select'); d.style.cssText = 'padding:6px;background:#2a231b;color:#f3ead6;border:2px solid #5c4a35;font-size:15px'; for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; if (String(s[key]) === String(v)) o.selected = true; d.appendChild(o); } d.onchange = () => { s[key] = typeof s[key] === 'number' ? Number(d.value) : d.value === 'true' ? true : d.value === 'false' ? false : d.value; saveSettings(); }; return d; };
    const rng = (key, min, max, step) => { const d = document.createElement('input'); d.type = 'range'; d.min = min; d.max = max; d.step = step; d.value = s[key]; d.oninput = () => { s[key] = Number(d.value); saveSettings(); }; return d; };
    add('Grafikqualität', sel('quality', [[0, 'Niedrig (schnell)'], [1, 'Mittel'], [2, 'Hoch (Schatten, Kantenglättung)']]));
    add('Kamera', sel('camera', [['third', 'Schulteransicht (3rd-Person)'], ['iso', 'Isometrisch (von oben)']]));
    add('Gesamtlautstärke', rng('master', 0, 1, 0.05));
    add('Musik', rng('music', 0, 1, 0.05));
    add('Effekte', rng('sfx', 0, 1, 0.05));
    add('Maus-Empfindlichkeit', rng('sens', 0.3, 2.5, 0.05));
    add('Sichtfeld', rng('fov', 50, 85, 1));
    add('Y-Achse umkehren', sel('invertY', [[false, 'Nein'], [true, 'Ja']]));
    add('Schadenszahlen', sel('dmgNumbers', [[true, 'Anzeigen'], [false, 'Aus']]));
    add('Bildschirmwackeln', sel('shake', [[true, 'An'], [false, 'Aus']]));
    add('Warnton bei Angriffen', sel('telegraphSound', [[true, 'An'], [false, 'Aus']]));
    el.querySelector('.ok').onclick = () => UI.close();
  },
});

UI.reg('controls', {
  build(el) {
    const rows = [['WASD / Pfeiltasten', 'Bewegen'], ['Maus', 'Kamera drehen (Schulteransicht)'], ['Linksklick / J', 'Nahkampf (Combos)'], ['Rechtsklick halten / K', 'Bogen spannen, loslassen = schießen'], ['Leertaste', 'Springen (in der Luft angreifen = Schockwelle)'], ['Umschalt', 'Ausweichrolle'], ['1 / 2 / 3', 'Artefakte'], ['Q', 'Heiltrank'], ['E / F', 'Interagieren'], ['I / Tab', 'Inventar'], ['M', 'Karte (in Missionen)'], ['V', 'Kamera wechseln'], ['Mausrad', 'Zoom'], ['Esc / P', 'Pause'], ['F5 / F9', 'Spielstand speichern / laden (Datei)'], ['Gamepad', 'Linker Stick bewegen, rechter Stick Kamera, X Angriff, RT Bogen, A Springen, B Rolle, LB/RB/LT Artefakte, Y Interagieren']];
    el.innerHTML = `<div class="panel" style="width:min(640px,94vw)"><h2>Steuerung</h2><table style="width:100%;border-collapse:collapse;font-size:15px">${rows.map((r) => `<tr><td style="padding:5px 10px;color:var(--gold2);white-space:nowrap">${r[0]}</td><td style="padding:5px 10px">${r[1]}</td></tr>`).join('')}</table><div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn small ok">Zurück</button></div></div>`;
    el.querySelector('.ok').onclick = () => UI.close();
  },
});

UI.reg('credits', {
  build(el) {
    el.innerHTML = `<div class="panel lore" style="width:min(620px,94vw)"><h2>Mitwirkende</h2>
      <p><b>HTML Dungeons – Die Splitter von Aldenmark</b> ist ein eigenständiges Spiel in einer einzigen HTML-Datei.</p>
      <p>Grafik-Engine (WebGL2), Texturen, Figuren, Musik und Soundeffekte werden vollständig zur Laufzeit erzeugt – ohne fremde Bibliotheken, Bilddateien oder Audiodateien.</p>
      <p>Spielprinzip inspiriert von Action-Rollenspielen mit Blockoptik; Welt, Namen, Geschichte, Figuren und Gegenstände sind eigene Erfindungen.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn small ok">Zurück</button></div></div>`;
    el.querySelector('.ok').onclick = () => UI.close();
  },
});

// ---------- Weltkarte ----------
UI.reg('worldmap', {
  build(el, data, inst) {
    const prof = G.profile;
    inst.sel = inst.sel || null; inst.threat = Math.min(prof.progress.threatMax, inst.threat || 1);
    el.innerHTML = `<div class="panel" style="width:min(1180px,96vw);height:min(760px,94vh);display:grid;grid-template-columns:1fr 340px;gap:14px">
      <div style="display:flex;flex-direction:column;min-height:0"><h2>Karte von Aldenmark</h2><div class="chapters scroll" style="flex:1;min-height:0;padding-right:6px"></div></div>
      <div class="det" style="display:flex;flex-direction:column;gap:8px"></div></div>`;
    const list = el.querySelector('.chapters');
    const doneN = Object.keys(prof.progress.done).length;
    for (const ch of CHAPTERS) {
      const unlocked = ch.n === 1 || prof.progress.done[`c${ch.n - 1}l6`];
      const box = document.createElement('div'); box.style.cssText = `margin-bottom:12px;padding:10px;border:2px solid #4c3d2c;border-radius:3px;background:linear-gradient(90deg,${rgbCss(BIOMES[ch.biome].env.horizon, 0.18)},#0000);opacity:${unlocked ? 1 : 0.45}`;
      box.innerHTML = `<div style="font-family:var(--fontH);font-size:20px;letter-spacing:1px">Kapitel ${ch.n}: ${ch.name} <span class="muted" style="font-family:var(--font);font-size:13px">– ${ch.sub}</span></div><div class="lv" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"></div>`;
      const lv = box.querySelector('.lv');
      ch.levels.forEach((l, i) => {
        const spec = LEVEL_BY_ID[`c${ch.n}l${i + 1}`];
        const ok = levelUnlocked(prof, spec), done = prof.progress.done[spec.id];
        const b = document.createElement('button'); b.className = 'btn small'; b.style.cssText = 'width:150px;font-size:14px;text-align:left;padding:6px 8px;position:relative';
        b.innerHTML = `${spec.obj === 'boss' ? '☠ ' : ''}${spec.name}<br><span class="muted" style="font-family:var(--font);font-size:11px">${OBJECTIVES[spec.obj].name}</span>${done ? '<span style="position:absolute;right:6px;top:4px;color:#8f8">✔</span>' : ''}`;
        if (!ok) b.disabled = true;
        b.onclick = () => { inst.sel = spec; AUDIO.play('uiClick', 0.5); this.detail(el, inst); };
        lv.appendChild(b);
      });
      list.appendChild(box);
    }
    // Geheimorte + Riss
    const sec = document.createElement('div'); sec.style.cssText = 'margin-bottom:12px;padding:10px;border:2px dashed #7a5aa0;border-radius:3px';
    sec.innerHTML = `<div style="font-family:var(--fontH);font-size:20px">Geheime Orte & Splitterriss</div><div class="lv" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"></div>`;
    for (const s of SECRET_LEVELS) { const spec = LEVEL_BY_ID[s.id], ok = levelUnlocked(prof, spec); const b = document.createElement('button'); b.className = 'btn small'; b.style.cssText = 'width:170px;font-size:14px'; b.textContent = ok ? s.name : '???'; b.disabled = !ok; b.onclick = () => { inst.sel = spec; this.detail(el, inst); }; sec.querySelector('.lv').appendChild(b); }
    const rb = document.createElement('button'); rb.className = 'btn small'; rb.style.cssText = 'width:220px;font-size:14px;background:linear-gradient(#6a3a8a,#3a1a5a)'; const depth = (prof.progress.riftMax || 0) + 1; rb.textContent = `Splitterriss – Tiefe ${depth}`; rb.disabled = !prof.progress.done.c1l6; rb.onclick = () => { inst.sel = riftSpec(depth); this.detail(el, inst); }; sec.querySelector('.lv').appendChild(rb);
    list.appendChild(sec);
    if (!inst.sel) { inst.sel = LEVELS.find((l) => !l.secret && levelUnlocked(prof, l) && !prof.progress.done[l.id]) || LEVEL_BY_ID.c1l1; }
    this.detail(el, inst);
  },
  detail(el, inst) {
    const d = el.querySelector('.det'), spec = inst.sel, prof = G.profile;
    if (!spec) { d.innerHTML = ''; return; }
    const bio = BIOMES[spec.biome];
    const rec = Math.round(spec.baseLevel * 1.25 + (inst.threat - 1) * 2.7);
    d.innerHTML = `<div style="height:150px;border:2px solid #5c4a35;border-radius:3px;background:linear-gradient(${rgbCss(bio.env.zenith)},${rgbCss(bio.env.horizon)} 60%,${rgbCss(hexRGB(BLOCK_DEF[bio.ground].top || BLOCK_DEF[bio.ground].side))} 61%)"></div>
      <div style="font-family:var(--fontH);font-size:26px;line-height:1.1">${spec.name}</div>
      <div class="gold">${bio.name}${spec.chapter ? ' · Kapitel ' + spec.chapter : ''}</div>
      <div>${spec.desc || ''}</div>
      <div><b>Ziel:</b> ${OBJECTIVES[spec.obj] ? OBJECTIVES[spec.obj].name : '?'}${spec.boss ? ' – ' + BOSS_DEFS[spec.boss].name : ''}</div>
      <div><b>Empfohlene Macht:</b> <span style="color:${G.stats && G.stats.gearPower >= rec ? '#8f8' : '#f98'}">${rec}</span> <span class="muted">(deine: ${G.stats ? G.stats.gearPower : '?'})</span></div>
      <div><b>Bedrohung:</b> <span class="thr"></span></div>
      <div class="muted" style="font-size:13px">Höhere Bedrohung: stärkere Gegner, bessere Beute (bis Stufe ${prof.progress.threatMax} freigeschaltet).</div>
      <div style="flex:1"></div><button class="btn primary go">Mission starten</button><button class="btn small close">Schließen</button>`;
    const thr = d.querySelector('.thr');
    for (let t = 1; t <= prof.progress.threatMax; t++) { const b = document.createElement('button'); b.className = 'btn small'; b.style.cssText = `width:auto;padding:3px 9px;margin:2px;${t === inst.threat ? 'outline:2px solid var(--gold)' : ''}`; b.textContent = t; b.onclick = () => { inst.threat = t; this.detail(el, inst); }; thr.appendChild(b); }
    d.querySelector('.go').onclick = () => { AUDIO.play('portal', 0.8); GAME.startLevel(spec, inst.threat); };
    d.querySelector('.close').onclick = () => UI.close();
  },
});

// ---------- Levelkarte ----------
UI.reg('levelmap', {
  build(el) {
    el.innerHTML = `<div class="panel"><h2>${G.run.title}</h2><canvas width="512" height="512" style="width:min(70vh,86vw);height:min(70vh,86vw);image-rendering:pixelated;display:block;border:2px solid #4c3d2c"></canvas><div class="muted" style="margin-top:8px">Gelb: Truhen · Orange: Leuchtfeuer · Blau: Portal · Weiß: Ziele · Rot: Gegner</div></div>`;
    const cv = el.querySelector('canvas'), g = cv.getContext('2d'), run = G.run, L = run.L;
    const sc = 512 / Math.max(L.W, L.D);
    const img = g.createImageData(512, 512);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const wx = Math.floor(x / sc), wz = Math.floor(y / sc), i = (y * 512 + x) * 4;
      if (wx >= L.W || wz >= L.D) continue;
      const k = wz * L.W + wx;
      if (!run.explored[k]) { img.data[i] = 20; img.data[i + 1] = 16; img.data[i + 2] = 12; img.data[i + 3] = 255; continue; }
      const wk = L.walk[k], h = L.hmap[k];
      const sh = 0.6 + h * 0.025;
      if (wk === 1) { img.data[i] = 170 * sh; img.data[i + 1] = 150 * sh; img.data[i + 2] = 110 * sh; }
      else if (wk === 2) { img.data[i] = 230; img.data[i + 1] = 90; img.data[i + 2] = 30; }
      else { img.data[i] = 50 * sh; img.data[i + 1] = 44 * sh; img.data[i + 2] = 36 * sh; }
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const dot = (x, z, c, r = 4) => { g.fillStyle = c; g.beginPath(); g.arc(x * sc, z * sc, r, 0, TAU); g.fill(); g.strokeStyle = '#000'; g.stroke(); };
    for (const p of run.props) { if (!run.isExplored(p)) continue; if (p.kind === 'chest') dot(p.x, p.z, p.done ? '#665' : '#ffd040'); if (p.kind === 'shrine') dot(p.x, p.z, p.lit ? '#ffb040' : '#8090b0'); if (p.kind === 'portal') dot(p.x, p.z, '#80d0ff', 6); }
    for (const m of run.questMarkers()) dot(m[0], m[1], m[2] || '#fff', 5);
    const p = G.player; dot(p.x, p.z, '#ffffff', 6);
  },
});

// ---------- Ergebnis ----------
UI.reg('results', {
  noEsc: true,
  build(el, d) {
    const run = d.run, st = run.stats;
    const sideDone = run.sides.filter((s) => s.complete).length;
    el.innerHTML = `<div class="panel" style="width:min(760px,94vw)"><div class="ptitle" style="font-size:40px;color:var(--gold2);text-align:center">Mission erfüllt!</div>
      <div style="text-align:center;font-size:20px;margin-bottom:10px">${run.spec.name}${d.first ? ' <span class="gold">· Erstmals abgeschlossen</span>' : ''}</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;text-align:center;margin-bottom:12px">
        <div><div class="muted">Zeit</div><b>${fmtTime(run.time)}</b></div><div><div class="muted">Besiegt</div><b>${st.kills}</b></div><div><div class="muted">Truhen</div><b>${st.chests}</b></div><div><div class="muted">Nebenquests</div><b>${sideDone}/${run.sides.length}</b></div>
        <div><div class="muted">Gold</div><b class="gold">+${fmt(st.gold)}</b></div><div><div class="muted">Erfahrung</div><b>+${fmt(st.xp)}</b></div><div><div class="muted">Geheimnisse</div><b>${st.secrets}</b></div><div><div class="muted">Gefallen</div><b>${st.deaths}</b></div></div>
      <div class="muted" style="margin-bottom:6px">Belohnungen:</div><div class="rw" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px"></div>
      <div class="row"><button class="btn primary hub">Zurück nach Lichtwacht</button><button class="btn next">Nächste Mission</button></div></div>`;
    const rw = el.querySelector('.rw');
    for (const it of d.rewards.concat(st.items.slice(0, 10))) { const s = itemSlot(it); rw.appendChild(s); }
    el.querySelector('.hub').onclick = () => GAME.enterHub();
    const next = LEVELS.find((l) => !l.secret && levelUnlocked(G.profile, l) && !G.profile.progress.done[l.id]);
    const nb = el.querySelector('.next');
    if (run.spec.rift) { nb.textContent = `Tiefer in den Riss (Tiefe ${run.spec.depth + 1})`; nb.onclick = () => GAME.startLevel(riftSpec(run.spec.depth + 1), run.threat); }
    else if (next) { nb.textContent = 'Nächste Mission: ' + next.name; nb.onclick = () => GAME.startLevel(next, run.threat); }
    else nb.disabled = true;
    // Ende der Kampagne
    if (run.spec.id === 'c8l6' && CUTSCENE.scripts.finale && !G.profile.flags.cut_finale) { UI.close(); CUTSCENE.play('finale').then(() => UI.open('results', d)); }
  },
});
UI.reg('failed', {
  noEsc: true,
  build(el, d) {
    el.innerHTML = `<div class="panel" style="width:min(520px,94vw);text-align:center"><div class="ptitle" style="font-size:40px;color:#ff8a7a">Mission gescheitert</div><div style="margin:8px 0 16px">${d.reason || ''}</div><div class="muted" style="margin-bottom:14px">Gefundene Beute und Erfahrung behältst du.</div><div class="row"><button class="btn primary retry">Erneut versuchen</button><button class="btn hub">Zurück nach Lichtwacht</button></div></div>`;
    el.querySelector('.retry').onclick = () => GAME.startLevel(d.run.spec, d.run.threat);
    el.querySelector('.hub').onclick = () => GAME.enterHub();
  },
});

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
