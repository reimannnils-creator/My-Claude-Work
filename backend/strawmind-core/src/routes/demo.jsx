import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { StrawMindWeb } from "@/components/sm/StrawMindWeb";
import { demoApi } from "@/components/sm/demo";
import smCss from "@/components/sm/sm.css?url";

// Öffentliche Demo der Web-Version: Beispieldaten, keine Anmeldung, kein Server-Aufruf.
export const Route = createFileRoute("/demo")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "StrawMind – Demo im Browser" },
      { name: "description", content: "StrawMind im Browser ausprobieren: Chat, Agent, Apps und Sprachmodus mit Beispieldaten." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [{ rel: "stylesheet", href: smCss }],
  }),
  component: DemoPage,
});

function DemoPage() {
  const params = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const api = useMemo(() => demoApi(), []);
  return (
    <StrawMindWeb
      api={api}
      onLogout={() => { window.location.href = "/"; }}
      demoVoice={params.get("voice")}
      startPaywall={params.has("paywall")}
    />
  );
}
