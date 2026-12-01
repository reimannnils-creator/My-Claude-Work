import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteShell, BRAND_GRADIENT } from "@/components/site/Site";
import { getSurvey, submitSurvey } from "@/lib/server-fns";

export const Route = createFileRoute("/survey/$code")({
  head: () => ({ meta: [{ title: "Umfrage – StrawMind" }, { name: "robots", content: "noindex" }] }),
  loader: ({ params }) => getSurvey({ data: { code: params.code } }),
  component: SurveyPage,
});

function SurveyPage() {
  const { code } = Route.useParams();
  const { survey, error } = Route.useLoaderData();
  const [answers, setAnswers] = useState({});
  const [state, setState] = useState({ busy: false, done: false, error: "" });

  if (!survey) {
    return (
      <SiteShell>
        <h1 className="text-[28px] font-semibold tracking-[-0.02em]">Umfrage nicht gefunden</h1>
        <p className="mt-3 text-muted-foreground">{error || "Der Link ist ungültig oder die Umfrage wurde gelöscht."}</p>
      </SiteShell>
    );
  }

  const set = (id, value) => setAnswers((a) => ({ ...a, [id]: value }));
  const toggle = (id, option) =>
    setAnswers((a) => {
      const cur = Array.isArray(a[id]) ? a[id] : [];
      return { ...a, [id]: cur.includes(option) ? cur.filter((x) => x !== option) : [...cur, option] };
    });

  async function send(e) {
    e.preventDefault();
    setState({ busy: true, done: false, error: "" });
    const res = await submitSurvey({ data: { code, answers } }).catch((err) => ({ ok: false, error: err.message }));
    setState({ busy: false, done: !!res?.ok, error: res?.ok ? "" : res?.error || "Das hat nicht geklappt." });
  }

  if (state.done) {
    return (
      <SiteShell>
        <div className="py-10">
          <span aria-hidden="true" className="mb-6 block h-12 w-12 rounded-2xl" style={{ background: BRAND_GRADIENT }} />
          <h1 className="text-[30px] font-semibold tracking-[-0.02em]">Danke für deine Antwort!</h1>
          <p className="mt-3 text-muted-foreground">Deine Antwort zu „{survey.title}“ wurde gespeichert.</p>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{survey.title}</h1>
      {survey.description && <p className="mt-3 text-[17px] leading-7 text-muted-foreground">{survey.description}</p>}
      {!survey.is_active ? (
        <p className="mt-8 rounded-2xl border border-border p-5 text-muted-foreground">Diese Umfrage ist geschlossen.</p>
      ) : (
        <form onSubmit={send} className="mt-10 space-y-8">
          {survey.questions.map((q, qi) => (
            <fieldset key={q.id} className="space-y-3">
              <legend className="mb-2 text-[17px] font-medium">
                <span className="mr-2 text-muted-foreground">{qi + 1}.</span>
                {q.text}
              </legend>
              {q.type === "text" ? (
                <textarea
                  value={answers[q.id] || ""}
                  onChange={(e) => set(q.id, e.target.value)}
                  maxLength={2000}
                  rows={3}
                  className="w-full rounded-2xl border border-border bg-background p-4 text-[16px] outline-none focus:border-foreground/40"
                  placeholder="Deine Antwort"
                />
              ) : (
                <div className="space-y-2">
                  {q.options.map((o) => {
                    const checked = q.type === "multi" ? (answers[q.id] || []).includes(o) : answers[q.id] === o;
                    return (
                      <label key={o} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-[16px] transition-colors ${checked ? "border-foreground/60 bg-muted" : "border-border hover:bg-muted/60"}`}>
                        <input
                          type={q.type === "multi" ? "checkbox" : "radio"}
                          name={q.id}
                          checked={checked}
                          onChange={() => (q.type === "multi" ? toggle(q.id, o) : set(q.id, o))}
                          className="h-5 w-5 accent-[#ec4899]"
                        />
                        {o}
                      </label>
                    );
                  })}
                </div>
              )}
            </fieldset>
          ))}
          {state.error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{state.error}</p>}
          <button type="submit" disabled={state.busy} className="h-12 rounded-full px-8 text-[16px] font-medium text-white disabled:opacity-60" style={{ background: BRAND_GRADIENT }}>
            {state.busy ? "Wird gesendet …" : "Antwort senden"}
          </button>
        </form>
      )}
    </SiteShell>
  );
}
