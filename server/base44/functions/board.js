import { createFileRoute } from "@tanstack/react-router";
import { handleJson, optionsResponse, json, board } from "@/lib/vok.server";

// POST /api/public-routes/board  {deviceId, scope: "all"|"month"|"week"}  (oeffentlich, ohne Login)
export const Route = createFileRoute("/api/public-routes/board")({
  server: {
    handlers: {
      POST: ({ request, context }) => handleJson(request, context, board),
      OPTIONS: () => optionsResponse(),
      GET: () => json({ ok: false, error: "method_not_allowed" }),
    },
  },
});
