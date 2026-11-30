"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { registrarActividad } from "@/lib/auditoria";
import { requireRol } from "@/lib/auth";
import { generarCodigoCertificado } from "@/lib/certificados";
import { programarCorreo } from "@/lib/email";
import { correoCertificadoEmitido, correoPagoObservado, correoPagoRechazado } from "@/lib/email/plantillas";
import { formatearFechaHora, nombreCompleto } from "@/lib/formato";
import { evaluarAptitud } from "@/config/academico";
import { PLAZO_PAGO_HORAS } from "@/config/matricula";
import { obtenerResultados } from "@/features/certificacion/consultas";
import { enlaceEncuestaDe } from "@/features/encuestas/enlace";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { uno } from "@/features/academico/consultas";
import { copiarEstructura, datosPlantilla, estructuraPlantilla } from "@/features/academico/plantillas-comun";
import { conciliarPago, confirmarPago, type ResultadoConciliacion } from "@/features/matricula/confirmar-pago";
import { notificarAdministradores, notificarUsuario as notificar } from "@/features/notificaciones/enviar";
import { getPasarela } from "@/lib/pagos";
import { celularOpcional, type EstadoFormulario } from "@/features/usuarios/esquemas";

/**
 * Acciones del administrador. La mayoría usan el cliente con sesión (RLS: es_admin);
 * pagos, notificaciones e invitaciones requieren el cliente admin (sin políticas de escritura).
 */
const admin = () => requireRol("administrador");
const fallo = (e: z.ZodError): EstadoFormulario => ({ ok: false, mensaje: e.issues[0]?.message ?? "Datos no válidos" });
const vacioANull = (v: unknown) => (v === "" ? null : v);

const slugDe = (texto: string) =>
  texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

async function slugUnico(base: string, excluirId?: string) {
  const supabase = await createClient();
  let slug = slugDe(base) || "curso";
  for (let i = 2; ; i++) {
    let q = supabase.from("cursos").select("id").eq("slug", slug);
    if (excluirId) q = q.neq("id", excluirId);
    const { data } = await q.maybeSingle();
    if (!data) return slug;
    slug = `${slugDe(base)}-${i}`;
  }
}

// ---------- Cursos (HU-04 · HU-56 · HU-57) ----------
const cursoSchema = z.object({
  id: z.preprocess(vacioANull, z.uuid().nullable()),
  titulo: z.string().trim().min(3, "Escribe el título").max(160),
  descripcion: z.string().trim().max(2000).optional(),
  requisitosPrevios: z.string().trim().max(500).optional(),
  prerrequisitoCursoId: z.preprocess(vacioANull, z.uuid().nullable().optional()),
  categoriaId: z.preprocess(vacioANull, z.coerce.number().int().nullable()),
  instructorId: z.preprocess(vacioANull, z.uuid().nullable()),
  nivel: z.enum(["BASICO", "INTERMEDIO", "AVANZADO"]),
  // La empresa dicta todos sus cursos en modalidad virtual.
  modalidad: z.literal("VIRTUAL", { error: "Los cursos se dictan solo en modalidad virtual" }).default("VIRTUAL"),
  precio: z.coerce.number().min(0, "El precio no puede ser negativo"),
  cupo: z.coerce.number().int().min(1, "El cupo debe ser al menos 1"),
  horas: z.coerce.number().int().min(0),
  estado: z.enum(["BORRADOR", "PUBLICADO", "DESPUBLICADO"]),
  destacado: z.preprocess((v) => v === "on", z.boolean()),
  publicarEn: z.preprocess(vacioANull, z.string().nullable()),
  imagen: z.preprocess(vacioANull, z.url("La imagen debe ser una URL").nullable()),
});

export async function guardarCurso(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = cursoSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return fallo(d.error);
  const c = d.data;
  if (c.id && c.prerrequisitoCursoId && c.prerrequisitoCursoId === c.id) {
    return { ok: false, mensaje: "Un curso no puede ser prerrequisito de sí mismo" };
  }
  const supabase = await createClient();
  const publicarEn = c.publicarEn ? new Date(`${c.publicarEn}:00-05:00`).toISOString() : null;
  const programadoFuturo = publicarEn !== null && new Date(publicarEn).getTime() > Date.now();
  const estado = programadoFuturo && c.estado === "PUBLICADO" ? "BORRADOR" : c.estado;
  const fila = {
    titulo: c.titulo,
    descripcion: c.descripcion || null,
    requisitos_previos: c.requisitosPrevios || null,
    prerrequisito_curso_id: c.prerrequisitoCursoId ?? null,
    categoria_id: c.categoriaId,
    instructor_id: c.instructorId,
    nivel: c.nivel,
    modalidad: c.modalidad,
    precio: c.precio,
    cupo_maximo: c.cupo,
    duracion_horas: c.horas,
    estado,
    destacado: c.destacado,
    publicar_en: publicarEn,
    imagen_url: c.imagen,
  };
  const { error } = c.id
    ? await supabase.from("cursos").update(fila).eq("id", c.id)
    : await supabase.from("cursos").insert({ ...fila, slug: await slugUnico(c.titulo) });
  if (error) return { ok: false, mensaje: `No se pudo guardar: ${error.message}` };
  await registrarActividad(usuario.id, c.id ? "EDITAR_CURSO" : "CREAR_CURSO", { titulo: c.titulo, estado });
  revalidatePath("/", "layout");
  return { ok: true, mensaje: c.id ? "Curso actualizado" : "Curso creado" };
}

export async function cambiarEstadoCurso(formData: FormData) {
  const usuario = await admin();
  const id = z.uuid().parse(formData.get("id"));
  const estado = z.enum(["PUBLICADO", "DESPUBLICADO", "BORRADOR"]).parse(formData.get("estado"));
  const supabase = await createClient();
  await supabase
    .from("cursos")
    .update(estado === "PUBLICADO" ? { estado, publicar_en: null } : { estado })
    .eq("id", id);
  await registrarActividad(usuario.id, estado === "PUBLICADO" ? "PUBLICAR_CURSO" : "DESPUBLICAR_CURSO", { curso: id });
  revalidatePath("/", "layout");
}

/**
 * HU-54 · Duplica un curso para otra cohorte: la copia nace en borrador, con un
 * identificador nuevo, sus módulos y, si se pide, sus contenidos (videos, PDF y
 * enlaces). Los archivos no se copian en Storage: la copia apunta a los mismos,
 * que nunca se borran al quitar un contenido.
 */
export async function duplicarCurso(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const id = z.uuid().parse(formData.get("id"));
  const conContenidos = formData.get("contenidos") === "on";
  const supabase = await createClient();
  const { data: original } = await supabase
    .from("cursos")
    .select(
      "titulo, descripcion, imagen_url, nivel, modalidad, precio, cupo_maximo, duracion_horas, categoria_id, instructor_id, requisitos_previos, prerrequisito_curso_id, modulos(id, titulo, orden, contenidos(titulo, tipo, url_archivo, orden))",
    )
    .eq("id", id)
    .single();
  if (!original) return { ok: false, mensaje: "El curso no existe" };
  const { modulos, ...resto } = original;
  const titulo = `${original.titulo} (copia)`;
  const { data: copia, error } = await supabase
    .from("cursos")
    .insert({ ...resto, titulo, slug: await slugUnico(titulo), estado: "BORRADOR", destacado: false })
    .select("id")
    .single();
  if (error || !copia) return { ok: false, mensaje: "No se pudo duplicar el curso" };

  const ordenados = [...(modulos ?? [])].sort((a, b) => a.orden - b.orden);
  let materiales = 0;
  for (const m of ordenados) {
    const { data: modulo } = await supabase.from("modulos").insert({ titulo: m.titulo, orden: m.orden, curso_id: copia.id }).select("id").single();
    const contenidos = m.contenidos ?? [];
    if (conContenidos && modulo && contenidos.length) {
      await supabase.from("contenidos").insert(contenidos.map((c) => ({ ...c, modulo_id: modulo.id })));
      materiales += contenidos.length;
    }
  }
  await registrarActividad(usuario.id, "DUPLICAR_CURSO", { original: id, copia: copia.id, contenidos: conContenidos });
  revalidatePath("/admin/cursos");
  const detalle = conContenidos ? ` con ${ordenados.length} módulos y ${materiales} contenidos` : ` con ${ordenados.length} módulos, sin contenidos`;
  return { ok: true, mensaje: `Se creó «${titulo}» en borrador${detalle}` };
}

const cursoDesdePlantillaSchema = z.object({
  plantillaId: z.coerce.number().int().positive(),
  titulo: z.string().trim().min(5, "El título debe tener al menos 5 caracteres").max(150, "Hasta 150 caracteres"),
});

/**
 * HU-53 · Crea un curso nuevo (en borrador y sin instructor) con los datos
 * generales, los módulos y los contenidos de una plantilla.
 */
export async function crearCursoDesdePlantilla(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = cursoDesdePlantillaSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return fallo(d.error);
  const supabase = await createClient();
  const { data: plantilla } = await supabase.from("plantillas_curso").select("id, estructura, datos").eq("id", d.data.plantillaId).maybeSingle();
  if (!plantilla) return { ok: false, mensaje: "La plantilla ya no existe" };
  const estructura = estructuraPlantilla.safeParse(plantilla.estructura);
  const datos = datosPlantilla.safeParse(plantilla.datos);
  if (!estructura.success || !datos.success) return { ok: false, mensaje: "La plantilla está dañada y no se puede usar" };

  // La categoría pudo borrarse después de guardar la plantilla.
  let categoria = datos.data.categoria_id ?? null;
  if (categoria) {
    const { data: cat } = await supabase.from("categorias").select("id").eq("id", categoria).maybeSingle();
    if (!cat) categoria = null;
  }
  const { data: curso, error } = await supabase
    .from("cursos")
    .insert({
      ...datos.data,
      categoria_id: categoria,
      titulo: d.data.titulo,
      slug: await slugUnico(d.data.titulo),
      modalidad: "VIRTUAL",
      estado: "BORRADOR",
      destacado: false,
    })
    .select("id")
    .single();
  if (error || !curso) return { ok: false, mensaje: "No se pudo crear el curso" };
  try {
    const r = await copiarEstructura(supabase, curso.id, estructura.data);
    await registrarActividad(usuario.id, "CREAR_CURSO_DESDE_PLANTILLA", { plantilla: plantilla.id, curso: curso.id, ...r });
    revalidatePath("/admin/cursos");
    return { ok: true, mensaje: `Se creó «${d.data.titulo}» en borrador con ${r.modulos} módulos y ${r.contenidos} contenidos. Asígnale instructor y fechas en «Cursos».` };
  } catch {
    revalidatePath("/admin/cursos");
    return { ok: false, mensaje: "El curso se creó, pero la estructura se copió solo en parte. Revísalo en «Cursos»." };
  }
}

export async function eliminarCurso(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  const { error } = await supabase.from("cursos").delete().eq("id", id);
  if (error) {
    // inscripciones.curso_id es ON DELETE RESTRICT: no se borran cursos con matrículas.
    return { ok: false, mensaje: "El curso tiene inscripciones; despublícalo en lugar de eliminarlo." };
  }
  await registrarActividad(usuario.id, "ELIMINAR_CURSO", { curso: id });
  revalidatePath("/", "layout");
  return { ok: true, mensaje: "Curso eliminado" };
}

// ---------- Categorías (HU-18) ----------
const categoriaSchema = z.object({
  id: z.preprocess(vacioANull, z.coerce.number().int().nullable()),
  nombre: z.string().trim().min(3, "Escribe el nombre").max(80),
  descripcion: z.string().trim().max(300).optional(),
  padreId: z.preprocess(vacioANull, z.coerce.number().int().nullable().optional()),
  imagenUrl: z.preprocess(vacioANull, z.url("La imagen debe ser una URL").nullable().optional()),
});

export async function guardarCategoria(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = categoriaSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return fallo(d.error);
  if (d.data.id && d.data.padreId && d.data.id === d.data.padreId) {
    return { ok: false, mensaje: "Una categoría no puede ser subcategoría de sí misma" };
  }
  const supabase = await createClient();
  const fila = {
    nombre: d.data.nombre,
    slug: slugDe(d.data.nombre),
    descripcion: d.data.descripcion || null,
    ...(d.data.padreId !== undefined && { padre_id: d.data.padreId }),
    ...(d.data.imagenUrl !== undefined && { imagen_url: d.data.imagenUrl }),
  };
  const { error } = d.data.id
    ? await supabase.from("categorias").update(fila).eq("id", d.data.id)
    : await supabase.from("categorias").insert(fila);
  if (error) return { ok: false, mensaje: error.code === "23505" ? "Ya existe una categoría con ese nombre" : error.message };
  await registrarActividad(usuario.id, "GUARDAR_CATEGORIA", { nombre: d.data.nombre });
  revalidatePath("/", "layout");
  return { ok: true, mensaje: "Categoría guardada" };
}

export async function alternarCategoria(formData: FormData) {
  await admin();
  const id = z.coerce.number().int().parse(formData.get("id"));
  const activa = formData.get("activa") === "true";
  const supabase = await createClient();
  await supabase.from("categorias").update({ activa }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function eliminarCategoria(formData: FormData) {
  await admin();
  const id = z.coerce.number().int().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("categorias").delete().eq("id", id); // los cursos quedan sin categoría (ON DELETE SET NULL)
  revalidatePath("/", "layout");
}

// ---------- Inscripciones y pagos (HU-07 · HU-12 · HU-17) ----------
export async function resolverPago(formData: FormData) {
  const usuario = await admin();
  const inscripcionId = z.uuid().parse(formData.get("inscripcionId"));
  const aprobar = formData.get("decision") === "aprobar";
  const db = createAdminClient();

  const { data: ins } = await db
    .from("inscripciones")
    .select("id, codigo, estado, estudiante_id, estudiante:perfiles(nombres, correo), curso:cursos(titulo, slug), pagos(id)")
    .eq("id", inscripcionId)
    .single();
  // Solo se resuelve una vez (evita confirmar dos veces y duplicar correos).
  if (!ins || ins.estado !== "PENDIENTE") return;
  const pago = uno<{ id: string }>(ins.pagos);

  if (aprobar) {
    // Mismo camino que el pago en línea: confirma, emite el comprobante y avisa.
    if (pago) await confirmarPago(pago.id, { actor: usuario.id });
    revalidatePath("/admin", "layout");
    return;
  }

  await db.from("pagos").update({ estado: "RECHAZADO", fecha_pago: null }).eq("inscripcion_id", inscripcionId);
  await db.from("inscripciones").update({ estado: "CANCELADA" }).eq("id", inscripcionId);

  const curso = uno<{ titulo: string; slug: string }>(ins.curso);
  const estudiante = uno<{ nombres: string; correo: string }>(ins.estudiante);
  await notificar(ins.estudiante_id, `No pudimos validar el pago de tu inscripción ${ins.codigo}. Si aún hay cupos, puedes volver a inscribirte.`, "/estudiante/pagos");
  if (estudiante?.correo && curso) {
    programarCorreo({
      para: estudiante.correo,
      ...correoPagoRechazado({
        nombre: estudiante.nombres || "estudiante",
        curso: curso.titulo,
        codigo: ins.codigo,
        url: `${publicEnv.NEXT_PUBLIC_SITE_URL}/cursos/${curso.slug}`,
      }),
    });
  }
  await registrarActividad(usuario.id, "RECHAZAR_PAGO", { inscripcion: ins.codigo });
  revalidatePath("/admin", "layout");
}

const observacionSchema = z.object({
  inscripcionId: z.uuid(),
  motivo: z.string().trim().min(5, "Indica qué debe corregir el estudiante").max(300),
});

/**
 * Validar comprobantes · devuelve un pago manual al estudiante para que corrija
 * el N.º de operación o la captura, sin cancelar su inscripción (que bloquearía
 * una nueva matrícula en el mismo curso).
 */
export async function observarPago(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = observacionSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return fallo(d.error);
  const db = createAdminClient();

  const { data: ins } = await db
    .from("inscripciones")
    .select("id, codigo, estado, estudiante_id, estudiante:perfiles(nombres, correo), curso:cursos(titulo), pagos(id, estado, numero_operacion)")
    .eq("id", d.data.inscripcionId)
    .single();
  const pago = uno<{ id: string; estado: string; numero_operacion: string | null }>(ins?.pagos);
  if (!ins || !pago || ins.estado !== "PENDIENTE" || pago.estado !== "PENDIENTE") return { ok: false, mensaje: "El pago ya no está pendiente" };

  const { error } = await db
    .from("pagos")
    .update({ observacion: d.data.motivo, numero_operacion: null, voucher_ruta: null, reportado_en: null })
    .eq("id", pago.id);
  if (error) return { ok: false, mensaje: error.message };
  // El estudiante tiene de nuevo el plazo completo para corregir el pago.
  const venceEn = new Date(Date.now() + PLAZO_PAGO_HORAS * 3600 * 1000);
  await db.from("inscripciones").update({ vence_en: venceEn.toISOString() }).eq("id", ins.id);

  const curso = uno<{ titulo: string }>(ins.curso);
  await notificar(
    ins.estudiante_id,
    `Revisamos tu pago de ${curso?.titulo ?? "tu curso"}: ${d.data.motivo}. Corrígelo en «Pagos» antes del ${formatearFechaHora(venceEn)}.`,
    "/estudiante/pagos",
  );
  const estudiante = uno<{ nombres: string; correo: string }>(ins.estudiante);
  if (estudiante?.correo) {
    programarCorreo({
      para: estudiante.correo,
      ...correoPagoObservado({
        nombre: estudiante.nombres || "estudiante",
        curso: curso?.titulo ?? "tu curso",
        motivo: d.data.motivo,
        venceEn: formatearFechaHora(venceEn),
        url: `${publicEnv.NEXT_PUBLIC_SITE_URL}/estudiante/pagos`,
      }),
    });
  }
  await registrarActividad(usuario.id, "OBSERVAR_PAGO", { inscripcion: ins.codigo, numero_operacion: pago.numero_operacion, motivo: d.data.motivo });
  revalidatePath("/admin", "layout");
  return { ok: true, mensaje: "Pago devuelto al estudiante para corrección" };
}

type EstadoReembolso = "SOLICITADO" | "APROBADO" | "RECHAZADO" | "PROCESADO";

type PagoReembolsable = {
  id: string;
  inscripcion_id: string;
  metodo: string;
  monto: number;
  estado: string;
  referencia_pasarela: string | null;
  inscripcion: unknown;
};

/**
 * HU-50 · Reembolsos. «aprobar» o «rechazar» una solicitud (una sola vez: la fila se
 * toma con una actualización condicionada). Los cargos de Culqi (tarjeta o Yape) se
 * devuelven en la pasarela por lo que se pagó; si Culqi falla, el reembolso queda
 * APROBADO y el administrador puede «reintentar» o marcarlo como devuelto a «manual».
 * Los pagos directos (y las órdenes de billetera) se devuelven a mano.
 */
export async function resolverReembolso(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const id = z.coerce.number().int().parse(formData.get("id"));
  const decision = z.enum(["aprobar", "rechazar", "reintentar", "manual"]).parse(formData.get("decision"));
  const db = createAdminClient();
  const { data: r } = await db
    .from("reembolsos")
    .select("id, estado, motivo, monto, pago:pagos(id, inscripcion_id, metodo, monto, estado, referencia_pasarela, inscripcion:inscripciones(estudiante_id))")
    .eq("id", id)
    .maybeSingle();
  const pago = uno<PagoReembolsable>(r?.pago);
  if (!r || !pago) return { ok: false, mensaje: "No encontramos la solicitud" };
  const yaAtendida = { ok: false, mensaje: "Esta solicitud ya fue atendida" };
  const estudiante = uno<{ estudiante_id: string }>(pago.inscripcion)?.estudiante_id;

  // Toma la solicitud: si otro administrador (o un doble clic) ya la resolvió, no hace nada.
  const tomar = async (desde: EstadoReembolso, a: EstadoReembolso) => {
    const { data } = await db.from("reembolsos").update({ estado: a }).eq("id", id).eq("estado", desde).select("id").maybeSingle();
    return Boolean(data);
  };
  const cerrar = async (mensaje: string): Promise<EstadoFormulario> => {
    const { error } = await db.rpc("finalizar_reembolso", { p_reembolso: id, p_actor: usuario.id });
    if (error) return { ok: false, mensaje: "No se pudo registrar el cierre. Si el dinero ya fue devuelto, usa «Marcar como devuelto» para registrar la entrega, sin repetir la transferencia." };
    if (decision === "manual") await registrarActividad(usuario.id, "REEMBOLSO_MANUAL", { reembolso: id });
    revalidatePath("/admin", "layout");
    revalidatePath("/estudiante", "layout");
    return { ok: true, mensaje };
  };
  const enPasarela = pago.metodo === "CULQI" && Boolean(pago.referencia_pasarela?.startsWith("chr_"));
  /** Devuelve en Culqi; null si salió bien o el motivo del fallo. */
  const devolverEnCulqi = () =>
    getPasarela("culqi")
      .reembolsar(pago.referencia_pasarela!, Number(pago.monto), r.motivo)
      .then((res) => (res.aprobado ? null : res.mensaje))
      .catch((e: Error) => e.message);
  const fallo = async (motivo: string) => {
    await notificarAdministradores(`El reembolso ${id} no se pudo procesar en Culqi: ${motivo}. Reintenta o devuélvelo en CulqiPanel.`, "/admin/inscripciones?tab=reembolsos");
    await registrarActividad(usuario.id, "REEMBOLSO_FALLIDO", { reembolso: id, motivo });
    revalidatePath("/admin", "layout");
    return { ok: false, mensaje: `Culqi no procesó el reembolso: ${motivo}. Puedes reintentar o marcarlo como devuelto a mano.` };
  };

  if (decision === "rechazar") {
    if (!(await tomar("SOLICITADO", "RECHAZADO"))) return yaAtendida;
    if (estudiante) await notificar(estudiante, "Tu solicitud de reembolso fue rechazada.", "/estudiante/pagos");
    await registrarActividad(usuario.id, "RECHAZAR_REEMBOLSO", { reembolso: id });
    revalidatePath("/admin", "layout");
    return { ok: true, mensaje: "Solicitud rechazada" };
  }

  if (decision === "aprobar") {
    if (!(await tomar("SOLICITADO", "APROBADO"))) return yaAtendida;
    if (estudiante) await notificar(estudiante, "Tu solicitud de reembolso fue aprobada.", "/estudiante/pagos");
    await registrarActividad(usuario.id, "APROBAR_REEMBOLSO", { reembolso: id });
    if (!enPasarela) {
      // Aprobar autoriza la devolución; el dinero sigue pendiente de entrega.
      revalidatePath("/admin", "layout");
      return { ok: true, mensaje: "Reembolso aprobado: devuelve el dinero al estudiante." };
    }
    const motivo = await devolverEnCulqi();
    if (motivo !== null) return fallo(motivo);
    return cerrar("Reembolso procesado en Culqi");
  }

  // reintentar / manual: solo para un reembolso aprobado cuyo pago aún no se devolvió.
  if (r.estado !== "APROBADO" || (pago.estado !== "APROBADO" && !(decision === "manual" && pago.estado === "REEMBOLSADO"))) return yaAtendida;
  if (decision === "manual") {
    return cerrar("Reembolso marcado como devuelto");
  }
  if (!enPasarela) return { ok: false, mensaje: "Este pago se devuelve a mano" };
  const motivo = await devolverEnCulqi();
  if (motivo !== null) return fallo(motivo);
  return cerrar("Reembolso procesado en Culqi");
}

const MENSAJE_CONCILIACION: Record<ResultadoConciliacion, [boolean, string]> = {
  CONFIRMADO: [true, "Pago verificado en Culqi: la matrícula quedó confirmada."],
  YA_APROBADO: [true, "El pago ya estaba confirmado."],
  DUPLICADO: [false, "Culqi registra un cobro duplicado: revísalo y reembolsa en CulqiPanel."],
  SIN_CUPO: [false, "El pago está en Culqi, pero ya no hay cupo: hay que reembolsar al estudiante."],
  NO_ENCONTRADO: [false, "No encontramos ese pago."],
  NO_PAGADO: [false, "Culqi aún no registra este pago."],
  MONTO_DISTINTO: [false, "El monto pagado en Culqi no coincide; revísalo en CulqiPanel."],
  SIN_REFERENCIA: [false, "Este pago aún no tiene una orden ni un cargo en Culqi."],
};

/**
 * Conciliación manual de un pago en línea cuyo aviso no llegó: se pregunta a la API de
 * Culqi y solo se confirma si allí está pagado con el monto correcto.
 */
export async function verificarPagoEnCulqi(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const pagoId = z.uuid().parse(formData.get("pagoId"));
  try {
    const [ok, mensaje] = MENSAJE_CONCILIACION[await conciliarPago(pagoId, usuario.id)];
    revalidatePath("/admin", "layout");
    return { ok, mensaje };
  } catch (e) {
    return { ok: false, mensaje: (e as Error).message };
  }
}

// ---------- Cupones (HU-32) ----------
const cuponSchema = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4,20}$/, "Usa de 4 a 20 letras o números, sin espacios"),
  porcentaje: z.coerce.number().min(1).max(100),
  vigencia: z.iso.date("Fecha no válida"),
  usos: z.preprocess(vacioANull, z.coerce.number().int().positive().nullable()),
});

/** HU-32 · Sin cursos marcados el cupón vale para todos; con cursos, solo para esos. */
export async function crearCupon(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = cuponSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return fallo(d.error);
  const cursos = z.array(z.uuid()).safeParse([...new Set(formData.getAll("cursos").map(String))]);
  if (!cursos.success) return { ok: false, mensaje: "Curso no válido" };
  const supabase = await createClient();
  const { data: cupon, error } = await supabase
    .from("cupones")
    .insert({ codigo: d.data.codigo, porcentaje_descuento: d.data.porcentaje, fecha_vigencia: d.data.vigencia, usos_maximos: d.data.usos })
    .select("id")
    .single();
  if (error || !cupon) return { ok: false, mensaje: error?.code === "23505" ? "Ese código ya existe" : (error?.message ?? "No se pudo crear el cupón") };
  if (cursos.data.length) {
    const { error: errorCursos } = await supabase.from("cupon_cursos").insert(cursos.data.map((curso_id) => ({ cupon_id: cupon.id, curso_id })));
    if (errorCursos) {
      // Sin sus cursos el cupón valdría para todos: se borra para no aplicarlo de más.
      await supabase.from("cupones").delete().eq("id", cupon.id);
      return { ok: false, mensaje: "No se pudieron asignar los cursos al cupón" };
    }
  }
  await registrarActividad(usuario.id, "CREAR_CUPON", { codigo: d.data.codigo, cursos: cursos.data.length || "todos" });
  revalidatePath("/admin/cupones");
  const alcance = cursos.data.length ? ` para ${cursos.data.length === 1 ? "1 curso" : `${cursos.data.length} cursos`}` : " para todos los cursos";
  return { ok: true, mensaje: `Cupón ${d.data.codigo} creado${alcance}` };
}

export async function alternarCupon(formData: FormData) {
  await admin();
  const id = z.coerce.number().int().parse(formData.get("id"));
  const activo = formData.get("activo") === "true";
  const supabase = await createClient();
  await supabase.from("cupones").update({ activo }).eq("id", id);
  revalidatePath("/admin/cupones");
}

// ---------- Certificados (HU-11 · HU-60) ----------
const emisionSchema = z.object({
  ids: z.array(z.uuid()).min(1, "Selecciona al menos un estudiante"),
  // Motivo para emitir a quien no cumple los requisitos (p. ej. faltas justificadas).
  motivo: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : undefined), z.string().min(10, "Explica el motivo de la excepción (mínimo 10 caracteres)").max(300).optional()),
});

/**
 * Emite los certificados de las inscripciones confirmadas que cumplen los requisitos
 * (evaluarAptitud). Las que no los cumplen solo se emiten si el administrador indica un
 * motivo, que queda en el certificado (no se publica) y en la auditoría. Los datos del
 * documento (nombre, curso, horas, instructor, nota y asistencia) se congelan al emitir.
 */
export async function emitirCertificados(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = emisionSchema.safeParse({ ids: formData.getAll("inscripcion"), motivo: formData.get("motivo") });
  if (!d.success) return fallo(d.error);
  const { ids, motivo } = d.data;
  const supabase = await createClient();
  const [{ data: filas }, resultados] = await Promise.all([
    supabase
      .from("inscripciones")
      .select(
        "id, estudiante_id, estudiante:perfiles(nombres, apellidos, correo), curso:cursos(titulo, duracion_horas, instructor:perfiles(nombres, apellidos))",
      )
      .in("id", ids)
      .eq("estado", "CONFIRMADA"),
    obtenerResultados(ids),
  ]);

  let emitidos = 0;
  let excepciones = 0;
  const omitidos: string[] = [];
  for (const ins of filas ?? []) {
    const estudiante = uno<{ nombres: string; apellidos: string; correo: string }>(ins.estudiante);
    const curso = uno<{ titulo: string; duracion_horas: number; instructor: unknown }>(ins.curso);
    const resultado = resultados.get(ins.id);
    const { apto, motivos } = evaluarAptitud(resultado);
    if (!apto && !motivo) {
      omitidos.push(`${nombreCompleto(estudiante) || estudiante?.correo}: ${motivos.join("; ")}`);
      continue;
    }

    const codigo = generarCodigoCertificado();
    const { error } = await supabase.from("certificados").insert({
      inscripcion_id: ins.id,
      codigo_unico: codigo,
      estudiante_nombre: nombreCompleto(estudiante) || estudiante?.correo || "",
      curso_titulo: curso?.titulo ?? "",
      duracion_horas: curso?.duracion_horas ?? 0,
      instructor_nombre: nombreCompleto(uno<{ nombres: string; apellidos: string }>(curso?.instructor)) || null,
      nota_final: resultado?.nota_final ?? null,
      asistencia: resultado?.asistencia ?? null,
      motivo_excepcion: apto ? null : motivo,
    });
    if (error) continue; // ya tenía certificado (inscripcion_id es único)
    emitidos++;
    if (!apto) excepciones++;
    await notificar(ins.estudiante_id, `¡Felicidades! Ya puedes descargar tu certificado de ${curso?.titulo ?? "tu curso"}.`, "/estudiante/certificados");
    if (estudiante?.correo) {
      programarCorreo({
        para: estudiante.correo,
        ...correoCertificadoEmitido({
          nombre: estudiante.nombres || "estudiante",
          curso: curso?.titulo ?? "tu curso",
          codigo,
          url: `${publicEnv.NEXT_PUBLIC_SITE_URL}/verificar?codigo=${codigo}`,
          // HU-43 · El trigger de la BD ya envió la encuesta al insertar el certificado.
          encuestaUrl: await enlaceEncuestaDe(ins.id),
        }),
      });
    }
    await registrarActividad(usuario.id, apto ? "EMITIR_CERTIFICADO" : "EMITIR_CERTIFICADO_EXCEPCION", {
      codigo,
      inscripcion: ins.id,
      nota_final: resultado?.nota_final ?? null,
      asistencia: resultado?.asistencia ?? null,
      ...(apto ? {} : { motivo, requisitos_no_cumplidos: motivos }),
    });
  }
  revalidatePath("/admin/certificados");

  const partes = [
    emitidos && `${emitidos} certificado(s) emitido(s)${excepciones ? ` (${excepciones} como excepción)` : ""}`,
    omitidos.length && `${omitidos.length} sin emitir por no cumplir los requisitos — ${omitidos.join(" · ")}`,
  ].filter(Boolean);
  return { ok: emitidos > 0, mensaje: partes.join(". ") || "No se emitió ningún certificado" };
}

// ---------- Usuarios y roles (HU-03 · HU-34 · HU-53) ----------
export async function cambiarRol(formData: FormData) {
  const usuario = await admin();
  const id = z.uuid().parse(formData.get("id"));
  const rol = z.enum(["administrador", "instructor", "estudiante"]).parse(formData.get("rol"));
  if (id === usuario.id) return; // evita quitarse el rol de administrador por error
  const supabase = await createClient();
  await supabase.from("perfiles").update({ rol }).eq("id", id);
  // HU-51 · El cambio manual manda: se cancela el rol temporal vigente sin revertirlo.
  await supabase.from("roles_temporales").update({ estado: "CANCELADO" }).eq("usuario_id", id).in("estado", ["PROGRAMADO", "ACTIVO"]);
  await registrarActividad(usuario.id, "CAMBIAR_ROL", { usuario: id, rol });
  revalidatePath("/admin/usuarios");
}

/** «2026-12-01T08:00» (datetime-local, hora de Lima) → ISO con zona. */
const fechaHoraLima = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Fecha y hora no válidas")
  .transform((v) => new Date(`${v}:00-05:00`).toISOString());

const rolTemporalSchema = z
  .object({
    id: z.uuid(),
    desde: z.union([z.literal(""), fechaHoraLima]).optional(),
    hasta: fechaHoraLima,
    motivo: z.string().trim().min(3, "Escribe el motivo (mínimo 3 caracteres)").max(300, "Hasta 300 caracteres"),
  })
  .refine((d) => new Date(d.hasta) > (d.desde ? new Date(d.desde) : new Date()), {
    path: ["hasta"],
    message: "El fin debe ser posterior al inicio y a la fecha actual",
  });

/**
 * HU-51 · Asigna a un estudiante el rol de instructor entre dos fechas. Sin
 * «desde» empieza ahora. pg_cron lo aplica y lo revierte; la BD notifica.
 */
export async function programarRolTemporal(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = rolTemporalSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return fallo(d.error);
  const desde = d.data.desde || new Date().toISOString();
  const supabase = await createClient();
  const { error } = await supabase.rpc("programar_rol_temporal", {
    p_usuario: d.data.id,
    p_desde: desde,
    p_hasta: d.data.hasta,
    p_motivo: d.data.motivo,
  });
  if (error?.code === "23505") return { ok: false, mensaje: "Este usuario ya tiene un rol temporal vigente. Cancélalo antes de asignar otro." };
  if (error?.code === "23514") return { ok: false, mensaje: error.message };
  if (error) return { ok: false, mensaje: "No se pudo asignar el rol temporal" };
  await registrarActividad(usuario.id, "ASIGNAR_ROL_TEMPORAL", { usuario: d.data.id, desde, hasta: d.data.hasta });
  revalidatePath("/admin/usuarios");
  return {
    ok: true,
    mensaje: new Date(desde) > new Date() ? `Rol temporal programado desde el ${formatearFechaHora(desde)}` : `Rol de instructor activo hasta el ${formatearFechaHora(d.data.hasta)}`,
  };
}

/** HU-51 · Cancela un rol temporal; si estaba activo, devuelve el rol anterior al instante. */
export async function cancelarRolTemporal(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const id = z.coerce.number().int().positive().parse(formData.get("id"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_rol_temporal", { p_id: id });
  if (error) return { ok: false, mensaje: error.code === "P0002" ? "El rol temporal ya no está vigente" : "No se pudo cancelar el rol temporal" };
  await registrarActividad(usuario.id, "CANCELAR_ROL_TEMPORAL", { rol_temporal: id });
  revalidatePath("/admin/usuarios");
  return { ok: true, mensaje: "Rol temporal cancelado" };
}

export async function alternarUsuario(formData: FormData) {
  const usuario = await admin();
  const id = z.uuid().parse(formData.get("id"));
  const estado = formData.get("estado") === "true";
  if (id === usuario.id) return;
  const supabase = await createClient();
  await supabase.from("perfiles").update({ estado }).eq("id", id);
  await registrarActividad(usuario.id, estado ? "ACTIVAR_USUARIO" : "DESACTIVAR_USUARIO", { usuario: id });
  revalidatePath("/admin/usuarios");
}

const edicionUsuarioSchema = z.object({
  id: z.uuid(),
  nombres: z.string().trim().min(2, "Escribe los nombres").max(80),
  apellidos: z.string().trim().min(2, "Escribe los apellidos").max(80),
  telefono: celularOpcional,
  documento: z
    .string()
    .trim()
    .regex(/^(\d{8}|[A-Z0-9]{9,12})?$/i, "DNI de 8 dígitos o CE válido")
    .optional(),
  especialidad: z.string().trim().max(120).optional(),
  biografia: z.string().trim().max(600, "La biografía admite hasta 600 caracteres").optional(),
  certificaciones: z.string().trim().max(600, "Las certificaciones admiten hasta 600 caracteres").optional(),
});

/**
 * HU-03 · El administrador corrige los datos de un usuario. El correo no se edita
 * aquí porque es el acceso de la cuenta. La especialidad y la biografía solo se
 * guardan para el personal; el rol y el estado tienen sus propios controles.
 */
export async function editarUsuario(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = edicionUsuarioSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return fallo(d.error);
  const supabase = await createClient();
  const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", d.data.id).maybeSingle();
  if (!perfil) return { ok: false, mensaje: "El usuario no existe" };
  const esPersonal = perfil.rol !== "estudiante";
  const { error } = await supabase
    .from("perfiles")
    .update({
      nombres: d.data.nombres,
      apellidos: d.data.apellidos,
      telefono: d.data.telefono || null,
      documento: d.data.documento || null,
      especialidad: (esPersonal && d.data.especialidad) || null,
      biografia: (esPersonal && d.data.biografia) || null,
      certificaciones: (esPersonal && d.data.certificaciones) || null,
    })
    .eq("id", d.data.id);
  if (error) return { ok: false, mensaje: "No se pudieron guardar los datos del usuario" };
  await registrarActividad(usuario.id, "EDITAR_USUARIO", { usuario: d.data.id });
  revalidatePath("/admin/usuarios");
  return { ok: true, mensaje: "Datos del usuario actualizados" };
}

const invitacionSchema = z.object({
  nombres: z.string().trim().min(2, "Escribe los nombres"),
  apellidos: z.string().trim().min(2, "Escribe los apellidos"),
  correo: z.email("Correo no válido"),
  rol: z.enum(["administrador", "instructor", "estudiante"]),
  especialidad: z.string().trim().max(120).optional(),
  biografia: z.string().trim().max(600, "La biografía admite hasta 600 caracteres").optional(),
});

export async function invitarUsuario(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await admin();
  const d = invitacionSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return fallo(d.error);
  const db = createAdminClient();
  const { data, error } = await db.auth.admin.inviteUserByEmail(d.data.correo, {
    data: { nombres: d.data.nombres, apellidos: d.data.apellidos },
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/cuenta/nueva-contrasena`,
  });
  if (error || !data.user) return { ok: false, mensaje: error?.message ?? "No se pudo invitar al usuario" };
  // El trigger crea el perfil como estudiante; aquí se asigna el rol elegido.
  // HU-34 · La especialidad y la biografía solo se guardan para el personal (no para estudiantes).
  const esPersonal = d.data.rol !== "estudiante";
  await db
    .from("perfiles")
    .update({ rol: d.data.rol, especialidad: (esPersonal && d.data.especialidad) || null, biografia: (esPersonal && d.data.biografia) || null })
    .eq("id", data.user.id);
  await registrarActividad(usuario.id, "INVITAR_USUARIO", { correo: d.data.correo, rol: d.data.rol });
  revalidatePath("/admin/usuarios");
  return { ok: true, mensaje: `Invitación enviada a ${d.data.correo}` };
}
