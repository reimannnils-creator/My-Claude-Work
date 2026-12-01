import { createFileRoute } from "@tanstack/react-router";
import { SiteShell, BRAND_GRADIENT } from "@/components/site/Site";

export const Route = createFileRoute("/invite/$code")({
  head: () => ({ meta: [{ title: "Einladung – StrawMind" }, { name: "robots", content: "noindex" }] }),
  component: InvitePage,
});

function InvitePage() {
  const { code } = Route.useParams();
  const clean = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  return (
    <SiteShell>
      <span aria-hidden="true" className="mb-6 block h-12 w-12 rounded-2xl" style={{ background: BRAND_GRADIENT }} />
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Du wurdest zu StrawMind eingeladen</h1>
      <p className="mt-4 text-[17px] leading-7 text-muted-foreground">
        Öffne die Einladung in der StrawMind-App. Nach der Anmeldung wird dein Plan automatisch freigeschaltet.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <a href={`strawmind://invite/${clean}`} className="inline-flex h-12 items-center rounded-full px-6 text-[15px] font-medium text-white" style={{ background: BRAND_GRADIENT }}>
          In der App öffnen
        </a>
        <span className="rounded-full border border-border px-4 py-2 font-mono text-[15px] tracking-[0.12em]">{clean}</span>
      </div>
      <p className="mt-6 text-sm text-muted-foreground">Noch keine App? Gib den Code später unter Einstellungen → Plan → Einladung ein.</p>
    </SiteShell>
  );
}
