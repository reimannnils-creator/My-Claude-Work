/* =====================================================================================
   Super Joh Bros – Engine (eigenes WebGL, Physik, Joh, Kisten, Items, Ablauf)

   SCHNITTSTELLE FÜR GEGNER (enemies.js)
   -------------------------------------
   Gegner werden über Legenden-Zeichen registriert:
       SJB.ENTITY_FACTORIES['g'] = (G, x, y) => new MeinGegner(G, x, y);
   x, y = linke obere Ecke der Kachel in Pixeln. Rückgabe: ein Objekt (am besten
   `class X extends SJB.Entity`). update() wird 60× pro Sekunde aufgerufen
   (feste Schritte, Geschwindigkeiten in Pixel pro Schritt). Weltkoordinaten: y nach unten.

   Felder von SJB.Entity (Standardwerte in Klammern):
     x, y, w(16), h(16)       Trefferbox in Weltpixeln
     vx, vy (0), dir (-1)     Bewegung / Blickrichtung (Grafik schaut nach rechts -> bei dir<0 gespiegelt)
     frame ('missing')        Name des Sprite-Frames; gezeichnet unten-mittig an der Box (ox/oy = Zusatzversatz)
     flipX (null = aus dir), flipY (false), alpha (1), z (0 = Zeichenreihenfolge)
     enemy (false)            zählt als Gegner (Spieler-Kontakt, Feuerbälle, Stern, Kistenstoß)
     stompable (true)         darf zertreten werden
     fireKillable (true), starKillable (true), bumpKillable (true)
     gravity (0.25), maxFall (4), semiSolid (true = landet auf =-Plattformen)
     turnOnEnemy (false)      dreht bei Berührung mit anderen Gegnern um (Engine erledigt das)
     persist (false)          nicht automatisch entfernen, wenn links aus dem Bild
     boss (false), hp
     dead                     true => wird entfernt
     dying                    true => Todesanimation: Engine lässt es ohne Kollision fallen (flipY), dann weg
     active                   setzt die Engine, sobald die Kamera nahe ist
   Methoden (überschreibbar):
     update(G)                eigene Logik; zum Laufen/Fallen G.move(this) aufrufen
     onPlayer(G, stomp)       Kontakt mit Joh. stomp = Joh fällt von oben drauf.
                              Standard: stomp && stompable ? onStomp(G) : G.hurtPlayer()
     onStomp(G)               Standard: G.bouncePlayer(); G.stompScore(this); G.killFlat(this)
                              killFlat zeigt `<frameBase>_flat` (z. B. frameBase='mopp' -> 'mopp_flat') 30 Schritte lang
     onFire(G, fb)            Standard: G.killFlip(this, 200)
     onBump(G)                Kiste darunter angestoßen. Standard: G.killFlip(this, 100)
     onStar(G)                Standard: G.killFlip(this, 200)
     draw(G, R)               optional eigenes Zeichnen; Standard zeichnet `frame`
   Engine-API G (Auswahl):
     G.T (16), G.tick, G.player (x,y,w,h,vx,vy,big,star,dead), G.cam {x,y,w,h}, G.entities,
     G.area {theme, w, h (in Kacheln), water}, G.spawn(e), G.move(e) -> setzt e.onGround, e.hitWall (-1/0/1),
     e.hitCeil; G.tileAt(c,r), G.solidAt(px,py), G.isSolidTile(c,r), G.isLavaTile/ isWaterTile(c,r),
     G.overlap(a,b), G.inView(e, rand), G.hurtPlayer(), G.bouncePlayer(stark), G.stompScore(e),
     G.killFlip(e, punkte), G.killFlat(e, punkte), G.addScore(p, x, y), G.sfx(name), G.puff(x,y),
     G.rand(), G.distToPlayer(e) (dx), G.playerCenter() -> {x,y}, G.bossDefeated(e)
   ===================================================================================== */
'use strict';
(() => {
  const SJB = window.SJB = window.SJB || {};
  SJB.ENTITY_FACTORIES = SJB.ENTITY_FACTORIES || {};
  const T = 16, VH = 240;

  // ================================================================== Hilfen
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  let rseed = 12345;
  const rand = () => ((rseed = (rseed * 16807) % 2147483647) - 1) / 2147483646;

  // ================================================================== WebGL-Sprite-Renderer
  const VS = `
    attribute vec2 aPos; attribute vec2 aUv; attribute vec4 aCol;
    uniform vec2 uRes; varying vec2 vUv; varying vec4 vCol;
    void main() {
      vUv = aUv; vCol = aCol;
      gl_Position = vec4(aPos.x / uRes.x * 2.0 - 1.0, 1.0 - aPos.y / uRes.y * 2.0, 0.0, 1.0);
    }`;
  const FS = `
    precision mediump float;
    uniform sampler2D uTex; varying vec2 vUv; varying vec4 vCol;
    void main() {
      vec4 c = texture2D(uTex, vUv);
      if (c.a < 0.01) discard;
      gl_FragColor = c * vCol;
    }`;

  const MAXQ = 6000;
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.gl = null; this.n = 0;
      this.data = new ArrayBuffer(MAXQ * 4 * 20);
      this.f32 = new Float32Array(this.data); this.u32 = new Uint32Array(this.data);
      this.scale = 1; this.offX = 0; this.offY = 0; this.camX = 0; this.camY = 0;
      this.drawCalls = 0;
    }
    init(atlasCanvas, frames) {
      const opts = { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
      const gl = this.gl = this.canvas.getContext('webgl2', opts) || this.canvas.getContext('webgl', opts);
      if (!gl) return false;
      this.webgl = (window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext) ? 2 : 1;
      const sh = (type, src) => {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
        return s;
      };
      const p = this.prog = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aUv'); gl.bindAttribLocation(p, 2, 'aCol');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
      this.uRes = gl.getUniformLocation(p, 'uRes');
      this.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      const idx = new Uint16Array(MAXQ * 6);
      for (let i = 0, v = 0; i < MAXQ * 6; i += 6, v += 4) { idx[i] = v; idx[i + 1] = v + 1; idx[i + 2] = v + 2; idx[i + 3] = v; idx[i + 4] = v + 2; idx[i + 5] = v + 3; }
      this.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      this.setAtlas(atlasCanvas, frames);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      return true;
    }
    setAtlas(src, frames) {
      const gl = this.gl;
      // Mehrere Quellen ({canvas, frames}) untereinander zu EINEM Atlas stapeln,
      // ganz unten weiße Pixel für Rechtecke/Verläufe
      const list = Array.isArray(src) ? src : [{ canvas: src, frames }];
      let cw = 0, chh = 0;
      for (const s of list) { cw = Math.max(cw, s.canvas.width); chh += s.canvas.height + 2; }
      const c = document.createElement('canvas');
      c.width = cw; c.height = chh + 4;
      const g = c.getContext('2d', { willReadFrequently: true });
      frames = {};
      let oy = 0;
      for (const s of list) {
        g.drawImage(s.canvas, 0, oy);
        for (const k in s.frames) { const f = s.frames[k]; frames[k] = { x: f.x, y: f.y + oy, w: f.w, h: f.h }; }
        oy += s.canvas.height + 2;
      }
      src = { width: cw, height: chh };
      g.fillStyle = '#fff'; g.fillRect(0, src.height, 4, 4);
      this.atlasW = c.width; this.atlasH = c.height;
      this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      // Frames in UV umrechnen
      this.fr = {};
      const iw = 1 / c.width, ih = 1 / c.height;
      for (const k in frames) {
        const f = frames[k];
        this.fr[k] = { w: f.w, h: f.h, u0: f.x * iw, v0: f.y * ih, u1: (f.x + f.w) * iw, v1: (f.y + f.h) * ih };
      }
      this.white = { w: 1, h: 1, u0: 1 * iw, v0: (src.height + 1) * ih, u1: 2 * iw, v1: (src.height + 2) * ih };
      if (!this.fr.missing) this.fr.missing = this.white;
      this.atlasCanvas = c; this.atlasFrames = frames;
    }
    frame(name) { return this.fr[name] || this.fr.missing; }
    has(name) { return !!this.fr[name]; }
    resize(W, H) { this.W = W; this.H = H; }
    begin(r, g, b) {
      const gl = this.gl;
      gl.viewport(0, 0, this.W, this.H);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0.03, 0.03, 0.06, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      const sx = Math.round(this.offX), sw = Math.round(this.viewW * this.scale), sh = Math.round(VH * this.scale);
      gl.scissor(sx, this.H - Math.round(this.offY) - sh, sw, sh);
      gl.clearColor(r, g, b, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.prog); gl.uniform2f(this.uRes, this.W, this.H);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 8);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
      this.n = 0; this.drawCalls = 0;
    }
    flush() {
      if (!this.n) return;
      const gl = this.gl;
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f32.subarray(0, this.n * 20));
      gl.drawElements(gl.TRIANGLES, this.n * 6, gl.UNSIGNED_SHORT, 0);
      this.n = 0; this.drawCalls++;
    }
    end() { this.flush(); this.gl.disable(this.gl.SCISSOR_TEST); }
    // Quad in Bildschirm-Pixeln (Gerätepixel)
    quad(f, x0, y0, x1, y1, flipX, flipY, col, col2) {
      if (col2 === undefined) col2 = col;
      if (this.n >= MAXQ) this.flush();
      let u0 = f.u0, u1 = f.u1, v0 = f.v0, v1 = f.v1;
      if (flipX) { const t = u0; u0 = u1; u1 = t; }
      if (flipY) { const t = v0; v0 = v1; v1 = t; }
      const o = this.n * 20, F = this.f32, U = this.u32;
      F[o] = x0; F[o + 1] = y0; F[o + 2] = u0; F[o + 3] = v0; U[o + 4] = col;
      F[o + 5] = x1; F[o + 6] = y0; F[o + 7] = u1; F[o + 8] = v0; U[o + 9] = col;
      F[o + 10] = x1; F[o + 11] = y1; F[o + 12] = u1; F[o + 13] = v1; U[o + 14] = col2;
      F[o + 15] = x0; F[o + 16] = y1; F[o + 17] = u0; F[o + 18] = v1; U[o + 19] = col2;
      this.n++;
    }
    // Sprite in Weltpixeln (mit Kamera), Ursprung oben links
    spr(name, x, y, flipX, flipY, alpha, tint, par) {
      const f = typeof name === 'string' ? this.frame(name) : name;
      const s = this.scale, p = par === undefined ? 1 : par;
      const sx = Math.round((x - this.camX * p) * s + this.offX), sy = Math.round((y - this.camY) * s + this.offY);
      const ex = Math.round((x - this.camX * p + f.w) * s + this.offX), ey = Math.round((y - this.camY + f.h) * s + this.offY);
      this.quad(f, sx, sy, ex, ey, flipX, flipY, packCol(tint, alpha));
    }
    // Sprite in Bildschirm-Spielpixeln (ohne Kamera)
    sprUI(name, x, y, alpha, tint, scaleMul) {
      const f = typeof name === 'string' ? this.frame(name) : name, s = this.scale, m = scaleMul || 1;
      const sx = Math.round(x * s + this.offX), sy = Math.round(y * s + this.offY);
      this.quad(f, sx, sy, sx + Math.round(f.w * m * s), sy + Math.round(f.h * m * s), false, false, packCol(tint, alpha));
    }
    // senkrechter Farbverlauf (Spielpixel, ohne Kamera)
    grad(x, y, w, h, top, bottom, aTop, aBot) {
      const s = this.scale;
      const sx = Math.round(x * s + this.offX), sy = Math.round(y * s + this.offY);
      this.quad(this.white, sx, sy, Math.round((x + w) * s + this.offX), Math.round((y + h) * s + this.offY), false, false,
        packCol(top, aTop === undefined ? 1 : aTop), packCol(bottom, aBot === undefined ? 1 : aBot));
    }
    // Pixel-Schrift (Spielpixel, ohne Kamera). opt: scale, shadow (Farbe), outline (Farbe), align, alpha, colorBottom
    text(str, x, y, col, opt) {
      opt = opt || {};
      const Fn = SJB.Font; if (!Fn) return 0;
      const m = opt.scale || 1, s = this.scale, a = opt.alpha === undefined ? 1 : opt.alpha;
      const t = Fn.norm(str);
      const w = this.textWidth(str, m);
      if (opt.align === 'center') x -= Math.round(w / 2); else if (opt.align === 'right') x -= w;
      const draw = (ox, oy, c1, c2) => {
        let cx = x + ox;
        for (const ch of t) {
          const f = this.fr['ch_' + ch.codePointAt(0)] || this.fr['ch_63'];
          if (ch !== ' ') {
            const sx = Math.round(cx * s + this.offX), sy = Math.round((y + oy) * s + this.offY);
            this.quad(f, sx, sy, sx + Math.round(f.w * m * s), sy + Math.round(f.h * m * s), false, false, packCol(c1, a), packCol(c2, a));
          }
          cx += (f.w + 1) * m;
        }
      };
      if (opt.outline !== undefined) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) draw(dx * m, dy * m, opt.outline, opt.outline);
      if (opt.shadow !== undefined) draw(m, m, opt.shadow, opt.shadow);
      draw(0, 0, col, opt.colorBottom === undefined ? col : opt.colorBottom);
      return w;
    }
    textWidth(str, m) { return SJB.Font ? SJB.Font.width(str) * (m || 1) : 0; }
    rect(x, y, w, h, rgb, alpha, world) {
      const s = this.scale, cx = world ? this.camX : 0, cy = world ? this.camY : 0;
      const sx = Math.round((x - cx) * s + this.offX), sy = Math.round((y - cy) * s + this.offY);
      this.quad(this.white, sx, sy, Math.round((x - cx + w) * s + this.offX), Math.round((y - cy + h) * s + this.offY), false, false, packCol(rgb, alpha));
    }
  }
  // Farbe als 0xAABBGGRR (little endian -> RGBA Bytes)
  function packCol(tint, alpha) {
    const a = alpha === undefined ? 255 : (clamp(alpha, 0, 1) * 255) | 0;
    const t = tint === undefined || tint === null ? 0xffffff : tint;
    const r = (t >> 16) & 255, g = (t >> 8) & 255, b = t & 255;
    return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }

  // ================================================================== Kachel-Eigenschaften
  const SOLID = new Set(['#', 'X', 'B', '?', 'M', 'C', '*', 'U', 'V', '[', ']', '{', '}', 'I', 'N', 'T', 't', 'A', 'G', 'K']);
  const SEMI = new Set(['=', '_']);
  const BUMPABLE = new Set(['B', '?', 'M', 'C', '*', 'U', 'V', 'N']);
  const WATER = new Set(['~', 'w']);
  const LAVA = new Set(['^', 'v']);
  const ENEMY_CHARS = 'gkrfszhlymb';
  const DECO_CHARS = { u: 'bush', e: 'cloud', i: 'hill', a: 'tree' };

  // ================================================================== Basis-Entity
  class Entity {
    constructor(G, x, y) {
      this.x = x; this.y = y; this.w = 16; this.h = 16; this.vx = 0; this.vy = 0; this.dir = -1;
      this.frame = 'missing'; this.flipX = null; this.flipY = false; this.alpha = 1; this.z = 0; this.ox = 0; this.oy = 0;
      this.enemy = false; this.stompable = true; this.fireKillable = true; this.starKillable = true; this.bumpKillable = true;
      this.gravity = 0.25; this.maxFall = 4; this.semiSolid = true; this.turnOnEnemy = false; this.persist = false;
      this.boss = false; this.dead = false; this.dying = false; this.active = false;
      this.onGround = false; this.hitWall = 0; this.hitCeil = false; this.tint = null;
    }
    update(G) { G.move(this); }
    onPlayer(G, stomp) { if (stomp && this.stompable) this.onStomp(G); else G.hurtPlayer(this); }
    onStomp(G) { G.bouncePlayer(); G.stompScore(this); G.killFlat(this); }
    onFire(G) { G.killFlip(this, 200); }
    onBump(G) { G.killFlip(this, 100); }
    onStar(G) { G.killFlip(this, 200); }
    draw(G, R) {
      const f = R.frame(this.frame);
      const fx = this.flipX === null ? this.dir < 0 : this.flipX;
      R.spr(f, Math.round(this.x + this.w / 2 - f.w / 2 + this.ox), Math.round(this.y + this.h - f.h + this.oy), fx, this.flipY, this.alpha, this.tint);
    }
  }
  SJB.Entity = Entity;

  // ================================================================== eingebaute Objekte
  class Popup extends Entity {        // Punkteanzeige
    constructor(G, x, y, pts) { super(G, x, y); this.pts = pts; this.t = 0; this.persist = true; this.z = 50; this.gravity = 0; }
    update() { this.t++; this.y -= this.t < 30 ? 1 : 0.3; if (this.t > 50) this.dead = true; }
    draw(G, R) {
      if (this.pts === '1up') { R.spr('num_1up', this.x, this.y); return; }
      const s = String(this.pts); let x = this.x - s.length * 2.5;
      for (const ch of s) { R.spr('num_' + ch, Math.round(x), Math.round(this.y)); x += 5; }
    }
  }
  class Effect extends Entity {       // einfache Animation (Staub, Glitzer)
    constructor(G, x, y, frames, speed, vx, vy, grav) {
      super(G, x, y); this.frames = frames; this.speed = speed || 5; this.t = 0; this.vx = vx || 0; this.vy = vy || 0;
      this.gravity = grav || 0; this.persist = true; this.z = 40; this.w = 8; this.h = 8; this.flipX = false;
    }
    update() {
      this.t++; this.x += this.vx; this.y += this.vy; this.vy += this.gravity;
      const i = (this.t / this.speed) | 0;
      if (i >= this.frames.length) this.dead = true; else this.frame = this.frames[i];
    }
    draw(G, R) { const f = R.frame(this.frame); R.spr(f, Math.round(this.x - f.w / 2), Math.round(this.y - f.h / 2)); }
  }
  class Shard extends Entity {
    constructor(G, x, y, vx, vy) { super(G, x, y); this.vx = vx; this.vy = vy; this.frame = 'shard'; this.persist = true; this.z = 40; this.t = 0; }
    update(G) { this.t++; this.x += this.vx; this.y += this.vy; this.vy += 0.25; if (this.y > G.cam.y + VH + 32) this.dead = true; }
    draw(G, R) { R.spr('shard', Math.round(this.x), Math.round(this.y), (this.t >> 2) & 1, (this.t >> 3) & 1); }
  }
  class CoinPop extends Entity {      // Taler aus Kiste
    constructor(G, x, y) { super(G, x, y - 16); this.vy = -4.6; this.t = 0; this.persist = true; this.z = 30; this.flipX = false; this.baseY = y - 16; }
    update(G) {
      this.t++; this.y += this.vy; this.vy += 0.3; this.frame = 'taler_pop' + (1 + ((this.t >> 2) & 3));
      if (this.vy > 0 && this.y >= this.baseY - 8) { this.dead = true; G.addScore(200, this.x + 8, this.y); }
    }
  }
  class Firework extends Entity {
    constructor(G, x, y, delay) { super(G, x, y); this.delay = delay; this.t = 0; this.persist = true; this.z = 60; }
    update(G) {
      this.t++;
      if (this.t === this.delay) { G.sfx('firework'); G.addScore(500, this.x, this.y); }
      if (this.t > this.delay + 30) this.dead = true;
    }
    draw(G, R) {
      if (this.t < this.delay) return;
      const k = (this.t - this.delay) / 30, n = 12, rr = 4 + k * 26;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        R.spr('sparkle' + (1 + ((this.t >> 2) % 3)), Math.round(this.x + Math.cos(a) * rr - 4), Math.round(this.y + Math.sin(a) * rr - 4), false, false, 1 - k * 0.7, [0xffe066, 0xff6b9a, 0x7ce0ff][i % 3]);
      }
    }
  }

  // Power-ups
  class Item extends Entity {
    constructor(G, x, y, kind) {
      super(G, x, y); this.kind = kind; this.emerge = 32; this.baseY = y; this.dir = 1; this.z = -1; this.persist = false;
      this.gravity = 0.25; this.flipX = false;
      this.frame = { brezel: 'brezel', pepper: 'pepper1', star: 'star1', herz: 'herz' }[kind];
    }
    update(G) {
      if (this.emerge > 0) { this.emerge--; this.y = this.baseY - (32 - this.emerge) / 2; if (this.emerge === 0) this.y = this.baseY - 16; return; }
      const t = G.tick;
      if (this.kind === 'pepper') { this.frame = (t >> 3) & 1 ? 'pepper2' : 'pepper1'; return; }
      if (this.kind === 'star') {
        this.frame = (t >> 2) & 1 ? 'star2' : 'star1';
        this.vx = 1.2 * this.dir; G.move(this);
        if (this.hitWall) this.dir = -this.hitWall;
        if (this.onGround) this.vy = -4.2;
        if (this.hitCeil) this.vy = 1;
      } else {
        this.vx = 1.1 * this.dir; G.move(this);
        if (this.hitWall) this.dir = -this.hitWall;
      }
      if (this.y > G.area.h * T + 32) this.dead = true;
    }
    draw(G, R) {
      if (this.emerge > 0) {   // aus der Kiste aufsteigen: nur sichtbaren Teil zeigen (Kiste wird darüber gezeichnet)
        super.draw(G, R); return;
      }
      super.draw(G, R);
    }
  }

  class Fireball extends Entity {
    constructor(G, x, y, dir) {
      super(G, x, y); this.w = 8; this.h = 8; this.dir = dir; this.vx = 4 * dir; this.vy = 1.5; this.gravity = 0.32; this.maxFall = 4;
      this.persist = true; this.z = 20; this.flipX = false; this.semiSolid = true; this.t = 0;
    }
    update(G) {
      this.t++; this.frame = 'fire' + (1 + ((this.t >> 2) & 3));
      G.move(this);
      if (this.onGround) this.vy = -2.6;
      if (this.hitWall || this.hitCeil || !G.inView(this, 8)) { this.dead = true; if (this.hitWall) { G.puff(this.x + 4, this.y + 4); G.sfx('bump'); } }
      if (G.isLavaTile((this.x + 4) / T | 0, (this.y + 4) / T | 0)) this.dead = true;
      // Gegner treffen
      for (const e of G.entities) {
        if (!e.enemy || e.dead || e.dying || !e.active || e === this) continue;
        if (G.overlap(this, e)) {
          this.dead = true; G.puff(this.x + 4, this.y + 4);
          if (e.fireKillable) { G.sfx('fire_hit'); e.onFire(G, this); } else G.sfx('bump');
          break;
        }
      }
    }
  }

  class Vine extends Entity {
    constructor(G, col, row) {
      super(G, col * T, row * T); this.col = col; this.topRow = row; this.baseRow = row; this.w = 16; this.h = 0; this.grow = 0;
      this.persist = true; this.z = -2; this.gravity = 0;
    }
    update(G) {
      if (this.grow >= 0) {
        this.grow++;
        if (this.grow % 8 === 0) {
          const nr = this.topRow - 1;
          if (nr < 0 || G.isSolidTile(this.col, nr)) this.grow = -1;
          else this.topRow = nr;
        }
      }
      this.y = this.topRow * T; this.h = (this.baseRow - this.topRow) * T;
    }
    draw(G, R) {
      for (let r = this.topRow; r < this.baseRow; r++) R.spr(r === this.topRow ? 't_vine_top' : 't_vine', this.col * T, r * T);
    }
  }

  class Platform extends Entity {     // p = waagrecht, j = senkrecht, d = Fallplattform
    constructor(G, x, y, kind) {
      super(G, x, y); this.kind = kind; this.w = 48; this.h = 8; this.x0 = x; this.y0 = y; this.t = 0; this.gravity = 0;
      this.platform = true; this.dx = 0; this.dy = 0; this.persist = true; this.fall = -1; this.z = -1;
      this.phase = (x / T) % 7;
    }
    update(G) {
      const ox = this.x, oy = this.y; this.t++;
      if (this.kind === 'p') this.x = this.x0 + Math.sin(this.t * 0.02 + this.phase) * 40;
      else if (this.kind === 'j') this.y = this.y0 + Math.sin(this.t * 0.02 + this.phase) * 44;
      else if (this.kind === 'd') {
        if (this.fall > 0) { this.fall++; if (this.fall > 18) { this.vy = Math.min(this.vy + 0.15, 4); this.y += this.vy; } }
        if (this.y > G.area.h * T + 64) this.dead = true;
      }
      this.dx = this.x - ox; this.dy = this.y - oy;
    }
    stood() { if (this.kind === 'd' && this.fall < 0) this.fall = 1; }
    draw(G, R) {
      const x = Math.round(this.x), y = Math.round(this.y);
      R.spr('plat_l', x, y); R.spr('plat_m', x + 16, y); R.spr('plat_r', x + 32, y);
    }
  }

  class Spring extends Entity {
    constructor(G, x, y) { super(G, x, y); this.gravity = 0; this.spring = true; this.state = 0; this.t = 0; this.persist = true; this.flipX = false; this.frame = 'spring2'; }
    update(G) {
      if (this.state > 0) {
        this.t++;
        this.frame = this.t < 6 ? 'spring1' : this.t < 12 ? 'spring3' : 'spring2';
        if (this.t === 6) G.springLaunch(this);
        if (this.t >= 14) { this.state = 0; this.t = 0; }
      }
    }
  }

  // ================================================================== Spiel
  const G = {
    T, tick: 0, entities: [], player: null, cam: { x: 0, y: 0, w: 320, h: VH }, area: null,
    R: null, sprites: null, levels: [], ui: {},
    score: 0, coins: 0, lives: 3, levelIndex: 0, time: 400, timeAcc: 0,
    mode: 'title', modeT: 0, freeze: 0, checkpoint: null, rand,
  };
  SJB.Game = G;
  G.hooks = {};      // von hud.js gefüllt: backdrop, front, hud, screen
  G.VH = VH;

  const input = { left: false, right: false, up: false, down: false, jump: false, run: false, confirm: false };
  const prevIn = { jump: false, run: false, down: false, up: false, confirm: false };
  // „Bestätigen“ (für Einblendungen, Dialoge, Ergebnisse): Sprungtaste oder Enter, nur Flanke
  function confirmPressed() {
    const c = (input.jump && !prevIn.jump) || (input.confirm && !prevIn.confirm);
    return c;
  }
  function latchInput() { prevIn.jump = input.jump; prevIn.run = input.run; prevIn.confirm = input.confirm; }
  let jumpBuf = 0;

  // ---------------------------------------------------------------- Start
  G.init = function (canvas, ui) {
    G.ui = ui || {};
    const t0 = performance.now();
    if (!G.sprites) {
      G.sprites = SJB.buildSprites();
      G.atlasList = [G.sprites];
      if (SJB.buildBackdrops) { try { G.backdrops = SJB.buildBackdrops(); G.atlasList.push(G.backdrops); } catch (err) { console.warn('Hintergründe', err); } }
      if (SJB.Font) G.atlasList.push(SJB.Font.build());
      if (SJB.buildFx) G.atlasList.push(SJB.buildFx());
    }
    G.spriteMs = performance.now() - t0;
    G.R = new Renderer(canvas);
    if (!G.R.init(G.atlasList)) return false;
    G.levels = SJB.LEVELS || [];
    return true;
  };
  G.setInput = function (inp) { Object.assign(input, inp); };

  G.resize = function (W, H, integer) {
    const R = G.R; R.resize(W, H);
    // PC: Spielfeld 240 Pixel hoch, Breite bis 16:9; optional ganzzahlig skaliert (gestochen scharf)
    let scale = Math.min(H / VH, W / 320);
    if (integer && scale >= 1) scale = Math.floor(scale);
    scale = Math.max(scale, 0.5);
    let vw = Math.min(Math.floor(W / scale), 427);
    R.scale = scale; R.viewW = vw;
    R.offX = Math.round((W - vw * scale) / 2);
    R.offY = Math.round((H - VH * scale) / 2);
    G.cam.w = vw; G.portrait = false;
    G.gameRect = { x: R.offX, y: R.offY, w: vw * scale, h: VH * scale };
  };

  // ---------------------------------------------------------------- Level laden
  function parseArea(def) {
    const rows = def.map.map((s) => s.split(''));
    const h = rows.length, w = rows[0].length;
    return { def, rows, w, h, theme: def.theme, music: def.music, bg: def.bg, coinsLeft: {}, deco: [], spawns: [], water: def.theme === 'wasser' };
  }
  function hexToRgb(hex) {
    const v = parseInt((hex || '#6fb7ff').slice(1), 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }

  G.newGame = function (levelIndex) {
    G.score = 0; G.coins = 0; G.lives = 3; G.player = makePlayer();
    G.startLevel(levelIndex || 0, false);
  };
  G.startLevel = function (index, fromCheckpoint) {
    G.levelIndex = index;
    const L = G.levels[index];
    G.level = L;
    G.areas = {};
    for (const k in L.areas) {
      const d = L.areas[k];
      G.areas[k] = parseArea({ map: d.map, theme: d.theme || L.theme, music: d.music || L.music || d.theme || L.theme, bg: d.bg || L.bg });
    }
    if (!fromCheckpoint) G.checkpoint = null;
    G.time = L.time || 400; G.timeAcc = 0; G.levelCoins = 0; G.hurry = false;
    if (!fromCheckpoint || !G.stats || G.stats.level !== L.id) G.stats = { level: L.id, enemies: 0, coins: 0, startScore: G.score, timeBonus: 0, deaths: 0, frames: 0 };
    G.banners = []; G.shakeT = 0; G.dialog = null; G.results = null;
    if (!G.player) G.player = makePlayer();
    const p = G.player;
    Object.assign(p, { dead: false, star: 0, invuln: 0, vx: 0, vy: 0, state: 'normal', climbing: false, ride: null });
    G.bridge = null; G.endSeq = null; G.flag = null; G.bossDown = false;
    G.enterArea('main', null);
    if (G.checkpoint) { placePlayer(G.checkpoint.col, G.checkpoint.row); }
    G.mode = 'intro'; G.modeT = 0;
    if (SJB.Audio) SJB.Audio.stopMusic();
    if (G.ui.onIntro) G.ui.onIntro(L, G.lives);
    if (G.ui.onHud) G.ui.onHud();
  };
  G.beginPlay = function () {
    G.mode = 'play'; G.modeT = 0;
    playAreaMusic();
  };
  function playAreaMusic() {
    if (!SJB.Audio) return;
    SJB.Audio.setTempo(G.hurry ? 1.35 : 1);
    const bossNear = G.entities.some((e) => e.boss && e.active && !e.dead);
    SJB.Audio.music(G.player.star > 0 ? 'stern' : bossNear ? 'boss' : (G.area.music || G.area.theme));
  }

  G.enterArea = function (name, to) {
    const A = G.areas[name];
    G.areaName = name; G.area = A;
    G.bg = hexToRgb(A.bg);
    G.entities = [];
    G.bumps = []; G.tileAnim = 0;
    // Objekte aus der Karte holen (bei jedem Betreten neu)
    let start = null;
    const rows = A.rows;
    if (!A.scanned) {
      A.scanned = true; A.goal = null; A.marks = [];
      A.waterTop = 1;
      if (A.water) for (let r = 0; r < A.h; r++) if (rows[r].indexOf('~') >= 0) { A.waterTop = r; break; }
      for (let r = 0; r < A.h; r++) for (let c = 0; c < A.w; c++) {
        const ch = rows[r][c];
        if (ch === 'P') { A.start = { col: c, row: r }; rows[r][c] = '.'; }
        else if (DECO_CHARS[ch]) { A.deco.push({ kind: DECO_CHARS[ch], col: c, row: r }); rows[r][c] = '.'; }
        else if (ch === 'Q' || ch === 'F' || ch === 'L' || ch === 'E') { A.marks.push({ ch, col: c, row: r, done: false }); if (ch !== 'E') rows[r][c] = '.'; }
        else if (ch === 'G') { A.goal = { col: c, row: r }; }
        else if (ENEMY_CHARS.indexOf(ch) >= 0 || ch === 'p' || ch === 'j' || ch === 'd' || ch === 'n' || ch === 'T') {
          A.spawns.push({ ch, col: c, row: r });
          if (ch !== 'T') rows[r][c] = fillFor(rows, r, c, A);
        } else if (ch === 'C') A.coinsLeft[c + ',' + r] = 10;
      }
    }
    for (const s of A.spawns) {
      const x = s.col * T, y = s.row * T;
      let e = null;
      if (s.ch === 'p' || s.ch === 'j' || s.ch === 'd') e = new Platform(G, x, y, s.ch);
      else if (s.ch === 'n') e = new Spring(G, x, y);
      else if (SJB.ENTITY_FACTORIES[s.ch]) { try { e = SJB.ENTITY_FACTORIES[s.ch](G, x, y); } catch (err) { console.warn('Gegner ' + s.ch, err); } }
      if (e) { e.spawnCol = s.col; G.entities.push(e); }
    }
    start = to ? { col: to.col, row: to.row } : (A.start || { col: 2, row: A.h - 3 });
    placePlayer(start.col, start.row);
    const p = G.player;
    G.cam.y = A.h > 15 ? clamp(p.y - 120, 0, A.h * T - VH) : 0;
    G.cam.x = clamp(p.x + p.w / 2 - G.cam.w * 0.4, mapMinCam(), mapMaxCam());
    if (to && to.out === 'up') {
      p.state = 'pipeout'; p.pipeT = 0; p.pipeY = p.y; p.y += p.h; G.sfx('pipe');
    }
  };
  function fillFor(rows, r, c, A) {
    if (A.water) return '.';
    const nb = [rows[r][c - 1], rows[r][c + 1], rows[r - 1] && rows[r - 1][c]];
    for (const n of nb) if (n === 'w' || n === 'v' || n === '~' || n === '^') return n === '~' ? (rows[r - 1] && rows[r - 1][c] === '.' ? '~' : 'w') : n;
    return '.';
  }
  function placePlayer(col, row) {
    const p = G.player;
    p.x = col * T + 2; p.y = (row + 1) * T - p.h; p.vx = 0; p.vy = 0; p.dir = 1;
    G.cam.x = clamp(p.x + p.w / 2 - G.cam.w * 0.4, mapMinCam(), mapMaxCam());
  }
  function mapMinCam() { const mw = G.area.w * T; return mw < G.cam.w ? (mw - G.cam.w) / 2 : 0; }
  function mapMaxCam() { const mw = G.area.w * T; return mw < G.cam.w ? (mw - G.cam.w) / 2 : mw - G.cam.w; }

  // ---------------------------------------------------------------- Kacheln
  G.tileAt = function (c, r) {
    const A = G.area;
    if (c < 0 || c >= A.w) return 'X';
    if (r < 0 || r >= A.h) return '.';
    return A.rows[r][c];
  };
  G.isSolidTile = (c, r) => SOLID.has(G.tileAt(c, r));
  G.isSemiTile = (c, r) => SEMI.has(G.tileAt(c, r));
  G.isWaterTile = (c, r) => (G.area.water && r >= 0) || WATER.has(G.tileAt(c, r));
  G.isLavaTile = (c, r) => LAVA.has(G.tileAt(c, r));
  G.solidAt = (px, py) => G.isSolidTile(Math.floor(px / T), Math.floor(py / T));
  G.setTile = function (c, r, ch) { if (c >= 0 && c < G.area.w && r >= 0 && r < G.area.h) G.area.rows[r][c] = ch; };

  // Bewegung mit Kachel-Kollision (für Gegner, Items, Joh)
  G.move = function (e, noGravity) {
    if (!noGravity && e.gravity) { e.vy += e.gravity; if (e.vy > e.maxFall) e.vy = e.maxFall; }
    e.hitWall = 0; e.hitCeil = false;
    // X
    e.x += e.vx;
    const top = Math.floor(e.y / T), bot = Math.floor((e.y + e.h - 1) / T);
    if (e.vx > 0) {
      const c = Math.floor((e.x + e.w - 1) / T);
      for (let r = top; r <= bot; r++) if (G.isSolidTile(c, r)) { e.x = c * T - e.w; e.hitWall = 1; break; }
    } else if (e.vx < 0) {
      const c = Math.floor(e.x / T);
      for (let r = top; r <= bot; r++) if (G.isSolidTile(c, r)) { e.x = (c + 1) * T; e.hitWall = -1; break; }
    }
    // Y
    const prevBottom = e.y + e.h;
    e.y += e.vy;
    const wasGround = e.onGround; e.onGround = false;
    const left = Math.floor(e.x / T), right = Math.floor((e.x + e.w - 1) / T);
    if (e.vy >= 0) {
      const r = Math.floor((e.y + e.h) / T);
      for (let c = left; c <= right; c++) {
        const solid = G.isSolidTile(c, r), semi = e.semiSolid && G.isSemiTile(c, r) && prevBottom <= r * T + 0.01;
        if (solid || semi) {
          if (e.y + e.h > r * T || (wasGround && e.y + e.h + 1 >= r * T)) { e.y = r * T - e.h; e.vy = 0; e.onGround = true; }
          break;
        }
      }
    } else {
      const r = Math.floor(e.y / T);
      for (let c = left; c <= right; c++) if (G.isSolidTile(c, r)) { e.y = (r + 1) * T; e.vy = 0; e.hitCeil = true; break; }
    }
  };
  G.overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  G.inView = (e, m) => { m = m || 0; return e.x + e.w > G.cam.x - m && e.x < G.cam.x + G.cam.w + m && e.y + e.h > G.cam.y - m - 64 && e.y < G.cam.y + VH + m; };
  G.spawn = (e) => { e.active = true; G.entities.push(e); return e; };
  G.sfx = (n) => { if (SJB.Audio) SJB.Audio.sfx(n); };
  G.puff = (x, y) => G.spawn(new Effect(G, x, y, ['puff1', 'puff2', 'puff3'], 4));
  G.playerCenter = () => ({ x: G.player.x + G.player.w / 2, y: G.player.y + G.player.h / 2 });
  G.distToPlayer = (e) => G.player.x + G.player.w / 2 - (e.x + e.w / 2);

  // ---------------------------------------------------------------- Punkte
  G.addScore = function (pts, x, y) {
    if (pts === '1up') { G.oneUp(x, y); return; }
    G.score += pts;
    if (x !== undefined) G.spawn(new Popup(G, x, y, pts));
    hud();
  };
  G.oneUp = function (x, y) {
    G.lives++; G.sfx('oneup'); G.banner('1-UP!', 0x7dff8a, 80);
    if (x !== undefined) G.spawn(new Popup(G, x - 8, y, '1up'));
    hud();
  };
  const COMBO = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000];
  G.stompScore = function (e) {
    const p = G.player;
    const pts = p.combo < COMBO.length ? COMBO[p.combo] : '1up';
    p.combo++;
    G.addScore(pts, e.x + e.w / 2, e.y - 8);
  };
  G.addCoin = function (x, y) {
    G.coins++; G.levelCoins++; G.score += 200; G.sfx('coin');
    if (G.stats) G.stats.coins++; G.coinFlash = 12;
    if (G.coins >= 100) { G.coins -= 100; G.oneUp(x, y); }
    hud();
  };
  function hud() { if (G.ui.onHud) G.ui.onHud(); }
  // Große Einblendung mitten im Bild (z. B. „ZWISCHENSTAND!“)
  G.banner = function (text, color, ticks) {
    G.banners = G.banners || [];
    G.banners.push({ text, color: color === undefined ? 0xffd166 : color, t: 0, life: ticks || 100 });
    if (G.banners.length > 3) G.banners.shift();
  };
  G.shake = function (amount, ticks) {
    if (G.ui.noShake) return;
    G.shakeA = Math.max(G.shakeA || 0, amount); G.shakeT = Math.max(G.shakeT || 0, ticks || 12);
  };

  // ---------------------------------------------------------------- Gegner-Tod
  G.killFlip = function (e, pts) {
    if (e.dying || e.dead) return;
    e.dying = true; e.vy = -3.2; e.vx = sign(e.vx || e.dir) * 0.6 || 0.6; e.flipY = true; e.dieT = 0;
    if (pts) G.addScore(pts, e.x + e.w / 2, e.y - 8);
    if (e.enemy !== false && G.stats && !e.boss) G.stats.enemies++;
    if (e.boss) G.shake(4, 30);
  };
  G.killFlat = function (e, pts) {
    if (e.dying || e.dead) return;
    G.sfx('stomp');
    if (G.stats) G.stats.enemies++;
    const flat = e.frameBase ? e.frameBase + '_flat' : null;
    if (flat && G.R.has(flat)) {
      e.frame = flat; e.flatT = 30; e.enemy = false; e.update = function () { if (--this.flatT <= 0) this.dead = true; };
      e.onPlayer = function () { };
    } else { e.dying = true; e.vy = -1; e.flipY = true; }
    if (pts) G.addScore(pts, e.x + e.w / 2, e.y - 8);
  };
  G.bossDefeated = function (e) {
    G.bossDown = true;
    if (G.ui.onBoss) G.ui.onBoss(e);
  };

  // ================================================================== Joh
  function makePlayer() {
    return {
      x: 0, y: 0, w: 12, h: 14, vx: 0, vy: 0, dir: 1, big: 0, onGround: false, ducking: false, star: 0, invuln: 0,
      state: 'normal', stateT: 0, climbing: false, swimming: false, anim: 0, throwT: 0, ride: null, combo: 0,
      coyote: 0, jumpHeld: false, skid: false, dead: false, pipeT: 0, fireCount: 0,
    };
  }
  function setBig(p, level) {
    const wasTall = p.big > 0 && !p.ducking, tall = level > 0;
    p.big = level;
    if (tall && !wasTall) { p.y -= 14; p.h = 28; }
    if (!tall && wasTall) { p.y += 14; p.h = 14; }
    if (!tall) p.ducking = false;
  }

  G.hurtPlayer = function () {
    const p = G.player;
    if (p.dead || p.invuln > 0 || p.star > 0 || p.state !== 'normal') return;
    if (p.big > 0) {
      G.sfx('shrink');
      p.state = 'shrink'; p.stateT = 0; p.from = p.big; G.freeze = 50;
      p.invuln = 150;
    } else G.killPlayer();
  };
  G.killPlayer = function () {
    const p = G.player;
    if (p.dead) return;
    p.dead = true; p.state = 'dead'; p.stateT = 0; p.vx = 0; p.vy = 0; p.star = 0;
    p.pit = p.y > G.area.h * T - 4;
    if (G.stats) G.stats.deaths++;
    G.shake(2, 14);
    if (p.big > 0) setBig(p, 0);
    G.mode = 'dying'; G.modeT = 0;
    if (SJB.Audio) { SJB.Audio.stopMusic(); SJB.Audio.music('tot'); }
  };
  G.bouncePlayer = function (strong) {
    const p = G.player;
    p.vy = (input.jump || strong) ? -5.2 : -3.6; p.onGround = false; p.jumpHeld = input.jump;
  };
  G.springLaunch = function (s) {
    const p = G.player;
    if (p.x + p.w > s.x && p.x < s.x + s.w && Math.abs(p.y + p.h - (s.y + 6)) < 14) {
      p.vy = input.jump ? -7.2 : -4.8; p.jumpHeld = true; p.onGround = false; p.ride = null; G.sfx('spring');
      p.y = s.y - p.h;
    }
  };
  function powerUp(kind, item) {
    const p = G.player;
    if (kind === 'herz') { G.oneUp(item.x + 8, item.y); return; }
    G.addScore(1000, item.x + 8, item.y);
    if (kind === 'star') { p.star = 620; G.sfx('powerup'); playAreaMusic(); G.banner('Sternkeks!', 0xffe066, 80); return; }
    G.sfx('powerup');
    if (kind === 'brezel') { if (p.big === 0) { p.state = 'grow'; p.stateT = 0; p.to = 1; G.freeze = 48; } }
    if (kind === 'pepper') {
      if (p.big === 0) { p.state = 'grow'; p.stateT = 0; p.to = 2; G.freeze = 48; } else if (p.big === 1) { p.state = 'firegrow'; p.stateT = 0; G.freeze = 40; }
    }
  }

  // Kiste von unten anstoßen
  function bumpTile(c, r) {
    const ch = G.tileAt(c, r), p = G.player;
    const x = c * T, y = r * T;
    let used = false;
    if (ch === 'B') {
      if (p.big > 0) {
        G.setTile(c, r, '.'); G.sfx('break'); G.score += 50; hud(); G.shake(1.5, 8);
        G.spawn(new Shard(G, x, y, -1.2, -5)); G.spawn(new Shard(G, x + 8, y, 1.2, -5));
        G.spawn(new Shard(G, x, y + 8, -1.2, -3)); G.spawn(new Shard(G, x + 8, y + 8, 1.2, -3));
        bumpAbove(c, r);
        return;
      }
      G.sfx('bump');
    } else if (ch === '?') { G.spawn(new CoinPop(G, x, y)); G.addCoin(x + 8, y); G.score -= 200; used = true; }
    else if (ch === 'C') {
      const k = c + ',' + r; G.area.coinsLeft[k] = (G.area.coinsLeft[k] || 10) - 1;
      G.spawn(new CoinPop(G, x, y)); G.addCoin(x + 8, y); G.score -= 200;
      if (G.area.coinsLeft[k] <= 0) used = true;
    } else if (ch === 'M') { spawnItem(x, y, p.big === 0 ? 'brezel' : 'pepper'); used = true; }
    else if (ch === '*') { spawnItem(x, y, 'star'); used = true; }
    else if (ch === 'U' || ch === 'H') { spawnItem(x, y, 'herz'); used = true; }
    else if (ch === 'V') { G.spawn(new Vine(G, c, r)); G.sfx('vine'); used = true; }
    else if (ch === 'N') { G.sfx('spring'); }
    else { G.sfx('bump'); return; }
    if (used) G.setTile(c, r, 'K');
    if (ch !== 'B' && ch !== 'N' && ch !== '?' && ch !== 'C') G.sfx('powerup_appear');
    if (ch === '?' || ch === 'C') G.sfx('bump');
    G.bumps.push({ c, r, t: 0 });
    bumpAbove(c, r);
  }
  function spawnItem(x, y, kind) {
    const it = new Item(G, x, y, kind); it.active = true; it.dir = 1;
    G.entities.push(it);
  }
  function bumpAbove(c, r) {
    const box = { x: c * T, y: r * T - 4, w: T, h: 4 };
    for (const e of G.entities) {
      if (e.dead || e.dying || !e.active) continue;
      if (!G.overlap(box, e)) continue;
      if (e.enemy && e.bumpKillable) e.onBump(G);
      else if (e instanceof Item && e.emerge === 0) { e.vy = -3.5; e.dir = (e.x + e.w / 2 < c * T + 8) ? -1 : 1; }
    }
    // Taler auf der Kiste einsammeln
    if (G.tileAt(c, r - 1) === 'o') { G.setTile(c, r - 1, '.'); G.spawn(new CoinPop(G, c * T, (r - 1) * T)); G.addCoin(c * T + 8, (r - 1) * T); G.score -= 200; }
  }

  // ---------------------------------------------------------------- Joh: Update
  function updatePlayer() {
    const p = G.player;
    const jumpPressed = input.jump && !prevIn.jump;
    const runPressed = input.run && !prevIn.run;
    if (jumpPressed) jumpBuf = 7; else if (jumpBuf > 0) jumpBuf--;

    if (p.state === 'grow' || p.state === 'shrink' || p.state === 'firegrow') { animPowerState(p); return; }
    if (p.state === 'pipe') { updatePipe(p); return; }
    if (p.state === 'pipeout') {
      p.pipeT++; p.y = p.pipeY + p.h - Math.min(p.pipeT * 0.5, p.h);
      if (p.pipeT * 0.5 >= p.h) { p.state = 'normal'; p.y = p.pipeY; }
      return;
    }
    if (p.state === 'flag') { updateFlag(p); return; }
    if (p.state === 'auto') { autoWalk(p); return; }
    if (p.state === 'frozen') return;

    if (p.star > 0) { p.star--; if (p.star === 0) playAreaMusic(); }
    if (p.invuln > 0) p.invuln--;
    if (p.throwT > 0) p.throwT--;

    const c0 = Math.floor((p.x + p.w / 2) / T), rMid = Math.floor((p.y + p.h / 2) / T);
    p.swimming = G.isWaterTile(c0, rMid) || (G.area.water);
    const onIce = p.onGround && (G.tileAt(Math.floor((p.x + 2) / T), Math.floor((p.y + p.h + 1) / T)) === 'I' || G.tileAt(Math.floor((p.x + p.w - 2) / T), Math.floor((p.y + p.h + 1) / T)) === 'I' || (G.area.theme === 'schnee' && G.area.def.icy));

    // Feuer
    if (runPressed && p.big === 2 && !p.ducking && !p.climbing) {
      let n = 0; for (const e of G.entities) if (e instanceof Fireball && !e.dead) n++;
      if (n < 2) { G.spawn(new Fireball(G, p.dir > 0 ? p.x + p.w : p.x - 8, p.y + 6, p.dir)); G.sfx('fireball'); p.throwT = 8; }
    }

    // Ranke
    if (!p.climbing && (input.up || (input.down && !p.onGround))) {
      for (const e of G.entities) {
        if (e instanceof Vine && p.x + p.w > e.x + 3 && p.x < e.x + e.w - 3 && p.y < e.y + e.h && p.y + p.h > e.y + 2) {
          p.climbing = e; p.vx = 0; p.vy = 0; p.x = e.x + (p.dir > 0 ? -5 : 9); break;
        }
      }
    }
    if (p.climbing) {
      const v = p.climbing;
      p.vy = input.up ? -1 : input.down ? 1 : 0;
      p.y += p.vy; p.anim += Math.abs(p.vy) * 0.12;
      if (p.y < v.y - p.h + 6) p.y = v.y - p.h + 6;
      if (p.y < -p.h) p.y = -p.h;
      if (input.left && p.dir > 0) { p.dir = -1; p.x = v.x + 9; } else if (input.right && p.dir < 0) { p.dir = 1; p.x = v.x - 5; }
      if (jumpPressed || p.y + p.h >= v.y + v.h + 2 || (input.down && G.isSolidTile(c0, Math.floor((p.y + p.h + 1) / T)))) {
        p.climbing = false;
        if (jumpPressed) { p.vy = -3.8; p.vx = (input.left ? -1.2 : input.right ? 1.2 : 0); }
      }
      if (p.climbing) { afterMove(p); return; }
    }

    // Ducken
    const wantDuck = input.down && p.big > 0 && p.onGround && !p.swimming;
    if (wantDuck && !p.ducking) { p.ducking = true; p.y += 14; p.h = 14; }
    else if (!wantDuck && p.ducking && (p.onGround || !input.down)) {
      // aufstehen nur wenn Platz
      const r = Math.floor((p.y - 14) / T);
      const blocked = G.isSolidTile(Math.floor(p.x / T), r) || G.isSolidTile(Math.floor((p.x + p.w - 1) / T), r);
      if (!blocked) { p.ducking = false; p.y -= 14; p.h = 28; }
    }

    // Laufen
    const dirIn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const running = input.run;
    let maxV = p.swimming ? 1.1 : running ? 2.5 : 1.5;
    let acc = p.swimming ? 0.035 : running ? 0.07 : 0.055;
    let fric = 0.07;
    if (onIce) { acc *= 0.35; fric = 0.012; }
    p.skid = false;
    if (dirIn !== 0 && !(p.ducking && p.onGround)) {
      if (p.onGround) p.dir = dirIn; else if (sign(p.vx) !== dirIn || p.swimming) p.dir = dirIn;
      if (p.vx * dirIn < 0 && p.onGround) { p.vx += dirIn * (onIce ? 0.05 : 0.16); p.skid = true; if (G.tick % 6 === 0) G.puff(p.x + p.w / 2, p.y + p.h - 2); }
      else if (Math.abs(p.vx) < maxV || p.vx * dirIn < 0) { p.vx += dirIn * acc; if (p.vx * dirIn > maxV) p.vx = maxV * dirIn; }
      else if (p.onGround) p.vx -= sign(p.vx) * Math.min(0.04, Math.abs(p.vx) - maxV);
    } else if (p.onGround) {
      p.vx -= sign(p.vx) * Math.min(Math.abs(p.vx), fric);
    } else if (p.swimming) p.vx *= 0.99;

    // Springen / Schwimmen
    if (p.onGround) { p.coyote = 6; p.combo = 0; } else if (p.coyote > 0) p.coyote--;
    if (p.swimming) {
      if (jumpPressed) { p.vy = -2.3; G.sfx('jump'); p.anim = 0; p.swimStroke = 12; }
      p.vy += 0.06; if (p.vy > 1.4) p.vy = 1.4; if (p.vy < -2.6) p.vy = -2.6;
      if (G.area.water && p.y < 8) { p.y = 8; if (p.vy < 0) p.vy = 0; }
    } else {
      if (jumpBuf > 0 && (p.onGround || p.coyote > 0) && !p.ride?.spring) {
        jumpBuf = 0; p.coyote = 0;
        p.vy = -(4.75 + Math.min(Math.abs(p.vx), 2.5) / 2.5 * 0.55);
        p.onGround = false; p.jumpHeld = true; p.ride = null;
        G.sfx(p.big ? 'jump_big' : 'jump');
      }
      if (!input.jump) p.jumpHeld = false;
      p.vy += (p.vy < 0 && p.jumpHeld) ? 0.165 : 0.5;
      if (p.vy > 4.5) p.vy = 4.5;
    }

    // Plattform mitnehmen
    if (p.ride) {
      const pl = p.ride;
      if (pl.dead || p.x + p.w < pl.x || p.x > pl.x + pl.w || p.vy < 0) p.ride = null;
      else { p.x += pl.dx; p.y = pl.y - p.h; if (p.vy > 0) p.vy = 0; }
    }

    movePlayer(p);
    afterMove(p);

    // Röhre betreten
    checkPipes(p);
  }

  function movePlayer(p) {
    const prevTop = p.y, prevBottom = p.y + p.h;
    // X-Achse
    p.x += p.vx;
    if (p.x < G.cam.x) { p.x = G.cam.x; if (p.vx < 0) p.vx = 0; }
    const top = Math.floor(p.y / T), bot = Math.floor((p.y + p.h - 1) / T);
    if (p.vx > 0 || p.vx === 0) {
      const c = Math.floor((p.x + p.w - 1) / T);
      for (let r = top; r <= bot; r++) if (G.isSolidTile(c, r)) { p.x = c * T - p.w; p.vx = 0; break; }
    }
    if (p.vx < 0 || p.vx === 0) {
      const c = Math.floor(p.x / T);
      for (let r = top; r <= bot; r++) if (G.isSolidTile(c, r)) { p.x = (c + 1) * T; p.vx = 0; break; }
    }
    // Y-Achse
    p.y += p.vy;
    const wasGround = p.onGround || !!p.ride;
    p.onGround = false;
    const left = Math.floor(p.x / T), right = Math.floor((p.x + p.w - 1) / T);
    if (p.vy >= 0) {
      const r = Math.floor((p.y + p.h) / T);
      let landed = false, landCol = -1;
      for (let c = left; c <= right; c++) {
        const ch = G.tileAt(c, r);
        const solid = SOLID.has(ch), semi = SEMI.has(ch) && prevBottom <= r * T + 0.01;
        if ((solid || semi) && (p.y + p.h > r * T || (wasGround && p.y + p.h + 2 >= r * T))) { landed = true; if (ch === 'N') landCol = c; }
      }
      if (landed) {
        if (p.vy > 3.2 && !wasGround) { G.puff(p.x + 1, p.y + p.h - 3 + (r * T - p.h - p.y)); G.puff(p.x + p.w - 1, r * T - 3); }
        p.y = r * T - p.h; p.vy = 0; p.onGround = true; p.ride = null;
        if (landCol >= 0) { // Notenblock federt
          G.bumps.push({ c: landCol, r, t: 0, down: true });
          p.vy = input.jump ? -6.6 : -4.2; p.onGround = false; p.jumpHeld = true; G.sfx('spring');
        }
      }
    } else {
      const r = Math.floor(p.y / T);
      const hits = [];
      for (let c = left; c <= right; c++) {
        const ch = G.tileAt(c, r);
        if (SOLID.has(ch) || (ch === 'H' && prevTop >= (r + 1) * T - 0.01)) hits.push(c);
      }
      if (hits.length) {
        // Ecken-Korrektur: nur knapp gestreift -> seitlich vorbeischieben
        if (hits.length === 1 && !p.swimming) {
          const c = hits[0], pc = p.x + p.w / 2;
          const ov = pc < c * T + 8 ? (p.x + p.w) - c * T : (c + 1) * T - p.x;
          const ch = G.tileAt(c, r);
          if (ov <= 4 && ch !== 'H') {
            const nx = pc < c * T + 8 ? c * T - p.w : (c + 1) * T;
            const nc = Math.floor((pc < c * T + 8 ? nx : nx + p.w - 1) / T);
            if (!G.isSolidTile(nc, r)) { p.x = nx; hits.length = 0; }
          }
        }
        if (hits.length) {
          p.y = (r + 1) * T; p.vy = p.swimming ? 0 : 1; p.jumpHeld = false;
          const pc = p.x + p.w / 2;
          let best = hits[0];
          for (const c of hits) if (Math.abs(c * T + 8 - pc) < Math.abs(best * T + 8 - pc)) best = c;
          const ch = G.tileAt(best, r);
          if (BUMPABLE.has(ch) || ch === 'H') bumpTile(best, r); else G.sfx('bump');
        }
      }
    }
    // Plattformen / Federn (oben begehbar)
    if (p.vy >= 0) {
      for (const e of G.entities) {
        if (!(e.platform || e.spring) || e.dead || !e.active) continue;
        const top = e.spring ? e.y + 6 : e.y;
        const prevB = e.platform ? prevBottom - (e.dy || 0) : prevBottom;
        if (p.x + p.w > e.x + 1 && p.x < e.x + e.w - 1 && prevB <= top + 1 && p.y + p.h >= top) {
          p.y = top - p.h; p.vy = 0; p.onGround = true;
          if (e.platform) { p.ride = e; e.stood(); }
          if (e.spring && e.state === 0) { e.state = 1; e.t = 0; }
        }
      }
    }
  }

  function afterMove(p) {
    // Taler einsammeln (Kachel o)
    const c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w - 1) / T);
    const r0 = Math.floor(p.y / T), r1 = Math.floor((p.y + p.h - 1) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const ch = G.tileAt(c, r);
      if (ch === 'o') { G.setTile(c, r, '.'); G.addCoin(c * T + 8, r * T); G.spawn(new Effect(G, c * T + 8, r * T + 8, ['sparkle1', 'sparkle2', 'sparkle3'], 4)); }
    }
    // Stacheln (Kontakt von oben oder Seite)
    const spike = (c, r) => G.tileAt(c, r) === 'A';
    const fr = Math.floor((p.y + p.h + 1) / T);
    if (spike(c0, fr) || spike(c1, fr) || spike(Math.floor((p.x - 1) / T), r1) || spike(Math.floor((p.x + p.w) / T), r1) || spike(c0, Math.floor((p.y - 1) / T))) G.hurtPlayer();
    // Lava
    const lr = Math.floor((p.y + p.h - 4) / T);
    if (G.isLavaTile(Math.floor((p.x + 3) / T), lr) || G.isLavaTile(Math.floor((p.x + p.w - 3) / T), lr)) { G.killPlayer(); return; }
    // Abgrund
    if (p.y > G.area.h * T + 8) { G.killPlayer(); return; }
    // Animation
    if (p.onGround) p.anim += Math.abs(p.vx) * 0.11; else if (p.swimming) p.anim += 0.08;
    // Markierungen (Checkpoint, Hebel, Freund)
    const A = G.area;
    for (const m of A.marks) {
      if (m.done) continue;
      const mx = m.col * T;
      if (m.ch === 'Q' && p.x + p.w > mx + 4 && p.x < mx + 12) {
        m.done = true; G.checkpoint = { col: m.col, row: m.row }; G.sfx('checkpoint'); G.banner('Zwischenfahne!', 0x8ad8ff, 90);
        for (let i = 0; i < 6; i++) G.spawn(new Effect(G, mx + 8 + (rand() - 0.5) * 16, m.row * T - 8 + (rand() - 0.5) * 20, ['sparkle1', 'sparkle2', 'sparkle3'], 5, 0, -0.4));
      }
      if (m.ch === 'E' && p.x + p.w > mx && p.x < mx + T && p.y < (m.row + 1) * T && p.y + p.h > m.row * T) { m.done = true; startBridge(m); }
    }
    // Zielstange
    if (A.goal && G.mode === 'play') {
      const gx = A.goal.col * T + 6;
      if (p.x + p.w >= gx && p.x <= gx + 4 && p.y + p.h > (A.goal.row - 10) * T) startFlag(p);
    }
  }

  function checkPipes(p) {
    const L = G.level;
    if (!L.pipes || G.mode !== 'play') return;
    for (const pp of L.pipes) {
      if (pp.area !== G.areaName) continue;
      const px = pp.col * T, py = pp.row * T;
      if (pp.dir === 'down' && input.down && p.onGround && Math.abs(p.y + p.h - py) < 2 && p.x >= px + 1 && p.x + p.w <= px + 31) {
        enterPipe(p, pp); return;
      }
      if (pp.dir === 'right' && input.right && (p.onGround || p.swimming) && Math.abs(p.x + p.w - px) < 2 && p.y + p.h > py && p.y >= py - 2 && p.y + p.h <= py + 2 * T + 1) {
        enterPipe(p, pp); return;
      }
      if (pp.dir === 'up' && input.up && Math.abs(p.y - (py + T)) < 3 && p.x >= px + 1 && p.x + p.w <= px + 31) {
        enterPipe(p, pp); return;
      }
    }
  }
  function enterPipe(p, pp) {
    p.state = 'pipe'; p.pipe = pp; p.pipeT = 0; p.vx = 0; p.vy = 0; p.ducking && p.big && (p.ducking = false, p.y -= 14, p.h = 28);
    G.sfx('pipe');
  }
  function updatePipe(p) {
    const pp = p.pipe; p.pipeT++;
    if (pp.dir === 'down') p.y += 0.6; else if (pp.dir === 'up') p.y -= 0.6; else { p.x += 0.6; p.anim += 0.1; }
    if (p.pipeT > 50) {
      p.state = 'normal';
      const to = pp.to;
      G.fade = 20;
      G.enterArea(to.area || 'main', to);
      playAreaMusic();
    }
  }

  function animPowerState(p) {
    p.stateT++;
    if (p.state === 'grow') {
      const seq = [0, 1, 0, 1, 2, 1, 2, 1, 2, 2];
      p.morph = seq[Math.min(seq.length - 1, (p.stateT / 5) | 0)];
      if (p.stateT >= 48) { setBig(p, p.to); p.state = 'normal'; p.morph = null; }
    } else if (p.state === 'shrink') {
      const seq = [2, 1, 2, 1, 0, 1, 0, 1, 0, 0];
      p.morph = seq[Math.min(seq.length - 1, (p.stateT / 5) | 0)];
      if (p.stateT >= 50) { setBig(p, p.from === 2 ? 1 : 0); if (p.from === 2) p.big = 1; p.state = 'normal'; p.morph = null; }
    } else if (p.state === 'firegrow') {
      p.morph = (p.stateT >> 2) & 1 ? 3 : 2;
      if (p.stateT >= 40) { p.big = 2; p.state = 'normal'; p.morph = null; }
    }
  }

  // ---------------------------------------------------------------- Zielstange
  function startFlag(p) {
    const A = G.area;
    const gx = A.goal.col * T;
    const topY = (A.goal.row - 10) * T;
    const h = A.goal.row * T - (p.y + p.h);
    const pts = h >= 128 ? 5000 : h >= 96 ? 2000 : h >= 64 ? 800 : h >= 32 ? 400 : 100;
    G.addScore(pts, gx + 16, p.y);
    p.state = 'flag'; p.stateT = 0; p.vx = 0; p.vy = 0; p.x = gx + 8 - p.w - 1; p.dir = 1; p.star = 0;
    G.flag = { y: topY + 16, bottom: A.goal.row * T - 16 - 2, castleFlag: 0, done: false };
    // Feuerwerk, wenn letzte Ziffer der Restzeit == letzte Ziffer der Taler in diesem Level
    G.fireworkCheck = (G.time % 10) === (G.levelCoins % 10);
    G.mode = 'flag'; G.modeT = 0;
    if (SJB.Audio) { SJB.Audio.stopMusic(); SJB.Audio.sfx('flag'); }
  }
  function updateFlag(p) {
    const A = G.area, F = G.flag;
    p.stateT++;
    if (F.y < F.bottom) F.y = Math.min(F.bottom, F.y + 2);
    const bottomY = A.goal.row * T - p.h;
    if (p.y < bottomY) p.y = Math.min(bottomY, p.y + 2);
    if (p.y >= bottomY && F.y >= F.bottom && p.stateT > 30) {
      p.state = 'auto'; p.stateT = 0; p.x = A.goal.col * T + 9; p.dir = 1;
      if (SJB.Audio) SJB.Audio.music('ziel');
    }
  }
  function autoWalk(p) {
    p.stateT++;
    const A = G.area;
    if (G.endSeq) { endSeqWalk(p); return; }
    if (p.stateT < 20) return;
    p.vx = 1.3; p.dir = 1;
    movePlayer(p); p.anim += 0.15;
    const doorX = (A.goal.col + 4) * T + 32;
    if (p.x + p.w / 2 >= doorX && !p.hidden) { p.hidden = true; G.modeT = 0; G.mode = 'tally'; }
  }

  // ---------------------------------------------------------------- Burg-Ende
  function startBridge(m) {
    const p = G.player;
    p.state = 'frozen'; p.vx = 0; p.vy = 0; p.star = 0;
    if (SJB.Audio) SJB.Audio.stopMusic();
    // Brückenkacheln links vom Hebel einsammeln
    const tiles = [];
    const r = m.row + 1;
    for (let rr = m.row - 2; rr <= m.row + 2; rr++) {
      let c = m.col - 1;
      while (c >= 0 && G.tileAt(c, rr) !== '_' && c > m.col - 4) c--;
      while (c >= 0 && G.tileAt(c, rr) === '_') { tiles.push({ c, r: rr }); c--; }
    }
    G.bridge = { tiles, t: 0, i: 0, row: r };
    G.mode = 'bridge'; G.modeT = 0;
    G.setTile(m.col, m.row, '.');
    G.sfx('select');
  }
  function updateBridge() {
    const B = G.bridge; B.t++;
    if (B.t > 30 && B.t % 3 === 0 && B.i < B.tiles.length) {
      const tl = B.tiles[B.i++]; G.setTile(tl.c, tl.r, '.'); G.sfx('bridge_fall'); G.shake(1.5, 6);
      G.spawn(new Shard(G, tl.c * T + 4, tl.r * T, 0, 1));
    }
    // Entities bewegen (Boss fällt)
    for (const e of G.entities) {
      if (!e.boss || e.dead) continue;
      if (e.dying) continue;
      if (B.i >= B.tiles.length) { e.vx = 0; e.update = function (G2) { this.vy = Math.min(this.vy + 0.2, 5); this.y += this.vy; if (this.y > G2.area.h * T + 32) { this.dead = true; } }; }
    }
    const bossLeft = G.entities.some((e) => e.boss && !e.dead);
    if (B.i >= B.tiles.length && !bossLeft && B.t > 60) {
      if (!B.ended) {
        B.ended = true; B.t2 = 0;
        if (SJB.Audio) { SJB.Audio.sfx('boss_die'); SJB.Audio.music('burg_ende'); }
        if (!G.bossDown) G.addScore(5000, G.player.x, G.player.y - 16);
      }
      if (++B.t2 > 40) {
        G.mode = 'play';
        const p = G.player; p.state = 'auto'; p.stateT = 0;
        G.endSeq = { phase: 'walk', t: 0 };
      }
    }
  }
  function endSeqWalk(p) {
    const S = G.endSeq; S.t++;
    const m = G.area.marks.find((mm) => mm.ch === 'F' || mm.ch === 'L');
    const targetX = m ? m.col * T - p.w - 4 : p.x;
    if (S.phase === 'walk') {
      if (p.x < targetX) {
        p.vx = 1.2; p.dir = 1;
        p.vy += 0.5; if (p.vy > 4) p.vy = 4;
        movePlayer(p); p.anim += 0.15;
        if (p.x > G.area.w * T || S.t > 900) { S.phase = 'talk'; S.t = 0; }
        if (p.y > G.area.h * T) { p.y = 0; }
      } else { p.vx = 0; S.phase = 'talk'; S.t = 0; }
    } else if (S.phase === 'talk' && S.t === 1) {
      const fin = m && m.ch === 'L';
      G.mode = 'endtalk';
      G.dialog = makeDialog(fin);
    }
  }
  const HINTS = [
    'Danke, Joh! Ich bin Funki, das Glühwürmchen. Lina war hier - aber der Baron hat sie zur Muschelküste gebracht!',
    'Puh, gerettet! Lina wurde in einer Eiskutsche zum Frostgipfel gefahren. Zieh dich warm an, Joh!',
    'Du bist ja schnell! Lina ist im Glutberg - der letzten Burg des Barons. Pass auf die Lava auf!',
  ];
  function makeDialog(fin) {
    const w = parseInt(G.level.id, 10) || 1;
    if (fin) return { fin, name: 'Lina', portrait: 'lina1', pages: ['Joh! Ich wusste, dass du kommst!', 'Baron Grollhorn ist in die Lava geplumpst. Jetzt gehen wir nach Hause ins Sonnental!'], page: 0, chars: 0 };
    return { fin, name: 'Funki', portrait: 'freund', pages: [HINTS[(w - 1) % HINTS.length]], page: 0, chars: 0 };
  }
  function updateDialog() {
    const D = G.dialog; if (!D) return;
    const txt = D.pages[D.page];
    if (D.chars < txt.length) {
      D.chars += 0.7;
      if ((D.chars | 0) % 3 === 0 && txt[D.chars | 0] !== ' ') G.sfx('beep');
      if (confirmPressed()) D.chars = txt.length;
      return;
    }
    if (confirmPressed()) {
      G.sfx('select');
      if (D.page < D.pages.length - 1) { D.page++; D.chars = 0; return; }
      G.dialog = null;
      G.continueAfterCastle();
    }
  }

  // ================================================================== Hauptupdate
  G.update = function () {
    G.tick++;
    G.modeT++;
    if (G.fade > 0) G.fade--;
    if (G.shakeT > 0) G.shakeT--;
    if (G.banners) { for (const b of G.banners) b.t++; G.banners = G.banners.filter((b) => b.t < b.life); }
    if (G.coinFlash > 0) G.coinFlash--;
    if (G.mode === 'intro') { const sk = G.modeT > 25 && confirmPressed(); latchInput(); if (G.modeT > 140 || sk) G.beginPlay(); return; }
    if (G.mode === 'tally') { updateTally(); updateEntities(); latchInput(); return; }
    if (G.mode === 'bridge') { updateBridge(); updateEntities(true); latchInput(); return; }
    if (G.mode === 'endtalk') { updateDialog(); updateEntities(); latchInput(); return; }
    if (G.mode === 'results') { updateResults(); latchInput(); return; }
    if (G.mode === 'title' || G.mode === 'over' || G.mode === 'win') { updateEntities(); latchInput(); return; }
    if (G.mode === 'dying') { updateDying(); latchInput(); return; }
    if (G.stats) G.stats.frames++;

    // Zeit
    if (G.mode === 'play' && G.player.state === 'normal') {
      if (++G.timeAcc >= 24) {
        G.timeAcc = 0; G.time--;
        if (G.time === 100 && !G.hurry) { G.hurry = true; G.sfx('pause'); if (SJB.Audio) SJB.Audio.setTempo(1.35); G.banner('Beeil dich!', 0xff6b6b, 120); }
        if (G.time <= 0) { G.time = 0; G.killPlayer(); }
        hud();
      }
    }

    updatePlayer();
    latchInput();
    if (G.freeze > 0) { G.freeze--; updateCamera(); return; }
    updateEntities();
    updateCamera();
  };

  function updateEntities(bridgeMode) {
    const p = G.player;
    const ents = G.entities;
    const camR = G.cam.x + G.cam.w + 40;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (e.dead) continue;
      if (!e.active) {
        if (e.x < camR && e.x + e.w > G.cam.x - 40 && e.y < G.cam.y + VH + 48 && e.y + e.h > G.cam.y - 48) {
          e.active = true;
          if (e.boss && SJB.Audio && G.mode === 'play' && !(p.star > 0)) SJB.Audio.music('boss');
        } else continue;
      }
      if (e.dying) {
        e.dieT = (e.dieT || 0) + 1; e.vy += 0.25; e.x += e.vx; e.y += e.vy;
        if (e.y > G.cam.y + VH + 40) e.dead = true;
        continue;
      }
      if (e.boss && bridgeMode && G.bridge && G.bridge.i >= G.bridge.tiles.length) { e.update(G); continue; }
      e.update(G);
      if (e.dead) continue;
      // automatisch entfernen
      if (!e.persist && (e.x + e.w < G.cam.x - 96 || e.y > G.area.h * T + 48)) { e.dead = true; continue; }
      if (e.enemy && e.y > G.area.h * T + 16) { e.dead = true; continue; }
      // Lava tötet Gegner (außer Glut)
      if (e.enemy && !e.lavaProof && G.isLavaTile(Math.floor((e.x + e.w / 2) / T), Math.floor((e.y + e.h - 2) / T))) { e.dead = true; continue; }
      // Gegner untereinander
      if (e.turnOnEnemy && e.enemy) {
        for (let j = i + 1; j < ents.length; j++) {
          const o = ents[j];
          if (!o.enemy || !o.turnOnEnemy || o.dead || o.dying || !o.active) continue;
          if (G.overlap(e, o)) {
            if ((e.x < o.x && e.dir > 0) || (e.x > o.x && e.dir < 0)) e.dir = -e.dir;
            if ((o.x < e.x && o.dir > 0) || (o.x > e.x && o.dir < 0)) o.dir = -o.dir;
          }
        }
      }
      // Kontakt mit Joh
      if (p.dead || p.state !== 'normal' || p.hidden) continue;
      if (!G.overlap(p, e)) continue;
      if (e instanceof Item) {
        if (e.emerge > 0 && e.kind !== 'pepper') continue;
        e.dead = true; powerUp(e.kind, e); continue;
      }
      if (e.enemy) {
        if (p.star > 0 && e.starKillable) { G.sfx('kick'); e.onStar(G); continue; }
        const stomp = p.vy > 0.5 && (p.y + p.h - p.vy) <= e.y + Math.max(6, e.h * 0.5);
        e.onPlayer(G, stomp);
      } else if (e.onPlayer && e.touchable) e.onPlayer(G, false);
    }
    // aufräumen
    let w = 0;
    for (let i = 0; i < ents.length; i++) if (!ents[i].dead) ents[w++] = ents[i];
    ents.length = w;
    // Kisten-Animation
    for (const b of G.bumps) b.t++;
    G.bumps = G.bumps.filter((b) => b.t < 10);
  }

  function updateCamera() {
    const p = G.player, cam = G.cam;
    const target = p.x + p.w / 2 - cam.w * 0.42;
    if (target > cam.x) cam.x = Math.min(target, cam.x + 4);
    cam.x = clamp(cam.x, mapMinCam(), Math.max(mapMinCam(), mapMaxCam()));
    if (G.area.h > 15) {
      const ty = clamp(p.y + p.h / 2 - 130, 0, G.area.h * T - VH);
      cam.y += (ty - cam.y) * 0.12;
    } else cam.y = 0;
  }

  function updateDying() {
    const p = G.player;
    p.stateT++;
    if (p.stateT === 30 && !p.pit) p.vy = -5.2;
    if (p.stateT > 30 && !p.pit) { p.vy += 0.25; p.y += p.vy; }
    if (p.stateT > 200) {
      G.lives--;
      hud();
      if (G.lives <= 0) {
        G.mode = 'over'; G.modeT = 0;
        if (SJB.Audio) SJB.Audio.music('gameover');
        if (G.ui.onGameOver) G.ui.onGameOver();
      } else {
        const big = 0; p.big = big; p.h = 14; p.ducking = false;
        G.startLevel(G.levelIndex, true);
      }
    }
  }

  function updateTally() {
    const p = G.player;
    if (G.time > 0) {
      const n = Math.min(G.time, 2);
      G.time -= n; G.score += 50 * n; if (G.stats) G.stats.timeBonus += 50 * n;
      if (G.modeT % 3 === 0) G.sfx('beep');
      hud();
      G.modeT = 0; G.tallyDone = false;
      return;
    }
    if (!G.tallyDone) {
      G.tallyDone = true; G.modeT = 0;
      const A = G.area;
      // Feuerwerk: letzte Ziffer der Zeit == letzte Ziffer der gesammelten Taler
      if (G.fireworkCheck) {
        const n = 4;
        for (let i = 0; i < n; i++) G.spawn(new Firework(G, (A.goal.col + 4) * T + 20 + rand() * 60, 40 + rand() * 60, 20 + i * 35));
        G.fireworkDelay = n * 35 + 40;
      } else G.fireworkDelay = 0;
      p.hidden = true;
    }
    if (G.flag) G.flag.castleFlag = Math.min(16, G.flag.castleFlag + 0.5);
    if (G.modeT > 90 + (G.fireworkDelay || 0)) G.showResults();
  }
  // Ergebnis-Bildschirm nach jedem Level
  G.showResults = function () {
    const st = G.stats || { enemies: 0, coins: 0, startScore: 0, timeBonus: 0, frames: 0 };
    const total = G.score - st.startScore;
    G.results = { t: 0, lines: [
      { label: 'Zeitbonus', value: st.timeBonus, icon: 'hud_clock' },
      { label: 'Taler', value: st.coins, icon: 'hud_taler', suffix: '' },
      { label: 'Gegner besiegt', value: st.enemies, icon: 'hud_skull' },
      { label: 'Spielzeit', value: Math.round(st.frames / 60), icon: 'hud_flag', time: true },
    ], total, record: false };
    if (G.ui.onResults) G.ui.onResults(G.results);
    G.mode = 'results'; G.modeT = 0;
    if (G.ui.onLevelDone) G.ui.onLevelDone(G.levelIndex);
  };
  function updateResults() {
    const R = G.results; R.t++;
    if (R.t % 8 === 0 && R.t < 8 * 6) G.sfx('beep');
    if (R.t > 50 && confirmPressed()) { G.sfx('select'); G.levelDone(true); }
  }
  G.levelDone = function (fromResults) {
    if (!fromResults && G.mode !== 'results') { G.showResults(); return; }
    const p = G.player; p.hidden = false; p.state = 'normal';
    G.checkpoint = null;
    const next = G.levelIndex + 1;
    if (next >= G.levels.length) { G.mode = 'win'; if (G.ui.onWin) G.ui.onWin(); return; }
    G.startLevel(next, false);
  };
  G.continueAfterCastle = function () {
    const L = G.levels[G.levelIndex];
    const fin = G.levelIndex >= G.levels.length - 1 || (G.area.marks.some((m) => m.ch === 'L'));
    if (fin) { G.mode = 'win'; if (SJB.Audio) SJB.Audio.music('finale'); if (G.ui.onWin) G.ui.onWin(); return; }
    // Restzeit gutschreiben
    if (G.stats) G.stats.timeBonus += G.time * 50;
    G.score += G.time * 50; G.time = 0; hud();
    G.showResults();
    return L;
  };

  // ================================================================== Zeichnen
  const THEME_FALLBACK = 'wiese';
  function tf(theme, name) {
    const R = G.R, k = 't_' + theme + '_' + name;
    if (R.has(k)) return k;
    return 't_' + THEME_FALLBACK + '_' + name;
  }
  function tileFrame(ch, c, r, theme) {
    const t = G.tick;
    switch (ch) {
      case '#': { const up = G.tileAt(c, r - 1); return (up === '#' ) ? tf(theme, 'dirt') : tf(theme, 'ground'); }
      case 'X': case 'G': return tf(theme, 'block');
      case 'B': case 'C': case '*': case 'U': case 'V': return tf(theme, 'brick');
      case '?': case 'M': { const q = [1, 1, 1, 2, 3, 2][((t / 8) | 0) % 6]; return tf(theme, 'q' + q); }
      case 'K': return tf(theme, 'used');
      case '[': return tf(theme, 'pipe_tl'); case ']': return tf(theme, 'pipe_tr');
      case '{': return tf(theme, 'pipe_l'); case '}': return tf(theme, 'pipe_r');
      case '=': return tf(theme, 'semi'); case '_': return tf(theme, 'bridge');
      case 'N': return tf(theme, 'note');
      case 'T': return tf(theme, 'cannon_top'); case 't': return tf(theme, 'cannon_base');
      case '~': return ((t >> 4) & 1) ? 't_water_top2' : 't_water_top1';
      case 'w': return 't_water';
      case '^': return ((t >> 4) & 1) ? 't_lava2' : 't_lava1';
      case 'v': return 't_lavadeep';
      case 'A': return 't_spike'; case 'I': return 't_ice'; case 'c': return 't_chain';
      case 'E': return ((t >> 3) & 1) ? 't_axe2' : 't_axe1';
      case 'o': return 'taler' + (1 + (((t / 8) | 0) & 3));
      default: return null;
    }
  }

  G.render = function () {
    const R = G.R, cam = G.cam;
    if (!R || !G.area) return;
    const bg = G.mode === 'intro' || G.mode === 'over' ? [0, 0, 0] : G.bg;
    R.begin(bg[0], bg[1], bg[2]);
    if (G.mode === 'intro' || G.mode === 'over') { if (G.hooks.screen) G.hooks.screen(G, R); R.end(); return; }
    let shx = 0, shy = 0;
    if (G.shakeT > 0) { const a = G.shakeA * Math.min(1, G.shakeT / 8); shx = Math.round((rand() - 0.5) * 2 * a); shy = Math.round((rand() - 0.5) * 2 * a); } else G.shakeA = 0;
    R.camX = Math.round(cam.x) + shx; R.camY = Math.round(cam.y) + shy;
    const A = G.area, theme = A.theme;
    // Hintergrund-Parallaxe
    if (G.hooks.backdrop) G.hooks.backdrop(G, R, A); else drawBackdrop(R, A);
    // Deko
    for (const d of A.deco) drawDeco(R, d, theme);
    // Zielstange + Burg
    if (A.goal) drawGoal(R, A);
    // Markierungen
    for (const m of A.marks) {
      if (m.ch === 'Q') R.spr(m.done ? 'checkpoint2' : 'checkpoint1', m.col * T, (m.row + 1) * T - 32);
      else if (m.ch === 'F') R.spr('freund', m.col * T, (m.row + 1) * T - 24, true);
      else if (m.ch === 'L') R.spr(((G.tick >> 5) & 1) ? 'lina2' : 'lina1', m.col * T, (m.row + 1) * T - 32, true);
    }
    // Entities hinter Kacheln (Ranken, Plattformen, Items im Auftauchen)
    const ents = G.entities;
    for (const e of ents) if (e.active && e.z < 0 && !e.dead) e.draw(G, R);
    // Kacheln
    const c0 = Math.max(0, Math.floor(cam.x / T)), c1 = Math.min(A.w - 1, Math.floor((cam.x + cam.w) / T) + 1);
    const r0 = Math.max(0, Math.floor(cam.y / T)), r1 = Math.min(A.h - 1, Math.floor((cam.y + VH) / T) + 1);
    for (let r = r0; r <= r1; r++) {
      const row = A.rows[r];
      for (let c = c0; c <= c1; c++) {
        const ch = row[c];
        if (A.water && r > A.waterTop && (ch === '.' || ch === 'o')) R.spr('t_water', c * T, r * T);
        if (ch === '.' || ch === ' ') continue;
        const f = tileFrame(ch, c, r, theme);
        if (!f) continue;
        let oy = 0;
        for (const b of G.bumps) if (b.c === c && b.r === r) oy = (b.down ? 1 : -1) * Math.round(Math.sin(b.t / 10 * Math.PI) * 5);
        R.spr(f, c * T, r * T + oy);
      }
    }
    // Entities
    for (const e of ents) if (e.active && e.z >= 0 && e.z < 30 && !e.dead) e.draw(G, R);
    drawPlayer(R);
    for (const e of ents) if (e.active && e.z >= 30 && !e.dead) e.draw(G, R);
    if (G.hooks.front) G.hooks.front(G, R, A);
    if (G.fade > 0) R.rect(0, 0, cam.w, VH, 0x000000, G.fade / 20);
    if (G.hooks.hud && G.mode !== 'title') G.hooks.hud(G, R);
    if (G.hooks.screen) G.hooks.screen(G, R);
    R.end();
  };

  function drawBackdrop(R, A) {
    const th = A.theme, w = G.cam.w;
    if (th === 'wiese' || th === 'himmel' || th === 'schnee') {
      // ferne Wolken (Parallaxe 0.3)
      const par = 0.3, span = 224;
      const start = Math.floor((G.cam.x * par) / span) - 1;
      for (let i = start; i < start + Math.ceil(w / span) + 3; i++) {
        const x = i * span + ((i * 73) % 90);
        const y = 18 + ((i * 37) % 50);
        R.spr((i & 1) ? 'd_cloud1' : 'd_cloud3', x, y + G.cam.y * 0.7, false, false, 0.85, null, par);
      }
    }
    if (th === 'wiese' || th === 'schnee') {
      const par = 0.55, span = 300;
      const start = Math.floor((G.cam.x * par) / span) - 1;
      const base = (A.h * T) - 32;
      for (let i = start; i < start + Math.ceil(w / span) + 3; i++) {
        const x = i * span + ((i * 51) % 120);
        const big = (i % 3) !== 1;
        const f = R.frame(big ? 'd_hill_big' : 'd_hill_small');
        R.spr(f, x, base - f.h, false, false, 0.55, th === 'schnee' ? 0xdfe8ff : 0xb8d8b0, par);
      }
    }
    if (th === 'hoehle' || th === 'burg') {
      const span = 176;
      const start = Math.floor(G.cam.x / span) - 1;
      for (let i = start; i < start + Math.ceil(w / span) + 3; i++) {
        const x = i * span + ((i * 61) % 80);
        if (th === 'hoehle') R.spr('d_stalactite', x, 16 * (A.h - 15), false, false, 0.5, 0x9090b0, 0.6);
      }
    }
    if (th === 'wasser') {
      const span = 140;
      const start = Math.floor((G.cam.x * 0.6) / span) - 1;
      for (let i = start; i < start + Math.ceil(w / span) + 3; i++) {
        const x = i * span + ((i * 47) % 70);
        R.spr('d_coral', x, A.h * T - 64, false, false, 0.45, 0x8fb0ff, 0.6);
      }
      // Lichtstrahlen-Blasen
      for (let i = 0; i < 8; i++) {
        const bx = ((i * 97 + G.tick * 0.2) % (w + 40)) - 20 + G.cam.x, by = VH - ((G.tick * (0.4 + i * 0.07) + i * 53) % (VH + 20));
        R.spr('sparkle1', bx, by, false, false, 0.4);
      }
    }
  }
  function drawDeco(R, d, theme) {
    const x = d.col * T, by = (d.row + 1) * T;
    const name = d.kind === 'bush' ? 'd_bush3' : d.kind === 'cloud' ? 'd_cloud3' : d.kind === 'hill' ? 'd_hill_big' : (theme === 'schnee' ? 'd_snowman' : theme === 'wasser' ? 'd_coral' : 'd_tree');
    const f = R.frame(name);
    const tint = theme === 'schnee' && d.kind !== 'tree' ? 0xe8f0ff : null;
    if (d.kind === 'cloud') R.spr(f, x, d.row * T, false, false, 1, tint);
    else R.spr(f, x - (f.w - 16) / 2, by - f.h, false, false, 1, tint);
  }
  function drawGoal(R, A) {
    const gc = A.goal.col, gr = A.goal.row;
    const px = gc * T;
    R.spr('t_pole_top', px, (gr - 10) * T);
    for (let r = gr - 9; r < gr; r++) R.spr('t_pole', px, r * T);
    const fy = G.flag ? G.flag.y : (gr - 9) * T + 2;
    R.spr('d_flag', px - 8, Math.round(fy), true);
    // Burg
    const cf = R.frame('d_castle');
    const cx = (gc + 4) * T, cy = gr * T + T - cf.h;
    // Boden-Reihe der Zielstange ist 'G' (Block). Burg steht auf dem Boden rechts davon
    const groundRow = findGroundRow(gc + 6, gr);
    const by = groundRow * T - cf.h;
    R.spr(cf, cx, by);
    if (G.flag && G.flag.castleFlag > 0) R.spr('d_castleflag', cx + cf.w / 2 - 8, by - Math.round(G.flag.castleFlag));
    A.castleX = cx; A.castleY = by;
    void cy;
  }
  function findGroundRow(c, r) {
    for (let rr = r; rr < G.area.h; rr++) if (G.isSolidTile(c, rr)) return rr;
    return r + 1;
  }

  const STAR_TINTS = [0xffffff, 0xffe066, 0xff8a8a, 0x8affc8];
  function drawPlayer(R) {
    const p = G.player;
    if (!p || p.hidden) return;
    if (p.invuln > 0 && ((G.tick >> 1) & 1) && p.state === 'normal') return;
    let size = p.big === 0 ? 's' : p.big === 2 ? 'f' : 'b';
    if (p.morph !== null && p.morph !== undefined) size = ['s', 'm', 'b', 'f'][p.morph];
    if (p.state === 'grow' && p.to === 2 && size === 'b') size = 'f';
    if (p.state === 'shrink' && p.from === 2 && size === 'b') size = 'b';
    let name;
    if (p.dead) name = 'joh_s_dead';
    else if (size === 'm') name = 'joh_m_stand';
    else {
      let a = 'stand';
      if (p.climbing) a = ((p.anim | 0) & 1) ? 'climb2' : 'climb1';
      else if (p.state === 'flag') a = 'climb1';
      else if (p.ducking && size !== 's') a = 'duck';
      else if (p.swimming && !p.onGround) a = (p.swimStroke > 0 ? 'swim2' : ((p.anim | 0) & 1) ? 'swim1' : 'swim2');
      else if (!p.onGround && p.state === 'normal') a = 'jump';
      else if (p.skid) a = 'skid';
      else if (Math.abs(p.vx) > 0.05 || p.state === 'auto' || p.state === 'pipe' && p.pipe && p.pipe.dir === 'right') a = 'run' + (1 + ((p.anim | 0) % 3));
      if (p.throwT > 0 && size === 'f' && !p.ducking && !p.climbing) a = 'throw';
      name = 'joh_' + size + '_' + a;
      if (!R.has(name)) name = 'joh_' + size + '_stand';
    }
    if (p.swimStroke > 0) p.swimStroke--;
    const f = R.frame(name);
    let flip = p.dir < 0;
    if (p.state === 'flag' && p.stateT > 0) flip = false;
    const tint = p.star > 0 ? STAR_TINTS[(G.tick >> 2) & 3] : null;
    const x = Math.round(p.x + p.w / 2 - f.w / 2), y = Math.round(p.y + p.h - f.h);
    // In der Röhre: Teil im Rohr nicht zeichnen -> einfach halbtransparent ausblenden am Ende
    if (p.state === 'pipe' || p.state === 'pipeout') drawClipped(R, f, x, y, flip, tint, p);
    else R.spr(f, x, y, flip, false, 1, tint);
  }
  function drawClipped(R, f, x, y, flip, tint, p) {
    // einfache Variante: Sprite zeichnen, danach Röhrenkacheln erneut darüber (in render nach Spieler) –
    // hier: Sprite nur zeichnen, wenn nicht komplett im Rohr
    const pp = p.pipe;
    if (p.state === 'pipe' && pp && pp.dir === 'down') {
      const visible = pp.row * T - y; if (visible <= 0) return;
      clipV(R, f, x, y, Math.min(f.h, visible), flip, tint);
      return;
    }
    if (p.state === 'pipeout') {
      const visible = p.pipeY + p.h - y; if (visible <= 0) return;
      clipV(R, f, x, y, Math.min(f.h, visible), flip, tint);
      return;
    }
    if (p.state === 'pipe' && pp && pp.dir === 'right') {
      const visW = pp.col * T - x; if (visW <= 0) return;
      const fw = Math.min(f.w, visW);
      const ff = { w: fw, h: f.h, u0: f.u0, v0: f.v0, u1: f.u0 + (f.u1 - f.u0) * (fw / f.w), v1: f.v1 };
      R.spr(ff, x, y, false, false, 1, tint); return;
    }
    R.spr(f, x, y, flip, false, 1, tint);
  }
  function clipV(R, f, x, y, h, flip, tint) {
    const ff = { w: f.w, h, u0: f.u0, v0: f.v0, u1: f.u1, v1: f.v0 + (f.v1 - f.v0) * (h / f.h) };
    R.spr(ff, x, y, flip, false, 1, tint);
  }

  // Titelbild-Hintergrund: Level 1 im Leerlauf zeigen
  G.showTitle = function () {
    G.mode = 'title';
    if (!G.levels.length) return;
    G.player = makePlayer();
    const L = G.levels[0]; G.level = L; G.areas = {};
    for (const k in L.areas) { const d = L.areas[k]; G.areas[k] = parseArea({ map: d.map, theme: d.theme || L.theme, music: d.music || L.music, bg: d.bg || L.bg }); }
    G.enterArea('main', null);
    G.player.hidden = true;
    G.cam.x = 0;
  };
  G.titleScroll = function () {
    if (G.mode !== 'title' || !G.area) return;
    G.cam.x += 0.35; if (G.cam.x > mapMaxCam() - 10) G.cam.x = 0;
    G.tick++;
  };

  // Für Tests
  G.debugInfo = function () {
    const p = G.player || {};
    return { mode: G.mode, level: G.level && G.level.id, area: G.areaName, x: p.x / T, y: p.y / T, big: p.big, lives: G.lives, score: G.score, coins: G.coins, time: G.time, ents: G.entities.length, drawCalls: G.R && G.R.drawCalls };
  };
  G._input = input;
  G.tileFrame = tileFrame; G.drawBackdropBasic = drawBackdrop; G.mapMaxCam = () => mapMaxCam();
  G.Item = Item; G.Effect = Effect; G.Fireball = Fireball; G.Popup = Popup;
})();
