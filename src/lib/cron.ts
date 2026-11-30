import "server-only";
import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env.server";

/** Compara el encabezado `Authorization: Bearer …` con CRON_SECRET en tiempo constante. */
export function cronAutorizado(request: Request) {
  const secreto = serverEnv.CRON_SECRET;
  const encabezado = request.headers.get("authorization");
  if (!secreto || !encabezado) return false;
  const a = Buffer.from(encabezado);
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
