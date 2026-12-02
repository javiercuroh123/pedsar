"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoFormulario } from "@/features/usuarios/esquemas";
import { registrarActividad } from "@/lib/auditoria";
import { requireRol } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { aEstructura, copiarEstructura, estructuraPlantilla, resumenEstructura, type DatosPlantilla } from "./plantillas-comun";

const vacioANull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

const guardarSchema = z.object({
  cursoId: z.uuid(),
  nombre: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres").max(120, "Hasta 120 caracteres"),
  descripcion: z.preprocess(vacioANull, z.string().trim().max(300, "La descripción admite hasta 300 caracteres").nullable().optional()),
});

/**
 * HU-53 · Guarda la estructura de un curso (módulos y contenidos) y sus datos
 * generales como plantilla. El instructor solo guarda los cursos a su cargo.
 */
export async function guardarPlantilla(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await requireRol("instructor", "administrador");
  const d = guardarSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return { ok: false, mensaje: d.error.issues[0]?.message ?? "Datos no válidos" };
  const supabase = await createClient();
  const { data: curso } = await supabase
    .from("cursos")
    .select(
      "id, instructor_id, descripcion, nivel, duracion_horas, precio, cupo_maximo, categoria_id, requisitos_previos, imagen_url, modulos(titulo, descripcion, orden, contenidos(titulo, tipo, url_archivo, orden, visible_en_temario))",
    )
    .eq("id", d.data.cursoId)
    .maybeSingle();
  if (!curso || (usuario.rol !== "administrador" && curso.instructor_id !== usuario.id)) return { ok: false, mensaje: "No puedes usar este curso" };
  const estructura = aEstructura(curso.modulos ?? []);
  if (!estructura.length) return { ok: false, mensaje: "El curso aún no tiene módulos para guardar" };

  const datos: DatosPlantilla = {
    descripcion: curso.descripcion,
    nivel: curso.nivel,
    duracion_horas: curso.duracion_horas,
    precio: curso.precio,
    cupo_maximo: curso.cupo_maximo,
    categoria_id: curso.categoria_id,
    requisitos_previos: curso.requisitos_previos,
    imagen_url: curso.imagen_url,
  };
  const { error } = await supabase.from("plantillas_curso").insert({
    nombre: d.data.nombre,
    descripcion: d.data.descripcion ?? null,
    autor_id: usuario.id,
    curso_origen_id: curso.id,
    datos: datos as Json,
    estructura: estructura as unknown as Json,
  });
  if (error) return { ok: false, mensaje: "No se pudo guardar la plantilla" };
  const r = resumenEstructura(estructura);
  await registrarActividad(usuario.id, "GUARDAR_PLANTILLA", { curso: curso.id, nombre: d.data.nombre, ...r });
  revalidatePath("/admin/plantillas");
  revalidatePath("/instructor/plantillas");
  return { ok: true, mensaje: `Plantilla «${d.data.nombre}» guardada con ${r.modulos} módulos y ${r.contenidos} contenidos` };
}

const aplicarSchema = z.object({ plantillaId: z.coerce.number().int().positive(), cursoId: z.uuid("Elige un curso") });

/**
 * HU-53 · Copia los módulos y contenidos de una plantilla a un curso a cargo del
 * instructor que todavía no tiene módulos (no mezcla estructuras).
 */
export async function aplicarPlantilla(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await requireRol("instructor", "administrador");
  const d = aplicarSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return { ok: false, mensaje: d.error.issues[0]?.message ?? "Datos no válidos" };
  const supabase = await createClient();
  const [{ data: curso }, { count }, { data: plantilla }] = await Promise.all([
    supabase.from("cursos").select("id, titulo, instructor_id").eq("id", d.data.cursoId).maybeSingle(),
    supabase.from("modulos").select("id", { count: "exact", head: true }).eq("curso_id", d.data.cursoId),
    supabase.from("plantillas_curso").select("id, nombre, estructura").eq("id", d.data.plantillaId).maybeSingle(),
  ]);
  if (!curso || (usuario.rol !== "administrador" && curso.instructor_id !== usuario.id)) return { ok: false, mensaje: "No puedes usar este curso" };
  if (!plantilla) return { ok: false, mensaje: "La plantilla ya no existe" };
  if ((count ?? 0) > 0) return { ok: false, mensaje: "El curso ya tiene módulos. Usa la plantilla en un curso vacío." };
  const estructura = estructuraPlantilla.safeParse(plantilla.estructura);
  if (!estructura.success) return { ok: false, mensaje: "La plantilla está dañada y no se puede usar" };

  try {
    const r = await copiarEstructura(supabase, curso.id, estructura.data);
    await registrarActividad(usuario.id, "APLICAR_PLANTILLA", { plantilla: plantilla.id, curso: curso.id, ...r });
    revalidatePath("/instructor/contenidos");
    return { ok: true, mensaje: `Se copiaron ${r.modulos} módulos y ${r.contenidos} contenidos a «${curso.titulo}»` };
  } catch {
    revalidatePath("/instructor/contenidos");
    return { ok: false, mensaje: "La plantilla se aplicó solo en parte. Revisa los módulos del curso." };
  }
}

/** HU-53 · El autor (o el administrador) elimina una plantilla. Los cursos creados con ella no cambian. */
export async function eliminarPlantilla(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await requireRol("instructor", "administrador");
  const id = z.coerce.number().int().positive().parse(formData.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("plantillas_curso").delete().eq("id", id).select("id");
  if (!data?.length) return { ok: false, mensaje: "Solo el autor o el administrador pueden eliminar esta plantilla" };
  await registrarActividad(usuario.id, "ELIMINAR_PLANTILLA", { plantilla: id });
  revalidatePath("/admin/plantillas");
  revalidatePath("/instructor/plantillas");
  return { ok: true, mensaje: "Plantilla eliminada" };
}
