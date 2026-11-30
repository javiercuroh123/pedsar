/**
 * HU-35 · Catálogo de insignias y valor de cada logro. Las reglas viven en la BD
 * (privado.otorgar_insignias y privado.puntos_por_inscripcion); aquí solo se
 * describen para mostrarlas. Si cambian allá, actualizar aquí.
 */
export const INSIGNIAS = [
  { codigo: "PRIMERA_LECCION", nombre: "Primera lección", requisito: "Completa tu primera lección.", color: "turquesa" },
  { codigo: "EVALUACION_PERFECTA", nombre: "Evaluación perfecta", requisito: "Obtén la nota máxima en una evaluación.", color: "indigo" },
  { codigo: "PRIMER_CURSO", nombre: "Primer curso culminado", requisito: "Recibe tu primer certificado.", color: "rosa" },
  { codigo: "ASISTENCIA_PERFECTA", nombre: "Asistencia perfecta", requisito: "Culmina un curso con el 100 % de asistencia a las clases en vivo.", color: "ambar" },
  { codigo: "CINCO_CURSOS", nombre: "Cinco cursos culminados", requisito: "Recibe cinco certificados.", color: "coral" },
] as const;

export type CodigoInsignia = (typeof INSIGNIAS)[number]["codigo"];

export const PUNTOS = [
  { logro: "Lección completada", puntos: 10 },
  { logro: "Evaluación aprobada (mejor nota ≥ 13)", puntos: 20 },
  { logro: "Evaluación rendida sin aprobar", puntos: 5 },
  { logro: "Asistencia a una clase en vivo", puntos: 5 },
  { logro: "Curso culminado (certificado)", puntos: 100 },
] as const;

/** Lunes de la semana del ranking, en texto (la foto se toma el lunes 00:00 de Lima). */
export const nombreSemana = (semana: string) =>
  new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", timeZone: "America/Lima" }).format(new Date(`${semana}T12:00:00-05:00`));
