// OpenHarness-Oberfläche (gemeinsam für Desktop, lokalen Server und Artefakt).
import { connectHost } from './host.js';
import { mdToHtml } from './shared/md.js';
import hljs from './vendor/hljs.js';
import { FONTS, applyFont, DEFAULT_FONT, stack as fontStack } from './fonts.js';
import * as Art from './artifacts.js';
import { showToast } from './toast1.js';
import { saveFile } from './save.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const modKey = e => isMac ? e.metaKey : e.ctrlKey;
const keyText = s => isMac ? s.replace(/(Strg|ctrl)[ +]?/g, '⌘').replace(/(Umschalt|shift)[ +]?/g, '⇧') : s;
if (isMac) { document.querySelectorAll('[title*="Strg+"],[title*="Umschalt+"]').forEach(e => { e.title = keyText(e.title); }); document.querySelectorAll('.newchat kbd,.cmeta .keys b').forEach(e => { e.textContent = keyText(e.textContent); }); }
const I = {
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  retry: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  file: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12z"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6z"/></svg>',
  speak: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
};

// ---------- Einstellungen der Oberfläche (dauerhaft) ----------
const PREFS_KEY = 'oh:prefs';
const prefs = Object.assign({ fontUi: DEFAULT_FONT, fontChat: DEFAULT_FONT, fontCode: DEFAULT_FONT, workMode: 'chat', scale: 100, accent: '', theme: 'dark', glass: 'glass', name: '', provider: null, model: null }, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'));
const savePrefs = p => { Object.assign(prefs, p); localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); applyPrefs(); if (S?.info) updateChips(); };
const fitNarrow = () => { const w = innerWidth / (Math.max(40, Math.min(300, +prefs.scale || 100)) / 100); document.documentElement.classList.toggle('narrow', w <= 820); document.documentElement.classList.toggle('narrow2', w <= 900); };
addEventListener('resize', () => fitNarrow());
const ACCENTS = [['#9fd630', 'Limette'], ['#4c8dff', 'Blau'], ['#2dd4bf', 'Türkis'], ['#a78bfa', 'Violett'], ['#f472b6', 'Rosa'], ['#fb923c', 'Orange'], ['#facc15', 'Gelb'], ['#f87171', 'Rot'], ['#cfd3d8', 'Silber']];
const SCALES = [[50, 'Winzig'], [70, 'Sehr klein'], [85, 'Klein'], [100, 'Normal'], [125, 'Groß'], [160, 'Sehr groß'], [200, 'Riesig']];
const lumOf = hex => { const n = parseInt(hex.slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
function applyPrefs() {
  const r = document.documentElement;
  if (prefs.size) { prefs.scale = { s: 85, m: 100, l: 125, xl: 160 }[prefs.size] || 100; delete prefs.size; localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); }
  r.dataset.size = 'm';
  const sc = Math.max(40, Math.min(300, +prefs.scale || 100)); r.style.zoom = sc === 100 ? '' : String(sc / 100); r.style.setProperty('--ui-scale', String(sc / 100)); fitNarrow(); applyFont({ ui: prefs.fontUi, chat: prefs.fontChat, code: prefs.fontCode });
  r.dataset.theme = prefs.theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : prefs.theme;
  if (/^#[0-9a-f]{6}$/i.test(prefs.accent || '')) { r.style.setProperty('--lime', prefs.accent); r.style.setProperty('--lime-ink', lumOf(prefs.accent) > .35 ? '#0b0f02' : '#ffffff'); }
  else { r.style.removeProperty('--lime'); r.style.removeProperty('--lime-ink'); }
  r.classList.toggle('solid', prefs.glass === 'solid');
  r.classList.toggle('lens', prefs.glass === 'lens');
}
applyPrefs();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyPrefs);

// ---------- Zustand ----------
const S = { host: null, info: null, sessions: [], cur: null, run: null, running: false, atts: [], models: {}, filter: '', projectFilter: null, usage: { in: 0, out: 0 } };
const drafts = JSON.parse(sessionStorage.getItem('oh:drafts') || '{}');

function toast(msg, ms = 4000, meta = 'Hinweis') { showToast(msg, { ms, meta }); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { const ta = h('<textarea style="position:fixed;opacity:0"></textarea>'); ta.value = text; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; }
}
function flash(btn, label = 'Kopiert') { const old = btn.innerHTML; btn.innerHTML = I.check + `<span>${label}</span>`; btn.classList.add('ok'); setTimeout(() => { btn.innerHTML = old; btn.classList.remove('ok'); }, 1500); }

// ---------- Markdown mit Kopierboxen ----------
function renderMd(text, streaming = false) {
  return mdToHtml(text, {
    codeBlock: (code, lang, closed) => {
      let html;
      const l = (lang || '').toLowerCase();
      try { html = l && hljs.getLanguage(l) ? hljs.highlight(code, { language: l, ignoreIllegals: true }).value : (code.length < 20000 ? hljs.highlightAuto(code).value : esc(code)); } catch { html = esc(code); }
      const shown = l || (code ? 'text' : '');
      return `<div class="code${streaming && !closed ? ' open-end' : ''}"><div class="ch"><span class="lang">${esc(shown)}</span><button type="button" data-copy-code>${I.copy}<span>Kopieren</span></button></div><pre><code class="hljs">${html}</code></pre></div>`;
    },
  });
}
document.addEventListener('pointerdown', e => { if (!e.target.closest('.ddm')) $$('.ddm[data-open]').forEach(x => x.removeAttribute('data-open')); });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy-code]'); if (!b) return;
  const code = b.closest('.code').querySelector('code').textContent;
  if (await copy(code)) flash(b);
});

// ---------- Willkommen ----------
const GREET = {
  chat: ['Was ist zu tun?', 'Lass uns loslegen.', 'Womit fangen wir an?', 'Was steht an?', 'Woran arbeiten wir?', 'Was darf es sein?', 'Was beschäftigt dich?', 'Frag einfach los.', 'Was soll ich für dich klären?', 'Bereit, wenn du es bist.'],
  code: ['Was ist zu tun?', 'Lass uns loslegen.', 'Was bauen wir?', 'Was soll passieren?', 'Welche Aufgabe ist dran?', 'Was ist kaputt?', 'Wo setzen wir an?', 'Auf ins Projekt.', 'Was kommt als Nächstes?', 'Zeig mir die Baustelle.'],
};
const GREET_SUB = {
  chat: ['Woran möchtest du heute arbeiten? Ich höre erst zu, schaue genau hin und sage dir ehrlich, was geht.', 'Frag, was dich beschäftigt. Ich schreibe Texte, suche im Netz, werte Dateien aus und rechne in Python.', 'Erzähl mir, was du vorhast. Ich kann Artefakte bauen, die du direkt weiterverwenden kannst.', 'Ein Gedanke, eine Datei, eine Frage: leg einfach los.', 'Lade etwas hoch oder beschreibe dein Problem. Ich sage dir offen, wenn ich etwas nicht weiß.', 'Gemeinsam sortieren wir das. Womit fangen wir an?'],
  code: ['Wir sind im Code-Modus. Ich lese zuerst das Projekt, bevor ich etwas ändere.', 'Beschreibe die Aufgabe. Ich plane, ändere Dateien mit deiner Freigabe und führe Befehle aus.', 'Zeig mir den Fehler oder das Ziel. Ich suche, teste und fasse zusammen, was ich getan habe.', 'Projekt offen, Werkzeuge bereit. Was soll passieren?'],
};
let greet = null;
const pick = a => a[Math.floor(Math.random() * a.length)];
function welcome() {
  const code = curMode() === 'code' && S.info?.features?.fs; const k = code ? 'code' : 'chat';
  greet ||= {}; if (!greet[k]) greet[k] = { t: pick(GREET[k]), s: Math.random(), s2: Math.random() };
  const g = greet[k]; $('#welcome').textContent = g.t;
  const proj = S.info?.settings?.root; const subs = GREET_SUB[k];
  $('#welcome-sub').textContent = code && proj ? `Projekt: ${proj.split(/[\\/]/).pop()}. ${subs[Math.floor(g.s * subs.length)]}` : subs[Math.floor(g.s2 * subs.length)];
}

// ---------- Seitenleiste ----------
function projects() {
  const list = new Set(JSON.parse(localStorage.getItem('oh:projects') || '[]'));
  if (S.info?.settings?.root) list.add(S.info.settings.root);
  for (const s of S.sessions) if (s.project) list.add(s.project);
  return [...list];
}
function renderRail() {
  const pr = projects(); const active = S.info?.settings?.root;
  $('#projects').innerHTML = pr.length ? pr.map(p => `<li class="${S.projectFilter === p ? 'on' : ''}"><button data-project="${esc(p)}" title="${esc(p)}">${I.folder}<span>${esc(p.split(/[\\/]/).filter(Boolean).pop() || p)}</span>${p === active ? '<small class="sub">aktiv</small>' : ''}</button></li>`).join('')
    : `<li class="empty-note">${S.info?.features?.fs ? 'Noch kein Projektordner.' : 'Projektordner gibt es in der Desktop-App und am lokalen Server.'}</li>`;
  const q = S.filter.toLowerCase();
  const items = S.sessions.filter(s => (!q || (s.title || '').toLowerCase().includes(q)) && (!S.projectFilter || s.project === S.projectFilter));
  $('#chats').innerHTML = items.length ? items.map(s => `<li class="${S.cur?.id === s.id ? 'on' : ''}"><button data-session="${s.id}" title="${esc(s.title)}"><span>${esc(s.title || 'Neuer Chat')}</span></button><button class="ib more" data-more="${s.id}" aria-label="Chat-Aktionen">${I.dots}</button></li>`).join('')
    : `<li class="empty-note">${q ? 'Keine Treffer.' : 'Noch keine Chats.'}</li>`;
}
$('#projects').addEventListener('click', async e => {
  const b = e.target.closest('[data-project]'); if (!b) return;
  const p = b.dataset.project;
  S.projectFilter = S.projectFilter === p ? null : p;
  if (S.projectFilter && S.info.settings.root !== p) { try { S.info.settings = await S.host.saveSettings({ root: p }); } catch (err) { toast(err.message); } }
  renderRail(); updateChips(); welcome();
});
$('#chats').addEventListener('click', async e => {
  const m = e.target.closest('[data-more]');
  if (m) return chatMenu(m, m.dataset.more);
  const b = e.target.closest('[data-session]'); if (b) openSession(b.dataset.session);
});
$('#search').addEventListener('input', e => { S.filter = e.target.value; renderRail(); });
$('#add-project').addEventListener('click', addProject);
async function addProject() {
  if (!S.info.features.fs) return toast('Projektordner gibt es in der Desktop-App und am lokalen Server (npm run web).');
  let p;
  if (S.host.pickFolder) p = await S.host.pickFolder();
  else p = await promptDialog('Projektordner', 'Absoluter Pfad des Ordners auf diesem Rechner', S.info.settings.root || '');
  if (!p) return;
  try { S.info.settings = await S.host.saveSettings({ root: p }); }
  catch (e) { return toast(e.message); }
  const list = new Set(JSON.parse(localStorage.getItem('oh:projects') || '[]')); list.add(p); localStorage.setItem('oh:projects', JSON.stringify([...list]));
  S.projectFilter = p; renderRail(); updateChips(); welcome(); toast('Projekt aktiv: ' + p);
}
function chatMenu(btn, id) {
  popover(btn, [
    { label: 'Umbenennen', run: async () => { const s = S.sessions.find(x => x.id === id); const t = await promptDialog('Chat umbenennen', 'Titel', s?.title || ''); if (t) { await S.host.renameSession(id, t); if (S.cur?.id === id) { S.cur.title = t; $('#chat-title').textContent = t; } await loadSessions(); } } },
    { label: 'Als Markdown exportieren', run: async () => exportChat(await S.host.session(id)) },
    '-',
    { label: 'Löschen', danger: true, run: async () => { if (!await confirmDialog('Chat löschen?', 'Der Verlauf wird entfernt. Dateien im Projekt bleiben unverändert.')) return; await S.host.deleteSession(id); if (S.cur?.id === id) newChat(); await loadSessions(); } },
  ]);
}
function exportChat(s) {
  const md = [`# ${s.title}`, ''];
  for (const m of s.messages) {
    if (m.role === 'user' && m.content.every(b => b.type === 'tool_result')) continue;
    md.push(m.role === 'user' ? '## Du' : `## OpenHarness (${m.model || ''})`);
    for (const b of m.content) { if (b.type === 'text' && !b.attachment) md.push(b.text); if (b.type === 'tool_use') md.push('`' + b.name + '` ' + '```json\n' + JSON.stringify(b.input, null, 2) + '\n```'); }
    md.push('');
  }
  saveFile((s.title || 'chat').replace(/[\\/:*?"<>|]+/g, '_') + '.md', new Blob([md.join('\n')], { type: 'text/markdown' })).catch(e => toast(e.message));
}
$('#rail-toggle').addEventListener('click', () => toggleRail());
$('#rail-open').addEventListener('click', () => toggleRail(false));
function toggleRail(hide = !document.body.classList.contains('rail-hidden')) { document.body.classList.toggle('rail-hidden', hide); localStorage.setItem('oh:rail', hide ? '1' : ''); }
if (localStorage.getItem('oh:rail') || document.documentElement.classList.contains('narrow')) document.body.classList.add('rail-hidden');

// ---------- Popover & Dialoge ----------
let openPop = null;
function closePop() { openPop?.remove(); openPop = null; }
function popover(anchor, items, { search = false, width } = {}) {
  closePop();
  const el = h('<div class="pop" role="menu"></div>'); if (width) el.style.width = width + 'px';
  const draw = (q = '') => {
    el.querySelectorAll(':scope>:not(input)').forEach(n => n.remove());
    const ql = q.toLowerCase();
    let shown = 0;
    for (const it of items) {
      if (it === '-') { if (!q) el.append(h('<div class="sep"></div>')); continue; }
      if (it.header) { if (!q) el.append(h(`<h5>${esc(it.header)}</h5>`)); continue; }
      if (it.note) { el.append(h(`<div class="empty-note">${esc(it.note)}</div>`)); continue; }
      if (q && !(`${it.label} ${it.desc || ''}`).toLowerCase().includes(ql)) continue;
      const b = h(`<button role="menuitem" class="${it.on ? 'on' : ''}"${it.danger ? ' style="color:var(--danger)"' : ''}><span style="flex:1;min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.label)}</span>${it.desc ? `<span class="d">${esc(it.desc)}</span>` : ''}</span><svg class="ck" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>`);
      b.onclick = () => { closePop(); it.run?.(); };
      el.append(b); shown++;
    }
    if (q && !shown) el.append(h('<div class="empty-note">Keine Treffer.</div>'));
  };
  if (search) { const inp = h('<input placeholder="Suchen …" aria-label="Suchen">'); el.append(inp); inp.oninput = () => draw(inp.value); setTimeout(() => inp.focus(), 0); inp.onkeydown = e => { if (e.key === 'Enter') el.querySelector('button')?.click(); }; }
  draw();
  document.body.append(el); openPop = el;
  const r = anchor.getBoundingClientRect(); const w = el.offsetWidth, hh = el.offsetHeight;
  let x = Math.min(r.right - w, innerWidth - w - 10); x = Math.max(10, x);
  let y = r.bottom + 6; if (y + hh > innerHeight - 10) y = Math.max(10, r.top - hh - 6);
  el.style.left = x + 'px'; el.style.top = y + 'px';
  if (!search) el.querySelector('button')?.focus();
}
document.addEventListener('pointerdown', e => { if (openPop && !openPop.contains(e.target) && !e.target.closest('.chip,.ib,[data-more]')) closePop(); });
function modal(inner, { onClose } = {}) {
  const sc = h('<div class="scrim"></div>'); sc.append(inner); $('#layer').append(sc);
  const close = v => { sc.remove(); onClose?.(v); };
  sc.addEventListener('pointerdown', e => { if (e.target === sc) close(); });
  sc.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  return { el: sc, close };
}
function promptDialog(title, label, value = '') {
  return new Promise(res => {
    const box = h(`<form class="pop" style="position:static;width:min(480px,92vw);padding:18px;display:flex;flex-direction:column;gap:10px"><h3 style="margin:0">${esc(title)}</h3><label style="display:flex;flex-direction:column;gap:6px;color:var(--mute)">${esc(label)}<input class="field" style="width:100%;margin:0"></label><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn" data-c>Abbrechen</button><button class="btn pri">OK</button></div></form>`);
    const inp = box.querySelector('input'); inp.value = value;
    const m = modal(box, { onClose: v => res(v ?? null) });
    box.querySelector('[data-c]').onclick = () => m.close(null);
    box.onsubmit = e => { e.preventDefault(); m.close(inp.value.trim() || null); };
    setTimeout(() => { inp.focus(); inp.select(); }, 0);
  });
}
function confirmDialog(title, text, ok = 'Löschen') {
  return new Promise(res => {
    const box = h(`<div class="pop" style="position:static;width:min(420px,92vw);padding:18px;display:flex;flex-direction:column;gap:10px"><h3 style="margin:0">${esc(title)}</h3><p style="margin:0;color:var(--mute)">${esc(text)}</p><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-c>Abbrechen</button><button class="btn danger" data-o>${esc(ok)}</button></div></div>`);
    const m = modal(box, { onClose: v => res(!!v) });
    box.querySelector('[data-c]').onclick = () => m.close(false);
    box.querySelector('[data-o]').onclick = () => m.close(true);
    setTimeout(() => box.querySelector('[data-o]').focus(), 0);
  });
}

// ---------- Kopfzeile: Modell, Projekt, Freigabe ----------
const MODES = { ask: ['Nachfragen', 'Änderungen und Befehle nur nach Freigabe'], edits: ['Dateien automatisch', 'Dateiänderungen ohne Rückfrage, Befehle nach Freigabe'], plan: ['Nur planen', 'Lesen und planen, keine Änderungen'], full: ['Volle Freigabe', 'Alles im Projektordner ohne Rückfrage'] };
function updateChips() {
  const st = S.info?.settings || {};
  const fs = S.info?.features?.fs;
  $('#project-chip').innerHTML = `${I.folder}<span>${esc(st.root ? st.root.split(/[\\/]/).filter(Boolean).pop() : 'Kein Projekt')}</span>`;
  const code = curMode() === 'code' && fs;
  $('#project-chip').hidden = !code;
  $$('#mode-seg button').forEach(b => { b.classList.toggle('on', b.dataset.m === (code ? 'code' : 'chat')); if (b.dataset.m === 'code') b.disabled = !fs; });
  document.body.dataset.work = code ? 'code' : 'chat'; document.body.classList.toggle('nofs', !fs);
  const bl = $('.brandlogo'); if (bl) bl.src = code ? 'shared/brand/openharness-logo-rauschen.png' : 'shared/brand/openharness-logo-chat.png';
  if (code && st.root !== S._cmdRoot) { S._cmdRoot = st.root; loadCommands(); } else if (!code) S.commands = [];
  $('#perm-chip').innerHTML = `${I.shield}<span>${esc(MODES[st.permMode]?.[0] || 'Nachfragen')}</span>`;
  $('#perm-chip').hidden = !fs;
  $('#input').placeholder = '';
  const p = prefs.provider, m = prefs.model;
  const prov = S.info?.providers?.[p];
  $('#model-label').textContent = m ? `${shortModel(m)}` : 'Modell wählen';
  $('#model-chip').title = m ? `${prov?.label || p} · ${m}` : keyText('Modell wählen (Strg+M)');
  $('#model-chip').classList.toggle('nokey', !!(p && prov && !prov.hasKey));
  $('#cbar-hint').textContent = m ? `${prov?.label || p}${p !== 'local' && p !== 'claude' ? ' · Inhalte gehen an den Anbieter' : ''}` : '';
  updateSend();
}
const curMode = () => S.cur?.workMode || prefs.workMode || 'chat';
function setMode2(m, { silent } = {}) {
  if (m === 'code' && !S.info?.features?.fs) { if (!silent) toast('Der Code-Modus braucht die Desktop-App oder den lokalen Server (npm run web).'); return; }
  savePrefs({ workMode: m }); if (S.cur) S.cur.workMode = m;
  updateChips(); welcome(); if (!silent) toast(m === 'code' ? 'Code-Modus: Dateien, Befehle und Git im Projektordner.' : 'Chat-Modus: Websuche, Python, Artefakte, Gedächtnis.');
}
$('#mode-seg').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b && b.dataset.m !== curMode()) setMode2(b.dataset.m); });
const shortModel = id => String(id).replace(/^models\//, '');
$('#project-chip').addEventListener('click', e => {
  const pr = projects(); const cur = S.info.settings.root;
  popover(e.currentTarget, [{ header: 'Projektordner' }, ...pr.map(p => ({ label: p.split(/[\\/]/).filter(Boolean).pop(), desc: p, on: p === cur, run: async () => { S.info.settings = await S.host.saveSettings({ root: p }); updateChips(); renderRail(); welcome(); } })), '-', { label: 'Ordner wählen …', run: addProject }, ...(cur ? [{ label: 'Ohne Projekt arbeiten', run: async () => { S.info.settings = await S.host.saveSettings({ root: null }); updateChips(); renderRail(); welcome(); } }] : [])]);
});
$('#perm-chip').addEventListener('click', e => permMenu(e.currentTarget));
function permMenu(anchor) {
  popover(anchor, [{ header: 'Freigabemodus' }, ...Object.entries(MODES).map(([k, [l, d]]) => ({ label: l, desc: d, on: S.info.settings.permMode === k, run: () => setMode(k) }))]);
}
async function setMode(k) { S.info.settings = await S.host.saveSettings({ permMode: k }); updateChips(); toast('Freigabemodus: ' + MODES[k][0]); }
$('#model-chip').addEventListener('click', e => modelMenu(e.currentTarget));
async function modelMenu(anchor) {
  const provs = Object.entries(S.info.providers).filter(([, p]) => p.chat);
  const items = [];
  const withKey = provs.filter(([id, p]) => p.hasKey && (id !== 'local' || S.info.features.localModels));
  for (const [id, p] of withKey) {
    items.push({ header: p.label });
    let ms = S.models[id];
    if (!ms) { try { const r = await S.host.models(id); ms = S.models[id] = r.models || []; if (r.error) items.push({ note: r.error }); } catch (e) { items.push({ note: e.message }); ms = []; } }
    if (!ms.length && !items[items.length - 1].note) items.push({ note: id === 'local' ? 'Kein lokales Modell gestartet. Einstellungen › Lokale Modelle.' : 'Keine Modelle gefunden.' });
    for (const m of ms) items.push({ label: m.name && m.name !== m.id ? m.name : m.id, desc: [m.id !== m.name ? m.id : '', m.caps?.vision ? 'Bilder' : '', m.caps?.tools ? 'Werkzeuge' : ''].filter(Boolean).join(' · '), on: prefs.provider === id && prefs.model === m.id, run: () => { savePrefs({ provider: id, model: m.id }); updateChips(); $('#input').focus(); } });
  }
  const missing = provs.filter(([id, p]) => !p.hasKey && id !== 'local');
  if (missing.length) { items.push('-'); items.push({ label: 'Schlüssel hinzufügen …', desc: missing.map(([, p]) => p.label).join(', '), run: () => openSettings('keys') }); }
  if (!withKey.length) items.unshift({ note: 'Noch kein Anbieter verbunden.' });
  popover(anchor, items, { search: true, width: 340 });
}

// ---------- Verlauf darstellen ----------
const thread = $('#thread');
const cards = new Map(); // tool_use_id -> Karte
const amsgs = new Map(); // assistant msg id -> {el, text, think}
// Mitlaufen, bis die Person selbst hochscrollt (große Textblöcke dürfen das nicht abbrechen)
let follow = true, lastTop = 0;
$('#scroller').addEventListener('scroll', e => { const s = e.currentTarget; if (s.scrollHeight - s.scrollTop - s.clientHeight < 80) follow = true; else if (s.scrollTop < lastTop - 2) follow = false; lastTop = s.scrollTop; }, { passive: true });
function scrollEnd(force = false) {
  const sc = $('#scroller'); if (force) follow = true;
  if (follow) sc.scrollTop = sc.scrollHeight;
}
const MENU_GLYPH = '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h10M5 17h14"/></svg>';
function ddm(items, meta) {
  return `<div class="actions ddm"><div class="ddm-bar"><button type="button" class="ddm-trigger" aria-haspopup="menu" aria-expanded="false" aria-label="Aktionen">${MENU_GLYPH}</button><div class="ddm-reveal"><ul class="ddm-menu" role="menu">${items.replace(/<button /g, '<li role="none"><button role="menuitem" ').replace(/<\/button>/g, '</button></li>')}</ul></div></div>${meta ? '<span class="meta"></span>' : ''}</div>`;
}
function userEl(m) {
  const imgs = m.content.filter(b => b.type === 'image');
  const files = m.content.filter(b => b.type === 'text' && b.attachment);
  const text = m.content.filter(b => b.type === 'text' && !b.attachment).map(b => b.text).join('\n');
  const el = h(`<div class="msg user" data-id="${m.id}">
    ${imgs.length ? `<div class="imgs">${imgs.map(b => `<img alt="${esc(b.name || 'Bild')}" src="data:${b.mime};base64,${b.data}">`).join('')}</div>` : ''}
    ${files.map(b => `<div class="filechip">${I.file}${esc(b.attachment)}</div>`).join('')}
    ${text ? `<div class="bubble"></div>` : ''}
    ${ddm(`<button data-a="copy" title="Kopieren">${I.copy}<span>Kopieren</span></button><button data-a="rewind" title="Bis vor diese Nachricht zurücksetzen und bearbeiten">${I.undo}<span>Bearbeiten</span></button>`)}</div>`);
  if (text) el.querySelector('.bubble').textContent = text;
  el._text = text;
  return el;
}
function assistantEl(id) {
  const el = h(`<div class="msg assistant" data-id="${id}"><div class="body"></div>${ddm(`<button data-a="copy" title="Antwort kopieren">${I.copy}<span>Kopieren</span></button><button data-a="retry" title="Neu erzeugen">${I.retry}<span>Wiederholen</span></button>${S.info?.features?.tts ? `<button data-a="speak" title="Vorlesen">${I.speak}<span>Vorlesen</span></button>` : ''}`, true)}</div>`);
  const st = { el, body: el.querySelector('.body'), seg: null, segText: '', think: null, thinkText: '', text: '' };
  amsgs.set(id, st);
  return st;
}
function ensureSeg(st, kind) {
  if (kind === 'text') {
    if (!st.seg) { st.seg = h('<div class="md"></div>'); st.body.append(st.seg); st.segText = ''; }
    return st.seg;
  }
  if (kind === 'think') {
    if (!st.think) { st.think = h(`<details class="think"><summary>${I.chev}<span>Gedankengang</span></summary><div class="tk"></div></details>`); st.body.prepend(st.think); }
    return st.think;
  }
}
let raf = 0; const dirty = new Set();
function scheduleRender(st) { dirty.add(st); if (!raf) raf = requestAnimationFrame(() => { raf = 0; for (const s of dirty) if (s.seg) s.seg.innerHTML = renderMd(s.segText, true); dirty.clear(); scrollEnd(); }); }
function toolCard(b, st) {
  const arg = toolArg(b.name, b.input);
  const el = h(`<details class="tool run"><summary><span class="tn">${esc(b.name)}</span><span class="ta">${esc(arg)}</span><span class="st"><span class="sp"></span><span class="sl">läuft</span></span></summary><div class="tb"><div class="lbl">Eingabe</div><pre class="ti"></pre></div></details>`);
  el.querySelector('.ti').textContent = b.input ? JSON.stringify(b.input, null, 2) : '…';
  cards.set(b.id, el);
  (st?.body || thread).append(el);
  if (st) st.seg = null; // nachfolgender Text in neuem Abschnitt
  return el;
}
function toolArg(name, input = {}) {
  if (!input) return '';
  return input.path || input.command || input.pattern || input.url || input.name || input.message || input.query || Object.values(input).filter(v => typeof v === 'string')[0] || '';
}
function setCard(id, { status, label, text, diff, input }) {
  const el = cards.get(id); if (!el) return;
  if (input) { el.querySelector('.ti').textContent = JSON.stringify(input, null, 2); el.querySelector('.ta').textContent = toolArg(el.querySelector('.tn').textContent, input); }
  if (status) { el.classList.remove('run', 'ok', 'err', 'wait'); el.classList.add(status); el.querySelector('.st').innerHTML = (status === 'run' ? '<span class="sp"></span>' : status === 'ok' ? I.check : status === 'err' ? I.x : I.shield) + `<span class="sl">${esc(label || '')}</span>`; }
  const tb = el.querySelector('.tb');
  if (diff) { tb.querySelector('.dv')?.remove(); const d = h('<div class="dv"><div class="lbl">Diff</div></div>'); d.append(diffEl(diff)); tb.append(d); if (/^[+-][^+-]/m.test(diff)) el.open = true; }
  if (text != null && el.querySelector('.tn')?.textContent === 'artifact' && status === 'ok') { const id = /Artefakt (?:erstellt|aktualisiert): (a[0-9a-f]+)/.exec(text)?.[1]; if (id) { el._acard?.remove(); el._acard = Art.card(id); el.after(el._acard); } }
  if (text != null) { tb.querySelector('.tr')?.remove(); const r = h('<div class="tr"><div class="lbl">Ergebnis</div><pre></pre></div>'); r.querySelector('pre').textContent = text.length > 20000 ? text.slice(0, 20000) + '\n…' : text; tb.append(r); }
}
function diffEl(diff) {
  const d = h('<div class="diff"></div>');
  d.innerHTML = String(diff).split('\n').slice(0, 1500).map(l => `<div class="${l.startsWith('+++') || l.startsWith('---') ? 'f' : l.startsWith('@@') ? 'h' : l.startsWith('+') ? 'a' : l.startsWith('-') ? 'd' : ''}">${esc(l) || ' '}</div>`).join('');
  return d;
}
function finalizeAssistant(m) {
  let st = amsgs.get(m.id);
  if (!st) { st = assistantEl(m.id); thread.append(st.el); }
  st.el.classList.remove('streaming');
  // Neu aufbauen aus dem endgültigen Inhalt (Reihenfolge: Denken, Text, Werkzeuge)
  const keepCards = new Map([...cards].filter(([, c]) => st.body.contains(c)));
  st.body.innerHTML = ''; st.seg = null; st.think = null;
  let all = '';
  for (const b of m.content) {
    if (b.type === 'thinking' && b.thinking) { ensureSeg(st, 'think').querySelector('.tk').textContent += b.thinking; }
    else if (b.type === 'text' && b.text) { const seg = ensureSeg(st, 'text'); st.segText = (st.segText ? st.segText + '\n\n' : '') + b.text; seg.innerHTML = renderMd(st.segText); all += (all ? '\n\n' : '') + b.text; }
    else if (b.type === 'tool_use') { const c = keepCards.get(b.id); if (c) { st.body.append(c); if (c._acard) st.body.append(c._acard); st.seg = null; setCard(b.id, { input: b.input }); } else toolCard(b, st); }
  }
  st.text = all;
  st.el.classList.toggle('mid', m.content.some(b => b.type === 'tool_use'));
  const u = m.usage; st.el.querySelector('.meta').textContent = [shortModel(m.model || ''), u && (u.in || u.out) ? `${fmtTok(u.in)} → ${fmtTok(u.out)}` : ''].filter(Boolean).join(' · ');
  if (!all && !m.content.some(b => b.type === 'tool_use')) st.el.querySelector('.actions [data-a=copy]').hidden = true;
}
const fmtTok = n => n >= 1000 ? (n / 1000).toFixed(n >= 1e4 ? 0 : 1) + 'k' : String(n || 0);
function applyResults(m) {
  for (const b of m.content) if (b.type === 'tool_result') {
    const text = typeof b.content === 'string' ? b.content : b.content.filter(x => x.type === 'text').map(x => x.text).join('\n');
    setCard(b.tool_use_id, { status: b.is_error ? 'err' : 'ok', label: b.is_error ? 'Fehler' : 'fertig', text });
  }
}
function renderSession(s) {
  thread.innerHTML = ''; cards.clear(); amsgs.clear(); S.usage = { in: 0, out: 0 };
  for (const m of s.messages) {
    if (m.role === 'user') { if (m.content.every(b => b.type === 'tool_result')) applyResults(m); else thread.append(userEl(m)); }
    else { finalizeAssistant(m); S.usage.in += m.usage?.in || 0; S.usage.out += m.usage?.out || 0; }
  }
  if (s.todos?.length) renderTodos(s.todos);
  markLast(); meter();
  requestAnimationFrame(() => scrollEnd(true));
}
function markLast() { $$('.msg.last', thread).forEach(e => e.classList.remove('last')); const all = $$('.msg.assistant', thread); all.at(-1)?.classList.add('last'); $$('.msg.assistant [data-a=retry]', thread).forEach((b, i, a) => b.hidden = i !== a.length - 1); }
function meter() { const u = S.usage; $('#ctx-meter').textContent = u.in || u.out ? `${fmtTok(u.in)} ein · ${fmtTok(u.out)} aus` : ''; }

thread.addEventListener('click', async e => {
  const tr = e.target.closest('.ddm-trigger');
  if (tr) { const d = tr.closest('.ddm'); const open = !d.hasAttribute('data-open'); $$('.ddm[data-open]', thread).forEach(x => { x.removeAttribute('data-open'); x.querySelector('.ddm-trigger').setAttribute('aria-expanded', 'false'); }); if (open) { d.setAttribute('data-open', ''); tr.setAttribute('aria-expanded', 'true'); } return; }
  const it = e.target.closest('.ddm-menu button');
  if (it) { const r = it.getBoundingClientRect(), sp = document.createElement('span'); sp.className = 'splash'; const x = e.detail ? e.clientX - r.left : r.width / 2, y = e.detail ? e.clientY - r.top : r.height / 2, dd = 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)); sp.style.cssText = `left:${x}px;top:${y}px;width:${dd}px;height:${dd}px`; sp.addEventListener('animationend', () => sp.remove()); it.append(sp); }
  const b = e.target.closest('.actions [data-a]'); if (!b) return;
  const msg = b.closest('.msg'); const a = b.dataset.a;
  if (a === 'copy') { const t = msg.classList.contains('user') ? msg._text : amsgs.get(msg.dataset.id)?.text || msg.innerText; if (await copy(t || '')) flash(b); }
  if (a === 'retry') { if (!S.running) startRun({ retry: true }); }
  if (a === 'speak') speak(amsgs.get(msg.dataset.id)?.text || '');
  if (a === 'rewind') {
    if (S.running) return toast('Erst anhalten (Esc).');
    const hasFiles = S.info.features.fs;
    if (hasFiles && !await confirmDialog('Hierhin zurücksetzen?', 'Diese und alle späteren Nachrichten werden entfernt. Dateiänderungen, die OpenHarness danach gemacht hat, werden aus den Prüfpunkten wiederhergestellt. Der Text kommt zurück in die Eingabe.', 'Zurücksetzen')) return;
    const r = await S.host.rewind(S.cur.id, msg.dataset.id, true);
    S.cur = r.session; renderSession(S.cur);
    $('#input').value = msg._text || ''; autosize(); $('#input').focus();
    if (!S.cur.messages.length) setEmpty(true);
    if (r.restored?.length) toast(`${r.restored.length} Datei(en) wiederhergestellt`);
  }
});
async function speak(text) {
  try { const v = prefs.voice || (await S.host.voices()).voices?.[0]?.id; if (!v) return toast('Keine ElevenLabs-Stimme verfügbar.'); const blob = await S.host.tts(text.slice(0, 4000), v); new Audio(URL.createObjectURL(blob)).play(); }
  catch (e) { toast(e.message); }
}

// ---------- Eingabeleiste ----------
const input = $('#input');
function autosize() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, innerHeight / ((+prefs.scale || 100) / 100) * .4) + 'px'; updateSend(); }
function updateSend() { $('#send').disabled = !S.running && !(input.value.trim() || S.atts.length); }
input.addEventListener('input', () => { autosize(); drafts[S.cur?.id || 'neu'] = input.value; sessionStorage.setItem('oh:drafts', JSON.stringify(drafts)); });
input.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); }
  if (e.key === 'Tab' && e.shiftKey && S.info?.features?.fs) { e.preventDefault(); const ks = Object.keys(MODES); setMode(ks[(ks.indexOf(S.info.settings.permMode) + 1) % ks.length]); }
});
$('#composer').addEventListener('submit', e => { e.preventDefault(); if (S.running) stopRun(); else send(); });
$('#attach').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', e => { addFiles([...e.target.files]); e.target.value = ''; });
input.addEventListener('paste', e => { const fs = [...e.clipboardData.files]; if (fs.length) { e.preventDefault(); addFiles(fs); } });
let dragN = 0;
addEventListener('dragenter', e => { if (e.dataTransfer?.types.includes('Files')) { dragN++; $('#drop').hidden = false; } });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop').hidden = true; } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('#drop').hidden = true; addFiles([...e.dataTransfer.files]); });
async function addFiles(files) {
  for (const f of files) {
    try {
      if (f.type.startsWith('image/')) S.atts.push({ name: f.name || 'Bild.png', ...(await prepImage(f)) });
      else if (f.size > 2 << 20) toast(`${f.name}: größer als 2 MB, nicht angehängt.`);
      else { const text = await f.text(); if (/\u0000/.test(text.slice(0, 4000))) { toast(`${f.name}: Binärdatei, nicht angehängt.`); continue; } S.atts.push({ name: f.name, mime: f.type || 'text/plain', text }); }
    } catch (e) { toast(e.message); }
  }
  drawAtts(); input.focus();
}
async function prepImage(f) {
  const bmp = await createImageBitmap(f);
  const max = 2000; let { width: w, height: hh } = bmp;
  const keep = f.size < 3.5e6 && w <= max && hh <= max && /png|jpeg|gif|webp/.test(f.type);
  if (keep) { const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(f); }); return { mime: f.type, data, w, h: hh }; }
  const s = Math.min(1, max / Math.max(w, hh)); w = Math.round(w * s); hh = Math.round(hh * s);
  const c = new OffscreenCanvas(w, hh); c.getContext('2d').drawImage(bmp, 0, 0, w, hh);
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: .88 });
  const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(blob); });
  return { mime: 'image/jpeg', data, w, h: hh };
}
function drawAtts() {
  const X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';
  $('#atts').innerHTML = S.atts.map((a, i) => `<span class="acb-file">${a.data ? `<img alt="" src="data:${a.mime};base64,${a.data}">` : ''}${esc(a.name)}<button type="button" data-rm="${i}" aria-label="${esc(a.name)} entfernen">${X}</button></span>`).join('');
  updateSend();
}
$('#atts').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { S.atts.splice(+b.dataset.rm, 1); drawAtts(); input.focus(); } });

// Übergang: Eingabeleiste gleitet von der Mitte nach unten (dasselbe Element: Fokus, Entwurf und Anhänge bleiben)
// Begrüßung immer frei über der Eingabekarte halten, egal wie hoch diese gerade ist
const placeHero = () => { const c = $('#composer'), h = $('.hero'); if (!c || !h || !document.body.classList.contains('empty')) return; const t = c.offsetParent?.getBoundingClientRect() || { top: 0 }, k = (c.offsetHeight ? c.getBoundingClientRect().height / c.offsetHeight : 1) || 1, m = getComputedStyle(c).transform, ty = m && m !== 'none' ? new DOMMatrix(m).m42 : 0; const top = c.offsetTop + ty; if (top > 80 && h.offsetParent) h.style.bottom = Math.round(h.offsetParent.clientHeight - top + (h.offsetParent === c.offsetParent ? 0 : (h.offsetParent.getBoundingClientRect().top - t.top) / k) + 24) + 'px'; const free = top - 24 - 62, txt = ['#welcome', '#welcome-sub'].reduce((n, q) => n + ($(q)?.offsetHeight || 0), 10) + 18, px = Math.min(112, free - txt); h.style.setProperty('--mark-h', Math.max(0, px) + 'px'); h.classList.toggle('nomark', px < 44); };
new ResizeObserver(placeHero).observe($('#composer')); addEventListener('resize', placeHero);
function setEmpty(empty) {
  if (document.body.classList.contains('empty') === empty) return;
  const c = $('#composer');
  const r0 = c.getBoundingClientRect();
  const hadFocus = document.activeElement === input;
  document.body.classList.toggle('empty', empty);
  autosize(); placeHero();
  const r1 = c.getBoundingClientRect();
  const dy = r0.top - r1.top, sy = r0.height / r1.height;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && Math.abs(dy) > 2) {
    const base = getComputedStyle(c).transform === 'none' ? '' : getComputedStyle(c).transform;
    c.animate([{ transform: `${base} translateY(${dy}px)`, transformOrigin: 'top center' }, { transform: base || 'translateX(-50%)' }], { duration: 620, easing: 'cubic-bezier(.2,.9,.25,1.05)' });
  }
  void sy;
  if (hadFocus) input.focus({ preventScroll: true });
}

// ---------- Lauf ----------
const INIT_PROMPT = 'Lies das Projekt (Aufbau, Build-, Test- und Startbefehle, Konventionen) und lege im Projektordner eine Datei AGENTS.md an (oder ergänze sie), die einem künftigen Assistenten das Wichtigste knapp erklärt: Zweck, Verzeichnisse, Befehle, Stil- und Arbeitsregeln. Erfinde nichts, schreibe nur, was du im Projekt gefunden hast.';
const needCode = f => () => { if (curMode() !== 'code') return toast('Das geht nur im Code-Modus (/code).'); if (!S.info.settings.root) return toast('Bitte zuerst einen Projektordner wählen.'); f(); };
S.commands = [];
async function loadCommands() { try { S.commands = (await S.host.commands()).commands || []; } catch { S.commands = []; } }
const SLASH = {
  '/init': needCode(() => { if (!S.running) { if (!prefs.model) return modelMenu($('#model-chip')); startRun({ text: INIT_PROMPT }); } }),
  '/compact': () => { if (S.running) return toast('Erst anhalten (Esc).'); if (!S.cur?.messages?.length) return toast('Es gibt noch nichts zusammenzufassen.'); if (!prefs.model) return modelMenu($('#model-chip')); startRun({ compact: true }); },
  '/chat': () => setMode2('chat'), '/code': () => setMode2('code'), '/neu': () => newChat(), '/gedaechtnis': () => openSettings('memory'), '/gedächtnis': () => openSettings('memory'), '/einstellungen': () => openSettings(),
  '/artefakte': () => { const l = Art.list(); if (!l.length) return toast('In diesem Chat gibt es noch keine Artefakte.'); popover($('#send'), l.map(a => ({ label: a.title, desc: `${a.type} · Fassung ${a.versions.length}`, run: () => Art.open(a.id) }))); },
  '/hilfe': () => toast('/chat · /code · /neu · /artefakte · /gedaechtnis · /compact · /init (Code) · /einstellungen' + (S.commands.length ? ' · ' + S.commands.map(c => '/' + c.name).join(' ') : ''), 9000),
};
async function send() {
  const text = input.value.trim();
  if (!text && !S.atts.length) return;
  const sl = SLASH[text.toLowerCase()]; if (sl && !S.atts.length) { input.value = ''; autosize(); sl(); return; }
  const cm = /^\/([\w-]{1,40})(?:\s+([\s\S]*))?$/.exec(text); const cmd = cm && curMode() === 'code' && S.commands.find(c => c.name === cm[1]);
  if (cmd && prefs.model) { const t = cmd.template.includes('$ARGUMENTS') ? cmd.template.split('$ARGUMENTS').join(cm[2] || '') : cmd.template + (cm[2] ? '\n\n' + cm[2] : ''); return startRun({ text: t }, () => { input.value = ''; autosize(); }); }
  if (!prefs.model) { toast('Bitte zuerst ein Modell wählen.'); return modelMenu($('#model-chip')); }
  const prov = S.info.providers[prefs.provider];
  if (prov && !prov.hasKey) { toast(`Für ${prov.label} fehlt ein Schlüssel.`); return openSettings('keys'); }
  const atts = S.atts.slice();
  startRun({ text, attachments: atts.map(a => ({ name: a.name, mime: a.mime, data: a.data, text: a.text })) }, () => {
    input.value = ''; S.atts = []; drawAtts(); autosize(); delete drafts[S.cur?.id || 'neu']; sessionStorage.setItem('oh:drafts', JSON.stringify(drafts));
  });
}
let waitEl = null;
function orb(cv) {
  const N = 11, ctx = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2); cv.width = cv.height = 44 * dpr; ctx.scale(dpr, dpr);
  const PAL = ['#cfd3d8', '#8e9199', '#5d6069', '#9fd630', '#e4e6e9', '#6b6e75']; let t = 0, raf = 0;
  const col = (ix, iy) => { const h = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453; return PAL[Math.floor((h - Math.floor(h)) * PAL.length)]; };
  const O = [{ r: .62, s: 2.2, p: 0, w: .42 }, { r: .4, s: -1.7, p: 2.1, w: .36 }, { r: .8, s: 1.15, p: 4, w: .34 }];
  const frame = () => { if (!cv.isConnected) return; t += .016; ctx.clearRect(0, 0, 44, 44); const half = (N - 1) / 2, cell = 44 * .74 / (N - 1) * .92;
    for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) { const nx = (ix - half) / half, ny = (iy - half) / half, d = Math.hypot(nx, ny); if (d > 1.12) continue;
      let heat = 0; for (const o of O) { const a = t * o.s * 1.4 + o.p, dx = nx - Math.cos(a) * o.r, dy = ny - Math.sin(a) * o.r; heat += Math.exp(-(dx * dx + dy * dy) / (o.w * o.w)); }
      const v = (.26 + .8 * Math.min(1, heat)) * (.35 + .65 * Math.exp(-d * d * 1.7)), on = Math.max(0, Math.min(1, (v - .5) / .04)); if (on <= 0) continue;
      ctx.globalAlpha = on; ctx.fillStyle = col(ix, iy); ctx.fillRect(22 + (ix - half) * cell - cell / 2, 22 + (iy - half) * cell - cell / 2, cell, cell); }
    ctx.globalAlpha = 1; raf = requestAnimationFrame(frame); };
  frame();
}
function showWait(text = 'Denkt nach …') { hideWait(); waitEl = h(`<div class="wait"><span></span></div>`); waitEl.querySelector('span').textContent = text; thread.append(waitEl); scrollEnd(true); }
function hideWait() { waitEl?.remove(); waitEl = null; }
function startRun(extra, onStarted, onFinish) {
  setEmpty(false);
  setRunning(true);
  onStarted?.();
  if (extra.retry) showWait();
  const wm = curMode() === 'code' && S.info.features.fs ? 'code' : 'chat';
  const req = { sessionId: S.cur?.id, provider: prefs.provider, model: prefs.model, workMode: wm, project: S.cur?.messages?.length ? undefined : (wm === 'code' ? (S.info.settings.root || null) : null), ...extra };
  let streamSt = null;
  S.run = S.host.run(req, ev => {
    if (ev.run) S.run.id = ev.run;
    if (['text', 'thinking', 'tool_start', 'assistant', 'error', 'run_end', 'approval'].includes(ev.t)) hideWait();
    switch (ev.t) {
      case 'run_start': if (!S.cur || S.cur.id !== ev.session) { S.cur = { id: ev.session, title: ev.title, messages: [] }; } break;
      case 'user': S.cur.messages.push(ev.message); thread.append(userEl(ev.message)); showWait(); if (ev.title) { S.cur.title = ev.title; $('#chat-title').textContent = ev.title; } markLast(); scrollEnd(true); loadSessions(); break;
      case 'text': case 'thinking': case 'tool_start': case 'tool_input': {
        let st = amsgs.get(ev.msg);
        if (!st) { st = assistantEl(ev.msg); st.el.classList.add('streaming'); thread.append(st.el); streamSt = st; markLast(); }
        if (ev.t === 'text') { ensureSeg(st, 'text'); st.segText += ev.d; scheduleRender(st); }
        else if (ev.t === 'thinking') { const d = ensureSeg(st, 'think'); d.querySelector('.tk').textContent += ev.d; }
        else if (ev.t === 'tool_start') { if (st.seg && st.segText) st.seg.innerHTML = renderMd(st.segText); toolCard({ id: ev.id, name: ev.name }, st); scrollEnd(); }
        break;
      }
      case 'assistant': if (S.cur.messages.at(-1)?.id !== ev.message.id) S.cur.messages.push(ev.message); finalizeAssistant(ev.message); S.usage.in += ev.message.usage?.in || 0; S.usage.out += ev.message.usage?.out || 0; meter(); markLast(); break;
      case 'tool_call': setCard(ev.id, { input: ev.input, status: ev.decision === 'ask' ? 'wait' : 'run', label: ev.decision === 'ask' ? 'wartet auf Freigabe' : ev.decision === 'deny' ? 'gesperrt' : 'läuft' }); break;
      case 'approval': approvalCard(ev); document.dispatchEvent(new CustomEvent('oh:approval', { detail: ev })); break;
      case 'approval_done': { const c = $(`.approval[data-id="${ev.id}"]`); if (c) { c.classList.add('done'); c.querySelectorAll('button').forEach(b => b.disabled = true); c.querySelector('h4 span').textContent = ev.answer === 'deny' ? 'Abgelehnt' : ev.answer === 'always' ? 'Für diesen Chat erlaubt' : 'Erlaubt'; } break; }
      case 'tool_result': setCard(ev.id, { status: ev.is_error ? 'err' : 'ok', label: ev.is_error ? 'Fehler' : (ev.ms != null ? `fertig · ${ev.ms < 1000 ? ev.ms + ' ms' : (ev.ms / 1000).toFixed(1) + ' s'}` : 'fertig'), text: ev.text, diff: ev.diff }); scrollEnd(); break;
      case 'tool_results': S.cur.messages.push(ev.message); break;
      case 'artifact': { const a = Art.ingest(ev.artifact); Art.open(a.id); break; }
      case 'memory': memChip(ev); break;
      case 'todos': renderTodos(ev.todos); S.cur && (S.cur.todos = ev.todos); scrollEnd(); break;
      case 'compacted': (async () => { S.cur = await S.host.session(ev.session); renderSession(S.cur); toast(`Verlauf zusammengefasst (${ev.from} Nachrichten → Zusammenfassung).`); })(); break;
      case 'notice': thread.append(h(`<div class="notice ${ev.level === 'warn' ? 'warn' : ''}">${esc(ev.text)}</div>`)); scrollEnd(); break;
      case 'error': { const n = h(`<div class="notice error" role="alert"><span>${esc(ev.message)}</span><button class="btn">Wiederholen</button></div>`); n.querySelector('button').onclick = () => { n.remove(); if (!S.running) startRun({ retry: true }); }; thread.append(n); scrollEnd(true); break; }
      case 'done': if (ev.stop === 'stopped') { const last = $$('.msg.assistant', thread).at(-1); (last || thread).append(h('<div class="stopped">Angehalten.</div>')); } if (ev.stop === 'max_tokens') thread.append(h('<div class="notice warn">Die Antwort hat die Längengrenze erreicht. Mit „Weiter“ fortsetzen.</div>')); break;
      case 'run_end': if (onFinish) { const last = [...S.cur?.messages || []].reverse().find(m => m.role === 'assistant'); onFinish(last ? last.content.filter(b => b.type === 'text').map(b => b.text).join('\n') : '', ev); } setRunning(false); $$('.msg.streaming', thread).forEach(e => e.classList.remove('streaming')); $$('.tool.run,.tool.wait', thread).forEach(c => { c.classList.remove('run', 'wait'); c.classList.add('err'); c.querySelector('.st').innerHTML = I.x + '<span class="sl">abgebrochen</span>'; }); loadSessions(); break;
    }
  });
}
function renderTodos(list) {
  let el = $('.todos', thread);
  if (!list?.length) { el?.remove(); return; }
  const done = list.filter(t => t.status === 'completed').length;
  if (!el) el = h('<details class="todos" open><summary></summary><ul></ul></details>');
  el.querySelector('summary').innerHTML = `${I.check}<span>Aufgaben</span><small>${done} von ${list.length} erledigt</small>`;
  el.querySelector('ul').innerHTML = list.map(t => `<li class="${t.status}"><i></i><span>${esc(t.content)}</span></li>`).join('');
  thread.append(el);
}
function memChip(ev) {
  const lab = ev.action === 'remove' ? 'Gedächtnis: gelöscht' : ev.action === 'update' ? 'Gedächtnis: aktualisiert' : 'Gedächtnis: gespeichert';
  const el = h(`<div class="memchip"><span class="mi">${I.check}</span><span class="mtx"><b>${esc(lab)}</b> ${esc(ev.name)}${ev.description ? ' · ' + esc(ev.description) : ''}</span>${ev.action === 'write' ? '<button class="btn" data-a="undo">Rückgängig</button>' : ''}<button class="btn" data-a="open">Verwalten</button></div>`);
  el.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'open') openSettings('memory'); if (b.dataset.a === 'undo') { try { await S.host.memoryRemove(ev.name); el.querySelector('.mtx b').textContent = 'Gedächtnis: wieder gelöscht'; b.remove(); } catch (err) { toast(err.message); } } };
  thread.append(el); scrollEnd();
}
function approvalCard(ev) {
  const what = ev.kind === 'exec' ? 'Befehl ausführen' : ev.kind === 'write' ? 'Datei ändern' : ev.kind === 'net' ? 'Netzwerkzugriff' : ev.kind === 'mcp' ? 'Externes Werkzeug (MCP)' : 'Aktion';
  const c = h(`<div class="approval" data-id="${ev.id}" role="group" aria-label="Freigabe"><h4>${I.shield}<span>${esc(what)}: ${esc(ev.name)}</span></h4><div class="pv"></div><div class="row"><button class="btn pri" data-ans="once">Einmal erlauben</button><button class="btn" data-ans="always">Für diesen Chat erlauben</button><button class="btn danger" data-ans="deny">Ablehnen</button></div></div>`);
  const pv = c.querySelector('.pv');
  if (ev.preview?.diff) pv.append(diffEl(ev.preview.diff));
  else if (ev.preview?.command) { const p = h(`<div class="code"><div class="ch"><span class="lang">${esc(ev.preview.lang || 'shell')}</span></div><pre><code></code></pre></div>`); p.querySelector('code').textContent = ev.preview.command; pv.append(p); }
  else if (ev.preview?.html) pv.innerHTML = ev.preview.html;
  else { const p = h('<pre style="margin:0;font:12px var(--mono);white-space:pre-wrap"></pre>'); p.textContent = JSON.stringify(ev.input, null, 2); pv.append(p); }
  c.addEventListener('click', e => { const b = e.target.closest('[data-ans]'); if (b) S.host.approve(ev.id, b.dataset.ans); });
  const card = cards.get(ev.tool); (card ? card.after(c) : thread.append(c));
  c.querySelector('[data-ans=once]').focus({ preventScroll: true });
  scrollEnd(true);
}
function setRunning(on) { S.running = on; document.body.classList.toggle('running', on); $('#send').title = on ? 'Anhalten (Esc)' : 'Senden (Enter)'; $('#send').setAttribute('aria-label', on ? 'Anhalten' : 'Senden'); updateSend(); }
function stopRun(all = true) { if (S.run) S.run.abort(all); }

// ---------- Sitzungen ----------
async function loadSessions() { try { S.sessions = await S.host.sessions(); } catch { S.sessions = []; } renderRail(); }
async function openSession(id) {
  if (S.running) return toast('Erst anhalten (Esc).');
  const s = await S.host.session(id); S.cur = s; Art.loadSession(s.artifacts);
  if (s.workMode && (s.workMode === 'chat' || S.info.features.fs)) savePrefs({ workMode: s.workMode });
  $('#chat-title').textContent = s.title;
  if (s.provider && s.model && S.info.providers[s.provider]) savePrefs({ provider: s.provider, model: s.model });
  setEmpty(!s.messages.length); renderSession(s); renderRail(); updateChips();
  input.value = drafts[id] || ''; autosize(); input.focus();
  if (document.documentElement.classList.contains('narrow')) toggleRail(true);
}
function newChat() {
  greet = null;
  if (S.running) return toast('Erst anhalten (Esc).');
  S.cur = null; Art.clear(); thread.innerHTML = ''; cards.clear(); amsgs.clear(); S.usage = { in: 0, out: 0 }; meter();
  $('#chat-title').textContent = ''; setEmpty(true); welcome(); renderRail();
  input.value = drafts.neu || ''; autosize(); input.focus();
}
$('#new-chat').addEventListener('click', newChat);

// ---------- Einstellungen ----------
$('#open-settings').addEventListener('click', () => openSettings());
const TABS = [
  ['keys', 'Modelle & Schlüssel'], ['project', 'Projekt & Freigaben'], ['memory', 'Gedächtnis'], ['look', 'Darstellung'], ['local', 'Lokale Modelle'], ['dive', 'Dive'], ['prompt', 'Systemprompt'], ['about', 'Über & Tastatur'],
];
let settingsTab = 'keys';
export function openSettings(tab) {
  if (tab) settingsTab = tab;
  const sh = h(`<div class="sheet" role="dialog" aria-modal="true" aria-label="Einstellungen"><nav><h3>Einstellungen</h3>${TABS.filter(([k]) => (k !== 'local' || S.info.features.modelManager) && (k !== 'dive' || S.info.features.dive) && (k !== 'project' || S.info.features.fs)).map(([k, l]) => `<button data-tab="${k}">${esc(l)}</button>`).join('')}</nav><div class="pane"></div></div>`);
  const m = modal(sh);
  const pane = sh.querySelector('.pane');
  const show = async k => { settingsTab = k; sh.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === k)); pane.innerHTML = ''; pane.append(h(`<button class="ib x" aria-label="Schließen">${I.x}</button>`)); pane.querySelector('.x').onclick = () => m.close(); await PANES[k](pane); };
  sh.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });
  show(TABS.some(([k]) => k === settingsTab) ? settingsTab : 'keys');
}
const PANES = {
  async keys(p) {
    const f = S.info.features;
    p.append(h(`<div><h3>Modelle & Schlüssel</h3><p class="lead">Eigene Schlüssel (BYOK): Abrechnung direkt beim Anbieter, ohne Aufschlag. Ablage: ${esc(f.keyStorage)}. Schlüssel erscheinen nie in Verlauf, Logs oder Oberfläche.${f.byokHint ? ' ' + esc(f.byokHint) : ''}</p></div>`));
    const g = h('<div class="group"></div>'); p.append(g);
    for (const [id, pr] of Object.entries(S.info.providers)) {
      if (id === 'local' && !f.localModels) continue;
      const row = h(`<div class="prov"><div class="pn">${esc(pr.label)} <span class="st ${pr.hasKey ? 'ok' : ''}">${pr.nokey ? (id === 'local' ? 'ohne Schlüssel, auf diesem Gerät' : 'verbunden') : pr.hasKey ? `Schlüssel hinterlegt ${esc(pr.mask || '')}` : 'kein Schlüssel'}</span></div>${pr.keyUrl ? `<a href="${esc(pr.keyUrl)}" target="_blank" rel="noopener">Schlüssel erstellen ↗︎</a>` : '<span></span>'}
        ${id === 'local' ? `<div class="kr"><input class="field" data-base value="${esc(S.info.settings.localBase || 'http://127.0.0.1:8088/v1')}" aria-label="Adresse des lokalen Endpunkts" title="OpenAI-kompatibler Endpunkt: llama.cpp (llama-server), Ollama (:11434/v1), LM Studio (:1234/v1)"><button class="btn" data-k="base">Adresse speichern</button></div>` : ''}${pr.nokey ? '' : `<div class="kr"><input class="field" type="password" autocomplete="off" spellcheck="false" placeholder="${pr.hasKey ? 'Neuen Schlüssel eingeben, um zu ersetzen' : 'API-Schlüssel einfügen'}" aria-label="Schlüssel für ${esc(pr.label)}"><button class="btn pri" data-k="save">Speichern</button>${pr.hasKey ? '<button class="btn danger" data-k="del">Entfernen</button>' : ''}</div>`}
        <div class="kr"><button class="btn" data-k="test">Verbindung testen</button></div><div class="res" aria-live="polite"></div></div>`);
      const res = row.querySelector('.res'); const inp = row.querySelector('input');
      row.addEventListener('click', async e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        b.disabled = true;
        try {
          if (b.dataset.k === 'save') { if (!inp.value.trim()) return toast('Bitte einen Schlüssel einfügen.'); res.textContent = 'Prüfe …'; const t = await S.host.testKey(id, inp.value.trim()); if (!t.ok) { res.textContent = '✗ ' + t.error; return; } await S.host.setKey(id, inp.value.trim()); inp.value = ''; res.textContent = `✓ gespeichert · ${t.count} Modelle (${t.ms} ms) · z. B. ${t.sample.join(', ')}`; }
          if (b.dataset.k === 'base') { S.info.settings = await S.host.saveSettings({ localBase: row.querySelector('[data-base]').value.trim() }); res.textContent = 'Gespeichert.'; }
          if (b.dataset.k === 'del') { await S.host.setKey(id, ''); res.textContent = 'Entfernt.'; if (prefs.provider === id) savePrefs({ provider: null, model: null }); }
          if (b.dataset.k === 'test') { res.textContent = 'Teste …'; const t = await S.host.testKey(id, inp?.value.trim() || undefined); res.textContent = t.ok ? `✓ erreichbar · ${t.count} Modelle (${t.ms} ms) · z. B. ${t.sample.join(', ')}` : '✗ ' + t.error; }
          S.info = await S.host.info(); delete S.models[id]; updateChips();
          if (b.dataset.k !== 'test') setTimeout(() => PANES.keys(p.replaceChildren(p.querySelector('.x')) || p), 700);
        } catch (err) { res.textContent = '✗ ' + err.message; }
        finally { b.disabled = false; }
      });
      g.append(row);
    }
  },
  async project(p) {
    const st = S.info.settings, f = S.info.features;
    p.append(h(`<div><h3>Projekt & Freigaben</h3><p class="lead">${f.fs ? 'OpenHarness arbeitet nur im gewählten Ordner. Jede Aktion läuft durch die Freigaben unten.' : 'In dieser Version gibt es keine Datei- oder Befehlswerkzeuge.'}</p></div>`));
    if (f.fs) {
      const g = h(`<div class="group"><div class="r"><div class="l"><b>Projektordner</b><small>${esc(st.root || 'keiner gewählt')}</small></div><button class="btn" data-a="pick">Ordner wählen …</button></div>
        <div class="r"><div class="l"><b>Freigabemodus</b><small id="pm-d">${esc(MODES[st.permMode]?.[1] || '')}</small></div><div class="seg" id="pm">${Object.entries(MODES).map(([k, [l]]) => `<button data-m="${k}" class="${st.permMode === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>
        <div class="r"><div class="l"><b>Netzwerk für Werkzeuge</b><small>Erlaubt web_fetch (öffentliche Seiten lesen).</small></div><div class="seg" id="net"><button data-v="0" class="${!st.network ? 'on' : ''}">Aus</button><button data-v="1" class="${st.network ? 'on' : ''}">An</button></div></div>
        <div class="r"><div class="l"><b>Denkaufwand</b><small>Steuert Gründlichkeit und Tokenverbrauch (wo das Modell es unterstützt).</small></div><select class="field" id="eff">${['low', 'medium', 'high', 'xhigh', 'max'].map(e => `<option ${st.effort === e ? 'selected' : ''}>${e}</option>`).join('')}</select></div>
        <div class="r"><div class="l"><b>Maximale Antwortlänge</b><small>Tokens je Antwort</small></div><select class="field" id="mt">${[4096, 8192, 16000, 32000, 64000, 128000].map(n => `<option value="${n}" ${+st.maxTokens === n ? 'selected' : ''}>${n.toLocaleString('de')}</option>`).join('')}</select></div></div>`);
      p.append(g);
      g.querySelector('[data-a=pick]').onclick = async () => { await addProject(); PANES.project(p.replaceChildren(p.querySelector('.x')) || p); };
      g.querySelector('#pm').onclick = async e => { const b = e.target.closest('[data-m]'); if (!b) return; await setMode(b.dataset.m); g.querySelectorAll('#pm button').forEach(x => x.classList.toggle('on', x === b)); g.querySelector('#pm-d').textContent = MODES[b.dataset.m][1]; };
      g.querySelector('#net').onclick = async e => { const b = e.target.closest('[data-v]'); if (!b) return; S.info.settings = await S.host.saveSettings({ network: b.dataset.v === '1' }); g.querySelectorAll('#net button').forEach(x => x.classList.toggle('on', x === b)); };
      g.querySelector('#eff').onchange = async e => { S.info.settings = await S.host.saveSettings({ effort: e.target.value }); };
      g.querySelector('#mt').onchange = async e => { S.info.settings = await S.host.saveSettings({ maxTokens: +e.target.value }); };
      p.append(h(`<p class="lead" style="margin-top:6px">Projektanweisungen aus AGENTS.md, CLAUDE.md und .openharness/OPENHARNESS.md werden geladen (bis 32 KiB je Datei). Skills liegen in .openharness/skills, .claude/skills oder .agents/skills; MCP-Server in .openharness/mcp.json. Jede Dateiänderung legt einen Prüfpunkt an; „Bearbeiten“ an einer Nachricht setzt Dateien und Verlauf dorthin zurück.</p>`));
    }
  },
  async memory(p) {
    const on = () => S.info.settings.memory !== false;
    p.append(h(`<div><h3>Gedächtnis</h3><p class="lead">Dauerhafte Notizen über Chats hinweg: Vorlieben, Projektfakten, Anweisungen. Sie liegen als Textdateien auf diesem Gerät${S.info.host === 'server' ? ' (lokaler Server)' : S.info.host === 'desktop' ? '' : ''}, nie bei einem Anbieter außer als Teil der Anfrage an das gewählte Modell. Zugangsdaten werden abgelehnt.</p></div>`));
    const g = h(`<div class="group"><div class="r"><div class="l"><b>Gedächtnis verwenden</b><small>Aus: das Modell sieht keine Notizen und kann keine anlegen.</small></div><div class="seg" id="mem-on"><button data-v="0" class="${!on() ? 'on' : ''}">Aus</button><button data-v="1" class="${on() ? 'on' : ''}">An</button></div></div></div>`);
    p.append(g);
    g.querySelector('#mem-on').onclick = async e => { const b = e.target.closest('[data-v]'); if (!b) return; S.info.settings = await S.host.saveSettings({ memory: b.dataset.v === '1' }); g.querySelectorAll('#mem-on button').forEach(x => x.classList.toggle('on', x === b)); };
    const tools = h('<div class="memtools"><input class="field" type="search" placeholder="Notizen durchsuchen" aria-label="Notizen durchsuchen"><button class="btn" data-a="new">Neue Notiz</button><button class="btn danger" data-a="clear">Alles löschen</button></div>');
    const box = h('<div class="memlist"></div>'); p.append(tools, box);
    const TY = { user: 'Person', feedback: 'Arbeitsweise', project: 'Projekt', reference: 'Verweis' };
    let notes = [];
    const draw = () => { const q = tools.querySelector('input').value.toLowerCase(); const l = notes.filter(n => !q || `${n.name} ${n.description}`.toLowerCase().includes(q)); box.innerHTML = l.length ? l.map(n => `<div class="mem" data-n="${esc(n.name)}"><div><b>${esc(n.name)}</b><span class="mt">${esc(TY[n.type] || n.type)}</span><small>${esc(n.description || 'ohne Beschreibung')}</small></div><button class="btn" data-a="edit">Öffnen</button><button class="ib" data-a="del" aria-label="Löschen" title="Löschen">${I.x}</button></div>`).join('') : `<div class="empty-note">${notes.length ? 'Keine Treffer.' : 'Noch keine Notizen. Sag im Chat „merk dir …“, oder lege selbst eine an.'}</div>`; };
    const load = async () => { try { notes = (await S.host.memoryList()).notes || []; } catch (e) { notes = []; box.innerHTML = `<div class="empty-note">${esc(e.message)}</div>`; return; } draw(); };
    const edit = async name => {
      const n = name ? await S.host.memoryRead(name) : { name: '', description: '', type: 'user', body: '' };
      const f = h(`<form class="pop memedit"><h3>${name ? 'Notiz bearbeiten' : 'Neue Notiz'}</h3><label>Name<input class="field" name="name" value="${esc(n.name)}" ${name ? 'readonly' : ''} required maxlength="60"></label><label>Beschreibung (eine Zeile)<input class="field" name="description" value="${esc(n.description)}" maxlength="160"></label><label>Art<select class="field" name="type">${Object.entries(TY).map(([k, v]) => `<option value="${k}"${n.type === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label><label>Inhalt<textarea class="field" name="body" rows="8" maxlength="4000" required>${esc(n.body)}</textarea></label><div class="err" role="alert"></div><div class="row"><button type="button" class="btn" data-c>Abbrechen</button><button class="btn pri">Speichern</button></div></form>`);
      const m = modal(f); f.querySelector('[data-c]').onclick = () => m.close();
      f.onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); try { await S.host.memoryWrite(d); m.close(); await load(); } catch (err) { f.querySelector('.err').textContent = err.message; } };
    };
    tools.querySelector('input').oninput = draw;
    tools.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'new') edit(null); if (b.dataset.a === 'clear' && notes.length && await confirmDialog('Gedächtnis leeren?', `${notes.length} Notiz(en) werden gelöscht. Das lässt sich nicht rückgängig machen.`, 'Alles löschen')) { await S.host.memoryClear(); await load(); } });
    box.addEventListener('click', async e => { const row = e.target.closest('.mem'); const b = e.target.closest('[data-a]'); if (!row || !b) return; const nm = row.dataset.n; if (b.dataset.a === 'edit') edit(nm); if (b.dataset.a === 'del' && await confirmDialog('Notiz löschen?', `„${nm}“ wird entfernt.`)) { await S.host.memoryRemove(nm); await load(); } });
    await load();
  },
  async look(p) {
    p.append(h('<div><h3>Darstellung</h3><p class="lead">Wird auf diesem Gerät gespeichert.</p></div>'));
    const fsel = (id, cur) => `<select class="field" data-fpref="${id}">${['mono', 'serif', 'sans'].map(k => `<optgroup label="${{ mono: 'Monospace', serif: 'Serif', sans: 'Sans' }[k]}">${FONTS.filter(f => f.kind === k).map(f => `<option value="${f.id}"${f.id === cur ? ' selected' : ''}>${esc(f.label)}</option>`).join('')}</optgroup>`).join('')}</select>`;
    const seg = (id, opts, cur) => `<div class="seg" data-pref="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${cur === v ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
    const g = h(`<div class="group">
      <div class="r"><div class="l"><b>Schrift der Oberfläche</b><small id="fp-ui" style="font-family:${fontStack(prefs.fontUi)}">Franz jagt im komplett verwahrlosten Taxi quer durch Bayern.</small></div>${fsel('fontUi', prefs.fontUi)}</div>
      <div class="r"><div class="l"><b>Schrift im Chat</b><small id="fp-chat" style="font-family:${fontStack(prefs.fontChat)}">Franz jagt im komplett verwahrlosten Taxi quer durch Bayern.</small></div>${fsel('fontChat', prefs.fontChat)}</div>
      <div class="r"><div class="l"><b>Schrift für Code</b><small id="fp-code" style="font-family:${fontStack(prefs.fontCode)}">const x = 42; // äöüß →</small></div>${fsel('fontCode', prefs.fontCode)}</div>
      <div class="r"><div class="l"><b>Erscheinungsbild</b><small>Hell, dunkel oder nach dem System.</small></div>${seg('theme', [['dark', 'Dunkel'], ['light', 'Hell'], ['system', 'System']], prefs.theme)}</div>
      <div class="r col"><div class="l"><b>Akzentfarbe</b><small>Für Fokus, Auswahl, Markierungen und Schaltflächen.</small></div><div class="swatches" id="accents">${ACCENTS.map(([c, n]) => `<button type="button" class="sw${(prefs.accent || '').toLowerCase() === c ? ' on' : (!prefs.accent && c === '#9fd630' ? ' on' : '')}" data-c="${c}" style="--c:${c}" title="${n}" aria-label="${n}"></button>`).join('')}<label class="sw custom" title="Eigene Farbe"><input type="color" id="acc-custom" value="${/^#[0-9a-f]{6}$/i.test(prefs.accent || '') ? prefs.accent : '#9fd630'}" aria-label="Eigene Akzentfarbe"></label></div></div>
      <div class="r col"><div class="l"><b>Größe der Oberfläche</b><small>Text und Steuerelemente zusammen, von sehr klein bis sehr groß (<span id="sc-val">${prefs.scale}</span> %).</small></div><div class="scalebox"><button type="button" class="btn" data-sc="-5" aria-label="Kleiner">−</button><input type="range" id="sc" min="50" max="250" step="5" value="${prefs.scale}" aria-label="Größe der Oberfläche"><button type="button" class="btn" data-sc="5" aria-label="Größer">+</button></div><div class="seg" id="sc-presets">${SCALES.map(([v, l]) => `<button data-v="${v}" class="${+prefs.scale === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="r"><div class="l"><b>Material</b><small>Lichtbrechung nur in Chromium/Electron.</small></div>${seg('glass', [['glass', 'Glas'], ['lens', 'Lichtbrechung'], ['solid', 'Kein Glas']], prefs.glass)}</div>
      <div class="r"><div class="l"><b>Dein Name</b><small>Für die Begrüßung, bleibt auf diesem Gerät.</small></div><input class="field" id="nm" value="${esc(prefs.name)}" placeholder="optional"></div></div>`);
    g.addEventListener('click', e => { const b = e.target.closest('.seg[data-pref] button'); if (!b) return; const k = b.parentElement.dataset.pref; savePrefs({ [k]: b.dataset.v }); b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
    g.addEventListener('change', e => { const k = e.target.dataset?.fpref; if (!k) return; savePrefs({ [k]: e.target.value }); const m = { fontUi: '#fp-ui', fontChat: '#fp-chat', fontCode: '#fp-code' }[k]; const el = g.querySelector(m); if (el) el.style.fontFamily = fontStack(e.target.value); });
    const setScale = v => { v = Math.max(50, Math.min(250, Math.round(v / 5) * 5)); savePrefs({ scale: v }); g.querySelector('#sc').value = v; g.querySelector('#sc-val').textContent = v; g.querySelectorAll('#sc-presets button').forEach(x => x.classList.toggle('on', +x.dataset.v === v)); };
    g.querySelector('#sc').oninput = e => setScale(+e.target.value);
    g.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => setScale(+prefs.scale + +b.dataset.sc));
    g.querySelector('#sc-presets').onclick = e => { const b = e.target.closest('[data-v]'); if (b) setScale(+b.dataset.v); };
    const markAcc = c => g.querySelectorAll('#accents .sw[data-c]').forEach(x => x.classList.toggle('on', (c || '#9fd630').toLowerCase() === x.dataset.c));
    g.querySelector('#accents').addEventListener('click', e => { const b = e.target.closest('.sw[data-c]'); if (!b) return; savePrefs({ accent: b.dataset.c === '#9fd630' ? '' : b.dataset.c }); markAcc(prefs.accent); });
    g.querySelector('#acc-custom').oninput = e => { savePrefs({ accent: e.target.value }); markAcc(prefs.accent); };
    g.querySelector('#nm').oninput = e => { savePrefs({ name: e.target.value.trim() }); welcome(); };
    p.append(g);
  },
  async prompt(p) {
    p.append(h(`<div><h3>Systemprompt</h3><p class="lead">Version ${esc(S.info.promptVersion)} · wird bei jedem Lauf aus dem echten Zustand gebaut (Werkzeuge, Modellfähigkeiten, Projektgrenzen, Freigaben) und an jeden Anbieter an der vorgesehenen Stelle übergeben.</p></div>`));
    if (!prefs.model) { p.append(h('<p>Bitte zuerst ein Modell wählen.</p>')); return; }
    try { const r = await S.host.prompt(prefs.provider, prefs.model); const v = h('<div class="promptview"></div>'); v.textContent = r.system; p.append(h(`<p class="lead">Für ${esc(prefs.model)} · Werkzeuge: ${esc((r.tools || []).join(', ') || 'keine')}</p>`), v); }
    catch (e) { p.append(h(`<p>${esc(e.message)}</p>`)); }
  },
  async about(p) {
    p.append(h(`<div><h3>OpenHarness</h3><p class="lead">Version 1.1.0 · ${esc({ desktop: 'Desktop', server: 'Web (lokaler Server)', artifact: 'Web (Artefakt)', mobile: 'iOS', page: 'eigenständige Datei' }[S.info.host] || S.info.host)} · ${esc(S.info.platform)}</p></div>`));
    const k = [['Enter', 'Senden'], ['Umschalt+Enter', 'Neue Zeile'], ['Esc', 'Anhalten'], ['Strg+N', 'Neuer Chat'], ['Strg+B', 'Seitenleiste'], ['Strg+M', 'Modell wählen'], ['Strg+,', 'Einstellungen'], ['Umschalt+Tab', 'Freigabemodus wechseln'], ['Strg+Umschalt+C', 'Letzte Antwort kopieren']];
    p.append(h(`<div class="group">${k.map(([a, b]) => `<div class="r"><div class="l">${esc(b)}</div><kbd style="font-size:12px">${esc(keyText(a))}</kbd></div>`).join('')}</div>`));
  },
};
export function registerPane(key, fn) { PANES[key] = fn; }

// ---------- Befehlspalette (Strg+P) ----------
function palette() {
  if ($('.palette')) return;
  const cmds = [
    ['Neuer Chat', 'Strg N', newChat], ['Modus: Chat', '/chat', () => setMode2('chat')], ['Modus: Code', '/code', () => setMode2('code')], ['Artefakte dieses Chats', '/artefakte', SLASH['/artefakte']], ['Gedächtnis verwalten', '/gedaechtnis', () => openSettings('memory')], ['Verlauf zusammenfassen', '/compact', SLASH['/compact']], ...(curMode() === 'code' ? [['Projekt einlesen (AGENTS.md)', '/init', SLASH['/init']], ...S.commands.map(c => ['/' + c.name + (c.description ? ' – ' + c.description : ''), '', () => { input.value = '/' + c.name + ' '; autosize(); input.focus(); }])] : []), ['Modell wählen', 'Strg M', () => modelMenu($('#model-chip'))], ['Einstellungen', 'Strg ,', () => openSettings()],
    ['Seitenleiste ein-/ausblenden', 'Strg B', () => toggleRail()], ...(S.info.features.fs ? [['Freigabemodus wechseln', 'Umschalt Tab', () => { const ks = Object.keys(MODES); setMode(ks[(ks.indexOf(S.info.settings.permMode) + 1) % ks.length]); }], ['Projektordner wählen …', '', addProject]] : []),
    ['Schrift: System', '', () => savePrefs({ font: 'sans' })], ['Schrift: Serif', '', () => savePrefs({ font: 'serif' })], ['Schrift: Mono', '', () => savePrefs({ font: 'mono' })],
    ['Erscheinungsbild: Dunkel', '', () => savePrefs({ theme: 'dark' })], ['Erscheinungsbild: Hell', '', () => savePrefs({ theme: 'light' })],
    ['Letzte Antwort kopieren', 'Strg Umschalt C', () => { const t = [...amsgs.values()].at(-1)?.text; if (t) copy(t).then(() => toast('Antwort kopiert')); }],
    ...S.sessions.slice(0, 8).map(x => ['Chat: ' + (x.title || 'Neuer Chat'), '', () => openSession(x.id)]),
  ];
  const box = h('<div class="palette"><input class="pin" placeholder="Befehl eingeben …" aria-label="Befehl"><div class="plist" role="listbox"></div></div>');
  const m = modal(box); const list = box.querySelector('.plist'), inp = box.querySelector('input'); let sel = 0, shown = cmds;
  const draw = () => { list.innerHTML = shown.map((c, i) => `<button class="${i === sel ? 'on' : ''}" data-i="${i}" role="option"><span>${esc(c[0])}</span><kbd>${esc(keyText(c[1]))}</kbd></button>`).join('') || '<div class="empty-note">Keine Treffer.</div>'; list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); };
  const run = i => { const c = shown[i]; if (!c) return; m.close(); setTimeout(c[2], 0); };
  inp.oninput = () => { const q = inp.value.toLowerCase(); shown = cmds.filter(c => c[0].toLowerCase().includes(q)); sel = 0; draw(); };
  inp.onkeydown = e => { if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); draw(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); } else if (e.key === 'Enter') { e.preventDefault(); run(sel); } };
  list.onclick = e => { const b = e.target.closest('[data-i]'); if (b) run(+b.dataset.i); };
  draw(); setTimeout(() => inp.focus(), 0);
}

// ---------- Tastatur ----------
addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.running && !$('.scrim')) { e.preventDefault(); stopRun(); return; }
  if (e.key === 'Escape' && openPop) { closePop(); return; }
  if (!modKey(e)) return;
  const k = e.key.toLowerCase();
  if (k === 'n' && !e.shiftKey) { e.preventDefault(); newChat(); }
  else if (k === 'b') { e.preventDefault(); toggleRail(); }
  else if (k === 'p' && !e.shiftKey) { e.preventDefault(); palette(); }
  else if (k === 'm') { e.preventDefault(); modelMenu($('#model-chip')); }
  else if (k === ',') { e.preventDefault(); openSettings(); }
  else if (k === 'c' && e.shiftKey) { e.preventDefault(); const t = [...amsgs.values()].at(-1)?.text; if (t) copy(t).then(() => toast('Antwort kopiert')); }
});
addEventListener('pointermove', e => { const c = $('#composer'); const r = c.getBoundingClientRect(); c.style.setProperty('--gx', ((e.clientX - r.left) / r.width * 100) + '%'); c.style.setProperty('--gy', ((e.clientY - r.top) / r.height * 100) + '%'); }, { passive: true });

// ---------- Start ----------
(async () => {
  S.host = await connectHost();
  if (new URLSearchParams(location.search).get('mac')) document.documentElement.classList.add('mac');
  window.oh?.on?.('menu', a => a === 'new' ? newChat() : a === 'settings' ? openSettings() : 0);
  try { S.info = await S.host.info(); } catch (e) { toast('Verbindung fehlgeschlagen: ' + e.message, 8000); return; }
  window.OH = { S, Art, prefs, savePrefs, openSettings, registerPane, toast, h, esc, I, modal, popover, confirmDialog, stopRun, newChat,
    ask: (text, attachments = [], extra = {}) => new Promise((res, rej) => { if (S.running) return rej(new Error('Es läuft bereits eine Antwort.')); if (!prefs.model) return rej(new Error('Kein Modell gewählt.')); startRun({ text, attachments, ...extra }, null, (t, ev) => res(t)); }) };
  $('#host-badge').textContent = { desktop: 'Desktop · ' + S.info.platform, server: 'Web · lokaler Server', artifact: 'Web · Artefakt', mobile: 'iOS', page: 'Eine Datei · Browser' }[S.info.host] || '';
  if (S.info.host === 'artifact' && !prefs.model) savePrefs({ provider: 'claude', model: 'claude' });
  if (prefs.provider && !S.info.providers[prefs.provider]) savePrefs({ provider: null, model: null });
  welcome(); updateChips(); await loadSessions(); autosize();
  input.value = drafts.neu || ''; autosize(); input.focus();
  S.host.late?.then(async () => { S.info = await S.host.info(); updateChips(); }).catch(() => {}); // Schlüsselbund war langsam: Stand nachziehen
  document.dispatchEvent(new CustomEvent('oh:ready'));
})();
