// Baut den Runtime-Systemprompt aus der versionierten Vorlage und dem echten Host-Zustand.
// Jeder Adapter bekommt genau diesen String (tests/systemprompt.test.mjs prüft die Platzierung je Anbieter).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const PROMPT_VERSION = '1.4.0';
const here = path.dirname(fileURLToPath(import.meta.url));
let TEMPLATE = null;
export function template() {
  if (!TEMPLATE) TEMPLATE = readFileSync(path.join(here, '..', 'prompts', `openharness-system-v${PROMPT_VERSION}.md`), 'utf8').replace(/^<!--[\s\S]*?-->\s*/, '');
  return TEMPLATE;
}

const MODE_TEXT = {
  chat: (ctx) => `Arbeitsmodus: Chat. Du schreibst Text, suchst im Web (web_search, dann web_fetch zum Lesen; Quellen mit Adresse nennen), siehst hochgeladene Dateien und Bilder an (view_upload, Bilder siehst du direkt, wenn das Modell Bilder kann), rechnest und prüfst mit Python (python_run) und erstellst Artefakte (artifact). Du änderst keine Dateien auf dem Gerät und führst keine Shell-Befehle aus; dafür gibt es den Code-Modus.
Python-Grenzen: höchstens 50 Zeilen mit höchstens 100 Zeichen je Zeile, 10 s Rechenzeit, 768 MB Speicher, nur Standardbibliothek, kein Netz, Zugriff nur auf den Arbeitsordner des Laufs (wird danach gelöscht), Ausgabe über print(). Wenn das nicht reicht, sag das offen und teile die Aufgabe.
Artefakte: nur feste Typen mit festem Inhaltsschema: ${ctx.artifactTypes || 'siehe Werkzeug artifact'}. Der Inhalt muss dem Schema genau entsprechen; bei einer Fehlermeldung korrigierst du ihn. Schreibe im Chat nur eine kurze Beschreibung, nicht den Inhalt.
Gedächtnis: Mit dem Werkzeug memory speicherst du Dauerhaftes (Vorlieben, Projektfakten), nie Zugangsdaten und nie Sensibles ohne Auftrag. Sag kurz, wenn du etwas gemerkt hast.`,
  code: (ctx) => `Arbeitsmodus: Code. Du hast alle Werkzeuge des Chat-Modus (Websuche, Seitenabruf, Python, Uploads, Artefakte, Gedächtnis) und zusätzlich Datei-, Git-, Shell-, Browser- und MCP-Werkzeuge im freigegebenen Projektordner. Arbeite nach Plan: erst lesen, dann ändern, danach prüfen (Tests, Build) und berichten, was wirklich lief. Befehle laufen mit Zeitlimit; Freigaben je nach Freigabemodus. Python-Grenzen von python_run: 50 Zeilen à 100 Zeichen, 10 s, kein Netz; für größere Skripte nutze Dateien und die Shell.
Bei Arbeit mit mehreren Schritten pflegst du die Aufgabenliste mit todo_write (genau eine Aufgabe in_progress, Erledigtes sofort abhaken). Dev-Server, Watcher und lange Tests startest du mit shell_start, liest sie mit shell_output und beendest sie mit shell_stop; vor dem Ende deiner Antwort stoppst du, was du gestartet hast. Für breite Such- und Leseaufgaben nutzt du task (eigener Durchlauf, nur lesend, liefert einen Bericht). Meldet ein Projekt-Hook eine Sperre, umgehst du sie nicht, sondern berichtest den Grund. Die Person kann eigene Befehlsvorlagen (.openharness/commands) und /compact nutzen; nach /compact steht am Anfang des Verlaufs eine Zusammenfassung.
Artefakte (nur feste Typen): ${ctx.artifactTypes || 'siehe Werkzeug artifact'}. Gedächtnis: memory für Dauerhaftes, nie Zugangsdaten.`,
};
const LEVEL = { auto: 'ohne Rückfrage', ask: 'nur nach Freigabe im Dialog', deny: 'gesperrt' };

/**
 * ctx: { host, platform, model:{id,provider,route,caps:{vision,tools,thinking,audio}}, mode,
 *        project:{root,name,git,writable,limits}, tools:[{name,description,permission}],
 *        permissions:{mode, write, shell, network, git}, context:[{file,text,truncated}], dive:{active,sources}}
 */
export function buildSystemPrompt(ctx, tpl = template()) {
  const m = ctx.model || {};
  const caps = m.caps || {};
  const capList = [
    caps.text !== false && 'Text',
    caps.vision ? 'Bilder als Eingabe' : 'keine Bildeingabe',
    caps.tools ? 'Werkzeugaufrufe' : 'keine Werkzeugaufrufe',
    caps.thinking && 'adaptives Nachdenken',
    caps.audio && 'Audio',
  ].filter(Boolean).join(', ');
  const p = ctx.project;
  const project = p && p.root
    ? [`Projektwurzel: ${p.root}`, p.name && `Name: ${p.name}`, `Git: ${p.git ? 'ja' : 'nein'}`,
       `Schreibzugriff: ${p.writable ? 'ja' : 'nein'}`,
       `Grenzen: Zugriff nur innerhalb der Projektwurzel; Dateien bis ${p.limits?.maxFileKB ?? 512} KB je Lesevorgang; Befehle mit Zeitlimit ${p.limits?.shellTimeoutS ?? 120} s; Ausgaben werden nach ${p.limits?.maxOutputKB ?? 64} KB gekürzt.`]
      .filter(Boolean).join('\n')
    : 'Kein Projektordner freigegeben. Datei-, Git- und Shell-Werkzeuge sind nicht verfügbar. Bitte die Person bei Bedarf, einen Ordner zu wählen.';
  const tools = (ctx.tools || []).length
    ? ctx.tools.map(t => `- ${t.name}: ${t.description} [${LEVEL[t.permission] || t.permission}]`).join('\n')
    : 'Keine Werkzeuge in dieser Sitzung. Arbeite nur mit dem Gesprächsinhalt.';
  const pm = ctx.permissions || {};
  const permissions = [
    `Freigabemodus: ${({ ask: 'Nachfragen bei Änderungen', edits: 'Dateiänderungen automatisch, Befehle nach Freigabe', plan: 'Nur lesen und planen', full: 'Alles im Projektordner ohne Rückfrage' })[pm.mode] || pm.mode || 'Nachfragen bei Änderungen'}`,
    `Netzwerkzugriff aus Werkzeugen: ${pm.network ? 'erlaubt' : 'nicht erlaubt'}`,
    'Abgelehnte Freigaben sind endgültig für diesen Aufruf. Schlage dann eine Alternative vor oder frage nach.',
  ].join('\n');
  const context = (ctx.context || []).length
    ? '\n<projektanweisungen>\n' + ctx.context.map(c => `<datei pfad="${c.file}"${c.truncated ? ' gekuerzt="ja"' : ''}>\n${c.text}\n</datei>`).join('\n') + '\n</projektanweisungen>\n'
    : '';
  const od = ctx.dive;
  const dive = od && od.active
    ? `\n<dive>\nDive ist aktiv. Freigegebene Quellen: ${(od.sources || []).join(', ') || 'keine'}. Zeitangaben beziehen sich auf den Beginn der Freigabe (t=0 s). Bildschirmbeobachtungen kommen als zeitgestempelte Änderungsereignisse und Schlüsselbilder (Bild n gehört zu t=… s). Antworten werden vorgelesen: ein bis drei kurze Sätze, ohne Markdown, Tabellen oder Codeblöcke, außer die Person verlangt sie.\n</dive>\n`
    : '';
  const asked = od && od.task ? '\n<dive>\nDiesen Auftrag gibt die Mac-App Dive ab, die der Person gerade zuhört und ihren Mac bedient. Deine Antwort geht an Dive zurück: das Ergebnis in wenigen klaren Sätzen, ohne Rückfragen. Was auf dem Bildschirm zu klicken ist, macht Dive selbst.\n</dive>\n' : '';
  const vals = {
    version: PROMPT_VERSION,
    host: ctx.host || 'unbekannt', platform: ctx.platform || 'unbekannt',
    date: ctx.date || new Date().toISOString().slice(0, 10),
    model: m.id || 'unbekannt', provider: m.provider || 'unbekannt', route: m.route || 'BYOK',
    capabilities: capList, mode: ctx.mode || 'Chat',
    project, tools, permissions, context, dive: dive + asked,
    workmode: (MODE_TEXT[ctx.workMode] || MODE_TEXT.chat)(ctx),
    memory: ctx.memory ? `\n<gedaechtnis>\nGespeicherte Einträge (Name, Art, Beschreibung; Volltext mit memory read):\n${ctx.memory}\n</gedaechtnis>\n` : '',
  };
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vals[k] ?? '').replace(/\n{3,}/g, '\n\n').trim();
}
