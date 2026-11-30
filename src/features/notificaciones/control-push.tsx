"use client";

import { BellRingIcon, BellOffIcon, SendIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { pwaActiva, registrarServiceWorker } from "@/lib/pwa-cliente";
import { actualizarCategoriasPush, eliminarSuscripcionPush, guardarSuscripcionPush, probarPush } from "./acciones-push";
import { CATEGORIAS_NOTIFICACION } from "./categorias";

/** La clave VAPID llega en base64url; PushManager la pide como bytes. */
function claveABytes(base64url: string) {
  const relleno = "=".repeat((4 - (base64url.length % 4)) % 4);
  const binario = atob((base64url + relleno).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

type Estado = "cargando" | "sin-soporte" | "sin-configurar" | "bloqueado" | "inactivo" | "activo";

/**
 * HU-62 · Activa o desactiva las notificaciones push en este dispositivo, envía una
 * prueba y elige qué tipos de aviso llegan por push.
 */
export function ControlPush({ clavePublica, categorias }: { clavePublica?: string; categorias: string[] }) {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [elegidas, setElegidas] = useState(new Set(categorias));
  const [pendiente, iniciar] = useTransition();

  useEffect(() => {
    (async () => {
      if (!pwaActiva() || !("PushManager" in window) || !("Notification" in window)) return setEstado("sin-soporte");
      if (!clavePublica) return setEstado("sin-configurar");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const registro = await navigator.serviceWorker.getRegistration();
      setEstado((await registro?.pushManager.getSubscription()) ? "activo" : "inactivo");
    })();
  }, [clavePublica]);

  const activar = () =>
    iniciar(async () => {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "bloqueado" : "inactivo");
        toast.error("No diste permiso para mostrar notificaciones");
        return;
      }
      try {
        const registro = (await registrarServiceWorker()) ?? (await navigator.serviceWorker.ready);
        await navigator.serviceWorker.ready;
        const suscripcion =
          (await registro.pushManager.getSubscription()) ??
          (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveABytes(clavePublica!) }));
        const r = await guardarSuscripcionPush(suscripcion.toJSON(), navigator.userAgent);
        if (!r.ok) {
          await suscripcion.unsubscribe();
          toast.error(r.mensaje);
          return;
        }
        setEstado("activo");
        toast.success(r.mensaje);
      } catch {
        toast.error("Este navegador no pudo activar las notificaciones");
      }
    });

  const desactivar = () =>
    iniciar(async () => {
      const registro = await navigator.serviceWorker.getRegistration();
      const suscripcion = await registro?.pushManager.getSubscription();
      if (suscripcion) {
        await eliminarSuscripcionPush(suscripcion.endpoint);
        await suscripcion.unsubscribe();
      }
      setEstado("inactivo");
      toast.success("Notificaciones desactivadas en este dispositivo");
    });

  const guardarTipos = (nuevas: Set<string>) => {
    setElegidas(nuevas);
    iniciar(async () => {
      const datos = new FormData();
      nuevas.forEach((c) => datos.append("categorias", c));
      const r = await actualizarCategoriasPush(datos);
      if (!r.ok) toast.error(r.mensaje);
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {estado === "activo" ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-green-700 dark:text-green-400">
              <BellRingIcon className="size-4" /> Activadas en este dispositivo
            </span>
            <Button type="button" variant="outline" size="sm" disabled={pendiente} onClick={() => iniciar(async () => {
              const r = await probarPush();
              if (r.ok) toast.success(r.mensaje);
              else toast.error(r.mensaje);
            })}>
              <SendIcon /> Enviar prueba
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={pendiente} onClick={desactivar}>
              <BellOffIcon /> Desactivar
            </Button>
          </>
        ) : estado === "inactivo" ? (
          <Button type="button" size="sm" disabled={pendiente} onClick={activar}>
            <BellRingIcon /> Activar notificaciones push
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            {estado === "cargando" && "Revisando este navegador…"}
            {estado === "sin-soporte" && "Este navegador no admite notificaciones push. En iPhone o iPad, primero instala la app en la pantalla de inicio."}
            {estado === "sin-configurar" && "Las notificaciones push aún no están configuradas en el servidor."}
            {estado === "bloqueado" && "Bloqueaste las notificaciones de este sitio. Permítelas desde el candado de la barra de direcciones y vuelve a intentarlo."}
          </p>
        )}
      </div>
      <fieldset disabled={pendiente}>
        <legend className="text-sm font-medium">Qué avisos recibir por push</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {CATEGORIAS_NOTIFICACION.map((c) => (
            <label key={c.valor} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={elegidas.has(c.valor)}
                onChange={(e) => {
                  const nuevas = new Set(elegidas);
                  if (e.target.checked) nuevas.add(c.valor);
                  else nuevas.delete(c.valor);
                  guardarTipos(nuevas);
                }}
              />
              {c.etiqueta}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
