import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CodigoInsignia } from "./insignias";

export interface PuntosCurso {
  cursoId: string;
  curso: string;
  lecciones: number;
  aprobadas: number;
  rendidas: number;
  asistencias: number;
  certificado: boolean;
  puntos: number;
}

export interface FilaRanking {
  posicion: number;
  nombre: string;
  puntos: number;
  insignias: number;
  propio: boolean;
}

/** HU-35 · Puntos por curso del estudiante con sesión. */
export async function misPuntos(): Promise<PuntosCurso[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("mis_puntos");
  return (data ?? []).map((p) => ({
    cursoId: p.curso_id,
    curso: p.curso,
    lecciones: p.lecciones,
    aprobadas: p.evaluaciones_aprobadas,
    rendidas: p.evaluaciones_rendidas,
    asistencias: p.asistencias,
    certificado: p.certificado,
    puntos: p.puntos,
  }));
}

/** HU-35 · Insignias de un estudiante (RLS: las propias o, para el admin, las de todos). */
export async function insigniasDe(estudianteId: string): Promise<Map<CodigoInsignia, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("insignias_obtenidas").select("codigo, obtenida_en").eq("estudiante_id", estudianteId);
  return new Map((data ?? []).map((i) => [i.codigo as CodigoInsignia, i.obtenida_en]));
}

/** HU-36 · Ranking de la última semana (global o de un curso propio) y la semana a la que corresponde. */
export async function rankingSemanal(cursoId?: string, limite = 20): Promise<{ semana: string | null; filas: FilaRanking[] }> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("ranking", { p_curso: cursoId ?? null, p_limite: limite });
  return {
    semana: data?.[0]?.semana ?? null,
    filas: (data ?? []).map((r) => ({ posicion: r.posicion, nombre: r.nombre, puntos: r.puntos, insignias: r.insignias, propio: r.propio })),
  };
}

/** HU-36 · ¿El estudiante aparece en el ranking? */
export async function rankingVisible(estudianteId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("perfiles").select("ranking_visible").eq("id", estudianteId).maybeSingle();
  return data?.ranking_visible ?? true;
}
