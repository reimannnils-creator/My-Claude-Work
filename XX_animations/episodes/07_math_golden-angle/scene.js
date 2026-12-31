// Episode 07 - "The golden angle" (Math Bites #5), simple version: ONE flower.
// Seed n sits at radius c*sqrt(n) and angle n*alpha (real phyllotaxis, computed every frame from alpha).
// g1: 137.5 deg flower grows  g2: 90 deg (demo of seeds 1..8, then 4 arms + gaps)  g3: alpha glides 90 -> 137.5  g4: title.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'g1', text: 'Why does a sunflower look so perfect?' },
  { cue: 'g2', text: 'Each new seed turns by the same angle. Turn a quarter circle, and the seeds line up in four lines, with big gaps.' },
  { cue: 'g3', text: 'Try one hundred thirty seven point five degrees, and the seeds fill every gap.' },
  { cue: 'g4', text: 'It is called the golden angle. Nature found it. Follow for more.' },
]);

// ------------------------------------------------------------------ the flower
const GOLD = 360 / (((1 + Math.sqrt(5)) / 2) ** 2);   // 137.5077 deg
const NSEED = 700, FR = 330, CC = FR / Math.sqrt(NSEED);   // outer radius 330 px
const CX = 540, CY0 = 760;
const RHO = 7;                                       // seed radius at zoom 1
const DEMO_Z = 100 / CC;                               // demo zoom: seed 1 is 100 px from the centre
const sm = k => k * k * (3 - 2 * k);
const seedPos = (n, alpha, z, cx, cy) => {
  const th = rad(-90 + n * alpha), r = CC * z * Math.sqrt(n);
  return [cx + r * Math.cos(th), cy + r * Math.sin(th)];
};
// count may be fractional (the newest seed pops in). `trail` = [[alpha, weight], ...]: during the fast sweep the picture is the
// weighted sum of the last frames (a short temporal low-pass), so patterns that exist for a single frame do not flash.
function flower(alpha, count, z, cx, cy, trail) {
  const rho = Math.min(30, RHO * z), full = Math.floor(count), frac = count - full;
  const list = trail || [[alpha, 1]];
  ctx.save();
  if (trail) ctx.globalCompositeOperation = 'lighter';
  for (const [a, w] of list) {
    ctx.fillStyle = trail ? `rgba(255,214,10,${w.toFixed(3)})` : Y;
    ctx.beginPath();
    for (let n = 1; n <= full + (frac > 0 ? 1 : 0); n++) {
      const [x, y] = seedPos(n, a, z, cx, cy), rr = n > full ? rho * ease.out(frac) : rho;
      ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, 7);
    }
    ctx.fill();
  }
  ctx.restore();
}
const sweepAlpha = t => lerp(90, GOLD, 1 - Math.pow(1 - prog(t, E.sweep0, E.sweep1), 2.2));
const TRAIL_W = [.34, .26, .2, .12, .08];

// ------------------------------------------------------------------ the state of the flower at time t
function state(t) {
  let alpha = GOLD, count = NSEED, z = 1, cy = CY0, fa = 1, numbers = 0, arcs = 0, wedge = 0;
  const G2 = C.g2.start;
  if (t < G2) {                                                    // g1: grows from a partly grown flower
    count = lerp(380, NSEED, ease.out(prog(t, E.grow0, E.grow1)));
  } else if (t < E.demo0 - .15) {                                  // g2: folds in
    count = NSEED * (1 - ease.in(prog(t, E.collapse, E.swap90)));
    if (t >= E.swap90) alpha = 90;
  } else if (t < E.regrow1) {                                      // g2: demo (zoomed in), then zoom out + regrow at 90 deg
    alpha = 90;
    const zk = sm(prog(t, E.zoom0, E.zoom0 + E.zoom_d));
    z = lerp(DEMO_Z, 1, zk);
    const seeds = clamp(Math.floor((t - E.demo0) / E.demo_dt) + 1, 0, 8) + clamp(((t - E.demo0) / E.demo_dt) % 1, 0, 1) * 0;
    count = t < E.regrow0 ? seeds : lerp(8, NSEED, ease.out(prog(t, E.regrow0, E.regrow1)));
    numbers = 1 - prog(t, E.zoom0, E.zoom0 + .45);
    arcs = numbers;
  } else if (t < E.sweep0) {
    alpha = 90;
  } else if (t < C.g4.start) {                                     // g3: the angle glides 90 -> 137.5
    alpha = sweepAlpha(t);
  }
  if (t >= E.sweep1) alpha = GOLD;
  if (t >= E.gaps - .01 && t < E.sweep0) wedge = ease.out(prog(t, E.gaps, E.gaps + .5));
  else if (t >= E.sweep0 && t < E.sweep0 + .2) wedge = 1 - prog(t, E.sweep0, E.sweep0 + .2);
  if (t >= C.g4.start) {                                           // g4: flower a bit smaller, dimmed for the pill
    const k = sm(prog(t, E.to_title, E.to_title + .9));
    z = lerp(1, .78, k); cy = lerp(CY0, 822, k);
    fa = 1 - .85 * ease.out(prog(t, E.follow - .2, E.follow + .6));
  }
  return { alpha, count, z, cy, fa, numbers, arcs, wedge };
}

// ------------------------------------------------------------------ pieces
function wedges(a, cy) {                                           // the four empty diagonal gaps at 90 deg
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  for (let k = 0; k < 4; k++) {
    const c = rad(45 + 90 * k), h = rad(33);
    ctx.beginPath(); ctx.moveTo(CX, cy); ctx.arc(CX, cy, FR + 10, c - h, c + h); ctx.closePath();
    ctx.fillStyle = 'rgba(255,59,48,.20)'; ctx.fill();
    ctx.strokeStyle = R; ctx.lineWidth = 4; ctx.setLineDash([16, 14]); ctx.stroke();
  }
  ctx.restore();
}
function demoOverlay(t, st) {                                      // numbers 1..8, rays and the small turn arc
  if (st.numbers <= 0) return;
  ctx.save(); ctx.globalAlpha *= st.numbers;
  const nShown = clamp(Math.floor((t - E.demo0) / E.demo_dt) + 1, 0, 8);
  // arcs: the turn from the previous seed to the new one
  if (st.alpha === 90) {
    for (let k = 1; k <= nShown; k++) {
      const age = t - (E.demo0 + (k - 1) * E.demo_dt);
      const live = k === nShown ? 1 : (k === nShown - 1 ? .35 : 0);
      if (live <= 0 && t < E.zoom0) continue;
      const a0 = rad(-90 + (k - 1) * 90), a1 = a0 + rad(90) * ease.out(clamp(age / .2));
      if (k === nShown || t < E.zoom0 + .01) {
        ctx.save(); ctx.globalAlpha *= k === nShown ? 1 : .0;
        ctx.strokeStyle = B; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.shadowColor = B; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(CX, CY0, 70, a0, a1); ctx.stroke();
        const [px, py] = [CX + 70 * Math.cos(a1), CY0 + 70 * Math.sin(a1)], ta = a1 + Math.PI / 2;
        ctx.fillStyle = B; ctx.beginPath(); ctx.moveTo(px + 15 * Math.cos(ta), py + 15 * Math.sin(ta));
        ctx.lineTo(px - 11 * Math.cos(ta) + 11 * Math.cos(a1), py - 11 * Math.sin(ta) + 11 * Math.sin(a1));
        ctx.lineTo(px - 11 * Math.cos(ta) - 11 * Math.cos(a1), py - 11 * Math.sin(ta) - 11 * Math.sin(a1)); ctx.fill();
        ctx.restore();
      }
    }
  }
  for (let k = 1; k <= nShown; k++) {
    const [x, y] = seedPos(k, 90, DEMO_Z * 0 + st.z, CX, CY0);
    const pop = ease.outBack(prog(t, E.demo0 + (k - 1) * E.demo_dt, E.demo0 + (k - 1) * E.demo_dt + .25));
    text(String(k), x, y + 2, { size: 44, color: '#000', font: MONO, alpha: clamp(pop * 1.5) });
  }
  ctx.restore();
}
function numberLabel(t) {                                          // big angle number at the top
  const G2 = C.g2.start, G4 = C.g4.start;
  let s, col, size = 116, y = 298, a = 1;
  if (t < E.swap90) { s = GOLD.toFixed(1) + '°'; col = Y; a = 1 - prog(t, E.collapse, E.swap90 - .05) * 0; }
  else if (t < E.sweep0) { s = '90°'; col = R; }
  else if (t < E.sweep1) {
    s = sweepAlpha(t).toFixed(1) + '°'; col = R;
  } else if (t < G4) { s = GOLD.toFixed(1) + '°'; col = G; }
  else {
    s = GOLD.toFixed(1) + '°'; col = Y;
    const k = sm(prog(t, E.to_title, E.to_title + .9)); size = lerp(116, 170, k); y = lerp(298, 452, k);
  }
  let pop = 1;
  if (t >= E.swap90 && t < E.swap90 + .5) pop = lerp(.8, 1, ease.outBack(prog(t, E.swap90, E.swap90 + .5)));
  if (t >= E.sweep1 && t < E.sweep1 + .6) pop = lerp(1.18, 1, ease.out(prog(t, E.sweep1, E.sweep1 + .6)));
  ctx.save(); ctx.translate(CX, y); ctx.scale(pop, pop);
  text(s, 0, 0, { size, color: col, glow: col, glowBlur: 20, alpha: a });
  ctx.restore();
}
function rowLabel(t) {                                             // small word under the number
  const y = 394, fade = (a, b) => prog(t, a, a + .25) * (1 - prog(t, b - .25, b));
  const w1 = fade(0, E.gaps), w2 = fade(E.gaps, E.nogaps), w3 = fade(E.nogaps, C.g4.start + .3);
  if (w1 > 0) text('turn per seed', CX, y, { size: 50, color: '#fff', alpha: .9 * Math.max(w1, t < .25 ? 1 : 0) });
  if (w2 > 0) withPop(t, E.gaps, CX, y, () => text('gaps', 0, 0, { size: 62, color: R, glow: R, glowBlur: 14, alpha: w2 }), .5);
  if (w3 > 0) withPop(t, E.nogaps, CX, y, () => text('no gaps', 0, 0, { size: 62, color: G, glow: G, glowBlur: 14, alpha: w3 }), .5);
}
function title(t) {
  if (t < E.title) return;
  withPop(t, E.title, CX, 288, () => text('the golden angle', 0, 0, { size: 76, color: '#fff', glow: Y, glowBlur: 18 }), .6);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #5', 540, 146, { size: 30, color: Y, alpha: .75 });
  const st = state(t);
  const sweeping = t >= E.sweep0 && t < E.sweep1 + .05;
  wedges(st.wedge, st.cy);
  ctx.save(); ctx.globalAlpha *= st.fa;
  if (st.count > 0) flower(st.alpha, st.count, st.z, CX, st.cy, sweeping ? TRAIL_W.map((w, k) => [sweepAlpha(t - k / TL.fps), w]) : null);
  ctx.restore();
  demoOverlay(t, st);
  numberLabel(t);
  rowLabel(t);
  title(t);
  followPill(t, E.follow, 540, 830);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
