/**
 * HU-49 · Tipos de notificación para filtrarlas. La tabla no guarda una categoría
 * (su columna `tipo` es el canal: correo o in-app), así que se deduce del enlace
 * al que lleva cada aviso; funciona también con las notificaciones ya enviadas.
 */
export const CATEGORIAS_NOTIFICACION = [
  { valor: "mensajes", etiqueta: "Mensajes y foros" },
  { valor: "clases", etiqueta: "Clases y recordatorios" },
  { valor: "evaluaciones", etiqueta: "Evaluaciones" },
  { valor: "pagos", etiqueta: "Pagos e inscripciones" },
  { valor: "certificados", etiqueta: "Certificados y encuestas" },
  { valor: "otros", etiqueta: "Otros" },
] as const;

export type CategoriaNotificacion = (typeof CATEGORIAS_NOTIFICACION)[number]["valor"];

export function categoriaNotificacion(n: { enlace: string | null; mensaje: string }): CategoriaNotificacion {
  const ruta = (n.enlace ?? "").split(/[?#]/)[0];
  if (/\/mensajes(\/|$)/.test(ruta) || /^\/estudiante\/cursos\/[^/]+$/.test(ruta) || ruta === "/instructor/contenidos") return "mensajes";
  if (/\/evaluaciones(\/|$)/.test(ruta)) return "evaluaciones";
  if (/\/(certificados|encuestas)(\/|$)/.test(ruta)) return "certificados";
  if (/\/pagos$/.test(ruta) || ruta.startsWith("/admin/inscripciones") || ruta === "/estudiante/cursos" || ruta.startsWith("/cursos/")) return "pagos";
  if (ruta === "/estudiante" || /^recordatorio/i.test(n.mensaje)) return "clases";
  return "otros";
}
