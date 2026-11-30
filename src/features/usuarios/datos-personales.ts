import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * HU-42 · Copia de los datos personales del usuario (derecho de acceso y
 * portabilidad, Ley N.º 29733) en JSON. Se usa en la descarga y en el envío
 * por correo. Solo incluye lo que el usuario escribió o le pertenece.
 */
export async function datosPersonalesJson(usuarioId: string): Promise<string> {
  const supabase = await createClient();
  const [{ data: perfil }, { data: inscripciones }, { data: notificaciones }, { data: mensajes }, { data: resenas }, { data: notas }] = await Promise.all([
    supabase
      .from("perfiles")
      .select("nombres, apellidos, correo, telefono, documento, rol, especialidad, biografia, certificaciones, fecha_registro, privacidad_version, privacidad_aceptada_en")
      .eq("id", usuarioId)
      .single(),
    supabase
      .from("inscripciones")
      .select(
        "codigo, estado, fecha_inscripcion, curso:cursos(titulo), pagos(monto, metodo, estado, fecha_pago), certificados(codigo_unico, fecha_emision), progreso(lecciones_completadas, total_lecciones, porcentaje, actualizado_en), asistencias(fecha, estado), intentos_evaluacion(evaluacion_id, numero_intento, puntaje_obtenido, fecha)",
      )
      .eq("estudiante_id", usuarioId),
    supabase.from("notificaciones").select("mensaje, tipo, leida, fecha_envio").eq("usuario_id", usuarioId),
    // Solo los mensajes que escribió: los del otro participante son datos de otra persona.
    supabase.from("mensajes").select("texto, enviado_en, leido_en, conversacion:conversaciones(curso:cursos(titulo))").eq("autor_id", usuarioId),
    supabase.from("resenas").select("estrellas, texto, oculta, creada_en, actualizada_en, curso:cursos(titulo)").eq("estudiante_id", usuarioId),
    // HU-61 · Notas personales en los videos (sin la migración, simplemente no hay).
    supabase.from("notas_video").select("segundo, texto, creado_en, contenido:contenidos(titulo)").eq("estudiante_id", usuarioId),
  ]);
  return JSON.stringify({ generado: new Date().toISOString(), perfil, inscripciones, notificaciones, mensajes, resenas, notas: notas ?? [] }, null, 2);
}
