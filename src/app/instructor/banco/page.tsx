import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { CircleCheckIcon, LibraryIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { BotonAccion } from "@/components/boton-accion";
import { EncabezadoPagina, EstadoVacio, Pildora } from "@/components/comunes";
import { claseControl } from "@/components/dialogo-formulario";
import { Input } from "@/components/ui/input";
import { LETRAS_OPCION } from "@/features/academico/banco";
import { eliminarPreguntaBanco } from "@/features/academico/banco-acciones";
import { listarBanco } from "@/features/academico/consultas-banco";
import { DialogoImportarBanco, DialogoPreguntaBanco } from "@/features/academico/formularios-banco";
import { requireRol } from "@/lib/auth";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Banco de preguntas" };

// HU-57 · Banco de preguntas reutilizable
export default async function BancoPreguntasPage({ searchParams }: PageProps<"/instructor/banco">) {
  const usuario = await requireRol("instructor", "administrador");
  const { categoria, q } = await searchParams;
  const banco = await listarBanco(usuario);
  const categorias = [...new Set(banco.map((p) => p.categoria))].sort((a, b) => a.localeCompare(b, "es"));
  const filtroCategoria = typeof categoria === "string" && categorias.includes(categoria) ? categoria : "";
  const texto = typeof q === "string" ? q.trim().toLowerCase() : "";
  const visibles = banco.filter(
    (p) => (!filtroCategoria || p.categoria === filtroCategoria) && (!texto || `${p.enunciado} ${p.opciones.join(" ")}`.toLowerCase().includes(texto)),
  );

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        eyebrow="Docencia"
        titulo="Banco de preguntas"
        descripcion="Guarda tus preguntas de opción múltiple por categoría y reutilízalas al crear evaluaciones."
      >
        <DialogoImportarBanco />
        <DialogoPreguntaBanco categorias={categorias} />
      </EncabezadoPagina>

      {banco.length > 0 && (
        <Form action="/instructor/banco" className="flex flex-wrap items-center gap-2">
          <div className="relative w-full max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" type="search" defaultValue={typeof q === "string" ? q : ""} placeholder="Buscar en enunciados y opciones" className="h-9 bg-card pl-9" aria-label="Buscar pregunta" />
          </div>
          <select name="categoria" defaultValue={filtroCategoria} aria-label="Categoría" className={cn(claseControl, "h-9 w-56")}>
            <option value="">Todas las categorías ({banco.length})</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {c} ({banco.filter((p) => p.categoria === c).length})
              </option>
            ))}
          </select>
          <button type="submit" className="h-9 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-muted">
            Filtrar
          </button>
          {(filtroCategoria || texto) && (
            <Link href="/instructor/banco" className="text-sm text-muted-foreground hover:text-foreground">
              Limpiar
            </Link>
          )}
        </Form>
      )}

      {!banco.length ? (
        <EstadoVacio
          icono={LibraryIcon}
          titulo="Tu banco de preguntas está vacío"
          descripcion="Agrega preguntas una por una o impórtalas desde Excel con la plantilla. Luego, al crear una evaluación, pulsa «Banco de preguntas» para usarlas."
        />
      ) : !visibles.length ? (
        <EstadoVacio icono={SearchIcon} titulo="Ninguna pregunta coincide con el filtro" />
      ) : (
        <ul className="space-y-3">
          {visibles.map((p) => (
            <li key={p.id} className="rounded-2xl border bg-card p-4 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pildora color="indigo">{p.categoria}</Pildora>
                    <span className="text-xs text-muted-foreground">{p.puntaje} pts</span>
                  </div>
                  <p className="mt-2 text-sm font-medium whitespace-pre-line">{p.enunciado}</p>
                  <ol className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                    {p.opciones.map((o, i) => (
                      <li key={i} className={cn("flex items-start gap-2 rounded-md px-2 py-1", i === p.correcta ? "bg-green-50 text-green-800 dark:bg-green-500/10 dark:text-green-300" : "text-muted-foreground")}>
                        <span className="font-mono text-xs">{LETRAS_OPCION[i]}</span>
                        <span className="min-w-0 flex-1">{o}</span>
                        {i === p.correcta && <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-label="Correcta" />}
                      </li>
                    ))}
                  </ol>
                </div>
                <DialogoPreguntaBanco pregunta={p} categorias={categorias} />
                <BotonAccion
                  accion={eliminarPreguntaBanco}
                  campos={{ id: p.id }}
                  tituloConfirmar="Eliminar pregunta del banco"
                  confirmar="¿Eliminar esta pregunta del banco? Las evaluaciones que ya la usan no cambian."
                  variant="ghost"
                  size="icon-sm"
                  className="text-red-600 dark:text-red-400"
                  aria-label="Eliminar pregunta"
                >
                  <Trash2Icon />
                </BotonAccion>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
