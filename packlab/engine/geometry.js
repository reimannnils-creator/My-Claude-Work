// Bedrock geometry (all format versions) -> quads per bone. The file's X axis is mirrored against world space.
import { ident, mul, trans, rotZYX, scale, point, dir } from './mat.js';

export function parseGeometryFile(json, out = new Map()) {
  for (const g of json['minecraft:geometry'] || []) {
    const d = g.description || {};
    out.set(d.identifier, { id: d.identifier, tw: d.texture_width || 64, th: d.texture_height || 64, bones: g.bones || [], desc: d, parent: null });
  }
  for (const [k, g] of Object.entries(json)) if (k.startsWith('geometry.')) {
    const [id, parent] = k.split(':');
    out.set(id, { id, tw: g.texturewidth || 64, th: g.textureheight || 64, bones: g.bones || [], desc: { visible_bounds_width: g.visible_bounds_width }, parent: parent || null });
  }
  return out;
}

export function flattenGeometry(all, id, seen = new Set()) { // resolves legacy "child:parent" inheritance
  const g = all.get(id); if (!g || !g.parent || seen.has(id)) return g || null; seen.add(id);
  const p = flattenGeometry(all, g.parent, seen); if (!p) return g;
  const bones = new Map(p.bones.map(b => [b.name, b]));
  const box = (b, c) => [c.origin, c.size, c.inflate ?? b.inflate ?? 0].join();
  for (const b of g.bones) { // cubes come on top of the inherited ones (the witch's wart on the villager's nose, the wool on the sheared sheep) unless the bone says "reset"; the same box twice counts once
    const q = bones.get(b.name), own = new Set((b.cubes || []).map(c => box(b, c)));
    bones.set(b.name, b.reset || !q ? b : { ...q, ...b, cubes: [...(q.cubes || []).filter(c => !own.has(box(q, c))).map(c => ({ ...c, inflate: c.inflate ?? q.inflate ?? 0, mirror: c.mirror ?? q.mirror })), ...(b.cubes || [])] });
  }
  return { ...g, tw: g.tw || p.tw, th: g.th || p.th, bones: [...bones.values()] };
}

const FACES = { // corner order: top-left, top-right, bottom-right, bottom-left, seen from outside
  north: [[1, 1, 0], [0, 1, 0], [0, 0, 0], [1, 0, 0], [0, 0, -1]], south: [[0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1], [0, 0, 1]],
  east: [[1, 1, 1], [1, 1, 0], [1, 0, 0], [1, 0, 1], [1, 0, 0]], west: [[0, 1, 0], [0, 1, 1], [0, 0, 1], [0, 0, 0], [-1, 0, 0]],
  up: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1], [0, 1, 0]], down: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0], [0, -1, 0]],
};
export { FACES };

function boxUV([u, v], [x, y, z], mirror) {
  x = Math.floor(x + 1e-6); y = Math.floor(y + 1e-6); z = Math.floor(z + 1e-6);
  const f = { east: [u, v + z, z, y], north: [u + z, v + z, x, y], west: [u + z + x, v + z, z, y], south: [u + 2 * z + x, v + z, x, y], up: [u + z + x, v + z, -x, -z], down: [u + z + 2 * x, v, -x, z] };
  if (mirror) { [f.east, f.west] = [f.west, f.east]; for (const k in f) f[k] = [f[k][0] + f[k][2], f[k][1], -f[k][2], f[k][3]]; }
  return f;
}

/** Returns bones [{name,parent,pivot,rot,quads:[{p:[4],n,uv:[4],mat}]}] in 1/16 block, world-handed. uv is normalised. */
export function buildBones(geo, warn = () => {}) {
  return geo.bones.map(b => {
    const pv = b.pivot || [0, 0, 0], r = b.rotation || [0, 0, 0], bind = b.bind_pose_rotation, quads = [];
    for (const c of b.cubes || []) {
      const s = c.size || [0, 0, 0], o = c.origin || [0, 0, 0], inf = c.inflate ?? b.inflate ?? 0;
      const lo = [-(o[0] + s[0]) - inf, o[1] - inf, o[2] - inf], sz = s.map(v => v + 2 * inf);
      let m = ident();
      if (c.rotation) { const p = c.pivot || [o[0] + s[0] / 2, o[1] + s[1] / 2, o[2] + s[2] / 2]; m = mul(mul(trans(-p[0], p[1], p[2]), rotZYX(-c.rotation[0], -c.rotation[1], c.rotation[2])), trans(p[0], -p[1], -p[2])); }
      const box = Array.isArray(c.uv) ? boxUV(c.uv, s, c.mirror ?? b.mirror) : null;
      if (!box && !c.uv) warn(`Würfel ohne UV in Knochen "${b.name}"`);
      for (const [face, F] of Object.entries(FACES)) {
        let q, mat = '*', rot = 0;
        if (box) { if (!sz.every((v, i) => F[4][i] || v > 0)) continue; q = box[face]; }
        else {
          const f = c.uv?.[face]; if (!f) continue;
          const w = f.uv_size || { up: [s[0], s[2]], down: [s[0], s[2]], east: [s[2], s[1]], west: [s[2], s[1]] }[face] || [s[0], s[1]];
          q = [f.uv[0], f.uv[1], w[0], w[1]]; if (face === 'up' || face === 'down') q = [q[0] + q[2], q[1] + q[3], -q[2], -q[3]];
          mat = f.material_instance || '*'; rot = ((f.uv_rotation || 0) / 90) & 3;
        }
        const U = q[0] / geo.tw, V = q[1] / geo.th, W = q[2] / geo.tw, H = q[3] / geo.th;
        const uv = [[U, V], [U + W, V], [U + W, V + H], [U, V + H]];
        quads.push({ p: F.slice(0, 4).map(k => point(m, [lo[0] + k[0] * sz[0], lo[1] + k[1] * sz[1], lo[2] + k[2] * sz[2]])), n: dir(m, F[4]), uv: uv.map((_, i) => uv[(i - rot + 4) & 3]), mat, face });
      }
    }
    if (b.poly_mesh) polyMesh(b.poly_mesh, geo, quads, warn);
    if (bind) { const m = mul(mul(trans(-pv[0], pv[1], pv[2]), rotZYX(-bind[0], -bind[1], bind[2])), trans(pv[0], -pv[1], -pv[2])); for (const q of quads) { q.p = q.p.map(v => point(m, v)); q.n = dir(m, q.n); } } // turns the cubes only: child bones already stand where they belong
    if (b.texture_meshes) warn(`texture_meshes in Knochen "${b.name}" wird nicht gezeichnet`);
    return { name: b.name, key: (b.name || '').toLowerCase(), parent: b.parent?.toLowerCase(), pivot: [-pv[0], pv[1], pv[2]], rot: [-r[0], -r[1], r[2]], quads };
  });
}

function polyMesh(pm, geo, quads, warn) {
  const k = pm.normalized_uvs ? 1 : 0; let polys = pm.polys;
  if (typeof polys === 'string') { const n = polys === 'tri_list' ? 3 : 4, cnt = pm.positions.length; polys = []; for (let i = 0; i + n <= cnt; i += n) polys.push(Array.from({ length: n }, (_, j) => [i + j, i + j, i + j])); }
  for (const poly of polys) {
    const v = poly.length === 3 ? [...poly, poly[2]] : poly; if (v.length !== 4) { warn('poly_mesh mit ungültiger Fläche'); continue; }
    const n = pm.normals?.[v[0][1]] || [0, 1, 0];
    quads.push({ p: v.map(a => { const q = pm.positions[a[0]]; return [-q[0], q[1], q[2]]; }), n: [-n[0], n[1], n[2]], uv: v.map(a => { const t = pm.uvs[a[2]]; return k ? [t[0], 1 - t[1]] : [t[0] / geo.tw, 1 - t[1] / geo.th]; }), mat: '*', face: 'mesh' });
  }
}

/** Bone matrices. pose: key -> {rot:[x,y,z] (file space, degrees), pos, scale}. */
export function boneMatrices(bones, pose = {}) {
  const byKey = new Map(bones.map(b => [b.key, b])), done = new Map();
  const get = (b, depth = 0) => {
    if (done.has(b.key)) return done.get(b.key);
    const a = pose[b.key] || {}, r = a.rot || [0, 0, 0], p = a.pos || [0, 0, 0], s = a.scale || [1, 1, 1], v = b.pivot;
    const local = mul(mul(mul(trans(v[0] - p[0], v[1] + p[1], v[2] + p[2]), rotZYX(b.rot[0] - r[0], b.rot[1] - r[1], b.rot[2] + r[2])), scale(...s)), trans(-v[0], -v[1], -v[2]));
    const par = b.parent && depth < 64 && byKey.get(b.parent), m = par ? mul(get(par, depth + 1), local) : local;
    done.set(b.key, m); return m;
  };
  return bones.map(b => get(b));
}
