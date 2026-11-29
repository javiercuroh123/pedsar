/** HU-27 · HU-28 · Ayudantes puros del reproductor de lecciones (se usan en el servidor y en el cliente). */

/** Origen y forma de avisar el final según el reproductor incrustado. */
export const proveedorVideo = (src: string) =>
  /youtube(-nocookie)?\.com\/embed\//.test(src) ? "youtube" : /player\.vimeo\.com\/video\//.test(src) ? "vimeo" : null;

/**
 * Activa la API de mensajes del reproductor: YouTube necesita enablejsapi=1 (y
 * responde al origen que le escribe); Vimeo la tiene activa siempre.
 */
export function srcConApi(src: string) {
  if (proveedorVideo(src) !== "youtube") return src;
  const url = new URL(src);
  url.searchParams.set("enablejsapi", "1");
  return url.toString();
}

/** ¿El mensaje del reproductor indica que el video terminó? */
export function videoTerminado(origen: string, datos: unknown): boolean {
  let d: unknown = datos;
  if (typeof d === "string") {
    try {
      d = JSON.parse(d);
    } catch {
      return false;
    }
  }
  if (!d || typeof d !== "object") return false;
  const m = d as { event?: string; info?: unknown };
  if (/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(origen)) {
    // onStateChange con 0, o infoDelivery con playerState 0 = ENDED.
    if (m.event === "onStateChange") return m.info === 0;
    if (m.event === "infoDelivery") return (m.info as { playerState?: number } | null)?.playerState === 0;
    return false;
  }
  if (origen === "https://player.vimeo.com") return m.event === "ended" || m.event === "finish";
  return false;
}
