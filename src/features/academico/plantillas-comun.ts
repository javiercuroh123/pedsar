import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";
import { Constants } from "@/types/database";

/**
 * HU-53 · Forma de una plantilla de curso. Se valida al leerla porque se guarda
 * como JSON: una plantilla dañada no debe romper el curso donde se aplica.
 */
const contenidoPlantilla = z.object({
  titulo: z.string().min(1),
  tipo: z.enum(Constants.public.Enums.tipo_contenido),
  url_archivo: z.string().min(1),
  orden: z.number().int(),
  visible_en_temario: z.boolean().default(true),
});
const moduloPlantilla = z.object({
  titulo: z.string().min(1),
  descripcion: z.string().nullable().default(null),
  orden: z.number().int(),
  contenidos: z.array(contenidoPlantilla).default([]),
});
export const estructuraPlantilla = z.array(moduloPlantilla);
export type EstructuraPlantilla = z.infer<typeof estructuraPlantilla>;

/**
 * Datos generales que se copian al crear un curso desde una plantilla (HU-53).
 * La modalidad no se guarda: todos los cursos son virtuales (cursos_solo_virtual).
 */
export const datosPlantilla = z
  .object({
    descripcion: z.string().nullable(),
    nivel: z.enum(Constants.public.Enums.nivel_curso),
    duracion_horas: z.number(),
    precio: z.number(),
    cupo_maximo: z.number().int(),
    categoria_id: z.number().int().nullable(),
    requisitos_previos: z.string().nullable(),
    imagen_url: z.string().nullable(),
  })
  .partial();
export type DatosPlantilla = z.infer<typeof datosPlantilla>;

type ModuloConContenidos = {
  titulo: string;
  descripcion?: string | null;
  orden: number;
  contenidos?: { titulo: string; tipo: string; url_archivo: string; orden: number; visible_en_temario?: boolean }[] | null;
};

/** Módulos de un curso (con sus contenidos) en orden, como estructura de plantilla. */
export function aEstructura(modulos: ModuloConContenidos[]): EstructuraPlantilla {
  return [...modulos]
    .sort((a, b) => a.orden - b.orden)
    .map((m, i) => ({
      titulo: m.titulo,
      descripcion: m.descripcion ?? null,
      orden: i + 1,
      contenidos: [...(m.contenidos ?? [])]
        .sort((a, b) => a.orden - b.orden)
        .map((c, j) =>
          contenidoPlantilla.parse({
            titulo: c.titulo,
            tipo: c.tipo,
            url_archivo: c.url_archivo,
            orden: j + 1,
            visible_en_temario: c.visible_en_temario ?? true,
          }),
        ),
    }));
}

/** Total de módulos y contenidos de una estructura. */
export const resumenEstructura = (e: EstructuraPlantilla) => ({
  modulos: e.length,
  contenidos: e.reduce((n, m) => n + m.contenidos.length, 0),
});

/**
 * Crea en el curso los módulos y contenidos de la plantilla. Los archivos no se
 * duplican en Storage: los contenidos apuntan a las mismas rutas.
 */
export async function copiarEstructura(supabase: Awaited<ReturnType<typeof createClient>>, cursoId: string, estructura: EstructuraPlantilla) {
  let contenidos = 0;
  for (const m of estructura) {
    const { data: modulo, error } = await supabase.from("modulos").insert({ curso_id: cursoId, titulo: m.titulo, descripcion: m.descripcion, orden: m.orden }).select("id").single();
    if (error || !modulo) throw new Error("No se pudo crear un módulo");
    if (m.contenidos.length) {
      const { error: e } = await supabase.from("contenidos").insert(m.contenidos.map((c) => ({ ...c, modulo_id: modulo.id })));
      if (e) throw new Error("No se pudieron copiar los contenidos");
      contenidos += m.contenidos.length;
    }
  }
  return { modulos: estructura.length, contenidos };
}
