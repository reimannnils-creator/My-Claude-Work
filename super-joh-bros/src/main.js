/* Super Joh Bros – Oberfläche, Eingabe (Tastatur, Touch, Gamepad), Spielschleife, Spielstand */
'use strict';
(() => {
  const SJB = window.SJB;
  const G = SJB.Game;
  const $ = (id) => document.getElementById(id);
  const A = () => SJB.Audio;

  // ================================================================ Spielstand
  const KEY = 'superjohbros.v1';
  const save = (() => {
    let d = {};
    try { d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { d = {}; }
    const def = { best: 0, unlocked: 0, done: [], music: 70, sfx: 80, muted: false, swipeJump: true, autoRun: true, last: 0 };
    for (const k in def) if (d[k] === undefined) d[k] = def[k];
    return {
      d,
      write() { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* privat/voll */ } },
    };
  })();
  const S = save.d;

  // ================================================================ Grafik/Größe
  const canvas = $('gl');
  let W = 1, H = 1, dprUsed = 1;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    dprUsed = dpr;
    W = Math.max(1, Math.round(window.innerWidth * dpr)); H = Math.max(1, Math.round(window.innerHeight * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    // Hochformat: Spielfeld direkt unter die (evtl. zweizeilige) Anzeige setzen
    const hud = $('hud');
    const wasHidden = hud.hidden; hud.hidden = false;
    const topPad = Math.max(56, hud.getBoundingClientRect().bottom + 6);
    hud.hidden = wasHidden;
    if (G.R) G.resize(W, H, topPad * dpr);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));

  // ================================================================ Eingabe
  const keys = new Set();
  const inp = { left: false, right: false, up: false, down: false, jump: false, run: false };
  let paused = false, inGame = false;

  window.addEventListener('keydown', (e) => {
    initAudio();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if ((e.code === 'KeyP' || e.code === 'Escape') && inGame) { paused ? resume() : pause(); }
    if (e.code === 'KeyM') toggleSound();
    if ((e.code === 'Enter' || e.code === 'Space') && !$('msgOv').hidden) $('btnMsg').click();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  // Touch / Pointer
  const STICK_R = 56;
  const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const tapJump = new Set();
  let tJump = false, tRun = false;
  function setTouchMode(on) { document.body.classList.toggle('is-touch', on); }
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) setTouchMode(true);

  // Fingerzonen: linke Hälfte = Stick, rechte Hälfte = Springen. Tippen während der
  // Level-Einblendung überspringt sie.
  window.addEventListener('pointerdown', (e) => {
    initAudio();
    if (e.pointerType === 'touch') setTouchMode(true);
    if (!inGame || paused) return;
    if (e.target !== canvas) return;
    if (G.mode === 'intro') { G.beginPlay(); show(null); }
    if (e.clientX < window.innerWidth * 0.5 && stick.id === null) {
      Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY });
      drawStick(true);
    } else if (e.pointerType !== 'mouse') tapJump.add(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; drawStick(true); }
  });
  const endPtr = (e) => {
    if (e.pointerId === stick.id) { stick.id = null; drawStick(false); }
    tapJump.delete(e.pointerId);
  };
  window.addEventListener('pointerup', endPtr);
  window.addEventListener('pointercancel', endPtr);

  function drawStick(active) {
    const base = $('stickBase'), knob = $('stickKnob');
    $('stickHint').style.opacity = active ? '0' : '1';
    base.style.opacity = knob.style.opacity = active ? '1' : '0';
    if (!active) return;
    let dx = stick.x - stick.ox, dy = stick.y - stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
    base.style.left = stick.ox + 'px'; base.style.top = stick.oy + 'px';
    knob.style.left = stick.ox + dx + 'px'; knob.style.top = stick.oy + dy + 'px';
  }
  function holdButton(el, set) {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); initAudio(); setTouchMode(e.pointerType === 'touch' || document.body.classList.contains('is-touch')); try { el.setPointerCapture(e.pointerId); } catch { /* egal */ } el.classList.add('down'); set(true); });
    const up = () => { el.classList.remove('down'); set(false); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }
  holdButton($('tJump'), (d) => { tJump = d; });
  holdButton($('tRun'), (d) => { tRun = d; });

  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || (inGame && !paused)) e.preventDefault(); }, { passive: false });

  let padPausePrev = false;
  function readInput() {
    const k = (...c) => c.some((x) => keys.has(x));
    let left = k('ArrowLeft', 'KeyA'), right = k('ArrowRight', 'KeyD');
    let up = k('ArrowUp', 'KeyW'), down = k('ArrowDown', 'KeyS');
    let jump = k('Space', 'KeyZ', 'KeyK', 'KeyC'), run = k('ShiftLeft', 'ShiftRight', 'KeyX', 'KeyJ', 'KeyL');
    if (stick.id !== null) {
      const dx = (stick.x - stick.ox) / STICK_R, dy = (stick.y - stick.oy) / STICK_R;
      if (dx > 0.28) right = true; if (dx < -0.28) left = true;
      if (dy > 0.55 && Math.abs(dy) > Math.abs(dx) * 0.7) down = true;
      if (dy < -0.5) { up = true; if (S.swipeJump) jump = true; }
      if (S.autoRun && Math.abs(dx) > 0.9) run = true;
    }
    if (tJump || tapJump.size) jump = true;
    if (tRun) run = true;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let padPause = false;
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0, b = (i) => p.buttons[i] && p.buttons[i].pressed;
      if (ax < -0.4 || b(14)) left = true; if (ax > 0.4 || b(15)) right = true;
      if (ay < -0.5 || b(12)) up = true; if (ay > 0.5 || b(13)) down = true;
      if (b(0)) jump = true; if (b(1) || b(2) || b(7) || b(5)) run = true;
      if (b(9)) padPause = true;
    }
    if (padPause && !padPausePrev && inGame) paused ? resume() : pause();
    padPausePrev = padPause;
    inp.left = left; inp.right = right; inp.up = up; inp.down = down; inp.jump = jump; inp.run = run;
    G.setInput(inp);
  }

  // ================================================================ Audio
  let audioReady = false;
  function initAudio() {
    if (audioReady || !A()) return;
    try {
      A().init(); audioReady = true;
      A().setMusicVolume(S.music / 100); A().setSfxVolume(S.sfx / 100); A().setMuted(S.muted);
      if (!inGame && !$('menu').hidden) A().music('title');
    } catch (err) { console.warn('Audio', err); }
  }
  function toggleSound() {
    S.muted = !S.muted; save.write();
    if (A()) A().setMuted(S.muted);
    $('btnSound').textContent = S.muted ? '🔇' : '🔊';
  }
  $('btnSound').textContent = S.muted ? '🔇' : '🔊';
  $('btnSound').addEventListener('click', () => { initAudio(); toggleSound(); });

  // ================================================================ Menüs
  const overlays = ['menu', 'levelsOv', 'settingsOv', 'helpOv', 'introOv', 'pauseOv', 'msgOv', 'overOv', 'winOv'];
  let backTo = 'menu';
  function show(id) {
    for (const o of overlays) $(o).hidden = o !== id;
    document.body.classList.toggle('in-menu', !!id && id !== 'introOv');
  }
  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms || 1600);
  }

  function drawFrameTo(cv, name, scale) {
    const f = G.sprites && G.sprites.frames[name];
    if (!f) return;
    cv.width = f.w * (scale || 1); cv.height = f.h * (scale || 1);
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(G.sprites.canvas, f.x, f.y, f.w, f.h, 0, 0, cv.width, cv.height);
  }

  function refreshMenu() {
    $('best').textContent = 'Rekord: ' + S.best;
    const L = G.levels[S.last] || G.levels[0];
    const cont = S.unlocked > 0 && L;
    $('btnContinue').hidden = !cont;
    if (cont) $('btnContinue').textContent = 'Weiter: Welt ' + L.id;
  }
  function openMenu() {
    inGame = false; paused = false;
    $('hud').hidden = true;
    G.showTitle();
    refreshMenu(); show('menu');
    if (A()) A().music('title');
  }

  function buildLevelGrid() {
    const grid = $('levelGrid'); grid.textContent = '';
    const names = SJB.WORLD_NAMES || [];
    G.levels.forEach((L, i) => {
      const w = parseInt(L.id, 10);
      if (i === 0 || parseInt(G.levels[i - 1].id, 10) !== w) {
        const h = document.createElement('div'); h.className = 'world';
        h.textContent = 'Welt ' + w + (names[w - 1] ? ' – ' + names[w - 1] : ''); grid.appendChild(h);
      }
      const b = document.createElement('button'); b.className = 'lvl';
      b.innerHTML = L.id + '<small></small>'; b.querySelector('small').textContent = L.name || '';
      b.disabled = i > S.unlocked;
      if (S.done.includes(L.id)) b.classList.add('done');
      b.addEventListener('click', () => startGame(i));
      grid.appendChild(b);
    });
  }

  $('btnStart').addEventListener('click', () => startGame(0));
  $('btnContinue').addEventListener('click', () => startGame(S.last || 0));
  $('btnLevels').addEventListener('click', () => { buildLevelGrid(); backTo = 'menu'; show('levelsOv'); });
  $('btnSettings').addEventListener('click', () => { backTo = 'menu'; openSettings(); });
  $('btnSettings2').addEventListener('click', () => { backTo = 'pauseOv'; openSettings(); });
  $('btnHelp').addEventListener('click', () => { backTo = 'menu'; show('helpOv'); });
  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { show(backTo); sfx('select'); }));

  function openSettings() {
    $('volMusic').value = S.music; $('volSfx').value = S.sfx; $('optSwipe').checked = S.swipeJump; $('optAutoRun').checked = S.autoRun;
    show('settingsOv');
  }
  $('volMusic').addEventListener('input', (e) => { S.music = +e.target.value; save.write(); initAudio(); if (A()) A().setMusicVolume(S.music / 100); });
  $('volSfx').addEventListener('input', (e) => { S.sfx = +e.target.value; save.write(); initAudio(); if (A()) { A().setSfxVolume(S.sfx / 100); A().sfx('coin'); } });
  $('optSwipe').addEventListener('change', (e) => { S.swipeJump = e.target.checked; save.write(); });
  $('optAutoRun').addEventListener('change', (e) => { S.autoRun = e.target.checked; save.write(); });
  $('btnReset').addEventListener('click', () => {
    if (!confirm('Spielstand (freigeschaltete Level und Rekord) wirklich löschen?')) return;
    S.best = 0; S.unlocked = 0; S.done = []; S.last = 0; save.write(); toast('Spielstand gelöscht'); refreshMenu();
  });
  const sfx = (n) => { if (A()) A().sfx(n); };

  function startGame(index) {
    initAudio(); sfx('select');
    inGame = true; paused = false;
    $('hud').hidden = false;
    show(null);
    G.newGame(index);
    resize();
    acc = 0; last = performance.now();
  }
  function pause() {
    if (!inGame || paused || G.mode === 'win') return;
    paused = true; sfx('pause');
    if (A()) A().suspend();
    show('pauseOv');
  }
  function resume() {
    if (!paused) return;
    paused = false; show(null);
    if (A()) A().resume();
    last = performance.now(); acc = 0;
  }
  $('btnPause').addEventListener('click', () => (paused ? resume() : pause()));
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', () => { if (A()) A().resume(); paused = false; show(null); G.lives = Math.max(G.lives, 1); G.startLevel(G.levelIndex, false); });
  $('btnToMenu').addEventListener('click', () => { if (A()) A().resume(); openMenu(); });
  $('btnRetry').addEventListener('click', () => { const w = parseInt(G.level.id, 10); const i = G.levels.findIndex((l) => parseInt(l.id, 10) === w); startGame(Math.max(0, i)); });
  $('btnOverMenu').addEventListener('click', openMenu);
  $('btnWinMenu').addEventListener('click', openMenu);
  $('btnMsg').addEventListener('click', () => { show(null); sfx('select'); G.continueAfterCastle(); });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (inGame) pause(); if (A()) A().suspend(); } else if (!paused && A()) A().resume();
  });

  const fsEl = document.documentElement;
  if (document.fullscreenEnabled || document.webkitFullscreenEnabled) {
    $('btnFull').hidden = false;
    $('btnFull').addEventListener('click', () => {
      const inFs = document.fullscreenElement || document.webkitFullscreenElement;
      if (inFs) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl);
    });
  }

  // ================================================================ Rückrufe der Engine
  const pad = (n, l) => String(Math.max(0, n | 0)).padStart(l, '0');
  const ui = {
    onHud() {
      $('hScore').textContent = pad(G.score, 6);
      $('hCoins').textContent = pad(G.coins, 2);
      $('hWorld').textContent = G.level ? G.level.id : '';
      $('hTime').textContent = pad(G.time, 3);
      $('hTimeChip').classList.toggle('warn', G.time <= 100 && G.mode === 'play');
      $('hLives').textContent = G.lives;
    },
    onIntro(L, lives) {
      $('introWorld').textContent = 'WELT ' + L.id;
      $('introName').textContent = L.name || '';
      $('introLivesN').textContent = '× ' + lives;
      drawFrameTo($('introJoh'), 'joh_s_stand', 1);
      show('introOv');
    },
    onToast: (m) => toast(m),
    onGameOver() {
      if (G.score > S.best) { S.best = G.score; save.write(); }
      $('overText').textContent = 'Punkte: ' + G.score + ' · Weiter ab Welt ' + parseInt(G.level.id, 10) + '-1';
      show('overOv');
    },
    onLevelDone(i) {
      const L = G.levels[i];
      if (!S.done.includes(L.id)) S.done.push(L.id);
      S.unlocked = Math.max(S.unlocked, Math.min(i + 1, G.levels.length - 1));
      S.last = Math.min(i + 1, G.levels.length - 1);
      if (G.score > S.best) S.best = G.score;
      save.write();
    },
    onCastleEnd(fin) {
      if (fin) {
        $('msgTitle').textContent = 'Lina ist frei!';
        $('msgText').textContent = '„Joh! Ich wusste, dass du kommst! Baron Grollhorn ist in die Lava geplumpst – jetzt gehen wir nach Hause ins Sonnental.“';
      } else {
        const w = parseInt(G.level.id, 10);
        const hints = [
          '„Danke, Joh! Ich bin Funki, das Glühwürmchen. Lina war hier – aber der Baron hat sie zur Muschelküste gebracht!“',
          '„Puh, gerettet! Lina wurde in einer Eiskutsche zum Frostgipfel gefahren. Zieh dich warm an, Joh!“',
          '„Du bist ja schnell! Lina ist im Glutberg – der letzten Burg des Barons. Pass auf die Lava auf!“',
        ];
        $('msgTitle').textContent = 'Danke, Joh!';
        $('msgText').textContent = hints[(w - 1) % hints.length];
      }
      show('msgOv');
      ui.onLevelDone(G.levelIndex);
    },
    onWin() {
      inGame = false;
      if (G.score > S.best) { S.best = G.score; save.write(); }
      $('winScore').textContent = G.score + ' Punkte';
      $('winBest').textContent = 'Rekord: ' + S.best;
      $('hud').hidden = true;
      show('winOv');
      if (A()) A().music('finale');
    },
  };

  // ================================================================ Schleife
  const STEP = 1000 / 60;
  let last = performance.now(), acc = 0, fps = 60;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = now - last; last = now;
    if (dt > 250) dt = 250;
    fps += (1000 / Math.max(dt, 1) - fps) * 0.05;
    if (inGame && !paused) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) { readInput(); G.update(); acc -= STEP; n++; }
      if (n >= 5) acc = 0;
      if (G.mode !== 'intro' && !$('introOv').hidden) show(null);
    } else if (!inGame && G.mode === 'title') {
      acc += dt;
      while (acc >= STEP) { G.titleScroll(); acc -= STEP; }
    }
    G.render();
  }

  // ================================================================ Start
  function fatal(msg) {
    show('menu');
    $('btnStart').hidden = true; $('btnLevels').hidden = true;
    const p = document.createElement('p'); p.textContent = msg; p.style.color = '#ff8a8a';
    $('menu').querySelector('.card').appendChild(p);
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (inGame) pause(); }, false);
  canvas.addEventListener('webglcontextrestored', () => { try { G.init(canvas, ui); resize(); } catch (err) { fatal('Grafik-Neustart fehlgeschlagen.'); } }, false);

  try {
    if (!G.init(canvas, ui)) { fatal('Dein Gerät/Browser unterstützt kein WebGL.'); return; }
    resize();
    drawFrameTo($('logo'), 'logo', 2);
    openMenu();
    requestAnimationFrame(frame);
  } catch (err) {
    console.error(err); fatal('Spiel konnte nicht gestartet werden: ' + err.message);
  }

  // Test-Schnittstelle für automatische Prüfungen (keine Netzwerkfunktion)
  window.__GAME_DEBUG__ = {
    getState: () => {
      const p = G.player || { x: 0, y: 0 };
      return Object.assign(G.debugInfo(), {
        running: inGame && !paused, x: p.x / 16, z: p.y / 16, fps: Math.round(fps),
        webgl: G.R ? G.R.webgl : 0, dpr: dprUsed,
      });
    },
    start: () => startGame(0),
    startLevel: (i) => startGame(i),
    game: G,
  };
})();
