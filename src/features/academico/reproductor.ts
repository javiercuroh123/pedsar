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

const comoObjeto = (datos: unknown): Record<string, unknown> | null => {
  let d: unknown = datos;
  if (typeof d === "string") {
    try {
      d = JSON.parse(d);
    } catch {
      return null;
    }
  }
  return d && typeof d === "object" ? (d as Record<string, unknown>) : null;
};

/**
 * HU-27 · HU-61 · Segundo actual que informa un reproductor incrustado, y si está
 * reproduciendo. YouTube lo manda en infoDelivery (currentTime y playerState 1 =
 * reproduciendo); Vimeo en timeupdate/playProgress (solo llega mientras reproduce).
 */
export function tiempoReportado(origen: string, datos: unknown): { segundo: number; reproduciendo: boolean | null } | null {
  const m = comoObjeto(datos);
  if (!m) return null;
  if (/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(origen) && m.event === "infoDelivery") {
    const info = m.info as { currentTime?: unknown; playerState?: unknown } | null;
    if (typeof info?.currentTime !== "number") return null;
    return { segundo: info.currentTime, reproduciendo: typeof info.playerState === "number" ? info.playerState === 1 : null };
  }
  if (origen === "https://player.vimeo.com" && (m.event === "timeupdate" || m.event === "playProgress")) {
    const s = (m.data as { seconds?: unknown } | null)?.seconds;
    return typeof s === "number" ? { segundo: s, reproduciendo: true } : null;
  }
  return null;
}

/**
 * HU-27 · Segundos realmente vistos entre dos lecturas del tiempo: solo cuentan los
 * avances cortos (reproducción normal); un salto o un retroceso no suma.
 */
export function deltaVisto(anterior: number | null, actual: number): number {
  if (anterior === null) return 0;
  const d = actual - anterior;
  return d > 0 && d <= 2.5 ? d : 0;
}

/** «m:ss» o «h:mm:ss» para mostrar el minuto de una nota (HU-61). */
export function formatearMinuto(segundos: number) {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** URL del reproductor incrustado que empieza en un segundo dado (al abrir una nota). */
export function srcConInicio(src: string, segundo: number) {
  const s = Math.max(0, Math.floor(segundo));
  if (!s) return src;
  const proveedor = proveedorVideo(src);
  if (proveedor === "youtube") {
    const url = new URL(src);
    url.searchParams.set("start", String(s));
    return url.toString();
  }
  if (proveedor === "vimeo") return `${src.split("#")[0]}#t=${s}s`;
  return src;
}

/** Mensaje para que el reproductor incrustado salte a un segundo. */
export function comandoSaltar(src: string, segundo: number): string | null {
  const proveedor = proveedorVideo(src);
  if (proveedor === "youtube") return JSON.stringify({ event: "command", func: "seekTo", args: [segundo, true] });
  if (proveedor === "vimeo") return JSON.stringify({ method: "setCurrentTime", value: segundo });
  return null;
}
