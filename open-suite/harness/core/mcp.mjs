// Minimaler MCP-Client für lokale stdio-Server (JSON-RPC 2.0, eine Nachricht je Zeile).
// Konfiguration: <Projekt>/.openharness/mcp.json  {"servers":{"name":{"command":"node","args":["srv.js"],"env":{}}}}
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

class StdioServer {
  constructor(name, cfg, cwd) { this.name = name; this.cfg = cfg; this.cwd = cwd; this.id = 0; this.wait = new Map(); this.tools = []; this.log = ''; }
  async start() {
    this.p = spawn(this.cfg.command, this.cfg.args || [], { cwd: this.cwd, env: { ...process.env, ...(this.cfg.env || {}) }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    let buf = '';
    this.p.stdout.on('data', d => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line) continue; let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.id != null && this.wait.has(m.id)) { const w = this.wait.get(m.id); this.wait.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); }
      }
    });
    this.p.stderr.on('data', d => { this.log = (this.log + d).slice(-4000); });
    this.p.on('exit', () => { for (const w of this.wait.values()) w.rej(new Error(`MCP-Server ${this.name} beendet`)); this.wait.clear(); });
    await this.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'OpenHarness', version: '1.0.0' } }, 15000);
    this.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    this.tools = (await this.req('tools/list', {})).tools || [];
    return this;
  }
  send(m) { this.p.stdin.write(JSON.stringify(m) + '\n'); }
  req(method, params, timeout = 120000) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.wait.delete(id); rej(new Error(`MCP ${method}: Zeitlimit`)); }, timeout);
      this.wait.set(id, { res: v => { clearTimeout(t); res(v); }, rej: e => { clearTimeout(t); rej(e); } });
      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }
  stop() { try { this.p.kill(); } catch {} }
}

export class McpHub {
  constructor() { this.servers = new Map(); this.errors = []; }
  async load(root) {
    this.stop(); this.errors = [];
    if (!root) return this;
    let cfg; try { cfg = JSON.parse(await fs.readFile(path.join(root, '.openharness', 'mcp.json'), 'utf8')); } catch { return this; }
    for (const [name, c] of Object.entries(cfg.servers || cfg.mcpServers || {})) {
      if (!c.command) continue;
      try { this.servers.set(name, await new StdioServer(name, c, root).start()); }
      catch (e) { this.errors.push(`${name}: ${e.message}`); }
    }
    return this;
  }
  defs() {
    const out = [];
    for (const [s, srv] of this.servers) for (const t of srv.tools)
      out.push({ name: `mcp__${s}__${t.name}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64), kind: 'mcp', description: `[MCP ${s}] ${t.description || t.name}`, schema: t.inputSchema || { type: 'object', properties: {} }, mcp: { server: s, tool: t.name } });
    return out;
  }
  async call(name, input) {
    const d = this.defs().find(x => x.name === name); if (!d) throw new Error('Unbekanntes MCP-Werkzeug ' + name);
    const r = await this.servers.get(d.mcp.server).req('tools/call', { name: d.mcp.tool, arguments: input });
    const text = (r.content || []).map(c => c.type === 'text' ? c.text : `[${c.type}]`).join('\n');
    if (r.isError) throw new Error(text || 'MCP-Fehler');
    return text;
  }
  stop() { for (const s of this.servers.values()) s.stop(); this.servers.clear(); }
}
