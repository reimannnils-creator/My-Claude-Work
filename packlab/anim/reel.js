// A whole film out of single shots: every shot is a scene of its own (it can be drawn and compared alone); reel() cuts them together.
import { THREE, Stage } from './gfx.js';
import { curve } from './core.js';

const list = (shots, k) => [...new Set(shots.flatMap(s => s.scene[k] || []))];
/**
 * shots: [{ at, scene, from = 0, words, vol = 1 }, ...] in film time; `from` = the second of the scene at which the shot starts. A shot lasts until the
 * next one begins. `shift: [t0, d0, t1, d1, ...]` moves a passage forward by d seconds (film time, joined smoothly; negative = later) without touching
 * the scene, to sit on the frame of a template. Its sounds are moved along with it; what would start outside of the shot is left out. More keys of the film (title, dur, sound …) in o.
 */
export function reel(shots, o = {}) {
  shots = shots.map((s, i) => ({ from: 0, vol: 1, ...s, end: shots[i + 1]?.at ?? o.dur })); const first = shots[0].scene;
  const sound = shots.flatMap(s => (s.scene.sound || []).filter(e => e.t >= s.from - 1e-6 && e.t - s.from + s.at < s.end).map(e => ({ ...e, t: +(e.t - s.from + s.at).toFixed(4), vol: (e.vol ?? 1) * s.vol })));
  return {
    group: 'Nachgemacht', w: first.w, h: first.h, fps: first.fps, samples: Math.max(...shots.map(s => s.scene.samples || 12)), ...o,
    img: list(shots, 'img'), geo: list(shots, 'geo'), blocks: list(shots, 'blocks'), sans: list(shots, 'sans'), text: Object.assign({}, ...shots.map(s => s.scene.text || {}), o.text || {}),
    cuts: [...new Set([...shots.slice(1).map(s => s.at), ...shots.flatMap(s => (s.scene.cuts || []).map(c => c - s.from + s.at).filter(c => c > s.at && c < s.end)), ...(o.cuts || [])])].sort((a, b) => a - b), sound: [...sound, ...(o.sound || [])].sort((a, b) => a.t - b.t),
    async make(env) {
      const { stage } = env, parts = [], me = this, words = o.text ? me.text : null;
      for (const s of shots) {
        // a stage of its own for every shot: it inherits the renderer, everything a scene may set stays with the shot
        const sub = Object.create(stage), g = new THREE.Group(), cam = new THREE.PerspectiveCamera(50, env.w / env.h, .05, 600); g.visible = false; stage.scene.add(g);
        Object.assign(sub, { scene: g, cam, layers: [], points: [], lens: { size: 0, focus: 5 }, sun: null, spot: null, fog: null, rim: [0, 0, 0], ambient: [[.35, .4, .5], [.16, .15, .15]], look: new THREE.Vector3(), post: stage.post });
        const local = t => t - s.at + s.from + (s.shift ? curve(t, s.shift) : 0); sub.layer = (draw, q) => Stage.prototype.layer.call(sub, (x, t, W, H) => draw(x, local(t), W, H), q); if (words) s.scene.text = { ...s.scene.text, ...words };
        parts.push({ ...s, g, sub, local, upd: await s.scene.make({ ...env, stage: sub, scene: g, cam, post: () => sub.post }) });
      }
      const now = t => { let i = parts.length - 1; while (i > 0 && t < parts[i].at) i--; return parts[i]; }; stage.prep = t => { const p = now(t + 1e-3), d = p.scene.shutter; stage.shutter = d === undefined ? .5 : typeof d === 'function' ? d(p.local(t)) : d; };
      return t => {
        const p = now(t); for (const q of parts) q.g.visible = q === p; p.sub.post = stage.post; p.sub.jit = stage.jit; p.sub.now = p.local(t); p.upd(p.local(t));
        for (const k of ['cam', 'layers', 'points', 'lens', 'sun', 'spot', 'fog', 'rim', 'ambient', 'post']) stage[k] = p.sub[k];
      };
    }
  };
}
