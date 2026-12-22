// Rules the server cannot measure: textures and block-entity models. Prints one line per broken rule.
import { shape, settle } from '../engine/shapes.js';
const say = (ok, t) => ok || console.log(t), C = 'minecraft:cardinal_direction', mats = (n, s, b) => new Set(shape(n, s, b).q.map(q => q.mat)), box = qs => { const P = qs.flatMap(q => q.p); return [0, 1, 2].map(i => [Math.min(...P.map(p => p[i])), Math.max(...P.map(p => p[i]))]); };
for (const n of ['glass_pane', 'iron_bars', 'white_stained_glass_pane']) { const q = shape(n, {}).q, b = box(q); say(q.length === 6 && [0, 2].every(i => Math.abs(b[i][0] * 16 - 7) + Math.abs(b[i][1] * 16 - 9) < 1e-9), `${n}: einzeln kein Stab`); say(q.every(x => x.mat === 'east'), `${n}: Stab ohne Randtextur`); }
const row = shape('glass_pane', { 'minecraft:connection_east': true, 'minecraft:connection_west': true }).q; say(!row.some(q => q.mat === 'east' && Math.abs(q.n[2]) > .5), 'Scheibenreihe: Randstreifen in der Blockmitte');
const f = box(shape('poppy').q); say(Math.abs((f[0][1] - f[0][0]) * 16 - 14.4) < 1e-6, 'Blume: Kreuz reicht nicht von Ecke zu Ecke');
const at = (n, s, near) => settle(n, s, (x, y, z) => near[`${x},${y},${z}`]);
for (const [d, axis] of [['south', 0], ['north', 0], ['east', 2], ['west', 2]]) { // the first half draws the whole chest, exactly over both blocks
  const c = { name: 'chest', st: { [C]: d } }, step = axis ? [0, 0, 1] : [1, 0, 0], first = at('chest', c.st, { '0,0,0': c, [step.join()]: c }), second = at('chest', c.st, { '0,0,0': c, [step.map(v => -v).join()]: c }), b = box(shape('chest', first).q);
  say(second.pair === 'second' && !shape('chest', second).q.length, `Doppeltruhe ${d}: zweite Hälfte wird doppelt gezeichnet`); say(Math.abs(b[axis][0] - 1 / 16) < 1e-6 && Math.abs(b[axis][1] - 31 / 16) < 1e-6, `Doppeltruhe ${d} liegt falsch: ${JSON.stringify(b)}`);
}
say([...mats('chest', { [C]: 'south' })].every(m => m.startsWith('%textures/entity/chest/')), 'Truhe ohne Truhentextur'); say(shape('enchanting_table').book, 'Verzauberungstisch ohne Buch');
const lid = box(shape('chest', { [C]: 'south' }, { open: 1 }).q); say(lid[1][1] > 1.2, 'offener Deckel steht nicht nach oben');
const bed = box(shape('bed', { direction: 0, head_piece_bit: true }).q); say(Math.abs(bed[1][0]) < 1e-6 && Math.abs(bed[1][1] - 9 / 16) < 1e-6 && Math.abs(bed[0][1] - bed[0][0] - 1) < 1e-6, `Bett liegt falsch: ${JSON.stringify(bed)}`);
