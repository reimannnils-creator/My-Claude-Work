// Python in einer virtuellen Umgebung: höchstens 50 Zeilen mit je höchstens 100 Zeichen.
// Isoliert (-I), eigenes Arbeitsverzeichnis, bereinigte Umgebung (keine Schlüssel), Zeit- und Speichergrenzen, Netz aus (unshare), Ausgabe begrenzt.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';

export const PY_LIMITS = { lines: 50, cols: 100, seconds: 10, memMB: 768, outKB: 64 };
const run = (cmd, args, o = {}) => new Promise(res => execFile(cmd, args, { timeout: 60000, ...o }, (e, so, se) => res({ ok: !e, so, se })));

export function checkCode(code) {
  const src = String(code ?? '').replace(/\r\n/g, '\n').replace(/\n+$/, '');
  if (!src.trim()) return 'Leerer Code.';
  const lines = src.split('\n');
  if (lines.length > PY_LIMITS.lines) return `Zu viele Zeilen: ${lines.length} (höchstens ${PY_LIMITS.lines}). Bitte kürzen oder in mehrere Aufrufe teilen.`;
  const long = lines.findIndex(l => [...l].length > PY_LIMITS.cols);
  if (long >= 0) return `Zeile ${long + 1} hat ${[...lines[long]].length} Zeichen (höchstens ${PY_LIMITS.cols}). Bitte umbrechen.`;
  return null;
}
const BOOT = `import sys, os, runpy
_ok = tuple(os.path.realpath(p) for p in {sys.prefix, sys.base_prefix, sys.exec_prefix, sys.base_exec_prefix}) + (os.path.realpath(os.getcwd()),)
_blocked = {"os.system", "os.exec", "os.spawn", "os.posix_spawn", "os.fork", "os.forkpty", "subprocess.Popen", "ctypes.dlopen", "ctypes.dlsym", "socket.connect", "socket.bind", "os.remove", "os.rmdir", "os.rename", "os.chmod", "os.symlink", "os.link"}
def _hook(ev, args):
    if ev == "open":
        p = args[0]
        if isinstance(p, int): return
        if isinstance(p, bytes): p = os.fsdecode(p)
        if not isinstance(p, str): return
        r = os.path.realpath(p)
        if not any(r == b or r.startswith(b + os.sep) for b in _ok): raise PermissionError("Zugriff außerhalb der Arbeitsumgebung gesperrt: " + p)
    elif ev in _blocked: raise PermissionError("In dieser Umgebung gesperrt: " + ev)
sys.addaudithook(_hook)
sys.argv = ["main.py"]
import traceback
try:
    runpy.run_path("main.py", run_name="__main__")
except SystemExit:
    raise
except BaseException as e:
    tb = [f for f in traceback.extract_tb(e.__traceback__) if f.filename.endswith("main.py")]
    print("Traceback (most recent call last):", file=sys.stderr)
    for l in traceback.format_list(tb): print(l, end="", file=sys.stderr)
    print("".join(traceback.format_exception_only(type(e), e)), end="", file=sys.stderr)
    sys.exit(1)
`;
let envReady = null, netIso = null;
async function ensureVenv(dataDir) {
  const dir = path.join(dataDir, 'pyenv'); const py = path.join(dir, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  if (envReady === py) return py;
  try { await fs.access(py); } catch {
    const base = process.platform === 'win32' ? 'python' : 'python3';
    const r = await run(base, ['-m', 'venv', '--without-pip', dir]); if (!r.ok) throw new Error('Python ist auf diesem Gerät nicht installiert oder die virtuelle Umgebung konnte nicht angelegt werden. ' + String(r.se || '').slice(0, 200));
  }
  envReady = py; return py;
}
async function canUnshare() { if (netIso !== null) return netIso; if (process.platform !== 'linux') return (netIso = false); const r = await run('unshare', ['-rn', 'true'], { timeout: 4000 }); return (netIso = r.ok); }

export async function runPython(code, { dataDir, signal } = {}) {
  const bad = checkCode(code); if (bad) return { ok: false, rejected: true, stdout: '', stderr: bad, exit: null, ms: 0 };
  const py = await ensureVenv(dataDir || os.tmpdir());
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'oh-py-'));
  try {
    await fs.writeFile(path.join(work, 'main.py'), String(code).replace(/\r\n/g, '\n').replace(/\n*$/, '\n')); await fs.writeFile(path.join(work, 'boot.py'), BOOT);
    const iso = await canUnshare();
    const env = { PATH: process.env.PATH || '/usr/bin:/bin', LANG: 'C.UTF-8', PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1', HOME: work, TMPDIR: work };
    const lim = `ulimit -t ${PY_LIMITS.seconds}; ulimit -v ${PY_LIMITS.memMB * 1024}; ulimit -f 10240; ulimit -n 64; `;
    const args = process.platform === 'win32' ? [py, '-I', '-B', 'boot.py'] : ['sh', '-c', `${lim}exec ${iso ? 'unshare -rn ' : ''}"${py}" -I -B boot.py`];
    const t0 = Date.now(); let so = '', se = '', trunc = false; const cap = PY_LIMITS.outKB * 1024;
    const r = await new Promise(res => {
      const c = spawn(args[0], args.slice(1), { cwd: work, env, stdio: ['ignore', 'pipe', 'pipe'] });
      const kill = () => { try { c.kill('SIGKILL'); } catch {} };
      const timer = setTimeout(() => { timedOut = true; kill(); }, (PY_LIMITS.seconds + 2) * 1000); let timedOut = false;
      signal?.addEventListener('abort', kill, { once: true });
      c.stdout.on('data', d => { if (so.length < cap) so += d; else trunc = true; }); c.stderr.on('data', d => { if (se.length < cap) se += d; else trunc = true; });
      c.on('close', (code2, sig) => { clearTimeout(timer); res({ code: code2, sig, timedOut }); });
      c.on('error', e => { clearTimeout(timer); res({ code: -1, err: e.message }); });
    });
    const cut = s => s.length > cap ? s.slice(0, cap) + '\n… [gekürzt]' : s;
    let stderr = cut(se);
    const ms = Date.now() - t0; if (r.timedOut || r.sig === 'SIGXCPU' || (r.sig === 'SIGKILL' && ms > PY_LIMITS.seconds * 900) || /CPU time limit/i.test(se)) stderr = `Zeitlimit von ${PY_LIMITS.seconds} s überschritten.\n` + stderr;
    if (r.err) stderr = r.err;
    return { ok: r.code === 0 && !r.timedOut && !r.sig, stdout: cut(so), stderr, exit: r.code, ms, truncated: trunc, network: iso ? 'aus (isoliert)' : 'nicht isoliert' };
  } finally { await fs.rm(work, { recursive: true, force: true }); }
}
export const pyNetworkIsolated = canUnshare;
