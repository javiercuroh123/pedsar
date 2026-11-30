import { unzipSync } from "fflate";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET as exportarCertificados } from "@/app/admin/certificados/exportar/route";
import { filtrosAParams, leerFiltros, MAX_CERTIFICADOS_ZIP } from "@/features/certificacion/exportacion";
import { leerPdf, leerXlsx } from "../../apoyo/archivos";
import { conSesion, entorno, responder, UUID } from "../../apoyo/entorno";

vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));

const pedido = (ruta: string) => new NextRequest(`https://pedsar.test${ruta}`);

const certificado = (codigo: string, extra: Record<string, unknown> = {}) => ({
  codigo_unico: codigo,
  fecha_emision: "2026-11-20",
  estudiante_nombre: "Ana Quispe Rojas",
  curso_titulo: "Excel Avanzado",
  duracion_horas: 24,
  instructor_nombre: "Luis Ramos",
  nota_final: 16.5,
  asistencia: 87.5,
  motivo_excepcion: null,
  inscripcion: { estudiante: { nombres: "Ana", apellidos: "Quispe Rojas" }, curso: { id: UUID.curso, titulo: "Excel Avanzado", duracion_horas: 24, instructor_id: UUID.instructor, instructor: { id: UUID.instructor, nombres: "Luis", apellidos: "Ramos" } } },
  ...extra,
});

describe("exportación masiva de certificados (HU-58)", () => {
  it("lee solo filtros bien formados y los vuelve a escribir en la URL", () => {
    const f = leerFiltros((k) => ({ desde: "2026-11-01", hasta: "30/11/2026", curso: UUID.curso, instructor: "x" })[k]);
    expect(f).toEqual({ desde: "2026-11-01", curso: UUID.curso });
    expect(filtrosAParams(f).toString()).toBe(`desde=2026-11-01&curso=${UUID.curso}`);
  });

  it("es solo para el administrador", async () => {
    conSesion("instructor");
    expect((await exportarCertificados(pedido("/admin/certificados/exportar?formato=zip"))).status).toBe(403);
  });

  it("filtra por fecha, curso e instructor y exporta el reporte en Excel", async () => {
    conSesion("administrador");
    responder({ certificados: { data: [certificado("PED-2026-AAAA1111"), certificado("PED-2026-BBBB2222", { nota_final: 11 })], count: 2 }, cursos: { data: { titulo: "Excel Avanzado" } } });
    const r = await exportarCertificados(pedido(`/admin/certificados/exportar?formato=xlsx&desde=2026-11-01&hasta=2026-11-30&curso=${UUID.curso}&instructor=${UUID.instructor}`));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toMatch(/^attachment; filename="certificados-pedsar-\d{4}-\d{2}-\d{2}\.xlsx"$/);
    const filtros = entorno.servidor.de("certificados")[0].filtros;
    expect(filtros).toContainEqual(["gte", "fecha_emision", "2026-11-01"]);
    expect(filtros).toContainEqual(["lte", "fecha_emision", "2026-11-30"]);
    expect(filtros).toContainEqual(["eq", "inscripcion.curso.id", UUID.curso]);
    expect(filtros).toContainEqual(["eq", "inscripcion.curso.instructor_id", UUID.instructor]);

    const filas = leerXlsx(Buffer.from(await r.arrayBuffer())).hoja("Certificados");
    expect(filas[1][0]).toContain("Curso: Excel Avanzado");
    expect(filas[3].slice(0, 3)).toEqual(["Código", "Fecha de emisión", "Estudiante"]);
    expect(filas[4][0]).toBe("PED-2026-AAAA1111");
    expect(filas[4][8]).toBe("Aprobación");
    expect(filas[5][8]).toBe("Participación");
    expect(filas[4][10]).toBe("https://pedsar.test/verificar?codigo=PED-2026-AAAA1111");
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({ accion: "EXPORTAR_CERTIFICADOS", detalle: { formato: "xlsx", certificados: 2 } });
  });

  it("arma un ZIP con un PDF por certificado y el reporte", async () => {
    conSesion("administrador");
    responder({ certificados: { data: [certificado("PED-2026-AAAA1111"), certificado("PED-2026-BBBB2222", { estudiante_nombre: null })], count: 2 } });
    const r = await exportarCertificados(pedido("/admin/certificados/exportar?formato=zip"));
    expect(r.headers.get("content-type")).toBe("application/zip");
    const archivos = unzipSync(new Uint8Array(await r.arrayBuffer()));
    expect(Object.keys(archivos).sort()).toEqual(["certificados/PED-2026-AAAA1111.pdf", "certificados/PED-2026-BBBB2222.pdf", "reporte-certificados.xlsx"]);
    // El certificado sin nombre congelado usa el nombre actual del estudiante.
    const pdf = await leerPdf(archivos["certificados/PED-2026-BBBB2222.pdf"]);
    expect(pdf.texto).toContain("Ana Quispe Rojas");
    expect(entorno.servidor.de("certificados")[0].filtros).toContainEqual(["limit", MAX_CERTIFICADOS_ZIP]);
  });

  it("sin resultados responde 404 y con demasiados pide acotar el ZIP", async () => {
    conSesion("administrador");
    responder({ certificados: { data: [], count: 0 } });
    expect((await exportarCertificados(pedido("/admin/certificados/exportar?formato=xlsx"))).status).toBe(404);
    responder({ certificados: { data: [certificado("PED-2026-AAAA1111")], count: MAX_CERTIFICADOS_ZIP + 1 } });
    const r = await exportarCertificados(pedido("/admin/certificados/exportar?formato=zip"));
    expect(r.status).toBe(413);
    expect((await r.json()).error).toContain(`Hay ${MAX_CERTIFICADOS_ZIP + 1} certificados`);
  });
});
