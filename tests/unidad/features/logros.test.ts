import { describe, expect, it, vi } from "vitest";
import { cambiarVisibilidadRanking } from "@/features/logros/acciones";
import { insigniasDe, misPuntos, rankingSemanal, rankingVisible } from "@/features/logros/consultas";
import { INSIGNIAS, nombreSemana, PUNTOS } from "@/features/logros/insignias";
import { conSesion, entorno, formulario, responder, UUID } from "../../apoyo/entorno";

vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));

describe("puntos e insignias (HU-35)", () => {
  it("el catálogo describe las 5 insignias de la BD y el valor de cada logro", () => {
    expect(INSIGNIAS.map((i) => i.codigo)).toEqual(["PRIMERA_LECCION", "EVALUACION_PERFECTA", "PRIMER_CURSO", "ASISTENCIA_PERFECTA", "CINCO_CURSOS"]);
    expect(PUNTOS.map((p) => p.puntos)).toEqual([10, 20, 5, 5, 100]);
    expect(nombreSemana("2026-11-30")).toBe("30 de noviembre");
  });

  it("lee los puntos por curso y las insignias propias", async () => {
    responder({
      "rpc:mis_puntos": {
        data: [{ curso_id: UUID.curso, curso: "Excel", lecciones: 2, evaluaciones_aprobadas: 1, evaluaciones_rendidas: 2, asistencias: 1, certificado: true, puntos: 150 }],
      },
      insignias_obtenidas: { data: [{ codigo: "PRIMER_CURSO", obtenida_en: "2026-11-20T15:00:00Z" }] },
    });
    await expect(misPuntos()).resolves.toEqual([
      { cursoId: UUID.curso, curso: "Excel", lecciones: 2, aprobadas: 1, rendidas: 2, asistencias: 1, certificado: true, puntos: 150 },
    ]);
    const insignias = await insigniasDe(UUID.estudiante);
    expect(insignias.get("PRIMER_CURSO")).toBe("2026-11-20T15:00:00Z");
    expect(entorno.servidor.de("insignias_obtenidas")[0].filtros).toContainEqual(["eq", "estudiante_id", UUID.estudiante]);
  });

  it("sin datos devuelve listas vacías", async () => {
    responder({ "rpc:mis_puntos": { data: null }, insignias_obtenidas: { data: null } });
    await expect(misPuntos()).resolves.toEqual([]);
    expect((await insigniasDe(UUID.estudiante)).size).toBe(0);
  });
});

describe("ranking semanal (HU-36)", () => {
  it("pide el ranking global o el de un curso y devuelve la semana", async () => {
    responder({
      "rpc:ranking": { data: [{ semana: "2026-11-30", posicion: 1, nombre: "Ana Q.", puntos: 150, insignias: 4, propio: false }] },
    });
    await expect(rankingSemanal()).resolves.toEqual({ semana: "2026-11-30", filas: [{ posicion: 1, nombre: "Ana Q.", puntos: 150, insignias: 4, propio: false }] });
    expect(entorno.servidor.de("rpc:ranking")[0].valores).toEqual({ p_curso: null, p_limite: 20 });
    await rankingSemanal(UUID.curso, 10);
    expect(entorno.servidor.de("rpc:ranking")[1].valores).toEqual({ p_curso: UUID.curso, p_limite: 10 });
    responder({ "rpc:ranking": { data: [] } });
    await expect(rankingSemanal()).resolves.toEqual({ semana: null, filas: [] });
  });

  it("lee si el estudiante aparece (por defecto, sí)", async () => {
    responder({ perfiles: { data: { ranking_visible: false } } });
    await expect(rankingVisible(UUID.estudiante)).resolves.toBe(false);
    responder({ perfiles: { data: null } });
    await expect(rankingVisible(UUID.estudiante)).resolves.toBe(true);
  });

  it("el estudiante se oculta al instante o vuelve desde el lunes, y queda auditado", async () => {
    conSesion("estudiante");
    await expect(cambiarVisibilidadRanking(formulario({ visible: "false" }))).resolves.toEqual({ ok: true, mensaje: "Ya no apareces en el ranking" });
    expect(entorno.servidor.de("perfiles", "update")[0].valores).toEqual({ ranking_visible: false });
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({ accion: "VISIBILIDAD_RANKING", detalle: { visible: false } });
    await expect(cambiarVisibilidadRanking(formulario({ visible: "true" }))).resolves.toEqual({
      ok: true,
      mensaje: "Volverás a aparecer en el ranking desde la próxima actualización (lunes)",
    });
    responder({ perfiles: { error: { message: "x" } } });
    await expect(cambiarVisibilidadRanking(formulario({ visible: "true" }))).resolves.toEqual({ ok: false, mensaje: "No se pudo guardar la preferencia" });
  });
});
