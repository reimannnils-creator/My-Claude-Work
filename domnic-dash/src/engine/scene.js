// DashGL – Szenengraph: Node3D, Group, Mesh, InstancedMesh, Points, Kameras, Lichter, Scene.
import { Vector3, Matrix4, Color, Quaternion, Sphere } from './math.js';

let nodeId = 1;
const _m = new Matrix4();
const _v = new Vector3();
const _up = new Vector3(0, 1, 0);

export class Node3D {
  constructor() {
    this.id = nodeId++;
    this.name = '';
    this.position = new Vector3();
    this.rotation = new Vector3();   // Euler XYZ in Radiant: M = T·Rx·Ry·Rz·S
    this.quaternion = null;          // optional: wenn gesetzt, ersetzt es rotation
    this.scale = new Vector3(1, 1, 1);
    this.matrix = new Matrix4();
    this.matrixWorld = new Matrix4();
    this.matrixAutoUpdate = true;
    this.visible = true;
    this.castShadow = false;
    this.receiveShadow = false;
    this.frustumCulled = true;
    this.renderOrder = 0;
    this.userData = {};
    this.parent = null;
    this.children = [];
  }
  add(...nodes) {
    for (const n of nodes) {
      if (!n || n === this) continue;
      if (n.parent) n.parent.remove(n);
      n.parent = this;
      this.children.push(n);
    }
    return this;
  }
  remove(...nodes) {
    for (const n of nodes) {
      const i = this.children.indexOf(n);
      if (i >= 0) { this.children.splice(i, 1); n.parent = null; }
    }
    return this;
  }
  removeFromParent() { if (this.parent) this.parent.remove(this); return this; }
  clear() { for (const c of this.children) c.parent = null; this.children.length = 0; return this; }
  traverse(fn) { fn(this); const c = this.children; for (let i = 0; i < c.length; i++) c[i].traverse(fn); }
  traverseVisible(fn) { if (!this.visible) return; fn(this); const c = this.children; for (let i = 0; i < c.length; i++) c[i].traverseVisible(fn); }
  getObjectByName(name) {
    if (this.name === name) return this;
    for (const c of this.children) { const r = c.getObjectByName(name); if (r) return r; }
    return null;
  }
  updateMatrix() {
    if (this.quaternion) this.matrix.composeQuaternion(this.position, this.quaternion, this.scale);
    else this.matrix.compose(this.position, this.rotation, this.scale);
  }
  updateMatrixWorld(force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    else this.matrixWorld.copy(this.matrix);
    const c = this.children;
    for (let i = 0; i < c.length; i++) c[i].updateMatrixWorld(force);
  }
  // Eltern-Kette bis hierher aktualisieren (für Abfragen außerhalb des Renderns)
  updateWorldMatrix(parents = true) {
    if (parents && this.parent) this.parent.updateWorldMatrix(true);
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    else this.matrixWorld.copy(this.matrix);
  }
  getWorldPosition(out = new Vector3()) { this.updateWorldMatrix(true); return out.setFromMatrixPosition(this.matrixWorld); }
  localToWorld(v) { this.updateWorldMatrix(true); return v.applyMatrix4(this.matrixWorld); }
  worldToLocal(v) { this.updateWorldMatrix(true); return v.applyMatrix4(_m.copy(this.matrixWorld).invert()); }
  // Objekte: lokale +Z-Achse zeigt zum Ziel (Kameras überschreiben: -Z zum Ziel)
  lookAt(x, y, z) {
    const t = x && x.x !== undefined ? _v.copy(x) : _v.set(x, y, z);
    this.updateWorldMatrix(true);
    const p = new Vector3().setFromMatrixPosition(this.matrixWorld);
    if (this._looksBackward) _m.makeLookAt(p, t, this.up || _up); else _m.makeLookAt(t, p, this.up || _up);
    if (this.parent) {
      // Eltern-Drehung herausrechnen
      const pm = new Matrix4().copy(this.parent.matrixWorld);
      const e = pm.elements;
      const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
      for (let i = 0; i < 3; i++) { e[i] /= sx; e[4 + i] /= sy; e[8 + i] /= sz; }
      e[12] = e[13] = e[14] = 0;
      _m.premultiply(pm.transpose());
    }
    if (this.quaternion) quatFromMatrix(_m, this.quaternion);
    else _m.extractEuler(this.rotation);
    return this;
  }
  clone(recursive = true) {
    const n = new this.constructor(...(this._cloneArgs ? this._cloneArgs() : []));
    n.name = this.name; n.position.copy(this.position); n.rotation.copy(this.rotation); n.scale.copy(this.scale);
    if (this.quaternion) n.quaternion = this.quaternion.clone();
    n.visible = this.visible; n.castShadow = this.castShadow; n.receiveShadow = this.receiveShadow;
    n.frustumCulled = this.frustumCulled; n.renderOrder = this.renderOrder; n.matrixAutoUpdate = this.matrixAutoUpdate;
    n.matrix.copy(this.matrix); n.userData = { ...this.userData };
    if (recursive) for (const c of this.children) n.add(c.clone(true));
    return n;
  }
}

function quatFromMatrix(m, q) {
  const e = m.elements, m00 = e[0], m01 = e[4], m02 = e[8], m10 = e[1], m11 = e[5], m12 = e[9], m20 = e[2], m21 = e[6], m22 = e[10];
  const tr = m00 + m11 + m22;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s); }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s); }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s); }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s); }
  return q;
}
export { quatFromMatrix };

export class Group extends Node3D {}

export class Mesh extends Node3D {
  constructor(geometry, material) {
    super();
    this.geometry = geometry;
    this.material = material;
  }
  _cloneArgs() { return [this.geometry, this.material]; }
  get isMesh() { return true; }
}

// Viele gleiche Objekte in einem Draw-Call. Matrizen/Farben liegen auf der CPU und werden
// bei needsUpdate (nur geänderter Bereich) hochgeladen.
export class InstancedMesh extends Mesh {
  constructor(geometry, material, maxCount) {
    super(geometry, material);
    this.maxCount = maxCount;
    this.count = maxCount;
    this.instanceMatrix = new Float32Array(maxCount * 16);
    for (let i = 0; i < maxCount; i++) { const o = i * 16; this.instanceMatrix[o] = this.instanceMatrix[o + 5] = this.instanceMatrix[o + 10] = this.instanceMatrix[o + 15] = 1; }
    this.instanceColor = null; // Float32Array(3·max) bei erstem setColorAt
    this.boundingSphere = null;
    this._ver = 1; this._colVer = 0;
    this._dirtyMin = 0; this._dirtyMax = maxCount - 1;
    this._cDirtyMin = Infinity; this._cDirtyMax = -1;
    this.instanceAttributes = {}; // eigene Instanz-Attribute (in Hooks als 'attribute' deklarieren)
    this._iaStruct = 0;
  }
  // Eigenes Attribut je Instanz anlegen (itemSize 1–4), Startwert fill
  setInstanceAttribute(name, itemSize = 1, fill = 0) {
    const a = { array: new Float32Array(this.maxCount * itemSize).fill(fill), itemSize, lo: 0, hi: this.maxCount - 1, _gpu: null };
    this.instanceAttributes[name] = a;
    this._iaStruct++; this._ver++;
    return a;
  }
  setAttributeAt(name, i, x, y, z, w) {
    const a = this.instanceAttributes[name], o = i * a.itemSize, arr = a.array;
    arr[o] = x;
    if (a.itemSize > 1) arr[o + 1] = y;
    if (a.itemSize > 2) arr[o + 2] = z;
    if (a.itemSize > 3) arr[o + 3] = w;
    if (i < a.lo) a.lo = i;
    if (i > a.hi) a.hi = i;
  }
  getAttributeAt(name, i, out = []) {
    const a = this.instanceAttributes[name], o = i * a.itemSize;
    for (let k = 0; k < a.itemSize; k++) out[k] = a.array[o + k];
    return out;
  }
  _cloneArgs() { return [this.geometry, this.material, this.maxCount]; }
  get isInstancedMesh() { return true; }
  _mark(i) { if (i < this._dirtyMin) this._dirtyMin = i; if (i > this._dirtyMax) this._dirtyMax = i; }
  setTransformAt(i, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const e = this.instanceMatrix, o = i * 16;
    const cx = Math.cos(rx), snx = Math.sin(rx), cy = Math.cos(ry), sny = Math.sin(ry), cz = Math.cos(rz), snz = Math.sin(rz);
    e[o] = cy * cz * sx; e[o + 1] = (cx * snz + snx * sny * cz) * sx; e[o + 2] = (snx * snz - cx * sny * cz) * sx; e[o + 3] = 0;
    e[o + 4] = -cy * snz * sy; e[o + 5] = (cx * cz - snx * sny * snz) * sy; e[o + 6] = (snx * cz + cx * sny * snz) * sy; e[o + 7] = 0;
    e[o + 8] = sny * sz; e[o + 9] = -snx * cy * sz; e[o + 10] = cx * cy * sz; e[o + 11] = 0;
    e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
    this._mark(i);
  }
  setMatrixAt(i, m) { this.instanceMatrix.set(m.elements, i * 16); this._mark(i); }
  getMatrixAt(i, out) { out.elements.set(this.instanceMatrix.subarray(i * 16, i * 16 + 16)); return out; }
  setColorAt(i, c) {
    if (!this.instanceColor) { this.instanceColor = new Float32Array(this.maxCount * 3).fill(1); this._cDirtyMin = 0; this._cDirtyMax = this.maxCount - 1; }
    const a = this.instanceColor, o = i * 3;
    a[o] = c.r; a[o + 1] = c.g; a[o + 2] = c.b;
    if (i < this._cDirtyMin) this._cDirtyMin = i;
    if (i > this._cDirtyMax) this._cDirtyMax = i;
  }
  getColorAt(i, out) { const a = this.instanceColor; if (!a) return out.setScalar(1); return out.setLinear(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); }
  set needsUpdate(v) { if (v) { this._ver++; } }
  // Hüllkugel über alle Instanzen (Objektraum)
  computeBounds() {
    const g = this.geometry; if (!g.boundingSphere) g.computeBounds();
    const gs = g.boundingSphere, e = this.instanceMatrix;
    let minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity, maxR = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 16;
      const sc = Math.sqrt(Math.max(e[o] ** 2 + e[o + 1] ** 2 + e[o + 2] ** 2, e[o + 4] ** 2 + e[o + 5] ** 2 + e[o + 6] ** 2, e[o + 8] ** 2 + e[o + 9] ** 2 + e[o + 10] ** 2));
      const cx = e[o] * gs.center.x + e[o + 4] * gs.center.y + e[o + 8] * gs.center.z + e[o + 12];
      const cy = e[o + 1] * gs.center.x + e[o + 5] * gs.center.y + e[o + 9] * gs.center.z + e[o + 13];
      const cz = e[o + 2] * gs.center.x + e[o + 6] * gs.center.y + e[o + 10] * gs.center.z + e[o + 14];
      if (cx < minx) minx = cx; if (cy < miny) miny = cy; if (cz < minz) minz = cz;
      if (cx > maxx) maxx = cx; if (cy > maxy) maxy = cy; if (cz > maxz) maxz = cz;
      if (gs.radius * sc > maxR) maxR = gs.radius * sc;
    }
    if (this.count === 0) { this.boundingSphere = new Sphere(new Vector3(), 0); return this; }
    const c = new Vector3((minx + maxx) / 2, (miny + maxy) / 2, (minz + maxz) / 2);
    let r = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 16;
      const dx = e[o + 12] - c.x, dy = e[o + 13] - c.y, dz = e[o + 14] - c.z;
      r = Math.max(r, Math.sqrt(dx * dx + dy * dy + dz * dz));
    }
    this.boundingSphere = new Sphere(c, r + maxR + gs.center.length());
    return this;
  }
  dispose() { this._disposed = true; }
}

// Partikel: Attribute position(3), optional color(3), size(1), alpha(1)
export class Points extends Node3D {
  constructor(geometry, material) {
    super();
    this.geometry = geometry;
    this.material = material;
    this.frustumCulled = false; // Partikel bewegen sich meist frei – Culling bewusst einschalten
  }
  _cloneArgs() { return [this.geometry, this.material]; }
  get isPoints() { return true; }
}

// ---------------------------------------------------------------- Kameras
export class PerspectiveCamera extends Node3D {
  constructor(fov = 60, aspect = 1, near = 0.1, far = 1000) {
    super();
    this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; this.zoom = 1;
    this.up = new Vector3(0, 1, 0);
    this.projectionMatrix = new Matrix4();
    this.viewMatrix = new Matrix4();
    this.projectionMatrixInverse = new Matrix4();
    this._looksBackward = true;
    this.updateProjectionMatrix();
  }
  _cloneArgs() { return [this.fov, this.aspect, this.near, this.far]; }
  get isCamera() { return true; }
  updateProjectionMatrix() {
    this.projectionMatrix.makePerspective(this.fov, this.aspect, this.near, this.far, this.zoom);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
  updateMatrixWorld(force) { super.updateMatrixWorld(force); this.viewMatrix.copy(this.matrixWorld).invert(); }
  updateWorldMatrix(p) { super.updateWorldMatrix(p); this.viewMatrix.copy(this.matrixWorld).invert(); }
  // Welt -> NDC (mutiert v). Ohne Biegung – ggf. vorher bendPoint(v).
  project(v) { return v.applyMatrix4(this.viewMatrix).applyMatrix4(this.projectionMatrix); }
  unproject(v) { return v.applyMatrix4(this.projectionMatrixInverse).applyMatrix4(this.matrixWorld); }
  // Blickrichtung (Welt)
  getWorldDirection(out = new Vector3()) { this.updateWorldMatrix(true); const e = this.matrixWorld.elements; return out.set(-e[8], -e[9], -e[10]).normalize(); }
}

export class OrthographicCamera extends Node3D {
  constructor(left = -1, right = 1, top = 1, bottom = -1, near = 0.1, far = 1000) {
    super();
    Object.assign(this, { left, right, top, bottom, near, far, zoom: 1 });
    this.up = new Vector3(0, 1, 0);
    this.projectionMatrix = new Matrix4();
    this.viewMatrix = new Matrix4();
    this.projectionMatrixInverse = new Matrix4();
    this._looksBackward = true;
    this.updateProjectionMatrix();
  }
  get isCamera() { return true; }
  updateProjectionMatrix() {
    const z = this.zoom;
    this.projectionMatrix.makeOrthographic(this.left / z, this.right / z, this.top / z, this.bottom / z, this.near, this.far);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
  updateMatrixWorld(force) { super.updateMatrixWorld(force); this.viewMatrix.copy(this.matrixWorld).invert(); }
  updateWorldMatrix(p) { super.updateWorldMatrix(p); this.viewMatrix.copy(this.matrixWorld).invert(); }
  project(v) { return v.applyMatrix4(this.viewMatrix).applyMatrix4(this.projectionMatrix); }
}

// ---------------------------------------------------------------- Lichter
export class DirectionalLight extends Node3D {
  constructor(color = 0xffffff, intensity = 1) {
    super();
    this.color = color instanceof Color ? color.clone() : new Color(color);
    this.intensity = intensity;
    this.direction = new Vector3(0.4, 0.8, 0.3).normalize(); // zur Lichtquelle hin
    this.castShadow = false;
    // bias/normalBias in Metern, radius in Texeln (bezogen auf 2048er Map, skaliert mit)
    this.shadow = { mapSize: 2048, extent: 24, near: 0.5, far: 140, center: new Vector3(), bias: 0.02, normalBias: 0.04, radius: 2.0 };
  }
  get isLight() { return true; }
}

export class PointLight extends Node3D {
  constructor(color = 0xffffff, intensity = 1, distance = 10) {
    super();
    this.color = color instanceof Color ? color.clone() : new Color(color);
    this.intensity = intensity;
    this.distance = distance;
  }
  get isLight() { return true; }
}

// ---------------------------------------------------------------- Scene
export class Scene extends Node3D {
  constructor() {
    super();
    this.background = new Color(0x000000);
    this.fog = null;      // { color, near, far } | { color, density }
    this.ambient = { sky: new Color(0x9fb8d8), ground: new Color(0x3a3430), intensity: 0.6 };
    this.env = null;      // { top, horizon, bottom, sunColor, sunSize, intensity }
    this.sun = null;      // DirectionalLight
    this.pointLights = []; // max. 4
  }
  get isScene() { return true; }
}
