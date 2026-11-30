/**
 * HU-38 · HU-39 · HU-62 · Ayudantes del navegador para la app instalable: registro
 * del service worker, materiales PDF guardados sin conexión, cola de lecciones
 * completadas sin conexión y limpieza del dispositivo al cerrar sesión.
 * Solo se usan en componentes de cliente.
 */

export const CACHE_MATERIALES = "pedsar-materiales";
const CLAVE_MATERIALES = "pedsar-materiales";
const CLAVE_PENDIENTES = "pedsar-pendientes";
/** Tope por material guardado (igual al de los archivos subidos, HU-50). */
export const MAX_BYTES_MATERIAL = 50 * 1024 * 1024;

export const rutaMaterial = (id: number) => `/sin-conexion/material/${id}`;

/** ¿Se registra el service worker? En desarrollo solo con NEXT_PUBLIC_PWA_DEV=1 (la caché de estáticos estorba al recargar). */
export const pwaActiva = () => typeof navigator !== "undefined" && "serviceWorker" in navigator && (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_PWA_DEV === "1");

export async function registrarServiceWorker() {
  if (!pwaActiva()) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

// ---------- Materiales guardados (HU-38) ----------

export interface MaterialGuardado {
  id: number;
  titulo: string;
  curso: string;
  cursoId: string;
  inscripcionId: string;
  bytes: number;
  guardado: string;
}

function leerLista<T>(clave: string): T[] {
  try {
    const v = JSON.parse(localStorage.getItem(clave) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
const escribirLista = (clave: string, lista: unknown[]) => localStorage.setItem(clave, JSON.stringify(lista));

export const listarMateriales = () => leerLista<MaterialGuardado>(CLAVE_MATERIALES);

/** Descarga el PDF (con el registro de descarga de HU-26) y lo guarda en el dispositivo. */
export async function guardarMaterial(m: Omit<MaterialGuardado, "bytes" | "guardado">): Promise<MaterialGuardado> {
  if (typeof caches === "undefined") throw new Error("Este navegador no permite guardar materiales sin conexión");
  const respuesta = await fetch(`/estudiante/contenidos/${m.id}/descargar`, { credentials: "same-origin" });
  if (!respuesta.ok) throw new Error("No se pudo descargar el material");
  const blob = await respuesta.blob();
  if (blob.size > MAX_BYTES_MATERIAL) throw new Error("El material supera los 50 MB y no se puede guardar");
  const cache = await caches.open(CACHE_MATERIALES);
  await cache.put(rutaMaterial(m.id), new Response(blob, { headers: { "Content-Type": blob.type || "application/pdf" } }));
  const guardado: MaterialGuardado = { ...m, bytes: blob.size, guardado: new Date().toISOString() };
  escribirLista(CLAVE_MATERIALES, [...listarMateriales().filter((x) => x.id !== m.id), guardado]);
  return guardado;
}

export async function quitarMaterial(id: number) {
  if (typeof caches !== "undefined") await (await caches.open(CACHE_MATERIALES)).delete(rutaMaterial(id));
  escribirLista(
    CLAVE_MATERIALES,
    listarMateriales().filter((x) => x.id !== id),
  );
}

/** URL local (blob) del material guardado, para verlo sin conexión. */
export async function abrirMaterial(id: number): Promise<string | null> {
  if (typeof caches === "undefined") return null;
  const r = await (await caches.open(CACHE_MATERIALES)).match(rutaMaterial(id));
  return r ? URL.createObjectURL(await r.blob()) : null;
}

// ---------- Lecciones completadas sin conexión (HU-38) ----------

export interface CompletadoPendiente {
  inscripcionId: string;
  contenidoId: number;
}

export const listarPendientes = () => leerLista<CompletadoPendiente>(CLAVE_PENDIENTES);

export function encolarCompletado(p: CompletadoPendiente) {
  const lista = listarPendientes().filter((x) => !(x.inscripcionId === p.inscripcionId && x.contenidoId === p.contenidoId));
  escribirLista(CLAVE_PENDIENTES, [...lista, p]);
}

/**
 * Envía las lecciones marcadas sin conexión. Las que fallan quedan en la cola
 * para el siguiente intento; devuelve cuántas se sincronizaron.
 */
export async function sincronizarPendientes(enviar: (p: CompletadoPendiente) => Promise<unknown>): Promise<number> {
  const pendientes = listarPendientes();
  let enviadas = 0;
  for (const p of pendientes) {
    try {
      await enviar(p);
      enviadas++;
      escribirLista(
        CLAVE_PENDIENTES,
        listarPendientes().filter((x) => !(x.inscripcionId === p.inscripcionId && x.contenidoId === p.contenidoId)),
      );
    } catch {
      /* se reintenta después */
    }
  }
  return enviadas;
}

// ---------- Cierre de sesión ----------

/**
 * Borra del dispositivo los materiales guardados y la cola pendiente, y anula la
 * suscripción push, para que otra persona que use el equipo no los herede.
 */
export async function limpiarDispositivo(quitarSuscripcion?: (endpoint: string) => Promise<unknown>) {
  try {
    if (typeof caches !== "undefined") await caches.delete(CACHE_MATERIALES);
    localStorage.removeItem(CLAVE_MATERIALES);
    localStorage.removeItem(CLAVE_PENDIENTES);
    const registro = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    const suscripcion = await registro?.pushManager?.getSubscription();
    if (suscripcion) {
      await quitarSuscripcion?.(suscripcion.endpoint).catch(() => {});
      await suscripcion.unsubscribe();
    }
  } catch {
    /* limpiar nunca debe impedir cerrar sesión */
  }
}
