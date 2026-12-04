import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteShell, BRAND_GRADIENT } from "@/components/site/Site";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/konto")({
  head: () => ({ meta: [{ title: "Konto – StrawMind" }, { name: "robots", content: "noindex" }] }),
  component: KontoPage,
});

function KontoPage() {
  const { user } = Route.useRouteContext();
  const { logout } = useAuth();
  return (
    <SiteShell>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Dein Konto</h1>
      <div className="mt-8 rounded-3xl border border-border p-6">
        <p className="text-sm text-muted-foreground">Angemeldet als</p>
        <p className="mt-1 text-[17px] font-medium">{user?.email}</p>
        <p className="mt-6 text-[15px] leading-7 text-muted-foreground">
          StrawMind nutzt du in der App für iPhone und iPad oder direkt im Browser – mit denselben Chats, Widgets und Aufgaben. Plan, Datenexport und Kontolöschung findest du in den Einstellungen.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="/app" className="inline-flex h-11 items-center rounded-full px-5 text-[15px] font-medium text-white" style={{ background: BRAND_GRADIENT }}>
            Im Browser öffnen
          </a>
          <a href="strawmind://" className="inline-flex h-11 items-center rounded-full border border-border px-5 text-[15px] font-medium hover:bg-muted">
            App öffnen
          </a>
          <Link to="/mfa" className="inline-flex h-11 items-center rounded-full border border-border px-5 text-[15px] font-medium hover:bg-muted">
            Zwei-Faktor-Anmeldung
          </Link>
          <button type="button" onClick={logout} className="inline-flex h-11 items-center rounded-full border border-border px-5 text-[15px] font-medium hover:bg-muted">
            Abmelden
          </button>
        </div>
      </div>
    </SiteShell>
  );
}
