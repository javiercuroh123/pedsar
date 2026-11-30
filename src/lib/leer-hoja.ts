import { strFromU8, unzipSync } from "fflate";

/**
 * Lectura mínima de hojas de cálculo subidas por los usuarios (HU-57): la primera
 * hoja de un .xlsx o un .csv, como filas de texto. No evalúa fórmulas (lee el
 * último valor guardado) y limita el tamaño descomprimido contra archivos bomba.
 */

export const MAX_BYTES_HOJA = 2 * 1024 * 1024;
const MAX_DESCOMPRIMIDO = 20 * 1024 * 1024;

export class HojaInvalida extends Error {}

const desescapar = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** Texto de un <si> o de un <is> (incluye los fragmentos con formato <r><t>). */
const textoRico = (xml: string) => desescapar([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""));

const indiceColumna = (letras: string) => [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;

/** Primera hoja de un .xlsx como filas de texto (celdas vacías como ""). */
export function leerXlsx(bytes: Uint8Array): string[][] {
  let archivos: Record<string, Uint8Array>;
  try {
    let total = 0;
    archivos = unzipSync(bytes, {
      filter: (f) => {
        total += f.originalSize;
        if (total > MAX_DESCOMPRIMIDO) throw new HojaInvalida("El archivo es demasiado grande al descomprimirlo");
        return /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name);
      },
    });
  } catch (e) {
    if (e instanceof HojaInvalida) throw e;
    throw new HojaInvalida("El archivo no es un Excel (.xlsx) válido");
  }
  const texto = (ruta: string) => (archivos[ruta] ? strFromU8(archivos[ruta]) : "");

  // La primera hoja del libro, según el orden de <sheets> y sus relaciones.
  const libro = texto("xl/workbook.xml");
  const relId = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(libro)?.[1];
  const destino = relId ? new RegExp(`<Relationship\\b[^>]*Id="${relId}"[^>]*Target="([^"]+)"`).exec(texto("xl/_rels/workbook.xml.rels"))?.[1] : undefined;
  const rutaHoja = destino ? `xl/${destino.replace(/^\/?xl\//, "")}` : "xl/worksheets/sheet1.xml";
  const hoja = texto(rutaHoja) || texto("xl/worksheets/sheet1.xml");
  if (!hoja) throw new HojaInvalida("El archivo no tiene hojas con datos");

  const compartidas = [...texto("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoRico(m[1]));
  const filas: string[][] = [];
  for (const fila of hoja.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const numero = Number(/\br="(\d+)"/.exec(fila[1])?.[1] ?? filas.length + 1);
    const valores: string[] = [];
    for (const c of (fila[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1])?.[1];
      const tipo = /\bt="(\w+)"/.exec(c[1])?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? "")?.[1];
      const valor = tipo === "s" ? (compartidas[Number(v)] ?? "") : tipo === "inlineStr" ? textoRico(c[2] ?? "") : desescapar(v ?? "");
      valores[ref ? indiceColumna(ref) : valores.length] = valor;
    }
    filas[numero - 1] = Array.from(valores, (x) => x ?? "");
  }
  return Array.from(filas, (f) => f ?? []);
}

/** CSV con «,» o «;» (el separador más frecuente en la primera línea) y comillas dobles. */
export function leerCsv(textoCsv: string): string[][] {
  const limpio = textoCsv.replace(/^﻿/, "");
  const primera = limpio.split(/\r?\n/, 1)[0] ?? "";
  const sep = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let comillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const ch = limpio[i];
    if (comillas) {
      if (ch === '"' && limpio[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (ch === '"') comillas = false;
      else celda += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) {
      fila.push(celda);
      celda = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && limpio[i + 1] === "\n") i++;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = "";
    } else celda += ch;
  }
  if (celda || fila.length) {
    fila.push(celda);
    filas.push(fila);
  }
  return filas;
}

/** Lee un archivo subido (.xlsx o .csv) como filas de texto. */
export async function leerHoja(archivo: File): Promise<string[][]> {
  if (archivo.size > MAX_BYTES_HOJA) throw new HojaInvalida("El archivo supera los 2 MB");
  const nombre = archivo.name.toLowerCase();
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (nombre.endsWith(".csv")) return leerCsv(new TextDecoder("utf-8").decode(bytes));
  if (nombre.endsWith(".xlsx")) return leerXlsx(bytes);
  throw new HojaInvalida("Sube un archivo .xlsx o .csv");
}
