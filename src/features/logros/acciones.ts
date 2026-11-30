"use server";

import { revalidatePath } from "next/cache";
import type { EstadoFormulario } from "@/features/usuarios/esquemas";
import { registrarActividad } from "@/lib/auditoria";
import { requireRol } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** HU-36 · Aparecer u ocultarse del ranking: ocultarse rige al instante; volver, desde el próximo lunes. */
export async function cambiarVisibilidadRanking(formData: FormData): Promise<EstadoFormulario> {
  const usuario = await requireRol("estudiante");
  const visible = formData.get("visible") === "true";
  const supabase = await createClient();
  const { error } = await supabase.from("perfiles").update({ ranking_visible: visible }).eq("id", usuario.id);
  if (error) return { ok: false, mensaje: "No se pudo guardar la preferencia" };
  await registrarActividad(usuario.id, "VISIBILIDAD_RANKING", { visible });
  revalidatePath("/estudiante/logros");
  return {
    ok: true,
    mensaje: visible ? "Volverás a aparecer en el ranking desde la próxima actualización (lunes)" : "Ya no apareces en el ranking",
  };
}
