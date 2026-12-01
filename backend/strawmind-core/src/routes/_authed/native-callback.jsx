import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { getAccessToken } from "@base44/sdk";
import { SiteShell, BRAND_GRADIENT } from "@/components/site/Site";

// Abschluss der Anmeldung für die iOS-App: Die App öffnet diese Seite in einem
// ASWebAuthenticationSession-Fenster. Nach der Anmeldung (E-Mail, Apple, Google)
// geht das Sitzungs-Token über strawmind://auth zurück an die App – nur mit dem
// "state", den die App mitgegeben hat.
export const Route = createFileRoute("/_authed/native-callback")({
  head: () => ({ meta: [{ title: "Anmeldung abschließen – StrawMind" }, { name: "robots", content: "noindex" }] }),
  component: NativeCallback,
});

function NativeCallback() {
  const [failed, setFailed] = useState(false);
  const target = useMemo(() => {
    if (typeof window === "undefined") return null;
    const state = new URLSearchParams(window.location.search).get("state") || "";
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(state)) return null;
    const token = getAccessToken();
    if (!token) return null;
    return `strawmind://auth?token=${encodeURIComponent(token)}&state=${encodeURIComponent(state)}`;
  }, []);

  useEffect(() => {
    if (!target) { setFailed(true); return; }
    window.location.replace(target);
  }, [target]);

  return (
    <SiteShell>
      <span aria-hidden="true" className="mb-6 block h-12 w-12 rounded-2xl" style={{ background: BRAND_GRADIENT }} />
      {failed ? (
        <>
          <h1 className="text-[28px] font-semibold tracking-[-0.02em]">Anmeldung konnte nicht übergeben werden</h1>
          <p className="mt-3 text-muted-foreground">Bitte starte die Anmeldung erneut in der StrawMind-App.</p>
        </>
      ) : (
        <>
          <h1 className="text-[28px] font-semibold tracking-[-0.02em]">Du bist angemeldet</h1>
          <p className="mt-3 text-muted-foreground">Zurück zur App …</p>
          {target && (
            <a href={target} className="mt-6 inline-flex h-12 items-center rounded-full px-6 text-[15px] font-medium text-white" style={{ background: BRAND_GRADIENT }}>
              StrawMind öffnen
            </a>
          )}
        </>
      )}
    </SiteShell>
  );
}
