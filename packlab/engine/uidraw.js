// Draws a laid-out screen (ui.js) with the game's textures onto a 2D canvas, pixel exact at whole gui scales.
import { Defs, Screen, truthy } from './ui.js';
import { guiScale, platform, gameData, SCREENS, ORE, MENU, durability, meadow } from './uidata.js';
import { Font } from './uifont.js';
import { Items } from './uiitems.js';

const NAMES = { white: [1, 1, 1], black: [0, 0, 0], red: [1, .33, .33], green: [.33, 1, .33], blue: [.33, .33, 1], yellow: [1, 1, .33], gray: [.5, .5, .5], grey: [.5, .5, .5], orange: [1, .66, 0], purple: [.66, 0, .66], cyan: [.33, 1, 1] };
export const colour = v => { if (Array.isArray(v) && v.slice(0, 3).every(x => typeof x === 'number')) return v.length > 3 ? v.slice(0, 4) : v; if (typeof v === 'string') { const m = /^#?([0-9a-f]{6})$/i.exec(v); if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255); return NAMES[v] || null; } return null; };
const SILENT = /^(debug_screen_renderer|camera_renderer|flying_item_renderer|editor_\w+|web_view_renderer|credits_renderer|vignette_renderer|hotbar_cooldown_renderer|horse_jump_renderer|dash_renderer|bundle_tooltip_renderer|progress_indicator_renderer|trial_time_renderer|animated_gif_renderer)$/; // nothing to see in a still picture

const signs = v => [...new Set(JSON.stringify(v).match(/[\ue000-\uf8ff]/g) || [])].join(''); // icons a pack keeps in font/glyph_XX.png
export class UI {
  constructor(stack, base) { this.stack = stack; this.base = base; this.images = new Map(); this.tints = new Map(); }
  async open(lang = 'de_DE') { const get = async p => (await fetch(`${this.base}/${p}`)).json(), u = await get('ui'); this.defs = new Defs(u.files, u.globals); this.defs.notes.push(...(u.notes || [])); this.signs = signs(u); this.ids = await get('ids'); await this.language(lang); this.font = await new Font().open(this.stack, this.base); this.items = new Items(this.stack); this.own = {}; for (const id of this.stack.own('item')) { const c = (await this.stack.doc('item', id))?.['minecraft:item']?.components || {}, dn = c['minecraft:display_name']; this.own[id] = { name: typeof dn === 'string' ? dn : dn?.value, durability: c['minecraft:durability']?.max_durability }; } return this; }
  async language(l) { if (this.code !== l) { this.lang = await (await fetch(`${this.base}/lang/${l}`)).json(); this.code = l; this.words = signs(this.lang); } }
  resolve(name, pocket) { const s = SCREENS[name]; if (s) return s[pocket && s[1] ? 1 : 0]; if (this.defs.get(name)) return name; for (const ns in this.defs.ns) if (this.defs.ns[ns][name]) return `${ns}.${name}`; throw new Error(`Bildschirm "${name}" gibt es nicht`); }
  async build(o, w, h) { // -> Screen with layout
    const state = { ...o.state, platform: o.platform || o.state?.platform, profile: o.profile || o.state?.profile }, s = o.scale || guiScale(w, h, o.less), ref = this.resolve(o.screen || 'hud', platform(state.platform, state.profile).$pocket_screen); if (/^chest\./.test(ref) && !state.container_title) state.container_title = { small: 'container.chest', large: 'container.chestDouble', ender: 'container.enderchest', shulker: 'container.shulkerBox', barrel: 'container.barrel' }[/\.(\w+?)_/.exec(ref)?.[1]];
    const data = gameData({ screen: Object.keys(SCREENS).find(k => k === o.screen || SCREENS[k].includes(ref)), ...state }, { lang: this.lang, ids: this.ids, items: this.own }); data.time = o.time ?? o.t; await this.font.load(JSON.stringify([state.title, state.chat, state.form, state.actionbar, state.scoreboard, state.hotbar]) + (o.glyphs || '') + this.signs + this.words); this.s = s; this.w = w; this.h = h; const sc = this.screen = new Screen(this.defs, ref, data, this.font, [w / s, h / s]); if (!sc.root) throw new Error(`Bildschirm "${ref}" lässt sich nicht aufbauen`); sc.ref = ref; this.failed = new Set(); return sc;
  }
  async image(path) { // texture with its nine-slice data; canvas made on demand
    if (!this.images.has(path)) this.images.set(path, (async () => { const p = path.replace(/\.(png|tga|jpe?g)$/i, ''); let t = await this.stack.rgba(p); if (!t && /(^|\/)White$/.test(p)) return { w: 2, h: 2, data: new Uint8Array(16).fill(255), meta: { nineslice_size: 1, base_size: [2, 2] } }; if (!t) return null; const m = await (await fetch(`${this.base}/slice/${p.split('/').map(encodeURIComponent).join('/')}`)).json(); return { w: t.w, h: t.h, data: t.data, meta: m }; })()); return this.images.get(path);
  }
  tint(path, img, color, gray) {
    const c = color || [1, 1, 1], key = `${path}|${c.map(v => Math.round(v * 255)).join()}|${gray ? 1 : 0}`; let cv = this.tints.get(key); if (cv) return cv; cv = new OffscreenCanvas(img.w, img.h); const x = cv.getContext('2d'), d = x.createImageData(img.w, img.h), s = img.data, o = d.data; for (let i = 0; i < s.length; i += 4) { let r = s[i], g = s[i + 1], b = s[i + 2]; if (gray) r = g = b = .299 * r + .587 * g + .114 * b; o[i] = r * c[0]; o[i + 1] = g * c[1]; o[i + 2] = b * c[2]; o[i + 3] = s[i + 3]; } x.putImageData(d, 0, 0); this.tints.set(key, cv); return cv;
  }
  R(r) { const s = this.s, x = Math.round(r.x * s + 1e-4), y = Math.round(r.y * s + 1e-4); return [x, y, Math.round((r.x + r.w) * s + 1e-4) - x, Math.round((r.y + r.h) * s + 1e-4) - y]; }
  async paint(ctx, panorama = MENU.test(this.screen.ref)) {
    ctx.imageSmoothingEnabled = false; const sc = this.screen, L = sc.list(), pre = []; this.cross = false; for (const c of L) if (c.type === 'image') { const p = this.path(c); if (p) pre.push(this.image(p)); } await Promise.all(pre); this.drawn = 0;
    if (panorama) await this.panorama(ctx, { x: 0, y: 0, w: this.w / this.s, h: this.h / this.s });
    const aim = /^hud\./.test(sc.ref) && sc.data.globals['#hud_visible'] && !sc.data.globals['#using_touch'] && !L.some(c => c.p.renderer === 'cursor_renderer') && (() => this.crosshair(ctx, { x: this.w / this.s / 2 - 8, y: this.h / this.s / 2 - 8, w: 16, h: 16 }));
    for (const c of L) { if (aim && !this.cross && c.z > sc.root.z + 4) await aim(); /* a screen of its own with layer 4: windows of the HUD lie above it */ if (c.alpha <= 0 && c.type !== 'label') continue; const r = c.rect; if (c.type !== 'image' && c.type !== 'label' && c.type !== 'custom') continue; ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, c.alpha)); if (c.clip && c.p.allow_clipping !== false) { const q = this.R(c.clip); ctx.beginPath(); ctx.rect(...q); ctx.clip(); } if (c.type === 'image') await this.sprite(ctx, c, r); else if (c.type === 'label') this.label(ctx, c, r); else await this.custom(ctx, c, r); ctx.restore(); this.drawn++; }
    if (aim && !this.cross) await aim();
    return this.report(L);
  }
  async crosshair(ctx, r) { this.cross = true; ctx.save(); ctx.globalCompositeOperation = 'difference'; await this.tex(ctx, 'textures/gui/icons', r.x, r.y, 16, 16, { uv: [0, 0], uvs: [16, 16] }); ctx.restore(); } // inverts what is behind it
  path(c) { let p = c.get('texture'); if (typeof p === 'string' && p[0] === '#') p = c.bag[p]; if (typeof p !== 'string' || !p) return null; if (/^https?:/.test(p)) { this.note(`${c.path}: Bild aus dem Internet wird nicht geladen`); return null; } return p; }
  note(t) { this.failed.add(t); }
  async sprite(ctx, c, r) {
    let p = this.path(c); if (!p) return; const img = await this.image(p); if (!img) { if (c.own || c.get('allow_debug_missing_texture') !== false) this.note(`Textur fehlt: ${p} (${c.path})`); return; }
    const col = colour(c.get('color')), lock = !c.enabled && typeof c.get('locked_alpha') === 'number' ? c.get('locked_alpha') : 1; ctx.globalAlpha *= lock; this.draw(ctx, p, img, r, { color: col, gray: truthy(c.get('grayscale')), uv: c.get('uv'), uvs: c.get('uv_size'), base: c.get('base_size'), slice: c.get('nineslice_size'), tiled: c.get('tiled'), tscale: c.get('tiled_scale'), fill: truthy(c.get('fill')), keep: c.get('keep_ratio') !== false, dir: c.get('clip_direction'), ratio: Number(c.get('clip_ratio')) || 0, exact: c.get('clip_pixelperfect') !== false, smooth: truthy(c.get('bilinear')) });
  }
  draw(ctx, key, img, r, o = {}) { // r in gui pixels
    const cv = this.tint(key, img, o.color, o.gray), m = img.meta || {}, base = m.base_size && !o.base ? m.base_size : Array.isArray(o.base) ? o.base : [img.w, img.h], kx = img.w / base[0], ky = img.h / base[1]; let sl = o.slice ?? m.nineslice_size; if (typeof sl === 'number') sl = [sl, sl, sl, sl]; if (!Array.isArray(sl) || !sl.some(Boolean)) sl = m.nineslice_size !== undefined || o.slice !== undefined ? [0, 0, 0, 0] : null;
    let U = [0, 0, img.w, img.h]; if (Array.isArray(o.uvs) || Array.isArray(o.uv)) { const u = Array.isArray(o.uv) ? o.uv : [0, 0], z = Array.isArray(o.uvs) ? o.uvs : base; U = [Number(u[0]) * kx || 0, Number(u[1]) * ky || 0, Number(z[0]) * kx || img.w, Number(z[1]) * ky || img.h]; sl = null; }
    ctx.imageSmoothingEnabled = !!o.smooth; if (o.dir && o.ratio) { r = { ...r }; ctx.save(); const v = Math.max(0, 1 - o.ratio), a = o.dir === 'left' || o.dir === 'right' ? 'w' : 'h', full = r[a], left = o.exact ? Math.round(full * v) : full * v, q = { ...r }; if (o.dir === 'center') { q.w = r.w * v; q.x += (r.w - q.w) / 2; } else { q[a] = left; if (o.dir === 'right') q.x += full - left; if (o.dir === 'down') q.y += full - left; } ctx.beginPath(); ctx.rect(...this.R(q)); ctx.clip(); }
    if (sl) this.nine(ctx, cv, r, sl, kx, ky, img); else if (o.tiled && o.tiled !== 'false') { const [ax, ay] = Array.isArray(o.tscale) ? o.tscale : [1, 1], tw = o.tiled === 'y' ? r.w : U[2] / kx * ax, th = o.tiled === 'x' ? r.h : U[3] / ky * ay; ctx.save(); ctx.beginPath(); ctx.rect(...this.R(r)); ctx.clip(); if (tw > .2 && th > .2 && r.w / tw * r.h / th < 40000) for (let y = 0; y < r.h - 1e-6; y += th) for (let x = 0; x < r.w - 1e-6; x += tw) ctx.drawImage(cv, ...U, ...this.R({ x: r.x + x, y: r.y + y, w: tw, h: th })); ctx.restore(); }
    else { let q = r; if (!o.fill && o.keep && !o.dir && U[2] && U[3]) { const k = Math.min(r.w / U[2], r.h / U[3]), w = U[2] * k, h = U[3] * k; q = { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }; } const d = this.R(q); if (d[2] > 0 && d[3] > 0) ctx.drawImage(cv, ...U, ...d); }
    if (o.dir && o.ratio) ctx.restore(); ctx.imageSmoothingEnabled = false;
  }
  nine(ctx, cv, r, [l, t, R, b], kx, ky, img) { const fx = Math.min(1, r.w / Math.max(l + R, 1e-6)), fy = Math.min(1, r.h / Math.max(t + b, 1e-6)), X = [0, l * kx, img.w - R * kx, img.w], Y = [0, t * ky, img.h - b * ky, img.h], x = [r.x, r.x + l * fx, r.x + r.w - R * fx, r.x + r.w], y = [r.y, r.y + t * fy, r.y + r.h - b * fy, r.y + r.h]; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { let w = X[i + 1] - X[i], h = Y[j + 1] - Y[j]; const d = this.R({ x: x[i], y: y[j], w: x[i + 1] - x[i], h: y[j + 1] - y[j] }); if (d[2] <= 0 || d[3] <= 0) continue; /* a middle without texels repeats the neighbouring one: 1x1 pictures with a slice of 1 are Mojang's solid fills */ const sx = w > 0 ? X[i] : (w = 1, Math.max(0, X[i] - 1)), sy = h > 0 ? Y[j] : (h = 1, Math.max(0, Y[j] - 1)); ctx.drawImage(cv, sx, sy, w, h, ...d); } }
  label(ctx, c, r) {
    const t = this.screen.text(c); if (t === '') return; let a = c.alpha; if (!c.enabled && typeof c.get('locked_alpha') === 'number') a = c.get('locked_alpha'); if (a <= 0) return; ctx.globalAlpha = Math.min(1, a); let col = colour(c.get('color')) || [1, 1, 1]; if (!c.enabled) col = colour(c.get('locked_color')) || col; if (col.length > 3) { ctx.globalAlpha *= col[3]; col = col.slice(0, 3); }
    const from = c.p.anchor_from || 'left', own = [].concat(c.get('size') ?? 'default')[0], al = c.get('text_alignment') || (own === 'default' || /left/.test(from) ? 'left' : /right/.test(from) ? 'right' : 'center'), k = this.font.scale(c), pad = Number(c.get('line_padding')) || 0, n = Math.max(1, Math.floor((r.h + .6) / (10 * k + pad))), ft = c.get('font_type'); if (ft && !/^(default|unicode|smooth|rune|\$.*)$/.test(ft)) this.note(`Schriftart "${ft}" liegt nicht vor, die Standardschrift springt ein`);
    this.font.draw(ctx, t, r, this.s, { color: col, shadow: truthy(c.get('shadow')), align: al, scale: k, pad, hyphen: !c.get('hide_hyphen'), wrap: r.w, maxLines: n });
  }
  async tex(ctx, p, x, y, w, h, o = {}) { const i = await this.image(p); if (i) this.draw(ctx, p, i, { x, y, w, h }, { fill: true, ...o }); else this.note(`Textur fehlt: ${p}`); return i; }
  // --- parts painted by the engine itself ("type": "custom")
  async custom(ctx, c, r) {
    const n = c.get('renderer'), S = this.screen.data.state, u = 'textures/ui/', G = this.screen.data.globals; if (SILENT.test(n)) return;
    const row = async (count, full, half, back, x, y, dir) => { for (let i = 0; i < 10; i++) { const X = x + dir * i * 8, v = count - i * 2; if (back) await this.tex(ctx, u + back, X, y, 9, 9); if (v >= 2) await this.tex(ctx, u + full, X, y, 9, 9); else if (v >= 1) await this.tex(ctx, u + half, X, y, 9, 9); } };
    switch (n) {
      case 'cursor_renderer': return this.crosshair(ctx, r);
      case 'heart_renderer': { const k = { poison: 'poison_', wither: 'wither_', freeze: 'freeze_' }[S.heart] || '', max = Math.ceil((S.max_health || 20) / 2), hp = Math.ceil(S.health), ab = S.absorption || 0; for (let i = 0; i < max + Math.ceil(ab / 2); i++) { const X = r.x + i % 10 * 8, Y = r.y - Math.floor(i / 10) * 10, a = i >= max, v = a ? ab - (i - max) * 2 : hp - i * 2, f = a ? 'absorption_heart' : k + 'heart'; await this.tex(ctx, u + 'heart_background', X, Y, 9, 9); if (v >= 1) await this.tex(ctx, u + f + (v >= 2 ? '' : '_half'), X, Y, 9, 9); } return; }
      case 'armor_renderer': { if (!(S.armor > 0)) return; const rows = Math.ceil((Math.ceil((S.max_health || 20) / 2) + Math.ceil((S.absorption || 0) / 2)) / 10); return row(S.armor, 'armor_full', 'armor_half', 'armor_empty', r.x, r.y - rows * 10, 1); }
      case 'hunger_renderer': { const e = S.effects?.some(x => /hunger/.test(x.id || x)) ? 'hunger_effect_' : 'hunger_'; return row(S.hunger, e + 'full', e + 'half', 'hunger_background', r.x + r.w - 9, r.y, -1); }
      case 'bubbles_renderer': { if (S.air === undefined) return; for (let i = 0; i < Math.ceil(S.air); i++) await this.tex(ctx, u + 'bubble', r.x + r.w - 9 - i * 8, r.y, 9, 9); return; }
      case 'horse_heart_renderer': return S.mount_health ? row(S.mount_health, 'horse_heart', 'horse_heart_half', 'heart_background', r.x + r.w - 9, r.y, -1) : undefined;
      case 'hotbar_renderer': { const i = c.coll?.index ?? 0; await this.tex(ctx, `${u}hotbar_${i % 9}`, r.x, r.y, 20, 22); return; }
      case 'hotbar_slots_renderer': return this.slots(ctx, c, r);
      case 'inventory_item_renderer': { let d = c.bag['#item_renderer_data'], id = d?.item; const aux = Number(c.bag['#item_id_aux']); if (!id && aux > 0) { const raw = Math.floor(aux / 65536); id = Object.keys(this.ids).find(k => this.ids[k] === raw); if (!id) this.note(`Item-ID ${raw} ist unbekannt (${c.path})`); } if (!id) return; if (truthy(c.bag['#disabled_filter_visible'])) ctx.globalAlpha *= .5; return this.item(ctx, id, r, d?.glint); }
      case 'progress_bar_renderer': return this.progress(ctx, c, r);
      case 'gradient_renderer': { const a = colour(c.get('color1')) || [0, 0, 0, 0], b = colour(c.get('color2')) || [0, 0, 0, 0], q = this.R(r), hz = c.get('gradient_direction') === 'horizontal', g = ctx.createLinearGradient(q[0], q[1], hz ? q[0] + q[2] : q[0], hz ? q[1] : q[1] + q[3]), f = v => `rgba(${v.slice(0, 3).map(x => Math.round(x * 255)).join()},${v[3] ?? 1})`; g.addColorStop(0, f(a)); g.addColorStop(1, f(b)); ctx.fillStyle = g; ctx.fillRect(...q); return; }
      case 'panorama_renderer': return this.panorama(ctx, r);
      case 'live_player_renderer': return this.doll(ctx, r, { perBlock: r.h, head: r.y, yaw: 0 });
      case 'paper_doll_renderer': return this.doll(ctx, r, { perBlock: r.h / 2.15, head: r.y + r.h * .035, yaw: -(Number(c.get('starting_rotation')) || 0), pitch: -(Number(c.get('camera_tilt_degrees')) || 0) });
      case 'hud_player_renderer': return S.paper_doll || S.sneaking ? this.doll(ctx, r, { perBlock: r.w, head: r.y - r.w / 8, yaw: -23 }) : undefined;
      case 'hover_text_renderer': { const t = String(c.bag['#hover_text'] ?? c.get('hover_text') ?? ''); if (t && t !== 'undefined') await this.tooltip(ctx, t, c, r); return; }
      case 'splash_text_renderer': return this.splash(ctx, r);
      case 'mob_effects_renderer': { let i = 0; for (const e of S.effects || []) { const id = String(e.id || e).replace('minecraft:', ''), x = r.x + r.w - 25 * (++i), y = r.y + 1; await this.tex(ctx, u + (e.ambient ? 'hud_mob_ambient_effect_background' : 'hud_mob_effect_background'), x, y, 24, 24); await this.tex(ctx, `${u}${id}_effect`, x + 3, y + 3, 18, 18); } return; }
      case 'enchanting_book_renderer': return this.book(ctx, r);
      case 'name_tag_renderer': { const t = S.playername || S.gamertag; if (t) { const w = this.font.measure(t, null, 1e9)[0], x = r.x + r.w / 2 - w / 2; ctx.save(); ctx.globalAlpha *= .25; ctx.fillStyle = '#000'; ctx.fillRect(...this.R({ x: x - 1, y: r.y, w: w + 2, h: 10 })); ctx.restore(); this.font.draw(ctx, t, { x, y: r.y, w: w + 2, h: 10 }, this.s, {}); } return; }
      case 'locator_bar': return;
      default: this.note(`Vom Spiel selbst gezeichnetes Teil "${n}" ist nicht nachgebaut (${c.path})`);
    }
  }
  async slots(ctx, c, r) { // touch hotbar: frames, items and counts in one renderer
    const D = this.screen.data, n = this.screen.data.globals['#hotbar_grid_dimensions'][0]; for (let i = 0; i < n; i++) await this.tex(ctx, `textures/ui/hotbar_${i}`, r.x + i * 20, r.y, 20, 22);
  }
  async item(ctx, id, r, glint) {
    const q = this.R(r), px = Math.round(16 * this.s * (r.w / 16)), i = await this.items.icon(id, Math.max(8, px)); if (!i) return; const k = Math.min(q[2] / i.w, q[3] / i.h); ctx.drawImage(i.canvas, q[0], q[1], Math.round(i.w * k), Math.round(i.h * k));
    if (glint) { const g = await this.image('textures/misc/enchanted_item_glint'); if (!g) return; const c = new OffscreenCanvas(q[2], q[3]), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(i.canvas, 0, 0, q[2], q[3]); x.globalCompositeOperation = 'source-in'; x.imageSmoothingEnabled = true; x.setTransform(1, .35, -.35, 1, 0, 0); x.drawImage(this.tint('glint', g, [.5, .25, .8]), -q[2], -q[3], q[2] * 4, q[3] * 4); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(c, q[0], q[1]); ctx.restore(); }
  }
  progress(ctx, c, r) {
    const b = c.bag, vis = b['#touch_progress_bar_visible'] ?? b['#progress_bar_visible'] ?? true; if (!truthy(vis)) return; const tot = Number(b['#progress_bar_total_amount'] ?? b['#item_durability_total_amount']), cur = Number(b['#progress_bar_current_amount'] ?? b['#item_durability_current_amount']); if (!(tot > 0)) return; const p = Math.max(0, Math.min(1, cur / tot)), w = truthy(c.get('round_value')) ? Math.round(r.w * p) : r.w * p;
    const hue = p / 3, f = k => { const h = (k + hue * 6) % 6; return Math.round(255 * Math.max(0, Math.min(1, Math.min(h, 4 - h)))); }, col = colour(c.get('primary_color')); if (truthy(c.get('drop_shadow'))) { ctx.fillStyle = '#000'; ctx.fillRect(...this.R({ x: r.x, y: r.y, w: r.w + 1, h: r.h + 1 })); } else { const s = colour(c.get('secondary_color')); if (s) { ctx.fillStyle = `rgb(${s.slice(0, 3).map(v => v * 255).join()})`; ctx.fillRect(...this.R(r)); } }
    ctx.fillStyle = truthy(c.get('is_durability')) || !col ? `rgb(${[f(2), f(0), 0].join()})` : `rgb(${col.slice(0, 3).map(v => v * 255).join()})`; ctx.fillRect(...this.R({ ...r, w }));
  }
  async doll(ctx, r, { perBlock, head, yaw = 0, pitch = 0 }) {
    if (!this.stack.cat.entity['minecraft:player']) return this.note('Spielerfigur: entity/player.entity.json fehlt'); const s = this.s, H = Math.ceil(perBlock * 2.6 * s), W = Math.ceil(perBlock * 2.2 * s), i = await calmly(this.stack, () => this.items.player(W, H, { yaw, pitch, perBlock: perBlock * s, centre: 1 }));
    ctx.drawImage(i.canvas, Math.round((r.x + r.w / 2) * s - W / 2), Math.round((head + perBlock) * s - H / 2));
  }
  async tooltip(ctx, text, c, r) {
    const max = Number(c.get('hover_text_max_width')) || 0, f = this.font, m = f.measure(text, null, max || 1e9), s = this.w / this.s, at = this.screen.data.pointer || [r.x + r.w / 2, r.y + r.h / 2]; let x = at[0] + 12, y = at[1] - 12; const w = m[0] + 7, h = m[1] + 6; if (x + w > s) x = Math.max(0, at[0] - 12 - w); y = Math.max(0, Math.min(this.h / this.s - h, y)); await this.tex(ctx, 'textures/ui/purpleBorder', x, y, w, h, {}); f.draw(ctx, text, { x: x + 4, y: y + 3, w: m[0], h: m[1] }, this.s, {});
  }
  async splash(ctx, r) { const S = this.screen.data.state, l = (await (await fetch(`${this.base}/merged/splashes.json`)).json()).map(x => x[1].splashes).filter(Boolean).pop() || [], t = S.splash || l[(S.splash_index || 0) % (l.length || 1)]; if (!t) return this.note('Splash-Text: Das Pack hat keine splashes.json, das Spiel zeigt hier einen seiner eigenen Sprüche'); const w = this.font.measure(t, null, 1e9)[0], s = this.s, c = new OffscreenCanvas(Math.ceil((w + 2) * s * 2), Math.ceil(12 * s * 2)); const x = c.getContext('2d'); x.imageSmoothingEnabled = false; this.font.draw(x, t, { x: 0, y: 0, w: w + 1, h: 10 }, s * 2, { color: [1, 1, 0], shadow: true }); const k = Math.min(1.8, 100 / (w + 32) * 1.8) / 2; ctx.translate((r.x + r.w / 2) * s, (r.y + r.h / 2) * s); ctx.rotate(-20 * Math.PI / 180); ctx.scale(k, k); ctx.drawImage(c, -c.width / 2, -c.height / 2); }
  async book(ctx, r) { const i = await this.items.scene({ objects: [] }, { pos: [0, 0, -1], at: [0, 0, 0], fov: 30 }, 8, 8).catch(() => null); if (i) this.note('Das offene Buch im Zaubertisch-Fenster ist nicht nachgebaut'); }
  async panorama(ctx, r) { // cube of six pictures seen from inside
    const st = this.screen.data.state, key = [...this.R(r), st.panorama_yaw, st.panorama_pitch].join(); if (this.pano?.key === key) return ctx.drawImage(this.pano.c, ...this.pano.at);
    const F = await Promise.all([0, 1, 2, 3, 4, 5].map(i => this.image(`textures/ui/panorama_${i}`))); if (F.some(f => !f)) return this.note('Panorama: nicht alle sechs Bilder sind da'); const [X, Y, W, H] = this.R(r), im = ctx.createImageData(W, H), o = im.data, S = this.screen.data.state, yaw = (S.panorama_yaw ?? 0) * Math.PI / 180, pit = (S.panorama_pitch ?? 0) * Math.PI / 180, tan = Math.tan(85 / 2 * Math.PI / 180), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = (2 * (i + .5) / W - 1) * tan * W / H, b = (1 - 2 * (j + .5) / H) * tan, y = b * cp + sp, z0 = cp - b * sp, x = a * cy + z0 * sy, z = z0 * cy - a * sy, ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z); let f, u, v; if (ay >= ax && ay >= az) { f = y > 0 ? 4 : 5; u = x / ay; v = y > 0 ? z / ay : -z / ay; } else if (az >= ax) { f = z > 0 ? 0 : 2; u = z > 0 ? x / az : -x / az; v = -y / az; } else { f = x > 0 ? 1 : 3; u = x > 0 ? -z / ax : z / ax; v = -y / ax; }
      const t = F[f], px = Math.max(0, Math.min(t.w - 1.001, (u + 1) / 2 * t.w - .5)), py = Math.max(0, Math.min(t.h - 1.001, (v + 1) / 2 * t.h - .5)), x0 = px | 0, y0 = py | 0, fx = px - x0, fy = py - y0, A = (y0 * t.w + x0) * 4, B = A + 4, C = A + t.w * 4, D = C + 4, q = (j * W + i) * 4; for (let k = 0; k < 3; k++) o[q + k] = (t.data[A + k] * (1 - fx) + t.data[B + k] * fx) * (1 - fy) + (t.data[C + k] * (1 - fx) + t.data[D + k] * fx) * fy; o[q + 3] = 255; }
    const c = new OffscreenCanvas(W, H); c.getContext('2d').putImageData(im, 0, 0); ctx.drawImage(c, X, Y); this.pano = { key, c, at: [X, Y] };
  }
  report(L) { const s = this.screen, own = this.stack.notes(); const mine = p => { for (const c of L) if (c.path === p) return c.own > 0; return false; };
    return { screen: s.ref, scale: this.s, size: [this.w / this.s, this.h / this.s], elements: s.count, drawn: this.drawn, font: this.font.source, unknown_chars: [...this.font.unknown].join(''), ore: ORE.test(s.ref), problems: [...new Set([...s.problems, ...this.failed, ...own])], missing: [...s.missing].map(([k, p]) => ({ name: k, at: p, own: mine(p) })), unknown_vars: [...s.unknownVars].map(([k, p]) => ({ name: k, at: p })) }; }
  tree() { const out = []; for (const c of this.screen.root.all()) if (c.on) out.push([c.path, c.type, c.rect && [c.rect.x, c.rect.y, c.rect.w, c.rect.h].map(v => +v.toFixed(2)), c.z, c.type === 'label' ? this.screen.text(c) : c.bag['#hover_text'] || this.path(c) || c.get('renderer') || undefined]); return out; }
}
/** What the drawn player itself lacks is no fault of the pack. */
async function calmly(stack, run) { const before = new Set(stack.warnings), r = await run(); for (const x of stack.warnings) if (!before.has(x) && /minecraft:player.*als 0 gerechnet|fehlt \(Entity "minecraft:player"\)/.test(x)) stack.warnings.delete(x); return r; }
/** The meadow; behind the HUD as the player sees it, with arm or held item and what a pack draws in front of the eye. */
function ownView(scene, sc, o) {
  const s = sc.data.S, w = { meadow: true, ...(o.vv ? { mode: 'vv' } : {}), ...(o.daytime !== undefined ? { time: o.daytime } : {}), settings: o.settings }; if (!/^hud\./.test(sc.ref)) return w;
  return { ...w, first_person: true, armor: s.armor_items, held: s.hotbar?.[s.selected || 0]?.item };
}
/** One finished picture: world, panorama or colour behind the screen. The scene draws into its own canvas; behind is a cache kept by the caller. */
export async function picture(scene, ui, o, w, h, behind = {}) {
  const sc = await ui.build(o, w, h), out = new OffscreenCanvas(w, h), x = out.getContext('2d', { willReadFrequently: true }), world = o.scene || (!o.background && !MENU.test(sc.ref) && ownView(scene, sc, o));
  if (world) { const key = `${ui.base}|${w}x${h}|${JSON.stringify(world)}`, c = scene.canvas; if (key !== behind.key) { c.width = w; c.height = h; const go = async () => { await scene.build(world); await scene.frame(world.t || 0); }; await (world.first_person && !scene.stack.own('entity').includes('minecraft:player') ? calmly(scene.stack, go) : go()); behind.img = await createImageBitmap(c); behind.key = key; } x.drawImage(behind.img, 0, 0); } else if (o.background) { x.fillStyle = o.background; x.fillRect(0, 0, w, h); }
  const report = await ui.paint(x);
  if (o.buttons) report.buttons = sc.root.all().filter(c => c.on && c.rect && (c.type === 'button' || c.type === 'toggle')).map(c => ({ name: c.name, coll: c.coll?.name, index: c.coll?.index ?? null, rect: [c.rect.x, c.rect.y, c.rect.w, c.rect.h].map(v => Math.round(v * report.scale)), enabled: c.enabled, from: [].concat(c.p.button_mappings || []).filter(m => m && m.to_button_id && m.mapping_type !== 'global').map(m => m.from_button_id) }));
  return { canvas: out, report };
}
export { SCREENS, durability };
