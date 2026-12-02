import { describe, expect, it, vi } from "vitest";
import { reporteAExcel, reporteAPdf } from "@/features/administracion/exportar-reporte";
import { etiquetaMes, generarReporte, rangoPorDefecto } from "@/features/administracion/reportes";
import { cursosDestacadosYPopulares, listarCategorias, listarCursosPublicados, obtenerCursoPorSlug, recomendarCursos } from "@/features/catalogo/consultas";
import { leerPdf, leerXlsx } from "../../apoyo/archivos";
import { entorno, responder } from "../../apoyo/entorno";

describe("reporte general del administrador (RF-10 · HU-20)", () => {
  const inscripcion = (
    curso: string,
    estado: string,
    fecha: string,
    pago?: { monto: string; metodo: string; medio?: string; estado: string; fecha_pago?: string | null },
  ) => ({
    curso_id: curso,
    estado,
    fecha_inscripcion: fecha,
    pagos: pago ? [pago] : [],
  });
  const preparar = () =>
    responder({
      cursos: {
        data: [
          { id: "c1", titulo: "Excel", modalidad: "VIRTUAL", cupo_maximo: 30 },
          { id: "c2", titulo: "Power BI", modalidad: "PRESENCIAL", cupo_maximo: 20 },
          { id: "c3", titulo: "Sin inscritos", modalidad: "VIRTUAL", cupo_maximo: 10 },
        ],
      },
      inscripciones: {
        data: [
          inscripcion("c1", "CONFIRMADA", "2026-08-31T23:30:00-05:00", { monto: "180.00", metodo: "YAPE", estado: "APROBADO" }),
          inscripcion("c1", "CONFIRMADA", "2026-09-10T10:00:00-05:00", { monto: "144.00", metodo: "PLIN", estado: "APROBADO" }),
          inscripcion("c1", "PENDIENTE", "2026-09-11T10:00:00-05:00", { monto: "180.00", metodo: "YAPE", estado: "PENDIENTE" }),
          inscripcion("c2", "CONFIRMADA", "2026-09-12T10:00:00-05:00", { monto: "300.00", metodo: "YAPE", estado: "APROBADO" }),
        ],
      },
      perfiles: (c) =>
        c.columnas === "fecha_registro"
          ? { data: [{ fecha_registro: "2026-08-31T23:45:00-05:00" }, { fecha_registro: "2026-09-05T10:00:00-05:00" }, { fecha_registro: "2026-09-20T18:00:00-05:00" }] }
          : { count: c.filtros.length === 0 ? 50 : c.filtros.some((f) => f[1] === "rol" && f[2] === "instructor") ? 3 : 10 },
    });

  it("suma inscripciones e ingresos aprobados por curso, método y mes (hora de Perú)", async () => {
    preparar();
    const r = await generarReporte("2026-08-01", "2026-09-30");
    const ins = entorno.servidor.de("inscripciones")[0];
    expect(ins.filtros).toEqual([
      ["neq", "estado", "CANCELADA"],
      ["gte", "fecha_inscripcion", "2026-08-01T00:00:00-05:00"],
      ["lte", "fecha_inscripcion", "2026-09-30T23:59:59-05:00"],
    ]);
    expect(r.porCurso.map((f) => [f.titulo, f.inscritos, f.confirmados, f.ingresos])).toEqual([
      ["Excel", 3, 2, 324],
      ["Power BI", 1, 1, 300],
    ]);
    expect(r.porCurso[0].porMetodo).toEqual({ Yape: 180, Plin: 144 });
    expect(r.porMetodo).toEqual([
      { metodo: "Yape", monto: 480 },
      { metodo: "Plin", monto: 144 },
    ]);
    // 23:30 del 31 de agosto en Lima es agosto, aunque en UTC ya sea setiembre.
    expect(r.porMes).toEqual([
      { mes: "2026-08", usuariosNuevos: 1, inscritos: 1, confirmados: 1, ingresos: 180 },
      { mes: "2026-09", usuariosNuevos: 2, inscritos: 3, confirmados: 2, ingresos: 444 },
    ]);
    expect(r.totales).toEqual({ inscritos: 4, confirmados: 3, ingresos: 624 });
    expect(r.usuarios).toEqual({ registrados: 50, activos: 10, nuevos: 10, estudiantes: 10, instructores: 3 });
    expect(r.curso).toBeNull();
  });

  it("separa los ingresos aprobados por método de pago (Yape y Plin)", async () => {
    responder({
      cursos: { data: [{ id: "c1", titulo: "Excel", modalidad: "VIRTUAL", cupo_maximo: 30 }] },
      inscripciones: {
        data: [
          inscripcion("c1", "CONFIRMADA", "2026-09-10T10:00:00-05:00", { monto: "144.00", metodo: "PLIN", estado: "APROBADO" }),
          inscripcion("c1", "CONFIRMADA", "2026-09-11T10:00:00-05:00", { monto: "180.00", metodo: "YAPE", estado: "APROBADO" }),
          inscripcion("c1", "CONFIRMADA", "2026-09-12T10:00:00-05:00", { monto: "100.00", metodo: "YAPE", estado: "APROBADO" }),
        ],
      },
      perfiles: { count: 1 },
    });
    const r = await generarReporte("2026-09-01", "2026-09-30");
    expect(r.porCurso[0].porMetodo).toEqual({ Plin: 144, Yape: 280 });
    expect(r.porMetodo.map((m) => m.metodo)).toEqual(["Yape", "Plin"]);
  });

  it("imputa el ingreso mensual según fecha_pago en hora de Perú para coincidir con el panel principal", async () => {
    responder({
      cursos: { data: [{ id: "c1", titulo: "Excel", modalidad: "VIRTUAL", cupo_maximo: 30 }] },
      inscripciones: {
        data: [
          inscripcion("c1", "CONFIRMADA", "2026-08-31T22:00:00-05:00", {
            monto: "180.00",
            metodo: "YAPE",
            estado: "APROBADO",
            fecha_pago: "2026-09-01T09:15:00-05:00",
          }),
        ],
      },
      perfiles: { count: 1 },
    });
    const r = await generarReporte("2026-08-01", "2026-09-30");
    expect(r.porMes).toEqual([
      { mes: "2026-08", usuariosNuevos: 0, inscritos: 1, confirmados: 1, ingresos: 0 },
      { mes: "2026-09", usuariosNuevos: 0, inscritos: 0, confirmados: 0, ingresos: 180 },
    ]);
    expect(r.totales).toEqual({ inscritos: 1, confirmados: 1, ingresos: 180 });
  });

  it("filtrado por curso muestra el curso aunque no tenga inscripciones", async () => {
    responder({ cursos: { data: [{ id: "c3", titulo: "Sin inscritos", modalidad: "VIRTUAL", cupo_maximo: 10 }] }, inscripciones: { data: null }, perfiles: { count: null } });
    const r = await generarReporte("2026-01-01", "2026-01-31", "c3");
    expect(entorno.servidor.de("cursos")[0].filtros).toContainEqual(["eq", "id", "c3"]);
    expect(entorno.servidor.de("inscripciones")[0].filtros).toContainEqual(["eq", "curso_id", "c3"]);
    expect(r.curso).toBe("Sin inscritos");
    expect(r.porCurso).toHaveLength(1);
    expect(r.usuarios.registrados).toBe(0);
  });

  it("rango por defecto y nombre del mes", () => {
    expect(rangoPorDefecto("2026-10-01")).toEqual({ desde: "2026-01-01", hasta: "2026-10-01" });
    expect(etiquetaMes("2026-09")).toMatch(/set.*2026/);
  });

  it("exporta el reporte a Excel (4 hojas) y PDF", async () => {
    preparar();
    const r = await generarReporte("2026-08-01", "2026-09-30");
    const xlsx = leerXlsx(await reporteAExcel(r));
    expect(xlsx.hojas).toEqual(["Resumen", "Por curso", "Por método de pago", "Por mes"]);
    expect(xlsx.hoja("Por curso")[4].slice(0, 7)).toEqual(["Excel", "Virtual", "30", "3", "2", "0.1", "324"]);
    expect(xlsx.hoja("Por método de pago")[4]).toEqual(["Yape", "480", expect.stringMatching(/^0\.769/)]);

    const { texto } = await leerPdf(await reporteAPdf(r));
    for (const dato of ["Reporte de inscripciones e ingresos", "Inscripciones e ingresos por curso", "Power BI", "Ticket promedio"]) expect(texto).toContain(dato);
    expect(texto.replace(/ /g, " ")).toContain("S/ 624.00");
  });
});

describe("catálogo público (HU-05 · HU-06 · HU-33)", () => {
  const curso = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    slug: id,
    titulo: `Curso ${id}`,
    descripcion: null,
    imagen_url: null,
    nivel: "BASICO",
    modalidad: "VIRTUAL",
    precio: "100.00",
    duracion_horas: 10,
    cupo_maximo: 20,
    destacado: false,
    instructor_id: "ins-1",
    sesiones: [],
    categoria: { nombre: "Ofimática", slug: "ofimatica" },
    ...extra,
  });

  it("lista los publicados con instructor, cupo libre y próxima sesión", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-01T15:00:00Z") });
    responder({
      cursos: {
        data: [
          curso("excel", { precio: "180.00", descripcion: "Fórmulas y tablas dinámicas", sesiones: [{ fecha: "2026-09-20", hora_inicio: "19:00" }, { fecha: "2026-10-09", hora_inicio: "19:00" }, { fecha: "2026-10-05", hora_inicio: "09:00" }] }),
          curso("sst", { precio: "90.00", instructor_id: null, categoria: null }),
        ],
      },
      "rpc:instructores_publicos": { data: [{ id: "ins-1", nombres: "Luis", apellidos: "Ramos" }] },
      "rpc:cupos_disponibles": { data: [{ curso_id: "excel", cupo_disponible: 4 }] },
      "rpc:calificacion_cursos": { data: [{ curso_id: "excel", promedio: 4.5, cantidad: 2 }] },
      "rpc:horarios_publicos": { data: [{ curso_id: "excel", fecha: "2026-10-05", hora_inicio: "09:00" }] },
    });
    const [excel, sst] = await listarCursosPublicados({
      categorias: ["ofimatica"],
      niveles: ["BASICO"],
      modalidades: ["VIRTUAL"],
      precioMin: 50,
      precioMax: 200,
      duracionMax: 40,
      destacados: true,
    });
    // RNF-02 · Una sola consulta por lotes de cupos disponibles y de calificaciones.
    expect(entorno.servidor.de("rpc:cupos_disponibles")).toHaveLength(1);
    expect(entorno.servidor.de("rpc:cupos_disponibles")[0].valores).toEqual({ p_cursos: ["excel", "sst"] });
    expect(entorno.servidor.de("rpc:calificacion_cursos")).toHaveLength(1);
    expect(entorno.servidor.de("rpc:calificacion_cursos")[0].valores).toEqual({ p_ids: ["excel", "sst"] });
    expect(excel.calificacion).toEqual({ promedio: 4.5, cantidad: 2 });
    expect(sst.calificacion).toBeNull();
    expect(entorno.servidor.de("cursos")[0].columnas).toContain("categoria:categorias!inner(nombre, slug)");
    expect(entorno.servidor.de("cursos")[0].filtros).toEqual(
      expect.arrayContaining([
        ["eq", "estado", "PUBLICADO"],
        ["in", "categoria.slug", ["ofimatica"]],
        ["gte", "precio", 50],
        ["lte", "precio", 200],
        ["lte", "duracion_horas", 40],
        ["eq", "destacado", true],
      ]),
    );
    expect(entorno.servidor.de("rpc:instructores_publicos")[0].valores).toEqual({ p_ids: ["ins-1"] });
    expect(excel).toMatchObject({ precio: 180, instructor: "Luis Ramos", cupo_disponible: 4, proxima_sesion: { fecha: "2026-10-05", hora_inicio: "09:00" } });
    expect(sst).toMatchObject({ instructor: null, cupo_disponible: 20, proxima_sesion: null, categoria: null });
  });

  it("busca sin tildes por título, descripción, instructor o categoría, y ordena", async () => {
    const cursos = { data: [curso("a", { titulo: "Gestión pública", precio: "300" }), curso("b", { titulo: "Excel", precio: "100", sesiones: [{ fecha: "2999-01-01", hora_inicio: "08:00" }] }), curso("c", { titulo: "Power BI", precio: "200" })] };
    const conCatalogo = () => responder({ cursos, "rpc:horarios_publicos": { data: [{ curso_id: "b", fecha: "2999-01-01", hora_inicio: "08:00" }] }, "rpc:instructores_publicos": { data: [{ id: "ins-1", nombres: "Luis", apellidos: "Ramos" }] } });

    conCatalogo();
    expect((await listarCursosPublicados({ q: "GESTION" })).map((c) => c.slug)).toEqual(["a"]);
    expect(entorno.servidor.de("cursos")[0].columnas).toContain("categoria:categorias(nombre, slug)");
    conCatalogo();
    expect((await listarCursosPublicados({ q: "ramos" })).length).toBe(3);
    conCatalogo();
    expect((await listarCursosPublicados({ orden: "precio-asc" })).map((c) => c.slug)).toEqual(["b", "c", "a"]);
    conCatalogo();
    expect((await listarCursosPublicados({ orden: "precio-desc", limite: 2 })).map((c) => c.slug)).toEqual(["a", "c"]);
    conCatalogo();
    expect((await listarCursosPublicados({ orden: "inicio" }))[0].slug).toBe("b");

    responder({ cursos: { error: { message: "caído" } } });
    await expect(listarCursosPublicados()).rejects.toThrow("Catálogo: caído");
  });

  it("muestra el detalle de un curso publicado con módulos y sesiones en orden", async () => {
    responder({
      cursos: { data: curso("excel", { modulos: [{ id: 2, titulo: "B", orden: 2 }, { id: 1, titulo: "A", orden: 1 }], sesiones: [{ id: 2, fecha: "2026-10-09", hora_inicio: "19:00" }, { id: 1, fecha: "2026-10-02", hora_inicio: "19:00" }] }) },
      "rpc:cupo_disponible": { data: 0 },
      "rpc:instructores_publicos": { data: { nombres: "Luis", apellidos: "Ramos", especialidad: "Excel", avatar_url: null } },
      "rpc:calificacion_cursos": { data: [{ curso_id: "excel", promedio: 4, cantidad: 1 }] },
      "rpc:resenas_publicas": { data: [{ estrellas: 4, texto: "Muy práctico", autor: "Ana Q.", fecha: "2026-10-02T15:00:00Z" }] },
      "rpc:horarios_publicos": { data: [{ id: 2, curso_id: "excel", fecha: "2026-10-09", hora_inicio: "19:00" }, { id: 1, curso_id: "excel", fecha: "2026-10-02", hora_inicio: "19:00" }] },
      "rpc:temario_publico": {
        data: [
          { modulo_id: 2, modulo_titulo: "B", modulo_descripcion: null, modulo_orden: 2, contenido_id: null, contenido_titulo: null, contenido_orden: null },
          { modulo_id: 1, modulo_titulo: "A", modulo_descripcion: "Conceptos básicos", modulo_orden: 1, contenido_id: 12, contenido_titulo: "Tema 2", contenido_orden: 2 },
          { modulo_id: 1, modulo_titulo: "A", modulo_descripcion: "Conceptos básicos", modulo_orden: 1, contenido_id: 11, contenido_titulo: "Tema 1", contenido_orden: 1 },
        ],
      },
    });
    const detalle = await obtenerCursoPorSlug("excel");
    expect(detalle).toMatchObject({ calificacion: { promedio: 4, cantidad: 1 }, resenas: [{ estrellas: 4, texto: "Muy práctico", autor: "Ana Q.", fecha: "2026-10-02T15:00:00Z" }] });
    expect(entorno.servidor.de("rpc:resenas_publicas")[0].valores).toEqual({ p_curso: "excel", p_limite: 6 });
    expect(entorno.servidor.de("cursos")[0].filtros).toEqual([
      ["eq", "slug", "excel"],
      ["eq", "estado", "PUBLICADO"],
    ]);
    expect(detalle).toMatchObject({ precio: 100, cupo_disponible: 0, instructor: { especialidad: "Excel" } });
    expect(detalle!.modulos.map((m) => m.id)).toEqual([1, 2]);
    expect(detalle!.modulos[0]).toMatchObject({ descripcion: "Conceptos básicos" });
    expect(detalle!.modulos[0].contenidos.map((tema) => tema.id)).toEqual([11, 12]);
    expect(detalle!.modulos[1].contenidos).toEqual([]);
    expect(detalle!.modulos[0]).not.toHaveProperty("url_archivo");
    expect(detalle!.modulos[0].contenidos[0]).not.toHaveProperty("url_archivo");
    expect(detalle!.sesiones.map((s) => s.id)).toEqual([1, 2]);

    responder({ cursos: { data: curso("x", { instructor_id: null, modulos: null, sesiones: null }) } });
    await expect(obtenerCursoPorSlug("x")).resolves.toMatchObject({ instructor: null, cupo_disponible: 0, modulos: [], sesiones: [], calificacion: null, resenas: [] });
    responder();
    await expect(obtenerCursoPorSlug("no-existe")).resolves.toBeNull();
    responder({ cursos: { error: { message: "caído" } } });
    await expect(obtenerCursoPorSlug("x")).rejects.toThrow("Curso: caído");
  });

  it("mantiene los títulos de módulos si el temario detallado aún no está disponible", async () => {
    responder({
      cursos: { data: curso("excel", { modulos: [{ id: 1, titulo: "A", orden: 1 }] }) },
      "rpc:temario_publico": { error: { message: "función pendiente" } },
    });
    const detalle = await obtenerCursoPorSlug("excel");
    expect(detalle!.modulos).toEqual([{ id: 1, titulo: "A", orden: 1, descripcion: null, contenidos: [] }]);
  });

  it("lista las categorías activas con su categoría principal (HU-18)", async () => {
    responder({ categorias: { data: [{ id: 1, nombre: "Ofimática" }] } });
    await expect(listarCategorias()).resolves.toEqual([{ id: 1, nombre: "Ofimática" }]);
    expect(entorno.servidor.de("categorias")[0].columnas).toContain("padre_id");
    expect(entorno.servidor.de("categorias")[0].filtros).toEqual(expect.arrayContaining([["eq", "activa", true]]));
    responder();
    await expect(listarCategorias()).resolves.toEqual([]);
  });

  it("filtrar por la categoría principal incluye los cursos de sus subcategorías (HU-18)", async () => {
    responder({
      categorias: {
        data: [
          { id: 1, nombre: "Tecnología e Informática", slug: "tecnologia-informatica", descripcion: null, padre_id: null },
          { id: 2, nombre: "Programación", slug: "programacion", descripcion: null, padre_id: 1 },
          { id: 3, nombre: "Redes y servidores", slug: "redes-servidores", descripcion: null, padre_id: 1 },
          { id: 4, nombre: "Gestión", slug: "gestion", descripcion: null, padre_id: null },
        ],
      },
      cursos: { data: [] },
    });
    await listarCursosPublicados({ categorias: ["tecnologia-informatica"] });
    const filtro = entorno.servidor.de("cursos")[0].filtros.find((f) => f[0] === "in" && f[1] === "categoria.slug");
    expect((filtro?.[2] as string[]).sort()).toEqual(["programacion", "redes-servidores", "tecnologia-informatica"]);
  });

  it("recomienda cursos por afinidad de categoría o mismo instructor, destacados y cupo disponible (HU-25)", async () => {
    responder({
      cursos: {
        data: [
          curso("inscrito", { categoria: { nombre: "Ofimática", slug: "ofimatica" }, instructor_id: "ins-1" }),
          curso("afin", { categoria: { nombre: "Ofimática", slug: "ofimatica" }, instructor_id: "ins-2", destacado: false }),
          curso("mismo-instructor", { categoria: { nombre: "Diseño", slug: "diseno" }, instructor_id: "ins-1", destacado: false }),
          curso("destacado-otro", { categoria: { nombre: "Gestión", slug: "gestion" }, instructor_id: "ins-3", destacado: true }),
          curso("sin-cupo", { categoria: { nombre: "Ofimática", slug: "ofimatica" }, cupo_maximo: 0 }),
        ],
      },
      "rpc:calificacion_cursos": { data: [{ curso_id: "afin", promedio: 4.8, cantidad: 5 }] },
      "rpc:cupos_disponibles": { data: [{ curso_id: "sin-cupo", cupo_disponible: 0 }] },
      "rpc:horarios_publicos": { data: [] },
    });
    const recomendados = await recomendarCursos([
      {
        estado: "CONFIRMADA",
        curso: { id: "inscrito", instructor_id: "ins-1", categoria: { slug: "ofimatica" } },
        progreso: { porcentaje: 100 },
      },
    ]);
    expect(recomendados.map((c) => c.id)).toEqual(["afin", "mismo-instructor", "destacado-otro"]);
  });

  it("selecciona para el inicio los cursos más populares y destacados excluyendo el héroe (HU-45)", async () => {
    responder({
      cursos: {
        data: [
          curso("heroe", { destacado: true }),
          curso("nuevo-sin-alumnos", { destacado: false }),
          curso("popular", { destacado: false, cupo_maximo: 30 }),
          curso("destacado-extra", { destacado: true }),
          curso("mejor-nota", { destacado: false }),
        ],
      },
      "rpc:cupos_disponibles": {
        data: [
          { curso_id: "heroe", cupo_disponible: 29 },
          { curso_id: "nuevo-sin-alumnos", cupo_disponible: 20 },
          { curso_id: "popular", cupo_disponible: 12 }, // 18 inscritos
          { curso_id: "destacado-extra", cupo_disponible: 20 },
          { curso_id: "mejor-nota", cupo_disponible: 20 },
        ],
      },
      "rpc:calificacion_cursos": { data: [{ curso_id: "mejor-nota", promedio: 4.9, cantidad: 4 }] },
      "rpc:horarios_publicos": { data: [] },
    });
    const todos = await listarCursosPublicados();
    const seleccion = cursosDestacadosYPopulares(todos, "heroe", 3);
    expect(seleccion.map((c) => c.id)).toEqual(["popular", "destacado-extra", "mejor-nota"]);
  });
});
