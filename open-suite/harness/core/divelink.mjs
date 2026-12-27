// Leitung zu Dive, der Mac-App mit dem Ring um den Zeiger. Dive gehört zu OpenHarness, läuft aber als eigenes Programm,
// weil macOS die Freigaben (Bedienungshilfen, Bildschirm, Mikrofon) nur der App gibt, die sie wirklich braucht.
// Die Leitung ist ein Unix-Socket im Benutzerordner (Rechte 0600), Zeile für Zeile JSON. Nichts davon geht ins Netz.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

export const BUNDLE = 'com.nilsreimann.wirbel'; // alter Name, daran hängen die Freigaben

/** Wo Dive liegt: im Programme-Ordner (dort bleiben die Freigaben gültig), sonst im Paket von OpenHarness. */
export function findDive({ home, resources, exists = fs.existsSync, override = process.env.DIVE_APP }) {
  return [override, '/Applications/Dive.app', home && path.join(home, 'Applications', 'Dive.app'), resources && path.join(resources, 'Dive.app')]
    .find(p => p && exists(path.join(p, 'Contents', 'MacOS', 'Dive'))) || null;
}

/**
 * onTask({ id, text, signal }) → Antworttext. Wirft es, bekommt Dive die Meldung.
 * onState(state) bei jeder Änderung.
 */
export function createLink({ socket, app, launch, onTask, onState = () => {} }) {
  let peer = null, server = null; const running = new Map();
  const state = { installed: false, connected: false, phase: 'zu', watching: '', speaks: false, ready: false, version: '' };
  const changed = p => { Object.assign(state, p); onState({ ...state }); };
  const send = o => { if (!peer || peer.destroyed) return false; peer.write(JSON.stringify(o) + '\n'); return true; };

  async function handle(o, from) {
    if (o.do === 'hello' || o.do === 'state') { const { phase, watching, speaks, ready, version } = o; return changed(Object.fromEntries(Object.entries({ connected: true, phase, watching, speaks, ready, version }).filter(([, v]) => v !== undefined))); }
    if (o.do === 'stop') return running.get(o.id)?.abort();
    if (o.do !== 'task' || typeof o.text !== 'string') return;
    const ac = new AbortController(); running.set(o.id, ac);
    const back = r => { if (!from.destroyed) from.write(JSON.stringify({ id: o.id, ...r }) + '\n'); };
    try { back({ text: String(await onTask({ id: o.id, text: o.text.slice(0, 20000), signal: ac.signal }) || '').slice(0, 20000) }); }
    catch (e) { back({ error: String(e?.message || e).slice(0, 400) }); }
    finally { running.delete(o.id); }
  }

  function accept(s) {
    if (peer && !peer.destroyed) peer.destroy(); // Dive wurde neu gestartet: die neue Verbindung zählt
    peer = s; let rest = ''; s.setEncoding('utf8');
    s.on('data', d => { rest += d; let i; while ((i = rest.indexOf('\n')) >= 0) { const l = rest.slice(0, i); rest = rest.slice(i + 1); let o; try { o = JSON.parse(l); } catch { continue; } if (o && typeof o === 'object') handle(o, s); } if (rest.length > 1e6) rest = ''; });
    s.on('error', () => {});
    s.on('close', () => { if (peer !== s) return; peer = null; for (const ac of running.values()) ac.abort(); running.clear(); changed({ connected: false, phase: 'zu', watching: '' }); });
    changed({ connected: true });
  }

  const locate = () => { const p = app(); if (state.installed !== !!p) changed({ installed: !!p }); return p; };
  async function connected(ms) { for (let t = 0; t < ms; t += 100) { if (state.connected) return true; await new Promise(r => setTimeout(r, 100)); } return state.connected; }

  return {
    async start() {
      fs.mkdirSync(path.dirname(socket), { recursive: true }); fs.rmSync(socket, { force: true });
      server = net.createServer(accept);
      await new Promise((res, rej) => { server.once('error', rej); server.listen(socket, res); });
      try { fs.chmodSync(socket, 0o600); } catch {}
      locate();
    },
    state: () => { locate(); return { ...state }; },
    /** open, close, settings, speaks. Läuft Dive noch nicht, wird es gestartet. */
    async order(what, on = true) {
      if (!['open', 'close', 'settings', 'speaks'].includes(what)) throw new Error('Das kann Dive nicht: ' + what);
      if (!state.connected) {
        if (what === 'close') return { ...state };
        const p = locate(); if (!p) throw new Error('Dive ist auf diesem Mac nicht installiert.');
        await launch(p);
        if (!await connected(12000)) throw new Error('Dive hat sich nicht gemeldet. Diese Fassung ist vielleicht zu alt (nötig ist 6.0).');
      }
      send({ do: what, on: !!on });
      return { ...state };
    },
    close() { for (const ac of running.values()) ac.abort(); peer?.destroy(); server?.close(); fs.rmSync(socket, { force: true }); },
  };
}
