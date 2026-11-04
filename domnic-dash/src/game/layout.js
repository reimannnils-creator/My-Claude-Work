// Setzt ein Muster (patterns.js) bei Streckenposition s0 mit Tempo v in konkrete Objekte um (rein, Node-testbar).
import { laneX, JUMP, BALL_RADIUS } from '../core/config.js';
import { TUNE, JUMP_AIRTIME } from './tuning.js';
import { SHARD_Y } from './records.js';

const SP = 2.6; // Splitter-Abstand in Linien (m)
const PU_IDS = ['magnet', 'shield', 'multiplier', 'dash', 'megashard'];
const PU_W = [3, 2, 2, 1.5, 1];
export function pickPu(rng) {
  let sum = 0; for (const w of PU_W) sum += w;
  let r = rng() * sum;
  for (let i = 0; i < PU_IDS.length; i++) { r -= PU_W[i]; if (r <= 0) return PU_IDS[i]; }
  return 'magnet';
}

export const SPRING_AIR = (2 * TUNE.springV) / TUNE.springG;
export function rampAirTime() {
  const y0 = TUNE.rampH + BALL_RADIUS, v = TUNE.rampV, g = TUNE.rampG;
  return (v + Math.sqrt(v * v + 2 * g * (y0 - BALL_RADIUS))) / g;
}
const WALL_CHUNKS = [12, 8, 4];

/**
 * emit(kind, lane, s, opts) erzeugt ein Objekt. Rückgabe: Ende des Musters (s).
 * opts: { rng, prismMult, forCheck }
 */
export function buildPattern(pat, s0, v, mirror, emit, opts = {}) {
  const rng = opts.rng || Math.random;
  const M = (l) => (mirror ? 2 - l : l);
  const S = (t) => s0 + t * v;
  let end = s0;
  const ext = (s) => { if (s > end) end = s; };
  const shard = (lane, s, y = SHARD_Y, x, air = false) => { if (!opts.forCheck) emit('shard', lane, s, { y, x, air }); ext(s); };

  const wallRun = (l, sNear, meters) => {
    let m = Math.max(4, Math.round(meters / 4) * 4);
    let s = sNear;
    while (m > 0) {
      let c = WALL_CHUNKS.find((w) => w <= m) || 4;
      if (m - c === 4 && c === 12) c = 8; // 16 → 8+8 statt 12+4
      emit('obstacle_wall', l, s + c / 2, { len: c });
      s += c; m -= c;
    }
    ext(s);
  };

  for (const it of pat.items) {
    const l = M(it.l);
    const s = S(it.t);
    switch (it.k) {
      case 'low': emit('obstacle_low', l, s); ext(s + 1); break;
      case 'arch': emit('obstacle_arch', l, s); ext(s + 1); break;
      case 'spikes': emit('obstacle_spikes', l, s); ext(s + 1); break;
      case 'wall': wallRun(l, s, it.len); break;
      case 'wallT': wallRun(l, s, (it.t1 - it.t) * v); break;
      case 'crawler': emit('bot_crawler', l, s); ext(s + 1); break;
      case 'spiked': emit('bot_spiked', l, s); ext(s + 1); break;
      case 'roller': emit('bot_roller', l, s, { roll: 0.4 }); ext(s + 1); break;
      case 'flyer': emit('bot_flyer', l, s, it.l2 != null ? { swing: M(it.l2), wl: v * 1.4 } : null); ext(s + 1); break;
      case 'mover': emit('obstacle_mover', l, s, { swing: M(it.l2), wl: v * 1.5 }); ext(s + 1); break;
      case 'line': {
        const sp = it.sp || SP;
        for (let i = 0; i < it.n; i++) shard(l, s + i * sp, it.y ?? SHARD_Y);
        break;
      }
      case 'arc': {
        const T = JUMP_AIRTIME, n = 7;
        for (let i = 0; i < n; i++) {
          const tau = T * (0.08 + 0.84 * i / (n - 1));
          const y = BALL_RADIUS + JUMP.velocity * tau - 0.5 * JUMP.gravity * tau * tau + 0.12;
          shard(l, s + (tau - T / 2) * v, y);
        }
        break;
      }
      case 'duck': for (let i = -1; i <= 1; i++) shard(l, s + i * 1.7, 0.42); break;
      case 'zig': {
        const ln = it.lanes, per = it.per || 3; let k = 0;
        for (let j = 0; j < ln.length - 1; j++) {
          const a = M(ln[j]), b = M(ln[j + 1]);
          for (let q = 0; q < per; q++) {
            const f = q / per, e = f * f * (3 - 2 * f);
            const x = laneX(a) + (laneX(b) - laneX(a)) * e;
            shard(Math.round(x / 2.4 + 1), s + k * SP, SHARD_Y, x); k++;
          }
        }
        shard(M(ln[ln.length - 1]), s + k * SP);
        break;
      }
      case 'pu': if (!opts.forCheck) emit('pu_' + (it.id || pickPu(rng)), l, s, { y: 1.0 }); ext(s + 1); break;
      case 'prism':
        if (!opts.forCheck) {
          if (rng() < (it.ch || 0.3) * (opts.prismMult || 1)) emit('prism', l, s, { y: it.y ?? 1.0 });
          else shard(l, s, it.y ?? SHARD_Y);
        }
        ext(s + 1); break;
      case 'spring': {
        emit('spring', l, s);
        const T = SPRING_AIR, n = 14;
        for (let i = 0; i < n; i++) {
          const tau = T * (0.1 + 0.8 * i / (n - 1));
          const y = BALL_RADIUS + TUNE.springV * tau - 0.5 * TUNE.springG * tau * tau;
          shard(l, s + tau * v, y, undefined, true);
        }
        ext(s + T * v + 0.35 * v);
        break;
      }
      case 'ramp': {
        emit('ramp', l, s + TUNE.rampLen / 2);
        const sEnd = s + TUNE.rampLen, T = rampAirTime(), y0 = TUNE.rampH + BALL_RADIUS, n = 7;
        for (let i = 0; i < n; i++) {
          const tau = T * (0.1 + 0.75 * i / (n - 1));
          shard(l, sEnd + tau * v, y0 + TUNE.rampV * tau - 0.5 * TUNE.rampG * tau * tau, undefined, true);
        }
        ext(sEnd + T * v + 0.3 * v);
        break;
      }
      case 'pad': emit('speedpad', l, s); ext(s + 2); break;
      case 'loop': {
        emit('loop', 1, s);
        const R = TUNE.loopR, rr = R - BALL_RADIUS, n = 11;
        for (let i = 0; i < n; i++) {
          const th = (Math.PI * 2 * (i + 1)) / (n + 1);
          if (!opts.forCheck) emit('shard', 1, s + rr * Math.sin(th), { y: R - rr * Math.cos(th), x: 0, air: true });
        }
        ext(s + 10);
        break;
      }
      default: break;
    }
  }
  return end;
}
