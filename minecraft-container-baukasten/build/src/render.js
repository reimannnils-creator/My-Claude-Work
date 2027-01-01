/* Zeichnen aller Elemente in Originalauflösung (1 Einheit = 1 Oberflächenpixel). */
const IMAGES = {};
const CACHE = new Map();

function loadImages() {
  return Promise.all(Object.entries(DATA.tex).map(([key, t]) => new Promise((ok, fail) => {
    const im = new Image();
    im.onload = () => { IMAGES[key] = im; ok(); };
    im.onerror = () => fail(new Error('Textur defekt: ' + key));
    im.src = t.u;
  })));
}

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return [c, x];
}

/* Textur mit Ninslice in beliebiger Größe (Maße aus der originalen .json). */
function sliced(key, w, h) {
  const id = key + ':' + w + 'x' + h;
  if (CACHE.has(id)) return CACHE.get(id);
  const im = IMAGES[key], meta = DATA.tex[key];
  const [c, x] = newCanvas(w, h);
  if (meta.nine) {
    let [l, t, r, b] = meta.nine;
    // Rand so breit wie die Textur: es bleibt keine Mitte, also ganz strecken
    if (l + r >= meta.base[0]) l = r = 0;
    if (t + b >= meta.base[1]) t = b = 0;
    const sx = im.width / meta.base[0], sy = im.height / meta.base[1];
    const xs = [[0, l * sx, 0, l], [l * sx, im.width - (l + r) * sx, l, w - l - r], [im.width - r * sx, r * sx, w - r, r]];
    const ys = [[0, t * sy, 0, t], [t * sy, im.height - (t + b) * sy, t, h - t - b], [im.height - b * sy, b * sy, h - b, b]];
    for (const [px, pw, dx, dw] of xs) for (const [py, ph, dy, dh] of ys)
      if (pw > 0 && ph > 0 && dw > 0 && dh > 0) x.drawImage(im, px, py, pw, ph, dx, dy, dw, dh);
  } else {
    const fw = meta.frames ? im.width / meta.frames : im.width;
    x.drawImage(im, 0, 0, fw, im.height, 0, 0, w, h);
  }
  if (CACHE.size > 600) CACHE.clear();
  CACHE.set(id, c);
  return c;
}

function frameImage(key, frame, w, h) {
  const meta = DATA.tex[key];
  if (!meta.frames) return sliced(key, w, h);
  const im = IMAGES[key], fw = im.width / meta.frames;
  const f = ((frame || 0) % meta.frames + meta.frames) % meta.frames;
  const [c, x] = newCanvas(w, h);
  x.drawImage(im, f * fw, 0, fw, im.height, 0, 0, w, h);
  return c;
}

function tinted(src, color) {
  const [c, x] = newCanvas(src.width, src.height);
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(src, 0, 0);
  return c;
}

/* Umfärben mit erhaltener Schattierung: Helligkeit "base" wird zur Zielfarbe. */
function recolor(src, color, base) {
  const [c, x] = newCanvas(src.width, src.height);
  x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data, n = parseInt(color.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  for (let i = 0; i < p.length; i += 4) {
    const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    for (let k = 0; k < 3; k++)
      p[i + k] = l <= base ? rgb[k] * l / base : rgb[k] + (255 - rgb[k]) * (l - base) / (255 - base);
  }
  x.putImageData(d, 0, 0);
  return c;
}

/* Welche Schema-Farbe zu welcher Textur gehört. */
function schemeRole(tex) {
  const n = tex.slice(tex.lastIndexOf('/') + 1);
  if (/^(cell_image|item_cell|slot_|highlight_slot)|slot_enabled|slot_disabled/.test(n)) return ['slot', 139];
  if (/button|^Tab|toggle|edit_box/i.test(n)) return ['knopf', 198];
  if (/dialog_background|_panel|pane_bg|background|recipe_back|toolbar|inventory_bg/i.test(n)) return ['fenster', 198];
  return ['anzeige', 139];
}
function themed(img, tex, scheme) {
  if (!scheme || tex.startsWith('custom:') || tex.startsWith('textures/items/')) return img;
  const [role, base] = schemeRole(tex);
  if (!scheme[role]) return img;
  const id = 'th:' + tex + ':' + img.width + 'x' + img.height + ':' + scheme[role];
  if (!CACHE.has(id)) CACHE.set(id, recolor(img, scheme[role], base));
  return CACHE.get(id);
}
const textColor = (color, scheme) => scheme && scheme.text && (!color || color.toLowerCase() === '#4c4c4c') ? scheme.text : color || '#4c4c4c';

/* Verzauberungsschimmer: wandernder violetter Streifen auf den Item-Pixeln. */
function glint(img, t) {
  const [c, x] = newCanvas(16, 16);
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = 'rgba(160,80,255,.22)'; x.fillRect(0, 0, 16, 16);
  const off = Math.floor(t / 100) % 32 - 8;
  x.fillStyle = 'rgba(210,170,255,.5)';
  for (let j = 0; j < 16; j++) x.fillRect(off + Math.floor(j / 2) - 4, j, 4, 1);
  return c;
}

/* Silhouette aus einem Item-Symbol: nur der Rand, im Vanilla-Grauton. */
function silhouette(key, filled, color) {
  const id = 'sil:' + key + ':' + (filled ? 1 : 0) + (color || '');
  if (CACHE.has(id)) return CACHE.get(id);
  const src = sliced(key, 16, 16);
  const data = src.getContext('2d').getImageData(0, 0, 16, 16).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && data[(y * 16 + x) * 4 + 3] > 127;
  const [c, x] = newCanvas(16, 16);
  x.fillStyle = color || '#5a575a';
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++)
    if (solid(i, j) && (filled || !solid(i - 1, j) || !solid(i + 1, j) || !solid(i, j - 1) || !solid(i, j + 1)))
      x.fillRect(i, j, 1, 1);
  CACHE.set(id, c);
  return c;
}

function playerFigure() {
  if (CACHE.has('player')) return CACHE.get('player');
  const im = IMAGES['textures/entity/steve'];
  const [c, x] = newCanvas(16, 32);
  const part = (sx, sy, w, h, dx, dy) => x.drawImage(im, sx, sy, w, h, dx, dy, w, h);
  part(8, 8, 8, 8, 4, 0); part(40, 8, 8, 8, 4, 0);
  part(20, 20, 8, 12, 4, 8);
  part(44, 20, 4, 12, 0, 8); part(36, 52, 4, 12, 12, 8);
  part(4, 20, 4, 12, 4, 20); part(20, 52, 4, 12, 8, 20);
  CACHE.set('player', c);
  return c;
}

/* Kleines Block-Symbol (schräge Ansicht) aus drei Blocktexturen. */
function blockIcon() {
  if (CACHE.has('block')) return CACHE.get('block');
  const face = k => sliced('textures/blocks/' + k, 16, 16).getContext('2d').getImageData(0, 0, 16, 16).data;
  const top = face('crafting_table_top'), left = face('crafting_table_front'), right = face('crafting_table_side');
  const [c, x] = newCanvas(16, 16);
  const out = x.createImageData(16, 16);
  const put = (i, j, src, u, v, shade) => {
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
    const s = (Math.floor(v * 16) * 16 + Math.floor(u * 16)) * 4, d = (j * 16 + i) * 4;
    for (let k = 0; k < 3; k++) out.data[d + k] = src[s + k] * shade;
    out.data[d + 3] = src[s + 3];
    return true;
  };
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const px = i + 0.5, py = j + 0.5;
    const a = (px - 1) / 7, b = (py - 4.5) / 3.5;       // Deckfläche als Raute
    if (put(i, j, top, (a - b) / 2, (a + b) / 2, 1)) continue;
    const ul = (px - 1) / 7;
    if (put(i, j, left, ul, (py - 4.5 - 3.5 * ul) / 7.5, 0.8)) continue;
    const ur = (px - 8) / 7;
    put(i, j, right, ur, (py - 8 + 3.5 * ur) / 7.5, 0.6);
  }
  x.putImageData(out, 0, 0);
  CACHE.set('block', c);
  return c;
}

function shadowColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgb(' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.floor(v / 4)).join(',') + ')';
}

function textBox(e) {
  const lines = String(e.text).split('\n');
  const w = Math.max(1, ...lines.map(l => textWidth(l, e.font)));
  const dx = e.align === 'center' ? -Math.floor(w / 2) : e.align === 'right' ? -w : 0;
  return { x: e.x + dx, y: e.y, w, h: lines.length * 10, lines };
}

/* Umriss eines Elements (für Auswahl, Export, Ausrichten). */
function bounds(e) {
  if (e.t === 'text') { const b = textBox(e); return { x: b.x, y: b.y, w: b.w, h: b.h }; }
  return { x: e.x, y: e.y, w: e.w, h: e.h };
}

function drawText(ctx, text, x, y, color, shadow, font) {
  if (shadow) drawLine(ctx, text, x + 1, y + 1, shadowColor(color), font);
  drawLine(ctx, text, x, y, color, font);
}

function drawElement(ctx, e, env = { t: 0 }) {
  const scheme = env.scheme;
  ctx.save();
  if (e.alpha != null) ctx.globalAlpha = e.alpha;
  if (e.t === 'rect') {
    ctx.fillStyle = e.color || '#000000';
    ctx.fillRect(e.x, e.y, e.w, e.h);
  } else if (e.t === 'image' && IMAGES[e.tex]) {
    let img = themed(frameImage(e.tex, e.frame, e.w, e.h), e.tex, scheme);
    if (e.tint) img = tinted(img, e.tint);
    if (e.clip) {
      const v = Math.max(0, Math.min(1, e.value || 0));
      const w = e.clip === 'left' || e.clip === 'right' ? Math.round(e.w * v) : e.w;
      const h = e.clip === 'up' || e.clip === 'down' ? Math.round(e.h * v) : e.h;
      const sx = e.clip === 'right' ? e.w - w : 0, sy = e.clip === 'down' ? e.h - h : 0;
      if (w > 0 && h > 0) ctx.drawImage(img, sx, sy, w, h, e.x + sx, e.y + sy, w, h);
    } else ctx.drawImage(img, e.x, e.y);
  } else if (e.t === 'slot' && IMAGES[e.tex]) {
    ctx.drawImage(themed(sliced(e.tex, e.w, e.h), e.tex, scheme), e.x, e.y);
    const ix = e.x + Math.floor((e.w - 16) / 2), iy = e.y + Math.floor((e.h - 16) / 2);
    let { sil, frame, ghost, item } = e;
    if (e.rot && e.rot.length) {                 // Wechsel-Animation
      const ref = parseRef(e.rot[Math.floor(env.t / (e.ms || 1000)) % e.rot.length]);
      if (ref) {
        sil = ref.kind === 's' ? ref.key : null;
        frame = ref.frame;
        ghost = ref.kind === 'g' ? ref.key : null;
        if (ref.kind === 'i') item = ref.key;
      }
    }
    const silColor = scheme && scheme.silhouette;
    if (sil && IMAGES[sil]) {
      const img = frameImage(sil, frame, 16, 16);
      ctx.drawImage(silColor ? recolor(img, silColor, 90) : img, ix, iy);
    } else if (ghost && IMAGES[ghost]) ctx.drawImage(silhouette(ghost, e.filled, silColor), ix, iy);
    if (item && IMAGES[item]) {
      const def = e.def && itemDef(e.def);
      const img = sliced(item, 16, 16);
      ctx.drawImage(def && def.ench.length && def.tex === item ? glint(img, env.t) : img, ix, iy);
    }
    if (e.count > 1) {
      const s = String(e.count);
      drawText(ctx, s, ix + 17 - textWidth(s), iy + 9, '#ffffff', true);
    }
  } else if (e.t === 'button' && IMAGES[e.tex]) {
    ctx.drawImage(themed(sliced(e.tex, e.w, e.h), e.tex, scheme), e.x, e.y);
    if (e.icon && IMAGES[e.icon]) {
      const iw = e.iw || 16, ih = e.ih || 16;
      const ix = e.iconAlign === 'left' ? e.x + 3 : e.x + Math.floor((e.w - iw) / 2);
      ctx.drawImage(sliced(e.icon, iw, ih), ix, e.y + Math.floor((e.h - ih) / 2));
    }
    if (e.label) {
      const w = textWidth(e.label);
      drawText(ctx, e.label, e.x + Math.floor((e.w - w) / 2), e.y + Math.floor((e.h - 7) / 2),
        textColor(e.labelColor, scheme), !!e.shadow);
    }
  } else if (e.t === 'text') {
    const b = textBox(e);
    b.lines.forEach((line, i) => {
      const w = textWidth(line, e.font);
      const lx = e.align === 'center' ? e.x - Math.floor(w / 2) : e.align === 'right' ? e.x - w : e.x;
      drawText(ctx, line, lx, e.y + 1 + i * 10, textColor(e.color, scheme), e.shadow, e.font);
    });
  } else if (e.t === 'preview') {
    const img = e.kind === 'player' ? playerFigure() : blockIcon();
    ctx.drawImage(img, e.x, e.y, e.w, e.h);
  }
  ctx.restore();
}

function docBounds(doc) {
  let x0 = 0, y0 = 0, x1 = doc.w, y1 = doc.h;
  for (const e of doc.els) {
    if (e.hidden) continue;
    const b = bounds(e);
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w + (e.shadow ? 1 : 0)); y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/* Ganzes Fenster als Canvas in Originalauflösung. */
function renderDoc(doc, t = 0) {
  const b = docBounds(doc);
  const [c, x] = newCanvas(b.w, b.h);
  x.translate(-b.x, -b.y);
  const env = { t, scheme: doc.scheme };
  for (const e of doc.els) if (!e.hidden) drawElement(x, e, env);
  return { canvas: c, bounds: b };
}

function scaled(canvas, k, background) {
  const [c, x] = newCanvas(canvas.width * k, canvas.height * k);
  if (background) { x.fillStyle = background; x.fillRect(0, 0, c.width, c.height); }
  x.drawImage(canvas, 0, 0, c.width, c.height);
  return c;
}
