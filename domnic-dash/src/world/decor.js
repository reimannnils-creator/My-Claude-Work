// Deko-Streuung: je Zone mehrere "Arten" (InstancedMesh). Instanzen werden entlang s vor dem Spieler
// erzeugt und hinter ihm entfernt (Swap-Remove, keine Allokationen pro Frame).
import * as THREE from 'three';
import { rng } from './util.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const STRIDE = 10; // s, x, y, rotY, sx, sy, sz, tiltX, tiltZ, (frei)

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
      const mesh = new THREE.InstancedMesh(def.geo, def.mat, cap);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = !!def.castShadow;
      mesh.receiveShadow = !!def.receiveShadow;
      mesh.visible = false;
      mesh.name = `decor-${zoneId}-${def.name}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (def.colors) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      }
      if (def.renderOrder !== undefined) mesh.renderOrder = def.renderOrder;
      root.add(mesh);
      kinds.push({
        zone: zoneId, def, mesh, cap, ahead, behind,
        data: new Float64Array(cap * STRIDE), n: 0, nextS: 0,
        r: rng((seed * 977 + i * 131) >>> 0), dirty: false,
      });
      i++;
    }
  }

  function writeMatrix(k, i) {
    const d = k.data, o = i * STRIDE;
    _p.set(d[o + 1], d[o + 2], -(d[o] - origin));
    _e.set(d[o + 7], d[o + 3], d[o + 8]);
    _q.setFromEuler(_e);
    _s.set(d[o + 4], d[o + 5], d[o + 6]);
    _m.compose(_p, _q, _s);
    k.mesh.setMatrixAt(i, _m);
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
    writeMatrix(k, i);
    if (k.mesh.instanceColor) {
      if (color === null && k.def.colors) color = k.def.colors[Math.floor(k.r() * k.def.colors.length)];
      _c.set(color ?? 0xffffff);
      k.mesh.setColorAt(i, _c);
      k.mesh.instanceColor.needsUpdate = true;
    }
    k.dirty = true;
  }

  function removeAt(k, i) {
    const last = k.n - 1;
    if (i !== last) {
      const d = k.data;
      for (let j = 0; j < STRIDE; j++) d[i * STRIDE + j] = d[last * STRIDE + j];
      k.mesh.instanceMatrix.array.copyWithin(i * 16, last * 16, last * 16 + 16);
      if (k.mesh.instanceColor) k.mesh.instanceColor.array.copyWithin(i * 3, last * 3, last * 3 + 3);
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
          k.mesh.instanceMatrix.needsUpdate = true;
          if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true;
          k.dirty = false;
        }
      }
    },
  };
}
