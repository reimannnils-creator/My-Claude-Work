// Konfetti (Canvas 2D) für Rekorde/Rang-Aufstieg. Läuft ein paar Sekunden und räumt sich auf.
const COLORS = ['#3ee8ff', '#ffc531', '#ff4fd8', '#7dffb2', '#8b5cff', '#ffffff', '#ff8a1f'];

export function createConfetti() {
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  const g = canvas.getContext('2d');
  let parts = [];
  let raf = 0, last = 0, running = false;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * dpr) || 1;
    canvas.height = Math.round(canvas.clientHeight * dpr) || 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const w = canvas.clientWidth, hgt = canvas.clientHeight;
    g.clearRect(0, 0, w, hgt);
    let alive = 0;
    for (const p of parts) {
      p.vy += 520 * dt * p.drag;
      p.vx *= 1 - 0.9 * dt;
      p.x += (p.vx + Math.sin(p.t * p.wob) * 40) * dt;
      p.y += p.vy * dt;
      p.t += dt;
      p.rot += p.vr * dt;
      if (p.y > hgt + 30 || p.t > p.life) continue;
      alive++;
      const fade = Math.min(1, (p.life - p.t) * 2);
      g.save();
      g.globalAlpha = fade;
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.scale(1, Math.abs(Math.cos(p.t * p.flip)) + 0.15);
      g.fillStyle = p.c;
      if (p.shape === 0) g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      else { g.beginPath(); g.moveTo(0, -p.s / 2); g.lineTo(p.s / 2.6, 0); g.lineTo(0, p.s / 2); g.lineTo(-p.s / 2.6, 0); g.fill(); }
      g.restore();
    }
    if (alive) raf = requestAnimationFrame(frame);
    else { running = false; g.clearRect(0, 0, w, hgt); }
  }

  return {
    el: canvas,
    burst(count = 160) {
      resize();
      const w = canvas.clientWidth, hgt = canvas.clientHeight;
      for (let i = 0; i < count; i++) {
        const fromLeft = i % 2 === 0;
        parts.push({
          x: fromLeft ? -10 : w + 10, y: hgt * (0.45 + Math.random() * 0.3),
          vx: (fromLeft ? 1 : -1) * (380 + Math.random() * 620), vy: -(420 + Math.random() * 520),
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, t: 0, life: 3.2 + Math.random() * 1.6,
          s: 8 + Math.random() * 10, c: COLORS[(Math.random() * COLORS.length) | 0], shape: Math.random() < 0.6 ? 0 : 1,
          wob: 2 + Math.random() * 4, flip: 3 + Math.random() * 6, drag: 0.55 + Math.random() * 0.5,
        });
      }
      parts = parts.slice(-420);
      if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    },
    stop() { cancelAnimationFrame(raf); running = false; parts = []; g.clearRect(0, 0, canvas.width, canvas.height); },
  };
}
