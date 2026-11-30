import "server-only";
import webpush from "web-push";
import { categoriaNotificacion, type CategoriaNotificacion } from "@/features/notificaciones/categorias";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * HU-62 · Envío de notificaciones push (Web Push con claves VAPID). Sin las claves
 * configuradas no se envía nada y las notificaciones in-app siguen igual.
 */

export const pushConfigurado = () => Boolean(publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY && serverEnv.VAPID_PRIVATE_KEY);

let configurado = false;
function configurar() {
  if (!configurado) {
    webpush.setVapidDetails(serverEnv.VAPID_SUBJECT, publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, serverEnv.VAPID_PRIVATE_KEY!);
    configurado = true;
  }
}

export interface AvisoPush {
  titulo: string;
  cuerpo: string;
  url: string;
  etiqueta?: string;
}

interface Suscripcion {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Envía un aviso a una suscripción. Devuelve "vencida" si el navegador la anuló (404/410). */
async function enviarA(s: Suscripcion, aviso: AvisoPush): Promise<"ok" | "vencida" | "error"> {
  try {
    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(aviso), { TTL: 60 * 60 * 24, urgency: "normal" });
    return "ok";
  } catch (e) {
    const estado = (e as { statusCode?: number }).statusCode;
    return estado === 404 || estado === 410 ? "vencida" : "error";
  }
}

/** Envía el aviso a todos los dispositivos de un usuario (p. ej., la prueba desde el perfil). */
export async function enviarPushAUsuario(usuarioId: string, aviso: AvisoPush) {
  if (!pushConfigurado()) return { enviados: 0, vencidas: 0 };
  configurar();
  const db = createAdminClient();
  const { data: subs } = await db.from("push_suscripciones").select("id, endpoint, p256dh, auth").eq("usuario_id", usuarioId);
  return entregar(subs ?? [], () => aviso);
}

async function entregar(subs: Suscripcion[], aviso: (s: Suscripcion) => AvisoPush | null) {
  const db = createAdminClient();
  let enviados = 0;
  const vencidas: number[] = [];
  const usadas: number[] = [];
  for (const s of subs) {
    const a = aviso(s);
    if (!a) continue;
    const r = await enviarA(s, a);
    if (r === "ok") {
      enviados++;
      usadas.push(s.id);
    } else if (r === "vencida") vencidas.push(s.id);
  }
  if (vencidas.length) await db.from("push_suscripciones").delete().in("id", vencidas);
  if (usadas.length) await db.from("push_suscripciones").update({ ultimo_envio: new Date().toISOString() }).in("id", usadas);
  return { enviados, vencidas: vencidas.length };
}

/** Texto corto para el aviso: el mensaje completo va en el cuerpo, con un título por tipo. */
const TITULOS: Record<CategoriaNotificacion, string> = {
  mensajes: "Mensajes y foros",
  clases: "Clases y recordatorios",
  evaluaciones: "Evaluaciones",
  pagos: "Pagos e inscripciones",
  certificados: "Certificados y encuestas",
  otros: "PEDSAR",
};

/**
 * Procesa las notificaciones in-app recientes aún sin push (última hora): las envía
 * a los dispositivos de cada usuario si eligió ese tipo, y las marca como procesadas.
 * La llama /api/cron/push (pg_cron cada minuto, solo cuando hay pendientes).
 */
export async function enviarPushPendientes() {
  if (!pushConfigurado()) return { notificaciones: 0, enviados: 0, vencidas: 0 };
  configurar();
  const db = createAdminClient();
  const desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data: pendientes } = await db
    .from("notificaciones")
    .select("id, usuario_id, mensaje, enlace, usuario:perfiles(push_categorias)")
    .is("push_procesada_en", null)
    .gte("fecha_envio", desde)
    .order("fecha_envio")
    .limit(300);
  if (!pendientes?.length) return { notificaciones: 0, enviados: 0, vencidas: 0 };

  const usuarios = [...new Set(pendientes.map((n) => n.usuario_id))];
  const { data: subs } = await db.from("push_suscripciones").select("id, usuario_id, endpoint, p256dh, auth").in("usuario_id", usuarios);
  let enviados = 0;
  let vencidas = 0;
  for (const n of pendientes) {
    const perfil = (Array.isArray(n.usuario) ? n.usuario[0] : n.usuario) as { push_categorias?: string[] } | null;
    const categoria = categoriaNotificacion(n);
    if (!(perfil?.push_categorias ?? []).includes(categoria)) continue;
    const propias = (subs ?? []).filter((s) => s.usuario_id === n.usuario_id);
    if (!propias.length) continue;
    const r = await entregar(propias, () => ({ titulo: TITULOS[categoria], cuerpo: n.mensaje, url: n.enlace || "/cuenta/notificaciones", etiqueta: `notificacion-${n.id}` }));
    enviados += r.enviados;
    vencidas += r.vencidas;
  }
  await db
    .from("notificaciones")
    .update({ push_procesada_en: new Date().toISOString() })
    .in(
      "id",
      pendientes.map((n) => n.id),
    );
  return { notificaciones: pendientes.length, enviados, vencidas };
}
