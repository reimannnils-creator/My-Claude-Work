// Eingabe: Tastatur, Maus-Wischen, Touch-Wischen, Gamepad -> Aktionen auf dem Bus.
// Emittiert:  bus.emit('input', { action })   action ∈
//   'left' | 'right' | 'up' (Sprung) | 'down' (Schrumpf-Roll / Schnellfall)
//   'dash' | 'attack' (Homing) | 'pause' | 'confirm' | 'back'
// Wisch-Gesten werden SOFORT beim Überschreiten der Schwelle ausgelöst (reaktionsschnell).
// Tippen/Klicken ohne Wischen = 'attack'.
import { bus } from './events.js';

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', Space: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'dash', KeyQ: 'dash',
  KeyF: 'attack', Enter: 'attack', KeyJ: 'attack',
  Escape: 'pause', KeyP: 'pause',
};

export function createInput(target) {
  const state = { enabled: true, lastAction: null, pointerType: 'mouse', touchUsed: false };
  const fire = (action, extra) => {
    if (!state.enabled && action !== 'pause') return;
    state.lastAction = action;
    bus.emit('input', { action, ...extra });
  };

  // ---------- Tastatur ----------
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const a = KEYMAP[e.code];
    if (!a) return;
    if (e.repeat && a !== 'pause') return;
    e.preventDefault();
    fire(a, { source: 'key' });
  });

  // ---------- Zeiger (Maus + Touch + Stift) ----------
  const SWIPE_PX = 28;      // Mindestweg
  const TAP_MAX_MS = 260;
  const TAP_MAX_PX = 14;
  const active = new Map(); // pointerId -> {x0,y0,t0,done}

  target.addEventListener('pointerdown', (e) => {
    state.pointerType = e.pointerType;
    if (e.pointerType === 'touch') state.touchUsed = true;
    active.set(e.pointerId, { x0: e.clientX, y0: e.clientY, t0: performance.now(), done: false });
    try { target.setPointerCapture(e.pointerId); } catch {}
  });
  target.addEventListener('pointermove', (e) => {
    const p = active.get(e.pointerId);
    if (!p || p.done) return;
    const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
    const scale = Math.max(1, Math.min(window.innerWidth, window.innerHeight) / 720);
    if (Math.hypot(dx, dy) >= SWIPE_PX * scale) {
      p.done = true;
      if (Math.abs(dx) > Math.abs(dy)) fire(dx < 0 ? 'left' : 'right', { source: 'swipe' });
      else fire(dy < 0 ? 'up' : 'down', { source: 'swipe' });
    }
  });
  const end = (e) => {
    const p = active.get(e.pointerId);
    active.delete(e.pointerId);
    if (!p || p.done) return;
    const dt = performance.now() - p.t0;
    const d = Math.hypot(e.clientX - p.x0, e.clientY - p.y0);
    if (e.type === 'pointerup' && dt <= TAP_MAX_MS && d <= TAP_MAX_PX && e.button !== 2) fire('attack', { source: 'tap' });
  };
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
  target.addEventListener('contextmenu', (e) => e.preventDefault());

  // Fokusverlust -> Pause
  window.addEventListener('blur', () => bus.emit('input', { action: 'blur' }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) bus.emit('input', { action: 'blur' }); });

  // ---------- Gamepad (Polling) ----------
  const prev = {};
  // Taste A/B senden zusätzlich 'confirm'/'back' für die Menü-Bedienung per Gamepad
  const PAD = [[14, 'left'], [15, 'right'], [0, 'up'], [0, 'confirm'], [12, 'up'], [1, 'down'], [1, 'back'], [13, 'down'], [2, 'attack'], [5, 'dash'], [7, 'dash'], [9, 'pause']];
  let stickLatch = { x: 0, y: 0 };
  function pollGamepads() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      for (const [btn, action] of PAD) {
        const pressed = !!gp.buttons[btn]?.pressed;
        const k = gp.index + ':' + btn + ':' + action;
        if (pressed && !prev[k]) fire(action, { source: 'pad' });
        prev[k] = pressed;
      }
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      const sx = ax < -0.6 ? -1 : ax > 0.6 ? 1 : 0;
      const sy = ay < -0.6 ? -1 : ay > 0.6 ? 1 : 0;
      if (sx !== stickLatch.x && sx !== 0) fire(sx < 0 ? 'left' : 'right', { source: 'pad' });
      if (sy !== stickLatch.y && sy !== 0) fire(sy < 0 ? 'up' : 'down', { source: 'pad' });
      stickLatch = { x: sx, y: sy };
    }
  }

  return {
    state,
    update() { pollGamepads(); },
    setEnabled(v) { state.enabled = v; },
    /** Für UI-Buttons (z. B. Touch-Dash-Knopf): löst eine Aktion direkt aus. */
    trigger(action) { fire(action, { source: 'ui' }); },
  };
}
