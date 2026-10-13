// Bühnen-Laufzeit für Titel und Heldenauswahl: Helden am Lagerfeuer, Feuer, Banner, Vögel, Himmel, Kamerafahrten.
// GAME.toTitle() erzeugt eine StageRun als G.run (Modus 'title'). Schnittstelle wie Run: world, env, update(dt), draw(R).

const TITLE_ENV = {
  sunDir: V3.norm([0.1, 0.13, 0.99]), sunCol: [1.8, 0.98, 0.52], skyCol: [0.36, 0.34, 0.6], groundCol: [0.28, 0.18, 0.15],
  fogCol: [0.86, 0.46, 0.44], fogDen: 0.0018, fogHeight: -42, zenith: [0.09, 0.07, 0.3], horizon: [1.15, 0.5, 0.4], stars: 0.35, shadowExtent: 16, wind: 1.2,
};
// Persönliche Gesten je Held (sitzend). k = Sitzanteil 0..1, t = Zeit, h = Heldenobjekt
const STAGE_GESTURES = {
  liora(rig, t, k) { addRot(rig, 'armL', -0.75 * k, 0, 0.1 * k); addRot(rig, 'armR', -0.7 * k, 0, -0.1 * k); addRot(rig, 'torso', 0.12 * k, 0, 0); },
  brann(rig, t, k) { const d = Math.max(0, Math.sin(t * 0.55)) ** 8; addRot(rig, 'armR', (-1.25 - d * 0.9) * k, -0.25 * k, -0.15 * k); addRot(rig, 'armL', -0.65 * k, 0, 0.12 * k); addRot(rig, 'head', -d * 0.35 * k, 0, 0); addRot(rig, 'torso', 0.18 * k, 0, 0); },
  kaito(rig, t, k) { addRot(rig, 'armL', -0.45 * k, 0, 0.12 * k); addRot(rig, 'armR', -0.45 * k, 0, -0.12 * k); addRot(rig, 'head', 0.18 * k, 0, 0); },
  mira(rig, t, k) { const c = t * 2.4; addRot(rig, 'armR', (-1.35 + Math.sin(c) * 0.12) * k, Math.cos(c) * 0.2 * k, 0); addRot(rig, 'armL', -0.6 * k, 0, 0.1 * k); addRot(rig, 'torso', 0.22 * k, 0, 0); },
  tamsin(rig, t, k) { const b = Math.sin(t * 1.3) * 0.05; addRot(rig, 'armL', (-1.05 + b) * k, 0, 0.32 * k); addRot(rig, 'armR', (-1.05 - b) * k, 0, -0.32 * k); addRot(rig, 'torso', 0.1 * k, 0, 0); },
  oskar(rig, t, k) { const p = Math.max(0, Math.sin(t * 0.42 + 1)) ** 6; addRot(rig, 'armR', (-0.7 - p * 1.55) * k, 0, -0.35 * p * k); addRot(rig, 'armL', -0.55 * k, 0, 0.1 * k); addRot(rig, 'torso', -0.06 * k, 0, 0); },
  nia(rig, t, k) { const w = Math.sin(t * 1.6) * 0.08; addRot(rig, 'armL', (-1.15 + w) * k, 0, -0.18 * k); addRot(rig, 'armR', (-1.15 - w) * k, 0, 0.18 * k); addRot(rig, 'head', 0.25 * k, 0, 0); },
  fenn(rig, t, k) { const s = Math.sin(t * 5) * 0.12; addRot(rig, 'armL', -0.95 * k, 0, 0.4 * k); addRot(rig, 'armR', (-0.95 + s) * k, 0, -0.42 * k); addRot(rig, 'head', 0.32 * k, 0, 0); addRot(rig, 'torso', 0.2 * k, 0, 0); },
};
// Zusatztexte für die Heldenauswahl (eigene Figuren)
const HERO_LORE = {
  liora: { title: 'Die Kundschafterin', text: 'Kennt jeden Pfad zwischen Lichtwacht und den Auen. Wo andere Nebel sehen, sieht Liora Spuren.', motto: '„Der Weg ist nie zu weit – nur manchmal zu kurz.“' },
  brann: { title: 'Der Schmiedesohn', text: 'Wuchs zwischen Amboss und Esse auf. Seine Hände sind schwer, sein Lachen ist schwerer.', motto: '„Was zerbricht, schmieden wir neu.“' },
  kaito: { title: 'Der Wanderer', text: 'Kam über das Ostmeer, einer alten Prophezeiung folgend. Spricht wenig, sieht viel.', motto: '„Stille ist auch eine Antwort.“' },
  mira: { title: 'Die Kräuterkundige', text: 'Braut Tränke aus allem, was wächst – und aus manchem, was lieber nicht wachsen sollte.', motto: '„Gegen alles ist ein Kraut gewachsen.“' },
  tamsin: { title: 'Die Wächterin', text: 'Hielt zehn Winter lang die Westmark. Als die Splitter fielen, verließ sie den Turm – aber nicht ihren Schwur.', motto: '„Niemand bleibt zurück.“' },
  oskar: { title: 'Der alte Abenteurer', text: 'Hat mehr Höhlen gesehen als Betten. Sein Hut hat schon drei Drachen überlebt – sagt er.', motto: '„Früher waren die Dungeons dunkler.“' },
  nia: { title: 'Die Runenleserin', text: 'Liest die Runen der alten Prismaturme wie andere Kinder Märchen. Die Splitter flüstern zu ihr.', motto: '„Jeder Splitter erzählt eine Geschichte.“' },
  fenn: { title: 'Der Fährtenleser', text: 'Lebte jahrelang allein im Nebelforst. Die Wölfe kennen seinen Namen – und meiden ihn.', motto: '„Leise Schritte, lange Wege.“' },
};

const _stM = M4.create(), _stM2 = M4.create(), _stM3 = M4.create();
// vorberechnete Mesh-IDs (keine Zeichenketten pro Bild)
const STAGE_IDS = { pennant: [], cloud: [0, 1, 2].map((k) => 'ttl_cloud' + k), shard: [0, 1, 2].map((k) => 'ttl_shard' + k) };
for (const c of ['r', 'b', 'g']) STAGE_IDS['banner_' + c] = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => 'ttl_banner_' + c + k);
for (let k = 0; k < 8; k++) STAGE_IDS.pennant.push('ttl_pennant' + k);
const STAGE_STEP = 1.5; // so weit tritt der gewählte Held ans Feuer
const STAGE_AUR = [[0.35, 1.0, 0.7], [0.35, 0.75, 1.0], [0.75, 0.45, 1.0]];
class StageRun {
  constructor() {
    this.kind = 'title'; this.spec = { id: 'title', name: 'Lichtwacht', biome: 'lager' };
    this.entities = []; this.dynLights = []; this.props = []; this.pickups = []; this.domes = [];
    this.env = Object.assign({}, TITLE_ENV); this.envTint = [1.03, 0.99, 1.0]; this.bio = BIOMES.lager || { tint: [1, 1, 1], song: 'title' };
    this.t = 0; this.mode = 'title'; this.sel = 0; this.selA = 0; this.modeT = 0; this.introT = 0; this.speaker = 0; this.speakT = 3;
    const { L, statics } = stgLayout();
    this.lay = L;
    const R = G.R, st = statics.map((mb) => R.createStatic(mb)).filter(Boolean);
    this.prevFar = G.cam ? G.cam.far : 260; this.prevNear = G.cam ? G.cam.near : 0.1;
    const self = this;
    this.world = {
      chunks: [], water: null, statics: st, pal: null,
      remesh() {}, dispose(R2) { for (const s of this.statics) R2.freeMesh(s); this.statics.length = 0; if (G.cam) { G.cam.far = self.prevFar; G.cam.near = self.prevNear; } },
      groundAt(x, z) { return stgH(x, z); }, clearAt() { return true; }, liquidAt() { return 0; }, solid() { return false; }, get() { return 0; }, opaqueAt() { return false; },
      columnTop(x, z) { return Math.floor(stgH(x, z)); }, raycast() { return null; }, lineOfSight() { return true; },
    };
    { const tmp = {}; VoxelWorld.prototype.setPalette.call(tmp, (BIOMES.lager && BIOMES.lager.pal) || {}); this.world.pal = tmp.pal; }
    // Helden an ihren Plätzen
    this.heroes = HEROES.slice(0, 8).map((h, i) => this.makeHero(h, i));
    // Kamera-Zustand
    this.cam = { pos: [0, 30, -20], target: [0, 20, 30], fov: 46 };
    this.from = null; this.blendT = 1; this.blendDur = 1;
    // Vögel
    this.birds = []; for (let i = 0; i < 9; i++) this.birds.push({ ph: i * 0.42 + rnd() * 0.2, r: 30 + rnd() * 9, y: -4 + rnd() * 6, fl: rnd() * 6 });
    // Vorladen der dynamischen Modelle
    for (const id of ['ttl_flame', 'ttl_flame_core', 'ttl_bird_body', 'ttl_bird_wing', 'ttl_millblades', 'ttl_runebook', 'ttl_hat', 'ttl_pipe', 'ttl_mug', 'ttl_lantern']) R.getMesh(id);
  }
  makeHero(h, i) {
    const def = heroDef(h, {}), rig = mkRig(def), seat = STG_SEATS[i];
    const ground = stgH(seat.x, seat.z), kneel = h.id === 'kaito';
    const o = { h, i, def, rig, seat, ground, kneel, sitK: 1, standT: 0, cheerT: 0, yaw: Math.atan2(-seat.x, -seat.z), x: seat.x, y: ground, z: seat.z, lookY: 0, look: 0, gest: STAGE_GESTURES[h.id] || STAGE_GESTURES.liora, ph: i * 1.7 };
    o.seatY = (this.lay.seatY && this.lay.seatY[i] !== undefined) ? this.lay.seatY[i] : 0.5;
    const hs = 0.56 * (def.sc || 1);
    if (h.id === 'oskar') { rig.attach.hat = { bone: 'head', boxes: [mx('ttl_hat', [0, hs - 0.04, 0], 1.0)] }; rig.attach.pipe = { bone: 'head', boxes: [mx('ttl_pipe', [0.1, hs * 0.22, hs / 2 + 0.01], 1, [0, 0.25, 0])] }; }
    if (h.id === 'brann') rig.attach.mug = { bone: 'handR', boxes: [mx('ttl_mug', [0, -0.12, 0.08], 1, [Math.PI / 2, 0, 0])] };
    return o;
  }
  // ---------- Steuerung von außen ----------
  setMode(mode, o = {}) {
    if (mode === this.mode && !o.force) return;
    this.from = { pos: this.cam.pos.slice(), target: this.cam.target.slice(), fov: this.cam.fov };
    this.blendT = 0; this.blendDur = o.dur || 1.6; this.mode = mode; this.modeT = 0;
    if (mode === 'select') { this.selA = this.camAngle(); this.select(o.sel ?? this.sel, true); }
    if (mode === 'title') { for (const h of this.heroes) h.stand = false; this.shot = 0; this.shotT = 0; }
  }
  camAngle() { const p = this.cam.pos; return Math.atan2(p[0], p[2]); }
  select(i, quiet) {
    i = ((i % this.heroes.length) + this.heroes.length) % this.heroes.length;
    this.sel = i;
    for (const h of this.heroes) h.stand = h.i === i;
    const h = this.heroes[i]; h.cheerT = 1.5; h.standT = 0;
    if (!quiet) AUDIO.play('whoosh', 0.35, 1.3);
    if (!h.rig.attach.weapon) { let w = null; try { w = weaponAttach({ kind: 'melee', ref: 'kurzschwert' }, 'R'); } catch (e) { w = null; } h.rig.attach.weapon = w || { bone: 'handR', boxes: weaponBoxes('schwert', {}), off: [0, -0.04, 0.02] }; }
  }
  confirm() {
    const h = this.heroes[this.sel]; h.cheerT = 2.4; this.mode = 'confirm'; this.modeT = 0;
    this.from = { pos: this.cam.pos.slice(), target: this.cam.target.slice(), fov: this.cam.fov }; this.blendT = 0; this.blendDur = 1.8;
    const p = this.heroPos(h, 1.0);
    FX.ring(p[0], h.y + 0.1, p[2], 0.6, 28, { out: 2.4, vy: 2.5, life: 1.1, size: 0.16, col: [1, 0.85, 0.4], col2: [1, 0.5, 0.2], drag: 1.2 });
    FX.burst(p[0], h.y + 1.2, p[2], 30, { speed: 3, life: 1.4, size: 0.12, col: [1, 0.9, 0.5], col2: [1, 0.6, 0.2], grav: -1.5, drag: 1.5, shape: 1, up: 0.9 });
    AUDIO.play('levelUp', 0.6);
  }
  heroPos(h, lift = 0) { const k = smooth(1 - h.sitK), fx = -Math.sin(h.seat.th), fz = -Math.cos(h.seat.th); return [h.seat.x + fx * k * STAGE_STEP, h.y + lift, h.seat.z + fz * k * STAGE_STEP]; }
  // Kopfposition für Namensschilder
  headPos(i) { const h = this.heroes[i]; const p = this.heroPos(h); return [p[0], h.y + (h.sitK > 0.5 ? 1.75 : 2.35), p[2]]; }
  // ---------- Simulation ----------
  update(dt) {
    this.t += dt; this.modeT += dt; this.introT += dt;
    const t = this.t;
    // Gespräch am Feuer: wechselnde Sprecher, Köpfe drehen sich
    if (this.mode === 'select' || this.mode === 'confirm') this.speaker = this.sel; // alle schauen zum gewählten Helden
    else { this.speakT -= dt; if (this.speakT <= 0) { this.speaker = (this.speaker + 1 + Math.floor(rnd() * 6)) % 8; this.speakT = 3 + rnd() * 4; } }
    for (const h of this.heroes) this.updateHero(h, dt);
    // Funken und Rauch
    if (rnd() < dt * 26) FX.add({ x: rnd.range(-0.35, 0.35), y: 0.5 + rnd() * 0.3, z: rnd.range(-0.35, 0.35), vx: rnd.range(-0.4, 0.4) + 0.25, vy: rnd.range(1.4, 3.2), vz: rnd.range(-0.4, 0.4), life: rnd.range(1.2, 2.6), size: rnd.range(0.07, 0.13), size2: 0.02, col: [1, 0.72, 0.3], col2: [1, 0.22, 0.05], grav: -0.3, drag: 0.5, shape: 1 });
    if (this.mode === 'title' && rnd() < dt * 5) FX.add({ x: rnd.range(-0.2, 0.2), y: 1.3, z: rnd.range(-0.2, 0.2), vx: 0.35, vy: rnd.range(0.6, 1.1), vz: 0.1, life: rnd.range(3, 5), size: 0.5, size2: 2.4, col: [0.32, 0.27, 0.3], a: 0.22, add: false, grav: -0.05, drag: 0.15, shape: 1 });
    // Pfeifenrauch (Oskar)
    const osk = this.heroes.find((h) => h.h.id === 'oskar');
    if (osk && osk.sitK > 0.9 && rnd() < dt * 1.2) { const p = boneWorld(osk.rig, 'head', 0.1, 0.12, 0.5); if (p) FX.add({ x: p[0], y: p[1], z: p[2], vx: 0.15, vy: 0.4, vz: 0.05, life: 2.5, size: 0.08, size2: 0.4, col: [0.8, 0.78, 0.8], a: 0.35, add: false, grav: -0.05, drag: 0.4 }); }
    // Runenglimmer (Nia)
    const nia = this.heroes.find((h) => h.h.id === 'nia');
    if (nia && rnd() < dt * 6) { const p = this.niaBook(nia); FX.add({ x: p[0] + rnd.range(-0.2, 0.2), y: p[1], z: p[2] + rnd.range(-0.2, 0.2), vy: rnd.range(0.3, 0.7), life: 1.4, size: 0.1, size2: 0.02, col: [0.5, 0.85, 1], col2: [0.8, 0.5, 1], grav: -0.2, shape: 1 }); }
    // fallende Blätter (Eichen)
    if (rnd() < dt * 1.6) { const o = rnd() < 0.6 ? [-13.5, 6.2] : [19.5, 4.5]; FX.add({ x: o[0] + rnd.range(-3, 3), y: stgH(o[0], o[1]) + rnd.range(4, 7), z: o[1] + rnd.range(-3, 3), vx: rnd.range(0.3, 0.9), vy: -0.6, vz: rnd.range(-0.3, 0.3), life: 6, size: 0.09, size2: 0.08, col: rnd.pick([[0.95, 0.55, 0.15], [1, 0.75, 0.2], [0.8, 0.35, 0.12]]), a: 0.9, add: false, grav: 0.02, drag: 0.2, shape: 1 }); }
    // Glühwürmchen
    if (rnd() < dt * 3) { const a = rnd() * TAU, d = rnd.range(7, 16), x = Math.sin(a) * d, z = Math.cos(a) * d * 0.8 - 2; if (z < stgEdgeZ(x) - 1) FX.add({ x, y: stgH(x, z) + rnd.range(0.4, 1.6), z, vx: rnd.range(-0.3, 0.3), vy: rnd.range(-0.1, 0.15), vz: rnd.range(-0.3, 0.3), life: rnd.range(3, 5), size: 0.14, size2: 0.1, col: [0.85, 1, 0.45], grav: 0, drag: 0.1, shape: 1 }); }
  }
  niaBook(h) { const fx = -Math.sin(h.seat.th), fz = -Math.cos(h.seat.th); return [h.seat.x + fx * 0.75, h.y + 0.95 + Math.sin(this.t * 1.4) * 0.06 + (1 - h.sitK) * 0.6, h.seat.z + fz * 0.75]; }
  updateHero(h, dt) {
    const t = this.t + h.ph;
    const want = h.stand ? 0 : 1;
    h.sitK = want > h.sitK ? Math.min(1, h.sitK + dt * 1.8) : Math.max(0, h.sitK - dt * 1.5);
    const k = smooth(h.sitK);
    const drop = h.kneel ? 0.32 : 0.45, leg = h.def.leg || 0.72;
    h.y = h.ground + k * (h.kneel ? 0.03 : h.seatY - (leg - drop));
    // Blickrichtung: sitzend zum Feuer, stehend zur Kamera
    const fireYaw = Math.atan2(-h.seat.x, -h.seat.z);
    let tyaw = fireYaw;
    if (h.stand) { const p = this.heroPos(h), c = this.cam.pos; tyaw = Math.atan2(c[0] - p[0], c[2] - p[2]); }
    h.yaw = approachAngle(h.yaw, tyaw, dt * 3.5);
    // Kopf zum Sprecher
    const sp = this.heroes[this.speaker];
    let ly = 0;
    if (h.sitK > 0.5 && sp && sp !== h) { const a = Math.atan2(sp.seat.x - h.seat.x, sp.seat.z - h.seat.z); ly = clamp(angDiff(h.yaw, a), -0.9, 0.9) * 0.8; }
    h.lookY = lerp(h.lookY, ly, Math.min(1, dt * 3));
    if (h.cheerT > 0) h.cheerT -= dt;
    const cheer = h.cheerT > 0 && h.sitK < 0.4;
    const moving = h.sitK > 0.02 && h.sitK < 0.75 ? 1 : 0; h.wph = (h.wph || 0) + dt * 9 * moving;
    // stehender Held posiert ab und zu mit dem Schwert (Schwung, Hieb von oben)
    let atk = null;
    if (h.stand && h.sitK < 0.05 && !cheer) {
      h.poseT = (h.poseT ?? 2.2) - dt;
      if (h.poseT < 0) { h.poseK = ((h.poseK || 0) + 1) % 2; h.poseT = 4.5; h.poseP = 0; }
      if (h.poseP !== undefined && h.poseP < 1) { h.poseP += dt / 0.75; atk = { kind: h.poseK ? 'overhead' : 'slash', p: Math.min(1, h.poseP), combo: 0, side: 1 }; if (h.poseP >= 0.45 && h.poseP - dt / 0.75 < 0.45) AUDIO.play('swing', 0.25); }
    } else { h.poseT = 2.2; h.poseP = 1; }
    animate(h.rig, { t, walk: moving * 0.7, phase: h.wph, atk, roll: -1, lookY: h.lookY, cheer, hold: h.stand && !cheer });
    // Sitzen (stufenlos)
    const rig = h.rig, ri = rig.def.idx.root;
    if (k > 0.001) {
      if (h.kneel) { addRot(rig, 'legL', -1.5 * k, 0, 0); addRot(rig, 'legR', 0.2 * k, 0, 0); }
      else { addRot(rig, 'legL', -1.5 * k, 0, -0.12 * k); addRot(rig, 'legR', -1.5 * k, 0, 0.12 * k); }
      if (ri !== undefined) rig.pos[ri * 3 + 1] -= drop * k;
      h.gest(rig, t, k, h);
      // Sprecher gestikuliert
      if (sp === h) addRot(rig, 'armR', Math.sin(t * 3.1) * 0.25 * k, 0, -Math.abs(Math.sin(t * 2.3)) * 0.35 * k);
    } else if (h.stand && !cheer) {
      // Heldenpose: Schwert locker, Brust raus, leichtes Wiegen
      addRot(rig, 'torso', -0.05, Math.sin(t * 0.8) * 0.06, 0);
      addRot(rig, 'armL', 0, 0, -0.18);
    }
    // Brann setzt den Becher ab, wenn er steht
    if (rig.attach.mug) rig.attach.mug.boxes[0].ms = h.sitK > 0.5 ? 1 : 0.0001;
    if (rig.attach.weapon) rig.attach.weapon.scale = h.sitK < 0.5 ? 1 : 0.0001;
  }
  // ---------- Kamera ----------
  // Titel: wechselnde, langsame Kameraeinstellungen (Hauptbild, Feuer-Nahaufnahme, Klippenblick)
  camTitle(out, dt) {
    const t = this.t, wide = innerWidth > innerHeight * 1.2;
    this.shotT = (this.shotT || 0) + (dt || 0);
    const dur = [30, 15, 15][this.shot || 0];
    if (this.shotT > dur && this.introT > 8 && this.blendT >= 1) {
      this.shot = ((this.shot || 0) + 1) % 3; this.shotT = 0;
      this.from = { pos: this.cam.pos.slice(), target: this.cam.target.slice(), fov: this.cam.fov }; this.blendT = 0; this.blendDur = 3.2;
    }
    const st = this.shot || 0, u = this.shotT;
    if (st === 1) {
      // tief am Feuer, Blick durch die Flammen auf die Helden
      out.pos[0] = -1.4 + u * 0.08; out.pos[1] = 1.95 + u * 0.01; out.pos[2] = -7.2 + u * 0.05;
      out.target[0] = (wide ? 2.3 : 0.3) - u * 0.03; out.target[1] = 1.25; out.target[2] = 3.4; out.fov = 40;
      return;
    }
    if (st === 2) {
      // an der Aussichtskante: Blick über das Tal zur Burg
      out.pos[0] = 0.4 - u * 0.05; out.pos[1] = 3.1 + u * 0.01; out.pos[2] = 7.6;
      out.target[0] = (wide ? 52 : 30) - u * 0.5; out.target[1] = -16; out.target[2] = 160; out.fov = 46;
      return;
    }
    const a = Math.PI + 0.2 + Math.sin(t * 0.06) * 0.14, d = 13 + Math.sin(t * 0.045) * 0.8;
    out.pos[0] = Math.sin(a) * d; out.pos[2] = Math.cos(a) * d; out.pos[1] = 4.8 + Math.sin(t * 0.05 + 1) * 0.4;
    // Blickpunkt rechts der Bildmitte (links liegt das Menü)
    const px = 0.6, py = 2.6, pz = 4.2, fx = px - out.pos[0], fz = pz - out.pos[2], fl = Math.hypot(fx, fz) || 1, rx = fz / fl, rz = -fx / fl;
    const off = wide ? 3.4 : 0.6;
    out.target[0] = px + rx * off; out.target[1] = py; out.target[2] = pz + rz * off;
    out.fov = 50;
    // Einstieg: vom Himmel herabschwenken
    if (this.introT < 6) { const k = 1 - easeInOut(clamp(this.introT / 6, 0, 1)); out.target[1] += k * 26; out.pos[1] += k * 3; }
  }
  // Heldenauswahl: Kamera erhöht jenseits des Feuers, der Held tritt ins Licht
  camSelect(out, dt) {
    const h = this.heroes[this.sel];
    this.selA = this.selA + angDiff(this.selA, h.seat.th) * Math.min(1, dt * 3.2);
    const a = this.selA, wide = innerWidth > innerHeight * 1.2, ca = Math.sin(a), sa = Math.cos(a);
    out.pos[0] = -ca * 2.3; out.pos[2] = -sa * 2.3; out.pos[1] = 3.3;
    const hr = 4.4 - STAGE_STEP, hx = ca * hr, hz = sa * hr, fx = hx - out.pos[0], fz = hz - out.pos[2], fl = Math.hypot(fx, fz) || 1;
    const rx = fz / fl, rz = -fx / fl, off = wide ? 1.15 : 0;
    out.target[0] = hx + rx * off; out.target[1] = 1.2; out.target[2] = hz + rz * off;
    out.fov = 42;
  }
  camConfirm(out, dt) {
    this.camSelect(out, dt);
    const k = easeInOut(clamp(this.modeT / 1.8, 0, 1)), h = this.heroes[this.sel], p = this.heroPos(h);
    for (let i = 0; i < 3; i++) out.pos[i] = lerp(out.pos[i], lerp(out.pos[i], p[i] + (i === 1 ? 1.2 : 0), 0.35), k);
    out.fov = lerp(44, 36, k);
  }
  camera(dt, cam) {
    const want = this._want || (this._want = { pos: [0, 0, 0], target: [0, 0, 0], fov: 50 });
    if (this.mode === 'select') this.camSelect(want, dt); else if (this.mode === 'confirm') this.camConfirm(want, dt); else this.camTitle(want, dt);
    const c = this.cam;
    if (this.from && this.blendT < 1) {
      this.blendT = Math.min(1, this.blendT + dt / this.blendDur);
      const k = easeInOut(this.blendT), F = this.from;
      // Bogen über das Feuer: Höhe in der Mitte anheben
      const lift = Math.sin(k * Math.PI) * (this.mode === 'select' || this.mode === 'title' ? 2.2 : 0);
      for (let i = 0; i < 3; i++) { c.pos[i] = lerp(F.pos[i], want.pos[i], k); c.target[i] = lerp(F.target[i], want.target[i], k); }
      c.pos[1] += lift; c.fov = lerp(F.fov, want.fov, k);
      if (this.blendT >= 1) this.from = null;
    } else { for (let i = 0; i < 3; i++) { c.pos[i] = want.pos[i]; c.target[i] = want.target[i]; } c.fov = want.fov; }
    cam.pos = c.pos; cam.target = c.target; cam.fov = c.fov * Math.PI / 180; cam.roll = 0; cam.far = 650; cam.near = 0.2;
    if (G.camCtl) G.camCtl.cine = null;
  }
  // ---------- Zeichnen ----------
  draw(R) {
    const t = this.t, L = this.lay;
    // Lichter
    const fl = 0.86 + Math.sin(t * 9.1) * 0.06 + Math.sin(t * 13.7 + 1) * 0.05 + Math.sin(t * 4.3) * 0.04;
    R.addLight(0, 1.1, 0, 15, 3.0 * fl, 1.55 * fl, 0.6 * fl);
    R.addLight(0.2, 3.2, 0.1, 9, 0.6 * fl, 0.28 * fl, 0.1 * fl);
    for (const l of L.lights) R.addLight(l[0], l[1] + stgH(l[0], l[2]), l[2], l[3], l[4], l[5], l[6]);
    for (const p of L.lanterns) R.addLight(p[0], p[1], p[2], 6, 1.5, 1.05, 0.5);
    const nia = this.heroes.find((h) => h.h.id === 'nia');
    if (nia) { const b = this.niaBook(nia); R.addLight(b[0], b[1] + 0.3, b[2], 4.5, 0.4, 0.9, 1.6); }
    // Feuer: Flammenzungen
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + t * 0.3, r = i === 0 ? 0 : 0.2 + (i % 3) * 0.05, f = 0.75 + 0.35 * Math.sin(t * (7 + i) + i * 2.1) + 0.15 * Math.sin(t * 17 + i);
      M4.identity(_stM); M4.translate(_stM, Math.cos(a) * r, 0.18, Math.sin(a) * r); M4.rotateY(_stM, a * 2 + t * (i % 2 ? 1.5 : -1.2)); M4.rotateZ(_stM, Math.sin(t * 3 + i) * 0.12);
      const s = (i === 0 ? 1.25 : 0.75) * f; M4.scale(_stM, s * 0.9, s * (i === 0 ? 1.3 : 1.05), s * 0.9);
      R.pushMesh('ttl_flame', _stM, 1, 1, 1, 0.2, 0, 1);
      if (i < 3) { M4.scale(_stM, 0.75, 0.8, 0.75); R.pushMesh('ttl_flame_core', _stM, 1, 1, 1, 0.3, 0, 1); }
    }
    R.pushParticle(0, 0.7, 0, 2.3 + Math.sin(t * 8) * 0.15, 1, 0.55, 0.2, 0.28, true, 1, 0);
    // Banner und Wimpel (Bewegungsbilder)
    for (const b of L.banners) {
      const fr = Math.floor(t * 7 + b.ph) & 7;
      M4.identity(_stM); M4.translate(_stM, b.x, b.y + 6.12, b.z); M4.rotateY(_stM, b.ry);
      R.pushMesh(STAGE_IDS['banner_' + b.c][fr], _stM);
    }
    for (const p of L.pennants) { const fr = Math.floor(t * 9) & 7; R.pushMeshAt(STAGE_IDS.pennant[fr], p.x, p.y, p.z, p.ry, 1); }
    // Helden
    for (const h of this.heroes) {
      const p = this.heroPos(h);
      M4.identity(_stM); M4.translate(_stM, p[0], h.y, p[2]); M4.rotateY(_stM, h.yaw);
      drawRig(R, h.rig, _stM, {});
      if (h.sitK < 0.95) R.pushDecal(p[0], h.ground + 0.03, p[2], 0.55, 0, 0, 0, 0, 0.4 * (1 - h.sitK));
    }
    // Hervorhebung des gewählten Helden: Lichtkegel und Leuchtring
    if (this.mode === 'select' || this.mode === 'confirm') {
      const h = this.heroes[this.sel], p = this.heroPos(h), k = 1 - h.sitK, pu = 0.85 + Math.sin(t * 3) * 0.15;
      R.addLight(p[0] - Math.sin(h.seat.th) * 1.2, h.ground + 2.6, p[2] - Math.cos(h.seat.th) * 1.2, 5.5, 1.6 * k, 1.25 * k, 0.7 * k);
      if (k > 0.05) R.pushDecal(p[0], h.ground + 0.04, p[2], 0.95, 4, 1, 0.78 * pu, 0.35, 0.9 * k);
    }
    // Lagerhund schläft am Feuer (Atmen)
    { const br = 1 + Math.sin(t * 1.7) * 0.035; M4.identity(_stM); M4.translate(_stM, -0.15, stgH(-0.15, 2.3) + 0.01, 2.3); M4.rotateY(_stM, 1.9); M4.scale(_stM, 1.05, 1.05 * br, 1.05); R.pushMesh('ttl_dog', _stM); }
    // Runenbuch schwebt vor Nia
    if (nia) { const b = this.niaBook(nia); M4.identity(_stM); M4.translate(_stM, b[0], b[1], b[2]); M4.rotateY(_stM, nia.yaw + Math.PI); M4.rotateX(_stM, -0.5 + Math.sin(t * 1.1) * 0.05); R.pushMesh('ttl_runebook', _stM, 1, 1, 1, 0.2); R.pushParticle(b[0], b[1] + 0.05, b[2], 0.7, 0.4, 0.8, 1, 0.35, true, 1, 0); }
    // Windmühle
    for (const ml of L.mills) { M4.identity(_stM); M4.translate(_stM, ml.x, ml.y, ml.z); M4.rotateY(_stM, ml.ry); M4.rotateZ(_stM, t * 0.55); R.pushMesh('ttl_millblades', _stM); }
    // Vögel über dem Tal
    for (const b of this.birds) {
      const a = t * 0.11 + b.ph, cx = 18, cz = 62, x = cx + Math.cos(a) * b.r, z = cz + Math.sin(a) * b.r * 0.7, y = b.y + Math.sin(t * 0.7 + b.ph * 3) * 1.2;
      const flap = Math.sin(t * 8 + b.fl) * 0.75 * (Math.sin(t * 0.5 + b.ph) > -0.2 ? 1 : 0.15);
      M4.identity(_stM); M4.translate(_stM, x, y, z); M4.rotateY(_stM, -a); M4.rotateZ(_stM, 0.25); M4.scale(_stM, 1.6, 1.6, 1.6);
      R.pushMesh('ttl_bird_body', _stM, 0.9, 0.9, 0.95);
      M4.copy(_stM2, _stM); M4.rotateZ(_stM2, flap); R.pushMesh('ttl_bird_wing', _stM2, 0.9, 0.9, 0.95);
      M4.copy(_stM3, _stM); M4.scale(_stM3, -1, 1, 1); M4.rotateZ(_stM3, flap); R.pushMesh('ttl_bird_wing', _stM3, 0.9, 0.9, 0.95);
    }
    // Kaminrauch in den Dörfern, Talnebel
    for (const sm of L.smokes) for (let j = 0; j < 4; j++) { const k = ((t * 0.12 + sm[3] + j * 0.25) % 1); R.pushParticle(sm[0] + k * 3.5, sm[1] + k * 9, sm[2] + k * 1.2, 1.2 + k * 3.2, 0.62, 0.56, 0.6, 0.32 * (1 - k) * Math.min(1, k * 6), false, 1, 0); }
    for (const mi of L.mists) R.pushParticle(mi[0] + Math.sin(t * 0.03 + mi[4]) * 8, mi[1], mi[2], mi[3], 0.95, 0.7, 0.7, 0.16, false, 1, 0);
    // Himmel: Wolken treiben, Prisma-Leuchten wabern, Splitter schweben
    for (const c of L.clouds) R.pushMeshAt(STAGE_IDS.cloud[c.k], c.x + Math.sin(t * 0.01 + c.z) * 6 + t * 0.25, c.y, c.z, 0, c.s);
    // Prisma-Leuchten: Vorhänge aus additiven Lichtschleiern
    for (const a of L.auroras) {
      const ca = Math.cos(a.ry), sa = Math.sin(a.ry), N = 30;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), w = Math.sin(u * Math.PI), sh = 0.55 + 0.45 * Math.sin(t * 0.6 + u * 9 + a.k * 2) * Math.sin(t * 0.23 + u * 4 + a.k);
        const lx = (u - 0.5) * a.L, lz = Math.sin(u * 6.5 + a.k * 2 + t * 0.05) * 24, x = a.x + lx * ca + lz * sa, z = a.z - lx * sa + lz * ca;
        const g = (((u * 2.2 + a.k * 0.7 + t * 0.03) % 3) + 3) % 3, ci = Math.floor(g), f = g - ci, c0 = STAGE_AUR[ci], c1 = STAGE_AUR[(ci + 1) % 3];
        const r = lerp(c0[0], c1[0], f), gg = lerp(c0[1], c1[1], f), b = lerp(c0[2], c1[2], f), al = 0.5 * w * sh;
        for (let j = 0; j < 3; j++) R.pushParticle(x, a.y + j * 9 + Math.sin(u * 11 + t * 0.4) * 3, z, 22 - j * 4, r * (1.7 - j * 0.25), gg * (1.7 - j * 0.45), b * 1.7, al * (1 - j * 0.28), true, 1, 0);
      }
    }
    for (const s of L.shards) { M4.identity(_stM); M4.translate(_stM, s.x, s.y + Math.sin(t * 0.3 + s.ph) * 2, s.z); M4.rotateY(_stM, t * 0.05 + s.ph); M4.rotateZ(_stM, Math.sin(t * 0.2 + s.ph) * 0.1); M4.scale(_stM, s.s, s.s, s.s); R.pushMesh(STAGE_IDS.shard[s.k], _stM, 1, 1, 1, 0.4 + 0.3 * Math.sin(t * 0.8 + s.ph)); }
  }
}
