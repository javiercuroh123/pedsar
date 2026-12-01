import type { Metadata } from "next";
import { CirclePlayIcon, FileTextIcon, FolderOpenIcon, LinkIcon, Trash2Icon } from "lucide-react";
import { BotonAccion } from "@/components/boton-accion";
import { EncabezadoPagina, EstadoVacio, Pildora } from "@/components/comunes";
import { SelectorUrl } from "@/components/selector-url";
import { eliminarContenido, eliminarModulo } from "@/features/academico/acciones-instructor";
import { listarModulosConContenidos } from "@/features/academico/consultas";
import { listarPlantillas } from "@/features/academico/consultas-plantillas";
import { DialogoAplicarPlantilla, DialogoGuardarPlantilla } from "@/features/academico/formularios-plantillas";
import { elegirCurso, listarCursosDelInstructor } from "@/features/academico/consultas-instructor";
import { DialogoContenido, DialogoEditarContenido, DialogoEditarModulo, DialogoModulo } from "@/features/academico/formularios-instructor";
import { listarTemasCurso } from "@/features/comunidad/consultas-foro";
import { SeccionForo } from "@/features/comunidad/seccion-foro";
import { requireRol } from "@/lib/auth";
import type { TipoContenido } from "@/types/dominio";

export const metadata: Metadata = { title: "Temario y contenidos" };

const TIPO: Record<TipoContenido, { icono: typeof FileTextIcon; clase: string; etiqueta: string }> = {
  VIDEO: { icono: CirclePlayIcon, clase: "bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300", etiqueta: "Video" },
  PDF: { icono: FileTextIcon, clase: "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300", etiqueta: "PDF" },
  ENLACE: { icono: LinkIcon, clase: "bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300", etiqueta: "Enlace" },
};

// HU-08 · HU-52 · HU-55 · Contenidos por módulos · HU-53 plantillas
export default async function InstructorContenidosPage({ searchParams }: PageProps<"/instructor/contenidos">) {
  const usuario = await requireRol("instructor", "administrador");
  const { curso: param } = await searchParams;
  const cursos = await listarCursosDelInstructor(usuario);
  const curso = elegirCurso(cursos, param);
  const [modulos, temasForo] = curso
    ? await Promise.all([
        listarModulosConContenidos(curso.id),
        listarTemasCurso(curso.id, usuario.id, true),
      ])
    : [[], []];
  // HU-53 · En un curso vacío se ofrece copiar la estructura de una plantilla.
  const plantillas = curso && modulos.length === 0 ? await listarPlantillas() : [];

  return (
    <div className="space-y-6">
      <EncabezadoPagina eyebrow="Docencia" titulo="Temario y contenidos" descripcion="Organiza los módulos, los temas públicos y los materiales del aula.">
        {curso && (
          <>
            <SelectorUrl
              param="curso"
              valor={curso.id}
              etiqueta="Curso"
              opciones={cursos.map((c) => ({ valor: c.id, etiqueta: c.titulo }))}
              className="w-60"
            />
            <DialogoModulo cursoId={curso.id} />
            {modulos.length > 0 && <DialogoContenido cursoId={curso.id} modulos={modulos} />}
            {modulos.length > 0 && <DialogoGuardarPlantilla cursoId={curso.id} titulo={curso.titulo} />}
          </>
        )}
      </EncabezadoPagina>

      {!curso ? (
        <EstadoVacio icono={FolderOpenIcon} titulo="No tienes cursos asignados" descripcion="Cuando el administrador te asigne un curso podrás subir sus materiales." />
      ) : modulos.length === 0 ? (
        <EstadoVacio
          icono={FolderOpenIcon}
          titulo="Este curso aún no tiene módulos"
          descripcion={plantillas.length ? "Crea el primer módulo o copia la estructura de una plantilla." : "Crea el primer módulo para empezar a subir materiales."}
        >
          <div className="flex flex-wrap justify-center gap-2">
            <DialogoModulo cursoId={curso.id} />
            {plantillas.length > 0 && <DialogoAplicarPlantilla cursoId={curso.id} plantillas={plantillas} />}
          </div>
        </EstadoVacio>
      ) : (
        <div className="space-y-4">
          {modulos.map((m, i) => (
            <section key={m.id} className="overflow-hidden rounded-2xl border bg-card shadow-xs">
              <div className="border-b bg-muted/40 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-7 place-items-center rounded-lg bg-brand-50 font-mono text-xs font-semibold text-brand-800 dark:bg-brand-500/15 dark:text-brand-200">
                    {i + 1}
                  </span>
                  <h2 className="flex-1 text-sm font-semibold">{m.titulo}</h2>
                  <span className="text-xs text-muted-foreground">{m.contenidos.length} elementos</span>
                  <DialogoEditarModulo modulo={m} />
                  <BotonAccion
                    accion={eliminarModulo}
                    campos={{ id: m.id }}
                    tituloConfirmar="Eliminar módulo completo"
                    confirmar={`¿Eliminar el módulo "${m.titulo}" y todos sus contenidos? Esta acción no se puede deshacer.`}
                    variant="ghost"
                    size="icon-sm"
                    className="text-red-600 dark:text-red-400"
                    aria-label="Eliminar módulo"
                  >
                    <Trash2Icon />
                  </BotonAccion>
                </div>
                {m.descripcion && <p className="mt-2 pl-10 text-sm whitespace-pre-line text-muted-foreground">{m.descripcion}</p>}
              </div>
              {m.contenidos.length ? (
                <ul className="divide-y">
                  {m.contenidos.map((c) => {
                    const t = TIPO[c.tipo];
                    return (
                      <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
                        <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${t.clase}`}>
                          <t.icono className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{c.titulo}</p>
                          <p className="truncate text-xs text-muted-foreground">{c.url_archivo}</p>
                        </div>
                        <Pildora className="hidden lg:inline-flex">{c.visible_en_temario ? "En temario" : "Oculto del temario"}</Pildora>
                        <Pildora className="hidden sm:inline-flex">{t.etiqueta}</Pildora>
                        <DialogoEditarContenido contenido={c} />
                        <BotonAccion
                          accion={eliminarContenido}
                          campos={{ id: c.id }}
                          tituloConfirmar="Eliminar material del módulo"
                          confirmar={`¿Eliminar "${c.titulo}"? Este material dejará de estar disponible para los estudiantes en el aula virtual.`}
                          variant="ghost"
                          size="icon-sm"
                          className="text-red-600 dark:text-red-400"
                          aria-label={`Eliminar ${c.titulo}`}
                        >
                          <Trash2Icon />
                        </BotonAccion>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-4 py-6 text-center text-sm text-muted-foreground">Sin materiales todavía.</p>
              )}
            </section>
          ))}
        </div>
      )}

      {curso && (
        <SeccionForo cursoId={curso.id} contenidoActual={null} temas={temasForo} />
      )}
    </div>
  );
}
