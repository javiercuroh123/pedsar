"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoFormulario } from "@/features/usuarios/esquemas";
import { registrarActividad } from "@/lib/auditoria";
import { requireRol } from "@/lib/auth";
import { HojaInvalida, leerHoja } from "@/lib/leer-hoja";
import { createClient } from "@/lib/supabase/server";
import { leerFilasBanco, MAX_FILAS_IMPORTACION, preguntaBancoSchema } from "./banco";

const staff = () => requireRol("instructor", "administrador");
const RUTA = "/instructor/banco";

/** Lee el formulario de una pregunta: opcion0…opcion5 y el índice de la correcta entre las escritas. */
function datosDelFormulario(formData: FormData) {
  const escritas = [0, 1, 2, 3, 4, 5].map((i) => ({ i, texto: String(formData.get(`opcion${i}`) ?? "").trim() })).filter((o) => o.texto);
  const marcada = Number(formData.get("correcta"));
  return {
    categoria: String(formData.get("categoria") ?? ""),
    enunciado: String(formData.get("enunciado") ?? ""),
    opciones: escritas.map((o) => o.texto),
    correcta: escritas.findIndex((o) => o.i === marcada),
    puntaje: Number(String(formData.get("puntaje") ?? "4").replace(",", ".")),
  };
}

/** HU-57 · Crea o edita una pregunta del banco propio (RLS: el autor o el administrador). */
export async function guardarPreguntaBanco(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await staff();
  const id = formData.get("id") ? z.coerce.number().int().positive().safeParse(formData.get("id")) : null;
  if (id && !id.success) return { ok: false, mensaje: "Pregunta no válida" };
  const d = preguntaBancoSchema.safeParse(datosDelFormulario(formData));
  if (!d.success) return { ok: false, mensaje: d.error.issues[0]?.message ?? "Datos no válidos" };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("banco_preguntas").update(d.data).eq("id", id.data).select("id")
    : await supabase.from("banco_preguntas").insert({ ...d.data, autor_id: usuario.id }).select("id");
  if (error || !data?.length) return { ok: false, mensaje: "No se pudo guardar la pregunta" };
  await registrarActividad(usuario.id, id ? "EDITAR_PREGUNTA_BANCO" : "CREAR_PREGUNTA_BANCO", { pregunta: data[0].id, categoria: d.data.categoria });
  revalidatePath(RUTA);
  return { ok: true, mensaje: id ? "Pregunta actualizada" : "Pregunta agregada al banco" };
}

/** HU-57 · Quita una pregunta del banco. Las evaluaciones que ya la usan no cambian. */
export async function eliminarPreguntaBanco(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await staff();
  const id = z.coerce.number().int().positive().parse(formData.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("banco_preguntas").delete().eq("id", id).select("id");
  if (!data?.length) return { ok: false, mensaje: "No se pudo eliminar la pregunta" };
  await registrarActividad(usuario.id, "ELIMINAR_PREGUNTA_BANCO", { pregunta: id });
  revalidatePath(RUTA);
  return { ok: true, mensaje: "Pregunta eliminada del banco" };
}

/**
 * HU-57 · Importa preguntas desde un Excel (.xlsx) o CSV con la plantilla. Se
 * guardan las filas válidas y se informa qué filas se omitieron y por qué.
 */
export async function importarPreguntasBanco(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await staff();
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || !archivo.size) return { ok: false, mensaje: "Elige el archivo de Excel o CSV" };
  let filas: string[][];
  try {
    filas = await leerHoja(archivo);
  } catch (e) {
    return { ok: false, mensaje: e instanceof HojaInvalida ? e.message : "No se pudo leer el archivo" };
  }
  const { preguntas, errores } = leerFilasBanco(filas);
  if (preguntas.length > MAX_FILAS_IMPORTACION) return { ok: false, mensaje: `El archivo tiene ${preguntas.length} preguntas; importa hasta ${MAX_FILAS_IMPORTACION} por vez` };
  if (!preguntas.length) {
    const detalle = errores.slice(0, 3).map((e) => `fila ${e.fila}: ${e.error}`).join("; ");
    return { ok: false, mensaje: detalle ? `No se encontraron preguntas válidas (${detalle})` : "El archivo no tiene preguntas" };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("banco_preguntas").insert(preguntas.map((p) => ({ ...p, autor_id: usuario.id })));
  if (error) return { ok: false, mensaje: "No se pudieron guardar las preguntas importadas" };
  await registrarActividad(usuario.id, "IMPORTAR_PREGUNTAS_BANCO", { archivo: archivo.name, importadas: preguntas.length, omitidas: errores.length });
  revalidatePath(RUTA);
  const omitidas = errores.length
    ? `. Se omitieron ${errores.length} fila(s): ${errores
        .slice(0, 3)
        .map((e) => `fila ${e.fila} (${e.error})`)
        .join("; ")}${errores.length > 3 ? "…" : ""}`
    : "";
  return { ok: true, mensaje: `Se importaron ${preguntas.length} pregunta(s)${omitidas}` };
}
