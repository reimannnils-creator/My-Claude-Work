/* =====================================================================================
   Super Joh Bros – Gegner (enemies.js)
   Wird NACH engine.js geladen und registriert Fabriken in SJB.ENTITY_FACTORIES.

   Zeichen -> Gegner:
     g Mopp            k Schnecko grün     r Schnecko rot      f Flatter
     s Stachli         z Zacki (Röhre)     T Kanone (Spawner)  h Fisch
     l Glut            y Wolki             m Hammer-Gnom       b Baron Grollhorn (Boss)
   Geschosse (eigene Klassen, per G.spawn): Kugel, Ei, Schraubenschlüssel, Boss-Feuerstoß.

   Alle Geschwindigkeiten in Pixel pro Schritt (60 Schritte pro Sekunde).
   Zusatzfeld der Gegner: shellKillable (Standard true) – darf von rollendem Häuschen
   umgeworfen werden.
   ===================================================================================== */
'use strict';
(() => {
  const SJB = window.SJB = window.SJB || {};
  SJB.ENTITY_FACTORIES = SJB.ENTITY_FACTORIES || {};
  const FAC = SJB.ENTITY_FACTORIES;
  const Base = SJB.Entity;
  if (!Base) { console.warn('enemies.js: SJB.Entity fehlt – engine.js muss vorher geladen sein'); return; }
  const T = 16;

  // ================================================================== Hilfen
  const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (G, a, b) => a + (G.rand ? G.rand() : Math.random()) * (b - a);
  // Zwei-Bild-Animation über G.tick
  const anim = (G, a, b, speed) => ((((G.tick / speed) | 0) & 1) ? b : a);
  // Frame-Name mit Ersatz, falls die Grafik (noch) fehlt
  const fr = (G, name, alt) => (G.R && G.R.has && !G.R.has(name) ? alt : name);
  const playerAlive = (G) => !!(G.player && !G.player.dead);
  // Richtung zu Joh (-1 / 1)
  const towardPlayer = (G, e) => (G.distToPlayer(e) < 0 ? -1 : 1);
  // Box mittig unten in die Kachel setzen (x, y = linke obere Kachelecke)
  function place(e, x, y, w, h) {
    e.w = w; e.h = h;
    e.x = x + (T - w) / 2; e.y = y + T - h;
  }
  // Steht vor der Figur (in Richtung d) noch Boden?
  function groundAhead(G, e, d) {
    const fx = d > 0 ? e.x + e.w + 1 : e.x - 1;
    const c = Math.floor(fx / T), r = Math.floor((e.y + e.h + 1) / T);
    return G.isSolidTile(c, r) || (G.isSemiTile ? G.isSemiTile(c, r) : false);
  }
  // Wiederverwendbares Frame-Objekt für abgeschnittenes Zeichnen
  const clipFrame = { w: 0, h: 0, u0: 0, v0: 0, u1: 0, v1: 0 };
  function drawClippedBottom(R, f, x, y, visH, flipX, alpha, tint) {
    if (visH <= 0) return;
    const h = Math.min(f.h, visH);
    clipFrame.w = f.w; clipFrame.h = h;
    clipFrame.u0 = f.u0; clipFrame.u1 = f.u1; clipFrame.v0 = f.v0;
    clipFrame.v1 = f.v0 + (f.v1 - f.v0) * (h / f.h);
    R.spr(clipFrame, x, y, flipX, false, alpha, tint);
  }
  // Wie viele lebende Kinder (Ei/Stachli) hat ein Wolki?
  function countKids(G, owner) {
    let n = 0;
    const ents = G.entities;
    for (let i = 0; i < ents.length; i++) { const e = ents[i]; if (e.owner === owner && !e.dead && !e.dying) n++; }
    return n;
  }

  // ================================================================== Grundklasse Gegner
  class Enemy extends Base {
    constructor(G, x, y) {
      super(G, x, y);
      this.enemy = true; this.shellKillable = true;
    }
  }

  // Läufer: läuft mit konstanter Geschwindigkeit, dreht an Wänden (optional an Kanten)
  class Walker extends Enemy {
    constructor(G, x, y, f1, f2, speed) {
      super(G, x, y);
      place(this, x, y, 14, 14);
      this.f1 = f1; this.f2 = f2; this.frame = f1; this.speed = speed; this.edgeTurn = false;
      this.turnOnEnemy = true; this.dir = -1; this.animSpeed = 10;
    }
    update(G) {
      this.vx = this.speed * this.dir;
      G.move(this);
      if (this.hitWall) this.dir = -this.hitWall;
      else if (this.edgeTurn && this.onGround && !groundAhead(G, this, this.dir)) this.dir = -this.dir;
      this.frame = anim(G, this.f1, this.f2, this.animSpeed);
    }
  }

  // ------------------------------------------------------------------ g Mopp
  class Mopp extends Walker {
    constructor(G, x, y) { super(G, x, y, 'mopp_w1', 'mopp_w2', 0.5); this.frameBase = 'mopp'; }
  }

  // ------------------------------------------------------------------ s Stachli
  class Stachli extends Walker {
    constructor(G, x, y) { super(G, x, y, 'stachli_w1', 'stachli_w2', 0.5); this.stompable = false; }
  }

  // ------------------------------------------------------------------ k / r Schnecko
  const SHELL_COMBO = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000, '1up'];
  class Schnecko extends Enemy {
    constructor(G, x, y, red) {
      super(G, x, y);
      place(this, x, y, 14, 14);
      this.red = !!red; this.pre = red ? 'rschnecko' : 'schnecko';
      this.state = 'walk'; this.t = 0; this.grace = 0; this.kills = 0;
      this.turnOnEnemy = true; this.dir = -1; this.frame = this.pre + '_w1';
    }
    shellFrame(G) { return fr(G, this.pre + '_shell', 'schnecko_shell'); }
    update(G) {
      if (this.grace > 0) this.grace--;
      this.ox = 0;
      if (this.state === 'walk') {
        this.flipX = null;
        this.vx = 0.5 * this.dir;
        G.move(this);
        if (this.hitWall) this.dir = -this.hitWall;
        else if (this.red && this.onGround && !groundAhead(G, this, this.dir)) this.dir = -this.dir;
        this.frame = anim(G, this.pre + '_w1', this.pre + '_w2', 10);
      } else if (this.state === 'shell') {
        // ruhendes Häuschen: erwacht nach ~5 s
        this.flipX = false; this.vx = 0;
        G.move(this);
        this.t++;
        const sf = this.shellFrame(G);
        if (this.t > 300) {
          this.state = 'walk'; this.turnOnEnemy = true; this.dir = towardPlayer(G, this);
          this.frame = this.pre + '_w1';
        } else if (this.t > 200) {
          // Schnecke guckt heraus und wackelt
          this.frame = ((this.t >> 3) & 1) ? fr(G, this.pre + '_shell2', fr(G, 'schnecko_shell2', sf)) : sf;
          this.ox = ((this.t >> 1) & 1) ? 1 : -1;
        } else this.frame = sf;
      } else { // 'roll'
        this.flipX = false;
        this.frame = this.shellFrame(G);
        this.vx = 3.5 * this.dir;
        G.move(this);
        if (this.hitWall) { this.dir = -this.hitWall; if (G.inView(this, 16)) G.sfx('bump'); }
        this.hitOthers(G);
        // weit rechts aus dem Bild gerollt -> weg
        if (this.x > G.cam.x + G.cam.w + 160) this.dead = true;
      }
    }
    // Rollendes Häuschen wirft andere Gegner um
    hitOthers(G) {
      const ents = G.entities;
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i];
        if (e === this || !e.enemy || e.dead || e.dying || !e.active || e.shellKillable === false) continue;
        if (!G.overlap(this, e)) continue;
        if (e.boss) { G.sfx('bump'); G.killFlip(this, 0); return; }
        const pts = SHELL_COMBO[Math.min(this.kills, SHELL_COMBO.length - 1)];
        this.kills++;
        G.sfx('kick');
        if (e instanceof Schnecko && e.state === 'roll') { G.killFlip(e, pts); G.killFlip(this, 0); return; }
        if (e instanceof Schnecko) e.frame = e.shellFrame(G);
        G.killFlip(e, pts);
      }
    }
    toShell(G) {
      this.state = 'shell'; this.t = 0; this.vx = 0; this.turnOnEnemy = true; this.frame = this.shellFrame(G);
    }
    onPlayer(G, stomp) {
      if (this.grace > 0) return;
      const p = G.player;
      if (this.state === 'walk') {
        if (stomp) { G.bouncePlayer(); G.stompScore(this); G.sfx('stomp'); this.toShell(G); this.grace = 8; }
        else G.hurtPlayer(this);
      } else if (this.state === 'shell') {
        // Kick: weg von Joh
        const pc = p.x + p.w / 2, mc = this.x + this.w / 2;
        this.dir = pc < mc ? 1 : pc > mc ? -1 : (p.dir || 1);
        this.state = 'roll'; this.turnOnEnemy = false; this.kills = 0; this.grace = 12; this.ox = 0;
        this.vx = 3.5 * this.dir; this.frame = this.shellFrame(G); this.flipX = false;
        // aus Joh herausschieben, damit er nicht gleich getroffen wird
        if (this.dir > 0) this.x = Math.max(this.x, p.x + p.w - 4); else this.x = Math.min(this.x, p.x - this.w + 4);
        G.sfx('kick'); G.addScore(400, this.x + this.w / 2, this.y - 8);
        if (stomp) G.bouncePlayer();
      } else { // rollt
        if (stomp) { G.bouncePlayer(); G.stompScore(this); G.sfx('stomp'); this.toShell(G); this.grace = 10; }
        else G.hurtPlayer(this);
      }
    }
    onFire(G) { this.frame = this.shellFrame(G); G.killFlip(this, 200); }
    onStar(G) { this.frame = this.shellFrame(G); G.killFlip(this, 200); }
    onBump(G) { this.frame = this.shellFrame(G); G.killFlip(this, 100); }
  }

  // ------------------------------------------------------------------ f Flatter
  class Flatter extends Enemy {
    constructor(G, x, y) {
      super(G, x, y);
      place(this, x, y, 14, 14);
      this.baseY = this.y; this.t = (rnd(G, 0, 1) * 200) | 0; this.wings = true;
      this.dir = -1; this.frame = 'flatter_f1';
    }
    update(G) {
      if (this.wings) {
        // sinusförmig auf und ab (±2 Kacheln), langsam nach links
        this.t++;
        const ty = this.baseY + Math.sin(this.t * 0.035) * 32;
        this.vx = 0.3 * this.dir; this.vy = ty - this.y;
        G.move(this, true);
        if (this.hitWall) this.dir = -this.hitWall;
        this.frame = anim(G, 'flatter_f1', 'flatter_f2', 4);
      } else {
        // ohne Flügel: läuft wie ein Mopp
        this.vx = 0.5 * this.dir;
        G.move(this);
        if (this.hitWall) this.dir = -this.hitWall;
        this.frame = 'flatter_f1';
      }
    }
    onStomp(G) {
      if (this.wings) {
        this.wings = false; this.vy = 0; this.turnOnEnemy = true; this.frame = 'flatter_f1';
        G.bouncePlayer(); G.stompScore(this); G.sfx('stomp');
        return;
      }
      super.onStomp(G);
    }
  }

  // ------------------------------------------------------------------ z Zacki
  class Zacki extends Enemy {
    constructor(G, x, y) {
      super(G, x, y);
      this.w = 16; this.h = 24;
      this.x = x + 8;                 // zwischen den beiden Röhrenkacheln
      this.pipeTop = y + T;           // Oberkante der Röhre
      this.inY = this.pipeTop; this.outY = this.pipeTop - this.h;
      this.y = this.inY; this.state = 'in'; this.timer = (rnd(G, 40, 120)) | 0;
      this.gravity = 0; this.z = -1; this.flipX = false; this.frame = 'zacki1';
      this.stompable = false; this.bumpKillable = false;
      this.enemy = false;             // ganz versteckt: kein Kontakt
    }
    update(G) {
      if (this.state === 'in') {
        if (--this.timer <= 0) {
          if (playerAlive(G) && Math.abs(G.distToPlayer(this)) < 24) this.timer = 30;   // Joh steht dran -> warten
          else { this.state = 'up'; this.enemy = true; }
        }
      } else if (this.state === 'up') {
        this.y -= 0.5;
        if (this.y <= this.outY) { this.y = this.outY; this.state = 'out'; this.timer = 80; }
      } else if (this.state === 'out') {
        if (--this.timer <= 0) this.state = 'down';
      } else { // down
        this.y += 0.5;
        if (this.y >= this.inY) { this.y = this.inY; this.state = 'in'; this.timer = 100; this.enemy = false; }
      }
      this.frame = anim(G, 'zacki1', 'zacki2', 8);
    }
    draw(G, R) {
      if (this.y >= this.inY) return;
      const f = R.frame(this.frame);
      const x = Math.round(this.x + this.w / 2 - f.w / 2), y = Math.round(this.y + this.h - f.h);
      // nur den Teil oberhalb der Röhrenoberkante zeichnen
      drawClippedBottom(R, f, x, y, this.pipeTop - y, false, this.alpha, this.tint);
    }
  }

  // ------------------------------------------------------------------ T Kanone + Kugel
  class Kugel extends Enemy {
    constructor(G, x, y, dir) {
      super(G, x, y);
      this.w = 14; this.h = 14; this.x = x + 1; this.y = y + 1;
      this.dir = dir; this.vx = 1.5 * dir; this.gravity = 0; this.t = 0; this.z = -1;
      this.frame = 'kugel'; this.fireKillable = false; this.bumpKillable = false;
    }
    update(G) {
      this.t++;
      this.x += this.vx;               // fliegt gerade, ohne Schwerkraft, durch alles hindurch
      if (this.t > 11) this.z = 0;     // aus dem Rohr heraus -> vor den Kacheln zeichnen
      if (this.t > 40 && !G.inView(this, 48)) this.dead = true;
    }
  }
  class Kanone extends Base {
    constructor(G, x, y) {
      super(G, x, y);
      this.gravity = 0; this.persist = true; this.enemy = false; this.timer = (rnd(G, 90, 200)) | 0;
    }
    update(G) {
      if (--this.timer > 0) return;
      this.timer = (rnd(G, 180, 300)) | 0;
      if (!playerAlive(G) || !G.inView(this, 0)) { this.timer = 30; return; }
      const dx = G.distToPlayer(this);
      if (Math.abs(dx) <= 32) { this.timer = 40; return; }   // Joh steht direkt davor
      const dir = dx < 0 ? -1 : 1;
      // Mündung frei?
      if (G.isSolidTile(Math.floor(this.x / T) + dir, Math.floor(this.y / T))) { this.timer = 60; return; }
      G.spawn(new Kugel(G, this.x, this.y, dir));
      G.sfx('cannon');
      G.puff(this.x + (dir > 0 ? T + 2 : -2), this.y + 8);
    }
    draw() { }
  }

  // ------------------------------------------------------------------ h Fisch
  class Fisch extends Enemy {
    constructor(G, x, y) {
      super(G, x, y);
      place(this, x, y, 14, 12);
      this.water = !!(G.area && G.area.water);
      this.baseX = this.x; this.baseY = this.y; this.t = (rnd(G, 0, 1) * 300) | 0;
      this.dir = -1; this.frame = 'fisch1'; this.gravity = 0;
      if (this.water) {
        this.stompable = false; this.speed = 0.35 + rnd(G, 0, 0.3);
      } else {
        // springender Fisch: wartet versteckt unten
        this.baseY = this.y + T; this.y = this.baseY;
        this.hidden = true; this.enemy = false; this.timer = (rnd(G, 30, 120)) | 0;
        this.z = -1;
      }
    }
    update(G) {
      this.t++;
      this.frame = anim(G, 'fisch1', 'fisch2', 10);
      if (this.water) {
        // in Wellen langsam nach links schwimmen
        const ty = this.baseY + Math.sin(this.t * 0.04) * 10;
        this.vx = this.speed * this.dir; this.vy = ty - this.y;
        G.move(this, true);
        if (this.hitWall) this.dir = -this.hitWall;
        return;
      }
      if (this.hidden) {
        if (--this.timer > 0) return;
        if (!playerAlive(G) || Math.abs(G.distToPlayer(this)) > 220) { this.timer = 30; return; }
        // hoher Bogen in Richtung Joh
        this.x = this.baseX + rnd(G, -8, 8); this.y = this.baseY;
        this.vy = -(5.8 + rnd(G, 0, 0.6));
        const flight = 2 * -this.vy / 0.15;
        let vx = G.distToPlayer(this) / flight;
        if (Math.abs(vx) < 0.5) vx = (vx < 0 ? -0.5 : 0.5);
        this.vx = clamp(vx, -1.8, 1.8); this.dir = sign(this.vx);
        this.hidden = false; this.enemy = true; this.z = 0;
        G.sfx('splash');
        return;
      }
      this.vy += 0.15; this.x += this.vx; this.y += this.vy;
      this.flipY = false;
      if (this.vy > 0 && this.y >= this.baseY) {
        this.y = this.baseY; this.x = this.baseX; this.vx = 0; this.vy = 0;
        this.hidden = true; this.enemy = false; this.z = -1; this.timer = (rnd(G, 70, 160)) | 0;
      }
    }
    draw(G, R) { if (!this.hidden) super.draw(G, R); }
  }

  // ------------------------------------------------------------------ l Glut
  class Glut extends Enemy {
    constructor(G, x, y) {
      super(G, x, y);
      place(this, x, y, 14, 14);
      this.surface = y;                 // Oberkante der Lava-Kachel
      this.baseY = y + T;               // ganz in der Lava versteckt
      this.y = this.baseY; this.gravity = 0; this.z = -1; this.flipX = false;
      this.hidden = true; this.enemy = false; this.timer = (rnd(G, 20, 120)) | 0;
      this.lavaProof = true; this.stompable = false; this.fireKillable = false;
      this.starKillable = true; this.bumpKillable = false; this.shellKillable = false;
      this.frame = 'glut1';
    }
    update(G) {
      this.frame = anim(G, 'glut1', 'glut2', 5);
      if (this.hidden) {
        if (--this.timer <= 0) {
          if (!G.inView(this, 48)) { this.timer = 30; return; }
          // ca. 5 Kacheln über die Lava
          const H = this.baseY - (this.surface - 5 * T);
          this.vy = -Math.sqrt(2 * 0.18 * H);
          this.hidden = false; this.enemy = true;
        }
        return;
      }
      this.vy += 0.18; this.y += this.vy;
      this.flipY = this.vy > 0;         // beim Fallen kopfüber
      if (this.vy > 0 && this.y >= this.baseY) {
        this.y = this.baseY; this.vy = 0; this.flipY = false;
        this.hidden = true; this.enemy = false; this.timer = (rnd(G, 80, 160)) | 0;
      }
    }
    draw(G, R) { if (!this.hidden) super.draw(G, R); }
  }

  // ------------------------------------------------------------------ y Wolki + Ei
  class Ei extends Enemy {
    constructor(G, x, y, owner, dir) {
      super(G, x, y);
      this.w = 14; this.h = 14; this.owner = owner; this.dir = dir;
      this.vx = 0.6 * dir; this.vy = -2.2; this.gravity = 0.18; this.maxFall = 4;
      this.stompable = false; this.bumpKillable = false; this.flipX = false; this.frame = 'ei1';
    }
    update(G) {
      G.move(this);
      if (this.hitWall) this.vx = 0;
      this.frame = anim(G, 'ei1', 'ei2', 6);
      if (this.onGround) {
        // gelandet -> wird zum Stachli
        this.dead = true;
        const s = new Stachli(G, 0, 0);
        s.x = this.x; s.y = this.y + this.h - s.h; s.dir = towardPlayer(G, this); s.owner = this.owner;
        G.spawn(s);
      }
    }
  }
  class Wolki extends Enemy {
    constructor(G, x, y) {
      super(G, x, y);
      this.w = 16; this.h = 20; this.x = x; this.y = y;
      this.baseY = y; this.gravity = 0; this.persist = true; this.t = 0;
      this.throwT = 120; this.armT = 0; this.frame = 'wolki1'; this.bumpKillable = false;
    }
    update(G) {
      this.t++;
      const p = G.player, cam = G.cam;
      // über Joh schweben und ihm folgen (leicht hin und her pendeln)
      let tx = p.x + p.w / 2 - this.w / 2 + Math.sin(this.t * 0.018) * 56;
      tx = clamp(tx, cam.x + 4, cam.x + cam.w - this.w - 4);
      const d = tx - this.x;
      this.vx += clamp(d * 0.004, -0.08, 0.08);
      if (sign(this.vx) !== sign(d)) this.vx *= 0.96;
      this.vx = clamp(this.vx, -2.8, 2.8);
      this.x += this.vx;
      this.y = this.baseY + Math.sin(this.t * 0.05) * 3;
      this.dir = towardPlayer(G, this);
      if (this.armT > 0) this.armT--;
      this.frame = this.armT > 0 ? 'wolki2' : anim(G, 'wolki1', 'wolki2', 24);
      // alle ~3 s ein Stachel-Ei werfen (max. 3 Kinder gleichzeitig)
      if (--this.throwT <= 0) {
        this.throwT = (rnd(G, 160, 220)) | 0;
        if (playerAlive(G) && G.inView(this, 0) && countKids(G, this) < 3) {
          G.spawn(new Ei(G, this.x + 1, this.y - 4, this, this.dir));
          this.armT = 20;
        }
      }
    }
  }

  // ------------------------------------------------------------------ m Hammer-Gnom + Schraubenschlüssel
  class Schluessel extends Enemy {
    constructor(G, x, y, vx) {
      super(G, x, y);
      this.w = 12; this.h = 12; this.vx = vx; this.vy = -4.2; this.gravity = 0.2; this.t = 0;
      this.dir = vx < 0 ? -1 : 1; this.frame = 'wrench1';
      this.stompable = false; this.fireKillable = false; this.starKillable = false;
      this.bumpKillable = false; this.shellKillable = false;
    }
    update(G) {
      this.t++;
      this.vy = Math.min(this.vy + this.gravity, 5);
      this.x += this.vx; this.y += this.vy;            // fliegt durch alles hindurch
      this.frame = 'wrench' + (1 + ((this.t >> 2) & 3));
      if (this.y > G.cam.y + 240 + 32) this.dead = true;
    }
  }
  class HammerGnom extends Enemy {
    constructor(G, x, y) {
      super(G, x, y);
      place(this, x, y, 14, 22);
      this.homeX = this.x; this.walkDir = 1; this.frame = 'hammer_w1';
      this.throwT = (rnd(G, 40, 90)) | 0; this.jumpT = (rnd(G, 120, 260)) | 0; this.burst = 0; this.armT = 0;
    }
    update(G) {
      this.dir = towardPlayer(G, this);
      // vor und zurück gehen (±1 Kachel um den Start)
      if (this.x > this.homeX + 16) this.walkDir = -1;
      else if (this.x < this.homeX - 16) this.walkDir = 1;
      this.vx = 0.5 * this.walkDir;
      if (this.onGround && --this.jumpT <= 0) { this.jumpT = (rnd(G, 150, 300)) | 0; this.vy = -4.6; }
      G.move(this);
      if (this.hitWall) this.walkDir = -this.hitWall;
      // werfen
      if (this.armT > 0) this.armT--;
      if (--this.throwT <= 0) {
        if (this.burst > 0) { this.burst--; this.throwT = 22; } else { this.burst = (rnd(G, 0, 3)) | 0; this.throwT = (rnd(G, 60, 120)) | 0; }
        if (playerAlive(G) && G.inView(this, 0)) {
          const dx = G.distToPlayer(this);
          let vx = clamp(dx / 48, -1.8, 1.8);
          if (Math.abs(vx) < 0.6) vx = this.dir * 0.6;
          G.spawn(new Schluessel(G, this.x + this.w / 2 - 6 + this.dir * 4, this.y - 8, vx));
          this.armT = 12;
        }
      }
      this.frame = this.armT > 0 ? 'hammer_w2' : anim(G, 'hammer_w1', 'hammer_w2', 14);
    }
  }

  // ------------------------------------------------------------------ b Boss Baron Grollhorn + Feuerstoß
  class BossFeuer extends Enemy {
    constructor(G, x, y, dir, ty) {
      super(G, x, y);
      this.w = 22; this.h = 6; this.dir = dir; this.vx = 1.6 * dir; this.gravity = 0; this.ty = ty; this.t = 0;
      this.frame = 'boss_fire1'; this.z = 5;
      this.stompable = false; this.fireKillable = false; this.starKillable = false;
      this.bumpKillable = false; this.shellKillable = false;
    }
    update(G) {
      this.t++;
      this.x += this.vx;
      this.y += clamp((this.ty - this.y) * 0.03, -0.4, 0.4);   // leicht auf Joh-Höhe zielen
      this.frame = anim(G, 'boss_fire1', 'boss_fire2', 4);
      if (this.t > 30 && !G.inView(this, 32)) this.dead = true;
    }
  }
  class Boss extends Enemy {
    constructor(G, x, y) {
      super(G, x, y);
      place(this, x, y, 28, 30);
      this.homeX = this.x; this.targetX = this.x; this.boss = true; this.persist = true; this.hp = 5;
      this.stompable = false; this.starKillable = false; this.bumpKillable = false; this.shellKillable = false;
      this.awake = false; this.pause = 30; this.jumpT = (rnd(G, 120, 240)) | 0; this.fireT = 60;
      this.hurtT = 0; this.mouthT = 0; this.frame = 'boss1'; this.dir = -1; this.z = 2;
    }
    update(G) {
      if (G.mode === 'bridge') { this.vx = 0; this.frame = 'boss1'; return; }   // Brücke stürzt ein: stillhalten
      if (!this.awake) {
        this.vx = 0; G.move(this);
        if (G.inView(this, -8)) this.awake = true;
        return;
      }
      if (this.hurtT > 0) this.hurtT--;
      if (this.mouthT > 0) this.mouthT--;
      this.dir = towardPlayer(G, this);
      // hin und her laufen (Bereich ±4 Kacheln)
      if (this.pause > 0) { this.pause--; this.vx = 0; }
      else {
        const d = this.targetX - this.x;
        if (Math.abs(d) < 1) { this.pause = (rnd(G, 20, 70)) | 0; this.targetX = this.homeX + rnd(G, -64, 64); this.vx = 0; }
        else this.vx = sign(d) * 0.6;
      }
      // nicht von der Brücke laufen
      if (this.vx && this.onGround && !groundAhead(G, this, sign(this.vx))) { this.vx = 0; this.targetX = this.x; }
      // springen
      if (this.onGround && --this.jumpT <= 0) { this.jumpT = (rnd(G, 150, 280)) | 0; this.vy = -4.2; }
      G.move(this);
      if (this.hitWall) this.targetX = this.x;
      if (this.x < this.homeX - 64) { this.x = this.homeX - 64; this.targetX = this.x; }
      if (this.x > this.homeX + 64) { this.x = this.homeX + 64; this.targetX = this.x; }
      // Feuerstoß
      if (--this.fireT <= 0) {
        this.fireT = (rnd(G, 110, 190)) | 0;
        if (playerAlive(G)) {
          const p = G.player;
          const fx = this.dir > 0 ? this.x + this.w - 4 : this.x - 18;
          G.spawn(new BossFeuer(G, fx, this.y + 6, this.dir, p.y + p.h / 2 - 3));
          G.sfx('fireball');
          this.mouthT = 16;
        }
      }
      if (this.hurtT > 0) this.frame = fr(G, 'boss_hurt', 'boss1');
      else if (!this.onGround) this.frame = fr(G, 'boss_jump', 'boss1');
      else if (this.mouthT > 0) this.frame = 'boss2';
      else this.frame = this.vx ? anim(G, 'boss1', 'boss2', 14) : 'boss1';
    }
    draw(G, R) {
      if (this.hurtT > 0 && ((G.tick >> 1) & 1)) return;   // Treffer: blinken
      super.draw(G, R);
    }
    onFire(G) {
      if (this.dying || this.dead) return;
      this.hp--; this.hurtT = 24;
      if (this.hp <= 0) {
        this.frame = fr(G, 'boss_hurt', 'boss1');
        G.sfx('boss_die');
        G.killFlip(this, 5000);
        G.bossDefeated(this);
      } else G.sfx('boss_hit');
    }
    onBump() { }
    onStar() { }
  }

  // ================================================================== Fabriken
  FAC.g = (G, x, y) => new Mopp(G, x, y);
  FAC.k = (G, x, y) => new Schnecko(G, x, y, false);
  FAC.r = (G, x, y) => new Schnecko(G, x, y, true);
  FAC.f = (G, x, y) => new Flatter(G, x, y);
  FAC.s = (G, x, y) => new Stachli(G, x, y);
  FAC.z = (G, x, y) => new Zacki(G, x, y);
  FAC.T = (G, x, y) => new Kanone(G, x, y);
  FAC.h = (G, x, y) => new Fisch(G, x, y);
  FAC.l = (G, x, y) => new Glut(G, x, y);
  FAC.y = (G, x, y) => new Wolki(G, x, y);
  FAC.m = (G, x, y) => new HammerGnom(G, x, y);
  FAC.b = (G, x, y) => new Boss(G, x, y);

  SJB.Enemies = { Enemy, Walker, Mopp, Stachli, Schnecko, Flatter, Zacki, Kanone, Kugel, Fisch, Glut, Wolki, Ei, HammerGnom, Schluessel, Boss, BossFeuer };
})();
