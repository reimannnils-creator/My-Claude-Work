// OpenHarness Desktop (Electron). Kern (core/*.mjs) läuft im Hauptprozess; die Oberfläche ist dieselbe wie im Web.
// Schlüssel: Electron safeStorage (Schlüsselbund/DPAPI/libsecret), nie im Renderer, nie im Log.
const { app, BrowserWindow, ipcMain, dialog, safeStorage, protocol, net, shell, session, Menu, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { execFile } = require('node:child_process');

const WEB = path.join(__dirname, '..', 'web');
protocol.registerSchemesAsPrivileged([{ scheme: 'oh', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
app.setName('OpenHarness');
if (process.env.OH_USER_DATA) app.setPath('userData', process.env.OH_USER_DATA);
if (process.env.OH_FAKE_MIC) { app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-file-for-fake-audio-capture', process.env.OH_FAKE_MIC); app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); }
nativeTheme.themeSource = 'dark';

let core, harness, win, local, dive, link;
const answers = new Map(); let uiReady = false;
const keyFile = () => path.join(app.getPath('userData'), 'keys.json');

// ---------- Schlüsselablage ----------
const keys = {
  _read() { try { return JSON.parse(fs.readFileSync(keyFile(), 'utf8')); } catch { return {}; } },
  async get(p) { const e = this._read()[p]; if (!e) return null; try { return safeStorage.decryptString(Buffer.from(e, 'base64')); } catch { return null; } },
  set(p, k) {
    const all = this._read();
    if (k) { if (!safeStorage.isEncryptionAvailable()) { if (process.platform === 'linux' && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true); else throw new Error('Verschlüsselte Ablage ist auf diesem System nicht verfügbar.'); } all[p] = safeStorage.encryptString(k).toString('base64'); } else delete all[p];
    fs.writeFileSync(keyFile(), JSON.stringify(all), { mode: 0o600 });
  },
  has(p) { return !!this._read()[p]; },
  async mask(p) { const k = await this.get(p); return k ? '…' + k.slice(-4) : null; },
};
function storageLabel() {
  if (process.platform === 'darwin') return 'macOS-Schlüsselbund (safeStorage)';
  if (process.platform === 'win32') return 'Windows DPAPI (safeStorage)';
  const b = safeStorage.getSelectedStorageBackend?.() || 'unbekannt';
  return (b === 'basic_text' || !safeStorage.isEncryptionAvailable()) ? 'Lokale Datei, verschleiert (kein Schlüsselbund gefunden; gnome-keyring oder kwallet empfohlen)' : `Linux-Schlüsselbund ${b} (safeStorage)`;
}

async function info() {
  const P = core.providers.PROVIDERS;
  const providers = {};
  for (const [id, p] of Object.entries(P)) providers[id] = { label: p.label, keyUrl: p.keyUrl, chat: p.chat, nokey: !!p.nokey, hasKey: !!p.nokey || keys.has(id), mask: await keys.mask(id) };
  return {
    host: 'desktop', platform: `${process.platform} ${process.arch}`, promptVersion: core.sp.PROMPT_VERSION, settings: harness.settings, providers,
    features: { fs: true, shell: true, git: true, localModels: true, modelManager: true, dive: !!dive, diveApp: link ? link.state() : null, folderPicker: true, tts: keys.has('elevenlabs'), keyStorage: storageLabel() },
  };
}

function handle(name, fn) { ipcMain.handle(name, async (e, ...a) => { if (e.senderFrame?.url && !e.senderFrame.url.startsWith('oh://')) throw new Error('Nicht erlaubt'); return fn(e, ...a); }); }

async function boot() {
  const imp = f => import(pathToFileURL(path.join(__dirname, '..', 'core', f)).href);
  core = { engine: await imp('engine.mjs'), providers: await imp('providers.mjs'), sp: await imp('systemprompt.mjs') };
  try { local = await (await imp('local.mjs')).createLocal({ dir: path.join(app.getPath('userData'), 'models'), catalogFile: path.join(__dirname, '..', 'catalog', 'models.json') }); } catch (e) { console.error('Lokale Modelle nicht verfügbar:', e.message); }
  const extraTools = [];
  try { dive = await (await imp('dive.mjs')).createDive({ getWin: () => win, keys, core, electron: require('electron'), getLocal: () => local }); extraTools.push(...dive.tools); } catch (e) { console.error('Dive nicht verfügbar:', e.message); }
  harness = new core.engine.Harness({ dataDir: app.getPath('userData'), hostKind: 'desktop', extraTools, localCaps: id => local?.caps(id), localBase: () => local?.base() || harness.settings.localBase || core.providers.PROVIDERS.local.base });

  // Auf dem Mac ist Dive ein eigenes Programm. Diese Leitung verbindet beide.
  // Die Mac-App braucht macOS 26 (Darwin 25). Darunter bleibt es beim Zusehen und Antworten in OpenHarness.
  if ((process.platform === 'darwin' && parseInt(require('node:os').release()) >= 25) || process.env.DIVE_APP) try {
    const L = await imp('divelink.mjs');
    link = L.createLink({
      socket: path.join(app.getPath('userData'), 'dive.sock'),
      app: () => L.findDive({ home: app.getPath('home'), resources: process.resourcesPath }),
      launch: p => new Promise((res, rej) => { const f = err => err ? rej(new Error('Dive ließ sich nicht starten.')) : res(); process.platform === 'darwin' ? execFile('/usr/bin/open', ['-g', p], f) : execFile(path.join(p, 'Contents', 'MacOS', 'Dive'), () => {}) && res(); }),
      onState: s => win && !win.isDestroyed() && win.webContents.send('dive:event', { t: 'app', state: s }),
      onTask: diveTask,
    });
    await link.start();
  } catch (e) { link = null; console.error('Leitung zu Dive nicht verfügbar:', e.message); }

  handle('info', () => info());
  handle('settings', (e, p) => harness.saveSettings(p));
  handle('keys:set', async (e, p, k) => { if (!core.providers.PROVIDERS[p]) throw new Error('Anbieter unbekannt'); keys.set(p, (k || '').trim()); return { ok: true }; });
  handle('keys:test', async (e, p, k) => { try { return await harness.test(p, keys, k); } catch (err) { return { ok: false, error: core.engine.redact(err.message) }; } });
  handle('models', async (e, p) => { try { return { models: await harness.models(p, keys) }; } catch (err) { return { models: [], error: core.engine.redact(err.message) }; } });
  handle('prompt', async (e, p, m) => { const r = await harness.promptFor({ provider: p, model: m, root: harness.settings.root }); return { system: r.system, version: core.sp.PROMPT_VERSION, tools: r.tools.map(t => t.name) }; });
  handle('commands', async () => ({ commands: await harness.commands() }));
  handle('memory:list', async () => ({ notes: await harness.memory.list(), enabled: harness.settings.memory !== false }));
  handle('memory:read', (e, n) => harness.memory.read(n));
  handle('memory:write', (e, b) => harness.memory.write(b));
  handle('memory:remove', async (e, n) => ({ ok: await harness.memory.remove(n) }));
  handle('memory:clear', async () => ({ removed: await harness.memory.clear() }));
  handle('sessions', () => harness.listSessions());
  handle('session', (e, id) => harness.getSession(id));
  handle('session:new', (e, p) => harness.newSession(p));
  handle('session:rename', (e, id, t) => harness.renameSession(id, t));
  handle('session:delete', (e, id) => harness.deleteSession(id));
  handle('session:rewind', (e, id, m, f) => harness.rewind(id, m, { files: f }));
  handle('approve', (e, id, a) => harness.approve(id, a));
  handle('stop', (e, run, opts) => { harness.stop(run || undefined); if (!opts || opts.all !== false) dive?.stopAll?.('stop'); return true; });
  handle('run', (e, req, ch) => { const wc = e.sender; harness.run(req, ev => { if (!wc.isDestroyed()) wc.send(ch, ev); }, keys); return true; });
  handle('pick-folder', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'Projektordner wählen' }); return r.canceled ? null : r.filePaths[0]; });
  handle('voices', async () => { const k = await keys.get('elevenlabs'); if (!k) return { voices: [], error: 'Kein ElevenLabs-Schlüssel' }; return { voices: await core.providers.voices({ key: k }) }; });
  handle('tts', async (e, text, voice) => { const k = await keys.get('elevenlabs'); if (!k) throw new Error('Kein ElevenLabs-Schlüssel'); return core.providers.tts({ key: k, text, voice }); });
  if (local) for (const [n, fn] of Object.entries(local.api)) handle('local:' + n, (e, ...a) => fn(...a, ev => { if (!e.sender.isDestroyed()) e.sender.send('local:event', ev); }));
  handle('dive:ready', () => { uiReady = true; return true; });
  handle('dive:answer', (e, id, r) => { answers.get(id)?.(r || {}); return true; });
  handle('dive:order', (e, what, on) => { if (!link) throw new Error('Dive gibt es nur auf dem Mac.'); return link.order(what, on); });
  handle('dive:front', () => { win?.show(); win?.focus(); return true; });
  if (dive) for (const [n, fn] of Object.entries(dive.api)) handle('dive:' + n, (e, ...a) => fn(e, ...a));
}

// Eine Aufgabe von Dive läuft als normaler Chat in der Oberfläche: mit deinem Modell, deinen Freigaben und sichtbar im Verlauf.
async function diveTask({ text, signal }) {
  if (!win || win.isDestroyed()) createWindow();
  for (let i = 0; i < 100 && !uiReady; i++) await new Promise(r => setTimeout(r, 100));
  if (!uiReady) throw new Error('OpenHarness ist noch nicht bereit.');
  const id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), send = t => { if (win && !win.isDestroyed()) win.webContents.send('dive:event', { t, id, text }); };
  try {
    return await new Promise((res, rej) => {
      answers.set(id, r => r.error ? rej(new Error(r.error)) : res(r.text || ''));
      signal.addEventListener('abort', () => { send('task-stop'); rej(new Error('Angehalten.')); }, { once: true });
      send('task');
    });
  } finally { answers.delete(id); }
}

function createWindow() {
  uiReady = false;
  const mac = process.platform === 'darwin';
  win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 720, minHeight: 520, backgroundColor: '#050506', show: false, title: 'OpenHarness',
    icon: path.join(WEB, 'shared', 'brand', 'openharness-icon.png'),
    ...(mac ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 22, y: 22 }, vibrancy: 'under-window', visualEffectState: 'active' } : {}),
    ...(process.platform === 'win32' ? { backgroundMaterial: 'acrylic' } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true, backgroundThrottling: false },
  });
  win.webContents.on('did-start-loading', () => { uiReady = false; });
  win.on('closed', () => { win = null; uiReady = false; for (const f of answers.values()) f({ error: 'Das Fenster von OpenHarness wurde geschlossen.' }); });
  win.once('ready-to-show', () => win.show());
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('oh://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.loadURL('oh://app/index.html' + (mac ? '?mac=1' : ''));
  if (process.env.OH_DEVTOOLS) win.webContents.openDevTools({ mode: 'detach' });
  return win;
}

app.whenReady().then(async () => {
  const CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data: mediastream:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'";
  const PREVIEW_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'";
  protocol.handle('oh', async req => {
    const u = new URL(req.url); const f = path.normalize(path.join(WEB, decodeURIComponent(u.pathname)));
    if (!f.startsWith(WEB)) return new Response('Verboten', { status: 403 });
    const r = await net.fetch(pathToFileURL(f).href).catch(() => null);
    if (!r || !r.ok) return new Response('Nicht gefunden', { status: 404 });
    const h = new Headers(r.headers); h.set('content-security-policy', u.pathname === '/preview.html' ? PREVIEW_CSP : CSP);
    if (f.endsWith('.js')) h.set('content-type', 'text/javascript; charset=utf-8');
    return new Response(r.body, { status: 200, headers: h });
  });
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(['clipboard-sanitized-write', 'media', 'display-capture', 'clipboard-read'].includes(perm)));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { label: 'Ablage', submenu: [{ label: 'Neuer Chat', accelerator: 'CmdOrCtrl+N', click: () => win?.webContents.send('menu', 'new') }, { label: 'Einstellungen …', accelerator: 'CmdOrCtrl+,', click: () => win?.webContents.send('menu', 'settings') }, { type: 'separator' }, { role: process.platform === 'darwin' ? 'close' : 'quit', label: process.platform === 'darwin' ? 'Fenster schließen' : 'Beenden' }] },
    { label: 'Bearbeiten', submenu: [{ role: 'undo', label: 'Widerrufen' }, { role: 'redo', label: 'Wiederholen' }, { type: 'separator' }, { role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einsetzen' }, { role: 'selectAll', label: 'Alles auswählen' }] },
    { label: 'Ansicht', submenu: [{ role: 'resetZoom', label: 'Originalgröße' }, { role: 'zoomIn', label: 'Vergrößern' }, { role: 'zoomOut', label: 'Verkleinern' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Vollbild' }, { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge' }] },
  ]));
  await boot();
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { harness?.stop(); local?.shutdown?.(); dive?.stopAll?.('quit'); if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { local?.shutdown?.(); link?.close(); });
