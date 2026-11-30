import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET as confirmarCorreo } from "@/app/auth/confirm/route";
import { GET as volverDeGoogle } from "@/app/auth/google/route";
import { GET as exportarAuditoria } from "@/app/admin/auditoria/exportar/route";
import { GET as exportarReporte } from "@/app/admin/reportes/exportar/route";
import { GET as salud } from "@/app/api/salud/route";
import { GET as pdfCertificado } from "@/app/certificados/[codigo]/pdf/route";
import { GET as pdfComprobante } from "@/app/comprobantes/[id]/pdf/route";
import { GET as exportarDatos } from "@/app/cuenta/exportar/route";
import { GET as descargarContenido } from "@/app/estudiante/contenidos/[id]/descargar/route";
import { GET as exportarReporteCurso } from "@/app/instructor/notas/exportar/route";
import { GET as imagenCertificado } from "@/app/(publico)/verificar/imagen/[codigo]/route";
import { leerPdf, leerXlsx } from "../../apoyo/archivos";
import { conSesion, entorno, Redireccion, responder, UUID } from "../../apoyo/entorno";

vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));

const contexto = <T,>(params: T) => ({ params: Promise.resolve(params) }) as never;
const pedido = (ruta: string, init?: RequestInit) => new NextRequest(`https://pedsar.test${ruta}`, init as never);

describe("PDF del comprobante: GET /comprobantes/[id]/pdf", () => {
  const COMPROBANTE = {
    id: 41,
    serie: "CP01",
    numero: "000123",
    fecha_emision: "2026-10-02",
    tipo: "BOLETA",
    cliente_nombre: "Ana Quispe",
    cliente_documento: "71234567",
    ruc: null,
    razon_social: null,
    concepto: "Excel",
    subtotal: "180.00",
    descuento: "36.00",
    total: "144.00",
    metodo: "YAPE",
    referencia_pasarela: null,
    pago: { numero_operacion: "00123456" },
  };

  it("pide iniciar sesión", async () => {
    await expect(pdfComprobante(pedido("/comprobantes/41/pdf"), contexto({ id: "41" }))).rejects.toBeInstanceOf(Redireccion);
  });

  it("RLS decide: un comprobante ajeno, inexistente o con id no válido da 404", async () => {
    conSesion("estudiante");
    expect((await pdfComprobante(pedido("/comprobantes/41/pdf"), contexto({ id: "41" }))).status).toBe(404);
    expect(entorno.servidor.de("comprobantes")[0].filtros).toEqual([["eq", "id", 41]]);
    expect((await pdfComprobante(pedido("/comprobantes/x/pdf"), contexto({ id: "x" }))).status).toBe(404);
  });

  it("descarga el comprobante propio con su número", async () => {
    conSesion("estudiante");
    responder({ comprobantes: { data: COMPROBANTE } });
    const r = await pdfComprobante(pedido("/comprobantes/41/pdf"), contexto({ id: "41" }));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="comprobante-CP01-000123.pdf"');
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const { texto } = await leerPdf(new Uint8Array(await r.arrayBuffer()));
    const plano = texto.replace(/\s+/g, " ");
    expect(plano).toContain("Yape");
    expect(plano).toContain("00123456");
  });
});

describe("PDF del certificado: GET /certificados/[codigo]/pdf", () => {
  it("exige sesión", async () => {
    await expect(pdfCertificado(pedido("/certificados/x/pdf"), contexto({ codigo: "x" }))).rejects.toBeInstanceOf(Redireccion);
  });

  it("RLS decide: si no lo puede ver, 404", async () => {
    conSesion("estudiante");
    const r = await pdfCertificado(pedido("/certificados/x/pdf"), contexto({ codigo: " ped-2026-abcdefgh " }));
    expect(r.status).toBe(404);
    expect(entorno.servidor.de("certificados")[0].filtros).toEqual([["eq", "codigo_unico", "PED-2026-ABCDEFGH"]]);
  });

  it("genera el PDF con los datos congelados o, en certificados antiguos, los actuales", async () => {
    conSesion("estudiante");
    responder({
      certificados: {
        data: {
          codigo_unico: "PED-2026-ABCDEFGH",
          fecha_emision: "2026-09-30",
          estudiante_nombre: null,
          curso_titulo: null,
          duracion_horas: null,
          instructor_nombre: null,
          nota_final: "14.50",
          inscripcion: { estudiante: { nombres: "Ana", apellidos: "Quispe" }, curso: { titulo: "Excel", duracion_horas: 24 } },
        },
      },
    });
    const r = await pdfCertificado(pedido("/certificados/x/pdf"), contexto({ codigo: "PED-2026-ABCDEFGH" }));
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="certificado-PED-2026-ABCDEFGH.pdf"');
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const { texto } = await leerPdf(new Uint8Array(await r.arrayBuffer()));
    expect(texto).toContain("Ana Quispe");
    expect(texto).toContain("24 horas académicas y una nota final de 14.5 sobre 20");
  });
});

describe("exportaciones", () => {
  const reporteVacio = () => responder({ cursos: { data: [] }, inscripciones: { data: [] }, perfiles: { count: 0 } });

  it("el reporte general es solo para el administrador", async () => {
    conSesion("instructor");
    expect((await exportarReporte(pedido("/admin/reportes/exportar"))).status).toBe(403);
  });

  it("valida fechas y curso, exporta xlsx o pdf y lo audita", async () => {
    conSesion("administrador");
    reporteVacio();
    const r = await exportarReporte(pedido("/admin/reportes/exportar?formato=xlsx&desde=2026-09-01&hasta=2026-09-30&curso=no-uuid"));
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="reporte-pedsar-2026-09-01_2026-09-30.xlsx"');
    expect(leerXlsx(Buffer.from(await r.arrayBuffer())).hojas).toHaveLength(4);
    expect(entorno.servidor.de("cursos")[0].filtros.some((f) => f[0] === "eq")).toBe(false);
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({ accion: "EXPORTAR_REPORTE", detalle: { formato: "xlsx", desde: "2026-09-01" } });

    reporteVacio();
    const pdf = await exportarReporte(pedido(`/admin/reportes/exportar?formato=pdf&desde=01/09/2026&curso=${UUID.curso}`));
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("content-disposition")).toMatch(/reporte-pedsar-\d{4}-01-01_\d{4}-\d{2}-\d{2}\.pdf/);
    expect(entorno.servidor.de("cursos")[0].filtros).toContainEqual(["eq", "id", UUID.curso]);
  });

  it("el reporte del curso solo para su instructor", async () => {
    conSesion("instructor");
    responder({ cursos: { data: [{ id: UUID.curso, titulo: "Excel Avanzado 2026", categoria: null }] }, evaluaciones: { data: [] }, sesiones: { data: [] } }, { inscripciones: { data: [] } });
    expect((await exportarReporteCurso(pedido(`/instructor/notas/exportar?curso=${UUID.otra}`))).status).toBe(404);
    const r = await exportarReporteCurso(pedido(`/instructor/notas/exportar?curso=${UUID.curso}&formato=pdf`));
    expect(r.headers.get("content-disposition")).toMatch(/^attachment; filename="reporte-excel-avanzado-2026-\d{4}-\d{2}-\d{2}\.pdf"$/);
    const xlsx = await exportarReporteCurso(pedido(`/instructor/notas/exportar?curso=${UUID.curso}`));
    expect(xlsx.headers.get("content-disposition")).toMatch(/\.xlsx"$/);
    expect(entorno.admin.de("registro_actividad").map((c) => (c.valores as { detalle: { formato: string } }).detalle.formato)).toEqual(["pdf", "xlsx"]);
  });

  it("exporta los datos personales del usuario (Ley N.º 29733)", async () => {
    expect((await exportarDatos()).status).toBe(401);
    conSesion("estudiante");
    responder({
      perfiles: { data: { nombres: "Ana" } },
      inscripciones: { data: [{ codigo: "MAT-1" }] },
      notificaciones: { data: [] },
      mensajes: { data: [{ texto: "¿Hasta cuándo?", enviado_en: "2026-10-02T14:00:00Z" }] },
      resenas: { data: [{ estrellas: 5, texto: "Muy práctico" }] },
    });
    const r = await exportarDatos();
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="mis-datos-pedsar.json"');
    expect(await r.json()).toMatchObject({
      perfil: { nombres: "Ana" },
      inscripciones: [{ codigo: "MAT-1" }],
      notificaciones: [],
      mensajes: [{ texto: "¿Hasta cuándo?" }],
      resenas: [{ estrellas: 5, texto: "Muy práctico" }],
    });
    expect(entorno.servidor.de("inscripciones")[0].filtros).toEqual([["eq", "estudiante_id", UUID.estudiante]]);
    // Solo los mensajes que escribió el usuario: los del otro participante son datos de otra persona.
    expect(entorno.servidor.de("mensajes")[0].filtros).toEqual([["eq", "autor_id", UUID.estudiante]]);
    expect(entorno.servidor.de("resenas")[0].filtros).toEqual([["eq", "estudiante_id", UUID.estudiante]]);
  });

  it("exporta la bitácora de auditoría en CSV filtrando por fechas y texto (HU-61)", async () => {
    conSesion("estudiante");
    expect((await exportarAuditoria(pedido("/admin/auditoria/exportar"))).status).toBe(403);

    conSesion("administrador");
    responder({
      registro_actividad: {
        data: [
          {
            id: 1,
            accion: "=INICIO_SESION",
            detalle: { ip: "1.2.3.4" },
            direccion_ip: "127.0.0.1",
            fecha_hora: "2026-10-05T14:30:00Z",
            usuario: { nombres: "Ana", apellidos: "Quispe", correo: "ana@pedsar.test", rol: "estudiante" },
          },
          {
            id: 2,
            accion: "PUBLICAR_CURSO",
            detalle: null,
            direccion_ip: null,
            fecha_hora: "2026-10-05T15:00:00Z",
            usuario: null,
          },
        ],
      },
    });
    const r = await exportarAuditoria(pedido("/admin/auditoria/exportar?desde=2026-10-01&hasta=2026-10-31&q=ana"));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    const csv = await r.text();
    expect(csv).toContain("'=INICIO_SESION");
    expect(csv).not.toContain("PUBLICAR_CURSO");
    expect(entorno.servidor.de("registro_actividad")[0].filtros).toEqual(
      expect.arrayContaining([
        ["gte", "fecha_hora", "2026-10-01T00:00:00-05:00"],
        ["lte", "fecha_hora", "2026-10-31T23:59:59-05:00"],
      ]),
    );
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({
      accion: "EXPORTAR_AUDITORIA",
      detalle: { formato: "csv", desde: "2026-10-01", hasta: "2026-10-31", registros: 1 },
    });
  });
});

describe("retorno del login con Google (HU-45)", () => {
  const ID = UUID.estudiante;
  const conGoogle = (perfilFila: unknown, actualizar: { error: { message: string } | null } = { error: null }) => {
    responder({ "perfiles.select": { data: perfilFila }, "perfiles.update": actualizar });
    entorno.servidor.cliente.auth.exchangeCodeForSession.mockResolvedValue({ data: { user: { id: ID } }, error: null } as never);
  };
  const destino = async (ruta: string) => (await volverDeGoogle(pedido(ruta))).headers.get("location");

  it("si ya aceptó la privacidad, inicia sesión, lo registra y va a su panel o al destino interno", async () => {
    conGoogle({ rol: "estudiante", estado: true, privacidad_aceptada_en: "2026-11-01T00:00:00Z" });
    expect(await destino("/auth/google?code=c0d1g0")).toBe("https://pedsar.test/estudiante");
    expect(entorno.servidor.cliente.auth.exchangeCodeForSession).toHaveBeenCalledWith("c0d1g0");
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({ usuario_id: ID, accion: "INICIO_SESION" });
    expect(entorno.servidor.de("perfiles", "update")).toHaveLength(0);
    expect(await destino("/auth/google?code=c&next=/cursos/excel")).toBe("https://pedsar.test/cursos/excel");
    // Nunca redirige fuera del sitio.
    expect(await destino("/auth/google?code=c&next=//sitio-malicioso.com")).toBe("https://pedsar.test/estudiante");
  });

  it("desde el registro con la casilla marcada, guarda la versión y la fecha aceptadas", async () => {
    conGoogle({ rol: "estudiante", estado: true, privacidad_aceptada_en: null });
    expect(await destino("/auth/google?code=c&acepta=2026-10")).toBe("https://pedsar.test/estudiante");
    const [cambio] = entorno.servidor.de("perfiles", "update");
    expect(cambio.valores).toEqual({ privacidad_version: "2026-10", privacidad_aceptada_en: expect.any(String) });
    expect(cambio.filtros).toContainEqual(["eq", "id", ID]);
  });

  it("sin aceptación (o con una versión que no es la vigente) lo manda a aceptar los términos", async () => {
    conGoogle({ rol: "estudiante", estado: true, privacidad_aceptada_en: null });
    expect(await destino("/auth/google?code=c&next=/cursos/excel")).toBe("https://pedsar.test/auth/terminos?next=%2Fcursos%2Fexcel");
    expect(await destino("/auth/google?code=c&acepta=2020-01")).toBe("https://pedsar.test/auth/terminos");
    expect(entorno.servidor.de("perfiles", "update")).toHaveLength(0);
    expect(entorno.admin.de("registro_actividad")).toHaveLength(0);
    // Si no se pudo guardar la aceptación, también pasa por la pantalla de términos.
    conGoogle({ rol: "estudiante", estado: true, privacidad_aceptada_en: null }, { error: { message: "caída" } });
    expect(await destino("/auth/google?code=c&acepta=2026-10")).toBe("https://pedsar.test/auth/terminos");
  });

  it("una cuenta desactivada no entra: se cierra la sesión", async () => {
    conGoogle({ rol: "estudiante", estado: false, privacidad_aceptada_en: "2026-11-01T00:00:00Z" });
    expect(await destino("/auth/google?code=c")).toBe("https://pedsar.test/login?error=cuenta-inactiva");
    expect(entorno.servidor.cliente.auth.signOut).toHaveBeenCalled();
  });

  it("si el usuario cancela en Google o el código no sirve, vuelve al login con un aviso", async () => {
    expect(await destino("/auth/google?error=access_denied")).toBe("https://pedsar.test/login?error=google");
    expect(entorno.servidor.cliente.auth.exchangeCodeForSession).not.toHaveBeenCalled();
    entorno.servidor.cliente.auth.exchangeCodeForSession.mockResolvedValueOnce({ data: { user: null }, error: { message: "sin verificador" } } as never);
    expect(await destino("/auth/google?code=c")).toBe("https://pedsar.test/login?error=google");
  });
});

describe("salud y verificación de correo", () => {
  it("el health check responde 200 o 503 según la base de datos", async () => {
    const ok = await salud();
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ estado: "ok", baseDeDatos: true });
    responder({ categorias: { error: { message: "caída" } } });
    expect((await salud()).status).toBe(503);
  });

  it("confirma el enlace de Supabase Auth y solo redirige dentro del sitio", async () => {
    const r = await confirmarCorreo(pedido("/auth/confirm?token_hash=abc&type=email&next=/cuenta/nueva-contrasena"));
    expect(entorno.servidor.cliente.auth.verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "abc" });
    expect(r.headers.get("location")).toBe("https://pedsar.test/cuenta/nueva-contrasena");
    expect((await confirmarCorreo(pedido("/auth/confirm?token_hash=abc&type=email&next=//evil.com"))).headers.get("location")).toBe("https://pedsar.test/");
    entorno.servidor.cliente.auth.verifyOtp.mockResolvedValueOnce({ data: {}, error: { message: "expirado" } } as never);
    expect((await confirmarCorreo(pedido("/auth/confirm?token_hash=abc&type=email"))).headers.get("location")).toBe("https://pedsar.test/login?error=enlace-invalido");
  });

  // Con las plantillas por defecto de Supabase (sin SMTP propio) los enlaces no traen token_hash.
  it("canjea el código PKCE de la recuperación de contraseña y del registro", async () => {
    const r = await confirmarCorreo(pedido("/auth/confirm?next=/cuenta/nueva-contrasena&code=c0d1g0"));
    expect(entorno.servidor.cliente.auth.exchangeCodeForSession).toHaveBeenCalledWith("c0d1g0");
    expect(r.headers.get("location")).toBe("https://pedsar.test/cuenta/nueva-contrasena");
    entorno.servidor.cliente.auth.exchangeCodeForSession.mockResolvedValueOnce({ data: {}, error: { message: "sin verificador" } } as never);
    expect((await confirmarCorreo(pedido("/auth/confirm?code=c0d1g0"))).headers.get("location")).toBe("https://pedsar.test/login?error=enlace-invalido");
  });

  it("deja al navegador leer la sesión del fragmento cuando el enlace es una invitación", async () => {
    // La invitación del administrador vuelve con #access_token=…, que el servidor no ve.
    const r = await confirmarCorreo(pedido("/auth/confirm?next=/cuenta/nueva-contrasena"));
    expect(r.headers.get("location")).toBe("https://pedsar.test/auth/sesion?next=%2Fcuenta%2Fnueva-contrasena");
    expect((await confirmarCorreo(pedido("/auth/confirm?next=//evil.com"))).headers.get("location")).toBe("https://pedsar.test/auth/sesion?next=%2F");
  });

  it("descarga materiales educativos y registra la fecha de descarga en auditoría (HU-26)", async () => {
    expect((await descargarContenido(pedido("/estudiante/contenidos/12/descargar"), contexto({ id: "12" }))).status).toBe(401);
    conSesion("estudiante");
    expect((await descargarContenido(pedido("/estudiante/contenidos/no/descargar"), contexto({ id: "no" }))).status).toBe(404);
    expect((await descargarContenido(pedido("/estudiante/contenidos/12/descargar"), contexto({ id: "12" }))).status).toBe(404);

    responder({
      contenidos: { data: { id: 12, titulo: "Guía de Excel", tipo: "PDF", url_archivo: "curso-1/guia.pdf" } },
    });
    const r = await descargarContenido(pedido("/estudiante/contenidos/12/descargar"), contexto({ id: "12" }));
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("https://storage.pedsar.test/firmado.pdf");
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({
      usuario_id: UUID.estudiante,
      accion: "DESCARGAR_MATERIAL",
      detalle: { contenido: 12, titulo: "Guía de Excel", tipo: "PDF" },
    });
  });
});

describe("imagen del certificado para redes (HU-37): GET /verificar/imagen/[codigo]", () => {
  const fila = { codigo_unico: "PED-2026-ABCDEFGH", estudiante: "Ana Lucía Quispe", curso: "Excel avanzado", duracion_horas: 24, fecha_emision: "2026-09-30", nota_final: 16, instructor: "Luis Ramos" };

  it("genera la imagen horizontal y la cuadrada en PNG, sin pedir sesión", async () => {
    for (const [formato, ancho, alto] of [["horizontal", 1200, 630], ["cuadrado", 1080, 1080]] as const) {
      responder({ "rpc:verificar_certificado": { data: [fila] } });
      const r = await imagenCertificado(pedido(`/verificar/imagen/ped-2026-abcdefgh?formato=${formato}`), contexto({ codigo: "ped-2026-abcdefgh" }));
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toBe("image/png");
      const png = Buffer.from(await r.arrayBuffer());
      expect(png.subarray(1, 4).toString()).toBe("PNG");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([ancho, alto]);
      expect(entorno.servidor.de("rpc:verificar_certificado")[0].valores).toEqual({ p_codigo: "PED-2026-ABCDEFGH" });
    }
  }, 30000);

  it("404 si el código no existe o no tiene un formato válido", async () => {
    responder({ "rpc:verificar_certificado": { data: [] } });
    expect((await imagenCertificado(pedido("/verificar/imagen/PED-2026-NOEXISTE"), contexto({ codigo: "PED-2026-NOEXISTE" }))).status).toBe(404);
    expect((await imagenCertificado(pedido("/verificar/imagen/x"), contexto({ codigo: "<script>" }))).status).toBe(404);
    expect(entorno.servidor.de("rpc:verificar_certificado")).toHaveLength(1);
  });
});
