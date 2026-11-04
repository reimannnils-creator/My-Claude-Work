// Geführtes Tutorial beim ersten Lauf: Spur wechseln → springen → schrumpfen → Homing → Dash.
// Das Spiel verlangsamt sich vor dem Hindernis, bis die richtige Eingabe kommt. Keine Abstürze im Tutorial.
import { laneX } from '../core/config.js';

const STEPS = [
  { id: 'lane', text: 'Wische nach links oder rechts, um der Wand auszuweichen!', gesture: 'swipe-left', keys: '← / A   ·   → / D', expect: ['left', 'right'], promptT: 1.0 },
  { id: 'jump', text: 'Wische nach oben, um über die Sperre zu springen!', gesture: 'swipe-up', keys: '↑ / W / Leertaste', expect: ['up'], promptT: 0.5 },
  { id: 'shrink', text: 'Wische nach unten: Schrumpf-Roll unter dem Torbogen durch!', gesture: 'swipe-down', keys: '↓ / S', expect: ['down'], promptT: 0.42 },
  { id: 'homing', text: 'Tippe oder klicke: Zielsprung auf den Bot!', gesture: 'tap', keys: 'F / Enter / Klick', expect: ['homing'], promptT: 0 },
  { id: 'dash', text: 'Dash-Leiste voll! Zünde den Dash – du bist unverwundbar!', gesture: 'dash', keys: 'Shift / E', expect: ['dashStart'], promptT: 0 },
];

export function createTutorial(G) {
  const T = { active: false, idx: -1, phase: 'idle', s: 0, wait: 0, done: false, ent: null };

  const show = (st) => G.emit('tutorial', { id: st.id, text: st.text, gesture: st.gesture, keys: st.keys });
  const hide = () => G.emit('tutorial', { id: null });

  T.start = () => {
    T.active = true; T.idx = -1; T.phase = 'idle'; T.wait = 1.0; T.done = false;
    G.spawner.paused = true;
  };
  T.stop = () => {
    if (T.active) { G.unslow('tut'); hide(); }
    T.active = false; T.phase = 'idle';
  };

  function setup() {
    const run = G.run, p = G.p, st = STEPS[T.idx];
    const v = G.speedAt(run.s);
    const s = run.s + Math.max(55, v * 2.6);
    T.s = s; T.phase = 'approach'; T.done = false; T.ent = null;
    switch (st.id) {
      case 'lane': {
        const l = p.lane;
        T.ent = G.ents.spawn('obstacle_wall', l, s + 6, { len: 12 });
        T.s = s;
        for (let k = 0; k < 3; k++) if (k !== l) for (let i = 0; i < 6; i++) G.ents.spawn('shard', k, s - 6 + i * 2.6);
        break;
      }
      case 'jump':
        for (let l = 0; l < 3; l++) G.ents.spawn('obstacle_low', l, s);
        for (let i = 0; i < 5; i++) G.ents.spawn('shard', p.lane, s - 4 + i * 2, { y: 1.2 + Math.sin((i / 4) * Math.PI) * 1.2 });
        break;
      case 'shrink':
        for (let l = 0; l < 3; l++) G.ents.spawn('obstacle_arch', l, s);
        for (let i = -1; i <= 1; i++) G.ents.spawn('shard', p.lane, s + i * 1.7, { y: 0.42 });
        break;
      case 'homing':
        T.ent = G.ents.spawn('bot_crawler', p.lane, s);
        break;
      case 'dash':
        run.dash = 1;
        for (let l = 0; l < 3; l++) G.ents.spawn('obstacle_wall', l, s + 20, { len: 8 });
        for (let l = 0; l < 3; l++) G.ents.spawn('obstacle_low', l, s + 45);
        break;
      default: break;
    }
  }

  function next() {
    T.idx++;
    if (T.idx >= STEPS.length) { finish(); return; }
    setup();
  }

  function finish() {
    G.unslow('tut');
    G.emit('tutorial', { id: 'done', text: 'Super! Jetzt gehört die Strecke dir.', gesture: null, keys: '' });
    setTimeout(() => { if (!T.active) hide(); }, 2200);
    G.popup('Tutorial geschafft!', 'great');
    T.active = false; T.phase = 'idle';
    G.save.data.tutorialDone = true;
    G.save.persist?.(true);
    G.emit('save:changed', { key: 'tutorialDone' });
    G.spawner.resume(G.run.s + 90, G.run.nextBossAt - 10);
  }

  /** Meldung aus dem Spiel: Aktion ausgeführt (left/right/up/down/homing/dashStart/botKill). */
  T.notify = (what) => {
    if (!T.active || T.phase === 'idle' || T.phase === 'wait') return;
    const st = STEPS[T.idx];
    let ok = st.expect.includes(what);
    if (st.id === 'homing' && what === 'botKill') ok = true;
    if (st.id === 'lane' && ok && G.p.lane === T.ent?.lane) ok = false; // zurück in die Wand-Spur zählt nicht
    if (!ok) return;
    T.done = true;
    if (T.phase === 'prompt') { G.unslow('tut'); hide(); G.sfx('reward', { volume: 0.5 }); G.popup('Gut!', 'good'); }
    T.phase = 'wait';
  };

  T.update = (dt, dtReal) => {
    if (!T.active) return;
    const run = G.run;
    if (T.phase === 'idle') {
      T.wait -= dtReal;
      if (T.wait <= 0) next();
      return;
    }
    const st = STEPS[T.idx];
    const v = Math.max(1, run.speed);
    const tHit = (T.s - run.s) / v;
    if (T.phase === 'approach') {
      let trigger = tHit < st.promptT;
      if (st.id === 'homing') trigger = !!G.homingTarget || tHit < 0.3;
      if (st.id === 'dash') trigger = true;
      if (trigger) { T.phase = 'prompt'; T.promptT = 0; show(st); G.slowmo('tut', 0.12, Infinity); }
    } else if (T.phase === 'prompt') {
      // Sicherheitsnetz: ohne Eingabe läuft das Spiel nach kurzer Zeit normal weiter (Tutorial-Treffer kosten nichts)
      T.promptT += dtReal;
      if (T.promptT > 6 && !T.done) { G.unslow('tut'); hide(); T.phase = 'wait'; return; }
      // Homing-Bot verpasst → Schritt wiederholen
      if (st.id === 'homing' && T.ent && (!T.ent.alive || T.ent.s < run.s - 2) && !T.done) {
        G.unslow('tut'); hide(); T.phase = 'idle'; T.idx--; T.wait = 0.4;
      }
    } else if (T.phase === 'wait') {
      if (run.s > T.s + 14 && !run.dashActive) { T.phase = 'idle'; T.wait = 0.5; }
    }
  };

  return T;
}
