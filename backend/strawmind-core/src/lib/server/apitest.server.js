// Systemtest der App-API ohne KI-Kosten: ruft die Endpunkte wie die iOS-App auf (als der aufrufende Admin),
// prüft die Antworten und räumt alle Testdaten wieder auf. Keine Modellaufrufe, keine Agenten-Läufe.
import { handleApi } from "@/lib/server/api.server";
import { handlePublic } from "@/lib/server/public.server";

export async function apiSelfTest(routeContext, origin) {
  const steps = [];
  const call = async (action, body = {}) => {
    const req = new Request(`${origin}/api/v1/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const res = await handleApi(req, action, routeContext);
    let json = null;
    try { json = await res.json(); } catch { /* kein JSON */ }
    return { status: res.status, json };
  };
  const check = (name, ok, info = "") => steps.push({ name, ok: !!ok, info: ok ? "" : String(info).slice(0, 300) });
  const tag = `systemtest-${Date.now()}`;
  const cleanup = [];

  try {
    let r = await call("me");
    check("me", r.status === 200 && r.json?.user?.id && r.json?.account?.plan, JSON.stringify(r.json));
    const isAdmin = r.json?.account?.is_admin;
    check("me: Admin erkannt", isAdmin, "Test muss als Admin laufen");

    r = await call("agent/models");
    check("agent/models ohne Astra/Fable", r.status === 200 && r.json?.models?.length >= 10 && !r.json.models.some((m) => /astra|fable/.test(m.id)) && r.json.models.some((m) => m.pro), JSON.stringify(r.json)?.slice(0, 200));
    r = await call("agent/create", { goal: "Testaufgabe Modellprüfung", model: "gpt_6_astra" });
    check("agent/create lehnt Astra ab", r.status === 400 && /Modell/.test(r.json?.error || ""), JSON.stringify(r.json)?.slice(0, 200));

    r = await call("me");
    check("me: Modellstufen ohne Fable/Astra", r.json?.tiers?.length === 5 && r.json?.tiers?.some((t) => t.id === "ultra") && !JSON.stringify(r.json?.tiers).match(/fable|astra/i), JSON.stringify(r.json?.tiers)?.slice(0, 200));
    check("me: Einheiten Tag und Woche (Woche = 4 Tage)", r.json?.usage?.units_day && r.json?.usage?.units_week && r.json?.units?.week_limit === r.json?.units?.day_limit * 4, JSON.stringify(r.json?.units)?.slice(0, 200));
    r = await call("units/costs");
    check("units/costs", r.status === 200 && r.json?.rows?.length >= 10 && r.json.rows.every((x) => Number(x.units) >= 0), JSON.stringify(r.json)?.slice(0, 200));
    r = await call("ask", { question: "" });
    check("ask ohne Frage → 400", r.status === 400, JSON.stringify(r.json)?.slice(0, 200));
    r = await call("widgets/save", { name: tag, family: "medium", spec: { layers: [{ type: "time" }] } });
    const widgetId = r.json?.widget?.id;
    check("widgets/save", r.status === 200 && widgetId && r.json.widget.family === "medium", JSON.stringify(r.json)?.slice(0, 200));
    if (widgetId) cleanup.push(["widgets/delete", { id: widgetId }]);
    r = await call("widgets/list");
    check("widgets/list enthält Test-Widget", r.json?.items?.some((w) => w.id === widgetId), JSON.stringify(r.json)?.slice(0, 200));

    r = await call("projects/save", { name: tag, instructions: "Test" });
    check("projects/save", r.status === 200 && r.json?.project?.id, JSON.stringify(r.json));
    if (r.json?.project?.id) cleanup.push(["projects/delete", { id: r.json.project.id }]);

    r = await call("chats/import", { title: tag, messages: [{ role: "user", text: "Hallo Test" }, { role: "assistant", text: "Antwort Test" }] });
    const chatId = r.json?.chat?.id;
    check("chats/import", r.status === 200 && chatId, JSON.stringify(r.json));
    if (chatId) cleanup.push(["chats/delete", { id: chatId }]);
    r = await call("chats/list", { limit: 50 });
    check("chats/list enthält Testchat", r.json?.items?.some((c) => c.id === chatId), JSON.stringify(r.json)?.slice(0, 200));
    r = await call("chats/get", { id: chatId });
    check("chats/get", r.json?.chat?.messages?.length === 2, JSON.stringify(r.json));
    r = await call("chats/update", { id: chatId, pinned: true });
    check("chats/update", r.json?.chat?.pinned === true, JSON.stringify(r.json));

    r = await call("memory/add", { text: `${tag} mag Erdbeeren` });
    check("memory/add", r.json?.memory?.id, JSON.stringify(r.json));
    if (r.json?.memory?.id) cleanup.push(["memory/delete", { id: r.json.memory.id }]);

    r = await call("notes/save", { title: tag, body: "Milch und Brot" });
    const noteId = r.json?.note?.id;
    check("notes/save", noteId, JSON.stringify(r.json));
    if (noteId) cleanup.push(["notes/delete", { id: noteId }]);
    r = await call("search", { q: tag });
    check("search findet Notiz und Chat", r.json?.results?.some((x) => x.kind === "note") && r.json?.results?.some((x) => x.kind === "chat"), JSON.stringify(r.json)?.slice(0, 300));

    r = await call("events/save", { title: tag, date: "2030-01-02", time: "09:30" });
    check("events/save", r.json?.event?.id, JSON.stringify(r.json));
    if (r.json?.event?.id) cleanup.push(["events/delete", { id: r.json.event.id }]);
    r = await call("events/list", { from: "2030-01-01", to: "2030-01-31" });
    check("events/list mit Datumsfilter", r.json?.items?.some((e) => e.title === tag), JSON.stringify(r.json)?.slice(0, 200));

    r = await call("cloud/save_text", { name: `${tag}.md`, content: "# Test", folder: "Test" });
    const fileId = r.json?.file?.id;
    check("cloud/save_text (Upload)", fileId, JSON.stringify(r.json));
    if (fileId) {
      cleanup.push(["cloud/delete", { id: fileId }]);
      r = await call("files/sign", { file_id: fileId });
      check("files/sign (signierter Link)", /^https?:\/\//.test(r.json?.url || ""), JSON.stringify(r.json));
    }

    r = await call("qr/create", { target_url: "https://example.com/", label: tag });
    const qr = r.json?.link;
    check("qr/create", qr?.code, JSON.stringify(r.json));
    if (qr?.id) {
      cleanup.push(["qr/delete", { id: qr.id }]);
      const pr = await handlePublic(new Request(`${origin}/api/public/q/${qr.code}`), `q/${qr.code}`, routeContext);
      check("öffentlicher QR-Link leitet weiter", pr.status === 302 && pr.headers.get("location") === "https://example.com/", pr.status);
    }

    r = await call("surveys/save", { title: tag, questions: [{ text: "Farbe?", type: "single", options: ["Rot", "Blau"] }] });
    const survey = r.json?.survey;
    check("surveys/save", survey?.share_code, JSON.stringify(r.json));
    if (survey?.id) {
      cleanup.push(["surveys/delete", { id: survey.id }]);
      const sreq = new Request(`${origin}/api/public/survey/${survey.share_code}`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.7", "user-agent": tag }, body: JSON.stringify({ answers: { q1: "Blau" } }) });
      const pr = await handlePublic(sreq, `survey/${survey.share_code}`, routeContext);
      check("öffentliche Umfrage-Antwort", pr.status === 200, pr.status);
      r = await call("surveys/results", { id: survey.id });
      check("surveys/results zählt", r.json?.total === 1 && r.json?.results?.[0]?.counts?.Blau === 1, JSON.stringify(r.json));
    }

    r = await call("docs/save", { title: tag, source_urls: [], content: "# Test" });
    check("docs/save", r.json?.doc?.id, JSON.stringify(r.json));
    if (r.json?.doc?.id) cleanup.push(["docs/delete", { id: r.json.doc.id }]);

    r = await call("agent/list");
    check("agent/list", Array.isArray(r.json?.items), JSON.stringify(r.json));
    r = await call("media/list", { limit: 5 });
    check("media/list", Array.isArray(r.json?.items), JSON.stringify(r.json));
    r = await call("notifications/list");
    check("notifications/list", Array.isArray(r.json?.items), JSON.stringify(r.json));
    r = await call("tournaments/models");
    check("tournaments/models", r.json?.models?.length >= 2, JSON.stringify(r.json));
    r = await call("ratings");
    check("ratings", Array.isArray(r.json?.items), JSON.stringify(r.json));

    // Musik und KI-Helfer: nur Prüfungen ohne Erzeugung (keine Songs, keine Modellaufrufe).
    r = await call("music/options");
    check("music/options", r.status === 200 && r.json?.allowed && r.json?.units >= 1 && r.json?.max_seconds === 180 && r.json?.styles?.length >= 6, JSON.stringify(r.json)?.slice(0, 200));
    r = await call("music/create", { prompt: "", style: "", lyrics: "" });
    check("music/create ohne Beschreibung → 400/412", [400, 412].includes(r.status), JSON.stringify(r.json)?.slice(0, 200));
    r = await call("music/list", { limit: 5 });
    check("music/list", Array.isArray(r.json?.items), JSON.stringify(r.json)?.slice(0, 200));
    r = await call("units/costs");
    check("units/costs enthält Song und KI-Helfer", r.json?.rows?.some((x) => /Song/.test(x.label) && x.units >= 50) && r.json?.rows?.some((x) => /KI-Helfer/.test(x.label)), JSON.stringify(r.json?.rows)?.slice(0, 300));
    r = await call("apps/assist_tasks");
    check("apps/assist_tasks", r.json?.tasks?.notes?.includes("summarize") && r.json?.tasks?.docs?.includes("improve") && r.json?.tasks?.sheets?.includes("table") && r.json?.tasks?.date?.includes("parse"), JSON.stringify(r.json)?.slice(0, 200));
    r = await call("apps/assist", { app: "notes", task: "gibt-es-nicht", text: "x" });
    check("apps/assist: unbekannte Aufgabe → 400", r.status === 400, JSON.stringify(r.json)?.slice(0, 200));
    r = await call("apps/assist", { app: "notes", task: "summarize", text: "" });
    check("apps/assist: leerer Text → 400/412", [400, 412].includes(r.status), JSON.stringify(r.json)?.slice(0, 200));

    r = await call("code/redeem", { code: "GIBT-ES-NICHT" });
    check("code/redeem: unbekannter Code → 404", r.status === 404, r.status);
    r = await call("store/verify", { jws: "a.b.c" });
    check("store/verify: ungültig → 400", r.status === 400, r.status);
    r = await call("gibt/es/nicht");
    check("unbekannte Aktion → 404", r.status === 404, r.status);

    if (isAdmin) {
      r = await call("admin/stats");
      check("admin/stats", typeof r.json?.users === "number", JSON.stringify(r.json));
      r = await call("admin/settings/get");
      check("admin/settings/get", r.json?.prompt_keys?.includes("agent"), JSON.stringify(r.json)?.slice(0, 200));
      r = await call("admin/codes/save", { code: `T${Date.now().toString(36).toUpperCase()}`, kind: "credits", image_credits: 1, max_redemptions: 1 });
      check("admin/codes/save", r.json?.code?.id, JSON.stringify(r.json));
      if (r.json?.code?.id) cleanup.push(["admin/codes/delete", { id: r.json.code.id }]);
      r = await call("admin/selftest");
      check("admin/selftest: Gateway", r.json?.gateway?.ok, JSON.stringify(r.json));
    }
  } catch (e) {
    check("Ausnahme", false, e?.stack || e?.message);
  }

  for (const [action, body] of cleanup.reverse()) {
    const r = await call(action, body).catch((e) => ({ status: 0, json: { error: e.message } }));
    check(`aufräumen: ${action}`, r.status === 200, JSON.stringify(r.json));
  }
  const failed = steps.filter((s) => !s.ok);
  return { passed: steps.length - failed.length, failed: failed.length, steps };
}
