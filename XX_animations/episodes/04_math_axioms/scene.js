// Episode 04 - "Axioms" (calm math, no host). Black background, yellow / light green / red / blue.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'a1', text: 'Every proof stands on something. Mathematicians call these starting rules axioms: statements we accept without proving them.' },
  { cue: 'a2', text: 'Example one, from Euclid, over two thousand years ago: through any two points, there is exactly one straight line.' },
  { cue: 'a3', text: 'Example two, the Peano axioms. Zero is a number. Every number has a next number. From just that, you can build one, two, three, and all of arithmetic.' },
  { cue: 'a4', text: 'Example three: through a point beside a line, there is exactly one parallel line. That single rule makes the angles of every triangle add up to one hundred eighty degrees.' },
  { cue: 'a5', text: 'Drop that rule, and you get a new world. On a sphere there are no parallels, and a triangle can have three right angles: two hundred seventy degrees.' },
  { cue: 'a6', text: 'Axioms are not facts about the universe. They are choices. Choose differently, and mathematics changes with you. Follow for more calm math.' },
]);
const heading = (s, t0, t) => text(s, 540, 320, { size: 40, color: Y, glow: Y, glowBlur: 8, alpha: ease.out(prog(t, t0, t0 + .8)) });
const cap = s => s.toUpperCase();

// ------------------------------------------------------------------ 1: axioms are the base of every proof
function scene1(t) {
  const rows = [5, 4, 3, 2, 1], bw = 128, bh = 74, gap = 8, base = 880;
  rows.forEach((n, r) => {
    for (let i = 0; i < n; i++) {
      const t0 = r === 0 ? E.pyr_base + i * .22 : E.pyr_up + (r - 1) * .5 + i * .12;
      if (t < t0) continue;
      const k = ease.outBack(prog(t, t0, t0 + .5)), x = 540 + (i - (n - 1) / 2) * (bw + gap), y = base - r * (bh + gap);
      const col = r === 0 ? Y : B, pulse = r === 0 && t > E.axiom_word ? .5 + .5 * Math.sin((t - E.axiom_word) * 2.2) : 0;
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10 + 12 * pulse; ctx.globalAlpha *= r === 0 ? 1 : .85;
      roundRect(-bw / 2, -bh / 2, bw, bh, 12); ctx.fill(); ctx.restore();
    }
  });
  const a = ease.out(prog(t, E.pyr_up + 1.8, E.pyr_up + 2.6));
  text('theorems', 790, base - 3 * (bh + gap), { size: 40, color: B, glow: B, glowBlur: 8, alpha: a, align: 'left' });
  withPop(t, E.axiom_word, 540, base + 78, () => text('axioms', 0, 0, { size: 76, color: Y, glow: Y, glowBlur: 14 }), .9);
  text('accepted, not proven', 540, base + 150, { size: 44, color: '#fff', alpha: ease.out(prog(t, E.accepted, E.accepted + .9)) });
}

// ------------------------------------------------------------------ 2: Euclid - two points, one line
function scene2(t) {
  heading(cap('Example 1  ·  Euclid'), E.e_title, t);
  const A_ = [300, 720], B_ = [780, 560], dx = B_[0] - A_[0], dy = B_[1] - A_[1];
  const ext = ease.inOut(prog(t, E.e_line, E.e_line + 1.4));
  if (t >= E.e_line) {
    const left = 220 * ext, right = 220 * ext, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    line(A_[0] - ux * left, A_[1] - uy * left, B_[0] + ux * right, B_[1] + uy * right, B, 8, 12);
  }
  withPop(t, E.e_A, A_[0], A_[1], () => { dot(0, 0, 15, Y); text('A', -4, 46, { size: 46, color: Y }); });
  withPop(t, E.e_B, B_[0], B_[1], () => { dot(0, 0, 15, Y); text('B', -4, 46, { size: 46, color: Y }); });
  if (t >= E.e_label) withPop(t, E.e_label, 540, 930, () => textRuns([{ s: 'exactly ', color: '#fff' }, { s: 'one', color: G }, { s: ' line', color: '#fff' }], 0, 0, 70), .8);
}

// ------------------------------------------------------------------ 3: Peano - zero and "next"
function scene3(t) {
  heading(cap('Example 2  ·  Peano'), E.p_title, t);
  const xs = [140, 330, 520, 710], y = 660, labels = ['0', 'S(0)', 'S(S(0))', ''], times = [E.p_zero, E.p_one, E.p_two, E.p_three];
  for (let i = 0; i < 3; i++) {   // arrows first so the nodes sit on top
    const t0 = [E.p_next, E.p_two - .25, E.p_three - .25][i];
    if (t < t0) continue;
    const p = ease.out(prog(t, t0, t0 + .5));
    line(xs[i] + 60, y, xs[i] + 60 + (xs[i + 1] - xs[i] - 120) * p, y, '#ffffffcc', 5, 6);
    if (p > .9) { ctx.save(); ctx.fillStyle = '#ffffffcc'; ctx.beginPath(); ctx.moveTo(xs[i + 1] - 58, y); ctx.lineTo(xs[i + 1] - 78, y - 12); ctx.lineTo(xs[i + 1] - 78, y + 12); ctx.fill(); ctx.restore(); }
    if (i === 0) text('next', (xs[0] + xs[1]) / 2, y - 74, { size: 38, color: G, alpha: p });
  }
  xs.forEach((x, i) => withPop(t, times[i], x, y, () => {
    const col = i === 0 ? G : B;
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(0, 0, 52, 0, 7); ctx.stroke(); ctx.restore();
    text(String(i), 0, 2, { size: 56, font: MONO, color: col });
    if (labels[i]) text(labels[i], 0, 92, { size: 32, font: MONO, color: '#fff', alpha: .75 });
  }, .7));
  withPop(t, E.p_dots, 870, y, () => text('· · ·', 0, 0, { size: 60, color: '#fff' }), .6);
  withPop(t, E.p_sum, 540, 940, () => textRuns([{ s: '1 + 1 = ', color: '#fff' }, { s: '2', color: G }], 0, 0, 96, MONO), .8);
  text('provable from the axioms', 540, 1030, { size: 40, color: '#fff', alpha: .8 * ease.out(prog(t, E.p_sum + .5, E.p_sum + 1.3)) });
}

// ------------------------------------------------------------------ 4: parallel axiom - triangle angles
const TA = [250, 900], TB = [850, 900], TC = [605, 476];   // angles 50 / 60 / 70 degrees
function arc(c, r, a0, a1, col, lw = 7) {
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.shadowColor = col; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(c[0], c[1], r, rad(a0), rad(a1)); ctx.stroke(); ctx.restore();
}
function scene4(t) {
  heading(cap('Example 3  ·  parallels'), E.q_title, t);
  const pl = ease.inOut(prog(t, E.q_line, E.q_line + 1.0));
  line(100, 900, 100 + 880 * pl, 900, B, 8, 12);
  withPop(t, E.q_point, TC[0], TC[1], () => { dot(0, 0, 14, Y); text('P', 0, -40, { size: 46, color: Y }); });
  const pp = ease.inOut(prog(t, E.q_par, E.q_par + 1.0));
  if (t >= E.q_par) line(100, TC[1], 100 + 880 * pp, TC[1], G, 8, 12);
  if (t >= E.q_label && t < E.q_tri) text('exactly one parallel', 540, 330 + 0, { size: 52, color: G, glow: G, glowBlur: 10, alpha: ease.out(prog(t, E.q_label, E.q_label + .8)) * (1 - prog(t, E.q_tri - .5, E.q_tri)) });
  if (t >= E.q_tri) {
    const p = ease.inOut(prog(t, E.q_tri, E.q_tri + 1.2));
    polyline([TA, TB, TC, TA], Y, 7, 10, 4);   // outline, drawn as three edges
    ctx.save(); ctx.globalAlpha = 0; ctx.restore();
    const e = (a, b, k) => line(a[0], a[1], a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Y, 8, 10);
    e(TA, TB, clamp(p * 3)); e(TB, TC, clamp(p * 3 - 1)); e(TC, TA, clamp(p * 3 - 2));
  }
  if (t >= E.q_ang) {
    const a = ease.out(prog(t, E.q_ang, E.q_ang + .8));
    ctx.save(); ctx.globalAlpha *= a;
    arc(TA, 90, -50.07, 0, R); arc(TB, 90, 180, 240, G); arc(TC, 90, 60, 130, Y);
    text('50°', TA[0] + 130, TA[1] - 28, { size: 36, color: R }); text('60°', TB[0] - 125, TB[1] - 36, { size: 36, color: G }); text('70°', TC[0] - 6, TC[1] + 128, { size: 36, color: Y });
    ctx.restore();
  }
  if (t >= E.q_sum) {   // the same angles reappear along the parallel: together they form a straight line
    const a = ease.out(prog(t, E.q_sum - .7, E.q_sum + .1));
    ctx.save(); ctx.globalAlpha *= a;
    arc(TC, 130, 130, 180, R); arc(TC, 130, 0, 60, G);
    text('50°', TC[0] - 175, TC[1] + 40, { size: 34, color: R }); text('60°', TC[0] + 165, TC[1] + 40, { size: 34, color: G });
    ctx.restore();
    withPop(t, E.q_sum, 540, 1040, () => textRuns([{ s: '50°', color: R }, { s: ' + ', color: '#fff' }, { s: '60°', color: G }, { s: ' + ', color: '#fff' }, { s: '70°', color: Y }, { s: ' = 180°', color: '#fff' }], 0, 0, 68, MONO), .7);
  }
}

// ------------------------------------------------------------------ 5: no parallels - the sphere
const SPH_R = 290, SPH_C = [540, 660];
const norm3 = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const FWD = norm3([1, 1, 1]), RGT = norm3(cross3([0, 0, 1], FWD)), UPV = cross3(FWD, RGT);
function proj(p, spin) {
  const c = Math.cos(spin), s = Math.sin(spin);
  const r = RGT.map((v, i) => v * c + UPV[i] * s), u = RGT.map((v, i) => -v * s + UPV[i] * c);
  return [SPH_C[0] + SPH_R * dot3(p, r), SPH_C[1] - SPH_R * dot3(p, u), dot3(p, FWD)];
}
function circle3(fn, spin, col, front, back, lw = 5) {   // draws front part bright, back part faint
  let seg = [], vis = null;
  const flush = () => { if (seg.length > 1) polyline(seg, vis ? col : col, lw, vis ? 10 : 0), seg = []; };
  const pts = Array.from({ length: 181 }, (_, i) => proj(fn(i / 180 * Math.PI * 2), spin));
  for (const q of pts) {
    const v = q[2] > 0;
    if (vis !== null && v !== vis) { ctx.save(); ctx.globalAlpha *= vis ? front : back; flush(); ctx.restore(); seg = [q]; }
    seg.push(q); vis = v;
  }
  ctx.save(); ctx.globalAlpha *= vis ? front : back; flush(); ctx.restore();
}
function arc3(a, b, k, spin) {   // great-circle arc between unit vectors a,b, first fraction k
  const w = Math.acos(clamp(dot3(a, b), -1, 1)), pts = [];
  for (let i = 0; i <= 40 * k; i++) { const f = i / 40 * w, s1 = Math.sin(w - f) / Math.sin(w), s2 = Math.sin(f) / Math.sin(w); pts.push(proj(a.map((v, j) => v * s1 + b[j] * s2), spin)); }
  return pts;
}
function scene5(t) {
  const flatA = 1 - prog(t, E.s_world - .6, E.s_world);
  if (flatA > 0) {
    ctx.save(); ctx.globalAlpha *= flatA;
    text('the parallel rule', 540, 560, { size: 78, color: G, glow: G, glowBlur: 12, alpha: ease.out(prog(t, E.s_rule, E.s_rule + .6)) });
    if (t >= E.s_strike) line(540 - 330 * ease.out(prog(t, E.s_strike, E.s_strike + .4)), 560, 540 + 330 * ease.out(prog(t, E.s_strike, E.s_strike + .4)), 560, R, 10, 12);
    text('→  a new world', 540, 700, { size: 72, color: Y, glow: Y, glowBlur: 12, alpha: ease.out(prog(t, E.s_new, E.s_new + .8)) });
    ctx.restore();
  }
  if (t < E.s_world - .3) return;
  const a = ease.out(prog(t, E.s_world - .3, E.s_world + .8)), spin = (t - E.s_world) * .09;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.strokeStyle = '#ffffff44'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(SPH_C[0], SPH_C[1], SPH_R, 0, 7); ctx.stroke();
  for (const h of [-.5, 0, .5]) {   // latitude lines for the "globe" feeling
    const rr = Math.sqrt(1 - h * h);
    circle3(th => [rr * Math.cos(th), rr * Math.sin(th), h], spin, '#3EA6FF', .22, .06, 3);
  }
  circle3(th => [Math.cos(th), Math.sin(th), 0], spin, B, .9, .12, 5);   // the three great circles hold the triangle edges
  circle3(th => [0, Math.cos(th), Math.sin(th)], spin, B, .9, .12, 5);
  circle3(th => [Math.cos(th), 0, Math.sin(th)], spin, B, .9, .12, 5);
  ctx.restore();
  if (t >= E.s_tri) {
    const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], p = ease.inOut(prog(t, E.s_tri, E.s_tri + 1.4));
    const edges = [[V[0], V[1]], [V[1], V[2]], [V[2], V[0]]];
    const poly = edges.flatMap(([u, v]) => arc3(u, v, 1, spin));
    ctx.save(); ctx.globalAlpha *= p; ctx.beginPath(); poly.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
    ctx.fillStyle = 'rgba(255,214,10,.2)'; ctx.fill(); ctx.restore();
    edges.forEach(([u, v], i) => polyline(arc3(u, v, clamp(p * 3 - i), spin), Y, 9, 12));
    V.forEach(v => dot(...proj(v, spin).slice(0, 2), 9, Y));
    if (t >= E.s_marks) {   // right-angle marks at the corners
      const m = ease.out(prog(t, E.s_marks, E.s_marks + .8));
      ctx.save(); ctx.globalAlpha *= m;
      V.forEach((v, i) => {
        const o1 = V[(i + 1) % 3], o2 = V[(i + 2) % 3], d = .2, P = [v[0] + o1[0] * d, v[1] + o1[1] * d, v[2] + o1[2] * d], Q = [P[0] + o2[0] * d, P[1] + o2[1] * d, P[2] + o2[2] * d], S = [v[0] + o2[0] * d, v[1] + o2[1] * d, v[2] + o2[2] * d];
        polyline([proj(norm3(P), spin), proj(norm3(Q), spin), proj(norm3(S), spin)], R, 6, 8);
        const c = proj(v, spin), dx = c[0] - SPH_C[0], dy = c[1] - SPH_C[1], l = Math.hypot(dx, dy) || 1;
        text('90°', c[0] + dx / l * 70, c[1] + dy / l * 60, { size: 40, color: R });
      });
      ctx.restore();
    }
  }
  withPop(t, E.s_sum, 540, 1040, () => textRuns([{ s: '90° + 90° + 90° = ', color: '#fff' }, { s: '270°', color: G }], 0, 0, 62, MONO), .8);
}

// ------------------------------------------------------------------ 6: axioms are choices
function scene6(t) {
  const fa = ease.out(prog(t, E.c_facts, E.c_facts + .8)) * (1 - prog(t, E.c_choice - .4, E.c_choice));
  if (fa > 0) textRuns([{ s: 'axioms', color: Y }, { s: '  ≠  ', color: '#fff' }, { s: 'facts', color: '#fff' }], 540, 640, 84, FONT, { alpha: fa });
  const ch = ease.out(prog(t, E.c_choice, E.c_choice + .8)) * (1 - prog(t, E.c_fork - .4, E.c_fork));
  if (ch > 0) text('choices', 540, 640, { size: 150, color: G, glow: G, glowBlur: 22, alpha: ch });
  if (t >= E.c_fork) {
    const a = ease.out(prog(t, E.c_fork, E.c_fork + .8));
    ctx.save(); ctx.globalAlpha *= a;
    dot(540, 470, 18, Y, 20); text('one rule', 540, 420, { size: 44, color: Y });
    const l = ease.out(prog(t, E.c_left, E.c_left + .8)), r = ease.out(prog(t, E.c_right, E.c_right + .8));
    ctx.restore();
    ctx.save(); ctx.globalAlpha *= l;
    line(540, 470, 540 + (320 - 540) * l, 470 + (720 - 470) * l, B, 6, 10);
    text('keep it', 330, 640, { size: 40, color: B, align: 'right' });
    text('180°', 320, 800, { size: 110, color: B, glow: B, glowBlur: 16 });
    polyline([[250, 940], [390, 940], [320, 850], [250, 940]], B, 6, 8);
    ctx.restore();
    ctx.save(); ctx.globalAlpha *= r;
    line(540, 470, 540 + (760 - 540) * r, 470 + (720 - 470) * r, G, 6, 10);
    text('drop it', 750, 640, { size: 40, color: G, align: 'left' });
    text('270°', 760, 800, { size: 110, color: G, glow: G, glowBlur: 16 });
    ctx.strokeStyle = G; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(760, 920, 58, 0, 7); ctx.stroke();
    polyline([[735, 890], [790, 900], [760, 950], [735, 890]], G, 5, 8);
    ctx.restore();
  }
  followPill(t, E.follow, 540, 1075);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #3', 540, 146, { size: 30, color: Y, alpha: .75 });
  const open = 1 - prog(t, C.a1.start + .2, C.a1.start + 1.2);
  if (open > 0) text('AXIOMS', 540, 640, { size: 150, color: Y, glow: Y, glowBlur: 20, alpha: ease.out(prog(t, .1, .8)) * open });
  drawScenes(t, [
    [scene1, C.a1.start + .1, C.a1.end + .3],
    [scene2, C.a2.start - .1, C.a2.end + .3],
    [scene3, C.a3.start - .1, C.a3.end + .3],
    [scene4, C.a4.start - .1, C.a4.end + .3],
    [scene5, C.a5.start - .1, C.a5.end + .3],
    [scene6, C.a6.start - .1, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
