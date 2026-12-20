// Gedächtnis: dauerhafte Notizen als Markdown-Dateien mit Kopf (name, description, type). Bleibt auf diesem Gerät.
import fs from 'node:fs/promises';
import path from 'node:path';

export const MEMORY_LIMITS = { notes: 200, bodyChars: 4000, descChars: 160 };
const TYPES = ['user', 'feedback', 'project', 'reference'];
// Zugangsdaten gehören nie ins Gedächtnis
const SECRET = /(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|xi-[a-z0-9]{10,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|\b(?:api[_ -]?key|passwort|password|kennwort|token|secret|schlüssel)\b\s*[:=]\s*\S{6,})/i;
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

export class Memory {
  constructor(dir) { this.dir = dir; }
  file(name) { return path.join(this.dir, slug(name) + '.md'); }
  async ensure() { await fs.mkdir(this.dir, { recursive: true }); }
  parse(txt, file) {
    const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(txt); const meta = {}; if (m) for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
    return { name: meta.name || path.basename(file, '.md'), description: meta.description || '', type: meta.type || 'user', updated: +meta.updated || 0, body: (m ? m[2] : txt).trim() };
  }
  async list() {
    await this.ensure(); const out = [];
    for (const f of await fs.readdir(this.dir)) { if (!f.endsWith('.md')) continue; try { const n = this.parse(await fs.readFile(path.join(this.dir, f), 'utf8'), f); out.push({ ...n, body: undefined, size: n.body.length }); } catch {} }
    return out.sort((a, b) => b.updated - a.updated);
  }
  async read(name) { try { return this.parse(await fs.readFile(this.file(name), 'utf8'), this.file(name)); } catch { return null; } }
  async write({ name, description = '', type = 'user', body = '' }) {
    name = String(name || '').trim(); body = String(body || '').trim(); description = String(description || '').replace(/\s+/g, ' ').trim();
    if (!slug(name)) throw new Error('Gedächtnis: Name fehlt.');
    if (!body) throw new Error('Gedächtnis: Inhalt fehlt.');
    if (!TYPES.includes(type)) throw new Error(`Gedächtnis: Art muss ${TYPES.join(', ')} sein.`);
    if (body.length > MEMORY_LIMITS.bodyChars) throw new Error(`Gedächtnis: Inhalt zu lang (höchstens ${MEMORY_LIMITS.bodyChars} Zeichen).`);
    if (description.length > MEMORY_LIMITS.descChars) description = description.slice(0, MEMORY_LIMITS.descChars);
    if (SECRET.test(name + ' ' + description + ' ' + body)) throw new Error('Gedächtnis: Zugangsdaten werden nicht gespeichert. Der Eintrag wurde abgelehnt.');
    await this.ensure(); const existed = !!(await this.read(name));
    if (!existed && (await this.list()).length >= MEMORY_LIMITS.notes) throw new Error(`Gedächtnis ist voll (${MEMORY_LIMITS.notes} Einträge). Bitte erst Einträge löschen.`);
    const txt = `---\nname: ${name}\ndescription: ${description}\ntype: ${type}\nupdated: ${Date.now()}\n---\n\n${body}\n`;
    await fs.writeFile(this.file(name) + '.tmp', txt); await fs.rename(this.file(name) + '.tmp', this.file(name));
    return { name, existed };
  }
  async remove(name) { try { await fs.rm(this.file(name)); return true; } catch { return false; } }
  async clear() { const l = await this.list(); for (const n of l) await this.remove(n.name); return l.length; }
  async search(q) { const t = String(q || '').toLowerCase().trim(); if (!t) return this.list(); const out = []; for (const n of await this.list()) { const full = await this.read(n.name); if (`${full.name} ${full.description} ${full.body}`.toLowerCase().includes(t)) out.push(n); } return out; }
  // Kurzer Index für den Systemprompt (Name, Art, Beschreibung)
  async index(max = 40) { const l = (await this.list()).slice(0, max); return l.length ? l.map(n => `- ${n.name} (${n.type}): ${n.description || 'ohne Beschreibung'}`).join('\n') : ''; }
}
