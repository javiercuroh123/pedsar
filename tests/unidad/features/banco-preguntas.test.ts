import { describe, expect, it, vi } from "vitest";
import { GET as plantillaBanco } from "@/app/instructor/banco/plantilla/route";
import { filaAPregunta, leerFilasBanco } from "@/features/academico/banco";
import { eliminarPreguntaBanco, guardarPreguntaBanco, importarPreguntasBanco } from "@/features/academico/banco-acciones";
import { listarBanco } from "@/features/academico/consultas-banco";
import { leerCsv, leerHoja, leerXlsx } from "@/lib/leer-hoja";
import { conSesion, entorno, formulario, responder, UUID, perfil } from "../../apoyo/entorno";

vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));

const auditadas = () => entorno.admin.de("registro_actividad").map((c) => (c.valores as { accion: string; detalle?: unknown }).accion);
const archivo = (nombre: string, contenido: BlobPart) => new File([contenido], nombre);

describe("lectura de hojas subidas (HU-57)", () => {
  it("lee la plantilla .xlsx generada por el sistema, con textos compartidos y celdas vacías", async () => {
    conSesion("instructor");
    const r = await plantillaBanco();
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="plantilla-banco-preguntas.xlsx"');
    const filas = leerXlsx(new Uint8Array(await r.arrayBuffer()));
    expect(filas[3].slice(0, 3)).toEqual(["Categoría", "Enunciado", "Opción A"]);
    expect(filas[5]).toEqual(["Redes", "¿Qué protocolo asigna direcciones IP automáticamente?", "DNS", "DHCP", "FTP", "", "", "", "B", "5"]);
    // Y la plantilla se importa tal cual: 2 preguntas de ejemplo, sin errores.
    expect(leerFilasBanco(filas)).toMatchObject({ preguntas: [{ categoria: "Excel", correcta: 0 }, { categoria: "Redes", correcta: 1, puntaje: 5 }], errores: [] });
  });

  it("la plantilla es solo para el personal", async () => {
    conSesion("estudiante");
    expect((await plantillaBanco()).status).toBe(403);
  });

  it("lee CSV con «;» o «,», comillas, saltos de línea y BOM", () => {
    expect(leerCsv('﻿Categoría;Enunciado\r\nExcel;"¿Qué es ""SUMA""?"\n')).toEqual([["Categoría", "Enunciado"], ["Excel", '¿Qué es "SUMA"?']]);
    expect(leerCsv('a,b\n"x\ny",z')).toEqual([["a", "b"], ["x\ny", "z"]]);
  });

  it("rechaza archivos que no son hojas válidas o son muy grandes", async () => {
    await expect(leerHoja(archivo("notas.txt", "hola"))).rejects.toThrow("Sube un archivo .xlsx o .csv");
    await expect(leerHoja(archivo("falso.xlsx", "no es un zip"))).rejects.toThrow("El archivo no es un Excel (.xlsx) válido");
    await expect(leerHoja(archivo("enorme.csv", new Uint8Array(2 * 1024 * 1024 + 1)))).rejects.toThrow("El archivo supera los 2 MB");
  });
});

describe("filas de la plantilla (HU-57)", () => {
  const fila = (extra: Partial<Record<number, string>> = {}) => {
    const f = ["Excel", "¿Función que suma?", "SUMA", "CONTAR", "", "MAX", "", "", "A", "4,5"];
    for (const [i, v] of Object.entries(extra)) f[Number(i)] = v!;
    return f;
  };

  it("acepta la letra, la posición o el texto de la correcta y omite opciones vacías", () => {
    expect(filaAPregunta(fila())).toEqual({ ok: true, pregunta: { categoria: "Excel", enunciado: "¿Función que suma?", opciones: ["SUMA", "CONTAR", "MAX"], correcta: 0, puntaje: 4.5 } });
    expect(filaAPregunta(fila({ 8: "d" }))).toMatchObject({ ok: true, pregunta: { correcta: 2 } }); // D = MAX (tercera escrita)
    expect(filaAPregunta(fila({ 8: "2" }))).toMatchObject({ ok: true, pregunta: { correcta: 1 } });
    expect(filaAPregunta(fila({ 8: "max", 9: "", 0: "" }))).toMatchObject({ ok: true, pregunta: { correcta: 2, puntaje: 4, categoria: "General" } });
  });

  it("explica por qué se omite una fila", () => {
    expect(filaAPregunta(fila({ 8: "C" }))).toEqual({ ok: false, error: "la respuesta correcta «C» no coincide con ninguna opción escrita" });
    expect(filaAPregunta(fila({ 8: "" }))).toEqual({ ok: false, error: "falta la respuesta correcta" });
    expect(filaAPregunta(fila({ 3: "", 5: "" }))).toEqual({ ok: false, error: "escribe al menos 2 opciones" });
    expect(filaAPregunta(fila({ 3: "suma" }))).toEqual({ ok: false, error: "las opciones no deben repetirse" });
    expect(filaAPregunta(fila({ 9: "cero" }))).toMatchObject({ ok: false });
    const { preguntas, errores } = leerFilasBanco([["Categoría", "Enunciado"], fila(), [], fila({ 8: "" })]);
    expect(preguntas).toHaveLength(1);
    expect(errores).toEqual([{ fila: 4, error: "falta la respuesta correcta" }]);
  });
});

describe("acciones del banco (HU-57)", () => {
  it("guarda una pregunta con la correcta entre las opciones escritas", async () => {
    conSesion("instructor");
    const datos = { categoria: " Excel ", enunciado: "¿Función que suma?", opcion0: "SUMA", opcion1: "", opcion2: "CONTAR", correcta: "2", puntaje: "4" };
    await expect(guardarPreguntaBanco({}, formulario({ ...datos, correcta: "1" }))).resolves.toEqual({ ok: false, mensaje: "Marca cuál es la opción correcta (entre las que escribiste)" });

    responder({ banco_preguntas: { data: [{ id: 9 }] } });
    await expect(guardarPreguntaBanco({}, formulario(datos))).resolves.toEqual({ ok: true, mensaje: "Pregunta agregada al banco" });
    expect(entorno.servidor.de("banco_preguntas", "insert")[0].valores).toEqual({
      categoria: "Excel",
      enunciado: "¿Función que suma?",
      opciones: ["SUMA", "CONTAR"],
      correcta: 1,
      puntaje: 4,
      autor_id: UUID.instructor,
    });

    responder({ banco_preguntas: { data: [{ id: 9 }] } });
    await expect(guardarPreguntaBanco({}, formulario({ ...datos, id: "9" }))).resolves.toEqual({ ok: true, mensaje: "Pregunta actualizada" });
    expect(entorno.servidor.de("banco_preguntas", "update")[0].filtros).toContainEqual(["eq", "id", 9]);
    // RLS: una pregunta ajena no devuelve filas.
    responder({ banco_preguntas: { data: [] } });
    await expect(guardarPreguntaBanco({}, formulario({ ...datos, id: "9" }))).resolves.toEqual({ ok: false, mensaje: "No se pudo guardar la pregunta" });
    expect(auditadas()).toEqual([]);
  });

  it("elimina solo lo que RLS permite", async () => {
    conSesion("instructor");
    responder({ banco_preguntas: { data: [] } });
    await expect(eliminarPreguntaBanco(formulario({ id: "3" }))).resolves.toEqual({ ok: false, mensaje: "No se pudo eliminar la pregunta" });
    responder({ banco_preguntas: { data: [{ id: 3 }] } });
    await expect(eliminarPreguntaBanco(formulario({ id: "3" }))).resolves.toEqual({ ok: true, mensaje: "Pregunta eliminada del banco" });
    expect(auditadas()).toEqual(["ELIMINAR_PREGUNTA_BANCO"]);
  });

  it("importa las filas válidas de un CSV e informa las omitidas", async () => {
    conSesion("instructor");
    await expect(importarPreguntasBanco({}, formulario({}))).resolves.toEqual({ ok: false, mensaje: "Elige el archivo de Excel o CSV" });

    const malo = new FormData();
    malo.set("archivo", archivo("malo.csv", "Categoría;Enunciado\nExcel;¿Sin opciones?;;;;;;;A;4"));
    await expect(importarPreguntasBanco({}, malo)).resolves.toEqual({ ok: false, mensaje: "No se encontraron preguntas válidas (fila 2: escribe al menos 2 opciones)" });

    const csv = ["Categoría;Enunciado;Opción A;Opción B;Opción C;Opción D;Opción E;Opción F;Correcta;Puntaje", "Excel;¿Suma?;SUMA;CONTAR;;;;;A;4", "Redes;¿DHCP?;DNS;DHCP;;;;;Z;4"].join("\n");
    const fd = new FormData();
    fd.set("archivo", archivo("banco.csv", csv));
    await expect(importarPreguntasBanco({}, fd)).resolves.toEqual({
      ok: true,
      mensaje: "Se importaron 1 pregunta(s). Se omitieron 1 fila(s): fila 3 (la respuesta correcta «Z» no coincide con ninguna opción escrita)",
    });
    expect(entorno.servidor.de("banco_preguntas", "insert")[0].valores).toEqual([
      { categoria: "Excel", enunciado: "¿Suma?", opciones: ["SUMA", "CONTAR"], correcta: 0, puntaje: 4, autor_id: UUID.instructor },
    ]);
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({ accion: "IMPORTAR_PREGUNTAS_BANCO", detalle: { importadas: 1, omitidas: 1 } });
  });

  it("lista solo las preguntas propias, con las opciones como texto", async () => {
    responder({ banco_preguntas: { data: [{ id: 1, categoria: "Excel", enunciado: "¿Suma?", opciones: ["SUMA", 2], correcta: 0, puntaje: "4.00" }] } });
    await expect(listarBanco(perfil("instructor"))).resolves.toEqual([{ id: 1, categoria: "Excel", enunciado: "¿Suma?", opciones: ["SUMA", "2"], correcta: 0, puntaje: 4 }]);
    expect(entorno.servidor.de("banco_preguntas")[0].filtros).toContainEqual(["eq", "autor_id", UUID.instructor]);
  });
});
