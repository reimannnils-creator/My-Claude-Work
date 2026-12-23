// Vibrant Visuals data files of the pack stack -> values for one time of day (0 = noon, 0.25 = sunset, 0.5 = midnight).
import { hex } from './stack.js';
import { lerpKeys } from './entity.js';

const isKey = v => v && typeof v === 'object' && !Array.isArray(v);
function at(v, t, conv = x => x) {
  if (!isKey(v)) return conv(v);
  const k = Object.entries(v).map(([a, b]) => [+a, conv(b)]).sort((a, b) => a[0] - b[0]), full = [[k[k.length - 1][0] - 1, k[k.length - 1][1]], ...k, [k[0][0] + 1, k[0][1]]];
  return Array.isArray(k[0][1]) ? [0, 1, 2].map(i => lerpKeys(full.map(([a, b]) => [a, b[i]]), t)) : lerpKeys(full, t);
}
export const lin = c => c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const color = (v, t) => lin(at(v, t, hex)), LUM = [.2126, .7152, .0722], lum = c => c[0] * LUM[0] + c[1] * LUM[1] + c[2] * LUM[2], portion = v => Array.isArray(v) ? v.slice(0, 3) : typeof v === 'string' ? hex(v) : [0, 0, 0];
const STANDARD = { lighting: 'minecraft:default_lighting', atmospherics: 'minecraft:default_atmospherics', color_grading: 'minecraft:default_color_grading', water: 'minecraft:default_water' }, ROOT = { lighting: 'lighting', atmospherics: 'atmosphere', color_grading: 'color_grading', water: 'water', cubemap: 'cubemap' };
// the plains use the default set; a pack that only brings a set under its own name is shown with that one
export function pick(stack, key, want) { const own = stack.own(key); return want || (own.length && !own.includes(STANDARD[key]) ? own[own.length - 1] : STANDARD[key]); }

/** Fog of a biome: every part comes from the first of biome and default file that has it. medium: air, weather, water, lava. */
export async function fogOf(stack, biome, medium = 'air') {
  const id = biome && (biome.includes(':') ? biome : `minecraft:${biome}`), c = id && (await stack.doc('client_biome', id))?.['minecraft:client_biome']?.components, first = c?.['minecraft:fog_appearance']?.fog_identifier, sets = [];
  for (const n of [first, 'minecraft:fog_default']) { const d = n && (await stack.doc('fog', n))?.['minecraft:fog_settings']; if (d) sets.push(d); else if (n && n === first) stack.warn(`Nebel "${n}" (Biom "${id}") gibt es nicht`); }
  const find = (...path) => { for (const s of sets) { let v = s; for (const k of path) v = v?.[k]; if (v !== undefined) return v; } }, wet = medium === 'water';
  const dens = find('volumetric', 'density', medium) || (medium === 'weather' ? find('volumetric', 'density', 'air') : null) || {}, co = find('volumetric', 'media_coefficients', wet ? 'water' : 'air') || {}, g = find('volumetric', 'henyey_greenstein_g', wet ? 'water' : 'air')?.henyey_greenstein_g ?? (wet ? .6 : .75), dist = find('distance', medium);
  return { dist: dist && { start: dist.fog_start ?? 0, end: dist.fog_end ?? 1, fixed: dist.render_distance_type === 'fixed', color: hex(dist.fog_color || '#FFFFFF') }, density: dens.max_density ?? 0, uniform: dens.uniform === true, zero: dens.zero_density_height ?? 0, full: dens.max_density_height ?? 0, scatter: portion(co.scattering), absorb: lum(portion(co.absorption)), g: Math.max(-.95, Math.min(.95, g)), given: !!find('volumetric', 'density', medium) };
}
/** How much of the game's water picture in the colour of the biome is left: all of it over clear water, nothing where the pack makes it cloudy. */
const ownWater = (c = {}) => Math.exp(-((c.cdom || 0) * .1 + (c.chlorophyll || 0) * .2 + (c.suspended_sediment || 0) * .1));
/** Light that water swallows per block, from its three concentrations (clear water takes red first). */
export function absorption(p = {}) {
  const cdom = p.cdom ?? 0, chl = p.chlorophyll ?? 0, sed = p.suspended_sediment ?? 0;
  return { absorb: [.24 + cdom * .012 + chl * .045 + sed * .002, .05 + cdom * .055 + chl * .012 + sed * .004, .026 + cdom * .19 + chl * .06 + sed * .009], scatter: [.002 + sed * .0032, .003 + chl * .004 + sed * .0026, .0045 + chl * .0006 + sed * .0014] };
}
export async function environment(stack, t, names = {}, biome = '', weather = '') {
  let surface = null, clear, comp = null; if (biome) { // the biome file says which sets belong to it
    const id = biome.includes(':') ? biome : `minecraft:${biome}`, c = comp = (await stack.doc('client_biome', id))?.['minecraft:client_biome']?.components; if (!c) stack.warn(`Biom "${id}" gibt es nicht`);
    const of = k => c?.[`minecraft:${ROOT[k]}_identifier`]?.[`${ROOT[k]}_identifier`]; names = Object.fromEntries(Object.keys(ROOT).map(k => [k, names[k] ?? of(k)])); surface = c?.['minecraft:water_appearance']?.surface_color; clear = c?.['minecraft:water_appearance']?.surface_opacity;
  }
  const get = async (key, root) => { const id = pick(stack, key, names[key]), d = (await stack.doc(key, id))?.[root]; if (!d && names[key]) stack.warn(`${key} "${id}" gibt es nicht`); return [id, d || {}]; };
  const [lid, L] = await get('lighting', 'minecraft:lighting_settings'), [aid, A] = await get('atmospherics', 'minecraft:atmosphere_settings'), [cid, C] = await get('color_grading', 'minecraft:color_grading_settings'), [wid, W] = await get('water', 'minecraft:water_settings'), own = stack.own('cubemap'), cube = names.cubemap ? (await stack.doc('cubemap', names.cubemap))?.['minecraft:cubemap_settings'] : null; if (names.cubemap && !cube) stack.warn(`cubemap "${names.cubemap}" gibt es nicht`); void own;
  const o = L.directional_lights?.orbital || L.directional_lights || {}, sun = o.sun || {}, moon = o.moon || {}, off = (at(o.orbital_offset_degrees ?? 0, t)) * Math.PI / 180, a = t * 2 * Math.PI, wet = weather === 'thunder' ? .25 : weather === 'rain' ? .4 : 1;
  const pos = [-Math.sin(a), Math.cos(a) * Math.cos(off), Math.cos(a) * Math.sin(off)], si = at(sun.illuminance ?? 100, t) * wet, mi = at(moon.illuminance ?? 0, t) * wet, day = pos[1] >= 0, pale = c => c.map(v => v + (1 - v) * .3), sunCol = pale(at(sun.color ?? [255, 255, 255], t, hex)), moonCol = pale(at(moon.color ?? [163, 182, 255], t, hex)); // the documentation's pictures fit colours of light that are not decoded and a third paler, those of the sky are decoded
  const cg = C.color_grading || {}, mid = cg.midtones || {}, zone = (z, d) => z?.enabled === false || !z ? d : { contrast: z.contrast || d.contrast, gain: z.gain || d.gain, gamma: z.gamma || d.gamma, offset: z.offset || d.offset, saturation: z.saturation || d.saturation };
  const m = zone(mid, { contrast: [1, 1, 1], gain: [1, 1, 1], gamma: [2.2, 2.2, 2.2], offset: [0, 0, 0], saturation: [1, 1, 1] }), hs = A.horizon_blend_stops || {}, wav = W.waves || {}, cau = W.caustics || {}, flash = L.directional_lights?.flash, grey = c => { if (wet === 1) return c; const g = lum(c); return c.map(v => (v * .25 + g * .75) * (wet + .25)); }; // clouds of rain cover the sky
  const E = { orbit: off, ids: { lighting: lid, atmospherics: aid, color_grading: cid, water: wid }, dir: day ? pos : pos.map(v => -v), lux: (day ? si : mi) * Math.min(1, Math.abs(pos[1]) / .05), glow: Math.max(si, mi), light: day ? sunCol : moonCol, sunDir: pos, sunLight: sunCol.map(v => v ** 2.3 * Math.min(1, (si / 14) ** .6)), /* after sunset the glow fades together with the sky */ moonLight: moonCol.map(v => v * Math.min(1, mi)),
    flash: flash ? { lux: at(flash.illuminance ?? 1, t), color: color(flash.color ?? [255, 255, 255], t) } : null,
    ambient: color(L.ambient?.color ?? '#FFFFFF', t).map(v => v * at(L.ambient?.illuminance ?? .02, t)), sky: at(L.sky?.intensity ?? 1, t) * Math.max(Math.max(si, mi) / 100 / wet, .002) ** .6, // sky dims with the brighter of sun and moon: the sun's values run on below the horizon, nothing jumps at sunset
    desat: L.emissive?.desaturation ?? 0,
    zenith: grey(color(A.sky_zenith_color ?? [103, 130, 170], t).map((v, i) => v * (1 + [-.07, .01, .22][i] * Math.min(1, at(A.rayleigh_strength ?? 10, t) / 10)))), /* the air adds blue */ horizon: grey(color(A.sky_horizon_color ?? [183, 189, 198], t)), stops: ['min', 'start', 'mie_start', 'max'].map((k, i) => at(hs[k] ?? [0, .8, .5, .25][i], t)), rayleigh: at(A.rayleigh_strength ?? 10, t), mie: at(A.sun_mie_strength ?? 0, t) * wet, moonMie: at(A.moon_mie_strength ?? 0, t) * wet, glare: at(A.sun_glare_shape ?? 0, t),
    grade: m, hi: zone(cg.highlights, m), lo: zone(cg.shadows, m), hiMin: cg.highlights?.enabled ? cg.highlights.highlightsMin ?? 1 : 1e9, loMax: cg.shadows?.enabled ? cg.shadows.shadowsMax ?? .09 : -1,
    kelvin: cg.temperature?.enabled ? cg.temperature.temperature ?? 6500 : 6500, wb: (cg.temperature?.type ?? 'white_balance') === 'white_balance', tone: C.tone_mapping?.operator || 'generic',
    water: { ...absorption(W.particle_concentrations), tint: lin(hex(surface || '#44AFF5')), opacity: (clear ?? .65) * Math.max(Math.min(1, W.biome_water_color_contribution ?? 0), ownWater(W.particle_concentrations)), share: Math.max(0, Math.min(1, W.biome_water_color_contribution ?? 0)), caustics: cau.enabled === false ? null : { frame: cau.frame_length ?? .05, scale: cau.scale ?? 1, power: cau.power ?? 1, texture: cau.texture || null },
      waves: wav.enabled ? { depth: wav.depth ?? 1, turn: wav.direction_increment ?? 1232.4, frequency: wav.frequency ?? 1, fs: wav.frequency_scaling ?? 1.2, mix: wav.mix ?? .2, octaves: Math.min(30, Math.round(wav.octaves ?? 28)), pull: wav.pull ?? .38, shape: wav.shape ?? 1, speed: wav.speed ?? 2, ss: wav.speed_scaling ?? 1.07 } : null } };
  const cl = cube?.lighting || {}; E.cubemap = cube ? { ambient: at(cl.ambient_light_illuminance ?? 5.625, t), sky: cl.sky_light_contribution ?? 1, direct: cl.directional_light_contribution ?? 0, scattered: cl.affected_by_atmospheric_scattering === true, fogged: cl.affected_by_volumetric_scattering !== false } : { ambient: 5.625, sky: 1, direct: 0, scattered: false, fogged: true };
  E.air = await fogOf(stack, biome, weather ? 'weather' : 'air'); E.waterFog = await fogOf(stack, biome, 'water'); E.nether = comp?.['minecraft:sky_color'] === undefined && /nether|hell|basalt|crimson|warped|soulsand/.test(`${biome}`); E.end = /(^|:)(the_end|end_|small_end)/.test(`${biome}`); if (E.nether) { E.lux = 0; E.sky = Math.max(E.sky, .02); } if (E.end) { E.lux *= .42; E.air.scatter = E.air.scatter.map((v, i) => v * [.42, .3, .5][i]); } // the files give the End the light of a clear noon; in the game its ground is dimmer and its haze violet
  return E;
}
/** Between two biomes: everything that is a number flows over, names change half-way. */
export function blend(a, b, k) {
  if (typeof a === 'boolean' && typeof b === 'boolean') { a = +a; b = +b; } if (typeof a === 'number' && typeof b === 'number') return Math.max(Math.abs(a), Math.abs(b)) > 1e8 ? k < .5 ? a : b : a + (b - a) * k;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((v, i) => blend(v, b[i], k)); if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) return Object.fromEntries(Object.keys({ ...a, ...b }).map(n => [n, blend(a[n], b[n], k)])); return k < .5 ? a : b;
}
/** Deep under the ground no sky is left: only lamps, a little light for the eye and dark air in the distance. */
export const cavern = E => ({ ...E, nether: true, lux: 0, sky: 0, rayleigh: 0, mie: 0, moonMie: 0, zenith: [.0025, .003, .0045], horizon: [.0025, .003, .0045], air: { ...E.air, dist: { start: 14, end: 104 }, scatter: E.air.scatter?.map(() => 0) } });
/** Reach of the haze between the open (k 0) and the dark air of a cave or the Nether (k 1); its start always stays in front of its end. */
export const murk = (open, dark, k) => { const mid = (a, b) => 1 / (k / a + (1 - k) / b); return { start: mid(Math.max(dark.start, .5), open?.start ?? 1800), end: mid(dark.end, open?.end ?? 2000) }; };
/** Files that count for the whole world: shadows, colours of light sources, stand-in values for things without PBR textures. */
export async function globals(stack) {
  const read = async (f, root) => { const l = await stack.merged(f); let r = null; for (const [, j] of l) r = { ...r, ...(j[root] || {}) }; return r; }, sh = await read('shadows/global.json', 'minecraft:shadow_settings') || {}, fall = await read('pbr/global.json', 'minecraft:pbr_fallback_settings') || {}, loc = await read('local_lighting/local_lighting.json', 'minecraft:local_light_settings'), old = await read('point_lights/global.json', 'minecraft:point_light_settings');
  const mers = v => { v = v?.global_metalness_emissive_roughness_subsurface; if (typeof v === 'string') { const h = v.replace('#', ''), n = h.length === 8 ? [2, 4, 6, 0] : [0, 2, 4]; v = n.map(i => parseInt(h.slice(i, i + 2), 16)); } return v ? [0, 1, 2, 3].map(i => (v[i] ?? 0) / 255) : [0, 0, 1, 0]; }, lamps = {};
  const put = (id, c, point) => { lamps[id.includes(':') ? id : 'minecraft:' + id] = { color: lin(hex(c)), point }; }; for (const [id, c] of Object.entries(LAMPS)) put(id, c, true); for (const [id, c] of Object.entries(old?.colors || {})) put(id, c, true); for (const [id, c] of Object.entries(loc || {})) if (id !== 'description' && c?.light_color) put(id, c.light_color, c.light_type !== 'static_light');
  return { blocky: sh.shadow_style === 'blocky_shadows' ? sh.texel_size || 16 : 0, fallback: { blocks: mers(fall.blocks), actors: mers(fall.actors), particles: mers(fall.particles), items: mers(fall.items) }, lamps };
}
const LAMPS = { torch: '#EFE39D', wall_torch: '#EFE39D', redstone_torch: '#FF0000', end_rod: '#FFFFFF', lantern: '#CE8133', soul_lantern: '#00FFFF', soul_torch: '#00FFFF', sea_pickle: '#FFFFFF', copper_torch: '#B8EF8D' };
for (const c of ['', 'white_', 'orange_', 'magenta_', 'light_blue_', 'yellow_', 'lime_', 'pink_', 'gray_', 'light_gray_', 'cyan_', 'purple_', 'blue_', 'brown_', 'green_', 'red_', 'black_']) for (const k of ['candle', 'candle_cake']) LAMPS[c + k] = '#EFE39D';
for (const c of ['', 'exposed_', 'weathered_', 'oxidized_']) for (const w of ['', 'waxed_']) LAMPS[w + c + 'copper_lantern'] = '#B8EF8D';
