// Lets the server generate a wide landscape, piece by piece, and makes it write every chunk to the world file.
import { world, system } from '@minecraft/server';

const say = (kind, x) => console.warn(`PACKLAB ${kind} ${JSON.stringify(x)}`), OPEN = 300, PATIENCE = 40; // a pack may keep 300 chunks loaded; checks before the rest of a piece is asked for again, chunk by chunk
/** jobs: [x, z, width, depth] in chunks, at most 100 chunks each. */
export function generate(jobs, dimension = 'overworld') {
  system.runTimeout(() => {
    const dim = world.getDimension(dimension), areas = world.tickingAreaManager, y = dim.heightRange.min, open = new Map(), all = jobs.length, seen = new Set(), tries = new Map(); let n = 0, done = 0, used = 0; const lost = [];
    for (const r of ['dodaylightcycle false', 'doweathercycle false', 'domobspawning false', 'dofiretick false', 'randomtickspeed 0', 'sendcommandfeedback false']) try { dim.runCommand('gamerule ' + r); } catch { /* older name */ }
    const spots = ([x, z, w, d]) => Array.from({ length: w * d }, (_, i) => ({ x: (x + i % w) * 16 + 8, y, z: (z + (i / w | 0)) * 16 + 8 }));
    const names = spots => { const out = []; for (const p of spots) for (const h of [-40, 8, 40, 72, 88, 136]) try { const q = { x: p.x, y: h, z: p.z }, n = dim.getBiome(q).id; if (!seen.has(n)) { seen.add(n); out.push([n, q.x, q.y, q.z]); } } catch { /* not loaded */ } if (out.length) say('BIOME', out); }; // the world file only knows numbers
    const run = system.runInterval(() => {
      for (const [id, a] of open) {
        a.left = a.left.filter(p => { try { return !dim.isChunkLoaded(p) || !dim.getBlock(p); } catch { return true; } });
        if (a.left.length && ++a.checks < PATIENCE) continue;
        const missing = new Set(a.left), here = a.spots.filter(p => !missing.has(p)); names(here); for (const p of here) dim.setBlockType(p, 'minecraft:glass');
        for (const p of a.left) { const k = p.x + ',' + p.z, c = (tries.get(k) || 0) + 1; tries.set(k, c); if (c < 4) jobs.push([p.x >> 4, p.z >> 4, 1, 1]); else lost.push([p.x >> 4, p.z >> 4, 1, 1]); } // some chunks need their neighbours or a second request
        if (a.job[2] > 1 && ++done % 20 === 0) say('FAR', [done, all]); 
        // the server only saves chunks in which something changed: one block in the lowest layer
        areas.removeTickingArea(id); open.delete(id); used -= a.job[2] * a.job[3];
      }
      while (jobs.length && open.size < 100 && used + jobs[0][2] * jobs[0][3] <= OPEN) { const job = jobs.shift(), id = 'far' + n++, [x, z, w, d] = job, s = spots(job); areas.createTickingArea(id, { dimension: dim, from: { x: x * 16, y, z: z * 16 }, to: { x: (x + w) * 16 - 1, y, z: (z + d) * 16 - 1 } }).catch(() => { }); used += w * d; open.set(id, { job, spots: s, left: s, checks: 0 }); }
      if (!open.size && !jobs.length) { system.clearRun(run); system.runTimeout(() => say('DONE', { done, lost }), 20); }
    }, 5);
  }, 10);
}
