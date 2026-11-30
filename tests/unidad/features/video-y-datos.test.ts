import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST as balizaVisualizacion } from "@/app/api/visualizacion/route";
import { crearNotaVideo, eliminarNotaVideo, eliminarNotaVideoForm, registrarVisualizacion } from "@/features/academico/acciones-video";
import { comandoSaltar, deltaVisto, formatearMinuto, srcConInicio, tiempoReportado } from "@/features/academico/reproductor";
import { enviarMisDatosPorCorreo } from "@/features/usuarios/acciones-datos";
import { conSesion, entorno, formulario, responder, UUID } from "../../apoyo/entorno";

vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));

const YT = "https://www.youtube-nocookie.com/embed/abcdefghijk?enablejsapi=1";
const VIMEO = "https://player.vimeo.com/video/123";

describe("tiempo del reproductor (HU-27 · HU-61)", () => {
  it("lee el segundo actual de YouTube y Vimeo, solo de su origen", () => {
    expect(tiempoReportado("https://www.youtube-nocookie.com", JSON.stringify({ event: "infoDelivery", info: { currentTime: 12.5, playerState: 1 } }))).toEqual({ segundo: 12.5, reproduciendo: true });
    expect(tiempoReportado("https://www.youtube.com", { event: "infoDelivery", info: { currentTime: 3, playerState: 2 } })).toEqual({ segundo: 3, reproduciendo: false });
    expect(tiempoReportado("https://www.youtube.com", { event: "infoDelivery", info: { currentTime: 3 } })).toEqual({ segundo: 3, reproduciendo: null });
    expect(tiempoReportado("https://www.youtube.com", { event: "infoDelivery", info: { playerState: 1 } })).toBeNull();
    expect(tiempoReportado("https://player.vimeo.com", '{"event":"timeupdate","data":{"seconds":40.2,"percent":0.1}}')).toEqual({ segundo: 40.2, reproduciendo: true });
    expect(tiempoReportado("https://player.vimeo.com", '{"event":"playProgress","data":{}}')).toBeNull();
    expect(tiempoReportado("https://sitio-malicioso.test", { event: "infoDelivery", info: { currentTime: 3 } })).toBeNull();
    expect(tiempoReportado("https://www.youtube.com", "no es json")).toBeNull();
  });

  it("solo suma la reproducción normal: los saltos y retrocesos no cuentan", () => {
    expect(deltaVisto(null, 10)).toBe(0);
    expect(deltaVisto(10, 10.25)).toBe(0.25);
    expect(deltaVisto(10, 12.5)).toBe(2.5);
    expect(deltaVisto(10, 60)).toBe(0);
    expect(deltaVisto(30, 5)).toBe(0);
  });

  it("formatea el minuto y arma el inicio y el salto según el proveedor", () => {
    expect(formatearMinuto(0)).toBe("0:00");
    expect(formatearMinuto(65.9)).toBe("1:05");
    expect(formatearMinuto(3723)).toBe("1:02:03");
    expect(srcConInicio(YT, 90)).toBe("https://www.youtube-nocookie.com/embed/abcdefghijk?enablejsapi=1&start=90");
    expect(srcConInicio(`${VIMEO}#t=5s`, 90.7)).toBe(`${VIMEO}#t=90s`);
    expect(srcConInicio(YT, 0)).toBe(YT);
    expect(srcConInicio("https://drive.google.com/file/d/x/preview", 30)).toBe("https://drive.google.com/file/d/x/preview");
    expect(JSON.parse(comandoSaltar(YT, 42)!)).toEqual({ event: "command", func: "seekTo", args: [42, true] });
    expect(JSON.parse(comandoSaltar(VIMEO, 42)!)).toEqual({ method: "setCurrentTime", value: 42 });
    expect(comandoSaltar("https://drive.google.com/file/d/x/preview", 42)).toBeNull();
  });
});

describe("tiempo de visualización (HU-27)", () => {
  it("envía los segundos a la RPC y descarta valores fuera de rango", async () => {
    conSesion("estudiante");
    await registrarVisualizacion(7, 30);
    expect(entorno.servidor.de("rpc:registrar_visualizacion")[0].valores).toEqual({ p_contenido: 7, p_segundos: 30 });
    await registrarVisualizacion(7, 500);
    await registrarVisualizacion(7, 0);
    await registrarVisualizacion(0, 30);
    expect(entorno.servidor.de("rpc:registrar_visualizacion")).toHaveLength(1);
  });
});

describe("baliza de visualización al cerrar la página (HU-27)", () => {
  const baliza = (cuerpo: string) => balizaVisualizacion(new NextRequest("https://pedsar.test/api/visualizacion", { method: "POST", body: cuerpo }));

  it("solo acepta estudiantes y cuerpos válidos, y llama a la RPC", async () => {
    expect((await baliza('{"contenidoId":7,"segundos":20}')).status).toBe(401);
    conSesion("instructor");
    expect((await baliza('{"contenidoId":7,"segundos":20}')).status).toBe(401);
    conSesion("estudiante");
    expect((await baliza("no es json")).status).toBe(400);
    expect((await baliza('{"contenidoId":7,"segundos":500}')).status).toBe(400);
    expect((await baliza('{"contenidoId":7,"segundos":20}')).status).toBe(204);
    expect(entorno.servidor.de("rpc:registrar_visualizacion").map((c) => c.valores)).toEqual([{ p_contenido: 7, p_segundos: 20 }]);
  });
});

describe("notas en el video (HU-61)", () => {
  it("guarda la nota en el segundo entero y devuelve la fila creada", async () => {
    conSesion("estudiante");
    await expect(crearNotaVideo({ contenidoId: 7, segundo: 12, texto: "  " })).resolves.toEqual({ ok: false, mensaje: "Escribe la nota" });
    responder({ notas_video: { data: { id: 3, segundo: 95, texto: "Fórmula clave" } } });
    await expect(crearNotaVideo({ contenidoId: 7, segundo: 95.8, texto: " Fórmula clave " })).resolves.toEqual({ ok: true, nota: { id: 3, segundo: 95, texto: "Fórmula clave" } });
    expect(entorno.servidor.de("notas_video", "insert")[0].valores).toEqual({ contenido_id: 7, segundo: 95, texto: "Fórmula clave" });
    // RLS rechaza si no está inscrito en el curso.
    responder({ notas_video: { error: { code: "42501", message: "RLS" } } });
    await expect(crearNotaVideo({ contenidoId: 7, segundo: 1, texto: "x" })).resolves.toEqual({ ok: false, mensaje: "No se pudo guardar la nota" });
  });

  it("borra solo notas propias", async () => {
    conSesion("estudiante");
    responder({ notas_video: { data: [{ id: 3 }] } });
    await expect(eliminarNotaVideo(3)).resolves.toEqual({ ok: true });
    responder({ notas_video: { data: [] } });
    await expect(eliminarNotaVideoForm(formulario({ id: "3" }))).resolves.toEqual({ ok: false, mensaje: "No se pudo eliminar la nota" });
    await expect(eliminarNotaVideo(-1)).resolves.toEqual({ ok: false });
  });
});

describe("exportación de datos por correo (HU-42)", () => {
  it("adjunta el JSON al correo de la cuenta y lo audita", async () => {
    conSesion("estudiante");
    const email = await import("@/lib/email");
    const envio = vi.spyOn(email, "enviarCorreo").mockResolvedValueOnce({ ok: true, simulado: false });
    responder({ perfiles: { data: { nombres: "Ana" } }, notas_video: { data: [{ segundo: 5, texto: "Ojo" }] } }, { registro_actividad: { count: 0 } });
    await expect(enviarMisDatosPorCorreo()).resolves.toEqual({ ok: true, mensaje: "Te enviamos tus datos a estudiante@pedsar.test" });
    const correo = envio.mock.calls[0][0];
    expect(correo.para).toBe("estudiante@pedsar.test");
    expect(correo.asunto).toBe("Tu copia de datos personales · PEDSAR");
    expect(correo.adjuntos?.[0].nombre).toBe("mis-datos-pedsar.json");
    expect(JSON.parse(correo.adjuntos![0].contenido.toString("utf8"))).toMatchObject({ perfil: { nombres: "Ana" }, notas: [{ texto: "Ojo" }] });
    expect(entorno.admin.de("registro_actividad", "insert")[0].valores).toMatchObject({ usuario_id: UUID.estudiante, accion: "EXPORTAR_DATOS_CORREO" });
  });

  it("limita los envíos seguidos y avisa si el correo no está configurado o falla", async () => {
    conSesion("estudiante");
    responder({}, { registro_actividad: { count: 1 } });
    await expect(enviarMisDatosPorCorreo()).resolves.toEqual({ ok: false, mensaje: "Ya te enviamos tus datos hace poco. Espera 10 minutos para pedir otra copia." });

    // En pruebas no hay RESEND_API_KEY: el envío se simula y no se da por enviado.
    responder({}, { registro_actividad: { count: 0 } });
    await expect(enviarMisDatosPorCorreo()).resolves.toEqual({ ok: false, mensaje: "El envío de correos aún no está configurado. Usa «Descargar JSON» mientras tanto." });

    const email = await import("@/lib/email");
    vi.spyOn(email, "enviarCorreo").mockRejectedValueOnce(new Error("Resend caído"));
    responder({}, { registro_actividad: { count: 0 } });
    await expect(enviarMisDatosPorCorreo()).resolves.toEqual({ ok: false, mensaje: "No se pudo enviar el correo. Inténtalo más tarde o descarga el archivo." });
    expect(entorno.admin.de("registro_actividad", "insert")).toHaveLength(0);
  });
});
