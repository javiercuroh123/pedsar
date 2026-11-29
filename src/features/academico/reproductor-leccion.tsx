"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { toast } from "sonner";
import { marcarCompletado } from "./acciones-estudiante";
import { proveedorVideo, videoTerminado } from "./reproductor";

/**
 * HU-27 · HU-28 · Reproductor de la lección. Al terminar el video (subido a la
 * plataforma, de YouTube o de Vimeo) la lección se marca como completada y se
 * actualiza el progreso, sin salir de la lección que se está viendo.
 */
export function ReproductorLeccion({
  tipo,
  src,
  titulo,
  completada,
  inscripcionId,
  contenidoId,
}: {
  tipo: "video" | "incrustado";
  src: string;
  titulo: string;
  completada: boolean;
  inscripcionId: string;
  contenidoId: number;
}) {
  const router = useRouter();
  const marco = useRef<HTMLIFrameElement>(null);
  const enviado = useRef(completada);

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

  useEffect(() => {
    if (tipo !== "incrustado" || !proveedorVideo(src)) return;
    const escuchar = (e: MessageEvent) => {
      if (e.source !== marco.current?.contentWindow) return;
      if (videoTerminado(e.origin, e.data)) alTerminar();
      // Vimeo avisa «ready»; recién entonces acepta la suscripción al final del video.
      if (e.origin === "https://player.vimeo.com" && typeof e.data === "string" && e.data.includes('"ready"')) {
        marco.current?.contentWindow?.postMessage(JSON.stringify({ method: "addEventListener", value: "ended" }), e.origin);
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
    return <video src={src} controls className="absolute inset-0 size-full bg-black" onEnded={() => void completar()} />;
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
