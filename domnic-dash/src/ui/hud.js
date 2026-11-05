// HUD im Lauf: Splitter, Punkte + Multiplikator, Distanz, Dash-Leiste (klickbar), Power-up-Timer,
// Pause-Knopf, Kombo, Popups, Zonen-Banner, Boss-Warnung/HP, QTE, Tutorial, Homing-Hinweis, Countdown,
// Treffer-Feedback, Missions-Meldungen.
import { h, icon, fmt, kbd, setKids, anim } from './dom.js';
import { ZONE_BY_ID, ZONES } from '../data/zones.js';

const PU = {
  magnet: { icon: 'magnet', color: '#ff4d6d', name: 'Magnet' },
  shield: { icon: 'shield', color: '#3ee8ff', name: 'Schutzblase' },
  multiplier: { icon: 'x2', color: '#ffc531', name: '×2-Punkte' },
  dash: { icon: 'dash', color: '#ff8a1f', name: 'Dash' },
  megashard: { icon: 'shard', color: '#5ee9ff', name: 'Mega-Splitter' },
  headStart: { icon: 'rocket', color: '#b46bff', name: 'Turbostart' },
  scoreBoost: { icon: 'x2', color: '#ffc531', name: 'Punkte-Turbo' },
};
const C = 2 * Math.PI * 44;
const ARROW = { left: 'arrowLeft', right: 'arrowRight', up: 'arrowUp', down: 'arrowDown' };
const KEYNAME = { ArrowLeft: 'arrowLeft', ArrowRight: 'arrowRight', ArrowUp: 'arrowUp', ArrowDown: 'arrowDown', '←': 'arrowLeft', '→': 'arrowRight', '↑': 'arrowUp', '↓': 'arrowDown' };

export function createHUD(ui) {
  const { game, ctx } = ui;

  // ---------- oben links: Splitter + Power-ups
  const shardN = h('span.sb-n', '0');
  const shardBox = h('div.shardbox', h('span.sb-ico', icon('shard')), shardN);
  const puList = h('div.pu-list');
  const tl = h('div.hud-tl', shardBox, puList);

  // ---------- oben rechts: Punkte, Multiplikator, Distanz, Pause
  const scoreN = h('span.sc-n', '0');
  const multi = h('span.multi', '×1');
  const distN = h('span.dist-n', '0');
  const pauseBtn = h('button.hud-pause', { type: 'button', title: 'Pause (Esc)', 'data-sfx': 'uiClick' }, icon('pause'));
  pauseBtn.addEventListener('click', () => { try { game.pause(); } catch { /* egal */ } });
  const tr = h('div.hud-tr', h('div.scorebox', h('div.sc-row', multi, scoreN), h('div.dist', icon('distance'), distN, h('small', ' m'))));

  // ---------- oben Mitte: Boss-HP, Kombo
  const bossName = h('b.bb-name', 'VEKTOR');
  const bossPhase = h('span.bb-phase');
  const bossSegs = h('div.bb-segs');
  const bossBar = h('div.bossbar', h('div.bb-head', icon('boss'), bossName, bossPhase), bossSegs);
  const comboN = h('b.cb-n');
  const combo = h('div.combo', h('span.cb-l', 'Kombo'), comboN);
  const tc = h('div.hud-tc', bossBar, combo);

  // ---------- Mitte: Countdown, QTE, Homing
  const countdown = h('div.countdown');
  const qteSeq = h('div.qte-seq');
  const qteBar = h('div.qte-bar', h('i'));
  const qte = h('div.qte', h('div.qte-title', 'Wisch-Folge!'), qteSeq, qteBar);
  const homingT = h('b.hm-t', 'KLICK!');
  const homingS = h('small.hm-s', 'oder F / Enter');
  const homing = h('div.homing', h('span.hm-ring', icon('homing')), homingT, homingS);
  let lastTouch = null;
  const zoneBanner = h('div.zone-banner');
  const bossWarn = h('div.boss-warn', h('div.bw-stripes'), h('div.bw-text', icon('warn'), h('b', 'Achtung!'), h('span', 'VEKTOR nähert sich')), h('div.bw-stripes'));
  const popups = h('div.popups');
  const tut = h('div.tutorial');
  const mtoasts = h('div.mtoasts');
  const hitFlash = h('div.hitflash');

  // ---------- unten rechts: Dash
  const dashWrap = h('span.dash-svgwrap', { html: `<svg viewBox="0 0 100 100" class="dash-svg"><circle cx="50" cy="50" r="44" class="dg-bg"/><circle cx="50" cy="50" r="44" class="dg-fill" transform="rotate(-90 50 50)" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${C.toFixed(2)}"/></svg>` });
  const dashFill = dashWrap.firstChild;
  const dashCircle = dashFill.querySelector('.dg-fill');
  const dashLabel = h('span.dash-l', 'Dash');
  const dashBtn = h('button.dashbtn', { type: 'button', title: 'Dash (Shift)', 'data-sfx': 'none' },
    dashFill, h('span.dash-core', icon('dash', 'dash-ico'), dashLabel), kbd('Shift', 'dash-kbd'));
  dashBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fireDash(); });
  dashBtn.addEventListener('click', (e) => { if (e.detail === 0) fireDash(); });
  function fireDash() {
    try { ctx.input && ctx.input.trigger ? ctx.input.trigger('dash') : null; } catch { /* egal */ }
    anim(dashBtn, [{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], { duration: 180 });
  }

  // Touch-/Klick-Bedienelemente (auf PC ebenfalls nutzbar; bei Touch größer + Wisch-Hinweise)
  const swipeHints = h('div.swipe-hints', { 'aria-hidden': 'true' },
    h('span.sw.sw-l', icon('back')), h('span.sw.sw-r', icon('next')), h('span.sw.sw-u', icon('arrowUp')), h('span.sw.sw-d', icon('arrowDown')));
  const touchControls = h('div.touch-controls', { 'data-touch-controls': '' }, swipeHints, pauseBtn, dashBtn);
  const el = h('div.hud', tl, tr, tc, zoneBanner, bossWarn, popups, countdown, qte, homing, tut, mtoasts, hitFlash, touchControls);

  // ---------------------------------------------------------------- Zustand
  let data = null;
  let shown = { score: -1, shards: -1, dist: -1, multi: -1, dash: -1, ready: null, active: null, combo: -1 };
  const puEls = new Map();
  let comboT = 0;

  function reset() {
    data = null;
    shown = { score: -1, shards: -1, dist: -1, multi: -1, dash: -1, ready: null, active: null, combo: -1 };
    for (const e of puEls.values()) e.el.remove();
    puEls.clear();
    setKids(popups); setKids(mtoasts);
    el.classList.remove('boss', 'qte-on', 'homing-on', 'tut-on', 'zero', 'alarm', 'cd-on');
    bossBar.classList.remove('on'); combo.classList.remove('on'); bossWarn.classList.remove('on');
    zoneBanner.classList.remove('on'); qte.classList.remove('on', 'ok', 'fail'); homing.classList.remove('on'); tut.classList.remove('on');
    countdown.classList.remove('on');
    apply({ score: 0, shards: 0, distance: 0, dash: 0, multiplier: ui.meta.missions.multiplier, powerups: [], combo: 0 });
  }

  function apply(p) {
    const score = Math.floor(p.score || 0);
    if (score !== shown.score) { shown.score = score; scoreN.textContent = fmt(score); }
    const shards = Math.floor(p.shards || 0);
    if (shards !== shown.shards) {
      if (shards > shown.shards && shown.shards >= 0 && !shardBox._busy) {
        shardBox._busy = true;
        const a = anim(shardBox, [{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
        if (a) a.onfinish = () => { shardBox._busy = false; }; else shardBox._busy = false;
      }
      shown.shards = shards;
      shardN.textContent = fmt(shards);
      el.classList.toggle('zero', shards === 0);
      if (shards > 0) el.classList.remove('alarm');
    }
    const dist = Math.floor(p.distance || 0);
    if (dist !== shown.dist) { shown.dist = dist; distN.textContent = fmt(dist); }
    const m = p.multiplier || 1;
    if (m !== shown.multi) {
      const up = m > shown.multi && shown.multi > 0;
      shown.multi = m;
      multi.textContent = '×' + (Number.isInteger(m) ? m : (Math.round(m * 10) / 10).toString().replace('.', ','));
      multi.classList.toggle('hot', m > ui.meta.missions.multiplier);
      if (up) anim(multi, [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300 });
    }
    // Dash
    const d = Math.max(0, Math.min(1, p.dash || 0));
    if (Math.abs(d - shown.dash) > 0.002) { shown.dash = d; dashCircle.setAttribute('stroke-dashoffset', (C * (1 - d)).toFixed(2)); }
    const locked = !!p.dashLocked && !p.dashActive; // Bosskampf: Dash gesperrt → nicht „Bereit!“ anzeigen
    const ready = !locked && !!(p.dashReady || (d >= 0.999 && !p.dashActive));
    const active = !!p.dashActive;
    if (ready !== shown.ready || active !== shown.active || locked !== shown.locked) {
      shown.ready = ready; shown.active = active; shown.locked = locked;
      dashBtn.classList.toggle('ready', ready);
      dashBtn.classList.toggle('active', active);
      dashBtn.classList.toggle('locked', locked);
      dashLabel.textContent = active ? 'Dash!' : ready ? 'Bereit!' : locked ? 'Gesperrt' : 'Dash';
    }
    // Power-ups
    const seen = new Set();
    for (const pu of p.powerups || []) {
      if (!pu || !pu.id) continue;
      seen.add(pu.id);
      let e = puEls.get(pu.id);
      if (!e) {
        const def = PU[pu.id] || { icon: 'capsule', color: '#9fd', name: pu.id };
        const t = h('small.pu-t');
        const node = h('div.pu', { style: `--c:${def.color}`, title: def.name }, h('span.pu-ring'), icon(def.icon, 'pu-ico'), t);
        puList.appendChild(node);
        e = { el: node, t, last: -1 };
        puEls.set(pu.id, e);
      }
      const frac = pu.duration > 0 ? Math.max(0, Math.min(1, pu.remaining / pu.duration)) : 1;
      e.el.style.setProperty('--p', frac.toFixed(3));
      const secs = Math.ceil(pu.remaining || 0);
      if (secs !== e.last) { e.last = secs; e.t.textContent = pu.id === 'headStart' ? '' : secs + 's'; }
      e.el.classList.toggle('ending', (pu.remaining || 0) < 2.2);
    }
    for (const [id, e] of puEls) if (!seen.has(id)) { e.el.remove(); puEls.delete(id); }
    // Kombo
    const cb = Math.floor(p.combo || 0);
    if (cb !== shown.combo) {
      const up = cb > shown.combo;
      shown.combo = cb;
      if (cb >= 2) {
        comboN.textContent = '×' + cb;
        combo.classList.add('on');
        comboT = 1.6;
        if (up) anim(combo, [{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.4)' });
      } else if (cb === 0) comboT = Math.min(comboT, 0.25);
    }
  }

  // ---------------------------------------------------------------- Ereignisse
  const bus = ui.bus;
  bus.on('hud', (p) => { data = p; });

  function popup(text, kind = 'score', screen = null) {
    if (popups.childElementCount > 7) popups.firstChild.remove();
    const n = h('div.popup.k-' + kind, text);
    if (screen && Number.isFinite(screen.x) && Number.isFinite(screen.y)) {
      n.classList.add('at');
      n.style.left = screen.x + 'px';
      n.style.top = screen.y + 'px';
    } else {
      const lane = popups.childElementCount % 3;
      n.style.setProperty('--dy', (lane * 2.8) + 'rem');
    }
    n.addEventListener('animationend', () => n.remove());
    popups.appendChild(n);
    setTimeout(() => n.isConnected && n.remove(), 2000);
  }
  bus.on('popup', (p) => { if (p && p.text) popup(p.text, p.kind || 'score', p.screen); });
  bus.on('trick', (p) => { if (p) popup(`${p.name || 'Trick'}${p.points ? ' +' + fmt(p.points) : ''}`, p.perfect ? 'perfect' : 'great'); });
  bus.on('powerup', (p) => {
    if (!p) return;
    const def = PU[p.id];
    if (def) popup(def.name + '!', 'info');
  });

  let zoneTimer = 0;
  bus.on('zone', (p) => {
    if (!p) return;
    const z = ZONE_BY_ID[p.id] || {};
    const [c1, c2] = z.ui || ['#3ee8ff', '#b46bff'];
    const idx = Number.isFinite(p.index) ? p.index : ZONES.findIndex((x) => x.id === p.id);
    setKids(zoneBanner, h('small', `Zone ${idx + 1}`), h('b', p.name || z.name || ''), h('span', p.subtitle || z.subtitle || ''));
    zoneBanner.style.setProperty('--z1', c1);
    zoneBanner.style.setProperty('--z2', c2);
    zoneBanner.classList.remove('on'); void zoneBanner.offsetWidth; zoneBanner.classList.add('on');
    zoneTimer = 3.6;
  });

  let bossWarnT = 0, bossHideT = 0;
  bus.on('boss', (p) => {
    if (!p) return;
    const phase = p.phase;
    if (p.name) bossName.textContent = p.name;
    const maxHp = Math.max(1, p.maxHp || 3);
    if (bossSegs.childElementCount !== maxHp) setKids(bossSegs, Array.from({ length: maxHp }, () => h('i')));
    const hp = Number.isFinite(p.hp) ? p.hp : maxHp;
    [...bossSegs.children].forEach((s, i) => s.classList.toggle('on', i < hp));
    if (phase === 'warning') {
      bossWarn.classList.remove('on'); void bossWarn.offsetWidth; bossWarn.classList.add('on');
      bossWarnT = 3.2;
      return;
    }
    bossBar.classList.add('on');
    el.classList.add('boss');
    bossBar.classList.toggle('vuln', phase === 'vulnerable');
    bossPhase.textContent = phase === 'vulnerable' ? 'Verwundbar!' : phase === 'defeated' ? 'Besiegt!' : phase === 'hit' ? 'Treffer!' : 'Kampf';
    if (phase === 'hit') { bossBar.classList.remove('hit'); void bossBar.offsetWidth; bossBar.classList.add('hit'); }
    if (phase === 'appear') { bossWarn.classList.remove('on'); }
    if (phase === 'defeated') {
      popup((p.name || 'VEKTOR') + ' besiegt!', 'perfect');
      bossHideT = 2.4;
    }
  });

  let qteKey = '';
  let qteHideT = 0;
  bus.on('qte', (p) => {
    if (!p) return;
    if (p.result) {
      qte.classList.remove('ok', 'fail'); void qte.offsetWidth;
      qte.classList.add(p.result === 'ok' ? 'ok' : 'fail');
    }
    if (!p.active) {
      if (qte.classList.contains('on')) qteHideT = p.result ? 0.75 : 0.05;
      return;
    }
    qteHideT = 0;
    el.classList.add('qte-on');
    qte.classList.add('on');
    if (!p.result) qte.classList.remove('ok', 'fail');
    const seq = p.sequence || [];
    const key = seq.join(',');
    if (key !== qteKey) { qteKey = key; setKids(qteSeq, seq.map((d, i) => h('span.qk', { style: `--i:${i}` }, icon(ARROW[d] || 'arrowUp')))); }
    const idx = p.index || 0;
    [...qteSeq.children].forEach((k, i) => { k.classList.toggle('done', i < idx); k.classList.toggle('cur', i === idx); });
    const f = p.timeTotal > 0 ? Math.max(0, Math.min(1, p.timeLeft / p.timeTotal)) : 0;
    qteBar.firstChild.style.transform = `scaleX(${f})`;
    qteBar.classList.toggle('low', f < 0.3);
  });

  bus.on('tutorial', (p) => {
    if (!p || !p.id) { tut.classList.remove('on'); el.classList.remove('tut-on'); return; }
    const g = p.gesture;
    const keys = Array.isArray(p.keys) ? p.keys : p.keys ? [p.keys] : [];
    setKids(tut,
      g ? h('div.gest.g-' + g, h('span.g-trail'), h('span.g-dot'), icon(g === 'dash' ? 'dash' : 'touch', 'g-hand')) : null,
      h('div.tut-main', h('b.tut-text', p.text || ''),
        keys.length ? h('div.tut-keys', keys.map((k, i) => [i ? h('span.or', 'oder') : null, KEYNAME[k] ? h('span.kbd.kbd-ico', icon(KEYNAME[k])) : kbd(k)])) : null));
    tut.classList.remove('on'); void tut.offsetWidth; tut.classList.add('on');
    el.classList.add('tut-on');
  });

  bus.on('homing', (p) => {
    const on = !!(p && p.available);
    homing.classList.toggle('on', on);
    el.classList.toggle('homing-on', on);
  });

  let cdT = 0;
  bus.on('countdown', (p) => {
    if (!p) return;
    const n = p.n;
    setKids(countdown, h('b.cd-n' + (n === 0 ? '.go' : ''), n === 0 ? 'LOS!' : String(n)));
    countdown.classList.remove('on'); void countdown.offsetWidth; countdown.classList.add('on');
    el.classList.add('cd-on');
    cdT = n === 0 ? 0.9 : 1.2;
  });

  bus.on('hit', (p) => {
    hitFlash.classList.remove('on'); void hitFlash.offsetWidth; hitFlash.classList.add('on');
    anim(shardBox, [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 380 });
    if (p && p.shardsLost > 0) {
      const lost = h('div.lost', '−' + fmt(p.shardsLost));
      lost.addEventListener('animationend', () => lost.remove());
      tl.appendChild(lost);
    }
    if (p && Number.isFinite(p.shardsLeft)) {
      shown.shards = p.shardsLeft; shardN.textContent = fmt(p.shardsLeft);
      el.classList.toggle('zero', p.shardsLeft === 0);
      el.classList.toggle('alarm', p.shardsLeft === 0);
    }
  });

  return {
    el,
    show() { el.classList.add('on'); },
    hide() { el.classList.remove('on'); homing.classList.remove('on'); },
    reset,
    popup,
    missionDone(m) {
      const t = h('div.mtoast', h('span.mt-ico', icon('check')), h('div', h('small', 'Mission erfüllt'), h('b', m.text)));
      t.addEventListener('animationend', (e) => { if (e.animationName === 'mtOut') t.remove(); });
      mtoasts.appendChild(t);
      setTimeout(() => t.isConnected && t.remove(), 4200);
    },
    update(dt) {
      if (data) { apply(data); }
      ui.lastHud = data;
      if (zoneTimer > 0 && (zoneTimer -= dt) <= 0) zoneBanner.classList.remove('on');
      if (bossWarnT > 0 && (bossWarnT -= dt) <= 0) bossWarn.classList.remove('on');
      if (bossHideT > 0 && (bossHideT -= dt) <= 0) { bossBar.classList.remove('on'); el.classList.remove('boss'); }
      if (qteHideT > 0 && (qteHideT -= dt) <= 0) { qte.classList.remove('on'); el.classList.remove('qte-on'); qteKey = ''; }
      if (cdT > 0 && (cdT -= dt) <= 0) { countdown.classList.remove('on'); el.classList.remove('cd-on'); }
      if (comboT > 0 && (comboT -= dt) <= 0 && shown.combo < 2) combo.classList.remove('on');
      const touch = ui.isTouch();
      if (touch !== lastTouch) {
        lastTouch = touch;
        homingT.textContent = touch ? 'TIPP!' : 'KLICK!';
        homingS.textContent = touch ? 'Homing-Angriff' : 'oder F / Enter';
      }
    },
  };
}
