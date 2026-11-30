import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Perfil } from "@/types/dominio";
import type { PreguntaBanco } from "./banco";

/** HU-57 · Preguntas del banco propio (el administrador solo ve las suyas aquí). */
export async function listarBanco(usuario: Perfil): Promise<PreguntaBanco[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("banco_preguntas")
    .select("id, categoria, enunciado, opciones, correcta, puntaje")
    .eq("autor_id", usuario.id)
    .order("categoria")
    .order("id", { ascending: false })
    .limit(1000);
  return (data ?? []).map((p) => ({
    id: p.id,
    categoria: p.categoria,
    enunciado: p.enunciado,
    opciones: Array.isArray(p.opciones) ? p.opciones.map(String) : [],
    correcta: p.correcta,
    puntaje: Number(p.puntaje),
  }));
}
