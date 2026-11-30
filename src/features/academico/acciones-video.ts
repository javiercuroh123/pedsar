"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRol } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * HU-27 · Suma segundos reproducidos de una lección. La BD comprueba la
 * inscripción vigente y acepta como mucho 2 minutos por llamada.
 */
export async function registrarVisualizacion(contenidoId: number, segundos: number): Promise<void> {
  await requireRol("estudiante");
  const d = z.object({ contenidoId: z.number().int().positive(), segundos: z.number().int().min(1).max(120) }).safeParse({ contenidoId, segundos });
  if (!d.success) return;
  const supabase = await createClient();
  await supabase.rpc("registrar_visualizacion", { p_contenido: d.data.contenidoId, p_segundos: d.data.segundos });
}

export interface NotaVideo {
  id: number;
  segundo: number;
  texto: string;
}

const notaSchema = z.object({
  contenidoId: z.number().int().positive(),
  segundo: z.number().int().min(0).max(86399),
  texto: z.string().trim().min(1, "Escribe la nota").max(500, "La nota admite hasta 500 caracteres"),
});

/** HU-61 · Guarda una nota personal en el segundo actual del video (RLS: inscrito en el curso). */
export async function crearNotaVideo(datos: z.input<typeof notaSchema>): Promise<{ ok: true; nota: NotaVideo } | { ok: false; mensaje: string }> {
  await requireRol("estudiante");
  const d = notaSchema.safeParse({ ...datos, segundo: Math.floor(Number(datos.segundo) || 0) });
  if (!d.success) return { ok: false, mensaje: d.error.issues[0]?.message ?? "Datos no válidos" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notas_video")
    .insert({ contenido_id: d.data.contenidoId, segundo: d.data.segundo, texto: d.data.texto })
    .select("id, segundo, texto")
    .single();
  if (error || !data) return { ok: false, mensaje: "No se pudo guardar la nota" };
  revalidatePath("/estudiante/notas");
  return { ok: true, nota: data };
}

/** HU-61 · Borra una nota propia. */
export async function eliminarNotaVideo(id: number): Promise<{ ok: boolean }> {
  await requireRol("estudiante");
  const nota = z.number().int().positive().safeParse(id);
  if (!nota.success) return { ok: false };
  const supabase = await createClient();
  const { data } = await supabase.from("notas_video").delete().eq("id", nota.data).select("id");
  revalidatePath("/estudiante/notas");
  return { ok: Boolean(data?.length) };
}

/** HU-61 · Variante para formularios (panel de notas): borra y devuelve el aviso. */
export async function eliminarNotaVideoForm(formData: FormData) {
  const r = await eliminarNotaVideo(Number(formData.get("id")));
  return { ok: r.ok, mensaje: r.ok ? "Nota eliminada" : "No se pudo eliminar la nota" };
}
