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


  // ------------------------------------------------------------------ colour helpers
  function hexRgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHex(c) { return '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function shade(hex, k) { const c = hexRgb(hex); return rgbHex(c.map((v) => (k >= 0 ? v + (255 - v) * k : v * (1 + k)))); }
  function mixHex(a, b, t) { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * t)); }
  TT.shade = shade; TT.mixHex = mixHex;
  const safeTex = (R, name) => { try { return TT.getTex(R, name); } catch (e) { return null; } };

  // ------------------------------------------------------------------ faces
  // o: { skin, brow, eyes (iris colour), lashes }
  function drawFace(ctx, S, expr, blink, o) {
    o = o || {};
    const INK = '#1d1512', BROW = o.brow || '#3b2a1f', IRIS = o.eyes || '#5b3a22', SKIN = o.skin || '#f5cd30';
    const X = (v) => v * S;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ell = (cx, cy, rx, ry, fill, rot) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(X(cx), X(cy), X(rx), X(ry), rot || 0, 0, 7); ctx.fill(); };
    const stroke = (col, w) => { ctx.strokeStyle = col; ctx.lineWidth = X(w); };
    // soft cheek blush
    const blush = (cx, cy, a) => { const g = ctx.createRadialGradient(X(cx), X(cy), 0, X(cx), X(cy), X(0.12)); g.addColorStop(0, 'rgba(255,96,110,' + a + ')'); g.addColorStop(1, 'rgba(255,96,110,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(X(cx), X(cy), X(0.13), X(0.085), 0, 0, 7); ctx.fill(); };
    const L = 0.318, R = 0.682, EY = 0.44;
    // open eye with iris, pupil, highlights. lx/ly: gaze (-1..1)
    const eye = (cx, cy, rx, ry, lx, ly, pup, lid) => {
      ctx.save();
      ctx.beginPath(); ctx.ellipse(X(cx), X(cy), X(rx), X(ry), 0, 0, 7); ctx.clip();
      ctx.fillStyle = '#fbfaf7'; ctx.fillRect(X(cx - rx), X(cy - ry), X(rx * 2), X(ry * 2));
      const ir = rx * 0.82, ix = cx + (lx || 0) * rx * 0.28, iy = cy + (ly || 0) * ry * 0.3;
      const g = ctx.createRadialGradient(X(ix), X(iy + ir * 0.25), X(ir * 0.1), X(ix), X(iy), X(ir));
      g.addColorStop(0, shade(IRIS, 0.35)); g.addColorStop(0.65, IRIS); g.addColorStop(1, shade(IRIS, -0.55));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(ix), X(iy), X(ir), 0, 7); ctx.fill();
      ctx.fillStyle = '#0b0807'; ctx.beginPath(); ctx.arc(X(ix), X(iy), X(ir * (pup || 0.5)), 0, 7); ctx.fill();
      const sh = ctx.createLinearGradient(0, X(cy - ry), 0, X(cy)); sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh; ctx.fillRect(X(cx - rx), X(cy - ry), X(rx * 2), X(ry));
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(X(ix - ir * 0.34), X(iy - ir * 0.36), X(ir * 0.3), 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(X(ix + ir * 0.38), X(iy + ir * 0.4), X(ir * 0.14), 0, 7); ctx.fill();
      if (lid) { ctx.fillStyle = SKIN; ctx.beginPath(); ctx.moveTo(X(cx - rx * 1.2), X(cy - ry * 1.2)); ctx.lineTo(X(cx + rx * 1.2), X(cy - ry * 1.2)); ctx.lineTo(X(cx + rx * 1.2), X(cy - ry * lid.r)); ctx.lineTo(X(cx - rx * 1.2), X(cy - ry * lid.l)); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      stroke('rgba(29,21,18,0.85)', 0.011); ctx.beginPath(); ctx.ellipse(X(cx), X(cy), X(rx), X(ry), 0, 0, 7); ctx.stroke();
      stroke(INK, 0.022); ctx.beginPath(); ctx.ellipse(X(cx), X(cy), X(rx), X(ry), 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); // upper lid line
      if (o.lashes) { stroke(INK, 0.014); const sx = cx > 0.5 ? 1 : -1; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(X(cx + sx * rx * (0.82 + i * 0.1)), X(cy - ry * (0.3 + i * 0.28))); ctx.lineTo(X(cx + sx * rx * (1.2 + i * 0.1)), X(cy - ry * (0.62 + i * 0.4))); ctx.stroke(); } }
    };
    // closed eye (blink): downward curve, or happy ^ arc
    const closed = (cx, cy, rx, happy) => {
      stroke(INK, 0.026); ctx.beginPath();
      if (happy) ctx.arc(X(cx), X(cy + 0.035), X(rx), Math.PI * 1.12, Math.PI * 1.88); else ctx.arc(X(cx), X(cy - 0.03), X(rx), Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      if (o.lashes) { stroke(INK, 0.014); const sx = cx > 0.5 ? 1 : -1; for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(X(cx + sx * rx * 0.95), X(cy + (happy ? -0.0 : 0.0) + i * 0.02)); ctx.lineTo(X(cx + sx * rx * 1.3), X(cy + (happy ? -0.04 : 0.03) + i * 0.035)); ctx.stroke(); } }
    };
    const brow = (cx, cy, w, tilt, th, curve) => {
      stroke(BROW, th || 0.034);
      ctx.beginPath(); ctx.moveTo(X(cx - w), X(cy + tilt)); ctx.quadraticCurveTo(X(cx), X(cy - (curve === undefined ? 0.016 : curve)), X(cx + w), X(cy - tilt)); ctx.stroke();
    };
    const brows = (y, w, tiltL, tiltR, th, curve) => { brow(L, y, w, tiltL, th, curve); brow(R, y, w, tiltR === undefined ? -tiltL : tiltR, th, curve); };
    const smile = (cy, w, depth, lw, col) => {
      stroke(col || INK, lw || 0.03); ctx.beginPath(); ctx.moveTo(X(0.5 - w), X(cy)); ctx.quadraticCurveTo(X(0.5), X(cy + depth * 2), X(0.5 + w), X(cy)); ctx.stroke();
      if (depth > 0.03) { stroke(INK, 0.018); [-1, 1].forEach((s) => { ctx.beginPath(); ctx.moveTo(X(0.5 + s * w), X(cy - 0.012)); ctx.lineTo(X(0.5 + s * (w + 0.02)), X(cy - 0.03)); ctx.stroke(); }); }
    };
    const openMouth = (cy, w, h, teeth, tongue) => {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(X(0.5 - w), X(cy)); ctx.quadraticCurveTo(X(0.5), X(cy + h * 2.1), X(0.5 + w), X(cy)); ctx.quadraticCurveTo(X(0.5), X(cy - h * 0.18), X(0.5 - w), X(cy)); ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#3a1218'; ctx.fillRect(X(0.5 - w), X(cy - 0.05), X(w * 2), X(h * 2.5));
      if (tongue !== false) { ctx.fillStyle = '#d4606a'; ctx.beginPath(); ctx.ellipse(X(0.5), X(cy + h * 1.75), X(w * 0.6), X(h * 0.8), 0, 0, 7); ctx.fill(); }
      if (teeth) { ctx.fillStyle = '#fffdf8'; ctx.fillRect(X(0.5 - w), X(cy - 0.02), X(w * 2), X(h * 0.62)); stroke('rgba(120,100,100,0.5)', 0.006); ctx.beginPath(); ctx.moveTo(X(0.5), X(cy)); ctx.lineTo(X(0.5), X(cy + h * 0.6)); ctx.stroke(); }
      ctx.restore();
      stroke(INK, 0.026); ctx.beginPath(); ctx.moveTo(X(0.5 - w), X(cy)); ctx.quadraticCurveTo(X(0.5), X(cy + h * 2.1), X(0.5 + w), X(cy)); ctx.quadraticCurveTo(X(0.5), X(cy - h * 0.18), X(0.5 - w), X(cy)); ctx.stroke();
    };
    const wavy = (y) => { stroke(INK, 0.026); ctx.beginPath(); ctx.moveTo(X(0.37), X(y)); for (let i = 1; i <= 6; i++) ctx.lineTo(X(0.37 + 0.043 * i), X(y + (i % 2 ? 0.026 : -0.012))); ctx.stroke(); };

    blush(0.2, 0.62, expr === 'angry' ? 0.12 : 0.3); blush(0.8, 0.62, expr === 'angry' ? 0.12 : 0.3);
    switch (expr) {
      case 'grin': if (blink) { closed(L, EY, 0.06); closed(R, EY, 0.06); } else { eye(L, EY, 0.062, 0.085, 0, 0, 0.5); eye(R, EY, 0.062, 0.085, 0, 0, 0.5); } brows(0.3, 0.07, 0.0, 0.0, 0.034, 0.024); openMouth(0.64, 0.17, 0.085, true); break;
      case 'laugh': closed(L, EY, 0.065, true); closed(R, EY, 0.065, true); brows(0.29, 0.07, 0.01, -0.01, 0.034, 0.03); openMouth(0.62, 0.2, 0.11, true); break;
      case 'shock': case 'surprised': if (blink) { closed(L, EY, 0.07); closed(R, EY, 0.07); } else { eye(L, EY - 0.005, 0.072, 0.1, 0, 0, 0.3); eye(R, EY - 0.005, 0.072, 0.1, 0, 0, 0.3); } brows(0.265, 0.07, -0.01, 0.01, 0.034, 0.04); ell(0.5, 0.69, 0.052, 0.07, '#3a1218'); stroke(INK, 0.024); ctx.beginPath(); ctx.ellipse(X(0.5), X(0.69), X(0.052), X(0.07), 0, 0, 7); ctx.stroke(); ell(0.5, 0.72, 0.03, 0.026, '#c4545e'); break;
      case 'scared': eye(L, EY, 0.07, 0.095, 0, 0, 0.26); eye(R, EY, 0.07, 0.095, 0, 0, 0.26); brows(0.275, 0.07, 0.03, -0.03, 0.034, -0.005); wavy(0.7); break;
      case 'sad': if (blink) { closed(L, 0.45, 0.055); closed(R, 0.45, 0.055); } else { eye(L, 0.45, 0.058, 0.08, 0, 0.7, 0.52, { l: 0.2, r: 0.5 }); eye(R, 0.45, 0.058, 0.08, 0, 0.7, 0.52, { l: 0.5, r: 0.2 }); } brows(0.335, 0.065, 0.028, -0.028, 0.032, -0.01); smile(0.73, 0.12, -0.04, 0.028); break;
      case 'cry':
        if (blink) { closed(L, 0.45, 0.055); closed(R, 0.45, 0.055); } else { eye(L, 0.45, 0.06, 0.082, 0, 0.7, 0.55); eye(R, 0.45, 0.06, 0.082, 0, 0.7, 0.55); }
        brows(0.335, 0.065, 0.03, -0.03, 0.032, -0.01); smile(0.74, 0.12, -0.05, 0.028);
        [L, R].forEach((cx) => { const g = ctx.createLinearGradient(0, X(0.5), 0, X(0.86)); g.addColorStop(0, 'rgba(120,190,255,0.9)'); g.addColorStop(1, 'rgba(120,190,255,0.35)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(X(cx - 0.025), X(0.5)); ctx.lineTo(X(cx + 0.025), X(0.5)); ctx.lineTo(X(cx + 0.04), X(0.84)); ctx.quadraticCurveTo(X(cx), X(0.88), X(cx - 0.04), X(0.84)); ctx.fill(); });
        break;
      case 'angry': if (blink) { closed(L, 0.46, 0.058); closed(R, 0.46, 0.058); } else { eye(L, 0.46, 0.062, 0.08, 0.2, 0.2, 0.55, { l: 0.7, r: 0.15 }); eye(R, 0.46, 0.062, 0.08, -0.2, 0.2, 0.55, { l: 0.15, r: 0.7 }); } brows(0.345, 0.075, -0.04, 0.04, 0.04, -0.005); smile(0.74, 0.13, -0.04, 0.03); break;
      case 'worried': eye(L, EY, 0.06, 0.085, 0, -0.2, 0.5); eye(R, EY, 0.06, 0.085, 0, -0.2, 0.5); brows(0.31, 0.065, 0.024, -0.024, 0.032, -0.004); wavy(0.7); break;
      case 'wink': closed(L, EY, 0.06, true); if (blink) closed(R, EY, 0.06, true); else eye(R, EY, 0.062, 0.085, 0, 0, 0.5); brows(0.3, 0.07, 0.0, -0.0, 0.034, 0.03); smile(0.63, 0.17, 0.065, 0.03); break;
      case 'smirk': if (blink) { closed(L, EY, 0.06); closed(R, EY, 0.06); } else { eye(L, EY, 0.062, 0.078, 0.4, 0, 0.5, { l: 0.15, r: 0.15 }); eye(R, EY, 0.062, 0.078, 0.4, 0, 0.5, { l: 0.15, r: 0.15 }); } brow(L, 0.31, 0.065, 0.0); brow(R, 0.285, 0.065, 0.02); stroke(INK, 0.03); ctx.beginPath(); ctx.moveTo(X(0.38), X(0.69)); ctx.quadraticCurveTo(X(0.52), X(0.72), X(0.64), X(0.62)); ctx.stroke(); break;
      case 'sleep': closed(L, EY, 0.06); closed(R, EY, 0.06); brows(0.34, 0.065, 0.0, 0.0, 0.03, 0.012); ell(0.5, 0.7, 0.032, 0.026, INK); break;
      case 'neutral': if (blink) { closed(L, EY, 0.06); closed(R, EY, 0.06); } else { eye(L, EY, 0.06, 0.082, 0, 0, 0.5); eye(R, EY, 0.06, 0.082, 0, 0, 0.5); } brows(0.31, 0.065, 0.0, 0.0, 0.034, 0.01); stroke(INK, 0.028); ctx.beginPath(); ctx.moveTo(X(0.4), X(0.69)); ctx.lineTo(X(0.6), X(0.69)); ctx.stroke(); break;
      case 'smile': default:
        if (blink) { closed(L, EY, 0.06); closed(R, EY, 0.06); } else { eye(L, EY, 0.062, 0.085, 0, 0, 0.5); eye(R, EY, 0.062, 0.085, 0, 0, 0.5); }
        brows(0.31, 0.068, 0.0, 0.0, 0.034, 0.02); smile(0.65, 0.15, 0.055, 0.03);
    }
  }
  TT.drawFace = drawFace;
  TT.FACE_EXPRESSIONS = ['smile', 'grin', 'laugh', 'shock', 'surprised', 'scared', 'sad', 'cry', 'angry', 'worried', 'wink', 'smirk', 'sleep', 'neutral'];

  function faceTex(R, skin, expr, blink, o) {
    o = o || {};
    const key = 'face2|' + skin + '|' + expr + '|' + (blink ? 1 : 0) + '|' + (o.brow || '') + '|' + (o.eyes || '') + '|' + (o.lashes ? 1 : 0);
    return R.texture(key, 512, (ctx, S) => {
      ctx.fillStyle = skin; ctx.fillRect(0, 0, S, S);
      const g = ctx.createRadialGradient(S / 2, S * 0.45, S * 0.2, S / 2, S / 2, S * 0.78);
      g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      drawFace(ctx, S, expr, blink, Object.assign({ skin }, o));
    }, { clamp: true });
  }
  function skinTex(R, skin) {
    return R.texture('skin2|' + skin, 128, (ctx, S) => {
      ctx.fillStyle = skin; ctx.fillRect(0, 0, S, S);
      const g = ctx.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.09)'); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      const r = TT.rng(77);
      for (let i = 0; i < 420; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)'; ctx.fillRect(r() * S, r() * S, 2, 2); }
    }, { clamp: true });
  }
  TT.faceTex = faceTex;

  // ------------------------------------------------------------------ clothing textures (torso front / back, drawn on canvas)
  const FABRIC_OF = { tee: 'jersey', vneck: 'jersey', polo: 'jersey', stripes: 'jersey', hoodie: 'fleece', jacket: 'leather', sweater: 'knit_chunky', flannel: 'plaid' };
  const fabricName = (spec) => spec.fabric || FABRIC_OF[spec.outfit || 'tee'] || 'fabric';
  function fabricOverlay(ctx, S, strength, tiles, name) {
    const im = TT.IMG && (TT.IMG[name] && TT.IMG[name].complete && TT.IMG[name].naturalWidth ? TT.IMG[name] : TT.IMG.fabric);
    if (!im || !im.complete || !im.naturalWidth) return;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = strength === undefined ? 0.95 : strength;
    const n = tiles || 2, s = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) ctx.drawImage(im, i * s, j * s, s, s);
    ctx.restore();
  }
  function torsoTex(R, spec, shirt, skin, side) {
    const outfit = spec.outfit || 'tee', g = spec.graphic ? JSON.stringify(spec.graphic) : '';
    const key = ['torso3', fabricName(spec), side, outfit, shirt, skin, spec.shirt2 || '', spec.stripe || '', g, spec.collar || ''].join('|');
    return R.texture(key, 512, (ctx, S) => {
      const X = (v) => v * S;
      ctx.fillStyle = shirt; ctx.fillRect(0, 0, S, S);
      if (outfit === 'flannel' && TT.IMG && TT.IMG.plaid && TT.IMG.plaid.naturalWidth) { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) ctx.drawImage(TT.IMG.plaid, i * S / 2, j * S / 2, S / 2, S / 2); }
      fabricOverlay(ctx, S, spec.outfit === 'flannel' ? 0 : 0.95, 3, fabricName(spec));
      // stripes (under everything else)
      if (spec.stripe) { const n = spec.stripes || 6; ctx.fillStyle = spec.stripe; for (let i = 0; i < n; i++) ctx.fillRect(0, X((i + 0.5) / n) - X(0.5 / n) * 0.5, S, X(0.5 / n)); fabricOverlay(ctx, S, 0.6, 3, fabricName(spec)); }
      // soft side shading (cloth wraps around the body)
      let gr = ctx.createLinearGradient(0, 0, S, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0.22)'); gr.addColorStop(0.1, 'rgba(0,0,0,0.0)'); gr.addColorStop(0.9, 'rgba(0,0,0,0.0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, S, S);
      gr = ctx.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(255,255,255,0.07)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.16)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, S, S);
      // fold creases
      ctx.lineCap = 'round';
      const rnd = TT.rng(11 + (outfit.length * 7));
      ctx.strokeStyle = 'rgba(0,0,0,0.07)'; ctx.lineWidth = X(0.012);
      for (let i = 0; i < 5; i++) { const x0 = 0.15 + rnd() * 0.7, y0 = 0.45 + rnd() * 0.45; ctx.beginPath(); ctx.moveTo(X(x0), X(y0)); ctx.quadraticCurveTo(X(x0 + (rnd() - 0.5) * 0.1), X(y0 + 0.07), X(x0 + (rnd() - 0.5) * 0.14), X(y0 + 0.16)); ctx.stroke(); }
      // hem
      const dk = shade(shirt, -0.28);
      ctx.strokeStyle = dk; ctx.lineWidth = X(0.01); ctx.setLineDash([X(0.014), X(0.01)]); ctx.beginPath(); ctx.moveTo(0, X(0.945)); ctx.lineTo(S, X(0.945)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(0, X(0.955), S, X(0.05));
      if (side === 'back') {
        if (outfit === 'hoodie') { ctx.strokeStyle = shade(shirt, -0.25); ctx.lineWidth = X(0.012); ctx.beginPath(); ctx.moveTo(X(0.1), X(0.18)); ctx.quadraticCurveTo(X(0.5), X(0.26), X(0.9), X(0.18)); ctx.stroke(); }
        if (spec.graphicBack) graphic(ctx, S, spec.graphicBack, shirt);
        return;
      }
      // ---- front details
      const col = spec.collar || (outfit === 'tee' ? shade(shirt, -0.3) : shade(shirt, -0.32));
      if (outfit === 'tee' || outfit === 'stripes' || outfit === 'sweater') {
        // crew neck
        ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(X(0.5), X(-0.015), X(0.2), X(0.125), 0, 0, 7); ctx.fill();
        const sh = ctx.createLinearGradient(0, 0, 0, X(0.12)); sh.addColorStop(0, 'rgba(0,0,0,0.16)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(X(0.5), X(-0.015), X(0.2), X(0.125), 0, 0, 7); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = X(0.034); ctx.beginPath(); ctx.ellipse(X(0.5), X(-0.015), X(0.215), X(0.14), 0, 0, Math.PI); ctx.stroke();
      } else if (outfit === 'vneck') {
        ctx.fillStyle = skin; ctx.beginPath(); ctx.moveTo(X(0.3), 0); ctx.lineTo(X(0.7), 0); ctx.lineTo(X(0.5), X(0.2)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = X(0.03); ctx.beginPath(); ctx.moveTo(X(0.28), 0); ctx.lineTo(X(0.5), X(0.22)); ctx.lineTo(X(0.72), 0); ctx.stroke();
      } else if (outfit === 'hoodie') {
        ctx.fillStyle = shade(shirt, -0.5); ctx.beginPath(); ctx.ellipse(X(0.5), X(-0.02), X(0.25), X(0.16), 0, 0, 7); ctx.fill();
        ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(X(0.5), X(-0.04), X(0.17), X(0.1), 0, 0, 7); ctx.fill();
        ctx.strokeStyle = shade(shirt, -0.3); ctx.lineWidth = X(0.014); ctx.beginPath(); ctx.ellipse(X(0.5), X(-0.02), X(0.25), X(0.16), 0, 0, Math.PI); ctx.stroke();
        // drawstrings
        ctx.strokeStyle = '#eeeae0'; ctx.lineWidth = X(0.014);
        [[0.4, 0.36], [0.6, 0.36]].forEach(([x, y], i) => { ctx.beginPath(); ctx.moveTo(X(x), X(0.1)); ctx.quadraticCurveTo(X(x + (i ? 0.02 : -0.02)), X(0.22), X(x + (i ? 0.01 : -0.01)), X(y)); ctx.stroke(); ctx.fillStyle = '#eeeae0'; ctx.fillRect(X(x + (i ? 0.01 : -0.01)) - X(0.007), X(y), X(0.014), X(0.035)); });
        // kangaroo pocket
        ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.beginPath(); ctx.moveTo(X(0.12), X(0.62)); ctx.lineTo(X(0.88), X(0.62)); ctx.lineTo(X(0.96), X(0.94)); ctx.lineTo(X(0.04), X(0.94)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = shade(shirt, -0.3); ctx.lineWidth = X(0.011); ctx.beginPath(); ctx.moveTo(X(0.12), X(0.62)); ctx.lineTo(X(0.88), X(0.62)); ctx.lineTo(X(0.96), X(0.94)); ctx.moveTo(X(0.12), X(0.62)); ctx.lineTo(X(0.04), X(0.94)); ctx.moveTo(X(0.5), X(0.62)); ctx.lineTo(X(0.5), X(0.6)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X(0.2), X(0.64)); ctx.lineTo(X(0.12), X(0.9)); ctx.moveTo(X(0.8), X(0.64)); ctx.lineTo(X(0.88), X(0.9)); ctx.stroke();
      } else if (outfit === 'jacket') {
        const inner = spec.shirt2 || '#f2f2f2';
        ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(X(0.5), X(-0.02), X(0.16), X(0.1), 0, 0, 7); ctx.fill();
        ctx.fillStyle = inner; ctx.beginPath(); ctx.moveTo(X(0.34), 0); ctx.lineTo(X(0.66), 0); ctx.lineTo(X(0.5), X(0.34)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(shirt, -0.12); ctx.beginPath(); ctx.moveTo(X(0.3), 0); ctx.lineTo(X(0.5), X(0.34)); ctx.lineTo(X(0.5), X(1)); ctx.lineTo(0, X(1)); ctx.lineTo(0, 0); ctx.closePath(); ctx.globalAlpha = 0.0; ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = shade(shirt, -0.38); ctx.lineWidth = X(0.014); ctx.beginPath(); ctx.moveTo(X(0.5), X(0.34)); ctx.lineTo(X(0.5), X(0.96)); ctx.stroke();
        ctx.strokeStyle = '#c9ccd2'; ctx.lineWidth = X(0.01); ctx.setLineDash([X(0.012), X(0.012)]); ctx.beginPath(); ctx.moveTo(X(0.5), X(0.34)); ctx.lineTo(X(0.5), X(0.96)); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#c9ccd2'; ctx.fillRect(X(0.485), X(0.3), X(0.03), X(0.05));
        ctx.strokeStyle = shade(shirt, -0.38); ctx.lineWidth = X(0.014);
        ctx.beginPath(); ctx.moveTo(X(0.29), 0); ctx.lineTo(X(0.5), X(0.34)); ctx.moveTo(X(0.71), 0); ctx.lineTo(X(0.5), X(0.34)); ctx.stroke();
        [[0.14, 0.66], [0.64, 0.66]].forEach(([x, y]) => { ctx.strokeStyle = shade(shirt, -0.3); ctx.lineWidth = X(0.012); ctx.strokeRect(X(x), X(y), X(0.22), X(0.2)); });
      } else if (outfit === 'polo' || outfit === 'flannel') {
        ctx.fillStyle = skin; ctx.beginPath(); ctx.moveTo(X(0.34), 0); ctx.lineTo(X(0.66), 0); ctx.lineTo(X(0.5), X(0.14)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(shirt, 0.12); ctx.beginPath(); ctx.moveTo(X(0.26), 0); ctx.lineTo(X(0.5), X(0.17)); ctx.lineTo(X(0.34), X(0.01)); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(X(0.74), 0); ctx.lineTo(X(0.5), X(0.17)); ctx.lineTo(X(0.66), X(0.01)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = shade(shirt, -0.25); ctx.lineWidth = X(0.01); ctx.beginPath(); ctx.moveTo(X(0.5), X(0.17)); ctx.lineTo(X(0.5), X(0.34)); ctx.stroke();
        ctx.fillStyle = '#f4f1e8'; [0.22, 0.3].forEach((y) => { ctx.beginPath(); ctx.arc(X(0.5), X(y), X(0.012), 0, 7); ctx.fill(); });
      }
      if (spec.graphic) graphic(ctx, S, spec.graphic, shirt);
    }, { clamp: true });
  }
  function graphic(ctx, S, gfx, shirt) {
    const X = (v) => v * S, c = gfx.color || '#ffffff', t = gfx.type || gfx;
    const cx = X(gfx.x === undefined ? 0.5 : gfx.x), cy = X(gfx.y === undefined ? 0.5 : gfx.y), sz = X(gfx.size || 0.2);
    ctx.save(); ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (t === 'star') { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? sz * 0.45 : sz; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
    else if (t === 'heart') { ctx.beginPath(); ctx.moveTo(cx, cy + sz * 0.9); ctx.bezierCurveTo(cx - sz * 1.5, cy - sz * 0.1, cx - sz * 0.6, cy - sz * 1.1, cx, cy - sz * 0.3); ctx.bezierCurveTo(cx + sz * 0.6, cy - sz * 1.1, cx + sz * 1.5, cy - sz * 0.1, cx, cy + sz * 0.9); ctx.fill(); }
    else if (t === 'smiley') { ctx.beginPath(); ctx.arc(cx, cy, sz, 0, 7); ctx.fill(); ctx.fillStyle = shirt; ctx.beginPath(); ctx.arc(cx - sz * 0.35, cy - sz * 0.2, sz * 0.12, 0, 7); ctx.arc(cx + sz * 0.35, cy - sz * 0.2, sz * 0.12, 0, 7); ctx.fill(); ctx.strokeStyle = shirt; ctx.lineWidth = sz * 0.1; ctx.beginPath(); ctx.arc(cx, cy + sz * 0.05, sz * 0.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    else if (t === 'bolt') { ctx.beginPath(); ctx.moveTo(cx + sz * 0.2, cy - sz); ctx.lineTo(cx - sz * 0.5, cy + sz * 0.1); ctx.lineTo(cx - sz * 0.05, cy + sz * 0.1); ctx.lineTo(cx - sz * 0.25, cy + sz); ctx.lineTo(cx + sz * 0.5, cy - sz * 0.2); ctx.lineTo(cx + sz * 0.05, cy - sz * 0.2); ctx.closePath(); ctx.fill(); }
    else if (t === 'text') { ctx.font = '900 ' + Math.round(sz * 1.1) + 'px Arial Black, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(gfx.text || 'TT'), cx, cy); }
    else if (t === 'circle') { ctx.beginPath(); ctx.arc(cx, cy, sz, 0, 7); ctx.fill(); }
    else if (t === 'pizza') { ctx.fillStyle = '#f2c94c'; ctx.beginPath(); ctx.moveTo(cx - sz, cy - sz * 0.8); ctx.lineTo(cx + sz, cy - sz * 0.8); ctx.lineTo(cx, cy + sz); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#d63b2e'; [[-0.35, -0.45], [0.35, -0.45], [0, 0.15]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.arc(cx + dx * sz, cy + dy * sz, sz * 0.16, 0, 7); ctx.fill(); }); }
    ctx.restore();
  }

  // ------------------------------------------------------------------ character
  const SKINS = { yellow: '#f5cd30', tan: '#e0b08a', brown: '#a56e45', dark: '#6b4328', pale: '#f4d6bc', peach: '#f0b99b', gray: '#b9bcc2' };
  const HAIRS = { black: '#27232a', brown: '#5b3a24', darkbrown: '#3a251a', blond: '#f7e08f', red: '#b5442b', blue: '#3a6fd8', pink: '#ec6fb0', white: '#ececec', gray: '#9a9a9e', green: '#3c9a58', purple: '#7a4fc0', ginger: '#d9722f' };
  TT.SKINS = SKINS; TT.HAIRS = HAIRS;
  TT.HAIR_STYLES = ['short', 'messy', 'spiky', 'long', 'bob', 'pony', 'pigtails', 'bun', 'braid', 'curly', 'afro', 'mohawk', 'buzz', 'swept', 'sidefringe', 'granny', 'balding', 'none'];


  // ------------------------------------------------------------------ cast library: {"preset":"name"} in a story's cast
  // (any field can be overridden next to "preset")
  TT.CAST = {
    me: { skin: 'yellow', shirt: '#1f6fd0', pants: '#3b4f73', outfit: 'hoodie', hair: { style: 'short', color: 'brown' }, acc: ['cap', 'sunglasses'], capColor: '#d62b2b', graphic: { type: 'star', color: '#ffd23a', size: 0.1, x: 0.27, y: 0.3 }, shoes: '#f2f2f2', sole: '#3a3a40' },
    mia: { skin: 'peach', shirt: '#e86f9a', pants: '#2c3e50', outfit: 'tee', lashes: true, hair: { style: 'pony', color: 'blond' }, graphic: { type: 'heart', color: '#ffffff' } },
    ben: { skin: 'tan', shirt: '#c0392b', pants: '#2c3e50', outfit: 'tee', hair: { style: 'messy', color: 'black' } },
    tony: { skin: 'pale', shirt: '#c0392b', pants: '#1f1f24', outfit: 'polo', hair: { style: 'short', color: 'black' }, acc: ['cap'], capColor: '#c0392b', graphic: { type: 'pizza', size: 0.1, x: 0.27, y: 0.28 } },
    lily: { skin: 'peach', shirt: '#ec6fb0', pants: '#34495e', outfit: 'tee', lashes: true, hair: { style: 'pony', color: 'pink' } },
    mrs: { skin: 'pale', shirt: '#8e44ad', pants: '#7f8c8d', outfit: 'jacket', shirt2: '#f4f4f4', lashes: true, hair: { style: 'granny', color: 'white' }, acc: ['glasses'], shoes: '#5a4a44' },
    grandpa: { skin: 'pale', shirt: '#8a9a6a', pants: '#6b6b70', outfit: 'sweater', hair: { style: 'balding', color: 'gray' }, beard: 'mustache', acc: ['glasses'] },
    cop: { skin: 'tan', shirt: '#1d3557', pants: '#16233a', outfit: 'jacket', shirt2: '#e8eef7', hair: { style: 'buzz', color: 'darkbrown' }, acc: ['cap_black'], shoes: '#16161a', beard: 'stubble' },
    teacher: { skin: 'brown', shirt: '#2a7f6a', pants: '#3a3a44', outfit: 'vneck', lashes: true, hair: { style: 'bun', color: 'black' }, acc: ['glasses'] },
    kid: { skin: 'tan', shirt: '#f2b134', pants: '#3b4f73', outfit: 'hoodie', hair: { style: 'curly', color: 'darkbrown' }, scale: 0.85 },
    nerd: { skin: 'pale', shirt: '#7ec8a4', pants: '#3a3a44', outfit: 'polo', hair: { style: 'sidefringe', color: 'darkbrown' }, acc: ['glasses', 'backpack'] },
    cool: { skin: 'dark', shirt: '#222226', pants: '#2c2c34', outfit: 'hoodie', hair: { style: 'afro', color: 'black' }, acc: ['sunglasses', 'headphones'] },
    chef: { skin: 'tan', shirt: '#f4f4f4', pants: '#2c2c34', outfit: 'jacket', shirt2: '#f4f4f4', hair: { style: 'short', color: 'black' }, beard: 'stubble', acc: ['tophat'] },
    punk: { skin: 'pale', shirt: '#2c2c34', pants: '#4a2a2a', outfit: 'tee', hair: { style: 'mohawk', color: 'green' }, graphic: { type: 'bolt', color: '#ff4d6d' } },
    lumber: { skin: 'tan', shirt: '#ffffff', pants: '#3b4f73', outfit: 'flannel', hair: { style: 'swept', color: 'ginger' }, beard: 'stubble' },
    ghost: { skin: 'gray', shirt: '#e8ecf4', pants: '#e8ecf4', outfit: 'tee', hair: { style: 'none' }, face: 'sad' },
  };

  class Character {
    /*
     * spec: { name, skin, shirt, pants, face, hair?:{style,color}, acc?:[...], scale?,
     *         outfit?:'tee'|'vneck'|'polo'|'hoodie'|'jacket'|'stripes'|'sweater'|'flannel', fabric?(texture name), sleeve?:'short'|'long'|'none', stripe?, graphic?:{type,color,...},
     *         shirt2?, sleeves?, shoes?, shorts?, belt?, eyes?, lashes?, beard?:'stubble'|'mustache'|'goatee'|'full' }
     */
    constructor(R, spec) {
      this.R = R; this.spec = spec || {}; this.name = spec.name || 'char';
      const sk = SKINS[spec.skin] || spec.skin || SKINS.yellow;
      this.skin = sk;
      const shirt = spec.shirt || '#0d69ac', pants = spec.pants || '#5b7f2b';
      const outfit = spec.outfit || 'tee';
      const longSleeve = spec.sleeve ? spec.sleeve === 'long' : (spec.sleeves ? true : (outfit === 'hoodie' || outfit === 'jacket' || outfit === 'sweater' || outfit === 'flannel'));
      const noSleeve = spec.sleeve === 'none';
      this.root = new TT.Node(this.name);
      const mk = (parent, hx, hy, hz, r, color, pos, extra) => {
        const n = new TT.Node(); n.mesh = R.rbox(hx, hy, hz, r); n.mat = TT.mat(Object.assign({ color, spec: 0.18, shin: 20 }, extra || {})); n.pos = pos; parent.add(n); return n;
      };
      this.mk = mk;
      this.ell = (parent, rx, ry, rz, color, pos, rot, extra) => { const n = new TT.Node(); n.mesh = R.sphere(1, 22); n.scale = [rx, ry, rz]; n.mat = TT.mat(Object.assign({ color, spec: 0.3, shin: 30 }, extra || {})); n.pos = pos; if (rot) n.rot = rot; parent.add(n); return n; };
      this.cone = (parent, rx, h, rz, color, pos, rot, extra) => { const n = new TT.Node(); n.mesh = R.cone(1, 1, 14); n.scale = [rx, h, rz]; n.mat = TT.mat(Object.assign({ color, spec: 0.3, shin: 30 }, extra || {})); n.pos = pos; if (rot) n.rot = rot; parent.add(n); return n; };
      this.cyl = (parent, r, h, color, pos, rot, extra) => { const n = new TT.Node(); n.mesh = R.cylinder(r, h, 16); n.mat = TT.mat(Object.assign({ color, spec: 0.3 }, extra || {})); n.pos = pos; if (rot) n.rot = rot; parent.add(n); return n; };
      // body (pivot at hips)
      this.hips = this.root.add(new TT.Node('hips')); this.hips.pos = [0, LEG, 0];
      const FAB = safeTex(R, fabricName(spec)) || safeTex(R, 'fabric'), DEN = safeTex(R, 'denim'), KNIT = safeTex(R, 'knit_chunky') || safeTex(R, 'knit');
      this.tex = { FAB, DEN, KNIT };
      const torso = mk(this.hips, 1, 1, 0.5, 0.1, outfit === 'flannel' ? '#ffffff' : shirt, [0, 1, 0], { tex: FAB, tile: [3, 3], spec: 0.08 });
      torso.mat.faceTex = { front: torsoTex(R, spec, shirt, sk, 'front'), back: torsoTex(R, spec, shirt, sk, 'back') };
      // waistband / belt
      if (spec.belt !== false && (outfit === 'tee' || outfit === 'polo' || outfit === 'vneck' || outfit === 'stripes')) {
        const bc = spec.belt || '#2f2218';
        mk(this.hips, 1.015, 0.085, 0.515, 0.03, bc, [0, 0.1, 0], { spec: 0.3 });
        mk(this.hips, 0.12, 0.075, 0.03, 0.015, '#d8b24a', [0, 0.1, 0.525], { spec: 0.8, shin: 60 });
      }
      if (spec.shirt2 && outfit !== 'jacket') mk(this.hips, 1.02, 0.3, 0.52, 0.05, spec.shirt2, [0, 0.3, 0], { tex: FAB, tile: [3, 3] });
      if (spec.logo) mk(this.hips, 0.4, 0.3, 0.02, 0.01, spec.logo, [0, 1.3, 0.52]);
      if (outfit === 'hoodie') { // hood bunched up behind the neck + rib hem
        this.hood = mk(this.hips, 0.74, 0.28, 0.3, 0.18, shirt, [0, 2.0, -0.42], { tex: FAB, tile: [2, 2], spec: 0.08 });
        mk(this.hips, 1.02, 0.1, 0.52, 0.05, shade(shirt, -0.12), [0, 0.1, 0], { tex: KNIT, tile: [1.2, 0.6], spec: 0.05 });
      }
      if (outfit === 'jacket') mk(this.hips, 1.02, 0.1, 0.52, 0.05, shade(shirt, -0.15), [0, 0.1, 0], { tex: KNIT, tile: [1.2, 0.6], spec: 0.05 });
      // head
      this.neck = this.hips.add(new TT.Node('neck')); this.neck.pos = [0, 2, 0];
      this.faceOpts = { brow: shade((spec.hair && (HAIRS[spec.hair.color] || spec.hair.color)) || HAIRS.brown, -0.25), eyes: spec.eyes, lashes: !!spec.lashes };
      if (spec.hair && spec.hair.style === 'none') this.faceOpts.brow = shade(HAIRS.brown, -0.2);
      this.head = mk(this.neck, 0.6, 0.6, 0.6, 0.2, '#ffffff', [0, 0.55, 0], { spec: 0.22, shin: 28 });
      this.head.mat.tex = skinTex(R, sk);
      this.head.mat.faceTex = { front: faceTex(R, sk, spec.face || 'smile', false, this.faceOpts) };
      this.expr = spec.face || 'smile'; this.blink = false;
      // arms
      this.armL = this.hips.add(new TT.Node('armL')); this.armL.pos = [1.5, 2, 0];
      this.armR = this.hips.add(new TT.Node('armR')); this.armR.pos = [-1.5, 2, 0];
      const slvCol = spec.sleeves || (outfit === 'flannel' ? '#ffffff' : shirt);
      [this.armL, this.armR].forEach((a) => {
        const m = mk(a, 0.5, 1.05, 0.5, 0.17, '#ffffff', [0, -1.05, 0], { tex: skinTex(R, sk), spec: 0.2 });
        if (!noSleeve) {
          const len = longSleeve ? 0.78 : 0.5; // half length of the sleeve (arm is 1.05 half length)
          mk(a, 0.525, len, 0.525, 0.17, slvCol, [0, -len + 0.04, 0], { tex: FAB, tile: [3, 3], spec: 0.08 });
          const cuff = longSleeve ? (outfit === 'hoodie' || outfit === 'jacket' ? shade(slvCol, -0.12) : shade(slvCol, -0.18)) : shade(slvCol, -0.2);
          const cy = -(2 * len) + 0.04;
          mk(a, 0.535, 0.07, 0.535, 0.04, cuff, [0, cy + 0.03, 0], { tex: (outfit === 'hoodie' || outfit === 'jacket') && longSleeve ? KNIT : FAB, tile: [1, 1], spec: 0.05 });
        }
        a.hand = a.add(new TT.Node('hand')); a.hand.pos = [0, -2.0, 0.2];
      });
      // legs: jeans/shorts + shoes
      this.legL = this.hips.add(new TT.Node('legL')); this.legL.pos = [0.5, 0, 0];
      this.legR = this.hips.add(new TT.Node('legR')); this.legR.pos = [-0.5, 0, 0];
      const shoeCol = spec.shoes || '#2a2a30', soleCol = spec.sole || '#f3f1ec';
      [this.legL, this.legR].forEach((l, i) => {
        if (spec.shorts) {
          const sl = new TT.Node(); l.add(sl);
          const sh = mk(l, 0.52, 0.45, 0.52, 0.12, pants, [0, -0.45, 0], { tex: DEN, tile: [3, 3], spec: 0.06 });
          const lg = mk(l, 0.5, 0.45, 0.5, 0.12, '#ffffff', [0, -LEG + 0.65, 0], { tex: skinTex(R, sk), spec: 0.2 });
        } else {
          mk(l, 0.5, LEG / 2, 0.5, 0.12, pants, [0, -LEG / 2, 0], { tex: DEN, tile: [3, 3], spec: 0.06 });
          mk(l, 0.515, 0.06, 0.515, 0.03, shade(pants, -0.12), [0, -LEG + 0.42, 0], { tex: DEN, tile: [2, 1], spec: 0.05 }); // cuff
        }
        // sneaker: sole, toe cap, upper, tongue, laces
        mk(l, 0.525, 0.07, 0.6, 0.05, soleCol, [0, -LEG + 0.07, 0.07], { spec: 0.35 });
        mk(l, 0.52, 0.19, 0.58, 0.12, shoeCol, [0, -LEG + 0.24, 0.07], { spec: 0.3, shin: 30 });
        mk(l, 0.25, 0.1, 0.22, 0.08, shade(shoeCol, 0.18), [0, -LEG + 0.2, 0.42], { spec: 0.25 });
        mk(l, 0.2, 0.025, 0.2, 0.01, '#f4f2ee', [0, -LEG + 0.42, 0.28], { spec: 0.2 }); // laces
      });
      this.accGroups = {};
      this._hair(spec);
      this._beard(spec);
      this._accessories(spec);
      this.root.scale = spec.scale || 1;
      this.pose = {};
    }

    // ---- hair (volumetric: rounded caps + ellipsoid clumps + strand texture)
    // Parts that stand on top of the head live in `hairTop`; it is hidden while a hat is worn.
    _hair(spec) {
      const hair = spec.hair;
      if (!hair || !hair.style || hair.style === 'none' || hair.style === 'bald') return;
      const R = this.R, H = this.neck.add(new TT.Node('hair')), T = H.add(new TT.Node('hairTop')); this.hairNode = H; this.hairTop = T;
      const base = HAIRS[hair.color] || hair.color || HAIRS.brown;
      const TEXOF = { curly: 'hair_curly', afro: 'hair_curly', granny: 'hair_curly', messy: 'hair_wavy', braid: 'hair_wavy', long: 'hair_silk', bob: 'hair_silk', short: 'hair_silk', pony: 'hair_silk', pigtails: 'hair_silk', bun: 'hair_silk', swept: 'hair_silk', sidefringe: 'hair_silk', spiky: 'hair_silk', mohawk: 'hair_silk', buzz: 'hair_silk', balding: 'hair_silk' };
      const HT = safeTex(R, hair.texture || TEXOF[hair.style] || 'hair') || safeTex(R, 'hair');
      const rnd = TT.rng(31 + String(hair.style).length * 13 + (typeof hair.color === 'string' ? hair.color.length : 0));
      const col = (k) => shade(base, 0.06 + (k || 0) + (rnd() - 0.5) * 0.12);
      const lift = mixHex('#000000', base, 0.14);
      const M = (extra) => Object.assign({ tex: HT, spec: 0.16, shin: 22, uv: (hair.style === 'curly' || hair.style === 'afro' || hair.style === 'granny') ? [3, 2] : [2, 1], emissive: lift }, extra || {});
      // anything in front of the forehead is part of the top group: it must disappear under a hat
      const front = (pos) => pos[2] > 0.5 && pos[1] > 0.8;
      const box = (hx, hy, hz, r, pos, rot, c, top) => { const n = this.mk(top || front(pos) ? T : H, hx, hy, hz, r, c || col(0), pos, { tex: HT, tile: [1.6, 1.6], spec: 0.12, shin: 20, emissive: lift }); if (rot) n.rot = rot; return n; };
      // clumps/locks do not cast shadows (their shadows only dirty the face and shoulders)
      const ell = (rx, ry, rz, pos, rot, k, top) => { const n = this.ell(top || front(pos) ? T : H, rx, ry, rz, col(k), pos, rot, M()); n.cast = false; return n; };
      const cone = (rx, h, rz, pos, rot, k, top) => { const n = this.cone(top || front(pos) ? T : H, rx, h, rz, col((k || 0) + 0.06), pos, rot, M({ spec: 0.04, shin: 8 })); n.cast = false; return n; };
      const tie = (pos, rot, c, s, top) => this.cyl(top ? T : H, 0.1 * (s || 1), 0.1 * (s || 1), c || '#d94f7a', pos, rot, { spec: 0.4 });
      const cap = (h, ex) => box(0.665 + (ex || 0), h === undefined ? 0.2 : h, 0.665 + (ex || 0), Math.min(0.2, (h === undefined ? 0.2 : h) - 0.01), [0, 1.09, -0.01]);
      const back = (bottom, top, ex) => { const t = top === undefined ? 1.26 : top; box(0.665 + (ex || 0), (t - bottom) / 2, 0.13, 0.1, [0, (t + bottom) / 2, -0.6]); };
      const sides = (bottom, w, front) => { const t = 1.2, f = front === undefined ? 0.4 : front; [-1, 1].forEach((s) => box(0.085 * (w || 1), (t - bottom) / 2, (f + 0.58) / 2, 0.07, [s * 0.63, (t + bottom) / 2, (f - 0.58) / 2])); };
      const puff = (h, k) => ell(0.6, h || 0.22, 0.62, [0, 1.27, -0.05], null, k, true);
      // bangs: pointed locks hanging over the forehead (parted in the middle)
      const fringe = (n, y, spread, drop) => { for (let i = 0; i < n; i++) { const u = n === 1 ? 0 : i / (n - 1) * 2 - 1; ell(0.14 + 0.02 * (1 - Math.abs(u)), 0.25, 0.1, [u * spread, (y || 1.0) + 0.1 - (drop || 0.05) * (1 - Math.abs(u)), 0.63 - Math.abs(u) * 0.04], [0, 0, u * 0.45], i % 2 ? 0.06 : -0.04); } };
      // side-swept fringe: overlapping locks combed from a parting over to one temple
      const sweep = (dir) => { for (let i = 0; i < 7; i++) { const u = i / 6 * 2 - 1; ell(0.15, 0.25 + 0.03 * Math.max(0, u), 0.1, [u * 0.46 * dir, 1.1 - 0.05 * Math.max(0, u), 0.63 - Math.abs(u) * 0.05], [0, 0, 0.55 * dir * (0.5 + 0.5 * (u + 1) / 2)], i % 2 ? 0.06 : -0.04); } };
      const st = hair.style;
      if (st === 'short') { cap(); back(0.5); sides(0.78); puff(0.2); sweep(1); }
      else if (st === 'messy') {
        cap(); back(0.5); sides(0.8); puff(0.26);
        [[-0.4, 1.34, 0.18, 0.5, 0.35], [0.05, 1.42, 0.15, 0.2, 0.0], [0.42, 1.34, 0.2, -0.45, 0.2], [-0.3, 1.38, -0.3, 0.55, -0.45], [0.32, 1.38, -0.32, -0.5, -0.4], [0, 1.34, -0.52, 0.0, -0.8], [-0.52, 1.22, -0.05, 0.9, 0.0], [0.54, 1.22, -0.08, -0.9, 0.0]].forEach(([x, y, z, rl, pt], i) => ell(0.2, 0.32, 0.2, [x, y, z], [0, pt, rl], i % 2 ? 0.07 : -0.05, true));
        [[-0.36, 1.0, 0.0], [-0.06, 1.02, 0.15], [0.26, 0.99, -0.1], [0.5, 0.94, -0.25]].forEach(([x, y, r], i) => ell(0.2, 0.15, 0.11, [x, y, 0.64], [0.3, 0, -x * 1.2 + r], i % 2 ? 0.06 : -0.03));
      } else if (st === 'spiky') {
        cap(); back(0.55); sides(0.82); puff(0.2);
        [[-0.42, 1.28, 0.1, 0.55, 0.2], [-0.15, 1.36, 0.15, 0.25, 0.3], [0.15, 1.38, 0.1, -0.2, 0.25], [0.42, 1.3, 0.1, -0.55, 0.15], [0, 1.32, -0.28, 0.0, -0.4], [-0.3, 1.3, -0.3, 0.45, -0.35], [0.3, 1.3, -0.3, -0.45, -0.35]].forEach(([x, y, z, rl, pt], i) => cone(0.25, 0.5 + (i % 3) * 0.08, 0.12, [x, y - 0.05, z], [0, pt, rl], i % 2 ? 0.05 : -0.04, true));
        [[-0.36, 0.5], [-0.1, 0.2], [0.18, -0.1], [0.44, -0.4]].forEach(([x, rl], i) => cone(0.15, 0.26, 0.1, [x, 1.0, 0.62], [0, 1.75, rl * 0.5], 0.03));
      }
      else if (st === 'long') { cap(); box(0.69, 1.0, 0.14, 0.12, [0, 0.12, -0.63], [0, 0.07, 0]); [-1, 1].forEach((s) => { box(0.1, 0.75, 0.26, 0.08, [s * 0.68, 0.34, -0.12]); ell(0.1, 0.3, 0.2, [s * 0.66, -0.2, -0.1], null, -0.02); }); puff(0.2); fringe(5, 1.0, 0.44, 0.06); ell(0.58, 0.08, 0.2, [0, 1.0, 0.56], [0.6, 0, 0.1], 0.04); }
      else if (st === 'bob') { cap(); back(0.18); [-1, 1].forEach((s) => { box(0.12, 0.52, 0.52, 0.09, [s * 0.67, 0.64, -0.06]); }); puff(0.2); box(0.62, 0.115, 0.1, 0.06, [0, 0.97, 0.64]); [-0.36, 0, 0.36].forEach((x, i) => ell(0.2, 0.1, 0.09, [x, 0.9, 0.65], [0, 0, (i - 1) * 0.15], 0.04)); }
      else if (st === 'pony') { cap(); back(0.55); sides(0.78); puff(0.2); fringe(5, 1.0, 0.44, 0.06); tie([0, 0.95, -0.73], [1.57, 0, 0], '#d94f7a'); ell(0.22, 0.62, 0.22, [0, 0.52, -0.95], [0, 0.35, 0], -0.02); ell(0.15, 0.3, 0.15, [0, -0.0, -1.1], [0, 0.45, 0], 0.04); }
      else if (st === 'pigtails') { cap(); back(0.55); sides(0.78); puff(0.2); fringe(5, 1.0, 0.44, 0.06); [-1, 1].forEach((s) => { tie([s * 0.78, 0.86, -0.12], [0, 0, 1.57], '#ec6fb0'); ell(0.2, 0.6, 0.2, [s * 0.92, 0.38, -0.12], [0, 0, -s * 0.25], -0.02); ell(0.13, 0.26, 0.13, [s * 1.02, -0.1, -0.12], [0, 0, -s * 0.25], 0.05); }); }
      else if (st === 'bun') { cap(); back(0.55); sides(0.78); puff(0.2); fringe(5, 1.0, 0.44, 0.06); ell(0.34, 0.3, 0.34, [0, 1.58, -0.2], null, 0.02, true); tie([0, 1.36, -0.2], null, '#d94f7a', 1.8, true); }
      else if (st === 'braid') { cap(); back(0.55); sides(0.78); puff(0.2); fringe(5, 1.0, 0.44, 0.06); for (let i = 0; i < 7; i++) ell(0.2 - i * 0.012, 0.19, 0.17 - i * 0.008, [(i % 2 ? 0.06 : -0.06), 0.75 - i * 0.26, -0.78 - i * 0.04], [0, 0.12, (i % 2 ? 0.35 : -0.35)], (i % 2 ? 0.07 : -0.05)); tie([0, 0.75 - 7 * 0.26, -1.08], null, '#d94f7a', 0.9); }
      else if (st === 'curly') {
        cap(0.12); back(0.5); sides(0.75, 1, 0.1);
        ell(0.84, 0.66, 0.84, [0, 1.02, -0.2], null, 0, true);
        for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, x = Math.sin(a) * 0.74, z = -0.2 + Math.cos(a) * 0.74; if (z > 0.0 && i % 3 === 0) continue; ell(0.34, 0.34, 0.34, [x, (z > 0.0 ? 1.1 : 0.74 + (i % 3) * 0.2), Math.min(z, 0.3)], null, (i % 2 ? 0.07 : -0.05), true); }
        [[-0.4, 1.52, 0.05], [0.0, 1.62, -0.05], [0.4, 1.52, 0.05], [-0.28, 1.52, -0.45], [0.28, 1.52, -0.45], [0, 1.42, 0.3]].forEach(([x, y, z], i) => ell(0.36, 0.32, 0.36, [x, y - 0.14, z], null, i % 2 ? 0.08 : -0.05, true));
        fringe(4, 1.0, 0.38, 0.04);
      } else if (st === 'afro') {
        cap(0.12); back(0.5); sides(0.75, 1, 0.1);
        ell(1.0, 0.86, 0.95, [0, 1.12, -0.28], null, 0, true);
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, y = 0.95 + (i % 3) * 0.28; ell(0.44, 0.4, 0.44, [Math.sin(a) * 0.82, y, -0.28 + Math.cos(a) * 0.8], null, (i % 2 ? 0.08 : -0.05), true); }
        [[0, 1.8, -0.15], [-0.5, 1.7, -0.1], [0.5, 1.7, -0.1], [0, 1.7, -0.62], [-0.45, 1.65, -0.5], [0.45, 1.65, -0.5], [0, 1.6, 0.3]].forEach(([x, y, z], i) => ell(0.46, 0.4, 0.46, [x, y - 0.2, z], null, i % 2 ? 0.07 : -0.05, true));
      } else if (st === 'mohawk') {
        box(0.63, 0.07, 0.63, 0.06, [0, 1.17, -0.02], null, shade(base, -0.5));
        for (let i = 0; i < 9; i++) { const z = 0.5 - i * 0.13, h = 0.46 - Math.abs(i - 3) * 0.03; ell(0.13, h, 0.17, [0, 1.3 + h * 0.55, z], [0.15 - i * 0.05, 0, 0], (i % 2 ? 0.06 : -0.04), true); }
      }
      else if (st === 'buzz') { box(0.645, 0.15, 0.645, 0.15, [0, 1.03, -0.01], null, shade(base, -0.15)); back(0.7, 1.15, -0.01); sides(0.85, 0.5, 0.3); ell(0.62, 0.1, 0.6, [0, 1.15, -0.03], null, -0.1, true); }
      else if (st === 'swept') { cap(); back(0.5); sides(0.78); ell(0.5, 0.32, 0.5, [0.0, 1.38, 0.28], [0, 0.35, -0.12], 0.05, true); ell(0.58, 0.22, 0.55, [-0.05, 1.28, -0.12], [0, 0.0, 0.1], 0, true); [-0.4, -0.1, 0.2, 0.5].forEach((x, i) => ell(0.2, 0.1, 0.09, [x, 1.0 - 0.015 * i, 0.64], [0, 0, 0.4 - i * 0.1], i % 2 ? 0.06 : -0.04)); }
      else if (st === 'sidefringe') { cap(); back(0.3); sides(0.7); puff(0.18); ell(0.6, 0.14, 0.14, [0.16, 0.86, 0.62], [0, 0, -0.32], 0.02); ell(0.4, 0.11, 0.12, [0.32, 0.72, 0.62], [0, 0, -0.5], -0.04); ell(0.42, 0.1, 0.1, [-0.2, 0.97, 0.64], [0, 0, 0.25], 0.05); [-1, 1].forEach((s) => ell(0.1, 0.36, 0.24, [s * 0.68, 0.55, 0.0], null, -0.02)); }
      else if (st === 'granny') {
        cap(0.12); back(0.55); sides(0.78); ell(0.7, 0.3, 0.68, [0, 1.2, -0.05], null, 0.02, true);
        for (let i = 0; i < 10; i++) { const a = Math.PI * 0.12 + i / 9 * Math.PI * 1.76, x = Math.sin(a) * 0.7, z = -0.05 + Math.cos(a) * 0.68; if (z > 0.3) continue; ell(0.24, 0.24, 0.24, [x, 0.82 + (i % 3) * 0.16, z], null, i % 2 ? 0.07 : -0.05); }
        ell(0.3, 0.28, 0.3, [0, 1.52, -0.25], null, 0.03, true); fringe(3, 1.02, 0.26, 0.02);
      }
      else if (st === 'balding') { back(0.5, 0.95, -0.02); sides(0.75, 0.55, 0.0); ell(0.5, 0.06, 0.3, [0, 1.17, -0.38], null, -0.05); }
      else { cap(); back(0.5); sides(0.78); puff(0.2); fringe(5, 1.0, 0.44, 0.07); }
    }

    // hair on top of the head disappears under a hat (re-evaluated every frame: hats can be put on/off by the story)
    _syncHat() {
      if (!this.hairTop) return;
      let hat = false;
      for (const k in this.accGroups) if (/^(cap|beanie|tophat|crown)/.test(k) && this.accGroups[k].visible) hat = true;
      this.hairTop.visible = !hat;
    }

    _beard(spec) {
      const b = spec.beard; if (!b) return;
      const base = (spec.beardColor || (spec.hair && (HAIRS[spec.hair.color] || spec.hair.color)) || HAIRS.brown);
      const c = shade(base, -0.1), HT = safeTex(this.R, 'hair'), H = this.neck.add(new TT.Node('beard')), mk = this.mk;
      const M = { tex: HT, tile: [1.2, 1.2], uv: [1.5, 1], spec: 0.1 };
      const dark = mixHex(this.skin, shade(base, -0.5), 0.7);
      if (b === 'stubble') { const n = mk(H, 0.606, 0.26, 0.606, 0.2, dark, [0, 0.19, 0], { spec: 0.02, alpha: 0.32 }); n.cast = false; return; }
      if (b === 'mustache' || b === 'full' || b === 'goatee') { const m = this.ell(H, 0.15, 0.035, 0.05, c, [0, 0.5, 0.6], [0, 0, 0], Object.assign({}, M, { spec: 0.04, shin: 8 })); m.cast = false; }
      if (b === 'goatee') { const g = this.ell(H, 0.1, 0.14, 0.06, c, [0, 0.18, 0.58], null, Object.assign({}, M, { spec: 0.04, shin: 8 })); g.cast = false; }
      if (b === 'full') { const jaw = this.ell(H, 0.52, 0.24, 0.2, c, [0, 0.14, 0.46], null, Object.assign({}, M, { spec: 0.04, shin: 8 })); jaw.cast = false; [-1, 1].forEach((s) => { const sb = mk(H, 0.05, 0.3, 0.46, 0.04, c, [s * 0.61, 0.3, 0.05], M); sb.cast = false; }); }
    }

    _accessories(spec) {
      const R = this.R, mk = this.mk;
      const KNIT = this.tex.KNIT, FAB = this.tex.FAB;
      (spec.acc || []).forEach((a) => {
        const H = this.neck.add(new TT.Node('acc_' + a)); this.accGroups[a] = H; // per-accessory group (can be toggled by the story)
        switch (a) {
          case 'cap': case 'cap_red': case 'cap_blue': case 'cap_black': case 'cap_back': {
            const col = a === 'cap_blue' ? '#2e5fd1' : a === 'cap_black' ? '#232327' : (spec.capColor || '#d62b2b'), dir = a === 'cap_back' ? -1 : 1;
            const F = { tex: FAB, tile: [2, 2], spec: 0.22 };
            // crown (rounded dome-ish), panel seams, brim, button, band
            mk(H, 0.68, 0.34, 0.68, 0.3, col, [0, 1.14, -0.01], F);
            mk(H, 0.69, 0.045, 0.69, 0.03, shade(col, -0.25), [0, 0.86, -0.01], { spec: 0.2 });
            const peak = mk(H, 0.58, 0.05, 0.4, 0.04, shade(col, -0.05), [0, 0.88, dir * 0.9], { spec: 0.3 }); peak.rot = [0, 0.2 * dir, 0];
            mk(H, 0.5, 0.012, 0.3, 0.01, shade(col, -0.35), [0, 0.835, dir * 0.9], { spec: 0.1 }).rot = [0, 0.2 * dir, 0];
            this.cyl(H, 0.07, 0.06, shade(col, -0.2), [0, 1.49, -0.01]);
            break; }
          case 'beanie': { const c = spec.beanieColor || '#d95b2b'; this.ell(H, 0.7, 0.55, 0.7, c, [0, 1.0, -0.01], null, { tex: KNIT, uv: [3, 2], spec: 0.05 }); mk(H, 0.7, 0.14, 0.7, 0.07, shade(c, -0.1), [0, 0.88, -0.01], { tex: KNIT, tile: [0.6, 0.6], spec: 0.05 }); this.ell(H, 0.18, 0.18, 0.18, '#f0e6d8', [0, 1.6, 0], null, { tex: KNIT, uv: [2, 2], spec: 0.05 }); break; }
          case 'tophat': mk(H, 0.9, 0.05, 0.9, 0.03, '#202024', [0, 1.14, 0], { spec: 0.35 }); mk(H, 0.5, 0.45, 0.5, 0.05, '#202024', [0, 1.55, 0], { spec: 0.35 }); mk(H, 0.51, 0.08, 0.51, 0.03, '#b53a3a', [0, 1.3, 0]); break;
          case 'crown': mk(H, 0.5, 0.2, 0.5, 0.04, '#f2c230', [0, 1.2, 0], { spec: 0.7, shin: 70, emissive: '#3a2a00' }); [-0.35, -0.12, 0.12, 0.35].forEach((x) => this.cone(H, 0.1, 0.26, 0.1, '#f2c230', [x, 1.38, 0], null, { spec: 0.7, shin: 70 })); this.ell(H, 0.06, 0.06, 0.06, '#d63b4a', [0, 1.28, 0.5], null, { spec: 0.9, shin: 80 }); break;
          case 'sunglasses': mk(H, 0.62, 0.02, 0.02, 0.01, '#101014', [0, 0.64, 0.62]); [-0.3, 0.3].forEach((x) => mk(H, 0.24, 0.17, 0.03, 0.04, '#101014', [x, 0.6, 0.63], { spec: 0.9, shin: 60 })); [-1, 1].forEach((s) => mk(H, 0.02, 0.02, 0.5, 0.01, '#101014', [s * 0.6, 0.64, 0.4])); break;
          case 'glasses': [-0.3, 0.3].forEach((x) => {
            const fc = '#2a2a30', w = 0.22, h = 0.17, t = 0.03;
            mk(H, w, t, 0.02, 0.01, fc, [x, 0.6 + h - t, 0.62]); mk(H, w, t, 0.02, 0.01, fc, [x, 0.6 - h + t, 0.62]);
            mk(H, t, h, 0.02, 0.01, fc, [x - w + t, 0.6, 0.62]); mk(H, t, h, 0.02, 0.01, fc, [x + w - t, 0.6, 0.62]);
            const g = mk(H, w - t, h - t, 0.01, 0.01, '#cfe8ff', [x, 0.6, 0.625], { alpha: 0.25, spec: 0.9 }); g.cast = false; });
            mk(H, 0.1, 0.02, 0.02, 0.01, '#2a2a30', [0, 0.64, 0.62]); [-1, 1].forEach((s) => mk(H, 0.015, 0.015, 0.5, 0.01, '#2a2a30', [s * 0.58, 0.64, 0.38])); break;
          case 'headphones': mk(H, 0.66, 0.06, 0.1, 0.03, '#222226', [0, 1.2, 0], { spec: 0.4 }); [-1, 1].forEach((s) => { mk(H, 0.06, 0.4, 0.1, 0.03, '#222226', [s * 0.64, 0.95, 0], { spec: 0.4 }); mk(H, 0.12, 0.3, 0.3, 0.1, '#ff4d6d', [s * 0.7, 0.55, 0], { spec: 0.45 }); mk(H, 0.05, 0.22, 0.22, 0.05, '#2a2a30', [s * 0.8, 0.55, 0]); }); break;
          case 'scarf': { const c = spec.scarfColor || '#c0392b'; mk(H, 0.64, 0.2, 0.64, 0.1, c, [0, 0.04, 0], { tex: KNIT, tile: [1, 1], spec: 0.05 }); mk(H, 0.2, 0.7, 0.07, 0.04, c, [0.25, -0.5, 0.58], { tex: KNIT, tile: [1, 1], spec: 0.05 }); break; }
          case 'backpack': mk(this.hips, 0.7, 0.9, 0.3, 0.12, spec.packColor || '#d2691e', [0, 1.1, -0.8], { tex: FAB, tile: [2, 2], spec: 0.15 }); mk(this.hips, 0.5, 0.35, 0.1, 0.05, shade(spec.packColor || '#d2691e', -0.25), [0, 0.8, -1.1]); [-1, 1].forEach((s) => mk(this.hips, 0.1, 0.9, 0.04, 0.03, shade(spec.packColor || '#d2691e', -0.3), [s * 0.55, 1.2, 0.52])); break;
          case 'mask': mk(H, 0.6, 0.3, 0.03, 0.02, '#f4f4f4', [0, 0.3, 0.62]); break;
          case 'bowtie': mk(this.hips, 0.3, 0.12, 0.05, 0.03, '#c0392b', [0, 1.9, 0.52]); break;
          case 'cape': mk(this.hips, 0.95, 1.4, 0.05, 0.02, spec.capeColor || '#7a1fa2', [0, 0.9, -0.58], { spec: 0.3 }); break;
          case 'star': mk(this.hips, 0.28, 0.28, 0.03, 0.02, '#ffd23a', [0, 1.25, 0.53], { emissive: '#4a3a00' }); break;
        }
      });
    }

    setFace(expr, blink) {
      if (expr === this.expr && !!blink === this.blink) return;
      this.expr = expr; this.blink = !!blink;
      this.head.mat.faceTex = { front: faceTex(this.R, this.skin, expr, !!blink, this.faceOpts) };
    }

    setPose(p) {
      this._syncHat();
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
