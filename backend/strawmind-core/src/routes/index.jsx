import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteShell, BRAND_GRADIENT } from "@/components/site/Site";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "StrawMind – KI-Assistent und Agent für iPhone, iPad und Browser" },
      { name: "description", content: "StrawMind beantwortet Fragen, erstellt Bilder, Dokumente und Apps – und sein Agent arbeitet selbstständig über Stunden an großen Aufgaben. In der App und im Browser." },
    ],
  }),
  component: HomePage,
});

const FEATURES = [
  ["Chat mit Werkzeugen", "Rechnet exakt, recherchiert mit Quellen, erstellt Bilder, Dateien, Diagramme, Timer und Termine – direkt im Gespräch."],
  ["Der Agent", "Übernimmt große Aufgaben und arbeitet selbstständig weiter, auch wenn du die App schließt: Plan, Recherche, Dateien, Rückfragen, fertiges Ergebnis."],
  ["Sprachmodus", "Einfach reden: StrawMind hört zu, antwortet laut und lässt sich jederzeit unterbrechen."],
  ["Überall dasselbe Konto", "iPhone, iPad, Laptop oder PC – deine Chats, Widgets und Aufgaben sind überall gleich."],
];

function HomePage() {
  return (
    <SiteShell narrow={false}>
      <section className="grid gap-12 pb-16 pt-6 md:grid-cols-[1.15fr_1fr] md:items-end">
        <div>
          <p className="mb-4 text-sm font-medium text-muted-foreground">Für iPhone, iPad und den Browser</p>
          <h1 className="text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] md:text-[54px]">
            Ein Assistent, der nicht nur antwortet,{" "}
            <span style={{ backgroundImage: BRAND_GRADIENT, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>sondern fertig macht.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-7 text-muted-foreground">
            StrawMind hilft im Gespräch – und gibt große Aufgaben an seinen Agenten weiter. Der plant, recherchiert, schreibt Dateien, fragt nach, wenn es nötig ist, und meldet sich, sobald das Ergebnis steht.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="/app" className="inline-flex h-12 items-center rounded-full bg-foreground px-6 text-[15px] font-medium text-background">Im Browser öffnen</a>
            <a href="/demo" className="inline-flex h-12 items-center rounded-full border border-border px-6 text-[15px] font-medium hover:bg-muted">Demo ansehen</a>
            <Link to="/support" className="inline-flex h-12 items-center rounded-full px-4 text-[15px] font-medium text-muted-foreground hover:text-foreground">
              Fragen & Hilfe
            </Link>
          </div>
        </div>
        <div className="rounded-[28px] border border-border p-6">
          <p className="text-sm font-medium text-muted-foreground">So arbeitet der Agent</p>
          <ol className="mt-4 space-y-4">
            {[
              ["Plan", "Zerlegt die Aufgabe in Schritte und hält sie aktuell."],
              ["Arbeit", "Sucht, liest, rechnet und schreibt Dateien in seinen Arbeitsordner."],
              ["Rückfrage", "Fragt dich nur, wenn eine Entscheidung wirklich nötig ist."],
              ["Ergebnis", "Prüft alles, exportiert Dokumente und meldet sich bei dir."],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold text-white" style={{ background: BRAND_GRADIENT }}>
                  {i + 1}
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm leading-6 text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="border-t border-border/70 pt-12">
        <dl className="grid gap-x-12 gap-y-8 md:grid-cols-2">
          {FEATURES.map(([title, text]) => (
            <div key={title}>
              <dt className="text-[17px] font-semibold tracking-[-0.01em]">{title}</dt>
              <dd className="mt-2 text-[15px] leading-7 text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </SiteShell>
  );
}
