"use client";

import { PenLineIcon } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { EstadoFormulario } from "@/features/usuarios/esquemas";
import { guardarFirma, quitarFirma } from "./acciones-firma";

/** Avisa con un toast el resultado de una acción y ejecuta `alTerminar` si salió bien. */
function useAccionConAviso(accion: (e: EstadoFormulario, d: FormData) => Promise<EstadoFormulario>, alTerminar?: () => void) {
  return useActionState(async (previo: EstadoFormulario, datos: FormData) => {
    const r = await accion(previo, datos);
    if (r.ok) {
      toast.success(r.mensaje ?? "Listo");
      alTerminar?.();
    } else toast.error(r.mensaje ?? "No se pudo completar");
    return r;
  }, {});
}

/**
 * HU-11 · Imagen de firma para los certificados: la de la Gerencia General
 * (administrador) o la propia (instructor o administrador).
 */
export function SeccionFirma({
  destino,
  titulo,
  descripcion,
  actual,
}: {
  destino: "gerencia" | "propia";
  titulo: string;
  descripcion: string;
  /** Firma guardada como data URL, o null si aún no hay. */
  actual: string | null;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const limpiar = () => {
    setVistaPrevia(null);
    if (entrada.current) entrada.current.value = "";
  };
  const [, guardar, guardando] = useAccionConAviso(guardarFirma, limpiar);
  const [, quitar, quitando] = useAccionConAviso(quitarFirma);

  useEffect(() => () => void (vistaPrevia && URL.revokeObjectURL(vistaPrevia)), [vistaPrevia]);

  const imagen = vistaPrevia ?? actual;
  const idTitulo = `titulo-firma-${destino}`;
  return (
    <section aria-labelledby={idTitulo} className="@container rounded-2xl border bg-card p-6 shadow-xs">
      <div className="flex min-w-0 items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 dark:bg-brand-500/10 dark:text-brand-200 dark:ring-brand-500/20">
          <PenLineIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id={idTitulo} className="font-semibold">
            {titulo}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{descripcion}</p>
        </div>
      </div>

      {/* Lado a lado solo si la tarjeta es ancha (en Certificados van dos por fila). */}
      <div className="mt-5 grid gap-5 @2xl:grid-cols-[16rem_minmax(0,1fr)] @2xl:items-center">
        {/* Fondo blanco fijo: la firma se verá igual que sobre el certificado. */}
        <div className="grid h-28 place-items-center rounded-xl border border-dashed bg-white p-3">
          {imagen ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imagen} alt={vistaPrevia ? "Vista previa de la firma elegida" : "Firma guardada"} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-center text-xs text-zinc-500">Sin firma: el certificado muestra solo la línea</span>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <form action={guardar} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="destino" value={destino} />
            <label className="sr-only" htmlFor={`archivo-firma-${destino}`}>
              Imagen de la firma
            </label>
            <input
              ref={entrada}
              id={`archivo-firma-${destino}`}
              name="firma"
              type="file"
              accept="image/png,image/jpeg"
              required
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                if (!archivo) return setVistaPrevia(null);
                if (archivo.size > 500 * 1024) {
                  toast.error("La imagen supera 500 KB");
                  return limpiar();
                }
                setVistaPrevia(URL.createObjectURL(archivo));
              }}
              className="max-w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium"
            />
            <Button type="submit" disabled={guardando || !vistaPrevia} className="h-9">
              {guardando ? "Guardando…" : "Guardar firma"}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">PNG con fondo transparente o JPG con fondo blanco, de hasta 500 KB.</p>
          {actual && !vistaPrevia && (
            <form action={quitar}>
              <input type="hidden" name="destino" value={destino} />
              <Button type="submit" variant="outline" size="sm" disabled={quitando}>
                {quitando ? "Quitando…" : "Quitar firma"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
