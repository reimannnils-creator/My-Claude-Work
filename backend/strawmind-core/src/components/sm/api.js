// Zugriff auf dieselbe API wie die iOS-App: POST /api/v1/<aktion> mit dem Anmelde-Token.
// Gleiche Konten, gleiche Daten.

export class ApiError extends Error {
  constructor(status, message, code = "error", extra = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
  get isLimit() { return this.status === 429 || this.code === "limit" || this.code === "plan"; }
  get needsConsent() { return this.status === 412 || this.code === "consent"; }
}

async function readError(res) {
  let j = null;
  try { j = await res.json(); } catch { /* kein JSON */ }
  const msg = j?.error || j?.message || j?.detail || `Fehler ${res.status}`;
  return new ApiError(res.status, msg, j?.code || "error", j?.extra || null);
}

export function liveApi({ getToken, base = "", onUnauthorized } = {}) {
  const headers = (extra = {}) => {
    const t = getToken?.();
    return { Accept: "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}), ...extra };
  };
  const check = async (res) => {
    if (res.ok) return;
    const err = await readError(res);
    if (err.status === 401) onUnauthorized?.();
    throw err;
  };
  return {
    demo: false,
    async call(action, body = {}) {
      const res = await fetch(`${base}/api/v1/${action}`, { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify(body) });
      await check(res);
      try { return await res.json(); } catch { return null; }
    },
    /** Server-Sent-Events (chat/send, agent/run): liefert {event, data} nacheinander. */
    async *stream(action, body = {}, signal) {
      const res = await fetch(`${base}/api/v1/${action}`, {
        method: "POST", headers: headers({ "Content-Type": "application/json", Accept: "text/event-stream" }), body: JSON.stringify(body), signal,
      });
      await check(res);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let event = "message";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).replace(/\r$/, "");
          buf = buf.slice(i + 1);
          if (!line) continue;
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) {
            const raw = line.slice(5).trim();
            let data;
            try { data = JSON.parse(raw); } catch { data = raw; }
            yield { event, data };
            event = "message";
          }
        }
      }
    },
    async upload(file, { save = false, folder = "" } = {}) {
      const form = new FormData();
      form.append("save", save ? "true" : "false");
      if (folder) form.append("folder", folder);
      form.append("file", file, file.name);
      const res = await fetch(`${base}/api/v1/upload`, { method: "POST", headers: headers(), body: form });
      await check(res);
      return res.json();
    },
  };
}
