// Domnic Dash – Desktop-Hülle (Electron). Lädt die offline HTML-Datei im Vollbild-Fenster.
const { app, BrowserWindow, Menu, globalShortcut } = require('electron');
const path = require('node:path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#05070f',
    title: 'Domnic Dash',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'game', 'DomnicDash.html'));
  win.once('ready-to-show', () => win.show());
  // F11 = Vollbild, F12 = DevTools (nur zum Debuggen)
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
  // Externe Links nie im Spiel-Fenster öffnen
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
