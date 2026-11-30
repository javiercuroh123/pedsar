import type { Metadata } from "next";
import Link from "next/link";
import { PlayIcon, StickyNoteIcon, Trash2Icon } from "lucide-react";
import { BotonAccion } from "@/components/boton-accion";
import { EncabezadoPagina, EstadoVacio } from "@/components/comunes";
import { eliminarNotaVideoForm } from "@/features/academico/acciones-video";
import { uno } from "@/features/academico/consultas";
import { formatearMinuto } from "@/features/academico/reproductor";
import { requireRol } from "@/lib/auth";
import { formatearFecha } from "@/lib/formato";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mis notas" };

type Curso = { id: string; titulo: string };
type Modulo = { titulo: string; orden: number; curso: unknown };
type Contenido = { id: number; titulo: string; orden: number; modulo: unknown };

// HU-61 · Panel centralizado de las notas personales en los videos
export default async function MisNotasPage() {
  await requireRol("estudiante");
  const supabase = await createClient();
  const { data } = await supabase
    .from("notas_video")
    .select("id, segundo, texto, creado_en, contenido:contenidos(id, titulo, orden, modulo:modulos(titulo, orden, curso:cursos(id, titulo)))")
    .order("creado_en", { ascending: false })
    .limit(500);

  // Curso → lección → notas (por minuto).
  const cursos = new Map<string, { curso: Curso; lecciones: Map<number, { contenido: Contenido; modulo: Modulo; notas: { id: number; segundo: number; texto: string; creado_en: string }[] }> }>();
  for (const n of data ?? []) {
    const contenido = uno<Contenido>(n.contenido);
    const modulo = uno<Modulo>(contenido?.modulo);
    const curso = uno<Curso>(modulo?.curso);
    if (!contenido || !modulo || !curso) continue;
    const c = cursos.get(curso.id) ?? { curso, lecciones: new Map() };
    const l = c.lecciones.get(contenido.id) ?? { contenido, modulo, notas: [] };
    l.notas.push({ id: n.id, segundo: n.segundo, texto: n.texto, creado_en: n.creado_en });
    c.lecciones.set(contenido.id, l);
    cursos.set(curso.id, c);
  }

  return (
    <div className="space-y-6">
      <EncabezadoPagina eyebrow="Aprendizaje" titulo="Mis notas" descripcion="Tus notas personales en los videos de cada lección. Solo tú puedes verlas." />
      {!cursos.size ? (
        <EstadoVacio
          icono={StickyNoteIcon}
          titulo="Aún no tienes notas"
          descripcion="En cualquier video de tus cursos, escribe una nota debajo del reproductor y quedará guardada en ese minuto."
        />
      ) : (
        [...cursos.values()].map(({ curso, lecciones }) => (
          <section key={curso.id} className="overflow-hidden rounded-2xl border bg-card shadow-xs">
            <h2 className="border-b bg-muted/40 px-5 py-3 font-semibold">{curso.titulo}</h2>
            <div className="divide-y">
              {[...lecciones.values()]
                .sort((a, b) => a.modulo.orden - b.modulo.orden || a.contenido.orden - b.contenido.orden)
                .map(({ contenido, modulo, notas }) => (
                  <div key={contenido.id} className="px-5 py-4">
                    <p className="text-xs text-muted-foreground">{modulo.titulo}</p>
                    <Link href={`/estudiante/cursos/${curso.id}?c=${contenido.id}`} className="text-sm font-medium hover:underline">
                      {contenido.titulo}
                    </Link>
                    <ul className="mt-2 space-y-1.5">
                      {notas
                        .sort((a, b) => a.segundo - b.segundo)
                        .map((n) => (
                          <li key={n.id} className="flex items-start gap-3">
                            <Link
                              href={`/estudiante/cursos/${curso.id}?c=${contenido.id}&t=${n.segundo}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-50 px-2 py-1 font-mono text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300"
                              aria-label={`Ver el video en el minuto ${formatearMinuto(n.segundo)}`}
                            >
                              <PlayIcon className="size-3" /> {formatearMinuto(n.segundo)}
                            </Link>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm whitespace-pre-line">{n.texto}</p>
                              <p className="text-xs text-muted-foreground">{formatearFecha(n.creado_en)}</p>
                            </div>
                            <BotonAccion
                              accion={eliminarNotaVideoForm}
                              campos={{ id: n.id }}
                              tituloConfirmar="Eliminar nota"
                              confirmar="¿Eliminar esta nota? No se puede deshacer."
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground hover:text-red-600"
                              aria-label="Eliminar nota"
                            >
                              <Trash2Icon />
                            </BotonAccion>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
