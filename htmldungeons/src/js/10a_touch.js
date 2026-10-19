// Touch-Steuerung (Handy/Tablet): Bewegungs-Joystick links, Kamerawischen rechts, Aktionsknöpfe wie am Gamepad.
// Alles läuft über INPUT-Codes 'T_…' (siehe BINDINGS), das Spiel selbst bleibt unverändert.

const TOUCH = {
  on: false, built: false, move: [0, 0], lookId: null, stickId: null, rep: {},
  detect() { return ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0 || (window.matchMedia && matchMedia('(pointer:coarse)').matches); },
  key(code, down) {
    if (down) { if (!INPUT.keys.has(code)) INPUT.pressed.add(code); INPUT.keys.add(code); }
    else { INPUT.keys.delete(code); INPUT.released.add(code); }
  },
  build() {
    if (this.built) return; this.built = true;
    const st = document.createElement('style');
    st.textContent = `
    #touch{position:fixed;inset:0;z-index:40;pointer-events:none;display:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
    #touch.on{display:block}
    #touch .tz{position:absolute;bottom:0;top:0;pointer-events:auto;touch-action:none}
    #tzL{left:0;width:42%}#tzR{right:0;width:58%}
    #touch .stick{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;background:rgba(20,14,8,.35);border:3px solid rgba(232,200,120,.55);box-shadow:inset 0 0 0 3px rgba(0,0,0,.35);display:none}
    #touch .knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:rgba(232,200,120,.75);border:3px solid #3a2a14}
    #touch .tb{position:absolute;pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(30,22,12,.62);border:3px solid rgba(232,200,120,.75);color:#fff4d0;font:700 15px/1 system-ui,sans-serif;text-shadow:0 2px 0 #000;box-shadow:0 3px 0 rgba(0,0,0,.45)}
    #touch .tb.dn{background:rgba(232,200,120,.6);color:#1a1208}
    #touch .tb small{display:block;font-size:10px;opacity:.85;margin-top:2px}
    #touch .sq{border-radius:10px}
    #tbInt{display:none}`;
    document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'touch';
    root.innerHTML = '<div class="tz" id="tzL"><div class="stick"><div class="knob"></div></div></div><div class="tz" id="tzR"></div>';
    document.body.appendChild(root); this.root = root;
    const mk = (id, code, label, sub, right, bottom, size, sq) => {
      const b = document.createElement('div'); b.className = 'tb' + (sq ? ' sq' : ''); b.id = id;
      b.style.cssText = `right:calc(${right}px + env(safe-area-inset-right,0px));bottom:calc(${bottom}px + env(safe-area-inset-bottom,0px));width:${size}px;height:${size}px`;
      b.innerHTML = `<span>${label}${sub ? `<small>${sub}</small>` : ''}</span>`;
      const set = (d, e) => { e.preventDefault(); e.stopPropagation(); b.classList.toggle('dn', d); if (code === 'T_pause') { if (d && typeof UI !== 'undefined') INPUT.pressed.add('T_pause'); return; } this.key(code, d); if (d) INPUT.pressed.add(code); AUDIO.init(); if (code === 'T_attack') { this.rep[code] = d ? 0 : null; } };
      b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true, e); });
      const up = (e) => set(false, e); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      root.appendChild(b); return b;
    };
    mk('tbAtk', 'T_attack', 'Hieb', '', 22, 40, 92);
    mk('tbRng', 'T_ranged', 'Bogen', '', 124, 30, 70);
    mk('tbRoll', 'T_roll', 'Rolle', '', 22, 142, 70);
    mk('tbJump', 'T_jump', 'Sprung', '', 102, 112, 62);
    mk('tbA1', 'T_relic1', '1', '', 190, 90, 54);
    mk('tbA2', 'T_relic2', '2', '', 190, 150, 54);
    mk('tbA3', 'T_relic3', '3', '', 130, 176, 54);
    mk('tbPot', 'T_potion', 'Trank', '', 206, 24, 56);
    mk('tbInt', 'T_interact', 'Tun', '', 84, 236, 62);
    const inv = mk('tbInv', 'T_inventory', 'Inv.', '', 84, 0, 44, true); inv.style.bottom = 'auto'; inv.style.top = 'calc(10px + env(safe-area-inset-top,0px))'; inv.style.right = 'auto'; inv.style.left = 'calc(50% + 6px)';
    const pa = mk('tbPause', 'T_pause', 'II', '', 14, 0, 44, true); pa.style.bottom = 'auto'; pa.style.top = 'calc(10px + env(safe-area-inset-top,0px))'; pa.style.right = 'auto'; pa.style.left = 'calc(50% - 50px)';
    // Joystick
    const zl = root.querySelector('#tzL'), stick = zl.querySelector('.stick'), knob = zl.querySelector('.knob'); let ox = 0, oy = 0;
    zl.addEventListener('pointerdown', (e) => { if (this.stickId !== null) return; e.preventDefault(); zl.setPointerCapture(e.pointerId); this.stickId = e.pointerId; ox = e.clientX; oy = e.clientY; stick.style.display = 'block'; stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; knob.style.transform = ''; AUDIO.init(); });
    zl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return; let dx = e.clientX - ox, dy = e.clientY - oy; const R = 56, l = Math.hypot(dx, dy);
      if (l > R) { dx = dx / l * R; dy = dy / l * R; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const m = Math.min(1, Math.hypot(dx, dy) / R); const k = m < 0.18 ? 0 : (m - 0.18) / 0.82;
      this.move = m > 0 ? [dx / Math.max(Math.hypot(dx, dy), 1) * k, dy / Math.max(Math.hypot(dx, dy), 1) * k] : [0, 0];
    });
    const endStick = (e) => { if (e.pointerId !== this.stickId) return; this.stickId = null; this.move = [0, 0]; stick.style.display = 'none'; };
    zl.addEventListener('pointerup', endStick); zl.addEventListener('pointercancel', endStick);
    // Kamera wischen
    const zr = root.querySelector('#tzR'); let lx = 0, ly = 0;
    zr.addEventListener('pointerdown', (e) => { if (this.lookId !== null) return; e.preventDefault(); zr.setPointerCapture(e.pointerId); this.lookId = e.pointerId; lx = e.clientX; ly = e.clientY; AUDIO.init(); });
    zr.addEventListener('pointermove', (e) => { if (e.pointerId !== this.lookId) return; INPUT.dx += (e.clientX - lx) * 1.3; INPUT.dy += (e.clientY - ly) * 1.3; lx = e.clientX; ly = e.clientY; });
    const endLook = (e) => { if (e.pointerId === this.lookId) this.lookId = null; };
    zr.addEventListener('pointerup', endLook); zr.addEventListener('pointercancel', endLook);
    document.addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); });
    setInterval(() => this.refresh(), 150);
    setInterval(() => { if (this.on && INPUT.keys.has('T_attack')) INPUT.pressed.add('T_attack'); }, 230);
  },
  refresh() {
    const play = typeof G !== 'undefined' && (G.mode === 'level' || G.mode === 'hub') && !G.uiBlock && !G.cutscene;
    const show = this.on && play;
    this.root.classList.toggle('on', show);
    if (!show) { this.move = [0, 0]; }
    const it = show && G.player && G.player.interactTgt; const b = document.getElementById('tbInt'); if (b) b.style.display = it ? 'flex' : 'none';
  },
  enable() { if (this.on) return; this.on = true; this.build(); INPUT.touchMode = true; },
};
window.addEventListener('touchstart', () => TOUCH.enable(), { once: true, passive: true });
window.addEventListener('DOMContentLoaded', () => { if (TOUCH.detect()) TOUCH.enable(); });
