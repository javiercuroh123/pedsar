"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { toast } from "sonner";
import { marcarCompletado } from "./acciones-estudiante";
import { registrarVisualizacion } from "./acciones-video";
import { useControlVideo } from "./control-video";
import { comandoSaltar, deltaVisto, proveedorVideo, tiempoReportado, videoTerminado } from "./reproductor";

/** Cada cuánto se envían los segundos vistos acumulados (HU-27). */
const ENVIO_MS = 30_000;

/**
 * HU-27 · HU-28 · Reproductor de la lección. Al terminar el video (subido a la
 * plataforma, de YouTube o de Vimeo) la lección se marca como completada y se
 * actualiza el progreso, sin salir de la lección que se está viendo. Además
 * registra los segundos realmente reproducidos y expone el tiempo actual al
 * panel de notas (HU-61).
 */
export function ReproductorLeccion({
  tipo,
  src,
  titulo,
  completada,
  inscripcionId,
  contenidoId,
  inicio = 0,
}: {
  tipo: "video" | "incrustado";
  src: string;
  titulo: string;
  completada: boolean;
  inscripcionId: string;
  contenidoId: number;
  /** Segundo en que empieza (al abrir una nota). En los incrustados va en la URL. */
  inicio?: number;
}) {
  const router = useRouter();
  const marco = useRef<HTMLIFrameElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const enviado = useRef(completada);
  const control = useControlVideo();
  // HU-27 · Último segundo leído y segundos vistos aún sin enviar.
  const ultimo = useRef<number | null>(null);
  const pendiente = useRef(0);

  const completar = async () => {
    if (enviado.current) return;
    enviado.current = true;
    // Se fija la lección en la URL para que, al refrescar el progreso, no salte a la siguiente.
    router.replace(`?c=${contenidoId}`, { scroll: false });
    const datos = new FormData();
    datos.set("inscripcionId", inscripcionId);
    datos.set("contenidoId", String(contenidoId));
    try {
      await marcarCompletado(datos);
      toast.success("Lección completada");
    } catch {
      enviado.current = false;
      toast.error("No se pudo marcar la lección como completada");
    }
  };
  // Lee siempre la versión actual de completar sin volver a suscribir el listener.
  const alTerminar = useEffectEvent(() => void completar());

  /** Suma lo reproducido desde la lectura anterior (los saltos no cuentan). */
  const sumarTiempo = (segundo: number, reproduciendo: boolean | null) => {
    if (reproduciendo !== false) pendiente.current += deltaVisto(ultimo.current, segundo);
    ultimo.current = segundo;
  };
  const actualizarTiempo = useEffectEvent(sumarTiempo);

  /** Envía lo acumulado (redondeado, hasta 2 minutos por vez, como acepta la BD). */
  const enviarVisto = useEffectEvent((minimo: number) => {
    const segundos = Math.min(120, Math.floor(pendiente.current));
    if (segundos < minimo) return;
    pendiente.current -= segundos;
    void registrarVisualizacion(contenidoId, segundos).catch(() => {});
  });

  /** Al ocultar o cerrar la página la Server Action no alcanza a salir: se usa sendBeacon. */
  const enviarConBaliza = useEffectEvent(() => {
    const segundos = Math.min(120, Math.floor(pendiente.current));
    if (segundos < 1) return;
    const cuerpo = new Blob([JSON.stringify({ contenidoId, segundos })], { type: "application/json" });
    if (navigator.sendBeacon?.("/api/visualizacion", cuerpo)) pendiente.current -= segundos;
  });

  useEffect(() => {
    const intervalo = setInterval(() => enviarVisto(5), ENVIO_MS);
    const alOcultar = () => {
      if (document.visibilityState === "hidden") enviarConBaliza();
    };
    document.addEventListener("visibilitychange", alOcultar);
    window.addEventListener("pagehide", enviarConBaliza);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alOcultar);
      window.removeEventListener("pagehide", enviarConBaliza);
      enviarVisto(1); // al cambiar de lección dentro de la app
    };
  }, []);

  // HU-61 · El panel de notas lee el tiempo actual y pide saltos.
  useEffect(() => {
    control?.registrar({
      tiempo: () => (tipo === "video" ? (video.current?.currentTime ?? 0) : (ultimo.current ?? inicio)),
      saltar: (segundo) => {
        if (tipo === "video" && video.current) {
          video.current.currentTime = segundo;
          void video.current.play().catch(() => {});
        } else {
          const comando = comandoSaltar(src, segundo);
          if (comando) marco.current?.contentWindow?.postMessage(comando, new URL(src).origin);
        }
        ultimo.current = segundo;
      },
    });
    return () => control?.registrar(null);
  }, [control, tipo, src, inicio]);

  useEffect(() => {
    if (tipo !== "incrustado" || !proveedorVideo(src)) return;
    const escuchar = (e: MessageEvent) => {
      if (e.source !== marco.current?.contentWindow) return;
      if (videoTerminado(e.origin, e.data)) alTerminar();
      const t = tiempoReportado(e.origin, e.data);
      if (t) actualizarTiempo(t.segundo, t.reproduciendo);
      // Vimeo avisa «ready»; recién entonces acepta las suscripciones (final y avance del tiempo).
      if (e.origin === "https://player.vimeo.com" && typeof e.data === "string" && e.data.includes('"ready"')) {
        for (const evento of ["ended", "timeupdate"]) {
          marco.current?.contentWindow?.postMessage(JSON.stringify({ method: "addEventListener", value: evento }), e.origin);
        }
      }
    };
    window.addEventListener("message", escuchar);
    return () => window.removeEventListener("message", escuchar);
  }, [tipo, src]);

  /** YouTube solo envía sus eventos después de que la página le dice que escucha. */
  const alCargar = () => {
    if (proveedorVideo(src) !== "youtube") return;
    marco.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: contenidoId, channel: "widget" }), new URL(src).origin);
  };

  if (tipo === "video") {
    return (
      <video
        ref={video}
        src={src}
        controls
        className="absolute inset-0 size-full bg-black"
        onLoadedMetadata={(e) => {
          if (inicio > 0) e.currentTarget.currentTime = inicio;
        }}
        onTimeUpdate={(e) => sumarTiempo(e.currentTarget.currentTime, !e.currentTarget.paused)}
        onEnded={() => void completar()}
      />
    );
  }
  return (
    <iframe
      ref={marco}
      src={src}
      title={titulo}
      onLoad={alCargar}
      className="absolute inset-0 size-full"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
    />
  );
}
