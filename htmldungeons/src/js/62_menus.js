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
