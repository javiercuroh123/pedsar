import "server-only";
import { zipSync, type Zippable } from "fflate";
import { esCertificadoDeAprobacion } from "@/config/academico";
import { uno } from "@/features/academico/consultas";
import { hojaExcel, libroExcel, type ValorExcel } from "@/lib/excel";
import { publicEnv } from "@/lib/env";
import { formatearFecha, nombreCompleto } from "@/lib/formato";
import { createClient } from "@/lib/supabase/server";
import { leerFirma } from "./firmas";
import { generarPdfCertificado } from "./pdf-certificado";
import { urlVerificacion } from "./qr";

/**
 * HU-58 · Exportación masiva de certificados emitidos: filtros por fecha de
 * emisión, curso e instructor; reporte en Excel y archivo ZIP con los PDF.
 */

/** Tope de PDF por ZIP: cada uno se genera al vuelo y la función tiene tiempo limitado. */
export const MAX_CERTIFICADOS_ZIP = 200;

export interface FiltrosCertificados {
  desde?: string;
  hasta?: string;
  curso?: string;
  instructor?: string;
}

const esFecha = (v: string | null | undefined): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
const esUuid = (v: string | null | undefined): v is string => Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));

/** Lee los filtros de la URL descartando valores mal formados. */
export function leerFiltros(valor: (clave: string) => string | null | undefined): FiltrosCertificados {
  const f: FiltrosCertificados = {};
  const desde = valor("desde");
  const hasta = valor("hasta");
  const curso = valor("curso");
  const instructor = valor("instructor");
  if (esFecha(desde)) f.desde = desde;
  if (esFecha(hasta)) f.hasta = hasta;
  if (esUuid(curso)) f.curso = curso;
  if (esUuid(instructor)) f.instructor = instructor;
  return f;
}

/** Los filtros como parámetros de URL (para los enlaces de descarga). */
export const filtrosAParams = (f: FiltrosCertificados) =>
  new URLSearchParams(Object.entries(f).filter((e): e is [string, string] => Boolean(e[1])));

export interface CertificadoExportable {
  codigo: string;
  fechaEmision: string;
  estudiante: string;
  curso: string;
  duracionHoras: number;
  instructor: string | null;
  /** Instructor actual del curso (para su firma). */
  instructorActual: { id: string; nombre: string } | null;
  notaFinal: number | null;
  asistencia: number | null;
  excepcion: string | null;
}

/** Certificados emitidos que cumplen los filtros (RLS: solo el administrador los ve todos). */
export async function listarCertificados(f: FiltrosCertificados, limite = 1000): Promise<{ filas: CertificadoExportable[]; total: number }> {
  const supabase = await createClient();
  let q = supabase
    .from("certificados")
    .select(
      "codigo_unico, fecha_emision, estudiante_nombre, curso_titulo, duracion_horas, instructor_nombre, nota_final, asistencia, motivo_excepcion, inscripcion:inscripciones!inner(estudiante:perfiles(nombres, apellidos), curso:cursos!inner(id, titulo, duracion_horas, instructor_id, instructor:perfiles(id, nombres, apellidos)))",
      { count: "exact" },
    )
    .order("fecha_emision", { ascending: false })
    .order("codigo_unico")
    .limit(limite);
  if (f.desde) q = q.gte("fecha_emision", f.desde);
  if (f.hasta) q = q.lte("fecha_emision", f.hasta);
  if (f.curso) q = q.eq("inscripcion.curso.id", f.curso);
  if (f.instructor) q = q.eq("inscripcion.curso.instructor_id", f.instructor);
  const { data, count } = await q;

  type Persona = { id?: string; nombres: string; apellidos: string };
  const filas = (data ?? []).map((c): CertificadoExportable => {
    const ins = uno<{ estudiante: unknown; curso: unknown }>(c.inscripcion);
    const curso = uno<{ titulo: string; duracion_horas: number; instructor: unknown }>(ins?.curso);
    const instructor = uno<Persona>(curso?.instructor);
    return {
      codigo: c.codigo_unico,
      fechaEmision: c.fecha_emision,
      // Certificados anteriores a los datos congelados: se completan con los actuales.
      estudiante: c.estudiante_nombre || nombreCompleto(uno<Persona>(ins?.estudiante)),
      curso: c.curso_titulo || curso?.titulo || "",
      duracionHoras: c.duracion_horas ?? curso?.duracion_horas ?? 0,
      instructor: c.instructor_nombre,
      instructorActual: instructor?.id ? { id: instructor.id, nombre: nombreCompleto(instructor) } : null,
      notaFinal: c.nota_final === null ? null : Number(c.nota_final),
      asistencia: c.asistencia === null ? null : Number(c.asistencia),
      excepcion: c.motivo_excepcion,
    };
  });
  return { filas, total: count ?? filas.length };
}

const describirFiltros = (f: FiltrosCertificados, nombres: { curso?: string; instructor?: string }) =>
  [
    f.desde || f.hasta ? `Emitidos ${f.desde ? `desde el ${formatearFecha(f.desde)}` : ""}${f.desde && f.hasta ? " " : ""}${f.hasta ? `hasta el ${formatearFecha(f.hasta)}` : ""}` : "Todas las fechas",
    nombres.curso ? `Curso: ${nombres.curso}` : null,
    nombres.instructor ? `Instructor: ${nombres.instructor}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

/** Reporte .xlsx con los datos de los certificados. */
export async function excelCertificados(filas: CertificadoExportable[], f: FiltrosCertificados, nombres: { curso?: string; instructor?: string } = {}) {
  return libroExcel([
    hojaExcel({
      nombre: "Certificados",
      titulo: "Certificados emitidos · PEDSAR",
      subtitulo: `${describirFiltros(f, nombres)} · ${filas.length} certificado(s)`,
      columnas: [
        { titulo: "Código", ancho: 22 },
        { titulo: "Fecha de emisión", ancho: 14, formato: "fecha" },
        { titulo: "Estudiante", ancho: 32 },
        { titulo: "Curso", ancho: 36 },
        { titulo: "Horas", ancho: 8, formato: "entero" },
        { titulo: "Instructor", ancho: 28 },
        { titulo: "Nota final", ancho: 10, formato: "nota" },
        { titulo: "Asistencia", ancho: 11, formato: "asistencia" },
        { titulo: "Tipo", ancho: 14 },
        { titulo: "Excepción del administrador", ancho: 36 },
        { titulo: "Verificación pública", ancho: 50 },
      ],
      filas: filas.map((c): ValorExcel[] => [
        c.codigo,
        new Date(`${c.fechaEmision}T12:00:00-05:00`),
        c.estudiante,
        c.curso,
        c.duracionHoras,
        c.instructor ?? "",
        c.notaFinal,
        c.asistencia === null ? null : c.asistencia / 100,
        esCertificadoDeAprobacion(c.notaFinal) ? "Aprobación" : "Participación",
        c.excepcion ?? "",
        urlVerificacion(publicEnv.NEXT_PUBLIC_SITE_URL, c.codigo),
      ]),
    }),
  ]);
}

/**
 * ZIP con un PDF por certificado y el reporte en Excel. Las firmas se leen una
 * sola vez por persona; la del instructor se usa solo si el instructor actual
 * del curso es quien quedó congelado en el certificado (como en la descarga suelta).
 */
export async function zipCertificados(filas: CertificadoExportable[], f: FiltrosCertificados, nombres: { curso?: string; instructor?: string } = {}) {
  const gerencia = await leerFirma("gerencia");
  const firmasInstructor = new Map<string, Promise<Uint8Array | null>>();
  const firmaDe = (id: string) => {
    if (!firmasInstructor.has(id)) firmasInstructor.set(id, leerFirma({ usuarioId: id }));
    return firmasInstructor.get(id)!;
  };

  const archivos: Zippable = {};
  for (const c of filas) {
    const mismo = c.instructorActual && c.instructor && c.instructorActual.nombre === c.instructor;
    const pdf = await generarPdfCertificado({
      estudiante: c.estudiante,
      curso: c.curso,
      duracion_horas: c.duracionHoras,
      fecha_emision: c.fechaEmision,
      codigo_unico: c.codigo,
      instructor: c.instructor,
      nota_final: c.notaFinal,
      urlVerificacion: urlVerificacion(publicEnv.NEXT_PUBLIC_SITE_URL, c.codigo),
      firmas: { gerencia, instructor: mismo ? await firmaDe(c.instructorActual!.id) : null },
    });
    // Los PDF ya vienen comprimidos: se guardan sin volver a comprimir (level 0).
    archivos[`certificados/${c.codigo}.pdf`] = [pdf, { level: 0 }];
  }
  archivos["reporte-certificados.xlsx"] = [new Uint8Array(await excelCertificados(filas, f, nombres)), { level: 0 }];
  return zipSync(archivos);
}
