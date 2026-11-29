/*
 * ThisTown engine - Roblox-style characters (R6 proportions), faces, accessories and animation clips.
 *
 * Character local space: faces +Z, up is +Y, feet at y = 0.
 * Pose fields (all numbers, default 0):
 *   x,y,z,yaw,roll            root placement (y is an offset from the ground)
 *   tpitch,tyaw,troll         torso (pitch > 0 leans forward)
 *   hpitch,hyaw,hroll         head  (pitch > 0 looks down)
 *   alp,alr, arp,arr          left/right arm: pitch (>0 swings forward), roll (>0 outwards)
 *   llp,llr, lrp,lrr          left/right leg: pitch (>0 forward),        roll (>0 outwards)
 *   hold                      0..1 how strongly hand items follow arms (unused for now)
 */
(function (global) {
  'use strict';
  const TT = global.TT;
  const clamp = TT.clamp;

  const LEG = 1.5; // leg length
  TT.CHAR = { LEG, TORSO: 2, HEAD: 1.2, HEIGHT: LEG + 2 + 1.2 };

  // ------------------------------------------------------------------ faces
  function drawFace(ctx, S, expr, blink) {
    const INK = '#1b1b1f';
    const X = (v) => v * S, Y = (v) => v * S;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const eyeOval = (cx, cy, rx, ry) => { ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(X(cx), Y(cy), X(rx), Y(ry), 0, 0, 7); ctx.fill(); };
    const eyeShine = (cx, cy, r) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(cx), Y(cy), X(r), 0, 7); ctx.fill(); };
    const eyeArc = (cx, cy, w, up) => { ctx.strokeStyle = INK; ctx.lineWidth = X(0.03); ctx.beginPath(); ctx.arc(X(cx), Y(cy + (up ? 0.03 : -0.02)), X(w), up ? Math.PI * 1.1 : Math.PI * 0.1, up ? Math.PI * 1.9 : Math.PI * 0.9); ctx.stroke(); };
    const eyeLine = (cx, cy, w) => { ctx.strokeStyle = INK; ctx.lineWidth = X(0.03); ctx.beginPath(); ctx.moveTo(X(cx - w), Y(cy)); ctx.lineTo(X(cx + w), Y(cy)); ctx.stroke(); };
    const brow = (cx, cy, w, tilt) => { ctx.strokeStyle = INK; ctx.lineWidth = X(0.028); ctx.beginPath(); ctx.moveTo(X(cx - w), Y(cy + tilt)); ctx.lineTo(X(cx + w), Y(cy - tilt)); ctx.stroke(); };
    const mouthArc = (cy, w, depth, lw) => { ctx.strokeStyle = INK; ctx.lineWidth = X(lw || 0.032); ctx.beginPath(); ctx.moveTo(X(0.5 - w), Y(cy)); ctx.quadraticCurveTo(X(0.5), Y(cy + depth * 2), X(0.5 + w), Y(cy)); ctx.stroke(); };
    const openMouth = (cy, w, h, teeth) => {
      ctx.fillStyle = '#2a0f12'; ctx.beginPath(); ctx.moveTo(X(0.5 - w), Y(cy)); ctx.quadraticCurveTo(X(0.5), Y(cy + h * 2), X(0.5 + w), Y(cy)); ctx.closePath(); ctx.fill();
      if (teeth) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(X(0.5 - w * 0.85), Y(cy + 0.003)); ctx.lineTo(X(0.5 + w * 0.85), Y(cy + 0.003)); ctx.lineTo(X(0.5 + w * 0.7), Y(cy + h * 0.35)); ctx.lineTo(X(0.5 - w * 0.7), Y(cy + h * 0.35)); ctx.fill(); }
      ctx.fillStyle = '#c4545e'; ctx.beginPath(); ctx.ellipse(X(0.5), Y(cy + h * 1.35), X(w * 0.45), Y(h * 0.35), 0, 0, 7); ctx.fill();
    };
    const L = 0.34, R = 0.66, EY = 0.42;
    const eyes = (rx, ry, y) => {
      if (blink) { eyeLine(L, y, rx); eyeLine(R, y, rx); } else { eyeOval(L, y, rx, ry); eyeOval(R, y, rx, ry); eyeShine(L - 0.012, y - ry * 0.4, rx * 0.35); eyeShine(R - 0.012, y - ry * 0.4, rx * 0.35); }
    };
    switch (expr) {
      case 'grin': eyes(0.05, 0.08, EY); openMouth(0.64, 0.17, 0.09, true); break;
      case 'laugh': eyeArc(L, EY, 0.06, true); eyeArc(R, EY, 0.06, true); openMouth(0.62, 0.19, 0.11, true); break;
      case 'shock': case 'surprised':
        if (blink) { eyeLine(L, EY, 0.07); eyeLine(R, EY, 0.07); } else {
          [L, R].forEach((cx) => { ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = X(0.012); ctx.beginPath(); ctx.arc(X(cx), Y(EY), X(0.085), 0, 7); ctx.fill(); ctx.stroke(); eyeOval(cx, EY, 0.028, 0.034); });
        }
        brow(L, 0.28, 0.06, -0.012); brow(R, 0.28, 0.06, 0.012);
        ctx.fillStyle = '#2a0f12'; ctx.beginPath(); ctx.ellipse(X(0.5), Y(0.68), X(0.07), Y(0.09), 0, 0, 7); ctx.fill(); break;
      case 'scared':
        [L, R].forEach((cx) => { ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = X(0.012); ctx.beginPath(); ctx.arc(X(cx), Y(EY), X(0.08), 0, 7); ctx.fill(); ctx.stroke(); eyeOval(cx, EY, 0.016, 0.02); });
        brow(L, 0.29, 0.06, -0.025); brow(R, 0.29, 0.06, 0.025);
        ctx.strokeStyle = INK; ctx.lineWidth = X(0.026); ctx.beginPath(); ctx.moveTo(X(0.36), Y(0.68)); for (let i = 1; i <= 6; i++) ctx.lineTo(X(0.36 + 0.048 * i), Y(0.68 + (i % 2 ? 0.03 : -0.015))); ctx.stroke(); break;
      case 'sad': eyes(0.045, 0.07, 0.44); brow(L, 0.33, 0.06, 0.022); brow(R, 0.33, 0.06, -0.022); mouthArc(0.72, 0.13, -0.05); break;
      case 'cry': eyes(0.045, 0.07, 0.44); brow(L, 0.33, 0.06, 0.022); brow(R, 0.33, 0.06, -0.022); mouthArc(0.72, 0.13, -0.05);
        ctx.fillStyle = 'rgba(90,170,255,0.85)'; [L, R].forEach((cx) => { ctx.beginPath(); ctx.moveTo(X(cx - 0.02), Y(0.5)); ctx.lineTo(X(cx + 0.02), Y(0.5)); ctx.lineTo(X(cx + 0.035), Y(0.8)); ctx.lineTo(X(cx - 0.035), Y(0.8)); ctx.fill(); }); break;
      case 'angry': eyes(0.045, 0.06, 0.45); brow(L, 0.34, 0.07, -0.035); brow(R, 0.34, 0.07, 0.035); mouthArc(0.72, 0.13, -0.035); break;
      case 'worried': eyes(0.045, 0.075, EY); brow(L, 0.31, 0.06, 0.02); brow(R, 0.31, 0.06, -0.02);
        ctx.strokeStyle = INK; ctx.lineWidth = X(0.028); ctx.beginPath(); ctx.moveTo(X(0.38), Y(0.7)); ctx.bezierCurveTo(X(0.44), Y(0.66), X(0.47), Y(0.74), X(0.5), Y(0.7)); ctx.bezierCurveTo(X(0.53), Y(0.66), X(0.56), Y(0.74), X(0.62), Y(0.7)); ctx.stroke(); break;
      case 'wink': eyeArc(L, EY, 0.055, true); eyeOval(R, EY, 0.05, 0.08); eyeShine(R - 0.012, EY - 0.03, 0.018); mouthArc(0.64, 0.16, 0.06); break;
      case 'smirk': eyes(0.05, 0.075, EY); brow(L, 0.31, 0.06, 0.012); ctx.strokeStyle = INK; ctx.lineWidth = X(0.032); ctx.beginPath(); ctx.moveTo(X(0.38), Y(0.68)); ctx.quadraticCurveTo(X(0.52), Y(0.7), X(0.64), Y(0.62)); ctx.stroke(); break;
      case 'sleep': eyeLine(L, EY, 0.06); eyeLine(R, EY, 0.06); ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(X(0.5), Y(0.7), X(0.035), Y(0.025), 0, 0, 7); ctx.fill(); break;
      case 'neutral': eyes(0.045, 0.075, EY); ctx.strokeStyle = INK; ctx.lineWidth = X(0.03); ctx.beginPath(); ctx.moveTo(X(0.4), Y(0.68)); ctx.lineTo(X(0.6), Y(0.68)); ctx.stroke(); break;
      case 'smile': default: eyes(0.05, 0.08, EY); mouthArc(0.62, 0.16, 0.06);
    }
  }
  TT.FACE_EXPRESSIONS = ['smile', 'grin', 'laugh', 'shock', 'surprised', 'scared', 'sad', 'cry', 'angry', 'worried', 'wink', 'smirk', 'sleep', 'neutral'];

  function faceTex(R, skin, expr, blink) {
    const key = 'face|' + skin + '|' + expr + '|' + (blink ? 1 : 0);
    return R.texture(key, 256, (ctx, S) => {
      ctx.fillStyle = skin; ctx.fillRect(0, 0, S, S);
      const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.25, S / 2, S / 2, S * 0.75);
      g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.10)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      drawFace(ctx, S, expr, blink);
    }, { clamp: true });
  }
  function plainTex(R, skin) {
    return R.texture('skin|' + skin, 64, (ctx, S) => { ctx.fillStyle = skin; ctx.fillRect(0, 0, S, S); }, { clamp: true });
  }
  TT.faceTex = faceTex;

  // ------------------------------------------------------------------ character
  const SKINS = { yellow: '#f5cd30', tan: '#e3b27c', brown: '#a56e45', dark: '#6b4328', pale: '#f4d6bc', peach: '#f0b99b', gray: '#b9bcc2' };
  const HAIRS = { black: '#1c1c20', brown: '#5a3b24', blond: '#e5c76b', red: '#b5442b', blue: '#3a6fd8', pink: '#ec6fb0', white: '#ececec', green: '#3c9a58' };
  TT.SKINS = SKINS; TT.HAIRS = HAIRS;

  class Character {
    /*
     * spec: { name, skin, shirt, pants, shirt2?, face, hair?:{style,color}, acc?:[...], scale? }
     */
    constructor(R, spec) {
      this.R = R; this.spec = spec || {}; this.name = spec.name || 'char';
      const sk = SKINS[spec.skin] || spec.skin || SKINS.yellow;
      this.skin = sk;
      const shirt = spec.shirt || '#0d69ac', pants = spec.pants || '#5b7f2b';
      this.root = new TT.Node(this.name);
      const mk = (parent, hx, hy, hz, r, color, pos, extra) => {
        const n = new TT.Node(); n.mesh = R.rbox(hx, hy, hz, r); n.mat = TT.mat(Object.assign({ color, spec: 0.18, shin: 20 }, extra || {})); n.pos = pos; parent.add(n); return n;
      };
      this.mk = mk;
      // body (pivot at hips)
      this.hips = this.root.add(new TT.Node('hips')); this.hips.pos = [0, LEG, 0];
      mk(this.hips, 1, 1, 0.5, 0.1, shirt, [0, 1, 0]);
      // belt/shirt detail
      if (spec.shirt2) mk(this.hips, 1.02, 0.35, 0.52, 0.05, spec.shirt2, [0, 0.35, 0]);
      if (spec.logo) mk(this.hips, 0.4, 0.3, 0.02, 0.01, spec.logo, [0, 1.3, 0.52]);
      // head
      this.neck = this.hips.add(new TT.Node('neck')); this.neck.pos = [0, 2, 0];
      this.head = mk(this.neck, 0.6, 0.6, 0.6, 0.2, '#ffffff', [0, 0.55, 0]);
      this.head.mat.tex = plainTex(R, sk);
      this.head.mat.faceTex = { front: faceTex(R, sk, spec.face || 'smile', false) };
      this.expr = spec.face || 'smile'; this.blink = false;
      // arms
      const armColor = spec.sleeves || sk;
      this.armL = this.hips.add(new TT.Node('armL')); this.armL.pos = [1.5, 2, 0];
      this.armR = this.hips.add(new TT.Node('armR')); this.armR.pos = [-1.5, 2, 0];
      [this.armL, this.armR].forEach((a) => {
        const m = mk(a, 0.5, 1.05, 0.5, 0.17, '#ffffff', [0, -1.05, 0]); m.mat.tex = plainTex(R, armColor); m.mat.color = [1, 1, 1];
        if (spec.sleeves) { /* long sleeves: top part coloured, hand skin */ mk(a, 0.505, 0.45, 0.505, 0.17, spec.sleeves, [0, -0.65, 0]); const h = mk(a, 0.5, 0.3, 0.5, 0.15, '#ffffff', [0, -1.78, 0]); h.mat.tex = plainTex(R, sk); h.mat.color = [1, 1, 1]; m.mat.tex = plainTex(R, sk); }
        a.hand = a.add(new TT.Node('hand')); a.hand.pos = [0, -2.0, 0.2];
      });
      // legs
      this.legL = this.hips.add(new TT.Node('legL')); this.legL.pos = [0.5, 0, 0];
      this.legR = this.hips.add(new TT.Node('legR')); this.legR.pos = [-0.5, 0, 0];
      [this.legL, this.legR].forEach((l) => { mk(l, 0.5, LEG / 2, 0.5, 0.12, pants, [0, -LEG / 2, 0]); if (spec.shoes) mk(l, 0.51, 0.22, 0.54, 0.1, spec.shoes, [0, -LEG + 0.22, 0.02]); });
      this.accGroups = {};
      this._accessories(spec);
      this.root.scale = spec.scale || 1;
      this.pose = {};
    }

    _accessories(spec) {
      const R = this.R, mk = this.mk, head = this.head;
      const H = this.neck; // accessories attach at the neck pivot, head centre y = 0.55
      const hair = spec.hair;
      if (hair && hair.style !== 'none') {
        const c = HAIRS[hair.color] || hair.color || HAIRS.brown;
        const st = hair.style || 'short';
        if (st === 'short') { mk(H, 0.64, 0.2, 0.64, 0.12, c, [0, 1.12, -0.02]); mk(H, 0.64, 0.45, 0.2, 0.1, c, [0, 0.8, -0.5]); }
        else if (st === 'long') { mk(H, 0.65, 0.22, 0.65, 0.12, c, [0, 1.12, -0.02]); mk(H, 0.65, 0.8, 0.2, 0.1, c, [0, 0.4, -0.5]); mk(H, 0.1, 0.55, 0.45, 0.05, c, [0.62, 0.7, -0.1]); mk(H, 0.1, 0.55, 0.45, 0.05, c, [-0.62, 0.7, -0.1]); }
        else if (st === 'spiky') { mk(H, 0.62, 0.16, 0.62, 0.1, c, [0, 1.1, 0]); [-0.4, 0, 0.4].forEach((x, i) => mk(H, 0.15, 0.3 + (i === 1 ? 0.12 : 0), 0.15, 0.04, c, [x, 1.38 + (i === 1 ? 0.06 : 0), 0.1 - 0.1 * i])); }
        else if (st === 'bun') { mk(H, 0.64, 0.2, 0.64, 0.12, c, [0, 1.12, -0.02]); mk(H, 0.28, 0.28, 0.28, 0.12, c, [0, 1.45, -0.1]); mk(H, 0.64, 0.45, 0.2, 0.1, c, [0, 0.8, -0.5]); }
        else if (st === 'pony') { mk(H, 0.64, 0.2, 0.64, 0.12, c, [0, 1.12, -0.02]); mk(H, 0.64, 0.45, 0.2, 0.1, c, [0, 0.8, -0.5]); mk(H, 0.18, 0.6, 0.18, 0.08, c, [0, 0.35, -0.75]); }
        else if (st === 'curly') { mk(H, 0.7, 0.3, 0.7, 0.2, c, [0, 1.1, -0.02]); mk(H, 0.7, 0.5, 0.25, 0.15, c, [0, 0.75, -0.48]); }
      }
      (spec.acc || []).forEach((a) => {
        const H = this.neck.add(new TT.Node('acc_' + a)); this.accGroups[a] = H; // per-accessory group (can be toggled by the story)
        switch (a) {
          case 'cap': case 'cap_red': case 'cap_blue': case 'cap_black': {
            const col = a === 'cap_blue' ? '#2e5fd1' : a === 'cap_black' ? '#232327' : (spec.capColor || '#d62b2b');
            mk(H, 0.66, 0.3, 0.66, 0.14, col, [0, 1.12, -0.01], { spec: 0.3 });
            const peak = mk(H, 0.55, 0.045, 0.34, 0.03, col, [0, 0.9, 0.82], { spec: 0.3 }); peak.rot = [0, 0.22, 0];
            mk(H, 0.07, 0.05, 0.07, 0.03, col, [0, 1.46, 0]);
            break; }
          case 'cap_back': { // worn backwards
            const col = spec.capColor || '#d62b2b';
            mk(H, 0.66, 0.3, 0.66, 0.14, col, [0, 1.12, -0.01], { spec: 0.3 });
            const peak = mk(H, 0.55, 0.045, 0.34, 0.03, col, [0, 0.9, -0.82], { spec: 0.3 }); peak.rot = [0, 0.22, 0];
            break; }
          case 'beanie': mk(H, 0.67, 0.34, 0.67, 0.2, spec.beanieColor || '#d95b2b', [0, 1.12, -0.01]); mk(H, 0.68, 0.1, 0.68, 0.05, '#f0e6d8', [0, 0.93, -0.01]); mk(H, 0.13, 0.13, 0.13, 0.12, '#f0e6d8', [0, 1.55, 0]); break;
          case 'tophat': mk(H, 0.9, 0.05, 0.9, 0.03, '#202024', [0, 1.14, 0]); mk(H, 0.5, 0.45, 0.5, 0.05, '#202024', [0, 1.55, 0]); mk(H, 0.51, 0.08, 0.51, 0.03, '#b53a3a', [0, 1.3, 0]); break;
          case 'crown': mk(H, 0.5, 0.2, 0.5, 0.04, '#f2c230', [0, 1.2, 0], { spec: 0.6, emissive: '#3a2a00' }); [-0.35, -0.12, 0.12, 0.35].forEach((x) => mk(H, 0.08, 0.14, 0.08, 0.03, '#f2c230', [x, 1.45, 0.0], { spec: 0.6 })); break;
          case 'sunglasses': mk(H, 0.62, 0.02, 0.02, 0.01, '#101014', [0, 0.62, 0.62]); [-0.3, 0.3].forEach((x) => mk(H, 0.24, 0.17, 0.03, 0.02, '#101014', [x, 0.58, 0.63], { spec: 0.9, shin: 60 })); break;
          case 'glasses': [-0.3, 0.3].forEach((x) => { mk(H, 0.22, 0.17, 0.02, 0.02, '#2a2a30', [x, 0.58, 0.62]); const g = mk(H, 0.17, 0.12, 0.015, 0.01, '#bfe3ff', [x, 0.58, 0.635], { alpha: 0.35, spec: 0.9 }); g.cast = false; }); mk(H, 0.1, 0.02, 0.02, 0.01, '#2a2a30', [0, 0.6, 0.62]); break;
          case 'headphones': mk(H, 0.66, 0.06, 0.1, 0.03, '#222226', [0, 1.18, 0]); [-0.66, 0.66].forEach((x) => mk(H, 0.1, 0.28, 0.28, 0.06, '#ff4d6d', [x, 0.55, 0])); break;
          case 'scarf': mk(H, 0.62, 0.18, 0.62, 0.08, spec.scarfColor || '#c0392b', [0, 0.02, 0]); break;
          case 'backpack': mk(this.hips, 0.7, 0.9, 0.3, 0.1, spec.packColor || '#d2691e', [0, 1.1, -0.8]); mk(this.hips, 0.5, 0.35, 0.1, 0.05, '#a84e12', [0, 0.8, -1.1]); break;
          case 'mask': mk(H, 0.6, 0.3, 0.03, 0.02, '#f4f4f4', [0, 0.3, 0.62]); break;
          case 'bowtie': mk(this.hips, 0.3, 0.12, 0.05, 0.03, '#c0392b', [0, 1.9, 0.52]); break;
          case 'cape': mk(this.hips, 0.95, 1.4, 0.05, 0.02, spec.capeColor || '#7a1fa2', [0, 0.9, -0.58]); break;
          case 'star': mk(this.hips, 0.28, 0.28, 0.03, 0.02, '#ffd23a', [0, 1.25, 0.53], { emissive: '#4a3a00' }); break;
        }
      });
    }

    setFace(expr, blink) {
      if (expr === this.expr && !!blink === this.blink) return;
      this.expr = expr; this.blink = !!blink;
      this.head.mat.faceTex = { front: faceTex(this.R, this.skin, expr, !!blink) };
    }

    setPose(p) {
      const g = (k) => p[k] || 0;
      this.root.pos = [g('x'), g('y'), g('z')];
      this.root.rot = [g('yaw'), 0, g('roll')];
      this.hips.rot = [g('tyaw'), g('tpitch'), g('troll')];
      this.neck.rot = [g('hyaw'), g('hpitch'), g('hroll')];
      this.armL.rot = [0, -g('alp'), g('alr')];
      this.armR.rot = [0, -g('arp'), -g('arr')];
      this.legL.rot = [0, -g('llp'), g('llr')];
      this.legR.rot = [0, -g('lrp'), -g('lrr')];
      this.hips.pos = [0, LEG + (p.hipDrop || 0), 0];
    }
  }
  TT.Character = Character;

  // ------------------------------------------------------------------ animation clips
  // Each clip: (t, p, w) -> partial pose (absolute target values); blended by the director.
  const sin = Math.sin, cos = Math.cos, PI = Math.PI;
  const C = (TT.Clips = {});
  C.idle = (t) => ({ hpitch: 0.03 * sin(t * 1.6), hyaw: 0.05 * sin(t * 0.7), tpitch: 0.02 * sin(t * 1.6), alp: 0.04 * sin(t * 1.3), arp: -0.04 * sin(t * 1.3), alr: 0.07, arr: 0.07 });
  C.walk = (ph, speedK) => {
    const k = speedK || 1, s = sin(ph), a = 0.75 * k;
    return { llp: s * a, lrp: -s * a, alp: -s * a * 0.9, arp: s * a * 0.9, alr: 0.08, arr: 0.08, tpitch: 0.04 * k, tyaw: s * 0.06, hipDrop: -Math.abs(cos(ph)) * 0.0 + 0.0, y: Math.abs(cos(ph)) * 0.12 * k, hyaw: -s * 0.05 };
  };
  C.run = (ph) => { const s = sin(ph), a = 1.15; return { llp: s * a, lrp: -s * a, alp: -s * 1.3 + 0.2, arp: s * 1.3 + 0.2, alr: 0.12, arr: 0.12, tpitch: 0.28, y: Math.abs(cos(ph)) * 0.3, tyaw: s * 0.12, hpitch: -0.15 }; };
  C.sneak = (ph) => { const s = sin(ph); return { llp: s * 0.5, lrp: -s * 0.5, alp: -s * 0.3, arp: s * 0.3, tpitch: 0.35, hpitch: -0.25, y: -0.15 }; };
  C.wave = (t) => ({ arp: 0.0, arr: 2.7 + 0.25 * sin(t * 9), hroll: 0.06, hyaw: -0.1 });
  C.wave_both = (t) => ({ arr: 2.7 + 0.25 * sin(t * 9), alr: 2.7 + 0.25 * sin(t * 9 + 1.2) });
  C.point = () => ({ arp: 1.55, arr: 0.12, tyaw: -0.1 });
  C.point_up = () => ({ arp: 3.0, arr: 0.1 });
  C.talk = (t) => ({ arp: 0.5 + 0.3 * sin(t * 4.2), arr: 0.3, alp: 0.35 + 0.3 * sin(t * 3.7 + 1), alr: 0.25, hpitch: 0.05 * sin(t * 5), hyaw: 0.12 * sin(t * 1.7), tyaw: 0.08 * sin(t * 1.7) });
  C.nod = (t) => ({ hpitch: 0.28 * (0.5 - 0.5 * cos(t * 11)) });
  C.shake_head = (t) => ({ hyaw: 0.5 * sin(t * 12) });
  C.shock = (t) => ({ alr: 1.2, arr: 1.2, alp: 0.5, arp: 0.5, hpitch: -0.25, tpitch: -0.18, y: 0.05 + 0.06 * sin(t * 30) * Math.exp(-t * 3), llr: 0.15, lrr: 0.15 });
  C.jump = (t) => { const u = clamp(t / 0.6, 0, 1), h = 4 * u * (1 - u); return { y: h * 1.6, alr: 2.2, arr: 2.2, llp: 0.4 * h, lrp: -0.2 * h, tpitch: -0.05 }; };
  C.cheer = (t) => ({ alr: 2.9, arr: 2.9, y: Math.abs(sin(t * 7)) * 0.5, hpitch: -0.25, llr: 0.2, lrr: 0.2 });
  C.laugh = (t) => ({ hpitch: -0.3 + 0.1 * sin(t * 22), tpitch: -0.1 + 0.06 * sin(t * 22), arp: 0.6, alp: 0.6, y: 0.05 * Math.abs(sin(t * 22)) });
  C.cry = (t) => ({ hpitch: 0.5, tpitch: 0.15, alp: 1.8, arp: 1.8, alr: -0.3, arr: -0.3, hroll: 0.05 * sin(t * 14), tyaw: 0.03 * sin(t * 14) });
  C.sad = () => ({ hpitch: 0.45, tpitch: 0.12, alr: 0.05, arr: 0.05 });
  C.think = (t) => ({ arp: 2.0, arr: -0.2, hpitch: 0.1, hyaw: 0.2, hroll: 0.12, alr: 0.05 });
  C.shrug = (t) => ({ alr: 0.9, arr: 0.9, alp: 0.4, arp: 0.4, hroll: 0.12, y: 0.0 });
  C.facepalm = () => ({ arp: 2.4, arr: -0.25, hpitch: 0.35, tpitch: 0.1 });
  C.scared = (t) => ({ alp: 1.2, arp: 1.2, alr: -0.3, arr: -0.3, tpitch: 0.1, hpitch: 0.05, y: 0.04 * sin(t * 40), llr: -0.1, lrr: -0.1, hyaw: 0.15 * sin(t * 40) });
  C.cower = (t) => ({ tpitch: 0.6, hpitch: 0.3, alp: 2.0, arp: 2.0, llp: 0.7, lrp: 0.7, y: -0.5, hipDrop: -0.6 });
  C.hide = (t) => ({ tpitch: 0.5, alp: 1.0, arp: 1.0, llp: 1.0, lrp: 1.0, y: -0.5, hipDrop: -0.7 });
  C.sit = (t, p) => ({ llp: 1.5, lrp: 1.5, y: ((p && p.seat !== undefined ? p.seat : 1.5) - LEG), alp: 0.3, arp: 0.3 });
  C.sit_floor = () => ({ llp: 1.5, lrp: 1.5, y: -1.0, alp: 0.2, arp: 0.2, tpitch: 0.05 });
  C.dance = (t) => { const b = sin(t * 8); return { alr: 1.6 + 0.8 * b, arr: 1.6 - 0.8 * b, alp: 0.4 * sin(t * 4), arp: 0.4 * cos(t * 4), tyaw: 0.4 * sin(t * 4), hroll: 0.15 * sin(t * 8), y: Math.abs(sin(t * 8)) * 0.25, llp: 0.4 * sin(t * 4), lrp: -0.4 * sin(t * 4) }; };
  C.headbang = (t) => ({ hpitch: 0.5 * Math.abs(sin(t * 8)), tpitch: 0.2 * Math.abs(sin(t * 8)), alr: 0.5, arr: 0.5 });
  C.knock = (t) => ({ arp: 1.7 + 0.15 * sin(t * 16), arr: 0.1, tpitch: 0.08 });
  C.push = (t) => ({ alp: 1.55, arp: 1.55, tpitch: 0.2 + 0.05 * sin(t * 6), llp: -0.3, lrp: 0.3 });
  C.phone = (t) => ({ arp: 2.2, arr: -0.1, hpitch: 0.35, alp: 0.2 });
  C.hold_up = () => ({ arp: 1.5, arr: 0.2 });
  C.carry = () => ({ alp: 1.3, arp: 1.3, alr: -0.25, arr: -0.25 });
  C.carry_low = () => ({ alp: 0.8, arp: 0.8, alr: -0.3, arr: -0.3 });
  C.thumbs = () => ({ arp: 1.4, arr: 0.3 });
  C.fall = (t) => { const u = clamp(t / 0.5, 0, 1); return { roll: 0, tpitch: -1.3 * u, hpitch: -0.6 * u, alr: 1.5 * u, arr: 1.5 * u, y: -0.9 * u, llp: 0.4 * u, lrp: -0.2 * u }; };
  C.faint = (t) => { const u = clamp(t / 0.8, 0, 1); return { troll: 0, roll: 1.55 * u, y: 0.9 * u, alr: 0.5, arr: 0.5, hroll: 0.3 * u }; };
  C.sleep = (t) => ({ roll: 1.55, y: 0.9, hroll: 0.1 * sin(t * 1.5) });
  C.bow = (t) => ({ tpitch: 1.0 * clamp(Math.sin(clamp(t / 1.2, 0, 1) * PI), 0, 1), arp: 0.2, alp: 0.2 });
  C.spin = (t) => ({ yaw: t * 8 });
  C.drive = () => ({ llp: 1.5, lrp: 1.5, y: 0.5 - LEG + 0.0, alp: 1.2, arp: 1.2, alr: 0.1, arr: 0.1 });
  C.swim = (t) => ({ tpitch: 1.3, alp: 1.5 * sin(t * 6), arp: -1.5 * sin(t * 6), llp: 0.4 * sin(t * 12), lrp: -0.4 * sin(t * 12) });
  C.pray = () => ({ alp: 1.4, arp: 1.4, alr: -0.3, arr: -0.3, hpitch: 0.3 });
  C.flex = (t) => ({ alr: 1.5, arr: 1.5, alp: 0.2, arp: 0.2, y: 0.02 * sin(t * 6) });
  C.salute = () => ({ arp: 2.6, arr: -0.4, hpitch: -0.05 });
  C.lean = () => ({ tpitch: -0.1, hroll: 0.1, arp: 1.0, alp: 0.2 });
  C.stumble = (t) => ({ tpitch: 0.3 * sin(t * 9) * Math.exp(-t * 2), alp: 1.2 * sin(t * 9) * Math.exp(-t * 2), arp: -1.2 * sin(t * 9) * Math.exp(-t * 2) });
  TT.CLIP_NAMES = Object.keys(C);
})(typeof window !== 'undefined' ? window : globalThis);
