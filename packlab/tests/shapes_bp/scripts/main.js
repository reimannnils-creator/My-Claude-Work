// Casts 16 x 16 rays from all six sides at each block permutation and prints the hit depths.
// JOBS: [id, states, neighbours?], neighbours: [dx, dy, dz, id, states?]. Blocks with neighbours are all placed
// first and measured ten ticks later, so that the engine has worked out doors, corners and connections itself.
import { world, system, BlockPermutation } from "@minecraft/server";
import { JOBS } from "./jobs.js";
const N = 16, key = ["x", "y", "z"];
const SIDES = { down: [1, -1], up: [1, 1], north: [2, -1], south: [2, 1], west: [0, -1], east: [0, 1] };
let open = 0; const finish = () => --open || console.warn("FORM-FERTIG");
const say = o => console.warn("FORM " + JSON.stringify(o));
const spot = n => ({ x: 2 + 4 * (n % 11), y: 20 + 5 * Math.floor(n / 121), z: 2 + 4 * (Math.floor(n / 11) % 11) });
function* rays(dim, at) {
  const out = {};
  for (const [side, [axis, sign]] of Object.entries(SIDES)) {
    const [u, v] = [0, 1, 2].filter(a => a !== axis), run = [];
    for (let q = 0; q < N; q++) for (let p = 0; p < N; p++) {
      const o = { ...at }, d = { x: 0, y: 0, z: 0 };
      o[key[u]] += (p + 0.5) / N; o[key[v]] += (q + 0.5) / N; o[key[axis]] += sign > 0 ? 1.001 : -0.001; d[key[axis]] = -sign;
      const h = dim.getBlockFromRay(o, d, { includePassableBlocks: true, includeLiquidBlocks: true, maxDistance: 2 });
      const x = h && h.block.x === at.x && h.block.y === at.y && h.block.z === at.z ? Math.round(h.faceLocation[key[axis]] * 1000) || (sign > 0 ? 1000 : 0) : -1;
      run.length && run[run.length - 1][0] === x ? run[run.length - 1][1]++ : run.push([x, 1]);
    }
    out[side] = run.map(([x, n]) => (n > 1 ? `${x}*${n}` : `${x}`)).join(" ");
    yield;
  }
  return out;
}
function* alone(dim, jobs) {
  const at = { x: 24, y: 90, z: 24 }, b = dim.getBlock(at);
  for (const [i, [id, states]] of jobs) {
    try {
      b.setPermutation(BlockPermutation.resolve(id, states));
      const g = rays(dim, at); let r; while (!(r = g.next()).done); // same tick: nothing can pop off
      say({ i, out: r.value });
    } catch (e) { say({ i, error: String(e) }); }
    b.setType("minecraft:air"); yield;
  }
  finish();
}
function* together(dim, jobs) {
  for (const [n, [i, , around]] of jobs.entries()) {
    const at = spot(n), b = dim.getBlock(at);
    try { say({ i, out: yield* rays(dim, at), now: b.permutation.getAllStates(), near: around.map(([x, y, z]) => b.offset({ x, y, z }).typeId) }); } catch (e) { say({ i, error: String(e) }); }
  }
  finish();
}
const wait = system.runInterval(() => {
  const dim = world.getDimension("overworld");
  if (![2, 24, 46].every(x => [2, 24, 46].every(z => dim.getBlock({ x, y: 20, z })))) return;
  system.clearRun(wait);
  const all = JOBS.map((j, i) => [i, j]), near = all.filter(([, j]) => j[2]).map(([i, j]) => [i, j, j[2]]);
  for (const [n, [i, [id, states], around]] of near.entries()) try {
    const b = dim.getBlock(spot(n)); b.setPermutation(BlockPermutation.resolve(id, states));
    for (const [x, y, z, k, st] of around) b.offset({ x, y, z }).setPermutation(BlockPermutation.resolve(k, st ?? {}));
  } catch (e) { say({ i, error: String(e) }); }
  open = (near.length > 0) + (near.length < all.length);
  system.runTimeout(() => { if (near.length) system.runJob(together(dim, near)); if (near.length < all.length) system.runJob(alone(dim, all.filter(([, j]) => !j[2]))); }, 10);
}, 1);
