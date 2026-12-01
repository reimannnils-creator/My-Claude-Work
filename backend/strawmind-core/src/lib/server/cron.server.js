// Geplante Arbeiten: Agenten-Ticks, lebende Dokumente, Wartung, Selbsttest.
import { clip, nowIso, htmlToText, pageItems, listAll, addMinutes } from "@/lib/server/util.server";
import { loadSettings, modelsFrom } from "@/lib/server/plans.server";
import { complete } from "@/lib/server/llm.server";
import { tickAll, runTask } from "@/lib/server/agent.server";

const SCHEDULE_MS = { hourly: 3600e3, daily: 86400e3, weekly: 7 * 86400e3 };

async function fetchText(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; StrawMindBot/2.0)" }, signal: ctrl.signal });
    if (!res.ok) return `(Quelle ${url} antwortet mit ${res.status})`;
    const type = res.headers.get("content-type") || "";
    const raw = await res.text();
    return clip(/html/.test(type) ? htmlToText(raw) : raw, 15000);
  } catch (e) {
    return `(Quelle ${url} nicht erreichbar: ${e.message})`;
  } finally {
    clearTimeout(timer);
  }
}

// Aktualisiert ein lebendes Dokument aus seinen Quellen. Gibt true zurück, wenn sich der Inhalt geändert hat.
export async function refreshDoc(caller, doc) {
  const sr = caller.asServiceRole;
  const models = modelsFrom(await loadSettings(sr));
  const sources = [];
  for (const url of (doc.source_urls || []).slice(0, 5)) sources.push(`Quelle: ${url}\n${await fetchText(url)}`);
  if (!sources.length) {
    await sr.entities.LivingDoc.update(doc.id, { last_updated: nowIso() });
    return false;
  }
  const { message } = await complete(caller, {
    model: models.pro,
    messages: [
      {
        role: "system",
        content: `Du pflegst ein „lebendes Dokument“ in Markdown. Aktualisiere es anhand der neuen Quelleninhalte:
- Behalte Aufbau, Überschriften und Ton bei, ändere nur, was die Quellen wirklich hergeben.
- Neue Fakten mit Datum ergänzen, veraltete Angaben korrigieren, nichts erfinden.
- Ist das Dokument leer, baue eine gut gegliederte erste Fassung.
- Gibt es nichts Neues, antworte exakt mit: UNVERÄNDERT
- Sonst gib nur das vollständige neue Dokument aus (Markdown, ohne Codeblock).`,
      },
      { role: "user", content: `Titel: ${doc.title}\n\nAktuelle Fassung:\n${clip(doc.content || "(leer)", 40000)}\n\nQuellen (Stand ${nowIso().slice(0, 16).replace("T", " ")} UTC):\n\n${sources.join("\n\n---\n\n")}` },
    ],
    maxTokens: 12000,
    signal: AbortSignal.timeout(75000),
  });
  const next = (message.content || "").trim();
  if (!next || /^UNVERÄNDERT\s*$/i.test(next) || next === (doc.content || "").trim()) {
    await sr.entities.LivingDoc.update(doc.id, { last_updated: nowIso() });
    return false;
  }
  if (doc.content) {
    await sr.entities.DocVersion.create({ doc_id: doc.id, owner_id: doc.owner_id || doc.created_by_id, content: doc.content, version: doc.version || 0 });
    const old = pageItems(await sr.entities.DocVersion.filter({ doc_id: doc.id }, { sort: "-version", limit: 100 }));
    for (const v of old.slice(20)) await sr.entities.DocVersion.delete(v.id).catch(() => {});
  }
  await sr.entities.LivingDoc.update(doc.id, { content: next, version: (doc.version || 0) + 1, last_updated: nowIso() });
  return true;
}

export async function docsTick(caller, { stopStartingAt = Date.now() + 150e3 } = {}) {
  const sr = caller.asServiceRole;
  const docs = await listAll(sr.entities.LivingDoc, {}, "last_updated", 300);
  const due = docs.filter((d) => (d.source_urls || []).length && (!d.last_updated || Date.now() - new Date(d.last_updated).getTime() >= (SCHEDULE_MS[d.schedule] || SCHEDULE_MS.daily) - 5 * 60e3));
  const start = Date.now();
  let changed = 0;
  let done = 0;
  for (const d of due) {
    if (Date.now() > stopStartingAt) break;
    try {
      if (await refreshDoc(caller, d)) changed++;
    } catch { /* nächstes Mal */ }
    done++;
  }
  return { due: due.length, processed: done, changed };
}

export async function maintenance(caller) {
  const sr = caller.asServiceRole;
  const out = { plans_reset: 0, locks_freed: 0, notifications_deleted: 0, orphans_deleted: 0, ledger_deleted: 0 };
  // Abgelaufene Pläne zurücksetzen
  const accounts = await listAll(sr.entities.Account, { plan: { $ne: "free" } }, "-created_date", 2000);
  for (const a of accounts) {
    if (a.plan_expires_at && new Date(a.plan_expires_at) < new Date()) {
      await sr.entities.Account.update(a.id, { plan: "free", plan_source: "free", plan_expires_at: null });
      out.plans_reset++;
    }
  }
  // Hängende Sperren lösen
  const tasks = await listAll(sr.entities.AgentTask, { status: { $in: ["queued", "running"] } }, "-updated_date", 500);
  for (const t of tasks) {
    if (t.lock_until && new Date(t.lock_until) < new Date(Date.now() - 10 * 60e3)) {
      await sr.entities.AgentTask.update(t.id, { lock_until: null, lock_id: "" });
      out.locks_freed++;
    }
  }
  // Alte gelesene Mitteilungen (> 60 Tage)
  const cutoff = new Date(Date.now() - 60 * 86400e3).toISOString();
  const oldNotes = await listAll(sr.entities.Notification, { read: true, created_date: { $lt: cutoff } }, "created_date", 1000);
  for (const n of oldNotes) { await sr.entities.Notification.delete(n.id).catch(() => {}); out.notifications_deleted++; }
  // Verbrauchsbuch älter als 13 Monate
  const ledgerCut = new Date(Date.now() - 400 * 86400e3).toISOString();
  try {
    const r = await sr.entities.UsageLedger.deleteMany({ created_date: { $lt: ledgerCut } });
    out.ledger_deleted = r?.deleted || r?.count || 0;
  } catch { /* optional */ }
  // Verlaufseinträge erledigter Aufgaben verkleinern: bei sehr alten Aufgaben (> 90 Tage) Ereignisse löschen
  const oldTasks = await listAll(sr.entities.AgentTask, { status: { $in: ["done", "stopped", "failed"] }, updated_date: { $lt: new Date(Date.now() - 90 * 86400e3).toISOString() } }, "updated_date", 200);
  for (const t of oldTasks) {
    try { await sr.entities.AgentEvent.deleteMany({ task_id: t.id, kind: { $in: ["tool", "result", "thought"] } }); out.orphans_deleted++; } catch { /* weiter */ }
  }
  return out;
}

export async function agentsTick(caller, origin) {
  return tickAll(caller, { totalBudgetMs: 200000, origin });
}

// Ein Abschnitt einer bestimmten Aufgabe (ausgelöst vom Workflow "Agent arbeitet"). Endet sicher vor 5 Minuten.
export async function agentRunOne(caller, taskId, origin) {
  const r = await runTask(caller, String(taskId || ""), { budgetMs: 180000, maxIterations: 40, origin, deadline: Date.now() + 250000 });
  return { task_id: taskId, status: r.status, iterations: r.iterations || 0, reason: r.reason || null };
}

// Stündlich: hängengebliebene oder fällige Agenten-Aufgaben nachholen, dann lebende Dokumente.
export async function hourly(caller, origin) {
  const start = Date.now();
  const agents = await tickAll(caller, { totalBudgetMs: 100000, origin });
  const docs = await docsTick(caller, { stopStartingAt: start + 180e3 });
  return { agents, docs };
}

// Für den Workflow "Agent wartet": wann geht es weiter?
export async function sleepInfo(caller, taskId) {
  const t = await caller.asServiceRole.entities.AgentTask.get(String(taskId || "")).catch(() => null);
  if (!t) return { status: "missing", next_run_at: nowIso() };
  const at = t.next_run_at && new Date(t.next_run_at) > new Date() ? t.next_run_at : nowIso();
  return { status: t.status, next_run_at: at };
}

// Kleiner Selbsttest ohne Kosten: Datenbank, Einstellungen, Gateway-Verbindung (ohne Modellaufruf).
export async function selfTest(caller) {
  const sr = caller.asServiceRole;
  const res = { time: nowIso(), entities: {}, gateway: null };
  for (const e of ["Account", "Chat", "AgentTask", "AgentEvent", "AgentFile", "AppSetting", "LivingDoc", "Media", "CloudFile"]) {
    try { res.entities[e] = await sr.entities[e].count({}); } catch (err) { res.entities[e] = `Fehler: ${err.message}`; }
  }
  try {
    const conn = sr.aiGateway.connection();
    res.gateway = { ok: !!conn?.token && !!conn?.baseURL, base: conn?.baseURL ? new URL(conn.baseURL).host : null };
  } catch (e) {
    res.gateway = { ok: false, error: e.message };
  }
  return res;
}

export const _internal = { addMinutes };
