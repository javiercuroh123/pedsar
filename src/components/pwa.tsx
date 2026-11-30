"use client";

import { DownloadIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { marcarCompletado } from "@/features/academico/acciones-estudiante";
import { eliminarSuscripcionPush } from "@/features/notificaciones/acciones-push";
import { cerrarSesion } from "@/features/usuarios/acciones";
import { limpiarDispositivo, registrarServiceWorker, sincronizarPendientes, type CompletadoPendiente } from "@/lib/pwa-cliente";

const enviarCompletado = (p: CompletadoPendiente) => {
  const datos = new FormData();
  datos.set("inscripcionId", p.inscripcionId);
  datos.set("contenidoId", String(p.contenidoId));
  return marcarCompletado(datos);
};

/**
 * HU-39 · HU-38 · Registra el service worker y, al recuperar la conexión, envía las
 * lecciones que se marcaron como completadas sin internet.
 */
export function RegistroPwa() {
  useEffect(() => {
    void registrarServiceWorker();
    const sincronizar = async () => {
      if (!navigator.onLine) return;
      const n = await sincronizarPendientes(enviarCompletado);
      if (n) toast.success(n === 1 ? "Se sincronizó 1 lección completada sin conexión" : `Se sincronizaron ${n} lecciones completadas sin conexión`);
    };
    void sincronizar();
    window.addEventListener("online", sincronizar);
    return () => window.removeEventListener("online", sincronizar);
  }, []);
  return null;
}

/** Evento de Chrome/Edge/Android que permite mostrar el diálogo de instalación. */
interface EventoInstalacion extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const esIOS = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalada = () => typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);

/**
 * HU-39 · Botón «Instalar app». Aparece solo cuando el navegador lo permite; en
 * iPhone/iPad (sin ese evento) la variante «ayuda» explica cómo agregarla.
 */
export function BotonInstalarApp({ variante = "boton", className }: { variante?: "boton" | "ayuda"; className?: string }) {
  const [evento, setEvento] = useState<EventoInstalacion | null>(null);
  const [estado, setEstado] = useState<"desconocido" | "instalada" | "ios" | "otro">("desconocido");

  useEffect(() => {
    // Se decide en el navegador (después de hidratar) para no desajustar el HTML del servidor.
    const inicial = instalada() ? "instalada" : esIOS() ? "ios" : "otro";
    queueMicrotask(() => setEstado(inicial));
    const alOfrecer = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalacion);
    };
    const alInstalar = () => {
      setEvento(null);
      setEstado("instalada");
      toast.success("PEDSAR quedó instalada en tu dispositivo");
    };
    window.addEventListener("beforeinstallprompt", alOfrecer);
    window.addEventListener("appinstalled", alInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", alOfrecer);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);

  if (evento) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={className}
        onClick={async () => {
          await evento.prompt();
          await evento.userChoice;
          setEvento(null);
        }}
      >
        <DownloadIcon /> Instalar app
      </Button>
    );
  }
  if (variante !== "ayuda") return null;
  if (estado === "instalada") return <p className={className}>Ya estás usando la app instalada.</p>;
  if (estado === "ios") return <p className={className}>En iPhone o iPad: toca «Compartir» en Safari y luego «Agregar a pantalla de inicio».</p>;
  if (estado === "otro") return <p className={className}>Abre el menú del navegador (Chrome o Edge) y elige «Instalar PEDSAR» o «Agregar a la pantalla principal».</p>;
  return null;
}

/** Cierra la sesión después de limpiar los materiales guardados y la suscripción push del dispositivo. */
export async function cerrarSesionLimpia() {
  await limpiarDispositivo(eliminarSuscripcionPush);
  await cerrarSesion();
}
