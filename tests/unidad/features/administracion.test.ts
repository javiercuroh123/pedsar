import { describe, expect, it, vi } from "vitest";
import {
  alternarCategoria,
  alternarCupon,
  alternarUsuario,
  cambiarEstadoCurso,
  cambiarRol,
  cancelarRolTemporal,
  crearCupon,
  duplicarCurso,
  eliminarCategoria,
  editarUsuario,
  eliminarCurso,
  emitirCertificados,
  guardarCategoria,
  guardarCurso,
  invitarUsuario,
  observarPago,
  programarRolTemporal,
  resolverPago,
  resolverReembolso,
  verificarPagoEnCulqi,
} from "@/features/administracion/acciones";
import { conciliarPago, confirmarPago } from "@/features/matricula/confirmar-pago";
import { requireRol } from "@/lib/auth";
import { conSesion, entorno, formulario, Redireccion, responder, UUID } from "../../apoyo/entorno";

vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));
vi.mock("@/features/matricula/confirmar-pago", () => ({ confirmarPago: vi.fn(async () => "CONFIRMADO"), conciliarPago: vi.fn() }));
const pasarela = vi.hoisted(() => ({ reembolsar: vi.fn() }));
vi.mock("@/lib/pagos", async (original) => ({ ...(await original<typeof import("@/lib/pagos")>()), getPasarela: () => pasarela }));

const auditadas = () => entorno.admin.de("registro_actividad").map((c) => (c.valores as { accion: string }).accion);

describe("solo el administrador", () => {
  it("puede ejecutar las acciones de administración", async () => {
    conSesion("instructor");
    await expect(resolverPago(formulario({ inscripcionId: UUID.inscripcion, decision: "aprobar" }))).rejects.toEqual(new Redireccion("/instructor"));
    expect(requireRol).toHaveBeenCalledWith("administrador");
    expect(entorno.admin.consultas).toHaveLength(0);
  });
});

describe("cursos (HU-04 · HU-56 · HU-57)", () => {
  const curso = (extra: Record<string, string> = {}) =>
    // Los mismos campos que envía DialogoCurso (los vacíos llegan como "").
    formulario({ id: "", titulo: "Excel Avanzado", descripcion: "", categoriaId: "3", instructorId: UUID.instructor, nivel: "AVANZADO", modalidad: "VIRTUAL", precio: "180", cupo: "25", horas: "24", estado: "PUBLICADO", publicarEn: "", imagen: "", ...extra });

  it("valida los datos y evita que un curso sea prerrequisito de sí mismo (RF-04)", async () => {
    conSesion("administrador");
    await expect(guardarCurso({}, curso({ cupo: "0" }))).resolves.toEqual({ ok: false, mensaje: "El cupo debe ser al menos 1" });
    await expect(guardarCurso({}, curso({ imagen: "portada.png" }))).resolves.toEqual({ ok: false, mensaje: "La imagen debe ser una URL" });
    // La empresa dicta solo cursos virtuales.
    await expect(guardarCurso({}, curso({ modalidad: "PRESENCIAL" }))).resolves.toEqual({ ok: false, mensaje: "Los cursos se dictan solo en modalidad virtual" });
    await expect(guardarCurso({}, curso({ id: UUID.curso, prerrequisitoCursoId: UUID.curso }))).resolves.toEqual({
      ok: false,
      mensaje: "Un curso no puede ser prerrequisito de sí mismo",
    });
  });

  it("crea el curso con un slug único y la publicación programada en hora de Perú", async () => {
    conSesion("administrador");
    responder({ "cursos.select": [{ data: { id: "otro" } }, { data: null }] });
    await expect(guardarCurso({}, curso({ destacado: "on", publicarEn: "2026-10-05T08:00" }))).resolves.toEqual({ ok: true, mensaje: "Curso creado" });
    expect(entorno.servidor.de("cursos", "select").map((c) => c.filtros[0])).toEqual([
      ["eq", "slug", "excel-avanzado"],
      ["eq", "slug", "excel-avanzado-2"],
    ]);
    expect(entorno.servidor.de("cursos", "insert")[0].valores).toMatchObject({
      slug: "excel-avanzado-2",
      categoria_id: 3,
      precio: 180,
      cupo_maximo: 25,
      destacado: true,
      publicar_en: "2026-10-05T13:00:00.000Z",
      imagen_url: null,
    });
    expect(auditadas()).toEqual(["CREAR_CURSO"]);
  });

  it("mantiene el curso en BORRADOR si la fecha de publicación programada es futura (HU-57)", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-01T12:00:00Z") });
    conSesion("administrador");
    responder({ "cursos.select": { data: null } });
    await expect(guardarCurso({}, curso({ estado: "PUBLICADO", publicarEn: "2026-10-05T08:00" }))).resolves.toEqual({ ok: true, mensaje: "Curso creado" });
    expect(entorno.servidor.de("cursos", "insert")[0].valores).toMatchObject({
      estado: "BORRADOR",
      publicar_en: "2026-10-05T13:00:00.000Z",
    });
    vi.useRealTimers();
  });

  it("edita sin cambiar el slug e informa los errores", async () => {
    conSesion("administrador");
    responder({ "cursos.update": [{}, { error: { message: "violación de check" } }] });
    await expect(guardarCurso({}, curso({ id: UUID.curso, categoriaId: "" }))).resolves.toEqual({ ok: true, mensaje: "Curso actualizado" });
    const edicion = entorno.servidor.de("cursos", "update")[0];
    expect(edicion.valores).not.toHaveProperty("slug");
    expect(edicion.valores).toMatchObject({ categoria_id: null, destacado: false, publicar_en: null });
    expect(edicion.filtros).toContainEqual(["eq", "id", UUID.curso]);
    await expect(guardarCurso({}, curso({ id: UUID.curso }))).resolves.toEqual({ ok: false, mensaje: "No se pudo guardar: violación de check" });
  });

  it("publica, despublica y elimina solo cursos sin inscripciones", async () => {
    conSesion("administrador");
    responder({ "cursos.delete": [{ error: { code: "23503", message: "fk" } }, {}] });
    await cambiarEstadoCurso(formulario({ id: UUID.curso, estado: "PUBLICADO" }));
    await cambiarEstadoCurso(formulario({ id: UUID.curso, estado: "DESPUBLICADO" }));
    await expect(eliminarCurso(formulario({ id: UUID.curso }))).resolves.toEqual({ ok: false, mensaje: "El curso tiene inscripciones; despublícalo en lugar de eliminarlo." });
    await expect(eliminarCurso(formulario({ id: UUID.curso }))).resolves.toEqual({ ok: true, mensaje: "Curso eliminado" });
    expect(auditadas()).toEqual(["PUBLICAR_CURSO", "DESPUBLICAR_CURSO", "ELIMINAR_CURSO"]);
  });

  it("HU-54 · duplica el curso como borrador, con sus módulos y, si se pide, sus contenidos", async () => {
    conSesion("administrador");
    const original = {
      titulo: "Excel",
      precio: 180,
      cupo_maximo: 30,
      modulos: [
        { id: 2, titulo: "Tablas", orden: 2, contenidos: [] },
        { id: 1, titulo: "Fórmulas", orden: 1, contenidos: [{ titulo: "Clase 1", tipo: "VIDEO", url_archivo: "curso/clase1.mp4", orden: 1 }, { titulo: "Guía", tipo: "PDF", url_archivo: "curso/guia.pdf", orden: 2 }] },
      ],
    };
    const conModulos = () => ({
      "cursos.select": [{ data: original }, { data: null }],
      "cursos.insert": { data: { id: UUID.otra } },
      "modulos.insert": [{ data: { id: 11 } }, { data: { id: 12 } }],
    });

    responder(conModulos());
    await expect(duplicarCurso({}, formulario({ id: UUID.curso, contenidos: "on" }))).resolves.toEqual({
      ok: true,
      mensaje: "Se creó «Excel (copia)» en borrador con 2 módulos y 2 contenidos",
    });
    expect(entorno.servidor.de("cursos", "insert")[0].valores).toEqual({ titulo: "Excel (copia)", precio: 180, cupo_maximo: 30, slug: "excel-copia", estado: "BORRADOR", destacado: false });
    // Los módulos se copian en su orden, sin el id original.
    expect(entorno.servidor.de("modulos", "insert").map((c) => c.valores)).toEqual([
      { titulo: "Fórmulas", orden: 1, curso_id: UUID.otra },
      { titulo: "Tablas", orden: 2, curso_id: UUID.otra },
    ]);
    expect(entorno.servidor.de("contenidos", "insert")[0].valores).toEqual([
      { titulo: "Clase 1", tipo: "VIDEO", url_archivo: "curso/clase1.mp4", orden: 1, modulo_id: 11 },
      { titulo: "Guía", tipo: "PDF", url_archivo: "curso/guia.pdf", orden: 2, modulo_id: 11 },
    ]);
    expect(auditadas()).toEqual(["DUPLICAR_CURSO"]);

    // Sin la casilla: solo la estructura.
    responder(conModulos());
    await expect(duplicarCurso({}, formulario({ id: UUID.curso }))).resolves.toMatchObject({ ok: true, mensaje: "Se creó «Excel (copia)» en borrador con 2 módulos, sin contenidos" });
    expect(entorno.servidor.de("contenidos", "insert")).toHaveLength(0);

    responder({ "cursos.select": [{ data: original }, { data: null }], "cursos.insert": { error: { message: "x" } } });
    await expect(duplicarCurso({}, formulario({ id: UUID.curso }))).resolves.toEqual({ ok: false, mensaje: "No se pudo duplicar el curso" });

    responder();
    await expect(duplicarCurso({}, formulario({ id: UUID.curso }))).resolves.toEqual({ ok: false, mensaje: "El curso no existe" });
    expect(entorno.servidor.de("cursos", "insert")).toHaveLength(0);
  });
});

describe("categorías (HU-18)", () => {
  it("guarda con slug, subcategoría, estado activo/inactivo, informa nombres repetidos y elimina", async () => {
    conSesion("administrador");
    responder({ "categorias.insert": [{}, { error: { code: "23505", message: "dup" } }], "categorias.update": [{ error: { message: "x" } }, {}] });
    await expect(guardarCategoria({}, formulario({ id: "", nombre: "Seguridad y Salud", descripcion: "" }))).resolves.toEqual({ ok: true, mensaje: "Categoría guardada" });
    expect(entorno.servidor.de("categorias", "insert")[0].valores).toEqual({ nombre: "Seguridad y Salud", slug: "seguridad-y-salud", descripcion: null });
    await expect(guardarCategoria({}, formulario({ id: "", nombre: "Seguridad y Salud" }))).resolves.toEqual({ ok: false, mensaje: "Ya existe una categoría con ese nombre" });
    await expect(guardarCategoria({}, formulario({ id: "4", nombre: "Ofimática" }))).resolves.toEqual({ ok: false, mensaje: "x" });
    await expect(guardarCategoria({}, formulario({ id: "4", nombre: "Ofimática", padreId: "4" }))).resolves.toEqual({
      ok: false,
      mensaje: "Una categoría no puede ser subcategoría de sí misma",
    });
    await expect(guardarCategoria({}, formulario({ id: "", nombre: "TI" }))).resolves.toEqual({ ok: false, mensaje: "Escribe el nombre" });
    await alternarCategoria(formulario({ id: "4", activa: "false" }));
    expect(entorno.servidor.de("categorias", "update")[1].valores).toEqual({ activa: false });
    await eliminarCategoria(formulario({ id: "4" }));
    expect(entorno.servidor.de("categorias", "delete")[0].filtros).toContainEqual(["eq", "id", 4]);
  });
});

describe("validación de pagos (CU «Validar comprobantes»)", () => {
  const inscripcion = (estado = "PENDIENTE", extra = {}) => ({
    data: {
      id: UUID.inscripcion,
      codigo: "MAT-AB12CD34",
      estado,
      estudiante_id: UUID.estudiante,
      estudiante: { nombres: "Ana", correo: "ana@pedsar.test" },
      curso: { titulo: "Excel", slug: "excel" },
      pagos: [{ id: UUID.pago, estado: "PENDIENTE", numero_operacion: "00123456" }],
      ...extra,
    },
  });

  it("confirmar delega en confirmarPago, con el administrador como responsable", async () => {
    conSesion("administrador");
    responder({}, { "inscripciones.select": inscripcion() });
    await resolverPago(formulario({ inscripcionId: UUID.inscripcion, decision: "aprobar" }));
    expect(confirmarPago).toHaveBeenCalledWith(UUID.pago, { actor: UUID.admin });
    expect(entorno.admin.de("pagos", "update")).toHaveLength(0);
    expect(entorno.admin.de("inscripciones", "update")).toHaveLength(0);
  });

  it("rechazar cancela la matrícula y libera el cupo", async () => {
    conSesion("administrador");
    responder({}, { "inscripciones.select": inscripcion() });
    await resolverPago(formulario({ inscripcionId: UUID.inscripcion, decision: "rechazar" }));
    expect(entorno.admin.de("pagos", "update")[0].valores).toEqual({ estado: "RECHAZADO", fecha_pago: null });
    expect(entorno.admin.de("inscripciones", "update")[0].valores).toEqual({ estado: "CANCELADA" });
    expect(entorno.admin.de("notificaciones")[0].valores).toMatchObject({ enlace: "/estudiante/pagos" });
    expect(auditadas()).toEqual(["RECHAZAR_PAGO"]);
    expect(entorno.tareas).toHaveLength(1);
  });

  it("no resuelve dos veces la misma inscripción (ni duplica correos)", async () => {
    conSesion("administrador");
    responder({}, { "inscripciones.select": inscripcion("CONFIRMADA") });
    await resolverPago(formulario({ inscripcionId: UUID.inscripcion, decision: "aprobar" }));
    expect(entorno.admin.de("pagos")).toHaveLength(0);
    expect(confirmarPago).not.toHaveBeenCalled();
    expect(entorno.tareas).toHaveLength(0);
  });

  it("observar devuelve el pago para corregir y renueva el plazo de 48 h", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-01T15:00:00Z") });
    conSesion("administrador");
    responder({}, { "inscripciones.select": inscripcion() });
    await expect(observarPago({}, formulario({ inscripcionId: UUID.inscripcion, motivo: "La captura no muestra el N.º de operación" }))).resolves.toEqual({
      ok: true,
      mensaje: "Pago devuelto al estudiante para corrección",
    });
    expect(entorno.admin.de("pagos", "update")[0].valores).toEqual({ observacion: "La captura no muestra el N.º de operación", numero_operacion: null, voucher_ruta: null, reportado_en: null });
    expect(entorno.admin.de("inscripciones", "update")[0].valores).toEqual({ vence_en: "2026-10-03T15:00:00.000Z" });
    expect(entorno.admin.de("notificaciones")[0].valores).toMatchObject({ mensaje: expect.stringContaining("La captura no muestra el N.º de operación") });
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({ accion: "OBSERVAR_PAGO", detalle: { numero_operacion: "00123456" } });
    expect(entorno.tareas).toHaveLength(1);
  });

  it("no observa sin motivo, ni pagos que ya no están pendientes", async () => {
    conSesion("administrador");
    await expect(observarPago({}, formulario({ inscripcionId: UUID.inscripcion, motivo: "no" }))).resolves.toEqual({ ok: false, mensaje: "Indica qué debe corregir el estudiante" });
    responder({}, { "inscripciones.select": inscripcion("CANCELADA") });
    await expect(observarPago({}, formulario({ inscripcionId: UUID.inscripcion, motivo: "Captura borrosa" }))).resolves.toEqual({ ok: false, mensaje: "El pago ya no está pendiente" });
    responder({}, { "inscripciones.select": inscripcion(), "pagos.update": { error: { message: "fallo" } } });
    await expect(observarPago({}, formulario({ inscripcionId: UUID.inscripcion, motivo: "Captura borrosa" }))).resolves.toEqual({ ok: false, mensaje: "fallo" });
    expect(entorno.admin.de("inscripciones", "update")).toHaveLength(0);
  });
});

describe("reembolsos (HU-31 · HU-50)", () => {
  const reembolso = (estado = "SOLICITADO", pago: Record<string, unknown> = {}) => ({
    data: {
      id: 9,
      estado,
      motivo: "No puedo asistir",
      // Lo que pidió el estudiante no manda: se devuelve lo que pagó.
      monto: 500,
      pago: { id: UUID.pago, inscripcion_id: UUID.inscripcion, metodo: "YAPE", monto: 144, estado: "APROBADO", referencia_pasarela: null, inscripcion: { estudiante_id: UUID.estudiante }, ...pago },
    },
  });
  const CULQI = { metodo: "CULQI", referencia_pasarela: "chr_1" };
  const TOMADA = { data: { id: 9 } };
  const avisosAdmin = () => entorno.admin.de("notificaciones").flatMap((c) => [c.valores].flat()) as { usuario_id: string; mensaje: string }[];

  it("aprobar un pago directo mantiene el dinero pendiente hasta confirmar la devolución", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso(), "reembolsos.update": TOMADA });
    await expect(resolverReembolso(formulario({ id: "9", decision: "aprobar" }))).resolves.toMatchObject({ ok: true });
    expect(entorno.admin.de("reembolsos", "update")[0]).toMatchObject({ valores: { estado: "APROBADO" }, filtros: expect.arrayContaining([["eq", "id", 9], ["eq", "estado", "SOLICITADO"]]) });
    expect(pasarela.reembolsar).not.toHaveBeenCalled();
    expect(entorno.admin.de("pagos", "update")).toHaveLength(0);
    expect(entorno.admin.de("inscripciones", "update")).toHaveLength(0);
    expect(entorno.admin.de("notificaciones")[0].valores).toMatchObject({ mensaje: "Tu solicitud de reembolso fue aprobada." });
    expect(auditadas()).toEqual(["APROBAR_REEMBOLSO"]);
  });

  it("un cargo de Culqi (tarjeta o Yape) se devuelve en la pasarela por lo que se pagó", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso("SOLICITADO", CULQI), "reembolsos.update": TOMADA });
    pasarela.reembolsar.mockResolvedValueOnce({ aprobado: true, referencia: "ref_1", mensaje: "ok", respuesta: {} });
    await expect(resolverReembolso(formulario({ id: "9", decision: "aprobar" }))).resolves.toMatchObject({ ok: true });
    expect(pasarela.reembolsar).toHaveBeenCalledWith("chr_1", 144, "No puedo asistir");
    expect(entorno.admin.de("rpc:finalizar_reembolso")[0].valores).toEqual({ p_reembolso: 9, p_actor: UUID.admin });
  });

  it.each([
    ["Culqi lo rechaza", () => pasarela.reembolsar.mockResolvedValueOnce({ aprobado: false, referencia: null, mensaje: "Monto inválido", respuesta: {} })],
    ["Culqi no responde", () => pasarela.reembolsar.mockRejectedValueOnce(new Error("No pudimos conectar con la pasarela de pagos"))],
  ])("si %s, queda aprobado para reintentar o devolver a mano, y se avisa", async (_, preparar) => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso("SOLICITADO", CULQI), "reembolsos.update": TOMADA, perfiles: { data: [{ id: UUID.admin }] } });
    preparar();
    await expect(resolverReembolso(formulario({ id: "9", decision: "aprobar" }))).resolves.toMatchObject({ ok: false, mensaje: expect.stringContaining("Culqi no procesó") });
    expect(entorno.admin.de("reembolsos", "update")).toHaveLength(1);
    expect(entorno.admin.de("pagos", "update")).toHaveLength(0);
    expect(entorno.admin.de("inscripciones", "update")).toHaveLength(0);
    expect(avisosAdmin()).toContainEqual(expect.objectContaining({ usuario_id: UUID.admin, mensaje: expect.stringContaining("no se pudo procesar") }));
    expect(auditadas()).toContain("REEMBOLSO_FALLIDO");
  });

  it("una solicitud ya atendida no se procesa dos veces", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso("SOLICITADO", CULQI), "reembolsos.update": { data: null } });
    await expect(resolverReembolso(formulario({ id: "9", decision: "aprobar" }))).resolves.toEqual({ ok: false, mensaje: "Esta solicitud ya fue atendida" });
    expect(pasarela.reembolsar).not.toHaveBeenCalled();
    expect(entorno.admin.de("pagos")).toHaveLength(0);
  });

  it("un reembolso aprobado que falló en Culqi se puede reintentar", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso("APROBADO", CULQI), "reembolsos.update": TOMADA });
    pasarela.reembolsar.mockResolvedValueOnce({ aprobado: true, referencia: "ref_2", mensaje: "ok", respuesta: {} });
    await expect(resolverReembolso(formulario({ id: "9", decision: "reintentar" }))).resolves.toMatchObject({ ok: true });
    expect(entorno.admin.de("rpc:finalizar_reembolso")[0].valores).toEqual({ p_reembolso: 9, p_actor: UUID.admin });
  });

  it("o marcarse como devuelto a mano (por ejemplo desde CulqiPanel)", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso("APROBADO", CULQI), "reembolsos.update": TOMADA });
    await expect(resolverReembolso(formulario({ id: "9", decision: "manual" }))).resolves.toMatchObject({ ok: true });
    expect(pasarela.reembolsar).not.toHaveBeenCalled();
    expect(entorno.admin.de("rpc:finalizar_reembolso")[0].valores).toEqual({ p_reembolso: 9, p_actor: UUID.admin });
    expect(entorno.admin.de("inscripciones", "update")).toHaveLength(0);
    expect(auditadas()).toEqual(["REEMBOLSO_MANUAL"]);
  });

  it("permite confirmar entregas de solicitudes que quedaron atascadas en el flujo anterior", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso("APROBADO", { estado: "REEMBOLSADO" }) });
    await expect(resolverReembolso(formulario({ id: "9", decision: "manual" }))).resolves.toMatchObject({ ok: true });
    expect(entorno.admin.de("rpc:finalizar_reembolso")).toHaveLength(1);
    expect(pasarela.reembolsar).not.toHaveBeenCalled();
  });

  it("no informa una devolución registrada si falla el cierre en la BD", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso("APROBADO"), "rpc:finalizar_reembolso": { error: { message: "fallo" } } });
    await expect(resolverReembolso(formulario({ id: "9", decision: "manual" }))).resolves.toMatchObject({ ok: false, mensaje: expect.stringContaining("sin repetir la transferencia") });
    expect(auditadas()).not.toContain("REEMBOLSO_MANUAL");
  });

  it("reintentar o marcar a mano solo valen para reembolsos aprobados", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso("SOLICITADO", CULQI) });
    await expect(resolverReembolso(formulario({ id: "9", decision: "manual" }))).resolves.toEqual({ ok: false, mensaje: "Esta solicitud ya fue atendida" });
    expect(entorno.admin.de("pagos")).toHaveLength(0);
  });

  it("rechazar solo cambia la solicitud; una inexistente no hace nada", async () => {
    conSesion("administrador");
    responder({}, { "reembolsos.select": reembolso(), "reembolsos.update": TOMADA });
    await expect(resolverReembolso(formulario({ id: "9", decision: "rechazar" }))).resolves.toMatchObject({ ok: true });
    expect(entorno.admin.de("reembolsos", "update")[0]).toMatchObject({ valores: { estado: "RECHAZADO" }, filtros: expect.arrayContaining([["eq", "estado", "SOLICITADO"]]) });
    expect(entorno.admin.de("pagos")).toHaveLength(0);
    expect(entorno.admin.de("notificaciones")[0].valores).toMatchObject({ mensaje: "Tu solicitud de reembolso fue rechazada." });
    responder();
    await expect(resolverReembolso(formulario({ id: "9", decision: "aprobar" }))).resolves.toEqual({ ok: false, mensaje: "No encontramos la solicitud" });
    expect(entorno.admin.de("reembolsos", "update")).toHaveLength(0);
  });
});

describe("verificar en Culqi un pago en línea cuyo aviso no llegó", () => {
  it("concilia con la API y explica el resultado", async () => {
    conSesion("administrador");
    vi.mocked(conciliarPago).mockResolvedValueOnce("CONFIRMADO");
    await expect(verificarPagoEnCulqi(formulario({ pagoId: UUID.pago }))).resolves.toEqual({ ok: true, mensaje: "Pago verificado en Culqi: la matrícula quedó confirmada." });
    expect(conciliarPago).toHaveBeenCalledWith(UUID.pago, UUID.admin);

    vi.mocked(conciliarPago).mockResolvedValueOnce("NO_PAGADO");
    await expect(verificarPagoEnCulqi(formulario({ pagoId: UUID.pago }))).resolves.toEqual({ ok: false, mensaje: "Culqi aún no registra este pago." });

    vi.mocked(conciliarPago).mockRejectedValueOnce(new Error("No pudimos conectar con la pasarela de pagos"));
    await expect(verificarPagoEnCulqi(formulario({ pagoId: UUID.pago }))).resolves.toEqual({ ok: false, mensaje: "No pudimos conectar con la pasarela de pagos" });
  });

  it("solo el administrador", async () => {
    conSesion("estudiante");
    await expect(verificarPagoEnCulqi(formulario({ pagoId: UUID.pago }))).rejects.toBeInstanceOf(Redireccion);
    expect(conciliarPago).not.toHaveBeenCalled();
  });
});

describe("cupones (HU-32)", () => {
  it("crea cupones válidos y únicos, y los activa o desactiva", async () => {
    conSesion("administrador");
    responder({ "cupones.insert": [{ data: { id: 7 } }, { error: { code: "23505", message: "dup" } }, { error: { message: "otro" } }] });
    const cupon = { codigo: " promo20 ", porcentaje: "20", vigencia: "2026-12-31", usos: "" };
    await expect(crearCupon({}, formulario(cupon))).resolves.toEqual({ ok: true, mensaje: "Cupón PROMO20 creado para todos los cursos" });
    expect(entorno.servidor.de("cupon_cursos", "insert")).toHaveLength(0);
    expect(entorno.servidor.de("cupones", "insert")[0].valores).toEqual({ codigo: "PROMO20", porcentaje_descuento: 20, fecha_vigencia: "2026-12-31", usos_maximos: null });
    await expect(crearCupon({}, formulario(cupon))).resolves.toEqual({ ok: false, mensaje: "Ese código ya existe" });
    await expect(crearCupon({}, formulario(cupon))).resolves.toEqual({ ok: false, mensaje: "otro" });
    await expect(crearCupon({}, formulario({ ...cupon, codigo: "a b" }))).resolves.toMatchObject({ ok: false, mensaje: expect.stringMatching(/4 a 20/) });
    await alternarCupon(formulario({ id: "7", activo: "false" }));
    expect(entorno.servidor.de("cupones", "update")[0]).toMatchObject({ valores: { activo: false }, filtros: [["eq", "id", 7]] });
  });

  it("HU-32 · asigna el cupón a cursos específicos y no lo deja suelto si eso falla", async () => {
    conSesion("administrador");
    const cupon = { codigo: "EXCEL10", porcentaje: "10", vigencia: "2026-12-31", usos: "5", cursos: [UUID.curso, UUID.otra, UUID.curso] };
    responder({ "cupones.insert": { data: { id: 9 } } });
    await expect(crearCupon({}, formulario(cupon))).resolves.toEqual({ ok: true, mensaje: "Cupón EXCEL10 creado para 2 cursos" });
    expect(entorno.servidor.de("cupon_cursos", "insert")[0].valores).toEqual([
      { cupon_id: 9, curso_id: UUID.curso },
      { cupon_id: 9, curso_id: UUID.otra },
    ]);

    responder({ "cupones.insert": { data: { id: 9 } }, "cupon_cursos.insert": { error: { message: "rls" } } });
    await expect(crearCupon({}, formulario(cupon))).resolves.toEqual({ ok: false, mensaje: "No se pudieron asignar los cursos al cupón" });
    expect(entorno.servidor.de("cupones", "delete")[0].filtros).toEqual([["eq", "id", 9]]);

    await expect(crearCupon({}, formulario({ ...cupon, cursos: ["x"] }))).resolves.toEqual({ ok: false, mensaje: "Curso no válido" });
  });
});

describe("emisión de certificados (HU-11)", () => {
  const ID_2 = "88888888-8888-4888-8888-888888888888";
  const fila = (id: string, nombres: string) => ({
    id,
    estudiante_id: UUID.estudiante,
    estudiante: { nombres, apellidos: "Quispe", correo: `${nombres.toLowerCase()}@pedsar.test` },
    curso: { titulo: "Excel", duracion_horas: 24, instructor: { nombres: "Luis", apellidos: "Ramos" } },
  });
  const resultado = (id: string, nota: number, asistencia: number) => ({
    inscripcion_id: id,
    evaluaciones: 2,
    rendidas: 2,
    nota_final: nota,
    sesiones: 4,
    presentes: 3,
    asistencia,
    contenidos: 0,
    completados: 0,
    progreso: null,
  });
  const preparar = () =>
    responder({
      "inscripciones.select": { data: [fila(UUID.inscripcion, "Ana"), fila(ID_2, "Beto")] },
      "rpc:resultado_academico": { data: [resultado(UUID.inscripcion, 15.5, 100), resultado(ID_2, 11, 50)] },
    });

  it("pide seleccionar estudiantes", async () => {
    conSesion("administrador");
    await expect(emitirCertificados(formulario({}))).resolves.toEqual({ ok: false, mensaje: "Selecciona al menos un estudiante" });
  });

  it("emite solo a quien cumple los requisitos y congela sus datos", async () => {
    conSesion("administrador");
    preparar();
    const r = await emitirCertificados(formulario({ inscripcion: [UUID.inscripcion, ID_2] }));
    expect(entorno.servidor.de("inscripciones")[0].filtros).toEqual([
      ["in", "id", [UUID.inscripcion, ID_2]],
      ["eq", "estado", "CONFIRMADA"],
    ]);
    const emitidos = entorno.servidor.de("certificados", "insert");
    expect(emitidos).toHaveLength(1);
    expect(emitidos[0].valores).toEqual({
      inscripcion_id: UUID.inscripcion,
      codigo_unico: expect.stringMatching(/^PED-\d{4}-[A-Z2-9]{8}$/),
      estudiante_nombre: "Ana Quispe",
      curso_titulo: "Excel",
      duracion_horas: 24,
      instructor_nombre: "Luis Ramos",
      nota_final: 15.5,
      asistencia: 100,
      motivo_excepcion: null,
    });
    expect(r.ok).toBe(true);
    expect(r.mensaje).toBe(
      "1 certificado(s) emitido(s). 1 sin emitir por no cumplir los requisitos — Beto Quispe: Nota final 11.0/20 (mínimo 13); Asistencia 50 % (mínimo 75 %)",
    );
    expect(auditadas()).toEqual(["EMITIR_CERTIFICADO"]);
    expect(entorno.admin.de("notificaciones")).toHaveLength(1);
    expect(entorno.tareas).toHaveLength(1);
  });

  it("con un motivo, emite como excepción y lo deja en el certificado y la auditoría", async () => {
    conSesion("administrador");
    preparar();
    const motivo = "Faltas justificadas por descanso médico";
    const r = await emitirCertificados(formulario({ inscripcion: [UUID.inscripcion, ID_2], motivo }));
    expect(r).toEqual({ ok: true, mensaje: "2 certificado(s) emitido(s) (1 como excepción)" });
    expect((entorno.servidor.de("certificados", "insert")[1].valores as { motivo_excepcion: string }).motivo_excepcion).toBe(motivo);
    expect(auditadas()).toEqual(["EMITIR_CERTIFICADO", "EMITIR_CERTIFICADO_EXCEPCION"]);
    expect(entorno.admin.de("registro_actividad")[1].valores).toMatchObject({ detalle: { motivo, requisitos_no_cumplidos: expect.any(Array) } });
  });

  it("exige un motivo suficiente y no duplica certificados ya emitidos", async () => {
    conSesion("administrador");
    await expect(emitirCertificados(formulario({ inscripcion: [ID_2], motivo: "porque sí" }))).resolves.toMatchObject({ ok: false, mensaje: expect.stringMatching(/mínimo 10/) });
    preparar();
    entorno.servidor = (await import("../../apoyo/supabase-falso")).supabaseFalso({
      "inscripciones.select": { data: [fila(UUID.inscripcion, "Ana")] },
      "rpc:resultado_academico": { data: [resultado(UUID.inscripcion, 15.5, 100)] },
      "certificados.insert": { error: { code: "23505", message: "duplicado" } },
    });
    await expect(emitirCertificados(formulario({ inscripcion: [UUID.inscripcion] }))).resolves.toEqual({ ok: false, mensaje: "No se emitió ningún certificado" });
    expect(entorno.tareas).toHaveLength(0);
  });
});

describe("usuarios y roles (HU-03 · HU-34)", () => {
  it("cambia el rol o el estado de otros usuarios, nunca los propios", async () => {
    conSesion("administrador");
    await cambiarRol(formulario({ id: UUID.admin, rol: "estudiante" }));
    await alternarUsuario(formulario({ id: UUID.admin, estado: "false" }));
    expect(entorno.servidor.consultas).toHaveLength(0);

    await cambiarRol(formulario({ id: UUID.instructor, rol: "instructor" }));
    await alternarUsuario(formulario({ id: UUID.instructor, estado: "false" }));
    await alternarUsuario(formulario({ id: UUID.instructor, estado: "true" }));
    expect(entorno.servidor.de("perfiles", "update").map((c) => c.valores)).toEqual([{ rol: "instructor" }, { estado: false }, { estado: true }]);
    expect(auditadas()).toEqual(["CAMBIAR_ROL", "DESACTIVAR_USUARIO", "ACTIVAR_USUARIO"]);
  });

  it("HU-51 · el cambio manual de rol cancela el rol temporal vigente", async () => {
    conSesion("administrador");
    await cambiarRol(formulario({ id: UUID.estudiante, rol: "instructor" }));
    const [cancelacion] = entorno.servidor.de("roles_temporales", "update");
    expect(cancelacion.valores).toEqual({ estado: "CANCELADO" });
  });

  it("HU-51 · asigna un rol temporal con fechas en hora de Lima y lo cancela", async () => {
    conSesion("administrador");
    const datos = { id: UUID.estudiante, desde: "2099-12-01T08:00", hasta: "2099-12-15T18:30", motivo: "Auxiliar de Excel" };
    await expect(programarRolTemporal({}, formulario({ ...datos, motivo: "x" }))).resolves.toEqual({ ok: false, mensaje: "Escribe el motivo (mínimo 3 caracteres)" });
    await expect(programarRolTemporal({}, formulario({ ...datos, hasta: "2099-11-30T08:00" }))).resolves.toEqual({
      ok: false,
      mensaje: "El fin debe ser posterior al inicio y a la fecha actual",
    });

    responder({ "rpc:programar_rol_temporal": { data: 7 } });
    await expect(programarRolTemporal({}, formulario(datos))).resolves.toMatchObject({ ok: true, mensaje: expect.stringContaining("Rol temporal programado desde el") });
    expect(entorno.servidor.de("rpc:programar_rol_temporal")[0].valores).toEqual({
      p_usuario: UUID.estudiante,
      p_desde: "2099-12-01T13:00:00.000Z",
      p_hasta: "2099-12-15T23:30:00.000Z",
      p_motivo: "Auxiliar de Excel",
    });
    expect(auditadas()).toEqual(["ASIGNAR_ROL_TEMPORAL"]);

    // Sin «desde» empieza ahora.
    responder({ "rpc:programar_rol_temporal": { data: 8 } });
    await expect(programarRolTemporal({}, formulario({ ...datos, desde: "" }))).resolves.toMatchObject({ ok: true, mensaje: expect.stringContaining("Rol de instructor activo hasta el") });

    responder({ "rpc:programar_rol_temporal": { error: { message: "duplicate", code: "23505" } } });
    await expect(programarRolTemporal({}, formulario(datos))).resolves.toEqual({
      ok: false,
      mensaje: "Este usuario ya tiene un rol temporal vigente. Cancélalo antes de asignar otro.",
    });
    responder({ "rpc:programar_rol_temporal": { error: { message: "Solo se asigna a estudiantes activos", code: "23514" } } });
    await expect(programarRolTemporal({}, formulario(datos))).resolves.toEqual({ ok: false, mensaje: "Solo se asigna a estudiantes activos" });

    responder({ "rpc:cancelar_rol_temporal": { data: null } });
    await expect(cancelarRolTemporal(formulario({ id: "7" }))).resolves.toEqual({ ok: true, mensaje: "Rol temporal cancelado" });
    expect(entorno.servidor.de("rpc:cancelar_rol_temporal")[0].valores).toEqual({ p_id: 7 });
    expect(auditadas()).toEqual(["CANCELAR_ROL_TEMPORAL"]);
    responder({ "rpc:cancelar_rol_temporal": { error: { message: "no vigente", code: "P0002" } } });
    await expect(cancelarRolTemporal(formulario({ id: "7" }))).resolves.toEqual({ ok: false, mensaje: "El rol temporal ya no está vigente" });
  });

  it("HU-03 · edita los datos de un usuario; especialidad y biografía solo del personal", async () => {
    conSesion("administrador");
    const datos = { id: UUID.estudiante, nombres: " Ana ", apellidos: "Quispe", telefono: "987 654 321", documento: "45678912", especialidad: "Excel", biografia: "Bio", certificaciones: "CCNA" };
    await expect(editarUsuario({}, formulario({ ...datos, id: "x" }))).resolves.toMatchObject({ ok: false });
    await expect(editarUsuario({}, formulario({ ...datos, telefono: "123" }))).resolves.toEqual({ ok: false, mensaje: "El celular debe tener 9 dígitos y empezar con 9" });

    responder({ "perfiles.select": { data: null } });
    await expect(editarUsuario({}, formulario(datos))).resolves.toEqual({ ok: false, mensaje: "El usuario no existe" });

    responder({ "perfiles.select": { data: { rol: "estudiante" } } });
    await expect(editarUsuario({}, formulario(datos))).resolves.toEqual({ ok: true, mensaje: "Datos del usuario actualizados" });
    expect(entorno.servidor.de("perfiles", "update")[0]).toMatchObject({
      valores: { nombres: "Ana", apellidos: "Quispe", telefono: "987654321", documento: "45678912", especialidad: null, biografia: null, certificaciones: null },
      filtros: [["eq", "id", UUID.estudiante]],
    });
    expect(auditadas()).toEqual(["EDITAR_USUARIO"]);

    responder({ "perfiles.select": { data: { rol: "instructor" } } });
    await editarUsuario({}, formulario({ ...datos, id: UUID.instructor, telefono: "", documento: "" }));
    expect(entorno.servidor.de("perfiles", "update")[0].valores).toMatchObject({ telefono: null, documento: null, especialidad: "Excel", biografia: "Bio", certificaciones: "CCNA" });

    responder({ "perfiles.select": { data: { rol: "instructor" } }, "perfiles.update": { error: { message: "rls" } } });
    await expect(editarUsuario({}, formulario(datos))).resolves.toEqual({ ok: false, mensaje: "No se pudieron guardar los datos del usuario" });

    conSesion("instructor");
    await expect(editarUsuario({}, formulario(datos))).rejects.toBeInstanceOf(Redireccion);
  });

  it("invita usuarios con el rol elegido", async () => {
    conSesion("administrador");
    const datos = { nombres: "Luis", apellidos: "Ramos", correo: "luis@pedsar.test", rol: "instructor", especialidad: "Ofimática" };
    await expect(invitarUsuario({}, formulario({ ...datos, correo: "no-es-correo" }))).resolves.toEqual({ ok: false, mensaje: "Correo no válido" });
    await expect(invitarUsuario({}, formulario(datos))).resolves.toEqual({ ok: true, mensaje: "Invitación enviada a luis@pedsar.test" });
    expect(entorno.admin.cliente.auth.admin.inviteUserByEmail).toHaveBeenCalledWith("luis@pedsar.test", {
      data: { nombres: "Luis", apellidos: "Ramos" },
      redirectTo: "https://pedsar.test/auth/confirm?next=/cuenta/nueva-contrasena",
    });
    expect(entorno.admin.de("perfiles", "update")[0]).toMatchObject({ valores: { rol: "instructor", especialidad: "Ofimática" }, filtros: [["eq", "id", "invitado"]] });

    entorno.admin.cliente.auth.admin.inviteUserByEmail.mockResolvedValueOnce({ data: { user: null }, error: { message: "ya registrado" } } as never);
    await expect(invitarUsuario({}, formulario(datos))).resolves.toEqual({ ok: false, mensaje: "ya registrado" });
  });

  it("guarda la biografía del instructor invitado y la descarta para estudiantes (HU-34)", async () => {
    conSesion("administrador");
    const datos = { nombres: "Luis", apellidos: "Ramos", correo: "luis@pedsar.test", especialidad: "Ofimática", biografia: "  Ingeniero de sistemas con 10 años enseñando Excel.  " };
    await invitarUsuario({}, formulario({ ...datos, rol: "instructor" }));
    await invitarUsuario({}, formulario({ ...datos, rol: "estudiante" }));
    expect(entorno.admin.de("perfiles", "update").map((c) => c.valores)).toEqual([
      { rol: "instructor", especialidad: "Ofimática", biografia: "Ingeniero de sistemas con 10 años enseñando Excel." },
      { rol: "estudiante", especialidad: null, biografia: null },
    ]);
    await expect(invitarUsuario({}, formulario({ ...datos, rol: "instructor", biografia: "x".repeat(601) }))).resolves.toMatchObject({ ok: false });
  });
});
