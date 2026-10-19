// Spiel-Controller: Hauptschleife, Szenen (Titel, Lager, Mission), Laden, Abschluss.

const TIPS = [
  'Halte <b>Rechtsklick</b>, um den Bogen zu spannen – voll gespannte Pfeile treffen härter.',
  'Mit <b>Umschalt</b> rollst du durch Angriffe hindurch – während der Rolle bist du unverwundbar.',
  '<b>Rote Bodenmarkierungen</b> zeigen, wo gleich ein Angriff einschlägt.',
  'Artefakte kosten <b>Essenz</b>. Besiegte Gegner hinterlassen Essenz-Funken.',
  'Am <b>Leuchtfeuer</b> setzt du deinen Rückkehrpunkt.',
  'Rissige Wände lassen sich zerschlagen – dahinter wartet oft eine goldene Truhe.',
  'Beim <b>Runenschmied</b> setzt du Runenbücher in deine Ausrüstung ein.',
  'Bei der <b>Schmiedin</b> kannst du Eigenschaften neu würfeln und Gegenstände verbessern.',
  'Vier Teile desselben Rüstungssets schalten einen starken Set-Bonus frei.',
  'Mit <b>F5</b> speicherst du jederzeit als Datei, mit <b>F9</b> lädst du.',
  'Höhere <b>Bedrohung</b> bedeutet stärkere Gegner – aber auch bessere Beute.',
  'Verderbte Gegner leuchten violett und haben besondere Eigenschaften.',
  'Springe mit der <b>Leertaste</b> und greife in der Luft an, um eine Schockwelle auszulösen.',
  'Mit <b>V</b> wechselst du zwischen Schulterkamera und isometrischer Ansicht.',
  'Nebenquests bringen Gold, Splitter und manchmal besondere Beute.',
  'Talismane wirken immer – ganz ohne Essenz.',
  'Die <b>Splitterflut</b> öffnet Risse, aus denen Verderbte mit Splittern kommen.',
  'Zerlege überflüssige Gegenstände im Inventar für Gold und Splitter.',
  'Mit <b>M</b> öffnest du die Karte des Ortes – Ziele und Truhen sind dort markiert.',
  'Ein voller <b>Köcher</b> entscheidet manchen Kampf – sammle Pfeilbündel unterwegs ein.',
  'Wer nach einem Treffer sofort <b>rollt</b>, entkommt den meisten Folgeangriffen.',
  'Bosse kündigen ihre stärksten Angriffe an – achte auf Leuchten, Brüllen und Bodenzeichen.',
  'Im Lager <b>Lichtwacht</b> warten Händler, Schmiedin und Runenschmied auf deine Rückkehr.',
  'Geheime Orte findest du, wenn du bestimmte Level abschließt – halte die Augen offen.',
  'Truhen hinter Rissen in der Wand enthalten oft seltene Beute.',
  'Höhere Bedrohung lohnt sich erst, wenn deine Ausrüstung mithält.',
];

const STUDIO_ENV = { sunDir: V3.norm([0.4, 0.8, 0.6]), sunCol: [1.2, 1.1, 1.0], skyCol: [0.35, 0.3, 0.28], groundCol: [0.12, 0.1, 0.08], fogCol: [0.06, 0.05, 0.04], fogDen: 0.0, zenith: [0.05, 0.04, 0.03], horizon: [0.16, 0.12, 0.09], stars: 0, shadowExtent: 6 };
const GAME = {
  last: 0, acc: 0, fpsT: 0, frames: 0, fps: 60,
  boot() {
    const canvas = document.getElementById('gl');
    try { G.R = new Renderer(canvas); }
    catch (e) { const b = document.getElementById('boot'); if (b) b.remove(); document.getElementById('ui').innerHTML = `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font:20px sans-serif;text-align:center;padding:40px">Dein Browser unterstützt leider kein WebGL2.<br><br><small>${e.message}</small></div>`; return; }
    G.cam = new Camera(); G.camCtl = new CameraController(G.cam);
    INPUT.init(canvas); UI.init();
    loadSettings(); G.R.setQuality(G.settings.quality); G.camCtl.setMode(G.settings.camera);
    window.addEventListener('keydown', (e) => this.globalKeys(e));
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    this.toTitle();
    window.__game = { G, GAME, UI, CUTSCENE, SAVE, LEVEL_BY_ID, LEVELS, riftSpec, DB, ENEMIES, spawnEnemy, genItem, RNG, BIOMES, HUD, INPUT, MB, MESHES, MESH_INFO, regMesh, buildMesh, bakeInto, MAT, M4, FX, HEROES, heroDef, mkRig, drawRig, animate, weaponAttach };
  },
  globalKeys(e) {
    if (G.mode !== 'level' && G.mode !== 'hub') return;
    if (e.code === 'F5') { e.preventDefault(); SAVE.exportFile(); }
    if (e.code === 'F9') { e.preventDefault(); this.loadFromFile(); }
  },
  async loadFromFile() {
    const prof = await SAVE.importFile(); if (!prof) return;
    G.profile = prof; store.set(SAVE.slotKey, prof);
    UI.closeAll(); UI.toast('Spielstand geladen', 'good'); AUDIO.play('save', 0.8);
    if (prof.current) { const s = prof.current; const spec = s.rift ? riftSpec(s.rift) : LEVEL_BY_ID[s.levelId]; if (spec) return this.startLevel(spec, s.threat, s); }
    return this.enterHub();
  },
  // ---------- Hauptschleife ----------
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    let rdt = clamp((now - this.last) / 1000, 0, 0.05); this.last = now; // rAF-Zeit kann anfangs vor performance.now() liegen
    G.realDt = rdt;
    if (this.loading) { UI.update(rdt); INPUT.endFrame(); return; } // Ladebildschirm: Welt wird gerade gebaut
    this.frames++; this.fpsT += rdt; if (this.fpsT >= 1) { this.fps = this.frames / this.fpsT; this.frames = 0; this.fpsT = 0; }
    INPUT.pollPad();
    // Hitstop
    let dt = rdt * G.timeScale;
    if (G.hitstop > 0) { G.hitstop -= rdt; dt *= 0.08; }
    G.dt = dt; G.time += dt;
    if (G.profile && (G.mode === 'level' || G.mode === 'hub')) G.profile.stats.playtime = (G.profile.stats.playtime || 0) + rdt;
    this.handleInput();
    CUTSCENE.update(rdt);
    const playing = (G.mode === 'level' || G.mode === 'hub' || G.mode === 'title') && G.run;
    if (playing && !G.uiBlock) { G.run.update(dt); FX.update(dt, G.run.world); }
    else if (playing && G.mode === 'title') { G.run.update(dt); FX.update(dt, G.run.world); }
    if (G.mode === 'title' && this.titleCam) this.titleCam(rdt);
    else if (G.run && G.player) G.camCtl.update(rdt, G.player, G.run.world);
    // Post-Effekte
    const po = G.R.post;
    po.hurt = clamp((G.hurtFlash || 0) * 0.6 + (G.player && G.player.alive && G.player.hp / G.player.maxHp < 0.25 ? 0.15 + Math.sin(G.time * 5) * 0.08 : 0), 0, 0.9);
    po.gray = G.player && !G.player.alive ? Math.min(1, G.player.deadT * 0.8) : 0;
    po.flash = Math.max(0, po.flash - rdt * 2);
    po.tint = G.run && G.run.envTint ? G.run.envTint : (G.run && G.run.bio ? G.run.bio.tint || [1, 1, 1] : [1, 1, 1]);
    this.render();
    UI.update(rdt);
    HUD.update(rdt);
    INPUT.endFrame();
  },
  handleInput() {
    if (G.cutscene) return;
    const top = UI.top();
    if (INPUT.hit('pause')) {
      if (UI.dlg) UI.closeDialog();
      else if (top) { if (top.def.noEsc !== true) UI.close(); }
      else if (G.mode === 'level' || G.mode === 'hub') UI.open('pause');
      INPUT.consume('pause');
    }
    if (G.uiBlock) { if (top && top.def.onKey) { for (const k of INPUT.pressed) top.def.onKey(k, top); } return; }
    if (G.mode !== 'level' && G.mode !== 'hub') return;
    if (INPUT.hit('inventory')) UI.open('inventory');
    if (INPUT.hit('map') && G.mode === 'level') UI.open('levelmap');
    if (INPUT.hit('camera')) { G.settings.camera = G.settings.camera === 'third' ? 'iso' : 'third'; saveSettings(); UI.toast(G.settings.camera === 'third' ? 'Kamera: Schulteransicht' : 'Kamera: Isometrisch'); }
  },
  render() {
    const R = G.R;
    R.time = G.time;
    R.beginFrame();
    if (G.studio && G.player) {
      // Studioansicht (Inventar): nur der Held vor dunklem Hintergrund
      const p = G.player;
      p.draw(R);
      R.pushCube(p.x, p.y - 0.2, p.z, 2.6, 0.4, 2.6, 0.32, 0.27, 0.22, 0, 0.2, 1, 0, MAT.stone);
      R.pushCube(p.x, p.y - 0.55, p.z, 3.0, 0.4, 3.0, 0.26, 0.22, 0.18, 0, 0.2, 1, 0, MAT.stone);
      R.pushDecal(p.x, p.y + 0.02, p.z, 1.6, 5, 1, 0.8, 0.4, 0.5);
      R.addLight(p.x + 2, p.y + 3, p.z + 2, 9, 1.6, 1.3, 1.0);
      R.addLight(p.x - 2.5, p.y + 1.5, p.z - 1, 7, 0.4, 0.6, 1.3);
      R.render({ chunks: [], water: null }, G.cam, STUDIO_ENV, [p.x, p.y, p.z]);
      return;
    }
    if (G.run && G.run.world) {
      G.run.world.remesh(R, 4);
      G.run.draw(R);
      if (G.drawHooks) for (const f of G.drawHooks) f(R);
      if (G.player && !G.player.hiddenCine && (G.mode !== 'title')) { /* Spieler ist Teil der Entitäten */ }
      FX.draw(R);
      const env = G.run.env;
      const focus = G.player ? [G.player.x, G.player.y, G.player.z] : G.cam.target;
      R.render(G.run.world, G.cam, env, focus);
    } else {
      if (G.drawHooks) for (const f of G.drawHooks) f(R);
      R.render({ chunks: [], water: null }, G.cam, BIOMES.auen.env, [0, 0, 0]);
    }
  },
  // ---------- Szenen ----------
  clearScene() {
    if (G.run && G.run.world) G.run.world.dispose(G.R);
    G.run = null; G.player = null; FX.clear(); HUD.show(false); UI.setPrompt(null);
    UI.beginLabels(); UI.endLabels();
  },
  async toTitle() {
    G.mode = 'title'; UI.closeAll(); this.clearScene();
    UI.fadeSet(1);
    // Titelszene: eigene 3D-Bühne (Heldenlager auf der Klippe, 84c/84d). Rückfall: das Lager als Kulisse.
    let run = null;
    try { if (typeof StageRun === 'function') run = new StageRun(); } catch (e) { console.error('Titelbühne:', e); run = null; }
    if (run) {
      G.run = run; G.player = null;
      buildTextures(G.R.gl, run.world.pal, 3);
      this.titleCam = (dt) => run.camera(dt, G.cam);
    } else {
      run = buildHubRun(true);
      G.run = run; G.player = null;
      buildTextures(G.R.gl, run.world.pal, 3); run.world.remesh(G.R);
      let a = 0;
      this.titleCam = (dt) => { a += dt * 0.05; const c = run.hubCenter; G.camCtl.startCine({ pos: [c[0] + Math.sin(a) * 26, c[1] + 11, c[2] + Math.cos(a) * 26], target: [c[0], c[1] + 3, c[2]], fov: 48 }); G.camCtl.update(dt, null, run.world); };
    }
    AUDIO.setSong('title');
    UI.open('title');
    const boot = document.getElementById('boot'); if (boot) { boot.classList.add('off'); setTimeout(() => boot.remove(), 1000); }
    await UI.fadeTo(0, 1.6);
  },
  async newGame(heroId) {
    G.profile = newProfile(heroId);
    G.profile.flags.newGame = true;
    SAVE.autosave();
    await this.enterHub(true);
  },
  async continueGame() {
    const prof = SAVE.loadLocal(); if (!prof) return;
    G.profile = prof;
    if (prof.current) { const s = prof.current; const spec = s.rift ? riftSpec(s.rift) : LEVEL_BY_ID[s.levelId]; if (spec) return this.startLevel(spec, s.threat, s); }
    return this.enterHub();
  },
  async enterHub(first = false) {
    UI.closeAll(); this.titleCam = null;
    await UI.fadeTo(1, 0.5);
    this.clearScene();
    G.mode = 'hub';
    const run = buildHubRun(false);
    G.run = run;
    buildTextures(G.R.gl, run.world.pal, 3); run.world.remesh(G.R);
    const sp = run.start;
    G.player = new Player(G.profile, sp[0], sp[1], sp[2]); G.player.yaw = run.startYaw || 0;
    run.entities.push(G.player);
    G.camCtl.yaw = G.player.yaw + Math.PI; G.camCtl.tgt = [sp[0], sp[1] + 1.6, sp[2]];
    G.camCtl.endCine(); G.camCtl.blend = 0;
    AUDIO.setSong('hub'); AUDIO.setIntensity(0.1);
    G.profile.current = null; SAVE.autosave();
    HUD.show(true);
    UI.syncBlock();
    await UI.fadeTo(0, 0.8);
    if (first && CUTSCENE.scripts.intro && !G.profile.flags.cut_intro) await CUTSCENE.play('intro');
    // Rückkehr-Szene nach einem Level: 'hub_<levelId>' (einmalig)
    const ld = G.profile.lastDone; G.profile.lastDone = null;
    if (ld && CUTSCENE.scripts['hub_' + ld] && !G.profile.flags['cut_hub_' + ld]) await CUTSCENE.play('hub_' + ld, { run });
    if (run.onEnter) run.onEnter();
  },
  // ---------- Ladebildschirm: gemalte Vorschau, Kapitel/Level, Auftrag, Tipp, Fortschritt ----------
  showLoading(spec, threat = 1) {
    const el = $('#loading'); el.className = '';
    const ch = spec.chapter ? CHAPTERS[spec.chapter - 1] : null;
    const bio = BIOMES[spec.biome] ? spec.biome : 'auen';
    const kick = spec.rift ? 'Splitterriss · Tiefe ' + (spec.depth || 1) : ch ? `Kapitel ${ch.n} · ${ch.name}` : 'Geheimer Ort';
    const sub = spec.rift ? 'Je tiefer, desto gefährlicher – und lohnender.' : ch ? (spec.idx ? `Ort ${spec.idx} von ${ch.levels.length} · ${ch.sub}` : ch.sub) : (BIOMES[bio] && BIOMES[bio].name) || '';
    const obj = typeof OBJECTIVES !== 'undefined' ? OBJECTIVES[spec.obj] : null;
    const boss = spec.boss && typeof BOSS_DEFS !== 'undefined' ? BOSS_DEFS[spec.boss] : null;
    const tip = rnd.pick(TIPS);
    el.innerHTML = `<div class="ld-art"><canvas class="ld-bg"></canvas><canvas class="ld-pv"></canvas></div><div class="ld-vig"></div>
      <div class="ld-frame"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i></div>
      <div class="ld-head"><div class="ld-kick">${kick}</div><div class="ld-name">${spec.name}</div><div class="ld-sub">${sub}</div></div>
      <div class="ld-goal"><div class="ld-lab">Auftrag</div><div class="ld-gt">${obj ? obj.name : 'Erkunde den Ort'}</div>${spec.desc ? `<div class="ld-gd">${spec.desc}</div>` : ''}
        <div class="ld-meta"><span>Bedrohung <b>${threat}</b></span><span>Empf. Stufe <b>${spec.baseLevel || 1}</b></span>${boss ? `<span class="boss">Wächter <b>${boss.name}</b></span>` : ''}${spec.secret ? '<span class="sec"><b>Geheimer Ort</b></span>' : ''}</div></div>
      <div class="ld-tip"><div class="ld-lab">Tipp</div><div>${tip}</div></div>
      <div class="ld-prog"><div class="ld-pt"><i class="ld-gem"></i><span>Die Reise beginnt …</span><em>0 %</em></div><div class="ld-bar"><i></i></div></div>`;
    try { paintLoadingArt(el.querySelector('.ld-bg'), bio, spec.seed || 7); } catch (e) { console.warn(e); }
    this.loadProgress(el, 0.03);
    return el;
  },
  loadProgress(el, p, text) {
    const bar = el.querySelector('.ld-bar i'), em = el.querySelector('.ld-pt em'), sp = el.querySelector('.ld-pt span');
    if (bar) bar.style.width = (clamp(p, 0, 1) * 100).toFixed(1) + '%';
    if (em) em.textContent = Math.round(clamp(p, 0, 1) * 100) + ' %';
    if (text && sp) sp.textContent = text;
  },
  // Fortschritt zeigen und den Browser einmal zeichnen lassen
  async loadStep(el, p, text) {
    this.loadProgress(el, p, text);
    // zwei Bilder abwarten (Anzeige aktualisieren); Zeitgrenze, falls der Tab im Hintergrund liegt
    await new Promise((r) => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => requestAnimationFrame(f)); setTimeout(f, 150); });
  },
  async startLevel(spec, threat = 1, snapshot = null) {
    UI.closeAll(); this.titleCam = null;
    await UI.fadeTo(1, 0.45);
    this.loading = true;
    this.clearScene();
    const el = this.showLoading(spec, threat);
    const t0 = performance.now();
    await UI.fadeTo(0, 0.35);
    let run;
    try {
      await this.loadStep(el, 0.1, 'Die Welt wird geformt …');
      G.mode = 'level';
      run = new Run(spec, { threat, done: snapshot ? snapshot.done : [] });
      G.run = run;
      run.build();
      await this.loadStep(el, 0.5, 'Farben werden angemischt …');
      buildTextures(G.R.gl, run.world.pal, spec.seed);
      await this.loadStep(el, 0.64, 'Mauern und Wege entstehen …');
      run.world.remesh(G.R);
      const sp = snapshot && snapshot.player ? [snapshot.player.x, snapshot.player.y, snapshot.player.z] : run.start;
      const p = G.player = new Player(G.profile, sp[0], sp[1], sp[2]);
      run.entities.push(p);
      // Blick zum zweiten Raum
      const r1 = run.L.rooms[1] || run.L.rooms[0];
      p.yaw = Math.atan2(r1.x - p.x, r1.z - p.z);
      if (snapshot) { run.restore(snapshot); if (snapshot.player) { p.hp = Math.max(1, snapshot.player.hp); p.ess = snapshot.player.ess; p.ammo = snapshot.player.ammo; p.yaw = snapshot.player.yaw || p.yaw; } }
      G.camCtl.yaw = p.yaw + Math.PI; G.camCtl.pitch = 0.42; G.camCtl.tgt = [p.x, p.y + 1.6, p.z];
      await this.loadStep(el, 0.8, 'Gegner beziehen Stellung …');
      // gemaltes Vorschaubild über der Skizze einblenden
      try { this.paintPreview(run, el.querySelector('.ld-pv')); el.classList.add('pv'); } catch (e) { console.warn(e); }
      await this.loadStep(el, 1, 'Bereit!');
      el.classList.add('ready');
    } catch (e) {
      // Fehler beim Aufbau: Ladebildschirm schließen und ins Lager zurück (statt hängen zu bleiben)
      console.error('Level konnte nicht geladen werden:', e);
      this.loading = false; el.className = 'hidden'; el.innerHTML = '';
      if (G.profile) { setTimeout(() => UI.toast('Der Ort konnte nicht geladen werden.', 'warn'), 1200); return this.enterHub(); }
      return this.toTitle();
    }
    const wait = Math.max(0, 2300 - (performance.now() - t0));
    await new Promise((r) => setTimeout(r, wait));
    AUDIO.setSong(run.bio.song); AUDIO.setIntensity(0.1);
    el.classList.add('out');
    await UI.fadeTo(1, 0.4);
    this.loading = false;
    el.className = 'hidden'; el.innerHTML = '';
    HUD.show(true); UI.syncBlock();
    SAVE.autosave();
    await UI.fadeTo(0, 0.6);
    if (!snapshot) {
      const ch = spec.chapter ? CHAPTERS[spec.chapter - 1] : null;
      const intro = spec.story && CUTSCENE.scripts[spec.story] ? spec.story : (CUTSCENE.scripts['lv_' + spec.id] ? 'lv_' + spec.id : null);
      if (intro && !G.profile.flags['cut_' + intro]) await CUTSCENE.play(intro, { spec, run });
      else await CUTSCENE.play('levelIntro', { name: spec.name, kicker: spec.rift ? 'Splitterriss' : ch ? `Kapitel ${ch.n} · Level ${spec.idx}` : 'Geheimer Ort', sub: run.event ? `${run.event.name}: ${run.event.desc}` : spec.desc });
    }
  },
  // Vorschau: Blick über die mittleren Räume Richtung Ziel, mit Malfilter (post.paint)
  paintPreview(run, canvas) {
    const R = G.R, L = run.L, mid = L.rooms[Math.min(2, L.rooms.length - 1)];
    const end = run.endRoom();
    const cam = G.cam;
    const dx = end.x - mid.x, dz = end.z - mid.z, dl = Math.hypot(dx, dz) || 1;
    // erhöhte Schrägsicht (über Baumkronen und Deko hinweg)
    cam.pos = [mid.x - dx / dl * 13 + 7, mid.h + 23, mid.z - dz / dl * 13 + 9]; cam.target = [lerp(mid.x, end.x, 0.3), mid.h, lerp(mid.z, end.z, 0.3)]; cam.fov = 50 * Math.PI / 180;
    // Kamera aus Wänden heben
    for (let i = 0; i < 20 && !run.world.clearAt(cam.pos[0], cam.pos[2], cam.pos[1] - 1, 2); i++) cam.pos[1] += 2;
    R.post.paint = 1; R.time = 1;
    R.beginFrame(); run.draw(R); FX.draw(R);
    // etwas klarere Sicht als im Spiel (weniger Nebel), damit das Vorschaubild trägt
    const env = Object.assign({}, run.env, { fogDen: (run.env.fogDen || 0.01) * 0.6 });
    R.render(run.world, cam, env, cam.target);
    canvas.width = R.canvas.width; canvas.height = R.canvas.height;
    canvas.getContext('2d').drawImage(R.canvas, 0, 0);
    R.post.paint = 0;
  },
  async onLevelComplete(run) {
    const prof = G.profile, spec = run.spec;
    const first = !prof.progress.done[spec.id];
    prof.progress.done[spec.id] = Math.max(prof.progress.done[spec.id] || 0, run.threat);
    if (spec.rift) prof.progress.riftMax = Math.max(prof.progress.riftMax || 0, spec.depth);
    if (first && !spec.rift) prof.progress.threatMax = Math.min(10, Math.max(prof.progress.threatMax, 1 + Math.floor(Object.keys(prof.progress.done).length / 4)));
    prof.stats.levels = (prof.stats.levels || 0) + 1;
    // Belohnung
    const bonusGold = Math.round((40 + spec.baseLevel * 12) * (1 + run.threat * 0.15));
    run.addGold(bonusGold);
    const r = RNG((Math.random() * 1e9) | 0);
    const rewards = [];
    for (let i = 0; i < 2 + (spec.boss ? 2 : 0); i++) { const it = genItem(r, { power: run.lootPower + 1, threat: run.threatTier, luck: run.lootLuck + 0.3, minRarity: spec.boss && i === 0 ? 2 : 0, rift: spec.rift && r() < 0.3 }); rewards.push(it); prof.inv.unshift(it); }
    if (spec.boss) prof.shards += 3;
    // Geheimlevel freischalten
    for (const s of SECRET_LEVELS) if (s.unlock === spec.id && !prof.progress.secrets[s.id]) { prof.progress.secrets[s.id] = true; setTimeout(() => UI.toast('Neuer geheimer Ort entdeckt: ' + s.name, 'gold'), 1200); }
    // Lager-Quests: Levelfortschritt
    if (typeof QUESTS_onLevelDone === 'function') QUESTS_onLevelDone(spec, run);
    prof.current = null;
    SAVE.autosave();
    AUDIO.setSong('victory'); AUDIO.setIntensity(0.4);
    G.player.cheer = true; G.player.invuln = 999;
    prof.lastDone = spec.id;
    const outro = CUTSCENE.scripts['out_' + spec.id] ? 'out_' + spec.id : null;
    if (outro && !prof.flags['cut_' + outro]) await CUTSCENE.play(outro, { spec, run });
    UI.open('results', { run, rewards, bonusGold, first });
  },
  async onLevelFailed(run, reason) {
    G.profile.current = null; SAVE.autosave();
    AUDIO.setIntensity(0); AUDIO.play('roar', 0.4, 0.6);
    UI.open('failed', { run, reason });
  },
};

// ---------- Ladebildschirm-Kunst: sofort gemalte Landschaft je Biom (bis die 3D-Vorschau fertig ist) ----------
const LOAD_ART = {
  auen: { sky: ['#4f9be0', '#ffe0a8'], sun: '#fff3c8', layers: ['#a8c4d8', '#86b46e', '#5f9a48', '#3a7030'], deco: 'trees', fx: 'pollen', fg: '#1c3416' },
  nebelforst: { sky: ['#2e4a5a', '#a8c8bc'], sun: '#e8fff0', layers: ['#86a6a2', '#55806e', '#37604f', '#1f3c31'], deco: 'pines', fx: 'fireflies', mist: '#cfe4dc', fg: '#0c1a14' },
  glutschlucht: { sky: ['#d8642e', '#ffd890'], sun: '#fff2b8', layers: ['#eab07a', '#cc7c48', '#a85a32', '#6a321c'], deco: 'mesa', fx: 'dust', fg: '#34160c' },
  frostgipfel: { sky: ['#3f6fc0', '#dceeff'], sun: '#ffffff', layers: ['#ccdcf2', '#a2bee4', '#7c9acc', '#46669a'], deco: 'peaks', fx: 'snow', fg: '#1a2a48' },
  moorgrund: { sky: ['#26363a', '#90a684'], sun: '#dcf2a4', layers: ['#6e8674', '#4c6452', '#344a3a', '#1c2c22'], deco: 'swamp', fx: 'fireflies', mist: '#aac4a2', fg: '#0a160e' },
  kristallhoehlen: { sky: ['#0c0820', '#2c3c70'], sun: '#8ad8ff', layers: ['#30306a', '#262454', '#1c1a40', '#100e26'], deco: 'caves', fx: 'motes', fg: '#05040c' },
  prismawelt: { sky: ['#6646d4', '#ffbce8'], sun: '#ffffff', layers: ['#dcacf2', '#ac8ce8', '#7c6ad2', '#4a3a9c'], deco: 'prism', fx: 'sparkles', fg: '#1e1646' },
  aschenzitadelle: { sky: ['#1a0a10', '#c84c2a'], sun: '#ffb460', layers: ['#7c3c32', '#5c2c26', '#3c1c1a', '#1e0c0c'], deco: 'citadel', fx: 'embers', fg: '#080303' },
  riss: { sky: ['#10051c', '#7c2cba'], sun: '#e4a4ff', layers: ['#5c2c8c', '#44226c', '#30184c', '#1a0a2a'], deco: 'rift', fx: 'sparkles', fg: '#07020e' },
};
LOAD_ART.lager = LOAD_ART.auen;
function paintLoadingArt(cv, bio, seed) {
  const W = 960, H = 540, A = LOAD_ART[bio] || LOAD_ART.auen, r = RNG((seed * 7919 + 13) >>> 0);
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const cc = (h, f) => { const c = hexRGB(h); return [clamp(c[0] * f * 255, 0, 255) | 0, clamp(c[1] * f * 255, 0, 255) | 0, clamp(c[2] * f * 255, 0, 255) | 0]; };
  const rgb = (h, f = 1) => { const c = cc(h, f); return `rgb(${c[0]},${c[1]},${c[2]})`; };
  const rgba = (h, a, f = 1) => { const c = cc(h, f); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
  const dark = A.deco === 'caves' || A.deco === 'rift' || A.deco === 'citadel';
  // Himmel
  let gr = g.createLinearGradient(0, 0, 0, H * 0.75); gr.addColorStop(0, A.sky[0]); gr.addColorStop(1, A.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  if (dark) for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.6})`; g.fillRect(r() * W, r() * H * 0.55, 1 + r() * 1.5, 1 + r() * 1.5); }
  const sx = W * (0.56 + r() * 0.28), sy = H * (0.22 + r() * 0.14);
  gr = g.createRadialGradient(sx, sy, 0, sx, sy, H * 0.55); gr.addColorStop(0, rgba(A.sun, 0.95)); gr.addColorStop(0.08, rgba(A.sun, 0.75)); gr.addColorStop(0.3, rgba(A.sun, 0.22)); gr.addColorStop(1, rgba(A.sun, 0)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // Wolkenbänder
  for (let i = 0; i < 9; i++) { const y = H * (0.08 + r() * 0.3), x = r() * W, w = 120 + r() * 260; g.fillStyle = rgba(A.sky[1], 0.12 + r() * 0.18, 1.08); g.beginPath(); g.ellipse(x, y, w, 10 + r() * 16, 0, 0, TAU); g.fill(); }
  // Sonderhimmel: Riss-Wirbel, Regenbogen
  if (A.deco === 'rift') { g.save(); g.translate(sx, sy); for (let i = 0; i < 26; i++) { g.rotate(0.5); g.strokeStyle = rgba(i % 2 ? '#e080ff' : '#7a40ff', 0.12 + r() * 0.12); g.lineWidth = 3 + r() * 8; g.beginPath(); g.arc(0, 0, 30 + i * 9, r() * 6, r() * 6 + 1.6); g.stroke(); } g.restore(); }
  if (A.deco === 'prism') { const rc = ['#ff6a8a', '#ffb05a', '#ffe85a', '#7aff8a', '#5ab8ff', '#a87aff']; for (let i = 0; i < 6; i++) { g.strokeStyle = rgba(rc[i], 0.33); g.lineWidth = 9; g.beginPath(); g.arc(W * 0.3, H * 0.95, H * 0.62 - i * 9, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); } }
  // Landschaftsschichten (fern -> nah) mit Silhouetten
  const N = A.layers.length;
  for (let L = 0; L < N; L++) {
    const base = H * (0.44 + L * 0.13), amp = H * (0.16 - L * 0.025) * (A.deco === 'peaks' ? 1.5 : 1), f = 0.004 + L * 0.003;
    const ridge = (x) => { let n = fbm2(x * f + L * 13.7, L * 3.1, (seed + L * 31) | 0, 4); if (A.deco === 'peaks' || (A.deco === 'mesa' && L < 2)) n = 1 - Math.abs(n * 2 - 1); if (A.deco === 'mesa' && L >= 2) n = Math.round(n * 3) / 3; return base - amp * n; };
    const col = A.layers[L];
    if (A.deco !== 'caves' || L > 0) {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 6) g.lineTo(x, ridge(x));
      g.lineTo(W, H); g.closePath(); g.fill();
      // Lichtkante zur Sonne
      g.strokeStyle = rgba(A.sun, 0.18 - L * 0.03); g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= W; x += 6) { const y = ridge(x); if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
    }
    // Schneekappen
    if (A.deco === 'peaks' && L < 3) { g.fillStyle = rgba('#ffffff', 0.85 - L * 0.15); g.beginPath(); for (let x = 0; x <= W; x += 6) { const y = ridge(x), lim = base - amp * 0.62; if (y < lim) { g.moveTo(x, y); g.lineTo(x + 6, ridge(x + 6)); g.lineTo(x + 6, Math.min(lim + 8, ridge(x + 6) + 18)); g.lineTo(x, Math.min(lim + 8, y + 18)); } } g.fill(); }
    // Silhouetten auf der Kante
    const dcol = rgb(col, 0.82), n = 4 + L * 5;
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = ridge(x) + 2, s = (0.5 + r() * 0.6) * (0.5 + L * 0.42);
      g.fillStyle = dcol;
      switch (A.deco) {
        case 'trees': g.fillRect(x - 3 * s, y - 26 * s, 6 * s, 28 * s); for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + (k - 1) * 12 * s, y - 36 * s - (k === 1 ? 10 * s : 0), 17 * s, 0, TAU); g.fill(); } g.fillStyle = rgba(A.sun, 0.07); g.beginPath(); g.ellipse(x + 9 * s, y - 44 * s, 11 * s, 7 * s, -0.5, 0, TAU); g.fill(); break;
        case 'pines': case 'peaks': for (let k = 0; k < 4; k++) { const w = (20 - k * 4) * s, yy = y - k * 14 * s; g.beginPath(); g.moveTo(x - w, yy); g.lineTo(x, yy - 26 * s); g.lineTo(x + w, yy); g.fill(); } g.fillRect(x - 2 * s, y - 4 * s, 4 * s, 8 * s); break;
        case 'mesa': if (r() < 0.5) { g.fillRect(x - 2 * s, y - 34 * s, 5 * s, 36 * s); g.fillRect(x - 10 * s, y - 24 * s, 8 * s, 4 * s); g.fillRect(x - 10 * s, y - 32 * s, 4 * s, 10 * s); g.fillRect(x + 3 * s, y - 20 * s, 8 * s, 4 * s); g.fillRect(x + 7 * s, y - 28 * s, 4 * s, 10 * s); } else { g.beginPath(); g.ellipse(x, y, 16 * s, 8 * s, 0, Math.PI, 0); g.fill(); } break;
        case 'swamp': g.strokeStyle = dcol; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3 * s, y - 50 * s); g.lineTo(x - 14 * s, y - 70 * s); g.moveTo(x + 2 * s, y - 34 * s); g.lineTo(x + 18 * s, y - 56 * s); g.lineTo(x + 26 * s, y - 58 * s); g.stroke(); break;
        case 'caves': if (L > 0) { const h2 = (20 + r() * 40) * s, w2 = 6 * s; g.fillStyle = rgba(r() < 0.5 ? '#6ad8ff' : '#b07aff', 0.85); g.beginPath(); g.moveTo(x - w2, y); g.lineTo(x, y - h2); g.lineTo(x + w2, y); g.fill(); g.fillStyle = rgba('#8ae0ff', 0.12); g.beginPath(); g.arc(x, y - h2 * 0.5, h2, 0, TAU); g.fill(); } break;
        case 'prism': if (L < 3 && r() < 0.5) { const yy = y - 60 * s - r() * 120 * s; g.beginPath(); g.ellipse(x, yy, 30 * s, 9 * s, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x - 26 * s, yy); g.lineTo(x, yy + 36 * s); g.lineTo(x + 26 * s, yy); g.fill(); } else { g.fillStyle = rgba('#ffffff', 0.25); g.beginPath(); g.moveTo(x - 6 * s, y); g.lineTo(x, y - 40 * s); g.lineTo(x + 6 * s, y); g.fill(); } break;
        case 'citadel': if (r() < 0.6) { const th = (40 + r() * 70) * s; g.fillRect(x - 8 * s, y - th, 16 * s, th); g.beginPath(); g.moveTo(x - 11 * s, y - th); g.lineTo(x, y - th - 22 * s); g.lineTo(x + 11 * s, y - th); g.fill(); g.fillStyle = rgba('#ff9a3a', 0.9); g.fillRect(x - 2 * s, y - th * 0.7, 4 * s, 6 * s); } break;
        case 'rift': if (r() < 0.5) { const yy = y - 40 * s - r() * 140 * s; g.beginPath(); g.moveTo(x - 20 * s, yy); g.lineTo(x + 22 * s, yy - 4 * s); g.lineTo(x + 6 * s, yy + 26 * s); g.closePath(); g.fill(); } break;
      }
    }
    // Dunst zwischen den Schichten
    const mist = A.mist || A.sky[1];
    gr = g.createLinearGradient(0, base - amp * 0.4, 0, base + H * 0.12); gr.addColorStop(0, rgba(mist, 0)); gr.addColorStop(0.6, rgba(mist, A.mist ? 0.32 : 0.16)); gr.addColorStop(1, rgba(mist, 0)); g.fillStyle = gr; g.fillRect(0, base - amp * 0.4, W, amp * 0.4 + H * 0.12);
  }
  // Höhlendecke mit Tropfsteinen
  if (A.deco === 'caves') { g.fillStyle = A.fg; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= W; x += 14) g.lineTo(x, H * 0.08 + fbm2(x * 0.01, 3, seed, 3) * H * 0.12 + (x % 28 ? 0 : 30 + r() * 60)); g.lineTo(W, 0); g.closePath(); g.fill(); }
  // Lava-Glühen
  if (A.deco === 'citadel') { gr = g.createLinearGradient(0, H * 0.7, 0, H); gr.addColorStop(0, 'rgba(255,90,20,0)'); gr.addColorStop(1, 'rgba(255,110,30,0.55)'); g.fillStyle = gr; g.fillRect(0, H * 0.7, W, H * 0.3); }
  // Vordergrund-Rahmen (Blätter/Fels) in den Ecken
  g.fillStyle = A.fg;
  for (const side of [0, 1]) for (let i = 0; i < 14; i++) { const x = side ? W - r() * 220 : r() * 220, y = H - r() * 150, rr = 20 + r() * 50; g.beginPath(); g.ellipse(x, y + rr * 0.5, rr, rr * 0.7, r() * 3, 0, TAU); g.fill(); }
  // Partikel
  const fxc = { pollen: '#fff6c0', fireflies: '#d8ff7a', dust: '#ffe0b0', snow: '#ffffff', motes: '#8ad8ff', sparkles: '#ffffff', embers: '#ff9a3a' }[A.fx] || '#ffffff';
  for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H, s = 1 + r() * (A.fx === 'snow' ? 3 : 2.2); gr = g.createRadialGradient(x, y, 0, x, y, s * 3); gr.addColorStop(0, rgba(fxc, 0.9)); gr.addColorStop(1, rgba(fxc, 0)); g.fillStyle = gr; g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6); }
  // Malstriche: Farbtupfer aus dem Bild selbst (Pinselstruktur)
  const img = g.getImageData(0, 0, W, H).data;
  for (let i = 0; i < 5200; i++) {
    const x = r() * W | 0, y = r() * H | 0, k = (y * W + x) * 4, j = 0.9 + r() * 0.2;
    g.fillStyle = `rgba(${clamp(img[k] * j, 0, 255) | 0},${clamp(img[k + 1] * j, 0, 255) | 0},${clamp(img[k + 2] * j, 0, 255) | 0},0.55)`;
    g.beginPath(); g.ellipse(x, y, 3 + r() * 6, 1.5 + r() * 2.5, -0.5 + r() * 0.3, 0, TAU); g.fill();
  }
  // Vignette
  gr = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
}
