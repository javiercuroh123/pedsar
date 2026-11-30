import { NextResponse } from "next/server";
import { enviarRecordatoriosPendientes } from "@/features/notificaciones/enviar";
import { cronAutorizado } from "@/lib/cron";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * HU-21 · HU-40 · RF-11 · GET /api/cron/recordatorios
 * La llama cada 15 minutos privado.disparar_recordatorios_correo() (pg_cron + pg_net)
 * con `Authorization: Bearer <CRON_SECRET>`. Es el mismo formato que usa Vercel Cron,
 * así que también se puede programar desde vercel.json en el plan Pro.
 * Está excluida del proxy: no hay sesión de usuario en estas llamadas.
 */
export async function GET(request: Request) {
  if (!cronAutorizado(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    const enviados = await enviarRecordatoriosPendientes();
    return NextResponse.json({ ok: true, ...enviados });
  } catch (e) {
    console.error("Recordatorios por correo:", (e as Error).message);
    return NextResponse.json({ error: "No se pudieron procesar los recordatorios" }, { status: 500 });
  }
}
