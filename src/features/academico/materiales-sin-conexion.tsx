"use client";

import { CheckIcon, CloudOffIcon, FileTextIcon, Trash2Icon, WifiIcon, WifiOffIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { abrirMaterial, encolarCompletado, listarMateriales, listarPendientes, quitarMaterial, type MaterialGuardado } from "@/lib/pwa-cliente";
import { marcarCompletado } from "./acciones-estudiante";

const tamano = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * HU-38 · Materiales PDF guardados en este dispositivo. Funciona sin internet: lee
 * la lista y los archivos del propio navegador. Marcar una lección como leída sin
 * conexión la deja en cola y se sincroniza al volver la conexión (RegistroPwa).
 */
export function MaterialesSinConexion() {
  const [materiales, setMateriales] = useState<MaterialGuardado[] | null>(null);
  const [pendientes, setPendientes] = useState<number[]>([]);
  const [enLinea, setEnLinea] = useState(true);
  const [abierto, setAbierto] = useState<{ id: number; url: string } | null>(null);
  const [ocupado, iniciar] = useTransition();

  useEffect(() => {
    const leer = () => {
      setMateriales(listarMateriales().sort((a, b) => a.curso.localeCompare(b.curso, "es") || a.titulo.localeCompare(b.titulo, "es")));
      setPendientes(listarPendientes().map((p) => p.contenidoId));
      setEnLinea(navigator.onLine);
    };
    queueMicrotask(leer);
    window.addEventListener("online", leer);
    window.addEventListener("offline", leer);
    // Tras sincronizar, la cola cambia en otro componente.
    const intervalo = setInterval(() => setPendientes(listarPendientes().map((p) => p.contenidoId)), 3000);
    return () => {
      window.removeEventListener("online", leer);
      window.removeEventListener("offline", leer);
      clearInterval(intervalo);
    };
  }, []);

  useEffect(() => () => void (abierto && URL.revokeObjectURL(abierto.url)), [abierto]);

  const ver = (id: number) =>
    iniciar(async () => {
      const url = await abrirMaterial(id);
      if (url) setAbierto({ id, url });
    });

  const marcarLeida = (m: MaterialGuardado) =>
    iniciar(async () => {
      if (navigator.onLine) {
        try {
          const datos = new FormData();
          datos.set("inscripcionId", m.inscripcionId);
          datos.set("contenidoId", String(m.id));
          await marcarCompletado(datos);
          setPendientes((p) => p.filter((x) => x !== m.id));
          return;
        } catch {
          /* sin respuesta del servidor: se encola */
        }
      }
      encolarCompletado({ inscripcionId: m.inscripcionId, contenidoId: m.id });
      setPendientes(listarPendientes().map((p) => p.contenidoId));
    });

  if (materiales === null) return null;

  return (
    <div className="space-y-6">
      <p
        className={
          enLinea
            ? "flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-500/10 dark:text-green-300"
            : "flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
        }
        role="status"
      >
        {enLinea ? <WifiIcon className="size-4" /> : <WifiOffIcon className="size-4" />}
        {enLinea
          ? "Tienes conexión. Lo que marques como leído se guarda al instante."
          : "Estás sin conexión. Puedes leer tus materiales guardados; lo que marques como leído se enviará cuando vuelva internet."}
      </p>

      {!materiales.length ? (
        <div className="rounded-2xl border border-dashed p-8 text-center">
          <CloudOffIcon className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium">No tienes materiales guardados en este dispositivo</p>
          <p className="mt-1 text-sm text-muted-foreground">En la lección de un PDF, pulsa «Guardar sin conexión» mientras tengas internet.</p>
          {enLinea && (
            <Link href="/estudiante/cursos" className={buttonVariants({ className: "mt-4" })}>
              Ir a mis cursos
            </Link>
          )}
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs">
          {materiales.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300">
                <FileTextIcon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.titulo}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {m.curso} · {tamano(m.bytes)}
                  {pendientes.includes(m.id) && " · Leída, por sincronizar"}
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" disabled={ocupado} onClick={() => ver(m.id)}>
                Leer
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={ocupado || pendientes.includes(m.id)} onClick={() => marcarLeida(m)}>
                <CheckIcon /> Marcar como leída
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="text-muted-foreground hover:text-red-600"
                aria-label={`Quitar ${m.titulo} del dispositivo`}
                disabled={ocupado}
                onClick={() =>
                  iniciar(async () => {
                    await quitarMaterial(m.id);
                    setMateriales((ms) => (ms ?? []).filter((x) => x.id !== m.id));
                    if (abierto?.id === m.id) setAbierto(null);
                  })
                }
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {abierto && (
        <section aria-label="Material abierto" className="overflow-hidden rounded-2xl border bg-card shadow-xs">
          <div className="flex items-center justify-between border-b px-4 py-2">
            <p className="truncate text-sm font-medium">{materiales.find((m) => m.id === abierto.id)?.titulo}</p>
            <div className="flex gap-2">
              <a href={abierto.url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Abrir aparte
              </a>
              <Button type="button" size="sm" variant="ghost" onClick={() => setAbierto(null)}>
                Cerrar
              </Button>
            </div>
          </div>
          <iframe src={abierto.url} title="Material guardado" className="h-[75vh] w-full bg-white" />
        </section>
      )}
    </div>
  );
}
