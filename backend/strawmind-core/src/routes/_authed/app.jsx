import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { getAccessToken } from "@base44/sdk";
import { useAuth } from "@/lib/AuthContext";
import { StrawMindWeb } from "@/components/sm/StrawMindWeb";
import { liveApi } from "@/components/sm/api";
import smCss from "@/components/sm/sm.css?url";

// StrawMind im Browser (Handy, iPad, Laptop, PC): dieselben Konten und Daten wie die iOS-App –
// die Seite spricht mit derselben API (/api/v1) und demselben Anmelde-Token.
export const Route = createFileRoute("/_authed/app")({
  head: () => ({
    meta: [
      { title: "StrawMind" },
      { name: "robots", content: "noindex" },
      { name: "theme-color", content: "#ffffff" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "StrawMind" },
    ],
    links: [{ rel: "stylesheet", href: smCss }],
  }),
  component: AppPage,
});

function AppPage() {
  const { logout, navigateToLogin } = useAuth();
  const api = useMemo(() => liveApi({ getToken: () => getAccessToken(), onUnauthorized: () => navigateToLogin() }), [navigateToLogin]);
  return <StrawMindWeb api={api} onLogout={logout} />;
}
