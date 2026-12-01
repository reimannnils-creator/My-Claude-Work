// Zugriff auf das Base44-KI-Gateway (OpenAI-kompatibel, ohne eigenen API-Schlüssel).
import { ApiError } from "@/lib/server/util.server";

function gateway(base44) {
  const { baseURL, token, headers } = base44.asServiceRole.aiGateway.connection();
  return {
    url: `${baseURL.replace(/\/$/, "")}/chat/completions`,
    headers: { ...(headers || {}), Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  };
}

function body({ model, messages, tools, toolChoice, temperature, maxTokens, stream, responseFormat }) {
  const b = { model: model || "automatic", messages };
  if (tools && tools.length) {
    b.tools = tools;
    if (toolChoice) b.tool_choice = toolChoice;
  }
  if (temperature != null) b.temperature = temperature;
  if (maxTokens) b.max_tokens = maxTokens;
  if (responseFormat) b.response_format = responseFormat;
  if (stream) {
    b.stream = true;
    b.stream_options = { include_usage: true };
  }
  return b;
}

async function post(base44, payload, signal) {
  const g = gateway(base44);
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(g.url, { method: "POST", headers: g.headers, body: JSON.stringify(payload), signal });
      if (res.ok) return res;
      const text = await res.text().catch(() => "");
      lastErr = new ApiError(res.status === 429 ? 503 : 502, `KI-Dienst antwortet mit ${res.status}: ${text.slice(0, 300)}`, "llm");
      if (res.status < 500 && res.status !== 429) break;
    } catch (e) {
      if (signal?.aborted) throw e;
      lastErr = new ApiError(502, "KI-Dienst nicht erreichbar: " + (e?.message || ""), "llm");
    }
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
  }
  throw lastErr;
}

// Ein Aufruf ohne Streaming. Gibt { message, usage } zurück.
export async function complete(base44, opts) {
  const res = await post(base44, body({ ...opts, stream: false }), opts.signal);
  const data = await res.json();
  const choice = data?.choices?.[0];
  if (!choice) throw new ApiError(502, "KI-Dienst lieferte keine Antwort.", "llm");
  return { message: normalizeMessage(choice.message || {}), usage: data.usage || null, finish: choice.finish_reason };
}

// Streaming-Aufruf. onDelta(text) für Textstücke. Gibt die vollständige Nachricht zurück.
export async function streamComplete(base44, opts, onDelta) {
  const res = await post(base44, body({ ...opts, stream: true }), opts.signal);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let content = "";
  const calls = [];
  let usage = null;
  let finish = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      let chunk;
      try { chunk = JSON.parse(payload); } catch { continue; }
      if (chunk.usage) usage = chunk.usage;
      const ch = chunk.choices?.[0];
      if (!ch) continue;
      if (ch.finish_reason) finish = ch.finish_reason;
      const d = ch.delta || {};
      if (typeof d.content === "string" && d.content) {
        content += d.content;
        try { onDelta?.(d.content); } catch { /* Client weg */ }
      }
      if (Array.isArray(d.tool_calls)) {
        for (const tc of d.tool_calls) {
          const i = tc.index ?? calls.length;
          calls[i] = calls[i] || { id: "", type: "function", function: { name: "", arguments: "" } };
          if (tc.id) calls[i].id = tc.id;
          if (tc.function?.name) calls[i].function.name += tc.function.name;
          if (tc.function?.arguments) calls[i].function.arguments += tc.function.arguments;
        }
      }
    }
  }
  const tool_calls = calls.filter(Boolean).map((c, i) => ({ ...c, id: c.id || `call_${i}_${Date.now()}` }));
  return { message: normalizeMessage({ role: "assistant", content, tool_calls }), usage, finish };
}

function normalizeMessage(m) {
  let content = m.content;
  if (Array.isArray(content)) content = content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("");
  const out = { role: "assistant", content: content || "" };
  if (Array.isArray(m.tool_calls) && m.tool_calls.length) {
    out.tool_calls = m.tool_calls.map((c) => ({
      id: c.id,
      type: "function",
      function: { name: c.function?.name || "", arguments: c.function?.arguments || "{}" },
    }));
  }
  return out;
}

export function parseArgs(call) {
  const raw = call?.function?.arguments;
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    const m = String(raw).match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch { /* weiter */ } }
    return { _raw: raw };
  }
}

// Kleiner Helfer: Ein-Satz-Aufgaben mit dem schnellen Modell (Titel, Zusammenfassung).
export async function quick(base44, model, system, user, maxTokens = 300) {
  try {
    const { message } = await complete(base44, {
      model,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      maxTokens,
      temperature: 0.2,
    });
    return (message.content || "").trim();
  } catch {
    return "";
  }
}

// Ganz grobe Token-Schätzung für Kontextverwaltung.
export const estimateTokens = (messages) => Math.ceil(JSON.stringify(messages || []).length / 3.6);
