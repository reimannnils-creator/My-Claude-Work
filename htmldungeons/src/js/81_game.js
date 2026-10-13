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
];

const STUDIO_ENV = { sunDir: V3.norm([0.4, 0.8, 0.6]), sunCol: [1.2, 1.1, 1.0], skyCol: [0.35, 0.3, 0.28], groundCol: [0.12, 0.1, 0.08], fogCol: [0.06, 0.05, 0.04], fogDen: 0.0, zenith: [0.05, 0.04, 0.03], horizon: [0.16, 0.12, 0.09], stars: 0, shadowExtent: 6 };
const GAME = {
  last: 0, acc: 0, fpsT: 0, frames: 0, fps: 60,
  boot() {
    const canvas = document.getElementById('gl');
    try { G.R = new Renderer(canvas); }
    catch (e) { document.getElementById('ui').innerHTML = `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font:20px sans-serif;text-align:center;padding:40px">Dein Browser unterstützt leider kein WebGL2.<br><br><small>${e.message}</small></div>`; return; }
    G.cam = new Camera(); G.camCtl = new CameraController(G.cam);
    INPUT.init(canvas); UI.init();
    loadSettings(); G.R.setQuality(G.settings.quality); G.camCtl.setMode(G.settings.camera);
    window.addEventListener('keydown', (e) => this.globalKeys(e));
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    this.toTitle();
    window.__game = { G, GAME, UI, CUTSCENE, SAVE, LEVEL_BY_ID, LEVELS, riftSpec, DB, ENEMIES, spawnEnemy, genItem, RNG, BIOMES, HUD, INPUT, MB, MESHES, MESH_INFO, regMesh, buildMesh, bakeInto, MAT, M4, FX };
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
  showLoading(spec, threat) {
    const el = $('#loading'); el.classList.remove('hidden');
    const ch = spec.chapter ? CHAPTERS[spec.chapter - 1] : null;
    el.innerHTML = `<canvas></canvas><div class="frame"></div><div class="ln"><small>${spec.rift ? 'SPLITTERRISS' : ch ? 'KAPITEL ' + ch.n + ' · ' + ch.name.toUpperCase() : 'GEHEIMER ORT'}</small>${spec.name}</div><div class="tip"><b>Tipp:</b> ${rnd.pick(TIPS)}</div><div class="lt">LÄDT <i></i></div>`;
    return el;
  },
  async startLevel(spec, threat = 1, snapshot = null) {
    UI.closeAll(); this.titleCam = null;
    await UI.fadeTo(1, 0.45);
    this.clearScene();
    const el = this.showLoading(spec, threat);
    UI.fadeSet(0);
    await new Promise((r) => setTimeout(r, 60));
    const t0 = performance.now();
    G.mode = 'level';
    const run = new Run(spec, { threat, done: snapshot ? snapshot.done : [] });
    G.run = run;
    run.build();
    buildTextures(G.R.gl, run.world.pal, spec.seed);
    run.world.remesh(G.R);
    const sp = snapshot && snapshot.player ? [snapshot.player.x, snapshot.player.y, snapshot.player.z] : run.start;
    const p = G.player = new Player(G.profile, sp[0], sp[1], sp[2]);
    run.entities.push(p);
    // Blick zum zweiten Raum
    const r1 = run.L.rooms[1] || run.L.rooms[0];
    p.yaw = Math.atan2(r1.x - p.x, r1.z - p.z);
    if (snapshot) { run.restore(snapshot); if (snapshot.player) { p.hp = Math.max(1, snapshot.player.hp); p.ess = snapshot.player.ess; p.ammo = snapshot.player.ammo; p.yaw = snapshot.player.yaw || p.yaw; } }
    G.camCtl.yaw = p.yaw + Math.PI; G.camCtl.pitch = 0.42; G.camCtl.tgt = [p.x, p.y + 1.6, p.z];
    // gemaltes Vorschaubild
    try { this.paintPreview(run, el.querySelector('canvas')); } catch (e) { console.warn(e); }
    const wait = Math.max(0, 1600 - (performance.now() - t0));
    await new Promise((r) => setTimeout(r, wait));
    AUDIO.setSong(run.bio.song); AUDIO.setIntensity(0.1);
    await UI.fadeTo(1, 0.4);
    el.classList.add('hidden'); el.innerHTML = '';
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
  paintPreview(run, canvas) {
    const R = G.R, L = run.L, mid = L.rooms[Math.min(2, L.rooms.length - 1)];
    const end = run.endRoom();
    const cam = G.cam;
    cam.pos = [mid.x + 14, mid.h + 13, mid.z + 16]; cam.target = [lerp(mid.x, end.x, 0.3), mid.h + 1, lerp(mid.z, end.z, 0.3)]; cam.fov = 50 * Math.PI / 180;
    // Kamera aus Wänden heben
    for (let i = 0; i < 20 && !run.world.clearAt(cam.pos[0], cam.pos[2], cam.pos[1] - 1, 2); i++) cam.pos[1] += 2;
    R.post.paint = 1; R.time = 1;
    R.beginFrame(); run.draw(R); FX.draw(R);
    R.render(run.world, cam, run.env, cam.target);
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
