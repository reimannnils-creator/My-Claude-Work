// Werkzeuge des Agenten (Node). Jeder Aufruf geht durch checkPermission() des Hosts.
// Arten: read (auto), write (Dateien ändern), exec (Befehle), net (Netzwerk), mcp (externe Server).
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';

export const LIMITS = { maxFileKB: 512, maxOutputKB: 64, shellTimeoutS: 120, contextKB: 32 };

// ---------- Pfadsicherheit ----------
export function inside(root, p) {
  const abs = path.resolve(root, p || '.');
  const rel = path.relative(root, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`Pfad liegt außerhalb des Projektordners: ${p}`);
  try { // Symlinks, die hinausführen, abweisen
    const real = fss.realpathSync.native(fss.existsSync(abs) ? abs : path.dirname(abs));
    const rr = path.relative(fss.realpathSync.native(root), real);
    if (rr.startsWith('..') || path.isAbsolute(rr)) throw new Error(`Pfad führt über einen Link aus dem Projektordner: ${p}`);
  } catch (e) { if (/außerhalb|Link/.test(e.message)) throw e; }
  return abs;
}
const cap = (s, kb = LIMITS.maxOutputKB) => s.length > kb * 1024 ? s.slice(0, kb * 1024) + `\n… [gekürzt, ${Math.round(s.length / 1024)} KB gesamt]` : s;
const IGNORE = new Set(['.git', 'node_modules', 'dist', 'build', '.next', '__pycache__', '.venv', 'target', '.cache']);

// ---------- Diff (zeilenbasiert, LCS) ----------
export function unifiedDiff(a, b, file = 'datei', ctx = 3) {
  const A = a == null ? [] : a.split('\n'), B = b.split('\n');
  const n = A.length, m = B.length;
  let ops;
  if (n * m > 4e6) ops = [...A.map(l => ['-', l]), ...B.map(l => ['+', l])];
  else {
    const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    ops = []; let i = 0, j = 0;
    while (i < n && j < m) { if (A[i] === B[j]) { ops.push([' ', A[i]]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push(['-', A[i++]]); else ops.push(['+', B[j++]]); }
    while (i < n) ops.push(['-', A[i++]]); while (j < m) ops.push(['+', B[j++]]);
  }
  const out = [`--- ${a == null ? '/dev/null' : 'a/' + file}`, `+++ b/${file}`];
  let add = 0, del = 0;
  for (let k = 0; k < ops.length;) {
    if (ops[k][0] === ' ') { k++; continue; }
    let s = Math.max(0, k - ctx), e = k;
    while (e < ops.length) { if (ops[e][0] !== ' ') { e++; continue; } let r = e; while (r < ops.length && ops[r][0] === ' ') r++; if (r - e > ctx * 2 || r === ops.length) { e = Math.min(ops.length, e + ctx); break; } e = r; }
    let ai = 1, bi = 1; for (let q = 0; q < s; q++) { if (ops[q][0] !== '+') ai++; if (ops[q][0] !== '-') bi++; }
    const hunk = ops.slice(s, e);
    out.push(`@@ -${ai},${hunk.filter(o => o[0] !== '+').length} +${bi},${hunk.filter(o => o[0] !== '-').length} @@`);
    for (const [o, l] of hunk) { out.push(o + l); if (o === '+') add++; if (o === '-') del++; }
    k = e;
  }
  return { diff: out.join('\n'), add, del };
}

// ---------- Hilfen ----------
function run(cmd, args, opts) {
  return new Promise(res => execFile(cmd, args, { maxBuffer: 16 << 20, timeout: 60000, ...opts }, (err, stdout, stderr) => res({ code: err ? (err.code ?? 1) : 0, out: String(stdout || ''), err: String(stderr || '') })));
}
function globToRe(g) {
  let re = ''; for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') { if (g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; } else re += '[^/]*'; }
    else if (c === '?') re += '[^/]'; else if (c === '{') { const e = g.indexOf('}', i); re += '(' + g.slice(i + 1, e).split(',').map(x => x.replace(/[.+^$()|[\]\\]/g, '\\$&')).join('|') + ')'; i = e; }
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}
async function walk(root, dir = root, out = [], max = 20000) {
  let ents; try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (out.length >= max) break;
    if (IGNORE.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(root, p, out, max); else if (e.isFile()) out.push(path.relative(root, p).split(path.sep).join('/'));
  }
  return out;
}
export function cleanEnv() {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/(KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|_AUTH)/i.test(k)) env[k] = v;
  env.OPENHARNESS = '1'; env.GIT_TERMINAL_PROMPT = '0';
  return env;
}

// ---------- Werkzeugdefinitionen ----------
const S = (props, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
export const TOOL_DEFS = [
  { name: 'list_dir', kind: 'read', description: 'Listet Dateien und Ordner eines Verzeichnisses im Projekt.', schema: S({ path: { type: 'string', description: 'Relativer Pfad, Standard "."' } }) },
  { name: 'read_file', kind: 'read', description: 'Liest eine Textdatei mit Zeilennummern. Für große Dateien offset/limit (Zeilen) nutzen.', schema: S({ path: { type: 'string' }, offset: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1 } }, ['path']) },
  { name: 'glob', kind: 'read', description: 'Findet Dateien per Muster, z. B. "src/**/*.js".', schema: S({ pattern: { type: 'string' } }, ['pattern']) },
  { name: 'grep', kind: 'read', description: 'Durchsucht Dateien mit einem regulären Ausdruck. Liefert Datei:Zeile:Inhalt.', schema: S({ pattern: { type: 'string' }, glob: { type: 'string', description: 'Optionales Dateimuster' }, ignore_case: { type: 'boolean' } }, ['pattern']) },
  { name: 'write_file', kind: 'write', description: 'Schreibt eine Datei vollständig (legt sie bei Bedarf an). Erzeugt einen Prüfpunkt und einen Diff.', schema: S({ path: { type: 'string' }, content: { type: 'string' } }, ['path', 'content']) },
  { name: 'edit_file', kind: 'write', description: 'Ersetzt einen exakt einmal vorkommenden Textabschnitt (oder alle mit replace_all). Erzeugt Prüfpunkt und Diff.', schema: S({ path: { type: 'string' }, old_text: { type: 'string' }, new_text: { type: 'string' }, replace_all: { type: 'boolean' } }, ['path', 'old_text', 'new_text']) },
  { name: 'shell', kind: 'exec', description: 'Führt einen Shell-Befehl im Projektordner aus (Zeitlimit, ohne Schlüssel in der Umgebung).', schema: S({ command: { type: 'string' }, timeout_s: { type: 'integer', minimum: 1, maximum: 600 } }, ['command']) },
  { name: 'git_status', kind: 'read', description: 'Zeigt Branch und geänderte Dateien (git status).', schema: S({}) },
  { name: 'git_diff', kind: 'read', description: 'Zeigt den Diff des Arbeitsbaums oder der vorgemerkten Änderungen.', schema: S({ path: { type: 'string' }, staged: { type: 'boolean' } }) },
  { name: 'git_log', kind: 'read', description: 'Zeigt die letzten Commits.', schema: S({ count: { type: 'integer', minimum: 1, maximum: 100 } }) },
  { name: 'git_commit', kind: 'write', description: 'Merkt Dateien vor (Standard: alle Änderungen) und erstellt einen Commit.', schema: S({ message: { type: 'string' }, paths: { type: 'array', items: { type: 'string' } } }, ['message']) },
  { name: 'git_branch', kind: 'write', description: 'Erstellt einen Branch und wechselt dorthin, oder wechselt zu einem bestehenden.', schema: S({ name: { type: 'string' }, create: { type: 'boolean' } }, ['name']) },
  { name: 'web_fetch', kind: 'net', description: 'Lädt eine öffentliche Webseite (GET) und gibt lesbaren Text zurück.', schema: S({ url: { type: 'string' } }, ['url']) },
  { name: 'use_skill', kind: 'read', description: 'Lädt die Anleitung eines Skills aus dem Projekt (SKILL.md).', schema: S({ name: { type: 'string' } }, ['name']) },
];

// ---------- Ausführung ----------
export async function runTool(name, input, env) {
  const { root, signal, checkpoint } = env;
  const need = () => { if (!root) throw new Error('Kein Projektordner freigegeben.'); };
  switch (name) {
    case 'list_dir': {
      need(); const dir = inside(root, input.path || '.');
      const ents = await fs.readdir(dir, { withFileTypes: true });
      const rows = await Promise.all(ents.filter(e => e.name !== '.git').sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name)).slice(0, 500)
        .map(async e => e.isDirectory() ? e.name + '/' : `${e.name}  (${(await fs.stat(path.join(dir, e.name)).catch(() => ({ size: 0 }))).size} B)`));
      return rows.join('\n') || '(leer)';
    }
    case 'read_file': {
      need(); const f = inside(root, input.path); const st = await fs.stat(f);
      if (st.size > LIMITS.maxFileKB * 1024 && !input.limit) throw new Error(`Datei ist ${Math.round(st.size / 1024)} KB groß. Bitte offset/limit verwenden.`);
      const buf = await fs.readFile(f);
      if (buf.subarray(0, 8000).includes(0)) return `(Binärdatei, ${st.size} B)`;
      const lines = buf.toString('utf8').split('\n');
      const o = (input.offset || 1) - 1, l = input.limit || lines.length;
      return cap(lines.slice(o, o + l).map((x, i) => `${String(o + i + 1).padStart(5)}\t${x}`).join('\n')) + (o + l < lines.length ? `\n… (${lines.length} Zeilen gesamt)` : '');
    }
    case 'glob': {
      need(); const re = globToRe(input.pattern);
      const files = (await walk(root)).filter(f => re.test(f) || re.test(f.split('/').pop()));
      return files.slice(0, 500).join('\n') || '(keine Treffer)';
    }
    case 'grep': {
      need(); let re; try { re = new RegExp(input.pattern, input.ignore_case ? 'i' : ''); } catch (e) { throw new Error('Ungültiger Ausdruck: ' + e.message); }
      const g = input.glob ? globToRe(input.glob) : null; const out = [];
      for (const f of await walk(root)) {
        if (g && !g.test(f) && !g.test(f.split('/').pop())) continue;
        if (signal?.aborted) break;
        let t; try { const b = await fs.readFile(path.join(root, f)); if (b.length > 2e6 || b.subarray(0, 4000).includes(0)) continue; t = b.toString('utf8'); } catch { continue; }
        t.split('\n').forEach((l, i) => { if (out.length < 400 && re.test(l)) out.push(`${f}:${i + 1}:${l.slice(0, 300)}`); });
        if (out.length >= 400) break;
      }
      return out.join('\n') || '(keine Treffer)';
    }
    case 'write_file': case 'edit_file': {
      need(); const f = inside(root, input.path);
      let before = null; try { before = await fs.readFile(f, 'utf8'); } catch {}
      let after;
      if (name === 'write_file') after = input.content;
      else {
        if (before == null) throw new Error('Datei existiert nicht: ' + input.path);
        const cnt = before.split(input.old_text).length - 1;
        if (!cnt) throw new Error('old_text kommt in der Datei nicht vor.');
        if (cnt > 1 && !input.replace_all) throw new Error(`old_text kommt ${cnt}-mal vor. Mehr Kontext angeben oder replace_all setzen.`);
        after = input.replace_all ? before.split(input.old_text).join(input.new_text) : before.replace(input.old_text, () => input.new_text);
      }
      checkpoint?.({ path: input.path, before });
      await fs.mkdir(path.dirname(f), { recursive: true });
      await fs.writeFile(f, after);
      const d = unifiedDiff(before, after, input.path);
      return { text: `${before == null ? 'Angelegt' : 'Geändert'}: ${input.path} (+${d.add} −${d.del})`, diff: d.diff };
    }
    case 'shell': {
      need();
      return await new Promise(res => {
        const isWin = process.platform === 'win32';
        const p = spawn(isWin ? 'cmd.exe' : (process.env.SHELL || '/bin/bash'), isWin ? ['/d', '/s', '/c', input.command] : ['-lc', input.command], { cwd: root, env: cleanEnv(), windowsHide: true });
        let out = ''; const add = d => { if (out.length < LIMITS.maxOutputKB * 1024 * 2) out += d; };
        p.stdout.on('data', add); p.stderr.on('data', add);
        const kill = () => { try { isWin ? spawn('taskkill', ['/pid', p.pid, '/t', '/f']) : p.kill('SIGTERM'); } catch {} };
        const t = setTimeout(() => { out += `\n[Zeitlimit ${input.timeout_s || LIMITS.shellTimeoutS} s erreicht, Prozess beendet]`; kill(); }, (input.timeout_s || LIMITS.shellTimeoutS) * 1000);
        signal?.addEventListener('abort', kill, { once: true });
        p.on('close', code => { clearTimeout(t); res(cap(`$ ${input.command}\n${out}\n[Exit-Code ${code}]`)); });
        p.on('error', e => { clearTimeout(t); res(`Fehler: ${e.message}`); });
      });
    }
    case 'git_status': { need(); const r = await run('git', ['status', '--short', '--branch'], { cwd: root }); if (r.code) throw new Error(r.err || 'Kein Git-Repository'); return r.out || '(sauber)'; }
    case 'git_diff': { need(); const a = ['diff', '--no-color']; if (input.staged) a.push('--staged'); if (input.path) a.push('--', input.path); const r = await run('git', a, { cwd: root }); if (r.code) throw new Error(r.err); return { text: cap(r.out) || '(keine Änderungen)', diff: r.out }; }
    case 'git_log': { need(); const r = await run('git', ['log', `-${input.count || 15}`, '--pretty=format:%h %ad %an %s', '--date=short'], { cwd: root }); if (r.code) throw new Error(r.err); return r.out; }
    case 'git_commit': {
      need(); const add = await run('git', ['add', ...(input.paths?.length ? ['--', ...input.paths] : ['-A'])], { cwd: root }); if (add.code) throw new Error(add.err);
      const r = await run('git', ['commit', '-m', input.message], { cwd: root }); if (r.code) throw new Error(r.err || r.out); return r.out;
    }
    case 'git_branch': { need(); const r = await run('git', input.create ? ['switch', '-c', input.name] : ['switch', input.name], { cwd: root }); if (r.code) throw new Error(r.err); return r.err || r.out || `Branch: ${input.name}`; }
    case 'web_fetch': {
      const u = new URL(input.url); if (!/^https?:$/.test(u.protocol)) throw new Error('Nur http/https.');
      if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[?::1)/.test(u.hostname)) throw new Error('Lokale Adressen sind gesperrt.');
      const r = await fetch(u, { signal, redirect: 'follow', headers: { 'user-agent': 'OpenHarness/1.0' } });
      const ct = r.headers.get('content-type') || ''; const t = await r.text();
      const text = /html/.test(ct) ? t.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n\s*\n+/g, '\n\n') : t;
      return cap(`HTTP ${r.status} ${u}\n\n${text.trim()}`, 48);
    }
    case 'use_skill': {
      const sk = (env.skills || []).find(s => s.name === input.name);
      if (!sk) throw new Error(`Skill nicht gefunden: ${input.name}. Verfügbar: ${(env.skills || []).map(s => s.name).join(', ') || 'keine'}`);
      return cap(await fs.readFile(sk.file, 'utf8'));
    }
  }
  if (env.mcp && name.startsWith('mcp__')) return env.mcp.call(name, input, signal);
  throw new Error('Unbekanntes Werkzeug: ' + name);
}

// ---------- Projektkontext ----------
export async function projectInfo(root) {
  if (!root) return null;
  const git = fss.existsSync(path.join(root, '.git'));
  let writable = true; try { await fs.access(root, fss.constants.W_OK); } catch { writable = false; }
  return { root, name: path.basename(root), git, writable, limits: LIMITS };
}
export async function projectContext(root) {
  if (!root) return [];
  const out = [];
  for (const f of ['AGENTS.md', 'CLAUDE.md', '.openharness/OPENHARNESS.md']) {
    try {
      const t = await fs.readFile(path.join(root, f), 'utf8');
      const max = LIMITS.contextKB * 1024;
      out.push({ file: f, text: t.length > max ? t.slice(0, max) : t, truncated: t.length > max, size: t.length });
    } catch {}
  }
  return out;
}
export async function discoverSkills(root) {
  if (!root) return [];
  const out = [];
  for (const d of ['.openharness/skills', '.claude/skills', '.agents/skills']) {
    let ents; try { ents = await fs.readdir(path.join(root, d), { withFileTypes: true }); } catch { continue; }
    for (const e of ents) if (e.isDirectory()) {
      const file = path.join(root, d, e.name, 'SKILL.md');
      try {
        const t = await fs.readFile(file, 'utf8');
        const desc = (t.match(/^description:\s*(.+)$/m) || [])[1] || t.split('\n').find(l => l.trim() && !l.startsWith('---') && !l.startsWith('#')) || '';
        if (!out.some(s => s.name === e.name)) out.push({ name: e.name, description: desc.trim().slice(0, 200), file, dir: d });
      } catch {}
    }
  }
  return out;
}
// Eigene Befehlsvorlagen: .openharness/commands/*.md (oder .claude/commands), „$ARGUMENTS“ wird ersetzt.
export async function discoverCommands(root) {
  if (!root) return [];
  const out = [];
  for (const d of ['.openharness/commands', '.claude/commands', '.agents/commands']) {
    let ents; try { ents = await fs.readdir(path.join(root, d), { withFileTypes: true }); } catch { continue; }
    for (const e of ents) if (e.isFile() && e.name.endsWith('.md')) {
      const name = e.name.slice(0, -3); if (!/^[\w-]{1,40}$/.test(name) || out.some(c => c.name === name)) continue;
      try { const t = (await fs.readFile(path.join(root, d, e.name), 'utf8')).slice(0, 16000); const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(t); const desc = m ? (/^description:\s*(.+)$/m.exec(m[1]) || [])[1] || '' : ''; out.push({ name, description: desc.trim().slice(0, 140), template: (m ? m[2] : t).trim() }); } catch {}
    }
  }
  return out;
}
