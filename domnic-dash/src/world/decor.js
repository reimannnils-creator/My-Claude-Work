// Deko-Streuung: je Zone mehrere "Arten" (InstancedMesh). Instanzen werden entlang s vor dem Spieler
// erzeugt und hinter ihm entfernt (Swap-Remove, keine Allokationen pro Frame).
import * as E from '../engine/index.js';
import { rng } from './util.js';

const _c = new E.Color();
const STRIDE = 10; // s, x, y, rotY, sx, sy, sz, tiltX, tiltZ, Farbe (0xRRGGBB, -1 = keine)

export function createDecor(root) {
  const kinds = [];
  let origin = 0;
  let density = 1;

  function register(zoneId, defs, seed = 1) {
    let i = 0;
    for (const def of defs) {
      const ahead = def.ahead ?? 300, behind = def.behind ?? 40;
      const per = def.maxPer ?? 1;
      const dens = def.dense === false ? 1 : 1.35;
      const cap = Math.max(4, Math.ceil(((ahead + behind) / def.spacing) * per * dens * 1.25) + 4);
      const mesh = new E.InstancedMesh(def.geo, def.mat, cap);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = !!def.castShadow;
      mesh.receiveShadow = !!def.receiveShadow;
      mesh.visible = false;
      mesh.name = `decor-${zoneId}-${def.name}`;
      if (def.colors) mesh.setColorAt(0, _c.setScalar(1));
      if (def.renderOrder !== undefined) mesh.renderOrder = def.renderOrder;
      root.add(mesh);
      // Begleit-Meshes mit identischen Transformationen (z. B. Fels + Lavafall mit eigenem Material)
      const comps = (def.companions || []).map((c, j) => {
        const m = new E.InstancedMesh(c.geo, c.mat, cap);
        m.count = 0; m.frustumCulled = false; m.visible = false;
        m.castShadow = !!c.castShadow; m.receiveShadow = !!c.receiveShadow;
        m.name = `decor-${zoneId}-${def.name}-c${j}`;
        if (c.renderOrder !== undefined) m.renderOrder = c.renderOrder;
        root.add(m);
        return m;
      });
      kinds.push({
        zone: zoneId, def, mesh, comps, cap, ahead, behind,
        data: new Float64Array(cap * STRIDE), n: 0, nextS: 0,
        r: rng((seed * 977 + i * 131) >>> 0), dirty: false,
      });
      i++;
    }
  }

  function writeMatrix(k, i) {
    const d = k.data, o = i * STRIDE;
    k.mesh.setTransformAt(i, d[o + 1], d[o + 2], -(d[o] - origin), d[o + 7], d[o + 3], d[o + 8], d[o + 4], d[o + 5], d[o + 6]);
    if (k.mesh.instanceColor && d[o + 9] >= 0) k.mesh.setColorAt(i, _c.set(d[o + 9]));
    for (const m of k.comps) m.setTransformAt(i, d[o + 1], d[o + 2], -(d[o] - origin), d[o + 7], d[o + 3], d[o + 8], d[o + 4], d[o + 5], d[o + 6]);
  }

  let curKind = null, curS = 0;
  // emit(x, y, ds, rotY, sx, sy, sz, color, tiltX, tiltZ)
  function emit(x, y, ds = 0, rotY = 0, sx = 1, sy = sx, sz = sx, color = null, tiltX = 0, tiltZ = 0) {
    const k = curKind;
    if (k.n >= k.cap) return;
    const i = k.n++;
    const d = k.data, o = i * STRIDE;
    d[o] = curS + ds; d[o + 1] = x; d[o + 2] = y; d[o + 3] = rotY;
    d[o + 4] = sx; d[o + 5] = sy; d[o + 6] = sz; d[o + 7] = tiltX; d[o + 8] = tiltZ;
    if (color === null && k.def.colors) color = k.def.colors[Math.floor(k.r() * k.def.colors.length)];
    d[o + 9] = k.mesh.instanceColor ? (typeof color === 'string' ? parseInt(color.slice(1), 16) : (color ?? 0xffffff)) : -1;
    writeMatrix(k, i);
    k.dirty = true;
  }

  function removeAt(k, i) {
    const last = k.n - 1;
    if (i !== last) {
      const d = k.data;
      for (let j = 0; j < STRIDE; j++) d[i * STRIDE + j] = d[last * STRIDE + j];
      writeMatrix(k, i);
    }
    k.n--;
    k.dirty = true;
  }

  return {
    register,
    kinds,
    has: (zoneId) => kinds.some((k) => k.zone === zoneId),
    setDensity(v) { density = v; },
    setOrigin(o) {
      origin = o;
      for (const k of kinds) { for (let i = 0; i < k.n; i++) writeMatrix(k, i); k.dirty = true; }
    },
    /** alles leeren, Erzeugung ab s0 neu beginnen */
    reset(s0) {
      for (const k of kinds) {
        k.n = 0; k.dirty = true;
        k.nextS = s0 - k.behind + k.r() * k.def.spacing;
      }
    },
    /** Erzeugung einer Zone ab sFrom (neu) beginnen lassen */
    seek(zoneId, sFrom) {
      for (const k of kinds) if (k.zone === zoneId) k.nextS = sFrom + k.r() * k.def.spacing * 0.5;
    },
    /** Instanzen jenseits sFrom (gehören jetzt zu einer anderen Zone) entfernen */
    cullFrom(sFrom, keepZone) {
      for (const k of kinds) {
        if (k.zone === keepZone) continue;
        for (let i = k.n - 1; i >= 0; i--) if (k.data[i * STRIDE] >= sFrom) removeAt(k, i);
      }
    },
    update(s, styleAt) {
      for (const k of kinds) {
        // hinten entfernen
        const lim = s - k.behind;
        for (let i = k.n - 1; i >= 0; i--) if (k.data[i * STRIDE] < lim) removeAt(k, i);
        // vorne erzeugen
        const def = k.def;
        const sp = def.dense === false ? def.spacing : def.spacing / Math.max(0.2, density);
        let guard = 0;
        while (k.nextS < s + k.ahead && guard++ < 400) {
          if (styleAt(k.nextS) === k.zone) {
            curKind = k; curS = k.nextS;
            def.place(k.r, k.nextS, emit);
          }
          k.nextS += def.jitter === 0 ? sp : sp * (0.55 + 0.9 * k.r());
        }
        if (k.dirty) {
          k.mesh.count = k.n;
          k.mesh.visible = k.n > 0;
          k.mesh.needsUpdate = true;
          for (const m of k.comps) { m.count = k.n; m.visible = k.n > 0; m.needsUpdate = true; }
          k.dirty = false;
        }
      }
    },
  };
}
