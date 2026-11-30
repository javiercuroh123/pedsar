import "server-only";
import { nombreCompleto } from "@/lib/formato";
import { createClient } from "@/lib/supabase/server";
import { estructuraPlantilla, resumenEstructura } from "./plantillas-comun";
import { uno } from "./consultas";

export interface PlantillaListada {
  id: number;
  nombre: string;
  descripcion: string | null;
  autorId: string | null;
  autor: string;
  cursoOrigen: string | null;
  creadoEn: string;
  modulos: number;
  contenidos: number;
  /** Títulos de los módulos, para la vista previa. */
  titulosModulos: string[];
}

/** HU-53 · Biblioteca de plantillas (la comparten instructores y administradores; RLS). */
export async function listarPlantillas(): Promise<PlantillaListada[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("plantillas_curso")
    .select("id, nombre, descripcion, autor_id, creado_en, estructura, autor:perfiles!plantillas_curso_autor_id_fkey(nombres, apellidos), curso:cursos(titulo)")
    .order("creado_en", { ascending: false })
    .limit(200);
  return (data ?? []).map((p) => {
    const estructura = estructuraPlantilla.safeParse(p.estructura);
    const lista = estructura.success ? estructura.data : [];
    return {
      id: p.id,
      nombre: p.nombre,
      descripcion: p.descripcion,
      autorId: p.autor_id,
      autor: nombreCompleto(uno<{ nombres: string; apellidos: string }>(p.autor)) || "Usuario eliminado",
      cursoOrigen: uno<{ titulo: string }>(p.curso)?.titulo ?? null,
      creadoEn: p.creado_en,
      ...resumenEstructura(lista),
      titulosModulos: lista.map((m) => m.titulo),
    };
  });
}
