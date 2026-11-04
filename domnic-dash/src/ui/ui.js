// Domnic Dash – UI: Menüs, HUD, Overlays. DOM-Overlay über dem Canvas.
// API: createUI(root, ctx) -> { update(dt) }   (siehe ARCHITECTURE.md)
import './style.css';
import { svgDefs } from './icons.js';
import { h, clear, fmt, icon, tween } from './dom.js';
import { moveFocus, primaryOf } from './nav.js';
import { setLogoMotion } from './logo.js';
import { createMeta } from '../meta/meta.js';
import { SKINS } from '../data/skins.js';

import { createMenuScreen } from './screens/menu.js';
import { createSkinsScreen } from './screens/skins.js';
import { createShopScreen } from './screens/shop.js';
import { createMissionsScreen } from './screens/missions.js';
import { createDailyScreen } from './screens/daily.js';
import { createAchievementsScreen } from './screens/achievements.js';
import { createLeaderboardScreen } from './screens/leaderboard.js';
import { createSettingsScreen } from './screens/settings.js';
import { createHelpScreen } from './screens/help.js';

import { createHUD } from './hud.js';
import { createToasts } from './overlays/toasts.js';
import { createConfirm } from './overlays/confirm.js';
import { createBoostsOverlay } from './overlays/boosts.js';
import { createPauseOverlay } from './overlays/pause.js';
import { createReviveOverlay } from './overlays/revive.js';
import { createResultsOverlay } from './overlays/results.js';

export function createUI(root, ctx) {
  const { bus, save, game, audio, input, pipeline } = ctx;
  const meta = createMeta({ bus, save });

  root.classList.add('dd-ui');
  clear(root);
  root.appendChild(svgDefs());

  const layerScreens = h('div.l-screens');
  const layerHud = h('div.l-hud');
  const layerOverlays = h('div.l-overlays');
  const layerToasts = h('div.l-toasts');
  const fpsEl = h('div.fps');
  root.append(layerScreens, layerHud, layerOverlays, layerToasts, fpsEl);

  let lastSfx = { name: '', t: 0 };
  let touchSeen = false;
  let coarse = false;
  try { coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch { coarse = false; }
  const ui = {
    ctx, meta, bus, save, game, root,
    thumbs: new Map(),
    mode: 'menu',            // 'menu' | 'run' | 'results'
    lastHud: null,
    kbdNav: false,
    sfx(name, opts) {
      const now = performance.now();
      if (name === lastSfx.name && now - lastSfx.t < 45) return;
      lastSfx = { name, t: now };
      try { audio && audio.sfx && audio.sfx(name, opts); } catch { /* Audio optional */ }
    },
    isTouch() {
      const m = save.data.settings.touchButtons;
      if (m === 'on') return true;
      if (m === 'off') return false;
      return !!(input && input.state && input.state.touchUsed) || touchSeen || coarse;
    },
    setting(key, value) {
      save.setSetting(key, value);
      applySettings(key);
    },
    show, back, play, startRun, goMenu,
    openOverlay, closeOverlay, isOpen: (o) => overlayStack.includes(o),
    toast: (o) => toasts.show(o),
    confirm: (o) => confirmDlg.ask(o),
    refreshAll,
    currencyBar,
  };

  // ---------------------------------------------------------------- Währungsanzeigen
  const curRegistry = new Set();
  const curShown = { shards: save.data.shards, prisms: save.data.prisms };
  function currencyBar(extra = null) {
    const mk = (c) => {
      const n = h('span.money-n', fmt(save.data[c]));
      const el = h('div.cur.cur-' + c, { title: c === 'shards' ? 'Splitter' : 'Prismen' }, h('span.cur-ico', icon(c === 'shards' ? 'shard' : 'prism')), n);
      curRegistry.add({ c, n, el });
      return el;
    };
    return h('div.curbar', mk('shards'), mk('prisms'), extra);
  }
  const curTweens = {};
  function updateCurrencies() {
    for (const c of ['shards', 'prisms']) {
      const to = save.data[c];
      const from = curShown[c];
      if (from === to) continue;
      curTweens[c]?.();
      curShown[c] = to;
      const els = [...curRegistry].filter((r) => r.c === c && r.el.isConnected);
      for (const r of els) {
        r.el.classList.remove('up', 'down');
        void r.el.offsetWidth;
        r.el.classList.add(to > from ? 'up' : 'down');
      }
      curTweens[c] = tween(650, (k) => { const v = from + (to - from) * k; for (const r of els) r.n.textContent = fmt(v); });
    }
  }

  // ---------------------------------------------------------------- Bildschirme
  const screens = {
    menu: createMenuScreen(ui),
    skins: createSkinsScreen(ui),
    shop: createShopScreen(ui),
    missions: createMissionsScreen(ui),
    daily: createDailyScreen(ui),
    achievements: createAchievementsScreen(ui),
    leaderboard: createLeaderboardScreen(ui),
    settings: createSettingsScreen(ui),
    help: createHelpScreen(ui),
  };
  for (const s of Object.values(screens)) { s.el.classList.add('screen'); layerScreens.appendChild(s.el); }
  ui.screens = screens;
  let current = null;
  let stack = [];

  function show(name, params) {
    const next = screens[name];
    if (!next) return;
    if (ui.mode !== 'menu') { ui.mode = 'menu'; root.classList.add('mode-menu'); root.classList.remove('mode-run', 'mode-results'); }
    layerScreens.classList.add('on');
    if (name === 'menu') stack = ['menu'];
    else { const i = stack.indexOf(name); if (i >= 0) stack.length = i + 1; else stack.push(name); }
    if (current === next) { next.enter && next.enter(params); return; }
    if (current) { current.leave && current.leave(); current.el.classList.remove('active'); }
    if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
    current = next;
    next.el.classList.add('active');
    next.enter && next.enter(params);
    try { game.setMenuView && game.setMenuView(next.view || 'other'); } catch (e) { console.warn(e); }
    if (name !== 'menu') ui.sfx('uiOpen');
    if (ui.kbdNav) requestAnimationFrame(() => { const p = primaryOf(next.el); if (p) p.focus({ preventScroll: true }); });
  }
  function back() {
    if (current && current.back && current.back()) return;
    if (stack.length > 1) { stack.pop(); show(stack[stack.length - 1]); }
    else if (current !== screens.menu) show('menu');
  }
  function hideScreens() {
    if (current) { current.leave && current.leave(); current.el.classList.remove('active'); current = null; }
    layerScreens.classList.remove('on');
  }
  function goMenu(screen = 'menu') {
    for (const o of [...overlayStack]) closeOverlay(o);
    hud.hide();
    ui.mode = 'menu';
    root.classList.add('mode-menu'); root.classList.remove('mode-run', 'mode-results');
    show(screen);
  }

  // ---------------------------------------------------------------- Overlays
  const overlayStack = [];
  function openOverlay(o, params) {
    if (!o.el.isConnected) layerOverlays.appendChild(o.el);
    if (!overlayStack.includes(o)) overlayStack.push(o);
    o.el.classList.add('open');
    o.open && o.open(params);
    if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
    if (ui.kbdNav) requestAnimationFrame(() => { const p = primaryOf(o.el); if (p) p.focus({ preventScroll: true }); });
  }
  function closeOverlay(o) {
    const i = overlayStack.indexOf(o);
    if (i < 0) return;
    overlayStack.splice(i, 1);
    o.el.classList.remove('open');
    o.close && o.close();
    if (document.activeElement && o.el.contains(document.activeElement)) document.activeElement.blur();
  }

  const hud = createHUD(ui);
  layerHud.appendChild(hud.el);
  ui.hud = hud;
  const toasts = createToasts(ui);
  layerToasts.appendChild(toasts.el);
  const confirmDlg = createConfirm(ui);
  const overlays = {
    boosts: createBoostsOverlay(ui),
    pause: createPauseOverlay(ui),
    revive: createReviveOverlay(ui),
    results: createResultsOverlay(ui),
    confirm: confirmDlg,
  };
  for (const o of Object.values(overlays)) { o.el.classList.add('overlay'); layerOverlays.appendChild(o.el); }
  ui.overlays = overlays;

  // ---------------------------------------------------------------- Lauf starten
  function play() {
    const c = save.data.consumables || {};
    if ((c.headStart || 0) + (c.shield || 0) + (c.scoreBoost || 0) > 0) openOverlay(overlays.boosts);
    else startRun({});
  }
  function startRun(selection = {}) {
    const boosts = meta.shop.consumeBoosts(selection);
    for (const o of [...overlayStack]) closeOverlay(o);
    hideScreens();
    ui.mode = 'run';
    root.classList.add('mode-run'); root.classList.remove('mode-menu', 'mode-results');
    hud.reset();
    hud.show();
    try { game.setSkin && game.setSkin(save.data.equippedSkin); } catch { /* egal */ }
    try { game.startRun({ boosts }); } catch (e) { console.error('[ui] startRun', e); }
  }

  // ---------------------------------------------------------------- Spielzustand
  let lastState = null;
  let frameState = game.state;
  let reviveOffer = null;
  function syncState(s) {
    if (s === lastState) return;
    const prev = lastState;
    lastState = s;
    switch (s) {
      case 'menu':
        hud.hide();
        closeOverlay(overlays.pause); closeOverlay(overlays.revive); closeOverlay(overlays.boosts);
        if (!ui.isOpen(overlays.results)) goMenu(prev === null ? 'menu' : (current && current !== screens.menu ? stack[stack.length - 1] : 'menu'));
        break;
      case 'countdown':
      case 'run':
        closeOverlay(overlays.pause); closeOverlay(overlays.revive); closeOverlay(overlays.results); closeOverlay(overlays.boosts);
        if (ui.mode !== 'run') {
          hideScreens(); ui.mode = 'run';
          root.classList.add('mode-run'); root.classList.remove('mode-menu', 'mode-results');
          if (prev === 'menu' || prev === 'gameover' || prev === null) hud.reset();
        }
        hud.show();
        break;
      case 'paused':
        hud.show();
        closeOverlay(overlays.revive);
        openOverlay(overlays.pause);
        break;
      case 'reviveOffer':
        hud.show();
        closeOverlay(overlays.pause);
        if (!ui.isOpen(overlays.revive)) openOverlay(overlays.revive, reviveOffer || { cost: 1, currency: 'prisms', timeout: 5, canAfford: save.data.prisms > 0 });
        break;
      case 'gameover':
        closeOverlay(overlays.pause); closeOverlay(overlays.revive);
        break;
      default: break;
    }
  }
  bus.on('game:state', (p) => syncState(p && p.state));
  bus.on('reviveOffer', (p) => { reviveOffer = p; closeOverlay(overlays.pause); openOverlay(overlays.revive, p); });
  bus.on('run:end', (p) => {
    hud.hide();
    closeOverlay(overlays.pause); closeOverlay(overlays.revive);
    if (quitting) { quitting = false; return; }
    ui.mode = 'results';
    root.classList.remove('mode-run', 'mode-menu');
    root.classList.add('mode-results');
    openOverlay(overlays.results, p || {});
  });
  let quitting = false;
  ui.quitToMenu = () => {
    quitting = true;
    setTimeout(() => { quitting = false; }, 400);
    try { game.quitToMenu(); } catch (e) { console.error(e); }
    goMenu('menu');
  };

  // Pause/Weiter über Eingabe (Esc/P/Gamepad-Start/Fokusverlust). GAMEPLAY darf das selbst tun –
  // die UI greift nur ein, wenn sich der Zustand danach nicht geändert hat (idempotent).
  bus.on('input', (p) => {
    if (!p) return;
    const a = p.action;
    if (a === 'pause' || a === 'blur') {
      const was = frameState;
      // Liegt ein anderes Overlay (z. B. Bestätigung) über der Pause, schließt Esc nur dieses.
      const covered = overlayStack.length > 0 && overlayStack[overlayStack.length - 1] !== overlays.pause;
      setTimeout(() => {
        const s = game.state;
        if ((was === 'run' || was === 'countdown') && s === was) { try { game.pause(); } catch { /* egal */ } }
        else if (a === 'pause' && was === 'paused' && s === 'paused' && !covered) { try { game.resume(); } catch { /* egal */ } }
        if (game.state !== lastState) syncState(game.state);
      }, 0);
    } else if (a === 'confirm' || a === 'back') {
      const layer = topLayer();
      if (layer) { if (a === 'confirm') activate(layer); else layerBack(layer); }
    }
  });

  // ---------------------------------------------------------------- Tastatur
  function topLayer() {
    if (overlayStack.length) {
      const o = overlayStack[overlayStack.length - 1];
      return { el: o.el, back: o.back, primary: o.primary, onKey: o.onKey, overlay: o };
    }
    if (ui.mode === 'menu' && current) return { el: current.el, back: () => back(), primary: current.primary, onKey: current.onKey };
    return null;
  }
  function layerBack(layer) { if (layer.back) layer.back(); }
  function activate(layer) {
    const a = document.activeElement;
    if (ui.kbdNav && a && layer.el.contains(a) && a.matches('button, [data-nav]')) { a.click(); return; }
    if (layer.primary) { layer.primary(); return; }
    const p = primaryOf(layer.el);
    if (p) p.click();
  }
  const DIRS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    const isText = t && t.tagName === 'INPUT' && t.type === 'text';
    if (isText) {
      if (e.key === 'Enter' || e.key === 'Escape') { t.blur(); e.preventDefault(); e.stopPropagation(); }
      return;
    }
    const layer = topLayer();
    if (!layer) return;
    if (layer.onKey && layer.onKey(e)) { e.preventDefault(); return; }
    if (e.repeat && (e.code === 'Enter' || e.code === 'Escape')) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); activate(layer); return; }
    if (e.code === 'Escape') { e.preventDefault(); if (!(layer.overlay === overlays.pause)) layerBack(layer); return; }
    if (e.code === 'Space') {
      const a = document.activeElement;
      if (a && layer.el.contains(a) && a.matches('button, [data-nav]')) { e.preventDefault(); a.click(); }
      return;
    }
    if (e.code === 'Tab') { setKbd(true); return; }
    const dir = DIRS[e.code];
    if (dir) {
      const a = document.activeElement;
      if (a && a.tagName === 'INPUT' && a.type === 'range' && (dir === 'left' || dir === 'right')) return;
      e.preventDefault();
      setKbd(true);
      moveFocus(layer.el, dir);
    }
  });
  function setKbd(on) {
    if (ui.kbdNav === on) return;
    ui.kbdNav = on;
    root.classList.toggle('kbdnav', on);
  }

  // ---------------------------------------------------------------- Zeiger / Touch / Sounds
  window.addEventListener('pointerdown', (e) => {
    setKbd(false);
    if (e.pointerType === 'touch' && !touchSeen) { touchSeen = true; applySettings('touch'); }
  }, true);
  let lastHover = null;
  root.addEventListener('pointerover', (e) => {
    const b = e.target.closest && e.target.closest('button:not([disabled]), [data-hover]');
    if (b && b !== lastHover && e.pointerType === 'mouse') ui.sfx('uiHover', { volume: 0.5 });
    lastHover = b;
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (!b || b.disabled) return;
    const s = b.dataset.sfx;
    if (s === 'none') return;
    ui.sfx(s || 'uiClick');
  });
  // Klick auf Buttons darf den Fokus nicht "kleben" lassen (Enter soll dann die Primär-Aktion sein)
  root.addEventListener('pointerup', () => {
    const a = document.activeElement;
    if (a && a.tagName === 'BUTTON' && root.contains(a) && !ui.kbdNav) setTimeout(() => a.blur(), 0);
  });

  // ---------------------------------------------------------------- Einstellungen
  function applySettings(key) {
    const st = save.data.settings;
    root.classList.toggle('reduced', !!st.reducedMotion);
    root.classList.toggle('touch', ui.isTouch());
    root.classList.toggle('show-fps', !!st.showFps);
    setLogoMotion(root, !st.reducedMotion);
    if (key === 'quality') { try { pipeline && pipeline.setQuality && pipeline.setQuality(st.quality); } catch (e) { console.warn(e); } }
    if (key === 'musicVolume' || key === 'sfxVolume') { try { audio && audio.setVolumes && audio.setVolumes(st.musicVolume, st.sfxVolume); } catch (e) { console.warn(e); } }
  }
  ui.applySettings = applySettings;

  // ---------------------------------------------------------------- Meta-Ereignisse
  bus.on('save:changed', (p) => {
    const key = p && p.key;
    if (key === 'shards' || key === 'prisms' || key === '*') updateCurrencies();
    if (key === '*') { applySettings('quality'); applySettings('musicVolume'); }
    scheduleRefresh();
  });
  bus.on('mission:complete', (p) => {
    const m = p && p.mission;
    if (!m) return;
    if (ui.mode === 'run') { hud.missionDone(m); ui.sfx('missionComplete'); }
    else if (!p.skipped && ui.mode !== 'results') { ui.sfx('missionComplete'); toasts.show({ kind: 'mission', icon: 'check', title: 'Mission erfüllt!', text: m.text }); }
    scheduleRefresh();
  });
  bus.on('rank:up', (p) => {
    if (ui.mode !== 'menu' || (meta.stats.run && meta.stats.run.active)) return; // Ergebnis-Screen zeigt es
    ui.sfx('rankUp');
    toasts.show({ kind: 'rank', icon: 'rank', title: `Rang ${p.rank} erreicht!`, text: `Punkte-Multiplikator jetzt ×${p.rank}`, items: [{ type: 'prisms', n: p.reward.prisms }, { type: 'shards', n: p.reward.shards }] });
    scheduleRefresh();
  });
  bus.on('achievement', (p) => {
    ui.sfx('reward');
    toasts.show({ kind: 'achievement', icon: 'trophy', title: 'Erfolg freigeschaltet!', text: p.name, sub: 'Belohnung unter „Erfolge“ abholen' });
    scheduleRefresh();
  });

  let refreshQueued = false;
  function scheduleRefresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(() => { refreshQueued = false; refreshAll(); });
  }
  function refreshAll() {
    if (current && current.refresh) current.refresh();
    if (current !== screens.menu && screens.menu.refresh) screens.menu.refreshBadges && screens.menu.refreshBadges();
    for (const o of overlayStack) o.refresh && o.refresh();
  }

  // ---------------------------------------------------------------- Vorschaubilder der Kugeln
  ui.loadThumbs = async () => {
    if (ui._thumbsLoading) return ui._thumbsLoading;
    ui._thumbsLoading = (async () => {
      try {
        if (!ctx.art || !ctx.art.renderSkinThumbnails || !pipeline || !pipeline.renderer) return;
        const map = await ctx.art.renderSkinThumbnails(pipeline.renderer, SKINS.map((s) => s.id), 256);
        if (map && map.size) { ui.thumbs = map; refreshAll(); }
      } catch (e) { console.warn('[ui] Vorschaubilder nicht verfügbar:', e); }
    })();
    return ui._thumbsLoading;
  };
  setTimeout(() => ui.loadThumbs(), 1500);

  // ---------------------------------------------------------------- Start
  applySettings();
  root.classList.add('mode-menu');
  syncState(game.state || 'menu');
  if (!current && ui.mode === 'menu') show('menu');

  // Vollbild-Status für Einstellungen
  document.addEventListener('fullscreenchange', () => scheduleRefresh());

  let fpsT = 0;
  return {
    ui, meta,
    update(dt) {
      if (game.state !== lastState) syncState(game.state);
      frameState = game.state;
      hud.update(dt);
      for (const o of overlayStack) o.update && o.update(dt);
      if (current && current.update) current.update(dt);
      toasts.update(dt);
      if (save.data.settings.showFps) {
        fpsT -= dt;
        if (fpsT <= 0) {
          fpsT = 0.25;
          const st = pipeline && pipeline.stats || {};
          fpsEl.textContent = `${st.fps ?? '–'} FPS` + (st.drawCalls ? ` · ${st.drawCalls} DC` : '');
        }
      }
      const tc = ui.isTouch();
      if (tc !== root.classList.contains('touch')) root.classList.toggle('touch', tc);
    },
  };
}
