"use client";

import { CheckCircle2Icon, CloudDownloadIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { guardarMaterial, listarMateriales, quitarMaterial, type MaterialGuardado } from "@/lib/pwa-cliente";

/**
 * HU-38 · Guarda el PDF de la lección en este dispositivo para leerlo sin conexión
 * desde /sin-conexion. Se borra al cerrar sesión.
 */
export function GuardarSinConexion(props: Omit<MaterialGuardado, "bytes" | "guardado">) {
  const [guardado, setGuardado] = useState<boolean | null>(null);
  const [pendiente, iniciar] = useTransition();

  useEffect(() => {
    const disponible = typeof caches !== "undefined";
    queueMicrotask(() => setGuardado(disponible ? listarMateriales().some((m) => m.id === props.id) : null));
  }, [props.id]);

  if (guardado === null) return null; // sin Cache Storage (o aún sin revisar)
  return guardado ? (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <CheckCircle2Icon className="size-4 text-green-600" />
      Disponible sin conexión ·
      <Link href="/sin-conexion" className="font-medium text-primary hover:underline">
        Ver guardados
      </Link>
      ·
      <button
        type="button"
        className="font-medium hover:text-foreground"
        disabled={pendiente}
        onClick={() =>
          iniciar(async () => {
            await quitarMaterial(props.id);
            setGuardado(false);
          })
        }
      >
        Quitar
      </button>
    </span>
  ) : (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pendiente}
      onClick={() =>
        iniciar(async () => {
          try {
            await guardarMaterial(props);
            setGuardado(true);
            toast.success("Material guardado: podrás leerlo sin conexión");
          } catch (e) {
            toast.error((e as Error).message || "No se pudo guardar el material");
          }
        })
      }
    >
      <CloudDownloadIcon /> {pendiente ? "Guardando…" : "Guardar sin conexión"}
    </Button>
  );
}
