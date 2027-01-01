// The user interface as a layer over any picture. It is painted once on black and once on white: out = black + picture * (white - black),
// which is exact for see-through parts and for the crosshair, which inverts what lies behind it.
const TEXT = ['title', 'subtitle', 'actionbar', 'item_text', 'tip', 'jukebox', 'chat', 'toast'];
/** State of the HUD at a time of the film. hud: true or {screen, platform, state, keys: [{t, off, screen, …state}], position: true}. null = switched off. */
export function hudAt(hud, t, cam, center) {
  if (!hud) return null; const { keys = [], state = {}, position, ...o } = hud === true ? {} : hud; let s = { ...state }, off = !!o.off, screen = o.screen, since = TEXT.some(k => s[k]) ? 0 : null;
  for (const k of [...keys].sort((a, b) => a.t - b.t)) { if (k.t > t + 1e-6) break; const { t: at, off: x, screen: n, ...more } = k; if (x !== undefined) off = x; if (n !== undefined) screen = n; if (TEXT.some(q => q in more)) { for (const q of ['title', 'subtitle', 'actionbar', 'item_text']) if (!(q in more)) delete s[q]; since = at; } s = { ...s, ...more }; }
  for (const k of keys) if (k.type !== undefined) { const dt = t - k.t, cps = k.cps || 12, end = k.type.length / cps + (k.hold ?? .6); if (dt >= 0 && dt < end) { off = false; screen = 'chat'; since = null; s = { ...s, chat: k.chat || s.chat || [], typing: k.type.slice(0, Math.floor(dt * cps) + 1) }; } }
  if (off) return null; if (position && cam) s.position = cam.pos.map((v, i) => Math.floor(v + (center?.[i] || 0))); return { ...o, screen: screen || 'hud', state: s, time: since === null ? t : t - since };
}
/** Paints the layers and keeps them while nothing on the screen moves. */
export class Hud {
  constructor(ui, w, h) { this.ui = ui; this.w = w; this.h = h; this.notes = new Set(); this.painted = 0; }
  async at(o) {
    if (!o) return (this.last = null); const { time, ...rest } = o, key = JSON.stringify(rest); if (this.last && key === this.key && !this.moving) return this.last;
    const sc = await this.ui.build(o, this.w, this.h), L = []; for (const c of ['#000', '#fff']) { const x = new OffscreenCanvas(this.w, this.h).getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, this.w, this.h); const r = await this.ui.paint(x); r.problems.forEach(p => this.notes.add(p)); L.push(x.canvas); }
    this.key = key; this.moving = sc.moving; this.painted++; return (this.last = { black: L[0], white: L[1], id: this.painted });
  }
}
/** RGBA rows of a picture, bottom row first (flip) or top row first, get the layer. */
export function blend(px, layer, w, h, flip) {
  const B = layer.B ||= bytes(layer.black, w, h), W = layer.W ||= bytes(layer.white, w, h); for (let y = 0; y < h; y++) { let i = (flip ? h - 1 - y : y) * w * 4, j = y * w * 4; for (const e = j + w * 4; j < e; j += 4, i += 4) { if (W[j] - B[j] === 255 && W[j + 1] - B[j + 1] === 255 && W[j + 2] - B[j + 2] === 255) continue; for (let k = 0; k < 3; k++) px[i + k] = Math.max(0, B[j + k] + px[i + k] * (W[j + k] - B[j + k]) / 255) + .5; } }
}
const bytes = (c, w, h) => c.getContext('2d').getImageData(0, 0, w, h).data;
