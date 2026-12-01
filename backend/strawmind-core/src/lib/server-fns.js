// Server-Funktionen für die Webseiten (Rechtstexte, öffentliche Umfragen).
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { DEFAULT_IMPRESSUM, DEFAULT_DATENSCHUTZ } from "@/lib/legal";

// Impressum oder Datenschutz: Text aus den Admin-Einstellungen, sonst der Standardtext.
export const getLegal = createServerFn({ method: "GET" })
  .inputValidator(z.object({ key: z.enum(["impressum", "datenschutz"]) }))
  .handler(async ({ data, context }) => {
    const fallback = data.key === "impressum" ? DEFAULT_IMPRESSUM : DEFAULT_DATENSCHUTZ;
    try {
      const page = await context.getBase44().asServiceRole.entities.AppSetting.filter({ key: data.key }, { limit: 1 });
      const items = Array.isArray(page) ? page : page?.items || [];
      return { text: items[0]?.value || fallback };
    } catch {
      return { text: fallback };
    }
  });

export const getSurvey = createServerFn({ method: "GET" })
  .inputValidator(z.object({ code: z.string().min(3).max(20) }))
  .handler(async ({ data, context }) => {
    const { getSurveyPublic } = await import("@/lib/server/public.server");
    try {
      return { survey: await getSurveyPublic(context.getBase44().asServiceRole, data.code) };
    } catch (e) {
      return { survey: null, error: e?.message || "Umfrage nicht gefunden." };
    }
  });

export const submitSurvey = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      code: z.string().min(3).max(20),
      answers: z.record(z.string().max(20), z.union([z.string().max(2000), z.array(z.string().max(120)).max(12)])),
    }),
  )
  .handler(async ({ data, context }) => {
    const { submitSurveyPublic } = await import("@/lib/server/public.server");
    try {
      return await submitSurveyPublic(context.getBase44().asServiceRole, data.code, data.answers, getRequest());
    } catch (e) {
      return { ok: false, error: e?.message || "Antwort konnte nicht gespeichert werden." };
    }
  });
