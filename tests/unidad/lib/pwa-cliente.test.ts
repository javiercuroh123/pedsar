import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  abrirMaterial,
  encolarCompletado,
  guardarMaterial,
  limpiarDispositivo,
  listarMateriales,
  listarPendientes,
  quitarMaterial,
  rutaMaterial,
  sincronizarPendientes,
} from "@/lib/pwa-cliente";

/** Simulacros mínimos de las API del navegador que usa la app instalable (HU-38). */
function navegadorFalso() {
  const almacen = new Map<string, string>();
  const cajas = new Map<string, Map<string, Response>>();
  const caja = (nombre: string) => {
    if (!cajas.has(nombre)) cajas.set(nombre, new Map());
    const c = cajas.get(nombre)!;
    return {
      put: async (k: string, r: Response) => void c.set(k, r),
      match: async (k: string) => c.get(k)?.clone(),
      delete: async (k: string) => c.delete(k),
    };
  };
  const desuscribir = vi.fn(async () => true);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => almacen.get(k) ?? null,
    setItem: (k: string, v: string) => void almacen.set(k, v),
    removeItem: (k: string) => void almacen.delete(k),
  });
  vi.stubGlobal("caches", { open: async (n: string) => caja(n), delete: async (n: string) => cajas.delete(n) });
  vi.stubGlobal("navigator", {
    serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ endpoint: "https://push.test/1", unsubscribe: desuscribir }) } }) },
  });
  return { almacen, cajas, desuscribir };
}

const material = { id: 7, titulo: "Guía de Excel", curso: "Excel", cursoId: "c1", inscripcionId: "i1" };

describe("materiales sin conexión (HU-38)", () => {
  let nav: ReturnType<typeof navegadorFalso>;
  beforeEach(() => {
    nav = navegadorFalso();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("descarga el PDF por la ruta auditada, lo guarda y lo puede abrir y quitar", async () => {
    const fetchFalso = vi.fn(async () => new Response(new Blob(["%PDF-1.7"], { type: "application/pdf" })));
    vi.stubGlobal("fetch", fetchFalso);
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:pedsar/1" }));
    const g = await guardarMaterial(material);
    expect(fetchFalso).toHaveBeenCalledWith("/estudiante/contenidos/7/descargar", { credentials: "same-origin" });
    expect(g).toMatchObject({ ...material, bytes: 8 });
    expect(listarMateriales()).toHaveLength(1);
    expect(nav.cajas.get("pedsar-materiales")?.has(rutaMaterial(7))).toBe(true);
    await expect(abrirMaterial(7)).resolves.toBe("blob:pedsar/1");
    await expect(abrirMaterial(99)).resolves.toBeNull();
    // Guardar de nuevo reemplaza, no duplica.
    await guardarMaterial(material);
    expect(listarMateriales()).toHaveLength(1);
    await quitarMaterial(7);
    expect(listarMateriales()).toEqual([]);
  });

  it("no guarda si la descarga falla o el archivo supera los 50 MB", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("No autorizado", { status: 401 })));
    await expect(guardarMaterial(material)).rejects.toThrow("No se pudo descargar el material");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, blob: async () => ({ size: 51 * 1024 * 1024, type: "application/pdf" }) })));
    await expect(guardarMaterial(material)).rejects.toThrow("supera los 50 MB");
    expect(listarMateriales()).toEqual([]);
  });

  it("encola lo leído sin conexión, sin duplicar, y lo sincroniza; lo que falla queda en cola", async () => {
    encolarCompletado({ inscripcionId: "i1", contenidoId: 7 });
    encolarCompletado({ inscripcionId: "i1", contenidoId: 7 });
    encolarCompletado({ inscripcionId: "i1", contenidoId: 8 });
    expect(listarPendientes()).toHaveLength(2);
    const enviar = vi.fn(async (p: { contenidoId: number }) => {
      if (p.contenidoId === 8) throw new Error("sin red");
    });
    await expect(sincronizarPendientes(enviar)).resolves.toBe(1);
    expect(listarPendientes()).toEqual([{ inscripcionId: "i1", contenidoId: 8 }]);
  });

  it("al cerrar sesión borra materiales, cola y suscripción push del dispositivo", async () => {
    nav.almacen.set("pedsar-materiales", JSON.stringify([material]));
    nav.almacen.set("pedsar-pendientes", JSON.stringify([{ inscripcionId: "i1", contenidoId: 7 }]));
    await (await caches.open("pedsar-materiales")).put(rutaMaterial(7), new Response("x"));
    const quitar = vi.fn(async () => ({}));
    await limpiarDispositivo(quitar);
    expect(nav.almacen.size).toBe(0);
    expect(nav.cajas.has("pedsar-materiales")).toBe(false);
    expect(quitar).toHaveBeenCalledWith("https://push.test/1");
    expect(nav.desuscribir).toHaveBeenCalled();
  });

  it("una lista dañada en el almacenamiento no rompe la página", () => {
    nav.almacen.set("pedsar-materiales", "{no es json");
    expect(listarMateriales()).toEqual([]);
  });
});
