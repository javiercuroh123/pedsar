import type { Metadata } from "next";
import { EncabezadoPagina } from "@/components/comunes";
import { listarPlantillas } from "@/features/academico/consultas-plantillas";
import { ListaPlantillas } from "@/features/academico/lista-plantillas";
import { requireRol } from "@/lib/auth";

export const metadata: Metadata = { title: "Plantillas de cursos" };

// HU-53 · El administrador crea cursos nuevos a partir de una plantilla.
export default async function AdminPlantillasPage() {
  const usuario = await requireRol("administrador");
  const plantillas = await listarPlantillas();
  return (
    <div className="space-y-6">
      <EncabezadoPagina
        eyebrow="Académico"
        titulo="Plantillas de cursos"
        descripcion="Crea un curso nuevo con los datos, módulos y contenidos de una plantilla. Las plantillas se guardan desde «Temario y contenidos» en el portal del instructor."
      />
      <ListaPlantillas plantillas={plantillas} usuario={usuario} />
    </div>
  );
}
