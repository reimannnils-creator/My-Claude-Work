// Kopie von src/routes/_authed/admin.jsx der Base44-App "bettervok-backend" (Route /admin).
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { adminCreateCodes, adminListCodes, adminSetActive } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/admin")({
  head: () => ({ meta: [{ title: "better/vok Admin" }] }),
  component: AdminPage,
});

const ICONS = [
  ["", "keins"],
  ["super", "super"],
  ["max", "max"],
  ["streak30", "streak30"],
  ["streak100", "streak100"],
  ["streak200", "streak200"],
  ["streak365", "streak365"],
];

const field = "w-full rounded border border-neutral-300 bg-white px-3 py-2 text-base text-neutral-900";
const label = "block text-sm font-medium text-neutral-700 mb-1";
const btn = "rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-50";
const btnLight = "rounded border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-900 disabled:opacity-50";

const planText = (c) => {
  if (c.plan === "none") return "";
  return `${c.plan === "max" ? "Max" : "Super"} ${c.planDays > 0 ? c.planDays + " Tage" : "für immer"}`;
};

const rewardText = (c) =>
  [c.gems > 0 && `${c.gems} Gems`, c.pilze > 0 && `${c.pilze} Pilze`, planText(c), c.iconId && `Symbol ${c.iconId}`]
    .filter(Boolean)
    .join(" + ") || "(nichts)";

function AdminPage() {
  const { user } = Route.useRouteContext();
  const listFn = useServerFn(adminListCodes);
  const createFn = useServerFn(adminCreateCodes);
  const activeFn = useServerFn(adminSetActive);

  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState([]);
  const [copied, setCopied] = useState("");
  const [form, setForm] = useState({
    count: 1,
    gems: 0,
    pilze: 0,
    iconId: "",
    plan: "none",
    planForever: true,
    planDays: 30,
    maxRedemptions: 1,
    expiresAt: "",
    note: "",
  });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const load = useCallback(async () => {
    try {
      setList(await listFn());
    } catch (e) {
      setError(e?.status === 403 || /Forbidden/.test(String(e?.message)) ? "Kein Zugriff: nur der App-Besitzer darf diese Seite nutzen." : "Laden fehlgeschlagen.");
    }
  }, [listFn]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
      const res = await createFn({
        data: {
          count: Math.min(200, Math.max(1, num(form.count))),
          gems: num(form.gems),
          pilze: num(form.pilze),
          iconId: form.iconId,
          plan: form.plan,
          planDays: form.plan === "none" || form.planForever ? 0 : Math.max(1, num(form.planDays)),
          maxRedemptions: Math.max(1, num(form.maxRedemptions)),
          expiresAt: form.expiresAt ? new Date(form.expiresAt + "T23:59:59").toISOString() : null,
          note: form.note.trim(),
        },
      });
      setCreated(res.codes);
      await load();
    } catch (err) {
      setError("Erzeugen fehlgeschlagen: " + (err?.message || "unbekannter Fehler"));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setError("Kopieren nicht möglich. Bitte Text markieren und manuell kopieren.");
    }
  };

  const toggle = async (c) => {
    setBusy(true);
    try {
      await activeFn({ data: { id: c.id, active: !c.active } });
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 text-neutral-900">
      <h1 className="text-2xl font-semibold">better/vok Admin</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Angemeldet als {user?.email}. {list ? `${list.deviceCount} Geräte in der Bestenliste.` : ""}
      </p>

      {error && <p className="mt-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-red-800">{error}</p>}

      <section className="mt-8 rounded-lg border border-neutral-300 bg-neutral-50 p-5">
        <h2 className="text-lg font-semibold">Codes erzeugen</h2>
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label}>Anzahl (1 bis 200)</label>
            <input className={field} type="number" min="1" max="200" value={form.count} onChange={(e) => set("count", e.target.value)} />
          </div>
          <div>
            <label className={label}>Wie oft einlösbar (pro Code)</label>
            <input className={field} type="number" min="1" value={form.maxRedemptions} onChange={(e) => set("maxRedemptions", e.target.value)} />
          </div>
          <div>
            <label className={label}>Gems</label>
            <input className={field} type="number" min="0" value={form.gems} onChange={(e) => set("gems", e.target.value)} />
          </div>
          <div>
            <label className={label}>Pilze</label>
            <input className={field} type="number" min="0" value={form.pilze} onChange={(e) => set("pilze", e.target.value)} />
          </div>
          <div>
            <label className={label}>Symbol</label>
            <select className={field} value={form.iconId} onChange={(e) => set("iconId", e.target.value)}>
              {ICONS.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Plan</label>
            <select className={field} value={form.plan} onChange={(e) => set("plan", e.target.value)}>
              <option value="none">keiner</option>
              <option value="super">Super</option>
              <option value="max">Max</option>
            </select>
          </div>
          {form.plan !== "none" && (
            <div className="sm:col-span-2">
              <label className={label}>Dauer des Plans</label>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2">
                  <input type="radio" checked={form.planForever} onChange={() => set("planForever", true)} /> für immer
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={!form.planForever} onChange={() => set("planForever", false)} /> nur
                  <input
                    className={field + " !w-24"}
                    type="number"
                    min="1"
                    value={form.planDays}
                    onChange={(e) => set("planDays", e.target.value)}
                    disabled={form.planForever}
                  />
                  Tage ab Einlösen
                </label>
              </div>
            </div>
          )}
          <div>
            <label className={label}>Ablaufdatum (optional)</label>
            <input className={field} type="date" value={form.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
          </div>
          <div>
            <label className={label}>Notiz (optional)</label>
            <input className={field} type="text" maxLength={200} value={form.note} onChange={(e) => set("note", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <button className={btn} type="submit" disabled={busy}>
              {busy ? "Bitte warten ..." : "Codes erzeugen"}
            </button>
          </div>
        </form>

        {created.length > 0 && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{created.length} neue Codes</h3>
              <button className={btnLight} onClick={() => copy(created.join("\n"), "all")}>
                {copied === "all" ? "Kopiert" : "Alle kopieren"}
              </button>
            </div>
            <ul className="mt-2 divide-y divide-neutral-200 rounded border border-neutral-300 bg-white">
              {created.map((c) => (
                <li key={c} className="flex items-center justify-between gap-2 px-3 py-2">
                  <code className="select-all font-mono text-base">{c}</code>
                  <button className={btnLight} onClick={() => copy(c, c)}>
                    {copied === c ? "Kopiert" : "Kopieren"}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Vorhandene Codes {list ? `(${list.codes.length})` : ""}</h2>
        {!list && !error && <p className="mt-2 text-neutral-600">Lade ...</p>}
        {list && list.codes.length === 0 && <p className="mt-2 text-neutral-600">Noch keine Codes.</p>}
        {list && list.codes.length > 0 && (
          <div className="mt-3 overflow-x-auto rounded border border-neutral-300">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-neutral-100 text-neutral-700">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Inhalt</th>
                  <th className="px-3 py-2">Einlösungen</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {list.codes.map((c) => {
                  const expired = c.expiresAt && new Date(c.expiresAt).getTime() < Date.now();
                  return (
                    <tr key={c.id} className={c.active ? "" : "bg-neutral-50 text-neutral-500"}>
                      <td className="px-3 py-2 font-mono">
                        <button className="select-all" title="Kopieren" onClick={() => copy(c.code, c.id)}>
                          {c.code}
                        </button>
                        {copied === c.id && <span className="ml-2 text-xs text-green-700">kopiert</span>}
                        {c.note && <div className="font-sans text-xs text-neutral-500">{c.note}</div>}
                      </td>
                      <td className="px-3 py-2">{rewardText(c)}</td>
                      <td className="px-3 py-2">
                        {c.redemptions} / {c.maxRedemptions}
                      </td>
                      <td className="px-3 py-2">
                        {!c.active ? "deaktiviert" : expired ? "abgelaufen" : c.redemptions >= c.maxRedemptions ? "aufgebraucht" : "aktiv"}
                        {c.expiresAt && !expired && (
                          <div className="text-xs text-neutral-500">bis {new Date(c.expiresAt).toLocaleDateString("de-DE")}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button className={btnLight} disabled={busy} onClick={() => toggle(c)}>
                          {c.active ? "deaktivieren" : "aktivieren"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
