// Vibrant Visuals data files of the pack stack -> values for one time of day (0 = noon, 0.25 = sunset, 0.5 = midnight).
import { hex } from './stack.js';
import { lerpKeys } from './entity.js';

const isKey = v => v && typeof v === 'object' && !Array.isArray(v);
function at(v, t, conv = x => x) {
  if (!isKey(v)) return conv(v);
  const k = Object.entries(v).map(([a, b]) => [+a, conv(b)]).sort((a, b) => a[0] - b[0]), full = [[k[k.length - 1][0] - 1, k[k.length - 1][1]], ...k, [k[0][0] + 1, k[0][1]]];
  return Array.isArray(k[0][1]) ? [0, 1, 2].map(i => lerpKeys(full.map(([a, b]) => [a, b[i]]), t)) : lerpKeys(full, t);
}
const lin = c => c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), color = (v, t) => lin(at(v, t, hex));
const STANDARD = { lighting: 'minecraft:default_lighting', atmospherics: 'minecraft:default_atmospherics', color_grading: 'minecraft:default_color_grading' };
// the plains use the default set; a pack that only brings a set under its own name is shown with that one
export function pick(stack, key, want) { const own = stack.own(key); return want || (own.length && !own.includes(STANDARD[key]) ? own[own.length - 1] : STANDARD[key]); }

export async function environment(stack, t, names = {}, biome = '') {
  if (biome) { // the biome file says which sets belong to it
    const id = biome.includes(':') ? biome : `minecraft:${biome}`, c = (await stack.doc('client_biome', id))?.['minecraft:client_biome']?.components; if (!c) stack.warn(`Biom "${id}" gibt es nicht`);
    const of = k => c?.[`minecraft:${k}_identifier`]?.[`${k}_identifier`]; names = { lighting: of('lighting'), atmospherics: of('atmosphere'), color_grading: of('color_grading'), ...names };
  }
  const get = async (key, root) => { const id = pick(stack, key, names[key]), d = (await stack.doc(key, id))?.[root]; if (!d && names[key]) stack.warn(`${key} "${id}" gibt es nicht`); return [id, d || {}]; };
  const [lid, L] = await get('lighting', 'minecraft:lighting_settings'), [aid, A] = await get('atmospherics', 'minecraft:atmosphere_settings'), [cid, C] = await get('color_grading', 'minecraft:color_grading_settings');
  const o = L.directional_lights?.orbital || L.directional_lights || {}, sun = o.sun || {}, moon = o.moon || {}, off = (at(o.orbital_offset_degrees ?? 0, t)) * Math.PI / 180, a = t * 2 * Math.PI;
  const pos = [-Math.sin(a), Math.cos(a) * Math.cos(off), Math.cos(a) * Math.sin(off)], si = at(sun.illuminance ?? 100, t), mi = at(moon.illuminance ?? 0, t), day = pos[1] >= 0;
  const cg = C.color_grading || {}, mid = cg.midtones || {}, zone = (z, d) => z?.enabled === false || !z ? d : { contrast: z.contrast || d.contrast, gain: z.gain || d.gain, gamma: z.gamma || d.gamma, offset: z.offset || d.offset, saturation: z.saturation || d.saturation };
  const m = zone(mid, { contrast: [1, 1, 1], gain: [1, 1, 1], gamma: [2.2, 2.2, 2.2], offset: [0, 0, 0], saturation: [1, 1, 1] }), hs = A.horizon_blend_stops || {};
  return { orbit: off, ids: { lighting: lid, atmospherics: aid, color_grading: cid }, dir: day ? pos : pos.map(v => -v), lux: day ? si : mi, light: day ? color(sun.color ?? [255, 255, 255], t) : color(moon.color ?? [163, 182, 255], t), sunDir: pos, sunLight: color(sun.color ?? [255, 255, 255], t).map(v => v * Math.min(1, si)),
    ambient: color(L.ambient?.color ?? '#FFFFFF', t).map(v => v * at(L.ambient?.illuminance ?? .02, t)), sky: at(L.sky?.intensity ?? 1, t) * Math.max((day ? si : mi) / 100, .002) ** .6, // sky dims with the sun or moon
    desat: L.emissive?.desaturation ?? 0,
    zenith: color(A.sky_zenith_color ?? [103, 130, 170], t), horizon: color(A.sky_horizon_color ?? [183, 189, 198], t), stops: ['min', 'start', 'mie_start', 'max'].map(k => at(hs[k] ?? 0, t)), mie: at(A.sun_mie_strength ?? 0, t), glare: at(A.sun_glare_shape ?? 0, t),
    grade: m, hi: zone(cg.highlights, m), lo: zone(cg.shadows, m), hiMin: cg.highlights?.enabled ? cg.highlights.highlightsMin ?? 1 : 1e9, loMax: cg.shadows?.enabled ? cg.shadows.shadowsMax ?? .09 : -1,
    kelvin: cg.temperature?.enabled ? cg.temperature.temperature ?? 6500 : 6500, wb: cg.temperature?.type === 'white_balance', tone: C.tone_mapping?.operator || 'generic' };
}
