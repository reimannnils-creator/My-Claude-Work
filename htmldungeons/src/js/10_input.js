// Eingabe: Tastatur, Maus (Pointer-Lock), Gamepad – als Aktionen abstrahiert.

const BINDINGS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['KeyC', 'T_jump'], roll: ['Space', 'ShiftLeft', 'ShiftRight', 'T_roll'], attack: ['Mouse0', 'KeyJ', 'T_attack'], ranged: ['Mouse2', 'KeyK', 'T_ranged'],
  relic1: ['Digit1', 'T_relic1'], relic2: ['Digit2', 'T_relic2'], relic3: ['Digit3', 'T_relic3'], potion: ['KeyQ', 'T_potion'], interact: ['KeyE', 'KeyF', 'T_interact'],
  inventory: ['KeyI', 'Tab', 'T_inventory'], map: ['KeyM'], pause: ['Escape', 'KeyP', 'T_pause'], camera: ['KeyV'], quests: ['KeyL'],
  quicksave: ['F5'], quickload: ['F9'], skip: ['Space', 'Enter', 'Escape'], confirm: ['Enter'],
};
// Wie Minecraft Dungeons (Xbox): A Rolle/Interagieren, X Nahkampf, RT Fernkampf, Y/B/RB Artefakte, LB Heiltrank, LT Sprung
const PAD_MAP = { roll: 0, interact: 0, attack: 2, ranged: 7, relic1: 3, relic2: 1, relic3: 5, potion: 4, jump: 6, inventory: 8, pause: 9, map: 13 };

const INPUT = {
  keys: new Set(), pressed: new Set(), released: new Set(),
  mx: 0, my: 0, dx: 0, dy: 0, wheel: 0, locked: false, wantLock: false, sens: 1, invertY: false,
  pad: null, padPrev: [], padMove: [0, 0], padLook: [0, 0], usingPad: false,
  init(canvas) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'F5' || e.code === 'F9' || e.code === 'Space') e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code); this.usingPad = false;
      AUDIO.init();
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); this.released.add(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); });
    window.addEventListener('mousemove', (e) => {
      this.mx = e.clientX; this.my = e.clientY;
      if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; }
    });
    canvas.addEventListener('mousedown', (e) => {
      AUDIO.init();
      const c = 'Mouse' + e.button;
      if (!this.keys.has(c)) this.pressed.add(c);
      this.keys.add(c);
      if (this.wantLock && !this.locked) this.requestLock();
    });
    window.addEventListener('mouseup', (e) => { const c = 'Mouse' + e.button; this.keys.delete(c); this.released.add(c); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
  },
  requestLock() { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* nicht verfügbar */ } },
  exitLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* egal */ } },
  setWantLock(v) { this.wantLock = v; if (!v) this.exitLock(); },
  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let p = null;
    for (const g of pads) if (g && g.connected) { p = g; break; }
    this.pad = p;
    if (!p) { this.padMove = [0, 0]; this.padLook = [0, 0]; return; }
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    this.padMove = [dz(p.axes[0] || 0), dz(p.axes[1] || 0)];
    this.padLook = [dz(p.axes[2] || 0), dz(p.axes[3] || 0)];
    const btn = p.buttons.map((b) => b.pressed || b.value > 0.5);
    for (let i = 0; i < btn.length; i++) {
      if (btn[i] && !this.padPrev[i]) { this.pressed.add('Pad' + i); this.usingPad = true; }
      if (!btn[i] && this.padPrev[i]) this.released.add('Pad' + i);
      if (btn[i]) this.keys.add('Pad' + i); else this.keys.delete('Pad' + i);
    }
    this.padPrev = btn;
    if (Math.hypot(...this.padMove) > 0 || Math.hypot(...this.padLook) > 0) this.usingPad = true;
  },
  codes(action) { const c = BINDINGS[action] ? BINDINGS[action].slice() : []; if (PAD_MAP[action] !== undefined) c.push('Pad' + PAD_MAP[action]); return c; },
  down(action) { for (const c of this.codes(action)) if (this.keys.has(c)) return true; return false; },
  hit(action) { for (const c of this.codes(action)) if (this.pressed.has(c)) return true; return false; },
  up(action) { for (const c of this.codes(action)) if (this.released.has(c)) return true; return false; },
  consume(action) { for (const c of this.codes(action)) this.pressed.delete(c); },
  moveVec() {
    let x = 0, y = 0;
    if (this.down('left')) x -= 1; if (this.down('right')) x += 1;
    if (this.down('up')) y -= 1; if (this.down('down')) y += 1;
    x += this.padMove[0]; y += this.padMove[1];
    if (typeof TOUCH !== 'undefined') { x += TOUCH.move[0]; y += TOUCH.move[1]; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return [x, y];
  },
  endFrame() { this.pressed.clear(); this.released.clear(); this.dx = 0; this.dy = 0; this.wheel = 0; },
};
