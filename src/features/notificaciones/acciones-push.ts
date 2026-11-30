"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoFormulario } from "@/features/usuarios/esquemas";
import { registrarActividad } from "@/lib/auditoria";
import { requireUsuario } from "@/lib/auth";
import { enviarPushAUsuario, pushConfigurado } from "@/lib/push";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIAS_NOTIFICACION } from "./categorias";

const suscripcionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

/** HU-62 · Guarda la suscripción push de este navegador para la cuenta actual. */
export async function guardarSuscripcionPush(suscripcion: unknown, agente: string): Promise<EstadoFormulario> {
  const usuario = await requireUsuario();
  const d = suscripcionSchema.safeParse(suscripcion);
  if (!d.success) return { ok: false, mensaje: "El navegador no entregó una suscripción válida" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("registrar_suscripcion_push", {
    p_endpoint: d.data.endpoint,
    p_p256dh: d.data.keys.p256dh,
    p_auth: d.data.keys.auth,
    p_agente: agente.slice(0, 300),
  });
  if (error) return { ok: false, mensaje: "No se pudieron activar las notificaciones" };
  await registrarActividad(usuario.id, "ACTIVAR_PUSH", { agente: agente.slice(0, 120) });
  return { ok: true, mensaje: "Notificaciones activadas en este dispositivo" };
}

/** HU-62 · Quita la suscripción de este navegador (al desactivar o al cerrar sesión). */
export async function eliminarSuscripcionPush(endpoint: string): Promise<EstadoFormulario> {
  await requireUsuario();
  const d = z.string().max(1000).safeParse(endpoint);
  if (!d.success) return { ok: false };
  const supabase = await createClient();
  await supabase.from("push_suscripciones").delete().eq("endpoint", d.data);
  return { ok: true, mensaje: "Notificaciones desactivadas en este dispositivo" };
}

const categoriasValidas = CATEGORIAS_NOTIFICACION.map((c) => c.valor) as [string, ...string[]];

/** HU-62 · Tipos de aviso que el usuario quiere recibir por push. */
export async function actualizarCategoriasPush(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await requireUsuario();
  const d = z.array(z.enum(categoriasValidas)).safeParse(formData.getAll("categorias"));
  if (!d.success) return { ok: false, mensaje: "Tipos de aviso no válidos" };
  const supabase = await createClient();
  const { error } = await supabase.from("perfiles").update({ push_categorias: [...new Set(d.data)] }).eq("id", usuario.id);
  if (error) return { ok: false, mensaje: "No se pudo guardar la preferencia" };
  revalidatePath("/cuenta/notificaciones");
  return { ok: true, mensaje: d.data.length ? "Preferencias de notificaciones push guardadas" : "No recibirás notificaciones push" };
}

/** HU-62 · Envía un aviso de prueba a los dispositivos del usuario. */
export async function probarPush(): Promise<EstadoFormulario> {
  const usuario = await requireUsuario();
  if (!pushConfigurado()) return { ok: false, mensaje: "Las notificaciones push aún no están configuradas en el servidor" };
  const r = await enviarPushAUsuario(usuario.id, {
    titulo: "PEDSAR",
    cuerpo: "Las notificaciones push están funcionando en este dispositivo.",
    url: "/cuenta/notificaciones",
    etiqueta: "prueba",
  });
  return r.enviados ? { ok: true, mensaje: `Aviso de prueba enviado a ${r.enviados} dispositivo(s)` } : { ok: false, mensaje: "No hay dispositivos activos para enviar el aviso" };
}
