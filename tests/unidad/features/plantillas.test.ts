import { describe, expect, it, vi } from "vitest";
import { listarPlantillas } from "@/features/academico/consultas-plantillas";
import { aEstructura, resumenEstructura } from "@/features/academico/plantillas-comun";
import { aplicarPlantilla, eliminarPlantilla, guardarPlantilla } from "@/features/academico/plantillas";
import { crearCursoDesdePlantilla } from "@/features/administracion/acciones";
import { conSesion, entorno, formulario, responder, UUID } from "../../apoyo/entorno";

vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));

const auditadas = () => entorno.admin.de("registro_actividad").map((c) => (c.valores as { accion: string }).accion);

const cursoConModulos = {
  id: UUID.curso,
  instructor_id: UUID.instructor,
  descripcion: "Excel para la oficina",
  nivel: "BASICO",
  duracion_horas: 24,
  precio: 150,
  cupo_maximo: 30,
  categoria_id: 3,
  requisitos_previos: null,
  imagen_url: null,
  modulos: [
    { titulo: "Fórmulas", orden: 2, contenidos: [{ titulo: "Guía", tipo: "PDF", url_archivo: "c/guia.pdf", orden: 1 }] },
    { titulo: "Introducción", orden: 1, contenidos: [] },
  ],
};

const estructura = [
  { titulo: "Introducción", descripcion: null, orden: 1, contenidos: [] },
  { titulo: "Fórmulas", descripcion: null, orden: 2, contenidos: [{ titulo: "Guía", tipo: "PDF", url_archivo: "c/guia.pdf", orden: 1, visible_en_temario: true }] },
];

describe("plantillas de cursos (HU-53)", () => {
  it("ordena módulos y contenidos y los renumera al guardar la estructura", () => {
    const e = aEstructura(cursoConModulos.modulos);
    expect(e).toEqual(estructura);
    expect(resumenEstructura(e)).toEqual({ modulos: 2, contenidos: 1 });
  });

  it("lista la biblioteca con autor, origen y resumen; tolera estructuras dañadas", async () => {
    responder({
      plantillas_curso: {
        data: [
          { id: 4, nombre: "Excel base", descripcion: null, autor_id: UUID.instructor, creado_en: "2026-11-29T10:00:00Z", estructura, autor: { nombres: "Luis", apellidos: "Ramos" }, curso: { titulo: "Excel" } },
          { id: 5, nombre: "Rota", descripcion: "x", autor_id: null, creado_en: "2026-11-28T10:00:00Z", estructura: { no: "lista" }, autor: null, curso: null },
        ],
      },
    });
    await expect(listarPlantillas()).resolves.toEqual([
      { id: 4, nombre: "Excel base", descripcion: null, autorId: UUID.instructor, autor: "Luis Ramos", cursoOrigen: "Excel", creadoEn: "2026-11-29T10:00:00Z", modulos: 2, contenidos: 1, titulosModulos: ["Introducción", "Fórmulas"] },
      { id: 5, nombre: "Rota", descripcion: "x", autorId: null, autor: "Usuario eliminado", cursoOrigen: null, creadoEn: "2026-11-28T10:00:00Z", modulos: 0, contenidos: 0, titulosModulos: [] },
    ]);
  });

  it("el instructor guarda como plantilla un curso a su cargo", async () => {
    conSesion("instructor");
    await expect(guardarPlantilla({}, formulario({ cursoId: UUID.curso, nombre: "Ex" }))).resolves.toEqual({ ok: false, mensaje: "El nombre debe tener al menos 3 caracteres" });

    responder({ cursos: { data: { ...cursoConModulos, instructor_id: UUID.otra } } });
    await expect(guardarPlantilla({}, formulario({ cursoId: UUID.curso, nombre: "Excel base" }))).resolves.toEqual({ ok: false, mensaje: "No puedes usar este curso" });

    responder({ cursos: { data: { ...cursoConModulos, modulos: [] } } });
    await expect(guardarPlantilla({}, formulario({ cursoId: UUID.curso, nombre: "Excel base" }))).resolves.toEqual({ ok: false, mensaje: "El curso aún no tiene módulos para guardar" });

    responder({ cursos: { data: cursoConModulos } });
    await expect(guardarPlantilla({}, formulario({ cursoId: UUID.curso, nombre: " Excel base ", descripcion: "" }))).resolves.toEqual({
      ok: true,
      mensaje: "Plantilla «Excel base» guardada con 2 módulos y 1 contenidos",
    });
    expect(entorno.servidor.de("plantillas_curso", "insert")[0].valores).toEqual({
      nombre: "Excel base",
      descripcion: null,
      autor_id: UUID.instructor,
      curso_origen_id: UUID.curso,
      datos: { descripcion: "Excel para la oficina", nivel: "BASICO", duracion_horas: 24, precio: 150, cupo_maximo: 30, categoria_id: 3, requisitos_previos: null, imagen_url: null },
      estructura,
    });
    expect(auditadas()).toEqual(["GUARDAR_PLANTILLA"]);

    // HU-52 · El administrador puede guardar cualquier curso con módulos como plantilla.
    conSesion("administrador");
    responder({ cursos: { data: { ...cursoConModulos, instructor_id: UUID.otra } } });
    await expect(guardarPlantilla({}, formulario({ cursoId: UUID.curso, nombre: "Excel corporativo" }))).resolves.toEqual({
      ok: true,
      mensaje: "Plantilla «Excel corporativo» guardada con 2 módulos y 1 contenidos",
    });
  });

  it("copia la plantilla solo a un curso propio y vacío", async () => {
    conSesion("instructor");
    const datos = { plantillaId: "4", cursoId: UUID.curso };
    const curso = { data: { id: UUID.curso, titulo: "Excel diciembre", instructor_id: UUID.instructor } };
    const plantilla = { data: { id: 4, nombre: "Excel base", estructura } };

    responder({ cursos: curso, modulos: { count: 3 }, plantillas_curso: plantilla });
    await expect(aplicarPlantilla({}, formulario(datos))).resolves.toEqual({ ok: false, mensaje: "El curso ya tiene módulos. Usa la plantilla en un curso vacío." });

    responder({ cursos: curso, modulos: { count: 0 }, plantillas_curso: { data: { id: 4, nombre: "Rota", estructura: { no: "lista" } } } });
    await expect(aplicarPlantilla({}, formulario(datos))).resolves.toEqual({ ok: false, mensaje: "La plantilla está dañada y no se puede usar" });

    responder({ cursos: curso, "modulos.select": { count: 0 }, "modulos.insert": [{ data: { id: 10 } }, { data: { id: 11 } }], plantillas_curso: plantilla });
    await expect(aplicarPlantilla({}, formulario(datos))).resolves.toEqual({ ok: true, mensaje: "Se copiaron 2 módulos y 1 contenidos a «Excel diciembre»" });
    expect(entorno.servidor.de("modulos", "insert").map((c) => c.valores)).toEqual([
      { curso_id: UUID.curso, titulo: "Introducción", descripcion: null, orden: 1 },
      { curso_id: UUID.curso, titulo: "Fórmulas", descripcion: null, orden: 2 },
    ]);
    expect(entorno.servidor.de("contenidos", "insert")[0].valores).toEqual([{ titulo: "Guía", tipo: "PDF", url_archivo: "c/guia.pdf", orden: 1, visible_en_temario: true, modulo_id: 11 }]);
    expect(auditadas()).toEqual(["APLICAR_PLANTILLA"]);

    // Si falla a mitad, lo avisa en lugar de dar por bueno el curso.
    responder({ cursos: curso, "modulos.select": { count: 0 }, "modulos.insert": { error: { message: "RLS" } }, plantillas_curso: plantilla });
    await expect(aplicarPlantilla({}, formulario(datos))).resolves.toEqual({ ok: false, mensaje: "La plantilla se aplicó solo en parte. Revisa los módulos del curso." });
  });

  it("solo el autor o el administrador eliminan una plantilla (RLS)", async () => {
    conSesion("instructor");
    responder({ plantillas_curso: { data: [] } });
    await expect(eliminarPlantilla(formulario({ id: "4" }))).resolves.toEqual({ ok: false, mensaje: "Solo el autor o el administrador pueden eliminar esta plantilla" });
    responder({ plantillas_curso: { data: [{ id: 4 }] } });
    await expect(eliminarPlantilla(formulario({ id: "4" }))).resolves.toEqual({ ok: true, mensaje: "Plantilla eliminada" });
    expect(auditadas()).toEqual(["ELIMINAR_PLANTILLA"]);
  });

  it("el administrador crea un curso en borrador desde la plantilla", async () => {
    conSesion("administrador");
    await expect(crearCursoDesdePlantilla({}, formulario({ plantillaId: "4", titulo: "Ex" }))).resolves.toEqual({ ok: false, mensaje: "El título debe tener al menos 5 caracteres" });

    const plantilla = { data: { id: 4, estructura, datos: { nivel: "BASICO", precio: 150, duracion_horas: 24, categoria_id: 9 } } };
    responder({
      plantillas_curso: plantilla,
      categorias: { data: null }, // la categoría ya no existe
      "cursos.select": { data: null }, // slug libre
      "cursos.insert": { data: { id: UUID.otra } },
      "modulos.insert": [{ data: { id: 20 } }, { data: { id: 21 } }],
    });
    await expect(crearCursoDesdePlantilla({}, formulario({ plantillaId: "4", titulo: "Excel para cohorte 2027" }))).resolves.toMatchObject({
      ok: true,
      mensaje: expect.stringContaining("Se creó «Excel para cohorte 2027» en borrador con 2 módulos y 1 contenidos"),
    });
    expect(entorno.servidor.de("cursos", "insert")[0].valores).toEqual({
      nivel: "BASICO",
      precio: 150,
      duracion_horas: 24,
      categoria_id: null,
      titulo: "Excel para cohorte 2027",
      slug: "excel-para-cohorte-2027",
      modalidad: "VIRTUAL",
      estado: "BORRADOR",
      destacado: false,
    });
    expect(auditadas()).toEqual(["CREAR_CURSO_DESDE_PLANTILLA"]);
  });
});
