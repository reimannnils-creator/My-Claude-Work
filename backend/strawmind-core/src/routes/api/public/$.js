// Öffentliche Links ohne Anmeldung: QR-Weiterleitung, Umfragen, veröffentlichte Apps und Dokumente, Pläne.
import { createFileRoute } from "@tanstack/react-router";
import { handlePublic } from "@/lib/server/public.server";

const handle = ({ request, params, context }) => handlePublic(request, params._splat || "", context);

export const Route = createFileRoute("/api/public/$")({
  server: {
    handlers: { GET: handle, POST: handle },
  },
});
