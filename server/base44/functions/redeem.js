import { createFileRoute } from "@tanstack/react-router";
import { handleJson, optionsResponse, json, redeem } from "@/lib/vok.server";

// POST /api/public-routes/redeem  {deviceId, code}  (oeffentlich, ohne Login)
export const Route = createFileRoute("/api/public-routes/redeem")({
  server: {
    handlers: {
      POST: ({ request, context }) => handleJson(request, context, redeem),
      OPTIONS: () => optionsResponse(),
      GET: () => json({ ok: false, error: "method_not_allowed" }),
    },
  },
});
