import { NextResponse } from "next/server";
import { cronAutorizado } from "@/lib/cron";
import { enviarPushPendientes } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * HU-62 · GET /api/cron/push
 * La llama privado.disparar_push() (pg_cron cada minuto, solo si hay avisos pendientes
 * para alguien suscrito) con `Authorization: Bearer <CRON_SECRET>`. Excluida del proxy.
 */
export async function GET(request: Request) {
  if (!cronAutorizado(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await enviarPushPendientes()) });
  } catch (e) {
    console.error("Notificaciones push:", (e as Error).message);
    return NextResponse.json({ error: "No se pudieron enviar las notificaciones push" }, { status: 500 });
  }
}
