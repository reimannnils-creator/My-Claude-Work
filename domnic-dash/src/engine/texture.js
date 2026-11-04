// DashGL – Texturen (CPU-Quelle bleibt erhalten -> Wiederherstellung nach Kontextverlust) und Render-Ziele.
import { Vector2 } from './math.js';
import { disposeQueue } from './geometry.js';

let texId = 1;

export class Texture {
  constructor(source = null, opts = {}) {
    this.id = texId++;
    this.source = source;     // Canvas/Bild/ImageBitmap oder { data, width, height }
    this.wrap = opts.wrap || 'repeat';        // 'repeat' | 'clamp' | 'mirror'
    this.wrapS = opts.wrapS || this.wrap;
    this.wrapT = opts.wrapT || this.wrap;
    this.filter = opts.filter || 'linear';    // 'linear' | 'nearest'
    this.mipmaps = opts.mipmaps !== undefined ? opts.mipmaps : true;
    this.anisotropy = opts.anisotropy !== undefined ? opts.anisotropy : 4;
    this.srgb = opts.srgb !== undefined ? opts.srgb : true;   // Farbtextur: im Shader linearisieren
    this.flipY = opts.flipY !== undefined ? opts.flipY : true;
    this.premultiplyAlpha = !!opts.premultiplyAlpha;
    this.format = opts.format || 'rgba';      // 'rgba' | 'rgb' | 'luminance' | 'alpha'
    this.type = opts.type || 'ubyte';         // 'ubyte' | 'float' | 'half'
    this.repeat = new Vector2(1, 1);
    this.offset = new Vector2(0, 0);
    this.version = 1;
    this.userData = {};
    this.isRenderTargetTexture = false;
    this._rt = null;
  }
  static fromCanvas(canvas, opts = {}) { return new Texture(canvas, opts); }
  static fromData(data, width, height, opts = {}) {
    const o = { flipY: false, srgb: false, mipmaps: false, ...opts };
    if (data instanceof Float32Array && !opts.type) o.type = 'float';
    if (!opts.format) {
      const ch = data.length / (width * height);
      o.format = ch === 4 ? 'rgba' : ch === 3 ? 'rgb' : 'luminance';
    }
    return new Texture({ data, width, height }, o);
  }
  get width() { return this.source ? this.source.width : 0; }
  get height() { return this.source ? this.source.height : 0; }
  set needsUpdate(v) { if (v) this.version++; }
  setRepeat(x, y = x) { this.repeat.set(x, y); return this; }
  clone() {
    const t = new Texture(this.source, this);
    t.repeat.copy(this.repeat); t.offset.copy(this.offset);
    return t;
  }
  dispose() { disposeQueue.push(this); }
}

// Render-Ziel: Farbe (RGBA8 oder Fließkomma) + optional Tiefe, optional MSAA (WebGL2)
export class RenderTarget {
  constructor(width = 1, height = 1, opts = {}) {
    this.width = Math.max(1, width | 0);
    this.height = Math.max(1, height | 0);
    this.float = !!opts.float;
    this.msaa = opts.msaa | 0;
    this.depth = opts.depth !== undefined ? !!opts.depth : true;
    this.filter = opts.filter || 'linear';
    this.texture = new Texture(null, { wrap: 'clamp', filter: this.filter, mipmaps: false, srgb: false, flipY: false });
    this.texture.isRenderTargetTexture = true;
    this.texture._rt = this;
    this.texture.source = { width: this.width, height: this.height };
    this._ver = 1;
  }
  setSize(w, h) {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    if (w === this.width && h === this.height) return this;
    this.width = w; this.height = h; this.texture.source = { width: w, height: h }; this._ver++;
    return this;
  }
  dispose() { disposeQueue.push(this); }
}
