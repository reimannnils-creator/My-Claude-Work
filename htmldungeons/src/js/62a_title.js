// Titelbildschirm und Heldenauswahl (UI). 3D-Bühnen: 81_game.js (toTitle) / Titel-Agent.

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
