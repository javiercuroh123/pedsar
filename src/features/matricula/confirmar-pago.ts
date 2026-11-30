import "server-only";
import { revalidatePath } from "next/cache";
import { uno } from "@/features/academico/consultas";
import { notificarAdministradores, notificarUsuario } from "@/features/notificaciones/enviar";
import { registrarActividad } from "@/lib/auditoria";
import { programarCorreo } from "@/lib/email";
import { correoConfirmacionMatricula } from "@/lib/email/plantillas";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EstadoPago } from "@/types/dominio";

export type ResultadoConfirmacion = "CONFIRMADO" | "YA_APROBADO" | "SIN_CUPO" | "NO_ENCONTRADO";

interface DatosConfirmacion {
  /** Quien confirma: el administrador (validación Yape/Plin) o el estudiante (cupón 100 %). */
  actor: string | null;
}

interface InscripcionDelPago {
  id: string;
  codigo: string;
  estado: string;
  estudiante_id: string;
  curso_id: string;
  estudiante: unknown;
  curso: unknown;
}

/** Estados desde los que un pago puede aprobarse; un pago REEMBOLSADO nunca vuelve a APROBADO. */
const APROBABLE: EstadoPago[] = ["PENDIENTE", "VENCIDO", "RECHAZADO"];

/**
 * Único punto de confirmación de un pago (validación del administrador o beca al 100 %).
 * Es idempotente: si se intenta confirmar dos veces, solo una procede. El comprobante
 * interno en PDF lo emite la BD mediante trigger.
 */
export async function confirmarPago(pagoId: string, datos: DatosConfirmacion): Promise<ResultadoConfirmacion> {
  const db = createAdminClient();
  const { data: pago, error: errorLectura } = await db
    .from("pagos")
    .select(
      "id, estado, inscripcion:inscripciones(id, codigo, estado, estudiante_id, curso_id, estudiante:perfiles(nombres, correo), curso:cursos(titulo))",
    )
    .eq("id", pagoId)
    .maybeSingle();
  if (errorLectura) throw new Error(`No se pudo leer el pago: ${errorLectura.message}`);
  const ins = uno<InscripcionDelPago>(pago?.inscripcion);
  if (!pago || !ins) return "NO_ENCONTRADO";
  const curso = uno<{ titulo: string }>(ins.curso)?.titulo ?? "tu curso";

  if (!APROBABLE.includes(pago.estado as EstadoPago)) {
    if (pago.estado !== "APROBADO" || ins.estado !== "PENDIENTE") return "YA_APROBADO";
  } else {
    const { data: actualizado, error } = await db
      .from("pagos")
      .update({
        estado: "APROBADO",
        fecha_pago: new Date().toISOString(),
        observacion: null,
      })
      .eq("id", pagoId)
      .in("estado", APROBABLE)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(`No se pudo aprobar el pago: ${error.message}`);
    if (!actualizado) return "YA_APROBADO";
    await registrarActividad(datos.actor, "PAGO_APROBADO", {
      pago: pagoId,
      inscripcion: ins.codigo,
    });
  }

  const avisarSinCupo = async (): Promise<ResultadoConfirmacion> => {
    await registrarActividad(datos.actor, "PAGO_SIN_CUPO", { pago: pagoId, inscripcion: ins.codigo });
    await notificarAdministradores(`Pago aprobado sin cupo · ${curso} · ${ins.codigo}: hay que reembolsar al estudiante`, "/admin/inscripciones");
    await notificarUsuario(
      ins.estudiante_id,
      `Recibimos tu pago de ${curso}, pero tu reserva ya había vencido y no quedan cupos. Te contactaremos para devolverte el dinero.`,
      "/estudiante/pagos",
    );
    revalidar();
    return "SIN_CUPO";
  };
  if (ins.estado === "CANCELADA" && !(await hayLugarPara(ins))) {
    return avisarSinCupo();
  }

  const { error: errorInscripcion } = await db.from("inscripciones").update({ estado: "CONFIRMADA", vence_en: null }).eq("id", ins.id);
  if (errorInscripcion) {
    if (errorInscripcion.code === "P0001" || errorInscripcion.code === "23505") return avisarSinCupo();
    await notificarAdministradores(`Pago aprobado de ${ins.codigo}, pero no se pudo confirmar la matrícula: ${errorInscripcion.message}`, "/admin/inscripciones");
    throw new Error(`No se pudo confirmar la matrícula: ${errorInscripcion.message}`);
  }
  await notificarUsuario(ins.estudiante_id, `¡Tu inscripción en ${curso} fue confirmada! Ya puedes ingresar al aula virtual.`, "/estudiante/cursos");

  const estudiante = uno<{ nombres: string; correo: string }>(ins.estudiante);
  if (estudiante?.correo) {
    const { data: comprobante } = await db.from("comprobantes").select("id, serie, numero").eq("pago_id", pagoId).maybeSingle();
    const sitio = publicEnv.NEXT_PUBLIC_SITE_URL;
    programarCorreo({
      para: estudiante.correo,
      ...correoConfirmacionMatricula({
        nombre: estudiante.nombres || "estudiante",
        curso,
        codigo: ins.codigo,
        url: `${sitio}/estudiante/cursos`,
        comprobante: comprobante ? { numero: `${comprobante.serie}-${comprobante.numero}`, url: `${sitio}/comprobantes/${comprobante.id}/pdf` } : undefined,
      }),
    });
  }
  revalidar();
  return "CONFIRMADO";
}

/** Una reserva vencida se reactiva si queda cupo y el estudiante no se volvió a inscribir. */
async function hayLugarPara(ins: InscripcionDelPago) {
  const db = createAdminClient();
  const { data: cupo } = await db.rpc("cupo_disponible", { p_curso: ins.curso_id });
  if (!cupo || cupo <= 0) return false;
  const { data: otras } = await db
    .from("inscripciones")
    .select("id")
    .eq("estudiante_id", ins.estudiante_id)
    .eq("curso_id", ins.curso_id)
    .neq("estado", "CANCELADA")
    .neq("id", ins.id);
  return !otras?.length;
}

function revalidar() {
  revalidatePath("/estudiante", "layout");
  revalidatePath("/admin", "layout");
}
