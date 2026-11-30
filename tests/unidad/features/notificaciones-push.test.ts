import { describe, expect, it, vi } from "vitest";
import { GET as abrirApp } from "@/app/abrir/route";
import { GET as cronPush } from "@/app/api/cron/push/route";
import manifest from "@/app/manifest";
import { actualizarCategoriasPush, eliminarSuscripcionPush, guardarSuscripcionPush, probarPush } from "@/features/notificaciones/acciones-push";
import { enviarPushAUsuario, enviarPushPendientes } from "@/lib/push";
import { conSesion, entorno, formulario, responder, UUID } from "../../apoyo/entorno";
import { NextRequest } from "next/server";

// Claves VAPID de prueba y CRON_SECRET, antes de importar @/lib/env*.
vi.hoisted(() => {
  process.env.CRON_SECRET = "secreto-cron";
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "BPrueba-clave-publica";
  process.env.VAPID_PRIVATE_KEY = "clave-privada-de-prueba";
});

const { webpushFalso } = vi.hoisted(() => ({ webpushFalso: { setVapidDetails: vi.fn(), sendNotification: vi.fn(async () => ({ statusCode: 201 })) } }));
vi.mock("web-push", () => ({ default: webpushFalso }));
vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));

const sub = (id: number, usuario = UUID.estudiante) => ({ id, usuario_id: usuario, endpoint: `https://push.test/${id}`, p256dh: "p".repeat(30), auth: "a".repeat(16) });

describe("app instalable (HU-39)", () => {
  it("el manifiesto declara nombre, inicio, íconos normales y adaptables", () => {
    const m = manifest();
    expect(m).toMatchObject({ short_name: "PEDSAR", start_url: "/abrir", display: "standalone", lang: "es-PE" });
    expect(m.icons?.filter((i) => i.purpose === "maskable").map((i) => i.sizes)).toEqual(["192x192", "512x512"]);
  });

  it("/abrir lleva al panel del rol o al inicio de sesión", async () => {
    const pedido = new NextRequest("https://pedsar.test/abrir");
    expect((await abrirApp(pedido)).headers.get("location")).toBe("https://pedsar.test/login");
    conSesion("instructor");
    expect((await abrirApp(pedido)).headers.get("location")).toBe("https://pedsar.test/instructor");
  });
});

describe("envío de notificaciones push (HU-62)", () => {
  it("envía las notificaciones pendientes según los tipos elegidos y las marca como procesadas", async () => {
    responder(
      {},
      {
        "notificaciones.select": {
          data: [
            { id: 1, usuario_id: UUID.estudiante, mensaje: "Nueva evaluación disponible", enlace: "/estudiante/evaluaciones/5", usuario: { push_categorias: ["evaluaciones"] } },
            { id: 2, usuario_id: UUID.estudiante, mensaje: "Pago confirmado", enlace: "/estudiante/pagos", usuario: { push_categorias: ["evaluaciones"] } },
            { id: 3, usuario_id: UUID.instructor, mensaje: "Nuevo mensaje", enlace: "/instructor/mensajes/1", usuario: { push_categorias: ["mensajes"] } },
          ],
        },
        "push_suscripciones.select": { data: [sub(10), sub(11)] },
      },
    );
    webpushFalso.sendNotification.mockResolvedValueOnce({ statusCode: 201 }).mockRejectedValueOnce(Object.assign(new Error("Gone"), { statusCode: 410 }));
    await expect(enviarPushPendientes()).resolves.toEqual({ notificaciones: 3, enviados: 1, vencidas: 1 });

    // Solo la evaluación (tipo elegido) a los 2 dispositivos del estudiante; el instructor no tiene dispositivos.
    expect(webpushFalso.sendNotification).toHaveBeenCalledTimes(2);
    const [destino, cuerpo] = webpushFalso.sendNotification.mock.calls[0] as unknown as [{ endpoint: string }, string];
    expect(destino.endpoint).toBe("https://push.test/10");
    expect(JSON.parse(cuerpo)).toEqual({ titulo: "Evaluaciones", cuerpo: "Nueva evaluación disponible", url: "/estudiante/evaluaciones/5", etiqueta: "notificacion-1" });
    // La suscripción anulada por el navegador (410) se borra; las tres notificaciones quedan procesadas.
    expect(entorno.admin.de("push_suscripciones", "delete")[0].filtros).toContainEqual(["in", "id", [11]]);
    expect(entorno.admin.de("notificaciones", "update")[0].filtros).toContainEqual(["in", "id", [1, 2, 3]]);
  });

  it("sin pendientes no consulta suscripciones", async () => {
    responder({}, { "notificaciones.select": { data: [] } });
    await expect(enviarPushPendientes()).resolves.toEqual({ notificaciones: 0, enviados: 0, vencidas: 0 });
    expect(entorno.admin.de("push_suscripciones")).toHaveLength(0);
  });

  it("un error del servicio push que no es 404/410 no borra la suscripción", async () => {
    responder({}, { push_suscripciones: { data: [sub(12)] } });
    webpushFalso.sendNotification.mockRejectedValueOnce(Object.assign(new Error("Timeout"), { statusCode: 500 }));
    await expect(enviarPushAUsuario(UUID.estudiante, { titulo: "PEDSAR", cuerpo: "Hola", url: "/" })).resolves.toEqual({ enviados: 0, vencidas: 0 });
    expect(entorno.admin.de("push_suscripciones", "delete")).toHaveLength(0);
  });

  it("la ruta del cron exige CRON_SECRET", async () => {
    const pedido = (a?: string) => new Request("https://pedsar.test/api/cron/push", { headers: a ? { authorization: a } : {} });
    expect((await cronPush(pedido())).status).toBe(401);
    responder({}, { "notificaciones.select": { data: [] } });
    const r = await cronPush(pedido("Bearer secreto-cron"));
    expect(await r.json()).toEqual({ ok: true, notificaciones: 0, enviados: 0, vencidas: 0 });
    responder({}, { "notificaciones.select": () => { throw new Error("sin conexión"); } });
    expect((await cronPush(pedido("Bearer secreto-cron"))).status).toBe(500);
  });
});

describe("suscripciones y preferencias push (HU-62)", () => {
  const suscripcion = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "p".repeat(40), auth: "a".repeat(16) } };

  it("guarda la suscripción con la RPC y la audita; rechaza datos inválidos", async () => {
    conSesion("estudiante");
    await expect(guardarSuscripcionPush({ endpoint: "http://inseguro.test" }, "Chrome")).resolves.toEqual({ ok: false, mensaje: "El navegador no entregó una suscripción válida" });
    await expect(guardarSuscripcionPush(suscripcion, "Mozilla/5.0 Chrome")).resolves.toEqual({ ok: true, mensaje: "Notificaciones activadas en este dispositivo" });
    expect(entorno.servidor.de("rpc:registrar_suscripcion_push")[0].valores).toEqual({
      p_endpoint: suscripcion.endpoint,
      p_p256dh: suscripcion.keys.p256dh,
      p_auth: suscripcion.keys.auth,
      p_agente: "Mozilla/5.0 Chrome",
    });
    expect(entorno.admin.de("registro_actividad")[0].valores).toMatchObject({ accion: "ACTIVAR_PUSH" });
    responder({ "rpc:registrar_suscripcion_push": { error: { message: "x" } } });
    await expect(guardarSuscripcionPush(suscripcion, "Chrome")).resolves.toMatchObject({ ok: false });
  });

  it("borra la suscripción del navegador y guarda los tipos elegidos", async () => {
    conSesion("estudiante");
    await expect(eliminarSuscripcionPush(suscripcion.endpoint)).resolves.toMatchObject({ ok: true });
    expect(entorno.servidor.de("push_suscripciones", "delete")[0].filtros).toContainEqual(["eq", "endpoint", suscripcion.endpoint]);

    await expect(actualizarCategoriasPush(formulario({ categorias: ["mensajes", "inventada"] }))).resolves.toEqual({ ok: false, mensaje: "Tipos de aviso no válidos" });
    await expect(actualizarCategoriasPush(formulario({ categorias: ["mensajes", "clases", "mensajes"] }))).resolves.toEqual({ ok: true, mensaje: "Preferencias de notificaciones push guardadas" });
    expect(entorno.servidor.de("perfiles", "update")[0].valores).toEqual({ push_categorias: ["mensajes", "clases"] });
    await expect(actualizarCategoriasPush(formulario({}))).resolves.toEqual({ ok: true, mensaje: "No recibirás notificaciones push" });
  });

  it("la prueba avisa si no hay dispositivos", async () => {
    conSesion("estudiante");
    responder({}, { push_suscripciones: { data: [] } });
    await expect(probarPush()).resolves.toEqual({ ok: false, mensaje: "No hay dispositivos activos para enviar el aviso" });
    responder({}, { push_suscripciones: { data: [sub(20)] } });
    await expect(probarPush()).resolves.toEqual({ ok: true, mensaje: "Aviso de prueba enviado a 1 dispositivo(s)" });
  });
});
