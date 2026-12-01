import type { Metadata } from "next";
import { EncabezadoPagina } from "@/components/comunes";
import { listarPlantillas } from "@/features/academico/consultas-plantillas";
import { listarCursosDelInstructor } from "@/features/academico/consultas-instructor";
import { ListaPlantillas } from "@/features/academico/lista-plantillas";
import { requireRol } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Plantillas de cursos" };

// HU-53 · Plantillas de cursos reutilizables
export default async function InstructorPlantillasPage() {
  const usuario = await requireRol("instructor", "administrador");
  const [plantillas, cursos] = await Promise.all([listarPlantillas(), listarCursosDelInstructor(usuario)]);
  // Cursos a su cargo que aún no tienen módulos: ahí se puede copiar una plantilla.
  const supabase = await createClient();
  const { data: conModulos } = cursos.length
    ? await supabase.from("modulos").select("curso_id").in("curso_id", cursos.map((c) => c.id))
    : { data: [] };
  const ocupados = new Set((conModulos ?? []).map((m) => m.curso_id));
  const cursosVacios = cursos.filter((c) => !ocupados.has(c.id)).map((c) => ({ id: c.id, titulo: c.titulo }));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        eyebrow="Docencia"
        titulo="Plantillas de cursos"
        descripcion="Reutiliza la estructura de un curso (módulos y contenidos) al preparar uno nuevo. Para crear una plantilla, abre «Temario y contenidos» y pulsa «Guardar como plantilla»."
      />
      <ListaPlantillas plantillas={plantillas} usuario={usuario} cursosVacios={cursosVacios} />
    </div>
  );
}
