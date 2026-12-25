// Projekt-Hooks: eigene Befehle vor und nach Werkzeugaufrufen, beschrieben in .openharness/hooks.json:
// { "before": [{ "match": "write_file|edit_file", "command": "…", "timeout_s": 30 }], "after": [{ "match": "edit_file", "command": "npm run lint" }] }
// Der Befehl bekommt { tool, input, result } als JSON auf stdin. „before“ mit Exit-Code 2 sperrt den Aufruf, stderr nennt den Grund.
// Hooks stammen aus dem Projekt, also aus fremder Hand: Sie laufen erst nach ausdrücklicher Freigabe, und jede Änderung an der Datei fragt neu.
import fs from 'node:fs/promises'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process';
import { cleanEnv } from './tools.mjs';

export async function loadHooks(root) {
  if (!root) return null; let txt; try { txt = await fs.readFile(path.join(root, '.openharness', 'hooks.json'), 'utf8'); } catch { return null; }
  let j; try { j = JSON.parse(txt); } catch (e) { return { error: 'hooks.json ist kein gültiges JSON: ' + e.message }; }
  const pick = l => (Array.isArray(l) ? l : []).slice(0, 20).filter(h => h && typeof h.command === 'string' && h.command.trim()).map(h => { let re; try { re = new RegExp(`^(?:${h.match || '.*'})$`); } catch { re = /^$/; } return { re, match: h.match || '*', command: h.command, timeout: Math.min(300, Math.max(1, +h.timeout_s || 30)) }; });
  const before = pick(j.before), after = pick(j.after); if (!before.length && !after.length) return null;
  return { before, after, sha: crypto.createHash('sha256').update(txt).digest('hex'), summary: [...before.map(h => `vorher  [${h.match}]  ${h.command}`), ...after.map(h => `nachher [${h.match}]  ${h.command}`)].join('\n') };
}
export function runHook(h, payload, root, signal) {
  return new Promise(res => {
    const win = process.platform === 'win32'; const p = spawn(win ? 'cmd.exe' : '/bin/sh', win ? ['/d', '/s', '/c', h.command] : ['-c', h.command], { cwd: root, env: cleanEnv(), windowsHide: true, detached: !win });
    let out = '', err = '', late = false; const kill = () => { try { win ? spawn('taskkill', ['/pid', String(p.pid), '/t', '/f']) : process.kill(-p.pid, 'SIGTERM'); } catch {} };
    const t = setTimeout(() => { late = true; kill(); }, h.timeout * 1000); signal?.addEventListener('abort', kill, { once: true });
    p.stdout.on('data', d => { if (out.length < 4096) out += d; }); p.stderr.on('data', d => { if (err.length < 4096) err += d; }); p.stdin.on('error', () => {});
    p.on('error', e => { clearTimeout(t); res({ code: -1, out: '', err: e.message }); });
    p.on('close', code => { clearTimeout(t); res({ code: late ? -1 : code, out: out.slice(0, 4096).trim(), err: late ? `Zeitlimit von ${h.timeout} s erreicht` : err.slice(0, 4096).trim() }); });
    p.stdin.end(JSON.stringify(payload));
  });
}
