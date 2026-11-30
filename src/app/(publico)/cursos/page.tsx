import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, SearchXIcon, XIcon } from "lucide-react";
import { EstadoVacio } from "@/components/comunes";
import { buttonVariants } from "@/components/ui/button";
import { arbolDeCategorias, contarCursosPorCategoria } from "@/features/catalogo/categorias";
import { listarCategorias, listarCursosPublicados, type OrdenCatalogo } from "@/features/catalogo/consultas";
import { CursoCard } from "@/features/catalogo/curso-card";
import { DURACION_TOPE, FiltrosCatalogo, PRECIO_TOPE } from "@/features/catalogo/filtros-catalogo";
import { ETIQUETA_MODALIDAD, ETIQUETA_NIVEL } from "@/lib/formato";
import { cn } from "@/lib/utils";
import type { Modalidad, Nivel } from "@/types/dominio";

export const metadata: Metadata = { title: "Catálogo de cursos" };

const lista = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const ORDENES: OrdenCatalogo[] = ["relevancia", "inicio", "precio-asc", "precio-desc"];
const CURSOS_POR_PAGINA = 9;

// HU-05 · Catálogo público · HU-33 · Búsqueda avanzada
export default async function CatalogoPage({ searchParams }: PageProps<"/cursos">) {
  const sp = await searchParams;
  const q = lista(sp.q)[0]?.trim() ?? "";
  const categorias = lista(sp.categoria);
  const niveles = lista(sp.nivel).filter((n): n is Nivel => n in ETIQUETA_NIVEL);
  const modalidades = lista(sp.modalidad).filter((m): m is Modalidad => m in ETIQUETA_MODALIDAD);
  const precioMinNum = Number(lista(sp.precioMin)[0]);
  const precioMin = Number.isFinite(precioMinNum) && precioMinNum > 0 ? precioMinNum : undefined;
  const precio = Number(lista(sp.precio)[0]);
  const precioMax = Number.isFinite(precio) && precio > 0 && precio < PRECIO_TOPE ? precio : undefined;
  const duracionNum = Number(lista(sp.duracion)[0]);
  const duracionMax = Number.isFinite(duracionNum) && duracionNum > 0 && duracionNum < DURACION_TOPE ? duracionNum : undefined;
  const ordenParam = lista(sp.orden)[0] as OrdenCatalogo;
  const orden = ORDENES.includes(ordenParam) ? ordenParam : "relevancia";

  const [cursosEncontrados, todas, todosLosCursos] = await Promise.all([
    listarCursosPublicados({ q, categorias, niveles, modalidades, precioMin, precioMax, duracionMax, orden }),
    listarCategorias(),
    listarCursosPublicados(),
  ]);
  const totalPaginas = Math.max(1, Math.ceil(cursosEncontrados.length / CURSOS_POR_PAGINA));
  const paginaSolicitada = Number.parseInt(lista(sp.pagina)[0] ?? "1", 10);
  const pagina = Math.min(totalPaginas, Math.max(1, Number.isFinite(paginaSolicitada) ? paginaSolicitada : 1));
  const inicio = (pagina - 1) * CURSOS_POR_PAGINA;
  const cursos = cursosEncontrados.slice(inicio, inicio + CURSOS_POR_PAGINA);

  // HU-18 · La categoría principal cuenta los cursos de sus subcategorías y se lista con ellas debajo.
  const conteo = contarCursosPorCategoria(todosLosCursos, todas);
  const arbol = arbolDeCategorias(todas).map(({ categoria, nivel }) => ({ slug: categoria.slug, nombre: categoria.nombre, nivel }));

  // Chips de filtros activos: cada uno enlaza a la URL sin ese filtro.
  const actual = new URLSearchParams();
  Object.entries(sp).forEach(([k, v]) => lista(v).forEach((x) => actual.append(k, x)));
  const sin = (clave: string, valor: string) => {
    const p = new URLSearchParams(actual);
    p.delete(clave, valor);
    p.delete("pagina");
    const s = p.toString();
    return s ? `/cursos?${s}` : "/cursos";
  };
  const urlPagina = (destino: number) => {
    const p = new URLSearchParams(actual);
    if (destino > 1) p.set("pagina", String(destino));
    else p.delete("pagina");
    const s = p.toString();
    return `/cursos${s ? `?${s}` : ""}#listado-cursos`;
  };
  const chips = [
    ...(q ? [{ k: "q", v: q, t: `“${q}”` }] : []),
    ...categorias.map((c) => ({ k: "categoria", v: c, t: todas.find((x) => x.slug === c)?.nombre ?? c })),
    ...niveles.map((n) => ({ k: "nivel", v: n, t: ETIQUETA_NIVEL[n] })),
    ...modalidades.map((m) => ({ k: "modalidad", v: m, t: ETIQUETA_MODALIDAD[m] })),
    ...(precioMin ? [{ k: "precioMin", v: String(precioMin), t: `Desde S/ ${precioMin}` }] : []),
    ...(precioMax ? [{ k: "precio", v: String(precioMax), t: `Hasta S/ ${precioMax}` }] : []),
    ...(duracionMax ? [{ k: "duracion", v: String(duracionMax), t: `Hasta ${duracionMax} h` }] : []),
  ];

  return (
    <>
      <section className="relative overflow-hidden border-b bg-card">
        <div className="pointer-events-none absolute -top-32 -right-24 size-96 rounded-full bg-brand-300/20 blur-3xl dark:bg-brand-600/10" />
        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <nav aria-label="Ruta" className="animar-entrada flex items-center gap-1.5 text-sm text-muted-foreground">
            <Link href="/" className="transition-colors hover:text-foreground">
              Inicio
            </Link>
            <ChevronRightIcon className="size-3.5" aria-hidden />
            <span className="font-medium text-foreground">Cursos</span>
          </nav>
          <h1 className="animar-entrada mt-3 text-4xl font-bold tracking-tight [--i:1] sm:text-[2.5rem]">Catálogo de cursos</h1>
          <p className="animar-entrada mt-2 max-w-xl text-lg text-muted-foreground [--i:2]">
            Busca por nombre o instructor y filtra por categoría, nivel y precio. Todos los cursos son virtuales.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <FiltrosCatalogo
          valores={{
            q,
            categorias,
            niveles,
            modalidades,
            precioMin: precioMin ?? 0,
            precioMax: precioMax ?? PRECIO_TOPE,
            duracionMax: duracionMax ?? DURACION_TOPE,
            orden,
          }}
          categorias={arbol}
          conteoCategorias={conteo}
        >
          <div id="listado-cursos" className="mt-4 flex scroll-mt-24 flex-wrap items-center gap-2">
            <p className="mr-2 text-sm text-muted-foreground" aria-live="polite">
              <b className="font-semibold text-foreground">{cursosEncontrados.length}</b> curso{cursosEncontrados.length === 1 ? "" : "s"} encontrado
              {cursosEncontrados.length === 1 ? "" : "s"}
            </p>
            {chips.map((c) => (
              <Link
                key={`${c.k}-${c.v}`}
                href={sin(c.k, c.v)}
                scroll={false}
                className="animar-escala inline-flex items-center gap-1.5 rounded-full bg-brand-50 py-1 pr-2 pl-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200 transition hover:bg-brand-100 dark:bg-brand-500/10 dark:text-brand-200 dark:ring-brand-500/30"
                aria-label={`Quitar filtro ${c.t}`}
              >
                {c.t}
                <XIcon className="size-3" />
              </Link>
            ))}
          </div>
          {cursos.length > 0 ? (
            <>
              <div className="escalonado mt-5 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {cursos.map((c, indice) => (
                  <CursoCard key={c.id} curso={c} cargaDiferida={indice >= 3} />
                ))}
              </div>
              <nav className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Paginación del catálogo">
                <p className="text-sm text-muted-foreground">
                  Mostrando {inicio + 1}–{inicio + cursos.length} de {cursosEncontrados.length} cursos
                </p>
                <div className="flex items-center gap-3">
                  {pagina > 1 ? (
                    <Link href={urlPagina(pagina - 1)} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label="Página anterior">
                      <ChevronLeftIcon /> Anterior
                    </Link>
                  ) : (
                    <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-50")} aria-disabled="true">
                      <ChevronLeftIcon /> Anterior
                    </span>
                  )}
                  <span className="text-sm whitespace-nowrap text-muted-foreground">
                    Página {pagina} de {totalPaginas}
                  </span>
                  {pagina < totalPaginas ? (
                    <Link href={urlPagina(pagina + 1)} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label="Página siguiente">
                      Siguiente <ChevronRightIcon />
                    </Link>
                  ) : (
                    <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-50")} aria-disabled="true">
                      Siguiente <ChevronRightIcon />
                    </span>
                  )}
                </div>
              </nav>
            </>
          ) : (
            <EstadoVacio
              icono={SearchXIcon}
              titulo="No encontramos cursos con esos filtros"
              descripcion="Prueba con otra palabra o amplía el rango de precio."
              className="mt-5"
            >
              <Link href="/cursos" className={buttonVariants({ variant: "outline" })}>
                Limpiar filtros
              </Link>
            </EstadoVacio>
          )}
        </FiltrosCatalogo>
      </div>
    </>
  );
}
