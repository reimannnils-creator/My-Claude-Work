import { createFileRoute } from "@tanstack/react-router";
import { handleJson, optionsResponse, json, sync } from "@/lib/vok.server";

// POST /api/public-routes/sync  {deviceId, name, avatar, totalXp, monthXp, weekXp, monthKey, weekKey}
// oder {deviceId, delete:true}  (oeffentlich, ohne Login)
export const Route = createFileRoute("/api/public-routes/sync")({
  server: {
    handlers: {
      POST: ({ request, context }) => handleJson(request, context, sync),
      OPTIONS: () => optionsResponse(),
      GET: () => json({ ok: false, error: "method_not_allowed" }),
    },
  },
});
