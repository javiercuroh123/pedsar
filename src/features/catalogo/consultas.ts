import "server-only";
import { createClient } from "@/lib/supabase/server";
import { hoyISO, nombreCompleto } from "@/lib/formato";
import type { Modalidad, Nivel } from "@/types/dominio";
import { conSubcategorias, type Categoria } from "@/features/catalogo/categorias";

export interface CursoResumen {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string | null;
  imagen_url: string | null;
  nivel: Nivel;
  modalidad: Modalidad;
  precio: number;
  duracion_horas: number;
  cupo_maximo: number;
  destacado: boolean;
  categoria: { nombre: string; slug: string } | null;
  instructor_id?: string | null;
  instructor: string | null;
  cupo_disponible: number;
  proxima_sesion: { fecha: string; hora_inicio: string } | null;
  /** Promedio de estrellas y cantidad de reseñas visibles (HU-24); null sin reseñas. */
  calificacion: Calificacion | null;
}

export interface Calificacion {
  promedio: number;
  cantidad: number;
}

export interface ResenaPublica {
  estrellas: number;
  texto: string | null;
  autor: string;
  fecha: string;
}

export interface TemaTemarioPublico {
  id: number;
  titulo: string;
  orden: number;
}

export interface ModuloTemarioPublico {
  id: number;
  titulo: string;
  descripcion: string | null;
  orden: number;
  contenidos: TemaTemarioPublico[];
}

interface FilaTemarioPublico {
  modulo_id: number;
  modulo_titulo: string;
  modulo_descripcion: string | null;
  modulo_orden: number;
  contenido_id: number | null;
  contenido_titulo: string | null;
  contenido_orden: number | null;
}

export type OrdenCatalogo = "relevancia" | "inicio" | "precio-asc" | "precio-desc";

export interface FiltrosCatalogo {
  q?: string;
  categorias?: string[];
  niveles?: Nivel[];
  modalidades?: Modalidad[];
  precioMin?: number;
  precioMax?: number;
  duracionMax?: number;
  orden?: OrdenCatalogo;
  destacados?: boolean;
  limite?: number;
}

const CAMPOS_RESUMEN =
  "id, slug, titulo, descripcion, imagen_url, nivel, modalidad, precio, duracion_horas, cupo_maximo, destacado, instructor_id";

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

type FilaSesion = { fecha: string; hora_inicio: string };

/** Nombres públicos de instructores (la tabla perfiles no es legible por visitantes). */
async function nombresInstructores(ids: string[]) {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return new Map<string, string>();
  const supabase = await createClient();
  const { data } = await supabase.rpc("instructores_publicos", { p_ids: unicos });
  return new Map((data ?? []).map((i: { id: string; nombres: string; apellidos: string }) => [i.id, nombreCompleto(i)]));
}

/** HU-24 · Calificación de varios cursos con una sola consulta (solo reseñas visibles). */
export async function calificaciones(ids: string[]) {
  const mapa = new Map<string, Calificacion>();
  if (!ids.length) return mapa;
  const supabase = await createClient();
  const { data } = await supabase.rpc("calificacion_cursos", { p_ids: ids });
  for (const c of (data ?? []) as { curso_id: string; promedio: number; cantidad: number }[]) {
    mapa.set(c.curso_id, { promedio: Number(c.promedio), cantidad: c.cantidad });
  }
  return mapa;
}

/** RNF-02 · Cupos disponibles de varios cursos con una sola consulta por lotes. */
async function cuposDisponibles(ids: string[]) {
  const mapa = new Map<string, number>();
  if (!ids.length) return mapa;
  const supabase = await createClient();
  const { data } = await supabase.rpc("cupos_disponibles", { p_cursos: ids });
  for (const c of (data ?? []) as { curso_id: string; cupo_disponible: number }[]) {
    mapa.set(c.curso_id, Number(c.cupo_disponible));
  }
  return mapa;
}

function proximaSesion(sesiones: FilaSesion[] | null) {
  const hoy = hoyISO();
  return (
    [...(sesiones ?? [])]
      .filter((s) => s.fecha >= hoy)
      .sort((a, b) => (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio))[0] ?? null
  );
}

// HU-05 / HU-33 · Catálogo con filtros y búsqueda por nombre o instructor
export async function listarCursosPublicados(filtros: FiltrosCatalogo = {}): Promise<CursoResumen[]> {
  const supabase = await createClient();
  // !inner solo al filtrar por categoría; si no, se incluyen cursos sin categoría.
  const joinCategoria = filtros.categorias?.length ? "categorias!inner" : "categorias";
  let consulta = supabase
    .from("cursos")
    .select(`${CAMPOS_RESUMEN}, categoria:${joinCategoria}(nombre, slug)`)
    .eq("estado", "PUBLICADO")
    .order("destacado", { ascending: false })
    .order("creado_en", { ascending: false });

  // HU-18 · Filtrar por una categoría principal incluye los cursos de sus subcategorías.
  if (filtros.categorias?.length)
    consulta = consulta.in("categoria.slug", conSubcategorias(filtros.categorias, await listarCategorias()));
  if (filtros.niveles?.length) consulta = consulta.in("nivel", filtros.niveles);
  if (filtros.modalidades?.length) consulta = consulta.in("modalidad", filtros.modalidades);
  if (filtros.precioMin !== undefined) consulta = consulta.gte("precio", filtros.precioMin);
  if (filtros.precioMax !== undefined) consulta = consulta.lte("precio", filtros.precioMax);
  if (filtros.duracionMax !== undefined) consulta = consulta.lte("duracion_horas", filtros.duracionMax);
  if (filtros.destacados) consulta = consulta.eq("destacado", true);

  const { data, error } = await consulta;
  if (error) throw new Error(`Catálogo: ${error.message}`);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filas = (data ?? []) as any[];
  const [instructores, cupos, notas, horarios] = await Promise.all([
    nombresInstructores(filas.map((f) => f.instructor_id)),
    cuposDisponibles(filas.map((f) => f.id)),
    calificaciones(filas.map((f) => f.id)),
    supabase.rpc("horarios_publicos", { p_cursos: filas.map((f) => f.id) }),
  ]);
  if (horarios.error) throw new Error(`Horarios: ${horarios.error.message}`);

  let cursos: CursoResumen[] = filas.map((f) => ({
    id: f.id,
    slug: f.slug,
    titulo: f.titulo,
    descripcion: f.descripcion,
    imagen_url: f.imagen_url,
    nivel: f.nivel,
    modalidad: f.modalidad,
    precio: Number(f.precio),
    duracion_horas: f.duracion_horas,
    cupo_maximo: f.cupo_maximo,
    destacado: f.destacado,
    categoria: f.categoria ?? null,
    instructor_id: f.instructor_id ?? null,
    instructor: instructores.get(f.instructor_id) ?? null,
    cupo_disponible: cupos.get(f.id) ?? f.cupo_maximo,
    proxima_sesion: proximaSesion((horarios.data ?? []).filter((s) => s.curso_id === f.id)),
    calificacion: notas.get(f.id) ?? null,
  }));

  if (filtros.q) {
    const q = normalizar(filtros.q);
    cursos = cursos.filter((c) =>
      normalizar(`${c.titulo} ${c.descripcion ?? ""} ${c.instructor ?? ""} ${c.categoria?.nombre ?? ""}`).includes(q),
    );
  }

  const orden = filtros.orden ?? "relevancia";
  if (orden === "precio-asc") cursos.sort((a, b) => a.precio - b.precio);
  if (orden === "precio-desc") cursos.sort((a, b) => b.precio - a.precio);
  if (orden === "inicio")
    cursos.sort((a, b) => (a.proxima_sesion?.fecha ?? "9999").localeCompare(b.proxima_sesion?.fecha ?? "9999"));

  return filtros.limite ? cursos.slice(0, filtros.limite) : cursos;
}

/** Agrupa el RPC sin incorporar URL, tipos de archivo ni rutas de Storage al modelo público. */
function agruparTemarioPublico(filas: FilaTemarioPublico[]): ModuloTemarioPublico[] {
  const modulos = new Map<number, ModuloTemarioPublico>();
  for (const fila of filas) {
    const modulo = modulos.get(fila.modulo_id) ?? {
      id: fila.modulo_id,
      titulo: fila.modulo_titulo,
      descripcion: fila.modulo_descripcion,
      orden: fila.modulo_orden,
      contenidos: [],
    };
    if (fila.contenido_id !== null && fila.contenido_titulo !== null && fila.contenido_orden !== null) {
      modulo.contenidos.push({ id: fila.contenido_id, titulo: fila.contenido_titulo, orden: fila.contenido_orden });
    }
    modulos.set(modulo.id, modulo);
  }
  return [...modulos.values()]
    .map((modulo) => ({ ...modulo, contenidos: modulo.contenidos.sort((a, b) => a.orden - b.orden || a.id - b.id) }))
    .sort((a, b) => a.orden - b.orden || a.id - b.id);
}

// HU-06 · Detalle de curso
export async function obtenerCursoPorSlug(slug: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cursos")
    .select(
      `id, slug, titulo, descripcion, requisitos_previos, prerrequisito_curso_id, imagen_url, nivel, modalidad, precio, cupo_maximo, duracion_horas, destacado, instructor_id,
       categoria:categorias(nombre, slug),
       prerrequisito:cursos!prerrequisito_curso_id(id, slug, titulo),
       modulos(id, titulo, orden)`,
    )
    .eq("slug", slug)
    .eq("estado", "PUBLICADO")
    .maybeSingle();
  if (error) throw new Error(`Curso: ${error.message}`);
  if (!data) return null;

  const [{ data: cupo }, { data: instructor }, notas, { data: resenas }, horarios, temario] = await Promise.all([
    supabase.rpc("cupo_disponible", { p_curso: data.id }),
    data.instructor_id
      ? supabase.rpc("instructores_publicos", { p_ids: [data.instructor_id] }).maybeSingle()
      : Promise.resolve({ data: null }),
    calificaciones([data.id]),
    supabase.rpc("resenas_publicas", { p_curso: data.id, p_limite: 6 }),
    supabase.rpc("horarios_publicos", { p_cursos: [data.id] }),
    supabase.rpc("temario_publico", { p_curso: data.id }),
  ]);
  if (horarios.error) throw new Error(`Horarios: ${horarios.error.message}`);

  const prerreqRaw = (data as Record<string, unknown>).prerrequisito;
  const prerrequisito = (Array.isArray(prerreqRaw) ? (prerreqRaw[0] ?? null) : (prerreqRaw ?? null)) as {
    id: string;
    slug: string;
    titulo: string;
  } | null;

  return {
    ...data,
    requisitos_previos: data.requisitos_previos ?? null,
    prerrequisito_curso_id: data.prerrequisito_curso_id ?? null,
    prerrequisito,
    nivel: data.nivel as Nivel,
    modalidad: data.modalidad as Modalidad,
    // PostgREST devuelve un objeto en relaciones muchos-a-uno, aunque el tipo inferido sea un arreglo.
    categoria: data.categoria as unknown as { nombre: string; slug: string } | null,
    precio: Number(data.precio),
    cupo_disponible: (cupo as number | null) ?? 0,
    calificacion: notas.get(data.id) ?? null,
    resenas: ((resenas ?? []) as ResenaPublica[]).map((r) => ({ estrellas: r.estrellas, texto: r.texto, autor: r.autor, fecha: r.fecha })),
    instructor: instructor as { nombres: string; apellidos: string; especialidad: string | null; avatar_url: string | null; biografia: string | null; certificaciones?: string | null } | null,
    modulos: temario.error
      ? [...((data.modulos ?? []) as { id: number; titulo: string; orden: number }[])]
          .sort((a, b) => a.orden - b.orden)
          .map((modulo) => ({ ...modulo, descripcion: null, contenidos: [] }))
      : agruparTemarioPublico(temario.data ?? []),
    sesiones: [
      ...(horarios.data ?? []),
    ].sort((a, b) => (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio)),
  };
}

export type CursoDetalle = NonNullable<Awaited<ReturnType<typeof obtenerCursoPorSlug>>>;

// HU-18 · Categorías activas, con su categoría principal (padre_id)
export async function listarCategorias(): Promise<Categoria[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("categorias")
    .select("id, nombre, slug, descripcion, padre_id, imagen_url")
    .eq("activa", true)
    .order("nombre");
  return (data ?? []) as Categoria[];
}

/**
 * HU-25 · Recomendaciones de cursos para el estudiante según el historial de
 * categorías e instructores de sus matrículas previas y cursos completados,
 * priorizando afinidad, destacados y calificación.
 */
export async function recomendarCursos(
  inscripciones: {
    estado: string;
    curso: { id: string; instructor_id?: string | null; categoria: { slug: string } | null };
    certificado?: unknown;
    progreso?: { porcentaje: number };
  }[],
  limite = 3,
): Promise<CursoResumen[]> {
  const todos = await listarCursosPublicados();
  const activas = inscripciones.filter((i) => i.estado !== "CANCELADA");
  const inscritosIds = new Set(activas.map((i) => i.curso.id));
  const categoriasAfinidad = new Set(
    activas.filter((i) => i.curso.categoria?.slug).map((i) => i.curso.categoria!.slug),
  );
  const categoriasCompletadas = new Set(
    activas
      .filter((i) => i.curso.categoria?.slug && (Boolean(i.certificado) || (i.progreso?.porcentaje ?? 0) >= 100))
      .map((i) => i.curso.categoria!.slug),
  );
  const instructoresAfinidad = new Set(
    activas.filter((i) => i.curso.instructor_id).map((i) => i.curso.instructor_id!),
  );

  const puntaje = (c: CursoResumen) =>
    (c.categoria && categoriasAfinidad.has(c.categoria.slug) ? 2 : 0) +
    (c.categoria && categoriasCompletadas.has(c.categoria.slug) ? 0.5 : 0) +
    (c.instructor_id && instructoresAfinidad.has(c.instructor_id) ? 1.5 : 0) +
    (c.destacado ? 1 : 0) +
    ((c.calificacion?.promedio ?? 0) >= 4 ? 0.5 : 0);

  return todos
    .filter((c) => !inscritosIds.has(c.id) && c.cupo_disponible > 0)
    .sort((a, b) => puntaje(b) - puntaje(a))
    .slice(0, limite);
}

/**
 * HU-45 · Selecciona para la página de inicio los cursos más populares y destacados
 * (ordenados por matrículas activas, marca de destacado y calificación promedio).
 */
export function cursosDestacadosYPopulares(cursos: CursoResumen[], excluirId?: string, limite = 4): CursoResumen[] {
  const inscritos = (c: CursoResumen) => Math.max(0, c.cupo_maximo - c.cupo_disponible);
  return cursos
    .filter((c) => c.id !== excluirId)
    .sort(
      (a, b) =>
        inscritos(b) - inscritos(a) ||
        Number(b.destacado) - Number(a.destacado) ||
        (b.calificacion?.promedio ?? 0) - (a.calificacion?.promedio ?? 0) ||
        (b.calificacion?.cantidad ?? 0) - (a.calificacion?.cantidad ?? 0),
    )
    .slice(0, limite);
}
