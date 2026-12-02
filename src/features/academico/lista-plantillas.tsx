import { LayoutTemplateIcon, Trash2Icon } from "lucide-react";
import { BotonAccion } from "@/components/boton-accion";
import { EstadoVacio } from "@/components/comunes";
import { formatearFecha } from "@/lib/formato";
import type { Perfil } from "@/types/dominio";
import type { PlantillaListada } from "./consultas-plantillas";
import { DialogoCursoDesdePlantilla, DialogoUsarPlantillaEnCurso } from "./formularios-plantillas";
import { eliminarPlantilla } from "./plantillas";

/**
 * HU-53 · Listado de plantillas disponibles. El administrador crea cursos con
 * ellas; el instructor las copia a sus cursos vacíos. Solo el autor o el
 * administrador las eliminan.
 */
export function ListaPlantillas({
  plantillas,
  usuario,
  cursosVacios = [],
}: {
  plantillas: PlantillaListada[];
  usuario: Perfil;
  cursosVacios?: { id: string; titulo: string }[];
}) {
  const esAdmin = usuario.rol === "administrador";
  if (!plantillas.length)
    return (
      <EstadoVacio
        icono={LayoutTemplateIcon}
        titulo="Aún no hay plantillas"
        descripcion={
          esAdmin
            ? "Abre «Cursos», elige un curso con módulos y pulsa «Guardar como plantilla» para reutilizar su estructura."
            : "Abre «Temario y contenidos», elige un curso con módulos y pulsa «Guardar como plantilla» para reutilizar su estructura."
        }
      />
    );
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {plantillas.map((p) => (
        <li key={p.id} className="flex flex-col rounded-2xl border bg-card p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
              <LayoutTemplateIcon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">{p.nombre}</h2>
              <p className="text-xs text-muted-foreground">
                {p.autor} · {formatearFecha(p.creadoEn)}
                {p.cursoOrigen ? ` · desde «${p.cursoOrigen}»` : ""}
              </p>
            </div>
            {(esAdmin || p.autorId === usuario.id) && (
              <BotonAccion
                accion={eliminarPlantilla}
                campos={{ id: p.id }}
                tituloConfirmar="Eliminar plantilla"
                confirmar={`¿Eliminar la plantilla «${p.nombre}»? Los cursos creados con ella no cambian.`}
                variant="ghost"
                size="icon-sm"
                className="text-red-600 dark:text-red-400"
                aria-label={`Eliminar ${p.nombre}`}
              >
                <Trash2Icon />
              </BotonAccion>
            )}
          </div>
          {p.descripcion && <p className="mt-3 text-sm text-muted-foreground">{p.descripcion}</p>}
          <p className="mt-3 text-sm font-medium">
            {p.modulos} módulos · {p.contenidos} contenidos
          </p>
          <ol className="mt-1 list-inside list-decimal space-y-0.5 text-sm text-muted-foreground">
            {p.titulosModulos.slice(0, 5).map((t, i) => (
              <li key={i} className="truncate">
                {t}
              </li>
            ))}
            {p.titulosModulos.length > 5 && <li className="list-none">y {p.titulosModulos.length - 5} más…</li>}
          </ol>
          <div className="mt-auto flex flex-wrap gap-2 pt-4">
            {esAdmin ? (
              <DialogoCursoDesdePlantilla plantilla={p} />
            ) : (
              <DialogoUsarPlantillaEnCurso plantilla={p} cursos={cursosVacios} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
