"use server";

import { enviarCorreo } from "@/lib/email";
import { correoExportacionDatos } from "@/lib/email/plantillas";
import { registrarActividad } from "@/lib/auditoria";
import { requireUsuario } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { datosPersonalesJson } from "./datos-personales";
import type { EstadoFormulario } from "./esquemas";

/** Espera mínima entre dos envíos por correo para la misma cuenta. */
const ESPERA_MINUTOS = 10;

/**
 * HU-42 · Envía la copia de los datos personales al correo de la cuenta como
 * adjunto JSON (la HU pide un plazo máximo de 48 horas; se envía al instante).
 */
export async function enviarMisDatosPorCorreo(): Promise<EstadoFormulario> {
  const usuario = await requireUsuario();
  const db = createAdminClient();
  const desde = new Date(Date.now() - ESPERA_MINUTOS * 60_000).toISOString();
  const { count } = await db
    .from("registro_actividad")
    .select("id", { count: "exact", head: true })
    .eq("usuario_id", usuario.id)
    .eq("accion", "EXPORTAR_DATOS_CORREO")
    .gte("fecha_hora", desde);
  if ((count ?? 0) > 0) return { ok: false, mensaje: `Ya te enviamos tus datos hace poco. Espera ${ESPERA_MINUTOS} minutos para pedir otra copia.` };

  const json = await datosPersonalesJson(usuario.id);
  try {
    const r = await enviarCorreo({
      para: usuario.correo,
      ...correoExportacionDatos({ nombre: usuario.nombres || usuario.correo }),
      adjuntos: [{ nombre: "mis-datos-pedsar.json", contenido: Buffer.from(json, "utf8") }],
    });
    if (r.simulado) return { ok: false, mensaje: "El envío de correos aún no está configurado. Usa «Descargar JSON» mientras tanto." };
  } catch {
    return { ok: false, mensaje: "No se pudo enviar el correo. Inténtalo más tarde o descarga el archivo." };
  }
  await registrarActividad(usuario.id, "EXPORTAR_DATOS_CORREO", { formato: "JSON" });
  return { ok: true, mensaje: `Te enviamos tus datos a ${usuario.correo}` };
}
