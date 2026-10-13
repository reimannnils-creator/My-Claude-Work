// Audio: alles synthetisch über WebAudio. Generative Musik je Stimmung + Soundeffekte.

const AUDIO = {
  ctx: null, master: null, music: null, sfx: null, rev: null, revSend: null,
  vol: { master: 0.8, music: 0.55, sfx: 0.8 },
  song: null, nextTime: 0, step: 0, timer: null, intensity: 0, targetIntensity: 0, muted: false,
  noiseBuf: null, lastPlay: {},
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(this.master);
    this.bus = comp;
    this.music = c.createGain(); this.music.connect(comp);
    this.sfx = c.createGain(); this.sfx.connect(comp);
    // Hall aus generierter Impulsantwort
    this.rev = c.createConvolver();
    const len = c.sampleRate * 2.4, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.rev.buffer = ir;
    this.revSend = c.createGain(); this.revSend.gain.value = 0.35; this.revSend.connect(this.rev); this.rev.connect(comp);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    this.applyVolume();
    this.timer = setInterval(() => this.schedule(), 30);
  },
  applyVolume() {
    if (!this.ctx) return;
    const m = this.muted ? 0 : this.vol.master;
    this.master.gain.value = m; this.music.gain.value = this.vol.music * 0.6; this.sfx.gain.value = this.vol.sfx;
  },
  now() { return this.ctx ? this.ctx.currentTime : 0; },
  // --- Grundbausteine ---
  osc(type, freq, t, dur, gain, dest, o = {}) {
    const c = this.ctx, os = c.createOscillator(), g = c.createGain();
    os.type = type; os.frequency.setValueAtTime(freq, t);
    if (o.slide) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + (o.slideT || dur));
    if (o.detune) os.detune.value = o.detune;
    const a = o.a ?? 0.005, r = o.r ?? dur;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + r);
    let node = os;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur); f.Q.value = o.q || 1; node.connect(f); node = f; }
    node.connect(g); g.connect(dest || this.sfx);
    if (o.rev) { const s = c.createGain(); s.gain.value = o.rev; g.connect(s); s.connect(this.revSend); }
    os.start(t); os.stop(t + a + r + 0.05);
    return os;
  },
  noise(t, dur, gain, dest, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    src.buffer = this.noiseBuf; src.loop = true;
    f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t); if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + dur); f.Q.value = o.q ?? 1;
    const a = o.a ?? 0.005;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfx);
    if (o.rev) { const s = c.createGain(); s.gain.value = o.rev; g.connect(s); s.connect(this.revSend); }
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  },
  // --- Soundeffekte ---
  play(name, vol = 1, pitch = 1) {
    if (!this.ctx || this.muted || vol <= 0.01) return;
    const t = this.ctx.currentTime;
    const key = name, last = this.lastPlay[key] || 0;
    if (t - last < 0.03) return; // Spam-Schutz
    this.lastPlay[key] = t;
    const v = vol, p = pitch * (0.94 + Math.random() * 0.12);
    switch (name) {
      case 'swing': this.noise(t, 0.16, 0.35 * v, null, { f: 2400 * p, fTo: 600, q: 1.5 }); break;
      case 'swingHeavy': this.noise(t, 0.3, 0.45 * v, null, { f: 1200 * p, fTo: 250, q: 1.2 }); break;
      case 'hit': this.osc('sine', 150 * p, t, 0.15, 0.6 * v, null, { slide: 50 }); this.noise(t, 0.08, 0.35 * v, null, { f: 3000, q: 0.8 }); break;
      case 'crit': this.osc('sine', 160 * p, t, 0.18, 0.7 * v, null, { slide: 45 }); this.osc('triangle', 1400 * p, t, 0.25, 0.18 * v, null, { slide: 1800, rev: 0.4 }); this.noise(t, 0.1, 0.4 * v, null, { f: 4000 }); break;
      case 'enemyHurt': this.noise(t, 0.1, 0.25 * v, null, { f: 900 * p, q: 2 }); this.osc('square', 220 * p, t, 0.08, 0.06 * v, null, { slide: 120, lp: 1200 }); break;
      case 'enemyDie': this.osc('sawtooth', 300 * p, t, 0.35, 0.12 * v, null, { slide: 60, lp: 1500 }); this.noise(t, 0.4, 0.3 * v, null, { f: 600, fTo: 200, rev: 0.3 }); break;
      case 'hurt': this.osc('square', 180 * p, t, 0.18, 0.15 * v, null, { slide: 90, lp: 900 }); this.noise(t, 0.12, 0.3 * v, null, { f: 700 }); break;
      case 'arrow': this.noise(t, 0.14, 0.3 * v, null, { f: 3500 * p, fTo: 1500, q: 2 }); this.osc('triangle', 330 * p, t, 0.2, 0.15 * v, null, { slide: 280 }); break;
      case 'bowDraw': this.osc('sawtooth', 70 * p, t, 0.35, 0.05 * v, null, { slide: 110, lp: 500 }); break;
      case 'arrowHit': this.noise(t, 0.06, 0.25 * v, null, { f: 2500 }); this.osc('sine', 400 * p, t, 0.05, 0.1 * v); break;
      case 'explode': this.noise(t, 0.9, 0.9 * v, null, { type: 'lowpass', f: 1800, fTo: 80, q: 0.7, rev: 0.4 }); this.osc('sine', 110, t, 0.6, 0.8 * v, null, { slide: 30 }); break;
      case 'coin': this.osc('square', 1320 * p, t, 0.08, 0.06 * v, null, { lp: 4000 }); this.osc('square', 1760 * p, t + 0.06, 0.15, 0.06 * v, null, { lp: 4000, rev: 0.2 }); break;
      case 'pickup': [523, 659, 784].forEach((f, i) => this.osc('triangle', f * p, t + i * 0.05, 0.15, 0.12 * v, null, { rev: 0.3 })); break;
      case 'essence': this.osc('sine', 880 * p * (1 + Math.random() * 0.5), t, 0.12, 0.05 * v, null, { slide: 1400, rev: 0.4 }); break;
      case 'levelUp': [523, 659, 784, 1047, 1319].forEach((f, i) => this.osc('triangle', f, t + i * 0.08, 0.4, 0.14 * v, null, { rev: 0.6 })); break;
      case 'roll': this.noise(t, 0.25, 0.2 * v, null, { f: 800 * p, fTo: 300, q: 1 }); break;
      case 'jump': this.osc('sine', 260 * p, t, 0.12, 0.12 * v, null, { slide: 420 }); break;
      case 'land': this.osc('sine', 120 * p, t, 0.1, 0.25 * v, null, { slide: 60 }); this.noise(t, 0.08, 0.12 * v, null, { f: 500 }); break;
      case 'step': this.noise(t, 0.05, 0.05 * v, null, { f: 600 * p, q: 1.5 }); break;
      case 'uiClick': this.osc('triangle', 660 * p, t, 0.06, 0.12 * v); this.osc('sine', 990 * p, t + 0.02, 0.05, 0.06 * v); break;
      case 'uiHover': this.osc('sine', 1200 * p, t, 0.03, 0.03 * v); break;
      case 'uiOpen': this.osc('triangle', 440, t, 0.1, 0.1 * v, null, { slide: 660 }); this.noise(t, 0.12, 0.05 * v, null, { f: 2000 }); break;
      case 'uiClose': this.osc('triangle', 660, t, 0.1, 0.1 * v, null, { slide: 440 }); break;
      case 'deny': this.osc('square', 200, t, 0.12, 0.08 * v, null, { lp: 800 }); this.osc('square', 150, t + 0.1, 0.15, 0.08 * v, null, { lp: 800 }); break;
      case 'magic': [0, 4, 7, 11].forEach((s, i) => this.osc('sine', 440 * Math.pow(2, s / 12) * p, t + i * 0.03, 0.5, 0.06 * v, null, { rev: 0.7 })); this.noise(t, 0.4, 0.08 * v, null, { f: 6000, q: 3 }); break;
      case 'zap': this.noise(t, 0.25, 0.35 * v, null, { f: 4000 * p, fTo: 900, q: 4 }); this.osc('square', 90, t, 0.2, 0.08 * v, null, { lp: 2000 }); break;
      case 'fire': this.noise(t, 0.5, 0.35 * v, null, { type: 'lowpass', f: 2500, fTo: 400, rev: 0.2 }); break;
      case 'ice': [2093, 2637, 3136].forEach((f, i) => this.osc('sine', f * p, t + i * 0.03, 0.4, 0.05 * v, null, { rev: 0.6 })); this.noise(t, 0.3, 0.15 * v, null, { f: 7000, q: 2 }); break;
      case 'heal': [523, 659, 784].forEach((f) => this.osc('sine', f, t, 0.9, 0.07 * v, null, { a: 0.1, rev: 0.6 })); break;
      case 'potion': this.osc('sine', 300, t, 0.3, 0.12 * v, null, { slide: 700 }); [0.05, 0.12, 0.2].forEach((d) => this.osc('sine', 800 + Math.random() * 600, t + d, 0.06, 0.05 * v)); break;
      case 'roar': this.osc('sawtooth', 90 * p, t, 1.3, 0.3 * v, null, { slide: 55, lp: 700, a: 0.1, rev: 0.5 }); this.osc('sawtooth', 93 * p, t, 1.3, 0.3 * v, null, { slide: 58, lp: 600, a: 0.1 }); this.noise(t, 1.2, 0.3 * v, null, { type: 'lowpass', f: 900, fTo: 200, a: 0.1, rev: 0.4 }); break;
      case 'slam': this.osc('sine', 80, t, 0.5, 0.9 * v, null, { slide: 30 }); this.noise(t, 0.5, 0.5 * v, null, { type: 'lowpass', f: 1200, fTo: 100, rev: 0.4 }); break;
      case 'portal': this.osc('sine', 200, t, 1.5, 0.12 * v, null, { slide: 800, a: 0.3, rev: 0.8 }); this.osc('sine', 302, t, 1.5, 0.08 * v, null, { slide: 1200, a: 0.3, rev: 0.8 }); break;
      case 'chest': this.noise(t, 0.3, 0.15 * v, null, { f: 300, q: 4 }); [784, 988, 1175, 1568].forEach((f, i) => this.osc('triangle', f, t + 0.2 + i * 0.07, 0.4, 0.1 * v, null, { rev: 0.5 })); break;
      case 'barrier': this.osc('sawtooth', 110, t, 0.8, 0.12 * v, null, { lp: 600, a: 0.05, rev: 0.4 }); this.osc('sine', 220, t, 0.8, 0.1 * v, null, { rev: 0.4 }); break;
      case 'telegraph': this.osc('square', 880, t, 0.06, 0.03 * v, null, { lp: 2000 }); break;
      case 'quest': [392, 523, 659, 784].forEach((f, i) => this.osc('triangle', f, t + i * 0.09, 0.35, 0.12 * v, null, { rev: 0.5 })); break;
      case 'shield': this.osc('sine', 600, t, 0.5, 0.1 * v, null, { slide: 900, rev: 0.6 }); break;
      case 'summon': this.osc('triangle', 220, t, 0.7, 0.12 * v, null, { slide: 660, rev: 0.6 }); this.noise(t, 0.5, 0.1 * v, null, { f: 1500, fTo: 4000 }); break;
      case 'bell': this.osc('sine', 880, t, 1.5, 0.12 * v, null, { rev: 0.8 }); this.osc('sine', 1320, t, 1.2, 0.05 * v, null, { rev: 0.8 }); break;
      case 'whoosh': this.noise(t, 0.6, 0.2 * v, null, { f: 300, fTo: 2000, q: 1, a: 0.2, rev: 0.3 }); break;
      case 'thunder': this.noise(t, 1.6, 0.6 * v, null, { type: 'lowpass', f: 900, fTo: 60, a: 0.02, rev: 0.6 }); break;
      case 'save': [659, 880].forEach((f, i) => this.osc('triangle', f, t + i * 0.1, 0.25, 0.1 * v, null, { rev: 0.4 })); break;
    }
  },
  // --- Musik ---
  // Lied: {bpm, root (MIDI), scale:[Halbtöne], prog:[Stufen], pad, lead, bell, drums, dark}
  setSong(name) {
    const s = SONGS[name];
    if (!s || (this.song && this.song.name === name)) return;
    this.song = Object.assign({ name }, s);
    this.step = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.1;
  },
  setIntensity(v) { this.targetIntensity = clamp(v, 0, 1); },
  midi(n) { return 440 * Math.pow(2, (n - 69) / 12); },
  schedule() {
    if (!this.ctx || !this.song || this.muted) return;
    const c = this.ctx, s = this.song;
    this.intensity += (this.targetIntensity - this.intensity) * 0.02;
    const spb = 60 / s.bpm / 4; // 16tel
    if (this.nextTime < c.currentTime - 0.5) this.nextTime = c.currentTime + 0.05;
    while (this.nextTime < c.currentTime + 0.15) { this.playStep(this.step, this.nextTime, spb); this.step++; this.nextTime += spb; }
  },
  scaleNote(s, deg, oct = 0) {
    const L = s.scale.length;
    const o = Math.floor(deg / L), d = ((deg % L) + L) % L;
    return s.root + s.scale[d] + 12 * (o + oct);
  },
  playStep(step, t, spb) {
    const s = this.song, I = this.intensity, M = this.music;
    const bar = Math.floor(step / 16), pos = step % 16;
    const chordDeg = s.prog[bar % s.prog.length];
    const chord = [0, 2, 4].map((k) => this.scaleNote(s, chordDeg + k));
    const barLen = spb * 16;
    // Flächenklang
    if (pos === 0 && s.pad !== false) {
      for (const n of chord) {
        for (const det of [-7, 7]) this.osc('sawtooth', this.midi(n - 12), t, barLen, 0.045, M, { a: barLen * 0.3, r: barLen * 0.75, detune: det, lp: s.dark ? 700 : 1100, rev: 0.6 });
      }
      this.osc('sine', this.midi(chord[0] - 24), t, barLen, 0.14 * (0.4 + I * 0.6), M, { a: 0.05, r: barLen * 0.9 });
    }
    // Arpeggio / Melodie
    const arpEvery = I > 0.5 ? 2 : 4;
    if (pos % arpEvery === 0 && s.lead !== false) {
      const seq = s.arp || [0, 1, 2, 1, 2, 3, 2, 1];
      const k = seq[(step / arpEvery) % seq.length | 0];
      const n = this.scaleNote(s, chordDeg + k * 2, 1) + (s.leadOct || 0) * 12;
      const h = hash3(step, bar, 3, s.root);
      if (h < 0.78) this.osc(s.leadWave || 'triangle', this.midi(n), t, spb * 2, 0.06, M, { a: 0.005, r: spb * (s.leadLen || 3), rev: 0.5, lp: 3500 });
    }
    // Glocken
    if (s.bell && pos === 8 && hash3(bar, 5, 1) < 0.7) {
      const n = this.scaleNote(s, chordDeg + 4 + Math.floor(hash3(bar, 2, 2) * 3), 2);
      this.osc('sine', this.midi(n), t, 1.4, 0.05, M, { rev: 0.9 });
    }
    // Schlagzeug ab mittlerer Intensität
    const dr = (s.drums || 0) + I;
    if (dr > 0.55) {
      const g = clamp((dr - 0.55) * 1.6, 0, 1);
      if (pos % 8 === 0 || (s.dark && pos === 10)) this.osc('sine', 110, t, 0.25, 0.5 * g, M, { slide: 40 });
      if (pos % 8 === 4) this.noise(t, 0.16, 0.18 * g, M, { f: 1800, q: 0.7 });
      if (pos % 2 === 0) this.noise(t, 0.04, 0.05 * g, M, { type: 'highpass', f: 7000 });
      if (s.toms && I > 0.8 && pos >= 12 && pos % 2 === 0 && bar % 4 === 3) this.osc('sine', 180 - pos * 5, t, 0.2, 0.35 * g, M, { slide: 80 });
      // Bass
      if (pos % 4 === 0) this.osc('triangle', this.midi(chord[0] - 24 + (pos === 8 ? 7 : 0)), t, spb * 3, 0.16 * g, M, { lp: 600 });
    }
  },
  stopMusic() { this.song = null; },
};

const SONGS = {
  title: { bpm: 72, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 2, 6], arp: [0, 2, 1, 2, 0, 3, 2, 1], bell: true, leadLen: 5 },
  hub: { bpm: 86, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 3, 4, 0, 5, 3, 1, 4], arp: [0, 1, 2, 3, 2, 1], bell: true, leadWave: 'sine' },
  meadow: { bpm: 96, root: 57, scale: [0, 2, 4, 7, 9], prog: [0, 3, 1, 4], arp: [0, 1, 2, 3, 4, 3, 2, 1], bell: true },
  forest: { bpm: 82, root: 50, scale: [0, 2, 3, 5, 7, 9, 10], prog: [0, 6, 3, 4], dark: true, arp: [0, 2, 1, 3] },
  canyon: { bpm: 100, root: 52, scale: [0, 1, 4, 5, 7, 8, 10], prog: [0, 1, 0, 6], drums: 0.1, leadWave: 'sawtooth', arp: [0, 1, 2, 1, 0, 3] },
  frost: { bpm: 78, root: 59, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 1, 4, 5], bell: true, leadWave: 'sine', leadLen: 6 },
  swamp: { bpm: 70, root: 45, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4], dark: true, arp: [0, 3, 1, 2] },
  caves: { bpm: 74, root: 49, scale: [0, 2, 4, 6, 8, 10], prog: [0, 2, 1, 3], bell: true, dark: true, leadWave: 'sine', leadLen: 6 },
  prism: { bpm: 90, root: 61, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 5, 3, 1], bell: true, leadWave: 'sine', arp: [0, 2, 4, 2, 1, 3] },
  citadel: { bpm: 104, root: 47, scale: [0, 2, 3, 5, 7, 8, 11], prog: [0, 5, 6, 4], dark: true, drums: 0.2, toms: true, leadWave: 'sawtooth' },
  boss: { bpm: 132, root: 45, scale: [0, 1, 3, 5, 7, 8, 10], prog: [0, 0, 5, 6], dark: true, drums: 0.6, toms: true, leadWave: 'sawtooth', arp: [0, 1, 2, 0, 3, 2] },
  finalboss: { bpm: 140, root: 46, scale: [0, 2, 3, 6, 7, 8, 11], prog: [0, 5, 3, 4], dark: true, drums: 0.7, toms: true, leadWave: 'sawtooth' },
  cutscene: { bpm: 64, root: 52, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 6], bell: true, lead: true, leadLen: 7, leadWave: 'sine' },
  victory: { bpm: 100, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 3, 4, 0], bell: true, drums: 0.3, arp: [0, 1, 2, 3, 4, 3, 2, 1] },
  rift: { bpm: 112, root: 53, scale: [0, 2, 3, 6, 7, 9, 10], prog: [0, 3, 5, 1], drums: 0.3, bell: true, leadWave: 'square' },
};
