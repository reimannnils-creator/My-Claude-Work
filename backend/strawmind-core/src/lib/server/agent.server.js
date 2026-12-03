// StrawMind-Agent: arbeitet selbstständig und lange (über Minuten bis Tage) an einer Aufgabe.
// Zustand liegt komplett in AgentTask / AgentEvent / AgentFile, damit jeder Lauf dort weitermacht, wo der letzte aufgehört hat.
import { ApiError, clip, nowIso, addMinutes, randomId, str, pageItems } from "@/lib/server/util.server";
import { buildContext, checkLimit, record, agentModel, unitCost } from "@/lib/server/plans.server";
import { complete, estimateTokens, quick } from "@/lib/server/llm.server";
import { PROMPTS, prompt, contextBlock, memoryBlock } from "@/lib/server/prompts.server";
import { toolSchemas, runTool, toolLabel } from "@/lib/server/tools.server";
import { markdownToHtml } from "@/lib/server/files.server";

export const ACTIVE = ["queued", "running", "waiting", "sleeping", "paused"];
const RUNNABLE = ["queued", "running"];

export function publicTask(t, { withTranscript = false } = {}) {
  if (!t) return null;
  const { transcript, lock_id, ...rest } = t;
  return { ...rest, ...(withTranscript ? { transcript } : {}) };
}

// Ereignis-Nummern sind Zeitstempel in Mikrosekunden-Auflösung: eindeutig und steigend,
// auch wenn ein Lauf und eine Nachricht der Person gleichzeitig schreiben.
export async function addEvent(sr, task, kind, title, detail = "", extra = {}) {
  task.event_seq = Math.max(Date.now() * 1000, (task.event_seq || 0) + 1);
  try {
    return await sr.entities.AgentEvent.create({
      task_id: task.id, owner_id: task.owner_id, seq: task.event_seq, kind, title: clip(title, 200), detail: clip(detail, 20000), ...extra,
    });
  } catch {
    return null;
  }
}

// Prüft, ob das Modell erlaubt ist und der Plan Pro-Modelle enthält.
export function assertAgentModel(ctx, model) {
  const m = agentModel(model);
  if (!m) throw new ApiError(400, "Dieses Modell gibt es für den Agenten nicht.", "model");
  if (m.pro && !ctx.unlimited && !ctx.limits.pro_model) {
    throw new ApiError(403, `${m.label} ist ein Pro-Modell und ab dem Plus-Plan verfügbar.`, "plan", { feature: "pro_model" });
  }
  return m;
}

export async function createAgentTask(ctx, { goal, title, kind = "general", chatId = "", model = null, maxSteps = null }) {
  if (!ctx.user.ai_consent_at) throw new ApiError(412, "Bitte stimme zuerst der Nutzung der KI-Dienste zu.", "consent");
  if (ctx.user.kids_mode) throw new ApiError(403, "Der Agent ist im Kindermodus ausgeschaltet.", "kids");
  goal = str(goal, 12000).trim();
  if (goal.length < 5) throw new ApiError(400, "Bitte beschreibe die Aufgabe genauer.", "goal");
  if (!ctx.unlimited) {
    const active = pageItems(await ctx.sr.entities.AgentTask.filter({ owner_id: ctx.user.id, status: { $in: ACTIVE } }, { limit: 100 }));
    if (active.length >= Number(ctx.limits.agent_active || 1)) {
      throw new ApiError(429, `Du hast bereits ${active.length} offene Agenten-Aufgaben (Limit ${ctx.limits.agent_active}). Beende zuerst eine davon.`, "limit");
    }
  }
  if (model) assertAgentModel(ctx, model);
  const kinds = ["general", "research", "document", "presentation", "app"];
  const planMax = ctx.unlimited ? 5000 : Number(ctx.limits.agent_max_steps || 80);
  const task = await ctx.sr.entities.AgentTask.create({
    owner_id: ctx.user.id,
    title: clip(title || goal, 80),
    goal,
    kind: kinds.includes(kind) ? kind : "general",
    status: "queued",
    model: model || ctx.models.agent,
    todos: [],
    transcript: [],
    inbox: [],
    deliverables: [],
    step_count: 0,
    max_steps: Math.min(planMax, Number(maxSteps) || planMax),
    next_run_at: nowIso(),
    started_at: nowIso(),
    event_seq: 0,
    chat_id: chatId || "",
    settings: { errors: 0, notify_email: true },
  });
  await addEvent(ctx.sr, task, "status", "Aufgabe angelegt", goal);
  await ctx.sr.entities.AgentTask.update(task.id, { event_seq: task.event_seq });
  return task;
}

function stateBlock(task, files) {
  const todos = (task.todos || []).map((t) => `- [${t.status === "done" ? "x" : t.status === "in_progress" ? ">" : " "}] ${t.text}`).join("\n") || "(noch kein Plan – lege ihn mit todo_write an)";
  const fileList = files.length ? files.map((f) => `- ${f.path} (${f.content ? f.size + " Zeichen" : "Datei"}, v${f.version || 1})`).join("\n") : "(leer)";
  const deliv = (task.deliverables || []).map((d) => `- ${d.name}`).join("\n") || "(noch keine)";
  return `Aktueller Stand
- Aufgabe: ${task.title}
- Schritte: ${task.step_count} von höchstens ${task.max_steps}
- Gestartet: ${task.started_at}

Plan:
${todos}

Arbeitsordner:
${fileList}

Exportierte Ergebnisse:
${deliv}
${task.progress ? `\nZusammenfassung des bisherigen Verlaufs:\n${task.progress}` : ""}`;
}

async function systemFor(ctx, task, files) {
  const s = ctx.settings;
  const kindPrompt = PROMPTS[`agent_kind_${task.kind}`] ? prompt(s, `agent_kind_${task.kind}`) : "";
  let mem = "";
  if (ctx.user.memory_enabled !== false) {
    const mems = pageItems(await ctx.sr.entities.Memory.filter({ owner_id: ctx.user.id }, { sort: "-created_date", limit: 30 }));
    mem = memoryBlock(mems);
  }
  return [prompt(s, "agent"), kindPrompt, contextBlock(ctx, { device: "computer" }), mem, stateBlock(task, files)].filter(Boolean).join("\n\n");
}

// Hält den Verlauf klein: ab einer Größe wird er zusammengefasst und neu begonnen.
async function compactIfNeeded(ctx, task) {
  if (estimateTokens(task.transcript) < 45000 && JSON.stringify(task.transcript).length < 160000) return false;
  const text = task.transcript
    .map((m) => {
      if (m.role === "tool") return `Werkzeug-Ergebnis: ${clip(m.content, 1200)}`;
      if (m.role === "assistant") return `Agent: ${clip(m.content, 1500)}${m.tool_calls ? "\nWerkzeuge: " + m.tool_calls.map((c) => `${c.function.name}(${clip(c.function.arguments, 300)})`).join("; ") : ""}`;
      return `${m.role === "user" ? "Person/System" : m.role}: ${clip(typeof m.content === "string" ? m.content : JSON.stringify(m.content), 1500)}`;
    })
    .join("\n\n");
  const summary = await quick(ctx.base44, ctx.models.pro, PROMPTS.compact, clip(`${task.progress ? "Frühere Zusammenfassung:\n" + task.progress + "\n\n" : ""}${text}`, 120000), 2500);
  task.progress = summary || task.progress || "";
  task.transcript = [{ role: "user", content: `Aufgabe:\n${task.goal}\n\nDer bisherige Verlauf wurde zusammengefasst (siehe „Aktueller Stand“). Lies bei Bedarf deine Dateien und arbeite weiter.` }];
  return true;
}

function sanitizeTranscript(tr) {
  // Entfernt Werkzeug-Ergebnisse ohne zugehörigen Aufruf (sonst lehnt das Modell ab).
  const out = [];
  const open = new Set();
  for (const m of tr || []) {
    if (m.role === "assistant") {
      open.clear();
      for (const c of m.tool_calls || []) open.add(c.id);
      out.push(m);
    } else if (m.role === "tool") {
      if (open.has(m.tool_call_id)) { out.push(m); open.delete(m.tool_call_id); }
    } else out.push(m);
  }
  // Offene Aufrufe am Ende schließen
  if (open.size) for (const id of open) out.push({ role: "tool", tool_call_id: id, content: "(Ergebnis verloren – bitte erneut ausführen)" });
  return out;
}

async function notifyOwner(ctx, task, title, body, email = false) {
  try {
    await ctx.sr.entities.Notification.create({ owner_id: task.owner_id, title, body: clip(body, 600), link: `strawmind://agent/${task.id}`, read: false });
  } catch { /* nicht kritisch */ }
  if (email && task.settings?.notify_email !== false && ctx.user.email) {
    try {
      await ctx.sr.integrations.Core.SendEmail({ to: ctx.user.email, subject: title, html: markdownToHtml(`# ${title}\n\n${body}\n\nÖffne die StrawMind-App, um alle Ergebnisse zu sehen.`, title), from_name: "StrawMind Agent" });
    } catch { /* nicht kritisch */ }
  }
}

// Führt eine Aufgabe ein Stück weiter. caller: beliebiger Base44-Client (Gateway läuft über die Dienstrolle).
export async function runTask(caller, taskId, { budgetMs = 90000, maxIterations = 25, onEvent = null, origin = "", deadline = null } = {}) {
  const sr = caller.asServiceRole;
  let task = await sr.entities.AgentTask.get(taskId).catch(() => null);
  if (!task) return { ok: false, reason: "missing" };

  if (task.status === "sleeping" && task.next_run_at && new Date(task.next_run_at) <= new Date(Date.now() + 30000)) {
    task = await sr.entities.AgentTask.update(task.id, { status: "running" });
    await addEvent(sr, task, "status", "Arbeit wird fortgesetzt", "Die Wartezeit ist vorbei.");
  }
  if (!RUNNABLE.includes(task.status) && !(task.inbox || []).length) return { ok: true, status: task.status, idle: true };
  if (task.status === "waiting" && (task.inbox || []).length) task.status = "running";
  if (!RUNNABLE.includes(task.status)) return { ok: true, status: task.status, idle: true };

  // Sperre, damit nie zwei Läufe gleichzeitig an derselben Aufgabe arbeiten.
  if (task.lock_until && new Date(task.lock_until) > new Date()) return { ok: false, reason: "locked" };
  const lockId = randomId("l_");
  // Status "running" wird gespeichert: Endet der Lauf mit offener Arbeit, wechselt er zurück auf "queued",
  // und genau dieser Wechsel startet über den Workflow "Agent arbeitet" den nächsten Abschnitt.
  await sr.entities.AgentTask.update(task.id, { lock_until: addMinutes(Math.ceil(Math.max(budgetMs, (deadline || 0) - Date.now()) / 60000) + 2), lock_id: lockId, status: "running" });
  task = await sr.entities.AgentTask.get(task.id);
  if (task.lock_id !== lockId) return { ok: false, reason: "locked" };

  const owner = await sr.entities.User.get(task.owner_id).catch(() => null);
  if (!owner) {
    await sr.entities.AgentTask.update(task.id, { status: "failed", last_error: "Besitzer nicht gefunden", lock_until: null });
    return { ok: false, reason: "owner" };
  }
  const ctx = await buildContext(caller, owner);
  const emit = async (kind, title, detail = "", extra = {}) => {
    const ev = await addEvent(sr, task, kind, title, detail, extra);
    if (ev && onEvent) onEvent(ev);
  };

  const start = Date.now();
  // Harte Grenze: Anfragen werden nach 5 Minuten abgebrochen, daher endet jeder Lauf sicher davor.
  const hardStop = deadline || start + budgetMs + 60000;
  task.status = "running";
  task.transcript = sanitizeTranscript(task.transcript || []);
  if (!task.transcript.length) task.transcript.push({ role: "user", content: `Aufgabe:\n${task.goal}` });

  // Neue Nachrichten der Person einarbeiten
  const consumed = new Set();
  const startStatus = task.status;
  if ((task.inbox || []).length) {
    for (const msg of task.inbox) {
      consumed.add(`${msg.at}|${msg.text}`);
      task.transcript.push({ role: "user", content: `Nachricht der Person (hat Vorrang): ${msg.text}` });
    }
    task.inbox = [];
    task.pending_question = null;
  }

  const t = {
    ctx, mode: "agent", task, cards: [], origin, dirty: {}, control: null, deadline: hardStop,
    emitFile: (path) => { if (onEvent) onEvent({ kind: "file", title: path, task_id: task.id, seq: task.event_seq }); },
  };
  const tools = toolSchemas("agent", ctx);
  let iterations = 0;
  let idleReplies = 0;
  let lastError = null;

  try {
    while (iterations < maxIterations && Date.now() - start < budgetMs && hardStop - Date.now() > 20000) {
      if (task.step_count >= task.max_steps) {
        task.status = "paused";
        task.last_error = `Schritt-Budget erreicht (${task.max_steps}). Du kannst weitere Schritte freigeben.`;
        await emit("status", "Pausiert: Schritt-Budget erreicht", task.last_error);
        await notifyOwner(ctx, task, `Agent pausiert: ${task.title}`, task.last_error, true);
        break;
      }
      const stepModel = task.model || ctx.models.agent;
      const stepCost = unitCost(ctx, `agent:${stepModel}`);
      await checkLimit(ctx, "agent", stepCost);
      await compactIfNeeded(ctx, task).then((did) => did && emit("status", "Verlauf zusammengefasst", "Damit der Agent den Überblick behält, wurde der bisherige Verlauf zusammengefasst."));
      const files = pageItems(await sr.entities.AgentFile.filter({ task_id: task.id }, { limit: 200, sort: "path" }));
      const system = await systemFor(ctx, task, files);
      const { message } = await complete(caller, { model: task.model || ctx.models.agent, messages: [{ role: "system", content: system }, ...task.transcript], tools, maxTokens: 16000, signal: AbortSignal.timeout(Math.max(5000, hardStop - Date.now())) });
      iterations++;
      task.step_count = (task.step_count || 0) + 1;
      await record(ctx, "agent", stepCost, { model: stepModel, ref: task.id });
      task.units_used = (task.units_used || 0) + stepCost;
      task.transcript.push(message);
      if (message.content && message.content.trim()) await emit("thought", clip(message.content.split("\n")[0], 140), message.content);

      if (!message.tool_calls?.length) {
        idleReplies++;
        if (idleReplies >= 2) {
          task.result = message.content || task.result || "";
          task.status = "done";
          await emit("done", "Fertig", task.result);
          break;
        }
        task.transcript.push({ role: "user", content: "(System) Arbeite mit deinen Werkzeugen weiter. Wenn das Ergebnis fertig und geprüft ist, rufe finish auf. Brauchst du eine Entscheidung, nutze ask_user." });
        continue;
      }
      idleReplies = 0;

      for (const call of message.tool_calls) {
        const name = call.function.name;
        await emit("tool", toolLabel(name), clip(call.function.arguments, 4000), { tool: name });
        const res = await runTool(call, t);
        task.transcript.push({ role: "tool", tool_call_id: call.id, content: clip(res.content, 6000) });
        await emit(res.ok ? "result" : "error", res.ok ? `${toolLabel(name)} – erledigt` : `${toolLabel(name)} – Problem`, clip(res.content, 8000), { tool: name });
        if (res.limit) {
          task.status = "paused";
          task.last_error = res.content;
          await emit("status", "Pausiert: Limit erreicht", res.content);
          break;
        }
      }
      if (t.dirty.todos) { await emit("plan", "Plan aktualisiert", (task.todos || []).map((x) => `${x.status === "done" ? "✓" : x.status === "in_progress" ? "▸" : "○"} ${x.text}`).join("\n"), { data: { todos: task.todos } }); t.dirty.todos = false; }
      if (task.status === "paused") break;

      if (t.control) {
        const c = t.control;
        t.control = null;
        if (c.status === "waiting") {
          task.status = "waiting";
          await emit("question", "Frage an dich", task.pending_question?.question || "", { data: task.pending_question || {} });
          await notifyOwner(ctx, task, `Der Agent hat eine Frage: ${task.title}`, task.pending_question?.question || "", true);
          break;
        }
        if (c.status === "sleeping") {
          task.status = "sleeping";
          task.next_run_at = c.next_run_at;
          await emit("status", "Wartet bis " + new Date(c.next_run_at).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }), "");
          break;
        }
        if (c.status === "done") {
          task.status = "done";
          await emit("done", "Fertig", task.result || "");
          break;
        }
      }
    }
  } catch (e) {
    // Zeitgrenze erreicht: kein Fehler, der nächste Lauf macht weiter.
    if (e?.name === "TimeoutError" || e?.name === "AbortError") await emit("status", "Pause bis zum nächsten Lauf", "Die Zeit für diesen Lauf war um. Die Arbeit geht automatisch weiter.");
    else lastError = e;
  }

  if (lastError) {
    const errors = (task.settings?.errors || 0) + 1;
    task.settings = { ...(task.settings || {}), errors };
    task.last_error = clip(lastError.message, 500);
    if (lastError.status === 429 && lastError.extra?.scope === "day") {
      // Tageslimit: morgen früh automatisch weiterarbeiten.
      const next = new Date();
      next.setUTCDate(next.getUTCDate() + 1);
      next.setUTCHours(0, 10, 0, 0);
      task.status = "sleeping";
      task.next_run_at = next.toISOString();
      task.settings = { ...(task.settings || {}), errors: 0 };
      await emit("status", "Wartet bis morgen: Tageslimit erreicht", lastError.message);
    } else if (lastError.status === 429 || lastError.status === 403) {
      task.status = "paused";
      await emit("status", "Pausiert: Limit erreicht", lastError.message);
    } else if (errors >= 6) {
      task.status = "failed";
      await emit("error", "Abgebrochen nach wiederholten Fehlern", lastError.message);
      await notifyOwner(ctx, task, `Agent gestoppt: ${task.title}`, lastError.message, true);
    } else {
      task.next_run_at = addMinutes(2 * errors);
      await emit("error", "Fehler – neuer Versuch gleich", lastError.message);
    }
  } else if (task.settings?.errors) {
    task.settings = { ...task.settings, errors: 0 };
  }

  if (task.status === "done") {
    task.finished_at = nowIso();
    task.transcript = (task.transcript || []).slice(-30);
    await notifyOwner(ctx, task, `Fertig: ${task.title}`, task.result || "Die Aufgabe ist abgeschlossen.", true);
    if (task.chat_id) {
      try {
        const chat = await sr.entities.Chat.get(task.chat_id);
        const msg = { id: randomId("m_"), role: "assistant", text: `**Agent fertig: ${task.title}**\n\n${clip(task.result || "", 4000)}`, cards: [{ type: "agent", task_id: task.id, title: task.title, kind: task.kind, status: "done" }], tools: [], created: nowIso(), mode: "agent" };
        await sr.entities.Chat.update(chat.id, { messages: [...(chat.messages || []), msg].slice(-200), last_preview: clip(msg.text, 140) });
      } catch { /* Chat gelöscht */ }
    }
  }

  // Offene Arbeit: zurück in die Warteschlange (startet den nächsten Abschnitt) – nach Fehlern erst nach einer Pause.
  if (task.status === "running") {
    task.status = lastError && task.next_run_at && new Date(task.next_run_at) > new Date() ? "sleeping" : "queued";
  }

  // Was die Person während des Laufs getan hat, gewinnt: neue Nachrichten bleiben erhalten, Pause/Stopp bleibt bestehen.
  const fresh = await sr.entities.AgentTask.get(task.id).catch(() => null);
  if (fresh) {
    const arrived = (fresh.inbox || []).filter((m) => !consumed.has(`${m.at}|${m.text}`));
    if (arrived.length) {
      task.inbox = [...(task.inbox || []), ...arrived];
      if (["waiting", "sleeping", "done"].includes(task.status)) {
        task.status = "queued";
        task.next_run_at = nowIso();
        task.finished_at = null;
      }
    }
    if (["stopped", "paused"].includes(fresh.status) && fresh.status !== startStatus && ["running", "queued"].includes(task.status)) task.status = fresh.status;
    task.event_seq = Math.max(task.event_seq || 0, fresh.event_seq || 0);
  }

  const patch = {
    status: task.status, transcript: task.transcript, todos: task.todos || [], step_count: task.step_count, units_used: task.units_used || 0, progress: task.progress || "",
    deliverables: task.deliverables || [], result: task.result || "", result_paths: task.result_paths || [], pending_question: task.pending_question || null, inbox: task.inbox || [],
    next_run_at: task.status === "running" || task.status === "queued" ? (task.next_run_at && new Date(task.next_run_at) > new Date() ? task.next_run_at : nowIso()) : task.next_run_at || null,
    lock_until: null, lock_id: "", event_seq: task.event_seq, last_error: task.last_error || "", settings: task.settings || {},
    finished_at: task.finished_at || null,
  };
  const saved = await sr.entities.AgentTask.update(task.id, patch).catch(async (e) => {
    // Zu groß? Verlauf kürzen und erneut speichern.
    patch.transcript = sanitizeTranscript((task.transcript || []).slice(-12));
    return sr.entities.AgentTask.update(task.id, patch).catch(() => { throw e; });
  });
  return { ok: true, status: saved.status, iterations, task: publicTask(saved) };
}

// Wird regelmäßig vom Workflow aufgerufen: alle fälligen Aufgaben ein Stück weiterbringen.
export async function tickAll(caller, { totalBudgetMs = 200000, origin = "" } = {}) {
  const sr = caller.asServiceRole;
  const start = Date.now();
  const now = new Date();
  const candidates = [
    ...pageItems(await sr.entities.AgentTask.filter({ status: { $in: ["queued", "running"] } }, { sort: "next_run_at", limit: 50 })),
    ...pageItems(await sr.entities.AgentTask.filter({ status: "sleeping" }, { sort: "next_run_at", limit: 50 })).filter((t) => t.next_run_at && new Date(t.next_run_at) <= now),
    ...pageItems(await sr.entities.AgentTask.filter({ status: "waiting" }, { limit: 50 })).filter((t) => (t.inbox || []).length),
  ].filter((t) => !t.lock_until || new Date(t.lock_until) <= now)
    .filter((t) => !t.next_run_at || new Date(t.next_run_at) <= now || t.status === "waiting");
  const results = [];
  for (const t of candidates) {
    const left = totalBudgetMs - (Date.now() - start);
    if (left < 40000) break;
    try {
      const r = await runTask(caller, t.id, { budgetMs: Math.min(60000, left - 20000), maxIterations: 20, origin, deadline: Date.now() + left + 60000 });
      results.push({ id: t.id, status: r.status, iterations: r.iterations || 0, reason: r.reason });
    } catch (e) {
      results.push({ id: t.id, error: e.message });
    }
  }
  return { processed: results.length, results };
}

export async function agentControl(ctx, taskId, action, payload = {}) {
  const task = await ctx.sr.entities.AgentTask.get(taskId).catch(() => null);
  if (!task || task.owner_id !== ctx.user.id) throw new ApiError(404, "Aufgabe nicht gefunden.", "not_found");
  const sr = ctx.sr;
  if (action === "message") {
    const text = str(payload.text, 6000).trim();
    if (!text) throw new ApiError(400, "Leere Nachricht.", "empty");
    const inbox = [...(task.inbox || []), { text, at: nowIso() }];
    const patch = { inbox };
    if (["waiting", "sleeping", "paused", "done", "stopped", "failed"].includes(task.status)) {
      patch.status = "queued";
      patch.next_run_at = nowIso();
      if (task.status === "done") patch.finished_at = null;
    }
    const ev = await addEvent(sr, task, "user", "Deine Nachricht", text);
    patch.event_seq = task.event_seq;
    return { task: publicTask(await sr.entities.AgentTask.update(task.id, patch)), event: ev };
  }
  if (action === "set_model") {
    const m = assertAgentModel(ctx, str(payload.model, 60));
    await addEvent(sr, task, "status", `Modell: ${m.label}`, "");
    return { task: publicTask(await sr.entities.AgentTask.update(task.id, { model: m.id, event_seq: task.event_seq })) };
  }
  if (action === "pause") {
    await addEvent(sr, task, "status", "Von dir pausiert", "");
    return { task: publicTask(await sr.entities.AgentTask.update(task.id, { status: "paused", event_seq: task.event_seq })) };
  }
  if (action === "resume") {
    const extra = Math.max(0, Math.min(2000, Number(payload.extra_steps) || 0));
    const planMax = ctx.unlimited ? 100000 : Number(ctx.limits.agent_max_steps || 80) * 3;
    const max_steps = Math.min(planMax, (task.max_steps || 0) + extra);
    await addEvent(sr, task, "status", "Fortgesetzt", extra ? `+${extra} Schritte` : "");
    return { task: publicTask(await sr.entities.AgentTask.update(task.id, { status: "queued", next_run_at: nowIso(), max_steps, last_error: "", event_seq: task.event_seq })) };
  }
  if (action === "stop") {
    await addEvent(sr, task, "status", "Von dir beendet", "");
    return { task: publicTask(await sr.entities.AgentTask.update(task.id, { status: "stopped", finished_at: nowIso(), event_seq: task.event_seq })) };
  }
  if (action === "delete") {
    for (const ent of ["AgentEvent", "AgentFile"]) {
      try { await sr.entities[ent].deleteMany({ task_id: task.id }); } catch { /* weiter */ }
    }
    await sr.entities.AgentTask.delete(task.id);
    return { deleted: true };
  }
  throw new ApiError(400, "Unbekannte Aktion.", "action");
}
