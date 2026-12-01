// API der nativen StrawMind-App. Aufruf: POST /api/v1/<aktion> mit "Authorization: Bearer <Token>".
import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { handleApi } from "@/lib/server/api.server";

const handle = ({ request, params, context }) => handleApi(request, params._splat || "", context);

export const Route = createFileRoute("/api/v1/$")({
  server: {
    middleware: [requireUserRoute],
    handlers: { GET: handle, POST: handle },
  },
});
