/* Music video core: data access, frame context, helpers, compositor, transitions.
 *
 * Everything is a pure function of the time t (seconds). No state between frames, so frames can be rendered
 * in any order and on any worker. Design space is always 1920 x 1080 units.
 */
(function () {
  const V = (window.V = {});
  V.W = 1920;
  V.H = 1080;
  V.scenes = {}; // section name -> { draw(ctx, f), ownLyrics?: bool, transition?: string }
  V.extras = {}; // misc registrations

  /* ---------------------------------------------------------------- math */
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const fract = (x) => x - Math.floor(x);
  V.clamp = clamp; V.lerp = lerp; V.smooth = smooth; V.fract = fract;
  V.map = (x, a, b, c, d) => c + (d - c) * ((x - a) / (b - a));
  V.TAU = Math.PI * 2;

  const E = (V.ease = {
    lin: (k) => k,
    in2: (k) => k * k,
    out2: (k) => 1 - (1 - k) * (1 - k),
    inOut2: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
    in3: (k) => k * k * k,
    out3: (k) => 1 - Math.pow(1 - k, 3),
    inOut3: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
    out5: (k) => 1 - Math.pow(1 - k, 5),
    outBack: (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
    inBack: (k) => { const c1 = 1.70158, c3 = c1 + 1; return c3 * k * k * k - c1 * k * k; },
    outElastic: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
    outBounce: (k) => {
      const n1 = 7.5625, d1 = 2.75;
      if (k < 1 / d1) return n1 * k * k;
      if (k < 2 / d1) return n1 * (k -= 1.5 / d1) * k + 0.75;
      if (k < 2.5 / d1) return n1 * (k -= 2.25 / d1) * k + 0.9375;
      return n1 * (k -= 2.625 / d1) * k + 0.984375;
    },
  });
  /** ramp: 0 before a, 1 after b, eased. */
  V.ramp = (x, a, b, ease = E.inOut3) => ease(clamp((x - a) / (b - a)));
  /** pulse: 0 -> 1 -> 0 between a..b..c */
  V.tri = (x, a, b, c) => (x < b ? clamp((x - a) / (b - a)) : clamp(1 - (x - b) / (c - b)));

  /* deterministic hashing / noise */
  V.hash = (n) => { n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
  V.rand = (seed, k = 0) => V.hash(Math.floor(seed) * 7919 + k * 104729 + 17);
  V.noise = (x, seed = 0) => { const i = Math.floor(x), k = x - i, s = k * k * (3 - 2 * k); return lerp(V.rand(i, seed), V.rand(i + 1, seed), s) * 2 - 1; };
  V.noise2 = (x, y, seed = 0) => {
    const ix = Math.floor(x), iy = Math.floor(y), kx = x - ix, ky = y - iy;
    const sx = kx * kx * (3 - 2 * kx), sy = ky * ky * (3 - 2 * ky);
    const h = (a, b) => V.hash(a * 374761393 + b * 668265263 + seed * 1442695041);
    return lerp(lerp(h(ix, iy), h(ix + 1, iy), sx), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), sx), sy) * 2 - 1;
  };

  /* ------------------------------------------------------------- colours */
  /* Restrained palette: near-black, graphite, paper white and ONE accent (signal orange). Use the accent sparingly. */
  V.C = {
    ink: "#08090b", graphite: "#121418", steel: "#1c1f25", line: "#343841", dim: "#7d838d", mute: "#a9adb5", paper: "#ecebe6", white: "#ffffff",
    accent: "#ff5a1f", accentDim: "#a8400f",
    // legacy names (the first, rejected colourful design) mapped onto the new palette so old references degrade gracefully
    cyan: "#ecebe6", blue: "#a9adb5", violet: "#7d838d", magenta: "#ff5a1f", pink: "#ff5a1f", orange: "#ff5a1f", yellow: "#ecebe6", lime: "#ecebe6", mint: "#ecebe6",
    red: "#ff5a1f", lilac: "#ecebe6", cream: "#ecebe6", navy: "#1c1f25", night: "#08090b",
  };
  const hex2rgb = (h) => { h = h.replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join(""); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  V.rgb = hex2rgb;
  const toHex = (r, g, b) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  V.rgba = (c, a = 1) => {
    if (c[0] === "#") { const [r, g, b] = hex2rgb(c); return `rgba(${r},${g},${b},${a})`; }
    const m = c.match(/rgba?\(([^,]+),([^,]+),([^,)]+)/); // rgb()/rgba() strings: replace the alpha
    return m ? `rgba(${m[1].trim()},${m[2].trim()},${m[3].trim()},${a})` : c;
  };
  V.mix = (c1, c2, k) => { const a = hex2rgb(c1), b = hex2rgb(c2); return toHex(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)); };
  V.hsl = (h, s = 90, l = 60, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;
  V.shade = (c, k) => { // k<0 darker, k>0 lighter (returns hex)
    const [r, g, b] = hex2rgb(c); const t = k < 0 ? 0 : 255, p = Math.abs(k);
    return toHex(lerp(r, t, p), lerp(g, t, p), lerp(b, t, p));
  };

  /** Palette per section: bg0 top / bg1 bottom, a1 = main light (paper), a2 = the accent, a3 = dim. Verses are dark and calm, choruses brighter and bolder. */
  const mkPal = (bg0, bg1, a2 = "#ff5a1f") => ({ bg0, bg1, a1: "#ecebe6", a2, a3: "#7d838d" });
  V.PAL = {
    intro: mkPal("#040506", "#0a0b0e"), verse1: mkPal("#0a0b0e", "#14161a"), pre1: mkPal("#0a0b0e", "#17140f"), chorus1: mkPal("#0c0c0f", "#1b1b20"),
    post1: mkPal("#060607", "#121317"), verse2: mkPal("#090a0d", "#13161b"), pre2: mkPal("#0a0b0e", "#1a1510"), chorus2: mkPal("#0c0c0f", "#201d1c"),
    post2: mkPal("#060607", "#141314"), verse3: mkPal("#0a0b0d", "#14171a"), bridge: mkPal("#07080a", "#101216"), chorus3: mkPal("#0d0d10", "#26211e"),
    outro: mkPal("#000000", "#050607"),
  };

  /* ---------------------------------------------------------------- data */
  const CUES = window.CUES, AV = window.AV;
  V.cues = CUES;
  V.BEAT = 60 / CUES.bpm;
  V.BAR = CUES.bar_seconds;
  V.TOTAL = CUES.total_seconds;

  function b64(s) { const bin = atob(s), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  const CH = {};
  for (const k in AV.ch) { const u = b64(AV.ch[k]); const f = new Float32Array(u.length); for (let i = 0; i < u.length; i++) f[i] = u[i] / 200; CH[k] = f; }
  const SPEC = b64(AV.spec);
  const NB = AV.bands;
  function sample(arr, t) {
    const x = clamp(t * AV.fps, 0, AV.n - 1.001), i = Math.floor(x), k = x - i;
    return arr[i] * (1 - k) + arr[i + 1] * k;
  }
  /** Audio feature (0..~1) at time t. Channels: rms low mid high vox drums bass lead gtr strings arp sfx keys gang perc */
  V.av = (name, t) => sample(CH[name], t);
  V.specAt = (t, out) => {
    const x = clamp(t * AV.fps, 0, AV.n - 1.001), i = Math.floor(x), k = x - i;
    out = out || new Float32Array(NB);
    for (let b = 0; b < NB; b++) out[b] = (SPEC[i * NB + b] * (1 - k) + SPEC[(i + 1) * NB + b] * k) / 255;
    return out;
  };
  V.NB = NB;

  /* sections, lines, words */
  V.sections = CUES.sections.map((s, i) => Object.assign({ idx: i, dur: s.end - s.start }, s));
  V.secByName = {}; V.sections.forEach((s) => (V.secByName[s.name] = s));
  const kicks = CUES.kicks.map((k) => (Array.isArray(k) ? k[0] : k)).sort((a, b) => a - b);
  V.kicks = kicks;

  const SYL = (w) => { if (/\d/.test(w)) return 3; const m = w.toLowerCase().replace(/[^a-z]/g, "").replace(/e$/, "").match(/[aeiouy]+/g); return Math.max(1, m ? m.length : 1); };
  V.lines = CUES.lines.map((l, i) => {
    const vs = Math.max(l.vs ?? l.start, l.start - 0.25), ve = Math.min(l.ve ?? l.end, l.end + 0.1);
    const toks = l.text.split(/\s+/);
    const wts = toks.map((w) => SYL(w) + (/[,.!?]$/.test(w) ? 0.4 : 0));
    const tot = wts.reduce((a, b) => a + b, 0);
    let acc = 0;
    const words = toks.map((w, j) => { const t0 = vs + ((ve - vs) * acc) / tot; acc += wts[j]; const t1 = vs + ((ve - vs) * acc) / tot; return { w, t0, t1 }; });
    return Object.assign({ idx: i, vs, ve, words }, l);
  });

  function findIdx(arr, t, key = "start") { // last element with arr[i][key] <= t
    let lo = 0, hi = arr.length - 1, r = 0;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m][key] <= t) { r = m; lo = m + 1; } else hi = m - 1; }
    return r;
  }
  function lastKick(t) {
    let lo = 0, hi = kicks.length - 1, r = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (kicks[m] <= t) { r = m; lo = m + 1; } else hi = m - 1; }
    return r;
  }

  const SWITCH = 0.08; // scene switches this long before the downbeat (the transition covers the cut)
  const ENERGY = { intro: 0.25, verse: 0.55, pre: 0.75, chorus: 1, post: 0.85, bridge: 0.45, outro: 0.3 };

  /** Build the frame context for time t. */
  V.frame = function (t) {
    t = clamp(t, 0, V.TOTAL - 0.001);
    const sec = V.sections[Math.min(findIdx(V.sections, t + SWITCH), V.sections.length - 1)];
    const st = t - sec.start;
    const bars = Math.round(sec.dur / V.BAR);
    const barF = st / V.BAR;
    const kI = lastKick(t);
    const kd = kI >= 0 ? t - kicks[kI] : 9;
    const beatF = t / V.BEAT;
    const lIdx = (() => { const i = findIdx(V.lines, t); const l = V.lines[i]; return t >= l.start - 0.25 && t < l.end + 0.2 ? i : -1; })();
    const line = lIdx >= 0 ? V.lines[lIdx] : null;
    const a = {};
    for (const k in CH) a[k] = sample(CH[k], t);
    const f = {
      t, sec: Object.assign({}, sec, { t: st, p: clamp(st / sec.dur), remain: sec.end - t, bar: Math.floor(barF), barT: barF - Math.floor(barF), bars, nameBase: sec.name.replace(/\d+$/, "") }),
      bar: t / V.BAR, beat: beatF, beatI: Math.floor(beatF), beatP: beatF - Math.floor(beatF),
      kick: Math.exp(-kd / 0.13), kickAge: kd, kickN: kI,
      pulse: Math.exp(-(beatF - Math.floor(beatF)) * 3.2), // on every beat
      a, spec: V.specAt(t), pal: V.PAL[sec.name], energy: ENERGY[sec.kind] ?? 0.5,
      line, lineIdx: lIdx, W: V.W, H: V.H,
    };
    if (line) {
      f.lineT = (t - line.start) / (line.end - line.start);
      f.wordI = Math.max(0, line.words.findIndex((w) => t < w.t1));
      if (t >= line.words[line.words.length - 1].t1) f.wordI = line.words.length;
    }
    return f;
  };

  /* ------------------------------------------------------ drawing helpers */
  V.rr = (ctx, x, y, w, h, r) => { // rounded-rect path
    r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  };
  const glowCache = {};
  /** Soft radial glow (cached sprite, additive). */
  V.glow = (ctx, x, y, r, color, alpha = 1, mode = "lighter") => {
    const key = color; let spr = glowCache[key];
    if (!spr) {
      spr = document.createElement("canvas"); spr.width = spr.height = 256; const g = spr.getContext("2d");
      const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, V.rgba(color, 1)); gr.addColorStop(0.25, V.rgba(color, 0.55)); gr.addColorStop(0.6, V.rgba(color, 0.14)); gr.addColorStop(1, V.rgba(color, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256); glowCache[key] = spr;
    }
    const pa = ctx.globalAlpha, pm = ctx.globalCompositeOperation;
    ctx.globalAlpha = pa * alpha; ctx.globalCompositeOperation = r > 130 && mode === "lighter" ? "source-over" : mode; ctx.drawImage(spr, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = pa; ctx.globalCompositeOperation = pm;
  };
  const offCache = {};
  /** Cached offscreen canvas for static art: V.cache(key, w, h, (g, w, h) => {...}) -> canvas. */
  V.cache = (key, w, h, fn) => {
    let c = offCache[key];
    if (!c) { c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d"), w, h); offCache[key] = c; }
    return c;
  };
  V.vgrad = (ctx, y0, y1, c0, c1, x = 0) => { const g = ctx.createLinearGradient(x, y0, x, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; };
  V.background = (ctx, c0, c1) => { ctx.fillStyle = V.vgrad(ctx, 0, V.H, c0, c1); ctx.fillRect(0, 0, V.W, V.H); };
  /** Text helper. opts: size weight font color align base stroke strokeW alpha shadow */
  V.text = (ctx, str, x, y, o = {}) => {
    ctx.save();
    ctx.font = `${o.weight || 800} ${o.size || 48}px ${o.font || "Inter, 'Liberation Sans', sans-serif"}`;
    ctx.textAlign = o.align || "left"; ctx.textBaseline = o.base || "alphabetic";
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (o.spacing != null && "letterSpacing" in ctx) ctx.letterSpacing = o.spacing + "px";
    if (o.stroke) { ctx.lineJoin = "round"; ctx.lineWidth = o.strokeW || 8; ctx.strokeStyle = o.stroke; ctx.strokeText(str, x, y); }
    ctx.fillStyle = o.color || "#fff"; ctx.fillText(str, x, y);
    ctx.restore();
  };
  V.MONO = "'JetBrains Mono', 'DejaVu Sans Mono', 'Liberation Mono', monospace";
  /** Typewriter: how much of `str` is visible at time t if typing starts at t0 with cps characters/second. */
  V.typed = (str, t0, cps, t) => str.slice(0, Math.max(0, Math.min(str.length, Math.floor((t - t0) * cps))));
  V.blink = (t, rate = 1.6) => (Math.floor(t * rate * 2) % 2 === 0 ? 1 : 0);

  /** Subtitle-style lyric: centred, no box. Sung words are bright, upcoming words dim, the current word has a thin accent underline. */
  V.caption = (ctx, f, o = {}) => {
    const l = f.line; if (!l) return;
    const t = f.t, size = o.size || 46, y = o.y ?? 968;
    const fin = V.ramp(t, l.start - 0.15, l.start + 0.1, E.out3), fout = 1 - V.ramp(t, l.end - 0.05, l.end + 0.2, E.in2);
    const al = Math.min(fin, fout); if (al <= 0.01) return;
    ctx.save();
    ctx.font = `600 ${size}px Inter, 'Liberation Sans', sans-serif`;
    const gap = size * 0.3, ws = l.words.map((w) => ctx.measureText(w.w).width);
    const total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1);
    const cx = o.x ?? V.W / 2, rise = (1 - fin) * 14;
    if (o.shade !== false) { const g = ctx.createLinearGradient(0, V.H - 260, 0, V.H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.6)"); ctx.globalAlpha = al; ctx.fillStyle = g; ctx.fillRect(0, V.H - 260, V.W, 260); }
    ctx.globalAlpha = al; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    let x = cx - total / 2;
    l.words.forEach((w, j) => {
      const sung = t >= w.t1, cur = t >= w.t0 && t < w.t1;
      ctx.fillStyle = sung ? "rgba(236,235,230,0.92)" : cur ? "#ffffff" : "rgba(236,235,230,0.36)";
      ctx.fillText(w.w, x, y + rise);
      if (cur) { ctx.fillStyle = o.hi || "#ff5a1f"; ctx.fillRect(x, y + rise + 10, ws[j] * clamp((t - w.t0) / Math.max(0.05, w.t1 - w.t0)), 3); }
      x += ws[j] + gap;
    });
    ctx.restore();
  };

  /** Small persistent HUD: title, timecode, hairline progress. Scenes can set `hud: false`. */
  V.hud = (ctx, f) => {
    const t = f.t, a = V.ramp(t, 1.5, 2.5) * (1 - V.ramp(t, 180.5, 181.5)) * 0.55; if (a <= 0.01) return;
    const mono = V.MONO, fr = Math.floor((t % 1) * 30), s = Math.floor(t), pad = (n, w = 2) => String(n).padStart(w, "0");
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = "#ecebe6"; ctx.textBaseline = "alphabetic";
    ctx.font = `600 13px ${mono}`; if ("letterSpacing" in ctx) ctx.letterSpacing = "3px"; ctx.textAlign = "left"; ctx.fillText("LET THE MODEL PLAY", 56, 62);
    ctx.textAlign = "right"; ctx.fillText(`${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(fr)}`, V.W - 56, 62);
    ctx.globalAlpha = a * 0.5; ctx.fillRect(56, V.H - 30, V.W - 112, 1);
    ctx.globalAlpha = a * 1.4; ctx.fillStyle = "#ff5a1f"; ctx.fillRect(56, V.H - 31, (V.W - 112) * (t / V.TOTAL), 3);
    ctx.restore();
  };

  /* --------------------------------------------------------- transitions */
  const TRANS_ORDER = { verse1: "iris", pre1: "slash", chorus1: "flash", post1: "glitch", verse2: "shutter", pre2: "slash", chorus2: "flash", post2: "glitch", verse3: "pixels", bridge: "iris", chorus3: "flash", outro: "iris" };
  const COVER = 0.34, REVEAL = 0.48;
  function transition(ctx, f) {
    const t = f.t;
    // find the nearest upcoming/just-passed boundary
    let sec = null;
    for (const s of V.sections) { if (s.idx > 0 && t > s.start - COVER - SWITCH && t < s.start + REVEAL) { sec = s; break; } }
    if (!sec) return;
    const B = sec.start - SWITCH; // moment of full coverage
    const type = (V.scenes[sec.name] && V.scenes[sec.name].transition) || TRANS_ORDER[sec.name] || "flash";
    const col = (V.PAL[sec.name] || V.PAL.verse1);
    const W = V.W, H = V.H;
    let p, covering = t < B;
    p = covering ? clamp((t - (B - COVER)) / COVER) : clamp(1 - (t - B) / REVEAL); // 0 clear .. 1 fully covered
    if (p <= 0.001) return;
    const e = covering ? E.in2(p) : E.out3(p);
    ctx.save();
    if (type === "iris") {
      const cx = W / 2, cy = H * 0.52, R = Math.hypot(W, H) * 0.62 * (1 - e);
      ctx.fillStyle = "#050607"; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, Math.max(0.01, R), 0, V.TAU, true); ctx.fill("evenodd");
      if (R > 4) { ctx.strokeStyle = "#ecebe6"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R, 0, V.TAU); ctx.stroke(); }
    } else if (type === "slash") {
      const n = 6, bh = H / n;
      for (let i = 0; i < n; i++) {
        const d = clamp(e * 1.5 - (i / n) * 0.5), x = (i % 2 ? 1 : -1) * (1 - d) * (W + 300);
        ctx.fillStyle = ["#ecebe6", "#14161a", i === 3 ? "#ff5a1f" : "#0a0b0d"][i % 3];
        ctx.beginPath(); ctx.moveTo(x - 200, i * bh); ctx.lineTo(x + W + 200, i * bh); ctx.lineTo(x + W, (i + 1) * bh); ctx.lineTo(x - 400, (i + 1) * bh); ctx.closePath(); ctx.fill();
      }
    } else if (type === "shutter") {
      const n = 12, bw = W / n;
      for (let i = 0; i < n; i++) { const d = clamp(e * 1.6 - (i / n) * 0.6); ctx.fillStyle = i % 2 ? "#ecebe6" : "#0a0b0d"; ctx.fillRect(i * bw - 1, 0, bw + 2, H * d); }
    } else if (type === "pixels") {
      const cs = 90, nx = Math.ceil(W / cs), ny = Math.ceil(H / cs);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const th = V.rand(y * 97 + x, 3) * 0.8; if (e > th) { ctx.fillStyle = ["#ecebe6", "#2a2d33", "#0a0b0d", "#14161a"][(x + y * 3) % 4]; ctx.fillRect(x * cs, y * cs, cs + 1, cs + 1); }
      }
    } else if (type === "glitch") {
      const n = 14, c = ctx.canvas, sc = c.width / W;
      // snapshot once (drawing a canvas onto itself slice by slice forces a full copy each time)
      if (!V._gsnap || V._gsnap.width !== c.width) { V._gsnap = document.createElement("canvas"); V._gsnap.width = c.width; V._gsnap.height = c.height; }
      const sg = V._gsnap.getContext("2d"); sg.globalCompositeOperation = "copy"; sg.setTransform(1, 0, 0, 1, 0, 0); sg.drawImage(c, 0, 0);
      for (let i = 0; i < n; i++) {
        const y = (i / n) * H, h = H / n + 1, off = (V.rand(i, Math.floor(t * 30)) - 0.5) * 700 * e;
        ctx.drawImage(V._gsnap, 0, y * sc, c.width, h * sc, off, y, W, h);
        if (V.rand(i, 77 + Math.floor(t * 30)) < e * 0.4) { ctx.fillStyle = V.rgba(i % 11 === 0 ? "#ff5a1f" : "#ecebe6", 0.4 * e); ctx.fillRect(0, y, W, h); }
      }
      if (p > 0.9) { ctx.fillStyle = "#0a0a14"; ctx.fillRect(0, 0, W, H); }
    } else { // flash
      ctx.globalAlpha = covering ? 0.0 : clamp(e * 1.05);
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = covering ? e * 0.9 : 0; ctx.fillStyle = "#ecebe6"; ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------ overlays */
  function grainTile() {
    return V.cache("grain", 256, 256, (g) => {
      const im = g.createImageData(256, 256);
      for (let i = 0; i < 256 * 256; i++) { const v = V.hash(i * 31 + 5) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
      g.putImageData(im, 0, 0);
    });
  }
  function vignette(ctx, amt) {
    const spr = V.cache("vig", 480, 270, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, w * 0.62);
      gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,1)"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    ctx.globalAlpha = amt; ctx.drawImage(spr, 0, 0, V.W, V.H); ctx.globalAlpha = 1;
  }

  /** Draw one complete frame at time t into ctx (design units 1920x1080). */
  V.draw = function (ctx, t) {
    const f = V.frame(t);
    ctx.save();
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, V.W, V.H);
    const scene = V.scenes[f.sec.name];
    // punch camera on the kick for the loud sections
    const punch = f.sec.kind === "chorus" || f.sec.kind === "post" ? 0.014 * f.kick : 0.004 * f.kick;
    ctx.save();
    ctx.translate(V.W / 2, V.H / 2); ctx.scale(1 + punch, 1 + punch); ctx.translate(-V.W / 2, -V.H / 2);
    if (scene) { try { scene.draw(ctx, f); } catch (e) { fallbackScene(ctx, f, e); } } else fallbackScene(ctx, f);
    ctx.restore();
    if (!(scene && scene.ownLyrics)) V.caption(ctx, f);
    if (!(scene && scene.hud === false)) V.hud(ctx, f);
    // overlays
    vignette(ctx, 0.55);
    ctx.globalAlpha = 0.07; ctx.globalCompositeOperation = "overlay";
    const g = grainTile(), gx = Math.floor(V.hash(Math.floor(t * 24)) * 256), gy = Math.floor(V.hash(Math.floor(t * 24) + 9) * 256);
    ctx.fillStyle = ctx.createPattern(g, "repeat"); ctx.save(); ctx.translate(-gx, -gy); ctx.fillRect(gx, gy, V.W, V.H); ctx.restore();
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    transition(ctx, f);
    // fade in at the start, out at the end
    const fin = 1 - clamp(t / 0.6), fout = clamp((t - (V.TOTAL - 3.2)) / 2.6);
    if (fin > 0 || fout > 0) { ctx.fillStyle = "#000"; ctx.globalAlpha = Math.max(fin, E.inOut2(fout)); ctx.fillRect(0, 0, V.W, V.H); ctx.globalAlpha = 1; }
    ctx.restore();
    return f;
  };

  function fallbackScene(ctx, f, err) {
    V.background(ctx, f.pal.bg0, f.pal.bg1);
    V.text(ctx, f.sec.name.toUpperCase(), V.W / 2, V.H / 2 - 20, { size: 120, align: "center", color: "#ecebe6" });
    V.text(ctx, f.sec.scene, V.W / 2, V.H / 2 + 50, { size: 34, align: "center", weight: 500, color: "#fff" });
    V.text(ctx, (err ? "scene error: " + err.message : "scene not registered") + `   t=${f.t.toFixed(2)}`, V.W / 2, V.H / 2 + 110, { size: 24, align: "center", weight: 500, color: "#ff8" });
  }

  V.register = (name, scene) => { (Array.isArray(name) ? name : [name]).forEach((n) => (V.scenes[n] = scene)); };
})();
