import { z } from "zod";

/** HU-57 · Pregunta del banco (y forma con que se copia al constructor de evaluaciones). */
export interface PreguntaBanco {
  id: number;
  categoria: string;
  enunciado: string;
  opciones: string[];
  correcta: number;
  puntaje: number;
}

export const LETRAS_OPCION = "ABCDEF";

export const preguntaBancoSchema = z
  .object({
    categoria: z.string().trim().min(1, "Escribe la categoría").max(80, "La categoría admite hasta 80 caracteres"),
    enunciado: z.string().trim().min(3, "El enunciado debe tener al menos 3 caracteres").max(1000, "El enunciado admite hasta 1000 caracteres"),
    opciones: z.array(z.string().trim().min(1).max(300, "Cada opción admite hasta 300 caracteres")).min(2, "Escribe al menos 2 opciones").max(6, "Hasta 6 opciones"),
    correcta: z.number().int().min(0, "Marca cuál es la opción correcta (entre las que escribiste)"),
    puntaje: z.number().positive("El puntaje debe ser mayor que 0").max(100),
  })
  .refine((p) => p.correcta < p.opciones.length, { path: ["correcta"], message: "Marca cuál es la opción correcta" })
  .refine((p) => new Set(p.opciones.map((o) => o.toLowerCase())).size === p.opciones.length, { path: ["opciones"], message: "Las opciones no deben repetirse" });

export type DatosPreguntaBanco = z.infer<typeof preguntaBancoSchema>;

/** Columnas de la plantilla de importación, en orden. */
export const COLUMNAS_IMPORTACION = ["Categoría", "Enunciado", "Opción A", "Opción B", "Opción C", "Opción D", "Opción E", "Opción F", "Correcta", "Puntaje"] as const;

export const MAX_FILAS_IMPORTACION = 300;

const numero = (v: string) => Number(v.trim().replace(",", "."));

/**
 * Convierte una fila de la plantilla (Categoría, Enunciado, Opción A–F, Correcta,
 * Puntaje) en una pregunta. «Correcta» admite la letra (A–F), la posición (1–6)
 * o el texto exacto de la opción. Las opciones vacías se omiten.
 */
export function filaAPregunta(fila: string[]): { ok: true; pregunta: DatosPreguntaBanco } | { ok: false; error: string } {
  const celda = (i: number) => (fila[i] ?? "").trim();
  const columnas = [2, 3, 4, 5, 6, 7].map((i, k) => ({ letra: LETRAS_OPCION[k], texto: celda(i) }));
  const llenas = columnas.filter((c) => c.texto);
  if (llenas.length < 2) return { ok: false, error: "escribe al menos 2 opciones" };
  const marca = celda(8);
  let correcta = -1;
  if (/^[A-F]$/i.test(marca)) correcta = llenas.findIndex((c) => c.letra === marca.toUpperCase());
  else if (/^[1-6]$/.test(marca)) correcta = llenas.findIndex((c) => c.letra === LETRAS_OPCION[Number(marca) - 1]);
  else if (marca) correcta = llenas.findIndex((c) => c.texto.toLowerCase() === marca.toLowerCase());
  if (correcta < 0) return { ok: false, error: marca ? `la respuesta correcta «${marca}» no coincide con ninguna opción escrita` : "falta la respuesta correcta" };

  const puntaje = celda(9) ? numero(celda(9)) : 4;
  const r = preguntaBancoSchema.safeParse({
    categoria: celda(0) || "General",
    enunciado: celda(1),
    opciones: llenas.map((c) => c.texto),
    correcta,
    puntaje: Number.isFinite(puntaje) ? puntaje : NaN,
  });
  if (!r.success) return { ok: false, error: (r.error.issues[0]?.message ?? "datos no válidos").replace(/^./, (l) => l.toLowerCase()) };
  return { ok: true, pregunta: r.data };
}

/** ¿La fila es la cabecera de la plantilla? */
export const esCabecera = (fila: string[]) => /enunciado/i.test(fila[1] ?? "") || /categor/i.test(fila[0] ?? "");

/** Resultado de leer todas las filas: las preguntas válidas y los errores por número de fila. */
export function leerFilasBanco(filas: string[][]) {
  const preguntas: DatosPreguntaBanco[] = [];
  const errores: { fila: number; error: string }[] = [];
  // Lo que esté antes de la cabecera (título e instrucciones de la plantilla) se ignora.
  const cabecera = filas.slice(0, 10).findIndex((f) => esCabecera(f));
  filas.forEach((fila, i) => {
    if (i <= cabecera) return;
    if (!fila.some((c) => c?.trim())) return; // fila vacía
    const r = filaAPregunta(fila);
    if (r.ok) preguntas.push(r.pregunta);
    else errores.push({ fila: i + 1, error: r.error });
  });
  return { preguntas, errores };
}
