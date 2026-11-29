/*
 * ThisTown engine - director / player.
 * Turns a story (JSON) + voice timings into a deterministic animation: TT.Player.renderAt(t).
 * See thistown/docs/STORY_FORMAT.md for the story format.
 */
(function (global) {
  'use strict';
  const TT = global.TT;
  const { M, clamp, lerp } = TT;
  const PI = Math.PI;
  const LEG = TT.CHAR.LEG;

  const wrapPi = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise1 = (t) => { const i = Math.floor(t), f = t - i, a = hash(i), b = hash(i + 1); const u = f * f * (3 - 2 * f); return (a + (b - a) * u) * 2 - 1; };

  const PERSIST = new Set(['sit', 'sit_floor', 'sleep', 'faint', 'sad', 'cry', 'cower', 'hide', 'drive', 'think', 'phone', 'carry', 'hold_up', 'lean', 'pray', 'scared', 'swim']);
  const LOOPING = new Set(['talk', 'wave', 'wave_both', 'cheer', 'laugh', 'dance', 'headbang', 'knock', 'push', 'scared', 'cry', 'nod', 'shake_head', 'flex', 'spin', 'stumble']);

  class Player {
    /*
     * story: story object; timings: { beats: [{dur, words?:[{w,t0,t1}]}] } or null (estimated)
     * opts: { width, height, shadowSize, quality }
     */
    constructor(glCanvas, outCanvas, story, timings, opts) {
      opts = opts || {};
      this.story = story; this.glc = glCanvas; this.out = outCanvas; this.ctx2 = outCanvas.getContext('2d');
      this.W = glCanvas.width; this.H = glCanvas.height;
      this.R = new TT.Renderer(glCanvas, { shadowSize: opts.shadowSize || 2048, antialias: opts.aa !== false });
      this.world = new TT.World(this.R, Object.assign({ seed: story.seed || 7 }, story.world || {}));
      this.actors = {}; this.nodes = {};
      this._buildCast();
      this._buildProps();
      this._compile(timings || {});
    }

    // ------------------------------------------------------------ setup
    _resolveXZ(spec, fallback) {
      if (spec === undefined || spec === null) return fallback || null;
      if (Array.isArray(spec)) return spec.length === 2 ? { x: spec[0], z: spec[1] } : { x: spec[0], z: spec[2], y: spec[1] };
      if (typeof spec === 'string') {
        if (spec.startsWith('anchor:')) { const a = this.world.anchors[spec.slice(7)]; if (!a) throw new Error('unknown anchor ' + spec); return a; }
        if (this.world.anchors[spec]) return this.world.anchors[spec];
      }
      return null;
    }
    _buildCast() {
      const cast = this.story.cast || {};
      Object.keys(cast).forEach((id, i) => {
        const spec = Object.assign({ name: id }, (cast[id] && cast[id].preset && TT.CAST[cast[id].preset]) || {}, cast[id]);
        const ch = new TT.Character(this.R, spec);
        this.world.root.add(ch.root);
        const st = this._resolveXZ(spec.at, { x: i * 3 - 3, z: 0, yaw: 0 });
        const a = {
          id, ch, spec, start: { x: st.x, z: st.z, yaw: spec.yaw !== undefined ? spec.yaw : (st.yaw || 0) },
          segs: [], yawKeys: [], anims: [], faces: [{ t: -1, expr: spec.face || 'smile' }], looks: [], holds: [], emotes: [], vis: [], attach: [], accs: [],
          seed: hash(i * 7.3 + 1) * 10, lastAnchor: null, items: [],
        };
        this.actors[id] = a;
        this.nodes[id] = ch.root;
      });
    }
    _buildProps() {
      (this.story.props || []).forEach((p) => {
        const at = this._resolveXZ(p.at, { x: 0, z: 0 });
        const node = this.world.place(p.type, p.id, at.y !== undefined && p.at && p.at.length === 3 ? [at.x, at.y, at.z] : [at.x, at.z], p.yaw !== undefined ? p.yaw : (at.yaw || 0), p.opts || {});
        if (p.scale) node.scale = p.scale;
        if (p.pitch) node.rot[1] = p.pitch;
      });
      Object.keys(this.world.props).forEach((id) => { this.nodes[id] = this.world.props[id]; });
    }

    // ------------------------------------------------------------ compile
    _estimateDur(text) { const w = (text || '').trim().split(/\s+/).filter(Boolean).length; return w / 2.55 + 0.35; }
    _wordTimings(beat, bt, dur) {
      const text = (beat.say || '').trim();
      if (!text) return [];
      if (bt && bt.words && bt.words.length) return bt.words;
      const toks = text.split(/\s+/);
      const lead = (bt && bt.lead) || 0.05, speech = Math.max(0.3, ((bt && bt.speech) || dur - 0.35) - lead);
      const weights = toks.map((w) => { const syl = Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length); return syl + (/[,.!?;:]$/.test(w) ? 0.6 : 0); });
      const sum = weights.reduce((s, x) => s + x, 0);
      let t = lead; const out = [];
      toks.forEach((w, i) => { const d = (weights[i] / sum) * speech; out.push({ w, t0: t, t1: t + d }); t += d; });
      return out;
    }
    _compile(timings) {
      const beats = this.story.beats || [];
      const tb = timings.beats || [];
      this.beatList = []; let T = 0.0;
      const lead = this.story.lead_in === undefined ? 0.0 : this.story.lead_in;
      T = lead;
      beats.forEach((b, i) => {
        const bt = tb[i] || null;
        let dur = bt && bt.dur ? bt.dur : (b.dur || (b.say ? this._estimateDur(b.say) : 1.5));
        if (b.min_dur) dur = Math.max(dur, b.min_dur);
        const rec = { i, beat: b, t0: T, dur, words: this._wordTimings(b, bt, dur) };
        this.beatList.push(rec);
        T += dur;
      });
      this.duration = T + (this.story.tail === undefined ? 0.0 : this.story.tail);
      this.sfx = []; this.fx = [];

      const acts = [];
      this.beatList.forEach((rec) => {
        (rec.beat.do || []).forEach((a) => acts.push({ a, rec }));
        (rec.beat.fx || []).forEach((f) => this.fx.push(Object.assign({}, typeof f === 'string' ? { name: f } : f, { t: this._at(typeof f === 'object' && f.at !== undefined ? f.at : 0, rec) })));
      });
      acts.forEach((x) => { x.t0 = this._at(x.a.at !== undefined ? x.a.at : 0, x.rec); });
      acts.sort((p, q) => p.t0 - q.t0);
      acts.forEach((x) => this._compileAct(x.a, x.t0, x.rec));
      // sfx from beats ('sfx' field at beat-level)
      this.beatList.forEach((rec) => (rec.beat.sfx || []).forEach((s) => this.sfx.push(typeof s === 'string' ? { t: rec.t0, name: s } : { t: this._at(s.at || 0, rec), name: s.name, vol: s.vol })));
      this.sfx.sort((a, b) => a.t - b.t);
    }
    _at(v, rec) {
      if (typeof v === 'number') return rec.t0 + v;
      if (typeof v === 'string') {
        if (v.endsWith('%')) return rec.t0 + rec.dur * parseFloat(v) / 100;
        const m = v.match(/^end\s*([-+]\s*[\d.]+)?$/); if (m) return rec.t0 + rec.dur + (m[1] ? parseFloat(m[1].replace(/\s/g, '')) : 0);
        return rec.t0 + parseFloat(v);
      }
      return rec.t0;
    }
    _posAt(actor, t) { // position of an actor at time t (used while compiling)
      return this._evalPos(actor, t);
    }
    _resolveTarget(spec, t) {
      if (spec === undefined || spec === null) return null;
      if (typeof spec === 'string') {
        if (this.actors[spec]) { const p = this._evalPos(this.actors[spec], t); return { x: p.x, z: p.z, y: 0 }; }
        if (this.nodes[spec]) { const n = this.nodes[spec]; return { x: n.pos[0], z: n.pos[2], y: n.pos[1] }; }
        if (spec.startsWith('prop:')) { const n = this.nodes[spec.slice(5)]; if (n) return { x: n.pos[0], z: n.pos[2], y: n.pos[1] }; }
      }
      return this._resolveXZ(spec);
    }
    _compileAct(a, t0, rec) {
      const who = a.who;
      const actor = who ? this.actors[who] : null;
      const nodeTarget = who && !actor ? this.nodes[who] : null;
      if (who && !actor && !nodeTarget && !(a.sfx || a.fx)) throw new Error('unknown actor/prop "' + who + '" in beat ' + rec.i);
      if (a.sfx) this.sfx.push({ t: t0, name: a.sfx, vol: a.vol });
      if (a.fx) this.fx.push({ name: a.fx, t: t0, dur: a.dur, amp: a.amp });
      if (!who) return;
      const T1 = (d, def) => t0 + (d === undefined ? def : d);
      // ---- movement
      const kind = a.act || (a.walk ? 'walk' : a.run ? 'run' : a.sneak ? 'sneak' : null);
      if (actor && (kind === 'walk' || kind === 'run' || kind === 'sneak' || a.walk || a.run || a.sneak)) {
        const k = kind || (a.run ? 'run' : a.sneak ? 'sneak' : 'walk');
        const toSpec = a.to !== undefined ? a.to : (a.walk || a.run || a.sneak);
        const tgt = this._resolveTarget(toSpec, t0);
        if (!tgt) throw new Error('bad move target ' + JSON.stringify(toSpec) + ' in beat ' + rec.i);
        const from = this._evalPos(actor, t0);
        const dx = tgt.x - from.x, dz = tgt.z - from.z, dist = Math.hypot(dx, dz);
        const speed = a.speed || (k === 'run' ? 13 : k === 'sneak' ? 3.2 : 6.5);
        const dur = a.dur !== undefined ? a.dur : Math.max(0.2, dist / speed);
        actor.segs.push({ t0, t1: t0 + dur, from: { x: from.x, z: from.z }, to: { x: tgt.x, z: tgt.z }, kind: k, dist });
        { // footsteps
          const stride = k === 'run' ? 7 : k === 'sneak' ? 3.4 : 4.6, n = Math.min(60, Math.floor(dist / (stride / 2)));
          for (let i = 0; i < n; i++) this.sfx.push({ t: t0 + (i + 0.5) * dur / n, name: 'step', vol: k === 'run' ? 0.7 : k === 'sneak' ? 0.3 : 0.5 });
        }
        if (dist > 0.05) actor.yawKeys.push({ t0, t1: t0 + 0.22, to: Math.atan2(dx, dz) });
        const anc = typeof toSpec === 'string' ? this.world.anchors[toSpec.replace('anchor:', '')] : null;
        if (anc) actor.lastAnchor = anc;
        if (anc && anc.yaw !== undefined && a.turn !== false && !a.keep_yaw) actor.yawKeys.push({ t0: t0 + dur, t1: t0 + dur + 0.3, to: a.yaw !== undefined ? a.yaw : anc.yaw });
        if (a.look_at_end) { /* reserved */ }
      } else if (actor && (kind === 'place' || a.place !== undefined || a.teleport !== undefined)) {
        const tgt = this._resolveTarget(a.to !== undefined ? a.to : (a.place !== undefined ? a.place : a.teleport), t0);
        actor.segs.push({ t0, t1: t0 + 0.001, from: this._evalPos(actor, t0), to: { x: tgt.x, z: tgt.z }, kind: 'place', dist: 0 });
        if (tgt.yaw !== undefined || a.yaw !== undefined) actor.yawKeys.push({ t0, t1: t0 + 0.001, to: a.yaw !== undefined ? a.yaw : tgt.yaw });
        if (tgt.seat) actor.lastAnchor = tgt;
      }
      if (actor && a.turn !== undefined && a.turn !== false && kind !== 'walk' && kind !== 'run' && kind !== 'sneak') {
        let yaw;
        if (typeof a.turn === 'number') yaw = a.turn;
        else { const tg = this._resolveTarget(a.turn, t0), p = this._evalPos(actor, t0); yaw = Math.atan2(tg.x - p.x, tg.z - p.z); }
        actor.yawKeys.push({ t0, t1: t0 + (a.turn_dur || 0.3), to: yaw });
      }
      if (actor && a.yaw !== undefined && !kind && a.turn === undefined) actor.yawKeys.push({ t0, t1: t0 + 0.001, to: a.yaw });
      // ---- animation overlays
      if (actor && a.anim) {
        const name = a.anim;
        if (!TT.Clips[name]) throw new Error('unknown anim "' + name + '" (have: ' + TT.CLIP_NAMES.join(', ') + ')');
        const dur = a.dur !== undefined ? a.dur : (PERSIST.has(name) ? 9999 : (name === 'jump' ? 0.7 : name === 'fall' ? 0.9 : 1.6));
        let seat = a.seat !== undefined ? a.seat : (actor.lastAnchor && actor.lastAnchor.seat) || 1.5;
        actor.anims.push({ t0, t1: t0 + dur, name, seat, speed: a.speed || 1, w: a.blend !== undefined ? a.blend : 0.18 });
      }
      if (actor && a.anim === null) actor.anims.push({ t0, t1: t0 + 0.001, name: null, w: 0.1 });
      // ---- face
      if (actor && a.face) actor.faces.push({ t: t0, expr: a.face });
      // ---- look
      if (actor && a.look !== undefined) {
        if (a.look === null) actor.looks.push({ t0, t1: t0 + 0.001, target: null });
        else actor.looks.push({ t0, t1: a.dur !== undefined ? t0 + a.dur : 9999, target: a.look, pitchBias: a.look_pitch || 0 });
      }
      // ---- hold item
      if (actor && a.hold !== undefined) {
        if (a.hold === null) actor.holds.forEach((h) => { if (h.t1 > t0 && h.t0 <= t0) h.t1 = t0; });
        else {
          const spec = typeof a.hold === 'string' ? { item: a.hold } : a.hold;
          const node = TT.Props[spec.item](this.world.ctx, spec.opts || {});
          const hand = (spec.hand || 'right') === 'left' ? actor.ch.armL.hand : actor.ch.armR.hand;
          node.pos = spec.pos || [0, 0, 0.3]; node.rot = spec.rot || [0, 0, 0]; if (spec.scale) node.scale = spec.scale; node.visible = false;
          hand.add(node);
          actor.holds.push({ t0, t1: a.dur !== undefined ? t0 + a.dur : 9999, node });
        }
      }
      // ---- emote bubble
      if (actor && a.emote) {
        const sym = String(a.emote), bg = a.emote_bg || ({ '!': '#e53935', '?': '#1e88e5', '...': '#757575', '<3': '#e91e63', 'z': '#5e35b1', '$': '#2e7d32' })[sym] || '#f9a825';
        const node = new TT.Node('emote'); const b = TT.P.B(this.world.ctx, node, [1.9, 1.9, 0.3], [0, 0, 0], '#ffffff', { r: 0.4 });
        b.mat.faceTex = { front: TT.textTex(this.R, sym === '<3' ? '♥' : sym, { bg, fg: '#ffffff', border: false, size: 340 }) }; b.mat.tex = TT.getTex(this.R, 'plaster'); b.cast = false; node.visible = false;
        this.world.root.add(node);
        actor.emotes.push({ t0, t1: t0 + (a.dur || 1.5), node });
        this.sfx.push({ t: t0, name: sym === '!' ? 'ding' : 'pop', vol: 0.8 });
      }
      // ---- accessories on/off: {"wear":"sunglasses"} / {"unwear":"sunglasses"}
      if (actor && (a.wear || a.unwear)) actor.accs.push({ t: t0, name: a.wear || a.unwear, on: !!a.wear });
      // ---- visibility
      if (a.show !== undefined || a.hide !== undefined) {
        (actor ? actor.vis : (this._visFor(who))).push({ t: t0, v: a.show !== undefined ? !!a.show : !a.hide });
      }
      // ---- attach (ride a vehicle)
      if (actor && a.attach !== undefined) {
        actor.attach.push(a.attach === null ? { t0, t1: t0 + 0.001, to: null } : { t0, t1: 9999, to: a.attach, off: a.offset || null });
      }
      // ---- tween any node (props, vehicles)
      if (nodeTarget && (a.tween || a.drive)) {
        const tw = a.drive || a.tween; const rec2 = this._tweenList(who);
        const n = nodeTarget; const prev = this._evalTween(who, t0);
        const dur = tw.dur !== undefined ? tw.dur : (a.dur !== undefined ? a.dur : 1);
        const to = {}; ['pos', 'yaw', 'scale', 'roll', 'pitch'].forEach((k) => { if (tw[k] !== undefined) to[k] = tw[k]; });
        if (tw.to !== undefined) { const p = this._resolveXZ(tw.to) || this._resolveTarget(tw.to, t0); to.pos = [p.x, prev.pos[1], p.z]; }
        if (to.pos && to.pos.length === 2) to.pos = [to.pos[0], prev.pos[1], to.pos[1]];
        if (a.drive && to.pos && tw.yaw === undefined && tw.face !== false) { const dx = to.pos[0] - prev.pos[0], dz = to.pos[2] - prev.pos[2]; if (Math.hypot(dx, dz) > 0.1) to.yaw = Math.atan2(-dz, dx); }
        rec2.push({ t0, t1: t0 + dur, from: prev, to: Object.assign({}, prev, to), ease: tw.ease || (a.drive ? 'inout' : 'inout'), drive: !!a.drive });
      }
    }
    _visFor(id) { this._visMap = this._visMap || {}; return (this._visMap[id] = this._visMap[id] || []); }
    _tweenList(id) { this._tw = this._tw || {}; return (this._tw[id] = this._tw[id] || []); }
    _evalTween(id, t) {
      const n = this.nodes[id]; this._base = this._base || {};
      if (!this._base[id]) this._base[id] = { pos: n.pos.slice(), yaw: n.rot[0], scale: n.scale, roll: n.rot[2], pitch: n.rot[1] };
      let cur = Object.assign({}, this._base[id]); cur.pos = cur.pos.slice();
      const list = (this._tw && this._tw[id]) || [];
      for (const s of list) {
        if (t >= s.t1) { cur = Object.assign({}, s.to, { pos: s.to.pos.slice() }); continue; }
        if (t > s.t0) {
          const u = s.ease === 'linear' ? (t - s.t0) / (s.t1 - s.t0) : smooth((t - s.t0) / (s.t1 - s.t0));
          const f = s.from, to = s.to;
          cur = { pos: [lerp(f.pos[0], to.pos[0], u), lerp(f.pos[1], to.pos[1], u), lerp(f.pos[2], to.pos[2], u)], yaw: f.yaw + wrapPi(to.yaw - f.yaw) * u, scale: lerp(f.scale, to.scale, u), roll: lerp(f.roll, to.roll, u), pitch: lerp(f.pitch, to.pitch, u) };
        }
        break;
      }
      return cur;
    }

    // ------------------------------------------------------------ evaluation
    _evalPos(a, t) {
      let x = a.start.x, z = a.start.z, dist = 0, moving = null;
      for (const s of a.segs) {
        if (t >= s.t1) { x = s.to.x; z = s.to.z; dist += s.dist; continue; }
        if (t >= s.t0) { const u = (t - s.t0) / (s.t1 - s.t0); x = lerp(s.from.x, s.to.x, u); z = lerp(s.from.z, s.to.z, u); dist += s.dist * u; moving = s.kind === 'place' ? null : s; }
        break;
      }
      return { x, z, dist, moving };
    }
    _evalYaw(a, t) {
      let cur = a.start.yaw;
      for (const k of a.yawKeys) {
        if (t >= k.t1) { cur = k.to; continue; }
        if (t > k.t0) { cur = cur + wrapPi(k.to - cur) * smooth((t - k.t0) / (k.t1 - k.t0)); }
        break;
      }
      return cur;
    }
    _targetPoint(spec, t) {
      const p = this._resolveTarget(spec, t); if (!p) return null;
      if (typeof spec === 'string' && this.actors[spec]) return { x: p.x, y: LEG + 3.4, z: p.z };
      return { x: p.x, y: p.y !== undefined ? p.y + 1.5 : 3, z: p.z };
    }
    _evalActor(a, t) {
      const C = TT.Clips;
      const pp = this._evalPos(a, t), yaw = this._evalYaw(a, t);
      // vehicle ride overrides position
      let ride = null;
      for (const r of a.attach) if (t >= r.t0 && t < r.t1 && r.to) ride = r;
      let pose = {};
      let gy = this.world.groundY(pp.x, pp.z);
      let x = pp.x, z = pp.z, yawF = yaw, yOff = 0;
      let base;
      if (pp.moving) {
        const k = pp.moving.kind;
        const stride = k === 'run' ? 7 : k === 'sneak' ? 3.4 : 4.6;
        const ph = pp.dist * (2 * PI / stride);
        base = k === 'run' ? C.run(ph) : k === 'sneak' ? C.sneak(ph) : C.walk(ph, 1);
      } else base = C.idle(t + a.seed);
      pose = Object.assign({}, base);
      // overlay anim
      let act = null;
      for (const an of a.anims) if (t >= an.t0 && t < an.t1) act = an;
      if (act && act.name) {
        const lt = (t - act.t0) * act.speed;
        const clip = C[act.name](LOOPING.has(act.name) || PERSIST.has(act.name) ? lt : lt, { seat: act.seat });
        const wIn = smooth((t - act.t0) / act.w), wOut = act.t1 < 9000 ? smooth((act.t1 - t) / act.w) : 1, w = Math.min(wIn, wOut);
        const keepLegs = pp.moving && !(act.name === 'sit' || act.name === 'drive');
        Object.keys(clip).forEach((k) => {
          if (keepLegs && (k === 'llp' || k === 'lrp' || k === 'llr' || k === 'lrr')) return;
          const b = pose[k] || 0; pose[k] = lerp(b, clip[k], w);
        });
        // keys only present in base but not in clip fade out to 0 for torso/head so idle sway does not fight the clip
        if (act.name === 'sit' || act.name === 'sleep' || act.name === 'faint') { /* keep idle sway */ }
      }
      // look
      let look = null; for (const l of a.looks) if (t >= l.t0 && t < l.t1) look = l;
      if (look && look.target !== null) {
        const tp = this._targetPoint(look.target, t);
        if (tp) {
          const dx = tp.x - x, dz = tp.z - z, rel = clamp(wrapPi(Math.atan2(dx, dz) - yawF), -1.15, 1.15);
          const w = smooth((t - look.t0) / 0.25);
          pose.hyaw = (pose.hyaw || 0) + rel * w;
          const dist = Math.hypot(dx, dz) || 1; pose.hpitch = (pose.hpitch || 0) + clamp((LEG + 3.4 - tp.y) / dist, -0.4, 0.5) * w * 0.5 + (look.pitchBias || 0) * w;
        }
      }
      // sit y: seat height from anchor (anim.seat is absolute height above ground)
      if (act && act.name === 'sit') { pose.y = (act.seat - LEG); }
      if (act && act.name === 'drive') { /* handled by ride below */ }
      // ride
      if (ride) {
        const car = this.nodes[ride.to];
        if (car) {
          const tw = this._evalTween(ride.to, t);
          const off = ride.off || car.seat || [0, 1.7, 0.8];
          const c = Math.cos(tw.yaw), s = Math.sin(tw.yaw);
          x = tw.pos[0] + off[0] * c + off[2] * s; z = tw.pos[2] - off[0] * s + off[2] * c;
          yawF = tw.yaw + PI / 2; gy = tw.pos[1];
          pose = Object.assign({}, C.drive(), { y: off[1] - LEG, hyaw: pose.hyaw || 0, hpitch: pose.hpitch || 0 });
        }
      }
      pose.x = x; pose.z = z; pose.yaw = yawF; pose.y = (pose.y || 0) + gy;
      // visibility
      let vis = true;
      for (const v of a.vis) if (t >= v.t) vis = v.v;
      let popS = 1;
      for (const v of a.vis) if (v.v && t >= v.t && t < v.t + 0.25) popS = 0.6 + 0.4 * easeOut((t - v.t) / 0.25);
      // face
      let expr = a.faces[0].expr; for (const f of a.faces) if (t >= f.t) expr = f.expr;
      const blink = ((t * 0.83 + a.seed) % 3.7) < 0.11;
      a.ch.setFace(expr, blink); a.ch.setPose(pose); a.ch.root.visible = vis; a.ch.root.scale = (a.spec.scale || 1) * popS;
      // accessories
      Object.keys(a.ch.accGroups).forEach((nm) => {
        let on = !((a.spec.acc_off || []).includes(nm));
        for (const e of a.accs) if (e.name === nm && t >= e.t) on = e.on;
        a.ch.accGroups[nm].visible = on;
      });
      a.ch._syncHat();
      // held items
      a.holds.forEach((h) => { h.node.visible = t >= h.t0 && t < h.t1; });
      // emotes
      a.emotes.forEach((e) => {
        const on = t >= e.t0 && t < e.t1; e.node.visible = on && vis;
        if (on) { const u = t - e.t0, sc = (0.2 + 0.8 * easeOut(u / 0.25)) * (1 + 0.08 * Math.sin(u * 14)) * (e.t1 - t < 0.2 ? (e.t1 - t) / 0.2 : 1); e.node.scale = sc; e.node.pos = [x, pose.y + 7.0 + 0.15 * Math.sin(u * 6), z]; e.node.rot = [this._camYaw || 0, 0, 0]; }
      });
      return { x, z, y: pose.y, yaw: yawF, vis };
    }

    // ------------------------------------------------------------ camera
    _beatAt(t) {
      let r = this.beatList[0];
      for (const b of this.beatList) { if (t >= b.t0) r = b; else break; }
      return r;
    }
    _camYawTmp(pos, tgt) { return Math.atan2(pos[0] - tgt[0], pos[2] - tgt[2]); }
    _focus(spec, t, states) {
      // returns {x,y,z, yaw?, h}
      const list = Array.isArray(spec) && typeof spec[0] !== 'number' ? spec : [spec]; // [x,z] / [x,y,z] is one point
      let sx = 0, sy = 0, sz = 0, n = 0, yaw = null;
      for (const s of list) {
        if (typeof s === 'string' && this.actors[s]) { const st = states[s]; sx += st.x; sz += st.z; sy += st.y + LEG + 1.7; n++; if (list.length === 1) yaw = st.yaw; continue; }
        const p = this._resolveTarget(s, t); if (p) { sx += p.x; sz += p.z; sy += (p.y || 0) + 2.5; n++; }
      }
      if (!n) return { x: 0, y: 3, z: 0, yaw: null };
      return { x: sx / n, y: sy / n, z: sz / n, yaw };
    }
    _camera(t, states) {
      const rec = this._beatAt(t), b = rec.beat, sh = b.shot || {};
      const u = clamp((t - rec.t0) / Math.max(0.1, rec.dur), 0, 1);
      const first = Object.keys(this.actors)[0];
      const onSpec = sh.on !== undefined ? sh.on : (first || [0, 0]);
      const foc = this._focus(onSpec, t, states);
      this._focusIds = new Set((Array.isArray(onSpec) && typeof onSpec[0] !== 'number' ? onSpec : [onSpec]).filter((x) => typeof x === 'string').map((x) => x.replace('prop:', '')));
      const cam = sh.cam || 'medium';
      const P = { wide: { d: 20, h: 8, fov: 1.05, ty: 3.2 }, full: { d: 14, h: 5, fov: 0.95, ty: 3.4 }, medium: { d: 10, h: 5.4, fov: 0.85, ty: 0 }, close: { d: 6.8, h: 0, fov: 0.78, ty: 0 }, extreme: { d: 3.4, h: 0, fov: 0.75, ty: 0 }, low: { d: 10, h: 1.2, fov: 0.95, ty: 1 }, high: { d: 13, h: 18, fov: 0.85, ty: 0 }, side: { d: 12, h: 5, fov: 0.85, ty: 0 }, follow: { d: 9, h: 5.5, fov: 0.85, ty: 0 }, top: { d: 4, h: 28, fov: 0.85, ty: 0 }, ots: { d: 7, h: 6.2, fov: 0.8, ty: 0 } }[cam] || { d: 10, h: 5.4, fov: 0.85, ty: 0 };
      let d = sh.dist || P.d, hgt = sh.h !== undefined ? sh.h : P.h, fov = sh.fov || P.fov;
      // az: camera azimuth in degrees; 0 = camera on +z axis looking to -z
      let az = (sh.az !== undefined ? sh.az : (sh.side === 'left' ? -28 : sh.side === 'right' ? 28 : sh.side === 'back' ? 180 : 14)) * PI / 180;
      let base = 0;
      if ((cam === 'close' || cam === 'extreme' || cam === 'medium' || cam === 'follow' || cam === 'ots' || cam === 'side' || sh.rel) && foc.yaw !== null && sh.rel !== false) {
        base = foc.yaw + (cam === 'follow' ? PI : 0) + (cam === 'side' ? PI / 2 : 0);
      }
      const world = this.world;
      const mv = sh.move || (cam === 'wide' ? 'pull' : 'push');
      const amt = sh.amt !== undefined ? sh.amt : 0.14;
      if (mv === 'push') d *= (1 - amt * smooth(u)); else if (mv === 'pull') d *= (1 + amt * smooth(u));
      else if (mv === 'orbit') az += (sh.deg || 24) * PI / 180 * smooth(u);
      else if (mv === 'orbit_back') az -= (sh.deg || 24) * PI / 180 * smooth(u);
      else if (mv === 'rise') hgt += (sh.rise || 4) * smooth(u); else if (mv === 'drop') hgt -= (sh.rise || 3) * smooth(u);
      let tgt = [foc.x, foc.y + P.ty * 0 + (cam === 'close' || cam === 'extreme' ? 1.3 : 0) + (sh.ty || 0), foc.z];
      if (cam === 'wide' || cam === 'full') tgt[1] = (sh.ty !== undefined ? sh.ty : P.ty) + 0.5;
      if (mv === 'pan') tgt[0] += (sh.pan || 4) * (smooth(u) - 0.5);
      // in a street corridor, always shoot from the side that has free space
      if (world.camBounds && base === 0 && sh.az === undefined && sh.side === undefined && foc.z > 1.5) az += PI;
      const ang0 = base + az;
      const mkPos = (ang) => [tgt[0] + Math.sin(ang) * d, (cam === 'wide' || cam === 'full' ? 0 : tgt[1] * 0) + hgt + (cam === 'close' || cam === 'extreme' ? foc.y : cam === 'wide' || cam === 'full' ? 0 : foc.y * 0.4), tgt[2] + Math.cos(ang) * d];
      // pick the first free viewing angle (not inside a building)
      const inSolid = (p) => !world.indoor && world.solids.some((so) => p[0] > so.x0 && p[0] < so.x1 && p[2] > so.z0 && p[2] < so.z1 && p[1] < so.h);
      let pos = mkPos(ang0);
      if (inSolid(pos) || (world.camBounds && sh.noflip !== true && false)) {
        for (const k of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, PI]) { const cand = mkPos(ang0 + k); if (!inSolid(cand)) { pos = cand; break; } }
      }
      if (cam === 'close' || cam === 'extreme') pos[1] = foc.y + 0.2 + (sh.h || 0);
      if (cam === 'low') { pos[1] = hgt; tgt[1] = foc.y + 0.4; }
      if (cam === 'high' || cam === 'top') { pos[1] = hgt; tgt[1] = 0.5; }
      if (cam === 'ots' && sh.to) { const tp = this._resolveTarget(sh.to, t); if (tp) tgt = [tp.x, foc.y, tp.z]; }
      // handheld + punch + shake
      const hh = sh.shake !== undefined ? sh.shake : 0.05;
      const tt = t * 0.9;
      let sx = noise1(tt * 1.7) * hh, sy = noise1(tt * 2.3 + 11) * hh, sz = noise1(tt * 1.1 + 5) * hh;
      let fxk = 0; this.fx.forEach((f) => { if (f.name === 'shake' && t >= f.t && t < f.t + (f.dur || 0.5)) { const amp = (f.amp || 0.5) * (1 - (t - f.t) / (f.dur || 0.5)); fxk += amp; } });
      if (fxk) { sx += noise1(t * 40) * fxk; sy += noise1(t * 43 + 3) * fxk; sz += noise1(t * 37 + 8) * fxk * 0.5; }
      pos[0] += sx; pos[1] += sy; pos[2] += sz;
      tgt[0] += sx * 0.4; tgt[1] += sy * 0.4;
      // zoom punch at the beginning of each beat (retention)
      const punch = sh.punch === false ? 0 : (sh.punch === true ? 0.1 : 0.05) * (1 - easeOut((t - rec.t0) / 0.3));
      fov *= 1 - punch;
      if (world.camBounds) { const cb = world.camBounds; pos[0] = clamp(pos[0], cb[0], cb[1]); pos[2] = clamp(pos[2], cb[2], cb[3]); }
      // clamp inside rooms
      if (world.indoor) {
        const bb = world.bounds; pos[0] = clamp(pos[0], bb[0] - 0.6, bb[1] + 0.6); pos[2] = clamp(pos[2], bb[2] - 0.6, bb[3] + 0.6); pos[1] = clamp(pos[1], 0.8, 9.0);
      } else pos[1] = Math.max(0.6, pos[1]);
      // several subjects: widen the lens if they would not fit (camera is limited by walls/buildings)
      if (Array.isArray(onSpec) && typeof onSpec[0] !== 'number' && onSpec.length > 1 && sh.fit !== false) {
        let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
        onSpec.forEach((sp) => { const p = this._resolveTarget(sp, t); if (!p) return; minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); minz = Math.min(minz, p.z); maxz = Math.max(maxz, p.z); });
        const cx = Math.cos(this._camYawTmp(pos, tgt)), sx2 = Math.sin(this._camYawTmp(pos, tgt));
        const spread = Math.hypot(maxx - minx, maxz - minz) * 0.5 + 2.6; // half-width needed (with margin)
        const dist = Math.hypot(pos[0] - tgt[0], pos[2] - tgt[2]) || 1, aspect = this.W / this.H;
        const needFov = 2 * Math.atan(spread / (dist * aspect));
        if (needFov > fov) fov = Math.min(needFov, 1.7);
      }
      this._camYaw = Math.atan2(pos[0] - tgt[0], pos[2] - tgt[2]);
      return { pos, target: tgt, fov, focus: [foc.x, 0, foc.z] };
    }

    // ------------------------------------------------------------ rendering
    _updateNodes(t) {
      const states = {};
      Object.values(this.actors).forEach((a) => { states[a.id] = this._evalActor(a, t); });
      Object.keys(this._tw || {}).forEach((id) => {
        const n = this.nodes[id], s = this._evalTween(id, t);
        n.pos = s.pos; n.rot = [s.yaw, s.pitch || 0, s.roll || 0]; n.scale = s.scale;
        if (n.wheels) { // wheel roll from travelled distance
          let dist = 0; for (const seg of this._tw[id]) { const f = seg.from.pos, to = seg.to.pos; const dd = Math.hypot(to[0] - f[0], to[2] - f[2]); if (t >= seg.t1) dist += dd; else if (t > seg.t0) { dist += dd * smooth((t - seg.t0) / (seg.t1 - seg.t0)); break; } }
          n.wheels.forEach((w) => { w.rot = [0, 0, PI / 2 - dist / 0.95 * 0]; w.rot = [0, dist / 0.95, PI / 2]; });
        }
      });
      Object.keys(this._visMap || {}).forEach((id) => { let v = true; for (const e of this._visMap[id]) if (t >= e.t) v = e.v; this.nodes[id]._storyVis = v; this.nodes[id].visible = v; });
      return states;
    }
    _env(t) {
      const env = Object.assign({}, this.world.env);
      const lights = this.world.lights.slice();
      const cp = this._lastCam ? this._lastCam.target : [0, 0, 0];
      lights.sort((a, b) => ((a.pos[0] - cp[0]) ** 2 + (a.pos[2] - cp[2]) ** 2) - ((b.pos[0] - cp[0]) ** 2 + (b.pos[2] - cp[2]) ** 2));
      env.pointLights = lights.slice(0, 6);
      // flash fx lifts exposure
      this.fx.forEach((f) => { if (f.name === 'flash' && t >= f.t && t < f.t + (f.dur || 0.25)) env.exposure = (env.exposure || 1) * (1 + 3 * (1 - (t - f.t) / (f.dur || 0.25))); });
      return env;
    }
    // hide props that stand between the camera and its subject (trees, lamps, cars, sofas ...)
    _occlude(cam, states) {
      const A = cam.pos, B = cam.target;
      // a character the camera would sit inside of is hidden for that frame
      Object.keys(this.actors).forEach((id) => { const st = states && states[id]; if (!st || (this._focusIds && this._focusIds.has(id))) return; if (Math.hypot(st.x - A[0], st.z - A[2]) < 2.8 && A[1] < st.y + 7) this.actors[id].ch.root.visible = false; });
      const abx = B[0] - A[0], abz = B[2] - A[2], len2 = abx * abx + abz * abz || 1;
      for (const n of this.world.placed) {
        const px = n.pos[0] - A[0], pz = n.pos[2] - A[2];
        let s = (px * abx + pz * abz) / len2;
        const cx = A[0] + abx * s - n.pos[0], cz = A[2] + abz * s - n.pos[2];
        const dist = Math.hypot(cx, cz);
        const isTarget = n.id && this._focusIds && this._focusIds.has(n.id);
        const camInside = Math.hypot(n.pos[0] - A[0], n.pos[2] - A[2]) < n.occR * 1.25 && A[1] < (n.occR * 2.6 + 4);
        const blocks = !isTarget && ((s > -0.08 && s < 0.92 && dist < n.occR) || camInside);
        // only when the camera looks roughly horizontally (a high camera sees over props)
        const low = A[1] < 12;
        n.visible = n._storyVis !== false && !(blocks && low);
      }
    }
    renderAt(t) {
      const states = this._updateNodes(t);
      const cam = this._camera(t, states); this._lastCam = cam;
      this._occlude(cam, states);
      this.R.render(this.world.root, cam, this._env(t), t);
      this._composite(t);
      return this.out;
    }

    // ------------------------------------------------------------ 2D overlay: captions, weather, vignette
    _composite(t) {
      const c = this.ctx2, W = this.W, H = this.H;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(this.glc, 0, 0);
      // weather particles
      const wx = this.world.weather;
      if (wx === 'rain') { c.strokeStyle = 'rgba(200,220,255,0.38)'; c.lineWidth = W * 0.0022; c.beginPath(); for (let i = 0; i < 170; i++) { const x = (hash(i * 3.1) * 1.3 - 0.15) * W, y = ((hash(i * 5.7) + t * (1.6 + hash(i) * 0.8)) % 1.2 - 0.1) * H; c.moveTo(x, y); c.lineTo(x - W * 0.025, y + H * 0.045); } c.stroke(); }
      if (wx === 'snow') { c.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 140; i++) { const x = ((hash(i * 2.3) + Math.sin(t * 0.8 + i) * 0.02) % 1) * W, y = ((hash(i * 4.9) + t * (0.12 + hash(i) * 0.1)) % 1.1 - 0.05) * H; c.beginPath(); c.arc(x, y, W * (0.003 + hash(i + 9) * 0.004), 0, 7); c.fill(); } }
      // vignette
      const g = c.createRadialGradient(W / 2, H * 0.48, H * 0.28, W / 2, H * 0.48, H * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      // flash / fade fx
      this.fx.forEach((f) => {
        const d = f.dur || (f.name === 'flash' ? 0.25 : 0.6);
        if (f.name === 'flash' && t >= f.t && t < f.t + d) { c.fillStyle = 'rgba(255,255,255,' + 0.75 * (1 - (t - f.t) / d) + ')'; c.fillRect(0, 0, W, H); }
        if (f.name === 'fade_in' && t >= f.t && t < f.t + d) { c.fillStyle = 'rgba(0,0,0,' + (1 - (t - f.t) / d) + ')'; c.fillRect(0, 0, W, H); }
        if (f.name === 'fade_out' && t >= f.t && t < f.t + d) { c.fillStyle = 'rgba(0,0,0,' + ((t - f.t) / d) + ')'; c.fillRect(0, 0, W, H); }
        if (f.name === 'red' && t >= f.t && t < f.t + d) { c.fillStyle = 'rgba(200,0,0,' + 0.3 * Math.sin((t - f.t) / d * PI) + ')'; c.fillRect(0, 0, W, H); }
        if (f.name === 'glitch' && t >= f.t && t < f.t + d) { for (let i = 0; i < 6; i++) { const y = hash(Math.floor(t * 24) + i * 9) * H, h = H * 0.02 + hash(i + t) * H * 0.04, dx = (hash(Math.floor(t * 30) + i) - 0.5) * W * 0.08; c.drawImage(this.glc, 0, y, W, h, dx, y, W, h); } }
      });
      this._captions(t);
      // top hook text + watermark
      const rec = this._beatAt(t);
      if (rec.beat.top) this._topText(rec.beat.top, t - rec.t0, rec.dur);
      else if (rec.i === 0 && this.story.hook_text) this._topText(this.story.hook_text, t - rec.t0, rec.dur);
      c.font = '800 ' + Math.round(W * 0.03) + 'px Inter, "DejaVu Sans", sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = W * 0.006;
      const wm = this.story.watermark === undefined ? '@animatedthistown' : this.story.watermark;
      if (wm) { c.strokeText(wm, W * 0.05, H * 0.935); c.fillText(wm, W * 0.05, H * 0.935); }
    }
    _topText(text, lt, dur) {
      const c = this.ctx2, W = this.W, H = this.H;
      const a = clamp(lt / 0.2, 0, 1) * clamp((dur - lt) / 0.2, 0, 1);
      let size = Math.round(W * 0.075);
      c.save(); c.globalAlpha = a; c.font = '900 ' + size + 'px Inter, "DejaVu Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const lines = String(text).split('\n');
      const widest = Math.max(...lines.map((l) => c.measureText(l).width));
      if (widest > W * 0.86) { size = Math.floor(size * W * 0.86 / widest); c.font = '900 ' + size + 'px Inter, "DejaVu Sans", sans-serif'; } const lh = size * 1.1; const y0 = H * 0.13 - (lines.length - 1) * lh / 2;
      lines.forEach((ln, i) => { const y = y0 + i * lh; c.lineJoin = 'round'; c.strokeStyle = '#000'; c.lineWidth = size * 0.28; c.strokeText(ln, W / 2, y); c.fillStyle = '#ffffff'; c.fillText(ln, W / 2, y); });
      c.restore();
    }
    _captions(t) {
      const rec = this._beatAt(t); if (rec.beat.caption === false || !rec.words.length) return;
      const lt = t - rec.t0;
      // chunk words: up to 3 words / 20 chars
      if (!rec._chunks) {
        const ch = []; let cur = [];
        rec.words.forEach((w, i) => { cur.push(w); const len = cur.map((x) => x.w).join(' ').length; if (cur.length >= 3 || len > 18 || /[.!?]$/.test(w.w)) { ch.push(cur); cur = []; } });
        if (cur.length) ch.push(cur);
        rec._chunks = ch;
      }
      let chunk = null;
      for (let i = 0; i < rec._chunks.length; i++) { const c0 = rec._chunks[i][0].t0, nxt = rec._chunks[i + 1] ? rec._chunks[i + 1][0].t0 : rec.dur; if (lt >= c0 - 0.02 && lt < nxt) { chunk = rec._chunks[i]; break; } }
      if (!chunk) return;
      const c = this.ctx2, W = this.W, H = this.H;
      const size = Math.round(W * 0.088);
      c.save(); c.font = '900 ' + size + 'px Inter, "DejaVu Sans", sans-serif'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      const words = chunk.map((w) => String(w.w).toUpperCase());
      let widths = words.map((w) => c.measureText(w + ' ').width), total = widths.reduce((s, x) => s + x, 0) - c.measureText(' ').width;
      const maxW = W * 0.9;
      if (total > maxW) { const k = maxW / total; c.font = '900 ' + Math.round(size * k) + 'px Inter, "DejaVu Sans", sans-serif'; widths = words.map((w) => c.measureText(w + ' ').width); total = widths.reduce((s, x) => s + x, 0) - c.measureText(' ').width; }
      const pop = 1 + 0.14 * (1 - easeOut((lt - chunk[0].t0) / 0.12));
      const cy = H * 0.675; let x = W / 2 - (total * pop) / 2;
      c.translate(W / 2, cy); c.scale(pop, pop); c.translate(-W / 2, -cy); x = W / 2 - total / 2;
      c.textAlign = 'left';
      words.forEach((w, i) => {
        const active = lt >= chunk[i].t0 && lt < chunk[i].t1 + 0.04;
        c.strokeStyle = '#000'; c.lineWidth = size * 0.3; c.strokeText(w, x, cy);
        c.fillStyle = active ? '#ffe14d' : '#ffffff'; c.fillText(w, x, cy);
        x += widths[i];
      });
      c.restore();
    }

    // ------------------------------------------------------------ export of timeline data (for audio mixing)
    timeline() {
      return {
        duration: this.duration,
        beats: this.beatList.map((r) => ({ i: r.i, t0: r.t0, dur: r.dur, say: r.beat.say || '' })),
        sfx: this.sfx, fx: this.fx.map((f) => ({ name: f.name, t: f.t, dur: f.dur })),
      };
    }
  }
  TT.Player = Player;
})(typeof window !== 'undefined' ? window : globalThis);
