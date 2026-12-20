// Schmale, geprüfte Brücke in die Oberfläche. Kein Node-Zugriff im Renderer.
const { contextBridge, ipcRenderer } = require('electron');
const ALLOWED = /^(info|settings|keys:(set|test)|models|prompt|sessions|session(:(new|rename|delete|rewind))?|approve|stop|run|commands|memory:(list|read|write|remove|clear)|pick-folder|voices|tts|local:\w+|dive:\w+)$/;
contextBridge.exposeInMainWorld('oh', {
  invoke: (ch, ...a) => { if (!ALLOWED.test(ch)) throw new Error('Kanal nicht erlaubt: ' + ch); return ipcRenderer.invoke(ch, ...a); },
  on: (ch, fn) => {
    if (!/^(run:\w+|local:event|dive:event|menu)$/.test(ch)) throw new Error('Kanal nicht erlaubt: ' + ch);
    const l = (e, v) => fn(v); ipcRenderer.on(ch, l); return () => ipcRenderer.removeListener(ch, l);
  },
  platform: process.platform,
});
